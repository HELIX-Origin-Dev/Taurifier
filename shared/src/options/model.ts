export type TitleBarValue =
  'default' | 'hidden' | 'hiddenInset' | 'customButtonsOnHover';
export type TrayValue = 'true' | 'false' | 'start-in-tray';

export type ThemeValue = 'dark' | 'light' | 'system';

/** One bookmarks-menu entry (--bookmarks-menu JSON file). */
export type BookmarkItem = {
  label?: string;
  title?: string;
  url?: string;
  href?: string;
  children?: BookmarkItem[];
};

/** App-managed download options (`--file-download-options <json>`).
 * Presence enables downloads; `saveAs: true` prompts per download.
 * Extensible — extra keys pass through to the template runtime. */
export interface FileDownloadOptions {
  saveAs?: boolean;
  [key: string]: unknown;
}

/** Updater configuration (`--updater <json>`), stamped into
 * tauri.conf.json under plugins.updater by the builder. */
export interface UpdaterOptions {
  endpoints: string[];
  pubkey?: string;
  [key: string]: unknown;
}

/** Build/packaging options for the Tauri builder. */
export interface PackagerOptions {
  appVersion?: string;
  arch?: string;
  buildVersion?: string;
  bundleTargets?: string;
  tauriConfig?: string;
  tauriMerge?: Record<string, unknown>;
  icon?: string | string[];
  iconUserSupplied?: boolean;
  framework?: string;
  template?: string;
  scaffold?: string;
  identifier?: string;
  installMode?: string;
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
  taurifier: {
    accessibilityPrompt: boolean;
    adguard?: string[];
    adguardEnabled: boolean;
    adguardRules?: string[];
    adguardSupplement?: string[];
    alwaysOnTop: boolean;
    autostart: boolean;
    discordRpc?: string;
    protocol?: string[];
    updater?: UpdaterOptions;
    backgroundColor?: string;
    blockExternalUrls: boolean;
    bookmarksMenu?: BookmarkItem[];
    browserExtensions?: string[];
    cloudflare: boolean;
    bounce: boolean;
    clearCache: boolean;
    counter: boolean;
    crashReporter?: string;
    disableContextMenu: boolean;
    disableDevTools: boolean;
    disableGpu: boolean;
    diskCacheSize?: number;
    fileDownloadOptions?: FileDownloadOptions;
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
    taurifierVersion: string;
    processEnvs?: Record<string, string> | string;
    proxy?: string;
    proxyRules?: string;
    quiet?: boolean;
    showMenuBar: boolean;
    singleInstance: boolean;
    strictInternalUrls: boolean;
    theme?: ThemeValue;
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
  adguard?: string[];
  adguardEnabled?: boolean;
  catalogue?: string;
  catalog?: string;
  optionsFile?: string;
  alwaysOnTop?: boolean;
  appVersion?: string;
  autostart?: boolean;
  discordRpc?: string;
  protocol?: string;
  updater?: UpdaterOptions | string;
  arch?: string;
  backgroundColor?: string;
  blockExternalUrls?: boolean;
  bookmarksMenu?: string | BookmarkItem[];
  browserExtensions?: string[];
  cloudflare?: boolean;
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
  fileDownloadOptions?: string | FileDownloadOptions;
  enableEs3Apis?: boolean;
  fastQuit?: boolean;
  fullScreen?: boolean;
  globalShortcuts?: string | GlobalShortcut[];
  height?: number;
  hideWindowFrame?: boolean;
  icon?: string;
  framework?: string;
  template?: string;
  scaffold?: string;
  identifier?: string;
  ignoreCertificate?: boolean;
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
  processEnvs?: Record<string, string> | string;
  proxy?: string;
  proxyRules?: string;
  quiet?: boolean;
  showMenuBar?: boolean;
  signingIdentity?: string;
  singleInstance?: boolean;
  strictInternalUrls?: boolean;
  targetUrl?: string;
  config?: string;
  tauriConfig?: string;
  tauriMerge?: Record<string, unknown>;
  tauriOptions?: Record<string, unknown>;
  theme?: ThemeValue;
  titleBarStyle?: TitleBarValue;
  tray?: TrayValue;
  verbose?: boolean;
  width?: number;
  x?: number;
  y?: number;
  zoom?: number;
};
