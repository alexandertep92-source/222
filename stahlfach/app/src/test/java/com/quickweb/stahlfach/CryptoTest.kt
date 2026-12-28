package com.quickweb.stahlfach

import com.quickweb.stahlfach.core.Throttle
import com.quickweb.stahlfach.crypto.DeviceKey
import com.quickweb.stahlfach.crypto.KeySlots
import com.quickweb.stahlfach.crypto.PinHasher
import com.quickweb.stahlfach.crypto.SealedFile
import com.quickweb.stahlfach.crypto.TAG_BYTES
import com.quickweb.stahlfach.crypto.deriveKey
import com.quickweb.stahlfach.crypto.randomBytes
import com.quickweb.stahlfach.crypto.seal
import com.quickweb.stahlfach.crypto.unseal
import com.quickweb.stahlfach.ui.generatePassword
import com.quickweb.stahlfach.ui.pinProblem
import org.bouncycastle.crypto.generators.Argon2BytesGenerator
import org.bouncycastle.crypto.params.Argon2Parameters
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException

class SealedFileTest {
    @get:Rule
    val tmp = TemporaryFolder()
    private val key = randomBytes(32)

    private fun write(plain: ByteArray): File =
        tmp.newFile().also { f -> f.outputStream().use { assertEquals(plain.size.toLong(), SealedFile.encrypt(ByteArrayInputStream(plain), it, key)) } }

    private fun read(f: File, k: ByteArray = key) = SealedFile.Reader(f, k).use { it.stream().readBytes() }

    @Test
    fun roundTripAtAllBlockBoundaries() {
        for (n in listOf(0, 1, SealedFile.BLOCK - 1, SealedFile.BLOCK, SealedFile.BLOCK + 1, 2 * SealedFile.BLOCK, 3 * SealedFile.BLOCK + 17)) {
            val plain = randomBytes(n)
            val f = write(plain)
            SealedFile.Reader(f, key).use { assertEquals(n.toLong(), it.size) }
            assertArrayEquals("$n Bytes", plain, read(f))
        }
    }

    @Test
    fun seeksAnywhere() {
        val plain = randomBytes(3 * SealedFile.BLOCK + 1000)
        SealedFile.Reader(write(plain), key).use { r ->
            for (at in listOf(0, 5, SealedFile.BLOCK - 3, SealedFile.BLOCK, 2 * SealedFile.BLOCK - 1, plain.size - 1, 100)) {
                val b = ByteArray(minOf(70_000, plain.size - at))
                assertEquals(b.size, r.read(at.toLong(), b, 0, b.size))
                assertArrayEquals(plain.copyOfRange(at, at + b.size), b)
            }
            assertEquals(-1, r.read(plain.size.toLong(), ByteArray(1), 0, 1))
        }
    }

    @Test
    fun detectsEveryKindOfTampering() {
        val block = SealedFile.BLOCK + TAG_BYTES
        val good = write(randomBytes(3 * SealedFile.BLOCK)).readBytes()
        fun broken(what: String, bytes: ByteArray) {
            val f = tmp.newFile().apply { writeBytes(bytes) }
            assertThrows(what, IOException::class.java) { read(f) }
        }
        broken("Bit gekippt", good.copyOf().also { it[block + 7] = (it[block + 7] + 1).toByte() })
        broken("letzter Block fehlt", good.copyOf(2 * block))
        broken("mitten abgeschnitten", good.copyOf(2 * block + 100))
        broken("Blöcke vertauscht", good.copyOfRange(block, 2 * block) + good.copyOfRange(0, block) + good.copyOfRange(2 * block, 3 * block))
        broken("Block angehängt", good + good.copyOfRange(0, block))
        broken("leer", ByteArray(0))
        val f = tmp.newFile().apply { writeBytes(good) }
        assertThrows(IOException::class.java) { read(f, randomBytes(32)) }
    }

    @Test
    fun closedReaderRefusesToRead() {
        val r = SealedFile.Reader(write(randomBytes(10)), key)
        r.close()
        assertThrows(IOException::class.java) { r.read(0, ByteArray(1), 0, 1) }
    }
}

class KeySlotsTest {
    @get:Rule
    val tmp = TemporaryFolder()

    private val argon = object : PinHasher {
        override fun hash(pin: ByteArray, salt: ByteArray, iterations: Int, memoryKib: Int, lanes: Int): ByteArray {
            val g = Argon2BytesGenerator()
            g.init(
                Argon2Parameters.Builder(Argon2Parameters.ARGON2_id).withSalt(salt).withIterations(iterations)
                    .withMemoryAsKB(memoryKib).withParallelism(lanes).build()
            )
            return ByteArray(32).also { g.generateBytes(pin, it) }
        }
    }

    private class Device : DeviceKey {
        private val key = randomBytes(32)
        override fun mac(data: ByteArray) = javax.crypto.Mac.getInstance("HmacSHA256").run {
            init(javax.crypto.spec.SecretKeySpec(key, "HmacSHA256"))
            doFinal(data)
        }
    }

    @Test
    fun pinsOpenOnlyTheirOwnVault() {
        val file = File(tmp.root, "keys")
        val slots = KeySlots(file, argon, Device())
        val real = randomBytes(32)
        val decoy = randomBytes(32)
        slots.create(5, "481516", real)
        val sizeBefore = file.length()
        slots.assign(2, "271828", decoy)

        assertEquals("Ein Köder darf die Datei nicht verändern", sizeBefore, file.length())
        slots.open("481516")!!.let { assertEquals(5, it.slot); assertArrayEquals(real, it.vaultKey) }
        slots.open("271828")!!.let { assertEquals(2, it.slot); assertArrayEquals(decoy, it.vaultKey) }
        assertNull(slots.open("000000"))

        slots.assign(5, "999111", real)
        assertNull(slots.open("481516"))
        assertArrayEquals(real, slots.open("999111")!!.vaultKey)

        slots.clear(2)
        assertNull(slots.open("271828"))
        assertNotNull(slots.open("999111"))
    }

    @Test
    fun copiedToAnotherDeviceTheRightPinIsUseless() {
        val file = File(tmp.root, "keys")
        KeySlots(file, argon, Device()).create(0, "481516", randomBytes(32))
        assertNull(KeySlots(file, argon, Device()).open("481516"))
    }
}

class SmallPartsTest {
    @Test
    fun sealBindsToContext() {
        val key = randomBytes(32)
        val sealed = seal(key, "x".toByteArray(), "a".toByteArray())
        assertArrayEquals("x".toByteArray(), unseal(key, sealed, "a".toByteArray()))
        assertNull(unseal(key, sealed, "b".toByteArray()))
        assertNull(unseal(randomBytes(32), sealed, "a".toByteArray()))
    }

    @Test
    fun derivedKeysDiffer() {
        val key = randomBytes(32)
        assertFalse(deriveKey(key, "a").contentEquals(deriveKey(key, "b")))
        assertEquals(32, deriveKey(key, "a").size)
    }

    @Test
    fun throttleGrowsAndCannotBeDodged() {
        assertEquals(0, Throttle.delayMs(4))
        assertEquals(30_000, Throttle.delayMs(5))
        assertEquals(60_000, Throttle.delayMs(6))
        assertEquals(3_600_000, Throttle.delayMs(12))
        assertEquals(3_600_000, Throttle.delayMs(10_000))

        var now = 1_000L
        var boot = 1
        val store = object : Throttle.Store {
            override var fails = 0
            override var since = 0L
            override var boot = -1
        }
        val t = Throttle(store, { now }, { boot })
        repeat(5) { assertEquals(0, t.remainingMs()); t.begin() }
        assertEquals(30_000, t.remainingMs())
        now += 20_000
        assertEquals(10_000, t.remainingMs())
        boot++
        now = 5 // Neustart: Wartezeit beginnt von vorn
        assertEquals(30_000, t.remainingMs())
        now += 30_000
        assertEquals(0, t.remainingMs())
        t.succeeded()
        assertEquals(0, t.fails)
    }

    @Test
    fun rejectsObviousPins() {
        for (pin in listOf("12345", "111111", "123456", "654321")) assertNotNull(pin, pinProblem(pin))
        for (pin in listOf("481516", "112233", "1234560")) assertNull(pin, pinProblem(pin))
    }

    @Test
    fun generatedPasswordsHaveAllKinds() {
        repeat(200) {
            val p = generatePassword(8)
            assertEquals(8, p.length)
            assertTrue(p, p.any(Char::isUpperCase) && p.any(Char::isLowerCase) && p.any(Char::isDigit) && p.any { !it.isLetterOrDigit() })
        }
    }
}
