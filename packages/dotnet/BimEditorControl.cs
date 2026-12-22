using System.Text.Json;
using System.Windows.Forms;
using Microsoft.Web.WebView2.WinForms;

namespace SpatioCAD.Sdk;

public sealed record BimEditorOptions
{
    public required string ApiKey { get; init; }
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
/// Strictly requires a non-empty ApiKey and sends it via postMessage handshake.
/// </summary>
public sealed class BimEditorControl : UserControl
{
    private readonly WebView2 _webView;
    private readonly BimEditorOptions _options;

    public BimEditorControl(BimEditorOptions options)
    {
        ArgumentNullException.ThrowIfNull(options);
        if (string.IsNullOrWhiteSpace(options.ApiKey))
        {
            throw new ArgumentException(
                "ERR_LICENSE_REQUIRED: BimEditorControl requires ApiKey (https://spatiocad.com/account).",
                nameof(options));
        }
        _options = options;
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

        string trimmedKey = _options.ApiKey.Trim();
        string targetOrigin = new Uri(embedUrl).GetLeftPart(UriPartial.Authority);
        string keyLiteral = JsonSerializer.Serialize(trimmedKey);
        string authJson = JsonSerializer.Serialize(new
        {
            type = "cadcraft:auth-sdk",
            apiKey = trimmedKey,
        });

        await _webView.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync(
            $"window.__SPATIOCAD_API_KEY__ = {keyLiteral};");

        _webView.NavigationCompleted += async (_, args) =>
        {
            if (args.IsSuccess && _webView.CoreWebView2 is not null)
            {
                string script = $"window.postMessage({authJson}, {JsonSerializer.Serialize(targetOrigin)});";
                await _webView.CoreWebView2.ExecuteScriptAsync(script);
            }
        };

        _webView.Source = new Uri(embedUrl);
    }
}
