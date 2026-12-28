package com.quickweb.stahlfach.core

import android.content.ContentValues
import com.quickweb.stahlfach.crypto.deriveKey
import com.quickweb.stahlfach.crypto.toHex
import com.quickweb.stahlfach.crypto.wipe
import net.zetetic.database.DatabaseErrorHandler
import net.zetetic.database.sqlcipher.SQLiteDatabase
import java.io.File

enum class Kind { PHOTO, VIDEO, DOCUMENT }

data class VaultFile(
    val id: String,
    val kind: Kind,
    val name: String,
    val mime: String,
    val size: Long,
    val taken: Long,
    val durationMs: Long,
)

data class Note(val id: Long = 0, val title: String = "", val body: String = "", val updated: Long = 0)

data class Login(
    val id: Long = 0,
    val title: String = "",
    val user: String = "",
    val password: String = "",
    val url: String = "",
    val note: String = "",
)

/** Die SQLCipher-Datenbank eines Tresors. Alle Aufrufe laufen über [VaultSession.db]. */
class Database private constructor(private val sql: SQLiteDatabase) {

    fun close() = sql.close()

    // --- Dateien ---------------------------------------------------------

    fun files(vararg kinds: Kind): List<VaultFile> = sql.rawQuery(
        "SELECT id,kind,name,mime,size,taken,duration FROM files WHERE kind IN (${kinds.joinToString { it.ordinal.toString() }}) ORDER BY taken DESC, added DESC",
        emptyArray<String>(),
    ).use { c ->
        buildList {
            while (c.moveToNext()) add(
                VaultFile(
                    c.getString(0), Kind.entries[c.getInt(1)], c.getString(2), c.getString(3),
                    c.getLong(4), c.getLong(5), c.getLong(6),
                )
            )
        }
    }

    fun insertFile(file: VaultFile, sealedKey: ByteArray, thumb: ByteArray?) {
        sql.beginTransaction()
        try {
            sql.insertOrThrow("files", null, ContentValues().apply {
                put("id", file.id)
                put("kind", file.kind.ordinal)
                put("name", file.name)
                put("mime", file.mime)
                put("size", file.size)
                put("taken", file.taken)
                put("added", System.currentTimeMillis())
                put("duration", file.durationMs)
                put("sealed_key", sealedKey)
            })
            if (thumb != null) sql.insertOrThrow("thumbs", null, ContentValues().apply {
                put("id", file.id)
                put("jpeg", thumb)
            })
            sql.setTransactionSuccessful()
        } finally {
            sql.endTransaction()
        }
    }

    fun sealedKey(id: String): ByteArray? = blob("SELECT sealed_key FROM files WHERE id=?", id)

    fun thumb(id: String): ByteArray? = blob("SELECT jpeg FROM thumbs WHERE id=?", id)

    fun deleteFile(id: String) {
        sql.delete("thumbs", "id=?", arrayOf(id))
        sql.delete("files", "id=?", arrayOf(id))
    }

    fun fileIds(): List<String> = sql.rawQuery("SELECT id FROM files", emptyArray<String>()).use { c ->
        buildList { while (c.moveToNext()) add(c.getString(0)) }
    }

    // --- Notizen ---------------------------------------------------------

    fun notes(): List<Note> =
        sql.rawQuery("SELECT id,title,body,updated FROM notes ORDER BY updated DESC", emptyArray<String>()).use { c ->
            buildList { while (c.moveToNext()) add(Note(c.getLong(0), c.getString(1), c.getString(2), c.getLong(3))) }
        }

    /** Speichert und liefert die ID. */
    fun saveNote(note: Note): Long = save("notes", note.id, ContentValues().apply {
        put("title", note.title)
        put("body", note.body)
        put("updated", System.currentTimeMillis())
    })

    fun deleteNote(id: Long) = sql.delete("notes", "id=?", arrayOf(id.toString()))

    // --- Passwörter ------------------------------------------------------

    fun logins(): List<Login> = sql.rawQuery(
        "SELECT id,title,user,password,url,note FROM logins ORDER BY title COLLATE NOCASE", emptyArray<String>(),
    ).use { c ->
        buildList {
            while (c.moveToNext()) add(
                Login(c.getLong(0), c.getString(1), c.getString(2), c.getString(3), c.getString(4), c.getString(5))
            )
        }
    }

    fun saveLogin(login: Login): Long = save("logins", login.id, ContentValues().apply {
        put("title", login.title)
        put("user", login.user)
        put("password", login.password)
        put("url", login.url)
        put("note", login.note)
    })

    fun deleteLogin(id: Long) = sql.delete("logins", "id=?", arrayOf(id.toString()))

    private fun save(table: String, id: Long, values: ContentValues): Long =
        if (id == 0L) sql.insertOrThrow(table, null, values)
        else id.also { sql.update(table, values, "id=?", arrayOf(id.toString())) }

    // --- Interne Werte ---------------------------------------------------

    fun meta(key: String): ByteArray? = blob("SELECT v FROM meta WHERE k=?", key)

    fun setMeta(key: String, value: ByteArray) {
        sql.insertWithOnConflict("meta", null, ContentValues().apply {
            put("k", key)
            put("v", value)
        }, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun deleteMeta(key: String) = sql.delete("meta", "k=?", arrayOf(key))

    private fun blob(query: String, arg: String): ByteArray? =
        sql.rawQuery(query, arrayOf(arg)).use { if (it.moveToFirst()) it.getBlob(0) else null }

    companion object {
        fun open(file: File, vaultKey: ByteArray): Database {
            val raw = deriveKey(vaultKey, "stahlfach/db/v1")
            // x'…' = fertiger 256-Bit-Schlüssel, SQLCipher leitet nichts mehr ab.
            val key = "x'${raw.toHex()}'".toByteArray()
            raw.wipe()
            // Der Standard-Handler von Android LÖSCHT beschädigte Datenbanken.
            val keepOnCorruption = DatabaseErrorHandler { _, _ -> }
            val sql = SQLiteDatabase.openOrCreateDatabase(file, key, null, keepOnCorruption, null)
            try {
                // Gelöschtes auch in freien Datenbankseiten überschreiben.
                sql.rawQuery("PRAGMA secure_delete=ON", emptyArray<String>()).use { it.moveToFirst() }
                if (sql.version == 0) create(sql)
            } catch (e: Throwable) {
                sql.close()
                throw e
            }
            return Database(sql)
        }

        private fun create(sql: SQLiteDatabase) {
            sql.beginTransaction()
            try {
                listOf(
                    "CREATE TABLE files(id TEXT PRIMARY KEY, kind INTEGER NOT NULL, name TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL, taken INTEGER NOT NULL, added INTEGER NOT NULL, duration INTEGER NOT NULL, sealed_key BLOB NOT NULL)",
                    "CREATE TABLE thumbs(id TEXT PRIMARY KEY, jpeg BLOB NOT NULL)",
                    "CREATE TABLE notes(id INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, updated INTEGER NOT NULL)",
                    "CREATE TABLE logins(id INTEGER PRIMARY KEY, title TEXT NOT NULL, user TEXT NOT NULL, password TEXT NOT NULL, url TEXT NOT NULL, note TEXT NOT NULL)",
                    "CREATE TABLE meta(k TEXT PRIMARY KEY, v BLOB NOT NULL)",
                ).forEach { sql.execSQL(it) }
                sql.version = 1
                sql.setTransactionSuccessful()
            } finally {
                sql.endTransaction()
            }
        }
    }
}
