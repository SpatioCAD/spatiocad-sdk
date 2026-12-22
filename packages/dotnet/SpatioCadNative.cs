using System.Runtime.InteropServices;

namespace SpatioCAD.Sdk;

internal static class SpatioCadNative
{
    private const string LibraryName = "spatiocad_ffi";

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_version();

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern int spatiocad_init(
        [MarshalAs(UnmanagedType.LPUTF8Str)] string configJson);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_last_error();

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_license_status_json();

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_doc_open_bytes(
        [MarshalAs(UnmanagedType.LPUTF8Str)] string name,
        byte[] bytes,
        nuint len);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_doc_new(int metric);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_doc_inspect_json(IntPtr doc);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_doc_exec_json(
        IntPtr doc,
        [MarshalAs(UnmanagedType.LPUTF8Str)] string command,
        [MarshalAs(UnmanagedType.LPUTF8Str)] string? paramsJson);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern int spatiocad_doc_export(
        IntPtr doc,
        [MarshalAs(UnmanagedType.LPUTF8Str)] string formatOrName,
        out IntPtr outBytes,
        out nuint outLen);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern IntPtr spatiocad_build_embed_url(
        [MarshalAs(UnmanagedType.LPUTF8Str)] string optionsJson);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void spatiocad_doc_close(IntPtr doc);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void spatiocad_free_string(IntPtr ptr);

    [DllImport(LibraryName, CallingConvention = CallingConvention.Cdecl)]
    internal static extern void spatiocad_free_bytes(IntPtr ptr, nuint len);

    internal static string TakeOwnedString(IntPtr ptr)
    {
        if (ptr == IntPtr.Zero) return string.Empty;
        try
        {
            return Marshal.PtrToStringUTF8(ptr) ?? string.Empty;
        }
        finally
        {
            spatiocad_free_string(ptr);
        }
    }

    internal static string LastErrorOr(string fallback)
    {
        IntPtr ptr = spatiocad_last_error();
        return ptr != IntPtr.Zero ? TakeOwnedString(ptr) : fallback;
    }
}
