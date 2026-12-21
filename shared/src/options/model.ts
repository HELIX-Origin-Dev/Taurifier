export type TitleBarValue =
  'default' | 'hidden' | 'hiddenInset' | 'customButtonsOnHover';
export type TrayValue = 'true' | 'false' | 'start-in-tray';

/** Build/packaging options for the Tauri builder. */
export interface PackagerOptions {
  appVersion?: string;
  arch?: string;
  buildVersion?: string;
  bundleTargets?: string;
  icon?: string | string[];
  appTemplate?: string;
  identifier?: string;
  installMode?: string;
  installerTemplate?: string;
  name?: string;
  skipBundle?: boolean;
  out?: string;
  overwrite?: boolean;
  platform?: string;
  portable: boolean;
  quiet?: boolean;
  signingIdentity?: string;
  targetUrl: string;
  tauriOptions?: Record<string, unknown>;
}

export interface AppOptions {
  packager: PackagerOptions;
  nativefier: {
    accessibilityPrompt: boolean;
    alwaysOnTop: boolean;
    backgroundColor?: string;
    basicAuthPassword?: string;
    basicAuthUsername?: string;
    blockExternalUrls: boolean;
    bookmarksMenu?: string;
    bounce: boolean;
    clearCache: boolean;
    counter: boolean;
    crashReporter?: string;
    disableContextMenu: boolean;
    disableDevTools: boolean;
    disableGpu: boolean;
    diskCacheSize?: number;
    downloadsEnabled: boolean;
    saveAs: boolean;
    enableEs3Apis: boolean;
    fastQuit: boolean;
    fullScreen: boolean;
    globalShortcuts?: GlobalShortcut[];
    hideWindowFrame: boolean;
    ignoreCertificate: boolean;
    ignoreGpuBlacklist: boolean;
    inject?: string[];
    insecure: boolean;
    internalUrls?: string;
    lang?: string;
    maximize: boolean;
    nativefierVersion: string;
    processEnvs?: string;
    proxy?: string;
    proxyRules?: string;
    quiet?: boolean;
    showMenuBar: boolean;
    singleInstance: boolean;
    strictInternalUrls: boolean;
    systemBrowserAuth: boolean;
    titleBarStyle?: TitleBarValue;
    tray: TrayValue;
    verbose: boolean;
    width?: number;
    height?: number;
    minWidth?: number;
    minHeight?: number;
    maxWidth?: number;
    maxHeight?: number;
    x?: number;
    y?: number;
    zoom: number;
  };
}

export type GlobalShortcut = {
  key: string;
  inputEvents: {
    type:
      | 'mouseDown'
      | 'mouseUp'
      | 'mouseEnter'
      | 'mouseLeave'
      | 'contextMenu'
      | 'mouseWheel'
      | 'mouseMove'
      | 'keyDown'
      | 'keyUp'
      | 'char';
    keyCode: string;
  }[];
};

export type RawOptions = {
  alwaysOnTop?: boolean;
  appVersion?: string;
  arch?: string;
  backgroundColor?: string;
  basicAuthPassword?: string;
  basicAuthUsername?: string;
  blockExternalUrls?: boolean;
  bookmarksMenu?: string;
  bounce?: boolean;
  buildVersion?: string;
  bundleTargets?: string;
  clearCache?: boolean;
  counter?: boolean;
  crashReporter?: string;
  disableContextMenu?: boolean;
  disableDevTools?: boolean;
  disableGpu?: boolean;
  diskCacheSize?: number;
  downloadsEnabled?: boolean;
  saveAs?: boolean;
  enableEs3Apis?: boolean;
  fastQuit?: boolean;
  fullScreen?: boolean;
  globalShortcuts?: string | GlobalShortcut[];
  height?: number;
  hideWindowFrame?: boolean;
  icon?: string;
  appTemplate?: string;
  identifier?: string;
  ignoreCertificate?: boolean;
  installerTemplate?: string;
  ignoreGpuBlacklist?: boolean;
  inject?: string[];
  insecure?: boolean;
  installMode?: string;
  internalUrls?: string;
  lang?: string;
  maxHeight?: number;
  maximize?: boolean;
  maxWidth?: number;
  minHeight?: number;
  minWidth?: number;
  name?: string;
  skipBundle?: boolean;
  out?: string;
  overwrite?: boolean;
  platform?: string;
  portable?: boolean;
  processEnvs?: string;
  proxy?: string;
  proxyRules?: string;
  quiet?: boolean;
  showMenuBar?: boolean;
  signingIdentity?: string;
  singleInstance?: boolean;
  strictInternalUrls?: boolean;
  systemBrowserAuth?: boolean;
  targetUrl?: string;
  tauriOptions?: Record<string, unknown>;
  titleBarStyle?: TitleBarValue;
  tray?: TrayValue;
  verbose?: boolean;
  width?: number;
  x?: number;
  y?: number;
  zoom?: number;
};
