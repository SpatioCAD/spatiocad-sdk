#if canImport(SwiftUI) && canImport(WebKit)
import SwiftUI
import WebKit

public struct BimEditorOptions: Sendable {
    public var apiKey: String
    public var baseUrl: String
    public var preset: String
    public var accessMode: String
    public var country: String?
    public var theme: String
    public var lang: String
    public var viewMode: String?
    public var sample: Bool

    public init(
        apiKey: String,
        baseUrl: String = "https://spatiocad.com/embed/",
        preset: String = "floor-plan",
        accessMode: String = "ro",
        country: String? = nil,
        theme: String = "dark",
        lang: String = "en",
        viewMode: String? = nil,
        sample: Bool = true
    ) {
        self.apiKey = apiKey
        self.baseUrl = baseUrl
        self.preset = preset
        self.accessMode = accessMode
        self.country = country
        self.theme = theme
        self.lang = lang
        self.viewMode = viewMode
        self.sample = sample
    }
}

/// SwiftUI BIM Editor component matching React <BimEditor /> API.
/// Strictly requires a non-empty apiKey and sends it via postMessage handshake.
public struct BimEditor: View {
    private let options: BimEditorOptions

    public init(options: BimEditorOptions) {
        self.options = options
    }

    public var body: some View {
        let trimmedKey = options.apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmedKey.isEmpty {
            VStack(spacing: 8) {
                Text("SpatioCAD SDK Key Required")
                    .font(.headline)
                Text("Provide a valid apiKey from https://spatiocad.com/account.")
                    .font(.caption)
                    .foregroundColor(.secondary)
            }
            .padding()
        } else {
            BimEditorWebView(options: options)
        }
    }
}

#if os(macOS)
private struct BimEditorWebView: NSViewRepresentable {
    let options: BimEditorOptions

    func makeCoordinator() -> Coordinator { Coordinator(options: options) }

    func makeNSView(context: Context) -> WKWebView {
        let view = WKWebView(frame: .zero, configuration: makeEditorConfiguration(options: options))
        view.navigationDelegate = context.coordinator
        load(view)
        return view
    }

    func updateNSView(_ nsView: WKWebView, context: Context) {}

    private func load(_ webView: WKWebView) {
        if let url = contextUrl(options: options) {
            webView.load(URLRequest(url: url))
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        let options: BimEditorOptions
        init(options: BimEditorOptions) { self.options = options }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            sendAuthHandshake(webView: webView, options: options)
        }
    }
}
#else
private struct BimEditorWebView: UIViewRepresentable {
    let options: BimEditorOptions

    func makeCoordinator() -> Coordinator { Coordinator(options: options) }

    func makeUIView(context: Context) -> WKWebView {
        let view = WKWebView(frame: .zero, configuration: makeEditorConfiguration(options: options))
        view.navigationDelegate = context.coordinator
        if let url = contextUrl(options: options) {
            view.load(URLRequest(url: url))
        }
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate {
        let options: BimEditorOptions
        init(options: BimEditorOptions) { self.options = options }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            sendAuthHandshake(webView: webView, options: options)
        }
    }
}
#endif

private func makeEditorConfiguration(options: BimEditorOptions) -> WKWebViewConfiguration {
    let config = WKWebViewConfiguration()
    let trimmedKey = options.apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
    if let data = try? JSONSerialization.data(withJSONObject: [trimmedKey]),
       let arrJson = String(data: data, encoding: .utf8) {
        let script = WKUserScript(
            source: "window.__SPATIOCAD_API_KEY__ = \(arrJson)[0];",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        config.userContentController.addUserScript(script)
    }
    return config
}

private func contextUrl(options: BimEditorOptions) -> URL? {
    var payload: [String: Any] = [
        "baseUrl": options.baseUrl,
        "host": "parent",
        "preset": options.preset,
        "accessMode": options.accessMode,
        "theme": options.theme,
        "lang": options.lang,
        "sample": options.sample,
        "includeApiKeyInUrl": false,
    ]
    if let country = options.country { payload["country"] = country }
    if let viewMode = options.viewMode { payload["viewMode"] = viewMode }
    guard let urlString = try? SpatioCadSdk.buildEmbedUrl(options: payload) else {
        return nil
    }
    return URL(string: urlString)
}

private func resolveTargetOrigin(baseUrl: String) -> String {
    guard let url = URL(string: baseUrl), let scheme = url.scheme, let host = url.host else {
        return "https://spatiocad.com"
    }
    if let port = url.port {
        return "\(scheme)://\(host):\(port)"
    }
    return "\(scheme)://\(host)"
}

private func sendAuthHandshake(webView: WKWebView, options: BimEditorOptions) {
    let msg: [String: String] = [
        "type": "cadcraft:auth-sdk",
        "apiKey": options.apiKey.trimmingCharacters(in: .whitespacesAndNewlines),
    ]
    guard
        let data = try? JSONSerialization.data(withJSONObject: msg),
        let json = String(data: data, encoding: .utf8)
    else { return }
    let origin = resolveTargetOrigin(baseUrl: options.baseUrl)
    let originData = try? JSONSerialization.data(withJSONObject: [origin])
    let originJs = originData.flatMap { String(data: $0, encoding: .utf8) } ?? "[\"https://spatiocad.com\"]"
    let script = "window.postMessage(\(json), \(originJs)[0]);"
    webView.evaluateJavaScript(script, completionHandler: nil)
}
#endif
