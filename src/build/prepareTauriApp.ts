import * as crypto from 'crypto';
import * as fs from 'fs-extra';
import * as path from 'path';

import * as log from 'loglevel';

import { AppOptions } from '../../shared/src/options/model';
import { resolveAppName } from '../constants';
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
  return `${normalized}-app-${postFixHash}`;
}

/** Kebab-case binary/crate-safe name derived from the app name. */
export function slugifyBinaryName(appName: string): string {
  const slug = appName
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, '-')
    .replace(/^-+|-+$/g, '');
  if (!slug) return 'app';
  return /^[a-z]/.test(slug) ? slug : `app-${slug}`;
}

/** Reverse-domain identifier, stable per app name+URL unless overridden. */
export function deriveIdentifier(options: AppOptions): string {
  if (options.packager.identifier) return options.packager.identifier;
  const normalized = normalizeAppName(
    resolveAppName(options.packager.name, options.packager.targetUrl),
    options.packager.targetUrl,
  ).replace(/[^a-zA-Z0-9-]/g, '-');
  const segment = /^[a-zA-Z]/.test(normalized)
    ? normalized
    : `app-${normalized}`;
  return `dev.helix.taurifier.${segment}`;
}

/** Embed arbitrary source text in a Rust raw string literal. */
export function rustRawStringLiteral(content: string): string {
  let hashes = 1;
  while (content.includes(`"${'#'.repeat(hashes)}`)) hashes++;
  const marks = '#'.repeat(hashes);
  return `r${marks}"${content}"${marks}`;
}

/** Serialize CSS text safely for embedding inside a JS template literal
 *  (escapes line separators and angle brackets to satisfy static analysis). */
function safeStyleLiteral(css: string): string {
  return JSON.stringify(css)
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e');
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
        `File ${src} not found. Note that Taurifier expects *local* files, not URLs.`,
      );
    }
    const ext = path.extname(src).toLowerCase();
    const content = fs.readFileSync(src, 'utf8');
    if (ext === '.js') {
      parts.push(content);
    } else if (ext === '.css') {
      parts.push(
        `(()=>{const s=document.createElement('style');s.textContent=${safeStyleLiteral(content)};(document.head||document.documentElement).appendChild(s);})();`,
      );
    } else {
      log.warn('Skipping unsupported injection file', src);
    }
  }
  return parts.join('\n;\n');
}

/**
 * Parse AdBlock-style rules files (Nativefier delivery model):
 * cosmetic `##selector` rules become one userstyle CSS block;
 * `||` network rules are stamped for main-frame navigation
 * blocking in the runtime. Domain-scoped cosmetic rules apply
 * only when their domain matches the target host.
 */
export function parseAdguardRules(
  contents: string[],
  targetUrl: string,
): { css: string; networkRules: string[] } {
  let host: string;
  try {
    host = new URL(targetUrl).hostname.toLowerCase();
  } catch {
    host = '';
  }
  const hideSelectors: string[] = [];
  const networkRules: string[] = [];
  for (const content of contents) {
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('!')) continue;
      const exceptionCosmetic = line.indexOf('#@#');
      const cosmetic = line.indexOf('##');
      if (exceptionCosmetic !== -1) continue; // unhide rules: not applied
      if (cosmetic !== -1) {
        const domainPart = line.slice(0, cosmetic).toLowerCase();
        const selector = line.slice(cosmetic + 2).trim();
        if (!selector || selector.startsWith('+')) continue; // scriptlets unsupported
        if (
          domainPart &&
          !(host === domainPart || host.endsWith(`.${domainPart}`))
        ) {
          continue;
        }
        hideSelectors.push(selector);
        continue;
      }
      if (line.startsWith('#')) continue;
      networkRules.push(line);
    }
  }
  const css = hideSelectors
    .map((s) => `${s}{display:none!important}`)
    .join('\n');
  return { css, networkRules };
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

/** Options baked into the Tauri template as taurifier-options.json. */
export function pickTauriOptions(options: AppOptions): Record<string, unknown> {
  const n = options.taurifier;
  return {
    accessibilityPrompt: n.accessibilityPrompt,
    adguardEnabled: n.adguardEnabled ?? false,
    adguardRules: n.adguardRules ?? null,
    adguardSupplement: n.adguardSupplement ?? null,
    alwaysOnTop: n.alwaysOnTop,
    autostart: n.autostart,
    discordRpc: n.discordRpc ?? null,
    protocol: n.protocol ?? null,
    updater: n.updater ?? null,
    backgroundColor: n.backgroundColor,
    blockExternalUrls: n.blockExternalUrls,
    bookmarksMenu: n.bookmarksMenu ?? null,
    browserExtensions: n.browserExtensions ?? null,
    cloudflare: n.cloudflare,
    bounce: n.bounce,
    clearCache: n.clearCache,
    counter: n.counter,
    crashReporter: n.crashReporter,
    disableContextMenu: n.disableContextMenu,
    disableDevTools: n.disableDevTools,
    disableGpu: n.disableGpu,
    diskCacheSize: n.diskCacheSize,
    fileDownloadOptions: n.fileDownloadOptions ?? null,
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
    name: resolveAppName(options.packager.name, options.packager.targetUrl),
    portable: options.packager.portable,
    processEnvs: n.processEnvs,
    proxy: n.proxy,
    proxyRules: n.proxyRules,
    showMenuBar: n.showMenuBar,
    singleInstance: n.singleInstance,
    strictInternalUrls: n.strictInternalUrls,
    targetUrl: options.packager.targetUrl,
    theme: n.theme,
    titleBarStyle: n.titleBarStyle,
    tray: n.tray,
    width: n.width,
    x: n.x,
    y: n.y,
    zoom: n.zoom,
  };
}

// NOTE: 'dist' is intentionally NOT excluded — templates may ship a
// prebuilt frontend with a hash stamp (scripts/build-frontend.mjs
// hash-gates rebuilds on frontend inputs), letting release legs reuse
// one frontend build instead of rebuilding per leg/workspace.
const EXCLUDED_TEMPLATE_DIRS = new Set([
  'node_modules',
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

  // User-provided --template: the template's own frontend files
  // are used as-is (no framework fragment stamping). Otherwise:
  // Scripted framework control — the builder ships NO complete app
  // templates. One canonical Rust core (template/app/src-tauri —
  // the single template root shared with --scaffold) serves every
  // wrap; the frontend scaffold is stamped from
  // template/frameworks/<name>/ fragments (default `vanilla`, the Tauri v2
  // default). The generated workspace is the user's to redesign.
  if (options.packager.template) {
    log.debug(
      `Using user-provided template at ${src}; skipping framework scaffold.`,
    );
    // Templates built on Taurifier methods may depend on the
    // bundled taurifier-adblock crate via a relative path dep
    // (../adblock). Own-repo templates don't vendor the crate —
    // copy the builder's bundled crate into the workspace so the
    // path dep resolves without pulling from anywhere else.
    const cargoTomlPath = path.join(dest, 'src-tauri', 'Cargo.toml');
    const destAdblock = path.join(dest, 'adblock');
    if (
      (await fs.pathExists(cargoTomlPath)) &&
      !(await fs.pathExists(destAdblock)) &&
      (await fs.readFile(cargoTomlPath, 'utf8')).includes('taurifier-adblock')
    ) {
      const crateSrc = path.join(
        __dirname,
        '..',
        '..',
        'template',
        'app',
        'adblock',
      );
      await fs.copy(crateSrc, destAdblock, {
        filter: (p: string) =>
          !p.split(path.sep).some((seg) => EXCLUDED_TEMPLATE_DIRS.has(seg)),
      });
      log.debug(`Copied bundled taurifier-adblock crate into workspace.`);
    }
    // Self-build readiness for the packaging-supported pattern
    // (warning only — a CLI-driven --template build works without
    // these, and the devDependency pattern itself is optional: a
    // self-build may resolve a global Taurifier or stock Tauri
    // tooling instead). The pattern: package.json carries the
    // taurifier devDep + a build:app script, scripts/build-app.mjs
    // invokes the builder with --template pointing at itself, and
    // .npmrc routes the scope to GitHub Packages (NODE_AUTH_TOKEN
    // from env).
    const missing: string[] = [];
    const tmplPkgPath = path.join(dest, 'package.json');
    if (!(await fs.pathExists(tmplPkgPath))) {
      missing.push('package.json');
    } else {
      const tmplPkg =
        parseJson<Record<string, unknown>>(
          await fs.readFile(tmplPkgPath, 'utf8'),
        ) ?? {};
      const tmplDeps = {
        ...(isRecord(tmplPkg.dependencies) ? tmplPkg.dependencies : {}),
        ...(isRecord(tmplPkg.devDependencies) ? tmplPkg.devDependencies : {}),
      };
      if (!('@helix-origin-dev/taurifier' in tmplDeps)) {
        missing.push(
          '@helix-origin-dev/taurifier devDependency in package.json',
        );
      }
      const tmplScripts = isRecord(tmplPkg.scripts) ? tmplPkg.scripts : {};
      if (!('build:app' in tmplScripts)) {
        missing.push('"build:app" script in package.json');
      }
    }
    if (!(await fs.pathExists(path.join(dest, 'scripts', 'build-app.mjs')))) {
      missing.push('scripts/build-app.mjs');
    }
    if (!(await fs.pathExists(path.join(dest, '.npmrc')))) {
      missing.push('.npmrc (GitHub Packages scope registry)');
    }
    if (missing.length > 0) {
      log.warn(
        `Template lacks parts of the packaging-supported self-build pattern (missing: ${missing.join(', ')}). This build proceeds regardless — the devDependency pattern is optional (a global Taurifier or stock Tauri tooling can build the template itself) — see the templates guide.`,
      );
    }
  }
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
  if (!options.packager.template) {
    for (const entry of [
      'src',
      'index.html',
      'package.json',
      'package-lock.json',
      'svelte.config.js',
      'vite.config.ts',
      'vite.config.js',
      'tsconfig.json',
    ]) {
      await fs.remove(path.join(dest, entry));
    }
  }
  if (!options.packager.template) {
    await fs.copy(fragment, dest);
    log.debug(`Applied ${framework} framework scaffold to workspace`);
  }

  const tauriDir = path.join(dest, 'src-tauri');

  // AdGuard rules: cosmetic -> userstyle inject; network rules are
  // stamped into taurifier-options.json for runtime navigation blocking.
  let adguardCss = '';
  if (options.taurifier.adguard?.length) {
    const contents = options.taurifier.adguard.map((src) => {
      if (!fs.existsSync(src)) {
        throw new Error(
          `AdGuard rules file ${src} not found. Note that Taurifier expects *local* files, not URLs.`,
        );
      }
      return fs.readFileSync(src, 'utf8');
    });
    const parsed = parseAdguardRules(contents, options.packager.targetUrl);
    adguardCss = parsed.css;
    options.taurifier.adguardRules = parsed.networkRules;
    // Proper engine (template/app/adblock crate): enabling --adguard turns on
    // the bundled EasyList+EasyPrivacy+HELIX supplement base; the
    // raw file contents layer on top as supplemental rules.
    options.taurifier.adguardEnabled = true;
    options.taurifier.adguardSupplement = contents;
    log.debug(
      `AdGuard: ${parsed.networkRules.length} network rules, ${adguardCss ? 'cosmetic userstyle' : 'no cosmetic rules'}`,
    );
  }

  // Browser extensions: copy unpacked extension dirs into the
  // workspace and stamp bundle.resources so the runtime can pass
  // them to WebView2 (best-effort; see window.rs).
  const extensionNames: string[] = [];
  if (options.taurifier.browserExtensions?.length) {
    for (const src of options.taurifier.browserExtensions) {
      if (!(await fs.pathExists(src))) {
        throw new Error(
          `Browser extension ${src} not found. Note that Taurifier expects *local* directories, not URLs.`,
        );
      }
      const name = path.basename(src.replace(/[\\/]+$/, ''));
      if (!(await fs.pathExists(path.join(src, 'manifest.json')))) {
        log.warn(
          `Browser extension ${src} has no manifest.json; copying anyway.`,
        );
      }
      await fs.copy(src, path.join(dest, 'extensions', name), {
        overwrite: true,
        filter: (p: string) =>
          !p.split(path.sep).some((seg) => EXCLUDED_TEMPLATE_DIRS.has(seg)),
      });
      extensionNames.push(name);
    }
    options.taurifier.browserExtensions = extensionNames;
  }

  const optionsPath = path.join(tauriDir, 'taurifier-options.json');
  const picked = pickTauriOptions(options);
  log.debug(`Writing tauri options to ${optionsPath}`, picked);
  await fs.writeFile(optionsPath, JSON.stringify(picked, null, 2));

  const injectParts = [buildInjectScript(options.taurifier.inject)];
  if (adguardCss) {
    injectParts.push(
      `(()=>{const s=document.createElement('style');s.textContent=${safeStyleLiteral(adguardCss)};(document.head||document.documentElement).appendChild(s);})();`,
    );
  }
  const inject = injectParts.filter(Boolean).join('\n;\n');
  const injectPath = path.join(tauriDir, 'src', 'generated_inject.rs');
  await fs.ensureDir(path.dirname(injectPath));
  await fs.writeFile(
    injectPath,
    `//! Written by the taurifier builder for each generated app.\npub const INJECT_SCRIPT: &str = ${rustRawStringLiteral(inject)};\n`,
  );

  // tauri.conf.json: identity/version + user --tauri-options merge.
  const confPath = path.join(tauriDir, 'tauri.conf.json');
  const conf: Record<string, unknown> =
    parseJson<Record<string, unknown>>(await fs.readFile(confPath, 'utf8')) ??
    {};
  if (Object.keys(conf).length === 0) {
    throw new Error(`Could not parse tauri.conf.json at ${confPath}`);
  }
  // User templates are the source of truth for identity: preserve
  // their conf productName/version/identifier unless the matching
  // CLI arg was explicitly given. (Deriving a fresh identifier per
  // build silently forks app-data identity away from standalone
  // `tauri build` runs of the same template — fresh settings/login
  // on every builder-produced install.)
  const isUserTemplate = Boolean(options.packager.template);
  const confProductName =
    typeof conf.productName === 'string' ? conf.productName : undefined;
  const confVersion =
    typeof conf.version === 'string' ? conf.version : undefined;
  const confIdentifier =
    typeof conf.identifier === 'string' ? conf.identifier : undefined;
  conf.productName =
    options.packager.name ??
    (isUserTemplate ? confProductName : undefined) ??
    resolveAppName(options.packager.name, options.packager.targetUrl);
  conf.version =
    options.packager.appVersion ??
    options.packager.buildVersion ??
    (isUserTemplate ? confVersion : undefined) ??
    '0.1.0';
  conf.identifier =
    options.packager.identifier ??
    (isUserTemplate ? confIdentifier : undefined) ??
    deriveIdentifier(options);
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
  // Installers are the stock Tauri v2 bundle installers (no custom
  // installer-template arg); users customize via the generated app.
  // Integration plugins stamped from dedicated args (overridable via
  // --tauri-options below): deep-link schemes + updater artifacts.
  const plugins = isRecord(conf.plugins) ? { ...conf.plugins } : {};
  if (options.taurifier.protocol?.length) {
    plugins.deepLink = {
      desktop: { schemes: [...options.taurifier.protocol] },
    };
  }
  if (options.taurifier.updater) {
    plugins.updater = { ...options.taurifier.updater };
    bundle.createUpdaterArtifacts = true;
  }
  if (options.taurifier.browserExtensions?.length) {
    const resources = Array.isArray(bundle.resources)
      ? [...(bundle.resources as string[])]
      : [];
    if (!resources.includes('extensions')) resources.push('extensions');
    bundle.resources = resources;
  }
  conf.plugins = plugins;
  conf.bundle = bundle;

  // Capabilities: beneficial-plugin permissions are in the template
  // by default; stamp the arg-gated ones (autostart / deep-link /
  // updater) only when their args are present.
  const capPath = path.join(tauriDir, 'capabilities', 'default.json');
  if (await fs.pathExists(capPath)) {
    const cap = parseJson<Record<string, unknown>>(
      await fs.readFile(capPath, 'utf8'),
    );
    if (cap) {
      const perms = new Set(
        Array.isArray(cap.permissions) ? (cap.permissions as string[]) : [],
      );
      if (options.taurifier.autostart) perms.add('autostart:default');
      if (options.taurifier.protocol?.length) perms.add('deep-link:default');
      if (options.taurifier.updater) perms.add('updater:default');
      cap.permissions = [...perms];
      await fs.writeFile(capPath, JSON.stringify(cap, null, 2));
    }
  }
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
    resolveAppName(options.packager.name, options.packager.targetUrl),
  );
  const updatedCargo = cargo.replace(
    /^name = "taurifier-app"\r?$/m,
    `name = "${binaryName}"`,
  );
  if (updatedCargo !== cargo) await fs.writeFile(cargoPath, updatedCargo);
}
