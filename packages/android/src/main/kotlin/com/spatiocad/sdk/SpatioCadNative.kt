package com.spatiocad.sdk

import android.content.Context
import org.json.JSONObject

data class SpatioCadInitOptions(
    val apiKey: String,
    val bundleId: String? = null,
    val origin: String? = null,
    val cacheDir: String? = null,
    val endpoint: String = "https://spatiocad.com/api/sdk/activate"
)

object SpatioCadNative {
    init {
        System.loadLibrary("spatiocad_ffi")
        System.loadLibrary("spatiocad_jni")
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

    fun init(context: Context, options: SpatioCadInitOptions): String {
        val key = options.apiKey.trim()
        require(key.isNotEmpty()) {
            "ERR_LICENSE_REQUIRED: apiKey is required (obtain one at https://spatiocad.com/account)."
        }
        val cachePath = options.cacheDir ?: context.cacheDir.resolve("spatiocad_sdk").absolutePath
        val bundle = options.bundleId ?: context.packageName
        val cfg = JSONObject().apply {
            put("apiKey", key)
            put("bundleId", bundle)
            put("cacheDir", cachePath)
            put("endpoint", options.endpoint)
            if (!options.origin.isNullOrBlank()) put("origin", options.origin)
        }
        return nativeInit(cfg.toString())
    }
}
