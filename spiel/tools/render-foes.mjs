// Zeichnet die Bilder für das Gegnerbuch: web/assets/foes.webp (FOE_COLS Felder je Zeile, Reihenfolge wie FOE_LIST
// in js/guide.js: Karte für Karte die Gegner und die vier Bosse, zuletzt die von überall). Nach Änderungen an den
// Figuren neu aufrufen:
//   cd spiel/tools && node render-foes.mjs            (braucht Playwright mit Chromium)
// Gezeichnet wird mit dem Spiel selbst, je einmal auf Schwarz und auf Weiß: Aus dem Unterschied ergibt sich die
// Durchsichtigkeit. Aufrechte Gegner und Bosse sind als Brustbild zu sehen (nach unten verblassend), Tiere und Schleime
// ganz. Die Bosse treten dafür wirklich auf und stehen nach drei Sekunden still.
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const WEB = process.env.WEB || path.join(path.dirname(fileURLToPath(import.meta.url)), '../web');
const OUT = process.env.OUT || path.join(WEB, 'assets/foes.webp');
const CELL = 144, SS = 3;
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
const url = await page.evaluate(async ({ CELL, SS }) => {
  /* global W, G, App, THREE, Assets, Formen, MAPS, Enemies, ENEMIES, ENEMY_LOOK, CROWD_BODEN, BOSSES, FOE_LIST, FOE_COLS, startRun, volkVon, groundHeight, bossDef, bossPaket, spawnBoss, updateBosses, renderBosses, bossKoerperWeg, Strom, BossLager, bossStrom, FX, GFX */
  const COLS = FOE_COLS;
  await Assets.load(['anim_skel', 'anim_boss', ...Object.keys(MAPS).flatMap((m) => ['formen_' + m, bossPaket(m)])]);
  // Welcher Boss gehört wohin: Figur → [Karte, Rolle]
  const BOSS_ORT = {};
  for (const m of Object.keys(MAPS)) for (const r of Object.keys(BOSSES)) BOSS_ORT[bossDef(r, m).figur] = [m, r];
  window.loop = () => {}; window.renderFrame = () => {};
  startRun('knight');
  App.state = 'paused';
  // Bosse sofort auspacken, nicht nach und nach
  for (const m of Object.keys(MAPS)) { for (const w of bossStrom(m)) if (w && w.then) await w; }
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
  // Wo ein Körperbau im Stehen den Kopf hat
  const koepfe = {}, kopfVon = (bau) => koepfe[bau] || (koepfe[bau] = (() => {
    const S = Formen.skelett(bau), M = new THREE.AnimationMixer(S.root);
    M.clipAction(Formen.bewegungen('anim_skel', bau, ['Idle']).Idle).play(); M.update(0.4); S.root.updateMatrixWorld(true);
    return S.bones.head.getWorldPosition(new THREE.Vector3());
  })());
  G.enemies.length = 0;
  GFX.focusUniform.value.set(0, -9999, 0); // sonst werden die Bosse durchsichtig, wo sie den Helden verdecken
  Enemies.render(1);
  CROWD_BODEN.value.set(0x5a5550); // an den Füßen kein Gras, sondern neutraler Boden
  FOE_LIST.forEach((id, i) => {
    const boss = BOSS_ORT[id], def = ENEMIES[id] || bossDef(boss[1], boss[0]), ganz = boss && def.stil === 'schleim';
    let model = null, B = null;
    G.enemies.length = 0;
    if (!boss && !Enemies.inst[id]) { Enemies.besetzen(Object.keys(MAPS).find((m) => volkVon(m).includes(id))); R.render(scene, cam); } // frisch aufgestellte Netze sind bis zum ersten Bild sichtbar
    Enemies.render(1);
    const base = shown();
    if (boss) {
      G.map = boss[0]; G.time = 1; W.look.surf = W.look.surf || {};
      const q = G.player; q.x = q.px = gx + Math.sin(0.45) * 14; q.z = q.pz = gz + Math.cos(0.45) * 14;
      B = spawnBoss(boss[1]); model = B.mesh;
      if (!model.userData.koerper) throw new Error('Boss ohne Modell: ' + id);
      Object.assign(B, { x: gx, z: gz, px: gx, pz: gz, atkCd: 99, speed: 0, rot: 0.45, vrot: 0.45, pvrot: 0.45, prot: 0.45 });
      for (let k = 0; k < 200; k++) { G.time += 1 / 60; B.bruell = Math.min(B.bruell, 0); updateBosses(1 / 60); Object.assign(B, { x: gx, z: gz, px: gx, pz: gz }); renderBosses(1, 1 / 60); }
      model.updateMatrixWorld(true);
    } else {
      G.time = 1;
      const e = Enemies.spawn(id, gx, gz, { instant: true });
      Object.assign(e, { spawnT: 0, px: gx, pz: gz, rot: 0.45, prot: 0.45, awake: true });
      if ('vrot' in e) { e.vrot = e.pvrot = 0.45; }
      for (let k = 0; k < 24 && Enemies.animate; k++) Enemies.animate(1 / 60);
    }
    Enemies.render(1);
    // nur Lichter und diesen einen Gegner zeigen
    const hidden = [];
    for (const o of scene.children) {
      const mine = model ? o === model : !base.has(o) && o !== Enemies.shadows.mesh;
      if (o.visible && !o.isLight && !mine) { hidden.push(o); o.visible = false; }
    }
    const box = new THREE.Box3();
    box.set(new THREE.Vector3(gx - def.r, gy + (def.fly || 0), gz - def.r), new THREE.Vector3(gx + def.r, gy + (def.fly || 0) + def.h, gz + def.r));
    // Brustbild: Kopf und Schultern
    const flug = !boss && ENEMY_LOOK[id].art === 'flatter', brust = boss ? !ganz : !!ENEMY_LOOK[id].skelett;
    // sonst erst grob fassen, dann am gezeichneten Umriss ausrichten
    const c = box.getCenter(new THREE.Vector3()), dir = new THREE.Vector3(0, brust ? 0.06 : 0.16, 1).normalize();
    let half = Math.max(box.max.y - box.min.y, box.max.x - box.min.x, 0.8) * 1.1, a, b;
    if (flug) half = Math.max(def.h, def.r * 2) * 0.74; // Flügelspitzen dürfen aus dem Bild
    if (ganz) { box.set(new THREE.Vector3(gx - def.r, gy, gz - def.r), new THREE.Vector3(gx + def.r, gy + def.h, gz + def.r)); box.getCenter(c); half = def.h * 0.9; }
    let oben = 0; // Boss: so hoch dürfen Hörner und Kronen über den Augen ins Bild ragen
    if (brust && boss) { // Kopf: Mitte der Augen, ohne Augen der Kopfknochen
      const k = model.userData.koerper, v = new THREE.Vector3(), kn = k.skel.bones.find((q) => q.name === 'head');
      const L = k.augen.length ? k.augen.map(([q, ort]) => ort.clone().applyMatrix4(q.matrixWorld)) : [kn.getWorldPosition(v.clone()).add(new THREE.Vector3(0, def.h * 0.08, 0))];
      c.set(0, 0, 0); for (const q of L) c.addScaledVector(q, 1 / L.length);
      half = def.h * 0.42; oben = c.y; c.x = gx + (c.x - gx) * 0.6; c.z = gz;
    } else if (brust) {
      const b = Formen.bau('skel_' + id), m = ENEMY_LOOK[id].mass;
      c.copy(kopfVon(b)).multiplyScalar(m).applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.45); half = ({ goblin: 0.6, ork: 0.76, koloss: 0.9 }[b] || 0.68) * m;
      c.x *= 0.75; c.y += gy + half * 0.12; c.x += gx; c.z = gz;
    }
    for (let pass = 0; pass < 3; pass++) {
      cam.position.copy(c).addScaledVector(dir, half / Math.tan((13 * Math.PI) / 180)); cam.lookAt(c); cam.updateMatrixWorld();
      a = draw(0x000000).data; b = draw(0xffffff).data;
      let x0 = S, x1 = 0, y0 = S, y1 = 0;
      for (let k = 0; k < a.length; k += 4) if (b[k] - a[k] < 200 || b[k + 1] - a[k + 1] < 200) { const x = (k / 4) % S, y = Math.floor(k / 4 / S); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (brust && boss && pass === 0) { // der Kopf sitzt oben im Bild, was ihn krönt, ist noch drauf
        const spitze = c.y + half - (y0 / S) * 2 * half; // höchster gezeichneter Punkt, höchstens der Bildrand
        c.y = Math.min(spitze + (y0 === 0 ? half * 0.35 : 0), oben + half * 0.95) - half * 0.93;
        continue;
      }
      if (x1 <= x0 || pass === 2 || brust || flug) break;
      const u = (2 * half) / S, right = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
      c.addScaledVector(right, ((x0 + x1) / 2 - S / 2) * u).addScaledVector(up, -((y0 + y1) / 2 - S / 2) * u);
      half = (Math.max(x1 - x0, y1 - y0) / 2) * u * 1.06;
    }
    const img = ctx.createImageData(S, S), d = img.data;
    for (let k = 0; k < d.length; k += 4) {
      const al = 255 - Math.max(0, Math.min(b[k] - a[k], b[k + 1] - a[k + 1], b[k + 2] - a[k + 2]));
      const f = al ? 255 / al : 0;
      // was über den Rand reicht, verblasst
      const x = (k / 4) % S, y = Math.floor(k / 4 / S), rand = Math.min(1, (S - 1 - y) / (S * (brust ? 0.16 : 0.02)), x / (S * 0.06), (S - 1 - x) / (S * 0.06), y / (S * 0.03));
      d[k] = a[k] * f; d[k + 1] = a[k + 1] * f; d[k + 2] = a[k + 2] * f; d[k + 3] = al * rand;
    }
    ctx.putImageData(img, 0, 0);
    out.drawImage(shot, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL);
    ctx.clearRect(0, 0, S, S);
    for (const o of hidden) o.visible = true;
    if (B) { scene.remove(model); bossKoerperWeg(model); G.bosses.length = 0; G.bossBar = null; }
  });
  // Selbstprüfung: kein Feld darf leer sein
  FOE_LIST.forEach((id, i) => {
    const px = out.getImageData((i % COLS) * CELL, Math.floor(i / COLS) * CELL, CELL, CELL).data;
    let n = 0;
    for (let k = 3; k < px.length; k += 4) if (px[k] > 128) n++;
    if (n < CELL) throw new Error(`Leeres Feld: ${id}`);
  });
  return sheet.toDataURL('image/webp', 0.84);
}, { CELL, SS });
fs.writeFileSync(OUT, Buffer.from(url.split(',')[1], 'base64'));
console.log(OUT, Math.round(fs.statSync(OUT).size / 1024) + ' KB');
await browser.close();
srv.close();
