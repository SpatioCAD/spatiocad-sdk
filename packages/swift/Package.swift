// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "SpatioCAD",
    platforms: [
        .iOS(.v15),
        .macOS(.v13),
    ],
    products: [
        .library(
            name: "SpatioCAD",
            targets: ["SpatioCAD"]
        ),
    ],
    targets: [
        // Proprietary stripped precompiled binary core (built by private SpatioCAD/spatiocad CI).
        // For local development with a downloaded XCFramework, replace url/checksum with:
        // .binaryTarget(name: "SpatioCADCore", path: "../../native/ios-xcframework/SpatioCADCore.xcframework")
        .binaryTarget(
            name: "SpatioCADCore",
            url: "https://github.com/SpatioCAD/spatiocad-sdk/releases/download/v0.1.2/SpatioCADFFI.xcframework.zip",
            checksum: "e4dfc9f2cbcfd9ef074d9f218e78f054f907ed221d76ef4f7d61471966266f8d"
        ),
        .target(
            name: "CSpatioCAD",
            path: "Sources/CSpatioCAD",
            publicHeadersPath: "include"
        ),
        .target(
            name: "SpatioCAD",
            dependencies: ["CSpatioCAD", "SpatioCADCore"],
            path: "Sources/SpatioCAD"
        ),
    ]
)
