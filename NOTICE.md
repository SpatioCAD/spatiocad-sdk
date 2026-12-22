# Third-Party & Proprietary Binary Notice

## 1. Open-Source SDK Wrappers & Examples (MIT License)
All SDK wrapper source code, C/C++ headers (`include/spatiocad.h`), React/Web/Node/Python/.NET/Swift/Kotlin bindings, sample applications, tests, and documentation in this repository are licensed under the **MIT License** (see `LICENSE`).

## 2. Proprietary SpatioCAD Core Engine (`spatiocad_ffi` & WebAssembly Runtime)
The compiled native binary libraries (`spatiocad_ffi.dll`, `libspatiocad_ffi.so`, `libspatiocad_ffi.dylib`, `SpatioCADCore.xcframework`, import libraries) and the hosted/packaged SpatioCAD WebAssembly runtime (`spatiocad_wasm`) are **proprietary software** owned by SpatioCAD (`https://spatiocad.com`).

- The proprietary binary core is distributed **strictly as stripped precompiled binaries** (no Rust engine source code is included or licensed under MIT).
- Runtime initialization on all third-party integrations requires a valid **SpatioCAD SDK Key** (`apiKey`, obtained from `https://spatiocad.com/account`) verified via Ed25519-signed license certificates (`POST https://spatiocad.com/api/sdk/activate`).
- Cached certificates support 7-day background refresh and a 30-day offline grace window, enforcing domain/origin allowlists, mobile/desktop bundle IDs, and `ro` (read-only) vs `rw` (read-write) access controls.
- Reverse engineering, decompilation, tampering with license verification, or redistributing the proprietary core outside authorized SDK integrations is prohibited unless expressly permitted in writing by SpatioCAD.
