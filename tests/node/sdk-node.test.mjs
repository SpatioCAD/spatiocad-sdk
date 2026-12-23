import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  KEYLESS_DEMO_INFO_MESSAGE,
  SpatioCadSdk,
  buildEmbedUrl,
} from "../../packages/node/src/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");
const cliPath = path.join(rootDir, "packages/node/bin/spatiocad-cli.mjs");

function makeForgedCert() {
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    v: 1,
    kid: "forged_node_kid",
    typ: "third_party",
    sub: "attacker",
    plan: "studio",
    access: ["ro", "rw"],
    origins: ["*"],
    bundles: [],
    iat: now,
    refreshAfter: now + 604800,
    exp: now + 2592000,
  };
  const payloadB64 = Buffer.from(JSON.stringify(claims)).toString("base64url");
  const sigB64 = crypto
    .sign(null, Buffer.from(payloadB64, "ascii"), privateKey)
    .toString("base64url");
  return `sc_cert_v1.${payloadB64}.${sigB64}`;
}

function captureConsoleError(fn) {
  const orig = console.error;
  const messages = [];
  console.error = (...args) => {
    messages.push(args.map((a) => String(a)).join(" "));
  };
  return Promise.resolve()
    .then(fn)
    .finally(() => {
      console.error = orig;
    })
    .then((res) => ({ res, messages }));
}

test("SpatioCadSdk loads native DLL and returns version", async (t) => {
  const sdk = new SpatioCadSdk();
  t.after(() => sdk.close());
  const ver = await sdk.version();
  assert.match(ver, /^\d+\.\d+\.\d+/);
});

test("SpatioCadSdk keyless init, newDrawing, openBytes, R3 stderr notice, and watermarked exports", async (t) => {
  const prevEnv = process.env.SPATIOCAD_API_KEY;
  delete process.env.SPATIOCAD_API_KEY;
  t.after(() => {
    if (prevEnv !== undefined) process.env.SPATIOCAD_API_KEY = prevEnv;
  });

  // 1. Static SpatioCadSdk.init() and SpatioCadSdk.init({}) succeed in keyless demo mode
  const { res: sdkNoArg, messages: msgNoArg } = await captureConsoleError(() =>
    SpatioCadSdk.init()
  );
  t.after(() => sdkNoArg.close());
  const st0 = await sdkNoArg.licenseStatus();
  assert.equal(st0.initialized, true);
  assert.equal(st0.mode, "demo");
  assert.equal(st0.demoWatermark, true);
  assert.equal(st0.showDemoWatermark, true);
  assert.equal(st0.canWrite, true);
  assert.equal(msgNoArg.length, 1);
  assert.match(msgNoArg[0], /Demo Version/);
  assert.match(msgNoArg[0], /https:\/\/spatiocad\.com\/account/);
  assert.equal(msgNoArg[0], KEYLESS_DEMO_INFO_MESSAGE);

  const { res: sdkEmptyObj, messages: msgEmptyObj } = await captureConsoleError(() =>
    SpatioCadSdk.init({})
  );
  t.after(() => sdkEmptyObj.close());
  const stEmpty = await sdkEmptyObj.licenseStatus();
  assert.equal(stEmpty.mode, "demo");
  assert.equal(stEmpty.demoWatermark, true);
  assert.equal(msgEmptyObj.length, 1);

  // 2. Instance newDrawing(), exec, export (PDF/PNG/SVG watermarked, DXF clean), and openBytes() work without init()
  const sdkImplicit = new SpatioCadSdk();
  t.after(() => sdkImplicit.close());
  const { res: doc, messages: implicitMsgs } = await captureConsoleError(() =>
    sdkImplicit.newDrawing({ metric: true })
  );
  assert.equal(implicitMsgs.length, 1);
  assert.match(implicitMsgs[0], /https:\/\/spatiocad\.com\/account/);
  assert.match(implicitMsgs[0], /Demo Version/);

  await doc.exec("line", { points: [[0, 0], [1800, 900]] });
  const inspect = await doc.inspect();
  assert.equal(inspect.stats.entityCount, 1);

  const svgBuf = await doc.export("svg");
  const svgStr = svgBuf.toString("utf8");
  assert.ok(svgStr.includes("<svg"));
  assert.ok(svgStr.includes("spatiocad-demo-watermark"));
  assert.ok(svgStr.includes("Demo Version"));

  const pdfBuf = await doc.export("pdf");
  assert.equal(pdfBuf.subarray(0, 4).toString("ascii"), "%PDF");
  assert.ok(pdfBuf.length > 1500, `expected watermarked PDF > 1500 bytes, got ${pdfBuf.length}`);

  const pngBuf = await doc.export("png");
  assert.deepEqual(
    [...pngBuf.subarray(0, 8)],
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]
  );
  assert.ok(pngBuf.length > 2000, `expected watermarked PNG > 2000 bytes, got ${pngBuf.length}`);

  const dxfBuf = await doc.export("dxf");
  const dxfStr = dxfBuf.toString("utf8");
  assert.ok(dxfStr.includes("SECTION"));
  assert.ok(!dxfStr.includes("Demo Version"));
  assert.ok(!dxfStr.includes("spatiocad-demo-watermark"));
  await doc.close();

  const reopened = await sdkImplicit.openBytes("demo_roundtrip.dxf", dxfBuf);
  const reopenedInspect = await reopened.inspect();
  assert.equal(reopenedInspect.stats.entityCount, 1);
  await reopened.close();
});

test("SpatioCadSdk rejects explicit invalid/forged apiKey, blocks newDrawing until clean re-init", async (t) => {
  const forgedCert = makeForgedCert();
  const server = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/reject") {
      res.statusCode = 401;
      res.end(
        JSON.stringify({ ok: false, error: "invalid_api_key", message: "Invalid SDK key" })
      );
      return;
    }
    if (req.url === "/forged") {
      res.statusCode = 200;
      res.end(JSON.stringify({ ok: true, certificate: forgedCert }));
      return;
    }
    res.statusCode = 404;
    res.end("{}");
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address();

  const sdk = new SpatioCadSdk();
  t.after(() => sdk.close());

  await assert.rejects(
    () =>
      sdk.init({
        apiKey: "sc_live_invalid_test",
        endpoint: `http://127.0.0.1:${port}/reject`,
      }),
    /401/
  );

  // Failed explicit key MUST block subsequent newDrawing(), openBytes(), and licenseStatus()
  await assert.rejects(() => sdk.newDrawing(), /401|invalid|activation/i);
  await assert.rejects(
    () =>
      sdk.openBytes(
        "blocked.dxf",
        Buffer.from("0\nSECTION\n2\nENTITIES\n0\nENDSEC\n0\nEOF\n")
      ),
    /401|invalid|activation/i
  );
  await assert.rejects(() => sdk.licenseStatus(), /401|invalid|activation/i);

  // Re-initializing cleanly with {} restores keyless demo mode
  const recovered = await sdk.init({});
  assert.equal(recovered.mode, "demo");
  assert.equal(recovered.demoWatermark, true);
  const doc = await sdk.newDrawing({ metric: true });
  await doc.close();

  // Forged Ed25519 cert still fails hard and blocks until clean re-init
  await assert.rejects(
    () =>
      sdk.init({
        apiKey: "sc_live_eu_forged",
        endpoint: `http://127.0.0.1:${port}/forged`,
      }),
    /signature|invalid|rejected/i
  );
  await assert.rejects(() => sdk.newDrawing(), /signature|invalid|rejected/i);
  const recovered2 = await sdk.init({ apiKey: "" });
  assert.equal(recovered2.mode, "demo");
});

test("buildEmbedUrl and SpatioCadSdk.prototype.buildEmbedUrl work keyless and omit apiKey from URL by default", async (t) => {
  const prevEnv = process.env.SPATIOCAD_API_KEY;
  delete process.env.SPATIOCAD_API_KEY;
  t.after(() => {
    if (prevEnv !== undefined) process.env.SPATIOCAD_API_KEY = prevEnv;
  });

  const keylessUrl = buildEmbedUrl({ preset: "floor-plan", country: "PL" });
  assert.ok(keylessUrl.startsWith("https://spatiocad.com/embed/?"));
  assert.ok(keylessUrl.includes("preset=floor-plan"));
  assert.ok(keylessUrl.includes("country=PL"));
  assert.ok(!keylessUrl.includes("apiKey="));

  const url = buildEmbedUrl({
    apiKey: "sc_live_eu_secret",
    preset: "floor-plan",
    country: "PL",
  });
  assert.ok(url.startsWith("https://spatiocad.com/embed/?"));
  assert.ok(url.includes("preset=floor-plan"));
  assert.ok(!url.includes("sc_live_eu_secret"));

  const optInUrl = buildEmbedUrl({
    apiKey: "sc_live_eu_secret",
    preset: "floor-plan",
    includeApiKeyInUrl: true,
  });
  assert.ok(optInUrl.includes("apiKey=sc_live_eu_secret"));

  const sdk = new SpatioCadSdk();
  t.after(() => sdk.close());

  const sdkKeylessUrl = await sdk.buildEmbedUrl({ preset: "floor-plan", country: "PL" });
  assert.ok(sdkKeylessUrl.startsWith("https://spatiocad.com/embed/?"));
  assert.ok(sdkKeylessUrl.includes("preset=floor-plan"));
  assert.ok(!sdkKeylessUrl.includes("apiKey="));

  const sdkSecretUrl = await sdk.buildEmbedUrl({
    apiKey: "sc_live_eu_secret",
    preset: "floor-plan",
    country: "PL",
  });
  assert.ok(!sdkSecretUrl.includes("sc_live_eu_secret"));
});

function runCli(args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [cliPath, ...args], {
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
}

test("spatiocad-cli supports keyless activate/embed-url with R3 on stderr without corrupting stdout JSON", async (t) => {
  const versionOut = execFileSync(process.execPath, [cliPath, "version"], {
    encoding: "utf8",
  }).trim();
  assert.match(versionOut, /^\d+\.\d+\.\d+/);

  const env = { ...process.env };
  delete env.SPATIOCAD_API_KEY;

  // Keyless `activate` writes valid JSON to stdout and R3 notice to stderr
  const act = await runCli(["activate"], env);
  assert.equal(act.status, 0, `activate failed: ${act.stderr}`);
  const parsed = JSON.parse(act.stdout);
  assert.equal(parsed.mode, "demo");
  assert.equal(parsed.demoWatermark, true);
  assert.match(act.stderr, /Demo Version/);
  assert.match(act.stderr, /https:\/\/spatiocad\.com\/account/);

  // Keyless `embed-url` prints URL to stdout and R3 notice to stderr
  const emb = await runCli(["embed-url", "--preset", "floor-plan"], env);
  assert.equal(emb.status, 0, `embed-url failed: ${emb.stderr}`);
  assert.ok(emb.stdout.trim().startsWith("https://spatiocad.com/embed/?"));
  assert.match(emb.stderr, /https:\/\/spatiocad\.com\/account/);

  // Explicit invalid `--api-key` fails deterministically against 401 server
  const server = http.createServer((_req, res) => {
    res.statusCode = 401;
    res.setHeader("Content-Type", "application/json");
    res.end(JSON.stringify({ ok: false, error: "invalid_api_key", message: "Invalid key" }));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => server.close());
  const { port } = server.address();

  const bad = await runCli(
    [
      "activate",
      "--api-key",
      "sc_live_invalid_test",
      "--endpoint",
      `http://127.0.0.1:${port}/reject`,
    ],
    env
  );
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /401|Invalid/i);
});

test("SpatioCadSdk live activation, offline Ed25519 cache, and unwatermarked DXF/SVG round-trip when SPATIOCAD_DEMO_API_KEY is set", async (t) => {
  const demoKey = process.env.SPATIOCAD_DEMO_API_KEY;
  if (!demoKey) {
    t.skip("SPATIOCAD_DEMO_API_KEY not set");
    return;
  }

  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "spatiocad-node-cache-"));
  const sdk = new SpatioCadSdk();
  t.after(async () => {
    await sdk.close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  });

  const liveStatus = await sdk.init({
    apiKey: demoKey,
    origin: "https://localhost",
    cacheDir,
  });
  assert.equal(liveStatus.initialized, true);
  assert.equal(liveStatus.mode, "licensed");
  assert.equal(liveStatus.demoWatermark, false);
  assert.equal(liveStatus.canWrite, true);
  assert.equal(liveStatus.readOnly, false);

  // Offline cache reuse with unreachable endpoint
  const cachedStatus = await sdk.init({
    apiKey: demoKey,
    origin: "https://localhost",
    cacheDir,
    endpoint: "http://127.0.0.1:9/offline",
  });
  assert.equal(cachedStatus.offlineCached, true);
  assert.equal(cachedStatus.demoWatermark, false);

  const doc = await sdk.newDrawing({ metric: true });
  await doc.exec("line", { points: [[0, 0], [2500, 0]] });
  const inspect = await doc.inspect();
  assert.equal(inspect.stats.entityCount, 1);

  const dxf = await doc.export("dxf");
  assert.ok(dxf.length > 100);
  await doc.close();

  const reopened = await sdk.openBytes("node_live.dxf", dxf);
  const svg = await reopened.export("svg");
  const svgStr = svg.toString("utf8");
  assert.ok(svgStr.includes("<svg"));
  assert.ok(!svgStr.includes("Demo Version"));
  assert.ok(!svgStr.includes("spatiocad-demo-watermark"));
  await reopened.close();
});
