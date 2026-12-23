# `@spatiocad/sdk-node` — Official SpatioCAD Node.js & CLI Native SDK

Official MIT-licensed Node.js & CLI wrapper for the stripped proprietary SpatioCAD native CAD/BIM engine (`spatiocad_ffi`).

> **Keyless Demo Mode & Optional SDK Key**: Every command and API works out of the box **without** an `apiKey` in keyless **Demo Version** mode (all features enabled; visual 2D/3D exports include a subtle `"Demo Version"` watermark and an informational message is logged to `stderr`). Pass an optional SpatioCAD SDK Key (`sc_live_...`) from **[https://spatiocad.com/account](https://spatiocad.com/account)** to remove watermarks. Explicit invalid or expired keys still fail deterministically.

## Installation

```bash
npm install @spatiocad/sdk-node
```

Point `SPATIOCAD_FFI_PATH` (or `libraryPath`) to the stripped platform binary (`spatiocad_ffi.dll`, `libspatiocad_ffi.so`, or `libspatiocad_ffi.dylib`) from [`https://github.com/SpatioCAD/spatiocad-sdk/tree/main/native`](https://github.com/SpatioCAD/spatiocad-sdk/tree/main/native) or [`https://spatiocad.com/account?tab=downloads`](https://spatiocad.com/account?tab=downloads).

## Quick Start

```js
import { SpatioCadSdk } from "@spatiocad/sdk-node";

// Omit apiKey for keyless Demo Version mode, or pass SPATIOCAD_API_KEY (sc_live_...)
const sdk = await SpatioCadSdk.init({
  apiKey: process.env.SPATIOCAD_API_KEY,
  bundleId: "com.example.my-bim-tool",
});

const doc = await sdk.newDrawing({ metric: true });
await doc.exec("add_wall", { x1: 0, y1: 0, x2: 5000, y2: 0, thickness: 240 });
const dxfBytes = await doc.export("dxf");
await doc.close();
await sdk.close();
```

## Links

- **Multi-Platform SDK Repository**: [https://github.com/SpatioCAD/spatiocad-sdk](https://github.com/SpatioCAD/spatiocad-sdk)
- **React & WebAssembly Component**: [`@spatiocad/react-bim-editor`](https://www.npmjs.com/package/@spatiocad/react-bim-editor) · [`spatiocad`](https://www.npmjs.com/package/spatiocad)
- **SDK Keys & Downloads**: [https://spatiocad.com/account](https://spatiocad.com/account)
