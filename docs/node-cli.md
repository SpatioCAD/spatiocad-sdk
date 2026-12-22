# Node.js & CLI SDK (`@spatiocad/sdk-node`)

> **SDK Key Required**: Pass `--api-key <sc_live_...>` or set `SPATIOCAD_API_KEY` from [`https://spatiocad.com/account`](https://spatiocad.com/account).

## Programmatic Usage

```js
import fs from "node:fs";
import { SpatioCadSdk } from "@spatiocad/sdk-node";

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
export SPATIOCAD_API_KEY="sc_live_eu_..."

# Verify SDK key & inspect cached/activated license claims
node packages/node/bin/spatiocad-cli.mjs activate --bundle-id com.example.cli

# Inspect a DXF/DWG/SVG drawing
node packages/node/bin/spatiocad-cli.mjs inspect plan.dxf

# Convert/export to SVG, DXF, DWG, PNG, or PDF
node packages/node/bin/spatiocad-cli.mjs export plan.dxf --to svg --out plan.svg

# Create a new metric drawing (requires rw key)
node packages/node/bin/spatiocad-cli.mjs new --out empty.dxf
```

See runnable demo: [`examples/node-cli/demo.mjs`](../examples/node-cli/demo.mjs).
