using SpatioCAD.Sdk;

// Optional: omit SPATIOCAD_API_KEY for keyless Demo Version mode, or set sc_live_... to remove watermarks.
string? apiKey = Environment.GetEnvironmentVariable("SPATIOCAD_API_KEY");

Console.WriteLine($"SpatioCAD SDK version: {SpatioCadSdk.Version()}");
string status = SpatioCadSdk.Init(new SpatioCadInitOptions
{
    ApiKey = apiKey,
    BundleId = "com.spatiocad.example.dotnet",
});
Console.WriteLine($"License: {status}");

using SpatioCadDocument doc = SpatioCadSdk.NewDrawing(metric: true);
doc.ExecJson("line", new { points = new[] { new[] { 0, 0 }, new[] { 4500, 0 } } });
Console.WriteLine($"Inspect: {doc.InspectJson()}");

byte[] dxfBytes = doc.Export("dxf");
Console.WriteLine($"Exported DXF bytes: {dxfBytes.Length}");
return 0;
