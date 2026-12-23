package com.spatiocad.sdk

import android.content.Context
import android.util.Log
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

data class SpatioCadInitOptions(
    val apiKey: String? = null,
    val bundleId: String? = null,
    val origin: String? = null,
    val cacheDir: String? = null,
    val endpoint: String = "https://spatiocad.com/api/sdk/activate"
)

object SpatioCadNative {
    private const val TAG = "SpatioCAD"
    internal const val KEYLESS_DEMO_INFO_MESSAGE =
        "[SpatioCAD] Running in keyless Demo Version mode (bottom-right & export/print watermark active). Get a license key to remove watermarks: https://spatiocad.com/account"

    private val demoNoticeLogged = AtomicBoolean(false)
    @Volatile internal var sdkInitialized = false
    @Volatile internal var explicitKeyFailed = false

    init {
        System.loadLibrary("spatiocad_ffi")
        System.loadLibrary("spatiocad_jni")
    }

    internal fun logDemoNoticeOnce() {
        if (demoNoticeLogged.compareAndSet(false, true)) {
            Log.i(TAG, KEYLESS_DEMO_INFO_MESSAGE)
        }
    }

    @JvmStatic external fun nativeVersion(): String
    @JvmStatic external fun nativeInit(configJson: String): String
    @JvmStatic external fun nativeDocNew(metric: Boolean): Long
    @JvmStatic external fun nativeDocOpenBytes(name: String, bytes: ByteArray): Long
    @JvmStatic external fun nativeDocInspect(handle: Long): String
    @JvmStatic external fun nativeDocExec(handle: Long, command: String, paramsJson: String?): String
    @JvmStatic external fun nativeDocExport(handle: Long, formatOrName: String): ByteArray
    @JvmStatic external fun nativeBuildEmbedUrl(optionsJson: String): String
    @JvmStatic external fun nativeDocClose(handle: Long)

    fun init(context: Context, options: SpatioCadInitOptions = SpatioCadInitOptions()): String {
        val key = options.apiKey?.trim().orEmpty()
        val cachePath = options.cacheDir ?: context.cacheDir.resolve("spatiocad_sdk").absolutePath
        val bundle = options.bundleId ?: context.packageName
        val cfg = JSONObject().apply {
            put("apiKey", key)
            put("bundleId", bundle)
            put("cacheDir", cachePath)
            put("endpoint", options.endpoint)
            if (!options.origin.isNullOrBlank()) put("origin", options.origin)
        }
        explicitKeyFailed = false
        try {
            val res = nativeInit(cfg.toString())
            sdkInitialized = true
            if (key.isEmpty()) {
                logDemoNoticeOnce()
            }
            return res
        } catch (t: Throwable) {
            sdkInitialized = false
            explicitKeyFailed = key.isNotEmpty()
            throw t
        }
    }
}
