import * as fs from 'fs';

import * as log from 'loglevel';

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
  GlobalShortcut,
  RawOptions,
} from '../../shared/src/options/model';
import { normalizeUrl } from './normalizeUrl';
import { parseJson } from '../utils/parseUtils';

/**
 * Process and validate raw user arguments
 */
export async function getOptions(rawOptions: RawOptions): Promise<AppOptions> {
  const options: AppOptions = {
    packager: {
      appVersion: rawOptions.appVersion,
      arch: rawOptions.arch ?? inferArch(),
      buildVersion: rawOptions.buildVersion,
      bundleTargets: rawOptions.bundleTargets,
      icon: rawOptions.icon,
      identifier: rawOptions.identifier,
      installMode: rawOptions.installMode,
      installerTemplate: rawOptions.installerTemplate,
      name: typeof rawOptions.name === 'string' ? rawOptions.name : '',
      skipBundle: rawOptions.skipBundle ?? false,
      out: rawOptions.out ?? process.cwd(),
      overwrite: rawOptions.overwrite,
      platform: rawOptions.platform,
      portable: rawOptions.portable ?? false,
      quiet: rawOptions.quiet ?? false,
      signingIdentity: rawOptions.signingIdentity,
      appTemplate: rawOptions.appTemplate,
      targetUrl:
        rawOptions.targetUrl === undefined
          ? ''
          : normalizeUrl(rawOptions.targetUrl),
      tauriOptions: rawOptions.tauriOptions,
    },
    nativefier: {
      accessibilityPrompt: true,
      alwaysOnTop: rawOptions.alwaysOnTop ?? false,
      backgroundColor: rawOptions.backgroundColor,
      basicAuthPassword: rawOptions.basicAuthPassword,
      basicAuthUsername: rawOptions.basicAuthUsername,
      blockExternalUrls: rawOptions.blockExternalUrls ?? false,
      bookmarksMenu: rawOptions.bookmarksMenu,
      bounce: rawOptions.bounce ?? false,
      clearCache: rawOptions.clearCache ?? false,
      counter: rawOptions.counter ?? false,
      crashReporter: rawOptions.crashReporter,
      disableContextMenu: rawOptions.disableContextMenu ?? false,
      disableDevTools: rawOptions.disableDevTools ?? false,
      disableGpu: rawOptions.disableGpu ?? false,
      diskCacheSize: rawOptions.diskCacheSize,
      downloadsEnabled: rawOptions.downloadsEnabled ?? false,
      saveAs: rawOptions.saveAs ?? false,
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
      nativefierVersion: packageJson.version,
      processEnvs: rawOptions.processEnvs,
      proxy: rawOptions.proxy,
      proxyRules: rawOptions.proxyRules,
      quiet: rawOptions.quiet ?? false,
      showMenuBar: rawOptions.showMenuBar ?? false,
      singleInstance: rawOptions.singleInstance ?? false,
      strictInternalUrls: rawOptions.strictInternalUrls ?? false,
      systemBrowserAuth: rawOptions.systemBrowserAuth ?? true,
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

  if (options.nativefier.verbose) {
    log.setLevel('trace');
    log.debug(
      'Running in verbose mode! This will produce a mountain of logs and',
      'is recommended only for troubleshooting or if you like Shakespeare.',
    );
  } else if (options.nativefier.quiet) {
    log.setLevel('silent');
  } else {
    log.setLevel('info');
  }

  options.packager.platform = normalizePlatform(options.packager.platform);

  if (
    options.nativefier.maxWidth &&
    options.nativefier.width &&
    options.nativefier.width > options.nativefier.maxWidth
  ) {
    options.nativefier.width = options.nativefier.maxWidth;
  }

  if (
    options.nativefier.maxHeight &&
    options.nativefier.height &&
    options.nativefier.height > options.nativefier.maxHeight
  ) {
    options.nativefier.height = options.nativefier.maxHeight;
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

  if (rawOptions.globalShortcuts) {
    if (typeof rawOptions.globalShortcuts === 'string') {
      // This is a file we got over the command line
      log.debug('Using global shortcuts file at', rawOptions.globalShortcuts);
      const globalShortcuts = parseJson<GlobalShortcut[]>(
        fs.readFileSync(rawOptions.globalShortcuts).toString(),
      );
      options.nativefier.globalShortcuts = globalShortcuts;
    } else {
      // This is an object passed programmatically via the API
      log.debug('Using global shortcuts object', rawOptions.globalShortcuts);
      options.nativefier.globalShortcuts = rawOptions.globalShortcuts;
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
