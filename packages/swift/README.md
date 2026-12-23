# SpatioCAD Swift / SwiftUI SDK (`SpatioCAD`)

Official MIT-licensed Swift Package Manager wrapper for macOS & iOS (`BimEditor` SwiftUI view and `SpatioCadDocument` over `SpatioCADCore.xcframework`).

> **Keyless Demo Mode & Optional SDK Key**: `BimEditor()` and `SpatioCadSdk.initialize()` work immediately **without** an `apiKey` in keyless **Demo Version** mode (bottom-right & export/print watermark active; logs informational guidance via `print`). Pass an optional SDK Key (`sc_live_...`) from [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks. Explicit invalid or expired keys still throw `SpatioCadError`.

## Quick Start

```swift
import SwiftUI
import SpatioCAD

struct ContentView: View {
    var body: some View {
        // Keyless Demo Version mode (pass apiKey: "sc_live_..." to remove watermarks)
        BimEditor(options: BimEditorOptions(preset: "floor-plan-editor", accessMode: "rw", country: "PL"))
    }
}
```

See [`../../docs/apple-swift.md`](../../docs/apple-swift.md) for XCFramework and native `SpatioCadDocument` documentation.
