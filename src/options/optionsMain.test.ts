import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import { getOptions, normalizePlatform } from './optionsMain';
import * as asyncConfig from './asyncConfig';
import { inferPlatform } from '../infer/inferOs';
import { AppOptions, RawOptions } from '../../shared/src/options/model';

let asyncConfigMock: jest.SpyInstance;
const mockedAsyncConfig: AppOptions = {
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

beforeAll(() => {
  asyncConfigMock = jest
    .spyOn(asyncConfig, 'asyncConfig')
    .mockResolvedValue(mockedAsyncConfig);
});

test('it should call the async config', async () => {
  const params: RawOptions = {
    targetUrl: 'https://example.com/',
    tray: 'false',
  };
  const result = await getOptions(params);
  expect(asyncConfigMock).toHaveBeenCalledWith(
    expect.objectContaining({
      packager: expect.anything() as AppOptions['packager'],
      taurifier: expect.anything() as AppOptions['taurifier'],
    }),
  );
  expect(result.packager.targetUrl).toEqual(params.targetUrl);
});

test('it should set the accessibility prompt option to true by default', async () => {
  const params: RawOptions = {
    targetUrl: 'https://example.com/',
    tray: 'false',
  };
  const result = await getOptions(params);
  expect(asyncConfigMock).toHaveBeenCalledWith(
    expect.objectContaining({
      taurifier: expect.objectContaining({
        accessibilityPrompt: true,
      }) as AppOptions['taurifier'],
    }),
  );
  expect(result.taurifier.accessibilityPrompt).toEqual(true);
});

test.each([
  { platform: 'darwin', expectedPlatform: 'darwin' },
  { platform: 'mAc', expectedPlatform: 'darwin' },
  { platform: 'osx', expectedPlatform: 'darwin' },
  { platform: 'liNux', expectedPlatform: 'linux' },
  { platform: 'mas', expectedPlatform: 'mas' },
  { platform: 'WIN32', expectedPlatform: 'win32' },
  { platform: 'windows', expectedPlatform: 'win32' },
  {},
])('it should be able to normalize the platform %s', (platformOptions) => {
  if (!platformOptions.expectedPlatform) {
    platformOptions.expectedPlatform = inferPlatform();
  }
  expect(normalizePlatform(platformOptions.platform)).toBe(
    platformOptions.expectedPlatform,
  );
});

test('consolidated --config merges builder keys under explicit CLI and extracts the tauri merge', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'taurifier-config-test-'));
  try {
    const cfgPath = path.join(dir, 'build.config.json');
    fs.writeFileSync(
      cfgPath,
      JSON.stringify({
        platform: 'windows',
        arch: 'x64',
        bundleTargets: 'nsis,msi',
        tauri: { bundle: { windows: { certificateThumbprint: 'ABC123' } } },
      }),
    );
    const result = await getOptions({
      targetUrl: 'https://example.com/',
      tray: 'false',
      config: cfgPath,
      arch: 'arm64',
    });
    expect(result.packager.platform).toEqual('win32');
    expect(result.packager.arch).toEqual('arm64');
    expect(result.packager.bundleTargets).toEqual('nsis,msi');
    expect(result.packager.tauriMerge).toEqual({
      bundle: { windows: { certificateThumbprint: 'ABC123' } },
    });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
