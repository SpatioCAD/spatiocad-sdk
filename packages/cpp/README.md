# SpatioCAD C / C++ SDK (`include/spatiocad.h` & `SpatioCad.hpp`)

Official MIT-licensed C-ABI header and C++17 RAII wrapper for the stripped proprietary `spatiocad_ffi` library.

> **Keyless Demo Mode & Optional SDK Key**: `spatiocad::Sdk::init()` and `spatiocad::Document::create_new()` work immediately **without** an `api_key` in keyless **Demo Version** mode (visual 2D/3D exports include a `"Demo Version"` watermark and an informational message is logged to `std::clog`/`stderr`). Pass an optional SDK Key (`sc_live_...`) from [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks. Explicit invalid or expired keys still throw `spatiocad::SdkError`.

## Quick Start

```cpp
#include "SpatioCad.hpp"

int main() {
    // Keyless Demo Version mode (or set opts.api_key = "sc_live_..." to remove watermarks)
    spatiocad::InitOptions opts;
    if (const char* k = std::getenv("SPATIOCAD_API_KEY")) opts.api_key = k;
    opts.bundle_id = "com.example.cpp";

    auto status = spatiocad::Sdk::init(opts);
    auto doc = spatiocad::Document::create_new(true);
    doc.exec_json("line", R"({"points":[[0,0],[5000,3200]]})");
    auto dxf = doc.export_bytes("dxf");
}
```

See [`../../docs/windows-dotnet-cpp.md`](../../docs/windows-dotnet-cpp.md) for linking instructions.
