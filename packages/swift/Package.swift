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
            url: "https://github.com/SpatioCAD/spatiocad-sdk/releases/download/v0.1.0/SpatioCADFFI.xcframework.zip",
            checksum: "871faebbcc577bdb545cd59904b70ffc8c36d862ec5cd785ad4109fbe48d5ead"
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
