// Baut die Modell-Pakete unter web/assets/ aus den KayKit-Originalen (CC0, Kay Lousberg).
//
// Jedes Modell wird verkleinert (nur die gebrauchten Teile und Animationen, überflüssige
// Schlüsselbilder entfernt, siehe anim-packen.mjs) und als JavaScript-Datei mit eingebettetem GLB (Base64)
// abgelegt. So lädt die Android-App die Modelle über gewöhnliche <script>-Tags auch von
// file:///android_asset/ – fetch() oder XHR auf .glb-Dateien gehen dort nicht.
//
// Aufruf:
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
//   git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0
//   (weitere Pakete je nach Liste unten)
//   cd spiel/tools && npm install && node build-assets.mjs <Ordner mit den Klonen> [Paketnamen …]
//
// Requisiten-Pakete (Eintrag mit `props`) fassen mehrere statische Modelle in einem GLB zusammen:
// Jedes Modell wird ein Knoten mit seinem Schlüssel als Namen, die Farben der Palettentextur
// werden als Vertex-Farben eingebacken (die Textur fällt weg, alle Teile teilen ein Material).
import { NodeIO, Document } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup, resample, meshopt, mergeDocuments, unpartition, weld } from '@gltf-transform/functions';
import { MeshoptEncoder, MeshoptDecoder } from 'meshoptimizer';
import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { MODELS } from './models.config.mjs';
import { animPacken } from './anim-packen.mjs';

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

// Animation samt Kanälen und Samplern entfernen (sonst bleiben die Daten im Puffer)
const dropAnim = (a) => { for (const c of a.listChannels()) c.dispose(); for (const sm of a.listSamplers()) sm.dispose(); a.dispose(); };

// ---------- Requisiten: Palettenfarben als Vertex-Farben ----------
// Kleiner PNG-Dekoder (8 Bit je Kanal, ohne Zeilensprung) – reicht für die KayKit-Paletten.
function decodePng(buf) {
  buf = Buffer.from(buf);
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('kein PNG');
  let w = 0, h = 0, type = 0, depth = 0, inter = 0;
  const idat = [];
  for (let o = 8; o < buf.length;) {
    const len = buf.readUInt32BE(o), tag = buf.toString('latin1', o + 4, o + 8), d = buf.subarray(o + 8, o + 8 + len);
    if (tag === 'IHDR') { w = d.readUInt32BE(0); h = d.readUInt32BE(4); depth = d[8]; type = d[9]; inter = d[12]; }
    else if (tag === 'IDAT') idat.push(d);
    else if (tag === 'IEND') break;
    o += 12 + len;
  }
  const ch = { 0: 1, 2: 3, 4: 2, 6: 4 }[type];
  if (depth !== 8 || !ch || inter) throw new Error(`PNG-Format nicht unterstützt (Typ ${type}, ${depth} Bit)`);
  const raw = zlib.inflateSync(Buffer.concat(idat)), stride = w * ch, px = new Uint8Array(w * h * 4);
  let prev = new Uint8Array(stride), cur = new Uint8Array(stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const a = i >= ch ? cur[i - ch] : 0, b = prev[i], c = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      cur[i] = v & 255;
    }
    for (let x = 0; x < w; x++) {
      const s = x * ch, t = (y * w + x) * 4;
      if (ch >= 3) { px[t] = cur[s]; px[t + 1] = cur[s + 1]; px[t + 2] = cur[s + 2]; } else px[t] = px[t + 1] = px[t + 2] = cur[s];
      px[t + 3] = ch === 4 ? cur[s + 3] : ch === 2 ? cur[s + 1] : 255;
    }
    [prev, cur] = [cur, prev];
  }
  return { w, h, px };
}
const srgbToLinear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
// Ersetzt Texturkoordinaten + Palettentextur durch COLOR_0 (linear, wie glTF es verlangt).
function bakeColors(doc) {
  const cache = new Map();
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const mat = prim.getMaterial(), tex = mat && mat.getBaseColorTexture(), uv = prim.getAttribute('TEXCOORD_0');
      const pos = prim.getAttribute('POSITION'), n = pos.getCount(), out = new Float32Array(n * 3);
      const f = mat ? mat.getBaseColorFactor() : [1, 1, 1, 1];
      let img = null;
      if (tex && uv) {
        if (!cache.has(tex)) cache.set(tex, decodePng(tex.getImage()));
        img = cache.get(tex);
      }
      const t = [0, 0];
      for (let i = 0; i < n; i++) {
        let r = 1, g = 1, b = 1;
        if (img) {
          uv.getElement(i, t);
          const u = ((t[0] % 1) + 1) % 1, v = ((t[1] % 1) + 1) % 1;
          const x = Math.min(img.w - 1, Math.floor(u * img.w)), y = Math.min(img.h - 1, Math.floor(v * img.h)), k = (y * img.w + x) * 4;
          r = srgbToLinear(img.px[k] / 255); g = srgbToLinear(img.px[k + 1] / 255); b = srgbToLinear(img.px[k + 2] / 255);
        }
        out[i * 3] = r * f[0]; out[i * 3 + 1] = g * f[1]; out[i * 3 + 2] = b * f[2];
      }
      prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(out).setBuffer(doc.getRoot().listBuffers()[0]));
      for (const sem of prim.listSemantics()) if (sem !== 'POSITION' && sem !== 'NORMAL' && sem !== 'COLOR_0') prim.setAttribute(sem, null);
    }
  }
}
// Mehrere Modelle in ein Dokument: je Modell ein Knoten (Name = Schlüssel), darunter die Teile
// mit eingebackener Lage (flach, damit die Quantisierung keine Knoten-Hierarchie verschiebt).
async function propsDocument(props) {
  const doc = new Document();
  doc.createBuffer();
  const scene = doc.createScene('props');
  doc.getRoot().setDefaultScene(scene);
  const mat = doc.createMaterial('props').setRoughnessFactor(1).setMetallicFactor(0);
  for (const [key, src] of Object.entries(props)) {
    const sdoc = await io.read(path.join(SRC, src));
    for (const a of sdoc.getRoot().listAnimations()) dropAnim(a);
    bakeColors(sdoc);
    const map = mergeDocuments(doc, sdoc);
    const sscene = map.get(sdoc.getRoot().listScenes()[0]);
    const holder = doc.createNode(key);
    const parts = [];
    sscene.traverse((n) => { if (n.getMesh()) parts.push([n, n.getWorldMatrix()]); });
    // Teilnamen mit dem Schlüssel davor: eindeutig, auch wenn ein Teil wie ein Requisit heißt
    for (const [n, world] of parts) { holder.addChild(n); n.setMatrix(world); n.setName(`${key}__${n.getName()}`); }
    for (const n of sscene.listChildren()) if (!n.getMesh()) n.dispose();
    scene.addChild(holder);
    sscene.dispose();
  }
  for (const mesh of doc.getRoot().listMeshes()) for (const prim of mesh.listPrimitives()) prim.setMaterial(mat);
  await doc.transform(unpartition(), prune({ keepLeaves: true }), weld());
  return doc;
}

for (const [name, m] of Object.entries(MODELS)) {
  if (only.length && !only.includes(name)) continue;
  if (m.clips) { // Animationspaket: eigenes, kleines Format statt GLB
    const r = animPacken(await io.read(path.join(SRC, m.src)), m.clips);
    const js = `/* KayKit von Kay Lousberg (www.kaylousberg.com), CC0 – erzeugt von spiel/tools/build-assets.mjs */\n` +
      `(window.RUMMS_ASSETS = window.RUMMS_ASSETS || {})[${JSON.stringify(name)}] = "${r.daten.toString('base64')}";\n`;
    fs.writeFileSync(path.join(OUT, `${name}.js`), js);
    report.push({ name, jsKB: Math.round(js.length / 1024), clips: m.clips.length, spuren: r.spuren, davonWeg: r.davonWeg, bilder: r.bilder, bilderNeu: r.bilderNeu });
    continue;
  }
  const doc = m.props ? await propsDocument(m.props) : await io.read(path.join(SRC, m.src));
  const root = doc.getRoot();
  for (const a of root.listAnimations()) dropAnim(a); // stehen in den Animationspaketen

  // Teile: nur die gelisteten Meshes behalten
  if (m.meshes) {
    const keep = new Set(m.meshes);
    const have = new Set(root.listNodes().filter((n) => n.getMesh()).map((n) => n.getName()));
    for (const c of keep) if (!have.has(c)) throw new Error(`${name}: Teil ${c} fehlt`);
    for (const n of root.listNodes()) if (n.getMesh() && !keep.has(n.getName())) n.dispose();
  }

  await doc.transform(resample({ tolerance: 1e-4 }), dedup(), prune({ keepLeaves: true }));
  // Meshopt: quantisiert und komprimiert Gitter und Animationen (Dekoder in js/vendor/three-addons.js)
  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: m.props ? 'high' : 'medium' }));
  const glb = await io.writeBinary(doc);
  const js = `/* ${m.credit || 'KayKit von Kay Lousberg (www.kaylousberg.com), CC0'} – erzeugt von spiel/tools/build-assets.mjs */\n` +
    `(window.RUMMS_ASSETS = window.RUMMS_ASSETS || {})[${JSON.stringify(name)}] = "${Buffer.from(glb).toString('base64')}";\n`;
  if (m.anims) manifest[name] = m.anims;
  fs.writeFileSync(path.join(OUT, `${name}.js`), js);
  report.push({ name, anims: m.anims || '', props: m.props ? Object.keys(m.props).length : '', glbKB: Math.round(glb.byteLength / 1024), jsKB: Math.round(js.length / 1024), clips: root.listAnimations().length, meshes: root.listMeshes().length });
}
console.table(report);
// Übersicht für js/assets.js: welche Figur welches Animationspaket braucht
if (!only.length) fs.writeFileSync(path.join(OUT, 'manifest.js'), `/* erzeugt von spiel/tools/build-assets.mjs */\nwindow.RUMMS_ASSET_ANIMS = ${JSON.stringify(manifest)};\n`);
