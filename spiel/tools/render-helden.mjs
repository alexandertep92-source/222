// Zeichnet die Porträts der Helden (ohne Hut): web/assets/hero_<id>.webp. Nach Änderungen an den Heldenmodellen
// oder ihrem Material neu aufrufen:
//   cd spiel/tools && node render-helden.mjs            (braucht Playwright mit Chromium)
// Gezeichnet wird mit dem Spiel selbst (Portraet in web/js/models.js), Stufe Hoch.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const WEB = process.env.WEB || path.join(path.dirname(fileURLToPath(import.meta.url)), '../web');
const OUT = process.env.OUT || path.join(WEB, 'assets');
const GROESSE = 256; // im Menü bis 88 px breit, auf scharfen Anzeigen also gut 250 Bildpunkte
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webp': 'image/webp' };
const srv = http.createServer((q, r) => {
  let p = path.join(WEB, decodeURIComponent(q.url.split('?')[0]));
  if (p.endsWith('/')) p += 'index.html';
  fs.readFile(p, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); r.end(d); });
});
await new Promise((ok) => srv.listen(0, ok));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
page.on('pageerror', (e) => console.error('Fehler:', e.message));
await page.addInitScript(() => localStorage.setItem('rumms.settings.v1', JSON.stringify({ quality: 'high', qualityPicked: true, music: false, sfx: false })));
await page.goto(`http://localhost:${srv.address().port}/index.html`);
await page.waitForFunction(() => window.__rumms && window.__rumms.App.state === 'title' && document.getElementById('loading').hidden, null, { timeout: 120000 });
const bilder = await page.evaluate((px) => {
  /* global CHARACTERS, Portraet */
  return Object.fromEntries(CHARACTERS.map((c) => [c.id, Portraet.zeichne(c.id, 'none', px, 'image/webp') || '']));
}, GROESSE);
for (const [id, url] of Object.entries(bilder)) {
  if (!url.startsWith('data:image/webp')) { console.error('kein Bild für', id); process.exitCode = 1; continue; }
  const d = Buffer.from(url.split(',')[1], 'base64');
  fs.writeFileSync(path.join(OUT, `hero_${id}.webp`), d);
  console.log(`hero_${id}.webp`, Math.round(d.length / 102.4) / 10, 'KB');
}
await browser.close();
srv.close();
