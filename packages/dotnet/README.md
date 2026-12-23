# SpatioCAD .NET SDK (`SpatioCAD.BimEditor`)

Official MIT-licensed .NET 8 (WinForms / WebView2 + P/Invoke) wrapper for the stripped proprietary `spatiocad_ffi.dll` engine.

> **Keyless Demo Mode & Optional SDK Key**: `SpatioCadSdk.Init()`, `SpatioCadSdk.NewDrawing()`, and `BimEditorControl` work immediately **without** an `ApiKey` in keyless **Demo Version** mode (bottom-right & export/print watermark active; logs informational guidance to `stderr`). Pass an optional SDK Key (`sc_live_...`) from [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks. Explicit invalid or expired keys still fail deterministically.

## Quick Start

```csharp
using SpatioCAD.Sdk;

// Keyless Demo Version mode (or pass ApiKey = "sc_live_..." to remove watermarks)
SpatioCadSdk.Init(new SpatioCadInitOptions
{
    ApiKey = Environment.GetEnvironmentVariable("SPATIOCAD_API_KEY"),
    BundleId = "com.example.winforms",
});

using var doc = SpatioCadSdk.NewDrawing(metric: true);
doc.ExecJson("line", new { points = new[] { new[] { 0, 0 }, new[] { 4500, 0 } } });
byte[] dxf = doc.Export("dxf");
```

See [`../../docs/windows-dotnet-cpp.md`](../../docs/windows-dotnet-cpp.md) for full WinForms WebView2 and C/C++ documentation.
