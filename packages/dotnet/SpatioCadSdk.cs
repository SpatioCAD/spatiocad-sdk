using System.Runtime.InteropServices;
using System.Text.Json;

namespace SpatioCAD.Sdk;

public sealed class SpatioCadException : Exception
{
    public SpatioCadException(string message) : base(message) { }
}

public sealed record SpatioCadInitOptions
{
    public string? ApiKey { get; init; }
    public string? BundleId { get; init; }
    public string? Origin { get; init; }
    public string? CacheDir { get; init; }
    public string Endpoint { get; init; } = "https://spatiocad.com/api/sdk/activate";
}

public static class SpatioCadSdk
{
    internal const string KeylessDemoInfoMessage =
        "[SpatioCAD] Running in keyless Demo Version mode (bottom-right & export/print watermark active). Get a license key to remove watermarks: https://spatiocad.com/account";

    private static int _demoNoticeLogged;
    private static bool _initialized;
    private static bool _explicitKeyFailed;

    internal static void LogDemoNoticeOnce()
    {
        if (Interlocked.Exchange(ref _demoNoticeLogged, 1) == 0)
        {
            Console.Error.WriteLine(KeylessDemoInfoMessage);
        }
    }

    public static string Version()
    {
        IntPtr ptr = SpatioCadNative.spatiocad_version();
        return Marshal.PtrToStringUTF8(ptr) ?? "0.0.0";
    }

    public static string Init(SpatioCadInitOptions? options = null)
    {
        options ??= new SpatioCadInitOptions();
        string? rawKey = options.ApiKey ?? Environment.GetEnvironmentVariable("SPATIOCAD_API_KEY");
        string trimmedKey = rawKey?.Trim() ?? string.Empty;

        string cfgJson = JsonSerializer.Serialize(new
        {
            apiKey = trimmedKey,
            bundleId = options.BundleId,
            origin = options.Origin,
            cacheDir = options.CacheDir,
            endpoint = options.Endpoint,
        });

        _explicitKeyFailed = false;
        int rc = SpatioCadNative.spatiocad_init(cfgJson);
        if (rc != 0)
        {
            _initialized = false;
            _explicitKeyFailed = !string.IsNullOrEmpty(trimmedKey);
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("spatiocad_init failed"));
        }

        _initialized = true;
        _explicitKeyFailed = false;
        if (string.IsNullOrEmpty(trimmedKey))
        {
            LogDemoNoticeOnce();
        }

        return LicenseStatusJson();
    }

    public static string LicenseStatusJson()
    {
        IntPtr ptr = SpatioCadNative.spatiocad_license_status_json();
        if (ptr == IntPtr.Zero)
        {
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("SDK license status unavailable"));
        }
        return SpatioCadNative.TakeOwnedString(ptr);
    }

    public static SpatioCadDocument NewDrawing(bool metric = true)
    {
        IntPtr handle = SpatioCadNative.spatiocad_doc_new(metric ? 1 : 0);
        if (handle == IntPtr.Zero)
        {
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("spatiocad_doc_new failed"));
        }
        if (!_initialized && !_explicitKeyFailed)
        {
            LogDemoNoticeOnce();
        }
        return new SpatioCadDocument(handle);
    }

    public static SpatioCadDocument OpenDrawing(string filePath)
    {
        byte[] bytes = File.ReadAllBytes(filePath);
        return OpenBytes(Path.GetFileName(filePath), bytes);
    }

    public static SpatioCadDocument OpenBytes(string name, byte[] bytes)
    {
        if (bytes is null || bytes.Length == 0)
        {
            throw new ArgumentException("Drawing bytes must not be empty.", nameof(bytes));
        }
        IntPtr handle = SpatioCadNative.spatiocad_doc_open_bytes(
            string.IsNullOrWhiteSpace(name) ? "Drawing.dxf" : name,
            bytes,
            (nuint)bytes.Length);
        if (handle == IntPtr.Zero)
        {
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("spatiocad_doc_open_bytes failed"));
        }
        if (!_initialized && !_explicitKeyFailed)
        {
            LogDemoNoticeOnce();
        }
        return new SpatioCadDocument(handle);
    }

    public static string BuildEmbedUrl(object options)
    {
        string json = JsonSerializer.Serialize(options);
        IntPtr ptr = SpatioCadNative.spatiocad_build_embed_url(json);
        if (ptr == IntPtr.Zero)
        {
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("spatiocad_build_embed_url failed"));
        }
        return SpatioCadNative.TakeOwnedString(ptr);
    }
}

public sealed class SpatioCadDocument : IDisposable
{
    private IntPtr _handle;

    internal SpatioCadDocument(IntPtr handle)
    {
        _handle = handle;
    }

    public string InspectJson()
    {
        EnsureOpen();
        IntPtr ptr = SpatioCadNative.spatiocad_doc_inspect_json(_handle);
        if (ptr == IntPtr.Zero)
        {
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("inspect failed"));
        }
        return SpatioCadNative.TakeOwnedString(ptr);
    }

    public string ExecJson(string command, object? parameters = null)
    {
        EnsureOpen();
        if (string.IsNullOrWhiteSpace(command))
        {
            throw new ArgumentException("command must not be empty.", nameof(command));
        }
        string? paramsJson = parameters is null ? null : JsonSerializer.Serialize(parameters);
        IntPtr ptr = SpatioCadNative.spatiocad_doc_exec_json(_handle, command, paramsJson);
        if (ptr == IntPtr.Zero)
        {
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("exec failed"));
        }
        return SpatioCadNative.TakeOwnedString(ptr);
    }

    public byte[] Export(string formatOrName = "dxf")
    {
        EnsureOpen();
        int rc = SpatioCadNative.spatiocad_doc_export(
            _handle,
            formatOrName,
            out IntPtr outPtr,
            out nuint outLen);
        if (rc != 0)
        {
            throw new SpatioCadException(SpatioCadNative.LastErrorOr("export failed"));
        }
        try
        {
            int len = checked((int)outLen);
            byte[] result = new byte[len];
            if (len > 0 && outPtr != IntPtr.Zero)
            {
                Marshal.Copy(outPtr, result, 0, len);
            }
            return result;
        }
        finally
        {
            if (outPtr != IntPtr.Zero && outLen > 0)
            {
                SpatioCadNative.spatiocad_free_bytes(outPtr, outLen);
            }
        }
    }

    private void EnsureOpen()
    {
        if (_handle == IntPtr.Zero)
        {
            throw new ObjectDisposedException(nameof(SpatioCadDocument));
        }
    }

    public void Dispose()
    {
        if (_handle != IntPtr.Zero)
        {
            SpatioCadNative.spatiocad_doc_close(_handle);
            _handle = IntPtr.Zero;
        }
        GC.SuppressFinalize(this);
    }

    ~SpatioCadDocument() => Dispose();
}
