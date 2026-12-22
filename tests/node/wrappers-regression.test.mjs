import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "../..");

test("Python BimEditor listens for cadcraft:auth-required / cadcraft:ready-for-auth / cadcraft:failed", () => {
  const pyEditor = fs.readFileSync(
    path.join(rootDir, "packages/python/spatiocad/editor.py"),
    "utf8"
  );
  assert.match(pyEditor, /cadcraft:auth-required/);
  assert.match(pyEditor, /cadcraft:ready-for-auth/);
  assert.match(pyEditor, /cadcraft:failed/);
  assert.doesNotMatch(pyEditor, /cadcraft:auth-request/);
});

test(".NET BimEditorControl injects window.__SPATIOCAD_API_KEY__ at document start and keeps postMessage fallback", () => {
  const cs = fs.readFileSync(
    path.join(rootDir, "packages/dotnet/BimEditorControl.cs"),
    "utf8"
  );
  assert.match(cs, /AddScriptToExecuteOnDocumentCreatedAsync/);
  assert.match(cs, /window\.__SPATIOCAD_API_KEY__/);
  assert.match(cs, /cadcraft:auth-sdk/);
  assert.match(cs, /window\.postMessage/);
});

test("Swift BimEditor injects window.__SPATIOCAD_API_KEY__ atDocumentStart, preserves port, and keeps postMessage fallback", () => {
  const swift = fs.readFileSync(
    path.join(rootDir, "packages/swift/Sources/SpatioCAD/BimEditor.swift"),
    "utf8"
  );
  assert.match(swift, /WKUserScript\s*\(/);
  assert.match(swift, /injectionTime:\s*\.atDocumentStart/);
  assert.match(swift, /forMainFrameOnly:\s*true/);
  assert.match(swift, /window\.__SPATIOCAD_API_KEY__/);
  assert.match(swift, /url\.port/);
  assert.match(swift, /cadcraft:auth-sdk/);
  assert.match(swift, /window\.postMessage/);
});

test("Android BimEditor injects window.__SPATIOCAD_API_KEY__ in onPageStarted and onPageFinished with postMessage fallback", () => {
  const kt = fs.readFileSync(
    path.join(rootDir, "packages/android/src/main/kotlin/com/spatiocad/sdk/BimEditor.kt"),
    "utf8"
  );
  assert.match(kt, /override fun onPageStarted\(/);
  assert.match(kt, /override fun onPageFinished\(/);
  assert.match(kt, /window\.__SPATIOCAD_API_KEY__/);
  assert.match(kt, /cadcraft:auth-sdk/);
  assert.match(kt, /window\.postMessage/);
});
