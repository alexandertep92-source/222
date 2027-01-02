// Schnellbild der gekneteten Figuren außerhalb des Spiels:
//   node vorschau.mjs <Datei.mjs:Export> <name,name…|alle> <aus.png> [dreiecke, z. B. 2400/520] [ansichten] [kopf]
// HALTUNG=steh,lauf: Figuren mit Skelett in diesen Haltungen zeigen (POSEN=Datei mit { Haltung: { Knochen: Matrix } }).
// FEST=1: dieselbe Kamera für alle Haltungen (Bilderreihe einer Bewegung).
// HOCH=0.6: Kamerahöhe (Bogenmaß; im Spiel rund 0.6), WINKEL=0.45,3.5: Blickrichtungen der Ansichten.
// kopf: so nah kommt das vierte Bild heran (0.3), ZIEL: auf welche Höhe der Figur es schaut (0…1). GROSS=420: Kantenlänge eines Bilds. GITTER=0.025: gröber, schneller. Haltungen macht posen.mjs.
import { createRequire } from 'module'; import fs from 'fs'; import path from 'path'; import { fileURLToPath, pathToFileURL } from 'url'; import { bereit } from './knete.mjs';
const here = path.dirname(fileURLToPath(import.meta.url)), { chromium } = createRequire(import.meta.url)('playwright');
const [wo = 'gegner.mjs:GEGNER', wer = 'alle', aus = 'vorschau.png', dr = '1800', an = '4', kopf = ''] = process.argv.slice(2), [datei, exp] = wo.split(':'); await bereit;
const AUGEN = fs.readFileSync(path.join(here, '../../web/js/formen.js'), 'utf8').match(/const AUGEN_FRAG = `([\s\S]*?)`;/)[1];
const NURHUT = !!process.env.HUT; // Kopf ohne eigene Bedeckung zeigen (wie unter einem Hut aus dem Laden)
const D = (await import(pathToFileURL(path.join(here, datei)).href))[exp], namen = wer === 'alle' ? Object.keys(D) : wer.split(','), L = [], t0 = Date.now();
const posen = process.env.POSEN ? JSON.parse(fs.readFileSync(process.env.POSEN)) : {}, haltungen = (process.env.HALTUNG || '').split(',').filter(Boolean);
const ELTERN = { bow: 'handslotl', bowstring: 'handslotl', bowarrow: 'handslotl' };
function stellen(M, H) { // auf der CPU: Σ Gewicht · (Pose · Ruhe⁻¹) · Punkt
  const P = new Float32Array(M.P.length), N = new Float32Array(M.N.length), B = M.knochen.map((k) => H[k] || H[ELTERN[k]] || H.root);
  for (let i = 0; i < P.length / 3; i++) for (let q = 0; q < 3; q++) {
    const w = M.V[i * 3 + q]; if (!w) continue; const m = B[M.J[i * 3 + q]], x = M.P[i * 3], y = M.P[i * 3 + 1], z = M.P[i * 3 + 2], a = M.N[i * 3], b = M.N[i * 3 + 1], c = M.N[i * 3 + 2];
    for (let k = 0; k < 3; k++) { P[i * 3 + k] += w * (m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]); N[i * 3 + k] += w * (m[k] * a + m[4 + k] * b + m[8 + k] * c); }
  }
  return Object.assign({}, M, { P, N });
}
// Figuren aus Teilen (tiere.mjs) in Bewegung zeigen: RIG=<Schrittphase>,<Tempo 0…1>,<Aktion 0…1>, gerechnet wie rigDeform in js/crowd.js
function bewegen(M, ph0, mv, act) {
  const P = M.P.slice(), N = M.N.slice(), rot = (v, a, x) => { const c = Math.cos(a), s = Math.sin(a), [X, Y, Z] = v; return x === 0 ? [X, c * Y - s * Z, s * Y + c * Z] : x === 1 ? [c * X + s * Z, Y, c * Z - s * X] : [c * X - s * Y, s * X + c * Y, Z]; }, glatt = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < P.length / 3; i++) {
    const q = M.gelenke[M.G[i]]; if (!q || q[3] < 0.5) continue;
    const k = Math.floor(q[3] + 0.001), o = q[3] + 0.001 - k, g = M.W[i], ph = ph0 + o * Math.PI * 2, piv = q.slice(0, 3), side = piv[0] < -0.001 ? -1 : 1; let p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], n = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], a = 0, ax = 0;
    const l = Math.hypot(p[0] - piv[0], p[1] - piv[1], p[2] - piv[2]), um = (v, w, x) => rot(v.map((u, j) => u - piv[j]), w, x).map((u, j) => u + piv[j]);
    if (k === 1) { const kn = piv[1] * 0.5, b = Math.max(-Math.cos(ph), 0) * 0.95 * mv * glatt(1.3, 0.7, p[1] / kn), K = [piv[0], kn, piv[2]]; p = rot(p.map((u, j) => u - K[j]), b, 0).map((u, j) => u + K[j]); n = rot(n, b, 0); a = Math.sin(ph) * 0.62 * mv; }
    else if (k === 2) a = -Math.sin(ph) * 0.42 * mv - act * 1.25; else if (k === 3) { a = side * (Math.sin(ph - l * 1.1) * 0.95 + 0.12); ax = 2; } else if (k === 4) { a = side * (Math.sin(ph * 2 + 1.3 - l * 2.5) * (0.1 + 0.24 * mv) + act * 0.35); ax = 2; }
    else if (k === 5) { a = Math.sin(ph * 2 - l * 3) * (0.22 + 0.4 * mv); ax = 1; } else if (k === 7) a = o > 0.25 ? act * 0.5 : -act * (0.75 + o * 8); else if (k === 9) a = Math.sin(ph * 2) * 0.07 * mv + act * 0.3;
    else if (k === 11) { const s = Math.max(glatt(0.05, 0.4, mv), 0.001); p = p.map((u, j) => piv[j] + (u - piv[j]) * s); if (o > 0.25) a = (Math.sin(ph) - 0.85) * 0.28 * mv; else { a = Math.sin(ph - l * 3) * 0.4 * mv; ax = 1; } } else continue;
    p = um(p, a * g, ax); n = rot(n, a * g, ax); P.set(p, i * 3); N.set(n, i * 3);
  }
  return Object.assign({}, M, { P, N });
}
const RIG = process.env.RIG ? process.env.RIG.split('/').map((r) => r.split(',').map(Number)) : null;
for (const n of namen) {
  const t = Date.now(), F = D[n](), st = dr.split('/').map((d, i) => ({ dreiecke: +d, augen: i ? [2, 6] : [3, 14], klein: i ? 0.65 : 0 })), M = F.bauen(st, +process.env.GITTER || F.gitter || 0.022 * (F.mass || 1));
  M.forEach((m, i) => {
    const Z = F.haut && haltungen.length ? haltungen.map((h) => [h, stellen(m, (posen[F.bau] || posen)[h])]) : RIG && !F.haut ? RIG.map((r) => ['', bewegen(m, ...r)]) : [['', m]];
    for (const [h, q] of Z) L.push({ name: n + (i ? ' fern' : '') + ' ' + h, P: [...q.P], N: [...q.N], C: [...m.C], U: [...m.U], I: [...m.I].filter((e, k, A) => { const s = m.T[A[k - (k % 3)]]; return s !== 'Pfeil' && !(NURHUT ? /^Helm/.test(s) : s === 'NurHut'); }), iris: F.iris, glut: F.glut });
    console.log(n, i, 'Dreiecke', m.I.length / 3, 'Ecken', m.P.length / 3, F.haut ? 'Knochen ' + m.knochen.length : 'Gelenke ' + (m.gelenke.length - 1), Date.now() - t + ' ms');
    if (process.env.TEILE) { const z = {}; for (let k = 0; k < m.I.length; k += 3) { const s = m.A[m.I[k]] + ' ' + m.T[m.I[k]]; z[s] = (z[s] || 0) + 1; } console.log('  ', JSON.stringify(z)); }
  });
}
const S = +(process.env.GROSS || 300), V = +an, b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage({ viewport: { width: S * V, height: S * L.length } });
p.on('pageerror', (e) => console.log('FEHLER', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(m.text().slice(0, 600)));
await p.setContent('<body style="margin:0;background:#000"></body>'); await p.addScriptTag({ path: path.join(here, '../../web/js/three.min.js') });
await p.evaluate(({ L, V, S, AUGEN, kopf, ZIEL, FEST, HOCH, WINKEL }) => {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); r.setSize(S * V, S * L.length); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.autoClear = false; r.setScissorTest(true); r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; document.body.appendChild(r.domElement);
  const s = new THREE.Scene(), sun = new THREE.DirectionalLight(0xfff0d8, 2.6), hemi = new THREE.HemisphereLight(0xbfdcff, 0x6b7a3a, 1.5); sun.position.set(3, 6, 4); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3 }); sun.shadow.normalBias = 0.03; s.add(sun, hemi);
  const boden = new THREE.Mesh(new THREE.CircleGeometry(12, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x5f9440, roughness: 1 })); boden.receiveShadow = true; s.add(boden); s.background = new THREE.Color(0xa9cfe2);
  const macheMat = (iris, glut) => { const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }); mat.onBeforeCompile = (sh) => { sh.vertexShader = 'attribute vec3 auge; varying vec4 vAuge;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvAuge = vec4(auge, 0.0);'); const f = new THREE.Color(iris || 0); const h = new THREE.Color(glut || 0); sh.fragmentShader = (glut ? `#define AUGE_GLUT vec3(${h.r.toFixed(4)}, ${h.g.toFixed(4)}, ${h.b.toFixed(4)})\n` : '') + (iris ? `#define AUGE_IRIS vec3(${f.r.toFixed(4)}, ${f.g.toFixed(4)}, ${f.b.toFixed(4)})\n` : '') + 'varying vec4 vAuge; vec3 augeGlut = vec3(0.0); float augeZu = 0.0;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + AUGEN).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += augeGlut * 0.8;'); }; mat.customProgramCacheKey = () => 'i' + iris + glut; return mat; };
  const um = new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { w: { value: 0.012 } }, vertexShader: 'uniform float w; attribute vec3 color; varying vec3 c; void main(){ c = color; vec4 m = modelViewMatrix * vec4(position, 1.0); m.xyz += normalize(normalMatrix * normal) * w * (-m.z) * 0.16; gl_Position = projectionMatrix * m; }', fragmentShader: 'varying vec3 c; void main(){ gl_FragColor = vec4(c * 0.16 + vec3(0.012, 0.008, 0.02), 1.0); }' });
  L.forEach((m, i) => {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(m.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m.N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(m.C, 3)); g.setAttribute('auge', new THREE.Float32BufferAttribute(m.U, 3)); g.setIndex(m.I); g.computeBoundingBox();
    if (FEST) { if (i) g.boundingBox.copy(FEST.bb); else (FEST.bb = g.boundingBox.clone()).expandByScalar(0.35); }
    const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), R = bb.getSize(new THREE.Vector3()).length() / 2, o = new THREE.Mesh(g, macheMat(m.iris, m.glut)), u = new THREE.Mesh(g, um); o.castShadow = o.receiveShadow = true; s.add(o, u);
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100), W = WINKEL;
    for (let v = 0; v < V; v++) {
      const nah = kopf && v === 3 ? +kopf || 0.55 : 1, d = R * 4.35 * nah, a = W[v % 5], h = v === 3 && !kopf ? 0.5 : HOCH; cam.position.set(c.x + Math.sin(a) * d * Math.cos(h), c.y + Math.sin(h) * d, c.z + Math.cos(a) * d * Math.cos(h)); if (kopf && v === 3) { const y = bb.min.y + (bb.max.y - bb.min.y) * ZIEL; cam.position.y += y - c.y; cam.lookAt(c.x, y, c.z); } else cam.lookAt(c.x, c.y, c.z);
      const X = v * S, Y = (L.length - 1 - i) * S; r.setViewport(X, Y, S, S); r.setScissor(X, Y, S, S); r.clear(); r.render(s, cam);
    } s.remove(o, u);
  });
}, { L, V, S, AUGEN, kopf, ZIEL: +process.env.ZIEL || 0.6, FEST: process.env.FEST ? {} : null, HOCH: +process.env.HOCH || 0.24, WINKEL: (process.env.WINKEL || '0.45,1.55,3.5,0,-0.7').split(',').map(Number) }); await p.screenshot({ path: aus }); await b.close(); console.log('fertig', Date.now() - t0, 'ms');
