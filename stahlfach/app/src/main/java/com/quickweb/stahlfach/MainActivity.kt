package com.quickweb.stahlfach

import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.view.contentcapture.ContentCaptureManager
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.quickweb.stahlfach.ui.Root

class MainActivity : ComponentActivity() {
    private val vault get() = (application as App).vault

    override fun onCreate(savedInstanceState: Bundle?) {
        // Nichts aus einer früheren Sitzung wiederherstellen.
        super.onCreate(null)
        if (!(BuildConfig.DEBUG && App.allowScreenshotsInTests)) {
            // Keine Screenshots, keine Bildschirmaufnahme, keine Vorschau in der App-Übersicht.
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
        if (Build.VERSION.SDK_INT >= 31) window.setHideOverlayWindows(true)
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false)
        // Autofill-Dienste und die Texterkennung des Systems sehen keine Felder und Inhalte.
        window.decorView.importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO_EXCLUDE_DESCENDANTS
        getSystemService(ContentCaptureManager::class.java)?.isContentCaptureEnabled = false
        val bars = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        setContent { Root(vault) }
    }

    override fun onStart() {
        super.onStart()
        vault.onForeground()
    }

    override fun onStop() {
        super.onStop()
        vault.onBackground()
    }
}
