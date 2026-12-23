#!/usr/bin/env node
import crypto from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const cTestSrc = path.join(rootDir, "tests/c/test_spatiocad_ffi.c");
const cTestBin = path.join(rootDir, "tests/c/test_spatiocad_ffi.exe");
const cppTestSrc = path.join(rootDir, "tests/c/test_spatiocad_cpp.cpp");
const cppTestBin = path.join(rootDir, "tests/c/test_spatiocad_cpp.exe");
const cppDemoSrc = path.join(rootDir, "examples/c-cpp/main.cpp");
const cppDemoBin = path.join(rootDir, "tests/c/demo_cpp_check.exe");
const includeDir = path.join(rootDir, "include");
const cppIncludeDir = path.join(rootDir, "packages/cpp/include");
const nativeWinDir = path.join(rootDir, "native/win-x64");
const importLib = path.join(nativeWinDir, "libspatiocad_ffi.dll.a");

function makeForgedCert() {
  const { privateKey } = crypto.generateKeyPairSync("ed25519");
  const now = Math.floor(Date.now() / 1000);
  const claims = {
    v: 1,
    kid: "forged_kid",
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

if (process.platform !== "win32") {
  console.log("Non-Windows host detected; skipping WinLibs DLL test.");
  process.exit(0);
}

// 1. Compile C binary against include/spatiocad.h + libspatiocad_ffi.dll.a
execFileSync(
  "gcc",
  ["-O2", "-std=c11", "-Wall", "-Wextra", `-I${includeDir}`, cTestSrc, importLib, "-o", cTestBin],
  { stdio: "inherit" }
);

// 2. Compile C++ wrapper example & C++ runtime test against packages/cpp/include/SpatioCad.hpp
execFileSync(
  "g++",
  [
    "-O2",
    "-std=c++17",
    "-Wall",
    "-Wextra",
    `-I${includeDir}`,
    `-I${cppIncludeDir}`,
    cppDemoSrc,
    importLib,
    "-o",
    cppDemoBin,
  ],
  { stdio: "inherit" }
);

execFileSync(
  "g++",
  [
    "-O2",
    "-std=c++17",
    "-Wall",
    "-Wextra",
    `-I${includeDir}`,
    `-I${cppIncludeDir}`,
    cppTestSrc,
    importLib,
    "-o",
    cppTestBin,
  ],
  { stdio: "inherit" }
);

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
  res.end(JSON.stringify({ ok: false, error: "not_found" }));
});

await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const { port } = server.address();
const rejectUrl = `http://127.0.0.1:${port}/reject`;
const forgedUrl = `http://127.0.0.1:${port}/forged`;

try {
  const runExe = (binPath, label) =>
    new Promise((resolve, reject) => {
      const child = spawn(binPath, [rejectUrl, forgedUrl], {
        stdio: "inherit",
        env: {
          ...process.env,
          PATH: `${nativeWinDir};${process.env.PATH || ""}`,
        },
      });
      child.on("error", reject);
      child.on("exit", (code) => {
        if (code === 0) resolve();
        else reject(new Error(`${label} exited with code ${code}`));
      });
    });

  await runExe(cTestBin, "C FFI test");
  await runExe(cppTestBin, "C++ FFI runtime test");
} finally {
  server.close();
  if (fs.existsSync(cTestBin)) fs.unlinkSync(cTestBin);
  if (fs.existsSync(cppTestBin)) fs.unlinkSync(cppTestBin);
  if (fs.existsSync(cppDemoBin)) fs.unlinkSync(cppDemoBin);
  fs.rmSync(path.join(rootDir, ".spatiocad_c_test_cache"), { recursive: true, force: true });
}
