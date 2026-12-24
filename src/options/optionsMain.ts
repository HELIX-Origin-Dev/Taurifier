import * as fs from 'fs';
import * as path from 'path';

import * as log from 'loglevel';
import { parse as parseYaml } from 'yaml';

// package.json is `require`d to let tsc strip the `src` folder by determining
// baseUrl=src. A static import would prevent that and cause an ugly extra `src` folder in `lib`
/* eslint-disable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-require-imports */
const packageJson: {
  name: string;
  version: string;
} = require('../../package.json');
/* eslint-enable @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-require-imports */
import { inferPlatform, inferArch } from '../infer/inferOs';
import { asyncConfig } from './asyncConfig';
import {
  AppOptions,
  BookmarkItem,
  FileDownloadOptions,
  GlobalShortcut,
  RawOptions,
  UpdaterOptions,
} from '../../shared/src/options/model';
import { normalizeUrl } from './normalizeUrl';
import { parseJson } from '../utils/parseUtils';
import { getTempDir } from '../helpers/helpers';

function parseFileDownloadOptions(
  raw: string | FileDownloadOptions | undefined,
): FileDownloadOptions | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === 'string') return parseJson<FileDownloadOptions>(raw);
  return raw;
}

type CatalogEntry = {
  id?: string;
  name?: string;
  url?: string | null;
  options?: Record<string, unknown>;
  inject?: string[];
};

const CATALOG_COMBINED_URL = 'https://taurifier.helix-origin.club/index.json';
const CATALOG_RAW_BASE =
  'https://raw.githubusercontent.com/HELIX-Origin-Dev/taurifier-catalog/main';

const KNOWN_RAW_KEYS = new Set([
  'adguard', 'adguardEnabled', 'alwaysOnTop', 'appVersion', 'arch', 'autostart', 'backgroundColor',
  'blockExternalUrls', 'browserExtensions',
  'bookmarksMenu', 'bounce', 'buildVersion', 'bundleTargets', 'tauriConfig', 'tauriMerge', 'clearCache',
  'cloudflare',
  'counter', 'crashReporter', 'disableContextMenu', 'disableDevTools',
  'discordRpc', 'diskCacheSize', 'enableEs3Apis', 'fastQuit',
  'fileDownloadOptions', 'framework', 'fullScreen', 'globalShortcuts',
  'height', 'hideWindowFrame', 'icon', 'identifier', 'ignoreCertificate',
  'ignoreGpuBlacklist', 'inject', 'insecure', 'installMode', 'internalUrls',
  'lang', 'maxHeight', 'maximize', 'maxWidth', 'minHeight', 'minWidth',
  'name', 'out', 'overwrite', 'platform', 'portable', 'processEnvs',
  'protocol', 'proxy', 'proxyRules', 'quiet', 'showMenuBar',
  'signingIdentity', 'singleInstance', 'strictInternalUrls', 'template',
  'targetUrl', 'tauriOptions', 'theme',
  'titleBarStyle', 'tray', 'updater', 'verbose', 'width', 'x', 'y', 'zoom',
]);

/** Electron-only catalogue keys: removed outright (Tauri v2 webviews
 * provide these natively — stock UA, native pop-out windows, platform
 * DRM — so the forcing keys have no Taurifier equivalent). */
const ELECTRON_ONLY_KEYS = new Set([
  'userAgent',
  'browserwindowOptions',
  'widevine',
]);

function sanitizeCatalogOptions(
  options: Record<string, unknown> | undefined,
  source: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(options ?? {})) {
    if (ELECTRON_ONLY_KEYS.has(key)) {
      log.debug(`Dropping Electron-only catalogue key "${key}" from ${source}.`);
    } else if (KNOWN_RAW_KEYS.has(key)) {
      out[key] = value;
    } else {
      log.warn(
        `Catalogue/options-file key "${key}" from ${source} is not a Taurifier option and will be ignored.`,
      );
    }
  }
  return out;
}

async function fetchJsonLoose(url: string): Promise<unknown> {
  const res = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(
    () => null,
  );
  if (!res || !res.ok) return null;
  return res.json().catch(() => null);
}

async function loadCatalogEntry(id: string): Promise<CatalogEntry> {
  const findIn = (entries: CatalogEntry[]): CatalogEntry | undefined =>
    entries.find((e) => e.id === id);
  const combined = (await fetchJsonLoose(CATALOG_COMBINED_URL)) as {
    indexes?: { catalog?: { items?: CatalogEntry[] } };
  } | null;
  const fromCombined = findIn(combined?.indexes?.catalog?.items ?? []);
  if (fromCombined) return fromCombined;
  for (const file of ['index.json', 'catalog.json']) {
    const raw = (await fetchJsonLoose(`${CATALOG_RAW_BASE}/${file}`)) as {
      entries?: CatalogEntry[];
    } | null;
    const hit = findIn(raw?.entries ?? []);
    if (hit) return hit;
  }
  // Per-app profile files: profiles/<id>.yml|yaml|json (flat
  // programmatic-API RawOptions shape, optionally nested under
  // `options`), then <id>.yml|yaml|json at the repo root.
  for (const rel of [
    `profiles/${id}.yml`,
    `profiles/${id}.yaml`,
    `profiles/${id}.json`,
    `${id}.yml`,
    `${id}.yaml`,
    `${id}.json`,
  ]) {
    const res = await fetch(`${CATALOG_RAW_BASE}/${rel}`, {
      signal: AbortSignal.timeout(10000),
    }).catch(() => null);
    if (!res || !res.ok) continue;
    const text = await res.text().catch(() => '');
    if (!text) continue;
    try {
      const parsed = rel.endsWith('.json')
        ? (JSON.parse(text) as Record<string, unknown>)
        : (parseYaml(text) as Record<string, unknown>);
      if (parsed && typeof parsed === 'object') {
        return { ...parsed, id } as CatalogEntry;
      }
    } catch (err) {
      log.warn(`Could not parse catalogue profile ${rel}: ${String(err)}`);
    }
  }
  throw new Error(
    `Catalogue profile "${id}" not found in the combined index or taurifier-catalog (profiles/<id>.yml|json).`,
  );
}

/**
 * Precedence: explicit CLI args > --config > --options-file >
 * --catalog entry.
 * Catalogue entries supply target URL, name, options and remote
 * inject files (the site fixes that make the wrap work natively).
 *
 * --config is the consolidated build config: one JSON file whose
 * top-level builder keys (platform, arch, bundleTargets, ...)
 * merge like an options file, plus an optional `tauri` object
 * carrying the Tauri merge config (e.g. Windows signing). A file
 * with neither builder keys nor a `tauri` object is treated as a
 * plain Tauri merge config (legacy --config behavior).
 */
async function applyCatalogAndOptionsFile(
  input: RawOptions,
): Promise<RawOptions> {
  const base: Record<string, unknown> = {};
  let remoteInjects: string[] = [];
  let catalogAdguard: string[] = [];

  const catalogId = input.catalogue ?? input.catalog;
  if (catalogId) {
    const entry = await loadCatalogEntry(catalogId);
    // Profiles are programmatic-API shaped: either nested `options`
    // or a flat RawOptions object (targetUrl + option keys at top level).
    const flat: Record<string, unknown> = {};
    for (const key of KNOWN_RAW_KEYS) {
      if (key in entry) flat[key] = (entry as Record<string, unknown>)[key];
    }
    Object.assign(
      base,
      sanitizeCatalogOptions(flat, `--catalogue ${catalogId}`),
      sanitizeCatalogOptions(entry.options, `--catalogue ${catalogId}`),
    );
    const entryUrl = entry.url ?? (entry as { targetUrl?: string }).targetUrl;
    if (entryUrl) base.targetUrl = entryUrl;
    if (entry.name) base.name = entry.name;
    remoteInjects = entry.inject ?? [];
    catalogAdguard = (base.adguard as string[] | undefined) ?? [];
  }

  if (input.optionsFile) {
    const parsed = parseJson<Record<string, unknown>>(
      fs.readFileSync(input.optionsFile).toString(),
    );
    const nested =
      parsed && typeof parsed.options === 'object' && parsed.options !== null
        ? (parsed.options as Record<string, unknown>)
        : parsed;
    Object.assign(base, sanitizeCatalogOptions(nested, input.optionsFile));
  }

  if (input.config) {
    const parsed = parseJson<Record<string, unknown>>(
      fs.readFileSync(input.config).toString(),
    );
    const tauriPart =
      parsed && typeof parsed.tauri === 'object' && parsed.tauri !== null
        ? (parsed.tauri as Record<string, unknown>)
        : null;
    const builderPart: Record<string, unknown> = {};
    for (const key of KNOWN_RAW_KEYS) {
      if (parsed && key in parsed) builderPart[key] = parsed[key];
    }
    if (tauriPart || Object.keys(builderPart).length > 0) {
      Object.assign(base, sanitizeCatalogOptions(builderPart, input.config));
      if (tauriPart) base.tauriMerge = tauriPart;
    } else if (parsed) {
      // Legacy plain Tauri merge config file.
      base.tauriMerge = parsed;
    }
  }

  const defined: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (value !== undefined) defined[key] = value;
  }
  const merged = { ...base, ...defined } as RawOptions;

  if (remoteInjects.length > 0) {
    const dir = getTempDir('catalog-injects');
    fs.mkdirSync(dir, { recursive: true });
    const local: string[] = [];
    for (const [i, rel] of remoteInjects.entries()) {
      const url = `${CATALOG_RAW_BASE}/${rel}`;
      const res = await fetch(url, {
        signal: AbortSignal.timeout(10000),
      }).catch(() => null);
      if (!res || !res.ok) {
        log.warn(`Could not fetch catalogue inject ${url}; skipping.`);
        continue;
      }
      const dest = path.join(dir, `${i}-${path.basename(rel)}`);
      fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      local.push(dest);
    }
    merged.inject = [...local, ...(merged.inject ?? [])];
  }

  // Catalogue adguard rule files are fetched like injects (relative
  // paths against the catalog repo); existing local paths pass through.
  if (catalogAdguard.length > 0) {
    const dir = getTempDir('catalog-injects');
    fs.mkdirSync(dir, { recursive: true });
    const localAdguard: string[] = [];
    for (const [i, rel] of catalogAdguard.entries()) {
      if (fs.existsSync(rel)) {
        localAdguard.push(rel);
        continue;
      }
      const url = `${CATALOG_RAW_BASE}/${rel}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(
        () => null,
      );
      if (!res || !res.ok) {
        log.warn(`Could not fetch catalogue adguard rules ${url}; skipping.`);
        continue;
      }
      const dest = path.join(dir, `adguard-${i}-${path.basename(rel)}`);
      fs.writeFileSync(dest, Buffer.from(await res.arrayBuffer()));
      localAdguard.push(dest);
    }
    merged.adguard = [
      ...localAdguard,
      ...((merged.adguard ?? []) as string[]).filter(
        (p) => !catalogAdguard.includes(p),
      ),
    ];
  }
  return merged;
}

/**
 * Process and validate raw user arguments
 */
export async function getOptions(rawOptions: RawOptions): Promise<AppOptions> {
  rawOptions = await applyCatalogAndOptionsFile(rawOptions);
  const options: AppOptions = {
    packager: {
      appVersion: rawOptions.appVersion,
      arch: rawOptions.arch ?? inferArch(),
      buildVersion: rawOptions.buildVersion,
      bundleTargets: rawOptions.bundleTargets,
      tauriConfig: rawOptions.tauriConfig,
      tauriMerge: rawOptions.tauriMerge,
      icon: rawOptions.icon,
      iconUserSupplied: Boolean(rawOptions.icon),
      framework: rawOptions.framework,
      template: rawOptions.template,
      scaffold: rawOptions.scaffold,
      identifier: rawOptions.identifier,
      installMode: rawOptions.installMode,
      name: typeof rawOptions.name === 'string' ? rawOptions.name : '',
      skipBundle: rawOptions.skipBundle ?? false,
      out: rawOptions.out ?? process.cwd(),
      overwrite: rawOptions.overwrite,
      platform: rawOptions.platform,
      portable: rawOptions.portable ?? false,
      quiet: rawOptions.quiet ?? false,
      signingIdentity: rawOptions.signingIdentity,
      targetUrl:
        rawOptions.targetUrl === undefined
          ? ''
          : normalizeUrl(rawOptions.targetUrl),
      tauriOptions: rawOptions.tauriOptions,
    },
    taurifier: {
      accessibilityPrompt: true,
      adguard: rawOptions.adguard ?? [],
      adguardEnabled:
        rawOptions.adguardEnabled ?? (rawOptions.adguard?.length ? true : false),
      adguardSupplement: [],
      alwaysOnTop: rawOptions.alwaysOnTop ?? false,
      autostart: rawOptions.autostart ?? false,
      discordRpc: rawOptions.discordRpc,
      protocol: rawOptions.protocol
        ? rawOptions.protocol.split(',').map((s) => s.trim()).filter(Boolean)
        : undefined,
      updater:
        typeof rawOptions.updater === 'string'
          ? parseJson<UpdaterOptions>(rawOptions.updater)
          : rawOptions.updater,
      backgroundColor: rawOptions.backgroundColor,
      blockExternalUrls: rawOptions.blockExternalUrls ?? false,
      bookmarksMenu: undefined,
      browserExtensions: rawOptions.browserExtensions ?? [],
      cloudflare: rawOptions.cloudflare ?? false,
      bounce: rawOptions.bounce ?? false,
      clearCache: rawOptions.clearCache ?? false,
      counter: rawOptions.counter ?? false,
      crashReporter: rawOptions.crashReporter,
      disableContextMenu: rawOptions.disableContextMenu ?? false,
      disableDevTools: rawOptions.disableDevTools ?? false,
      disableGpu: rawOptions.disableGpu ?? false,
      diskCacheSize: rawOptions.diskCacheSize,
      fileDownloadOptions: parseFileDownloadOptions(rawOptions.fileDownloadOptions),
      enableEs3Apis: rawOptions.enableEs3Apis ?? false,
      fastQuit: rawOptions.fastQuit ?? false,
      fullScreen: rawOptions.fullScreen ?? false,
      globalShortcuts: undefined,
      hideWindowFrame: rawOptions.hideWindowFrame ?? false,
      ignoreCertificate: rawOptions.ignoreCertificate ?? false,
      ignoreGpuBlacklist: rawOptions.ignoreGpuBlacklist ?? false,
      inject: rawOptions.inject ?? [],
      insecure: rawOptions.insecure ?? false,
      internalUrls: rawOptions.internalUrls,
      lang: rawOptions.lang,
      maximize: rawOptions.maximize ?? false,
      taurifierVersion: packageJson.version,
      processEnvs: rawOptions.processEnvs,
      proxy: rawOptions.proxy,
      proxyRules: rawOptions.proxyRules,
      quiet: rawOptions.quiet ?? false,
      showMenuBar: rawOptions.showMenuBar ?? false,
      singleInstance: rawOptions.singleInstance ?? false,
      strictInternalUrls: rawOptions.strictInternalUrls ?? false,
      theme: rawOptions.theme,
      titleBarStyle: rawOptions.titleBarStyle,
      tray: rawOptions.tray ?? 'false',
      verbose: rawOptions.verbose ?? false,
      width: rawOptions.width ?? 1280,
      height: rawOptions.height ?? 800,
      minWidth: rawOptions.minWidth,
      minHeight: rawOptions.minHeight,
      maxWidth: rawOptions.maxWidth,
      maxHeight: rawOptions.maxHeight,
      x: rawOptions.x,
      y: rawOptions.y,
      zoom: rawOptions.zoom ?? 1.0,
    },
  };

  if (options.taurifier.verbose) {
    log.setLevel('trace');
    log.debug(
      'Running in verbose mode! This will produce a mountain of logs and',
      'is recommended only for troubleshooting or if you like Shakespeare.',
    );
  } else if (options.taurifier.quiet) {
    log.setLevel('silent');
  } else {
    log.setLevel('info');
  }

  options.packager.platform = normalizePlatform(options.packager.platform);

  if (
    options.taurifier.maxWidth &&
    options.taurifier.width &&
    options.taurifier.width > options.taurifier.maxWidth
  ) {
    options.taurifier.width = options.taurifier.maxWidth;
  }

  if (
    options.taurifier.maxHeight &&
    options.taurifier.height &&
    options.taurifier.height > options.taurifier.maxHeight
  ) {
    options.taurifier.height = options.taurifier.maxHeight;
  }

  if (options.packager.portable) {
    log.info(
      'Building app as portable.',
      'SECURITY WARNING: all data accumulated in the app folder after running it',
      '(including login information, cache, cookies) will be saved',
      'in the app folder. If this app is then shared with others,',
      'THEY WILL HAVE THAT ACCUMULATED DATA, POTENTIALLY INCLUDING ACCESS',
      'TO ANY ACCOUNTS YOU LOGGED INTO.',
    );
  }

  if (rawOptions.bookmarksMenu) {
    if (typeof rawOptions.bookmarksMenu === 'string') {
      const raw = rawOptions.bookmarksMenu;
      const text = fs.existsSync(raw) ? fs.readFileSync(raw).toString() : raw;
      options.taurifier.bookmarksMenu = parseJson<BookmarkItem[]>(text);
    } else {
      options.taurifier.bookmarksMenu = rawOptions.bookmarksMenu;
    }
  }

  if (rawOptions.globalShortcuts) {
    if (typeof rawOptions.globalShortcuts === 'string') {
      // This is a file we got over the command line
      log.debug('Using global shortcuts file at', rawOptions.globalShortcuts);
      const globalShortcuts = parseJson<GlobalShortcut[]>(
        fs.readFileSync(rawOptions.globalShortcuts).toString(),
      );
      options.taurifier.globalShortcuts = globalShortcuts;
    } else {
      // This is an object passed programmatically via the API
      log.debug('Using global shortcuts object', rawOptions.globalShortcuts);
      options.taurifier.globalShortcuts = rawOptions.globalShortcuts;
    }
  }

  await asyncConfig(options);

  return options;
}

export function normalizePlatform(platform: string | undefined): string {
  if (!platform) {
    return inferPlatform();
  }
  if (platform.toLowerCase() === 'windows') {
    return 'win32';
  }

  if (['osx', 'mac', 'macos'].includes(platform.toLowerCase())) {
    return 'darwin';
  }

  return platform.toLowerCase();
}
