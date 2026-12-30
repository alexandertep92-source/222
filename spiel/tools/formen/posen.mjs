// Haltungen fürs Schnellbild (vorschau.mjs): node posen.mjs <aus.json>. Das Spiel überträgt die Bewegungen auf jeden
// Körperbau (js/formen.js, bewegungen); hier werden einzelne Bilder daraus als Matrizen (Pose · Ruhe⁻¹) je Knochen gespeichert.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright'), aus = process.argv[2] || 'posen.json';
const HALTUNGEN = {
  anim_held: { steh: ['Idle', 0], lauf: ['Running_A', 0.12], lauf2: ['Running_A', 0.62], geh: ['Walking_A', 0.25], hieb: ['1H_Melee_Attack_Slice_Horizontal', 0.35], zauber: ['Spellcast_Shoot', 0.4], jubel: ['Cheer', 0.4], sprung: ['Jump_Idle', 0.5], tot: ['Death_A', 1] },
  anim_skel: { steh: ['Idle', 0], lauf: ['Running_C', 0.12], lauf2: ['Running_C', 0.62], geh: ['Walking_A', 0.25], hieb: ['1H_Melee_Attack_Chop', 0.4], schlag: ['2H_Melee_Attack_Chop', 0.35], faust: ['Unarmed_Melee_Attack_Punch_A', 0.45], wurf: ['Throw', 0.35], block: ['Blocking', 0.5], zauber: ['Spellcast_Shoot', 0.4], ruf: ['Spellcast_Raise', 0.5], tot: ['Death_A', 1], zerfall: ['Death_C_Skeletons', 1] },
};
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: 300, height: 200 } });
p.on('pageerror', (e) => console.log('FEHLER', e.message));
await p.addInitScript(() => localStorage.setItem('rumms.settings.v1', JSON.stringify({ quality: 'low', qualityPicked: true, music: false, sfx: false })));
await p.goto('file://' + path.resolve(here, '../../web/index.html'));
await p.waitForFunction(() => typeof Assets !== 'undefined' && Assets.clips.anim_held && Assets.clips.anim_skel, null, { timeout: 60000 });
const D = await p.evaluate((H) => {
  const aus = {};
  for (const bau of Object.keys(FORMEN_DATEN.koerper)) {
    if (bau === 'alt') continue;
    const paket = ['mensch', 'frau', 'zwerg'].includes(bau) ? 'anim_held' : 'anim_skel', t0 = performance.now(), C = Formen.bewegungen(paket, bau), ms = performance.now() - t0, A = (aus[bau] = { ms });
    for (const n in H[paket]) {
      const [clip, t] = H[paket][n]; if (!C[clip]) continue; const f = Formen.skelett(bau), inv = f.liste.map((k) => k.matrixWorld.clone().invert()), m = new THREE.AnimationMixer(f.root), a = m.clipAction(C[clip]);
      a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); m.setTime(t * C[clip].duration * 0.999); f.root.updateMatrixWorld(true);
      A[n] = Object.fromEntries(f.liste.map((k, i) => [k.name, k.matrixWorld.clone().multiply(inv[i]).elements.map((x) => +x.toFixed(5))]));
    }
  }
  return aus;
}, HALTUNGEN);
for (const n in D) { console.log(n, 'übertragen in', Math.round(D[n].ms), 'ms'); delete D[n].ms; }
fs.writeFileSync(aus, JSON.stringify(D)); await b.close();
