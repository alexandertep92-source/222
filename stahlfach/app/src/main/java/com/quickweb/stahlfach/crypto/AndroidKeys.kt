package com.quickweb.stahlfach.crypto

import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import com.lambdapioneer.argon2kt.Argon2Kt
import com.lambdapioneer.argon2kt.Argon2Mode
import java.security.KeyStore
import java.security.ProviderException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.Mac
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

class Argon2Hasher : PinHasher {
    private val argon2 = Argon2Kt()

    override fun hash(pin: ByteArray, salt: ByteArray, iterations: Int, memoryKib: Int, lanes: Int): ByteArray =
        argon2.hash(
            mode = Argon2Mode.ARGON2_ID,
            password = pin,
            salt = salt,
            tCostInIterations = iterations,
            mCostInKibibyte = memoryKib,
            parallelism = lanes,
            hashLengthInBytes = KEY_BYTES,
        ).rawHashAsByteArray()
}

/**
 * Schlüssel im Android Keystore. Bevorzugt den separaten Sicherheitschip
 * (StrongBox), sonst die geschützte Umgebung des Prozessors (TEE).
 */
object HardwareKeys : DeviceKey {
    private const val STORE = "AndroidKeyStore"
    private const val PIN_KEY = "stahlfach.pin"
    private const val LOG_KEY = "stahlfach.log"

    private val store by lazy { KeyStore.getInstance(STORE).apply { load(null) } }

    /** Nur bei der Ersteinrichtung: Ein neuer Schlüssel macht alte Tresore unlesbar. */
    fun createPinKey() {
        generate(PIN_KEY, KeyProperties.KEY_ALGORITHM_HMAC_SHA256, KeyProperties.PURPOSE_SIGN)
    }

    override fun mac(data: ByteArray): ByteArray {
        val key = store.getKey(PIN_KEY, null) as SecretKey?
            ?: throw ProviderException("Geräteschlüssel fehlt")
        return Mac.getInstance("HmacSHA256").run { init(key); doFinal(data) }
    }

    private fun logKey(): SecretKey = store.getKey(LOG_KEY, null) as SecretKey? ?: generate(
        LOG_KEY, KeyProperties.KEY_ALGORITHM_AES,
        KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
    )

    fun sealLog(plain: ByteArray): ByteArray =
        Cipher.getInstance("AES/GCM/NoPadding").run { init(Cipher.ENCRYPT_MODE, logKey()); iv + doFinal(plain) }

    fun unsealLog(sealed: ByteArray): ByteArray = Cipher.getInstance("AES/GCM/NoPadding").run {
        init(Cipher.DECRYPT_MODE, logKey(), GCMParameterSpec(TAG_BYTES * 8, sealed, 0, NONCE_BYTES))
        doFinal(sealed, NONCE_BYTES, sealed.size - NONCE_BYTES)
    }

    private fun generate(alias: String, algorithm: String, purposes: Int): SecretKey {
        fun build(strongBox: Boolean) = KeyGenerator.getInstance(algorithm, STORE).run {
            init(
                KeyGenParameterSpec.Builder(alias, purposes).apply {
                    setKeySize(256)
                    if (algorithm == KeyProperties.KEY_ALGORITHM_AES) {
                        setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                        setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                    }
                    setIsStrongBoxBacked(strongBox)
                }.build()
            )
            generateKey()
        }
        return try {
            build(true)
        } catch (_: ProviderException) { // auch StrongBoxUnavailableException
            build(false)
        }
    }
}
