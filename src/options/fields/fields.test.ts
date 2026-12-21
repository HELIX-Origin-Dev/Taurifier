import { AppOptions } from '../../../shared/src/options/model';
import { processOptions } from './fields';
describe('fields', () => {
  let options: AppOptions;

  beforeEach(() => {
    options = {
      nativefier: {
        accessibilityPrompt: false,
        alwaysOnTop: false,
        backgroundColor: undefined,
        basicAuthPassword: undefined,
        basicAuthUsername: undefined,
        blockExternalUrls: false,
        bookmarksMenu: undefined,
        bounce: false,
        clearCache: false,
        counter: false,
        crashReporter: undefined,
        disableContextMenu: false,
        disableDevTools: false,
        disableGpu: false,
        diskCacheSize: undefined,
        downloadsEnabled: false,
        saveAs: false,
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
        nativefierVersion: '1.0.0',
        processEnvs: undefined,
        proxyRules: undefined,
        showMenuBar: false,
        singleInstance: false,
        strictInternalUrls: false,
        systemBrowserAuth: true,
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

  test('name has spaces stripped in linux', async () => {
    options.packager.name = 'my beautiful app ';
    options.packager.platform = 'linux';
    await processOptions(options);

    expect(options.packager.name).toEqual('mybeautifulapp');
  });
});
