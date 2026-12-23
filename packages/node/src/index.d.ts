export declare const DEFAULT_ACTIVATE_ENDPOINT: string;
export declare const KEYLESS_DEMO_INFO_MESSAGE: string;

export declare const SPATIOCAD_URLS: Readonly<{
  home: string;
  account: string;
  downloads: string;
  studio: string;
  embed: string;
  catalog: string;
  mcp: string;
}>;

export interface SpatioCadInitOptions {
  /** Optional developer SDK key from https://spatiocad.com/account (omit to run in keyless Demo Version mode with watermarks) */
  apiKey?: string;
  bundleId?: string;
  origin?: string;
  cacheDir?: string;
  endpoint?: string;
  libraryPath?: string;
}

export interface SpatioCadLicenseStatus {
  initialized: boolean;
  mode?: "uninitialized" | "demo" | "licensed";
  demoWatermark?: boolean;
  showDemoWatermark?: boolean;
  kid: string;
  plan: string;
  access: ("ro" | "rw")[];
  readOnly: boolean;
  canWrite: boolean;
  showPoweredByBadge: boolean;
  needsRefresh: boolean;
  offlineCached: boolean;
  iat: number;
  refreshAfter: number;
  exp: number;
  origins: string[];
  bundles: string[];
  endpoint: string;
  cacheDir?: string | null;
}

export interface SpatioCadEmbedUrlOptions {
  apiKey?: string;
  includeApiKeyInUrl?: boolean;
  baseUrl?: string;
  preset?: "full" | "floor-plan" | "floor-plan-editor" | "bim-viewer" | "interior-configurator";
  accessMode?: "ro" | "rw";
  country?: string;
  theme?: "dark" | "light" | "system";
  lang?: string;
  viewMode?: "2d" | "3d" | "render";
  features?: string[] | string;
  sample?: boolean;
  persist?: boolean;
}

export declare class SpatioCadDocument {
  readonly closed: boolean;
  inspect(): Promise<Record<string, unknown>>;
  exec(command: string, params?: Record<string, unknown>): Promise<unknown>;
  export(formatOrName?: "dxf" | "dwg" | "svg" | "png" | "pdf" | string): Promise<Buffer>;
  close(): Promise<void>;
}

export declare class SpatioCadSdk {
  constructor(options?: { libraryPath?: string });
  static init(options?: SpatioCadInitOptions): Promise<SpatioCadSdk>;
  version(): Promise<string>;
  init(options?: SpatioCadInitOptions): Promise<SpatioCadLicenseStatus>;
  licenseStatus(): Promise<SpatioCadLicenseStatus>;
  newDrawing(options?: { metric?: boolean }): Promise<SpatioCadDocument>;
  openDrawing(filePath: string): Promise<SpatioCadDocument>;
  openBytes(name: string, bytes: Uint8Array | Buffer): Promise<SpatioCadDocument>;
  buildEmbedUrl(options?: SpatioCadEmbedUrlOptions): Promise<string>;
  close(): Promise<void>;
}

export declare function init(options?: SpatioCadInitOptions): Promise<SpatioCadSdk>;
export declare function buildEmbedUrl(options?: SpatioCadEmbedUrlOptions): string;
export declare function resolveNativeLibraryPath(customPath?: string): string;
