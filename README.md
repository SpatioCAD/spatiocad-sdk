# SpatioCAD Multi-Platform Binary SDK (`spatiocad-sdk`)

Official MIT-licensed thin wrappers, C/C++ headers, runnable examples, and documentation for embedding **SpatioCAD** — the 2D/3D BIM & CAD floor plan engine (`DWG`, `DXF`, `SVG`, `PDF`, `GLB`) — across **Web/React**, **Node.js/CLI**, **Python**, **Windows (.NET / C# / C++)**, **macOS/iOS (Swift / SwiftUI)**, and **Android (Kotlin / Jetpack Compose)**.

> **Mandatory Developer SDK Key**: All third-party integrations require a valid SDK Key (`sc_live_...`) generated in your SpatioCAD Account Panel at **[`https://spatiocad.com/account`](https://spatiocad.com/account)**. Initializing any SDK target without a valid `apiKey` (or on an unauthorized domain/bundle ID) fails deterministically.

---

## Repository Structure & Licensing

- **MIT License (`LICENSE`)**: Covers all wrapper packages (`packages/*`), C/C++ header (`include/spatiocad.h`), examples (`examples/*`), tests, and documentation.
- **Proprietary Binary Core (`NOTICE.md`)**: The compiled `spatiocad_ffi` native binaries under `native/` and the hosted/packaged SpatioCAD WebAssembly runtime are **proprietary stripped binaries** — zero Rust engine source code is included in this repository.

| Platform | Package / Path | Editor Component | Native FFI Engine | Guide |
| :--- | :--- | :--- | :--- | :--- |
| **Web / `<spatiocad-floorplan>`** | `packages/web` (`spatiocad`) | `SpatioCAD.mount` / Web Component | Hosted / WASM runtime | [`docs/web-react.md`](docs/web-react.md) |
| **React** | `packages/react` (`@spatiocad/react-bim-editor`) | `<BimEditor options={{ apiKey }} />` | `postMessage` handshake | [`docs/web-react.md`](docs/web-react.md) |
| **Node.js / CLI** | `packages/node` (`@spatiocad/sdk-node`) | `buildEmbedUrl()` | `SpatioCadSdk` / `spatiocad-cli` | [`docs/node-cli.md`](docs/node-cli.md) |
| **Python** | `packages/python` (`spatiocad`) | `BimEditor` (Jupyter/Streamlit/pywebview) | `ctypes` over `spatiocad_ffi` | [`docs/python.md`](docs/python.md) |
| **.NET (C#)** | `packages/dotnet` (`SpatioCAD.BimEditor`) | `BimEditorControl` (WebView2) | `SpatioCadDocument` P/Invoke | [`docs/windows-dotnet-cpp.md`](docs/windows-dotnet-cpp.md) |
| **C / C++** | `include/spatiocad.h` & `packages/cpp` | `SpatioCad::Sdk::build_embed_url` | `spatiocad::Document` RAII | [`docs/windows-dotnet-cpp.md`](docs/windows-dotnet-cpp.md) |
| **macOS & iOS (Swift)** | `packages/swift` (`SpatioCAD`) | `BimEditor` SwiftUI `View` | `SpatioCadDocument` over `.xcframework` | [`docs/apple-swift.md`](docs/apple-swift.md) |
| **Android (Kotlin)** | `packages/android` (`com.spatiocad:bim-editor`) | `@Composable fun BimEditor` | JNI over `libspatiocad_ffi.so` | [`docs/android-kotlin.md`](docs/android-kotlin.md) |

---

## Quick Start: SDK Key & Licensing

1. Sign in at **[`https://spatiocad.com/account`](https://spatiocad.com/account)** and create an SDK Key (`sc_live_...`).
2. Configure:
   - **Access Mode**: `ro` (read-only viewer, blocks mutations) or `rw` (full authoring + `new_drawing` + `exec`).
   - **Allowed Origins / Domains** (for Web/React/Embeds): e.g. `example.com`, `localhost`.
   - **Allowed App Bundle IDs** (for Desktop/Mobile native FFI): e.g. `com.example.myapp`.
3. Pass `apiKey` during SDK initialization. The native core & WASM runtime activate via `POST https://spatiocad.com/api/sdk/activate`, cache the **Ed25519-signed license certificate** locally, refresh silently after **7 days**, and support a **30-day offline grace window**.

See [`docs/licensing.md`](docs/licensing.md) for full details on Ed25519 verification, offline caching, `ro`/`rw` enforcement, and white-label plans.

---

## Local Verification & Zero-Source Guard

```bash
npm test
node scripts/check_zero_source.mjs .
```

`npm test` compiles the Node FFI bridge and C test binary against `include/spatiocad.h` and `native/win-x64/spatiocad_ffi.dll`, validates deterministic rejection of missing/invalid `apiKey`s and embed URL handling, tests `@spatiocad/sdk-node` and `spatiocad-cli`, and scans the entire tree (and any binary archives) to ensure **zero `.rs` / `Cargo.toml` / `Cargo.lock` / private key / unstripped DWARF debug sections**.
