# Windows (.NET / C# & C/C++) SDK

> **Keyless Demo Mode & Optional SDK Key**: Both .NET (`SpatioCadSdk`, `BimEditorControl`) and C/C++ (`spatiocad_init`, `spatiocad::Sdk::init`) work immediately **without** an `ApiKey` / `api_key` in keyless **Demo Version** mode (bottom-right & export/print watermark active; logs informational guidance to `stderr` / `std::clog`). Pass an optional SDK key (`sc_live_...`) from [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks. Explicit invalid or expired keys still fail deterministically.

## .NET / C# (`SpatioCAD.BimEditor`)

### Native P/Invoke Engine
```csharp
using SpatioCAD.Sdk;

SpatioCadSdk.Init(new SpatioCadInitOptions
{
    ApiKey = Environment.GetEnvironmentVariable("SPATIOCAD_API_KEY"),
    BundleId = "com.example.winforms",
});

using var doc = SpatioCadSdk.NewDrawing(metric: true);
doc.ExecJson("line", new { points = new[] { new[] { 0, 0 }, new[] { 4500, 0 } } });
byte[] dxf = doc.Export("dxf");
```

### WebView2 `BimEditorControl`
```csharp
var editor = new BimEditorControl(new BimEditorOptions
{
    ApiKey = apiKey, // Optional: omit or pass null/"" for Demo Version mode
    Preset = "floor-plan-editor",
    AccessMode = "rw",
    Country = "PL",
});
await editor.InitializeEditorAsync();
```

`SpatioCAD.BimEditor.csproj` disables `.pdb` generation (`<IncludeSymbols>false</IncludeSymbols>`, `<DebugType>none</DebugType>`) and packages `runtimes/win-x64/native/spatiocad_ffi.dll`.

## C & C++ (`include/spatiocad.h` & `packages/cpp/include/SpatioCad.hpp`)

```cpp
#include "SpatioCad.hpp"

spatiocad::InitOptions opts;
if (const char* k = std::getenv("SPATIOCAD_API_KEY")) opts.api_key = k;
opts.bundle_id = "com.example.cpp";
auto status = spatiocad::Sdk::init(opts);
auto doc = spatiocad::Document::create_new(true);
doc.exec_json("line", R"({"points":[[0,0],[5000,3200]]})");
auto dxf = doc.export_bytes("dxf");
```

Link against `native/win-x64/spatiocad_ffi.dll.lib` (MSVC) or `native/win-x64/libspatiocad_ffi.dll.a` (MinGW/GCC) and keep `spatiocad_ffi.dll` alongside your executable. See [`examples/c-cpp/`](../examples/c-cpp/) and [`examples/dotnet/`](../examples/dotnet/).
