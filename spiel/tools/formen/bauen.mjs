// Arschhero – die gekneteten Figuren fürs Spiel verpacken: node bauen.mjs [Ziel.js] [name,name…]
// Format: siehe js/formen.js (Formen.auspacken). Je Figur zwei Stufen: nah und fern.
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
import { Worker, isMainThread, parentPort, workerData } from 'worker_threads';
import { MeshoptEncoder } from 'meshoptimizer';
import { bereit } from './knete.mjs';
import { GEGNER } from './gegner.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const STUFEN = [{ dreiecke: 2400, augen: [3, 14] }, { dreiecke: 520, augen: [2, 6], klein: 0.65 }];

// Reihenfolge der Ecken und Dreiecke für die Grafikkarte; Augen bleiben am Ende (nur sie tragen Augenwerte)
export function packen(M) {
  const n = M.P.length / 3, istAuge = (i) => M.U[i * 3 + 2] > 0, I1 = [], I2 = [];
  for (let t = 0; t < M.I.length; t += 3) (istAuge(M.I[t]) ? I2 : I1).push(M.I[t], M.I[t + 1], M.I[t + 2]);
  const neu = new Int32Array(n).fill(-1), alt = [], idx = [];
  for (const L of [I1, I2]) {
    if (!L.length) continue;
    const J = Uint32Array.from(L), [remap] = MeshoptEncoder.reorderMesh(J, true, true); // J wird umsortiert, remap: alte → neue Ecke
    const rück = new Map(); L.forEach((v) => rück.set(remap[v], v)); const base = alt.length;
    for (const v of J) { const a = rück.get(v); if (neu[a] < 0) { neu[a] = alt.length; alt.push(a); } idx.push(neu[a]); }
    void base;
  }
  const m = alt.length, ne = alt.filter(istAuge).length, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (const a of alt) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], M.P[a * 3 + k]); hi[k] = Math.max(hi[k], M.P[a * 3 + k]); }
  const gr = hi.map((h, k) => h - lo[k] || 1), arten = [...new Set(M.A)], B = [], u16 = (v) => B.push(v & 255, v >> 8), rund = (v, k) => Math.max(0, Math.min(k, Math.round(v * k)));
  for (let k = 0; k < 3; k++) for (const a of alt) u16(rund((M.P[a * 3 + k] - lo[k]) / gr[k], 65535));
  for (const a of alt) { let [x, y, z] = [M.N[a * 3], M.N[a * 3 + 1], M.N[a * 3 + 2]]; const l = Math.abs(x) + Math.abs(y) + Math.abs(z); x /= l; y /= l; if (z < 0) { const h = x; x = (1 - Math.abs(y)) * (h < 0 ? -1 : 1); y = (1 - Math.abs(h)) * (y < 0 ? -1 : 1); } u16(rund((x + 1) / 2, 65535)); u16(rund((y + 1) / 2, 65535)); }
  for (const a of alt) for (let k = 0; k < 3; k++) B.push(rund(Math.sqrt(M.C[a * 3 + k]), 255));
  for (const a of alt) B.push(rund(M.W[a], 255));
  for (const a of alt) B.push(M.G[a]);
  for (const a of alt) B.push(arten.indexOf(M.A[a]));
  for (const a of alt.slice(m - ne)) for (let k = 0; k < 3; k++) B.push(rund(M.U[a * 3 + k], 255));
  let hoch = 0; // Abstand zur höchsten bisher benutzten Ecke: kleine Zahlen, meist ein Byte
  for (const v of idx) { let d = hoch - v; if (d === 0) hoch++; while (d > 127) { B.push((d & 127) | 128); d >>= 7; } B.push(d); }
  const f = (v) => +v.toFixed(5);
  return { kopf: { n: m, e: ne, d: idx.length / 3, lo: lo.map(f), gr: gr.map(f), g: M.gelenke.map((q) => q.map((v) => +v.toFixed(4))), a: arten }, B: Uint8Array.from(B) };
}

if (!isMainThread) {
  await bereit;
  for (const [quelle, name, stufen] of workerData) {
    const F = (await import(quelle.file))[quelle.exp][name](), t = Date.now();
    const L = F.bauen(stufen, F.gitter || 0.02 * (F.mass || 1)).map(packen);
    parentPort.postMessage({ name, L, ms: Date.now() - t });
  }
} else if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const ziel = process.argv[2] || path.resolve(here, '../../web/assets/formen.js'), nur = process.argv[3] ? process.argv[3].split(',') : Object.keys(GEGNER), t0 = Date.now();
  const auftrag = nur.map((n) => [{ file: './gegner.mjs', exp: 'GEGNER' }, n, STUFEN]), K = 4, erg = {};
  await Promise.all([...Array(K)].map((_, k) => new Promise((ok, no) => { const w = new Worker(fileURLToPath(import.meta.url), { workerData: auftrag.filter((__, i) => i % K === k) }); w.on('message', (m) => { erg[m.name] = m; }); w.on('error', no); w.on('exit', ok); })));
  schreiben(ziel, nur.map((n) => erg[n]));
  console.log(ziel, (fs.statSync(ziel).size / 1024).toFixed(0) + ' kB', Date.now() - t0 + ' ms');
}
export function schreiben(ziel, L) {
  const kopf = {}, T = []; let o = 0;
  for (const { name, L: S } of L) kopf[name] = S.map((s) => { const k = Object.assign({ o }, s.kopf); T.push(s.B); o += s.B.length; return k; });
  const alles = Buffer.concat(T.map((t) => Buffer.from(t)));
  fs.writeFileSync(ziel, `// Erzeugt von tools/formen/bauen.mjs – nicht von Hand ändern. Auspacken: js/formen.js\nconst FORMEN_DATEN = { kopf: ${JSON.stringify(kopf)}, daten: "${alles.toString('base64')}" };\n`);
}
