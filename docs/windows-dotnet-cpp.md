# Windows (.NET / C# & C/C++) SDK

> **SDK Key Required**: Pass `ApiKey` / `apiKey` from [`https://spatiocad.com/account`](https://spatiocad.com/account).

## .NET / C# (`SpatioCAD.BimEditor`)

### Native P/Invoke Engine
```csharp
using SpatioCAD.Sdk;

SpatioCadSdk.Init(new SpatioCadInitOptions
{
    ApiKey = Environment.GetEnvironmentVariable("SPATIOCAD_API_KEY")!,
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
    ApiKey = apiKey,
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
opts.api_key = std::getenv("SPATIOCAD_API_KEY");
opts.bundle_id = "com.example.cpp";
auto status = spatiocad::Sdk::init(opts);
auto doc = spatiocad::Document::create_new(true);
doc.exec_json("line", R"({"points":[[0,0],[5000,3200]]})");
auto dxf = doc.export_bytes("dxf");
```

Link against `native/win-x64/spatiocad_ffi.dll.lib` (MSVC) or `native/win-x64/libspatiocad_ffi.dll.a` (MinGW/GCC) and keep `spatiocad_ffi.dll` alongside your executable. See [`examples/c-cpp/`](../examples/c-cpp/) and [`examples/dotnet/`](../examples/dotnet/).
