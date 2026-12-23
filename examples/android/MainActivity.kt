package com.spatiocad.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.ui.Modifier
import com.spatiocad.sdk.BimEditor
import com.spatiocad.sdk.BimEditorOptions
import com.spatiocad.sdk.SpatioCadInitOptions
import com.spatiocad.sdk.SpatioCadNative

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Optional: omit apiKey (null/blank) for keyless Demo Version mode, or obtain a key at
        // https://spatiocad.com/account and allow your applicationId bundle to remove watermarks.
        val apiKey = BuildConfig.SPATIOCAD_API_KEY.takeIf { it.isNotBlank() }
        SpatioCadNative.init(
            context = applicationContext,
            options = SpatioCadInitOptions(
                apiKey = apiKey,
                bundleId = packageName
            )
        )

        setContent {
            BimEditor(
                options = BimEditorOptions(
                    apiKey = apiKey,
                    preset = "floor-plan-editor",
                    accessMode = "rw",
                    country = "PL",
                    theme = "dark",
                    sample = true
                ),
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}
