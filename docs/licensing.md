# Licensing, Keyless Demo Mode, SDK Keys & Binary Distribution

## 1. Keyless Demo Version Mode & Optional SDK Key (`apiKey`)
Every SpatioCAD target—Web/WASM embeds, React, Node.js/CLI, Python, .NET, C/C++, Swift, and Android—works out of the box **without** an `apiKey` in **keyless Demo Version mode**:

- **Full Feature Access**: Opening, inspecting, authoring, 2D/3D viewing, and exporting all work without `ERR_LICENSE_REQUIRED`.
- **Demo Version Watermark**: Keyless sessions display a compact bottom-right SpatioCAD logo pill labeled **`Demo Version`**, log an informational console message linking to [`https://spatiocad.com/account`](https://spatiocad.com/account), and watermark browser prints (`@media print`) and visual 2D/3D exports (PDF, PNG/JPEG/BMP/TIFF, SVG, print sheets, 3D snapshots, and renders).
- **Optional SDK Key (`sc_live_...`)**: Obtaining a free or commercial SDK Key (`sc_live_<region>_...`) from [`https://spatiocad.com/account`](https://spatiocad.com/account) unlocks unwatermarked mode (`free` plan third-party embeds show a subtle *Powered by SpatioCAD* badge without `"Demo Version"`).
- **Strict Rejection of Invalid Explicit Keys**: Explicitly passing a malformed, revoked, expired, or origin/bundle-mismatched non-empty `apiKey` still fails deterministically (`ERR_LICENSE_INVALID`, `ERR_LICENSE_EXPIRED`, `ERR_LICENSE_ORIGIN_MISMATCH`, `ERR_LICENSE_BUNDLE_MISMATCH`).

## 2. Ed25519 Certificate Lifecycle & Offline Caching
When an `apiKey` is provided, the SDK sends `POST https://spatiocad.com/api/sdk/activate` with `{ apiKey, origin?, bundleId? }` and receives an Ed25519-signed certificate (`sc_cert_v1.<payload>.<signature>`):

- **Offline Signature Verification**: Both `spatiocad_ffi` and the WebAssembly runtime verify the Ed25519 signature locally using SpatioCAD's embedded public verifying key.
- **7-Day Background Refresh**: Once `now > refreshAfter` (7 days after issuance), cached initialization succeeds immediately and refreshes the certificate in the background.
- **30-Day Offline Grace**: Cached certificates remain valid offline up to `exp` (`iat + 30 days`, capped at any key expiration timestamp). After `exp`, network activation is required.
- **Cache Location**:
  - Native (`spatiocad_ffi`): `config.cacheDir`, or OS app cache (`%LOCALAPPDATA%\SpatioCAD\sdk_cache` on Windows, `~/Library/Caches/SpatioCAD/sdk_cache` on macOS, `$XDG_CACHE_HOME/spatiocad/sdk_cache` on Linux).
  - Browser/WASM: `localStorage` under `spatiocad.sdkCert.v1.<hashPrefix>`.

## 3. Domain/Origin, Bundle ID & `ro`/`rw` Restrictions
- **Origins**: Domain entries like `example.com` match `example.com` and subdomains (`*.example.com`). `localhost` matches `localhost` and `127.0.0.1` on any port. Web embeds transmit `apiKey` over `postMessage` (`cadcraft:auth-sdk`), preventing `apiKey` leakage in URL logs, and verify the browser-authenticated `MessageEvent.origin`.
- **Bundle IDs**: Native desktop/mobile keys with a non-empty bundle allowlist require `bundleId` to match an allowed entry (exact or `prefix.*`).
- **`ro` vs `rw` Access Mode**:
  - `ro`: Allows opening/inspecting/exporting drawings (`spatiocad_doc_open_bytes`, `inspect`, `export`, read-only commands) and blocks document creation (`spatiocad_doc_new`) or mutating commands with `ERR_LICENSE_RO_ONLY`.
  - `rw`: Enables full CAD authoring, `spatiocad_doc_new`, and all `spatiocad_doc_exec_json` commands.
- **Plan & Badge**: Free-tier licensed third-party embeds display a subtle *Powered by SpatioCAD* badge (no `"Demo Version"` watermark); Cloud/Studio plans enable white-label embedding. First-party SpatioCAD studio/extension/app certificates (`fp_studio_v1`, `fp_chrome_ext_v1`, `fp_native_app_v1`) run unwatermarked.

## 4. MIT Wrappers vs Proprietary Binary Core
- **MIT Licensed**: All files in `packages/`, `include/spatiocad.h`, `examples/`, `tests/`, and `docs/`.
- **Proprietary Binary Core**: Precompiled `spatiocad_ffi` shared libraries (`native/*`) and the WebAssembly runtime (`spatiocad_wasm`), distributed strictly stripped without source code.
