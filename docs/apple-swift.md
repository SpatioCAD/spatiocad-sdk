# macOS & iOS SDK (Swift / SwiftUI)

> **Keyless Demo Mode & Optional SDK Key**: `BimEditor` and `SpatioCadSdk.initialize()` work immediately **without** an `apiKey` in keyless **Demo Version** mode (bottom-right & export/print watermark active; logs informational guidance via `print`). To remove watermarks, pass an optional `apiKey` from [`https://spatiocad.com/account`](https://spatiocad.com/account) and add your app's `CFBundleIdentifier` to the key's allowed bundle IDs.

## Swift Package Manager (`packages/swift/Package.swift`)
Add `SpatioCAD` via Swift Package Manager. `Package.swift` references the stripped binary `SpatioCADCore.xcframework` via `.binaryTarget` alongside the MIT `CSpatioCAD` header module and `SpatioCAD` Swift target.

For local testing with a downloaded XCFramework (`https://spatiocad.com/account?tab=downloads`), place it at `native/ios-xcframework/SpatioCADCore.xcframework` and switch the `.binaryTarget` to `path: "../../native/ios-xcframework/SpatioCADCore.xcframework"`.

## SwiftUI `<BimEditor />`

```swift
import SwiftUI
import SpatioCAD

struct ContentView: View {
    var body: some View {
        BimEditor(
            options: BimEditorOptions(
                apiKey: ProcessInfo.processInfo.environment["SPATIOCAD_API_KEY"],
                preset: "floor-plan-editor",
                accessMode: "rw",
                country: "PL"
            )
        )
    }
}
```

## Native `SpatioCadDocument`

```swift
try SpatioCadSdk.initialize(SpatioCadInitOptions(apiKey: apiKey)) // or SpatioCadInitOptions() for keyless demo
let doc = try SpatioCadDocument.createNew(metric: true)
_ = try doc.execJson(command: "line", paramsJson: #"{"points":[[0,0],[3000,0]]}"#)
let dxfData = try doc.export(format: "dxf")
```

See [`examples/swift/BimEditorDemoView.swift`](../examples/swift/BimEditorDemoView.swift).
