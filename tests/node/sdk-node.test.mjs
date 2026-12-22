import assert from "node:assert/strict";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import http from "node:http";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { SpatioCadSdk, buildEmbedUrl } from "../../packages/node/src/index.mjs";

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
  const sigB64 = crypto.sign(null, Buffer.from(payloadB64, "ascii"), privateKey).toString("base64url");
  return `sc_cert_v1.${payloadB64}.${sigB64}`;
}

test("SpatioCadSdk loads native DLL and returns version", async () => {
  const sdk = new SpatioCadSdk();
  try {
    const ver = await sdk.version();
    assert.match(ver, /^\d+\.\d+\.\d+/);
  } finally {
    await sdk.close();
  }
});

test("SpatioCadSdk rejects missing/blank apiKey deterministically", async () => {
  const prevEnv = process.env.SPATIOCAD_API_KEY;
  delete process.env.SPATIOCAD_API_KEY;
  try {
    await assert.rejects(() => SpatioCadSdk.init({}), /ERR_LICENSE_REQUIRED/);
    await assert.rejects(() => SpatioCadSdk.init({ apiKey: "   " }), /ERR_LICENSE_REQUIRED/);

    const sdk = new SpatioCadSdk();
    try {
      await assert.rejects(() => sdk.newDrawing(), /ERR_LICENSE_REQUIRED/);
    } finally {
      await sdk.close();
    }
  } finally {
    if (prevEnv !== undefined) process.env.SPATIOCAD_API_KEY = prevEnv;
  }
});

test("SpatioCadSdk rejects unauthorized 401 and forged Ed25519 certificates via real DLL", async () => {
  const forgedCert = makeForgedCert();
  const server = http.createServer((req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/reject") {
      res.statusCode = 401;
      res.end(JSON.stringify({ ok: false, error: "invalid_api_key", message: "Invalid SDK key" }));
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
  const { port } = server.address();

  const sdk = new SpatioCadSdk();
  try {
    await assert.rejects(
      () =>
        sdk.init({
          apiKey: "sc_live_eu_invalid",
          endpoint: `http://127.0.0.1:${port}/reject`,
        }),
      /401/
    );

    await assert.rejects(
      () =>
        sdk.init({
          apiKey: "sc_live_eu_forged",
          endpoint: `http://127.0.0.1:${port}/forged`,
        }),
      /signature|invalid|rejected/i
    );
  } finally {
    await sdk.close();
    server.close();
  }
});

test("buildEmbedUrl requires apiKey and omits apiKey from URL by default", () => {
  assert.throws(() => buildEmbedUrl({ preset: "floor-plan" }), /ERR_LICENSE_REQUIRED/);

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
});

test("SpatioCadSdk.prototype.buildEmbedUrl rejects missing/blank apiKey and delegates when provided", async () => {
  const prevEnv = process.env.SPATIOCAD_API_KEY;
  delete process.env.SPATIOCAD_API_KEY;
  const sdk = new SpatioCadSdk();
  try {
    await assert.rejects(() => sdk.buildEmbedUrl({ preset: "floor-plan" }), /ERR_LICENSE_REQUIRED/);
    await assert.rejects(
      () => sdk.buildEmbedUrl({ apiKey: "   ", preset: "floor-plan" }),
      /ERR_LICENSE_REQUIRED/
    );

    const url = await sdk.buildEmbedUrl({
      apiKey: "sc_live_eu_secret",
      preset: "floor-plan",
      country: "PL",
    });
    assert.ok(url.startsWith("https://spatiocad.com/embed/?"));
    assert.ok(url.includes("preset=floor-plan"));
    assert.ok(!url.includes("sc_live_eu_secret"));
  } finally {
    await sdk.close();
    if (prevEnv !== undefined) process.env.SPATIOCAD_API_KEY = prevEnv;
  }
});

test("spatiocad-cli requires apiKey for activate and prints version", () => {
  const versionOut = execFileSync(process.execPath, [cliPath, "version"], { encoding: "utf8" }).trim();
  assert.match(versionOut, /^\d+\.\d+\.\d+/);

  const env = { ...process.env };
  delete env.SPATIOCAD_API_KEY;
  assert.throws(
    () => execFileSync(process.execPath, [cliPath, "activate"], { env, stdio: "pipe" }),
    (err) => err.status !== 0 && String(err.stderr).includes("https://spatiocad.com/account")
  );
});

test("SpatioCadSdk live activation, offline Ed25519 cache, and DXF/SVG round-trip when SPATIOCAD_DEMO_API_KEY is set", async (t) => {
  const demoKey = process.env.SPATIOCAD_DEMO_API_KEY;
  if (!demoKey) {
    t.skip("SPATIOCAD_DEMO_API_KEY not set");
    return;
  }

  const fs = await import("node:fs");
  const os = await import("node:os");
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "spatiocad-node-cache-"));
  const sdk = new SpatioCadSdk();
  try {
    const liveStatus = await sdk.init({
      apiKey: demoKey,
      origin: "https://localhost",
      cacheDir,
    });
    assert.equal(liveStatus.initialized, true);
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

    const doc = await sdk.newDrawing({ metric: true });
    await doc.exec("line", { points: [[0, 0], [2500, 0]] });
    const inspect = await doc.inspect();
    assert.equal(inspect.stats.entityCount, 1);

    const dxf = await doc.export("dxf");
    assert.ok(dxf.length > 100);
    await doc.close();

    const reopened = await sdk.openBytes("node_live.dxf", dxf);
    const svg = await reopened.export("svg");
    assert.ok(svg.toString("utf8").includes("<svg"));
    await reopened.close();
  } finally {
    await sdk.close();
    fs.rmSync(cacheDir, { recursive: true, force: true });
  }
});
