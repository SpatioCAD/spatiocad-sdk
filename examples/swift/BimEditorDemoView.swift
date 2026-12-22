import SwiftUI
import SpatioCAD

struct BimEditorDemoView: View {
    // Obtain an SDK key at https://spatiocad.com/account and configure bundleId allowlist.
    private let apiKey = ProcessInfo.processInfo.environment["SPATIOCAD_API_KEY"] ?? ""

    var body: some View {
        VStack(spacing: 0) {
            BimEditor(
                options: BimEditorOptions(
                    apiKey: apiKey,
                    preset: "floor-plan-editor",
                    accessMode: "rw",
                    country: "PL",
                    theme: "dark",
                    sample: true
                )
            )
        }
        .task {
            guard !apiKey.isEmpty else { return }
            _ = try? SpatioCadSdk.initialize(
                SpatioCadInitOptions(
                    apiKey: apiKey,
                    bundleId: Bundle.main.bundleIdentifier
                )
            )
        }
    }
}
