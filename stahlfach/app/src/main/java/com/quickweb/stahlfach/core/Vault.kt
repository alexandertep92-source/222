package com.quickweb.stahlfach.core

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.Settings
import androidx.core.content.edit
import com.quickweb.stahlfach.crypto.Argon2Hasher
import com.quickweb.stahlfach.crypto.HardwareKeys
import com.quickweb.stahlfach.crypto.KEY_BYTES
import com.quickweb.stahlfach.crypto.KeySlots
import com.quickweb.stahlfach.crypto.randomBytes
import com.quickweb.stahlfach.crypto.wipe
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.ByteBuffer

sealed interface VaultState {
    data object Setup : VaultState
    data object Locked : VaultState
    data class Open(val session: VaultSession) : VaultState
}

enum class PinResult { OK, WRONG, NOT_ALLOWED }

/**
 * Einrichten, Öffnen und Sperren.
 *
 * Köder-Tresor: Jeder Tresor – auch ein Köder – führt in seiner Datenbank eine
 * Liste von [RESERVE] Plätzen, die er für seinen eigenen Köder benutzen darf.
 * Der echte Platz steht nie in der Liste des Köders. Aus dem Köder heraus lässt
 * sich der echte Tresor also weder erkennen noch überschreiben, und trotzdem
 * verhält sich der Köder in jedem Menü wie ein ganz normaler Tresor.
 */
class Vault(context: Context) {
    private val root = File(context.noBackupFilesDir, "vault").apply { mkdirs() }
    private val slots = KeySlots(VaultPaths.keys(root), Argon2Hasher(), HardwareKeys)
    private val pinLock = Mutex()
    private val main = Handler(Looper.getMainLooper())

    val log = IntruderLog(File(root, "log"))

    private val throttle = Throttle(
        object : Throttle.Store {
            private val prefs = context.getSharedPreferences("throttle", Context.MODE_PRIVATE)
            override var fails: Int
                get() = prefs.getInt("fails", 0)
                set(v) = prefs.edit(commit = true) { putInt("fails", v) }
            override var since: Long
                get() = prefs.getLong("since", 0)
                set(v) = prefs.edit(commit = true) { putLong("since", v) }
            override var boot: Int
                get() = prefs.getInt("boot", -1)
                set(v) = prefs.edit(commit = true) { putInt("boot", v) }
        },
        SystemClock::elapsedRealtime,
        { Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, 0) },
    )

    private val _state = MutableStateFlow<VaultState>(if (slots.exists) VaultState.Locked else VaultState.Setup)
    val state: StateFlow<VaultState> = _state

    fun waitMs(): Long = throttle.remainingMs()

    // --- Einrichten und Öffnen --------------------------------------------

    suspend fun create(pin: String) = locked {
        check(!slots.exists)
        HardwareKeys.createPinKey()
        val order = (0 until KeySlots.SLOTS).shuffled()
        val key = randomBytes(KEY_BYTES)
        initDatabase(order[0], key, order.slice(1..RESERVE))
        // Alle übrigen Plätze sehen aus wie leere Tresore.
        order.drop(1).forEach(::scrambleDatabase)
        slots.create(order[0], pin, key) // zuletzt: erst damit gilt die App als eingerichtet
        show(VaultSession(order[0], key, root))
    }

    /** true = offen, false = falsche PIN oder noch Wartezeit. */
    suspend fun unlock(pin: String): Boolean = locked {
        if (throttle.remainingMs() > 0) return@locked false
        throttle.begin()
        val opened = slots.open(pin)
        if (opened == null) {
            log.add(System.currentTimeMillis())
            return@locked false
        }
        throttle.succeeded()
        // Reste abgebrochener Importe. Fertige Dateien anderer Tresore bleiben
        // unangetastet – dass es sie gibt, darf dieser Tresor nicht wissen.
        VaultPaths.blobs(root).listFiles { f -> f.name.endsWith(VaultSession.PART) }?.forEach { it.delete() }
        val session = VaultSession(opened.slot, opened.vaultKey, root)
        val now = System.currentTimeMillis()
        val seen = session.db { meta(META_SEEN)?.toLong() } ?: now
        session.newFailures.value = log.entries().count { it > seen }
        session.db { setMeta(META_SEEN, now.toBytes()) }
        show(session)
        true
    }

    // --- PINs ändern -------------------------------------------------------

    suspend fun changePin(session: VaultSession, old: String, new: String): PinResult = locked {
        val current = slots.open(old)
        if (current?.slot != session.slot) {
            current?.vaultKey?.wipe()
            return@locked PinResult.WRONG
        }
        try {
            if (taken(new)) PinResult.NOT_ALLOWED
            else PinResult.OK.also { slots.assign(session.slot, new, current.vaultKey) }
        } finally {
            current.vaultKey.wipe()
        }
    }

    fun hasDecoy(session: VaultSession): Boolean = session.db { meta(META_DECOY_KEY) } != null

    /** Legt den Köder-Tresor an oder ändert nur seine PIN; der Inhalt bleibt dann erhalten. */
    suspend fun setDecoyPin(session: VaultSession, pin: String): PinResult = locked {
        if (taken(pin)) return@locked PinResult.NOT_ALLOWED
        val reserve = session.db { meta(META_RESERVE)!! }.map { it.toInt() }
        val slot = reserve.first()
        val existing = session.db { meta(META_DECOY_KEY) }
        val key = existing ?: randomBytes(KEY_BYTES)
        if (existing == null) {
            // Ein Platz außerhalb von allem, was dieser Tresor kennt, rückt nach.
            val extra = ((0 until KeySlots.SLOTS) - reserve.toSet() - session.slot).random()
            initDatabase(slot, key, reserve.drop(1) + extra)
        }
        slots.assign(slot, pin, key)
        session.db { setMeta(META_DECOY_KEY, key) }
        key.wipe()
        PinResult.OK
    }

    suspend fun removeDecoy(session: VaultSession) = locked {
        val slot = session.db { meta(META_RESERVE)!! }.first().toInt()
        val key = session.db { meta(META_DECOY_KEY) } ?: return@locked
        val ids = Database.open(VaultPaths.database(root, slot), key).let { db -> db.fileIds().also { db.close() } }
        slots.clear(slot)
        scrambleDatabase(slot)
        ids.forEach { File(VaultPaths.blobs(root), it).delete() }
        session.db { deleteMeta(META_DECOY_KEY) }
        key.wipe()
    }

    private fun taken(pin: String): Boolean = slots.open(pin)?.also { it.vaultKey.wipe() } != null

    // --- Protokoll ---------------------------------------------------------

    fun failures(session: VaultSession): List<Long> {
        val hiddenUntil = session.db { meta(META_LOG_CLEARED)?.toLong() } ?: 0
        return log.entries().filter { it > hiddenUntil }.reversed()
    }

    /** Leert nur die Ansicht dieses Tresors: Aus dem Köder lassen sich keine Spuren löschen. */
    fun clearFailures(session: VaultSession) =
        session.edit { setMeta(META_LOG_CLEARED, System.currentTimeMillis().toBytes()) }

    // --- Sperren -----------------------------------------------------------

    private var holding = false
    private var background = false
    private val holdExpired = Runnable { if (background) lock() }

    /** Vor einem Systemdialog (Dateiauswahl, Löschabfrage): kurz nicht sperren. */
    fun holdForSystemDialog() {
        holding = true
    }

    fun onForeground() {
        background = false
        holding = false
        main.removeCallbacks(holdExpired)
    }

    fun onBackground() {
        background = true
        if (holding) main.postDelayed(holdExpired, HOLD_MS) else lock()
    }

    /** Nur auf dem Haupt-Thread aufrufen. */
    fun lock() {
        val open = _state.value as? VaultState.Open ?: return
        open.session.close()
        _state.value = VaultState.Locked
    }

    private suspend fun show(session: VaultSession) = withContext(Dispatchers.Main) {
        // Wurde die App während der PIN-Prüfung verlassen, bleibt sie zu.
        if (background) {
            session.close()
            _state.value = VaultState.Locked
        } else _state.value = VaultState.Open(session)
    }

    // --- Hilfen ------------------------------------------------------------

    private fun initDatabase(slot: Int, key: ByteArray, reserve: List<Int>) {
        val file = VaultPaths.database(root, slot).apply { delete() }
        Database.open(file, key).apply {
            setMeta(META_RESERVE, ByteArray(reserve.size) { reserve[it].toByte() })
            setMeta(META_SEEN, System.currentTimeMillis().toBytes())
            close()
        }
        freshSize = file.length()
    }

    private var freshSize = 0L

    /** SQLCipher-Dateien sind von Zufall nicht zu unterscheiden, also genügt Zufall. */
    private fun scrambleDatabase(slot: Int) {
        val file = VaultPaths.database(root, slot)
        val size = if (freshSize > 0) freshSize else EMPTY_DB_BYTES
        file.delete()
        file.writeBytes(randomBytes(size.toInt()))
    }

    private suspend fun <T> locked(block: suspend () -> T): T =
        pinLock.withLock { withContext(Dispatchers.IO) { block() } }

    private fun Long.toBytes(): ByteArray = ByteBuffer.allocate(8).putLong(this).array()
    private fun ByteArray.toLong(): Long = ByteBuffer.wrap(this).long

    companion object {
        private const val RESERVE = 3
        private const val HOLD_MS = 120_000L
        private const val EMPTY_DB_BYTES = 40_960L
        private const val META_RESERVE = "reserve"
        private const val META_DECOY_KEY = "decoy"
        private const val META_SEEN = "seen"
        private const val META_LOG_CLEARED = "log_cleared"
    }
}
