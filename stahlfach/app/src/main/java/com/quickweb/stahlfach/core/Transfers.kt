package com.quickweb.stahlfach.core

import android.content.ContentResolver
import android.content.ContentUris
import android.content.ContentValues
import android.content.Context
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Environment
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.system.ErrnoException
import android.system.OsConstants
import android.webkit.MimeTypeMap
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import java.io.ByteArrayOutputStream
import java.io.FileNotFoundException
import java.io.IOException
import java.io.InputStream

/** Ein ausgewähltes Original außerhalb des Tresors. */
data class Source(val uri: Uri, val fromGallery: Boolean)

data class Progress(val importing: Boolean, val index: Int, val count: Int, val name: String, val fraction: Float)

data class Failure(val name: String, val reason: String)

data class TransferResult(val importing: Boolean, val done: List<Source>, val doneCount: Int, val failures: List<Failure>)

/** Import und Export. Läuft in der Sitzung und endet spätestens mit ihr. */
class Transfers(private val session: VaultSession) {
    val progress = MutableStateFlow<Progress?>(null)
    val result = MutableStateFlow<TransferResult?>(null)
    private var job: Job? = null

    fun cancel() {
        job?.cancel()
    }

    fun import(context: Context, sources: List<Source>) = run(true, sources, { it }) { source, update ->
        val resolver = context.contentResolver
        val info = describe(resolver, source.uri)
        update(info.name, 0f)
        resolver.openOriginal(source.uri).use { input ->
            session.store(
                info.kind, info.name, info.mime, info.taken, info.durationMs(context, source.uri),
                makeThumb(context, source.uri, info.kind), input,
            ) { bytes -> update(info.name, if (info.size > 0) (bytes.toFloat() / info.size).coerceAtMost(1f) else 0f) }
        }
    }

    fun exportToGallery(context: Context, files: List<VaultFile>) = run(false, files, { null }) { file, update ->
        val resolver = context.contentResolver
        val video = file.kind == Kind.VIDEO
        val collection = if (video) MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        else MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
        val folder = if (video) Environment.DIRECTORY_MOVIES else Environment.DIRECTORY_PICTURES
        val uri = resolver.insert(collection, ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
            put(MediaStore.MediaColumns.MIME_TYPE, file.mime)
            put(MediaStore.MediaColumns.RELATIVE_PATH, "$folder/Stahlfach")
            put(MediaStore.MediaColumns.DATE_TAKEN, file.taken)
            put(MediaStore.MediaColumns.IS_PENDING, 1)
        }) ?: throw IOException("Galerie nimmt die Datei nicht an")
        try {
            copyOut(resolver, file, uri, update)
            resolver.update(uri, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
        } catch (e: Throwable) {
            resolver.delete(uri, null, null)
            throw e
        }
    }

    fun exportToFolder(context: Context, files: List<VaultFile>, tree: Uri) = run(false, files, { null }) { file, update ->
        val resolver = context.contentResolver
        val parent = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        val uri = DocumentsContract.createDocument(resolver, parent, file.mime, file.name)
            ?: throw IOException("Ordner nimmt die Datei nicht an")
        try {
            copyOut(resolver, file, uri, update)
        } catch (e: Throwable) {
            runCatching { DocumentsContract.deleteDocument(resolver, uri) }
            throw e
        }
    }

    private fun copyOut(resolver: ContentResolver, file: VaultFile, uri: Uri, update: (String, Float) -> Unit) {
        session.reader(file.id).use { reader ->
            (resolver.openOutputStream(uri, "w") ?: throw IOException("Ziel ist nicht beschreibbar")).use { out ->
                val input = reader.stream()
                val buffer = ByteArray(256 * 1024)
                var total = 0L
                while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    out.write(buffer, 0, n)
                    total += n
                    update(file.name, if (file.size > 0) total.toFloat() / file.size else 1f)
                }
                buffer.fill(0)
            }
        }
    }

    private fun <T> run(
        importing: Boolean, items: List<T>, source: (T) -> Source?,
        each: (T, (String, Float) -> Unit) -> Unit,
    ) {
        if (items.isEmpty() || job?.isActive == true) return
        result.value = null
        progress.value = Progress(importing, 0, items.size, "", 0f)
        job = session.scope.launch {
            val done = mutableListOf<T>()
            val failures = mutableListOf<Failure>()
            try {
                items.forEachIndexed { index, item ->
                    var name = ""
                    try {
                        each(item) { n, fraction ->
                            ensureActive() // Abbrechen und Sperren greifen auch mitten in großen Videos
                            name = n
                            progress.value = Progress(importing, index, items.size, n, fraction)
                        }
                        done += item
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: Exception) {
                        ensureActive()
                        failures += Failure(name.ifEmpty { "Datei ${index + 1}" }, explain(e))
                    }
                }
            } finally {
                progress.value = null
                if (done.isNotEmpty() || failures.isNotEmpty())
                    result.value = TransferResult(importing, done.mapNotNull(source), done.size, failures)
            }
        }
    }

    private fun explain(e: Throwable): String {
        val chain = generateSequence(e) { it.cause }
        return when {
            chain.any { it is ErrnoException && it.errno == OsConstants.ENOSPC } -> "Kein Speicherplatz mehr frei"
            chain.any { it is FileNotFoundException } -> "Original nicht gefunden"
            chain.any { it is SecurityException } -> "Kein Zugriff auf das Original"
            else -> e.message ?: "Unbekannter Fehler"
        }
    }

    // --- Originale beschreiben ---------------------------------------------

    private class Info(val kind: Kind, val name: String, val mime: String, val size: Long, val taken: Long, private val duration: Long) {
        fun durationMs(context: Context, uri: Uri): Long = when {
            kind != Kind.VIDEO -> 0
            duration > 0 -> duration
            else -> runCatching {
                MediaMetadataRetriever().use {
                    it.setDataSource(context, uri)
                    it.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLong()
                }
            }.getOrNull() ?: 0
        }
    }

    private fun describe(resolver: ContentResolver, uri: Uri): Info {
        var name: String? = null
        var size = -1L
        var taken = 0L
        var duration = 0L
        // Ohne Spaltenliste, weil jede Quelle andere Spalten kennt.
        resolver.query(uri, null, null, null, null)?.use { c ->
            fun long(column: String) = c.getColumnIndex(column).takeIf { it >= 0 && !c.isNull(it) }?.let(c::getLong) ?: 0
            if (c.moveToFirst()) {
                name = c.getColumnIndex(OpenableColumns.DISPLAY_NAME).takeIf { it >= 0 }?.let(c::getString)
                size = long(OpenableColumns.SIZE)
                taken = long(MediaStore.MediaColumns.DATE_TAKEN)
                if (taken == 0L) taken = long(MediaStore.MediaColumns.DATE_MODIFIED) * 1000
                if (taken == 0L) taken = long(DocumentsContract.Document.COLUMN_LAST_MODIFIED)
                duration = long(MediaStore.MediaColumns.DURATION)
            }
        }
        val fileName = name?.takeIf { it.isNotBlank() } ?: "Unbenannt"
        val mime = resolver.getType(uri)?.takeIf { it != "application/octet-stream" }
            ?: MimeTypeMap.getSingleton().getMimeTypeFromExtension(fileName.substringAfterLast('.', "").lowercase())
            ?: "application/octet-stream"
        val kind = when {
            mime.startsWith("image/") && mime != "image/svg+xml" -> Kind.PHOTO
            mime.startsWith("video/") -> Kind.VIDEO
            else -> Kind.DOCUMENT
        }
        return Info(kind, fileName, mime, size, if (taken > 0) taken else System.currentTimeMillis(), duration)
    }

    /** Bevorzugt das unveränderte Original samt Ortsangaben. */
    private fun ContentResolver.openOriginal(uri: Uri): InputStream {
        if (uri.authority == MediaStore.AUTHORITY) {
            runCatching { openInputStream(MediaStore.setRequireOriginal(uri)) }.getOrNull()?.let { return it }
        }
        return openInputStream(uri) ?: throw FileNotFoundException()
    }

    private fun makeThumb(context: Context, uri: Uri, kind: Kind): ByteArray? = runCatching {
        val bitmap = when (kind) {
            Kind.PHOTO -> ImageDecoder.decodeBitmap(ImageDecoder.createSource(context.contentResolver, uri)) { d, info, _ ->
                d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                val scale = THUMB.toFloat() / minOf(info.size.width, info.size.height)
                if (scale < 1) d.setTargetSize(
                    (info.size.width * scale).toInt().coerceAtLeast(1), (info.size.height * scale).toInt().coerceAtLeast(1),
                )
            }
            Kind.VIDEO -> MediaMetadataRetriever().use {
                it.setDataSource(context, uri)
                it.getScaledFrameAtTime(-1, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, THUMB * 2, THUMB * 2)
            }
            Kind.DOCUMENT -> null
        }
        bitmap?.let { b -> ByteArrayOutputStream().also { b.compress(Bitmap.CompressFormat.JPEG, 82, it) }.toByteArray() }
    }.getOrNull()

    private companion object {
        const val THUMB = 360
    }
}

// --- Galerie des Handys ------------------------------------------------------

data class GalleryItem(val uri: Uri, val video: Boolean, val durationMs: Long)

fun loadGallery(context: Context): List<GalleryItem> {
    val type = MediaStore.Files.FileColumns.MEDIA_TYPE
    val image = MediaStore.Files.FileColumns.MEDIA_TYPE_IMAGE
    val video = MediaStore.Files.FileColumns.MEDIA_TYPE_VIDEO
    return context.contentResolver.query(
        MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL),
        arrayOf(MediaStore.MediaColumns._ID, type, MediaStore.MediaColumns.DURATION),
        "$type IN ($image,$video)", null, "${MediaStore.MediaColumns.DATE_ADDED} DESC",
    )?.use { c ->
        buildList {
            while (c.moveToNext()) {
                val isVideo = c.getInt(1) == video
                val collection = if (isVideo) MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
                else MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL)
                add(GalleryItem(ContentUris.withAppendedId(collection, c.getLong(0)), isVideo, c.getLong(2)))
            }
        }
    }.orEmpty()
}
