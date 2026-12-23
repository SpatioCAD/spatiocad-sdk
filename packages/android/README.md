# SpatioCAD Android SDK (`com.spatiocad:bim-editor`)

Official MIT-licensed Kotlin / Jetpack Compose & JNI wrapper for `libspatiocad_ffi.so` (`arm64-v8a`).

> **Keyless Demo Mode & Optional SDK Key**: `BimEditor()`, `SpatioCadNative.init()`, and `SpatioCadDocument.createNew()` work immediately **without** an `apiKey` in keyless **Demo Version** mode (bottom-right & export/print watermark active; logs informational guidance via `Log.i("SpatioCAD", ...)`). Pass an optional SDK Key (`sc_live_...`) from [`https://spatiocad.com/account`](https://spatiocad.com/account) to remove watermarks. Explicit invalid or expired keys still fail deterministically.

## Quick Start

```kotlin
import com.spatiocad.sdk.BimEditor
import com.spatiocad.sdk.BimEditorOptions

// Keyless Demo Version mode (pass apiKey = BuildConfig.SPATIOCAD_API_KEY to remove watermarks)
BimEditor(
    options = BimEditorOptions(
        preset = "floor-plan-editor",
        accessMode = "rw",
        country = "PL",
    )
)
```

See [`../../docs/android-kotlin.md`](../../docs/android-kotlin.md) for JNI and Gradle integration details.
