// Rechnet die Ankündigung (28,0–42,0 s) Bild für Bild.   node rechnen.mjs [Schalter]
//   --ziel <Ordner>   --von 0 --bis 839 --schritt 1   --skala 1 (0.5 = halb so groß)   --n 0 (Teilbilder, 0 = je Einstellung)
//   --liste 48,60,72  einzelne Bilder   --teiler 2 --rest 0 (jedes zweite Paket, für zwei Läufe nebeneinander)   --neu (vorhandene überschreiben)
// Vorhandene Bilder werden übersprungen: Nach einem Abbruch einfach noch einmal starten.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('/opt/node-tools/node_modules/playwright'); }
const HERE = path.dirname(fileURLToPath(import.meta.url)), arg = (n, v) => { const i = process.argv.indexOf('--' + n); return i < 0 ? v : process.argv[i + 1]; };
const ZIEL = arg('ziel', path.join(HERE, 'bilder')), S = +arg('skala', 1), N = +arg('n', 0), Q = +arg('q', 1), NEU = process.argv.includes('--neu'), PAKET = 12;
const teiler = +arg('teiler', 1), rest = +arg('rest', 0);
let L = arg('liste', '') ? arg('liste').split(',').map(Number) : []; if (!L.length) for (let i = +arg('von', 0); i <= +arg('bis', 839); i += +arg('schritt', 1)) L.push(i);
L = L.filter((i) => Math.floor(i / PAKET) % teiler === rest);
const datei = (i) => path.join(ZIEL, String(i).padStart(4, '0') + '.jpg');
fs.mkdirSync(ZIEL, { recursive: true }); if (!NEU) L = L.filter((i) => !fs.existsSync(datei(i)));
if (!L.length) { console.log('nichts zu tun'); process.exit(0); }
const typ = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2' };
const srv = http.createServer((q, r) => { const u = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html', p = u === 'three.min.js' ? path.join(HERE, '../../spiel/web/js/three.min.js') : path.join(HERE, u); fs.readFile(p, (e, d) => { if (e) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'content-type': typ[path.extname(p)] || 'application/octet-stream' }); r.end(d); }); });
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let fehler = 0;
const seite = await b.newPage({ viewport: { width: 640, height: 360 } });
seite.on('pageerror', (e) => { fehler++; console.error('Fehler:', e.message.slice(0, 600)); });
seite.on('console', (m) => { const s = m.text(); if (m.type() === 'error' || /THREE\.|ERROR/.test(s)) { if (/deprecated/.test(s)) return; if (/error/i.test(s)) fehler++; console.error('Seite:', s.slice(0, 1500)); } });
await seite.goto(`http://127.0.0.1:${srv.address().port}/index.html`);
let t0 = Date.now();
await seite.evaluate((S) => Film.starten(document.getElementById('bild'), S), S);
console.log(`bereit nach ${((Date.now() - t0) / 1000).toFixed(1)} s, ${L.length} Bilder`);
t0 = Date.now(); const zeit = {};
for (const i of L) {
  const a = Date.now();
  const [r, d] = await seite.evaluate(([i, n, q]) => { const r = Film.bild(i, n ? { n } : {}); return [r, document.getElementById('bild').toDataURL('image/jpeg', q)]; }, [i, N, Q]);
  if (fehler) { console.error('Abbruch bei Bild', i); break; }
  const tmp = datei(i) + '.' + process.pid; fs.writeFileSync(tmp, Buffer.from(d.slice(d.indexOf(',') + 1), 'base64')); fs.renameSync(tmp, datei(i));
  const k = r.teil || 'schwarz'; (zeit[k] ||= []).push(Date.now() - a);
  if (process.argv.includes('--laut')) console.log(i, k, r.n || '', Date.now() - a, 'ms');
}
for (const k in zeit) { const z = zeit[k].slice().sort((a, b) => a - b); console.log(`${k}: ${z.length} Bilder, Mitte ${z[z.length >> 1]} ms, längstes ${z[z.length - 1]} ms`); }
console.log(`fertig in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
await b.close(); srv.close(); process.exit(fehler ? 1 : 0);
