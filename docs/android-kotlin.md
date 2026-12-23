# Android SDK (Kotlin / Jetpack Compose & JNI)

> **Keyless Demo Mode & Optional SDK Key**: `BimEditor` and `SpatioCadNative.init()` work immediately **without** an `apiKey` in keyless **Demo Version** mode (bottom-right & export/print watermark active; logs informational guidance via `Log.i("SpatioCAD", ...)`). To remove watermarks, pass an optional `apiKey` from [`https://spatiocad.com/account`](https://spatiocad.com/account) and register your Android `applicationId` in the key's allowed bundle IDs.

## Native Library & Gradle Setup
The stripped `arm64-v8a` binary is bundled at `native/android/arm64-v8a/libspatiocad_ffi.so` and packaged automatically by `packages/android/build.gradle.kts` together with the MIT `spatiocad_jni` glue (`src/main/cpp/spatiocad_jni.c`).

## Jetpack Compose `BimEditor`

```kotlin
import com.spatiocad.sdk.BimEditor
import com.spatiocad.sdk.BimEditorOptions

BimEditor(
    options = BimEditorOptions(
        // Optional apiKey: omit for keyless Demo Version mode
        apiKey = BuildConfig.SPATIOCAD_API_KEY,
        preset = "floor-plan-editor",
        accessMode = "rw",
        country = "PL",
    )
)
```

## Native `SpatioCadDocument`

```kotlin
SpatioCadNative.init(
    context = applicationContext,
    options = SpatioCadInitOptions(
        apiKey = BuildConfig.SPATIOCAD_API_KEY,
        bundleId = packageName,
    )
)

SpatioCadDocument.createNew(metric = true).use { doc ->
    doc.execJson("line", """{"points":[[0,0],[3200,0]]}""")
    val dxfBytes = doc.export("dxf")
}
```

See [`examples/android/MainActivity.kt`](../examples/android/MainActivity.kt).
