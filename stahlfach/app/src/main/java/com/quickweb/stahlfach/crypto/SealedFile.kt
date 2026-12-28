package com.quickweb.stahlfach.crypto

import java.io.Closeable
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.io.RandomAccessFile
import java.nio.ByteBuffer
import java.security.GeneralSecurityException
import javax.crypto.Cipher

/**
 * Dateiformat für Tresor-Inhalte: Blöcke zu 64 KiB, jeder für sich mit
 * AES-256-GCM verschlüsselt und authentifiziert.
 *
 * Jede Datei hat ihren eigenen Zufallsschlüssel und wird genau einmal
 * geschrieben, deshalb darf der Nonce einfach die Blocknummer sein. Das letzte
 * Byte des Nonce markiert den Schlussblock: Vertauschte, fehlende oder am Ende
 * abgeschnittene Blöcke fallen dadurch beim Lesen auf.
 *
 * Die Blöcke erlauben Springen (Videos, PDFs), ohne jemals eine entschlüsselte
 * Kopie auf den Speicher zu legen.
 */
object SealedFile {
    const val BLOCK = 64 * 1024
    private const val STORED_BLOCK = BLOCK + TAG_BYTES

    private fun nonce(index: Long, last: Boolean): ByteArray =
        ByteBuffer.allocate(NONCE_BYTES).putLong(index).putInt(if (last) 1 else 0).array()

    /** Verschlüsselt [input] vollständig und liefert die Klartextgröße. */
    fun encrypt(input: InputStream, output: OutputStream, key: ByteArray, onProgress: (Long) -> Unit = {}): Long {
        var current = ByteArray(BLOCK)
        var next = ByteArray(BLOCK)
        var length = input.fill(current)
        var index = 0L
        var total = 0L
        while (true) {
            val nextLength = if (length == BLOCK) input.fill(next) else 0
            val last = nextLength == 0
            output.write(gcm(Cipher.ENCRYPT_MODE, key, nonce(index++, last)).doFinal(current, 0, length))
            total += length
            onProgress(total)
            if (last) break
            current = next.also { next = current }
            length = nextLength
        }
        current.wipe()
        next.wipe()
        return total
    }

    private fun InputStream.fill(buffer: ByteArray): Int {
        var n = 0
        while (n < buffer.size) {
            val r = read(buffer, n, buffer.size - n)
            if (r < 0) break
            n += r
        }
        return n
    }

    /** Liest beliebige Stellen einer verschlüsselten Datei. Threadsicher. */
    class Reader(file: File, key: ByteArray, private val onClose: (Reader) -> Unit = {}) : Closeable {
        private val key = key.copyOf()
        private val raf = RandomAccessFile(file, "r")
        private val storedSize = raf.length()
        private val blocks = (storedSize + STORED_BLOCK - 1) / STORED_BLOCK
        private val stored = ByteArray(STORED_BLOCK)
        private var plain = ByteArray(0)
        private var plainIndex = -1L
        private var closed = false

        val size: Long = storedSize - blocks * TAG_BYTES

        init {
            if (blocks == 0L || size < 0) {
                raf.close()
                throw IOException("Datei ist beschädigt")
            }
        }

        /** Liest bis zu [length] Bytes ab [position]; -1 am Dateiende. */
        @Synchronized
        fun read(position: Long, buffer: ByteArray, offset: Int, length: Int): Int {
            if (closed) throw IOException("Tresor ist gesperrt")
            if (length == 0) return 0
            if (position >= size) {
                // Auch der (evtl. leere) Schlussblock muss echt sein, sonst
                // bliebe ein Abschneiden an der Blockgrenze unbemerkt.
                load(blocks - 1)
                return -1
            }
            var done = 0
            while (done < length && position + done < size) {
                val at = position + done
                load(at / BLOCK)
                val from = (at % BLOCK).toInt()
                val n = minOf(length - done, plain.size - from)
                System.arraycopy(plain, from, buffer, offset + done, n)
                done += n
            }
            return done
        }

        private fun load(index: Long) {
            if (index == plainIndex) return
            val start = index * STORED_BLOCK
            val n = minOf(STORED_BLOCK.toLong(), storedSize - start).toInt()
            raf.seek(start)
            raf.readFully(stored, 0, n)
            plain.wipe()
            plainIndex = -1
            try {
                plain = gcm(Cipher.DECRYPT_MODE, key, nonce(index, index == blocks - 1)).doFinal(stored, 0, n)
            } catch (e: GeneralSecurityException) {
                plain = ByteArray(0)
                throw IOException("Datei ist beschädigt", e)
            }
            plainIndex = index
        }

        fun stream(): InputStream = object : InputStream() {
            private var position = 0L
            override fun read(): Int {
                val one = ByteArray(1)
                return if (read(one, 0, 1) < 0) -1 else one[0].toInt() and 0xff
            }

            override fun read(b: ByteArray, off: Int, len: Int): Int =
                this@Reader.read(position, b, off, len).also { if (it > 0) position += it }

            override fun available() = minOf(size - position, Int.MAX_VALUE.toLong()).toInt()
        }

        @Synchronized
        override fun close() {
            if (closed) return
            closed = true
            key.wipe()
            plain.wipe()
            raf.close()
            onClose(this)
        }
    }
}
