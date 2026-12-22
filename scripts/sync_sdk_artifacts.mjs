#!/usr/bin/env node
/**
 * Synchronizes freshly compiled stripped native binaries & C headers from:
 *   1. Local private engine workspace (`../spatiocad/target/...` and `../spatiocad/crates/spatiocad-ffi/include/spatiocad.h`)
 *   2. Optional downloaded GitHub Actions CI artifact directory (`--ci-dir <dir>`)
 * into the public MIT `spatiocad-sdk` layout (`include/` and `native/`), enforcing GitHub's < 95 MiB per-file limit.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SDK_ROOT = path.resolve(__dirname, "..");
const DEFAULT_ENGINE_ROOT = path.resolve(SDK_ROOT, "..", "spatiocad");
const MAX_GITHUB_FILE_BYTES = 95 * 1024 * 1024;

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx >= 0 && idx + 1 < args.length ? path.resolve(args[idx + 1]) : fallback;
}

const engineRoot = getArg("--engine-dir", DEFAULT_ENGINE_ROOT);
const ciDir = getArg("--ci-dir", "");

function copyIfPresent(src, dest) {
  if (!src || !fs.existsSync(src)) return false;
  const stat = fs.statSync(src);
  if (!stat.isFile()) return false;
  if (stat.size > MAX_GITHUB_FILE_BYTES) {
    console.warn(`[sync:artifacts] Skipping ${src} (${(stat.size / 1048576).toFixed(1)} MiB > 95 MiB GitHub limit; publish via R2/Releases)`);
    return false;
  }
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  console.log(`[sync:artifacts] Synced ${path.relative(SDK_ROOT, dest)} (${(stat.size / 1048576).toFixed(2)} MiB)`);
  return true;
}

// 1. Header file
copyIfPresent(
  path.join(engineRoot, "crates", "spatiocad-ffi", "include", "spatiocad.h"),
  path.join(SDK_ROOT, "include", "spatiocad.h"),
);

// 2. Local Windows x64 stripped FFI builds
const winRelease = path.join(engineRoot, "target", "x86_64-pc-windows-msvc", "release");
const winDefaultRelease = path.join(engineRoot, "target", "release");
for (const base of [winRelease, winDefaultRelease]) {
  if (copyIfPresent(path.join(base, "spatiocad_ffi.dll"), path.join(SDK_ROOT, "native", "win-x64", "spatiocad_ffi.dll"))) {
    copyIfPresent(path.join(base, "spatiocad_ffi.dll.lib"), path.join(SDK_ROOT, "native", "win-x64", "spatiocad_ffi.dll.lib"));
    copyIfPresent(path.join(base, "libspatiocad_ffi.dll.a"), path.join(SDK_ROOT, "native", "win-x64", "libspatiocad_ffi.dll.a"));
    break;
  }
}

// 3. Local Android arm64-v8a stripped FFI build
copyIfPresent(
  path.join(engineRoot, "target", "aarch64-linux-android", "release", "libspatiocad_ffi.so"),
  path.join(SDK_ROOT, "native", "android", "arm64-v8a", "libspatiocad_ffi.so"),
);

// 4. Optional CI artifacts directory (from `gh run download <id> -R SpatioCAD/spatiocad -D <ciDir>`)
if (ciDir && fs.existsSync(ciDir)) {
  copyIfPresent(
    path.join(ciDir, "spatiocad-sdk-windows-x64", "native", "spatiocad_ffi.dll"),
    path.join(SDK_ROOT, "native", "win-x64", "spatiocad_ffi.dll"),
  );
  copyIfPresent(
    path.join(ciDir, "spatiocad-sdk-windows-x64", "native", "spatiocad_ffi.dll.lib"),
    path.join(SDK_ROOT, "native", "win-x64", "spatiocad_ffi.dll.lib"),
  );
  copyIfPresent(
    path.join(ciDir, "spatiocad-sdk-linux-android-wasm", "linux-x64", "native", "libspatiocad_ffi.so"),
    path.join(SDK_ROOT, "native", "linux-x64", "libspatiocad_ffi.so"),
  );
  copyIfPresent(
    path.join(ciDir, "spatiocad-sdk-linux-android-wasm", "native", "libspatiocad_ffi.so"),
    path.join(SDK_ROOT, "native", "linux-x64", "libspatiocad_ffi.so"),
  );
  copyIfPresent(
    path.join(ciDir, "spatiocad-sdk-apple", "native", "libspatiocad_ffi.dylib"),
    path.join(SDK_ROOT, "native", "macos-universal", "libspatiocad_ffi.dylib"),
  );
}
