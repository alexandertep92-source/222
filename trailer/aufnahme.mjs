// Nimmt Spielszenen für den Trailer Bild für Bild auf (60 Bilder je Sekunde, 1920 × 1080).
//   node aufnahme.mjs <szene>[,<szene>…] [von] [bis]      BILDER=<Ordner>  (Standard: ./bilder)
//   PROBE=12 KLEIN=1 node aufnahme.mjs <szene>            nur jedes 12. Bild, klein (zum Prüfen)
// Das Spiel läuft dabei mit einer eigenen Uhr: Jedes Bild rückt genau 1/60 s weiter, egal wie lange das
// Zeichnen dauert. Szenen und Kamerafahrten stehen in szenen.js (wird in die Seite geladen).
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const WEB = process.env.WEB || path.join(HERE, '../spiel/web');
const OUT = process.env.BILDER || path.join(HERE, 'bilder');
const PROBE = +(process.env.PROBE || 0), Q = +(process.env.Q || 0.96), KLEIN = !!process.env.KLEIN;
const names = (process.argv[2] || '').split(',').filter(Boolean);
const from = +(process.argv[3] || 0), to = process.argv[4] ? +process.argv[4] : Infinity;

// Kleine Änderungen nur für die Aufnahme: Durchblick abschaltbar, feinere Gegner aus der Nähe, mehr Funken,
// nichts zwischen Kamera und Held (__weg in szenen.js), kein Grashalm direkt vor der Linse
const patches = {
  'gfx.js': [['if (keep < dith) discard;', 'if (uFocus.y > -500.0 && keep < dith) discard;']],
  'entities.js': [
    ['if (DYING_TIME - e.dyingT < 0.09) fl = 1;', 'fl = G.time - e.hitAt < 0.05 ? 1 : 0;'],
    ['  e.flash = 0.08;', '  e.flash = 0.05;'],
    ['Particles.sparks.length >= 600', 'Particles.sparks.length >= 3000'], ['Particles.smoke.length >= 380', 'Particles.smoke.length >= 900'],
    ['new PointCloud(400, false)', 'new PointCloud(1000, false)'],
    ['        if (S) {\n          const k = S.scale;', '        if (window.__weg) { const wk = window.__weg(e, x, y, z); if (wk <= 0) continue; sx *= wk; sy *= wk; sz *= wk; }\n        if (S) {\n          const k = S.scale;'],
  ],
  'core.js': [['particles: 480, numbers: 60, grass: 8000, glow: 1800', 'particles: 1100, numbers: 60, grass: 13000, glow: 4000']],
  'world.js': [['float h = aScale * fade;', 'fade *= smoothstep(1.4, 4.2, distance(cameraPosition.xz, wp)); float h = aScale * fade;']],
};
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp', '.webmanifest': 'application/json' };
const srv = http.createServer((q, r) => {
  let p = path.join(WEB, decodeURIComponent(q.url.split('?')[0]));
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => {
    if (e) { r.writeHead(404); r.end(); return; }
    const L = patches[path.basename(p)];
    if (L) {
      let s = d.toString('utf8');
      for (const [a, b] of L) { if (!s.includes(a)) console.error('Stelle nicht gefunden:', path.basename(p), a); s = s.replaceAll(a, () => b); }
      d = s;
    }
    r.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d);
  });
});
await new Promise((ok) => srv.listen(0, ok));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

for (const name of names) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: KLEIN ? 0.5 : 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => console.error(name, 'Fehler:', e.message, (e.stack || '').split('\n')[1] || ''));
  await page.addInitScript(() => {
    localStorage.setItem('rumms.settings.v1', JSON.stringify({ quality: 'high', qualityPicked: true, music: false, sfx: false, autoCam: false, pointers: true, numbers: true }));
    // fester Zufall: Jede Aufnahme einer Szene sieht gleich aus
    let s = 1234567;
    window.__saat = (n) => { s = n >>> 0; };
    Math.random = () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  });
  await page.goto(`http://localhost:${srv.address().port}/index.html`);
  await page.waitForFunction(() => window.__rumms && window.__rumms.App.state === 'title' && document.getElementById('loading').hidden, null, { timeout: 180000 });
  await page.waitForFunction(() => !Crowd.ok || Object.keys(ENEMY_SKINS).every((id) => Enemies.skins[id] && Enemies.far[id]), null, { timeout: 90000 });
  await page.addScriptTag({ path: path.join(HERE, 'szenen.js') });
  if (process.env.ZUSATZ) await page.addScriptTag({ path: process.env.ZUSATZ });
  const info = await page.evaluate((n) => Trailer.start(n), name);
  const dir = path.join(OUT, name);
  fs.mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  let n = 0;
  const end = Math.min(info.frames, to);
  for (let i = 0; i < end; i++) {
    const want = i >= from && (!PROBE || i % PROBE === 0);
    const b64 = await page.evaluate(([i, want, q]) => Trailer.frame(i, want, q), [i, want, Q]);
    if (!want) continue;
    const file = path.join(dir, String(i).padStart(4, '0') + '.jpg');
    if (info.hud === 'voll') await page.screenshot({ path: file, type: 'jpeg', quality: Math.round(Q * 100), scale: 'device' });
    else fs.writeFileSync(file, Buffer.from(b64.slice(b64.indexOf(',') + 1), 'base64'));
    n++;
  }
  console.log(`${name}: ${n} Bilder, ${((Date.now() - t0) / 1000).toFixed(0)} s, ${((Date.now() - t0) / Math.max(1, n)).toFixed(0)} ms je Bild`);
  await ctx.close();
}
await browser.close();
srv.close();
