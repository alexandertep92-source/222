package com.quickweb.stahlfach.crypto

import java.security.SecureRandom
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.Mac
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec

const val KEY_BYTES = 32
const val NONCE_BYTES = 12
const val TAG_BYTES = 16

private val random = SecureRandom()

fun randomBytes(n: Int) = ByteArray(n).also(random::nextBytes)

fun ByteArray.wipe() = fill(0)

fun ByteArray.toHex(): String = joinToString("") { "%02x".format(it) }

internal fun gcm(mode: Int, key: ByteArray, nonce: ByteArray): Cipher =
    Cipher.getInstance("AES/GCM/NoPadding").apply {
        init(mode, SecretKeySpec(key, "AES"), GCMParameterSpec(TAG_BYTES * 8, nonce))
    }

/** AES-256-GCM mit zufälligem Nonce. Ergebnis: Nonce ‖ Chiffrat ‖ Tag. */
fun seal(key: ByteArray, plain: ByteArray, aad: ByteArray): ByteArray {
    val nonce = randomBytes(NONCE_BYTES)
    val cipher = gcm(Cipher.ENCRYPT_MODE, key, nonce)
    cipher.updateAAD(aad)
    return nonce + cipher.doFinal(plain)
}

/** Gegenstück zu [seal]; null, wenn Schlüssel oder Daten nicht stimmen. */
fun unseal(key: ByteArray, sealed: ByteArray, aad: ByteArray): ByteArray? {
    if (sealed.size < NONCE_BYTES + TAG_BYTES) return null
    val cipher = gcm(Cipher.DECRYPT_MODE, key, sealed.copyOf(NONCE_BYTES))
    cipher.updateAAD(aad)
    return try {
        cipher.doFinal(sealed, NONCE_BYTES, sealed.size - NONCE_BYTES)
    } catch (_: AEADBadTagException) {
        null
    }
}

/** HKDF-Expand (RFC 5869) für genau einen 32-Byte-Block; [key] ist bereits gleichverteilt. */
fun deriveKey(key: ByteArray, purpose: String): ByteArray =
    Mac.getInstance("HmacSHA256").run {
        init(SecretKeySpec(key, "HmacSHA256"))
        update(purpose.toByteArray())
        update(1)
        doFinal()
    }
