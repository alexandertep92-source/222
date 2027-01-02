// Bildpaare für das Lernen der Hochrechnung (schaerfe.py): zeichnet Szenen des Spiels in mehreren Auflösungen.
//   node schaerfe-bilder.mjs <ausgabeordner> [karte,…]      (braucht playwright mit Chromium)
// Je Szene entstehen <karte>-<nr>-<dichte>-<breite>x<höhe>.rgba; Dichte 4 ist die Vorlage.
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [ziel, karten = 'hills,autumn,moor,frost'] = process.argv.slice(2);
if (!ziel) { console.error('Ausgabeordner fehlt'); process.exit(1); }
const web = path.join(path.dirname(fileURLToPath(import.meta.url)), '../web/index.html');
const DICHTEN = [1.2, 1.35, 1.5, 4];
const HORDE = [['slime', 2.2, -1.5], ['skeleton', 0.6, -3.4], ['golem', 3.6, -3.6], ['boar', -1.2, -5.2], ['bigSlime', 5.2, -1.2], ['darkKnight', -4.6, -2.8]];
const ORTE = [[0, 22, 2.1, 0.42], [8, 14, 3, 0.5], [30, -30, 0.8, 0.45]]; // x, z, Blickrichtung, Neigung
fs.mkdirSync(ziel, { recursive: true });
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
for (const karte of karten.split(',')) {
  const c = await b.newContext({ viewport: { width: 640, height: 296 }, deviceScaleFactor: 1 });
  await c.addInitScript(() => localStorage.setItem('rumms.settings.v1', JSON.stringify({ quality: 'mid', qualityPicked: true, music: false, sfx: false })));
  const p = await c.newPage();
  await p.goto('file://' + web);
  await p.waitForFunction(() => window.__rumms && __rumms.App.state === 'title' && document.getElementById('loading').hidden, null, { timeout: 90000 });
  await p.evaluate(() => { window.requestAnimationFrame = () => 0; Profile.ach = { slimeKing: true, golemLord: true, firstWin: true }; });
  for (const [nr, ort] of ORTE.entries()) {
    const bilder = await p.evaluate(({ karte, ort: [x, z, yaw, pitch], DICHTEN, HORDE }) => {
      Profile.map = karte; setMap(karte); __rumms.start('knight'); __rumms.god(true);
      const q = G.player; q.x = q.px = x; q.z = q.pz = z; q.y = q.py = groundHeight(x, z);
      for (const [t, dx, dz] of HORDE) { const e = Enemies.spawn(t, x + dx, z + dz); if (e) { e.spawnT = 0; e.speed = 0; } }
      G.camYaw = yaw; G.camPitch = pitch;
      let t = performance.now();
      for (let i = 0; i < 40; i++) loop(t += 16.67);
      const R = W.renderer, aus = {}, s0 = FX.glow.uniforms.scale.value;
      for (const d of DICHTEN) {
        const w = Math.round(View.w * d), h = Math.round(View.h * d);
        const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace });
        rt.isXRRenderTarget = true; // fertiges Bild wie auf der Zeichenfläche
        FX.glow.uniforms.scale.value = FX.soft.uniforms.scale.value = s0 * d / App.pr;
        R.setRenderTarget(rt); R.render(W.scene, W.camera);
        const a = new Uint8Array(w * h * 4);
        R.readRenderTargetPixels(rt, 0, 0, w, h, a); R.setRenderTarget(null); rt.dispose();
        let s = '';
        for (let i = 0; i < a.length; i += 32768) s += String.fromCharCode.apply(null, a.subarray(i, i + 32768));
        aus[`${d}-${w}x${h}`] = btoa(s);
      }
      return aus;
    }, { karte, ort, DICHTEN, HORDE });
    for (const k in bilder) fs.writeFileSync(path.join(ziel, `${karte}-${nr}-${k}.rgba`), Buffer.from(bilder[k], 'base64'));
    console.log(karte, nr, 'fertig');
  }
  await c.close();
}
await b.close();
