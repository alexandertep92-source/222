package com.quickweb.stahlfach

import android.content.ContentValues
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Build
import android.provider.MediaStore
import android.view.WindowManager
import androidx.compose.ui.test.ExperimentalTestApi
import androidx.compose.ui.test.hasContentDescription
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.lifecycle.Lifecycle
import androidx.test.core.app.ActivityScenario
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import androidx.test.uiautomator.By
import androidx.test.uiautomator.UiDevice
import androidx.test.uiautomator.Until
import com.quickweb.stahlfach.core.Kind
import com.quickweb.stahlfach.core.Login
import com.quickweb.stahlfach.core.VaultState
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.regex.Pattern

/** Bedient die App wie ein Mensch und legt dabei Bildschirmfotos ab. */
@OptIn(ExperimentalTestApi::class)
@RunWith(AndroidJUnit4::class)
class AppFlowTest {
    @get:Rule
    val ui = createEmptyComposeRule()

    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val app get() = context.applicationContext as App
    private val device = UiDevice.getInstance(instrumentation)
    private var scenario: ActivityScenario<MainActivity>? = null

    @Before
    fun setUp() {
        instrumentation.runOnMainSync { app.vault.lock() }
        resetApp(context)
        app.resetForTests()
        // Wie eine frische Installation, aber ohne den Systemdialog im Weg.
        val permissions = if (Build.VERSION.SDK_INT >= 33) listOf("READ_MEDIA_IMAGES", "READ_MEDIA_VIDEO") else listOf("READ_EXTERNAL_STORAGE")
        (permissions + "ACCESS_MEDIA_LOCATION").forEach {
            instrumentation.uiAutomation.grantRuntimePermission(context.packageName, "android.permission.$it")
        }
    }

    @After
    fun tearDown() {
        scenario?.close()
        App.allowScreenshotsInTests = false
    }

    private fun shot(name: String) {
        ui.waitForIdle()
        Thread.sleep(700)
        val dir = File(context.getExternalFilesDir(null), "shots").apply { mkdirs() }
        File(dir, "$name.png").outputStream().use { instrumentation.uiAutomation.takeScreenshot()!!.compress(Bitmap.CompressFormat.PNG, 100, it) }
    }

    private fun tap(text: String) {
        ui.waitUntilAtLeastOneExists(hasText(text), 15_000)
        ui.onNodeWithText(text).performClick()
    }

    private fun tapIcon(description: String) {
        ui.waitUntilAtLeastOneExists(hasContentDescription(description), 15_000)
        ui.onNodeWithContentDescription(description).performClick()
    }

    private fun enter(pin: String) {
        ui.waitUntilAtLeastOneExists(hasContentDescription("0 Ziffern eingegeben"), 15_000)
        pin.forEach { ui.onNodeWithText(it.toString()).performClick() }
        tapIcon("Bestätigen")
    }

    @Test
    fun screenshotsAreBlockedAndLeavingLocks() {
        val s = ActivityScenario.launch(MainActivity::class.java).also { scenario = it }
        s.onActivity { assertTrue(it.window.attributes.flags and WindowManager.LayoutParams.FLAG_SECURE != 0) }
        tap("PIN festlegen")
        enter(REAL)
        enter(REAL)
        ui.waitUntilAtLeastOneExists(hasText("Noch nichts drin"), 20_000)

        // Angefangene Notiz + Home-Taste: sofort zu, Text trotzdem gesichert.
        tap("Notizen")
        tap("Neue Notiz")
        ui.waitUntilAtLeastOneExists(hasSetTextAction(), 5_000)
        ui.onNodeWithText("Titel").performTextInput("Halbfertig")
        s.moveToState(Lifecycle.State.CREATED)
        assertEquals(VaultState.Locked, app.vault.state.value)
        s.moveToState(Lifecycle.State.RESUMED)
        enter(REAL)
        tap("Notizen")
        ui.waitUntilAtLeastOneExists(hasText("Halbfertig"), 10_000)
    }

    @Test
    fun importsThroughTheSystemFilePickerAndDeletesTheOriginal() {
        val resolver = context.contentResolver
        val name = "beleg-${System.currentTimeMillis()}.txt"
        val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, "text/plain")
        })!!
        resolver.openOutputStream(uri)!!.use { it.write("Beleg".toByteArray()) }

        scenario = ActivityScenario.launch(MainActivity::class.java)
        tap("PIN festlegen")
        enter(REAL)
        enter(REAL)
        tap("Dateien")
        tap("Datei hinzufügen")
        val entry = device.wait(Until.findObject(By.text(name)), 20_000)
        assertNotNull("Datei nicht in der Systemauswahl", entry)
        entry.click()
        // Je nach Android-Version genügt ein Tippen, sonst ist noch zu bestätigen.
        device.wait(Until.findObject(By.text(Pattern.compile("(?i)open|select"))), 2_000)?.click()
        tap("Originale löschen")
        ui.waitUntil(15_000) { runCatching { resolver.openInputStream(uri)?.close() }.isFailure }
        ui.waitUntilAtLeastOneExists(hasText(name), 10_000)
        val session = (app.vault.state.value as VaultState.Open).session
        assertEquals("Beleg", String(session.bytes(session.db { files(Kind.DOCUMENT) }.single().id)))
    }

    @Test
    fun tourWithScreenshots() {
        App.allowScreenshotsInTests = true
        val colors = listOf(Color.rgb(36, 99, 128), Color.rgb(196, 98, 60), Color.rgb(80, 120, 70), Color.rgb(110, 80, 130), Color.rgb(200, 160, 70))
        val originals = colors.mapIndexed { i, c -> addPhoto(context, "Urlaub-$i.jpg", c) }

        scenario = ActivityScenario.launch(MainActivity::class.java)
        ui.waitUntilAtLeastOneExists(hasText("Dein Stahlfach"), 15_000)
        shot("01-willkommen")
        tap("PIN festlegen")
        shot("02-pin")
        enter(REAL)
        enter("481517") // vertippt
        ui.waitUntilAtLeastOneExists(hasText("Die beiden Eingaben waren verschieden. Bitte noch einmal."), 5_000)
        enter(REAL)
        enter(REAL)
        ui.waitUntilAtLeastOneExists(hasText("Noch nichts drin"), 20_000)
        shot("03-leer")

        tap("Aus Galerie")
        tapIcon("Alle auswählen")
        shot("04-galerie")
        ui.onNodeWithText("einschließen", substring = true).performClick()
        ui.waitUntilAtLeastOneExists(hasText("Originale löschen"), 30_000)
        shot("05-importiert")
        tap("Originale löschen")
        if (Build.VERSION.SDK_INT >= 30) {
            // Rückfrage von Android selbst; der Tresor bleibt dabei offen.
            val allow = device.wait(Until.findObject(By.text(Pattern.compile("(?i)allow|delete"))), 15_000)
            assertNotNull("Löschabfrage von Android fehlt", allow)
            allow.click()
            ui.waitUntil(20_000) {
                originals.all { uri -> runCatching { context.contentResolver.openInputStream(uri)?.close() }.isFailure }
            }
        } else originals.forEach { context.contentResolver.delete(it, null, null) }
        assertTrue(app.vault.state.value is VaultState.Open)
        shot("06-medien")

        val session = (app.vault.state.value as VaultState.Open).session
        assertEquals(colors.size, session.db { files(Kind.PHOTO) }.size)
        tapIcon("Urlaub-1.jpg")
        shot("07-foto")
        tapIcon("Zurück")

        val pdf = samplePdf()
        session.store(Kind.DOCUMENT, "Mietvertrag.pdf", "application/pdf", 1_760_000_000_000, 0, null, pdf.inputStream())
        session.store(Kind.DOCUMENT, "Rezept.txt", "text/plain", 1_750_000_000_000, 0, null, "500 g Mehl\n300 ml Wasser".byteInputStream())
        session.edit { saveLogin(Login(title = "Sparkasse", user = "alex", password = "nicht-echt")) }
        tap("Dateien")
        ui.waitUntilAtLeastOneExists(hasText("Mietvertrag.pdf"), 10_000)
        shot("08-dateien")
        tap("Rezept.txt")
        ui.waitUntilAtLeastOneExists(hasText("500 g Mehl", substring = true), 10_000)
        tapIcon("Zurück")
        tap("Mietvertrag.pdf")
        ui.waitUntilAtLeastOneExists(hasContentDescription("Seite 1"), 15_000)
        shot("09-pdf")
        tapIcon("Zurück")

        tap("Passwörter")
        tap("Neues Passwort")
        ui.onNodeWithText("Name").performTextInput("E-Mail")
        tap("Erzeugen")
        shot("10-passwort")
        tapIcon("Zurück")
        ui.waitUntilAtLeastOneExists(hasText("E-Mail"), 10_000)

        tapIcon("Einstellungen")
        shot("11-einstellungen")
        tap("Köder-PIN")
        shot("12-koeder")
        tap("Köder-PIN festlegen")
        enter(DECOY)
        enter(DECOY)
        ui.waitUntilAtLeastOneExists(hasText("PIN ändern"), 20_000)
        tapIcon("Zurück")

        tapIcon("Jetzt sperren")
        enter("999888")
        ui.waitUntilAtLeastOneExists(hasText("Falsche PIN"), 15_000)
        shot("13-falsche-pin")
        enter(DECOY)
        ui.waitUntilAtLeastOneExists(hasText("Eine falsche PIN"), 20_000)
        shot("14-warnung")
        tap("Schließen")
        ui.waitUntilAtLeastOneExists(hasText("Noch nichts drin"), 10_000)
        tapIcon("Jetzt sperren")
        enter(REAL)
        ui.waitUntilAtLeastOneExists(hasText("Zeiten ansehen"), 20_000)
        tap("Zeiten ansehen")
        ui.waitUntilAtLeastOneExists(hasText("Falsche PIN"), 10_000)
        shot("15-protokoll")
        tapIcon("Zurück")
        ui.waitUntilAtLeastOneExists(hasContentDescription("Urlaub-1.jpg"), 10_000)
    }
}
