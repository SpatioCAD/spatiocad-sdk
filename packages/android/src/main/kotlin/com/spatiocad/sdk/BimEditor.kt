package com.spatiocad.sdk

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.util.AttributeSet
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView
import org.json.JSONObject

data class BimEditorOptions(
    val apiKey: String? = null,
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
 * Runs in keyless Demo Version mode when apiKey is omitted and delivers optional apiKey via postMessage handshake.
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
    fun load(options: BimEditorOptions = BimEditorOptions()) {
        val trimmedKey = options.apiKey?.trim().orEmpty()
        if (trimmedKey.isEmpty()) {
            SpatioCadNative.logDemoNoticeOnce()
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
            if (trimmedKey.isEmpty()) put("mode", "demo")
        }.toString()

        val injectKeyScript = "window.__SPATIOCAD_API_KEY__ = ${JSONObject.quote(trimmedKey)};"
        val originJson = JSONObject.quote(targetOrigin)
        val listenerScript = """
            (function() {
              $injectKeyScript
              var authMsg = $authPayload;
              var targetOrigin = $originJson;
              if (!window.__spatioAuthBridgeAttached) {
                window.__spatioAuthBridgeAttached = true;
                window.addEventListener('message', function(ev) {
                  var d = ev && ev.data;
                  if (!d || typeof d !== 'object') return;
                  if (d.type === 'cadcraft:auth-required' || d.type === 'cadcraft:ready-for-auth') {
                    window.postMessage(authMsg, targetOrigin);
                  } else if (d.type === 'cadcraft:ready' || d.type === 'cadcraft:failed') {
                    window.__spatioAuthAck = true;
                  }
                });
              }
            })();
        """.trimIndent()
        val finishScript = """
            $listenerScript
            (function() {
              var authMsg = $authPayload;
              var targetOrigin = $originJson;
              window.__spatioAuthAck = false;
              if (window.__spatioAuthRetryTimer) {
                clearInterval(window.__spatioAuthRetryTimer);
              }
              window.postMessage(authMsg, targetOrigin);
              var attempts = 0;
              window.__spatioAuthRetryTimer = setInterval(function() {
                attempts += 1;
                if (window.__spatioAuthAck || attempts >= 10) {
                  clearInterval(window.__spatioAuthRetryTimer);
                  window.__spatioAuthRetryTimer = null;
                  return;
                }
                window.postMessage(authMsg, targetOrigin);
              }, 100);
            })();
        """.trimIndent()

        webView.settings.javaScriptEnabled = true
        webView.settings.domStorageEnabled = true
        webView.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                view?.evaluateJavascript(listenerScript, null)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                view?.evaluateJavascript(finishScript, null)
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
    options: BimEditorOptions = BimEditorOptions(),
    modifier: Modifier = Modifier
) {
    AndroidView(
        modifier = modifier.fillMaxSize(),
        factory = { ctx ->
            BimEditorView(ctx).apply {
                load(options)
            }
        }
    )
}
