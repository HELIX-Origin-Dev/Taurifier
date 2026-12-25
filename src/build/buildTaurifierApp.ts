import { execFile, spawn } from 'child_process';
import * as crypto from 'crypto';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import * as fs from 'fs-extra';
import * as log from 'loglevel';

import { CANONICAL_TEMPLATE_APP_DIR, resolveAppName } from '../constants';
import { getTempDir } from '../helpers/helpers';
import { AppOptions, RawOptions } from '../../shared/src/options/model';
import { getOptions } from '../options/optionsMain';
import {
  deriveIdentifier,
  pickTauriOptions,
  prepareTauriApp,
  slugifyBinaryName,
} from './prepareTauriApp';

const execFileAsync = promisify(execFile);

const IS_WINDOWS = process.platform === 'win32';

/** Set from --verbose at build entry: child build logs stream live. */
let VERBOSE = false;
/** Set from --quiet at build entry: suppresses log + progress output. */
let QUIET = false;

/** Short human label for a routed child command (progress display). */
function progressLabel(command: string, args: string[]): string {
  const joined = args.join(' ');
  if (args.some((a) => a.endsWith('tauri.js'))) {
    if (args.includes('build'))
      return 'Building with Tauri (compiling + bundling)';
    if (args.includes('icon')) return 'Generating app icons';
    if (args.includes('init')) return 'Initializing mobile scaffold';
  }
  if (args.some((a) => a.endsWith('npm-cli.js'))) {
    return joined.includes('install')
      ? 'Installing frontend dependencies'
      : 'Running npm';
  }
  if (/rustup/i.test(`${command} ${joined}`))
    return 'Setting up Rust toolchain';
  if (/cargo|rustc/i.test(path.basename(command))) return 'Running cargo';
  const first = args.find((a) => !a.startsWith('-') && !a.endsWith('.js'));
  return first ? `${path.basename(command)} ${first}` : path.basename(command);
}

function formatElapsed(ms: number): string {
  const total = Math.floor(ms / 1000);
  const secs = total % 60;
  const mins = Math.floor(total / 60) % 60;
  const hours = Math.floor(total / 3600);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return hours > 0 ? `${hours}:${mm}:${ss}` : `${mm}:${ss}`;
}

/**
 * Indeterminate progress display for long non-verbose child commands
 * (npm install, the tauri/cargo build): child output is buffered in
 * that mode, so without this the terminal sits silent for the whole
 * compile. TTY: animated bar on stderr, redrawn in place. Non-TTY:
 * a plain heartbeat line every 30s (no carriage-return spam in logs).
 * Appears only after ~1s so short probe commands never flicker, and
 * is fully suppressed by --verbose (streamed logs) and --quiet.
 */
function startProgress(command: string, args: string[]): () => void {
  if (VERBOSE || QUIET) return () => undefined;
  const label = progressLabel(command, args);
  const isTTY = Boolean(process.stderr.isTTY);
  const startedAt = Date.now();
  let shown = false;
  let lastHeartbeat = 0;
  const width = 28;
  const span = 8;
  const render = (): void => {
    const elapsed = Date.now() - startedAt;
    if (elapsed < 1000) return;
    if (isTTY) {
      const cycle = width + span;
      const pos = Math.floor(elapsed / 120) % (cycle * 2);
      const start = pos <= cycle ? pos - span : cycle * 2 - pos - span;
      let bar = '';
      for (let i = 0; i < width; i++) {
        bar += i >= start && i < start + span ? '█' : '░';
      }
      process.stderr.write(
        `\r\x1b[K[${bar}] ${formatElapsed(elapsed)} ${label}`,
      );
      shown = true;
    } else if (elapsed - lastHeartbeat >= 30_000) {
      lastHeartbeat = elapsed;
      log.info(`[${formatElapsed(elapsed)}] ${label}…`);
      shown = true;
    }
  };
  const timer = setInterval(render, isTTY ? 120 : 1000);
  timer.unref?.();
  return () => {
    clearInterval(timer);
    if (isTTY && shown) process.stderr.write('\r\x1b[K');
  };
}

async function run(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  opts?: { capture?: boolean },
): Promise<string> {
  // Verbose mode is a proper verbose mode: subprocess output
  // (npm install, cargo/tauri build, rustup) streams live to the
  // terminal instead of being captured and discarded. Callers
  // that parse the output pass { capture: true } and keep the
  // buffered path (echoed afterwards in verbose mode).
  if (VERBOSE && !opts?.capture) {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(command, args, { cwd, env, stdio: 'inherit' });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve();
        else
          reject(
            new Error(
              `Command failed: ${command} ${args.join(' ')} (exit ${code})`,
            ),
          );
      });
    });
    return '';
  }
  const stopProgress = opts?.capture
    ? (): undefined => undefined
    : startProgress(command, args);
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd,
      env,
      maxBuffer: 64 * 1024 * 1024,
    });
    stopProgress();
    const out = `${stdout}\n${stderr}`;
    if (VERBOSE && out.trim()) process.stderr.write(out + '\n');
    return out;
  } catch (err: unknown) {
    stopProgress();
    const e = err as { stdout?: string; stderr?: string; message?: string };
    const tail = `${e.stdout ?? ''}\n${e.stderr ?? ''}`
      .trim()
      .split('\n')
      .slice(-30)
      .join('\n');
    const detail = tail || e.message || String(err);
    const wrapped = new Error(
      `Command failed: ${command} ${args.join(' ')}\n${detail}`,
    );
    (wrapped as { cause?: unknown }).cause = err;
    throw wrapped;
  }
}

/**
 * Candidate npm-cli.js locations for a Node install whose `node`
 * binary lives in `execDir`. The layouts differ by platform: the
 * Windows installer puts node_modules beside node.exe, while POSIX
 * installs (incl. actions/setup-node hostedtoolcache) put the node
 * binary in <prefix>/bin and npm under <prefix>/lib/node_modules.
 * Assuming the Windows layout on POSIX dies instantly with
 * MODULE_NOT_FOUND (NH Reader v0.9.0 Linux/macOS legs, 2026-12-23).
 */
export function npmCliCandidates(
  execDir: string,
  isWindows: boolean,
): string[] {
  if (isWindows) {
    return [path.join(execDir, 'node_modules', 'npm', 'bin', 'npm-cli.js')];
  }
  return [
    path.join(execDir, '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    path.join(execDir, 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ];
}

/** npm's JS entry point, invoked via node directly (no shell.cmd shim). */
function npmCliScript(): string {
  const candidates = npmCliCandidates(
    path.dirname(process.execPath),
    IS_WINDOWS,
  );
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  return candidates[0];
}

/**
 * Loose-frontend staging (proper app structure): when the workspace
 * ships a built frontend (dist/), refresh it via the template's
 * hash-gate script when present (scripts/build-frontend.mjs), stage
 * it under src-tauri/resources/frontend, and register
 * the resources glob in tauri.conf so installers lay down the app as
 * exe + DLLs + resources/ internals. The template runtime serves
 * resource_dir()/frontend via the app:// protocol when present
 * (window.rs helpers), so the binary is a thin host — never a
 * portable self-contained exe.
 */
async function stageLooseFrontend(
  workspace: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const distDir = path.join(workspace, 'dist');
  if (!(await fs.pathExists(path.join(distDir, 'index.html')))) {
    return;
  }
  const gate = path.join(workspace, 'scripts', 'build-frontend.mjs');
  if (await fs.pathExists(gate)) {
    try {
      await run(process.execPath, [gate], workspace, env);
    } catch {
      log.warn('Frontend hash-gate refresh failed; staging dist as-is.');
    }
  }
  const staged = path.join(workspace, 'src-tauri', 'resources', 'frontend');
  await fs.copy(distDir, staged, { overwrite: true });
  const confPath = path.join(workspace, 'src-tauri', 'tauri.conf.json');
  try {
    const conf = JSON.parse(await fs.readFile(confPath, 'utf8')) as Record<
      string,
      unknown
    >;
    const bundle =
      conf.bundle && typeof conf.bundle === 'object'
        ? (conf.bundle as Record<string, unknown>)
        : {};
    const resources = Array.isArray(bundle.resources)
      ? [...(bundle.resources as string[])]
      : [];
    if (!resources.includes('resources/**/*')) {
      resources.push('resources/**/*');
    }
    bundle.resources = resources;
    conf.bundle = bundle;
    await fs.writeFile(confPath, JSON.stringify(conf, null, 2));
  } catch {
    log.warn('Could not register loose frontend resources in tauri.conf.json.');
  }
  log.debug(`Staged loose frontend at ${staged}`);
}

/**
 * Install frontend dependencies with a persistent per-package-hash
 * node_modules cache (build-speed pass): identical package.json
 * contents reuse the cached tree via a directory junction instead
 * of reinstalling on every wrap.
 */
async function installFrontendDeps(
  workspace: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const pkgPath = path.join(workspace, 'package.json');
  // --legacy-peer-deps: consuming templates may carry peer ranges
  // that npm ci tolerates from their lockfile but a fresh workspace
  // install rejects (NH Reader: vite 8.4.5's optional sass peer
  // ^1.70.0 vs locked sass 2.2.0 — same pairing LZ shipped green).
  // The builder must install the template's locked tree as-is.
  const runInstall = async (): Promise<string> =>
    run(
      process.execPath,
      [npmCliScript(), 'install', '--legacy-peer-deps'],
      workspace,
      env,
    );
  if (!(await fs.pathExists(pkgPath))) {
    await runInstall();
    return;
  }
  // Cache key = dependencies only (name/version are stamped per
  // app, so hashing the whole package.json would miss on every
  // differently-named wrap and force a full reinstall).
  const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8')) as Record<
    string,
    unknown
  >;
  const depsParts: unknown[] = [];
  for (const field of [
    'dependencies',
    'devDependencies',
    'optionalDependencies',
  ]) {
    const deps = (pkg[field] ?? {}) as Record<string, string>;
    const sorted: Record<string, string> = {};
    for (const k of Object.keys(deps).sort()) sorted[k] = deps[k];
    depsParts.push(sorted);
  }
  const hash = crypto
    .createHash('md5')
    .update(JSON.stringify(depsParts))
    .digest('hex')
    .slice(0, 12);
  // Leaf must be named 'node_modules': Node resolves sibling packages
  // (e.g. @tauri-apps/cli-win32-x64-msvc) by walking up to a literal
  // 'node_modules' segment, so probing a cache dir named by hash
  // alone always fails native-binding resolution.
  const cacheNm = path.join(
    sharedCacheRoot(),
    'node-modules',
    hash,
    'node_modules',
  );
  const wsNm = path.join(workspace, 'node_modules');
  // A cached tree is only reused when the Tauri CLI native binding
  // actually loads from it (npm's optional-dependency bug can leave
  // @tauri-apps/cli without its .node binding after a move).
  const cliLoads = async (nmDir: string): Promise<boolean> => {
    // Probe the native-binding loader directly: requiring tauri.js
    // would execute the CLI main instead of just loading bindings.
    const wsCliJs = path.join(nmDir, '@tauri-apps', 'cli', 'index.js');
    const ownCliJs = path.join(
      __dirname,
      '..',
      '..',
      'node_modules',
      '@tauri-apps',
      'cli',
      'index.js',
    );
    const cliJs = (await fs.pathExists(wsCliJs)) ? wsCliJs : ownCliJs;
    if (!(await fs.pathExists(cliJs))) return false;
    try {
      await run(
        process.execPath,
        ['-e', `require(${JSON.stringify(cliJs)})`],
        workspace,
        env,
      );
      return true;
    } catch {
      return false;
    }
  };
  if (await fs.pathExists(cacheNm)) {
    if (await cliLoads(cacheNm)) {
      try {
        await fs.symlink(cacheNm, wsNm, 'junction');
        // Reconcile incrementally: npm reuses everything already
        // satisfied and only fetches updates — never a full
        // reinstall of a satisfied tree.
        try {
          await runInstall();
        } catch (err) {
          log.warn(
            `Incremental install over cached node_modules failed (${String(err)}); continuing with cached tree.`,
          );
        }
        log.debug(`Reusing cached node_modules (${hash}) via junction.`);
        return;
      } catch (err) {
        log.warn(
          `Cached node_modules junction failed (${String(err)}); falling back to fresh install.`,
        );
      }
    } else {
      log.warn(
        `Cached node_modules (${hash}) failed CLI load probe; discarding and reinstalling.`,
      );
      await fs.remove(cacheNm).catch(() => undefined);
    }
  }
  await runInstall();
  try {
    if (
      (await fs.pathExists(wsNm)) &&
      !(await fs.pathExists(cacheNm)) &&
      (await cliLoads(wsNm))
    ) {
      await fs.ensureDir(path.dirname(cacheNm));
      await fs.move(wsNm, cacheNm);
      if (await cliLoads(cacheNm)) {
        await fs.symlink(cacheNm, wsNm, 'junction');
        log.debug(`Cached node_modules (${hash}) for reuse.`);
      } else {
        log.warn(
          'Cached node_modules failed CLI load probe after move; restoring fresh tree.',
        );
        await fs.move(cacheNm, wsNm, { overwrite: true });
      }
    }
  } catch (err) {
    log.warn(
      `Could not cache node_modules (${String(err)}); continuing with fresh install.`,
    );
  }
}

/**
 * Tauri CLI's JS entry point: the workspace template's own install
 * when present, otherwise the builder's bundled dependency — so
 * consuming templates need not carry @tauri-apps/cli themselves
 * (devDependency use: Taurifier satisfies it).
 */
function tauriCliScript(workspace: string): string {
  const ws = path.join(
    workspace,
    'node_modules',
    '@tauri-apps',
    'cli',
    'tauri.js',
  );
  if (fs.existsSync(ws)) return ws;
  return path.join(
    __dirname,
    '..',
    '..',
    'node_modules',
    '@tauri-apps',
    'cli',
    'tauri.js',
  );
}

export function targetTriple(platform: string, arch: string): string {
  switch (platform) {
    case 'win32':
      if (arch === 'arm64') return 'aarch64-pc-windows-msvc';
      if (arch === 'ia32') return 'i686-pc-windows-msvc';
      return 'x86_64-pc-windows-msvc';
    case 'darwin':
      return arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin';
    case 'linux':
      if (arch === 'arm64') return 'aarch64-unknown-linux-gnu';
      if (arch === 'arm') return 'arm-unknown-linux-gnueabihf';
      if (arch === 'ia32') return 'i686-unknown-linux-gnu';
      return 'x86_64-unknown-linux-gnu';
    case 'android':
      if (arch === 'arm64' || arch === 'universal')
        return 'aarch64-linux-android';
      if (arch === 'armv7l' || arch === 'arm') return 'armv7-linux-androideabi';
      if (arch === 'ia32') return 'i686-linux-android';
      return 'x86_64-linux-android';
    case 'ios':
      if (arch === 'arm64' || arch === 'universal') return 'aarch64-apple-ios';
      if (arch === 'x64') return 'x86_64-apple-ios';
      throw new Error(
        `Unsupported arch "${arch}" for iOS builds. Supported: arm64, x64, universal.`,
      );
    default:
      throw new Error(
        `Unsupported platform "${platform}" for Tauri builds. Supported: win32, darwin, linux, android, ios.`,
      );
  }
}

function hostTriple(): string {
  return targetTriple(process.platform, process.arch);
}

/**
 * Taurifier-owned cache root — for artifacts Taurifier itself
 * produces (shared compiled-dependency reuse, node_modules reuse,
 * placed templates). Toolchains with caches of their own keep them:
 * rustup/cargo homes and the npm cache are never redirected here.
 */
export function sharedCacheRoot(): string {
  return (
    process.env.TAURIFIER_CACHE_DIR ??
    path.join(os.homedir(), '.cache', 'taurifier')
  );
}

async function cargoWorks(
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<boolean> {
  try {
    await run('cargo', ['--version'], cwd, env);
    await run('rustc', ['--version'], cwd, env);
    return true;
  } catch {
    return false;
  }
}

/**
 * Ensure a working Rust toolchain from the USER's own rustup/cargo
 * installation, resolved exactly as rustup resolves it: explicit
 * RUSTUP_HOME/CARGO_HOME env wins, else ~/.rustup + ~/.cargo, with
 * cargo/rustc found on PATH (or in $CARGO_HOME/bin). The builder
 * never redirects homes into a cache of its own — rustup owns its
 * homes, and toolchain/target/registry state must stay the user's.
 * It also never installs Rust itself (auto-install bootstrap was
 * removed): with no working toolchain anywhere it fails loud with
 * install guidance, and the user installs Rust via rustup.
 */
async function ensureRustToolchain(
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  if (await cargoWorks(cwd, env)) {
    log.debug('Using your existing Rust toolchain (cargo/rustc on PATH).');
    return;
  }
  const cargoBin = path.join(
    process.env.CARGO_HOME ?? path.join(os.homedir(), '.cargo'),
    'bin',
  );
  env.PATH = `${cargoBin}${path.delimiter}${env.PATH ?? ''}`;
  if (await cargoWorks(cwd, env)) {
    log.debug(
      `Using your existing Rust toolchain in ${cargoBin} (added to PATH for this build).`,
    );
    return;
  }
  throw new Error(
    'No working Rust toolchain found (cargo/rustc are not on PATH and not in $CARGO_HOME/bin). Taurifier uses your own rustup installation and never installs Rust itself — install Rust from https://www.rust-lang.org/tools/install (rustup), then re-run.',
  );
}

async function ensureRustTarget(
  triple: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  if (triple === hostTriple()) return;
  let installed: string;
  try {
    installed = await run(
      'rustup',
      ['target', 'list', '--installed'],
      cwd,
      env,
      { capture: true },
    );
  } catch {
    log.warn(
      `Cannot check installed Rust targets via rustup; building for ${triple} may fail if the target stdlib is missing. Install it with: rustup target add ${triple}`,
    );
    return;
  }
  if (!installed.includes(triple)) {
    log.info(`Installing Rust target ${triple}...`);
    await run('rustup', ['target', 'add', triple], cwd, env);
  }
}

/**
 * App binary output dir: <app>/src-tauri/target — Cargo's own layout
 * puts release binaries in target/release/** and debug binaries in
 * target/debug/** under it (the organized per-channel dirs). User
 * templates build into their own repo tree (persistent +
 * inspectable); generated wraps build into the workspace copy. An
 * explicit CARGO_TARGET_DIR env still wins (release legs may
 * override).
 *
 * The redirect lives ONLY here, as an env var for builder-driven
 * desktop builds. Never put it in .cargo/config.toml: a config-level
 * target-dir redirect also applies to standalone mobile builds,
 * where Tauri's CLI computes the Rust library path under the
 * standard target/<triple>/<channel> layout and then cannot find
 * libapp_lib.a (NH iOS archive kill, reproduced in the lab).
 */
function appTargetDir(
  templateDir: string,
  workspace: string,
  isUserTemplate: boolean,
): string {
  if (process.env.CARGO_TARGET_DIR) return process.env.CARGO_TARGET_DIR;
  const root = isUserTemplate ? templateDir : workspace;
  return path.join(root, 'src-tauri', 'target');
}

/**
 * Extract the largest PNG entry from a .ico file (icon source for
 * `tauri icon`, which needs a PNG). Returns null when the ico holds no
 * PNG-compressed entry.
 */
export function extractPngFromIco(icoPath: string, destPng: string): boolean {
  const data = fs.readFileSync(icoPath);
  if (data.length < 6) return false;
  const count = data.readUInt16LE(4);
  let best: { offset: number; size: number } | undefined;
  for (let i = 0; i < count; i++) {
    const entry = 6 + i * 16;
    if (entry + 16 > data.length) break;
    const size = data.readUInt32LE(entry + 8);
    const offset = data.readUInt32LE(entry + 12);
    if (offset + size > data.length) continue;
    const isPng =
      data[offset] === 0x89 &&
      data[offset + 1] === 0x50 &&
      data[offset + 2] === 0x4e;
    if (isPng && (!best || size > best.size)) best = { offset, size };
  }
  if (!best) return false;
  fs.writeFileSync(
    destPng,
    data.subarray(best.offset, best.offset + best.size),
  );
  return true;
}

// Bundled fallback: when no user icon and no icons-repo match, apps
// get Taurifier's own icon (never a site favicon). lib/build -> root.
const FALLBACK_ICON = path.join(
  __dirname,
  '..',
  '..',
  'assets',
  'taurifier-icon.png',
);

async function applyIcon(
  options: AppOptions,
  workspace: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  // User templates provide their own icons: keep them as-is
  // unless the user explicitly passed --icon for this build.
  if (options.packager.template && !options.packager.iconUserSupplied) {
    const templateIcon = path.join(workspace, 'src-tauri', 'icons', 'icon.png');
    if (await fs.pathExists(templateIcon)) {
      log.info('Keeping template-provided icons (src-tauri/icons).');
      return;
    }
  }
  let icon = Array.isArray(options.packager.icon)
    ? options.packager.icon[0]
    : options.packager.icon;
  if (!icon || !(await fs.pathExists(icon))) {
    icon = FALLBACK_ICON;
    log.debug(
      'No source icon available; using bundled Taurifier fallback icon.',
    );
  }
  const ext = path.extname(icon).toLowerCase();
  let source = icon;
  if (ext === '.ico') {
    const png = path.join(workspace, 'icon-source.png');
    if (!extractPngFromIco(icon, png)) {
      log.warn(
        'Icon .ico contains no PNG entry; using bundled Taurifier fallback icon.',
      );
      source = FALLBACK_ICON;
    } else {
      source = png;
    }
  } else if (ext !== '.png' && ext !== '.jpg' && ext !== '.jpeg') {
    log.warn(
      `Icon format "${ext}" cannot be used as a tauri icon source; using bundled Taurifier fallback icon.`,
    );
    source = FALLBACK_ICON;
  }
  log.info('Generating app icons from source icon with `tauri icon`...');
  try {
    await run(
      process.execPath,
      [tauriCliScript(workspace), 'icon', source, '--fit', 'cover'],
      workspace,
      env,
    );
  } catch (err: unknown) {
    log.warn(
      'Icon generation failed; keeping template placeholder icons.',
      err,
    );
  }
}

function getOSRunHelp(platform?: string): string {
  if (platform === 'win32') return `the contained .exe file or installer.`;
  if (platform === 'linux') {
    return `the contained installer/binary. For .desktop integration, see "linux .desktop file" help online.`;
  }
  if (platform === 'darwin') return `the app bundle or dmg installer.`;
  if (platform === 'android') return `the contained .apk package.`;
  if (platform === 'ios') return `the contained .app bundle.`;
  return '';
}

/** Android SDK/NDK presence check (env or the default Windows SDK path). */
function androidToolchainPresent(): boolean {
  const candidates = [
    process.env.NDK_HOME,
    process.env.ANDROID_NDK_HOME,
    process.env.ANDROID_NDK_ROOT,
    process.env.ANDROID_HOME
      ? path.join(process.env.ANDROID_HOME, 'ndk')
      : undefined,
    process.env.ANDROID_SDK_ROOT
      ? path.join(process.env.ANDROID_SDK_ROOT, 'ndk')
      : undefined,
    process.platform === 'win32'
      ? path.join(process.env.LOCALAPPDATA ?? '', 'Android', 'Sdk', 'ndk')
      : undefined,
  ].filter((p): p is string => Boolean(p));
  return candidates.some((p) => fs.existsSync(p));
}

async function findFilesRecursive(
  root: string,
  predicate: (fullPath: string) => boolean,
): Promise<string[]> {
  const found: string[] = [];
  if (!(await fs.pathExists(root))) return found;
  const stack = [root];
  while (stack.length) {
    const dir = stack.pop() as string;
    for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else if (predicate(full)) found.push(full);
    }
  }
  return found;
}

/**
 * Generic build-app.mjs emitted into scaffolded templates: resolves
 * the taurifier devDependency (or TAURIFIER_CLI / global install),
 * forwards -p/-a/--bundle-targets, and builds this template via
 * --template. Name/URL are stamped at scaffold time; version and
 * identifier are read back from the template at run time.
 */
/**
 * Every scaffold-time CLI arg becomes a baked default in the
 * generated build-app.mjs, so later builds from the scaffold
 * reproduce the intended configuration (--tray, --adguard,
 * --internal-urls, window geometry, injects, ...). Passthrough /
 * identity args handled explicitly by the script are skipped;
 * single-letter aliases and kebab duplicates are skipped (the
 * camelCase canonical key is used); false booleans are defaults
 * and skipped.
 */
function scaffoldBakedArgLines(raw: RawOptions): string[] {
  const skip = new Set([
    'scaffold',
    'template',
    'out',
    'targetUrl',
    'name',
    'identifier',
    'appVersion',
    'buildVersion',
    'icon',
    'verbose',
    'quiet',
    'overwrite',
    'noOverwrite',
    '_',
    '$0',
  ]);
  const lines: string[] = [];
  for (const [key, value] of Object.entries(raw)) {
    if (
      skip.has(key) ||
      key.length === 1 ||
      key.includes('-') ||
      value === undefined ||
      value === false
    ) {
      continue;
    }
    const flag =
      '--' + key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
    const pushVal = (v: unknown): void => {
      lines.push(`  '${flag}',`);
      const serialized =
        typeof v === 'string' ||
        typeof v === 'number' ||
        typeof v === 'boolean' ||
        typeof v === 'bigint'
          ? String(v)
          : JSON.stringify(v);
      lines.push(`  ${JSON.stringify(serialized)},`);
    };
    if (value === true) {
      lines.push(`  '${flag}',`);
    } else if (Array.isArray(value)) {
      value.forEach(pushVal);
    } else {
      pushVal(value);
    }
  }
  return lines;
}

function scaffoldBuildAppScript(
  options: AppOptions,
  rawOptions: RawOptions,
): string {
  const appName = resolveAppName(
    options.packager.name,
    options.packager.targetUrl,
  );
  const slug = slugifyBinaryName(appName);
  const lines = [
    '/**',
    ' * Build this app via Taurifier (devDependency). Equivalent to:',
    ' *   node scripts/build-app.mjs [-p <platform>] [-a <arch>] [--bundle-targets <list>] [--config <tauri-merge.json>]',
    ' * Output override: TAURIFIER_BUILD_OUT. CLI override: TAURIFIER_CLI.',
    ' */',
    "import { execFileSync } from 'node:child_process';",
    "import { existsSync, readFileSync } from 'node:fs';",
    "import path from 'node:path';",
    "import { fileURLToPath } from 'node:url';",
    '',
    "const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');",
    '',
    'function resolveCli() {',
    '  const candidates = [];',
    '  if (process.env.TAURIFIER_CLI) candidates.push(process.env.TAURIFIER_CLI);',
    "  candidates.push(path.join(root, 'node_modules', '@helix-origin-dev', 'taurifier', 'lib', 'cli.js'));",
    '  try {',
    "    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';",
    "    const globalRoot = execFileSync(npm, ['root', '-g'], { encoding: 'utf8' }).trim();",
    "    if (globalRoot) candidates.push(path.join(globalRoot, '@helix-origin-dev', 'taurifier', 'lib', 'cli.js'));",
    '  } catch { /* fall through to the error below */ }',
    '  for (const c of candidates) if (existsSync(c)) return c;',
    "  throw new Error('Taurifier CLI not found. Run npm install (devDependency) or set TAURIFIER_CLI.');",
    '}',
    '',
    "const version = readFileSync(path.join(root, 'VERSION'), 'utf8').trim();",
    "const identifier = JSON.parse(readFileSync(path.join(root, 'src-tauri', 'tauri.conf.json'), 'utf8')).identifier;",
    `const OUT = process.env.TAURIFIER_BUILD_OUT || path.join(root, '..', ${JSON.stringify(slug + 'App')});`,
    "const iconPath = path.join(root, 'src-tauri', 'icons', 'source.png');",
    '',
    'function forwardFlag(flag) {',
    '  const i = process.argv.indexOf(flag);',
    '  return i >= 0 && process.argv[i + 1] ? [flag, process.argv[i + 1]] : [];',
    '}',
    '',
    'const args = [',
    `  ${JSON.stringify(options.packager.targetUrl || 'https://example.com')},`,
    '  OUT,',
    "  '-n',",
    `  ${JSON.stringify(appName)},`,
    "  '--template',",
    '  root,',
    "  ...(existsSync(iconPath) ? ['--icon', iconPath] : []),",
    "  '--app-version',",
    '  version,',
    "  '--identifier',",
    '  identifier,',
    ...scaffoldBakedArgLines(rawOptions),
    "  '--overwrite',",
    "  ...forwardFlag('-p'),",
    "  ...forwardFlag('--platform'),",
    "  ...forwardFlag('-a'),",
    "  ...forwardFlag('--arch'),",
    "  ...forwardFlag('--bundle-targets'),",
    "  ...forwardFlag('--config'),",
    '];',
    '',
    'const t0 = Date.now();',
    'try {',
    '  execFileSync(process.execPath, [resolveCli(), ...args], {',
    '    cwd: root,',
    "    stdio: 'inherit',",
    '    timeout: 3600000,',
    '  });',
    "  console.log('BUILD EXIT=0 elapsed=' + Math.round((Date.now() - t0) / 1000) + 's');",
    '} catch (e) {',
    "  console.log('BUILD FAILED status=' + e.status + ' elapsed=' + Math.round((Date.now() - t0) / 1000) + 's');",
    '  process.exit(1);',
    '}',
    '',
  ];
  return lines.join('\n');
}

/**
 * Scaffold a usable Taurifier template into `dir` (--scaffold):
 * canonical Rust core + adblock crate + framework frontend + a
 * complete root package.json (taurifier devDependency floored at
 * this builder's version) + .npmrc (GitHub Packages scope registry)
 * + VERSION/.gitignore/build-app script.
 * The scaffolded template is then built like any --template app;
 * users customize it freely afterwards (it is theirs, in their repo).
 */
async function scaffoldBaseTemplate(
  dir: string,
  options: AppOptions,
  rawOptions: RawOptions,
): Promise<void> {
  const exclude = (p: string): boolean =>
    !p
      .split(path.sep)
      .some((seg) => ['node_modules', 'target', 'gen', '.git'].includes(seg));
  if (await fs.pathExists(dir)) {
    const existing = await fs.readdir(dir).catch(() => []);
    if (existing.length > 0 && !options.packager.overwrite) {
      throw new Error(
        `--scaffold target ${dir} is not empty. Pass --overwrite to scaffold into it anyway (existing files are kept; template files are written over them).`,
      );
    }
  }
  await fs.ensureDir(dir);
  const appRoot = path.join(__dirname, '..', '..', 'template', 'app');
  await fs.copy(path.join(appRoot, 'src-tauri'), path.join(dir, 'src-tauri'), {
    overwrite: true,
    filter: exclude,
  });
  await fs.copy(path.join(appRoot, 'adblock'), path.join(dir, 'adblock'), {
    overwrite: true,
    filter: exclude,
  });
  const framework = options.packager.framework ?? 'vanilla';
  const fragment = path.join(
    __dirname,
    '..',
    '..',
    'template',
    'frameworks',
    framework,
  );
  if (!(await fs.pathExists(fragment))) {
    throw new Error(
      `Unsupported framework "${framework}". Supported: vanilla (default), svelte, react, vue.`,
    );
  }
  await fs.copy(fragment, dir, { overwrite: true, filter: exclude });

  const appName = resolveAppName(
    options.packager.name,
    options.packager.targetUrl,
  );
  const version =
    options.packager.appVersion ?? options.packager.buildVersion ?? '0.1.0';
  const ownPkg = JSON.parse(
    await fs.readFile(path.join(__dirname, '..', '..', 'package.json'), 'utf8'),
  ) as { version: string };

  const pkgPath = path.join(dir, 'package.json');
  const pkg = JSON.parse(await fs.readFile(pkgPath, 'utf8')) as Record<
    string,
    unknown
  >;
  pkg.name = slugifyBinaryName(appName);
  pkg.version = version;
  pkg.private = true;
  const devDeps =
    pkg.devDependencies && typeof pkg.devDependencies === 'object'
      ? (pkg.devDependencies as Record<string, string>)
      : {};
  // Floor at this builder's version (never bare `latest` in a
  // committed package.json); apps raise the floor as they adopt
  // newer Taurifier releases, lockfile pins the exact install.
  devDeps['@helix-origin-dev/taurifier'] = `>=${ownPkg.version}`;
  // The fragment's @tauri-apps/cli devDependency stays: Taurifier
  // bundles/satisfies the CLI for its own builds, but templates
  // keep their own dependency so normal packaging (`npm run tauri
  // build`) also works without Taurifier involved.
  pkg.devDependencies = devDeps;
  const scripts =
    pkg.scripts && typeof pkg.scripts === 'object'
      ? (pkg.scripts as Record<string, string>)
      : {};
  if (!scripts.typecheck) scripts.typecheck = 'tsc --noEmit';
  scripts['build:app'] = 'node scripts/build-app.mjs';
  // The fragment's `tauri` script stays alongside build:app (see
  // the @tauri-apps/cli devDependency note above).
  pkg.scripts = scripts;
  await fs.writeFile(pkgPath, JSON.stringify(pkg, null, 2) + '\n');

  // Freeze identity in the scaffolded conf (later builder runs
  // preserve template conf values via the user-template path).
  const confPath = path.join(dir, 'src-tauri', 'tauri.conf.json');
  const conf = JSON.parse(await fs.readFile(confPath, 'utf8')) as Record<
    string,
    unknown
  >;
  conf.productName = appName;
  conf.version = version;
  conf.identifier = deriveIdentifier(options);
  await fs.writeFile(confPath, JSON.stringify(conf, null, 2) + '\n');

  // Consuming-product registry wiring: @helix-origin-dev installs
  // from GitHub Packages, which requires auth — the token comes from
  // the NODE_AUTH_TOKEN env var, never a committed secret. Without
  // this .npmrc the scaffolded template's own `npm install` (and the
  // builder's workspace install) fails 401 on the taurifier devDep.
  const npmrcPath = path.join(dir, '.npmrc');
  if (!(await fs.pathExists(npmrcPath))) {
    await fs.writeFile(
      npmrcPath,
      '@helix-origin-dev:registry=https://npm.pkg.github.com\n' +
        '//npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}\n',
    );
  }
  await fs.writeFile(path.join(dir, 'VERSION'), version + '\n');
  await fs.writeFile(
    path.join(dir, '.gitignore'),
    'node_modules/\ndist/\nsrc-tauri/target/\nsrc-tauri/gen/\n',
  );
  await fs.ensureDir(path.join(dir, 'scripts'));
  await fs.writeFile(
    path.join(dir, 'scripts', 'build-app.mjs'),
    scaffoldBuildAppScript(options, rawOptions),
  );
  // Runtime defaults from the scaffold-time args, so even a plain
  // `taurifier <url> <out> --template <dir>` build (no build-app
  // script) starts from the intended configuration.
  await fs.writeFile(
    path.join(dir, 'src-tauri', 'taurifier-options.json'),
    JSON.stringify(pickTauriOptions(options), null, 2) + '\n',
  );
  log.info(
    `\nScaffolded Taurifier template at ${dir} (framework: ${framework}).\n` +
      '    Customize it freely, then rebuild anytime with: node scripts/build-app.mjs\n',
  );
}

export async function buildTaurifierApp(
  rawOptions: RawOptions,
): Promise<string> {
  VERBOSE = Boolean(rawOptions.verbose);
  QUIET = Boolean(rawOptions.quiet);
  if (rawOptions.quiet) {
    log.setLevel('silent');
  }

  log.warn(
    '\n\n    Hi! This is Taurifier (HELIX Origin revival of the archived Nativefier).\n' +
      '    Same CLI usage as always -- now building with Tauri v2.\n\n',
  );

  log.info('\nProcessing options...');
  const finalOutDirectory = rawOptions.out ?? process.cwd();
  const options = await getOptions(rawOptions);
  log.debug('options', options);

  const platform = options.packager.platform ?? process.platform;
  const arch = options.packager.arch ?? process.arch;
  const triple = targetTriple(platform, arch);
  const isMobile = platform === 'android' || platform === 'ios';

  // --scaffold <path>: emit a usable template into <path> first.
  // With no targetUrl, that is the whole run (scaffold-only);
  // with one, builds from the scaffold like a --template app.
  let scaffoldedDir: string | null = null;
  if (options.packager.scaffold) {
    if (options.packager.template) {
      throw new Error(
        '--scaffold and --template are mutually exclusive: scaffold emits a new template, --template builds from an existing one.',
      );
    }
    scaffoldedDir = path.resolve(options.packager.scaffold);
    await scaffoldBaseTemplate(scaffoldedDir, options, rawOptions);
    options.packager.template = scaffoldedDir;
    if (!options.packager.targetUrl) {
      return scaffoldedDir;
    }
  }

  // Mobile preflights fail fast with actionable messages (these run
  // before any toolchain/bootstrap work).
  if (platform === 'ios' && process.platform !== 'darwin') {
    throw new Error(
      'iOS builds require a macOS host with Xcode (Tauri iOS toolchain). Re-run this build on macOS.',
    );
  }
  if (platform === 'android' && !androidToolchainPresent()) {
    throw new Error(
      'Android builds require the Android SDK + NDK. Install Android Studio (or set ANDROID_HOME/NDK_HOME to an existing SDK/NDK) and re-run.',
    );
  }

  // One canonical Rust template for every wrap; --framework only
  // swaps the frontend scaffold in the workspace (prepareTauriApp).
  // --template <path> (user-provided only): use that directory as
  // the app template instead, frontend files included as-is.
  const userTemplate = options.packager.template;
  const templateDir = userTemplate
    ? path.resolve(userTemplate)
    : CANONICAL_TEMPLATE_APP_DIR;
  const templateConf = path.join(templateDir, 'src-tauri', 'tauri.conf.json');
  if (!(await fs.pathExists(templateConf))) {
    throw new Error(
      userTemplate
        ? `User template at ${templateDir} is missing src-tauri/tauri.conf.json. A --template directory must contain a Tauri app (src-tauri/ plus your frontend).`
        : `Bundled framework scaffold at ${templateDir} is missing src-tauri/tauri.conf.json.`,
    );
  }
  if (userTemplate && !scaffoldedDir) {
    // Contract: custom templates build ON Taurifier's methods for
    // Taurifier-provided features (options descriptor, injects,
    // adblock engine) — they may improve/extend them, not replace
    // them. Enforced by requiring the runtime wiring markers in
    // the template's Rust sources.
    const markers = [
      'taurifier-options.json',
      'generated_inject',
      'taurifier-adblock',
      'taurifier_adblock',
    ];
    let usesTaurifierRuntime = false;
    for (const rel of ['src-tauri/src/lib.rs', 'src-tauri/src/main.rs']) {
      const p = path.join(templateDir, rel);
      if (await fs.pathExists(p)) {
        const src = await fs.readFile(p, 'utf8');
        if (markers.some((m) => src.includes(m))) usesTaurifierRuntime = true;
      }
    }
    if (!usesTaurifierRuntime) {
      throw new Error(
        `User template at ${templateDir} does not use Taurifier's runtime methods ` +
          `(no taurifier-options/generated_inject/adblock wiring found in src-tauri/src/lib.rs or main.rs). ` +
          `Custom templates must be built on Taurifier's methods for Taurifier-provided features — ` +
          `improve or extend them, do not replace them. Start from the bundled template/app/src-tauri core and customize from there.`,
      );
    }
  }

  const workspace = getTempDir('app', 0o755);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CARGO_TARGET_DIR: appTargetDir(
      templateDir,
      workspace,
      Boolean(userTemplate),
    ),
  };
  // Lifecycle scripts (e.g. esbuild's `node install.js` via cmd.exe)
  // resolve `node` from PATH; guarantee our own runtime dir is on it
  // regardless of how the parent shell's PATH was composed.
  const nodeDir = path.dirname(process.execPath);
  if (!(env.PATH ?? '').split(path.delimiter).includes(nodeDir)) {
    env.PATH = `${nodeDir}${path.delimiter}${env.PATH ?? ''}`;
  }

  log.info('\nChecking Rust toolchain...');
  await ensureRustToolchain(workspace, env);
  await ensureRustTarget(triple, workspace, env);

  log.info('\nPreparing Tauri app...');
  await prepareTauriApp(templateDir, workspace, options);

  log.info('\nInstalling frontend dependencies (cached by npm)...');
  await installFrontendDeps(workspace, env);
  await stageLooseFrontend(workspace, env);

  await applyIcon(options, workspace, env);

  const appName = resolveAppName(
    options.packager.name,
    options.packager.targetUrl,
  );
  const cargoToml = await fs.readFile(
    path.join(workspace, 'src-tauri', 'Cargo.toml'),
    'utf8',
  );
  const binaryName =
    cargoToml.match(/^name\s*=\s*"([^"]+)"/m)?.[1] ??
    slugifyBinaryName(appName);
  const outDir = path.join(finalOutDirectory, `${appName}-tauri`);
  if ((await fs.pathExists(outDir)) && !options.packager.overwrite) {
    throw new Error(
      `Output directory ${outDir} already exists. Pass --overwrite to replace it.`,
    );
  }

  log.info(
    '\nBuilding with Tauri (first build compiles the template; later builds reuse the shared cargo cache)...',
  );
  let buildArgs: string[];
  if (isMobile) {
    // Mobile scaffold (gen/android or gen/ios) is generated once per
    // workspace; icons were already generated by applyIcon above.
    const genDir = path.join(workspace, 'src-tauri', 'gen', platform);
    if (!(await fs.pathExists(genDir))) {
      log.info(`Initializing ${platform} scaffold (tauri ${platform} init)...`);
      await run(
        process.execPath,
        [tauriCliScript(workspace), platform, 'init'],
        workspace,
        env,
      );
    }
    if (options.packager.bundleTargets || options.packager.skipBundle) {
      log.warn(
        '--bundle-targets/--skip-bundle do not apply to mobile builds and are ignored.',
      );
    }
    if (options.packager.tauriConfig || options.packager.tauriMerge) {
      log.warn('--config does not apply to mobile builds and is ignored.');
    }
    buildArgs = [platform, 'build', '--target', triple];
  } else {
    buildArgs = ['build'];
    // Installers are OPT-IN: without an explicit --bundle-targets the
    // build produces only the loose app binary (`--no-bundle`) in the
    // output folder. Self-contained installer wrappers (NSIS/MSI/DMG/
    // deb/AppImage) hide the payload and make build/runtime issues
    // undebuggable, so they are built only when explicitly requested
    // (release legs pass --bundle-targets; local dev/debug builds don't).
    if (options.packager.skipBundle || !options.packager.bundleTargets) {
      buildArgs.push('--no-bundle');
    } else {
      buildArgs.push('--bundles', options.packager.bundleTargets);
    }
    if (triple !== hostTriple()) buildArgs.push('--target', triple);
    if (options.packager.tauriMerge) {
      const mergePath = path.join(workspace, '.taurifier-merge-config.json');
      await fs.writeFile(
        mergePath,
        JSON.stringify(options.packager.tauriMerge, null, 2) + '\n',
      );
      buildArgs.push('--config', mergePath);
    } else if (options.packager.tauriConfig) {
      const cfgPath = path.isAbsolute(options.packager.tauriConfig)
        ? options.packager.tauriConfig
        : path.join(workspace, options.packager.tauriConfig);
      if (!(await fs.pathExists(cfgPath))) {
        throw new Error(
          `--config file not found in the template workspace: ${cfgPath} (relative paths resolve inside the template copy)`,
        );
      }
      buildArgs.push('--config', cfgPath);
    }
  }
  await run(
    process.execPath,
    [tauriCliScript(workspace), ...buildArgs],
    workspace,
    env,
  );

  if (isMobile) {
    log.info('\nFinalizing mobile build...');
    if (await fs.pathExists(outDir)) await fs.remove(outDir);
    await fs.ensureDir(outDir);
    const targetRoot = env.CARGO_TARGET_DIR as string;
    if (platform === 'android') {
      const roots = [
        path.join(workspace, 'src-tauri', 'gen', 'android'),
        path.join(targetRoot, triple, 'release'),
      ];
      const artifacts = (
        await Promise.all(
          roots.map((r) =>
            findFilesRecursive(
              r,
              (f) => f.endsWith('.apk') || f.endsWith('.aab'),
            ),
          ),
        )
      ).flat();
      for (const artifact of artifacts) {
        await fs.copy(artifact, path.join(outDir, path.basename(artifact)));
      }
      if (artifacts.length === 0) {
        throw new Error(
          `Android build reported success but produced no .apk/.aab under ${roots.join(', ')}.`,
        );
      }
    } else {
      // iOS: .app bundles under <target>/<triple>/release/bundle/ios/
      const iosBundleRoot = path.join(
        targetRoot,
        triple,
        'release',
        'bundle',
        'ios',
      );
      const apps: string[] = [];
      if (await fs.pathExists(iosBundleRoot)) {
        const stack = [iosBundleRoot];
        while (stack.length) {
          const dir = stack.pop() as string;
          for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory() && entry.name.endsWith('.app'))
              apps.push(full);
            else if (entry.isDirectory()) stack.push(full);
          }
        }
      }
      for (const app of apps) {
        await fs.copy(app, path.join(outDir, path.basename(app)));
      }
      if (apps.length === 0) {
        throw new Error(
          `iOS build reported success but produced no .app bundle under ${iosBundleRoot}.`,
        );
      }
    }
    log.info(
      `App built to ${outDir}, move to wherever it makes sense for you and run ${getOSRunHelp(platform)}`,
    );
    return outDir;
  }

  log.info('\nFinalizing build...');
  const targetRoot = env.CARGO_TARGET_DIR as string;
  // Cargo puts host builds directly in <target>/release; cross builds
  // add the triple as a subdirectory.
  const releaseDir =
    triple === hostTriple()
      ? path.join(targetRoot, 'release')
      : path.join(targetRoot, triple, 'release');
  if (await fs.pathExists(outDir)) await fs.remove(outDir);
  await fs.ensureDir(outDir);

  const binaryFile = IS_WINDOWS ? `${binaryName}.exe` : binaryName;
  const binarySrc = path.join(releaseDir, binaryFile);
  if (await fs.pathExists(binarySrc)) {
    await fs.copy(binarySrc, path.join(outDir, binaryFile));
  }

  // Proper app structure assembled IN the release dir
  // (src-tauri/target/<channel>/): loader DLLs beside the exe
  // + resources/ tree (staged loose frontend + bundle resources).
  // The output folder then mirrors that tree — exe + internals next
  // to it, never a portable self-contained binary. No new root
  // folders anywhere: target/<channel> is the canonical output.
  const loaderArchDir = triple.startsWith('aarch64')
    ? 'arm64'
    : triple.startsWith('i686') || triple.startsWith('i586')
      ? 'x86'
      : 'x64';
  const wvRoot = path.join(
    targetRoot,
    triple,
    'release',
    'build',
    'webview2-com-sys',
  );
  const wvAltRoot = path.join(
    targetRoot,
    'release',
    'build',
    'webview2-com-sys',
  );
  for (const root of [wvRoot, wvAltRoot]) {
    if (!(await fs.pathExists(root))) continue;
    for (const dir of await fs.readdir(root).catch(() => [] as string[])) {
      const loader = path.join(
        root,
        dir,
        'out',
        loaderArchDir,
        'WebView2Loader.dll',
      );
      if (await fs.pathExists(loader)) {
        await fs.copy(loader, path.join(releaseDir, 'WebView2Loader.dll'));
        break;
      }
    }
  }
  const looseResources = path.join(workspace, 'src-tauri', 'resources');
  if (await fs.pathExists(looseResources)) {
    await fs.copy(looseResources, path.join(releaseDir, 'resources'), {
      overwrite: true,
    });
  }
  const releaseDlls = (
    await fs.readdir(releaseDir).catch(() => [] as string[])
  ).filter((f) => f.toLowerCase().endsWith('.dll'));
  for (const dll of releaseDlls) {
    await fs.copy(path.join(releaseDir, dll), path.join(outDir, dll));
  }
  if (await fs.pathExists(path.join(releaseDir, 'resources'))) {
    await fs.copy(
      path.join(releaseDir, 'resources'),
      path.join(outDir, 'resources'),
      {
        overwrite: true,
      },
    );
  }

  const bundleDir = path.join(releaseDir, 'bundle');
  if (await fs.pathExists(bundleDir)) {
    // Shared cargo target dirs accumulate bundles from other apps;
    // copy only this product's artifacts (<Product>_<version>_... /
    // <Product>-<version>-... (rpm naming) / <Product>.app).
    await fs.copy(bundleDir, path.join(outDir, 'bundle'), {
      overwrite: true,
      filter: (srcPath: string) => {
        const rel = path.relative(bundleDir, srcPath);
        if (!rel) return true;
        const segments = rel.split(path.sep);
        // Keep directory structure (nsis/, msi/, ...) and whole .app bundles.
        if (segments.includes(`${appName}.app`)) return true;
        try {
          if (fs.statSync(srcPath).isDirectory()) return true;
        } catch {
          return false;
        }
        const base = path.basename(rel);
        return base.startsWith(`${appName}_`) || base.startsWith(`${appName}-`);
      },
    });
  }

  const produced = await fs.readdir(outDir);
  if (produced.length === 0) {
    throw new Error(
      `Tauri build reported success but produced no binary or bundles in ${releaseDir}. Refusing to return an empty output directory.`,
    );
  }

  log.info(
    `App built to ${outDir}, move to wherever it makes sense for you and run ${getOSRunHelp(platform)}`,
  );
  return outDir;
}
