package com.quickweb.stahlfach.ui

import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Handler
import android.os.HandlerThread
import android.os.ParcelFileDescriptor
import android.os.ProxyFileDescriptorCallback
import android.os.storage.StorageManager
import android.system.ErrnoException
import android.system.OsConstants
import android.view.SurfaceView
import androidx.annotation.OptIn
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculatePan
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.IntSize
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.BaseDataSource
import androidx.media3.datasource.DataSpec
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.ui.PlayerView
import com.quickweb.stahlfach.R
import com.quickweb.stahlfach.core.Kind
import com.quickweb.stahlfach.core.VaultFile
import com.quickweb.stahlfach.core.VaultSession
import com.quickweb.stahlfach.crypto.SealedFile
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import java.io.IOException
import java.nio.ByteBuffer

@Composable
fun MediaViewer(nav: Nav, screen: Screen.Media) {
    val loaded by nav.session.load<List<VaultFile>?>(null) { db { files(*screen.kinds.toTypedArray()) } }
    val items = loaded ?: return
    if (items.isEmpty()) {
        LaunchedEffect(Unit) { nav.back() }
        return
    }
    val pager = rememberPagerState(items.indexOfFirst { it.id == screen.start }.coerceAtLeast(0)) { items.size }
    var bars by remember { mutableStateOf(true) }
    val current = items[pager.currentPage.coerceIn(items.indices)]
    Box(Modifier.fillMaxSize().background(Color.Black)) {
        HorizontalPager(pager, key = { items.getOrNull(it)?.id ?: it }) { page ->
            val file = items.getOrNull(page) ?: return@HorizontalPager
            if (file.kind == Kind.PHOTO) Photo(nav.session, file) { bars = !bars }
            else Playback(nav.session, file, active = pager.settledPage == page)
        }
        if (bars) Bar(current.name, nav::back, Color(0x99000000)) { FileActions(nav, listOf(current)) {} }
    }
}

@Composable
private fun Photo(session: VaultSession, file: VaultFile, onTap: () -> Unit) {
    val image by produceState<Result<Bitmap>?>(null, file.id) {
        value = withContext(Dispatchers.IO) { runCatching { decode(session, file.id) } }
    }
    var scale by remember { mutableFloatStateOf(1f) }
    var offset by remember { mutableStateOf(Offset.Zero) }
    fun move(to: Offset, size: IntSize) {
        val x = size.width * (scale - 1) / 2
        val y = size.height * (scale - 1) / 2
        offset = Offset(to.x.coerceIn(-x, x), to.y.coerceIn(-y, y))
    }
    Box(
        Modifier.fillMaxSize().clipToBounds()
            .pointerInput(Unit) { detectTapGestures(onDoubleTap = { scale = if (scale > 1f) 1f else 2.5f; offset = Offset.Zero }) { onTap() } }
            .pointerInput(Unit) {
                awaitEachGesture {
                    awaitFirstDown(requireUnconsumed = false)
                    do {
                        val event = awaitPointerEvent()
                        // Ohne Zoom gehört das Wischen dem Blättern.
                        if (scale > 1f || event.changes.count { it.pressed } > 1) {
                            scale = (scale * event.calculateZoom()).coerceIn(1f, 8f)
                            move(offset + event.calculatePan(), size)
                            event.changes.forEach { if (it.positionChanged()) it.consume() }
                        }
                    } while (event.changes.any { it.pressed })
                }
            },
        contentAlignment = Alignment.Center,
    ) {
        val result = image
        when {
            result == null -> CircularProgressIndicator()
            result.isFailure -> Text("Dieses Bild lässt sich hier nicht anzeigen. Du kannst es exportieren.", Modifier.padding(32.dp))
            else -> Image(
                result.getOrThrow().asImageBitmap(), file.name,
                Modifier.fillMaxSize().graphicsLayer {
                    scaleX = scale; scaleY = scale; translationX = offset.x; translationY = offset.y
                },
            )
        }
    }
}

private fun decode(session: VaultSession, id: String): Bitmap {
    val source = ImageDecoder.createSource(ByteBuffer.wrap(session.bytes(id)))
    return ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
        val longest = maxOf(info.size.width, info.size.height)
        if (longest > 4096) decoder.setTargetSize(
            (info.size.width * 4096L / longest).toInt().coerceAtLeast(1), (info.size.height * 4096L / longest).toInt().coerceAtLeast(1),
        )
    }
}

/** Speist den Player direkt aus der verschlüsselten Datei; entschlüsselt wird nur im Arbeitsspeicher. */
@OptIn(UnstableApi::class)
private class VaultDataSource(private val session: VaultSession, private val id: String) : BaseDataSource(false) {
    private var reader: SealedFile.Reader? = null
    private var position = 0L
    private var remaining = 0L

    override fun open(dataSpec: DataSpec): Long {
        transferInitializing(dataSpec)
        val r = try {
            session.reader(id)
        } catch (e: IllegalStateException) { // gesperrt
            throw IOException(e)
        }
        reader = r
        position = dataSpec.position
        val rest = (r.size - position).coerceAtLeast(0)
        remaining = if (dataSpec.length == C.LENGTH_UNSET.toLong()) rest else minOf(dataSpec.length, rest)
        transferStarted(dataSpec)
        return remaining
    }

    override fun read(buffer: ByteArray, offset: Int, length: Int): Int {
        if (length == 0) return 0
        if (remaining == 0L) return C.RESULT_END_OF_INPUT
        val n = reader!!.read(position, buffer, offset, minOf(length.toLong(), remaining).toInt())
        if (n < 0) return C.RESULT_END_OF_INPUT
        position += n
        remaining -= n
        bytesTransferred(n)
        return n
    }

    override fun getUri(): Uri = Uri.parse("vault:$id")

    override fun close() {
        if (reader == null) return
        reader?.close()
        reader = null
        transferEnded()
    }
}

@OptIn(UnstableApi::class)
@Composable
private fun Playback(session: VaultSession, file: VaultFile, active: Boolean) {
    if (!active) {
        val still by produceState<Bitmap?>(null, file.id) {
            value = withContext(Dispatchers.IO) { runCatching { session.thumbnail(file.id) }.getOrNull() }
        }
        still?.let { Image(it.asImageBitmap(), null, Modifier.fillMaxSize()) }
        return
    }
    val context = LocalContext.current
    var failed by remember { mutableStateOf(false) }
    val player = remember(file.id) {
        ExoPlayer.Builder(context).build().apply {
            setMediaSource(ProgressiveMediaSource.Factory { VaultDataSource(session, file.id) }.createMediaSource(MediaItem.fromUri("vault:${file.id}")))
            addListener(object : Player.Listener {
                override fun onPlayerError(error: PlaybackException) { failed = true }
            })
            prepare()
            playWhenReady = true
        }
    }
    DisposableEffect(player) { onDispose { player.release() } }
    if (failed) Box(Modifier.fillMaxSize(), Alignment.Center) {
        Text("Das lässt sich hier nicht abspielen. Du kannst es exportieren.", Modifier.padding(32.dp))
    } else AndroidView({
        PlayerView(it).apply {
            // Die Videofläche ist ein eigenes Fenster und braucht den Screenshot-Schutz selbst.
            (videoSurfaceView as? SurfaceView)?.setSecure(true)
            setShowNextButton(false)
            setShowPreviousButton(false)
            this.player = player
        }
    }, Modifier.fillMaxSize().navigationBarsPadding(), onRelease = { it.player = null })
}

// --- Dokumente ---------------------------------------------------------------

@Composable
fun DocumentViewer(nav: Nav, file: VaultFile) = Scaffold(
    topBar = { Bar(file.name, nav::back) { FileActions(nav, listOf(file)) {} } },
    containerColor = Enamel,
) { padding ->
    // Nach dem Löschen aus dieser Ansicht heraus zurück zur Liste.
    val exists by nav.session.load(true) { db { sealedKey(file.id) != null } }
    if (!exists) {
        LaunchedEffect(Unit) { nav.back() }
        return@Scaffold
    }
    Box(Modifier.padding(padding).fillMaxSize(), Alignment.Center) {
        when {
            file.mime == "application/pdf" -> PdfPages(nav.session, file)
            file.mime.startsWith("audio/") -> Playback(nav.session, file, active = true)
            file.isText() -> TextContent(nav.session, file)
            else -> EmptyState(
                R.drawable.i_description, "Keine Vorschau",
                "${formatSize(file.size)}, sicher verschlüsselt. Zum Öffnen in einer anderen App exportierst du die Datei oben in einen Ordner.",
            )
        }
    }
}

private fun VaultFile.isText() = mime.startsWith("text/") ||
    mime in setOf("application/json", "application/xml", "application/javascript") ||
    name.substringAfterLast('.', "").lowercase() in setOf("txt", "md", "csv", "log", "ini", "yml", "yaml", "json", "xml")

private const val TEXT_LIMIT = 512 * 1024

@Composable
private fun TextContent(session: VaultSession, file: VaultFile) {
    val text by produceState<String?>(null, file.id) {
        value = withContext(Dispatchers.IO) {
            runCatching { String(session.bytes(file.id, TEXT_LIMIT)) }.getOrElse { "Die Datei ist nicht lesbar: ${it.message}" }
        }
    }
    val content = text ?: return CircularProgressIndicator()
    SelectionContainer {
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
            if (file.size > TEXT_LIMIT) Text("Nur der Anfang wird angezeigt.", color = Brass)
            Text(content, fontFamily = FontFamily.Monospace)
        }
    }
}

/** PDF über einen Datei-Zugang, der jeden Lesezugriff im Arbeitsspeicher entschlüsselt. */
private class Pdf(context: android.content.Context, session: VaultSession, id: String) {
    private val thread = HandlerThread("pdf").apply { start() }
    private val reader = session.reader(id)
    private val mutex = Mutex()
    private var open = true
    private val renderer: PdfRenderer

    init {
        val callback = object : ProxyFileDescriptorCallback() {
            override fun onGetSize() = reader.size
            override fun onRead(offset: Long, size: Int, data: ByteArray): Int = try {
                reader.read(offset, data, 0, size).coerceAtLeast(0)
            } catch (_: IOException) {
                throw ErrnoException("read", OsConstants.EIO)
            }

            override fun onRelease() {
                reader.close()
                thread.quitSafely()
            }
        }
        val fd = context.getSystemService(StorageManager::class.java)
            .openProxyFileDescriptor(ParcelFileDescriptor.MODE_READ_ONLY, callback, Handler(thread.looper))
        renderer = try {
            PdfRenderer(fd)
        } catch (e: Exception) {
            fd.close()
            throw e
        }
    }

    val pages = renderer.pageCount

    suspend fun page(index: Int, width: Int): Bitmap? = mutex.withLock {
        if (!open) return null
        renderer.openPage(index).use { page ->
            Bitmap.createBitmap(width, (width.toLong() * page.height / page.width).toInt().coerceIn(1, width * 4), Bitmap.Config.ARGB_8888).also {
                it.eraseColor(android.graphics.Color.WHITE)
                page.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
            }
        }
    }

    suspend fun close() = mutex.withLock {
        if (open) {
            open = false
            renderer.close()
        }
    }
}

@Composable
private fun PdfPages(session: VaultSession, file: VaultFile) {
    val context = LocalContext.current
    val opened by produceState<Result<Pdf>?>(null, file.id) {
        val result = withContext(Dispatchers.IO) { runCatching { Pdf(context, session, file.id) } }
        value = result
        // Eine Seite, die gerade gezeichnet wird, erst fertig werden lassen.
        awaitDispose { result.getOrNull()?.let { CoroutineScope(Dispatchers.IO).launch { it.close() } } }
    }
    val pdf = (opened ?: return CircularProgressIndicator()).getOrElse {
        return EmptyState(R.drawable.i_picture_as_pdf, "PDF nicht lesbar", "Vielleicht ist es mit einem Passwort geschützt. Du kannst es exportieren.")
    }
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        items(pdf.pages) { index ->
            val bitmap by produceState<Bitmap?>(null, index) {
                value = withContext(Dispatchers.IO) { runCatching { pdf.page(index, 1600) }.getOrNull() }
            }
            val b = bitmap
            if (b == null) Box(Modifier.fillMaxWidth().aspectRatio(0.707f).background(Door))
            else Image(b.asImageBitmap(), "Seite ${index + 1}", Modifier.fillMaxWidth().aspectRatio(b.width.toFloat() / b.height))
        }
    }
}
