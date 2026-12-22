package com.spatiocad.sdk

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.util.AttributeSet
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONObject

data class BimEditorOptions(
    val apiKey: String,
    val baseUrl: String = "https://spatiocad.com/embed/",
    val preset: String = "floor-plan",
    val accessMode: String = "ro",
    val country: String? = null,
    val theme: String = "dark",
    val lang: String = "en",
    val viewMode: String? = null,
    val sample: Boolean = true
)

/**
 * Android View wrapper matching React <BimEditor /> API.
 * Strictly rejects blank apiKey and delivers apiKey via postMessage handshake.
 */
class BimEditorView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : FrameLayout(context, attrs) {
    private val webView = WebView(context)

    init {
        addView(webView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    }

    @SuppressLint("SetJavaScriptEnabled")
    fun load(options: BimEditorOptions) {
        val trimmedKey = options.apiKey.trim()
        require(trimmedKey.isNotEmpty()) {
            "ERR_LICENSE_REQUIRED: BimEditor requires apiKey (https://spatiocad.com/account)."
        }

        val urlOpts = JSONObject().apply {
            put("baseUrl", options.baseUrl)
            put("host", "parent")
            put("preset", options.preset)
            put("accessMode", options.accessMode)
            put("theme", options.theme)
            put("lang", options.lang)
            put("sample", options.sample)
            put("includeApiKeyInUrl", false)
            if (!options.country.isNullOrBlank()) put("country", options.country)
            if (!options.viewMode.isNullOrBlank()) put("viewMode", options.viewMode)
        }
        val embedUrl = SpatioCadNative.nativeBuildEmbedUrl(urlOpts.toString())
        val parsed = Uri.parse(embedUrl)
        val targetOrigin = "${parsed.scheme ?: "https"}://${parsed.encodedAuthority ?: "spatiocad.com"}"
        val authPayload = JSONObject().apply {
            put("type", "cadcraft:auth-sdk")
            put("apiKey", trimmedKey)
        }.toString()

        val injectKeyScript = "window.__SPATIOCAD_API_KEY__ = ${JSONObject.quote(trimmedKey)};"

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                view?.evaluateJavascript(injectKeyScript, null)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                val script = "$injectKeyScript window.postMessage($authPayload, ${JSONObject.quote(targetOrigin)});"
                view?.evaluateJavascript(script, null)
            }
        }
        webView.loadUrl(embedUrl)
    }
}

/**
 * Jetpack Compose BimEditor component matching React <BimEditor /> API.
 */
@Composable
fun BimEditor(
    options: BimEditorOptions,
    modifier: Modifier = Modifier
) {
    if (options.apiKey.isBlank()) {
        Column(
            modifier = modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Text(
                text = "SpatioCAD SDK Key Required",
                style = MaterialTheme.typography.titleMedium
            )
            Text(
                text = "Provide a valid apiKey from https://spatiocad.com/account.",
                style = MaterialTheme.typography.bodySmall
            )
        }
        return
    }

    AndroidView(
        modifier = modifier.fillMaxSize(),
        factory = { ctx ->
            BimEditorView(ctx).apply {
                load(options)
            }
        }
    )
}
