using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;

namespace SpatioCAD.Sdk;

public sealed record BimEditorOptions
{
    public string? ApiKey { get; init; }
    public string BaseUrl { get; init; } = "https://spatiocad.com/embed/";
    public string Preset { get; init; } = "floor-plan";
    public string AccessMode { get; init; } = "ro";
    public string? Country { get; init; }
    public string Theme { get; init; } = "dark";
    public string Lang { get; init; } = "en";
    public string? ViewMode { get; init; }
    public bool Sample { get; init; } = true;
}

/// <summary>
/// WinForms / WebView2 BIM Editor control matching the React &lt;BimEditor /&gt; API.
/// Runs in keyless Demo Version mode when ApiKey is omitted and sends optional ApiKey via postMessage handshake.
/// </summary>
public sealed class BimEditorControl : UserControl
{
    private readonly WebView2 _webView;
    private readonly BimEditorOptions _options;

    public BimEditorControl(BimEditorOptions? options = null)
    {
        _options = options ?? new BimEditorOptions();
        _webView = new WebView2 { Dock = DockStyle.Fill };
        Controls.Add(_webView);
    }

    public async Task InitializeEditorAsync()
    {
        await _webView.EnsureCoreWebView2Async();
        string embedUrl = SpatioCadSdk.BuildEmbedUrl(new
        {
            baseUrl = _options.BaseUrl,
            host = "parent",
            preset = _options.Preset,
            accessMode = _options.AccessMode,
            country = _options.Country,
            theme = _options.Theme,
            lang = _options.Lang,
            viewMode = _options.ViewMode,
            sample = _options.Sample,
            includeApiKeyInUrl = false,
        });

        string trimmedKey = _options.ApiKey?.Trim() ?? string.Empty;
        if (string.IsNullOrEmpty(trimmedKey))
        {
            SpatioCadSdk.LogDemoNoticeOnce();
        }

        string targetOrigin = new Uri(embedUrl).GetLeftPart(UriPartial.Authority);
        string targetOriginLiteral = JsonSerializer.Serialize(targetOrigin);
        string keyLiteral = JsonSerializer.Serialize(trimmedKey);
        string authJson = string.IsNullOrEmpty(trimmedKey)
            ? JsonSerializer.Serialize(new
            {
                type = "cadcraft:auth-sdk",
                apiKey = string.Empty,
                mode = "demo",
            })
            : JsonSerializer.Serialize(new
            {
                type = "cadcraft:auth-sdk",
                apiKey = trimmedKey,
            });

        string docStartScript =
            $"window.__SPATIOCAD_API_KEY__ = {keyLiteral};" +
            $"window.addEventListener('message', function(ev) {{" +
            $"  if (ev && ev.data && (ev.data.type === 'cadcraft:auth-required' || ev.data.type === 'cadcraft:ready-for-auth')) {{" +
            $"    window.postMessage({authJson}, {targetOriginLiteral});" +
            $"  }}" +
            $"}});";

        await _webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(docStartScript);

        _webView.NavigationCompleted += async (_, args) =>
        {
            if (args.IsSuccess && _webView.CoreWebView2 is not null)
            {
                string script = $"window.postMessage({authJson}, {targetOriginLiteral});";
                await _webView.CoreWebView2.ExecuteScriptAsync(script);
            }
        };

        _webView.Source = new Uri(embedUrl);
    }
}
