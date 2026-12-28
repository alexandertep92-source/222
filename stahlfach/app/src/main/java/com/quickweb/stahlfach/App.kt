package com.quickweb.stahlfach

import android.app.Application
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import androidx.annotation.VisibleForTesting
import com.quickweb.stahlfach.core.Vault

class App : Application() {
    lateinit var vault: Vault
        private set

    override fun onCreate() {
        super.onCreate()
        System.loadLibrary("sqlcipher")
        vault = Vault(this)
        // Bildschirm aus sperrt immer, auch während ein Systemdialog offen ist.
        registerReceiver(object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) = vault.lock()
        }, IntentFilter(Intent.ACTION_SCREEN_OFF))
    }

    @VisibleForTesting
    fun resetForTests() {
        vault = Vault(this)
    }

    companion object {
        /** Nur für die automatischen Bildschirmfotos im Test; in der Release-Version wirkungslos. */
        @JvmField
        var allowScreenshotsInTests = false
    }
}
