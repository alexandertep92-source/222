package com.quickweb.stahlfach.crypto

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.nio.ByteBuffer

/** Argon2id. Als Schnittstelle, damit der Kern ohne Android testbar bleibt. */
interface PinHasher {
    fun hash(pin: ByteArray, salt: ByteArray, iterations: Int, memoryKib: Int, lanes: Int): ByteArray
}

/** HMAC mit einem Schlüssel, der die Sicherheitshardware des Geräts nie verlässt. */
interface DeviceKey {
    fun mac(data: ByteArray): ByteArray
}

class Opened(val slot: Int, val vaultKey: ByteArray)

/**
 * Die Schlüsseldatei mit [SLOTS] gleich aussehenden Plätzen.
 *
 *     KEK        = HMAC_Hardware( Argon2id(PIN, Salt) )
 *     Platz[i]   = AES-256-GCM( KEK, Tresorschlüssel )   oder Zufallsbytes
 *
 * Unbenutzte Plätze enthalten Zufall, der sich von einem echten Eintrag nicht
 * unterscheiden lässt. Aus der Datei geht also nicht hervor, wie viele Tresore
 * es gibt. Beim Öffnen werden immer alle Plätze probiert, damit auch die Dauer
 * nichts über den getroffenen Tresor verrät.
 */
class KeySlots(private val file: File, private val hasher: PinHasher, private val device: DeviceKey) {

    val exists get() = file.exists()

    fun create(slot: Int, pin: String, vaultKey: ByteArray) {
        val header = ByteBuffer.allocate(HEADER)
            .putInt(MAGIC).putInt(ITERATIONS).putInt(MEMORY_KIB).putInt(LANES)
            .put(randomBytes(SALT)).array()
        val data = header + randomBytes(SLOTS * SLOT_BYTES)
        put(data, slot, pin, vaultKey)
        save(data)
    }

    fun open(pin: String): Opened? {
        val data = load()
        val kek = kek(data, pin)
        var found: Opened? = null
        for (slot in 0 until SLOTS) {
            val from = HEADER + slot * SLOT_BYTES
            unseal(kek, data.copyOfRange(from, from + SLOT_BYTES), aad(slot))?.let { found = Opened(slot, it) }
        }
        kek.wipe()
        return found
    }

    /** Belegt [slot] neu: neue PIN für einen vorhandenen oder ein neuer Tresor. */
    fun assign(slot: Int, pin: String, vaultKey: ByteArray) {
        val data = load()
        put(data, slot, pin, vaultKey)
        save(data)
    }

    /** Überschreibt [slot] mit Zufall. */
    fun clear(slot: Int) {
        val data = load()
        randomBytes(SLOT_BYTES).copyInto(data, HEADER + slot * SLOT_BYTES)
        save(data)
    }

    private fun put(data: ByteArray, slot: Int, pin: String, vaultKey: ByteArray) {
        val kek = kek(data, pin)
        seal(kek, vaultKey, aad(slot)).copyInto(data, HEADER + slot * SLOT_BYTES)
        kek.wipe()
    }

    private fun aad(slot: Int) = "stahlfach/slot/$slot".toByteArray()

    private fun kek(data: ByteArray, pin: String): ByteArray {
        val b = ByteBuffer.wrap(data).apply { int }
        val iterations = b.int
        val memory = b.int
        val lanes = b.int
        val salt = ByteArray(SALT).also { b.get(it) }
        val pinBytes = pin.toByteArray()
        val hash = hasher.hash(pinBytes, salt, iterations, memory, lanes)
        pinBytes.wipe()
        return device.mac("stahlfach/kek/v1".toByteArray() + hash).also { hash.wipe() }
    }

    private fun load(): ByteArray {
        val data = file.readBytes()
        if (data.size != HEADER + SLOTS * SLOT_BYTES || ByteBuffer.wrap(data).int != MAGIC)
            throw IOException("Schlüsseldatei ist beschädigt")
        return data
    }

    /** Erst vollständig schreiben, dann umbenennen: nie eine halbe Schlüsseldatei. */
    private fun save(data: ByteArray) {
        val tmp = File(file.path + ".tmp")
        FileOutputStream(tmp).use { it.write(data); it.fd.sync() }
        if (!tmp.renameTo(file)) throw IOException("Schlüsseldatei konnte nicht gespeichert werden")
    }

    companion object {
        const val SLOTS = 8

        // RFC 9106, zweite empfohlene Einstellung
        const val ITERATIONS = 3
        const val MEMORY_KIB = 64 * 1024
        const val LANES = 4

        private const val MAGIC = 0x53464831 // "SFH1"
        private const val SALT = 16
        private const val HEADER = 16 + SALT
        private const val SLOT_BYTES = NONCE_BYTES + KEY_BYTES + TAG_BYTES
    }
}
