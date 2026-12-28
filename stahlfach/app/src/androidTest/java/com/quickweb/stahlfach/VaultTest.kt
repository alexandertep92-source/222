package com.quickweb.stahlfach

import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.pdf.PdfDocument
import android.net.Uri
import android.provider.MediaStore
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.quickweb.stahlfach.core.Kind
import com.quickweb.stahlfach.core.Note
import com.quickweb.stahlfach.core.PinResult
import com.quickweb.stahlfach.core.SessionClosed
import com.quickweb.stahlfach.core.Source
import com.quickweb.stahlfach.core.Vault
import com.quickweb.stahlfach.core.VaultSession
import com.quickweb.stahlfach.core.VaultState
import com.quickweb.stahlfach.crypto.randomBytes
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import org.junit.After
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File

const val REAL = "481516"
const val DECOY = "271828"

/** Löscht alle Tresordaten, damit jeder Test bei null beginnt. */
fun resetApp(context: Context) {
    File(context.noBackupFilesDir, "vault").deleteRecursively()
    context.getSharedPreferences("throttle", Context.MODE_PRIVATE).edit().clear().commit()
}

fun addPhoto(context: Context, name: String, color: Int): Uri {
    val resolver = context.contentResolver
    val uri = resolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, name)
        put(MediaStore.MediaColumns.MIME_TYPE, "image/jpeg")
    })!!
    val bitmap = Bitmap.createBitmap(1200, 900, Bitmap.Config.ARGB_8888)
    Canvas(bitmap).apply {
        drawColor(color)
        drawCircle(850f, 330f, 170f, Paint().apply { this.color = Color.argb(200, 255, 235, 190); isAntiAlias = true })
        drawRect(0f, 640f, 1200f, 900f, Paint().apply { this.color = Color.argb(110, 0, 0, 0) })
    }
    resolver.openOutputStream(uri)!!.use { bitmap.compress(Bitmap.CompressFormat.JPEG, 90, it) }
    return uri
}

@RunWith(AndroidJUnit4::class)
class VaultTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private lateinit var vault: Vault

    @Before
    fun setUp() {
        resetApp(context)
        vault = Vault(context)
    }

    @After
    fun tearDown() = lock()

    private fun lock() = InstrumentationRegistry.getInstrumentation().runOnMainSync { vault.lock() }
    private val session get() = (vault.state.value as VaultState.Open).session
    private val root get() = File(context.noBackupFilesDir, "vault")

    private fun open(pin: String): VaultSession = runBlocking {
        lock()
        assertTrue("PIN $pin", vault.unlock(pin))
        session
    }

    private fun VaultSession.put(name: String, bytes: ByteArray) =
        store(Kind.DOCUMENT, name, "text/plain", 1, 0, null, bytes.inputStream())

    @Test
    fun decoyIsSeparateAndCannotHarmTheRealVault() = runBlocking {
        vault.create(REAL)
        val secret = randomBytes(200_000)
        val file = session.put("geheim.txt", secret)
        session.edit { saveNote(Note(title = "echt")) }

        assertEquals(PinResult.NOT_ALLOWED, vault.setDecoyPin(session, REAL))
        assertEquals(PinResult.OK, vault.setDecoyPin(session, DECOY))
        assertTrue(vault.hasDecoy(session))

        var decoy = open(DECOY)
        assertTrue(decoy.db { files(*Kind.entries.toTypedArray()) + notes() }.isEmpty())
        assertThrows(java.io.IOException::class.java) { decoy.reader(file.id) }
        // Der Köder sieht aus wie ein Tresor ohne Köder und darf sogar selbst einen anlegen ...
        assertFalse(vault.hasDecoy(decoy))
        decoy.put("harmlos.txt", "Einkauf".toByteArray())
        assertEquals(PinResult.NOT_ALLOWED, vault.setDecoyPin(decoy, REAL))
        assertEquals(PinResult.NOT_ALLOWED, vault.changePin(decoy, DECOY, REAL))
        assertEquals(PinResult.OK, vault.setDecoyPin(decoy, "135790"))
        open("135790").let { assertEquals(PinResult.OK, vault.setDecoyPin(it, "864209")) }
        vault.clearFailures(open(DECOY))

        // ... ohne dass dem echten etwas passiert.
        open(REAL).let {
            assertArrayEquals(secret, it.bytes(file.id))
            assertEquals("echt", it.db { notes() }.single().title)
            assertEquals(PinResult.OK, vault.setDecoyPin(it, "313131"))
        }
        // PIN des Köders geändert: Inhalt noch da
        decoy = open("313131")
        assertEquals("harmlos.txt", decoy.db { files(Kind.DOCUMENT) }.single().name)

        vault.removeDecoy(open(REAL))
        assertFalse(vault.hasDecoy(session))
        lock()
        assertFalse(vault.unlock("313131"))
        assertArrayEquals(secret, open(REAL).bytes(file.id))
    }

    @Test
    fun changingThePinKeepsContent() = runBlocking {
        vault.create(REAL)
        val file = session.put("a.txt", "Inhalt".toByteArray())
        assertEquals(PinResult.WRONG, vault.changePin(session, "999888", "777666"))
        assertEquals(PinResult.OK, vault.changePin(session, REAL, "777666"))
        lock()
        assertFalse(vault.unlock(REAL))
        assertEquals("Inhalt", String(open("777666").bytes(file.id)))
    }

    @Test
    fun wrongPinsAreLoggedAndSlowedDown() = runBlocking {
        vault.create(REAL)
        lock()
        repeat(5) { assertFalse(vault.unlock("999888")) }
        assertTrue(vault.waitMs() in 1..30_000)
        assertFalse("Auch die richtige PIN muss warten", vault.unlock(REAL))
        context.getSharedPreferences("throttle", Context.MODE_PRIVATE).edit().putInt("fails", 1).commit()
        open(REAL)
        assertEquals(5, session.newFailures.value)
        assertEquals(5, vault.failures(session).size)
        vault.clearFailures(session)
        assertTrue(vault.failures(session).isEmpty())
    }

    @Test
    fun nothingReadableOnDiskAndNothingLeftAfterLocking() = runBlocking {
        vault.create(REAL)
        val marker = "GANZ-GEHEIMER-TEXT-4711"
        val file = session.put("$marker.txt", marker.repeat(5000).toByteArray())
        session.edit { saveNote(Note(title = marker, body = marker)) }
        val reader = session.reader(file.id)
        val old = session
        lock()
        assertThrows(SessionClosed::class.java) { old.db { notes() } }
        assertThrows(java.io.IOException::class.java) { reader.read(0, ByteArray(1), 0, 1) }

        val everything = context.dataDir.walk().filter { it.isFile && it.canRead() && "/lib" !in it.path }.toList()
        assertTrue(everything.any { it.name == file.id })
        for (f in everything) {
            val text = String(f.readBytes(), Charsets.ISO_8859_1)
            assertFalse("${f.path} enthält Klartext", marker in text)
            if (root in generateSequence(f) { it.parentFile }) assertFalse("${f.path} verrät SQLite", text.startsWith("SQLite format"))
        }
    }

    @Test
    fun galleryRoundTripKeepsEveryByte() = runBlocking {
        vault.create(REAL)
        val uri = addPhoto(context, "strand.jpg", Color.rgb(40, 120, 150))
        val original = context.contentResolver.openInputStream(uri)!!.use { it.readBytes() }
        val transfers = session.transfers
        transfers.import(context, listOf(Source(uri, true), Source(Uri.parse("content://media/external/images/media/99999999"), true)))
        val result = withTimeout(20_000) { transfers.result.first { it != null }!! }
        assertEquals(1, result.doneCount)
        assertEquals(1, result.failures.size)

        val photo = session.db { files(Kind.PHOTO) }.single()
        assertEquals("strand.jpg", photo.name)
        assertArrayEquals(original, session.bytes(photo.id))
        assertTrue(session.thumbnail(photo.id)!!.width > 0)
        context.contentResolver.delete(uri, null, null)

        transfers.exportToGallery(context, listOf(photo))
        assertEquals(1, withTimeout(20_000) { transfers.result.first { it != null && !it.importing }!! }.doneCount)
        val exported = context.contentResolver.query(
            MediaStore.Images.Media.EXTERNAL_CONTENT_URI, arrayOf("_id"), "relative_path='Pictures/Stahlfach/'", null, "_id DESC",
        )!!.use { it.moveToFirst(); Uri.withAppendedPath(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, it.getString(0)) }
        assertArrayEquals(original, context.contentResolver.openInputStream(exported)!!.use { it.readBytes() })
        context.contentResolver.delete(exported, null, null)

        session.delete(listOf(photo.id))
        assertFalse(File(root, "blobs/${photo.id}").exists())
        assertTrue(session.db { files(Kind.PHOTO) }.isEmpty())
    }
}

fun samplePdf(): ByteArray = PdfDocument().run {
    repeat(2) { n ->
        val page = startPage(PdfDocument.PageInfo.Builder(595, 842, n + 1).create())
        page.canvas.drawText("Mietvertrag, Seite ${n + 1}", 60f, 90f, Paint().apply { textSize = 26f })
        repeat(20) { page.canvas.drawRect(60f, 130f + it * 26, 380f + it * 37 % 150, 138f + it * 26, Paint().apply { color = Color.LTGRAY }) }
        finishPage(page)
    }
    java.io.ByteArrayOutputStream().also { writeTo(it); close() }.toByteArray()
}
