import * as crypto from 'crypto';
import * as fs from 'fs-extra';
import * as path from 'path';

import * as log from 'loglevel';

import { AppOptions } from '../../shared/src/options/model';
import { DEFAULT_APP_NAME } from '../constants';
import { parseJson } from '../utils/parseUtils';

/**
 * Use a basic 6-character hash to prevent collisions. The hash is deterministic url & name,
 * so that an upgrade (same URL) of an app keeps using the same appData folder.
 * Warning! Changing this normalizing & hashing will change the way appNames are generated,
 *          changing appData folder, and users will get logged out of their apps after an upgrade.
 */
export function normalizeAppName(appName: string, url: string): string {
  const hash = crypto.createHash('md5');
  hash.update(url);
  const postFixHash = hash.digest('hex').substring(0, 6);
  const normalized = appName
    .toLowerCase()
    .replace(/[,:.]/g, '')
    .replace(/[\s_]/g, '-');
  return `${normalized}-nativefier-${postFixHash}`;
}

/** Kebab-case binary/crate-safe name derived from the app name. */
export function slugifyBinaryName(appName: string): string {
  const slug = appName
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) return 'nativefier-app';
  return /^[a-z]/.test(slug) ? slug : `app-${slug}`;
}

/** Reverse-domain identifier, stable per app name+URL unless overridden. */
export function deriveIdentifier(options: AppOptions): string {
  if (options.packager.identifier) return options.packager.identifier;
  const normalized = normalizeAppName(
    options.packager.name ?? DEFAULT_APP_NAME,
    options.packager.targetUrl,
  ).replace(/[^a-zA-Z0-9-]/g, '-');
  const segment = /^[a-zA-Z]/.test(normalized)
    ? normalized
    : `app-${normalized}`;
  return `dev.helix.nativefier.${segment}`;
}

/** Embed arbitrary source text in a Rust raw string literal. */
export function rustRawStringLiteral(content: string): string {
  let hashes = 1;
  while (content.includes(`"${'#'.repeat(hashes)}`)) hashes++;
  const marks = '#'.repeat(hashes);
  return `r${marks}"${content}"${marks}`;
}

/**
 * Concatenate --inject files into one initialization script: JS verbatim,
 * CSS wrapped in a style-element injection (mirrors the old template).
 */
export function buildInjectScript(srcs: string[] | undefined): string {
  if (!srcs || srcs.length === 0) return '';
  const parts: string[] = [];
  for (const src of srcs) {
    if (!fs.existsSync(src)) {
      throw new Error(
        `File ${src} not found. Note that Nativefier expects *local* files, not URLs.`,
      );
    }
    const ext = path.extname(src).toLowerCase();
    const content = fs.readFileSync(src, 'utf8');
    if (ext === '.js') {
      parts.push(content);
    } else if (ext === '.css') {
      parts.push(
        `(()=>{const s=document.createElement('style');s.textContent=${JSON.stringify(content)};(document.head||document.documentElement).appendChild(s);})();`,
      );
    } else {
      log.warn('Skipping unsupported injection file', src);
    }
  }
  return parts.join('\n;\n');
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ...target };
  for (const [key, value] of Object.entries(source)) {
    const existing = out[key];
    out[key] =
      isRecord(existing) && isRecord(value)
        ? deepMerge(existing, value)
        : value;
  }
  return out;
}

/** Options baked into the Tauri template as nativefier-options.json. */
export function pickTauriOptions(options: AppOptions): Record<string, unknown> {
  const n = options.nativefier;
  return {
    accessibilityPrompt: n.accessibilityPrompt,
    alwaysOnTop: n.alwaysOnTop,
    backgroundColor: n.backgroundColor,
    basicAuthPassword: n.basicAuthPassword,
    basicAuthUsername: n.basicAuthUsername,
    blockExternalUrls: n.blockExternalUrls,
    bounce: n.bounce,
    clearCache: n.clearCache,
    counter: n.counter,
    crashReporter: n.crashReporter,
    disableContextMenu: n.disableContextMenu,
    disableDevTools: n.disableDevTools,
    disableGpu: n.disableGpu,
    diskCacheSize: n.diskCacheSize,
    downloadsEnabled: n.downloadsEnabled,
    saveAs: n.saveAs ?? false,
    enableEs3Apis: n.enableEs3Apis,
    fastQuit: n.fastQuit,
    fullScreen: n.fullScreen,
    globalShortcuts: n.globalShortcuts,
    height: n.height,
    hideWindowFrame: n.hideWindowFrame,
    ignoreCertificate: n.ignoreCertificate,
    ignoreGpuBlacklist: n.ignoreGpuBlacklist,
    insecure: n.insecure,
    internalUrls: n.internalUrls,
    lang: n.lang,
    maximize: n.maximize,
    maxHeight: n.maxHeight,
    maxWidth: n.maxWidth,
    minHeight: n.minHeight,
    minWidth: n.minWidth,
    name: options.packager.name ?? DEFAULT_APP_NAME,
    processEnvs: n.processEnvs,
    proxy: n.proxy,
    proxyRules: n.proxyRules,
    showMenuBar: n.showMenuBar,
    singleInstance: n.singleInstance,
    strictInternalUrls: n.strictInternalUrls,
    systemBrowserAuth: n.systemBrowserAuth,
    targetUrl: options.packager.targetUrl,
    titleBarStyle: n.titleBarStyle,
    tray: n.tray,
    width: n.width,
    x: n.x,
    y: n.y,
    zoom: n.zoom,
  };
}

const EXCLUDED_TEMPLATE_DIRS = new Set([
  'node_modules',
  'dist',
  'target',
  'gen',
  '.git',
]);

/**
 * Copy the Tauri template into the build workspace and bake generated
 * per-app config into it (options json, inject script, tauri.conf,
 * binary name).
 */
export async function prepareTauriApp(
  src: string,
  dest: string,
  options: AppOptions,
  installerDir?: string,
): Promise<void> {
  log.debug(`Copying tauri template from ${src} to ${dest}`);
  try {
    await fs.copy(src, dest, {
      filter: (srcPath: string) => {
        const rel = path.relative(src, srcPath);
        if (!rel) return true;
        return !rel
          .split(path.sep)
          .some((segment) => EXCLUDED_TEMPLATE_DIRS.has(segment));
      },
    });
  } catch (err: unknown) {
    const wrapped = new Error(
      `Error copying tauri template from ${src} to temp dir ${dest}. Error: ${
        (err as Error).message
      }`,
    );
    (wrapped as { cause?: unknown }).cause = err;
    throw wrapped;
  }

  const tauriDir = path.join(dest, 'src-tauri');

  const optionsPath = path.join(tauriDir, 'nativefier-options.json');
  const picked = pickTauriOptions(options);
  log.debug(`Writing tauri options to ${optionsPath}`, picked);
  await fs.writeFile(optionsPath, JSON.stringify(picked, null, 2));

  const inject = buildInjectScript(options.nativefier.inject);
  const injectPath = path.join(tauriDir, 'src', 'generated_inject.rs');
  await fs.ensureDir(path.dirname(injectPath));
  await fs.writeFile(
    injectPath,
    `//! Written by the nativefier builder for each generated app.\npub const INJECT_SCRIPT: &str = ${rustRawStringLiteral(inject)};\n`,
  );

  // tauri.conf.json: identity/version + user --tauri-options merge.
  const confPath = path.join(tauriDir, 'tauri.conf.json');
  const conf: Record<string, unknown> =
    parseJson<Record<string, unknown>>(await fs.readFile(confPath, 'utf8')) ??
    {};
  if (Object.keys(conf).length === 0) {
    throw new Error(`Could not parse tauri.conf.json at ${confPath}`);
  }
  conf.productName = options.packager.name ?? DEFAULT_APP_NAME;
  conf.version =
    options.packager.appVersion ?? options.packager.buildVersion ?? '0.1.0';
  conf.identifier = deriveIdentifier(options);
  const bundle = isRecord(conf.bundle) ? { ...conf.bundle } : {};
  if (options.packager.installMode) {
    const windows = isRecord(bundle.windows) ? { ...bundle.windows } : {};
    const nsis = isRecord(windows.nsis) ? { ...windows.nsis } : {};
    nsis.installMode = options.packager.installMode;
    windows.nsis = nsis;
    bundle.windows = windows;
  }
  if (options.packager.signingIdentity) {
    const macOS = isRecord(bundle.macOS) ? { ...bundle.macOS } : {};
    macOS.signingIdentity = options.packager.signingIdentity;
    bundle.macOS = macOS;
  }
  // Custom installer UI from the template bundle's installer/ dir:
  // copied into src-tauri/windows/ and wired into the NSIS config
  // (template.nsi → nsis.template, hooks.nsh/.nsi → nsis.installerHooks).
  // --tauri-options merging below can still override these.
  if (installerDir && (await fs.pathExists(installerDir))) {
    const windowsDir = path.join(tauriDir, 'windows');
    await fs.ensureDir(windowsDir);
    await fs.copy(installerDir, windowsDir, { overwrite: true });
    const windows = isRecord(bundle.windows) ? { ...bundle.windows } : {};
    const nsis = isRecord(windows.nsis) ? { ...windows.nsis } : {};
    for (const hookName of ['hooks.nsh', 'hooks.nsi']) {
      if (await fs.pathExists(path.join(windowsDir, hookName))) {
        nsis.installerHooks = `./windows/${hookName}`;
        break;
      }
    }
    if (await fs.pathExists(path.join(windowsDir, 'template.nsi'))) {
      nsis.template = './windows/template.nsi';
    }
    if (await fs.pathExists(path.join(windowsDir, 'header.bmp'))) {
      nsis.headerImage = './windows/header.bmp';
    }
    if (await fs.pathExists(path.join(windowsDir, 'sidebar.bmp'))) {
      nsis.sidebarImage = './windows/sidebar.bmp';
    }
    windows.nsis = nsis;
    bundle.windows = windows;
  }
  conf.bundle = bundle;
  const merged = options.packager.tauriOptions
    ? deepMerge(conf, options.packager.tauriOptions)
    : conf;
  await fs.writeFile(confPath, JSON.stringify(merged, null, 2));

  // Binary/crate name from the app name (end-user visible .exe/app name).
  // Only rewritten for templates using our placeholder package name;
  // foreign templates keep their own crate name.
  const cargoPath = path.join(tauriDir, 'Cargo.toml');
  if (!(await fs.pathExists(cargoPath))) return;
  const cargo = await fs.readFile(cargoPath, 'utf8');
  const binaryName = slugifyBinaryName(
    options.packager.name ?? DEFAULT_APP_NAME,
  );
  const updatedCargo = cargo.replace(
    /^name = "nativefier-app"$/m,
    `name = "${binaryName}"`,
  );
  if (updatedCargo !== cargo) await fs.writeFile(cargoPath, updatedCargo);
}
