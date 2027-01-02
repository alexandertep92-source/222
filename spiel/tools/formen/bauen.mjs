// Arschhero – die gekneteten Figuren fürs Spiel verpacken: node bauen.mjs [name,name…]
// Ohne Namen alle; mit Namen nur diese, der Rest bleibt, wie er in web/assets steht. Format: siehe js/formen.js.
// formen.js: Helden, Waffen, Truhen und was auf jeder Karte vorkommt; formen_<karte>.js: die Gegner einer Karte (erst geladen, wenn man
// sie betritt); formen_<karte>_bosse.js: ihre Bosse (kommen erst im Lauf dazu). Gegner ohne Skelett (tiere.mjs) und mit Skelett (horde.mjs, im Spiel „skel_…“) haben zwei Stufen, nah und
// fern, Helden und Bosse (bosse.mjs, im Spiel „boss_<karte>_…“) eine. formen_<karte>_daemon.js: was sie in der zweiten Ebene zusätzlich
// tragen (daemon.mjs, im Spiel „dae_<Name der Figur>“; die Teile der Gegner, die auf jeder Karte vorkommen, stehen in formen.js).
// formen_kopf.js: die Kopfbedeckungen aus den Erfolgen (kopf.mjs, im Spiel „kopf_<Kennung>“ und, was daran leuchtet, „kopf_<Kennung>Glut“).
// formen_waffen.js: die höheren Stufen der Heldenwaffen (waffen.mjs, im Spiel „waffe_<Held>_<2…5>“ und, was daran leuchtet, „waffe_<Held>_<2…5>Glut“).
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { MeshoptEncoder } from 'meshoptimizer';
import { bereit } from './knete.mjs';
import { KNOCHEN, fuersSpiel } from './koerper.mjs'; import { HELDEN, WAFFEN } from './helden.mjs'; import { TIERE } from './tiere.mjs'; import { HORDE } from './horde.mjs'; import { BOSSE } from './bosse.mjs'; import { DINGE } from './dinge.mjs'; import { DAEMON } from './daemon.mjs'; import { KOPF } from './kopf.mjs'; import { STUFEN } from './waffen.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), ziel = (paket) => path.resolve(here, '../../web/assets/formen' + (paket && '_' + paket) + '.js');
const NAMEN = KNOCHEN.map((k) => k[0]).concat('bow', 'bowstring', 'bowarrow');
const NAH = [3, 14], FERN = [2, 6];
// [Vorsilbe der Namen, Figuren, Stufen, Paket ('' = formen.js)]
export const SATZ = [
  ['hero_', HELDEN, [{ dreiecke: 12000, augen: [4, 18] }], ''],
  ['waffe_', WAFFEN, [{ dreiecke: 1100 }], ''],
  ['ding_', DINGE, [{ dreiecke: 1500 }], ''], // Dinge der Welt (dinge.mjs); sie nennen ihre Stufen selbst
];
for (const [vor, D, nah, fern] of [['', TIERE, 3000, 520], ['skel_', HORDE, 3300, 560]]) for (const karte in D) SATZ.push([vor, D[karte], [{ dreiecke: nah, augen: NAH }, { dreiecke: fern, augen: FERN, klein: 0.65 }], karte === 'alle' ? '' : karte]);
for (const karte in BOSSE) SATZ.push(['boss_' + karte + '_', BOSSE[karte], [{ dreiecke: 11500, augen: [4, 18] }], karte + '_bosse']);
for (const karte in DAEMON) SATZ.push(['dae_', DAEMON[karte], [{ dreiecke: 450 }, { dreiecke: 80, klein: 0.65 }], karte === 'alle' ? '' : karte + '_daemon']);
SATZ.push(['kopf_', KOPF, [{ dreiecke: 900 }, { dreiecke: 250, klein: 0.9 }], 'kopf']); // die Glut nennt ihre Stufen selbst
SATZ.push(['waffe_', STUFEN, [{ dreiecke: 1000 }], 'waffen']);
// Reihenfolge der Teile: vorn, was nur unter einem Hut aus dem Laden zu sehen ist, hinten die eigene Kopfbedeckung. So ist
// beides je ein Bereich der Dreiecke am Stück (setDrawRange)
const rang = (t) => (t === 'NurHut' ? 0 : t === '' ? 1 : /^Helm/.test(t) ? 3 : 2);

// haut: Figur mit Skelett (sonst bewegt der Shader ihre Teile um die Gelenke) · namen: Knochen, wenn sie ein eigenes hat
export function packen(M, haut, namen = NAMEN) {
  const n = M.P.length / 3, istAuge = (i) => M.U[i * 3 + 2] > 0, teile = [...new Set(M.T)].sort((a, b) => rang(a) - rang(b) || (a < b ? -1 : 1));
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
    const nr = M.knochen.map((k) => { const j = namen.indexOf(k); if (j < 0) throw new Error('Knochen unbekannt: ' + k); return j; });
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
    const [vor, D, stufen] = SATZ[satz], F = D[name](), t = Date.now(), L = F.bauen(F.stufen || stufen, F.gitter || 0.02 * (F.mass || 1)).map((M) => packen(M, !!F.haut, F.skelett && F.skelett.map((k) => k[0])));
    if (F.bau) L[0].kopf.k = F.bau;
    if (F.skelett) L[0].kopf.s = F.skelett;
    for (const k of ['iris', 'glut', 'spitze']) if (F[k] !== undefined) L[0].kopf[k] = k === 'spitze' ? F[k].map((v) => +v.toFixed(4)) : F[k];
    parentPort.postMessage({ name: vor + name, L, ms: Date.now() - t });
  }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const t0 = Date.now(), nur = process.argv[2] ? process.argv[2].split(',') : null, erg = {}, alle = SATZ.flatMap(([vor, D, , paket], i) => Object.keys(D).map((n) => [i, n, vor + n, paket])), pakete = [...new Set(alle.map((a) => a[3]))];
  if (nur) { // was nicht neu gebaut wird, aus den Dateien übernehmen
    for (const n of nur) if (!alle.some((a) => a[2] === n)) throw new Error('Figur unbekannt: ' + n);
    for (const p of pakete.filter((q) => fs.existsSync(ziel(q)))) {
      const { kopf, daten } = new Function('window', fs.readFileSync(ziel(p), 'utf8') + `; return ${p ? `window.RUMMS_ASSETS.formen_${p}` : 'FORMEN_DATEN'};`)({}), D = Buffer.from(daten, 'base64'), T = Object.values(kopf).flat().map((k) => k.o).concat(D.length).sort((a, b) => a - b);
      for (const n in kopf) erg[n] = { name: n, L: kopf[n].map((k) => { const { o, ...rest } = k; return { kopf: rest, B: D.subarray(o, T[T.indexOf(o) + 1]) }; }) };
    }
  }
  const auftrag = alle.filter((a) => !nur || nur.includes(a[2])).sort((a, b) => /^(hero|boss)_/.test(b[2]) - /^(hero|boss)_/.test(a[2])); // die großen Figuren zuerst
  let i = 0; // wer fertig ist, holt sich den nächsten
  await Promise.all([...Array(4)].map(async () => { while (i < auftrag.length) { const a = auftrag[i++]; await new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: [a] }); w.on('message', (m) => { erg[m.name] = m; }); w.on('error', no); w.on('exit', ok); }); } }));
  for (const p of pakete) {
    const kopf = {}, T = []; let o = 0;
    for (const [, , n, q] of alle) if (q === p && erg[n]) kopf[n] = erg[n].L.map((s) => { const k = Object.assign({ o }, s.kopf); T.push(Buffer.from(s.B)); o += s.B.length; return k; });
    const inhalt = `kopf: ${JSON.stringify(kopf)}, daten: "${Buffer.concat(T).toString('base64')}" };\n`;
    fs.writeFileSync(ziel(p), '// Erzeugt von tools/formen/bauen.mjs – nicht von Hand ändern. Auspacken: js/formen.js\n' + (p ? `(window.RUMMS_ASSETS = window.RUMMS_ASSETS || {})["formen_${p}"] = { ` : `const FORMEN_DATEN = { knochen: ${JSON.stringify(KNOCHEN)}, koerper: ${JSON.stringify(fuersSpiel())}, `) + inhalt);
    console.log(path.basename(ziel(p)), (fs.statSync(ziel(p)).size / 1024).toFixed(0) + ' kB,', Object.keys(kopf).length, 'Figuren');
  }
  console.log(auftrag.length, 'neu gebaut,', Date.now() - t0, 'ms');
}
