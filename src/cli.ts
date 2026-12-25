#!/usr/bin/env node
import 'source-map-support/register';

import * as debug from 'debug';
import * as log from 'loglevel';
import yargs from 'yargs';

import {
  camelCased,
  checkInternet,
  getProcessEnvs,
  isArgFormatInvalid,
} from './helpers/helpers';
import { supportedArchs, supportedPlatforms } from './infer/inferOs';
import { buildTaurifierApp } from './main';
import { RawOptions } from '../shared/src/options/model';
import { parseJson } from './utils/parseUtils';

/** Minimum supported Node.js major (LTS floor; 22 is end-of-life). */
export const MINIMUM_NODE_MAJOR = 24;

// @types/yargs@17.x started pretending yargs.argv can be a promise:
// https://github.com/DefinitelyTyped/DefinitelyTyped/blob/8e17f9ca957a06040badb53ae7688fbb74229ccf/types/yargs/index.d.ts#L73
// Dunno in which case it happens, but it doesn't for us! So, having to await
// (and end up having to flag sync code as async) would be useless and annoying.
// So, copy-pastaing and axing the Promise half of yargs's type definition,
// to have a *non*-promise type. Maybe that's wrong. If it is, this type should
// be dropped, and extra async-ness should be added where needed.
type YargsArgvSync<T> = {
  [
    key in keyof yargs.Arguments<T> as key | yargs.CamelCaseKey<key>
  ]: yargs.Arguments<T>[key];
};

export function initArgs(argv: string[]): yargs.Argv<RawOptions> {
  const sanitizedArgs = sanitizeArgs(argv);
  const args = yargs(sanitizedArgs)
    .scriptName('taurifier')
    .usage(
      '$0 <targetUrl> [outputDirectory] [other options] | $0 "<Name>" <targetUrl> [outputDirectory] [other options]',
    )
    .example(
      '$0 <targetUrl> -n <name>',
      'Make an app from <targetUrl> and set the application name to <name>',
    )
    .example(
      '$0 "<Name>" <targetUrl>',
      'Make an app named <Name> from <targetUrl> (name-first positional form)',
    )
    .example(
      '$0 <targetUrl> -p <platform> -a <arch>',
      'Make an app from <targetUrl> for the OS <platform> and CPU architecture <arch>',
    )
    .example(
      '$0 --scaffold <path>',
      'Scaffold a usable Taurifier template (taurifier as devDependency) into <path> and exit',
    )
    .example(
      '$0 --scaffold <path> "<Name>" "<URL>" --tray --adguard',
      'Scaffold a template for <Name> wrapping <URL> into <path> (design the frontend yourself), then build it',
    )
    .example(
      'for more examples and help...',
      'See https://github.com/HELIX-Origin-Dev/Taurifier/blob/main/CATALOG.md',
    )
    .positional('targetUrl', {
      description: 'the URL that you wish to turn into a native app',
      type: 'string',
    })
    .positional('outputDirectory', {
      defaultDescription:
        'defaults to the current directory, or env. var. TAURIFIER_APPS_DIR if set',
      description: 'the directory to generate the app in',
      normalize: true,
      type: 'string',
    })
    // App Creation Options
    .option('a', {
      alias: 'arch',
      choices: supportedArchs,
      defaultDescription: "current Node's arch",
      description: 'the CPU architecture to build for',
      type: 'string',
    })
    .option('global-shortcuts', {
      description:
        'define global keyboard shortcuts via a JSON file; See https://github.com/HELIX-Origin-Dev/Taurifier/blob/main/API.md#global-shortcuts',
      normalize: true,
      type: 'string',
    })
    .option('i', {
      alias: 'icon',
      description:
        'source icon for the app (.png preferred; a Windows .ico is also accepted — all icon formats are generated from it)',
      normalize: true,
      type: 'string',
    })
    .option('n', {
      alias: 'name',
      defaultDescription: 'the title of the page passed via targetUrl',
      description: 'specify the name of the app',
      type: 'string',
    })
    .option('no-overwrite', {
      default: false,
      description: 'do not overwrite output directory if it already exists',
      type: 'boolean',
    })
    .option('overwrite', {
      // This is needed to have the `no-overwrite` flag to work correctly
      default: true,
      hidden: true,
      type: 'boolean',
    })
    .option('p', {
      alias: 'platform',
      choices: supportedPlatforms,
      defaultDescription: 'current operating system',
      description: 'the operating system platform to build for',
      type: 'string',
    })
    .option('portable', {
      default: false,
      description:
        'make the app store its user data in the app folder; WARNING: see https://github.com/HELIX-Origin-Dev/Taurifier/blob/main/API.md#portable for security risks',
      type: 'boolean',
    })
    .option('identifier', {
      description:
        'reverse-domain app identifier (e.g. com.example.myapp); defaults to a stable id derived from name+URL — keep it stable across rebuilds so upgrades keep app data',
      type: 'string',
    })
    .option('bundle-targets', {
      description:
        'comma-separated Tauri bundle targets to build (e.g. nsis,msi on Windows; dmg,app on macOS; deb,appimage,rpm on Linux). Optional: when omitted, only the loose app binary is built (no self-contained installer) so output stays directly debuggable',
      type: 'string',
    })
    .option('config', {
      description:
        '(desktop) Tauri merge config JSON, merged over tauri.conf exactly like `tauri build --config` (e.g. Windows signing generated by CI from secrets so private values never live in the repo). Builder keys (platform/arch/bundleTargets/...) come from their own flags or --options-file, never from this file',
      type: 'string',
    })
    .option('skip-bundle', {
      default: false,
      description:
        'build only the app binary, without creating platform installers/bundles',
      type: 'boolean',
    })
    .option('scaffold', {
      description:
        'scaffold a usable Taurifier template (consuming product) into the given path (canonical Rust core + framework frontend + complete package.json with taurifier pinned as a devDependency + .npmrc GitHub Packages registry + build-app script), then customize it freely. With a targetUrl positional also given, builds from the scaffold afterwards; with none, emits the template and exits. Mutually exclusive with --template',
      type: 'string',
    })
    .option('install-mode', {
      choices: ['currentUser', 'perMachine'],
      description:
        '(Windows/NSIS) installer scope: per-user or per-machine install',
      type: 'string',
    })
    .option('signing-identity', {
      description:
        '(macOS) code-signing identity for the app bundle; see Tauri bundle.macOS.signingIdentity',
      type: 'string',
    })
    .option('catalogue', {
      alias: 'catalog',
      description:
        'build from a catalogue profile id (taurifier-catalog): the profile supplies the target URL, name, options and injects; explicit CLI args override profile values',
      type: 'string',
    })
    .option('options-file', {
      description:
        'JSON file of option values (camelCase keys, optionally wrapped in { "options": {...} }); merged under explicit CLI args',
      normalize: true,
      type: 'string',
    })
    .option('framework', {
      choices: ['vanilla', 'svelte', 'react', 'vue'],
      defaultDescription: 'vanilla (Tauri v2 default)',
      description:
        'frontend framework scaffold for the generated app workspace (default is the Tauri v2 default vanilla scaffold; edit the generated app freely afterwards); installers are the stock Tauri v2 bundle installers',
      type: 'string',
    })
    .option('template', {
      description:
        'path to a user-provided app template directory (containing src-tauri/ plus your frontend); replaces the bundled Taurifier template + framework scaffold — the builder still stamps options, injects, icon and tauri.conf into it, and the template MUST build on Taurifier runtime methods for Taurifier features (customize/improve them, do not replace them)',
      string: true,
      type: 'string',
    })
    .group(
      [
        'arch',
        'global-shortcuts',
        'icon',
        'name',
        'no-overwrite',
        'platform',
        'identifier',
        'bundle-targets',
        'config',
        'skip-bundle',
        'scaffold',
        'catalogue',
        'options-file',
        'framework',
        'install-mode',
        'signing-identity',
        'portable',
      ],
      decorateYargOptionGroup('App Creation Options'),
    )
    // App Window Options
    .option('always-on-top', {
      default: false,
      description: 'enable always on top window',
      type: 'boolean',
    })
    .option('background-color', {
      description:
        "set the app background color, for better integration while the app is loading. Example value: '#2e2c29'",
      type: 'string',
    })
    .option('theme', {
      choices: ['dark', 'light', 'system'],
      description:
        'window color theme (dark / light / follow system); replaces the old darwin-dark-mode flag',
      type: 'string',
    })
    .option('bookmarks-menu', {
      description:
        'create a bookmarks menu (via JSON file); See https://github.com/HELIX-Origin-Dev/Taurifier/blob/main/API.md#bookmarks-menu',
      normalize: true,
      type: 'string',
    })
    .option('tauri-options', {
      coerce: parseJson,
      description:
        'merge a JSON object into the generated tauri.conf.json (escape hatch replacing the old --browserwindow-options)',
    })
    .option('disable-context-menu', {
      default: false,
      description: 'disable the context menu (right click)',
      type: 'boolean',
    })
    .option('disable-dev-tools', {
      default: false,
      description: 'disable developer tools (Ctrl+Shift+I / F12)',
      type: 'boolean',
    })
    .option('full-screen', {
      default: false,
      description: 'always start the app full screen',
      type: 'boolean',
    })
    .option('height', {
      defaultDescription: '800',
      description: 'set window default height in pixels',
      type: 'number',
    })
    .option('hide-window-frame', {
      default: false,
      description: 'disable window frame and controls',
      type: 'boolean',
    })
    .option('m', {
      alias: 'show-menu-bar',
      default: false,
      description: 'set menu bar visible',
      type: 'boolean',
    })
    .option('max-height', {
      defaultDescription: 'unlimited',
      description: 'set window maximum height in pixels',
      type: 'number',
    })
    .option('max-width', {
      defaultDescription: 'unlimited',
      description: 'set window maximum width in pixels',
      type: 'number',
    })
    .option('maximize', {
      default: false,
      description: 'always start the app maximized',
      type: 'boolean',
    })
    .option('min-height', {
      defaultDescription: '0',
      description: 'set window minimum height in pixels',
      type: 'number',
    })
    .option('min-width', {
      defaultDescription: '0',
      description: 'set window minimum width in pixels',
      type: 'number',
    })
    .option('process-envs', {
      coerce: getProcessEnvs,
      description:
        'a JSON string of key/value pairs to be set as environment variables before any browser windows are opened',
    })
    .option('single-instance', {
      default: false,
      description: 'allow only a single instance of the app',
      type: 'boolean',
    })
    .option('tray', {
      default: 'false',
      description:
        "allow app to stay in system tray. If 'start-in-tray' is set as argument, don't show main window on first start",
      choices: ['true', 'false', 'start-in-tray'],
    })
    .option('width', {
      defaultDescription: '1280',
      description: 'app window default width in pixels',
      type: 'number',
    })
    .option('x', {
      description: 'set window x location in pixels from left',
      type: 'number',
    })
    .option('y', {
      description: 'set window y location in pixels from top',
      type: 'number',
    })
    .option('zoom', {
      default: 1.0,
      description: 'set the default zoom factor for the app',
      type: 'number',
    })
    .group(
      [
        'always-on-top',
        'background-color',
        'theme',
        'bookmarks-menu',
        'tauri-options',
        'disable-context-menu',
        'disable-dev-tools',
        'full-screen',
        'height',
        'hide-window-frame',
        'm',
        'max-width',
        'max-height',
        'maximize',
        'min-height',
        'min-width',
        'process-envs',
        'single-instance',
        'tray',
        'width',
        'x',
        'y',
        'zoom',
      ],
      decorateYargOptionGroup('App Window Options'),
    )
    // Internal Browser Options
    .option('file-download-options', {
      description:
        'enable app-managed downloads with JSON options, e.g. --file-download-options \'{"saveAs":true}\' (saveAs prompts per download; omit saveAs to save silently to the system Downloads folder; omit the option entirely to disable downloads)',
      type: 'string',
    })
    .option('inject', {
      description:
        'path to a CSS/JS file to be injected; pass multiple times to inject multiple files',
      string: true,
      type: 'array',
    })
    .option('adguard', {
      description:
        'path to an ad-filter rules file layered over the built-in adblock engine lists (EasyList + EasyPrivacy + HELIX supplement); pass multiple times. Passing any file also enables the engine; bare --adguard (no files) enables the built-in engine only',
      string: true,
      type: 'array',
    })
    .option('adguard-enabled', {
      default: false,
      description:
        'enable the built-in adblock engine (bundled EasyList + EasyPrivacy + HELIX supplement) with no extra rule files',
      type: 'boolean',
    })
    .option('lang', {
      defaultDescription: 'os language at runtime of the app',
      description:
        'set the language or locale to render the web site as (e.g., "fr", "en-US", "es", etc.)',
      type: 'string',
    })
    .group(
      ['file-download-options', 'inject', 'adguard', 'lang'],
      decorateYargOptionGroup('Internal Browser Options'),
    )
    // Internal Browser Cache Options
    .option('clear-cache', {
      default: false,
      description: 'prevent the app from preserving cache between launches',
      type: 'boolean',
    })
    .option('disk-cache-size', {
      defaultDescription: 'webview default',
      description:
        'set the maximum disk space (in bytes) to be used by the disk cache',
      type: 'number',
    })
    .group(
      ['clear-cache', 'disk-cache-size'],
      decorateYargOptionGroup('Internal Browser Cache Options'),
    )
    // URL Handling Options
    .option('block-external-urls', {
      default: false,
      description: `forbid navigation to URLs not considered "internal" (see '--internal-urls').  Instead of opening in an external browser, attempts to navigate to external URLs will be blocked`,
      type: 'boolean',
    })
    .option('internal-urls', {
      defaultDescription: 'URLs sharing the same base domain',
      description: `regex of URLs to consider "internal"; by default matches based on domain (see '--strict-internal-urls'); all other URLs will be opened in an external browser`,
      type: 'string',
    })
    .option('strict-internal-urls', {
      default: false,
      description: 'disable domain-based matching on internal URLs',
      type: 'boolean',
    })
    .option('browser-extensions', {
      description:
        'path to an unpacked browser extension directory (repeatable); best-effort on Windows/WebView2 via --load-extension, ignored elsewhere — system webviews cannot load Chrome extensions generally',
      string: true,
      type: 'array',
    })
    .option('cloudflare', {
      default: false,
      description:
        'keep Cloudflare challenge/Turnstile/access flows in-app (challenge and Access domains treated as internal; cookies preserved by the webview). Does not bypass challenges — genuine native-webview behavior only',
      type: 'boolean',
    })
    .option('proxy', {
      description:
        'single proxy URL for all app traffic (e.g. http://127.0.0.1:8080 or socks5://127.0.0.1:1080)',
      type: 'string',
    })
    .option('proxy-rules', {
      description:
        'Chromium-style proxy rules passed to the webview (e.g. "http=127.0.0.1:8080;https=127.0.0.1:8080")',
      type: 'string',
    })
    .group(
      [
        'block-external-urls',
        'internal-urls',
        'strict-internal-urls',
        'browser-extensions',
        'cloudflare',
        'proxy',
        'proxy-rules',
      ],
      decorateYargOptionGroup('URL Handling Options'),
    )
    // Graphics Options
    .option('disable-gpu', {
      default: false,
      description: 'disable hardware acceleration',
      type: 'boolean',
    })
    .option('enable-es3-apis', {
      default: false,
      description: 'force activation of WebGL 2.0',
      type: 'boolean',
    })
    .option('ignore-gpu-blacklist', {
      default: false,
      description: 'force WebGL apps to work on unsupported GPUs',
      type: 'boolean',
    })
    .group(
      ['disable-gpu', 'enable-es3-apis', 'ignore-gpu-blacklist'],
      decorateYargOptionGroup('Graphics Options'),
    )
    // (In)Security Options
    .option('ignore-certificate', {
      default: false,
      description: 'ignore certificate-related errors',
      type: 'boolean',
    })
    .option('insecure', {
      default: false,
      description: 'enable loading of insecure content',
      type: 'boolean',
    })
    .group(
      ['ignore-certificate', 'insecure'],
      decorateYargOptionGroup('(In)Security Options'),
    )
    // Platform Specific Options
    .option('app-version', {
      description:
        '(macOS, windows only) set the version of the app; maps to the `ProductVersion` metadata property on Windows, and `CFBundleShortVersionString` on macOS',
      type: 'string',
    })
    .option('bounce', {
      default: false,
      description:
        '(macOS only) make the dock icon bounce when the counter increases',
      type: 'boolean',
    })
    .option('build-version', {
      description:
        '(macOS, windows only) set the build version of the app; maps to `FileVersion` metadata property on Windows, and `CFBundleVersion` on macOS',
      type: 'string',
    })
    .option('counter', {
      default: false,
      description:
        '(macOS only) set a dock count badge, determined by looking for a number in the window title',
      type: 'boolean',
    })
    .option('f', {
      alias: 'fast-quit',
      default: false,
      description: '(macOS only) quit app on window close',
      type: 'boolean',
    })
    .option('title-bar-style', {
      choices: ['hidden', 'hiddenInset'],
      description:
        '(macOS only) set title bar style; consider injecting custom CSS (via --inject) for better integration',
      type: 'string',
    })
    .group(
      [
        'app-version',
        'bounce',
        'build-version',
        'counter',
        'fast-quit',
        'title-bar-style',
      ],
      decorateYargOptionGroup('Platform-Specific Options'),
    )
    // Integration Options
    .option('protocol', {
      description:
        'deep-link URL scheme(s) to register for this app, comma-separated (e.g. --protocol myapp,web+myapp). Incoming links open in the app window via the Tauri deep-link plugin',
      type: 'string',
    })
    .option('autostart', {
      default: false,
      description:
        'launch the app automatically at user login (Tauri autostart plugin)',
      type: 'boolean',
    })
    .option('updater', {
      coerce: parseJson,
      description:
        'enable the Tauri updater with a JSON config, e.g. --updater \'{"endpoints":["https://example.com/latest.json"],"pubkey":"..."}\' (stamped into tauri.conf.json plugins.updater; bundle updater artifacts are created)',
    })
    .option('discord-rpc', {
      description:
        'enable Discord Rich Presence with the given Discord application client id (presence shows the app name + target URL)',
      type: 'string',
    })
    .group(
      ['protocol', 'autostart', 'updater', 'discord-rpc'],
      decorateYargOptionGroup('Integration Options'),
    )
    // Debug Options
    .option('crash-reporter', {
      description: 'remote server URL to send crash reports',
      type: 'string',
    })
    .option('verbose', {
      default: false,
      description: 'enable verbose/debug/troubleshooting logs',
      type: 'boolean',
    })
    .option('quiet', {
      default: false,
      description: 'suppress all logging',
      type: 'boolean',
    })
    .group(
      ['crash-reporter', 'verbose', 'quiet'],
      decorateYargOptionGroup('Debug Options'),
    )
    .version()
    .help()
    .group(['version', 'help'], 'Other Options')
    .wrap(yargs.terminalWidth());

  // We must access argv in order to get yargs to actually process args
  // Do this now to go ahead and get any errors out of the way
  void args.argv;

  return args as yargs.Argv<RawOptions>;
}

function decorateYargOptionGroup(value: string): string {
  return `====== ${value} ======`;
}

export function parseArgs(args: yargs.Argv<RawOptions>): RawOptions {
  const parsed = { ...(args.argv as YargsArgvSync<RawOptions>) };
  // In yargs, the _ property of the parsed args is an array of the positional args
  // https://github.com/yargs/yargs/blob/master/docs/examples.md#and-non-hyphenated-options-too-just-use-argv_
  // So try to extract the targetUrl and outputDirectory from these
  // Positional forms (name may come from -n anywhere, or lead):
  //   <targetUrl> [outputDirectory]            (classic)
  //   --name "<Name>" <targetUrl> [output]     (flag anywhere)
  //   "<Name>" <targetUrl> [outputDirectory]   (name-first)
  //   --scaffold <path> ["<Name>" ["<URL>"]]   (scaffold forms)
  // A first positional that is not URL-like (full URL or bare
  // domain: contains a dot, no spaces) is the app name.
  const positionals = parsed._.map((p) => p.toString());
  const isUrlLike = (s: string): boolean => {
    try {
      new URL(s);
      return true;
    } catch {
      return /^[^\s]+\.[^\s]+$/.test(s);
    }
  };
  if (positionals.length > 0 && !isUrlLike(positionals[0])) {
    parsed.name = parsed.name ?? positionals[0];
    parsed.targetUrl = positionals.length > 1 ? positionals[1] : undefined;
    parsed.out = positionals.length > 2 ? positionals[2] : undefined;
  } else {
    parsed.targetUrl = positionals[0];
    parsed.out = positionals[1];
  }

  if (!parsed.targetUrl && !parsed.scaffold) {
    throw new Error('ERROR: Taurifier must be called with a targetUrl.\n');
  }

  // Bare --adguard (present, no files) enables the built-in engine
  // with no extra rule files — same intent as --adguard-enabled.
  if (Array.isArray(parsed.adguard) && parsed.adguard.length === 0) {
    parsed.adguardEnabled = true;
  }

  parsed.noOverwrite = parsed['no-overwrite'] = !parsed.overwrite;

  // Since coerce in yargs seems to have broken since
  // https://github.com/yargs/yargs/pull/1978
  for (const arg of ['tauri-options']) {
    if (parsed[arg] && typeof parsed[arg] === 'string') {
      parsed[arg] = parseJson(parsed[arg]);
      // sets tauriOptions as parsed object as it would still be a string
      // because only its snake-cased variant is parsed above
      parsed[camelCased(arg)] = parsed[arg];
    }
  }
  if (parsed['process-envs'] && typeof parsed['process-envs'] === 'string') {
    parsed['process-envs'] = getProcessEnvs(parsed['process-envs']);
  }

  return parsed;
}

function sanitizeArgs(argv: string[]): string[] {
  const sanitizedArgs: string[] = [];
  argv.forEach((arg) => {
    if (isArgFormatInvalid(arg)) {
      throw new Error(
        `Invalid argument passed: ${arg} .\nTaurifier supports short options (like "-n") and long options (like "--name"), all lowercase. Run "taurifier --help" for help.\nAborting`,
      );
    }
    const isLastArg = sanitizedArgs.length + 1 === argv.length;
    if (sanitizedArgs.length > 0) {
      const previousArg = sanitizedArgs[sanitizedArgs.length - 1];

      log.debug({ arg, previousArg, isLastArg });

      // Work around commander.js not supporting default argument for options
      if (
        previousArg === '--tray' &&
        !['true', 'false', 'start-in-tray'].includes(arg)
      ) {
        sanitizedArgs.push('true');
      }
    }
    sanitizedArgs.push(arg);

    if (arg === '--tray' && isLastArg) {
      // Add a true if --tray is last so it gets enabled
      sanitizedArgs.push('true');
    }
  });

  return sanitizedArgs;
}

if (require.main === module) {
  const nodeMajor = Number.parseInt(
    process.versions.node.split('.')[0] ?? '',
    10,
  );
  if (nodeMajor < MINIMUM_NODE_MAJOR) {
    log.error(
      `Taurifier requires Node.js >= ${MINIMUM_NODE_MAJOR} (LTS); found ${process.version}. Install an LTS Node.js from https://nodejs.org and re-run.`,
    );
    process.exit(1);
  }
  let args: yargs.Argv<RawOptions> | undefined = undefined;
  let parsedArgs: RawOptions;
  try {
    args = initArgs(process.argv.slice(2));
    parsedArgs = parseArgs(args);
  } catch (err: unknown) {
    if (args) {
      log.error(err);
      args.showHelp();
    } else {
      log.error('Failed to parse command-line arguments. Aborting.', err);
    }
    process.exit(1);
  }

  const options: RawOptions = {
    ...parsedArgs,
  };

  if (options.verbose) {
    log.setLevel('trace');
    debug.enable('taurifier:*');

    log.debug(
      'Running in verbose mode! This will produce a mountain of logs and',
      'is recommended only for troubleshooting or if you like Shakespeare.',
    );
  } else if (options.quiet) {
    log.setLevel('silent');
  } else {
    log.setLevel('info');
  }

  checkInternet();

  if (!options.out && process.env.TAURIFIER_APPS_DIR) {
    options.out = process.env.TAURIFIER_APPS_DIR;
  }

  buildTaurifierApp(options).catch((error) => {
    log.error('Error during build. Run with --verbose for details.', error);
    process.exit(1);
  });
}
