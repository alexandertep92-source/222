// Zeichnet die Bilder für das Gegnerbuch: web/assets/foes.webp (6 Felder je Zeile, Reihenfolge wie FOE_LIST
// in js/guide.js: erst alle ENEMIES, dann alle BOSSES). Nach Änderungen an den Gegnermodellen neu aufrufen:
//   cd spiel/tools && node render-foes.mjs            (braucht Playwright mit Chromium)
// Gezeichnet wird mit dem Spiel selbst, je einmal auf Schwarz und auf Weiß: Aus dem Unterschied ergibt
// sich die Durchsichtigkeit.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const WEB = process.env.WEB || path.join(path.dirname(fileURLToPath(import.meta.url)), '../web');
const OUT = process.env.OUT || path.join(WEB, 'assets/foes.webp');
const CELL = 144, SS = 3, COLS = 6;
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
// Skelett-Gegner stellen erst um, wenn ihre Waffen geladen und die Detailstufen gerechnet sind
await page.waitForFunction(() => !Crowd.ok || Object.keys(ENEMY_SKINS).every((id) => Enemies.skins[id] && Enemies.far[id]), null, { timeout: 60000 });
await page.waitForTimeout(500);
const url = await page.evaluate(({ CELL, SS, COLS }) => {
  /* global W, G, App, THREE, Enemies, ENEMIES, BOSSES, FOE_LIST, startRun, buildBossModel, addOutline, groundHeight */
  window.loop = () => {}; window.renderFrame = () => {};
  startRun('knight');
  App.state = 'paused';
  const R = W.renderer, S = CELL * SS, scene = W.scene;
  R.setPixelRatio(1); R.setSize(S, S, false);
  scene.fog = null;
  const cam = new THREE.PerspectiveCamera(26, 1, 0.1, 200), gx = 0, gz = 0, gy = groundHeight(gx, gz);
  // Enemies.render zeichnet nur, was die Spielkamera sieht, und wählt danach Detailstufe und Umriss:
  // sie auf den Platz richten, an dem die Gegner stehen
  W.camera.position.set(gx, gy + 7, gz + 9); W.camera.lookAt(gx, gy + 1, gz); W.camera.updateMatrixWorld();
  const shot = document.createElement('canvas'); shot.width = shot.height = S;
  const ctx = shot.getContext('2d', { willReadFrequently: true });
  const sheet = document.createElement('canvas'); sheet.width = COLS * CELL; sheet.height = Math.ceil(FOE_LIST.length / COLS) * CELL;
  const out = sheet.getContext('2d'); out.imageSmoothingQuality = 'high';
  const draw = (bg) => { scene.background = new THREE.Color(bg); R.render(scene, cam); ctx.drawImage(R.domElement, 0, 0); return ctx.getImageData(0, 0, S, S); };
  const shown = () => new Set(scene.children.filter((o) => o.visible));
  G.enemies.length = 0;
  Enemies.render(1);
  const base = shown();
  FOE_LIST.forEach((id, i) => {
    const boss = BOSSES[id], def = ENEMIES[id] || boss;
    let model = null;
    G.enemies.length = 0;
    if (boss) {
      model = buildBossModel(boss.model);
      addOutline(model, 0.08);
      model.position.set(gx, gy, gz); model.rotation.y = 0.45;
      scene.add(model);
    } else {
      G.time = 1;
      // Skelett-Gegner mit dem vollen Modell (im Spiel zeigen sie auch nah eine vereinfachte Fassung)
      const sk = Enemies.skins && Enemies.skins[id], cm = Enemies.inst[id];
      if (sk && cm.mesh.geometry.attributes.position !== sk.T.geo.attributes.position) cm.setGeometry(sk.T.geo);
      const e = Enemies.spawn(id, gx, gz, { instant: true });
      Object.assign(e, { spawnT: 0, px: gx, pz: gz, rot: 0.45, prot: 0.45, awake: true });
      if ('vrot' in e) { e.vrot = e.pvrot = 0.45; }
      for (let k = 0; k < 24 && Enemies.animate; k++) Enemies.animate(1 / 60);
    }
    Enemies.render(1);
    // nur Lichter und diesen einen Gegner zeigen
    const hidden = [];
    for (const o of scene.children) {
      const mine = o === model || (!base.has(o) && o !== Enemies.shadows.mesh);
      if (o.visible && !o.isLight && !mine) { hidden.push(o); o.visible = false; }
    }
    const box = new THREE.Box3();
    if (model) box.setFromObject(model); else box.set(new THREE.Vector3(gx - def.r, gy + (def.fly || 0), gz - def.r), new THREE.Vector3(gx + def.r, gy + (def.fly || 0) + def.h, gz + def.r));
    // erst grob fassen, dann am gezeichneten Umriss ausrichten
    const c = box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(0, 0.2, 1).normalize();
    let half = Math.max(box.max.y - box.min.y, box.max.x - box.min.x, 0.8) * 1.1, a, b;
    for (let pass = 0; pass < 3; pass++) {
      cam.position.copy(c).addScaledVector(dir, half / Math.tan((13 * Math.PI) / 180)); cam.lookAt(c); cam.updateMatrixWorld();
      a = draw(0x000000).data; b = draw(0xffffff).data;
      let x0 = S, x1 = 0, y0 = S, y1 = 0;
      for (let k = 0; k < a.length; k += 4) if (b[k] - a[k] < 200 || b[k + 1] - a[k + 1] < 200) { const x = (k / 4) % S, y = Math.floor(k / 4 / S); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 <= x0 || pass === 2) break;
      const u = (2 * half) / S, right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      c.addScaledVector(right, ((x0 + x1) / 2 - S / 2) * u).addScaledVector(up, -((y0 + y1) / 2 - S / 2) * u);
      half = (Math.max(x1 - x0, y1 - y0) / 2) * u * 1.08;
    }
    const img = ctx.createImageData(S, S), d = img.data;
    for (let k = 0; k < d.length; k += 4) {
      const al = 255 - Math.max(0, Math.min(b[k] - a[k], b[k + 1] - a[k + 1], b[k + 2] - a[k + 2]));
      const f = al ? 255 / al : 0;
      d[k] = a[k] * f; d[k + 1] = a[k + 1] * f; d[k + 2] = a[k + 2] * f; d[k + 3] = al;
    }
    ctx.putImageData(img, 0, 0);
    out.drawImage(shot, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL);
    ctx.clearRect(0, 0, S, S);
    for (const o of hidden) o.visible = true;
    if (model) scene.remove(model);
  });
  // Selbstprüfung: kein Feld darf leer sein
  FOE_LIST.forEach((id, i) => {
    const px = out.getImageData((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL).data;
    let n = 0;
    for (let k = 3; k < px.length; k += 4) if (px[k] > 128) n++;
    if (n < CELL) throw new Error(`Leeres Feld: ${id}`);
  });
  return sheet.toDataURL('image/webp', 0.88);
}, { CELL, SS, COLS });
fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
console.log(OUT, Math.round(fs.statSync(OUT).size / 1024) + ' KB');
await browser.close();
srv.close();
