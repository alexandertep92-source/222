package com.quickweb.stahlfach.ui

import android.content.ClipData
import android.content.ClipDescription
import android.content.ClipboardManager
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.PersistableBundle
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.quickweb.stahlfach.R
import com.quickweb.stahlfach.core.Kind
import com.quickweb.stahlfach.core.Login
import com.quickweb.stahlfach.core.Note
import com.quickweb.stahlfach.core.Vault
import com.quickweb.stahlfach.core.VaultFile
import com.quickweb.stahlfach.core.VaultSession
import com.quickweb.stahlfach.core.VaultState

sealed interface Screen {
    data object Gallery : Screen
    data class Media(val start: String, val kinds: List<Kind>) : Screen
    data class Document(val file: VaultFile) : Screen
    data class NoteEditor(val note: Note) : Screen
    data class LoginEditor(val login: Login) : Screen
    data object Settings : Screen
    data object ChangePin : Screen
    data object DecoyPin : Screen
    data object Log : Screen
}

class Nav(val vault: Vault, val session: VaultSession) {
    val stack = mutableStateListOf<Screen>()
    var tab by mutableStateOf(Tab.MEDIA)
    fun open(screen: Screen) { stack.add(screen) }
    fun back() { if (stack.isNotEmpty()) stack.removeAt(stack.lastIndex) }
}

enum class Tab(val label: String, val icon: Int) {
    MEDIA("Medien", R.drawable.i_photo_library),
    FILES("Dateien", R.drawable.i_description),
    NOTES("Notizen", R.drawable.i_sticky_note_2),
    LOGINS("Passwörter", R.drawable.i_key),
}

@Composable
fun Root(vault: Vault) = StahlfachTheme {
    PrivateKeyboard {
        Surface(Modifier.fillMaxSize(), color = Enamel) {
            val state by vault.state.collectAsState()
            when (val s = state) {
                VaultState.Setup -> SetupScreen(vault)
                VaultState.Locked -> LockScreen(vault)
                is VaultState.Open -> key(s.session) { OpenVault(remember { Nav(vault, s.session) }) }
            }
        }
    }
}

@Composable
private fun OpenVault(nav: Nav) {
    BackHandler(nav.stack.isNotEmpty()) { nav.back() }
    Box(Modifier.fillMaxSize()) {
        when (val screen = nav.stack.lastOrNull()) {
            null -> Home(nav)
            Screen.Gallery -> GalleryPicker(nav)
            is Screen.Media -> MediaViewer(nav, screen)
            is Screen.Document -> DocumentViewer(nav, screen.file)
            is Screen.NoteEditor -> NoteEditor(nav, screen.note)
            is Screen.LoginEditor -> LoginEditor(nav, screen.login)
            Screen.Settings -> SettingsScreen(nav)
            Screen.ChangePin -> ChangePinScreen(nav)
            Screen.DecoyPin -> DecoyPinScreen(nav)
            Screen.Log -> LogScreen(nav)
        }
    }
    TransferDialogs(nav)
}

@Composable
private fun Home(nav: Nav) {
    val failures by nav.session.newFailures.collectAsState()
    Scaffold(
        bottomBar = {
            NavigationBar(containerColor = Door) {
                Tab.entries.forEach {
                    NavigationBarItem(nav.tab == it, { nav.tab = it }, icon = { Glyph(it.icon) }, label = { Text(it.label) })
                }
            }
        },
        containerColor = Enamel,
    ) { padding ->
        Box(Modifier.padding(bottom = padding.calculateBottomPadding()).fillMaxSize()) {
            when (nav.tab) {
                Tab.MEDIA -> MediaTab(nav)
                Tab.FILES -> FilesTab(nav)
                Tab.NOTES -> NotesTab(nav)
                Tab.LOGINS -> LoginsTab(nav)
            }
        }
    }
    if (failures > 0) AlertDialog(
        onDismissRequest = { nav.session.newFailures.value = 0 },
        icon = { Glyph(R.drawable.i_warning, null, tint = Alarm) },
        title = { Text(if (failures == 1) "Eine falsche PIN" else "$failures falsche PINs") },
        text = { Text("Seit dem letzten Öffnen hat jemand versucht, dein Stahlfach zu öffnen.") },
        confirmButton = { TextButton({ nav.session.newFailures.value = 0; nav.open(Screen.Log) }) { Text("Zeiten ansehen") } },
        dismissButton = { TextButton({ nav.session.newFailures.value = 0 }) { Text("Schließen") } },
    )
}

@Composable
private fun TransferDialogs(nav: Nav) {
    val transfers = nav.session.transfers
    val progress by transfers.progress.collectAsState()
    val result by transfers.result.collectAsState()
    val deleteOriginals = rememberOriginalsDeleter(nav.vault)

    progress?.let { p ->
        val view = LocalView.current
        DisposableEffect(Unit) {
            view.keepScreenOn = true
            onDispose { view.keepScreenOn = false }
        }
        AlertDialog(
            onDismissRequest = {},
            title = { Text(if (p.importing) "Wird verschlüsselt" else "Wird exportiert") },
            text = {
                Column {
                    Text("${p.index + 1} von ${p.count}")
                    Text(p.name, color = Muted, maxLines = 1, overflow = TextOverflow.MiddleEllipsis)
                    LinearProgressIndicator({ (p.index + p.fraction) / p.count }, Modifier.fillMaxWidth().padding(vertical = 14.dp), drawStopIndicator = {})
                    Text("Lass die App so lange geöffnet. Beim Verlassen sperrt sie sich und bricht ab.", style = MaterialTheme.typography.bodySmall)
                }
            },
            confirmButton = { TextButton(transfers::cancel) { Text("Abbrechen") } },
        )
    }

    result?.let { r ->
        val close = { transfers.result.value = null }
        val offerDelete = r.importing && r.done.isNotEmpty()
        AlertDialog(
            onDismissRequest = close,
            title = {
                Text(
                    when {
                        r.doneCount == 0 -> if (r.importing) "Nichts importiert" else "Nichts exportiert"
                        r.importing -> "${files(r.doneCount)} im Stahlfach"
                        else -> "${files(r.doneCount)} exportiert"
                    }
                )
            },
            text = {
                Column(Modifier.heightIn(max = 360.dp).verticalScroll(rememberScrollState())) {
                    if (offerDelete) Text("Die Originale liegen noch unverschlüsselt auf dem Handy. Sollen sie gelöscht werden?\n\nKopien in Google Fotos oder anderen Clouds bleiben dabei bestehen, die musst du dort selbst löschen.")
                    else if (r.doneCount > 0) Text("Die exportierten Kopien sind unverschlüsselt. Im Stahlfach bleibt alles, wie es ist.")
                    if (r.failures.isNotEmpty()) {
                        Text("${files(r.failures.size)} übersprungen:", Modifier.padding(top = 14.dp), Alarm)
                        r.failures.take(20).forEach { Text("${it.name}: ${it.reason}", style = MaterialTheme.typography.bodySmall) }
                    }
                }
            },
            confirmButton = {
                TextButton({ close(); if (offerDelete) deleteOriginals(r.done) }) { Text(if (offerDelete) "Originale löschen" else "Fertig") }
            },
            dismissButton = { if (offerDelete) TextButton(close) { Text("Behalten") } },
        )
    }
}

private val clipboardHandler = Handler(Looper.getMainLooper())
private var clipboardReset: Runnable? = null

/** Kopiert vertraulich (ohne Vorschau) und leert die Zwischenablage nach 45 Sekunden. */
fun copySecret(context: Context, text: String) {
    val clipboard = context.applicationContext.getSystemService(ClipboardManager::class.java)
    clipboard.setPrimaryClip(ClipData.newPlainText("", text).apply {
        description.extras = PersistableBundle().apply { putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true) }
    })
    clipboardReset?.let(clipboardHandler::removeCallbacks)
    clipboardReset = Runnable { clipboard.clearPrimaryClip() }.also { clipboardHandler.postDelayed(it, 45_000) }
}
