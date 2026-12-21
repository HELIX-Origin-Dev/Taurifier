import { execFile } from 'child_process';
import * as crypto from 'crypto';
import * as os from 'os';
import * as path from 'path';
import { promisify } from 'util';

import axios from 'axios';
import * as fs from 'fs-extra';
import * as log from 'loglevel';

import { PLACEHOLDER_APP_DIR } from '../constants';
import { getTempDir } from '../helpers/helpers';
import { AppOptions, RawOptions } from '../../shared/src/options/model';
import { getOptions } from '../options/optionsMain';
import { prepareTauriApp, slugifyBinaryName } from './prepareTauriApp';

const execFileAsync = promisify(execFile);

const IS_WINDOWS = process.platform === 'win32';

async function run(
  command: string,
  args: string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  try {
    const { stdout, stderr } = await execFileAsync(command, args, {
      cwd,
      env,
      maxBuffer: 64 * 1024 * 1024,
    });
    return `${stdout}\n${stderr}`;
  } catch (err: unknown) {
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

/** Tauri CLI's JS entry point inside a workspace's node_modules. */
function tauriCliScript(workspace: string): string {
  return path.join(workspace, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
}

function targetTriple(platform: string, arch: string): string {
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
    default:
      throw new Error(
        `Unsupported platform "${platform}" for Tauri builds. Supported: win32, darwin, linux (mobile targets are a follow-up).`,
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
  if (await cargoWorks(cwd, env)) return;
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

/** Shared cargo target dir: compiled template dependencies are reused across app builds. */
async function sharedTargetDir(templateDir: string): Promise<string> {
  if (process.env.CARGO_TARGET_DIR) return process.env.CARGO_TARGET_DIR;
  let hash = 'default';
  for (const candidate of ['Cargo.lock', 'Cargo.toml']) {
    const candidatePath = path.join(templateDir, 'src-tauri', candidate);
    if (await fs.pathExists(candidatePath)) {
      const content = await fs.readFile(candidatePath);
      hash = crypto
        .createHash('sha256')
        .update(content)
        .digest('hex')
        .slice(0, 12);
      break;
    }
  }
  return path.join(sharedCacheRoot(), 'tauri-target', hash);
}

function defaultBundleTargets(platform: string): string {
  if (platform === 'win32') return 'nsis,msi';
  if (platform === 'darwin') return 'dmg,app';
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

async function applyIcon(
  options: AppOptions,
  workspace: string,
  env: NodeJS.ProcessEnv,
): Promise<void> {
  const icon = Array.isArray(options.packager.icon)
    ? options.packager.icon[0]
    : options.packager.icon;
  if (!icon || !(await fs.pathExists(icon))) {
    log.debug('No source icon available; keeping template placeholder icons.');
    return;
  }
  const ext = path.extname(icon).toLowerCase();
  let source = icon;
  if (ext === '.ico') {
    const png = path.join(workspace, 'icon-source.png');
    if (!extractPngFromIco(icon, png)) {
      log.warn(
        'Icon .ico contains no PNG entry; keeping template placeholder icons. Provide a .png icon for full icon generation.',
      );
      return;
    }
    source = png;
  } else if (ext !== '.png' && ext !== '.jpg' && ext !== '.jpeg') {
    log.warn(
      `Icon format "${ext}" cannot be used as a tauri icon source; keeping template placeholder icons. Provide a .png icon.`,
    );
    return;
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

const TEMPLATES_REPO_URL =
  'https://github.com/HELIX-Origin-Dev/nativefier-templates.git';

type ResolvedTemplate = { appDir: string; installerDir?: string };

/**
 * Classify a candidate directory as an app template, pairing it with
 * an installer template when one sits next to it. Supported layouts:
 * bundle (`<root>/app/*` + `<root>/installer/*`), split
 * (`templates/app/<name>/*` + `templates/installer/<name>/*`), and
 * flat (`<dir>/*` with src-tauri at the root).
 */
async function classifyTemplateCandidate(
  candidate: string,
): Promise<ResolvedTemplate | undefined> {
  const appSubdir = path.join(candidate, 'app');
  if (
    await fs.pathExists(path.join(appSubdir, 'src-tauri', 'tauri.conf.json'))
  ) {
    const installerDir = path.join(candidate, 'installer');
    return {
      appDir: appSubdir,
      installerDir: (await fs.pathExists(installerDir))
        ? installerDir
        : undefined,
    };
  }
  if (
    await fs.pathExists(path.join(candidate, 'src-tauri', 'tauri.conf.json'))
  ) {
    // Paired installer only: a custom installer is used solely when
    // the template provides one (bundle installer/ or split-layout
    // installer/<name>). There is NO implicit shared-default
    // installer; the shared helix-modernxp template applies only
    // when explicitly passed via --installer-template.
    const installerCandidates = [
      path.join(candidate, 'installer'),
      path.join(
        path.dirname(path.dirname(candidate)),
        'installer',
        path.basename(candidate),
      ),
    ];
    for (const installerDir of installerCandidates) {
      if (await fs.pathExists(installerDir)) {
        return { appDir: candidate, installerDir };
      }
    }
    return { appDir: candidate };
  }
  return undefined;
}

/**
 * Resolve `--app-template` (full path or name) to an app template plus
 * its paired installer template when present. Names resolve via:
 * path as given → <pkg>/templates/{app/}<name> → ./templates/{app/}<name> →
 * sibling nativefier-templates checkout → shared-cache templates →
 * pulled templates repo.
 */
async function resolveTemplate(template?: string): Promise<ResolvedTemplate> {
  if (!template) return { appDir: PLACEHOLDER_APP_DIR };
  const asPath = path.resolve(template);
  const asPathClassified = await classifyTemplateCandidate(asPath);
  if (asPathClassified) return asPathClassified;

  const packageRoot = path.join(__dirname, '..', '..');
  const candidates = [
    path.join(packageRoot, 'templates', 'app', template),
    path.join(packageRoot, 'templates', template),
    path.join(process.cwd(), 'templates', 'app', template),
    path.join(process.cwd(), 'templates', template),
    path.join(packageRoot, '..', 'nativefier-templates', 'app', template),
    path.join(packageRoot, '..', 'nativefier-templates', template),
    path.join(sharedCacheRoot(), 'templates', 'app', template),
    path.join(sharedCacheRoot(), 'templates', template),
  ];
  for (const candidate of candidates) {
    const classified = await classifyTemplateCandidate(candidate);
    if (classified) return classified;
  }

  const repoUrl = process.env.NATIVEFIER_TEMPLATES_REPO ?? TEMPLATES_REPO_URL;
  const cacheDir = path.join(sharedCacheRoot(), 'templates-repo');
  try {
    if (!(await fs.pathExists(cacheDir))) {
      log.info(
        `Template "${template}" not found locally; pulling templates repo...`,
      );
      await fs.ensureDir(path.dirname(cacheDir));
      await run(
        'git',
        ['clone', '--depth', '1', repoUrl, cacheDir],
        os.homedir(),
        { ...process.env },
      );
    }
    for (const candidate of [
      path.join(cacheDir, 'app', template),
      path.join(cacheDir, template),
    ]) {
      const classified = await classifyTemplateCandidate(candidate);
      if (classified) return classified;
    }
  } catch (err: unknown) {
    log.warn('Could not pull the templates repo:', err);
  }

  throw new Error(
    `Template "${template}" not found. Searched: ${asPath}, ${candidates.join(', ')}, ` +
      `and the templates repo ${repoUrl}. Pass a full path to a Tauri v2 template or a template name from the templates repo.`,
  );
}

/**
 * Resolve an explicitly provided `--installer-template` (full path, or a name
 * under a templates/installer/ dir). Only consulted when the user
 * passes --installer-template; there is no implicit default installer.
 */
async function resolveInstallerArg(installer: string): Promise<string> {
  const asPath = path.resolve(installer);
  if (await fs.pathExists(asPath)) return asPath;
  const packageRoot = path.join(__dirname, '..', '..');
  const candidates = [
    path.join(packageRoot, 'templates', 'installer', installer),
    path.join(process.cwd(), 'templates', 'installer', installer),
    path.join(
      packageRoot,
      '..',
      'nativefier-templates',
      'installer',
      installer,
    ),
    path.join(sharedCacheRoot(), 'templates', 'installer', installer),
    path.join(sharedCacheRoot(), 'templates-repo', 'installer', installer),
  ];
  for (const candidate of candidates) {
    if (await fs.pathExists(candidate)) return candidate;
  }
  throw new Error(
    `Installer template "${installer}" not found. Searched: ${asPath}, ${candidates.join(', ')}. ` +
      'Pass a full path or a name from a templates/installer/ directory (e.g. helix-modernxp).',
  );
}

function getOSRunHelp(platform?: string): string {
  if (platform === 'win32') return `the contained .exe file or installer.`;
  if (platform === 'linux') {
    return `the contained installer/binary. For .desktop integration, see "linux .desktop file" help online.`;
  }
  if (platform === 'darwin') return `the app bundle or dmg installer.`;
  return '';
}

export async function buildNativefierApp(
  rawOptions: RawOptions,
): Promise<string> {
  if (rawOptions.quiet) {
    log.setLevel('silent');
  }

  log.warn(
    '\n\n    Hi! This is Taurifier (HELIX Origin revival of the archived Nativefier).\n' +
      '    Same CLI usage as always — now building with Tauri v2.\n\n',
  );

  log.info('\nProcessing options...');
  const finalOutDirectory = rawOptions.out ?? process.cwd();
  const options = await getOptions(rawOptions);
  log.debug('options', options);

  const platform = options.packager.platform ?? process.platform;
  const arch = options.packager.arch ?? process.arch;
  const triple = targetTriple(platform, arch);

  const { appDir: templateDir, installerDir: pairedInstallerDir } =
    await resolveTemplate(options.packager.appTemplate);
  const installerDir = options.packager.installerTemplate
    ? await resolveInstallerArg(options.packager.installerTemplate)
    : (pairedInstallerDir ??
      // Default installer template: the bundled generic `stock`
      // template, mirroring how the bundled app template is the
      // default when no --app-template is given. The branded
      // helix-modernxp template applies only when explicitly passed.
      path.join(__dirname, '..', '..', 'templates', 'installer', 'stock'));
  const templateConf = path.join(templateDir, 'src-tauri', 'tauri.conf.json');
  if (!(await fs.pathExists(templateConf))) {
    throw new Error(
      `Tauri template at ${templateDir} is missing src-tauri/tauri.conf.json. ` +
        'Pass --app-template pointing at a Tauri v2 app template, or omit it to use the bundled template.',
    );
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
  await prepareTauriApp(templateDir, workspace, options, installerDir);

  log.info('\nInstalling frontend dependencies (cached by npm)...');
  await run(process.execPath, [npmCliScript(), 'install'], workspace, env);

  await applyIcon(options, workspace, env);

  const appName = options.packager.name ?? 'APP';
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
  const buildArgs = ['build'];
  if (options.packager.skipBundle) {
    buildArgs.push('--no-bundle');
  } else {
    buildArgs.push(
      '--bundles',
      options.packager.bundleTargets ?? defaultBundleTargets(platform),
    );
  }
  if (triple !== hostTriple()) buildArgs.push('--target', triple);
  await run(
    process.execPath,
    [tauriCliScript(workspace), ...buildArgs],
    workspace,
    env,
  );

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
