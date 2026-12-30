// Animationen verkleinern (Animation Compression): Aus den KayKit-Clips bleibt nur, was man sieht.
//  1. Hilfsknochen aus dem 3D-Programm (IK-Ziele, Fußrollen) bewegen kein Gitter: Spuren weg.
//  2. Größen-Spuren, die immer 1 sind: weg. Spuren, die stillstehen: ein einziges Schlüsselbild.
//  3. Schlüsselbilder, die sich aus den Nachbarn errechnen lassen, fallen weg. Erlaubte Abweichung je Knochen:
//     Hüfte und Rumpf genauer als Hände und Füße, denn ihr Fehler setzt sich in alle Glieder fort.
//  4. Drehungen als „kleinste drei“: Die größte der vier Zahlen einer Quaternion folgt aus den anderen; je Bild
//     6 statt 16 Bytes. Gespeichert werden Unterschiede zum vorigen Bild, das packt die APK noch einmal gut.
// Ausgepackt wird das in js/assets.js (animAuspacken). Aufbau, alles Little Endian:
//   'ANI1', Zahl der Knochen (u8), je Knochen Länge + Name; Zahl der Clips (u8), je Clip Länge + Name, Dauer (f32),
//   Zahl der Spuren (u8), je Spur Knochen (u8), Art (u8: 0 Drehung, 1 Lage), Schlüsselbilder (u16)
//   danach drei Ströme: Bildabstände (u8, in 1/30 s), untere Bytes, obere Bytes der Werte (Zickzack-Unterschiede)
const HILF = /IK|^control-/;
const GRAD = (n) => (/^(root|hips)$/.test(n) ? 0.03 : /^(spine|chest|upperleg|upperarm)/.test(n) ? 0.05 : 0.1);
const WEG = 0.0006; // Meter (Figur ist rund 2 m groß)

const qdot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
function slerp(a, b, t) {
  let c = qdot(a, b), s = 1;
  if (c < 0) { c = -c; s = -1; }
  if (c > 0.99999) { const o = a.map((v, i) => v + (b[i] * s - v) * t), l = Math.hypot(...o); return o.map((v) => v / l); }
  const w = Math.acos(c), k = 1 / Math.sin(w), u = Math.sin((1 - t) * w) * k, v = Math.sin(t * w) * k * s;
  return a.map((x, i) => x * u + b[i] * v);
}
const winkel = (a, b) => 2 * Math.acos(Math.min(1, Math.abs(qdot(a, b)))) * 57.29578;


const RASTER = 30, LAGE = 8192; // Bilder je Sekunde der KayKit-Clips; Lage in 1/8192 m
// Quaternion -> drei 16-Bit-Zahlen; welche fehlt (0–3), steckt in den beiden untersten Bits von a und b
function drei(q) {
  let m = 0;
  for (let i = 1; i < 4; i++) if (Math.abs(q[i]) > Math.abs(q[m])) m = i;
  const s = q[m] < 0 ? -1 : 1, v = [];
  for (let i = 0; i < 4; i++) if (i !== m) v.push(Math.round(q[i] * s * 1.41421356 * 16383));
  return [v[0] * 2 + (m & 1), v[1] * 2 + (m >> 1), v[2] * 2];
}

export function animPacken(doc, clips) {
  const st = { spuren: 0, davonWeg: 0, bilder: 0, bilderNeu: 0 };
  const kopf = [], zeit = [], unten = [], oben = [], namen = [], C = [];
  const text = (s) => { kopf.push(s.length, ...Buffer.from(s, 'latin1')); };
  const wert = (v) => { const z = (v << 1) ^ (v >> 31); unten.push(z & 255); oben.push((z >> 8) & 255); if (z > 65535) throw new Error('Sprung zu groß'); };
  for (const a of doc.getRoot().listAnimations()) {
    if (!clips.includes(a.getName())) continue;
    const L = { name: a.getName(), dauer: 0, spuren: [] };
    C.push(L);
    for (const ch of a.listChannels()) {
      const sm = ch.getSampler(), art = ch.getTargetPath(), n = art === 'rotation' ? 4 : 3, out = sm.getOutput(), V = [];
      const T = Array.from(sm.getInput().getArray(), (t) => Math.round(t * RASTER)), name = ch.getTargetNode().getName();
      if (Array.from(sm.getInput().getArray()).some((t) => Math.abs(t * RASTER - Math.round(t * RASTER)) > 0.01)) throw new Error('Bild nicht auf dem 30er-Raster');
      L.dauer = Math.max(L.dauer, sm.getInput().getArray()[T.length - 1]);
      for (let i = 0; i < T.length; i++) V.push(out.getElement(i, []));
      st.spuren++; st.bilder += T.length;
      const still = V.every((v) => (n === 4 ? winkel(v, V[0]) < 0.02 : Math.hypot(v[0] - V[0][0], v[1] - V[0][1], v[2] - V[0][2]) < 1e-4));
      if (art === 'scale' && !(still && V[0].every((x) => Math.abs(x - 1) < 1e-3)) && !HILF.test(name)) throw new Error(`${L.name}/${name}: Größe ändert sich, das Format kennt nur Drehung und Lage`);
      if (HILF.test(name) || art === 'scale') { st.davonWeg++; continue; }
      const idx = [0], tol = n === 4 ? GRAD(name) : WEG;
      const passt = (a0, b0) => {
        for (let i = a0 + 1; i < b0; i++) {
          const t = (T[i] - T[a0]) / (T[b0] - T[a0]);
          if (n === 4) { if (winkel(slerp(V[a0], V[b0], t), V[i]) > tol) return false; } else {
            let d = 0; for (let k = 0; k < 3; k++) d += (V[a0][k] + (V[b0][k] - V[a0][k]) * t - V[i][k]) ** 2;
            if (Math.sqrt(d) > tol) return false;
          }
        }
        return true;
      };
      if (!still) for (let i = 0; i < T.length - 1;) { let j = i + 1; while (j + 1 < T.length && T[j + 1] - T[i] < 256 && passt(i, j + 1)) j++; idx.push(j); i = j; }
      st.bilderNeu += idx.length;
      const kn = name.replace(/\s/g, '_').replace(/[[\].:/]/g, ''); // so nennt three.js die Knochen
      if (!namen.includes(kn)) namen.push(kn);
      L.spuren.push([namen.indexOf(kn), n === 4 ? 0 : 1, idx.length]);
      let vor = [0, 0, 0], tv = 0;
      for (const i of idx) {
        zeit.push(T[i] - tv); tv = T[i];
        const z = n === 4 ? drei(V[i]) : V[i].map((x) => Math.round(x * LAGE));
        for (let k = 0; k < 3; k++) { let d = (z[k] - vor[k]) & 65535; if (d > 32767) d -= 65536; wert(d); } // Überlauf ist gewollt (16 Bit)
        vor = z;
      }
    }
  }
  const fehlt = clips.filter((c) => !C.some((x) => x.name === c));
  if (fehlt.length) throw new Error('Animation fehlt: ' + fehlt.join(', '));
  kopf.push(...Buffer.from('ANI1'), namen.length); for (const n of namen) text(n);
  kopf.push(C.length);
  for (const L of C) {
    text(L.name); kopf.push(...Buffer.from(Float32Array.of(L.dauer).buffer), L.spuren.length);
    for (const [k, a, n] of L.spuren) kopf.push(k, a, n & 255, n >> 8);
  }
  return { daten: Buffer.from([...kopf, ...zeit, ...unten, ...oben]), ...st };
}
