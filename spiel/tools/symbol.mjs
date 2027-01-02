// App-Symbol, Teil 1: fotografiert den Ritter aus dem laufenden Spiel frei gestellt (symbol.py setzt daraus das Symbol).
// Aufruf (braucht playwright und einen Webserver auf spiel/web): node symbol.mjs http://localhost:8080/ ritter.png
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const { chromium } = createRequire(import.meta.url)('playwright');
const [adresse, ziel] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const seite = await browser.newPage({ viewport: { width: 844, height: 390 } });
await seite.addInitScript(() => localStorage.setItem('rumms.settings.v1', JSON.stringify({ quality: 'high', qualityPicked: true, music: false, sfx: false })));
await seite.goto(adresse);
await seite.waitForFunction(() => window.__rumms && __rumms.App.state === 'title' && document.getElementById('loading').hidden, null, { timeout: 120000 });
const bild = await seite.evaluate(() => {
  const r = W.renderer, n = 1296, szene = new THREE.Scene();
  const rt = new THREE.WebGLRenderTarget(n, n, { internalFormat: 'RGBA8', colorSpace: THREE.SRGBColorSpace, samples: 4 });
  rt.isXRRenderTarget = true; // Tonwertkurve und sRGB wie auf dem Schirm
  szene.add(new THREE.HemisphereLight(0xffffff, 0x7a4a8a, 0.9));
  for (const [farbe, staerke, x, y, z] of [[0xfff1d6, 3.6, 2.4, 3.8, 4], [0xeaf3ff, 2.6, -4, 2.5, 3.2], [0xffb060, 4, 3, 1.5, -3]]) {
    const l = new THREE.DirectionalLight(farbe, staerke);
    l.position.set(x, y, z); szene.add(l);
  }
  // Ausholen zum Wurf: Schwert hoch neben dem Helm
  const held = buildHero('knight'), a = held.userData.kay.anim, ruhe = { speed: 0, grounded: true, vy: 0, dashing: false, dead: false, victory: false };
  held.rotation.y = 0.16; szene.add(held);
  a.t.idle = 0; a.update(0.0001, ruhe); a.gesture('throw');
  for (let i = 0; i < 3; i++) a.update(1 / 60, ruhe);
  held.updateMatrixWorld(true);
  const kamera = new THREE.PerspectiveCamera(28, 1, 0.05, 60);
  kamera.position.set(0.55, 0.95, 4.6); kamera.lookAt(-0.2, 1.3, 0); kamera.rotateZ(0.1);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.12; r.autoClear = true;
  r.setClearColor(0x000000, 0); r.setRenderTarget(rt); r.render(szene, kamera);
  const roh = new Uint8Array(n * n * 4);
  r.readRenderTargetPixels(rt, 0, 0, n, n, roh);
  const c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = c.height = n;
  const im = x.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { // umdrehen und Farben vom Deckungsgrad lösen
    const q = ((n - 1 - y) * n + i) * 4, z = (y * n + i) * 4, d = roh[q + 3];
    im.data[z + 3] = d;
    for (let k = 0; k < 3; k++) im.data[z + k] = d ? Math.min(255, roh[q + k] * 255 / d) : 0;
  }
  x.putImageData(im, 0, 0);
  return c.toDataURL('image/png');
});
writeFileSync(ziel, Buffer.from(bild.split(',')[1], 'base64'));
await browser.close();
