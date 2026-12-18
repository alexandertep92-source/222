// Baut die Modell-Pakete unter web/assets/ aus den KayKit-Originalen (CC0, Kay Lousberg).
//
// Jedes Modell wird verkleinert (nur die gebrauchten Teile und Animationen, überflüssige
// Schlüsselbilder entfernt) und als JavaScript-Datei mit eingebettetem GLB (Base64)
// abgelegt. So lädt die Android-App die Modelle über gewöhnliche <script>-Tags auch von
// file:///android_asset/ – fetch() oder XHR auf .glb-Dateien gehen dort nicht.
//
// Aufruf:
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0
//   (weitere Pakete je nach Liste unten)
//   cd spiel/tools && npm install && node build-assets.mjs <Ordner mit den Klonen>
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, meshopt } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { MODELS } from './models.config.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const SRC = process.argv[2];
const OUT = path.join(here, '../web/assets');
if (!SRC) { console.error('Ordner mit den KayKit-Klonen angeben'); process.exit(1); }
fs.mkdirSync(OUT, { recursive: true });

await MeshoptEncoder.ready;
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const only = process.argv.slice(3);
const report = [];
const manifest = {}; // Figur -> Animationspaket

for (const [name, m] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  const file = path.join(SRC, m.src);
  const doc = await io.read(file);
  const root = doc.getRoot();

  // Animation samt Kanälen und Samplern entfernen (sonst bleiben die Daten im Puffer)
  const dropAnim = (a) => { for (const c of a.listChannels()) c.dispose(); for (const sm of a.listSamplers()) sm.dispose(); a.dispose(); };
  // Animationen: nur die gelisteten behalten (fehlende melden)
  if (m.clips) {
    const keep = new Set(m.clips);
    const have = new Set(root.listAnimations().map((a) => a.getName()));
    for (const c of keep) if (!have.has(c)) throw new Error(`${name}: Animation ${c} fehlt`);
    for (const a of root.listAnimations()) if (!keep.has(a.getName())) dropAnim(a);
  } else for (const a of root.listAnimations()) dropAnim(a);

  // Teile: nur die gelisteten Meshes behalten
  if (m.meshes) {
    const keep = new Set(m.meshes);
    const have = new Set(root.listNodes().filter((n) => n.getMesh()).map((n) => n.getName()));
    for (const c of keep) if (!have.has(c)) throw new Error(`${name}: Teil ${c} fehlt`);
    for (const n of root.listNodes()) if (n.getMesh() && !keep.has(n.getName())) n.dispose();
  }

  // Animationspakete: nur Knochen und Animationen; Figurenpakete: Skin bleibt, Animationen weg
  await doc.transform(resample({ tolerance: 1e-4 }), dedup(), prune({ keepLeaves: true }));
  // Meshopt: quantisiert und komprimiert Gitter und Animationen (Dekoder in js/vendor/three-addons.js)
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }));
  const glb = await io.writeBinary(doc);
  const js = `/* ${m.credit || 'KayKit von Kay Lousberg (www.kaylousberg.com), CC0'} – erzeugt von spiel/tools/build-assets.mjs */\n` +
    `(window.RUMMS_ASSETS = window.RUMMS_ASSETS || {})[${JSON.stringify(name)}] = "${Buffer.from(glb).toString('base64')}";\n`;
  if (m.anims) manifest[name] = m.anims;
  fs.writeFileSync(path.join(OUT, `${name}.js`), js);
  report.push({ name, anims: m.anims || '', glbKB: Math.round(glb.byteLength / 1024), jsKB: Math.round(js.length / 1024), clips: root.listAnimations().length, meshes: root.listMeshes().length });
}
console.table(report);
// Übersicht für js/assets.js: welche Figur welches Animationspaket braucht
if (!only.length) fs.writeFileSync(path.join(OUT, 'manifest.js'), `/* erzeugt von spiel/tools/build-assets.mjs */\nwindow.RUMMS_ASSET_ANIMS = ${JSON.stringify(manifest)};\n`);
