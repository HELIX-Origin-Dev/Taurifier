import { execFile, spawn } from 'child_process';
import * as crypto from 'crypto';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import axios from 'axios';
import * as fs from 'fs-extra';
import * as log from 'loglevel';

import { PLACEHOLDER_APP_DIR, resolveAppName } from '../constants';
import { getTempDir } from '../helpers/helpers';
import { AppOptions, RawOptions } from '../../shared/src/options/model';
import { getOptions } from '../options/optionsMain';
import { prepareTauriApp, slugifyBinaryName } from './prepareTauriApp';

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
    if (args.includes('build')) return 'Building with Tauri (compiling + bundling)';
    if (args.includes('icon')) return 'Generating app icons';
    if (args.includes('init')) return 'Initializing mobile scaffold';
  }
  if (args.some((a) => a.endsWith('npm-cli.js'))) {
    return joined.includes('install')
      ? 'Installing frontend dependencies'
      : 'Running npm';
  }
  if (/rustup/i.test(`${command} ${joined}`)) return 'Setting up Rust toolchain';
  if (/cargo|rustc/i.test(path.basename(command))) return 'Running cargo';
  const first = args.find((a) => !a.startsWith('-') && !a.endsWith('.js'));
  return first
    ? `${path.basename(command)} ${first}`
    : path.basename(command);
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
function startProgress(
  command: string,
  args: string[],
): () => void {
  if (VERBOSE || QUIET) return () => undefined;
  const label = progressLabel(command, args);
  const isTTY = Boolean(process.stderr.isTTY);
  const startedAt = Date.now();
  let shown = false;
  let lastHeartbeat = 0;
  const width = 28;
  const span = 8;
  const render = () => {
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
      process.stderr.write(`\r\x1b[K[${bar}] ${formatElapsed(elapsed)} ${label}`);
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
        else reject(new Error(`Command failed: ${command} ${args.join(' ')} (exit ${code})`));
      });
    });
    return '';
  }
  const stopProgress = opts?.capture
    ? () => undefined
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

/** npm's JS entry point, invoked via node directly (no shell.cmd shim). */
function npmCliScript(): string {
  return path.join(
    path.dirname(process.execPath),
    'node_modules',
    'npm',
    'bin',
    'npm-cli.js',
  );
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
  const runInstall = async () =>
    run(process.execPath, [npmCliScript(), 'install'], workspace, env);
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
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies']) {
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
  const cacheNm = path.join(sharedCacheRoot(), 'node-modules', hash, 'node_modules');
  const wsNm = path.join(workspace, 'node_modules');
  // A cached tree is only reused when the Tauri CLI native binding
  // actually loads from it (npm's optional-dependency bug can leave
  // @tauri-apps/cli without its .node binding after a move).
  const cliLoads = async (nmDir: string): Promise<boolean> => {
    // Probe the native-binding loader directly: requiring tauri.js
    // would execute the CLI main instead of just loading bindings.
    const cliJs = path.join(nmDir, '@tauri-apps', 'cli', 'index.js');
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
        log.warn('Cached node_modules failed CLI load probe after move; restoring fresh tree.');
        await fs.move(cacheNm, wsNm, { overwrite: true });
      }
    }
  } catch (err) {
    log.warn(`Could not cache node_modules (${String(err)}); continuing with fresh install.`);
  }
}

/** Tauri CLI's JS entry point inside a workspace's node_modules. */
function tauriCliScript(workspace: string): string {
  return path.join(workspace, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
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
      if (arch === 'arm64' || arch === 'universal') return 'aarch64-linux-android';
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

/** Taurifier-owned shared cache root (like Electron's cache was). */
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

async function bootstrapRustup(
  cwd: string,
  env: NodeJS.ProcessEnv,
  cacheRoot: string,
): Promise<void> {
  env.RUSTUP_HOME ??= path.join(cacheRoot, '.rustup');
  env.CARGO_HOME ??= path.join(cacheRoot, '.cargo');
  const url = IS_WINDOWS
    ? process.arch === 'arm64'
      ? 'https://win.rustup.rs/aarch64'
      : 'https://win.rustup.rs/x86_64'
    : 'https://sh.rustup.rs';
  const dest = path.join(
    cwd,
    IS_WINDOWS ? 'rustup-init.exe' : 'rustup-init.sh',
  );
  log.info(
    `No working Rust toolchain found; bootstrapping rustup into ${cacheRoot} (one-time, shared by all builds)...`,
  );
  const response = await axios.get<ArrayBuffer>(url, {
    responseType: 'arraybuffer',
    timeout: 180000,
  });
  await fs.writeFile(dest, Buffer.from(response.data));
  const initArgs = [
    '-y',
    '--profile',
    'minimal',
    '--default-toolchain',
    'stable',
    '--no-modify-path',
  ];
  if (IS_WINDOWS) {
    await run(dest, initArgs, cwd, env);
  } else {
    await fs.chmod(dest, 0o755);
    await run('sh', [dest, ...initArgs], cwd, env);
  }
  const cargoBin = path.join(cacheRoot, '.cargo', 'bin');
  env.PATH = `${cargoBin}${path.delimiter}${env.PATH ?? ''}`;
}

/**
 * Ensure a working Rust toolchain in Taurifier's OWN shared cache
 * root (`<cache>/.rustup` + `<cache>/.cargo`), like Electron's cache
 * was self-contained. If the user explicitly set RUSTUP_HOME /
 * CARGO_HOME in their environment, those are respected untouched.
 * Otherwise the managed homes are used exclusively: an existing
 * managed toolchain is reused, else rustup is bootstrapped into the
 * shared cache (one-time download, shared by every build).
 */
async function ensureRustToolchain(
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const cacheRoot = sharedCacheRoot();
  const userManagedHomes =
    Boolean(process.env.RUSTUP_HOME) || Boolean(process.env.CARGO_HOME);
  if (userManagedHomes) {
    if (await cargoWorks(cwd, env)) return;
    await bootstrapRustup(cwd, env, cacheRoot);
    if (!(await cargoWorks(cwd, env))) {
      throw new Error(
        'Rust toolchain bootstrap failed. Install Rust manually from https://www.rust-lang.org/tools/install (rustup), then re-run.',
      );
    }
    return;
  }
  env.RUSTUP_HOME = path.join(cacheRoot, '.rustup');
  env.CARGO_HOME = path.join(cacheRoot, '.cargo');
  const managedCargoBin = path.join(cacheRoot, '.cargo', 'bin');
  env.PATH = `${managedCargoBin}${path.delimiter}${env.PATH ?? ''}`;
  if (await cargoWorks(cwd, env)) {
    log.debug(`Reusing shared Rust toolchain + cargo cache in ${cacheRoot} (no download).`);
    return;
  }
  await bootstrapRustup(cwd, env, cacheRoot);
  if (!(await cargoWorks(cwd, env))) {
    throw new Error(
      'Rust toolchain bootstrap failed. Install Rust manually from https://www.rust-lang.org/tools/install (rustup), then re-run.',
    );
  }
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
 * Shared cargo target dir: ONE dir for all builds (like Electron's
 * shared cache), so compiled dependencies survive Cargo.lock
 * changes — Cargo's own fingerprints recompile only what changed
 * instead of restaging a whole tree per lockfile hash. Concurrent
 * builds serialize on Cargo's target-dir lock.
 */
async function sharedTargetDir(_templateDir: string): Promise<string> {
  if (process.env.CARGO_TARGET_DIR) return process.env.CARGO_TARGET_DIR;
  return path.join(sharedCacheRoot(), 'tauri-target', 'default');
}

function defaultBundleTargets(platform: string): string {
  if (platform === 'win32') return 'nsis,msi';
  if (platform === 'darwin') return 'dmg,app';
  if (platform === 'android' || platform === 'ios') return '';
  return 'deb,appimage,rpm';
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
const FALLBACK_ICON = path.join(__dirname, '..', '..', 'assets', 'taurifier-icon.png');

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
    log.debug('No source icon available; using bundled Taurifier fallback icon.');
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
      ? path.join(
          process.env.LOCALAPPDATA ?? '',
          'Android',
          'Sdk',
          'ndk',
        )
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
      '    Same CLI usage as always â€” now building with Tauri v2.\n\n',
  );

  log.info('\nProcessing options...');
  const finalOutDirectory = rawOptions.out ?? process.cwd();
  const options = await getOptions(rawOptions);
  log.debug('options', options);

  const platform = options.packager.platform ?? process.platform;
  const arch = options.packager.arch ?? process.arch;
  const triple = targetTriple(platform, arch);
  const isMobile = platform === 'android' || platform === 'ios';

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
    : PLACEHOLDER_APP_DIR;
  const templateConf = path.join(templateDir, 'src-tauri', 'tauri.conf.json');
  if (!(await fs.pathExists(templateConf))) {
    throw new Error(
      userTemplate
        ? `User template at ${templateDir} is missing src-tauri/tauri.conf.json. A --template directory must contain a Tauri app (src-tauri/ plus your frontend).`
        : `Bundled framework scaffold at ${templateDir} is missing src-tauri/tauri.conf.json.`,
    );
  }
  if (userTemplate) {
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
          `improve or extend them, do not replace them. Start from the bundled app/src-tauri template and customize from there.`,
      );
    }
  }

  const workspace = getTempDir('app', 0o755);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CARGO_TARGET_DIR: await sharedTargetDir(templateDir),
  };
  env.NPM_CONFIG_CACHE ??= path.join(sharedCacheRoot(), 'npm');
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
    buildArgs = [platform, 'build', '--target', triple];
  } else {
    buildArgs = ['build'];
    if (options.packager.skipBundle) {
      buildArgs.push('--no-bundle');
    } else {
      buildArgs.push(
        '--bundles',
        options.packager.bundleTargets ?? defaultBundleTargets(platform),
      );
    }
    if (triple !== hostTriple()) buildArgs.push('--target', triple);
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
            if (entry.isDirectory() && entry.name.endsWith('.app')) apps.push(full);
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

  const bundleDir = path.join(releaseDir, 'bundle');
  if (await fs.pathExists(bundleDir)) {
    // Shared cargo target dirs accumulate bundles from other apps;
    // copy only this product's artifacts (<Product>_<version>_... /
    // <Product>.app).
    await fs.copy(bundleDir, outDir, {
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
        return path.basename(rel).startsWith(`${appName}_`);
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
