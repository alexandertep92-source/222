package com.quickweb.stahlfach.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.quickweb.stahlfach.R
import com.quickweb.stahlfach.core.Vault
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

const val PIN_MIN = 6
const val PIN_MAX = 16

/** Lehnt nur die PINs ab, die jeder zuerst probiert. */
fun pinProblem(pin: String): String? {
    val steps = pin.zipWithNext { a, b -> b - a }.toSet()
    return when {
        pin.length < PIN_MIN -> "Mindestens $PIN_MIN Ziffern"
        steps.size == 1 && steps.first() in -1..1 -> "Zu leicht zu erraten. Nimm eine andere Zahlenfolge."
        else -> null
    }
}

/**
 * Eigenes Tastenfeld: Die PIN geht nie durch die Tastatur-App. [onSubmit]
 * liefert eine Fehlermeldung oder null.
 */
@Composable
fun PinPad(
    title: String, text: String, modifier: Modifier = Modifier, waiting: String? = null, notice: String? = null,
    onSubmit: suspend (String) -> String?,
) {
    var pin by remember(title) { mutableStateOf("") }
    var error by remember { mutableStateOf(notice) }
    var busy by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val haptics = LocalHapticFeedback.current
    val enabled = !busy && waiting == null

    fun submit() {
        val entered = pin
        busy = true
        error = null
        scope.launch {
            try {
                error = onSubmit(entered)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                error = "Das hat nicht geklappt: ${e.message ?: e.javaClass.simpleName}"
            } finally {
                pin = ""
                busy = false
            }
        }
    }

    Column(
        modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center,
    ) {
        Text(title, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
        Spacer(Modifier.height(8.dp))
        val message = waiting ?: error ?: text
        Text(
            message, Modifier.widthIn(max = 340.dp).heightIn(min = 66.dp).semantics { liveRegion = LiveRegionMode.Polite },
            if (waiting != null || error != null) Alarm else Muted, textAlign = TextAlign.Center,
        )
        Box(Modifier.height(48.dp), contentAlignment = Alignment.Center) {
            if (busy) CircularProgressIndicator(Modifier.size(28.dp), strokeWidth = 3.dp)
            else Row(
                Modifier.clearAndSetSemantics { contentDescription = "${pin.length} Ziffern eingegeben" },
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                repeat(maxOf(PIN_MIN, pin.length)) { i ->
                    val dot = Modifier.size(12.dp)
                    Box(if (i < pin.length) dot.background(Brass, CircleShape) else dot.border(1.5.dp, Seam, CircleShape))
                }
            }
        }
        Spacer(Modifier.height(16.dp))
        Column(Modifier.widthIn(max = 320.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            for (row in listOf("123", "456", "789")) Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                for (digit in row) Key(Modifier.weight(1f), enabled, onClick = {
                    if (pin.length < PIN_MAX) pin += digit
                    haptics.performHapticFeedback(HapticFeedbackType.TextHandleMove)
                }) { Digit(digit) }
            }
            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Key(Modifier.weight(1f), enabled && pin.isNotEmpty(), quiet = true, onClick = { pin = pin.dropLast(1) }) {
                    Glyph(R.drawable.i_backspace, "Letzte Ziffer löschen")
                }
                Key(Modifier.weight(1f), enabled, onClick = { if (pin.length < PIN_MAX) pin += '0' }) { Digit('0') }
                Key(Modifier.weight(1f), enabled && pin.length >= PIN_MIN, primary = true, onClick = ::submit) {
                    Glyph(R.drawable.i_check, "Bestätigen")
                }
            }
        }
    }
}

@Composable
private fun Digit(c: Char) = Text(c.toString(), style = TextStyle(fontFamily = Stamped, fontSize = 30.sp))

@Composable
private fun Key(
    modifier: Modifier, enabled: Boolean, primary: Boolean = false, quiet: Boolean = false,
    onClick: () -> Unit, content: @Composable () -> Unit,
) {
    val colors = MaterialTheme.colorScheme
    Surface(
        onClick, modifier.height(66.dp), enabled, RoundedCornerShape(10.dp),
        color = when { quiet -> Enamel; primary && enabled -> Brass; else -> Door },
        contentColor = when { !enabled -> Muted.copy(alpha = 0.45f); primary -> colors.onPrimary; else -> Paper },
        border = if (quiet || primary && enabled) null else BorderStroke(1.dp, Seam),
    ) { Box(contentAlignment = Alignment.Center) { content() } }
}

/** Zwei Schritte: neue PIN eingeben, dann wiederholen. */
@Composable
fun NewPin(title: String, text: String, modifier: Modifier = Modifier, onChosen: suspend (String) -> String?) {
    var first by remember { mutableStateOf<String?>(null) }
    var notice by remember { mutableStateOf<String?>(null) }
    val chosen = first
    if (chosen == null) PinPad(title, text, modifier, notice = notice) { pin ->
        pinProblem(pin).also { if (it == null) first = pin }
    } else PinPad("PIN wiederholen", "Zur Sicherheit noch einmal dieselbe PIN.", modifier) { pin ->
        val problem = if (pin == chosen) onChosen(pin) else "Die beiden Eingaben waren verschieden. Bitte noch einmal."
        if (problem != null) {
            notice = problem
            first = null
        }
        null
    }
}

@Composable
fun SetupScreen(vault: Vault) {
    var started by remember { mutableStateOf(false) }
    if (started) {
        NewPin("PIN festlegen", "$PIN_MIN bis $PIN_MAX Ziffern. Je länger, desto besser.", Modifier.safeDrawingPadding()) { pin ->
            vault.create(pin)
            null
        }
        return
    }
    Column(
        Modifier.fillMaxSize().safeDrawingPadding().verticalScroll(rememberScrollState()).padding(28.dp),
        verticalArrangement = Arrangement.spacedBy(20.dp, Alignment.Bottom),
    ) {
        Glyph(R.drawable.ic_launcher_foreground, null, Modifier.size(112.dp), Brass)
        Text("Dein Stahlfach", style = MaterialTheme.typography.displaySmall)
        Text(
            "Fotos, Videos, Dateien, Notizen und Passwörter liegen hier verschlüsselt auf deinem Handy. Es gibt kein Konto und keine Cloud, und die App hat keinen Zugriff aufs Internet.",
            style = MaterialTheme.typography.bodyLarge,
        )
        Surface(color = Door, shape = RoundedCornerShape(10.dp), border = BorderStroke(1.dp, Seam)) {
            Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Das solltest du vorher wissen", style = MaterialTheme.typography.titleMedium, color = Brass)
                Text("Vergisst du die PIN, kommt niemand mehr an den Inhalt. Auch du nicht.")
                Text("Deinstallieren, App-Daten löschen oder Handy zurücksetzen vernichtet den Inhalt. Exportiere Wichtiges vorher.")
            }
        }
        Button({ started = true }, Modifier.fillMaxWidth().height(54.dp)) { Text("PIN festlegen") }
    }
}

@Composable
fun LockScreen(vault: Vault) {
    var wait by remember { mutableLongStateOf(vault.waitMs()) }
    LaunchedEffect(wait > 0) {
        while (wait > 0) {
            delay(500)
            wait = vault.waitMs()
        }
    }
    PinPad(
        "Stahlfach", "Gib deine PIN ein.", Modifier.safeDrawingPadding(),
        waiting = if (wait > 0) "Zu viele falsche PINs. Nächster Versuch in ${formatDuration(wait + 999)} Minuten." else null,
    ) { pin ->
        if (vault.unlock(pin)) null else {
            wait = vault.waitMs()
            "Falsche PIN"
        }
    }
}
