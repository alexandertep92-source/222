package com.quickweb.stahlfach.core

import android.util.AtomicFile
import com.quickweb.stahlfach.crypto.HardwareKeys
import java.io.File
import java.nio.ByteBuffer

/**
 * Zeitpunkte falscher PIN-Eingaben. Muss ohne PIN beschreibbar sein und ist
 * deshalb mit einem eigenen Hardware-Schlüssel verschlüsselt. Die eingegebenen
 * PINs selbst werden nicht festgehalten (oft ist es die eigene mit Tippfehler).
 */
class IntruderLog(file: File) {
    private val file = AtomicFile(file)

    @Synchronized
    fun entries(): List<Long> = try {
        val b = ByteBuffer.wrap(HardwareKeys.unsealLog(file.readFully()))
        List(b.remaining() / Long.SIZE_BYTES) { b.long }
    } catch (_: Exception) { // noch kein Protokoll oder nicht lesbar
        emptyList()
    }

    @Synchronized
    fun add(time: Long) {
        val all = (entries() + time).takeLast(500)
        val b = ByteBuffer.allocate(all.size * Long.SIZE_BYTES).apply { all.forEach(::putLong) }
        val out = file.startWrite()
        try {
            out.write(HardwareKeys.sealLog(b.array()))
            file.finishWrite(out)
        } catch (e: Exception) {
            file.failWrite(out)
        }
    }
}
