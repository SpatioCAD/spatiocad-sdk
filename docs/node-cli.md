# Node.js & CLI SDK (`@spatiocad/sdk-node`)

> **Keyless Demo Mode & Optional SDK Key**: `SpatioCadSdk` and `spatiocad-cli` work immediately **without** an `apiKey` in keyless **Demo Version** mode (all CAD/BIM commands run with a `"Demo Version"` watermark on visual exports and an informational notice on `stderr`, keeping `stdout` JSON clean). Pass `--api-key <sc_live_...>` or set `SPATIOCAD_API_KEY` from [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks. Explicit invalid or expired keys still fail deterministically.

## Programmatic Usage

```js
import fs from "node:fs";
import { SpatioCadSdk } from "@spatiocad/sdk-node";

// Omit apiKey for keyless Demo Version mode, or pass SPATIOCAD_API_KEY (sc_live_...)
const sdk = await SpatioCadSdk.init({
  apiKey: process.env.SPATIOCAD_API_KEY,
  bundleId: "com.example.cad-pipeline",
});

try {
  const doc = await sdk.newDrawing({ metric: true });
  await doc.exec("line", { points: [[0, 0], [3600, 0]] });
  const inspect = await doc.inspect();
  console.log(inspect.stats);

  const dxfBytes = await doc.export("dxf");
  fs.writeFileSync("plan.dxf", dxfBytes);
  await doc.close();
} finally {
  await sdk.close();
}
```

## CLI Usage (`spatiocad-cli`)

```bash
# Optional: set SPATIOCAD_API_KEY="sc_live_eu_..." to remove export watermarks

# Check license / demo status (outputs JSON to stdout)
node packages/node/bin/spatiocad-cli.mjs activate --bundle-id com.example.cli

# Inspect a DXF/DWG/SVG drawing
node packages/node/bin/spatiocad-cli.mjs inspect plan.dxf

# Convert/export to SVG, DXF, DWG, PNG, or PDF
node packages/node/bin/spatiocad-cli.mjs export plan.dxf --to svg --out plan.svg

# Create a new metric drawing
node packages/node/bin/spatiocad-cli.mjs new --out empty.dxf
```

See runnable demo: [`examples/node-cli/demo.mjs`](../examples/node-cli/demo.mjs).
