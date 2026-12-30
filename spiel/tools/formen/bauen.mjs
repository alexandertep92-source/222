// Arschhero – die gekneteten Figuren fürs Spiel verpacken: node bauen.mjs [name,name…]
// Ohne Namen alle; mit Namen nur diese, der Rest bleibt, wie er in web/assets/formen.js steht. Format: siehe js/formen.js.
// Gegner (gegner.mjs) und Skelett-Gegner (helden.mjs, im Spiel „skel_…“) haben zwei Stufen, nah und fern, Helden eine.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { MeshoptEncoder } from 'meshoptimizer';
import { bereit } from './knete.mjs';
import { KNOCHEN, fuersSpiel } from './koerper.mjs'; import { GEGNER } from './gegner.mjs'; import { HELDEN, WAFFEN } from './helden.mjs'; import { SKELETTE } from './alt-helden.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), ZIEL = path.resolve(here, '../../web/assets/formen.js');
const NAMEN = KNOCHEN.map((k) => k[0]).concat('bow', 'bowstring', 'bowarrow');
const NAH = [3, 14], FERN = [2, 6];
export const SATZ = [
  ['', GEGNER, [{ dreiecke: 2400, augen: NAH }, { dreiecke: 520, augen: FERN, klein: 0.65 }]],
  ['hero_', HELDEN, [{ dreiecke: 12000, augen: [4, 18] }]],
  ['waffe_', WAFFEN, [{ dreiecke: 1100 }]],
  ['skel_', SKELETTE, [{ dreiecke: 2800, augen: NAH }, { dreiecke: 560, augen: FERN, klein: 0.65 }]],
];
// Reihenfolge der Teile: vorn, was nur unter einem Hut aus dem Laden zu sehen ist, hinten die eigene Kopfbedeckung. So ist
// beides je ein Bereich der Dreiecke am Stück (setDrawRange)
const rang = (t) => (t === 'NurHut' ? 0 : t === '' ? 1 : /^Helm/.test(t) ? 3 : 2);

export function packen(M) {
  const n = M.P.length / 3, haut = M.knochen.length > 0, istAuge = (i) => M.U[i * 3 + 2] > 0, teile = [...new Set(M.T)].sort((a, b) => rang(a) - rang(b) || (a < b ? -1 : 1));
  // je Teil eine Gruppe, die Augen danach für sich (nur sie tragen Augenwerte)
  const G = teile.flatMap((t) => [[t, 0, []], [t, 1, []]]);
  for (let k = 0; k < M.I.length; k += 3) { const v = M.I[k]; G[teile.indexOf(M.T[v]) * 2 + (istAuge(v) ? 1 : 0)][2].push(v, M.I[k + 1], M.I[k + 2]); }
  // Reihenfolge der Ecken und Dreiecke für die Grafikkarte
  const neu = new Int32Array(n).fill(-1), alt = [], idx = [], tab = [], augen = [];
  for (const [t, auge, L] of G) {
    if (!L.length) continue;
    const J = Uint32Array.from(L), [remap] = MeshoptEncoder.reorderMesh(J, true, true), zur = new Map(), v0 = alt.length, i0 = idx.length; // J wird umsortiert, remap: alte → neue Ecke
    L.forEach((v) => zur.set(remap[v], v));
    for (const v of J) { const a = zur.get(v); if (neu[a] < 0) { neu[a] = alt.length; alt.push(a); } idx.push(neu[a]); }
    if (auge) augen.push([v0, alt.length - v0]);
    const z = tab[tab.length - 1];
    if (z && z[0] === t) { z[2] = alt.length - z[1]; z[4] = idx.length - z[3]; } else tab.push([t, v0, alt.length - v0, i0, idx.length - i0]);
  }
  const m = alt.length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const a of alt) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], M.P[a * 3 + k]); hi[k] = Math.max(hi[k], M.P[a * 3 + k]); }
  const gr = hi.map((h, k) => h - lo[k] || 1), arten = [...new Set(M.A)], B = [], u16 = (v) => B.push(v & 255, v >> 8), rund = (v, k) => Math.max(0, Math.min(k, Math.round(v * k)));
  for (let k = 0; k < 3; k++) for (const a of alt) u16(rund((M.P[a * 3 + k] - lo[k]) / gr[k], 65535));
  for (const a of alt) { let [x, y, z] = [M.N[a * 3], M.N[a * 3 + 1], M.N[a * 3 + 2]]; const l = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= l; y /= l; if (z < 0) { const h = x; x = (1 - Math.abs(y)) * (h < 0 ? -1 : 1); y = (1 - Math.abs(h)) * (y < 0 ? -1 : 1); } u16(rund((x + 1) / 2, 65535)); u16(rund((y + 1) / 2, 65535)); }
  for (const a of alt) for (let k = 0; k < 3; k++) B.push(rund(Math.sqrt(M.C[a * 3 + k]), 255));
  for (const a of alt) B.push(arten.indexOf(M.A[a]));
  if (haut) {
    const nr = M.knochen.map((k) => { const j = NAMEN.indexOf(k); if (j < 0) throw new Error('Knochen unbekannt: ' + k); return j; });
    for (let k = 0; k < 3; k++) for (const a of alt) B.push(M.V[a * 3 + k] > 0 ? nr[M.J[a * 3 + k]] : 0);
    for (let k = 1; k < 3; k++) for (const a of alt) B.push(rund(M.V[a * 3 + k], 255));
  } else {
    for (const a of alt) B.push(rund(M.W[a], 255));
    for (const a of alt) B.push(M.G[a]);
  }
  for (const [v0, z] of augen) for (const a of alt.slice(v0, v0 + z)) for (let k = 0; k < 3; k++) B.push(rund(M.U[a * 3 + k], 255));
  let hoch = 0; // Abstand zur höchsten bisher benutzten Ecke: kleine Zahlen, meist ein Byte
  for (const v of idx) { let d = hoch - v; if (d === 0) hoch++; while (d > 127) { B.push((d & 127) | 128); d >>= 7; } B.push(d); }
  const f = (v) => +v.toFixed(5), kopf = { n: m, e: augen, d: idx.length / 3, lo: lo.map(f), gr: gr.map(f), a: arten };
  if (haut) kopf.t = tab; else kopf.g = M.gelenke.map((q) => q.map((v) => +v.toFixed(4)));
  return { kopf, B: Uint8Array.from(B) };
}

if (!isMainThread) {
  await bereit;
  for (const [satz, name] of workerData) {
    const [vor, D, stufen] = SATZ[satz], F = D[name](), t = Date.now(), L = F.bauen(stufen, F.gitter || 0.02 * (F.mass || 1)).map(packen);
    if (F.bau) L[0].kopf.k = F.bau;
    for (const k of ['iris', 'glut', 'spitze']) if (F[k] !== undefined) L[0].kopf[k] = k === 'spitze' ? F[k].map((v) => +v.toFixed(4)) : F[k];
    parentPort.postMessage({ name: vor + name, L, ms: Date.now() - t });
  }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = Date.now(), nur = process.argv[2] ? process.argv[2].split(',') : null, alle = SATZ.flatMap(([vor, D], i) => Object.keys(D).map((n) => [i, n, vor + n])), erg = {}, K = 4;
  if (nur && fs.existsSync(ZIEL)) { // was nicht neu gebaut wird, aus der Datei übernehmen
    const { kopf, daten } = new Function(fs.readFileSync(ZIEL, 'utf8') + '; return FORMEN_DATEN;')(), D = Buffer.from(daten, 'base64'), T = Object.values(kopf).flat().map((k) => k.o).concat(D.length).sort((a, b) => a - b);
    for (const n in kopf) erg[n] = { name: n, L: kopf[n].map((k) => { const { o, ...rest } = k; if (typeof rest.e === 'number') { rest.e = rest.e ? [[rest.ea, rest.e]] : []; delete rest.ea; } return { kopf: rest, B: D.subarray(o, T[T.indexOf(o) + 1]) }; }) };
  }
  const auftrag = alle.filter((a) => !nur || nur.includes(a[2])).sort((a, b) => (b[0] === 1) - (a[0] === 1)); // die großen Helden zuerst
  let i = 0; // wer fertig ist, holt sich den nächsten
  await Promise.all([...Array(K)].map(async () => { while (i < auftrag.length) { const a = auftrag[i++]; await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: [a] }); w.on('message', (m) => { erg[m.name] = m; }); w.on('error', no); w.on('exit', ok); }); } }));
  const kopf = {}, T = []; let o = 0;
  for (const [, , n] of alle) if (erg[n]) kopf[n] = erg[n].L.map((s) => { const k = Object.assign({ o }, s.kopf); T.push(Buffer.from(s.B)); o += s.B.length; return k; });
  fs.writeFileSync(ZIEL, `// Erzeugt von tools/formen/bauen.mjs – nicht von Hand ändern. Auspacken: js/formen.js\nconst FORMEN_DATEN = { knochen: ${JSON.stringify(KNOCHEN)}, koerper: ${JSON.stringify(fuersSpiel())}, kopf: ${JSON.stringify(kopf)}, daten: "${Buffer.concat(T).toString('base64')}" };\n`);
  console.log(ZIEL, (fs.statSync(ZIEL).size / 1024).toFixed(0) + ' kB,', auftrag.length, 'Figuren neu,', Date.now() - t0, 'ms');
}
