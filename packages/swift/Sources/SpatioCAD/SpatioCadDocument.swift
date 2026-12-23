import Foundation
import CSpatioCAD

public enum SpatioCadError: LocalizedError {
    case licenseRequired(String)
    case nativeFailure(String)
    case closedDocument

    public var errorDescription: String? {
        switch self {
        case .licenseRequired(let msg): return msg
        case .nativeFailure(let msg): return msg
        case .closedDocument: return "SpatioCadDocument is closed"
        }
    }
}

public struct SpatioCadInitOptions: Sendable {
    public var apiKey: String?
    public var bundleId: String?
    public var origin: String?
    public var cacheDir: String?
    public var endpoint: String

    public init(
        apiKey: String? = nil,
        bundleId: String? = Bundle.main.bundleIdentifier,
        origin: String? = nil,
        cacheDir: String? = nil,
        endpoint: String = "https://spatiocad.com/api/sdk/activate"
    ) {
        self.apiKey = apiKey
        self.bundleId = bundleId
        self.origin = origin
        self.cacheDir = cacheDir
        self.endpoint = endpoint
    }
}

private enum SpatioCadDemoNotice {
    private static let lock = NSLock()
    private static var logged = false
    private static var initialized = false
    private static var explicitKeyFailed = false

    static let message =
        "[SpatioCAD] Running in keyless Demo Version mode (bottom-right & export/print watermark active). Get a license key to remove watermarks: https://spatiocad.com/account"

    static func logOnce() {
        lock.lock()
        defer { lock.unlock() }
        guard !logged else { return }
        logged = true
        print(message)
    }

    static func setState(initialized initFlag: Bool, explicitFailed: Bool) {
        lock.lock()
        defer { lock.unlock() }
        initialized = initFlag
        explicitKeyFailed = explicitFailed
    }

    static func shouldLogImplicitDemo() -> Bool {
        lock.lock()
        defer { lock.unlock() }
        return !initialized && !explicitKeyFailed
    }
}

public enum SpatioCadSdk {
    public static func version() -> String {
        guard let ptr = spatiocad_version() else { return "0.0.0" }
        return String(cString: ptr)
    }

    static func logDemoNoticeOnce() {
        SpatioCadDemoNotice.logOnce()
    }

    @discardableResult
    public static func initialize(_ options: SpatioCadInitOptions = SpatioCadInitOptions()) throws -> String {
        let rawKey = options.apiKey ?? ProcessInfo.processInfo.environment["SPATIOCAD_API_KEY"] ?? ""
        let trimmedKey = rawKey.trimmingCharacters(in: .whitespacesAndNewlines)

        var payload: [String: Any] = [
            "apiKey": trimmedKey,
            "endpoint": options.endpoint,
        ]
        if let bundleId = options.bundleId, !bundleId.isEmpty { payload["bundleId"] = bundleId }
        if let origin = options.origin, !origin.isEmpty { payload["origin"] = origin }
        if let cacheDir = options.cacheDir, !cacheDir.isEmpty { payload["cacheDir"] = cacheDir }

        let data = try JSONSerialization.data(withJSONObject: payload)
        guard let jsonStr = String(data: data, encoding: .utf8) else {
            throw SpatioCadError.nativeFailure("Failed to serialize config JSON")
        }

        SpatioCadDemoNotice.setState(initialized: false, explicitFailed: false)
        let rc = jsonStr.withCString { spatiocad_init($0) }
        if rc != 0 {
            SpatioCadDemoNotice.setState(initialized: false, explicitFailed: !trimmedKey.isEmpty)
            throw SpatioCadError.nativeFailure(lastError(fallback: "spatiocad_init failed"))
        }
        SpatioCadDemoNotice.setState(initialized: true, explicitFailed: false)
        if trimmedKey.isEmpty {
            SpatioCadDemoNotice.logOnce()
        }
        return try licenseStatusJson()
    }

    public static func licenseStatusJson() throws -> String {
        guard let ptr = spatiocad_license_status_json() else {
            throw SpatioCadError.nativeFailure(lastError(fallback: "SDK license status unavailable"))
        }
        defer { spatiocad_free_string(ptr) }
        return String(cString: ptr)
    }

    public static func buildEmbedUrl(options: [String: Any] = [:]) throws -> String {
        let data = try JSONSerialization.data(withJSONObject: options)
        let jsonStr = String(data: data, encoding: .utf8) ?? "{}"
        guard let ptr = jsonStr.withCString({ spatiocad_build_embed_url($0) }) else {
            throw SpatioCadError.nativeFailure(lastError(fallback: "spatiocad_build_embed_url failed"))
        }
        defer { spatiocad_free_string(ptr) }
        return String(cString: ptr)
    }

    static func lastError(fallback: String) -> String {
        guard let ptr = spatiocad_last_error() else { return fallback }
        defer { spatiocad_free_string(ptr) }
        return String(cString: ptr)
    }
}

public final class SpatioCadDocument {
    private var handle: OpaquePointer?

    private init(handle: OpaquePointer) {
        self.handle = handle
    }

    deinit {
        close()
    }

    public static func createNew(metric: Bool = true) throws -> SpatioCadDocument {
        guard let h = spatiocad_doc_new(metric ? 1 : 0) else {
            throw SpatioCadError.nativeFailure(SpatioCadSdk.lastError(fallback: "spatiocad_doc_new failed"))
        }
        if SpatioCadDemoNotice.shouldLogImplicitDemo() {
            SpatioCadDemoNotice.logOnce()
        }
        return SpatioCadDocument(handle: h)
    }

    public static func openBytes(name: String, data: Data) throws -> SpatioCadDocument {
        guard !data.isEmpty else {
            throw SpatioCadError.nativeFailure("Drawing data must not be empty")
        }
        let handle: OpaquePointer? = name.withCString { cName in
            data.withUnsafeBytes { rawBuf in
                guard let base = rawBuf.bindMemory(to: UInt8.self).baseAddress else { return nil }
                return spatiocad_doc_open_bytes(cName, base, data.count)
            }
        }
        guard let h = handle else {
            throw SpatioCadError.nativeFailure(SpatioCadSdk.lastError(fallback: "spatiocad_doc_open_bytes failed"))
        }
        if SpatioCadDemoNotice.shouldLogImplicitDemo() {
            SpatioCadDemoNotice.logOnce()
        }
        return SpatioCadDocument(handle: h)
    }

    public func inspectJson() throws -> String {
        guard let h = handle else { throw SpatioCadError.closedDocument }
        guard let ptr = spatiocad_doc_inspect_json(h) else {
            throw SpatioCadError.nativeFailure(SpatioCadSdk.lastError(fallback: "inspect failed"))
        }
        defer { spatiocad_free_string(ptr) }
        return String(cString: ptr)
    }

    public func execJson(command: String, paramsJson: String? = nil) throws -> String {
        guard let h = handle else { throw SpatioCadError.closedDocument }
        let ptr: UnsafeMutablePointer<CChar>? = command.withCString { cCmd in
            if let p = paramsJson {
                return p.withCString { cParams in
                    spatiocad_doc_exec_json(h, cCmd, cParams)
                }
            }
            return spatiocad_doc_exec_json(h, cCmd, nil)
        }
        guard let resPtr = ptr else {
            throw SpatioCadError.nativeFailure(SpatioCadSdk.lastError(fallback: "exec failed"))
        }
        defer { spatiocad_free_string(resPtr) }
        return String(cString: resPtr)
    }

    public func export(format: String = "dxf") throws -> Data {
        guard let h = handle else { throw SpatioCadError.closedDocument }
        var outPtr: UnsafeMutablePointer<UInt8>?
        var outLen: Int = 0
        let rc = format.withCString { cFmt in
            spatiocad_doc_export(h, cFmt, &outPtr, &outLen)
        }
        guard rc == 0 else {
            throw SpatioCadError.nativeFailure(SpatioCadSdk.lastError(fallback: "export failed"))
        }
        defer {
            if let p = outPtr, outLen > 0 {
                spatiocad_free_bytes(p, outLen)
            }
        }
        guard let p = outPtr, outLen > 0 else { return Data() }
        return Data(bytes: p, count: outLen)
    }

    public func close() {
        if let h = handle {
            spatiocad_doc_close(h)
            handle = nil
        }
    }
}
