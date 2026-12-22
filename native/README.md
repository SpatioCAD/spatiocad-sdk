# SpatioCAD Precompiled Native Binaries (`spatiocad_ffi`)

This directory contains stripped, proprietary precompiled native binaries of the SpatioCAD CAD/BIM engine exposing the C-ABI defined in [`../include/spatiocad.h`](../include/spatiocad.h).

> **Mandatory SDK Key**: All third-party usages of `spatiocad_ffi` require a valid SDK Key (`sc_live_...`) from [`https://spatiocad.com/account`](https://spatiocad.com/account) passed to `spatiocad_init()`.

## Platform Matrix

| Platform | Target Directory / Artifact | Bundled Locally in Repo | Additional Download / CI Release Source |
| :--- | :--- | :--- | :--- |
| **Windows x64** | `native/win-x64/spatiocad_ffi.dll`, `spatiocad_ffi.dll.lib`, `libspatiocad_ffi.dll.a` | **Yes** | GitHub Releases & [`spatiocad.com/account?tab=downloads`](https://spatiocad.com/account?tab=downloads) |
| **Android `arm64-v8a`** | `native/android/arm64-v8a/libspatiocad_ffi.so` | **Yes** | Maven / `.aar` release artifacts & `spatiocad.com/account?tab=downloads` |
| **macOS Universal (`arm64` + `x86_64`)** | `native/macos-universal/libspatiocad_ffi.dylib` | Fetched on release | GitHub Releases (`SpatioCADCore-macos.tar.gz`) & `spatiocad.com/account?tab=downloads` |
| **Apple XCFramework (macOS + iOS + iOS Simulator)** | `native/ios-xcframework/SpatioCADCore.xcframework` | Fetched on release | Swift Package Manager binary target release URL & `spatiocad.com/account?tab=downloads` |
| **Linux x64 (`manylinux_2_28`)** | `native/linux-x64/libspatiocad_ffi.so` | Fetched on release | GitHub Releases (`spatiocad_ffi-linux-x64.tar.gz`) & `spatiocad.com/account?tab=downloads` |

## Symbol Stripping & Security
All native binaries are compiled with LTO, `panic = "abort"`, `debug = 0`, and stripped symbols (no DWARF debug info, `.pdb`, or Rust source paths). Run `node scripts/check_zero_source.mjs .` at the repository root to verify.
