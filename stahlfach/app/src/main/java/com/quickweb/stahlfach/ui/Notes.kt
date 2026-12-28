package com.quickweb.stahlfach.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.quickweb.stahlfach.R
import com.quickweb.stahlfach.core.Login
import com.quickweb.stahlfach.core.Note
import com.quickweb.stahlfach.core.VaultSession
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.security.SecureRandom
import kotlin.math.roundToInt

@Composable
fun NotesTab(nav: Nav) {
    val loaded by nav.session.load<List<Note>?>(null) { db { notes() } }
    val notes = loaded ?: return
    Scaffold(
        topBar = { MainBar(nav, "Notizen") },
        floatingActionButton = { AddButton("Neue Notiz") { nav.open(Screen.NoteEditor(Note())) } },
        containerColor = Enamel,
    ) { padding ->
        if (notes.isEmpty()) EmptyState(R.drawable.i_sticky_note_2, "Keine Notizen", "Schreib auf, was sonst niemand lesen soll.")
        else LazyColumn(Modifier.padding(top = padding.calculateTopPadding()), contentPadding = PaddingValues(bottom = 96.dp)) {
            items(notes, { it.id }) { note ->
                Column(Modifier.fillMaxWidth().clickable { nav.open(Screen.NoteEditor(note)) }.padding(16.dp, 12.dp)) {
                    Text(note.title.ifBlank { "Ohne Titel" }, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (note.body.isNotBlank()) Text(note.body.trim(), color = Muted, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
                HorizontalDivider(color = Door)
            }
        }
    }
}

/**
 * Führt [save] beim Verlassen des Bildschirms und beim automatischen Sperren
 * aus, damit kein angefangener Text verloren geht.
 */
@Composable
private fun SaveOnLeave(session: VaultSession, save: () -> Unit) {
    DisposableEffect(Unit) {
        session.beforeClose += save
        onDispose {
            session.beforeClose -= save
            runCatching(save) // nach dem Sperren ist schon gesichert
        }
    }
}

@Composable
fun NoteEditor(nav: Nav, note: Note) {
    val session = nav.session
    var title by remember { mutableStateOf(note.title) }
    var body by remember { mutableStateOf(note.body) }
    var confirm by remember { mutableStateOf(false) }
    val saved = remember { arrayOf<Note?>(note) } // null = gelöscht
    SaveOnLeave(session, remember {
        {
            val before = saved[0]
            if (before != null && (title != before.title || body != before.body) && (before.id != 0L || title.isNotBlank() || body.isNotBlank())) {
                val now = before.copy(title = title, body = body)
                saved[0] = now.copy(id = session.edit { saveNote(now) })
            }
        }
    })
    val plain = TextFieldDefaults.colors(
        focusedContainerColor = Color.Transparent, unfocusedContainerColor = Color.Transparent,
        focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent,
    )
    Scaffold(
        topBar = { Bar("Notiz", nav::back) { GlyphButton(R.drawable.i_delete, "Löschen") { confirm = true } } },
        containerColor = Enamel,
    ) { padding ->
        Column(Modifier.padding(padding).imePadding().fillMaxSize()) {
            TextField(
                title, { title = it }, Modifier.fillMaxWidth(), placeholder = { Text("Titel", style = MaterialTheme.typography.titleLarge) },
                textStyle = MaterialTheme.typography.titleLarge, singleLine = true, colors = plain,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            )
            TextField(
                body, { body = it }, Modifier.fillMaxWidth().weight(1f), placeholder = { Text("Text") }, colors = plain,
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            )
        }
    }
    if (confirm) Confirm("Notiz löschen?", "Sie lässt sich nicht wiederherstellen.", "Löschen", { confirm = false }) {
        saved[0]?.id?.let { id -> if (id != 0L) session.scope.launch { session.edit { deleteNote(id) } } }
        saved[0] = null
        nav.back()
    }
}

// --- Passwörter --------------------------------------------------------------

@Composable
fun LoginsTab(nav: Nav) {
    val context = LocalContext.current
    var query by remember { mutableStateOf("") }
    val loaded by nav.session.load<List<Login>?>(null) { db { logins() } }
    val logins = loaded ?: return
    Scaffold(
        topBar = { MainBar(nav, "Passwörter") },
        floatingActionButton = { AddButton("Neues Passwort") { nav.open(Screen.LoginEditor(Login())) } },
        containerColor = Enamel,
    ) { padding ->
        if (logins.isEmpty()) EmptyState(R.drawable.i_key, "Keine Passwörter", "Speichere Zugangsdaten und lass dir starke Passwörter erzeugen.")
        else LazyColumn(Modifier.padding(top = padding.calculateTopPadding()), contentPadding = PaddingValues(bottom = 96.dp)) {
            if (logins.size > 6) item {
                OutlinedTextField(
                    query, { query = it }, Modifier.fillMaxWidth().padding(16.dp, 4.dp), placeholder = { Text("Suchen") },
                    leadingIcon = { Glyph(R.drawable.i_search) }, singleLine = true, shape = RoundedCornerShape(10.dp),
                )
            }
            items(logins.filter { l -> query.isBlank() || listOf(l.title, l.user, l.url).any { it.contains(query.trim(), true) } }, { it.id }) { login ->
                Row(
                    Modifier.fillMaxWidth().clickable { nav.open(Screen.LoginEditor(login)) }.padding(start = 16.dp, end = 4.dp, top = 8.dp, bottom = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Column(Modifier.weight(1f)) {
                        Text(login.title.ifBlank { login.url.ifBlank { "Ohne Namen" } }, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (login.user.isNotBlank()) Text(login.user, color = Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    GlyphButton(R.drawable.i_content_copy, "Passwort kopieren", enabled = login.password.isNotEmpty()) { copySecret(context, login.password) }
                }
                HorizontalDivider(color = Door)
            }
        }
    }
}

@Composable
fun LoginEditor(nav: Nav, login: Login) {
    val session = nav.session
    val context = LocalContext.current
    var draft by remember { mutableStateOf(login) }
    var visible by remember { mutableStateOf(login.id == 0L) }
    var length by remember { mutableFloatStateOf(20f) }
    var confirm by remember { mutableStateOf(false) }
    val saved = remember { arrayOf<Login?>(login) }
    SaveOnLeave(session, remember {
        {
            val before = saved[0]
            if (before != null && draft.copy(id = before.id) != before) {
                val now = draft.copy(id = before.id)
                saved[0] = now.copy(id = session.edit { saveLogin(now) })
            }
        }
    })
    Scaffold(
        topBar = {
            Bar(if (login.id == 0L) "Neues Passwort" else "Passwort", nav::back) {
                GlyphButton(R.drawable.i_delete, "Löschen") { confirm = true }
            }
        },
        containerColor = Enamel,
    ) { padding ->
        Column(
            Modifier.padding(padding).imePadding().fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
            Arrangement.spacedBy(12.dp),
        ) {
            val shape = RoundedCornerShape(10.dp)
            OutlinedTextField(draft.title, { draft = draft.copy(title = it) }, Modifier.fillMaxWidth(), label = { Text("Name") }, singleLine = true, shape = shape)
            OutlinedTextField(
                draft.user, { draft = draft.copy(user = it) }, Modifier.fillMaxWidth(), label = { Text("Benutzername oder E-Mail") }, singleLine = true, shape = shape,
                keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Email),
                trailingIcon = { GlyphButton(R.drawable.i_content_copy, "Benutzername kopieren", draft.user.isNotEmpty()) { copySecret(context, draft.user) } },
            )
            OutlinedTextField(
                draft.password, { draft = draft.copy(password = it) }, Modifier.fillMaxWidth(), label = { Text("Passwort") }, shape = shape,
                textStyle = MaterialTheme.typography.bodyLarge.copy(fontFamily = FontFamily.Monospace),
                visualTransformation = if (visible) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Password),
                trailingIcon = {
                    Row {
                        GlyphButton(if (visible) R.drawable.i_visibility_off else R.drawable.i_visibility, if (visible) "Verbergen" else "Anzeigen") { visible = !visible }
                        GlyphButton(R.drawable.i_content_copy, "Passwort kopieren", draft.password.isNotEmpty()) { copySecret(context, draft.password) }
                    }
                },
                supportingText = { Text("Kopiertes verschwindet nach 45 Sekunden aus der Zwischenablage.") },
            )
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Text("Länge ${length.roundToInt()}", color = Muted)
                    Slider(length, { length = it }, valueRange = 8f..40f)
                }
                Button({ draft = draft.copy(password = generatePassword(length.roundToInt())); visible = true }, shape = shape) {
                    Glyph(R.drawable.i_refresh)
                    Text("Erzeugen", Modifier.padding(start = 8.dp))
                }
            }
            OutlinedTextField(
                draft.url, { draft = draft.copy(url = it) }, Modifier.fillMaxWidth(), label = { Text("Website") }, singleLine = true, shape = shape,
                keyboardOptions = KeyboardOptions(autoCorrectEnabled = false, keyboardType = KeyboardType.Uri),
            )
            OutlinedTextField(draft.note, { draft = draft.copy(note = it) }, Modifier.fillMaxWidth(), label = { Text("Notiz") }, minLines = 3, shape = shape)
        }
    }
    if (confirm) Confirm("Passwort löschen?", "Es lässt sich nicht wiederherstellen.", "Löschen", { confirm = false }) {
        saved[0]?.id?.let { id -> if (id != 0L) session.scope.launch(Dispatchers.IO) { session.edit { deleteLogin(id) } } }
        saved[0] = null
        nav.back()
    }
}

/** Ohne leicht verwechselbare Zeichen; enthält immer Groß-, Kleinbuchstaben, Ziffer und Sonderzeichen. */
fun generatePassword(length: Int, random: SecureRandom = SecureRandom()): String {
    val groups = listOf("ABCDEFGHJKLMNPQRSTUVWXYZ", "abcdefghijkmnopqrstuvwxyz", "23456789", "!#$%&*+-=?@_")
    val all = groups.joinToString("")
    while (true) {
        val password = String(CharArray(length) { all[random.nextInt(all.length)] })
        if (groups.all { g -> password.any { it in g } }) return password
    }
}
