package com.spatiocad.sdk

import java.io.Closeable

class SpatioCadDocument private constructor(private var handle: Long) : Closeable {
    companion object {
        fun createNew(metric: Boolean = true): SpatioCadDocument {
            val h = SpatioCadNative.nativeDocNew(metric)
            if (!SpatioCadNative.sdkInitialized && !SpatioCadNative.explicitKeyFailed) {
                SpatioCadNative.logDemoNoticeOnce()
            }
            return SpatioCadDocument(h)
        }

        fun openBytes(name: String, bytes: ByteArray): SpatioCadDocument {
            require(bytes.isNotEmpty()) { "Drawing bytes must not be empty" }
            val h = SpatioCadNative.nativeDocOpenBytes(name, bytes)
            if (!SpatioCadNative.sdkInitialized && !SpatioCadNative.explicitKeyFailed) {
                SpatioCadNative.logDemoNoticeOnce()
            }
            return SpatioCadDocument(h)
        }
    }

    fun inspectJson(): String {
        check(handle != 0L) { "SpatioCadDocument is closed" }
        return SpatioCadNative.nativeDocInspect(handle)
    }

    fun execJson(command: String, paramsJson: String? = null): String {
        check(handle != 0L) { "SpatioCadDocument is closed" }
        require(command.isNotBlank()) { "command must not be blank" }
        return SpatioCadNative.nativeDocExec(handle, command, paramsJson)
    }

    fun export(formatOrName: String = "dxf"): ByteArray {
        check(handle != 0L) { "SpatioCadDocument is closed" }
        return SpatioCadNative.nativeDocExport(handle, formatOrName)
    }

    override fun close() {
        if (handle != 0L) {
            SpatioCadNative.nativeDocClose(handle)
            handle = 0L
        }
    }
}
