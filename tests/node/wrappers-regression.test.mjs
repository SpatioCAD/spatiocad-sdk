import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");

function readRel(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

function resolvePythonCommand() {
  const candidates = [
    { cmd: "uv", baseArgs: ["run", "--no-project", "python"] },
    { cmd: "python", baseArgs: [] },
    { cmd: "python3", baseArgs: [] },
  ];
  for (const cand of candidates) {
    const res = spawnSync(cand.cmd, [...cand.baseArgs, "--version"], {
      encoding: "utf8",
      stdio: "pipe",
    });
    if (res.status === 0 && /Python 3\./.test(`${res.stdout}${res.stderr}`)) {
      return cand;
    }
  }
  return null;
}

test("packages/node and CLI allow keyless Demo Version mode, log R3 to stderr, and preserve invalid key rejection", () => {
  const nodeSdk = readRel("packages/node/src/index.mjs");
  const nodeCli = readRel("packages/node/bin/spatiocad-cli.mjs");
  assert.match(nodeSdk, /KEYLESS_DEMO_INFO_MESSAGE/);
  assert.match(nodeSdk, /https:\/\/spatiocad\.com\/account/);
  assert.match(nodeSdk, /Demo Version/);
  assert.match(nodeSdk, /#explicitKeyFailed/);
  assert.doesNotMatch(nodeSdk, /assertApiKey\(/);
  assert.match(nodeCli, /KEYLESS_DEMO_INFO_MESSAGE/);
  assert.match(nodeCli, /keyless Demo Version mode/);
});

test("packages/web and packages/react allow keyless Demo Version mode, log R3, and preserve cadcraft:failed", () => {
  const webDist = readRel("packages/web/dist/index.mjs");
  const reactDist = readRel("packages/react/dist-lib/index.js");
  for (const src of [webDist, reactDist]) {
    assert.match(src, /Running in keyless Demo Version mode/);
    assert.match(src, /https:\/\/spatiocad\.com\/account/);
    assert.match(src, /cadcraft:auth-sdk/);
    assert.match(src, /cadcraft:failed/);
    assert.match(src, /mode:\s*['"]demo['"]|mode:"demo"/);
  }
});

test("packages/python allows keyless Demo Version mode, logs R3, preserves explicit key failure, and listens for auth handshake", () => {
  const pyDoc = readRel("packages/python/spatiocad/document.py");
  const pyEditor = readRel("packages/python/spatiocad/editor.py");
  const pyStub = readRel("packages/python/spatiocad/__init__.pyi");

  assert.match(pyDoc, /KEYLESS_DEMO_INFO_MESSAGE/);
  assert.match(pyDoc, /https:\/\/spatiocad\.com\/account/);
  assert.match(pyDoc, /_EXPLICIT_KEY_FAILED/);
  assert.match(pyDoc, /def init\(\s*api_key:\s*Optional\[str\]\s*=\s*None/s);
  assert.doesNotMatch(pyDoc, /_require_api_key/);

  assert.match(pyEditor, /api_key:\s*Optional\[str\]\s*=\s*None/);
  assert.match(pyEditor, /_log_demo_notice_once/);
  assert.match(pyEditor, /cadcraft:auth-required/);
  assert.match(pyEditor, /cadcraft:ready-for-auth/);
  assert.match(pyEditor, /cadcraft:failed/);
  assert.doesNotMatch(pyEditor, /cadcraft:auth-request/);
  assert.match(pyStub, /class BimEditor:\s+api_key:\s*Optional\[str\]/s);
});

test("packages/dotnet allows keyless Demo Version mode, logs R3, injects __SPATIOCAD_API_KEY__, and tracks explicit key failure", () => {
  const csSdk = readRel("packages/dotnet/SpatioCadSdk.cs");
  const csCtrl = readRel("packages/dotnet/BimEditorControl.cs");

  assert.match(csSdk, /public string\? ApiKey \{ get; init; \}/);
  assert.match(csSdk, /KeylessDemoInfoMessage/);
  assert.match(csSdk, /https:\/\/spatiocad\.com\/account/);
  assert.match(csSdk, /_explicitKeyFailed/);
  assert.doesNotMatch(csSdk, /ERR_LICENSE_REQUIRED/);

  assert.match(csCtrl, /public string\? ApiKey \{ get; init; \}/);
  assert.match(csCtrl, /LogDemoNoticeOnce/);
  assert.match(csCtrl, /AddScriptToExecuteOnDocumentCreatedAsync/);
  assert.match(csCtrl, /window\.__SPATIOCAD_API_KEY__/);
  assert.match(csCtrl, /cadcraft:auth-sdk/);
  assert.match(csCtrl, /window\.postMessage/);
  assert.doesNotMatch(csCtrl, /ERR_LICENSE_REQUIRED/);
});

test("packages/cpp allows keyless Demo Version mode, logs R3 to clog, and tracks explicit key failure", () => {
  const hpp = readRel("packages/cpp/include/SpatioCad.hpp");

  assert.match(hpp, /Running in keyless Demo Version mode/);
  assert.match(hpp, /https:\/\/spatiocad\.com\/account/);
  assert.match(hpp, /sdk_explicit_key_failed_flag/);
  assert.match(hpp, /static std::string init\(const InitOptions& opts = \{\}\)/);
  assert.doesNotMatch(hpp, /ERR_LICENSE_REQUIRED/);
});

test("packages/swift allows keyless Demo Version mode, logs R3, injects atDocumentStart, preserves port, and rejects explicit bad keys", () => {
  const swiftDoc = readRel("packages/swift/Sources/SpatioCAD/SpatioCadDocument.swift");
  const swiftEditor = readRel("packages/swift/Sources/SpatioCAD/BimEditor.swift");

  assert.match(swiftDoc, /public var apiKey: String\?/);
  assert.match(swiftDoc, /Running in keyless Demo Version mode/);
  assert.match(swiftDoc, /https:\/\/spatiocad\.com\/account/);
  assert.match(swiftDoc, /explicitKeyFailed/);
  assert.match(swiftDoc, /public static func initialize\(_ options: SpatioCadInitOptions = SpatioCadInitOptions\(\)\)/);

  assert.match(swiftEditor, /public var apiKey: String\?/);
  assert.match(swiftEditor, /public init\(options: BimEditorOptions = BimEditorOptions\(\)\)/);
  assert.match(swiftEditor, /logDemoNoticeOnce/);
  assert.match(swiftEditor, /WKUserScript\s*\(/);
  assert.match(swiftEditor, /injectionTime:\s*\.atDocumentStart/);
  assert.match(swiftEditor, /forMainFrameOnly:\s*true/);
  assert.match(swiftEditor, /window\.__SPATIOCAD_API_KEY__/);
  assert.match(swiftEditor, /url\.port/);
  assert.match(swiftEditor, /cadcraft:auth-sdk/);
  assert.match(swiftEditor, /window\.postMessage/);
  assert.doesNotMatch(swiftEditor, /SpatioCAD SDK Key Required/);
});

test("packages/android allows keyless Demo Version mode, logs R3, injects __SPATIOCAD_API_KEY__, and tracks explicit key failure", () => {
  const ktNative = readRel("packages/android/src/main/kotlin/com/spatiocad/sdk/SpatioCadNative.kt");
  const ktDoc = readRel("packages/android/src/main/kotlin/com/spatiocad/sdk/SpatioCadDocument.kt");
  const ktEditor = readRel("packages/android/src/main/kotlin/com/spatiocad/sdk/BimEditor.kt");

  assert.match(ktNative, /val apiKey: String\? = null/);
  assert.match(ktNative, /KEYLESS_DEMO_INFO_MESSAGE/);
  assert.match(ktNative, /https:\/\/spatiocad\.com\/account/);
  assert.match(ktNative, /explicitKeyFailed/);
  assert.doesNotMatch(ktNative, /ERR_LICENSE_REQUIRED/);

  assert.match(ktDoc, /!SpatioCadNative\.sdkInitialized && !SpatioCadNative\.explicitKeyFailed/);
  assert.match(ktEditor, /val apiKey: String\? = null/);
  assert.match(ktEditor, /logDemoNoticeOnce/);
  assert.match(ktEditor, /override fun onPageStarted\(/);
  assert.match(ktEditor, /override fun onPageFinished\(/);
  assert.match(ktEditor, /window\.__SPATIOCAD_API_KEY__/);
  assert.match(ktEditor, /cadcraft:auth-sdk/);
  assert.match(ktEditor, /window\.postMessage/);
  assert.doesNotMatch(ktEditor, /ERR_LICENSE_REQUIRED/);
});

test("Python ctypes smoke test: spatiocad.init(), new_drawing(), watermarked exports, BimEditor(), and explicit key rejection", async (t) => {
  const py = resolvePythonCommand();
  if (!py) {
    t.skip("Python 3 runtime not available");
    return;
  }
  const dllPath = path.join(rootDir, "native/win-x64/spatiocad_ffi.dll");
  if (process.platform === "win32" && !fs.existsSync(dllPath)) {
    t.skip("spatiocad_ffi.dll not present");
    return;
  }

  const server = http.createServer((_req, res) => {
    res.statusCode = 401;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: false, error: "invalid_api_key", message: "Invalid SDK key" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address();
  const rejectEndpoint = `http://127.0.0.1:${port}/reject`;

  const pyScript = `
import json
import os
import sys
import spatiocad

# 1. Keyless init() succeeds in demo mode and emits R3 notice once
status = spatiocad.init()
assert status["initialized"] is True, status
assert status["mode"] == "demo", status
assert status["demoWatermark"] is True, status

# 2. new_drawing(), exec(), and exports (PDF/PNG/SVG watermarked, DXF clean)
with spatiocad.new_drawing(metric=True) as doc:
    doc.exec("line", {"points": [[0, 0], [1500, 750]]})
    insp = doc.inspect()
    assert insp["stats"]["entityCount"] == 1, insp

    svg = doc.export("svg").decode("utf-8")
    assert "spatiocad-demo-watermark" in svg and "Demo Version" in svg

    pdf = doc.export("pdf")
    assert pdf.startswith(b"%PDF") and len(pdf) > 1500

    png = doc.export("png")
    assert png.startswith(b"\\x89PNG\\r\\n\\x1a\\n") and len(png) > 2000

    dxf = doc.export("dxf")
    assert b"SECTION" in dxf and b"Demo Version" not in dxf

with spatiocad.open_bytes("py_roundtrip.dxf", dxf) as reopened:
    assert reopened.inspect()["stats"]["entityCount"] == 1

# 3. build_embed_url() and BimEditor() work keyless
url = spatiocad.build_embed_url(preset="floor-plan", country="PL")
assert url.startswith("https://spatiocad.com/embed/?") and "apiKey=" not in url

editor = spatiocad.BimEditor()
assert editor.api_key is None
html = editor.render_html()
assert "cadcraft:auth-sdk" in html and '"mode": "demo"' in html

# 4. Explicit invalid key fails hard and blocks new_drawing until clean init()
endpoint = os.environ["SPATIOCAD_TEST_REJECT_ENDPOINT"]
failed = False
try:
    spatiocad.init("sc_live_invalid_test", endpoint=endpoint)
except spatiocad.SpatioCadError as exc:
    failed = "401" in str(exc) or "invalid" in str(exc).lower()
assert failed, "expected SpatioCadError for invalid explicit api_key"

blocked = False
try:
    spatiocad.new_drawing()
except spatiocad.SpatioCadError:
    blocked = True
assert blocked, "expected new_drawing() to remain blocked after failed explicit api_key"

recovered = spatiocad.init()
assert recovered["mode"] == "demo" and recovered["demoWatermark"] is True
with spatiocad.new_drawing() as doc2:
    assert doc2.inspect()["stats"]["entityCount"] == 0

print(json.dumps({"ok": True, "version": spatiocad.version(), "mode": recovered["mode"]}))
`;

  const env = {
    ...process.env,
    PYTHONPATH: path.join(rootDir, "packages/python"),
    SPATIOCAD_TEST_REJECT_ENDPOINT: rejectEndpoint,
  };
  delete env.SPATIOCAD_API_KEY;

  const run = await new Promise((resolve, reject) => {
    const child = spawn(py.cmd, [...py.baseArgs, "-c", pyScript], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => {
      stdout += d.toString("utf8");
    });
    child.stderr.on("data", (d) => {
      stderr += d.toString("utf8");
    });
    child.on("error", reject);
    child.on("exit", (status) => {
      resolve({ status, stdout, stderr });
    });
  });
  assert.equal(run.status, 0, `Python smoke failed:\nSTDOUT:\n${run.stdout}\nSTDERR:\n${run.stderr}`);
  const parsed = JSON.parse(run.stdout.trim());
  assert.equal(parsed.ok, true);
  assert.equal(parsed.mode, "demo");
  assert.match(run.stderr, /Demo Version/);
  assert.match(run.stderr, /https:\/\/spatiocad\.com\/account/);
});
