#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const src = path.join(rootDir, "packages/node/native/spatiocad_node_bridge.c");

if (process.platform === "win32") {
  const outDir = path.join(rootDir, "packages/node/native/win-x64");
  fs.mkdirSync(outDir, { recursive: true });
  const outExe = path.join(outDir, "spatiocad_node_bridge.exe");
  execFileSync("gcc", ["-O2", "-s", "-std=c11", "-Wall", "-Wextra", src, "-o", outExe], {
    stdio: "inherit",
  });
  console.log(`Built Node FFI bridge: ${outExe}`);
} else {
  const platDir = process.platform === "darwin" ? "macos-universal" : "linux-x64";
  const outDir = path.join(rootDir, "packages/node/native", platDir);
  fs.mkdirSync(outDir, { recursive: true });
  const outBin = path.join(outDir, "spatiocad_node_bridge");
  const cc = process.env.CC || "cc";
  const flags = ["-O2", "-std=c11", "-Wall", "-Wextra", src, "-ldl", "-o", outBin];
  execFileSync(cc, flags, { stdio: "inherit" });
  console.log(`Built Node FFI bridge: ${outBin}`);
}
