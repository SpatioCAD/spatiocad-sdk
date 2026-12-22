#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const FORBIDDEN_FILENAMES = new Set(["Cargo.toml", "Cargo.lock", "rust-toolchain.toml"]);
const FORBIDDEN_EXTENSIONS = new Set([".rs", ".rlib", ".rmeta", ".pdb", ".dSYM"]);
const BINARY_EXTENSIONS = new Set([".dll", ".so", ".dylib", ".a", ".wasm", ".node"]);
const ZIP_EXTENSIONS = new Set([".zip", ".whl", ".nupkg", ".aar", ".jar"]);
const TEXT_EXTENSIONS = new Set([
  ".js", ".mjs", ".cjs", ".ts", ".tsx", ".mts", ".cts", ".py", ".pyi",
  ".cs", ".csproj", ".swift", ".kt", ".kts", ".c", ".h", ".hpp", ".cpp",
  ".json", ".md", ".txt", ".toml", ".yml", ".yaml", ".xml", ".cmake", ".html",
]);
const FORBIDDEN_DEBUG_SECTIONS = [
  Buffer.from(".debug_info\0"),
  Buffer.from(".debug_abbrev\0"),
  Buffer.from(".debug_line\0"),
  Buffer.from(".debug_str\0"),
];
const FORBIDDEN_PRIVATE_KEY_MARKERS = [
  "BEGIN PRIVATE KEY",
  "BEGIN RSA PRIVATE KEY",
  "BEGIN EC PRIVATE KEY",
  "BEGIN OPENSSH PRIVATE KEY",
];

const IGNORE_DIRS = new Set([".git", "node_modules", ".venv", "__pycache__", ".gradle", ".build"]);

const targets = process.argv.slice(2);
const scanTargets = targets.length > 0 ? targets : ["."];

let filesChecked = 0;
let archivesChecked = 0;
const violations = [];

function checkArchiveEntryName(archivePath, entryName) {
  const norm = entryName.replace(/\\/g, "/");
  const base = path.posix.basename(norm);
  const ext = path.posix.extname(base).toLowerCase();
  if (FORBIDDEN_FILENAMES.has(base) || FORBIDDEN_EXTENSIONS.has(ext)) {
    violations.push(`Forbidden artifact '${norm}' inside archive ${archivePath}`);
  }
}

function scanZipBuffer(archivePath, buf) {
  archivesChecked += 1;
  // Parse ZIP central directory / local file headers for entry names and stored/deflated binary debug sections
  let offset = 0;
  while (offset + 30 <= buf.length) {
    const sig = buf.readUInt32LE(offset);
    if (sig !== 0x04034b50) {
      break;
    }
    const compression = buf.readUInt16LE(offset + 8);
    const compSize = buf.readUInt32LE(offset + 18);
    const nameLen = buf.readUInt16LE(offset + 26);
    const extraLen = buf.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLen + extraLen;
    if (dataStart > buf.length) break;
    const entryName = buf.subarray(nameStart, nameStart + nameLen).toString("utf8");
    checkArchiveEntryName(archivePath, entryName);

    const ext = path.posix.extname(entryName).toLowerCase();
    if (BINARY_EXTENSIONS.has(ext) && compSize > 0 && dataStart + compSize <= buf.length) {
      const rawData = buf.subarray(dataStart, dataStart + compSize);
      let entryBuf = null;
      if (compression === 0) entryBuf = rawData;
      else if (compression === 8) {
        try {
          entryBuf = zlib.inflateRawSync(rawData);
        } catch {
          entryBuf = null;
        }
      }
      if (entryBuf) {
        for (const section of FORBIDDEN_DEBUG_SECTIONS) {
          if (entryBuf.includes(section)) {
            violations.push(
              `Unstripped DWARF debug section (${section.toString().replace(/\0/g, "")}) in archive entry ${archivePath}!/${entryName}`
            );
          }
        }
      }
    }
    offset = dataStart + compSize;
  }
}

function walk(entryPath) {
  const stat = fs.statSync(entryPath);
  if (stat.isDirectory()) {
    const dirName = path.basename(entryPath);
    if (IGNORE_DIRS.has(dirName)) return;
    for (const child of fs.readdirSync(entryPath)) {
      walk(path.join(entryPath, child));
    }
    return;
  }

  filesChecked += 1;
  const base = path.basename(entryPath);
  const ext = path.extname(entryPath).toLowerCase();

  if (FORBIDDEN_FILENAMES.has(base) || FORBIDDEN_EXTENSIONS.has(ext)) {
    violations.push(`Forbidden source/debug artifact: ${entryPath}`);
    return;
  }

  if (BINARY_EXTENSIONS.has(ext)) {
    const buf = fs.readFileSync(entryPath);
    for (const section of FORBIDDEN_DEBUG_SECTIONS) {
      if (buf.includes(section)) {
        violations.push(
          `Unstripped DWARF debug section (${section.toString().replace(/\0/g, "")}) in binary: ${entryPath}`
        );
      }
    }
    return;
  }

  if (ZIP_EXTENSIONS.has(ext)) {
    const buf = fs.readFileSync(entryPath);
    scanZipBuffer(entryPath, buf);
    return;
  }

  if (TEXT_EXTENSIONS.has(ext)) {
    const content = fs.readFileSync(entryPath, "utf8");
    if (base !== "check_zero_source.mjs") {
      for (const marker of FORBIDDEN_PRIVATE_KEY_MARKERS) {
        if (content.includes(marker)) {
          violations.push(`Forbidden private key marker (${marker}) in file: ${entryPath}`);
        }
      }
    }
  }
}

for (const target of scanTargets) {
  const resolved = path.resolve(target);
  if (!fs.existsSync(resolved)) {
    violations.push(`Missing scan target: ${resolved}`);
    continue;
  }
  walk(resolved);
}

if (violations.length > 0) {
  console.error(`Zero-source verification FAILED (${violations.length} violation(s)):`);
  for (const v of violations) {
    console.error(`  - ${v}`);
  }
  process.exit(1);
}

console.log(
  `Zero-source verification PASSED (${filesChecked} files, ${archivesChecked} archives scanned across ${scanTargets.length} target(s)).`
);
