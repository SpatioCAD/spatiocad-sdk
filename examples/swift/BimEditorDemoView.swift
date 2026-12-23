import SwiftUI
import SpatioCAD

struct BimEditorDemoView: View {
    // Optional: omit SPATIOCAD_API_KEY for keyless Demo Version mode, or set sc_live_... to remove watermarks.
    private let apiKey = ProcessInfo.processInfo.environment["SPATIOCAD_API_KEY"]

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
            _ = try? SpatioCadSdk.initialize(
                SpatioCadInitOptions(
                    apiKey: apiKey,
                    bundleId: Bundle.main.bundleIdentifier
                )
            )
        }
    }
}
