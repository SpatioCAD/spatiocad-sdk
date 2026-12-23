import { spawn, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(PKG_ROOT, "../..");

export const DEFAULT_ACTIVATE_ENDPOINT = "https://spatiocad.com/api/sdk/activate";

export const SPATIOCAD_URLS = Object.freeze({
  home: "https://spatiocad.com",
  account: "https://spatiocad.com/account",
  downloads: "https://spatiocad.com/account?tab=downloads",
  studio: "https://spatiocad.com/studio/",
  embed: "https://spatiocad.com/embed/",
  catalog: "https://spatiocad.com/catalog",
  mcp: "https://spatiocad.com/mcp",
});

export function resolveNativeLibraryPath(customPath) {
  if (customPath && fs.existsSync(customPath)) return path.resolve(customPath);
  if (process.env.SPATIOCAD_FFI_PATH && fs.existsSync(process.env.SPATIOCAD_FFI_PATH)) {
    return path.resolve(process.env.SPATIOCAD_FFI_PATH);
  }
  const candidates = [];
  if (process.platform === "win32") {
    candidates.push(
      path.join(REPO_ROOT, "native/win-x64/spatiocad_ffi.dll"),
      path.join(PKG_ROOT, "native/win-x64/spatiocad_ffi.dll")
    );
  } else if (process.platform === "darwin") {
    candidates.push(
      path.join(REPO_ROOT, "native/macos-universal/libspatiocad_ffi.dylib"),
      path.join(PKG_ROOT, "native/macos-universal/libspatiocad_ffi.dylib")
    );
  } else {
    candidates.push(
      path.join(REPO_ROOT, "native/linux-x64/libspatiocad_ffi.so"),
      path.join(PKG_ROOT, "native/linux-x64/libspatiocad_ffi.so")
    );
  }
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error(
    `SpatioCAD native library not found. Checked: ${candidates.join(", ")}. Download platform binaries at ${SPATIOCAD_URLS.downloads}`
  );
}

export function resolveBridgeExecutablePath() {
  if (process.platform === "win32") {
    const p = path.join(PKG_ROOT, "native/win-x64/spatiocad_node_bridge.exe");
    if (fs.existsSync(p)) return p;
    const buildScript = path.join(REPO_ROOT, "scripts/build_node_bridge.mjs");
    if (fs.existsSync(buildScript)) {
      execFileSync(process.execPath, [buildScript], { stdio: "inherit" });
      if (fs.existsSync(p)) return p;
    }
    throw new Error(`SpatioCAD Node bridge executable not found at ${p}`);
  }
  const platDir = process.platform === "darwin" ? "macos-universal" : "linux-x64";
  const p = path.join(PKG_ROOT, "native", platDir, "spatiocad_node_bridge");
  if (!fs.existsSync(p)) {
    const buildScript = path.join(REPO_ROOT, "scripts/build_node_bridge.mjs");
    const cSource = path.join(PKG_ROOT, "native/spatiocad_node_bridge.c");
    if (fs.existsSync(buildScript)) {
      execFileSync(process.execPath, [buildScript], { stdio: "inherit" });
    } else if (fs.existsSync(cSource)) {
      fs.mkdirSync(path.dirname(p), { recursive: true });
      const cc = process.env.CC || (process.platform === "darwin" ? "clang" : "cc");
      const args = ["-O2", cSource, "-o", p];
      if (process.platform !== "darwin") args.push("-ldl");
      execFileSync(cc, args, { stdio: "inherit" });
    }
  }
  if (!fs.existsSync(p)) {
    throw new Error(`SpatioCAD Node bridge executable not found at ${p}`);
  }
  return p;
}

function b64(str) {
  return Buffer.from(str, "utf8").toString("base64");
}

export const KEYLESS_DEMO_INFO_MESSAGE =
  "[SpatioCAD] Running in keyless Demo Version mode (bottom-right & export/print watermark active). Get a license key to remove watermarks: https://spatiocad.com/account";

function normalizeApiKey(apiKey) {
  if (apiKey === undefined || apiKey === null) return "";
  if (typeof apiKey !== "string") {
    throw new TypeError("apiKey must be a string");
  }
  return apiKey.trim();
}

export class SpatioCadDocument {
  #sdk;
  #docId;
  #closed = false;

  constructor(sdk, docId) {
    this.#sdk = sdk;
    this.#docId = docId;
  }

  get closed() {
    return this.#closed;
  }

  async inspect() {
    this.#ensureOpen();
    const res = await this.#sdk._request(`docInspect\t${this.#docId}`);
    return res.inspect;
  }

  async exec(command, params = undefined) {
    this.#ensureOpen();
    if (typeof command !== "string" || command.trim().length === 0) {
      throw new Error("command must be a non-empty string");
    }
    const paramsStr = params ? JSON.stringify(params) : "";
    const res = await this.#sdk._request(
      `docExec\t${this.#docId}\t${b64(command)}\t${b64(paramsStr)}`
    );
    return res.result;
  }

  async export(formatOrName = "dxf") {
    this.#ensureOpen();
    const res = await this.#sdk._request(`docExport\t${this.#docId}\t${b64(String(formatOrName))}`);
    return Buffer.from(res.bytesBase64, "base64");
  }

  async close() {
    if (this.#closed) return;
    this.#closed = true;
    await this.#sdk._request(`docClose\t${this.#docId}`);
  }

  #ensureOpen() {
    if (this.#closed) {
      throw new Error("SpatioCadDocument is already closed");
    }
  }
}

export class SpatioCadSdk {
  #proc = null;
  #rl = null;
  #pending = [];
  #libraryPath;
  #initialized = false;
  #apiKey = null;
  #demoNoticeLogged = false;
  #explicitKeyFailed = false;

  constructor(options = {}) {
    this.#libraryPath = resolveNativeLibraryPath(options.libraryPath);
  }

  static async init(options = {}) {
    const sdk = new SpatioCadSdk({ libraryPath: options?.libraryPath });
    await sdk.init(options);
    return sdk;
  }

  #logDemoNoticeOnce() {
    if (this.#demoNoticeLogged) return;
    this.#demoNoticeLogged = true;
    console.error(KEYLESS_DEMO_INFO_MESSAGE);
  }

  async _ensureStarted() {
    if (this.#proc) return;
    const bridgeExe = resolveBridgeExecutablePath();
    const proc = spawn(bridgeExe, [this.#libraryPath], {
      stdio: ["pipe", "pipe", "pipe"],
      env: { ...process.env, SPATIOCAD_FFI_PATH: this.#libraryPath },
    });
    const rl = readline.createInterface({ input: proc.stdout, crlfDelay: Infinity });

    let stderrBuf = "";
    proc.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
    });

    rl.on("line", (line) => {
      const next = this.#pending.shift();
      if (!next) return;
      try {
        const parsed = JSON.parse(line);
        if (parsed.ok) next.resolve(parsed);
        else next.reject(new Error(parsed.error || "SpatioCAD FFI error"));
      } catch (err) {
        next.reject(new Error(`Invalid bridge response: ${err.message}; raw=${line}`));
      }
    });

    proc.on("exit", (code) => {
      while (this.#pending.length > 0) {
        const next = this.#pending.shift();
        next.reject(new Error(`SpatioCAD FFI bridge exited (${code}): ${stderrBuf}`));
      }
      this.#proc = null;
      this.#rl = null;
    });

    this.#proc = proc;
    this.#rl = rl;
  }

  async _request(commandLine) {
    await this._ensureStarted();
    return new Promise((resolve, reject) => {
      this.#pending.push({ resolve, reject });
      this.#proc.stdin.write(`${commandLine}\n`);
    });
  }

  async version() {
    const res = await this._request("version");
    return res.version;
  }

  async init(options = {}) {
    const apiKey = normalizeApiKey(options?.apiKey ?? process.env.SPATIOCAD_API_KEY);
    const payload = {
      apiKey,
      bundleId: options?.bundleId,
      origin: options?.origin,
      cacheDir: options?.cacheDir,
      endpoint: options?.endpoint || DEFAULT_ACTIVATE_ENDPOINT,
    };
    this.#explicitKeyFailed = false;
    try {
      await this._request(`init\t${b64(JSON.stringify(payload))}`);
    } catch (err) {
      this.#initialized = false;
      this.#apiKey = null;
      this.#explicitKeyFailed = Boolean(apiKey);
      throw err;
    }
    this.#initialized = true;
    this.#apiKey = apiKey || null;
    if (!apiKey) {
      this.#logDemoNoticeOnce();
    }
    return this.licenseStatus();
  }

  async licenseStatus() {
    const res = await this._request("licenseStatus");
    return res.status;
  }

  async newDrawing({ metric = true } = {}) {
    const res = await this._request(`docNew\t${metric ? 1 : 0}`);
    if (!this.#initialized && !this.#explicitKeyFailed) {
      this.#logDemoNoticeOnce();
    }
    return new SpatioCadDocument(this, res.docId);
  }

  async openDrawing(filePath) {
    const bytes = fs.readFileSync(filePath);
    return this.openBytes(path.basename(filePath), bytes);
  }

  async openBytes(name, bytes) {
    const buf = Buffer.isBuffer(bytes) ? bytes : Buffer.from(bytes);
    const res = await this._request(
      `docOpenBytes\t${b64(name || "Drawing.dxf")}\t${buf.toString("base64")}`
    );
    if (!this.#initialized && !this.#explicitKeyFailed) {
      this.#logDemoNoticeOnce();
    }
    return new SpatioCadDocument(this, res.docId);
  }

  async buildEmbedUrl(options = {}) {
    const apiKey = normalizeApiKey(options?.apiKey ?? this.#apiKey ?? process.env.SPATIOCAD_API_KEY);
    const payload = { ...(options || {}) };
    if (apiKey) {
      payload.apiKey = apiKey;
    } else {
      delete payload.apiKey;
    }
    const res = await this._request(
      `buildEmbedUrl\t${b64(JSON.stringify(payload))}`
    );
    return res.url;
  }

  async close() {
    if (!this.#proc) return;
    try {
      await this._request("quit");
    } catch {
      // ignore if already exited
    }
    this.#rl?.close();
    this.#proc?.kill();
    this.#proc = null;
    this.#rl = null;
    this.#initialized = false;
    this.#apiKey = null;
    this.#demoNoticeLogged = false;
    this.#explicitKeyFailed = false;
  }
}

export async function init(options = {}) {
  return SpatioCadSdk.init(options);
}

export function buildEmbedUrl(options = {}) {
  const apiKey = normalizeApiKey(options?.apiKey);
  const baseUrl =
    typeof options?.baseUrl === "string" && options.baseUrl.trim()
      ? options.baseUrl.trim()
      : SPATIOCAD_URLS.embed;
  const params = new URLSearchParams();
  const keys = [
    "preset",
    "accessMode",
    "mode",
    "country",
    "theme",
    "lang",
    "onboarding",
    "profile",
    "viewMode",
    "features",
  ];
  for (const k of keys) {
    if (options?.[k] !== undefined && options[k] !== null && String(options[k]).trim() !== "") {
      params.set(k, Array.isArray(options[k]) ? options[k].join(",") : String(options[k]));
    }
  }
  if (options?.sample !== undefined) params.set("sample", options.sample ? "1" : "0");
  if (options?.persist !== undefined) params.set("persist", options.persist ? "1" : "0");
  if (options?.includeApiKeyInUrl === true && apiKey) params.set("apiKey", apiKey);
  const qs = params.toString();
  if (!qs) return baseUrl;
  return `${baseUrl}${baseUrl.includes("?") ? "&" : "?"}${qs}`;
}
