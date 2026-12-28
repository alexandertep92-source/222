package com.quickweb.stahlfach.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.quickweb.stahlfach.BuildConfig
import com.quickweb.stahlfach.R
import com.quickweb.stahlfach.core.PinResult
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(nav: Nav) = Scaffold(topBar = { Bar("Einstellungen", nav::back) }, containerColor = Enamel) { padding ->
    Column(Modifier.padding(padding).verticalScroll(rememberScrollState())) {
        Entry(R.drawable.i_key, "PIN ändern", "Der Inhalt bleibt dabei erhalten") { nav.open(Screen.ChangePin) }
        Entry(R.drawable.i_shield, "Köder-PIN", "Eine zweite PIN, die ein harmloses Fach öffnet") { nav.open(Screen.DecoyPin) }
        Entry(R.drawable.i_history, "Fehlversuche", "Wann eine falsche PIN eingegeben wurde") { nav.open(Screen.Log) }
        HorizontalDivider(Modifier.padding(vertical = 8.dp), color = Door)
        Column(Modifier.padding(16.dp), Arrangement.spacedBy(12.dp)) {
            Text("So ist dein Stahlfach geschützt", style = MaterialTheme.typography.titleLarge)
            Fact("Eigener Schlüssel je Datei", "Jede Datei wird mit AES-256-GCM und einem eigenen Zufallsschlüssel verschlüsselt. Namen, Vorschaubilder, Notizen und Passwörter liegen in einer SQLCipher-Datenbank.")
            Fact("PIN und Handy gehören zusammen", "Die PIN läuft durch Argon2id und zusätzlich durch einen Schlüssel in der Sicherheitshardware. Kopierte Dateien allein sind wertlos, die PIN lässt sich nur auf diesem Handy durchprobieren.")
            Fact("Kein Internet", "Die App hat keine Internet-Berechtigung. Du kannst das in den App-Infos von Android nachsehen.")
            Fact("Sperrt sofort", "Beim Verlassen und bei ausgeschaltetem Bildschirm. Nur während du im System eine Datei oder einen Ordner aussuchst, wartet die Sperre höchstens zwei Minuten.")
            Fact("Keine Hintertür", "Ohne PIN gibt es keinen Zugang. Deinstallieren oder das Handy zurücksetzen vernichtet den Inhalt, darum exportiere Wichtiges rechtzeitig.")
            Text("Version ${BuildConfig.VERSION_NAME}", color = Muted, style = MaterialTheme.typography.bodySmall)
        }
    }
}

@Composable
private fun Entry(icon: Int, title: String, text: String, onClick: () -> Unit) = Row(
    Modifier.fillMaxWidth().clickable(onClick = onClick).padding(16.dp, 14.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically,
) {
    Glyph(icon, null, tint = Brass)
    Column(Modifier.weight(1f)) {
        Text(title, style = MaterialTheme.typography.titleMedium)
        Text(text, color = Muted, style = MaterialTheme.typography.bodyMedium)
    }
    Glyph(R.drawable.i_chevron_right, null, tint = Muted)
}

@Composable
private fun Fact(title: String, text: String) = Column {
    Text(title, style = MaterialTheme.typography.titleMedium)
    Text(text, color = Muted)
}

private const val NOT_ALLOWED = "Diese PIN ist nicht erlaubt. Nimm eine andere."

@Composable
fun ChangePinScreen(nav: Nav) = Scaffold(topBar = { Bar("PIN ändern", nav::back) }, containerColor = Enamel) { padding ->
    var old by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    val current = old
    if (current == null) PinPad("Aktuelle PIN", "Gib zuerst deine bisherige PIN ein.", Modifier.padding(padding), notice = notice) { old = it; null }
    else NewPin("Neue PIN", "$PIN_MIN bis $PIN_MAX Ziffern.", Modifier.padding(padding)) { new ->
        when (nav.vault.changePin(nav.session, current, new)) {
            PinResult.OK -> null.also { nav.back() }
            PinResult.NOT_ALLOWED -> NOT_ALLOWED
            PinResult.WRONG -> null.also { notice = "Die bisherige PIN war falsch."; old = null }
        }
    }
}

@Composable
fun DecoyPinScreen(nav: Nav) = Scaffold(topBar = { Bar("Köder-PIN", nav::back) }, containerColor = Enamel) { padding ->
    var entering by remember { mutableStateOf(false) }
    var removing by remember { mutableStateOf(false) }
    val exists by nav.session.load<Boolean?>(null) { nav.vault.hasDecoy(this) }
    val scope = rememberCoroutineScope()
    if (entering) return@Scaffold NewPin(
        "Köder-PIN", "Sie muss sich von deiner richtigen PIN unterscheiden.", Modifier.padding(padding),
    ) { pin ->
        if (nav.vault.setDecoyPin(nav.session, pin) == PinResult.OK) null.also { nav.back() } else NOT_ALLOWED
    }
    val has = exists ?: return@Scaffold
    Column(Modifier.padding(padding).fillMaxSize().verticalScroll(rememberScrollState()).padding(20.dp), Arrangement.spacedBy(16.dp)) {
        Text("Zwingt dich jemand zum Entsperren, gibst du die Köder-PIN ein. Sie öffnet ein eigenes, getrenntes Fach. Von diesem hier ist darin nichts zu sehen.")
        Text("Damit es glaubwürdig wirkt: Sperr die App, öffne sie mit der Köder-PIN und leg ein paar harmlose Fotos hinein.")
        Button({ entering = true }, Modifier.fillMaxWidth().height(52.dp)) { Text(if (has) "Köder-PIN ändern" else "Köder-PIN festlegen") }
        if (has) OutlinedButton({ removing = true }, Modifier.fillMaxWidth().height(52.dp)) { Text("Köder-Fach entfernen") }
    }
    if (removing) Confirm("Köder-Fach entfernen?", "Alles, was darin liegt, wird endgültig gelöscht. Dieses Fach hier bleibt unverändert.", "Entfernen", { removing = false }) {
        scope.launch { nav.vault.removeDecoy(nav.session); nav.back() }
    }
}

@Composable
fun LogScreen(nav: Nav) {
    val entries by nav.session.load<List<Long>?>(null) { nav.vault.failures(this) }
    val scope = nav.session.scope
    Scaffold(
        topBar = {
            Bar("Fehlversuche", nav::back) {
                if (!entries.isNullOrEmpty()) TextButton({ scope.launch { nav.vault.clearFailures(nav.session) } }) { Text("Leeren") }
            }
        },
        containerColor = Enamel,
    ) { padding ->
        val list = entries ?: return@Scaffold
        if (list.isEmpty()) EmptyState(R.drawable.i_history, "Keine Fehlversuche", "Jede falsche PIN wird hier mit Datum und Uhrzeit festgehalten.")
        else LazyColumn(Modifier.padding(padding)) {
            items(list) { time ->
                Row(Modifier.padding(16.dp, 12.dp), Arrangement.spacedBy(16.dp), Alignment.CenterVertically) {
                    Glyph(R.drawable.i_warning, null, tint = Alarm)
                    Column {
                        Text("Falsche PIN", style = MaterialTheme.typography.titleMedium)
                        Text(formatTime(time), color = Muted)
                    }
                }
                HorizontalDivider(color = Door)
            }
        }
    }
}
