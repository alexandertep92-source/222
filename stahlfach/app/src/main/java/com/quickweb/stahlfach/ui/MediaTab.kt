package com.quickweb.stahlfach.ui

import android.graphics.Bitmap
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.quickweb.stahlfach.R
import com.quickweb.stahlfach.core.Kind
import com.quickweb.stahlfach.core.VaultFile
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private enum class Filter(val label: String, val kinds: List<Kind>) {
    ALL("Alle", listOf(Kind.PHOTO, Kind.VIDEO)),
    PHOTOS("Fotos", listOf(Kind.PHOTO)),
    VIDEOS("Videos", listOf(Kind.VIDEO)),
}

@Composable
fun MediaTab(nav: Nav) {
    var filter by remember { mutableStateOf(Filter.ALL) }
    var selected by remember { mutableStateOf(emptySet<String>()) }
    val loaded by nav.session.load<List<VaultFile>?>(null, filter) { db { files(*filter.kinds.toTypedArray()) } }
    val items = loaded ?: return
    BackHandler(selected.isNotEmpty()) { selected = emptySet() }
    Scaffold(
        topBar = {
            if (selected.isEmpty()) MainBar(nav, "Medien")
            else SelectionBar(nav, items.filter { it.id in selected }, items, { selected = it })
        },
        floatingActionButton = { if (selected.isEmpty()) AddButton("Aus Galerie") { nav.open(Screen.Gallery) } },
        containerColor = Enamel,
    ) { padding ->
        Column(Modifier.padding(top = padding.calculateTopPadding())) {
            Row(Modifier.padding(horizontal = 16.dp), Arrangement.spacedBy(8.dp)) {
                Filter.entries.forEach { FilterChip(filter == it, { filter = it; selected = emptySet() }, { Text(it.label) }) }
            }
            if (items.isEmpty()) EmptyState(
                R.drawable.i_photo_library, "Noch nichts drin",
                "Hol Fotos und Videos aus der Galerie. Danach kannst du die Originale löschen lassen.",
            ) else LazyVerticalGrid(
                GridCells.Adaptive(108.dp), Modifier.fillMaxSize(),
                contentPadding = PaddingValues(3.dp, 6.dp, 3.dp, 96.dp),
                horizontalArrangement = Arrangement.spacedBy(3.dp), verticalArrangement = Arrangement.spacedBy(3.dp),
            ) {
                items(items, { it.id }) { file ->
                    Tile(
                        key = file.id, video = file.kind == Kind.VIDEO, durationMs = file.durationMs,
                        description = file.name, selecting = selected.isNotEmpty(), selected = file.id in selected,
                        thumbnail = { nav.session.thumbnail(file.id) },
                        onLongClick = { selected = selected.toggle(file.id) },
                    ) {
                        if (selected.isNotEmpty()) selected = selected.toggle(file.id)
                        else nav.open(Screen.Media(file.id, filter.kinds))
                    }
                }
            }
        }
    }
}

fun <T> Set<T>.toggle(item: T) = if (item in this) this - item else this + item

@Composable
fun MainBar(nav: Nav, title: String) = Bar(title) {
    GlyphButton(R.drawable.i_lock, "Jetzt sperren") { nav.vault.lock() }
    GlyphButton(R.drawable.i_settings, "Einstellungen") { nav.open(Screen.Settings) }
}

@Composable
fun AddButton(label: String, onClick: () -> Unit) = ExtendedFloatingActionButton(
    onClick, containerColor = Brass, contentColor = MaterialTheme.colorScheme.onPrimary, shape = RoundedCornerShape(10.dp),
) {
    Glyph(R.drawable.i_add)
    Text(label, Modifier.padding(start = 8.dp))
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun Tile(
    key: Any, video: Boolean, durationMs: Long, description: String, selecting: Boolean, selected: Boolean,
    thumbnail: () -> Bitmap?, onLongClick: () -> Unit, onClick: () -> Unit,
) {
    val bitmap by produceState<Bitmap?>(null, key) {
        value = withContext(Dispatchers.IO) { runCatching(thumbnail).getOrNull() }
    }
    Box(
        Modifier.aspectRatio(1f).background(Door).semantics { contentDescription = description; this.selected = selected }
            .combinedClickable(onLongClick = onLongClick, onClick = onClick),
        contentAlignment = Alignment.Center,
    ) {
        val b = bitmap
        if (b != null) Image(b.asImageBitmap(), null, Modifier.fillMaxSize().padding(if (selected) 10.dp else 0.dp), contentScale = ContentScale.Crop)
        else Glyph(if (video) R.drawable.i_play_circle else R.drawable.i_photo_library, null, tint = Seam)
        if (video) Row(
            Modifier.align(Alignment.BottomEnd).padding(5.dp).background(Color(0xB3000000), RoundedCornerShape(4.dp)).padding(horizontal = 5.dp, vertical = 1.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Glyph(R.drawable.i_play_arrow, null, Modifier.size(14.dp), Color.White)
            Text(formatDuration(durationMs), color = Color.White, style = MaterialTheme.typography.labelSmall)
        }
        if (selecting) Box(Modifier.align(Alignment.TopStart).padding(5.dp).clip(CircleShape).background(if (selected) Brass else Color(0x99000000))) {
            if (selected) Glyph(R.drawable.i_check, null, Modifier.size(22.dp).padding(2.dp), MaterialTheme.colorScheme.onPrimary)
            else Glyph(R.drawable.i_circle, null, Modifier.size(22.dp), Color.White)
        }
    }
}

@Composable
fun SelectionBar(nav: Nav, chosen: List<VaultFile>, all: List<VaultFile>, onSelect: (Set<String>) -> Unit) = Bar("${chosen.size} ausgewählt", { onSelect(emptySet()) }, DoorRaised) {
    GlyphButton(R.drawable.i_select_all, "Alle auswählen") { onSelect(all.map { it.id }.toSet()) }
    FileActions(nav, chosen) { onSelect(emptySet()) }
}

/** Exportieren und Löschen, für Auswahl und Einzelansicht gleich. */
@Composable
fun FileActions(nav: Nav, files: List<VaultFile>, onDone: () -> Unit) {
    val context = LocalContext.current
    var menu by remember { mutableStateOf(false) }
    var confirm by remember { mutableStateOf(false) }
    var pending by remember { mutableStateOf(emptyList<VaultFile>()) }
    val pickFolder = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocumentTree()) { tree ->
        if (tree != null) nav.session.transfers.exportToFolder(context.applicationContext, pending, tree)
    }
    Box {
        GlyphButton(R.drawable.i_download, "Exportieren") { menu = true }
        DropdownMenu(menu, { menu = false }, containerColor = DoorRaised) {
            if (files.none { it.kind == Kind.DOCUMENT }) DropdownMenuItem({ Text("In die Galerie") }, {
                menu = false
                nav.session.transfers.exportToGallery(context.applicationContext, files)
                onDone()
            }, leadingIcon = { Glyph(R.drawable.i_photo_library) })
            DropdownMenuItem({ Text("In einen Ordner") }, {
                menu = false
                pending = files
                nav.vault.holdForSystemDialog()
                pickFolder.launch(null)
            }, leadingIcon = { Glyph(R.drawable.i_folder) })
        }
    }
    GlyphButton(R.drawable.i_delete, "Löschen") { confirm = true }
    if (confirm) Confirm(
        "${files(files.size)} endgültig löschen?", "Es gibt keinen Papierkorb. Der Schlüssel der Datei wird vernichtet, danach kann sie niemand wiederherstellen.",
        "Löschen", { confirm = false },
    ) {
        val ids = files.map { it.id }
        nav.session.scope.launch { nav.session.delete(ids) }
        onDone()
    }
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun FilesTab(nav: Nav) {
    var selected by remember { mutableStateOf(emptySet<String>()) }
    val loaded by nav.session.load<List<VaultFile>?>(null) { db { files(Kind.DOCUMENT) } }
    val addFiles = rememberFilePicker(nav)
    val items = loaded ?: return
    BackHandler(selected.isNotEmpty()) { selected = emptySet() }
    Scaffold(
        topBar = {
            if (selected.isEmpty()) MainBar(nav, "Dateien")
            else SelectionBar(nav, items.filter { it.id in selected }, items, { selected = it })
        },
        floatingActionButton = { if (selected.isEmpty()) AddButton("Datei hinzufügen", addFiles) },
        containerColor = Enamel,
    ) { padding ->
        if (items.isEmpty()) EmptyState(
            R.drawable.i_description, "Keine Dateien",
            "PDFs, Textdateien und Musik öffnest du direkt hier. Alles andere wird sicher verwahrt und lässt sich exportieren.",
        ) else LazyColumn(Modifier.padding(top = padding.calculateTopPadding()).fillMaxSize(), contentPadding = PaddingValues(bottom = 96.dp)) {
            items(items, { it.id }) { file ->
                Row(
                    Modifier.fillMaxWidth().background(if (file.id in selected) DoorRaised else Enamel)
                        .semantics { this.selected = file.id in selected }
                        .combinedClickable(onLongClick = { selected = selected.toggle(file.id) }) {
                            if (selected.isNotEmpty()) selected = selected.toggle(file.id) else nav.open(Screen.Document(file))
                        }.padding(horizontal = 16.dp, vertical = 12.dp),
                    Arrangement.spacedBy(16.dp), Alignment.CenterVertically,
                ) {
                    if (file.id in selected) Glyph(R.drawable.i_check_circle, null, tint = Brass)
                    else Glyph(file.glyph(), null, tint = Muted)
                    Column {
                        Text(file.name, maxLines = 1, overflow = TextOverflow.MiddleEllipsis, style = MaterialTheme.typography.titleMedium)
                        Text("${formatSize(file.size)}, ${formatTime(file.taken)}", color = Muted, style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

private fun VaultFile.glyph() = when {
    mime == "application/pdf" -> R.drawable.i_picture_as_pdf
    mime.startsWith("audio/") -> R.drawable.i_music_note
    else -> R.drawable.i_description
}
