import fs from "node:fs";
import path from "node:path";
import { SpatioCadSdk, buildEmbedUrl } from "../../packages/node/src/index.mjs";

const apiKey = process.env.SPATIOCAD_API_KEY;
if (!apiKey) {
  console.error("Set SPATIOCAD_API_KEY (get an SDK key at https://spatiocad.com/account)");
  process.exit(1);
}

const sdk = await SpatioCadSdk.init({
  apiKey,
  bundleId: "com.spatiocad.example.node",
});

try {
  console.log("Version:", await sdk.version());
  console.log("License:", await sdk.licenseStatus());

  const doc = await sdk.newDrawing({ metric: true });
  await doc.exec("line", { points: [[0, 0], [3600, 0]] });
  const inspect = await doc.inspect();
  console.log("Entity count:", inspect?.stats?.entityCount);

  const dxf = await doc.export("dxf");
  const outPath = path.resolve("demo_output.dxf");
  fs.writeFileSync(outPath, dxf);
  console.log(`Exported ${dxf.length} bytes to ${outPath}`);
  await doc.close();

  console.log("Embed URL (key omitted):", buildEmbedUrl({ apiKey, preset: "floor-plan", country: "PL" }));
} finally {
  await sdk.close();
}
