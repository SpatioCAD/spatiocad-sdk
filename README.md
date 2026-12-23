# SpatioCAD Multi-Platform Binary SDK (`spatiocad-sdk`)

Official MIT-licensed thin wrappers, C/C++ headers, runnable examples, and documentation for embedding **SpatioCAD** — the 2D/3D BIM & CAD floor plan engine (`DWG`, `DXF`, `SVG`, `PDF`, `GLB`) — across **Web/React**, **Node.js/CLI**, **Python**, **Windows (.NET / C# / C++)**, **macOS/iOS (Swift / SwiftUI)**, and **Android (Kotlin / Jetpack Compose)**.

> **Keyless Demo Mode & Optional SDK Key**: Every SpatioCAD target works immediately **without** an `apiKey` in keyless **Demo Version** mode — all 2D/3D CAD & BIM features run normally while showing a compact bottom-right **`Demo Version`** logo watermark, logging an informational console notice, and watermarking browser prints & visual exports (`PDF`, `PNG`/`JPG`, `SVG`, print sheets, 3D snapshots/renders). Create an optional SDK Key (`sc_live_...`) at **[`https://spatiocad.com/account`](https://spatiocad.com/account)** to remove watermarks. Explicitly passing an invalid, expired, or unauthorized `apiKey` still fails deterministically.

---

## Repository Structure & Licensing

- **MIT License (`LICENSE`)**: Covers all wrapper packages (`packages/*`), C/C++ header (`include/spatiocad.h`), examples (`examples/*`), tests, and documentation.
- **Proprietary Binary Core (`NOTICE.md`)**: The compiled `spatiocad_ffi` native binaries under `native/` and the hosted/packaged SpatioCAD WebAssembly runtime are **proprietary stripped binaries** — zero Rust engine source code is included in this repository.

| Platform | Package / Path | Editor Component | Native FFI Engine | Guide |
| :--- | :--- | :--- | :--- | :--- |
| **Web / `<spatiocad-floorplan>`** | `packages/web` (`spatiocad`) | `SpatioCAD.mount` / Web Component | Hosted / WASM runtime | [`docs/web-react.md`](docs/web-react.md) |
| **React** | `packages/react` (`@spatiocad/react-bim-editor`) | `<BimEditor options={{ preset: "floor-plan" }} />` | `postMessage` handshake | [`docs/web-react.md`](docs/web-react.md) |
| **Node.js / CLI** | `packages/node` (`@spatiocad/sdk-node`) | `buildEmbedUrl()` | `SpatioCadSdk` / `spatiocad-cli` | [`docs/node-cli.md`](docs/node-cli.md) |
| **Python** | `packages/python` (`spatiocad`) | `BimEditor` (Jupyter/Streamlit/pywebview) | `ctypes` over `spatiocad_ffi` | [`docs/python.md`](docs/python.md) |
| **.NET (C#)** | `packages/dotnet` (`SpatioCAD.BimEditor`) | `BimEditorControl` (WebView2) | `SpatioCadDocument` P/Invoke | [`docs/windows-dotnet-cpp.md`](docs/windows-dotnet-cpp.md) |
| **C / C++** | `include/spatiocad.h` & `packages/cpp` | `SpatioCad::Sdk::build_embed_url` | `spatiocad::Document` RAII | [`docs/windows-dotnet-cpp.md`](docs/windows-dotnet-cpp.md) |
| **macOS & iOS (Swift)** | `packages/swift` (`SpatioCAD`) | `BimEditor` SwiftUI `View` | `SpatioCadDocument` over `.xcframework` | [`docs/apple-swift.md`](docs/apple-swift.md) |
| **Android (Kotlin)** | `packages/android` (`com.spatiocad:bim-editor`) | `@Composable fun BimEditor` | JNI over `libspatiocad_ffi.so` | [`docs/android-kotlin.md`](docs/android-kotlin.md) |

---

## Quick Start: Keyless Demo Mode & Optional SDK Key

1. **Zero-Key Start**: Omit `apiKey` in any wrapper to run immediately in **Demo Version** mode (full CAD/BIM features with `"Demo Version"` watermark on viewports, prints, and visual exports).
2. **Remove Watermarks (Optional)**: Sign in at **[`https://spatiocad.com/account`](https://spatiocad.com/account)** and create an SDK Key (`sc_live_...`).
   - **Access Mode**: `ro` (read-only viewer, blocks mutations) or `rw` (full authoring + `new_drawing` + `exec`).
   - **Allowed Origins / Domains** (for Web/React/Embeds): e.g. `example.com`, `localhost`.
   - **Allowed App Bundle IDs** (for Desktop/Mobile native FFI): e.g. `com.example.myapp`.
3. Pass `apiKey` during SDK initialization. The native core & WASM runtime activate via `POST https://spatiocad.com/api/sdk/activate`, cache the **Ed25519-signed license certificate** locally, refresh silently after **7 days**, and support a **30-day offline grace window**.

See [`docs/licensing.md`](docs/licensing.md) for full details on keyless Demo Version mode, Ed25519 verification, offline caching, `ro`/`rw` enforcement, and white-label plans.

---

## Local Verification & Zero-Source Guard

```bash
npm test
node scripts/check_zero_source.mjs .
```

`npm test` compiles the Node FFI bridge and C test binary against `include/spatiocad.h` and `native/win-x64/spatiocad_ffi.dll`, validates keyless Demo Version mode alongside deterministic rejection of invalid/expired `apiKey`s and embed URL handling, tests `@spatiocad/sdk-node` and `spatiocad-cli`, and scans the entire tree (and any binary archives) to ensure **zero `.rs` / `Cargo.toml` / `Cargo.lock` / private key / unstripped DWARF debug sections**.
