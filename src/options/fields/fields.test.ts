import { AppOptions } from '../../../shared/src/options/model';
import { processOptions } from './fields';
describe('fields', () => {
  let options: AppOptions;

  beforeEach(() => {
    options = {
      taurifier: {
        accessibilityPrompt: false,
        adguardEnabled: false,
        alwaysOnTop: false,
        autostart: false,
        backgroundColor: undefined,
        blockExternalUrls: false,
        bookmarksMenu: undefined,
        cloudflare: false,
        bounce: false,
        clearCache: false,
        counter: false,
        crashReporter: undefined,
        disableContextMenu: false,
        disableDevTools: false,
        disableGpu: false,
        diskCacheSize: undefined,
        fileDownloadOptions: undefined,
        enableEs3Apis: false,
        fastQuit: true,
        fullScreen: false,
        globalShortcuts: undefined,
        height: undefined,
        hideWindowFrame: false,
        ignoreCertificate: false,
        ignoreGpuBlacklist: false,
        inject: [],
        insecure: false,
        internalUrls: undefined,
        maximize: false,
        maxHeight: undefined,
        minWidth: undefined,
        minHeight: undefined,
        maxWidth: undefined,
        taurifierVersion: '1.0.0',
        processEnvs: undefined,
        proxyRules: undefined,
        showMenuBar: false,
        singleInstance: false,
        strictInternalUrls: false,
        theme: undefined,
        titleBarStyle: undefined,
        tray: 'false',
        verbose: false,
        width: undefined,
        x: undefined,
        y: undefined,
        zoom: 1,
      },
      packager: {
        arch: process.arch,
        platform: process.platform,
        portable: false,
        targetUrl: '',
      },
    };
  });

  test('fully-defined async options are returned as-is', async () => {
    options.packager.icon = '/my/icon.png';
    options.packager.name = 'my beautiful app ';
    options.packager.platform = 'darwin';
    await processOptions(options);

    expect(options.packager.icon).toEqual('/my/icon.png');
    expect(options.packager.name).toEqual('my beautiful app');
  });

  test('name preserves spaces in linux while trimming', async () => {
    options.packager.name = 'my beautiful app ';
    options.packager.platform = 'linux';
    await processOptions(options);

    expect(options.packager.name).toEqual('my beautiful app');
  });
});
