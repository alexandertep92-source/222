package com.quickweb.stahlfach.core

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.util.LruCache
import com.quickweb.stahlfach.crypto.KEY_BYTES
import com.quickweb.stahlfach.crypto.SealedFile
import com.quickweb.stahlfach.crypto.deriveKey
import com.quickweb.stahlfach.crypto.randomBytes
import com.quickweb.stahlfach.crypto.seal
import com.quickweb.stahlfach.crypto.toHex
import com.quickweb.stahlfach.crypto.unseal
import com.quickweb.stahlfach.crypto.wipe
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.update
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.security.DigestInputStream
import java.security.DigestOutputStream
import java.security.MessageDigest
import java.util.Collections

/** Beendet laufende Arbeit still, wenn der Tresor währenddessen gesperrt wird. */
class SessionClosed : CancellationException("Tresor ist gesperrt")

/**
 * Ein geöffneter Tresor. Nur solange dieses Objekt lebt, liegen Schlüssel im
 * Arbeitsspeicher; [close] überschreibt sie.
 */
class VaultSession(val slot: Int, private val vaultKey: ByteArray, private val root: File) {

    private val database = Database.open(VaultPaths.database(root, slot), vaultKey)
    private val wrapKey = deriveKey(vaultKey, "stahlfach/files/v1")
    private val readers = Collections.synchronizedSet(mutableSetOf<SealedFile.Reader>())
    private val blobs = VaultPaths.blobs(root)
    private var closed = false

    val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    /** Ändert sich nach jedem Schreiben; die Oberfläche lädt dann neu. */
    val revision = MutableStateFlow(0)

    /** Ungespeicherte Eingaben sichern, bevor die Schlüssel verschwinden. */
    val beforeClose: MutableSet<() -> Unit> = Collections.synchronizedSet(mutableSetOf())

    /** Fehlversuche seit dem letzten Öffnen, für den Hinweis auf der Startseite. */
    val newFailures = MutableStateFlow(0)

    val transfers = Transfers(this)

    private val thumbs = object : LruCache<String, Bitmap>(48 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap) = value.byteCount
    }

    @Synchronized
    fun <T> db(block: Database.() -> T): T {
        if (closed) throw SessionClosed()
        return database.block()
    }

    fun <T> edit(block: Database.() -> T): T = db(block).also { revision.update { it + 1 } }

    // --- Dateien ---------------------------------------------------------

    /**
     * Verschlüsselt [input] in den Tresor. Danach wird die Datei vom Speicher
     * zurückgelesen, entschlüsselt und mit dem Original verglichen; erst dann
     * gilt sie als importiert (und das Original darf weg).
     */
    fun store(
        kind: Kind, name: String, mime: String, taken: Long, durationMs: Long, thumb: ByteArray?,
        input: InputStream, onProgress: (Long) -> Unit = {},
    ): VaultFile {
        val id = randomBytes(16).toHex()
        val key = randomBytes(KEY_BYTES)
        val part = File(blobs, "$id$PART")
        val target = File(blobs, id)
        try {
            val original = MessageDigest.getInstance("SHA-256")
            val size = FileOutputStream(part).use { out ->
                SealedFile.encrypt(DigestInputStream(input, original), out, key, onProgress).also { out.fd.sync() }
            }
            val readBack = MessageDigest.getInstance("SHA-256")
            SealedFile.Reader(part, key).use { reader ->
                reader.stream().copyTo(DigestOutputStream(NullOutput, readBack), SealedFile.BLOCK)
            }
            if (!original.digest().contentEquals(readBack.digest())) throw IOException("Prüfung nach dem Verschlüsseln fehlgeschlagen")
            if (!part.renameTo(target)) throw IOException("Datei konnte nicht abgelegt werden")
            val file = VaultFile(id, kind, name, mime, size, taken, durationMs)
            edit { insertFile(file, seal(wrapKey, key, aad(id)), thumb) }
            return file
        } catch (e: Throwable) {
            part.delete()
            target.delete()
            throw e
        } finally {
            key.wipe()
        }
    }

    fun reader(id: String): SealedFile.Reader = db {
        val sealed = sealedKey(id) ?: throw IOException("Datei nicht gefunden")
        val key = unseal(wrapKey, sealed, aad(id)) ?: throw IOException("Dateischlüssel ist beschädigt")
        try {
            SealedFile.Reader(File(blobs, id), key) { readers.remove(it) }.also { readers.add(it) }
        } finally {
            key.wipe()
        }
    }

    fun bytes(id: String, limit: Int = Int.MAX_VALUE): ByteArray = reader(id).use { r ->
        ByteArray(minOf(r.size, limit.toLong()).toInt()).also { r.read(0, it, 0, it.size) }
    }

    fun delete(ids: Collection<String>) {
        // Erst der Schlüssel, dann die Datei: Selbst ein Rest auf dem
        // Speicherchip ist ohne den Schlüssel nur noch Zufall.
        ids.forEach { id ->
            db { deleteFile(id) }
            File(blobs, id).delete()
        }
        revision.update { it + 1 }
    }

    fun thumbnail(id: String): Bitmap? = thumbs.get(id) ?: db { thumb(id) }
        ?.let { BitmapFactory.decodeByteArray(it, 0, it.size) }
        ?.also { thumbs.put(id, it) }

    /** Muss auf dem Haupt-Thread laufen, damit die Oberfläche noch sichern kann. */
    fun close() {
        beforeClose.toList().forEach { runCatching(it) }
        scope.cancel(SessionClosed())
        synchronized(this) {
            if (closed) return
            closed = true
            database.close()
        }
        readers.toList().forEach { it.close() }
        thumbs.evictAll()
        wrapKey.wipe()
        vaultKey.wipe()
    }

    private fun aad(id: String) = "stahlfach/file/$id".toByteArray()

    private object NullOutput : java.io.OutputStream() {
        override fun write(b: Int) = Unit
        override fun write(b: ByteArray, off: Int, len: Int) = Unit
    }

    companion object {
        const val PART = ".part"
    }
}

object VaultPaths {
    fun keys(root: File) = File(root, "keys")
    fun database(root: File, slot: Int) = File(root, "v$slot")
    fun blobs(root: File) = File(root, "blobs").apply { mkdirs() }
}
