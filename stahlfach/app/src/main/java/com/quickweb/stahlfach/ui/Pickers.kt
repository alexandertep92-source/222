package com.quickweb.stahlfach.ui

import android.Manifest.permission.ACCESS_MEDIA_LOCATION
import android.Manifest.permission.READ_EXTERNAL_STORAGE
import android.Manifest.permission.READ_MEDIA_IMAGES
import android.Manifest.permission.READ_MEDIA_VIDEO
import android.Manifest.permission.READ_MEDIA_VISUAL_USER_SELECTED
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.provider.Settings
import android.util.Size
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.IntentSenderRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.material3.Button
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.quickweb.stahlfach.R
import com.quickweb.stahlfach.core.GalleryItem
import com.quickweb.stahlfach.core.Source
import com.quickweb.stahlfach.core.Vault
import com.quickweb.stahlfach.core.loadGallery
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private val mediaPermissions = when {
    Build.VERSION.SDK_INT >= 34 -> arrayOf(READ_MEDIA_IMAGES, READ_MEDIA_VIDEO, READ_MEDIA_VISUAL_USER_SELECTED, ACCESS_MEDIA_LOCATION)
    Build.VERSION.SDK_INT >= 33 -> arrayOf(READ_MEDIA_IMAGES, READ_MEDIA_VIDEO, ACCESS_MEDIA_LOCATION)
    else -> arrayOf(READ_EXTERNAL_STORAGE, ACCESS_MEDIA_LOCATION)
}

private fun Context.has(permission: String) = checkSelfPermission(permission) == PERMISSION_GRANTED

private fun Context.hasFullGallery() =
    if (Build.VERSION.SDK_INT >= 33) has(READ_MEDIA_IMAGES) && has(READ_MEDIA_VIDEO) else has(READ_EXTERNAL_STORAGE)

private fun Context.hasSomeGallery() = hasFullGallery() || Build.VERSION.SDK_INT >= 33 &&
    (has(READ_MEDIA_IMAGES) || has(READ_MEDIA_VIDEO) || Build.VERSION.SDK_INT >= 34 && has(READ_MEDIA_VISUAL_USER_SELECTED))

/** Eigene Galerie-Auswahl, weil nur so die Originale danach löschbar sind. */
@Composable
fun GalleryPicker(nav: Nav) {
    val context = LocalContext.current
    var asked by remember { mutableIntStateOf(0) }
    var selected by remember { mutableStateOf(emptySet<GalleryItem>()) }
    val permission = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) {
        nav.vault.onForeground()
        asked++
    }
    val ask = {
        nav.vault.holdForSystemDialog()
        permission.launch(mediaPermissions)
    }
    val allowed = remember(asked) { context.hasSomeGallery() }
    val full = remember(asked) { context.hasFullGallery() }
    val items by produceState<List<GalleryItem>?>(null, asked) {
        value = if (allowed) withContext(Dispatchers.IO) { loadGallery(context) } else emptyList()
    }

    Scaffold(
        topBar = {
            Bar(if (selected.isEmpty()) "Aus der Galerie" else "${selected.size} ausgewählt", nav::back) {
                val all = items.orEmpty()
                if (all.isNotEmpty()) GlyphButton(R.drawable.i_select_all, "Alle auswählen") {
                    selected = if (selected.size == all.size) emptySet() else all.toSet()
                }
            }
        },
        bottomBar = {
            if (selected.isNotEmpty()) Button({
                val sources = items.orEmpty().filter { it in selected }.map { Source(it.uri, true) }
                nav.session.transfers.import(context.applicationContext, sources)
                nav.back()
            }, Modifier.navigationBarsPadding().fillMaxWidth().padding(16.dp)) { Text("${files(selected.size)} einschließen") }
        },
        containerColor = Enamel,
    ) { padding ->
        Column(Modifier.padding(padding).fillMaxSize()) {
            val all = items ?: return@Column
            if (!allowed) Column(
                Modifier.fillMaxSize().padding(32.dp), Arrangement.spacedBy(16.dp, Alignment.CenterVertically), Alignment.CenterHorizontally,
            ) {
                Text("Damit du Fotos und Videos auswählen und die Originale danach löschen kannst, braucht die App Zugriff auf deine Galerie.")
                Button(ask) { Text("Zugriff erlauben") }
                if (asked > 0) TextButton({
                    context.startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", context.packageName, null)))
                }) { Text("App-Einstellungen öffnen") }
            } else {
                if (!full) Row(Modifier.fillMaxWidth().padding(start = 16.dp, end = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Du siehst nur die freigegebenen Bilder.", Modifier.weight(1f), Muted)
                    TextButton(ask) { Text("Ändern") }
                }
                if (all.isEmpty()) EmptyState(R.drawable.i_photo_library, "Keine Bilder gefunden", "In der Galerie ist nichts, was die App sehen darf.")
                else LazyVerticalGrid(
                    GridCells.Adaptive(108.dp), Modifier.fillMaxSize(), contentPadding = PaddingValues(3.dp),
                    horizontalArrangement = Arrangement.spacedBy(3.dp), verticalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    items(all, { it.uri.toString() }) { item ->
                        val toggle = { selected = selected.toggle(item) }
                        Tile(
                            key = item.uri, video = item.video, durationMs = item.durationMs,
                            description = if (item.video) "Video" else "Foto", selecting = true, selected = item in selected,
                            thumbnail = { context.contentResolver.loadThumbnail(item.uri, Size(320, 320), null) },
                            onLongClick = toggle, onClick = toggle,
                        )
                    }
                }
            }
        }
    }
}

/** Dateiauswahl des Systems. Während sie offen ist, bleibt der Tresor höchstens zwei Minuten offen. */
@Composable
fun rememberFilePicker(nav: Nav): () -> Unit {
    val context = LocalContext.current
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        nav.session.transfers.import(context.applicationContext, uris.map { Source(it, false) })
    }
    return {
        nav.vault.holdForSystemDialog()
        launcher.launch(arrayOf("*/*"))
    }
}

/** Löscht Originale nach dem Import; für Galeriebilder fragt Android selbst noch einmal nach. */
@Composable
fun rememberOriginalsDeleter(vault: Vault): (List<Source>) -> Unit {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    fun say(text: String) = Toast.makeText(context, text, Toast.LENGTH_LONG).show()
    // Android nimmt je Abfrage nur eine begrenzte Zahl an, darum in Paketen.
    val queue = remember { ArrayDeque<List<Uri>>() }
    lateinit var next: () -> Unit
    val request = rememberLauncherForActivityResult(ActivityResultContracts.StartIntentSenderForResult()) {
        vault.onForeground()
        when {
            it.resultCode != Activity.RESULT_OK -> { queue.clear(); say("Originale wurden nicht gelöscht") }
            queue.isEmpty() -> say("Originale gelöscht")
            else -> next()
        }
    }
    next = {
        if (Build.VERSION.SDK_INT >= 30) {
            vault.holdForSystemDialog()
            val intent = MediaStore.createDeleteRequest(context.contentResolver, queue.removeFirst())
            request.launch(IntentSenderRequest.Builder(intent.intentSender).build())
        }
    }
    return { sources ->
        val (gallery, documents) = sources.partition { it.fromGallery }
        if (documents.isNotEmpty()) scope.launch {
            val left = withContext(Dispatchers.IO) {
                documents.count { runCatching { DocumentsContract.deleteDocument(context.contentResolver, it.uri) }.getOrDefault(false).not() }
            }
            say(if (left == 0) "Originale gelöscht" else "${files(left)} konnten nicht gelöscht werden. Bitte im Dateimanager löschen.")
        }
        if (gallery.isNotEmpty()) {
            if (Build.VERSION.SDK_INT >= 30) {
                queue.clear()
                queue.addAll(gallery.map { it.uri }.chunked(1000))
                next()
            } else say("Unter Android 10 musst du die Originale selbst in der Galerie löschen.")
        }
    }
}
