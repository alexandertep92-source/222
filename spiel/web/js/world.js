'use strict';
// Arschhero – Spielwelt: Gelände, Teiche, Gras, Bäume, Ruinen, Friedhöfe, Hindernisse, Truhen und Schreine.
// Bäume, Felsen, Ruinen, Friedhöfe, Truhen und Wolken sind KayKit-Modelle (assets/props_world.js,
// CC0, Kay Lousberg). Fehlt das Paket, baut die Welt dieselben Dinge aus einfachen Grundformen.

const W = {
  renderer: null, scene: null, camera: null,
  obstacles: [], obsGrid: null, obsCell: 8, obsN: 0,
  clouds: [], windMats: [],
};
// Ende des Nebels (m): Was weiter weg ist, hat genau die Farbe des Horizonts und wird gar nicht gezeichnet
const FOG_END = 185;

function initWorld(canvas) {
  setupRenderer(canvas);
  const scene = new THREE.Scene();
  W.scene = scene;
  scene.fog = new THREE.Fog(GFX.fogColor.clone(), 55, FOG_END);
  W.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 270);
  GFX.dotTex = softDotTexture();
  GFX.puffTex = puffTexture();
  GFX.slashTex = slashTexture();
  setupLights(scene);
  W.sky = buildSkyDome(scene);
  buildClouds();
  buildTerrain();
  buildWater();
  buildDecorations();
  buildGrass();
  if (GFX.bloom) Post.init();
}

// ---------- Hilfen für Modelle aus Grundformen ----------
function part(g, geo, material, sx, sy, sz, x, y, z, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, material);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = GFX.shadows;
  g.add(m);
  return m;
}
const box = (g, material, w, h, d, x, y, z, rx, ry, rz) => part(g, GEO.rbox, material, w, h, d, x, y, z, rx, ry, rz);
const shape = part;

// ---------- Requisiten: KayKit-Modelle aus dem Paket props_world ----------
// Jedes Requisit ist im Paket ein Knoten (Name = Schlüssel aus spiel/tools/models.config.mjs),
// darunter seine Teile mit Vertex-Farben. Props.geo() fasst die Teile zu einer Geometrie in
// Spieleinheiten zusammen (eine Geometrie = ein InstancedMesh = ein Draw Call je Requisit).
const Props = {
  PKG: 'props_world', cache: {},
  ok() { return !this.broken && typeof Assets !== 'undefined' && Assets.has(this.PKG); },
  holder(key) {
    const g = Assets.gltf[this.PKG];
    if (!g) return null;
    for (const c of g.scene.children) if (c.name === key) return c;
    return null;
  },
  // scale: Grundgröße; part/skip: nur dieses Teil (bzw. alle außer diesem), Name wie im KayKit-Original
  geo(key, scale = 1, opts = {}) {
    const id = key + '|' + scale + '|' + (opts.part || '') + '|' + (opts.skip || '');
    if (this.cache[id]) return this.cache[id];
    const h = this.holder(key);
    if (!h) throw new Error('Requisit fehlt: ' + key);
    h.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(h.matrixWorld).invert();
    const meshes = [];
    h.traverse((o) => {
      if (!o.isMesh) return;
      if (opts.part && !o.name.endsWith('__' + opts.part)) return;
      if (opts.skip && o.name.endsWith('__' + opts.skip)) return;
      meshes.push(o);
    });
    let nv = 0, ni = 0;
    for (const o of meshes) { nv += o.geometry.attributes.position.count; ni += o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    let vo = 0, io = 0;
    for (const o of meshes) {
      m.multiplyMatrices(inv, o.matrixWorld);
      nm.getNormalMatrix(m);
      const g = o.geometry, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m).multiplyScalar(scale);
        pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
        col[(vo + i) * 3] = C ? C.getX(i) : 1; col[(vo + i) * 3 + 1] = C ? C.getY(i) : 1; col[(vo + i) * 3 + 2] = C ? C.getZ(i) : 1;
      }
      const I = g.index;
      if (I) for (let i = 0; i < I.count; i++) idx[io++] = vo + I.getX(i);
      else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
      vo += P.count;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('color', new THREE.BufferAttribute(col, 3));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    out.computeBoundingBox(); out.computeBoundingSphere();
    this.cache[id] = out;
    return out;
  },
  // Farbe umfärben (z. B. lila Gratistruhe): fn(hsl) ändert h/s/l des sRGB-Farbtons
  recolor(geo, fn) {
    const g = geo.clone(), c = g.attributes.color, col = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
    for (let i = 0; i < c.count; i++) {
      col.setRGB(c.getX(i), c.getY(i), c.getZ(i));
      col.getHSL(hsl);
      if (fn(hsl)) { col.setHSL(hsl.h, hsl.s, hsl.l); c.setXYZ(i, col.r, col.g, col.b); }
    }
    return g;
  },
};

// Viele feste Teile eines Ortes (Ruine, Friedhof) zu einem einzigen Mesh zusammenbacken:
// ein Draw Call je Ort, und der ganze Ort wird außerhalb des Blickfelds übersprungen.
class SiteBatch {
  constructor() { this.items = []; }
  // ry: Drehung um y; s: Zahl oder [x, y, z]; tilt: Neigung entlang der eigenen x-Achse (Zaun am Hang)
  add(geo, x, y, z, ry, s, tint, tilt) {
    this.items.push({ geo, x, y, z, ry: ry || 0, s: s || 1, tint: tint ? tint.clone() : null, tilt: tilt || 0 });
  }
  geometry() {
    if (!this.items.length) return null;
    let nv = 0, ni = 0;
    for (const it of this.items) { const g = it.geo; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ');
    const p = new THREE.Vector3(), sc = new THREE.Vector3(), v = new THREE.Vector3();
    let vo = 0, io = 0;
    for (const it of this.items) {
      e.set(0, it.ry, it.tilt); q.setFromEuler(e);
      m.compose(p.set(it.x, it.y, it.z), q, typeof it.s === 'number' ? sc.setScalar(it.s) : sc.set(it.s[0], it.s[1], it.s[2]));
      nm.getNormalMatrix(m);
      const g = it.geo, P = g.attributes.position, N = g.attributes.normal, C = g.attributes.color, I = g.index;
      const tr = it.tint ? it.tint.r : 1, tg = it.tint ? it.tint.g : 1, tb = it.tint ? it.tint.b : 1;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m);
        pos[(vo + i) * 3] = v.x; pos[(vo + i) * 3 + 1] = v.y; pos[(vo + i) * 3 + 2] = v.z;
        v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize();
        nor[(vo + i) * 3] = v.x; nor[(vo + i) * 3 + 1] = v.y; nor[(vo + i) * 3 + 2] = v.z;
        col[(vo + i) * 3] = (C ? C.getX(i) : 1) * tr; col[(vo + i) * 3 + 1] = (C ? C.getY(i) : 1) * tg; col[(vo + i) * 3 + 2] = (C ? C.getZ(i) : 1) * tb;
      }
      if (I) for (let i = 0; i < I.count; i++) idx[io++] = vo + I.getX(i);
      else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
      vo += P.count;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
  build(material) {
    const g = this.geometry();
    if (!g) return null;
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = GFX.shadows;
    mesh.matrixAutoUpdate = false;
    W.scene.add(mesh);
    return mesh;
  }
}

// Wolken: KayKit-Wolken (je Art ein InstancedMesh) oder, ohne Modelle, Wolkenballen
function buildClouds() {
  const cloudMat = mat({ color: 0xffffff, emissive: 0xc3d3e6, emissiveIntensity: 0.5, rough: 1, vertexColors: Props.ok() });
  cloudMat.fog = false;
  const rng = mulberry32(77), puffs = [];
  W.cloudMeshes = [];
  let kinds = null;
  if (Props.ok()) {
    try { kinds = [Props.geo('cloud', 1), Props.geo('cloudSmall', 1)]; } catch (e) {
      console.warn('Welt-Modelle nicht nutzbar:', e && e.message);
      Props.broken = true;
      cloudMat.vertexColors = false;
    }
  }
  if (kinds) {
    const lists = [[], []];
    for (let i = 0; i < 22; i++) {
      const a = rng() * TAU, d = 125 + rng() * 60, k = rng() < 0.55 ? 0 : 1, s = (k ? 9 : 7.5) * (0.8 + rng() * 0.5);
      lists[k].push({ x: Math.cos(a) * d, y: 64 + rng() * 26, z: Math.sin(a) * d, ry: rng() * TAU, sx: s * 1.15, sy: s * 0.85, sz: s, sp: 0.6 + (i % 5) * 0.2 });
    }
    kinds.forEach((geo, k) => {
      const m = new THREE.InstancedMesh(geo, cloudMat, lists[k].length);
      m.frustumCulled = false;
      W.scene.add(m);
      W.cloudMeshes.push({ mesh: m, puffs: lists[k] });
    });
    moveClouds(0);
    return;
  }
  for (let i = 0; i < 16; i++) {
    const n = 4 + Math.floor(rng() * 4);
    const a = rng() * TAU, d = 120 + rng() * 60;
    const cx = Math.cos(a) * d, cy = 62 + rng() * 25, cz = Math.sin(a) * d;
    for (let k = 0; k < n; k++) {
      const s = 8 + rng() * 9;
      puffs.push({ x: cx + (k - n / 2) * 7 + rng() * 4, y: cy + (rng() - 0.3) * 4, z: cz + (rng() - 0.5) * 8, ry: 0, sx: s * 1.3, sy: s * 0.75, sz: s, sp: 0.6 + (i % 5) * 0.2 });
    }
  }
  const m = new THREE.InstancedMesh(GEO.ball2, cloudMat, puffs.length);
  m.frustumCulled = false;
  W.scene.add(m);
  W.cloudMeshes.push({ mesh: m, puffs });
  moveClouds(0);
}
// Wolken ziehen langsam; in den Puffer kommen nur die, die gerade im Sichtfeld sind (im Spiel blickt die
// Kamera meist schräg nach unten – dann oft keine einzige).
const _cloudBox = new Float32Array(6);
function moveClouds(dt) {
  const cms = W.cloudMeshes;
  if (!cms) return;
  const d = Instancer.dummy, B = _cloudBox;
  for (const c of cms) {
    const m = c.mesh, list = c.puffs;
    if (!c.r) { if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere(); c.r = m.geometry.boundingSphere.radius; }
    let n = 0;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      p.x += p.sp * dt;
      if (p.x > 200) p.x = -200;
      if (GFX.cullReady) {
        const r = c.r * Math.max(p.sx, p.sy, p.sz);
        B[0] = p.x - r; B[1] = p.y - r; B[2] = p.z - r; B[3] = p.x + r; B[4] = p.y + r; B[5] = p.z + r;
        if (!boxInView(B, 0, 0)) continue;
      }
      d.position.set(p.x, p.y, p.z); d.rotation.set(0, p.ry, 0); d.scale.set(p.sx, p.sy, p.sz);
      d.updateMatrix();
      m.setMatrixAt(n++, d.matrix);
    }
    m.count = n;
    m.visible = n > 0;
    if (n) m.instanceMatrix.needsUpdate = true;
  }
}
// ---------- Gelände ----------
function groundColor(x, y, z, ny, c) {
  const WL = CONFIG.WATER_LEVEL;
  const n1 = Math.sin(x * 0.07 + Math.cos(z * 0.05) * 2.2) * 0.5 + 0.5;
  const n2 = Math.sin(z * 0.13 - x * 0.04 + Math.sin(x * 0.09)) * 0.5 + 0.5;
  c.setRGB(0, 0, 0);
  const deep = TC.grassDeep, mid = TC.grassMid, light = TC.grassLight;
  c.copy(deep).lerp(mid, n1);
  c.lerp(light, smoothstep(0.5, 4.5, y) * 0.65 + n2 * 0.15);
  // Gras-Flecken im Kleinen: dunklere Büschel und sonnige Stellen
  const n3 = Math.sin(x * 0.29 + Math.sin(z * 0.21) * 1.7) * Math.sin(z * 0.26 + Math.cos(x * 0.17) * 1.4);
  if (n3 > 0.25) c.lerp(TC.grassShade, smoothstep(0.25, 0.85, n3) * 0.4);
  else if (n3 < -0.35) c.lerp(TC.grassSun, smoothstep(-0.35, -0.9, n3) * 0.35);
  if (Math.sin(x * 0.19) * Math.sin(z * 0.17) > 0.62) c.lerp(TC.meadow, 0.45);
  // ausgetretene Erdflecken
  const n4 = Math.sin(x * 0.083 + Math.cos(z * 0.061) * 2.9) * Math.cos(z * 0.077 - Math.sin(x * 0.052) * 2.3);
  const inside = Math.max(Math.abs(x), Math.abs(z)) < CONFIG.MAP_HALF;
  if (n4 > 0.78 && inside) c.lerp(TC.dirtDark, smoothstep(0.78, 0.95, n4) * 0.7);
  const d = Math.hypot(x, z);
  if (d < 8) c.lerp(TC.dirt, 0.45 * smoothstep(8, 3, d));
  // Trampelpfade mit dunklerem Rand
  const path = Math.min(Math.abs(Math.sin(x * 0.035) * 30 - z), Math.abs(Math.cos(z * 0.029) * 38 + 12 - x));
  if (path < 3.4 && inside) {
    c.lerp(TC.grassShade, 0.35 * smoothstep(3.4, 2.4, path) * smoothstep(1.2, 2.2, path));
    c.lerp(TC.dirt, 0.8 * smoothstep(2.4, 0.8, path));
  }
  if (y < WL + 0.45) c.lerp(TC.sand, smoothstep(WL + 0.45, WL + 0.05, y));
  if (y < WL - 0.1) c.lerp(TC.lakeBed, smoothstep(WL - 0.1, WL - 0.8, y));
  c.lerp(TC.rock, smoothstep(0.86, 0.7, ny) * 0.9);
  const e = Math.max(Math.abs(x), Math.abs(z));
  c.lerp(TC.rock, smoothstep(CONFIG.MAP_HALF + 14, CONFIG.MAP_HALF + 26, e) * 0.6);
  if (y > 15) c.lerp(TC.snow, smoothstep(15, 19, y));
  return c;
}
const TC = {
  grassDeep: new THREE.Color(0x3f8f34), grassMid: new THREE.Color(0x5cad3f), grassLight: new THREE.Color(0x92cc55),
  grassShade: new THREE.Color(0x2f7a32), grassSun: new THREE.Color(0xa6d65e), dirtDark: new THREE.Color(0x9a7448),
  meadow: new THREE.Color(0xb8cf5c), dirt: new THREE.Color(0xc59a62), sand: new THREE.Color(0xe2cf96),
  lakeBed: new THREE.Color(0x6f8a5a), rock: new THREE.Color(0x8f8a7e), snow: new THREE.Color(0xf4f7fb),
};

// Gelände in 7×7 Stücken zu je 32×32 Zellen (1,25 m) mit drei Auflösungen: in der Nähe der Kamera voll,
// weiter weg nur jede zweite bzw. vierte Gitterlinie. Stücke außerhalb des Sichtfelds oder hinter dem
// Nebel werden gar nicht gezeichnet. Jedes Stück hat am Rand eine „Schürze“ (senkrechter Streifen nach
// unten), damit zwischen Stücken verschiedener Auflösung keine Ritzen aufgehen. Normalen kommen aus
// Höhenunterschieden, darum gibt es an den Nähten keine Kanten.
function buildTerrain() {
  const half = CONFIG.WORLD_HALF, seg = 224, N = 7, cs = seg / N, n1 = cs + 1, cell = (half * 2) / seg;
  const SKIRT = 2.5, nv = n1 * n1 + 4 * n1;
  const m = mat({ vertexColors: true, map: groundDetailTexture(), rough: 0.96 });
  const c = new THREE.Color(), e = cell;
  // Randpunkt t der Seite (0 Süd, 1 Nord, 2 West, 3 Ost) im Gitter und seine Kopie unten an der Schürze
  const edge = (side, t) => (side === 0 ? t : side === 1 ? cs * n1 + t : side === 2 ? t * n1 : t * n1 + cs);
  const skirt = (side, t) => n1 * n1 + side * n1 + t;
  // Dreiecke je Auflösung (Schrittweite 1, 2, 4), für alle Stücke gleich
  const lodIndex = [1, 2, 4].map((st) => {
    const idx = [];
    for (let j = 0; j < cs; j += st) {
      for (let i = 0; i < cs; i += st) {
        const a = j * n1 + i, b = (j + st) * n1 + i, cc = (j + st) * n1 + i + st, d = j * n1 + i + st;
        idx.push(a, b, d, b, cc, d);
      }
    }
    for (let side = 0; side < 4; side++) {
      const ccw = side === 0 || side === 3; // so zeigt die Vorderseite jeweils nach außen
      for (let t = 0; t < cs; t += st) {
        const e0 = edge(side, t), e1 = edge(side, t + st), s0 = skirt(side, t), s1 = skirt(side, t + st);
        if (ccw) idx.push(e0, e1, s0, e1, s1, s0); else idx.push(e0, s0, e1, e1, s0, s1);
      }
    }
    return new THREE.BufferAttribute(new Uint16Array(idx), 1);
  });
  W.terrainChunks = [];
  for (let cz = 0; cz < N; cz++) {
    for (let cx = 0; cx < N; cx++) {
      const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), uv = new Float32Array(nv * 2);
      let yMin = 1e9, yMax = -1e9;
      for (let j = 0; j <= cs; j++) {
        for (let i = 0; i <= cs; i++) {
          const gi = cx * cs + i, gj = cz * cs + j, k = j * n1 + i;
          const x = -half + gi * cell, z = -half + gj * cell, y = groundHeight(x, z);
          let nx = groundHeight(x - e, z) - groundHeight(x + e, z), ny = 2 * e, nz = groundHeight(x, z - e) - groundHeight(x, z + e);
          const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
          pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
          nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
          uv[k * 2] = gi / seg; uv[k * 2 + 1] = 1 - gj / seg;
          groundColor(x, y, z, ny, c);
          const gid = gj * (seg + 1) + gi; // Index im ganzen Feld: Farbrauschen läuft über die Nähte weiter
          const v = 0.96 + (((Math.sin(gid * 12.9898) * 43758.5453) % 1) + 1) % 1 * 0.06;
          col[k * 3] = c.r * v; col[k * 3 + 1] = c.g * v; col[k * 3 + 2] = c.b * v;
          yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
        }
      }
      // Schürze: Kopie der Randpunkte, tiefer gesetzt (gleiche Normale und Farbe wie der Rand)
      for (let side = 0; side < 4; side++) {
        for (let t = 0; t <= cs; t++) {
          const from = edge(side, t), to = skirt(side, t);
          for (let q = 0; q < 3; q++) { pos[to * 3 + q] = pos[from * 3 + q]; nor[to * 3 + q] = nor[from * 3 + q]; col[to * 3 + q] = col[from * 3 + q]; }
          pos[to * 3 + 1] -= SKIRT;
          uv[to * 2] = uv[from * 2]; uv[to * 2 + 1] = uv[from * 2 + 1];
        }
      }
      // Die Auflösung wechselt nur den Index (alle drei Index-Puffer teilen sich alle Stücke)
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      geo.setIndex(lodIndex[0]);
      geo.computeBoundingSphere();
      const x0 = -half + cx * cs * cell, z0 = -half + cz * cs * cell;
      const mesh = new THREE.Mesh(geo, m);
      mesh.receiveShadow = GFX.shadows;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false; // eigenes Culling in updateTerrainCull
      mesh.userData.lod = { idx: lodIndex, level: 0, box: new Float32Array([x0, yMin - SKIRT, z0, x0 + cs * cell, yMax, z0 + cs * cell]) };
      W.scene.add(mesh);
      W.terrainChunks.push(mesh);
    }
  }
  W.terrain = W.terrainChunks[0];
}
// Je Bild: Stücke außerhalb des Sichtfelds ausblenden, die übrigen je nach Abstand zur Kamera fein oder grob.
// Gröber wird ein Stück erst 4 m hinter der Grenze, damit es an der Grenze nicht hin- und herspringt.
// Im allerersten Bild (hinter dem Ladebildschirm) sind alle Stücke sichtbar: So liegen alle schon auf der
// Grafikkarte, und später kommt nichts mehr dazu.
function updateTerrainCull() {
  const ch = W.terrainChunks;
  if (!ch) return;
  const cx = GFX.camPos.x, cz = GFX.camPos.z, near = GFX.hq ? 34 : 18, mid = GFX.hq ? 80 : 56, far = FOG_END + 6;
  const all = !W.terrainShown;
  W.terrainShown = true;
  for (let i = 0; i < ch.length; i++) {
    const mesh = ch[i], L = mesh.userData.lod, b = L.box;
    const dx = Math.max(b[0] - cx, 0, cx - b[3]), dz = Math.max(b[2] - cz, 0, cz - b[5]), d = Math.sqrt(dx * dx + dz * dz);
    const vis = all || (d < far && boxInView(b, 0, 1));
    mesh.visible = vis;
    if (!vis) continue;
    let lv = d < near ? 0 : d < mid ? 1 : 2;
    if (lv > L.level) {
      const h = 4;
      lv = d < near + h ? 0 : d < mid + h ? 1 : 2;
      if (lv < L.level) lv = L.level;
    }
    if (lv !== L.level) { L.level = lv; mesh.geometry.setIndex(L.idx[lv]); }
  }
}

// ---------- Teiche ----------
function buildWater() {
  const WL = CONFIG.WATER_LEVEL, H = CONFIG.MAP_HALF + 6, cell = 1.6;
  const n = Math.ceil((H * 2) / cell);
  const pos = [], depth = [], idx = [];
  const vid = new Map();
  const vert = (i, j) => {
    const k = i * (n + 1) + j;
    if (vid.has(k)) return vid.get(k);
    const x = -H + i * cell, z = -H + j * cell;
    pos.push(x, WL, z); depth.push(WL - groundHeight(x, z));
    vid.set(k, pos.length / 3 - 1);
    return pos.length / 3 - 1;
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const x = -H + i * cell, z = -H + j * cell;
      const lo = Math.min(groundHeight(x, z), groundHeight(x + cell, z), groundHeight(x, z + cell), groundHeight(x + cell, z + cell));
      if (lo > WL + 0.05) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  }
  if (!idx.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setIndex(idx);
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, { uTime: GFX.timeUniform, sunDir: { value: GFX.sunDir } }),
    vertexShader: `attribute float depth; varying float vDepth; varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main(){ vDepth = depth; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    // Tiefe färbt (türkis am Ufer, tiefblau in der Mitte), Fresnel spiegelt den Himmel,
    // Sonnenglitzern und ein wandernder Schaumsaum am Ufer. Auf Niedrig ohne Glitzer/zweite Welle.
    fragmentShader: `uniform float uTime; uniform vec3 sunDir; varying float vDepth; varying vec3 vWorld;
      #include <fog_pars_fragment>
      void main(){
        float d = vDepth;
        if (d < -0.02) discard;
        vec3 shallow = vec3(0.12, 0.62, 0.62), deep = vec3(0.02, 0.17, 0.34);
        vec3 c = mix(shallow, deep, smoothstep(0.0, 1.3, d));
        float w1 = sin(vWorld.x * 0.9 + uTime * 1.3) * sin(vWorld.z * 0.8 - uTime * 1.1);
        float w2 = sin((vWorld.x + vWorld.z) * 1.7 + uTime * 2.1) * 0.5;
        ${GFX.hq ? 'w2 += sin(vWorld.x * 3.1 - vWorld.z * 2.3 + uTime * 3.4) * 0.25;' : ''}
        vec3 n = normalize(vec3((w1 + w2) * 0.09, 1.0, (w1 - w2) * 0.07));
        vec3 v = normalize(cameraPosition - vWorld);
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        c = mix(c, vec3(0.42, 0.66, 0.9), fres * 0.55);
        // Wellenkämme etwas heller
        c += vec3(0.05, 0.08, 0.08) * smoothstep(0.35, 1.0, w1 + w2);
        float spec = pow(max(dot(reflect(-sunDir, n), v), 0.0), 120.0);
        c += vec3(1.0, 0.92, 0.75) * spec * 2.2;
        ${GFX.hq ? `float glit = sin(vWorld.x * 7.3 + uTime * 2.9) * sin(vWorld.z * 6.1 - uTime * 2.3) * sin((vWorld.x - vWorld.z) * 4.7 + uTime * 1.7);
        c += vec3(1.0, 0.97, 0.88) * smoothstep(0.82, 0.98, glit) * (0.35 + fres);` : ''}
        // Schaum: dichter Saum direkt am Ufer und eine zweite, wandernde Linie dahinter
        float wob = sin(uTime * 2.2 + vWorld.x * 2.1 + vWorld.z * 1.4);
        float foam = smoothstep(0.16, 0.0, d) * (0.7 + 0.3 * wob);
        float band = fract(d * 2.6 - uTime * 0.35);
        foam = max(foam, smoothstep(0.1, 0.0, abs(band - 0.5) - 0.06) * smoothstep(0.55, 0.12, d) * (0.45 + 0.2 * wob));
        c = mix(c, vec3(0.95, 0.98, 1.0), foam * 0.85);
        float a = mix(0.55, 0.9, smoothstep(0.0, 0.9, d));
        gl_FragColor = vec4(c, max(a, foam) * smoothstep(-0.02, 0.04, d));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.renderOrder = 3;
  W.scene.add(mesh);
  W.water = mesh;
}
function inWater(x, z) { return groundHeight(x, z) < CONFIG.WATER_LEVEL - 0.05; }

// ---------- Gras: wandert mit dem Spieler mit, wiegt sich im Wind, weicht aus ----------
function buildGrass() {
  const count = QUALITY[Settings.quality].grass;
  if (!count) return;
  const size = Settings.quality === 'high' ? 58 : 48;
  const blade = new THREE.BufferGeometry();
  const bw = 0.11;
  const bp = [-bw, 0, 0, bw, 0, 0, -bw * 0.8, 0.4, 0, bw * 0.8, 0.4, 0, -bw * 0.45, 0.75, 0, bw * 0.45, 0.75, 0, 0, 1, 0];
  blade.setAttribute('position', new THREE.Float32BufferAttribute(bp, 3));
  blade.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4, 4, 3, 5, 4, 5, 6]);
  const geo = new THREE.InstancedBufferGeometry();
  geo.index = blade.index;
  geo.setAttribute('position', blade.attributes.position);
  const off = new Float32Array(count * 2), scl = new Float32Array(count), ang = new Float32Array(count), tint = new Float32Array(count);
  const rng = mulberry32(99);
  let i = 0;
  while (i < count) {
    const cx = rng() * size, cz = rng() * size, n = 4 + Math.floor(rng() * 8), cr = 0.4 + rng() * 0.9, t = rng();
    for (let k = 0; k < n && i < count; k++, i++) {
      const a = rng() * TAU, r = Math.sqrt(rng()) * cr;
      off[i * 2] = cx + Math.cos(a) * r; off[i * 2 + 1] = cz + Math.sin(a) * r;
      scl[i] = 0.32 + rng() * 0.32; ang[i] = rng() * Math.PI; tint[i] = clamp(t + (rng() - 0.5) * 0.3, 0, 1);
    }
  }
  geo.setAttribute('aOffset', new THREE.InstancedBufferAttribute(off, 2));
  geo.setAttribute('aScale', new THREE.InstancedBufferAttribute(scl, 1));
  geo.setAttribute('aAngle', new THREE.InstancedBufferAttribute(ang, 1));
  geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 1));
  geo.instanceCount = count;
  const glslGround = `
    float groundH(vec2 p) {
      float x = p.x, z = p.y;
      float h = sin(x * 0.045) * cos(z * 0.05) * 2.4 + sin(x * 0.11 + 1.3) * sin(z * 0.09 + 0.7) * 1.1
        + sin((x + z) * 0.024) * 1.6 + cos(x * 0.021 - z * 0.033) * 1.4;
      h *= 0.25 + 0.75 * smoothstep(5.0, 26.0, length(p));
      float e = max(abs(x), abs(z));
      h += smoothstep(${(CONFIG.MAP_HALF - 2).toFixed(1)}, ${(CONFIG.MAP_HALF + 30).toFixed(1)}, e) * 20.0;
      float wl = ${CONFIG.WATER_LEVEL.toFixed(2)};
      if (h < wl) h = wl - (wl - h) * 0.3;
      return h;
    }`;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, {
      uTime: GFX.timeUniform, uCenter: { value: new THREE.Vector2() }, uPlayer: { value: new THREE.Vector3(0, -99, 0) },
      uSize: { value: size }, uLight: { value: 1.0 },
    }),
    vertexShader: `uniform float uTime; uniform vec2 uCenter; uniform vec3 uPlayer; uniform float uSize;
      attribute vec2 aOffset; attribute float aScale; attribute float aAngle; attribute float aTint;
      varying float vH; varying float vTint; varying float vShade;
      #include <fog_pars_vertex>
      ${glslGround}
      void main(){
        vec2 rel = mod(aOffset - uCenter + uSize * 0.5, uSize) - uSize * 0.5;
        vec2 wp = uCenter + rel;
        float fade = smoothstep(uSize * 0.5, uSize * 0.5 - 7.0, length(rel));
        fade *= smoothstep(1.0, 2.6, abs(sin(wp.x * 0.035) * 30.0 - wp.y));
        fade *= smoothstep(6.0, 11.0, length(wp));
        float gh = groundH(wp);
        fade *= smoothstep(${(CONFIG.WATER_LEVEL + 0.1).toFixed(2)}, ${(CONFIG.WATER_LEVEL + 0.5).toFixed(2)}, gh);
        fade *= step(max(abs(wp.x), abs(wp.y)), ${(CONFIG.MAP_HALF + 3).toFixed(1)});
        float h = aScale * fade;
        float c = cos(aAngle), s = sin(aAngle);
        vec3 p = vec3(position.x * c * (0.4 + fade * 0.6), position.y * h, position.x * s * (0.4 + fade * 0.6));
        float bend = position.y * position.y;
        float wind = sin(uTime * 1.7 + wp.x * 0.33 + wp.y * 0.21) * 0.6 + sin(uTime * 3.3 + wp.x * 0.8) * 0.2;
        p.x += wind * 0.22 * bend * h;
        p.z += wind * 0.08 * bend * h;
        vec2 away = wp - uPlayer.xz; float ad = length(away);
        float push = smoothstep(1.3, 0.15, ad) * step(uPlayer.y - gh, 1.2);
        p.xz += (away / max(ad, 0.001)) * push * 0.5 * bend * h;
        p.y *= 1.0 - push * 0.45;
        vec3 world = vec3(wp.x, gh - 0.02, wp.y) + p;
        vH = position.y; vTint = aTint; vShade = 0.85 + 0.15 * sin(wp.x * 0.07 + cos(wp.y * 0.05) * 2.2);
        vec4 mvPosition = viewMatrix * vec4(world, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uLight; varying float vH; varying float vTint; varying float vShade;
      #include <fog_pars_fragment>
      void main(){
        vec3 base = mix(vec3(0.035, 0.14, 0.02), vec3(0.06, 0.2, 0.025), vTint);
        vec3 tip = mix(vec3(0.15, 0.4, 0.05), vec3(0.28, 0.5, 0.07), vTint);
        vec3 c = mix(base, tip, smoothstep(0.0, 1.0, vH)) * uLight * vShade;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geo, m);
  mesh.frustumCulled = false;
  W.scene.add(mesh);
  W.grass = mesh;
}
function updateGrass(x, z, py) {
  if (!W.grass) return;
  const u = W.grass.material.uniforms;
  u.uCenter.value.set(x, z);
  u.uPlayer.value.set(x, py, z);
}

// ---------- Hindernisse ----------
function addObstacle(x, z, r, h) { W.obstacles.push({ x, z, r, h }); }

// Jedes Hindernis steht in allen Zellen, die sein Kreis plus Rand (größter Objektradius) berührt –
// so findet auch ein Objekt am Zellrand alle Hindernisse, die es berührt.
// Sperrflächen (h < 0) halten niemanden auf und stehen nicht im Raster.
const OBS_MARGIN = 1.6;
function buildObstacleGrid() {
  const cell = W.obsCell, n = Math.ceil((CONFIG.WORLD_HALF * 2) / cell);
  W.obsN = n;
  W.obsGrid = Array.from({ length: n * n }, () => []);
  W.obstacles.forEach((o, idx) => {
    if (o.h < 0) return;
    const R = o.r + OBS_MARGIN;
    const x0 = Math.floor((o.x - R + CONFIG.WORLD_HALF) / cell), x1 = Math.floor((o.x + R + CONFIG.WORLD_HALF) / cell);
    const z0 = Math.floor((o.z - R + CONFIG.WORLD_HALF) / cell), z1 = Math.floor((o.z + R + CONFIG.WORLD_HALF) / cell);
    for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
      if (gx >= 0 && gz >= 0 && gx < n && gz < n) W.obsGrid[gz * n + gx].push(idx);
    }
  });
}

// Schiebt ein Objekt (x, z, Radius) aus Bäumen und Felsen heraus.
// feet: Höhe der Füße über dem Boden; wer höher springt als ein Fels, fliegt drüber.
function pushOutOfObstacles(o, radius, feet) {
  const cell = W.obsCell, n = W.obsN;
  const gx = Math.floor((o.x + CONFIG.WORLD_HALF) / cell), gz = Math.floor((o.z + CONFIG.WORLD_HALF) / cell);
  if (gx < 0 || gz < 0 || gx >= n || gz >= n) return false;
  const list = W.obsGrid[gz * n + gx];
  let hit = false;
  for (let i = 0; i < list.length; i++) {
    const ob = W.obstacles[list[i]];
    if (feet > ob.h) continue;
    const dx = o.x - ob.x, dz = o.z - ob.z, rr = ob.r + radius;
    const d2 = dx * dx + dz * dz;
    if (d2 < rr * rr && d2 > 1e-6) {
      const d = Math.sqrt(d2), push = (rr - d) / d;
      o.x += dx * push; o.z += dz * push; hit = true;
    }
  }
  return hit;
}

function obstacleFree(x, z, r) {
  for (const o of W.obstacles) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return false;
  return true;
}

// ---------- Deko ----------
// Jede Deko-Art (Kiefer, Fels, Busch …) ist ein einziges InstancedMesh – ein Draw Call je Art.
// Gezeichnet wird aber nur, was in Sicht ist: Die Exemplare liegen nach 20-m-Kacheln sortiert im Puffer,
// und in den Puffer kommen nur Kacheln im Sichtfeld und in Reichweite der Art (Blumen, Pilze und Schilf
// nur in der Nähe, Büsche und Felsen mittelweit, Bäume bis in den Nebel). Neu befüllt wird erst, wenn eine
// gebrauchte Kachel fehlt – dann mit Reserve (größeres Sichtfeld und Reichweite), damit das selten passiert.
// Kleines und Mittleres wird beim Befüllen einzeln nach Abstand ausgelesen und schrumpft vor der Grenze
// weich weg (addWind); Büsche haben für die Ferne eine gröbere Fassung.
// Schatten werfen nur die Exemplare in der Nähe des Spielers (eigene Kopie, die regelmäßig neu
// befüllt wird und nur im Schattenbild gezeichnet wird). Weiche Bodenschatten (Kontaktschatten)
// liegen unter allen Bäumen, Felsen und Ruinen – auch auf „Niedrig“, wo es keine Schattenkarte gibt.
const DECO_TILE = 20;
const Deco = { types: [], lastX: 1e9, lastZ: 1e9, blobs: [], glows: [], sites: [], blobMesh: null, ranges: [], tileBox: null, nt: 0 };
// Reichweiten der Deko (m Abstand zur Kamera, waagerecht): klein (Blumen, Pilze, Schilf, Seerosen),
// mittel (Büsche, Felsen, Stümpfe), weit (Bäume, Säulen): bis zum Ende des Nebels – dahinter hätten sie
// ohnehin genau die Farbe des Horizonts.
function decoReach(kind) {
  const low = !GFX.hq;
  if (kind === 'klein') return low ? 36 : 50;
  if (kind === 'mittel') return low ? 78 : 100;
  return FOG_END + 8;
}
// lod: { geo, dist } – gröbere Fassung für Kacheln, die weiter als dist (m) von der Kamera liegen
function decoMesh(geo, material, cap, shadow, reach, lod) {
  const t = { geo, material, cap, shadow: shadow && GFX.shadows, items: [], count: 0, shadowMesh: null, mesh: null, far: reach || decoReach('weit'), lod: lod || null, lodMesh: null };
  Deco.types.push(t);
  return t;
}
function decoAdd(t, x, y, z, ry, sx, sy, sz, color) {
  if (t.count >= t.cap) return;
  t.items.push({ x, y, z, ry, sx, sy, sz, c: color ? color.clone() : null });
  t.count++;
}
function decoFill(m, list) {
  const d = Instancer.dummy;
  list.forEach((it, i) => {
    d.position.set(it.x, it.y, it.z); d.rotation.set(0, it.ry, 0); d.scale.set(it.sx, it.sy, it.sz);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
    if (it.c) m.setColorAt(i, it.c);
  });
  m.count = list.length;
  m.instanceMatrix.needsUpdate = true;
  if (m.instanceColor) m.instanceColor.needsUpdate = true;
}
// Kontaktschatten: weicher dunkler Fleck unter einem Objekt (r = Radius, a = Stärke 0…1)
function decoBlob(x, z, r, a) {
  if (groundHeight(x, z) < CONFIG.WATER_LEVEL + 0.05) return;
  Deco.blobs.push(x, z, r, a);
}
// Leuchtpunkt an einem festen Ort (Laterne, Kürbis), wird nahe beim Spieler jedes Bild gezeichnet
function decoGlow(x, y, z, size, color, a, flicker) {
  const c = new THREE.Color(color);
  Deco.glows.push({ x, y, z, size, r: c.r, g: c.g, b: c.b, a, flicker: flicker || 0, ph: Math.random() * 10 });
}
function finalizeDeco() {
  const WH = CONFIG.WORLD_HALF, nt = Math.ceil((WH * 2) / DECO_TILE), NT = nt * nt;
  const box = new Float32Array(NT * 6);
  for (let i = 0; i < NT; i++) { box.fill(1e9, i * 6, i * 6 + 3); box.fill(-1e9, i * 6 + 3, i * 6 + 6); }
  Deco.nt = nt; Deco.tileBox = box; Deco.ranges = [];
  const cellOf = (v) => clamp(Math.floor((v + WH) / DECO_TILE), 0, nt - 1);
  for (const t of Deco.types) {
    if (!t.items.length) continue;
    // nach Kacheln sortieren; Kachel-Quader wachsen um die Ausmaße jedes Exemplars
    if (!t.geo.boundingBox) t.geo.computeBoundingBox();
    const bb = t.geo.boundingBox, rad = Math.max(-bb.min.x, bb.max.x, -bb.min.z, bb.max.z);
    for (const it of t.items) {
      it.tile = cellOf(it.z) * nt + cellOf(it.x);
      const o = it.tile * 6, r = rad * Math.max(it.sx, it.sz);
      box[o] = Math.min(box[o], it.x - r); box[o + 1] = Math.min(box[o + 1], it.y + bb.min.y * it.sy); box[o + 2] = Math.min(box[o + 2], it.z - r);
      box[o + 3] = Math.max(box[o + 3], it.x + r); box[o + 4] = Math.max(box[o + 4], it.y + bb.max.y * it.sy); box[o + 5] = Math.max(box[o + 5], it.z + r);
    }
    t.items.sort((a, b) => a.tile - b.tile);
    const start = t.start = new Int32Array(NT + 1);
    for (const it of t.items) start[it.tile + 1]++;
    for (let i = 0; i < NT; i++) start[i + 1] += start[i];
    const m = new THREE.InstancedMesh(t.geo, t.material, t.items.length);
    decoFill(m, t.items);
    // Vorrat aller Exemplare (sortiert); in den Puffer des Meshes kommt nur, was gerade gebraucht wird
    t.allM = m.instanceMatrix.array.slice();
    t.allC = m.instanceColor ? m.instanceColor.array.slice() : null;
    m.frustumCulled = false; // eigenes Culling über die Kacheln
    m.castShadow = false;
    W.scene.add(m);
    t.mesh = m;
    if (t.lod) {
      const lm = new THREE.InstancedMesh(t.lod.geo, t.material, t.items.length);
      decoFill(lm, t.items);
      lm.frustumCulled = false; lm.castShadow = false;
      W.scene.add(lm);
      t.lodMesh = lm;
    }
    let R = null;
    for (const r of Deco.ranges) if (r.far === t.far) R = r;
    if (!R) {
      // fine: kurze Reichweite – dann zählt beim Befüllen jedes Exemplar einzeln (Kacheln sind dafür zu grob),
      // und nach ein paar Metern Kamerafahrt wird neu befüllt
      R = { far: t.far, keep: new Uint8Array(NT), full: new Uint8Array(NT), lodDist: 0, types: [], need: true, margin: Math.min(14, Math.max(6, t.far * 0.1)), fine: t.far < 150, fx: 0, fz: 0 };
      Deco.ranges.push(R);
    }
    if (t.lod) R.lodDist = Math.max(R.lodDist, t.lod.dist);
    R.types.push(t);
    if (t.shadow) {
      const sm = new THREE.InstancedMesh(t.geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }), 140);
      sm.castShadow = true; sm.frustumCulled = false; sm.count = 0; sm.visible = false;
      W.scene.add(sm);
      t.shadowMesh = sm;
    }
  }
  // Die Schattenwerfer-Kopien gehören nur ins Schattenbild. three.js sammelt beim Zeichnen zuerst, was ins
  // Hauptbild kommt (dabei sind sie unsichtbar), und zeichnet danach die Schattenkarte. Dieser Schalter
  // steht hinter ihnen in der Szene und wird beim Sammeln wie ein LOD „aktualisiert“ – genau dann macht er
  // sie sichtbar. Nach dem Bild (und vor jedem neuen) sind sie wieder unsichtbar.
  if (GFX.shadows && !Deco.casterSwitch) {
    const sw = new THREE.Object3D();
    sw.isLOD = true; sw.autoUpdate = true;
    sw.update = () => { for (const t of Deco.types) if (t.shadowMesh) t.shadowMesh.visible = t.shadowMesh.count > 0; };
    W.scene.add(sw);
    W.scene.onAfterRender = hideDecoCasters;
    Deco.casterSwitch = sw;
  }
  buildBlobs();
}
function buildBlobs() {
  const B = Deco.blobs, n = B.length / 4;
  if (!n) return;
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
  const strength = new Float32Array(n);
  geo.setAttribute('aStrength', new THREE.InstancedBufferAttribute(strength, 1));
  // Kontaktschatten verschwinden weich vor der Reichweite von Büschen und Felsen (sonst lägen weit weg
  // dunkle Flecken ohne Busch); unter Bäumen fällt das im Nebel nicht auf.
  const fade = decoReach('mittel');
  const m = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, { uAmount: { value: GFX.shadows ? 0.42 : 0.6 }, uFade: { value: new THREE.Vector2(fade - 14, fade - 2) } }),
    vertexShader: `attribute float aStrength; uniform vec2 uFade; varying vec2 vUv; varying float vA;
      #include <fog_pars_vertex>
      void main(){
        vUv = position.xz;
        vA = aStrength * (1.0 - smoothstep(uFade.x, uFade.y, distance(instanceMatrix[3].xz, cameraPosition.xz)));
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uAmount; varying vec2 vUv; varying float vA;
      #include <fog_pars_fragment>
      void main(){
        float d = dot(vUv, vUv);
        float a = (1.0 - smoothstep(0.0, 1.0, d)) * vA * uAmount;
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor = vec4(0.06, 0.08, 0.04, a);
      }`,
  });
  const mesh = new THREE.InstancedMesh(geo, m, n);
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const x = B[i * 4], z = B[i * 4 + 1], r = B[i * 4 + 2];
    const e = 0.6, hx = groundHeight(x + e, z) - groundHeight(x - e, z), hz = groundHeight(x, z + e) - groundHeight(x, z - e);
    nrm.set(-hx, 2 * e, -hz).normalize();
    q.setFromUnitVectors(_up, nrm);
    mt.compose(p.set(x, groundHeight(x, z) + 0.07, z), q, s.set(r, 1, r));
    mesh.setMatrixAt(i, mt);
    strength[i] = B[i * 4 + 3];
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = 1;
  W.scene.add(mesh);
  Deco.blobMesh = mesh;
}
// Je Bild: Fehlt einer Reichweite eine Kachel, die jetzt im Sichtfeld liegt, wird sie neu befüllt.
function updateDecoCull() {
  const ranges = Deco.ranges, box = Deco.tileBox;
  if (!box || !ranges.length) return;
  const NT = Deco.nt * Deco.nt, cx = GFX.camPos.x, cz = GFX.camPos.z;
  for (let ti = 0; ti < NT; ti++) {
    const o = ti * 6;
    if (box[o] > box[o + 3]) continue; // leere Kachel
    const dx = Math.max(box[o] - cx, 0, cx - box[o + 3]), dz = Math.max(box[o + 2] - cz, 0, cz - box[o + 5]), d2 = dx * dx + dz * dz;
    let vis = -1;
    for (let r = 0; r < ranges.length; r++) {
      const R = ranges[r];
      if (R.need) continue;
      if (R.fine && (cx - R.fx) ** 2 + (cz - R.fz) ** 2 > R.margin * R.margin * 0.25) { R.need = true; continue; }
      // schon da – aber vielleicht nur grob, obwohl die Kamera inzwischen nahe ist
      if (R.keep[ti]) { if (!R.full[ti] && d2 < R.lodDist * R.lodDist) R.need = true; continue; }
      if (d2 > R.far * R.far) continue;
      if (vis < 0) vis = boxInView(box, o, 0) ? 1 : 0;
      if (vis) R.need = true;
    }
  }
  for (let r = 0; r < ranges.length; r++) if (ranges[r].need) fillDecoRange(ranges[r], cx, cz);
}
// Kopiert die Exemplare der gewählten Kacheln (keep, und full === want, falls full gegeben) an den Anfang
// des Puffers von m und lädt nur diesen Teil hoch. maxD2 > 0: nur Exemplare näher als √maxD2 an (cx, cz).
function packDecoTiles(t, m, keep, full, want, cx, cz, maxD2) {
  const NT = Deco.nt * Deco.nt, dm = m.instanceMatrix.array, sm = t.allM, ic = m.instanceColor, dc = ic && ic.array, sc = t.allC;
  let n = 0;
  for (let ti = 0; ti < NT; ti++) {
    if (!keep[ti] || (full && full[ti] !== want)) continue;
    const a = t.start[ti], b = t.start[ti + 1];
    for (let i = a; i < b; i++) {
      if (maxD2 > 0) { const dx = sm[i * 16 + 12] - cx, dz = sm[i * 16 + 14] - cz; if (dx * dx + dz * dz > maxD2) continue; }
      for (let k = i * 16, e = k + 16, w = n * 16; k < e; k++, w++) dm[w] = sm[k];
      if (dc) { dc[n * 3] = sc[i * 3]; dc[n * 3 + 1] = sc[i * 3 + 1]; dc[n * 3 + 2] = sc[i * 3 + 2]; }
      n++;
    }
  }
  m.count = n;
  m.visible = n > 0;
  if (!n) return;
  m.instanceMatrix.updateRange.offset = 0; m.instanceMatrix.updateRange.count = n * 16; m.instanceMatrix.needsUpdate = true;
  if (dc) { ic.updateRange.offset = 0; ic.updateRange.count = n * 3; ic.needsUpdate = true; }
}
function fillDecoRange(R, cx, cz) {
  R.need = false;
  const box = Deco.tileBox, NT = Deco.nt * Deco.nt, keep = R.keep, full = R.full, far = R.far + R.margin, lod = R.lodDist + R.margin;
  for (let ti = 0; ti < NT; ti++) {
    const o = ti * 6;
    keep[ti] = 0; full[ti] = 0;
    if (box[o] > box[o + 3]) continue;
    const dx = Math.max(box[o] - cx, 0, cx - box[o + 3]), dz = Math.max(box[o + 2] - cz, 0, cz - box[o + 5]), d2 = dx * dx + dz * dz;
    if (d2 <= far * far && boxInView(box, o, R.margin)) { keep[ti] = 1; full[ti] = d2 <= lod * lod ? 1 : 0; }
  }
  const d2 = R.fine ? far * far : 0;
  R.fx = cx; R.fz = cz;
  for (const t of R.types) {
    if (t.lodMesh) { packDecoTiles(t, t.mesh, keep, full, 1, cx, cz, d2); packDecoTiles(t, t.lodMesh, keep, full, 0, cx, cz, d2); } else packDecoTiles(t, t.mesh, keep, null, 0, cx, cz, d2);
  }
}
function hideDecoCasters() {
  for (const t of Deco.types) if (t.shadowMesh) t.shadowMesh.visible = false; // siehe finalizeDeco
}
// Eigenes Culling der Welt, einmal je Bild (aus updateSun, nachdem die Kamera steht)
function updateWorldCull() {
  hideDecoCasters();
  if (!GFX.cullReady) return;
  updateTerrainCull();
  updateDecoCull();
  updateSiteCull();
}
// Ruinen und Friedhöfe: nur zeichnen, was im Sichtfeld und vor dem Ende des Nebels liegt – oder nahe genug
// an der Spielfigur steht, um Schatten ins Bild zu werfen.
const _siteBox = new Float32Array(6);
function updateSiteCull() {
  const cx = GFX.camPos.x, cz = GFX.camPos.z, f = GFX.focusUniform.value, B = _siteBox;
  for (const m of Deco.sites) {
    const g = m.geometry;
    if (!g || !g.boundingBox) continue;
    const bb = g.boundingBox;
    B[0] = bb.min.x; B[1] = bb.min.y; B[2] = bb.min.z; B[3] = bb.max.x; B[4] = bb.max.y; B[5] = bb.max.z;
    const dx = Math.max(B[0] - cx, 0, cx - B[3]), dz = Math.max(B[2] - cz, 0, cz - B[5]);
    let vis = dx * dx + dz * dz < FOG_END * FOG_END && boxInView(B, 0, 1);
    if (!vis && GFX.shadows) {
      const fx = Math.max(B[0] - f.x, 0, f.x - B[3]), fz = Math.max(B[2] - f.z, 0, f.z - B[5]);
      vis = fx * fx + fz * fz < 48 * 48;
    }
    m.visible = vis;
  }
}
function updateDecoShadows(x, z) {
  if (!GFX.shadows || (x - Deco.lastX) ** 2 + (z - Deco.lastZ) ** 2 < 36) return;
  Deco.lastX = x; Deco.lastZ = z;
  const near = Deco.near || (Deco.near = []);
  for (const t of Deco.types) {
    if (!t.shadowMesh) continue;
    near.length = 0;
    for (const it of t.items) if ((it.x - x) ** 2 + (it.z - z) ** 2 < 46 * 46 && near.length < 140) near.push(it);
    decoFill(t.shadowMesh, near);
  }
}
// Feste Leuchtpunkte (Laternen, Kürbisse) in der Nähe zeichnen – jedes Bild, flackernd
function drawDecoGlows(x, z) {
  if (!FX.glow) return;
  const t = GFX.time;
  for (const g of Deco.glows) {
    const d2 = (g.x - x) ** 2 + (g.z - z) ** 2;
    if (d2 > 70 * 70) continue;
    const f = g.flicker ? 1 - g.flicker * (0.5 + 0.5 * Math.sin(t * 11 + g.ph) * Math.sin(t * 6.3 + g.ph * 2)) : 1;
    FX.glow.add(g.x, g.y, g.z, g.size * (0.9 + 0.1 * f), g.r, g.g, g.b, g.a * f);
  }
}

function buildDecorations() {
  if (Props.ok()) {
    try { buildDecorationsProps(); return; } catch (e) {
      // Paket kaputt oder unvollständig: aufräumen und die Formen-Welt bauen
      console.warn('Welt-Modelle nicht nutzbar:', e && e.message);
      for (const t of Deco.types) { if (t.mesh) W.scene.remove(t.mesh); if (t.shadowMesh) W.scene.remove(t.shadowMesh); }
      for (const s of Deco.sites) W.scene.remove(s);
      if (Deco.blobMesh) W.scene.remove(Deco.blobMesh);
      if (Deco.casterSwitch) W.scene.remove(Deco.casterSwitch);
      Deco.types.length = 0; Deco.sites.length = 0; Deco.blobs.length = 0; Deco.glows.length = 0; Deco.blobMesh = null;
      Deco.ranges = []; Deco.casterSwitch = null;
      W.obstacles.length = 0;
      Props.broken = true;
    }
  }
  buildDecorationsShapes();
}
function buildDecorationsShapes() {
  const rng = mulberry32(1337);
  const H = CONFIG.MAP_HALF, WL = CONFIG.WATER_LEVEL;
  const dry = (x, z, m = 0.35) => groundHeight(x, z) > WL + m;
  const free = (x, z, r) => Math.hypot(x, z) > 14 && obstacleFree(x, z, r) && dry(x, z);
  const vc = (o = {}) => mat(Object.assign({ vertexColors: true }, o));
  const tint = new THREE.Color();
  const jitter = (base) => tint.setRGB(base * (0.85 + rng() * 0.3), base * (0.88 + rng() * 0.24), base * (0.85 + rng() * 0.3));

  // Säulen und Bäume gibt es je zweimal: fein für die Nähe, aus gröberen Grundformen für Kacheln ab
  // farLod (m) zur Kamera (ein Drittel bis die Hälfte der Dreiecke; dort sieht man den Unterschied nicht)
  const farLod = GFX.hq ? 45 : 32;
  const rboxLow = roundedBox(1, 1, 1, 0.18, 0);

  // Ruinen: Säulenkreise als Orientierungspunkte.
  const pillarOf = (box, cyl) => mergeParts([
    { geo: box, color: 0xb3ab9a, pos: [0, 0.3, 0], scale: [1.6, 0.6, 1.6] },
    { geo: cyl, color: 0xddd5c3, pos: [0, 2.25, 0], scale: [1.05, 3.5, 1.05] },
    { geo: cyl, color: 0xcfc7b4, pos: [0, 0.75, 0], scale: [1.25, 0.3, 1.25] },
    { geo: box, color: 0xb3ab9a, pos: [0, 4.15, 0], scale: [1.5, 0.45, 1.5] },
    { geo: GEO.ball, color: 0x6fa34a, pos: [0.45, 4.42, 0.2], scale: [0.9, 0.35, 0.8] },
  ]);
  const pillarGeo = pillarOf(GEO.rbox, GEO.cyl12), pillarLow = pillarOf(rboxLow, GEO.cyl);
  rboxLow.dispose();
  const ruins = [];
  for (let k = 0; k < 7; k++) {
    for (let tries = 0; tries < 60; tries++) {
      const x = (rng() * 2 - 1) * (H - 16), z = (rng() * 2 - 1) * (H - 16);
      if (Math.hypot(x, z) > 30 && dry(x, z, 1) && ruins.every((r) => Math.hypot(r[0] - x, r[1] - z) > 40)) { ruins.push([x, z]); break; }
    }
  }
  const pillarMat = vc({ rough: 0.9 });
  addWind(pillarMat, 0);
  const pillars = decoMesh(pillarGeo, pillarMat, ruins.length * 7, true, 0, { geo: pillarLow, dist: farLod });
  for (const [cx, cz] of ruins) {
    const n = 5 + Math.floor(rng() * 3);
    for (let i = 0; i < n; i++) {
      if (rng() < 0.2) continue;
      const a = (i / n) * TAU, x = cx + Math.cos(a) * 6, z = cz + Math.sin(a) * 6;
      if (!dry(x, z)) continue;
      const broken = rng() < 0.4 ? 0.45 + rng() * 0.3 : 1;
      decoAdd(pillars, x, groundHeight(x, z) - 0.15, z, rng() * TAU, 1, broken, 1);
      addObstacle(x, z, 0.75, 4.2 * broken);
    }
  }
  W.ruins = ruins;

  // Bäume (wiegen sich im Wind)
  const pineOf = (cyl, cone) => mergeParts([
    { geo: cyl, color: 0x7a4f2a, pos: [0, 0.9, 0], scale: [0.45, 1.8, 0.45] },
    { geo: cone, color: 0x2c7a3f, pos: [0, 2.3, 0], scale: [2.8, 2.2, 2.8] },
    { geo: cone, color: 0x379048, pos: [0, 3.4, 0], scale: [2.2, 2.0, 2.2] },
    { geo: cone, color: 0x45a556, pos: [0, 4.4, 0], scale: [1.5, 1.7, 1.5] },
  ]);
  const roundOf = (cyl, ball) => mergeParts([
    { geo: cyl, color: 0x86592f, pos: [0, 1.0, 0], scale: [0.5, 2.0, 0.5] },
    { geo: ball, color: 0x4f9e3c, pos: [0, 2.9, 0], scale: [3.0, 2.5, 3.0] },
    { geo: ball, color: 0x63b447, pos: [0.7, 3.5, 0.4], scale: [2.0, 1.7, 2.0] },
    { geo: ball, color: 0x5aa842, pos: [-0.7, 3.3, -0.5], scale: [1.8, 1.6, 1.8] },
    { geo: ball, color: 0x76c255, pos: [0.1, 4.0, -0.1], scale: [1.4, 1.2, 1.4] },
  ]);
  const pineGeo = pineOf(GEO.cyl12, GEO.cone12), pineLow = pineOf(GEO.cyl, GEO.cone);
  const roundGeo = roundOf(GEO.cyl12, GEO.ball1), roundLow = roundOf(GEO.cyl, GEO.ball);
  const bushOf = (ball) => mergeParts([
    { geo: ball, color: 0x4f9e3c, pos: [0, 0.45, 0], scale: [1.4, 1.0, 1.3] },
    { geo: ball, color: 0x63b447, pos: [0.5, 0.55, 0.2], scale: [0.9, 0.8, 0.9] },
    { geo: ball, color: 0x5aa842, pos: [-0.45, 0.4, -0.25], scale: [0.9, 0.7, 0.8] },
  ]);
  const bushGeo = bushOf(GEO.ball1), bushLow = bushOf(GEO.ball);
  const nearR = decoReach('klein'), midR = decoReach('mittel');
  const pineMat = vc({ rough: 0.9 }), roundMat = vc({ rough: 0.85 }), bushMat = vc({ rough: 0.85 });
  addWind(pineMat, 0.035); addWind(roundMat, 0.045); addWind(bushMat, 0.02, midR);
  const pines = decoMesh(pineGeo, pineMat, 460, true, 0, { geo: pineLow, dist: farLod });
  const rounds = decoMesh(roundGeo, roundMat, 220, true, 0, { geo: roundLow, dist: farLod });
  const bushes = decoMesh(bushGeo, bushMat, 260, true, midR, { geo: bushLow, dist: GFX.hq ? 40 : 30 });
  const placeTree = (x, z, collide) => {
    const s = 0.8 + rng() * 0.6, y = groundHeight(x, z) - 0.2;
    if (rng() < 0.55 || !collide) decoAdd(pines, x, y, z, rng() * TAU, s, s * (0.9 + rng() * 0.3), s, jitter(1));
    else decoAdd(rounds, x, y, z, rng() * TAU, s, s * (0.9 + rng() * 0.25), s, jitter(1));
    if (collide) addObstacle(x, z, 0.42 * s + 0.15, 99);
  };
  for (let k = 0; k < 16; k++) {
    const cx = (rng() * 2 - 1) * (H - 10), cz = (rng() * 2 - 1) * (H - 10);
    if (Math.hypot(cx, cz) < 28) continue;
    const n = 5 + Math.floor(rng() * 7);
    for (let i = 0; i < n; i++) {
      const x = cx + (rng() * 2 - 1) * 9, z = cz + (rng() * 2 - 1) * 9;
      if (Math.abs(x) < H - 3 && Math.abs(z) < H - 3 && free(x, z, 2.2)) placeTree(x, z, true);
    }
  }
  for (let i = 0; i < 100; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    if (free(x, z, 3)) placeTree(x, z, true);
  }
  for (let i = 0; i < 280; i++) {
    const side = Math.floor(rng() * 4), t = (rng() * 2 - 1) * (CONFIG.WORLD_HALF - 6);
    const off = H + 6 + rng() * 26;
    const x = side === 0 ? off : side === 1 ? -off : t, z = side === 2 ? off : side === 3 ? -off : t;
    if (groundHeight(x, z) < 14) placeTree(x, z, false);
  }
  for (let i = 0; i < 400 && bushes.count < 240; i++) {
    const x = (rng() * 2 - 1) * (H - 3), z = (rng() * 2 - 1) * (H - 3);
    if (!free(x, z, 1.2)) continue;
    const s = 0.7 + rng() * 0.7;
    decoAdd(bushes, x, groundHeight(x, z) - 0.1, z, rng() * TAU, s, s * (0.8 + rng() * 0.4), s, jitter(1));
  }

  // Felsen (kleine kann man überspringen)
  const rockGeo = mergeParts([
    { geo: GEO.dodeca, color: 0x9a958a, pos: [0, 0.35, 0], scale: [2, 1.5, 1.8], flat: true },
    { geo: GEO.dodeca, color: 0x8a857a, pos: [0.6, 0.2, 0.4], scale: [1.1, 0.9, 1.0], flat: true },
    { geo: GEO.ball, color: 0x6fa34a, pos: [-0.1, 0.95, 0], scale: [1.3, 0.35, 1.1], flat: true },
  ]);
  const rockMat = vc({ rough: 0.95, flat: true });
  addWind(rockMat, 0, midR);
  const rocks = decoMesh(rockGeo, rockMat, 90, true, midR);
  for (let i = 0; i < 500 && rocks.count < 90; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    const s = 0.5 + rng() * rng() * 1.6;
    if (!free(x, z, s + 1.5)) continue;
    decoAdd(rocks, x, groundHeight(x, z) - 0.15, z, rng() * TAU, s, s, s, jitter(1));
    addObstacle(x, z, s * 0.95, s * 1.1);
  }

  // Blumen, Pilze und Schilf (ohne Kollision)
  const flowerGeo = mergeParts([
    { geo: GEO.cone, color: 0x3f8f34, pos: [0, 0.2, 0], scale: [0.06, 0.4, 0.06] },
    { geo: GEO.ball, color: 0xffffff, pos: [0, 0.45, 0], scale: [0.32, 0.12, 0.32] },
    { geo: GEO.ball, color: 0xffd23f, pos: [0, 0.5, 0], scale: [0.13, 0.1, 0.13] },
  ]);
  const flowerMat = vc({ rough: 0.7 });
  addWind(flowerMat, 0, nearR);
  const flowers = decoMesh(flowerGeo, flowerMat, 520, false, nearR);
  const fcols = [0xff6b9a, 0xffffff, 0xb28dff, 0xffd166, 0x6ec6ff, 0xff8a5a].map((h) => new THREE.Color(h));
  for (let i = 0; i < 160; i++) {
    const cx = (rng() * 2 - 1) * H, cz = (rng() * 2 - 1) * H;
    if (!dry(cx, cz, 0.5)) continue;
    const col = fcols[Math.floor(rng() * fcols.length)];
    for (let k = 0; k < 4; k++) {
      const x = cx + (rng() - 0.5) * 3, z = cz + (rng() - 0.5) * 3;
      decoAdd(flowers, x, groundHeight(x, z), z, rng() * TAU, 1, 0.8 + rng() * 0.5, 1, col);
    }
  }
  const shroomGeo = mergeParts([
    { geo: GEO.cyl12, color: 0xf3ead2, pos: [0, 0.18, 0], scale: [0.14, 0.36, 0.14] },
    { geo: GEO.ball1, color: 0xe2453f, pos: [0, 0.38, 0], scale: [0.42, 0.26, 0.42] },
    { geo: GEO.ball, color: 0xffffff, pos: [0.1, 0.48, 0.08], scale: [0.08, 0.05, 0.08] },
    { geo: GEO.ball, color: 0xffffff, pos: [-0.1, 0.46, -0.06], scale: [0.07, 0.05, 0.07] },
  ]);
  const shroomMat = vc({ rough: 0.6 });
  addWind(shroomMat, 0, nearR);
  const shrooms = decoMesh(shroomGeo, shroomMat, 120, false, nearR);
  for (let i = 0; i < 60; i++) {
    const cx = (rng() * 2 - 1) * H, cz = (rng() * 2 - 1) * H;
    if (!dry(cx, cz)) continue;
    for (let k = 0; k < 2; k++) {
      const x = cx + (rng() - 0.5) * 1.5, z = cz + (rng() - 0.5) * 1.5, s = 0.7 + rng() * 0.8;
      decoAdd(shrooms, x, groundHeight(x, z), z, rng() * TAU, s, s, s);
    }
  }
  const reedGeo = mergeParts([
    { geo: GEO.cone, color: 0x5d8a3a, pos: [0, 0.6, 0], scale: [0.08, 1.2, 0.08] },
    { geo: GEO.cone, color: 0x6e9a42, pos: [0.15, 0.5, 0.05], scale: [0.07, 1.0, 0.07], rot: [0, 0, -0.15] },
    { geo: GEO.cone, color: 0x6e9a42, pos: [-0.12, 0.45, -0.05], scale: [0.07, 0.9, 0.07], rot: [0, 0, 0.18] },
    // Kolben: gestreckte Kugel (20 Dreiecke) statt Kapsel (360) – bei 7 cm Breite sieht man keinen Unterschied
    { geo: GEO.ball, color: 0x7a5232, pos: [0, 1.15, 0], scale: [0.07, 0.24, 0.07] },
  ]);
  const reedMat = vc({ rough: 0.9 });
  addWind(reedMat, 0.12, nearR);
  const reeds = decoMesh(reedGeo, reedMat, 260, false, nearR);
  for (let i = 0; i < 8000 && reeds.count < 250; i++) {
    const x = (rng() * 2 - 1) * H, z = (rng() * 2 - 1) * H;
    const y = groundHeight(x, z);
    if (y < WL - 0.25 || y > WL + 0.35) continue;
    decoAdd(reeds, x, y - 0.1, z, rng() * TAU, 1, 0.8 + rng() * 0.6, 1);
  }

  finalizeDeco();
  buildObstacleGrid();
}

// ---------- Welt aus KayKit-Modellen ----------
// Fertig gebündelte Ruine/Friedhof merken (Art und Mitte, z. B. für Tests und spätere Abfragen)
function addSite(mesh, kind, x, z) {
  if (!mesh) return;
  mesh.userData.site = { kind, x, z };
  Deco.sites.push(mesh);
}
function buildDecorationsProps() {
  const rng = mulberry32(1337);
  const H = CONFIG.MAP_HALF, WL = CONFIG.WATER_LEVEL, gh = groundHeight;
  const dry = (x, z, m = 0.35) => gh(x, z) > WL + m;
  const free = (x, z, r) => Math.hypot(x, z) > 14 && obstacleFree(x, z, r) && dry(x, z);
  const tint = new THREE.Color();
  const jitter = (base) => tint.setRGB(base * (0.88 + rng() * 0.24), base * (0.9 + rng() * 0.2), base * (0.88 + rng() * 0.24));
  // Je Windstärke ein Material (gleicher Shader für alle Requisiten, Farben aus den Vertex-Farben)
  // (gleiche Windstärke und Rauheit = gleiches Shader-Programm; die Reichweite ist nur ein Uniform)
  const nearR = decoReach('klein'), midR = decoReach('mittel');
  const windMat = (amount, rough, far) => { const m = mat({ vertexColors: true, rough: rough || 0.9 }); addWind(m, amount, far); return m; };
  const still = windMat(0, 0.9, midR), stillNear = windMat(0, 0.9, nearR), treeMat = windMat(0.03, 0.85, decoReach('weit'));
  const bushMat = windMat(0.02, 0.85, midR), reedMat = windMat(0.1, 0.8, nearR);
  const P = (k, s, o) => Props.geo(k, s, o);

  // --- Orte: Ruinen und Friedhöfe, je ein zusammengebackenes Mesh ---
  const sites = [];
  const bumpy = (x, z, r) => {
    let lo = 1e9, hi = -1e9;
    for (let a = 0; a < 8; a++) { const y = gh(x + Math.cos((a / 8) * TAU) * r, z + Math.sin((a / 8) * TAU) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return hi - lo;
  };
  const siteSpot = (minD, rad, maxBump) => {
    for (let tries = 0; tries < 160; tries++) {
      const x = (rng() * 2 - 1) * (H - 18), z = (rng() * 2 - 1) * (H - 18);
      if (Math.hypot(x, z) > 30 && dry(x, z, 1) && dry(x, z, 0.6) && bumpy(x, z, rad) < maxBump
        && sites.every((s) => Math.hypot(s.x - x, s.z - z) > minD + s.r)) return [x, z];
    }
    return null;
  };
  // Sperrfläche: dort entstehen keine Bäume, Truhen oder Schreine (h = -1: hält niemanden auf)
  const keepOut = (x, z, r) => addObstacle(x, z, r, -1);

  // Ruinen: Säulenkreise als Orientierungspunkte, manche mit Torbogen, Schutt und Vorräten
  const pillarG = P('pillar', 1.15), brokenG = P('pillarBroken', 2.0), archG = P('arch', 1.1);
  const rubbleG = P('rockC', 6), deadG = P('deadTree', 1.05), deadBG = P('deadTreeB', 1.1);
  const crateG = P('crate', 0.8), barrelG = P('barrel', 0.95);
  const ruins = [];
  for (let k = 0; k < 7; k++) {
    const spot = siteSpot(28, 7, 3);
    if (!spot) continue;
    const [cx, cz] = spot;
    sites.push({ x: cx, z: cz, r: 8 }); ruins.push(spot);
    keepOut(cx, cz, 7.5);
    const B = new SiteBatch();
    const n = 5 + Math.floor(rng() * 3), rot = rng() * TAU;
    const archAt = k % 2 === 0 ? Math.floor(rng() * n) : -1;
    for (let i = 0; i < n; i++) {
      const a = rot + (i / n) * TAU, x = cx + Math.cos(a) * 6, z = cz + Math.sin(a) * 6;
      if (!dry(x, z)) continue;
      if (i === archAt) {
        // Torbogen quer zum Ring: Man läuft hindurch ins Innere
        const ry = -a - Math.PI / 2, tx = -Math.sin(a), tz = Math.cos(a), w = 1.85;
        B.add(archG, x, gh(x, z) - 0.15, z, ry, 1, jitter(1));
        for (const sgn of [-1, 1]) { addObstacle(x + tx * w * sgn, z + tz * w * sgn, 0.5, 99); decoBlob(x + tx * w * sgn, z + tz * w * sgn, 1.1, 0.7); }
        continue;
      }
      if (rng() < 0.18) continue;
      const broken = rng() < 0.4;
      B.add(broken ? brokenG : pillarG, x, gh(x, z) - 0.15, z, rng() * TAU, broken ? 1 : 0.95 + rng() * 0.1, jitter(1));
      addObstacle(x, z, 0.72, broken ? 2.9 : 5);
      decoBlob(x, z, 1.35, 0.85);
    }
    // Schutt, abgestorbener Baum, Vorräte
    for (let i = 0; i < 2 + Math.floor(rng() * 3); i++) {
      const a = rng() * TAU, d = 2 + rng() * 5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = 0.3 + rng() * 0.35;
      B.add(rubbleG, x, gh(x, z) - 0.05, z, rng() * TAU, s, jitter(1));
      addObstacle(x, z, 0.85 * s, 0.95 * s);
    }
    if (rng() < 0.45) {
      const a = rng() * TAU, x = cx + Math.cos(a) * 3.2, z = cz + Math.sin(a) * 3.2;
      B.add(rng() < 0.5 ? deadG : deadBG, x, gh(x, z) - 0.2, z, rng() * TAU, 0.9 + rng() * 0.25, jitter(1));
      addObstacle(x, z, 0.4, 99); decoBlob(x, z, 1.5, 0.6);
    }
    if (k % 3 === 1) {
      const a = rng() * TAU, x = cx + Math.cos(a) * 4.4, z = cz + Math.sin(a) * 4.4;
      B.add(crateG, x, gh(x, z) - 0.05, z, rng() * TAU, 1, jitter(1));
      const bx = x + Math.cos(a + 1.4) * 1.3, bz = z + Math.sin(a + 1.4) * 1.3;
      B.add(barrelG, bx, gh(bx, bz) - 0.03, bz, rng() * TAU, 1, jitter(1));
      addObstacle(x, z, 0.75, 1.2); addObstacle(bx, bz, 0.5, 0.95);
      decoBlob(x, z, 1.1, 0.8); decoBlob(bx, bz, 0.75, 0.7);
    }
    addSite(B.build(still), 'ruin', cx, cz);
  }
  W.ruins = ruins;

  // Friedhöfe: Zaun mit Tor, Grabsteine, Laternen, Kürbisse und ein toter Baum
  const fenceG = P('fence', 1), fenceBG = P('fenceBroken', 1), postG = P('fencePost', 1);
  const stoneG = P('gravestone', 1), crossG = P('cross', 1.05), graveG = P('grave', 0.95);
  const lanternG = P('lantern', 1), pumpkinG = P('pumpkin', 0.8), jackG = P('jack', 0.75);
  const lampBox = P('lantern', 1, { part: 'post_lantern_lantern' }).boundingBox;
  const lampY = (lampBox.min.y + lampBox.max.y) / 2, lampZ = (lampBox.min.z + lampBox.max.z) / 2;
  for (let k = 0; k < 2; k++) {
    const spot = siteSpot(34, 10, 2.4);
    if (!spot) continue;
    const [cx, cz] = spot, rot = rng() * TAU, c = Math.cos(rot), s = Math.sin(rot);
    sites.push({ x: cx, z: cz, r: 11 });
    keepOut(cx, cz, 10.5);
    const B = new SiteBatch();
    const L = (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c]; // lokal -> Welt
    const hx = 8, hz = 6, gate = rng() < 0.5 ? -2 : 2;
    // Pfosten an allen Ecken und Stößen
    const posts = [];
    for (let lx = -hx; lx <= hx; lx += 4) posts.push([lx, -hz], [lx, hz]);
    for (let lz = -hz + 4; lz < hz; lz += 4) posts.push([-hx, lz], [hx, lz]);
    for (const [lx, lz] of posts) {
      const [x, z] = L(lx, lz);
      B.add(postG, x, gh(x, z) - 0.1, z, rot, 1, jitter(0.95));
      addObstacle(x, z, 0.36, 99);
    }
    // Zaunfelder (4 m) zwischen den Pfosten; vorn eine Lücke als Tor, hinten ein kaputtes Feld
    const broken = Math.floor(rng() * 4);
    const field = (lx, lz, along, isBroken) => {
      const [x, z] = L(lx, lz);
      const [ax, az] = along ? L(lx, lz - 2) : L(lx - 2, lz), [bx, bz] = along ? L(lx, lz + 2) : L(lx + 2, lz);
      const ya = gh(ax, az), yb = gh(bx, bz);
      B.add(isBroken ? fenceBG : fenceG, x, (ya + yb) / 2 - 0.08, z, rot + (along ? -Math.PI / 2 : 0), 1, null, Math.atan2(yb - ya, 4));
      for (let i = -2; i <= 2; i++) { const [ox, oz] = along ? L(lx, lz + i * 0.8) : L(lx + i * 0.8, lz); addObstacle(ox, oz, 0.3, isBroken && i === 0 ? 0.4 : 1.7); }
    };
    for (let i = 0; i < 4; i++) {
      const lx = -6 + i * 4;
      if (lx !== gate) field(lx, hz, false, false);
      field(lx, -hz, false, i === broken);
    }
    for (const lz of [-4, 0, 4]) { field(-hx, lz, true, false); field(hx, lz, true, rng() < 0.2); }
    // Laternen links und rechts vom Tor (außen), Lampe hängt zum Weg
    for (const sgn of [-1, 1]) {
      const lx = gate + sgn * 2.6, lz = hz + 0.9, [x, z] = L(lx, lz);
      B.add(lanternG, x, gh(x, z) - 0.05, z, rot + (sgn < 0 ? Math.PI / 2 : -Math.PI / 2), 1);
      addObstacle(x, z, 0.3, 99);
      const [gx, gz] = L(lx - sgn * lampZ, lz);
      decoGlow(gx, gh(x, z) + lampY, gz, 2.6, 0xffb347, 0.55, 0.25);
    }
    // Gräber in Reihen, Blick zum Tor
    for (const lz of [-3.4, -0.4, 2.6]) {
      for (let lx = -5.6; lx <= 5.7; lx += 2.8) {
        if (rng() < 0.22) continue;
        const jx = lx + (rng() - 0.5) * 0.6, jz = lz + (rng() - 0.5) * 0.4, [x, z] = L(jx, jz), r = rng();
        const ry = rot + (rng() - 0.5) * 0.25;
        if (r < 0.45) { B.add(stoneG, x, gh(x, z) - 0.06, z, ry, 0.85 + rng() * 0.2, jitter(1)); addObstacle(x, z, 0.6, 1.4); decoBlob(x, z, 1.0, 0.6); }
        else if (r < 0.8) { B.add(crossG, x, gh(x, z) - 0.05, z, ry + (rng() - 0.5) * 0.3, 0.9 + rng() * 0.25, jitter(1)); addObstacle(x, z, 0.35, 1.1); decoBlob(x, z, 0.7, 0.5); }
        else { B.add(graveG, x, gh(x, z) - 0.05, z, ry, 1, jitter(1)); addObstacle(x, z, 0.85, 1.2); decoBlob(x, z, 1.3, 0.6); }
      }
    }
    // Toter Baum in einer hinteren Ecke, Kürbisse
    {
      const [x, z] = L(rng() < 0.5 ? -6.4 : 6.4, -4.6);
      B.add(deadG, x, gh(x, z) - 0.2, z, rng() * TAU, 1.1, jitter(1));
      addObstacle(x, z, 0.45, 99); decoBlob(x, z, 1.8, 0.6);
    }
    for (let i = 0; i < 6; i++) {
      const [x, z] = L((rng() * 2 - 1) * 7, (rng() * 2 - 1) * 5.2);
      const jack = i < 2;
      B.add(jack ? jackG : pumpkinG, x, gh(x, z) - 0.05, z, rng() * TAU, jack ? 1 : 0.6 + rng() * 0.6);
      if (jack) decoGlow(x, gh(x, z) + 0.5, z, 1.8, 0xff9a3a, 0.5, 0.35);
    }
    addSite(B.build(still), 'grave', cx, cz);
  }

  // --- Bäume (wiegen sich im Wind) ---
  const pines = decoMesh(P('pine', 4.2), treeMat, 520, true);
  const rounds = decoMesh(P('pineRound', 4.0), treeMat, 240, true);
  const autumnO = decoMesh(P('pineAutumn', 0.95), treeMat, 70, true);
  const autumnY = decoMesh(P('pineAutumnY', 1.15), treeMat, 70, true);
  const placeTree = (x, z, collide, autumn) => {
    const s = 0.8 + rng() * 0.6, y = gh(x, z) - 0.08;
    let t;
    if (autumn) t = rng() < 0.5 ? autumnO : autumnY;
    else t = rng() < 0.58 || !collide ? pines : rounds;
    decoAdd(t, x, y, z, rng() * TAU, s, s * (0.9 + rng() * 0.3), s, jitter(1));
    if (collide) { addObstacle(x, z, 0.42 * s + 0.15, 99); decoBlob(x, z, (t === pines ? 1.5 : 1.8) * s, 0.8); }
  };
  for (let k = 0; k < 16; k++) {
    const cx = (rng() * 2 - 1) * (H - 10), cz = (rng() * 2 - 1) * (H - 10);
    if (Math.hypot(cx, cz) < 28) continue;
    const n = 5 + Math.floor(rng() * 7), autumn = k % 7 === 3; // zwei Haine in Herbstfarben
    for (let i = 0; i < n; i++) {
      const x = cx + (rng() * 2 - 1) * 9, z = cz + (rng() * 2 - 1) * 9;
      if (Math.abs(x) < H - 3 && Math.abs(z) < H - 3 && free(x, z, 2.2)) placeTree(x, z, true, autumn || rng() < 0.06);
    }
  }
  for (let i = 0; i < 100; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    if (free(x, z, 3)) placeTree(x, z, true, rng() < 0.1);
  }
  for (let i = 0; i < 280; i++) {
    const side = Math.floor(rng() * 4), t = (rng() * 2 - 1) * (CONFIG.WORLD_HALF - 6);
    const off = H + 6 + rng() * 26;
    const x = side === 0 ? off : side === 1 ? -off : t, z = side === 2 ? off : side === 3 ? -off : t;
    if (gh(x, z) < 14) placeTree(x, z, false, rng() < 0.05);
  }
  // Baumstümpfe am Waldrand
  const stumps = decoMesh(P('stump', 3.2), still, 40, false, midR);
  for (let i = 0; i < 300 && stumps.count < 36; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    if (!free(x, z, 1.5)) continue;
    const s = 0.7 + rng() * 0.5;
    decoAdd(stumps, x, gh(x, z) - 0.1, z, rng() * TAU, s, s * (0.6 + rng() * 0.5), s, jitter(1));
    addObstacle(x, z, 0.3 * s, 0.8 * s); decoBlob(x, z, 0.6 * s, 0.6);
  }

  // Büsche: weich schattierte, grobe Kugelhaufen in den Farben der KayKit-Bäume
  // (eigene Kugel mit 7×4 Segmenten: 42 Dreiecke je Ballen statt 80 – bei 240 Büschen zählt das)
  // Weiter weg (ab etwa 40 m) dieselben Ballen mit 5×3 Segmenten: 80 statt 168 Dreiecke je Busch
  const bushOf = (lobe) => mergeParts([
    { geo: lobe, color: 0x179c57, pos: [0, 0.42, 0], scale: [1.5, 1.05, 1.35] },
    { geo: lobe, color: 0x2ab568, pos: [0.5, 0.62, 0.18], scale: [0.95, 0.85, 0.95], rot: [0, 0.7, 0] },
    { geo: lobe, color: 0x128f52, pos: [-0.48, 0.42, -0.25], scale: [0.95, 0.75, 0.85], rot: [0, 1.9, 0] },
    { geo: lobe, color: 0x45c47a, pos: [0.05, 0.82, -0.05], scale: [0.7, 0.55, 0.7], rot: [0, 0.4, 0] },
  ]);
  const lobe = new THREE.SphereGeometry(0.5, 7, 4), lobeLow = new THREE.SphereGeometry(0.5, 5, 3);
  const bushGeo = bushOf(lobe), bushLow = bushOf(lobeLow);
  lobe.dispose(); lobeLow.dispose();
  const bushes = decoMesh(bushGeo, bushMat, 260, true, midR, { geo: bushLow, dist: GFX.hq ? 40 : 30 });
  for (let i = 0; i < 400 && bushes.count < 240; i++) {
    const x = (rng() * 2 - 1) * (H - 3), z = (rng() * 2 - 1) * (H - 3);
    if (!free(x, z, 1.2)) continue;
    const s = 0.7 + rng() * 0.7;
    decoAdd(bushes, x, gh(x, z) - 0.1, z, rng() * TAU, s, s * (0.8 + rng() * 0.4), s, jitter(1));
    decoBlob(x, z, 1.0 * s, 0.55);
  }

  // Felsen (kleine kann man überspringen)
  const rockKinds = [
    { t: decoMesh(P('rockA', 6), still, 40, true, midR), r: 0.9, h: 1.15 },
    { t: decoMesh(P('rockB', 6), still, 30, true, midR), r: 1.15, h: 1.15 },
    { t: decoMesh(P('rockC', 6), still, 30, true, midR), r: 0.8, h: 0.95 },
  ];
  let rocks = 0;
  for (let i = 0; i < 500 && rocks < 90; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    const s = 0.5 + rng() * rng() * 1.6;
    if (!free(x, z, s + 1.5)) continue;
    const kind = rockKinds[rocks % 3];
    decoAdd(kind.t, x, gh(x, z) - 0.12 * s, z, rng() * TAU, s, s * (0.85 + rng() * 0.3), s, jitter(1));
    addObstacle(x, z, kind.r * s, kind.h * s);
    decoBlob(x, z, kind.r * s * 1.5, 0.75);
    rocks++;
  }

  // Blumen und Pilze (ohne Kollision)
  const flowerGeo = mergeParts([
    { geo: GEO.cone, color: 0x2f8f3c, pos: [0, 0.2, 0], scale: [0.06, 0.4, 0.06] },
    { geo: GEO.ball, color: 0xffffff, pos: [0, 0.45, 0], scale: [0.32, 0.12, 0.32], flat: true },
    { geo: GEO.ball, color: 0xffd23f, pos: [0, 0.5, 0], scale: [0.13, 0.1, 0.13], flat: true },
  ]);
  const flowers = decoMesh(flowerGeo, stillNear, 520, false, nearR);
  const fcols = [0xff6b9a, 0xffffff, 0xb28dff, 0xffd166, 0x6ec6ff, 0xff8a5a].map((h) => new THREE.Color(h));
  for (let i = 0; i < 160; i++) {
    const cx = (rng() * 2 - 1) * H, cz = (rng() * 2 - 1) * H;
    if (!dry(cx, cz, 0.5) || !obstacleFree(cx, cz, 1)) continue;
    const col = fcols[Math.floor(rng() * fcols.length)];
    for (let k = 0; k < 4; k++) {
      const x = cx + (rng() - 0.5) * 3, z = cz + (rng() - 0.5) * 3;
      decoAdd(flowers, x, gh(x, z), z, rng() * TAU, 1, 0.8 + rng() * 0.5, 1, col);
    }
  }
  const shroomGeo = mergeParts([
    { geo: GEO.cyl12, color: 0xf3ead2, pos: [0, 0.18, 0], scale: [0.14, 0.36, 0.14] },
    { geo: GEO.ball1, color: 0xe2453f, pos: [0, 0.38, 0], scale: [0.42, 0.26, 0.42], flat: true },
    { geo: GEO.ball, color: 0xffffff, pos: [0.1, 0.48, 0.08], scale: [0.08, 0.05, 0.08] },
    { geo: GEO.ball, color: 0xffffff, pos: [-0.1, 0.46, -0.06], scale: [0.07, 0.05, 0.07] },
  ]);
  const shrooms = decoMesh(shroomGeo, stillNear, 120, false, nearR);
  for (let i = 0; i < 60; i++) {
    const cx = (rng() * 2 - 1) * H, cz = (rng() * 2 - 1) * H;
    if (!dry(cx, cz)) continue;
    for (let k = 0; k < 2; k++) {
      const x = cx + (rng() - 0.5) * 1.5, z = cz + (rng() - 0.5) * 1.5, s = 0.7 + rng() * 0.8;
      decoAdd(shrooms, x, gh(x, z), z, rng() * TAU, s, s, s);
    }
  }

  // Schilf am Ufer und Seerosen auf dem Wasser
  const reeds = decoMesh(P('reed', 6), reedMat, 150, false, nearR);
  for (let i = 0; i < 8000 && reeds.count < 140; i++) {
    const x = (rng() * 2 - 1) * H, z = (rng() * 2 - 1) * H;
    const y = gh(x, z);
    if (y < WL - 0.25 || y > WL + 0.35) continue;
    const s = 0.8 + rng() * 0.5;
    decoAdd(reeds, x, y - 0.08, z, rng() * TAU, s, s * (0.8 + rng() * 0.5), s, jitter(1));
  }
  const lilies = decoMesh(P('lily', 5), stillNear, 70, false, nearR);
  for (let i = 0; i < 8000 && lilies.count < 60; i++) {
    const x = (rng() * 2 - 1) * H, z = (rng() * 2 - 1) * H;
    if (gh(x, z) > WL - 0.4) continue;
    const s = 0.7 + rng() * 0.6;
    decoAdd(lilies, x, WL + 0.04, z, rng() * TAU, s, 1, s, jitter(1));
  }

  finalizeDeco();
  buildObstacleGrid();
}

// ---------- Truhen und Schreine ----------
// KayKit-Truhe (mit Goldmünzen darin): normale Truhen mit goldenen Beschlägen, Gratistruhen lila.
// userData: { lid, glow } – game.js klappt den Deckel auf und lässt das Leuchten pulsieren.
// Truhe/Schrein aus KayKit-Teilen; fehlt etwas im Paket, gilt es als kaputt und die Formen-Fassung springt ein
function buildChest(free) {
  if (Props.ok()) {
    try { return buildChestKK(free); } catch (e) { console.warn('Welt-Modelle nicht nutzbar:', e && e.message); Props.broken = true; }
  }
  return buildChestShapes(free);
}
function buildShrine() {
  if (Props.ok()) {
    try { return buildShrineKK(); } catch (e) { console.warn('Welt-Modelle nicht nutzbar:', e && e.message); Props.broken = true; }
  }
  return buildShrineShapes();
}
const ChestKK = {};
function buildChestKK(free) {
  if (!ChestKK.mat) {
    const S = 0.82;
    const body = Props.geo('chest', S, { skip: 'chest_gold_lid' });
    const lid0 = Props.geo('chest', S, { part: 'chest_gold_lid' }), bb = lid0.boundingBox;
    // Scharnier: hinten unten am Deckel
    ChestKK.hinge = new THREE.Vector3(0, bb.min.y + 0.04, bb.min.z + 0.04);
    const lid = lid0.clone();
    lid.translate(0, -ChestKK.hinge.y, -ChestKK.hinge.z);
    const gold = (h) => { if (h.s < 0.2 && h.l > 0.18 && h.l < 0.85) { h.h = 0.115; h.s = 0.85; h.l = Math.min(0.72, h.l * 1.1 + 0.05); return true; } return false; };
    const purple = (h) => { if ((h.h < 0.095 || h.h > 0.96) && h.s > 0.2) { h.h = 0.77; h.s = Math.min(1, h.s * 1.15); h.l = Math.min(0.7, h.l * 1.1); return true; } return false; };
    ChestKK.normal = { body: Props.recolor(body, gold), lid: Props.recolor(lid, gold) };
    ChestKK.free = { body: Props.recolor(body, purple), lid: Props.recolor(lid, purple) };
    // Ferne Stufe: dieselbe Truhe ohne Gold darin (halb so viele Dreiecke), Deckel geschlossen in einem
    // Stück. Fehlt sie im Paket, nimmt die ferne Stufe die nahe Truhe.
    const both = (a, b) => { const B = new SiteBatch(); B.add(a, 0, 0, 0, 0, 1); B.add(b, 0, 0, 0, 0, 1); return B.geometry(); };
    let far;
    try { far = both(Props.geo('chestFar', S, { skip: 'chest_lid' }), Props.geo('chestFar', S, { part: 'chest_lid' })); } catch (_) { far = both(body, lid0); }
    ChestKK.normal.far = Props.recolor(far, gold); ChestKK.free.far = Props.recolor(far, purple);
    ChestKK.mat = mat({ vertexColors: true, rough: 0.55, metal: 0.15, rim: 0.2 });
    ChestKK.glowGeo = new THREE.CylinderGeometry(0.9, 0.9, 7, 16, 1, true);
  }
  const geos = free ? ChestKK.free : ChestKK.normal;
  // Zwei Stufen: nah mit Umriss und beweglichem Deckel, ab 28 m zur Kamera die schlichte Truhe ohne Umriss
  // (der wäre dort schmaler als ein Pixel) – ein Viertel der Dreiecke. THREE.LOD schaltet beim Zeichnen um.
  const g = new THREE.LOD();
  const near = new THREE.Group();
  const body = new THREE.Mesh(geos.body, ChestKK.mat); body.castShadow = GFX.shadows; near.add(body);
  const lid = new THREE.Group(); lid.position.copy(ChestKK.hinge); near.add(lid);
  const lidMesh = new THREE.Mesh(geos.lid, ChestKK.mat); lidMesh.castShadow = GFX.shadows; lid.add(lidMesh);
  addOutline(near, 0.035);
  g.addLevel(near, 0);
  const far = new THREE.Mesh(geos.far, ChestKK.mat); far.castShadow = GFX.shadows;
  g.addLevel(far, 28, 0.1);
  // offene Truhe (Deckel klappt auf) immer in der nahen Stufe
  g.update = function (camera) {
    THREE.LOD.prototype.update.call(this, camera);
    if (lid.rotation.x !== 0) { near.visible = true; far.visible = false; }
  };
  // forceSinglePass: durchsichtig + beidseitig in einem Durchgang (sonst zwei Durchgänge mit needsUpdate je Bild)
  const glow = new THREE.Mesh(ChestKK.glowGeo,
    new THREE.MeshBasicMaterial({ color: free ? 0xc58bff : 0xffd75e, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }));
  glow.position.y = 3.5;
  g.add(glow);
  g.userData = { lid, glow };
  return g;
}

// Schrein: Sockel mit Säulenstumpf, Kerzen und vier Eckpfosten (Abstand 3,4 – passend zu den
// Hindernissen aus game.js). userData: { crystal, crystalMat, ring, fill }.
const ShrineKK = {};
function buildShrineKK() {
  if (!ShrineKK.geo) {
    const B = new SiteBatch();
    B.add(mergeParts([
      { geo: GEO.cyl12, color: 0x8b959c, pos: [0, 0.12, 0], scale: [2.9, 0.34, 2.9] },
      { geo: GEO.cyl12, color: 0xa8b2b8, pos: [0, 0.36, 0], scale: [2.1, 0.2, 2.1] },
    ]), 0, 0, 0, 0, 1);
    B.add(Props.geo('column', 1.4), 0, 0.42, 0, Math.PI / 4, 1);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4;
      B.add(Props.geo('fencePost', 1.1), Math.cos(a) * 3.4, -0.05, Math.sin(a) * 3.4, -a, 1);
      const ca = a + Math.PI / 4;
      B.add(Props.geo('candles', 1), Math.cos(ca) * 0.95, 0.42, Math.sin(ca) * 0.95, -ca, 0.9);
    }
    ShrineKK.geo = B.geometry();
    // ferne Stufe (ab 30 m zur Kamera): ohne die kleinen Kerzen – 40 % der Dreiecke
    B.items = B.items.filter((it) => it.geo !== Props.geo('candles', 1));
    ShrineKK.farGeo = B.geometry();
    ShrineKK.mat = mat({ vertexColors: true, rough: 0.9 });
    addWind(ShrineKK.mat, 0); // nur der Durchblick: Pfosten verdecken nie die Spielfigur
    ShrineKK.ringGeo = new THREE.RingGeometry(3.25, 3.6, 48);
    ShrineKK.fillGeo = new THREE.CircleGeometry(3.25, 48);
  }
  const g = new THREE.LOD();
  const base = new THREE.Mesh(ShrineKK.geo, ShrineKK.mat); base.castShadow = GFX.shadows;
  const baseFar = new THREE.Mesh(ShrineKK.farGeo, ShrineKK.mat); baseFar.castShadow = GFX.shadows;
  g.addLevel(base, 0); g.addLevel(baseFar, 30, 0.1);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xc9a6ff, emissive: 0x7a3cf0, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true });
  const crystal = part(g, GEO.oct, crystalMat, 0.9, 1.6, 0.9, 0, 2.9, 0);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const ring = new THREE.Mesh(ShrineKK.ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
  g.add(ring);
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const fill = new THREE.Mesh(ShrineKK.fillGeo, fillMat);
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.14; fill.scale.setScalar(0.001);
  g.add(fill);
  g.userData = { crystal, crystalMat, ring, fill };
  return g;
}
const ChestParts = {};
function buildChestShapes(free) {
  const g = new THREE.Group();
  if (!ChestParts.mat) {
    ChestParts.mat = mat({ vertexColors: true, rough: 0.55, metal: 0.25, rim: 0.2 });
    ChestParts.glowGeo = new THREE.CylinderGeometry(0.9, 0.9, 7, 16, 1, true);
    const lidGeo = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, false, 0, Math.PI);
    const R = Math.PI / 2;
    const mk = (wood) => ({
      body: mergeParts([
        { geo: GEO.rbox, color: wood, pos: [0, 0.38, 0], scale: [1.3, 0.75, 0.9] },
        { geo: GEO.rbox, color: 0x3a2412, pos: [0, 0.78, 0], scale: [1.2, 0.08, 0.8] },
        { geo: GEO.rbox, color: 0xffcf4a, pos: [-0.42, 0.4, 0], scale: [0.14, 0.8, 0.96] },
        { geo: GEO.rbox, color: 0xffcf4a, pos: [0.42, 0.4, 0], scale: [0.14, 0.8, 0.96] },
      ]),
      lid: mergeParts([
        { geo: lidGeo, color: wood, pos: [0, 0, 0.45], scale: [0.9, 1.3, 0.9], rot: [0, 0, R] },
        { geo: lidGeo, color: 0xffcf4a, pos: [-0.42, 0, 0.45], scale: [0.92, 0.14, 0.92], rot: [0, 0, R] },
        { geo: lidGeo, color: 0xffcf4a, pos: [0.42, 0, 0.45], scale: [0.92, 0.14, 0.92], rot: [0, 0, R] },
        { geo: GEO.rbox, color: 0xffcf4a, pos: [0, -0.05, 0.93], scale: [0.24, 0.3, 0.1] },
      ]),
    });
    ChestParts.normal = mk(0xa0612d);
    ChestParts.free = mk(0x7c46d8);
  }
  const geos = free ? ChestParts.free : ChestParts.normal;
  const body = new THREE.Mesh(geos.body, ChestParts.mat); body.castShadow = GFX.shadows; g.add(body);
  const lid = new THREE.Group(); lid.position.set(0, 0.76, -0.45); g.add(lid);
  const lidMesh = new THREE.Mesh(geos.lid, ChestParts.mat); lidMesh.castShadow = GFX.shadows; lid.add(lidMesh);
  const glow = new THREE.Mesh(ChestParts.glowGeo,
    new THREE.MeshBasicMaterial({ color: free ? 0xc58bff : 0xffd75e, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, blending: THREE.AdditiveBlending }));
  glow.position.y = 3.5;
  g.add(glow);
  addOutline(g, 0.04);
  g.userData = { lid, glow };
  return g;
}

const ShrineParts = {};
function buildShrineShapes() {
  const g = new THREE.Group();
  if (!ShrineParts.geo) {
    const parts = [
      { geo: GEO.cyl12, color: 0xa39b89, pos: [0, 0.2, 0], scale: [2.4, 0.4, 2.4] },
      { geo: GEO.cyl12, color: 0xc4bcaa, pos: [0, 1.05, 0], scale: [1.1, 1.4, 1.1] },
      { geo: GEO.cyl12, color: 0xa39b89, pos: [0, 1.85, 0], scale: [1.4, 0.25, 1.4] },
      { geo: GEO.ball1, color: 0x6fa34a, pos: [0.3, 0.42, 0.4], scale: [1.2, 0.3, 1.0] },
    ];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + Math.PI / 4, x = Math.cos(a) * 3.4, z = Math.sin(a) * 3.4;
      parts.push({ geo: GEO.rbox, color: 0xc4bcaa, pos: [x, 1.05, z], scale: [0.5, 2.3, 0.5] });
      parts.push({ geo: GEO.rbox, color: 0xa39b89, pos: [x, 2.3, z], scale: [0.7, 0.25, 0.7] });
    }
    ShrineParts.geo = mergeParts(parts);
    ShrineParts.mat = mat({ vertexColors: true, rough: 0.92 });
    ShrineParts.ringGeo = new THREE.RingGeometry(3.25, 3.6, 48);
    ShrineParts.fillGeo = new THREE.CircleGeometry(3.25, 48);
  }
  const base = new THREE.Mesh(ShrineParts.geo, ShrineParts.mat); base.castShadow = GFX.shadows; g.add(base);
  const crystalMat = new THREE.MeshStandardMaterial({ color: 0xc9a6ff, emissive: 0x7a3cf0, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true });
  const crystal = part(g, GEO.oct, crystalMat, 0.9, 1.6, 0.9, 0, 2.9, 0);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const ring = new THREE.Mesh(ShrineParts.ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
  g.add(ring);
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });
  const fill = new THREE.Mesh(ShrineParts.fillGeo, fillMat);
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.14; fill.scale.setScalar(0.001);
  g.add(fill);
  g.userData = { crystal, crystalMat, ring, fill };
  return g;
}
