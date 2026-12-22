#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { SpatioCadSdk, buildEmbedUrl } from "../src/index.mjs";

const args = process.argv.slice(2);
const cmd = args[0];

function getFlag(name, fallback = undefined) {
  const idx = args.indexOf(name);
  if (idx === -1 || idx + 1 >= args.length) return fallback;
  return args[idx + 1];
}

function hasFlag(name) {
  return args.includes(name);
}

function requireApiKey() {
  const key = getFlag("--api-key", process.env.SPATIOCAD_API_KEY);
  if (!key || !key.trim()) {
    console.error(
      "Error: --api-key or SPATIOCAD_API_KEY is required. Obtain an SDK key at https://spatiocad.com/account"
    );
    process.exit(1);
  }
  return key.trim();
}

function printUsage() {
  console.log(`SpatioCAD Native CLI (@spatiocad/sdk-node)

Usage:
  spatiocad-cli version
  spatiocad-cli activate --api-key <sc_live_...> [--origin <url>] [--bundle-id <id>] [--cache-dir <dir>]
  spatiocad-cli inspect <input.dxf|dwg|svg> --api-key <sc_live_...> [--origin <url>] [--bundle-id <id>]
  spatiocad-cli export <input.dxf|dwg|svg> --to <dxf|dwg|svg|png|pdf> --out <output> --api-key <sc_live_...>
  spatiocad-cli new --out <output.dxf> [--imperial] --api-key <sc_live_...>
  spatiocad-cli embed-url --api-key <sc_live_...> [--preset floor-plan] [--country PL] [--include-key]

Environment:
  SPATIOCAD_API_KEY     SDK Key from https://spatiocad.com/account
  SPATIOCAD_ENDPOINT    Optional custom activation endpoint (default https://spatiocad.com/api/sdk/activate)
`);
}

async function main() {
  if (!cmd || cmd === "--help" || cmd === "-h" || cmd === "help") {
    printUsage();
    return;
  }

  if (cmd === "embed-url") {
    const apiKey = requireApiKey();
    const url = buildEmbedUrl({
      apiKey,
      preset: getFlag("--preset", "floor-plan"),
      country: getFlag("--country", "PL"),
      accessMode: getFlag("--access-mode", "ro"),
      includeApiKeyInUrl: hasFlag("--include-key"),
    });
    console.log(url);
    return;
  }

  const sdk = new SpatioCadSdk();
  try {
    if (cmd === "version") {
      console.log(await sdk.version());
      return;
    }

    const apiKey = requireApiKey();
    const initOpts = {
      apiKey,
      origin: getFlag("--origin"),
      bundleId: getFlag("--bundle-id"),
      cacheDir: getFlag("--cache-dir"),
      endpoint: getFlag("--endpoint", process.env.SPATIOCAD_ENDPOINT),
    };

    const status = await sdk.init(initOpts);

    if (cmd === "activate") {
      console.log(JSON.stringify(status, null, 2));
      return;
    }

    if (cmd === "inspect") {
      const file = args[1];
      if (!file || file.startsWith("--")) {
        throw new Error("inspect requires an input drawing path");
      }
      const doc = await sdk.openDrawing(path.resolve(file));
      try {
        const info = await doc.inspect();
        console.log(JSON.stringify(info, null, 2));
      } finally {
        await doc.close();
      }
      return;
    }

    if (cmd === "export") {
      const file = args[1];
      if (!file || file.startsWith("--")) {
        throw new Error("export requires an input drawing path");
      }
      const to = getFlag("--to", "svg");
      const out = getFlag("--out");
      if (!out) {
        throw new Error("export requires --out <output-file>");
      }
      const doc = await sdk.openDrawing(path.resolve(file));
      try {
        const bytes = await doc.export(to);
        fs.writeFileSync(path.resolve(out), bytes);
        console.log(`Exported ${bytes.length} bytes to ${path.resolve(out)}`);
      } finally {
        await doc.close();
      }
      return;
    }

    if (cmd === "new") {
      const out = getFlag("--out", "drawing.dxf");
      const doc = await sdk.newDrawing({ metric: !hasFlag("--imperial") });
      try {
        const bytes = await doc.export(path.extname(out).slice(1) || "dxf");
        fs.writeFileSync(path.resolve(out), bytes);
        console.log(`Created ${bytes.length} bytes at ${path.resolve(out)}`);
      } finally {
        await doc.close();
      }
      return;
    }

    throw new Error(`Unknown command: ${cmd}`);
  } finally {
    await sdk.close();
  }
}

main().catch((err) => {
  console.error(err?.message || String(err));
  process.exit(1);
});
