'use strict';
// Arschhero – Spielwelt: Gelände, Teiche, Gras, Bäume, Ruinen, Friedhöfe, Hindernisse, Truhen und Schreine.
// Bäume, Felsen, Ruinen, Friedhöfe, Truhen und Wolken sind KayKit-Modelle (assets/props_world.js,
// CC0, Kay Lousberg). Fehlt das Paket, baut die Welt dieselben Dinge aus einfachen Grundformen.
// Vier Karten (Aussehen in MAP_LOOKS, maps.js): setMap(id) baut Gelände, Wasser und Deko um und stellt
// Himmel, Licht, Nebel, Gras und Wetter auf die Karte ein.

const W = {
  renderer: null, scene: null, camera: null,
  obstacles: [], obsGrid: null, obsCell: 8, obsN: 0, hit: null, // hit: zuletzt berührtes Hindernis (pushOutOfObstacles)
  clouds: [], windMats: [],
  map: null, look: null, mapMs: 0, // Karte (setMap), ihr Aussehen (MAP_LOOKS) und Dauer des letzten Umbaus (ms)
};
// Ende des Nebels (m): Was weiter weg ist, hat genau die Farbe des Horizonts und wird gar nicht gezeichnet
const FOG_END = 185;

function initWorld(canvas) {
  setupRenderer(canvas);
  Surf.init(); // Rauschen und Oberflächen (Mittel/Hoch, siehe surface.js)
  const scene = new THREE.Scene();
  W.scene = scene;
  scene.fog = new THREE.Fog(GFX.fogColor.clone(), 55, FOG_END);
  W.camera = new THREE.PerspectiveCamera(60, 1, 0.1, 270);
  GFX.dotTex = softDotTexture();
  GFX.puffTex = puffTexture();
  GFX.slashTex = slashTexture();
  GFX.leafTex = leafTexture();
  // Grundformen werden überall geteilt: beim Kartenwechsel nie freigeben
  for (const k in GEO) GEO[k].userData.keep = true;
  setupLights(scene);
  W.sky = buildSkyDome(scene);
  buildClouds();
  buildGrass();
  buildWeather();
  if (GFX.bloom) Post.init();
  Licht.welt();
  setMap(typeof mapId === 'function' ? mapId() : 'hills');
  // Shader aller Karten vorab übersetzen (beim Kartenwechsel entsteht so kein neues Programm)
  if (typeof Warmup !== 'undefined') Warmup.add(mapProgramProbe);
}

// ---------- Karten ----------
// Baut die Welt auf die Karte id um. Nur außerhalb einer laufenden Runde (game.js: withMap, startRun).
// Unbekannte Karte = Grüne Hügel; steht die Karte schon, passiert nichts. Alle Materialien bleiben dieselben
// (nur andere Werte), darum entsteht beim Umbau kein neues Shader-Programm. Was nur zur alten Karte gehört
// (Deko-Puffer, Orte, Wasser, Kontaktschatten), wird freigegeben; das Gelände wird an Ort und Stelle neu
// berechnet. Danach sind W.obstacles neu gefüllt (W.baseObstacles = undefined) und das Raster gebaut.
function setMap(id) {
  if (!MAP_LOOKS[id]) id = 'hills';
  if (W.map === id) return;
  const t0 = performance.now();
  clearMap();
  W.map = id;
  const L = W.look = MAP_LOOKS[id];
  Farbton.karte(id);
  applyGround(L);
  buildTerrain();
  applyLook(L);
  buildWater();
  buildDecorations();
  Licht.karte(L); // Schattenton, Wolkenschatten und Spiegelung der Seen (light.js)
  W.baseObstacles = undefined;
  W.terrainShown = false; // im ersten Bild alle Geländestücke zeigen (hochladen), siehe updateTerrainCull
  W.mapMs = Math.round(performance.now() - t0);
}
// Puffer einer Geometrie auf der Grafikkarte freigeben. Grundformen (GEO, userData.keep) nutzen auch Figuren
// und Effekte: die bleiben. Requisiten aus dem Zwischenspeicher behalten ihre Daten und werden bei Bedarf neu
// hochgeladen.
function dropGeo(g) { if (g && !g.userData.keep) g.dispose(); }
function clearMap() {
  if (!W.map) return;
  clearDeco();
  // three.js lädt die Puffer einer Geometrie höchstens einmal je Bildnummer hoch, und der Schattendurchlauf des
  // letzten Bildes trägt schon die Nummer des nächsten. Requisiten, die auch die neue Karte benutzt, blieben sonst
  // ohne Puffer und damit unsichtbar, sobald vor der Schattenkarte gezeichnet wird (Spiegelbild): weiterzählen.
  if (W.renderer) W.renderer.info.render.frame++;
  if (W.water) { W.scene.remove(W.water); W.water.geometry.dispose(); W.water = null; }
}
function clearDeco() {
  const S = W.scene;
  for (const t of Deco.types) {
    for (const m of [t.mesh, t.lodMesh, t.shadowMesh]) if (m) { S.remove(m); m.dispose(); }
    dropGeo(t.geo);
    if (t.lod) dropGeo(t.lod.geo);
  }
  for (const m of Deco.sites) { S.remove(m); dropGeo(m.geometry); }
  for (const m of Deco.extra) { S.remove(m); m.traverse((o) => { if (o.geometry) dropGeo(o.geometry); }); }
  for (const m of [Deco.blobMesh, Deco.poolMesh]) if (m) { S.remove(m); m.geometry.dispose(); m.dispose(); }
  Schacht.weg();
  Deco.types.length = 0; Deco.sites.length = 0; Deco.extra.length = 0;
  Deco.blobs.length = 0; Deco.glows.length = 0; Deco.pools.length = 0; Deco.spin.length = 0;
  Film.dauer.length = 0; // Fackeln und Lagerfeuer
  Deco.blobMesh = null; Deco.poolMesh = null; Deco.ranges = []; Deco.tileBox = null;
  Deco.lastX = 1e9; Deco.lastZ = 1e9;
  W.obstacles.length = 0; W.ruins = [];
}
// Bodenform und -farben der Karte (groundHeight in core.js, groundColor, Gras-Shader)
function applyGround(L) {
  const g = L.ground;
  GROUND.own = g.own; GROUND.rim = g.rim; GROUND.wave = g.wave || 0; GROUND.peak = g.peak; GROUND.lake = g.lake || 0.3;
  for (const k in L.colors) if (TC[k] && TC[k].isColor) TC[k].set(L.colors[k]);
  TC.snowY = L.colors.snowY; TC.extra = L.colors.extra;
  PATH.length = 0; PATH.push(...g.path);
  if (g.own) _groundU.uG.value.set(g.own);
  _groundU.uG.value[19] = GROUND.lake;
  _groundU.uGR.value.set(g.own ? 1 : 0, g.rim, g.peak, g.pathB);
  if (W.grass) {
    const u = W.grass.material.uniforms;
    u.uPath.value.set(g.path[0], g.path[1], g.path[2], g.path[3]); u.uPathC.value = g.path[4];
  }
}
// Licht, Nebel, Himmel, Wolken, Wasser, Gras und Wetter der Karte (nur Werte, keine neuen Materialien)
function applyLook(L) {
  const S = W.scene, R = W.renderer;
  S.fog.color.set(L.fog.color); S.fog.near = L.fog.near; S.fog.far = Math.min(L.fog.far, FOG_END);
  GFX.fogColor.copy(S.fog.color);
  R.toneMappingExposure = L.exposure;
  R.setClearColor(L.clear);
  // Sonne (im Moor das Mondlicht) und Himmelslicht; die Schattenkamera richtet sich nach der Sonne
  GFX.sunDir.fromArray(L.sun.dir).normalize();
  W.sun.color.set(L.sun.color); W.sun.intensity = L.sun.power;
  W.hemi.color.set(L.hemi.sky); W.hemi.groundColor.set(L.hemi.ground); W.hemi.intensity = L.hemi.power;
  updateShadowAxes();
  if (!GFX.shadows) { W.sun.position.copy(GFX.sunDir).multiplyScalar(90); W.sun.target.position.set(0, 0, 0); }
  const su = W.sky.material.uniforms, sk = L.sky;
  su.top.value.set(sk.top); su.mid.value.set(sk.mid); su.bottom.value.set(sk.bottom); su.sunC.value.fromArray(sk.sun);
  su.extra.value.set(sk.sunGlow, sk.moonGlow, sk.stars, 0);
  if (sk.moon) su.moonDir.value.fromArray(sk.moon).normalize();
  const be = L.berge;
  su.uBerg.value.set(be.hoch, be.zack, be.schnee, 0); su.bergA.value.set(be.fern); su.bergB.value.set(be.nah);
  const cm = W.cloudMat;
  cm.color.set(L.clouds.color); cm.emissive.set(L.clouds.emissive); cm.emissiveIntensity = L.clouds.glow;
  const wu = waterMaterial().uniforms, wa = L.water;
  wu.uShallow.value.fromArray(wa.shallow); wu.uDeep.value.fromArray(wa.deep); wu.uSkyC.value.fromArray(wa.sky);
  wu.uSpec.value.fromArray(wa.spec); wu.uFoam.value.fromArray(wa.foam); wu.uWat.value.set(wa.alpha[0], wa.alpha[1], wa.ice);
  // Eis liegt nur Zentimeter über dem Grund: leicht nach vorn versetzen, damit es nie flimmert
  const wm = waterMaterial();
  wm.polygonOffset = !!wa.ice; wm.polygonOffsetFactor = -1; wm.polygonOffsetUnits = -2;
  if (W.grass) {
    const u = W.grass.material.uniforms, gr = L.grass;
    u.uBase0.value.fromArray(gr.base[0]); u.uBase1.value.fromArray(gr.base[1]);
    u.uTip0.value.fromArray(gr.tip[0]); u.uTip1.value.fromArray(gr.tip[1]);
    u.uLight.value = gr.light;
    W.grass.geometry.instanceCount = Math.max(1, Math.round(W.grassCount * gr.density));
  }
  blobMaterial().uniforms.uColor.value.fromArray(L.blob);
  Surf.look(L);
  W.terrainMat.userData.poolC.value.fromArray(L.pools && L.pools.player ? L.pools.player : [0, 0, 0]);
  if (L.pools) poolMaterial().uniforms.uColor.value.fromArray(L.pools.color);
  setupWeather(L.weather);
  atmosKarte(L); // Bodennebel, Lichtstrahlen, Leuchten und Bildton (atmos.js)
  Enemies.karte(L);
  Spuren.karte(L);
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
    Surf.tag(out, key);
    // Bleibt im Zwischenspeicher; beim Kartenwechsel werden nur die Puffer auf der Grafikkarte frei
    // (dispose) und beim nächsten Gebrauch neu hochgeladen
    this.cache[id] = out;
    return out;
  },
  // Farbe umfärben (z. B. lila Gratistruhe): fn(hsl) ändert h/s/l des sRGB-Farbtons
  recolor(geo, fn) {
    const g = geo.clone(), c = g.attributes.color, col = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 };
    g.userData = {}; // clone() teilt sonst userData (keep) mit dem Original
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
    for (const it of this.items) it.geo = eckenAO(Surf.tag(it.geo)); // Arten vor der Verdeckung bestimmen (reine Farben)
    let nv = 0, ni = 0;
    for (const it of this.items) { const g = it.geo; nv += g.attributes.position.count; ni += g.index ? g.index.count : g.attributes.position.count; }
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), art = Surf.on ? new Float32Array(nv) : null, kante = art && new Uint8Array(nv * 3);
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
      if (art && g.attributes.aArt) art.set(g.attributes.aArt.array, vo);
      if (art && g.attributes.aKante) kante.set(g.attributes.aKante.array, vo * 3);
      if (I) for (let i = 0; i < I.count; i++) idx[io++] = vo + I.getX(i);
      else for (let i = 0; i < P.count; i++) idx[io++] = vo + i;
      vo += P.count;
    }
    const g = new THREE.BufferGeometry();
    if (art) { g.setAttribute('aArt', new THREE.BufferAttribute(art, 1)); g.setAttribute('aKante', new THREE.BufferAttribute(kante, 3, true)); }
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

// Wolken: KayKit-Wolken (je Art ein InstancedMesh) oder, ohne Modelle, Wolkenballen.
// Farbe und Leuchten stellt die Karte ein (applyLook).
function buildClouds() {
  const cloudMat = mat({ color: 0xffffff, emissive: 0xc3d3e6, emissiveIntensity: 0.5, rough: 1, vertexColors: Props.ok(), art: false });
  cloudMat.fog = false;
  W.cloudMat = cloudMat;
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
        if (!imBlick(B, 0, 0)) continue;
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
// Mit w (Mittel/Hoch, siehe Surf.terrain) bleibt c die reine Wiesenfarbe, und Erde, Fels, Laub/Torf und Nässe
// kommen als Gewichte 0…1 in w: Der Shader mischt sie mit unregelmäßigen, klaren Rändern hinein.
function groundColor(x, y, z, ny, c, w) {
  const WL = CONFIG.WATER_LEVEL;
  if (w) w[0] = w[1] = w[2] = w[3] = 0;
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
  if (n4 > 0.78 && inside) { if (w) w[0] = smoothstep(0.76, 0.93, n4) * 0.75; else c.lerp(TC.dirtDark, smoothstep(0.78, 0.95, n4) * 0.7); }
  const d = Math.hypot(x, z);
  if (d < 8) { if (w) w[0] = Math.max(w[0], 0.5 * smoothstep(8, 3, d)); else c.lerp(TC.dirt, 0.45 * smoothstep(8, 3, d)); }
  // Trampelpfade mit dunklerem Rand (Verlauf je Karte, PATH)
  const P = PATH, path = Math.min(Math.abs(Math.sin(x * P[0]) * P[1] - z), Math.abs(Math.cos(z * P[2]) * P[3] + P[4] - x));
  if (path < 3.4 && inside) {
    c.lerp(TC.grassShade, 0.35 * smoothstep(3.4, 2.4, path) * smoothstep(1.2, 2.2, path));
    if (!w) c.lerp(TC.dirt, 0.8 * smoothstep(2.4, 0.8, path)); // mit w rechnet der Shader die Wege selbst
  }
  if (TC.extra) groundExtra(x, y, z, ny, c, n3, inside, path, w);
  if (y < WL + 0.45) c.lerp(TC.sand, smoothstep(WL + 0.45, WL + 0.05, y));
  if (y < WL - 0.1) c.lerp(TC.lakeBed, smoothstep(WL - 0.1, WL - 0.8, y));
  const steep = smoothstep(0.86, 0.7, ny) * 0.9, e = Math.max(Math.abs(x), Math.abs(z));
  const edge = smoothstep(CONFIG.MAP_HALF + 14, CONFIG.MAP_HALF + 26, e) * 0.4;
  if (!w) { c.lerp(TC.rock, steep); c.lerp(TC.rock, edge); }
  const sy = TC.snowY, sn = y > sy ? smoothstep(sy, sy + 4, y) * (TC.extra === 'frost' ? smoothstep(0.62, 0.8, ny) : 1) : 0;
  if (sn > 0) c.lerp(TC.snow, sn);
  if (w) {
    // Ufer: Erde und Laub weichen dem Sand (Farbe in c, Art und Nässe über w[3]); Schnee deckt alles zu
    const shore = smoothstep(WL + 0.5, WL + 0.1, y), k = (1 - shore) * (1 - sn);
    w[0] *= k; w[2] *= 1 - sn;
    w[1] = (1 - (1 - steep) * (1 - edge)) * (1 - sn);
    w[3] = TC.extra === 'frost' ? 0 : shore;
  }
  return c;
}
// Farben des Bodens; setMap stellt sie auf die Karte ein (MAP_LOOKS.*.colors)
const TC = {
  grassDeep: new THREE.Color(0x3f8f34), grassMid: new THREE.Color(0x5cad3f), grassLight: new THREE.Color(0x92cc55),
  grassShade: new THREE.Color(0x2f7a32), grassSun: new THREE.Color(0xa6d65e), dirtDark: new THREE.Color(0x9a7448),
  meadow: new THREE.Color(0xb8cf5c), dirt: new THREE.Color(0xc59a62), sand: new THREE.Color(0xe2cf96),
  lakeBed: new THREE.Color(0x6f8a5a), rock: new THREE.Color(0x8f8a7e), snow: new THREE.Color(0xf4f7fb),
  snowY: 15, extra: null,
  leafA: new THREE.Color(0xbf5426), leafB: new THREE.Color(0xd99a35), bog: new THREE.Color(0x1f2a2b),
  moss: new THREE.Color(0x58744f), iceBlue: new THREE.Color(0xa9c1da), drift: new THREE.Color(0xfbfdff),
};
// Trampelpfade: |sin(x·P0)·P1 − z| und |cos(z·P2)·P3 + P4 − x| (Grüne Hügel: wie bisher)
const PATH = [0.035, 30, 0.029, 38, 12];
// Was nur eine Karte hat: Laubteppich (Herbst), Heide und Moor am Wasser (Moor), Schneewehen und
// bläuliche Mulden (Frost)
function groundExtra(x, y, z, ny, c, n3, inside, path, w) {
  const WL = CONFIG.WATER_LEVEL, ex = TC.extra;
  if (ex === 'leaves') {
    // Laub: rostrote Teppiche und goldene Flecken, auf Pfaden zertreten
    const n5 = Math.sin(x * 0.21 + Math.sin(z * 0.17) * 2.3) * Math.sin(z * 0.23 + Math.cos(x * 0.13) * 1.9);
    const onPath = smoothstep(1.2, 2.6, path);
    if (w) w[2] = Math.max(smoothstep(0.3, 0.7, n5), smoothstep(-0.45, -0.8, n5)) * onPath;
    else if (n5 > 0.4) c.lerp(TC.leafA, smoothstep(0.4, 0.85, n5) * 0.6 * onPath);
    else if (n5 < -0.55) c.lerp(TC.leafB, smoothstep(-0.55, -0.9, n5) * 0.5 * onPath);
  } else if (ex === 'moor') {
    // Moos auf Kuppen, dunkler Torf am Wasser
    if (n3 < -0.2) c.lerp(TC.moss, smoothstep(-0.2, -0.8, n3) * 0.35);
    if (y < WL + 1.4) { if (w) w[2] = smoothstep(WL + 1.4, WL + 0.2, y); c.lerp(TC.bog, smoothstep(WL + 1.4, WL + 0.2, y) * (w ? 0.3 : 0.65)); }
  } else if (ex === 'frost') {
    // Schneewehen hell, Mulden und Senken eisblau
    const n6 = Math.sin(x * 0.12 + Math.sin(z * 0.09) * 2.6) * Math.sin(z * 0.14 - Math.cos(x * 0.07) * 1.8);
    if (n6 > 0.5 && inside) c.lerp(TC.drift, smoothstep(0.5, 0.9, n6) * 0.6);
    if (y < 0) c.lerp(TC.iceBlue, smoothstep(0, -3, y) * 0.45);
  }
}

// Gelände in 7×7 Stücken zu je 32×32 Zellen (1,25 m) mit drei Auflösungen: in der Nähe der Kamera voll,
// weiter weg nur jede zweite bzw. vierte Gitterlinie. Stücke außerhalb des Sichtfelds oder hinter dem
// Nebel werden gar nicht gezeichnet. Jedes Stück hat am Rand eine „Schürze“ (senkrechter Streifen nach
// unten), damit zwischen Stücken verschiedener Auflösung keine Ritzen aufgehen. Normalen kommen aus
// Höhenunterschieden, darum gibt es an den Nähten keine Kanten.
// Beim Kartenwechsel bleiben Stücke, Index-Puffer und Material dieselben: Höhen, Normalen und Farben
// werden in die vorhandenen Puffer neu geschrieben (jede Höhe nur einmal berechnet, Normalen aus dem Feld).
const Terrain = { hgt: null };
function buildTerrain() {
  const half = CONFIG.WORLD_HALF, seg = 224, N = 7, cs = seg / N, n1 = cs + 1, cell = (half * 2) / seg;
  const SKIRT = 2.5, nv = n1 * n1 + 4 * n1;
  const c = new THREE.Color(), e = cell, wt = Surf.on ? [0, 0, 0, 0] : null;
  // Randpunkt t der Seite (0 Süd, 1 Nord, 2 West, 3 Ost) im Gitter und seine Kopie unten an der Schürze
  const edge = (side, t) => (side === 0 ? t : side === 1 ? cs * n1 + t : side === 2 ? t * n1 : t * n1 + cs);
  const skirt = (side, t) => n1 * n1 + side * n1 + t;
  if (!W.terrainChunks) makeTerrainChunks(half, seg, N, cs, n1, cell, nv, edge, skirt);
  // Höhen aller Gitterpunkte, mit einem Punkt Rand ringsum für die Normalen
  const G = seg + 3, hgt = Terrain.hgt || (Terrain.hgt = new Float64Array(G * G));
  for (let j = 0; j < G; j++) {
    const z = -half + (j - 1) * cell;
    for (let i = 0; i < G; i++) hgt[j * G + i] = groundHeight(-half + (i - 1) * cell, z);
  }
  for (const mesh of W.terrainChunks) {
    const L = mesh.userData.lod, cx = L.cx, cz = L.cz, at = mesh.geometry.attributes;
    const pos = at.position.array, nor = at.normal.array, col = at.color.array, gw = wt ? at.aGrund.array : null;
    let yMin = 1e9, yMax = -1e9;
    for (let j = 0; j <= cs; j++) {
      for (let i = 0; i <= cs; i++) {
        const gi = cx * cs + i, gj = cz * cs + j, k = j * n1 + i, h = (gj + 1) * G + gi + 1;
        const x = -half + gi * cell, z = -half + gj * cell, y = hgt[h];
        let nx = hgt[h - 1] - hgt[h + 1], ny = 2 * e, nz = hgt[h - G] - hgt[h + G];
        const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
        pos[k * 3] = x; pos[k * 3 + 1] = y; pos[k * 3 + 2] = z;
        nor[k * 3] = nx; nor[k * 3 + 1] = ny; nor[k * 3 + 2] = nz;
        groundColor(x, y, z, ny, c, wt);
        if (gw) for (let q = 0; q < 4; q++) gw[k * 4 + q] = wt[q] * 255 + 0.5;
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
        if (gw) for (let q = 0; q < 4; q++) gw[to * 4 + q] = gw[from * 4 + q];
        pos[to * 3 + 1] -= SKIRT;
      }
    }
    at.position.needsUpdate = true; at.normal.needsUpdate = true; at.color.needsUpdate = true;
    if (gw) at.aGrund.needsUpdate = true;
    mesh.geometry.computeBoundingSphere();
    L.box[1] = yMin - SKIRT; L.box[4] = yMax;
  }
}
// Einmal: 7×7 Stücke mit Puffern, UV, gemeinsamen Index-Puffern und Material
function makeTerrainChunks(half, seg, N, cs, n1, cell, nv, edge, skirt) {
  // Auf Mittel/Hoch liefert das Rauschen die Struktur (Surf.terrain), sonst eine feine Graszeichnung
  const m = W.terrainMat = mat({ vertexColors: true, map: Surf.on ? null : groundDetailTexture(), rough: 0.96, art: false });
  // Licht um die Spielfigur (Geistermoor: warmer Schein auf dem Boden, schmiegt sich an jeden Hang).
  // uPool: Mitte und Halbmesser, uPoolC: Farbe mal Stärke (auf den anderen Karten 0 – gleiches Programm)
  const pool = { value: new THREE.Vector4(0, -999, 0, 8) }, poolC = { value: new THREE.Vector3() };
  m.userData.pool = pool; m.userData.poolC = poolC;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPool = pool; sh.uniforms.uPoolC = poolC;
    sh.vertexShader = 'varying vec3 vGPos;\n' + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vGPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
    sh.fragmentShader = 'uniform vec4 uPool;\nuniform vec3 uPoolC;\nvarying vec3 vGPos;\n' + sh.fragmentShader.replace('#include <tonemapping_fragment>', `{
        float pd = clamp(distance(vGPos, uPool.xyz) / uPool.w, 0.0, 1.0);
        gl_FragColor.rgb += uPoolC * diffuseColor.rgb * (1.0 - pd) * (1.0 - pd);
      }
      #include <tonemapping_fragment>`);
  };
  m.customProgramCacheKey = () => 'ground';
  Surf.terrain(m);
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
      const uv = new Float32Array(nv * 2);
      for (let j = 0; j <= cs; j++) {
        for (let i = 0; i <= cs; i++) {
          const gi = cx * cs + i, gj = cz * cs + j, k = j * n1 + i;
          uv[k * 2] = gi / seg; uv[k * 2 + 1] = 1 - gj / seg;
        }
      }
      for (let side = 0; side < 4; side++) {
        for (let t = 0; t <= cs; t++) { const from = edge(side, t), to = skirt(side, t); uv[to * 2] = uv[from * 2]; uv[to * 2 + 1] = uv[from * 2 + 1]; }
      }
      // Die Auflösung wechselt nur den Index (alle drei Index-Puffer teilen sich alle Stücke)
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(nv * 3), 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
      if (Surf.on) geo.setAttribute('aGrund', new THREE.BufferAttribute(new Uint8Array(nv * 4), 4, true));
      geo.setIndex(lodIndex[0]);
      const x0 = -half + cx * cs * cell, z0 = -half + cz * cs * cell;
      const mesh = new THREE.Mesh(geo, m);
      mesh.receiveShadow = GFX.shadows;
      mesh.matrixAutoUpdate = false;
      mesh.frustumCulled = false; // eigenes Culling in updateTerrainCull
      mesh.userData.lod = { idx: lodIndex, level: 0, cx, cz, box: new Float32Array([x0, 0, z0, x0 + cs * cell, 0, z0 + cs * cell]) };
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
    const vis = all || (d < far && imBlick(b, 0, 1));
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
  // Mit Spiegelbild (Mittel, Hoch) ein feineres Netz: glattere Ufer für Schaum und Raureif
  const WL = CONFIG.WATER_LEVEL, H = CONFIG.MAP_HALF + 6, cell = Spiegel.an ? 0.8 : 1.6;
  const n = Math.ceil((H * 2) / cell);
  const pos = [], depth = [], idx = [];
  // Höhe jeder Gitterecke nur einmal berechnen
  const m = n + 1, hoehe = new Float64Array(m * m), vid = new Int32Array(m * m).fill(-1);
  for (let i = 0, k = 0; i < m; i++) for (let j = 0; j < m; j++, k++) hoehe[k] = groundHeight(-H + i * cell, -H + j * cell);
  // Zugefrorene Teiche sind nur wenige Zentimeter tief (man läuft auf dem Eis, siehe GROUND.lake); ihre
  // Färbung folgt trotzdem der Tiefe, die sie als Wasser hätten
  const dk = 0.3 / GROUND.lake;
  const vert = (i, j) => {
    const k = i * m + j;
    if (vid[k] < 0) {
      vid[k] = depth.length;
      pos.push(-H + i * cell, WL, -H + j * cell); depth.push((WL - hoehe[k]) * dk);
    }
    return vid[k];
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const k = i * m + j;
      if (Math.min(hoehe[k], hoehe[k + m], hoehe[k + 1], hoehe[k + m + 1]) > WL + 0.05) continue;
      const a = vert(i, j), b = vert(i + 1, j), c = vert(i, j + 1), d = vert(i + 1, j + 1);
      idx.push(a, c, b, b, c, d);
    }
  }
  if (!idx.length) return;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('depth', new THREE.Float32BufferAttribute(depth, 1));
  geo.setIndex(idx);
  const mesh = new THREE.Mesh(geo, waterMaterial());
  mesh.renderOrder = 3;
  W.scene.add(mesh);
  W.water = mesh;
}
// Ein Wasser-Material für alle Karten (Farben als Uniforms, siehe MAP_LOOKS.*.water); uWat: Deckkraft am
// Ufer und in der Tiefe, z = 1: zugefroren (Eis mit Rissen, Raureif am Ufer, ohne Wellen und Schaum)
// Auf Mittel und Hoch mit Wellen, Spiegelbild und Schatten: seeMaterial in light.js
function waterMaterial() {
  if (W.waterMat) return W.waterMat;
  if (Spiegel.an) return (W.waterMat = seeMaterial(Spiegel));
  const v3 = (r, g, b) => ({ value: new THREE.Vector3(r, g, b) });
  return (W.waterMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, {
      uTime: GFX.timeUniform, sunDir: { value: GFX.sunDir },
      uShallow: v3(0.12, 0.62, 0.62), uDeep: v3(0.02, 0.17, 0.34), uSkyC: v3(0.42, 0.66, 0.9),
      uSpec: v3(1.0, 0.92, 0.75), uFoam: v3(0.95, 0.98, 1.0), uWat: v3(0.55, 0.9, 0),
    }),
    vertexShader: `attribute float depth; varying float vDepth; varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main(){ vDepth = depth; vec4 wp = modelMatrix * vec4(position, 1.0); vWorld = wp.xyz;
        vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    // Tiefe färbt (türkis am Ufer, tiefblau in der Mitte), Fresnel spiegelt den Himmel,
    // Sonnenglitzern und ein wandernder Schaumsaum am Ufer. Auf Niedrig ohne Glitzer/zweite Welle.
    fragmentShader: `uniform float uTime; uniform vec3 sunDir; varying float vDepth; varying vec3 vWorld;
      uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uSkyC; uniform vec3 uSpec; uniform vec3 uFoam; uniform vec3 uWat;
      #include <fog_pars_fragment>
      void main(){
        float d = vDepth;
        if (d < -0.02) discard;
        vec3 v = normalize(cameraPosition - vWorld);
        vec3 c;
        float a;
        if (uWat.z > 0.5) {
          // Eis: glatte Fläche, Schlieren, feine Risse, Glanz der Sonne und Raureif am Ufer
          vec2 q = vWorld.xz;
          c = mix(uShallow, uDeep, smoothstep(0.0, 1.4, d));
          float n = sin(q.x * 0.9 + sin(q.y * 0.7) * 1.8) * sin(q.y * 1.1 + sin(q.x * 0.6) * 1.5);
          c *= 0.94 + 0.08 * n;
          float cr = abs(sin(q.x * 0.47 + sin(q.y * 0.39) * 2.3) * sin(q.y * 0.53 + sin(q.x * 0.31) * 1.9));
          float cr2 = abs(sin(q.x * 1.31 - q.y * 0.87 + sin(q.y * 0.6) * 1.2));
          c = mix(c, uFoam, smoothstep(0.035, 0.0, cr) * 0.6 + smoothstep(0.02, 0.0, cr2) * 0.25 * smoothstep(0.2, 0.8, d));
          float fres = pow(1.0 - max(v.y, 0.0), 3.0);
          c = mix(c, uSkyC, fres * 0.45);
          float spec = pow(max(dot(reflect(-sunDir, vec3(0.0, 1.0, 0.0)), v), 0.0), 40.0);
          c += uSpec * spec * 0.55;
          ${GFX.hq ? `float glit = sin(q.x * 9.3) * sin(q.y * 8.1) * sin((q.x - q.y) * 5.7);
          c += uSpec * smoothstep(0.9, 0.99, glit) * 0.6;` : ''}
          float rime = smoothstep(0.3, 0.02, d);
          c = mix(c, uFoam, rime * 0.85);
          a = mix(uWat.x, uWat.y, smoothstep(0.0, 0.5, d));
          a = max(a, rime) * smoothstep(-0.02, 0.04, d);
        } else {
          c = mix(uShallow, uDeep, smoothstep(0.0, 1.3, d));
          float w1 = sin(vWorld.x * 0.9 + uTime * 1.3) * sin(vWorld.z * 0.8 - uTime * 1.1);
          float w2 = sin((vWorld.x + vWorld.z) * 1.7 + uTime * 2.1) * 0.5;
          ${GFX.hq ? 'w2 += sin(vWorld.x * 3.1 - vWorld.z * 2.3 + uTime * 3.4) * 0.25;' : ''}
          vec3 n = normalize(vec3((w1 + w2) * 0.09, 1.0, (w1 - w2) * 0.07));
          float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
          c = mix(c, uSkyC, fres * 0.55);
          // Wellenkämme etwas heller
          c += vec3(0.05, 0.08, 0.08) * smoothstep(0.35, 1.0, w1 + w2);
          float spec = pow(max(dot(reflect(-sunDir, n), v), 0.0), 120.0);
          c += uSpec * spec * 2.2;
          ${GFX.hq ? `float glit = sin(vWorld.x * 7.3 + uTime * 2.9) * sin(vWorld.z * 6.1 - uTime * 2.3) * sin((vWorld.x - vWorld.z) * 4.7 + uTime * 1.7);
          c += (uSpec * 0.5 + vec3(0.5, 0.51, 0.505)) * smoothstep(0.82, 0.98, glit) * (0.35 + fres);` : ''}
          // Schaum: dichter Saum direkt am Ufer und eine zweite, wandernde Linie dahinter
          float wob = sin(uTime * 2.2 + vWorld.x * 2.1 + vWorld.z * 1.4);
          float foam = smoothstep(0.16, 0.0, d) * (0.7 + 0.3 * wob);
          float band = fract(d * 2.6 - uTime * 0.35);
          foam = max(foam, smoothstep(0.1, 0.0, abs(band - 0.5) - 0.06) * smoothstep(0.55, 0.12, d) * (0.45 + 0.2 * wob));
          c = mix(c, uFoam, foam * 0.85);
          a = mix(uWat.x, uWat.y, smoothstep(0.0, 0.9, d));
          a = max(a, foam) * smoothstep(-0.02, 0.04, d);
        }
        gl_FragColor = vec4(c, a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  }));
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
  W.grassCount = count;
  const m = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, groundUniforms(), {
      uTime: GFX.timeUniform, uCenter: { value: new THREE.Vector2() }, uPlayer: { value: new THREE.Vector3(0, -99, 0) },
      uSize: { value: size }, uLight: { value: 1.0 },
      uPath: { value: new THREE.Vector4(0.035, 30, 0.029, 38) }, uPathC: { value: 12 },
      uBase0: { value: new THREE.Vector3(0.035, 0.14, 0.02) }, uBase1: { value: new THREE.Vector3(0.06, 0.2, 0.025) },
      uTip0: { value: new THREE.Vector3(0.15, 0.4, 0.05) }, uTip1: { value: new THREE.Vector3(0.28, 0.5, 0.07) },
    }),
    vertexShader: `uniform float uTime; uniform vec2 uCenter; uniform vec3 uPlayer; uniform float uSize;
      uniform vec4 uPath; uniform float uPathC;
      attribute vec2 aOffset; attribute float aScale; attribute float aAngle; attribute float aTint;
      varying float vH; varying float vTint; varying float vShade;
      #include <fog_pars_vertex>
      ${GLSL_GROUND}
      void main(){
        vec2 rel = mod(aOffset - uCenter + uSize * 0.5, uSize) - uSize * 0.5;
        vec2 wp = uCenter + rel;
        float fade = smoothstep(uSize * 0.5, uSize * 0.5 - 7.0, length(rel));
        fade *= smoothstep(1.0, 2.6, abs(sin(wp.x * uPath.x) * uPath.y - wp.y));
        if (uGR.w > 0.5) fade *= smoothstep(1.0, 2.6, abs(cos(wp.y * uPath.z) * uPath.w + uPathC - wp.x));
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
    fragmentShader: `uniform float uLight; uniform vec3 uBase0; uniform vec3 uBase1; uniform vec3 uTip0; uniform vec3 uTip1;
      varying float vH; varying float vTint; varying float vShade;
      #include <fog_pars_fragment>
      void main(){
        vec3 base = mix(uBase0, uBase1, vTint);
        vec3 tip = mix(uTip0, uTip1, vTint);
        vec3 c = mix(base, tip, smoothstep(0.0, 1.0, vH)) * uLight * vShade;
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
  if (Bilder.spuren) Spuren.gras(m); // Brandflecken und Druckwellen (effekte.js)
  Surf.gras(m);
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
// Bodenform im Shader (Gras, Glühwürmchen): dieselbe Rechnung wie groundHeight in core.js, die Werte der
// Karte kommen als Uniforms (uG: eigene Wellen, [19] Tiefe der Teiche; uGR: x eigene Wellen an, y Randwall, z Gipfel,
// w zweiter Pfad)
const _groundU = { uG: { value: Float32Array.from({ length: 20 }, (_, i) => (i === 19 ? 0.3 : 0)) }, uGR: { value: new THREE.Vector4(0, 20, 0, 0) } };
function groundUniforms() { return { uG: _groundU.uG, uGR: _groundU.uGR }; }
const GLSL_GROUND = `
  uniform float uG[20]; uniform vec4 uGR;
  float groundH(vec2 p) {
    float x = p.x, z = p.y;
    float h = sin(x * 0.045) * cos(z * 0.05) * 2.4 + sin(x * 0.11 + 1.3) * sin(z * 0.09 + 0.7) * 1.1
      + sin((x + z) * 0.024) * 1.6 + cos(x * 0.021 - z * 0.033) * 1.4;
    float d = length(p);
    h *= 0.25 + 0.75 * smoothstep(5.0, 26.0, d);
    if (uGR.x > 0.5) {
      float o = uG[0] * sin(x * uG[1] + uG[2]) * cos(z * uG[3] + uG[4]) + uG[5] * sin(x * uG[6] + uG[7]) * sin(z * uG[8] + uG[9])
        + uG[10] * sin(x * uG[11] + z * uG[12] + uG[13]) + uG[14] * cos(x * uG[15] - z * uG[16] + uG[17]) + uG[18];
      h += (o - h) * smoothstep(8.0, 24.0, d);
    }
    float e = max(abs(x), abs(z));
    float rim = smoothstep(${(CONFIG.MAP_HALF - 2).toFixed(1)}, ${(CONFIG.MAP_HALF + 30).toFixed(1)}, e);
    h += rim * uGR.y;
    if (uGR.z > 0.0) {
      float a = 1.0 - abs(sin(x * 0.058 + sin(z * 0.05) * 1.3)), b = 1.0 - abs(sin(z * 0.053 + sin(x * 0.043) * 1.3)), k = max(a, b);
      h += rim * rim * uGR.z * (0.1 + 0.45 * a * b + 0.6 * k * k);
    }
    float wl = ${CONFIG.WATER_LEVEL.toFixed(2)};
    if (h < wl) h = wl - (wl - h) * uG[19];
    return h;
  }`;
// Flächen, die am Boden liegen (Warnkreise, Ringe, Stoßwellen, Heiliger Kreis, Schreine, Schattenscheiben): Jede Ecke
// sitzt im Vertex-Shader auf der Bodenhöhe, auf Seen auf dem Wasser. So verschwindet am Hang nichts im Gelände und nichts
// schwebt. Gesetzt werden sie wie jedes Netz: Mitte auf bodenHoehe + kleiner Abstand; das Netz braucht genug Ecken.
// umbau(shader), name: weitere Änderungen am Shader und ihr Name (gleicher Name = gleiches Programm)
function bodenHoehe(x, z) { return Math.max(groundHeight(x, z), CONFIG.WATER_LEVEL); }
function amBoden(m, umbau, name) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, groundUniforms());
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      ${GLSL_GROUND}
      float bodenH(vec2 p) { return max(groundH(p), ${CONFIG.WATER_LEVEL.toFixed(2)}); }`)
      .replace('#include <project_vertex>', `vec4 bp = vec4(transformed, 1.0), bm = vec4(0.0, 0.0, 0.0, 1.0);
      #ifdef USE_INSTANCING
        bp = instanceMatrix * bp; bm = instanceMatrix * bm;
      #endif
      bp = modelMatrix * bp; bm = modelMatrix * bm;
      bp.y += bodenH(bp.xz) - bodenH(bm.xz);
      vec4 mvPosition = viewMatrix * bp;
      gl_Position = projectionMatrix * mvPosition;`);
    if (umbau) umbau(s);
  };
  m.customProgramCacheKey = () => 'amBoden' + (name || '');
  m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4;
  return m;
}

// ---------- Wetter: fallende Blätter (Herbst), Glühwürmchen (Moor), Schnee (Frost) ----------
// Ein einziges THREE.Points für alle Karten (ein Draw Call, ein Programm). Jedes Teilchen hat feste
// Zufallswerte; wohin es gerade fliegt, rechnet der Vertex-Shader aus der Zeit – je Bild wird nichts
// hochgeladen. Die Teilchen füllen einen Kasten um den Fokus (Spielfigur bzw. Menümitte) und tauchen an
// der anderen Seite wieder auf, wenn der Fokus weiterzieht. Art, Farben, Größe und Anzahl stellt die
// Karte ein (setupWeather); Glühwürmchen leuchten additiv, Blätter und Schnee normal.
const Weather = { points: null, mat: null, max: 0 };
function buildWeather() {
  const N = Weather.max = GFX.hq ? 120 : 64;
  const g = new THREE.BufferGeometry();
  const seed = new Float32Array(N * 4), rng = mulberry32(4242);
  for (let i = 0; i < N * 4; i++) seed[i] = rng();
  // position wird nicht gelesen (alles kommt aus aSeed), three.js braucht sie aber für die Anzahl
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const col = (h) => ({ value: new THREE.Color(h) });
  const m = Weather.mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, groundUniforms(), {
      map: { value: GFX.dotTex }, uTime: GFX.timeUniform, uFocus: GFX.focusUniform, scale: { value: 300 },
      uKind: { value: 0 }, uSize: { value: 0.2 }, uC0: col(0xffffff), uC1: col(0xffffff), uC2: col(0xffffff),
    }),
    vertexShader: `attribute vec4 aSeed; uniform float uTime; uniform vec3 uFocus; uniform float scale; uniform float uKind; uniform float uSize;
      uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2;
      varying vec4 vCol; varying vec2 vRot;
      #include <fog_pars_vertex>
      ${GLSL_GROUND}
      void main(){
        float t = uTime, w = aSeed.w;
        vec3 box = uKind > 1.5 && uKind < 2.5 ? vec3(44.0, 1.0, 44.0) : vec3(40.0, 16.0, 40.0);
        vec3 p = aSeed.xyz * box;
        float a = 1.0, spin = 0.0, flip = 1.0, size = uSize * (0.7 + 0.6 * fract(w * 7.13));
        if (uKind < 1.5) {
          // Blätter: fallen langsam, trudeln und treiben im Wind
          p += vec3(sin(t * 0.7 + w * 20.0) * 1.6 + t * 1.1, -t * (0.9 + w * 0.8), cos(t * 0.53 + w * 13.0) * 1.3 + t * 0.35);
          spin = t * (1.2 + w * 2.6) + w * 40.0; flip = cos(t * (1.7 + w * 2.5) + w * 30.0);
        } else if (uKind < 2.5) {
          // Glühwürmchen: ziehen langsame Schleifen knapp über dem Boden und blinken
          p.xz += vec2(sin(t * 0.37 + w * 31.0), cos(t * 0.29 + w * 23.0)) * 2.6;
          a = pow(0.5 + 0.5 * sin(t * (1.3 + w * 1.4) + w * 50.0), 3.0);
        } else {
          // Schnee: fällt gleichmäßig, leicht hin und her
          p += vec3(sin(t * 0.8 + w * 25.0) * 0.7 + t * 0.45, -t * (1.3 + w * 0.9), cos(t * 0.65 + w * 19.0) * 0.6 + t * 0.2);
        }
        // um den Fokus einwickeln (waagerecht ganzer Kasten, senkrecht 30 % unter bis 70 % über dem Fokus)
        vec3 rel = p - uFocus;
        rel.xz = mod(rel.xz + box.xz * 0.5, box.xz) - box.xz * 0.5;
        vec3 wp = uFocus + rel;
        if (uKind > 1.5 && uKind < 2.5) {
          wp.y = groundH(wp.xz) + 0.5 + aSeed.y * 2.4 + sin(t * 1.1 + w * 17.0) * 0.35;
        } else {
          rel.y = mod(rel.y + box.y * 0.3, box.y) - box.y * 0.3;
          wp.y = uFocus.y + rel.y;
          a *= smoothstep(-0.3, -0.2, rel.y / box.y) * smoothstep(0.7, 0.6, rel.y / box.y);
        }
        // am Kastenrand weich ein- und ausblenden
        vec2 q = abs(rel.xz) / box.xz;
        a *= smoothstep(0.5, 0.42, max(q.x, q.y));
        float k = fract(w * 3.71);
        vCol = vec4(k < 0.34 ? uC0 : k < 0.67 ? uC1 : uC2, a);
        vRot = vec2(spin, flip);
        vec4 mvPosition = viewMatrix * vec4(wp, 1.0);
        float dz = max(-mvPosition.z, 0.3);
        vCol.a *= smoothstep(0.6, 2.2, dz);
        gl_PointSize = min(size * scale / dz, 96.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D map; varying vec4 vCol; varying vec2 vRot; uniform float uKind;
      #include <fog_pars_fragment>
      void main(){
        vec2 uv = gl_PointCoord - 0.5;
        float c = cos(vRot.x), s = sin(vRot.x);
        uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);
        uv.x /= max(abs(vRot.y), 0.18); // Blatt kippt: wird schmaler
        vec4 t = texture2D(map, uv + 0.5);
        float a = vCol.a * t.a;
        ${Dunst.an ? `bool gluht = uKind > 1.5 && uKind < 2.5; // Glühwürmchen: kleiner heller Kern in weichem Schein
        float d = length(gl_PointCoord - 0.5) * 2.0, k = max(1.0 - d, 0.0), kern = smoothstep(0.3, 0.1, d);
        if (gluht) a = vCol.a * (k * k * 0.5 + kern);` : ''}
        if (a < 0.02) discard;
        gl_FragColor = vec4(vCol.rgb * (0.78 + 0.22 * abs(vRot.y)), a);
        ${Dunst.an ? `if (gluht) gl_FragColor.rgb = mix(vCol.rgb, vec3(1.0, 1.0, 0.82), kern * 0.6) * (1.0 + kern * ${GFX.bloom ? '1.6' : '0.3'});` : ''}
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        ${Dunst.an ? 'vec3 licht = gl_FragColor.rgb;' : ''}
        #include <fog_fragment>
        ${Dunst.an ? `if (gluht) gl_FragColor.rgb = licht * (1.0 - fogFactor);
        gl_FragColor = vec4(gl_FragColor.rgb * a, gluht ? 0.0 : a);` : ''}
      }`,
  });
  if (Dunst.an) Object.assign(m, SCHEIN_MISCHUNG);
  const pts = Weather.points = new THREE.Points(g, m);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  pts.visible = false;
  W.scene.add(pts);
}
function setupWeather(w) {
  const m = Weather.mat, P = Weather.points;
  if (!m) return;
  P.visible = !!w;
  if (!w) return;
  const u = m.uniforms;
  u.uKind.value = w.kind; u.uSize.value = w.size;
  u.uC0.value.set(w.colors[0]); u.uC1.value.set(w.colors[1]); u.uC2.value.set(w.colors[2]);
  u.map.value = w.kind === 1 ? GFX.leafTex : GFX.dotTex;
  // Glühwürmchen leuchten (additiv); dieselbe Programm-Fassung, nur eine andere Mischung (mit Dunst mischt der Shader)
  if (!Dunst.an) m.blending = w.kind === 2 ? THREE.AdditiveBlending : THREE.NormalBlending;
  P.geometry.setDrawRange(0, Math.min(Weather.max, Math.round(w.count * (GFX.hq ? 1 : 0.55))));
}
// Je Bild (aus updateSun): Bodennebel im Moor, Licht um die Spielfigur, Windmühlenflügel
const _mist = { seed: null };
function drawMapFx(x, z) {
  const L = W.look;
  if (!L) return;
  const t = GFX.time;
  if (FX.glow && Weather.mat && Weather.mat.uniforms.scale !== FX.glow.uniforms.scale) Weather.mat.uniforms.scale = FX.glow.uniforms.scale;
  for (const s of Deco.spin) s.rotation.z = t * s.userData.speed;
  if (L.pools && L.pools.player) W.terrainMat.userData.pool.value.set(x, groundHeight(x, z), z, 8.5);
  const M = L.mist;
  if (!M || !FX.soft) return;
  // Nebelschwaden: feste Zufallswerte, langsam treibend, um den Fokus eingewickelt; um die Spielfigur
  // und direkt vor der Kamera bleibt es klar
  const n = GFX.hq ? M.count : Math.round(M.count * 0.6);
  if (!_mist.seed) { const r = mulberry32(777); _mist.seed = Float32Array.from({ length: 96 * 3 }, () => r()); }
  const S = _mist.seed, box = 46, cam = GFX.camPos, c = M.color;
  for (let i = 0; i < n; i++) {
    const sx = S[i * 3], sz = S[i * 3 + 1], sw = S[i * 3 + 2];
    let rx = sx * box + t * (0.35 + sw * 0.3) - x, rz = sz * box + t * 0.12 * (sw - 0.5) - z;
    rx = ((rx + box * 0.5) % box + box) % box - box * 0.5;
    rz = ((rz + box * 0.5) % box + box) % box - box * 0.5;
    const wx = x + rx, wz = z + rz, d = Math.hypot(rx, rz);
    let a = M.alpha * (Dunst.an ? 0.8 : 1) * smoothstep(5, 11, d) * smoothstep(box * 0.5, box * 0.38, Math.max(Math.abs(rx), Math.abs(rz)));
    const wy = groundHeight(wx, wz) + 0.4 + sw * 0.6;
    a *= smoothstep(4, 9, Math.hypot(wx - cam.x, wy - cam.y, wz - cam.z));
    if (a < 0.01) continue;
    FX.soft.add(wx, wy, wz, 6 + sw * 5, c[0], c[1], c[2], a * (0.75 + 0.25 * Math.sin(t * 0.4 + sw * 20)));
  }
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
      o.x += dx * push; o.z += dz * push; hit = true; W.hit = ob;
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
const Deco = {
  types: [], lastX: 1e9, lastZ: 1e9, blobs: [], glows: [], sites: [], blobMesh: null, ranges: [], tileBox: null, nt: 0,
  extra: [], spin: [], pools: [], poolMesh: null, // weitere Meshes der Karte (Mühlenflügel), drehende Flügel, Lichtkreise
};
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
  // Erst die Art jeder Ecke nach den reinen Farben bestimmen (surface.js), dann die Verdeckung (dunklere Unterseiten
  // und Ansätze) in die Eckenfarben rechnen (eckenAO, light.js); beides nicht auf Niedrig
  Surf.tag(geo); if (lod) Surf.tag(lod.geo);
  const t = { geo: eckenAO(geo), material, cap, shadow: shadow && GFX.shadows, items: [], count: 0, shadowMesh: null, mesh: null, far: reach || decoReach('weit'), lod: lod ? Object.assign({}, lod, { geo: eckenAO(lod.geo) }) : null, lodMesh: null };
  Deco.types.push(t);
  return t;
}
// Gibt das Exemplar zurück (oder nichts, wenn die Art voll ist); it.n (Normale): liegt schräg am Hang
function decoAdd(t, x, y, z, ry, sx, sy, sz, color) {
  if (t.count >= t.cap) return null;
  const it = { x, y, z, ry, sx, sy, sz, c: color ? color.clone() : null, n: null };
  t.items.push(it);
  t.count++;
  return it;
}
// Jedes Exemplar bekommt eine Farbe (ohne eigene: weiß). So hat jede Deko-Art Instanzfarben und alle Arten
// nutzen dieselbe Programm-Fassung – auf jeder Karte.
const _white = new THREE.Color(1, 1, 1), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
function decoFill(m, list) {
  const d = Instancer.dummy;
  list.forEach((it, i) => {
    d.position.set(it.x, it.y, it.z); d.scale.set(it.sx, it.sy, it.sz);
    if (it.n) { _qa.setFromUnitVectors(_up, it.n); _qb.setFromAxisAngle(_up, it.ry); d.quaternion.multiplyQuaternions(_qa, _qb); } else d.rotation.set(0, it.ry, 0);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
    m.setColorAt(i, it.c || _white);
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
// Lichtkreis auf dem Boden (additiv, Farbe der Karte): unter Fackeln, Laternen und Lagerfeuern
function decoPool(x, z, r, a) { Deco.pools.push(x, z, r, a); }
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
      if (!Deco.casterMat) Deco.casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      const sm = new THREE.InstancedMesh(t.geo, Deco.casterMat, 140);
      sm.setColorAt(0, _white); // Instanzfarben von Anfang an: dieselbe Schatten-Fassung wie später
      sm.castShadow = true; sm.frustumCulled = false; sm.count = 0; sm.visible = false;
      W.scene.add(sm);
      t.shadowMesh = sm;
    }
  }
  // Die Schattenwerfer-Kopien gehören nur ins Schattenbild. three.js sammelt beim Zeichnen zuerst, was ins
  // Hauptbild kommt (dabei sind sie unsichtbar), und zeichnet danach die Schattenkarte. Dieser Schalter
  // steht hinter ihnen in der Szene und wird beim Sammeln wie ein LOD „aktualisiert“ – genau dann macht er
  // sie sichtbar. Nach dem Bild (und vor jedem neuen) sind sie wieder unsichtbar.
  // Nach einem Kartenwechsel kommen neue Kopien dazu: der Schalter wird dann wieder ans Ende gestellt.
  if (GFX.shadows) {
    if (!Deco.casterSwitch) {
      const sw = new THREE.Object3D();
      sw.isLOD = true; sw.autoUpdate = true;
      sw.update = () => { for (const t of Deco.types) if (t.shadowMesh) t.shadowMesh.visible = t.shadowMesh.count > 0; };
      W.scene.onAfterRender = hideDecoCasters;
      Deco.casterSwitch = sw;
    }
    W.scene.remove(Deco.casterSwitch);
    W.scene.add(Deco.casterSwitch);
  }
  buildBlobs();
  Schacht.bauen(); // Lichtbahnen an den Bäumen (atmos.js)
}
// Kontaktschatten (dunkel, normal gemischt) und Lichtkreise unter Fackeln und Laternen (additiv) teilen sich
// einen Shader: ein Programm, nur Farbe, Stärke, Reichweite und Mischung sind verschieden.
function blobShader(amount, fade, additive) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: Object.assign({}, THREE.UniformsLib.fog, {
      uAmount: { value: amount }, uFade: { value: new THREE.Vector2(fade - 14, fade - 2) }, uColor: { value: new THREE.Vector3(0.06, 0.08, 0.04) },
    }),
    vertexShader: `attribute float aStrength; uniform vec2 uFade; varying vec2 vUv; varying float vA;
      #include <fog_pars_vertex>
      void main(){
        vUv = position.xz;
        vA = aStrength * (1.0 - smoothstep(uFade.x, uFade.y, distance(instanceMatrix[3].xz, cameraPosition.xz)));
        vec4 mvPosition = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uAmount; uniform vec3 uColor; varying vec2 vUv; varying float vA;
      #include <fog_pars_fragment>
      void main(){
        float d = dot(vUv, vUv);
        float a = (1.0 - smoothstep(0.0, 1.0, d)) * vA * uAmount;
        #if defined(USE_FOG) && !defined(FOG_EXP2)
          a *= 1.0 - smoothstep(fogNear, fogFar, vFogDepth);
        #endif
        gl_FragColor = vec4(uColor, a);
      }`,
  });
}
// Kontaktschatten verschwinden weich vor der Reichweite von Büschen und Felsen (sonst lägen weit weg
// dunkle Flecken ohne Busch); unter Bäumen fällt das im Nebel nicht auf.
function blobMaterial() { return Deco.blobMat || (Deco.blobMat = blobShader(GFX.shadows ? 0.42 : 0.6, decoReach('mittel'), false)); }
function poolMaterial() { return Deco.poolMat || (Deco.poolMat = Dunst.an ? kreisMaterial(1, 96) : blobShader(0.55, 96, true)); }
function buildBlobs() {
  if (Deco.blobs.length) Deco.blobMesh = blobMesh(Deco.blobs, blobMaterial(), 0.07, 1);
  if (Deco.pools.length) Deco.poolMesh = blobMesh(Deco.pools, poolMaterial(), 0.1, 2, Dunst.an ? 8 : 1);
}
// Flecken [x, z, Radius, Stärke, …] flach auf den Boden legen (nach der Hangneigung gekippt)
// teile: Unterteilung, damit sich große Flecken an den Boden schmiegen (kreisMaterial in atmos.js)
function blobMesh(B, m, lift, order, teile = 1) {
  const n = B.length / 4;
  const geo = new THREE.PlaneGeometry(2, 2, teile, teile).rotateX(-Math.PI / 2);
  const strength = new Float32Array(n);
  geo.setAttribute('aStrength', new THREE.InstancedBufferAttribute(strength, 1));
  const mesh = new THREE.InstancedMesh(geo, m, n);
  const mt = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), nrm = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const x = B[i * 4], z = B[i * 4 + 1], r = B[i * 4 + 2];
    const e = 0.6, hx = groundHeight(x + e, z) - groundHeight(x - e, z), hz = groundHeight(x, z + e) - groundHeight(x, z - e);
    nrm.set(-hx, 2 * e, -hz).normalize();
    q.setFromUnitVectors(_up, nrm);
    mt.compose(p.set(x, groundHeight(x, z) + lift, z), q, s.set(r, 1, r));
    mesh.setMatrixAt(i, mt);
    strength[i] = B[i * 4 + 3];
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  W.scene.add(mesh);
  return mesh;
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
      if (vis < 0) vis = imBlick(box, o, 0) ? 1 : 0;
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
    if (d2 <= far * far && imBlick(box, o, R.margin)) { keep[ti] = 1; full[ti] = d2 <= lod * lod ? 1 : 0; }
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
    let vis = dx * dx + dz * dz < FOG_END * FOG_END && imBlick(B, 0, 1);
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

// Deko der gewählten Karte: Grüne Hügel mit ihren eigenen Erbauern, die übrigen Karten mit buildDecoMap
// (gesteuert von MAP_LOOKS.*.deco). Ohne Paket (oder wenn es kaputt ist) aus Grundformen.
function buildDecorations() {
  const D = W.look && W.look.deco;
  if (Props.ok()) {
    try { if (D) buildDecoMap(D, true); else buildDecorationsProps(); return; } catch (e) {
      // Paket kaputt oder unvollständig: aufräumen und die Formen-Welt bauen
      console.warn('Welt-Modelle nicht nutzbar:', e && e.message);
      clearDeco();
      Props.broken = true;
    }
  }
  if (D) buildDecoMap(D, false); else buildDecorationsShapes();
}
function buildDecorationsShapes() {
  const rng = mulberry32(1337);
  const H = CONFIG.MAP_HALF, WL = CONFIG.WATER_LEVEL;
  const dry = (x, z, m = 0.35) => groundHeight(x, z) > WL + m;
  const free = (x, z, r) => Math.hypot(x, z) > 14 && obstacleFree(x, z, r) && dry(x, z);
  const vc = (o = {}) => mat(Object.assign({ vertexColors: true, art: false }, o));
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
  const bushGeo = Surf.tag(bushOf(GEO.ball1), 'busch'), bushLow = Surf.tag(bushOf(GEO.ball), 'busch');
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
  const flowers = decoMesh(Surf.tag(flowerGeo, 'blume'), flowerMat, 520, false, nearR);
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
  const shrooms = decoMesh(Surf.tag(shroomGeo, 'pilz'), shroomMat, 120, false, nearR);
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
  const windMat = (amount, rough, far) => decoMat(amount, rough || 0.9, far);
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
  const bushGeo = Surf.tag(bushOf(lobe), 'busch'), bushLow = Surf.tag(bushOf(lobeLow), 'busch');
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
  const flowers = decoMesh(Surf.tag(flowerGeo, 'blume'), stillNear, 520, false, nearR);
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
  const shrooms = decoMesh(Surf.tag(shroomGeo, 'pilz'), stillNear, 120, false, nearR);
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

// ---------- Deko der übrigen Karten (Herbstwald, Geistermoor, Frostgipfel) ----------
// Ein Erbauer für alle drei, gesteuert von MAP_LOOKS.*.deco: zuerst die Orte (Höfe, Mühlen, Krypten,
// Lager …, sie brauchen freie, flache Plätze), dann Bäume in Hainen, verstreut und am Waldrand, Stümpfe,
// Büsche, Felsen, Kleinzeug am Boden und am Ufer. kk: KayKit-Modelle aus dem Paket, sonst dieselben Dinge
// aus Grundformen (MAP_SHAPES). Alle Materialien kommen aus decoMat: dieselben Programme wie auf den Grünen
// Hügeln (Windstärken 0 / 0,02 / 0,03 / 0,1).
const _decoMats = {};
function decoMat(amount, rough, far) {
  const k = amount + '|' + rough + '|' + far;
  if (_decoMats[k]) return _decoMats[k];
  const m = mat({ vertexColors: true, rough, art: false });
  addWind(m, amount, far);
  return (_decoMats[k] = m);
}

// Umfärben für eine Karte (neue Geometrie). Laub: Grün wird Rot, Orange oder Gold; night: dunkle,
// blaugrüne Tannen; snow/frost: Schnee auf allem, was nach oben zeigt (aus den Normalen).
const _paintC = new THREE.Color(), _paintH = { h: 0, s: 0, l: 0 }, _snowC = new THREE.Color(0xf2f6fb);
function paintGeo(geo, mode) {
  const g = Surf.tag(geo).clone(); // Arten vor dem Umfärben bestimmen: Rotes Laub bleibt Laub
  g.userData = {};
  const art = g.attributes.aArt, c = g.attributes.color, n = g.attributes.normal, S = THREE.SRGBColorSpace, hsl = _paintH, col = _paintC;
  const hue = { red: 0.012, orange: 0.055, gold: 0.115 }[mode];
  for (let i = 0; i < c.count; i++) {
    col.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    col.getHSL(hsl, S);
    const green = hsl.h > 0.17 && hsl.h < 0.52 && hsl.s > 0.18;
    if (hue !== undefined) {
      if (green) col.setHSL(hue + (hsl.l - 0.4) * 0.03, Math.min(1, hsl.s * 1.05 + 0.18), Math.min(0.62, hsl.l * 1.08 + 0.03), S);
    } else if (mode === 'night') {
      if (green) col.setHSL(0.47, hsl.s * 0.44, hsl.l * 0.66 + 0.13, S); // nicht dunkler: gegen das Mondlicht sonst schwarz
      else col.multiplyScalar(0.8);
    } else if (mode === 'dark') {
      col.setHSL(hsl.h * 0.3 + 0.66 * 0.7, hsl.s * 0.5 + 0.06, hsl.l * 0.8, S);
    } else if (mode === 'snow' || mode === 'frost') {
      if (green) col.setHSL(0.43, hsl.s * 0.55, hsl.l * 0.78, S);
      else col.setHSL(hsl.h, hsl.s * 0.7, Math.min(0.85, hsl.l * 1.02 + 0.04), S);
      const up = smoothstep(mode === 'snow' ? 0.22 : 0.35, mode === 'snow' ? 0.6 : 0.75, n.getY(i));
      if (up > 0) col.lerp(_snowC, up);
      if (art && up > 0.5) art.setX(i, SURF_NR.schnee);
    } else if (mode === 'pumpkinY') {
      if (hsl.h < 0.1 && hsl.s > 0.4) col.setHSL(0.11, hsl.s, Math.min(0.7, hsl.l * 1.15), S);
    } else if (mode === 'roofBrown' || mode === 'roofBlue') {
      if ((hsl.h < 0.03 || hsl.h > 0.95) && hsl.s > 0.45) col.setHSL(mode === 'roofBrown' ? 0.05 : 0.6, hsl.s * (mode === 'roofBrown' ? 0.75 : 0.55), hsl.l * 0.85, S);
    }
    c.setXYZ(i, col.r, col.g, col.b);
  }
  return g;
}

// Ersatzformen für die Requisiten der neuen Karten (ohne Paket). Gleiche Ausmaße wie die KayKit-Modelle
// bei der Größe ref; G(key, s) skaliert mit s / ref.
const MAP_SHAPES = {
  pine: [4.2, () => mergeParts([
    { geo: GEO.cyl, color: 0x7a4f2a, pos: [0, 0.6, 0], scale: [0.4, 1.2, 0.4] },
    { geo: GEO.cone, color: 0x2c7a3f, pos: [0, 1.9, 0], scale: [2.4, 2.0, 2.4] },
    { geo: GEO.cone, color: 0x379048, pos: [0, 2.9, 0], scale: [1.9, 1.8, 1.9] },
    { geo: GEO.cone, color: 0x45a556, pos: [0, 3.9, 0], scale: [1.3, 1.6, 1.3] }])],
  pineRound: [4.0, () => mergeParts([
    { geo: GEO.cyl, color: 0x86592f, pos: [0, 0.9, 0], scale: [0.45, 1.8, 0.45] },
    { geo: GEO.ball, color: 0x4f9e3c, pos: [0, 2.6, 0], scale: [2.6, 2.3, 2.6] },
    { geo: GEO.ball, color: 0x63b447, pos: [0.5, 3.3, 0.3], scale: [1.7, 1.5, 1.7] }])],
  pineAutumn: [0.95, () => mergeParts([
    { geo: GEO.cyl, color: 0x6b4226, pos: [0, 0.6, 0], scale: [0.45, 1.2, 0.45] },
    { geo: GEO.cone, color: 0xc4521f, pos: [0, 1.9, 0], scale: [3.0, 1.9, 3.0] },
    { geo: GEO.cone, color: 0xd86a26, pos: [0, 3.0, 0], scale: [2.3, 1.8, 2.3] },
    { geo: GEO.cone, color: 0xe8843a, pos: [0, 4.1, 0], scale: [1.5, 1.7, 1.5] }])],
  pineAutumnY: [1.15, () => mergeParts([
    { geo: GEO.cyl, color: 0x6b4226, pos: [0, 0.5, 0], scale: [0.4, 1.0, 0.4] },
    { geo: GEO.cone, color: 0xd99a2b, pos: [0, 1.7, 0], scale: [2.6, 1.8, 2.6] },
    { geo: GEO.cone, color: 0xe9b640, pos: [0, 2.8, 0], scale: [1.8, 1.7, 1.8] }])],
  deadTree: [1.05, () => deadTreeShape(4.8)], deadTreeB: [1.1, () => deadTreeShape(4.2)], deadTreeS: [1.25, () => deadTreeShape(3.2)],
  stump: [3.2, () => mergeParts([{ geo: GEO.cyl, color: 0x8a5a33, pos: [0, 0.3, 0], scale: [0.5, 0.75, 0.5] }])],
  rockA: [6, () => rockShape(1.1, 1.1)], rockB: [6, () => rockShape(1.4, 1.1)], rockC: [6, () => rockShape(0.9, 0.95)],
  reed: [6, () => mergeParts([
    { geo: GEO.cone, color: 0x5d8a3a, pos: [0, 0.6, 0], scale: [0.08, 1.2, 0.08] },
    { geo: GEO.cone, color: 0x6e9a42, pos: [0.15, 0.5, 0.05], scale: [0.07, 1.0, 0.07], rot: [0, 0, -0.15] },
    { geo: GEO.ball, color: 0x7a5232, pos: [0, 1.15, 0], scale: [0.07, 0.24, 0.07] }])],
  lily: [5, () => mergeParts([{ geo: GEO.cyl, color: 0x4f9e3c, pos: [0, 0.02, 0], scale: [0.9, 0.04, 0.9] }])],
  house: [7, () => mergeParts([
    { geo: GEO.box, color: 0x8f8a80, pos: [0, 0.35, 0], scale: [5.4, 0.7, 5.8] },
    { geo: GEO.box, color: 0xefe6d2, pos: [0, 2.0, 0], scale: [4.8, 2.6, 5.0] },
    { geo: GEO.box, color: 0x7a4a2a, pos: [0, 1.4, 2.52], scale: [1.1, 1.8, 0.1] },
    { geo: GEO.cone, color: 0xb8352a, pos: [0, 4.3, 0], scale: [6.6, 2.4, 6.6], rot: [0, Math.PI / 4, 0] },
    { geo: GEO.box, color: 0x55524d, pos: [1.4, 5.0, -0.8], scale: [0.6, 1.6, 0.6] }])],
  windmill: [7, () => mergeParts([
    { geo: GEO.cyl, color: 0x8f8a80, pos: [0, 0.5, 0], scale: [5.2, 1.0, 5.2] },
    { geo: GEO.cyl, color: 0xe8dfcc, pos: [0, 4.0, 0], scale: [3.6, 6.0, 3.6] },
    { geo: GEO.cone, color: 0xb8352a, pos: [0, 8.4, 0], scale: [4.6, 2.8, 4.6] },
    { geo: GEO.box, color: 0x7a4a2a, pos: [0, 1.6, 1.75], scale: [1.0, 1.8, 0.2] }])],
  windmillFan: [7, () => mergeParts([
    { geo: GEO.cyl, color: 0x6b4226, pos: [0, 0, 0], scale: [0.5, 0.4, 0.5], rot: [Math.PI / 2, 0, 0] },
    { geo: GEO.box, color: 0xd8b77a, pos: [0, 2.2, 0], scale: [0.9, 4.0, 0.08] },
    { geo: GEO.box, color: 0xd8b77a, pos: [0, -2.2, 0], scale: [0.9, 4.0, 0.08] },
    { geo: GEO.box, color: 0xd8b77a, pos: [2.2, 0, 0], scale: [4.0, 0.9, 0.08] },
    { geo: GEO.box, color: 0xd8b77a, pos: [-2.2, 0, 0], scale: [4.0, 0.9, 0.08] }])],
  well: [3.6, () => mergeParts([
    { geo: GEO.cyl, color: 0x9a958a, pos: [0, 0.5, 0], scale: [2.2, 1.0, 2.2] },
    { geo: GEO.box, color: 0x7a4a2a, pos: [-0.9, 1.6, 0], scale: [0.2, 2.4, 0.2] },
    { geo: GEO.box, color: 0x7a4a2a, pos: [0.9, 1.6, 0], scale: [0.2, 2.4, 0.2] },
    { geo: GEO.cone, color: 0xd9a24a, pos: [0, 3.1, 0], scale: [2.8, 1.0, 2.2], rot: [0, Math.PI / 4, 0] }])],
  // Holzzaun wie im Paket: läuft entlang z, steht bei x = −1
  fenceWood: [1, () => mergeParts([
    { geo: GEO.box, color: 0x8a5a33, pos: [-1, 0.3, 0], scale: [0.06, 0.08, 1.16] },
    { geo: GEO.box, color: 0x8a5a33, pos: [-1, 0.15, 0], scale: [0.06, 0.08, 1.16] },
    { geo: GEO.box, color: 0x6b4226, pos: [-1, 0.22, -0.55], scale: [0.08, 0.5, 0.08] },
    { geo: GEO.box, color: 0x6b4226, pos: [-1, 0.22, 0.55], scale: [0.08, 0.5, 0.08] }])],
  sack: [9, () => mergeParts([{ geo: GEO.ball, color: 0xd8c08a, pos: [0, 0.28, 0], scale: [0.8, 0.6, 0.7] }])],
  lumber: [6, () => mergeParts([
    { geo: GEO.cyl, color: 0x9a6236, pos: [0, 0.3, -0.35], scale: [0.6, 3.8, 0.6], rot: [0, 0, Math.PI / 2] },
    { geo: GEO.cyl, color: 0x9a6236, pos: [0, 0.3, 0.35], scale: [0.6, 3.8, 0.6], rot: [0, 0, Math.PI / 2] },
    { geo: GEO.cyl, color: 0xa86d3c, pos: [0, 0.85, 0], scale: [0.6, 3.6, 0.6], rot: [0, 0, Math.PI / 2] }])],
  pumpkin: [0.8, () => mergeParts([
    { geo: GEO.ball1, color: 0xe8742a, pos: [0, 0.3, 0], scale: [0.8, 0.55, 0.8] },
    { geo: GEO.cyl, color: 0x5a7a2a, pos: [0, 0.62, 0], scale: [0.08, 0.16, 0.08] }])],
  jack: [0.75, () => mergeParts([
    { geo: GEO.ball1, color: 0xe8742a, pos: [0, 0.45, 0], scale: [1.1, 0.85, 1.1] },
    { geo: GEO.box, color: 0xffc24a, pos: [0, 0.5, 0.5], scale: [0.5, 0.15, 0.1] },
    { geo: GEO.cyl, color: 0x5a7a2a, pos: [0, 0.95, 0], scale: [0.1, 0.2, 0.1] }])],
  lantern: [1, () => mergeParts([
    { geo: GEO.cyl, color: 0x3d3a40, pos: [0, 1.6, 0], scale: [0.18, 3.2, 0.18] },
    { geo: GEO.box, color: 0x3d3a40, pos: [0, 3.15, 0.5], scale: [0.1, 0.1, 1.0] },
    { geo: GEO.box, color: 0xffb347, pos: [0, 2.75, 1.0], scale: [0.4, 0.5, 0.4] }])],
  crypt: [1, () => mergeParts([
    { geo: GEO.box, color: 0x77746f, pos: [0, 0.25, 0], scale: [6.0, 0.5, 8.0] },
    { geo: GEO.box, color: 0x8d8a83, pos: [0, 2.8, -0.3], scale: [4.6, 4.6, 6.4] },
    { geo: GEO.cone, color: 0xb0582c, pos: [0, 6.2, -0.3], scale: [6.4, 2.6, 8.2], rot: [0, Math.PI / 4, 0] },
    { geo: GEO.box, color: 0x2a2630, pos: [0, 2.0, 2.92], scale: [1.6, 3.0, 0.2] }])],
  graveB: [1, () => mergeParts([
    { geo: GEO.box, color: 0x77746f, pos: [0, 0.1, 0], scale: [2.0, 0.2, 1.0] },
    { geo: GEO.rbox, color: 0x9a968e, pos: [0, 1.1, 0], scale: [1.3, 1.9, 0.35] }])],
  gravestone: [1, () => mergeParts([{ geo: GEO.rbox, color: 0x9a968e, pos: [0, 0.65, 0], scale: [0.9, 1.3, 0.3] }])],
  grave: [0.95, () => mergeParts([
    { geo: GEO.box, color: 0x6e5a44, pos: [0, 0.12, 0.4], scale: [1.0, 0.25, 1.8] },
    { geo: GEO.rbox, color: 0x9a968e, pos: [0, 0.6, -0.55], scale: [0.9, 1.1, 0.25] }])],
  cross: [1.05, () => mergeParts([
    { geo: GEO.box, color: 0x6b4a33, pos: [0, 0.6, 0], scale: [0.16, 1.2, 0.16] },
    { geo: GEO.box, color: 0x6b4a33, pos: [0, 0.85, 0], scale: [0.7, 0.14, 0.14] }])],
  fence: [1, () => mergeParts([
    { geo: GEO.box, color: 0x3b3838, pos: [0, 1.4, 0], scale: [4.0, 0.12, 0.12] },
    { geo: GEO.box, color: 0x3b3838, pos: [0, 0.5, 0], scale: [4.0, 0.12, 0.12] },
    { geo: GEO.box, color: 0x3b3838, pos: [-1, 0.95, 0], scale: [0.1, 1.9, 0.1] },
    { geo: GEO.box, color: 0x3b3838, pos: [0, 0.95, 0], scale: [0.1, 1.9, 0.1] },
    { geo: GEO.box, color: 0x3b3838, pos: [1, 0.95, 0], scale: [0.1, 1.9, 0.1] }])],
  fencePost: [1, () => mergeParts([{ geo: GEO.box, color: 0x8d8a83, pos: [0, 1.0, 0], scale: [0.5, 2.0, 0.5] }])],
  torch: [1.6, () => mergeParts([
    { geo: GEO.cyl, color: 0x4a3524, pos: [0, 0.3, 0], scale: [0.12, 0.9, 0.12] },
    { geo: GEO.cone, color: 0xffa23a, pos: [0, 0.95, 0], scale: [0.3, 0.5, 0.3] }])],
  skull: [4.5, () => mergeParts([
    { geo: GEO.ball1, color: 0xe8dcc0, pos: [0, 2.2, 0], scale: [3.8, 3.4, 3.8] },
    { geo: GEO.ball, color: 0x2a2228, pos: [-0.75, 2.3, 1.6], scale: [0.9, 1.0, 0.5] },
    { geo: GEO.ball, color: 0x2a2228, pos: [0.75, 2.3, 1.6], scale: [0.9, 1.0, 0.5] },
    { geo: GEO.box, color: 0xe8dcc0, pos: [0, 0.6, 0.9], scale: [2.2, 1.0, 1.6] }])],
  pillar: [1.15, () => mergeParts([
    { geo: GEO.box, color: 0xb3ab9a, pos: [0, 0.3, 0], scale: [1.6, 0.6, 1.6] },
    { geo: GEO.cyl, color: 0xddd5c3, pos: [0, 2.4, 0], scale: [1.05, 3.8, 1.05] },
    { geo: GEO.box, color: 0xb3ab9a, pos: [0, 4.5, 0], scale: [1.5, 0.45, 1.5] }])],
  pillarBroken: [2.0, () => mergeParts([
    { geo: GEO.box, color: 0xb3ab9a, pos: [0, 0.3, 0], scale: [1.4, 0.6, 1.4] },
    { geo: GEO.cyl, color: 0xddd5c3, pos: [0, 1.5, 0], scale: [0.95, 2.0, 0.95] }])],
  arch: [1.1, () => mergeParts([
    { geo: GEO.box, color: 0xb3ab9a, pos: [-1.85, 2.2, 0], scale: [0.9, 4.4, 0.9] },
    { geo: GEO.box, color: 0xb3ab9a, pos: [1.85, 2.2, 0], scale: [0.9, 4.4, 0.9] },
    { geo: GEO.box, color: 0xc4bcaa, pos: [0, 4.7, 0], scale: [4.7, 0.8, 1.0] }])],
  crate: [0.8, () => mergeParts([{ geo: GEO.box, color: 0x9a6a3c, pos: [0, 0.6, 0], scale: [1.4, 1.2, 1.4] }])],
  barrel: [0.95, () => mergeParts([{ geo: GEO.cyl, color: 0x8a5a33, pos: [0, 0.5, 0], scale: [0.9, 1.0, 0.9] }])],
  candles: [1, () => mergeParts([
    { geo: GEO.cyl, color: 0xf2ead8, pos: [0, 0.15, 0], scale: [0.12, 0.3, 0.12] },
    { geo: GEO.cyl, color: 0xf2ead8, pos: [0.15, 0.1, 0.05], scale: [0.1, 0.2, 0.1] }])],
};
function deadTreeShape(h) {
  return mergeParts([
    { geo: GEO.cyl, color: 0x5a4636, pos: [0, h * 0.4, 0], scale: [0.35, h * 0.8, 0.35] },
    { geo: GEO.cyl, color: 0x5a4636, pos: [0.5, h * 0.62, 0], scale: [0.16, h * 0.4, 0.16], rot: [0, 0, -0.7] },
    { geo: GEO.cyl, color: 0x5a4636, pos: [-0.45, h * 0.72, 0.1], scale: [0.14, h * 0.32, 0.14], rot: [0.2, 0, 0.8] },
    { geo: GEO.cyl, color: 0x5a4636, pos: [0.1, h * 0.86, -0.3], scale: [0.12, h * 0.26, 0.12], rot: [-0.6, 0, 0.2] },
  ]);
}
function rockShape(w, h) {
  return mergeParts([
    { geo: GEO.dodeca, color: 0x9a958a, pos: [0, 0.35 * h, 0], scale: [2 * w, 1.5 * h, 1.8 * w] },
    { geo: GEO.dodeca, color: 0x8a857a, pos: [0.6 * w, 0.2 * h, 0.4 * w], scale: [1.1 * w, 0.9 * h, 1.0 * w] },
  ]);
}
const _shapeCache = {};
// Geometrie eines Requisits in Spielgröße: aus dem Paket (kk) oder als Ersatzform
function mapGeo(key, s, kk, opts) {
  if (kk) return Props.geo(key, s, opts);
  const id = key + '|' + s;
  if (_shapeCache[id]) return _shapeCache[id];
  const def = MAP_SHAPES[key];
  if (!def) throw new Error('Ersatzform fehlt: ' + key);
  const g = def[1]();
  if (s !== def[0]) g.scale(s / def[0], s / def[0], s / def[0]);
  g.computeBoundingBox(); g.computeBoundingSphere();
  Surf.tag(g, key);
  return (_shapeCache[id] = g);
}

function buildDecoMap(D, kk) {
  const rng = mulberry32(D.seed);
  const H = CONFIG.MAP_HALF, WL = CONFIG.WATER_LEVEL, gh = groundHeight;
  const dry = (x, z, m = 0.35) => gh(x, z) > WL + m;
  const free = (x, z, r) => Math.hypot(x, z) > 14 && obstacleFree(x, z, r) && dry(x, z);
  const tint = new THREE.Color();
  const jitter = (base) => tint.setRGB(base * (0.88 + rng() * 0.24), base * (0.9 + rng() * 0.2), base * (0.88 + rng() * 0.24));
  const nearR = decoReach('klein'), midR = decoReach('mittel'), farR = decoReach('weit');
  const painted = new Map();
  const C = {
    D, kk, rng, H, WL, gh, dry, free, jitter, nearR, midR, farR, map: W.map,
    still: decoMat(0, 0.9, midR), stillNear: decoMat(0, 0.9, nearR), stillFar: decoMat(0, 0.9, farR),
    treeMat: decoMat(0.03, 0.85, farR), bushMat: decoMat(0.02, 0.85, midR), reedMat: decoMat(0.1, 0.8, nearR),
    G: (key, s, opts) => mapGeo(key, s, kk, opts),
    // dieselbe Umfärbung nur einmal je Umbau
    paint(geo, mode) {
      if (!mode) return geo;
      const id = geo.uuid + mode;
      if (!painted.has(id)) painted.set(id, paintGeo(geo, mode));
      return painted.get(id);
    },
    sites: [],
    bumpy(x, z, r) {
      let lo = 1e9, hi = -1e9;
      for (let a = 0; a < 8; a++) { const y = gh(x + Math.cos((a / 8) * TAU) * r, z + Math.sin((a / 8) * TAU) * r); lo = Math.min(lo, y); hi = Math.max(hi, y); }
      return hi - lo;
    },
    // Platz für einen Ort: trocken, flach genug, Abstand zu anderen Orten; near: in der Nähe dieses Punkts
    spot(minD, rad, maxBump, near) {
      for (let tries = 0; tries < (near ? 260 : 160); tries++) {
        let x, z;
        if (near) { const a = rng() * TAU, d = Math.sqrt(tries / 260) * 16; x = near[0] + Math.cos(a) * d; z = near[1] + Math.sin(a) * d; }
        else { x = (rng() * 2 - 1) * (H - 18); z = (rng() * 2 - 1) * (H - 18); }
        if (Math.hypot(x, z) > 26 && dry(x, z, 1) && dry(x, z, 0.6) && C.bumpy(x, z, rad) < maxBump && obstacleFree(x, z, rad * 0.6)
          && C.sites.every((s) => Math.hypot(s.x - x, s.z - z) > minD + s.r)) return [x, z];
      }
      return null;
    },
    claim(x, z, r, kind) { C.sites.push({ x, z, r, kind }); addObstacle(x, z, r, -1); },
    // tiefster Boden unter einer Grundfläche (Halbmesser r): Gebäude stehen nie in der Luft
    low(x, z, r) {
      let y = gh(x, z);
      for (let a = 0; a < 8; a++) y = Math.min(y, gh(x + Math.cos((a / 8) * TAU) * r, z + Math.sin((a / 8) * TAU) * r));
      return y;
    },
    // Fackel auf einem Holzpfahl (eine Geometrie je Umbau)
    torch() {
      if (C._torch) return C._torch;
      const B = new SiteBatch();
      B.add(mergeParts([
        { geo: GEO.cyl, color: 0x4a3524, pos: [0, 0.95, 0], scale: [0.16, 1.9, 0.16] },
        { geo: GEO.cyl, color: 0x3a2a1e, pos: [0, 0.05, 0], scale: [0.3, 0.12, 0.3] },
      ]), 0, 0, 0, 0, 1);
      B.add(C.G('torch', 1.6), 0, 1.75, 0, 0, 1);
      return (C._torch = B.geometry());
    },
    // Teil in einen Ort setzen (Höhe vom Boden, dy darunter)
    put(B, geo, x, z, ry, s, t, dy) { B.add(geo, x, gh(x, z) - (dy === undefined ? 0.05 : dy), z, ry, s, t); },
    glow(x, y, z, size, color, a, flicker) { decoGlow(x, y, z, size, color, a, flicker); },
  };
  // Orte: zuerst der Ort fürs Titelbild (D.hero, fester Platz im Blick der Menükamera) mit freier Sicht
  // dorthin, dann die übrigen
  if (D.hero) {
    const h = D.hero;
    MAP_SITES[h.kind](C, 1, [h.x, h.z], h.ry);
    const s = C.sites[C.sites.length - 1], hx = s ? s.x : h.x, hz = s ? s.z : h.z, len = Math.hypot(hx, hz);
    for (let d = 15; d < len - (s ? s.r : 8); d += 5) addObstacle((hx / len) * d, (hz / len) * d, 3 + d * 0.06, -1);
  }
  for (const kind in D.sites) MAP_SITES[kind](C, D.sites[kind] - (D.hero && D.hero.kind === kind ? 1 : 0));
  // --- Bäume ---
  const sumW = D.trees.reduce((a, t) => a + t.w, 0), total = D.groves * (D.grovePer[0] + D.grovePer[1]) / 2 + D.scatter + D.border;
  const kinds = D.trees.map((t) => {
    const geo = C.paint(C.G(t.key, t.s), t.paint);
    const dead = t.key.startsWith('deadTree');
    return { t: decoMesh(geo, C.treeMat, Math.ceil((total * t.w) / sumW * 1.5) + 20, true), w: t.w, dead, r: dead ? 0.4 : 0.42 };
  });
  const pickKind = (list) => {
    let r = rng() * list.reduce((a, k) => a + k.w, 0);
    for (const k of list) { r -= k.w; if (r <= 0) return k; }
    return list[list.length - 1];
  };
  const placeTree = (x, z, collide, k) => {
    const s = 0.8 + rng() * 0.6, y = gh(x, z) - 0.08, ry = rng() * TAU, sy = s * (0.9 + rng() * 0.3), c = jitter(1);
    if (!k) return; // nur mitgezählt (Waldrand auf Niedrig)
    decoAdd(k.t, x, y, z, ry, s, sy, s, c);
    if (collide) { addObstacle(x, z, k.r * s + 0.15, 99); decoBlob(x, z, (k.dead ? 1.2 : 1.6) * s, 0.75); }
  };
  for (let k = 0; k < D.groves; k++) {
    const cx = (rng() * 2 - 1) * (H - 10), cz = (rng() * 2 - 1) * (H - 10);
    if (Math.hypot(cx, cz) < 28) continue;
    // ein Hain besteht meist aus einer Art, mit ein paar anderen dazwischen
    const main = pickKind(kinds), n = D.grovePer[0] + Math.floor(rng() * (D.grovePer[1] - D.grovePer[0] + 1));
    for (let i = 0; i < n; i++) {
      const x = cx + (rng() * 2 - 1) * 9, z = cz + (rng() * 2 - 1) * 9;
      if (Math.abs(x) < H - 3 && Math.abs(z) < H - 3 && free(x, z, 2.2)) placeTree(x, z, true, rng() < 0.75 ? main : pickKind(kinds));
    }
  }
  for (let i = 0; i < D.scatter; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    if (free(x, z, 3)) placeTree(x, z, true, pickKind(kinds));
  }
  const borderKinds = D.borderMix.map((i) => kinds[i]).filter(Boolean);
  for (let i = 0; i < D.border; i++) {
    const side = Math.floor(rng() * 4), t = (rng() * 2 - 1) * (CONFIG.WORLD_HALF - 6);
    const off = H + 6 + rng() * 26;
    const x = side === 0 ? off : side === 1 ? -off : t, z = side === 2 ? off : side === 3 ? -off : t;
    const y = gh(x, z);
    // Der Waldrand ist nur Kulisse: Auf Niedrig bleibt jeder dritte Baum weg. Gewürfelt wird trotzdem, damit
    // auf der Karte selbst alles am selben Platz steht.
    const kind = borderKinds[Math.floor(rng() * borderKinds.length)];
    if (y < (W.map === 'frost' ? 24 : 14) && y > WL + 0.3) placeTree(x, z, false, GFX.hq || i % 3 ? kind : null);
  }
  // --- Baumstümpfe ---
  const snowy = W.map === 'frost';
  const stumps = decoMesh(C.paint(C.G('stump', 3.2), snowy ? 'snow' : null), C.still, D.stumps + 4, false, midR);
  for (let i = 0; i < 400 && stumps.count < D.stumps; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    if (!free(x, z, 1.5)) continue;
    const s = 0.7 + rng() * 0.5;
    decoAdd(stumps, x, gh(x, z) - 0.1, z, rng() * TAU, s, s * (0.6 + rng() * 0.5), s, jitter(1));
    addObstacle(x, z, 0.3 * s, 0.8 * s); decoBlob(x, z, 0.6 * s, 0.6);
  }
  // --- Büsche: Kugelhaufen in den Farben der Karte (Frost: verschneit) ---
  const bc = D.bushes.colors;
  const bushOf = (lobe) => mergeParts([
    { geo: lobe, color: bc[0], pos: [0, 0.42, 0], scale: [1.5, 1.05, 1.35] },
    { geo: lobe, color: bc[1], pos: [0.5, 0.62, 0.18], scale: [0.95, 0.85, 0.95], rot: [0, 0.7, 0] },
    { geo: lobe, color: bc[2], pos: [-0.48, 0.42, -0.25], scale: [0.95, 0.75, 0.85], rot: [0, 1.9, 0] },
    { geo: lobe, color: bc[3], pos: [0.05, 0.82, -0.05], scale: [0.7, 0.55, 0.7], rot: [0, 0.4, 0] },
  ]);
  const lobe = new THREE.SphereGeometry(0.5, 7, 4), lobeLow = new THREE.SphereGeometry(0.5, 5, 3);
  let bushGeo = Surf.tag(bushOf(lobe), 'busch'), bushLow = Surf.tag(bushOf(lobeLow), 'busch');
  lobe.dispose(); lobeLow.dispose();
  if (D.bushes.snow) {
    const a = paintGeo(bushGeo, 'snow'), b = paintGeo(bushLow, 'snow');
    bushGeo.dispose(); bushLow.dispose(); bushGeo = a; bushLow = b;
  }
  const bushes = decoMesh(bushGeo, C.bushMat, D.bushes.n + 20, true, midR, { geo: bushLow, dist: GFX.hq ? 40 : 30 });
  for (let i = 0; i < D.bushes.n * 2 && bushes.count < D.bushes.n; i++) {
    const x = (rng() * 2 - 1) * (H - 3), z = (rng() * 2 - 1) * (H - 3);
    if (!free(x, z, 1.2)) continue;
    const s = 0.7 + rng() * 0.7;
    decoAdd(bushes, x, gh(x, z) - 0.1, z, rng() * TAU, s, s * (0.8 + rng() * 0.4), s, jitter(1));
    decoBlob(x, z, 1.0 * s, 0.55);
  }
  // --- Felsen (kleine kann man überspringen) ---
  const rockPaint = snowy ? 'frost' : W.map === 'moor' ? 'dark' : null;
  const rockKinds = [
    { t: decoMesh(C.paint(C.G('rockA', 6), rockPaint), C.still, Math.ceil(D.rocks * 0.45) + 4, true, midR), r: 0.9, h: 1.15 },
    { t: decoMesh(C.paint(C.G('rockB', 6), rockPaint), C.still, Math.ceil(D.rocks * 0.35) + 4, true, midR), r: 1.15, h: 1.15 },
    { t: decoMesh(C.paint(C.G('rockC', 6), rockPaint), C.still, Math.ceil(D.rocks * 0.35) + 4, true, midR), r: 0.8, h: 0.95 },
  ];
  let rocks = 0;
  for (let i = 0; i < D.rocks * 6 && rocks < D.rocks; i++) {
    const x = (rng() * 2 - 1) * (H - 4), z = (rng() * 2 - 1) * (H - 4);
    const s = 0.5 + rng() * rng() * (snowy ? 2.2 : 1.6);
    if (!free(x, z, s + 1.5)) continue;
    const kind = rockKinds[rocks % 3];
    decoAdd(kind.t, x, gh(x, z) - 0.12 * s, z, rng() * TAU, s, s * (0.85 + rng() * 0.3), s, jitter(1));
    addObstacle(x, z, kind.r * s, kind.h * s);
    decoBlob(x, z, kind.r * s * 1.5, 0.75);
    rocks++;
  }
  // --- Kleinzeug: Blumen, Pilze (im Moor leuchtend), Laub ---
  if (D.flowers) {
    const flowerGeo = mergeParts([
      { geo: GEO.cone, color: 0x6f7a2c, pos: [0, 0.2, 0], scale: [0.06, 0.4, 0.06] },
      { geo: GEO.ball, color: 0xffffff, pos: [0, 0.45, 0], scale: [0.32, 0.12, 0.32], flat: true },
      { geo: GEO.ball, color: 0xffd23f, pos: [0, 0.5, 0], scale: [0.13, 0.1, 0.13], flat: true },
    ]);
    const flowers = decoMesh(Surf.tag(flowerGeo, 'blume'), C.stillNear, D.flowers.n * 4 + 8, false, nearR);
    const fcols = D.flowers.colors.map((h) => new THREE.Color(h));
    for (let i = 0; i < D.flowers.n; i++) {
      const cx = (rng() * 2 - 1) * H, cz = (rng() * 2 - 1) * H;
      if (!dry(cx, cz, 0.5) || !obstacleFree(cx, cz, 1)) continue;
      const col = fcols[Math.floor(rng() * fcols.length)];
      for (let k = 0; k < 4; k++) {
        const x = cx + (rng() - 0.5) * 3, z = cz + (rng() - 0.5) * 3;
        decoAdd(flowers, x, gh(x, z), z, rng() * TAU, 1, 0.8 + rng() * 0.5, 1, col);
      }
    }
  }
  if (D.shrooms) {
    const glowing = !!D.glowShrooms;
    const capCols = glowing ? [0x63f0ff, 0xb98cff, 0x8dffb0] : [0xe2453f, 0xc98a4a, 0xe2453f];
    const shroomGeo = mergeParts([
      { geo: GEO.cyl12, color: glowing ? 0xcfd8e6 : 0xf3ead2, pos: [0, 0.18, 0], scale: [0.14, 0.36, 0.14] },
      { geo: GEO.ball1, color: 0xffffff, pos: [0, 0.38, 0], scale: [0.42, 0.26, 0.42], flat: true },
      { geo: GEO.ball, color: glowing ? 0xe6fbff : 0xffffff, pos: [0.1, 0.48, 0.08], scale: [0.08, 0.05, 0.08] },
    ]);
    const shrooms = decoMesh(Surf.tag(shroomGeo, glowing ? 'leuchtpilz' : 'pilz'), C.stillNear, D.shrooms * 3 + 8, false, nearR);
    const cc = capCols.map((h) => new THREE.Color(h));
    for (let i = 0; i < D.shrooms; i++) {
      const cx = (rng() * 2 - 1) * H, cz = (rng() * 2 - 1) * H;
      if (!dry(cx, cz) || !obstacleFree(cx, cz, 0.8)) continue;
      const col = cc[Math.floor(rng() * cc.length)], n = 2 + Math.floor(rng() * 2);
      for (let k = 0; k < n; k++) {
        const x = cx + (rng() - 0.5) * 1.6, z = cz + (rng() - 0.5) * 1.6, s = 0.7 + rng() * 0.8;
        decoAdd(shrooms, x, gh(x, z), z, rng() * TAU, s, s, s, col);
      }
      if (glowing && i % 2 === 0) decoGlow(cx, gh(cx, cz) + 0.45, cz, 1.5, col.getHex(), 0.4, 0.15);
    }
  }
  if (D.litter) {
    // Laubhaufen: ein paar flache Blätter, schräg am Hang liegend
    const lp = [];
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + (i % 2) * 0.4, d = 0.15 + (i % 3) * 0.28;
      lp.push({ geo: GEO.ball, color: 0xffffff, pos: [Math.cos(a) * d, 0.03, Math.sin(a) * d], scale: [0.34, 0.04, 0.2], rot: [0, a * 1.7, 0] });
    }
    const litter = decoMesh(Surf.tag(mergeParts(lp), 'blume'), C.stillNear, D.litter.n * 2 + 8, false, nearR);
    const lc = D.litter.colors.map((h) => new THREE.Color(h)), nrm = new THREE.Vector3();
    for (let i = 0; i < D.litter.n; i++) {
      const cx = (rng() * 2 - 1) * H, cz = (rng() * 2 - 1) * H;
      if (!dry(cx, cz, 0.4) || !obstacleFree(cx, cz, 0.6)) continue;
      for (let k = 0; k < 2; k++) {
        const x = cx + (rng() - 0.5) * 2.2, z = cz + (rng() - 0.5) * 2.2, s = 0.8 + rng() * 0.7;
        const it = decoAdd(litter, x, gh(x, z) + 0.01, z, rng() * TAU, s, 1, s, lc[Math.floor(rng() * lc.length)]);
        if (it) { const e = 0.5; it.n = nrm.set(gh(x - e, z) - gh(x + e, z), 2 * e, gh(x, z - e) - gh(x, z + e)).normalize().clone(); }
      }
    }
  }
  // --- Ufer: Schilf und Seerosen (im Frost alles zugefroren) ---
  if (D.reeds) {
    const reeds = decoMesh(C.paint(C.G('reed', 6), W.map === 'moor' ? 'night' : W.map === 'autumn' ? 'gold' : null), C.reedMat, D.reeds + 10, false, nearR);
    for (let i = 0; i < 9000 && reeds.count < D.reeds; i++) {
      const x = (rng() * 2 - 1) * H, z = (rng() * 2 - 1) * H, y = gh(x, z);
      if (y < WL - 0.25 || y > WL + 0.35) continue;
      const s = 0.8 + rng() * 0.5;
      decoAdd(reeds, x, y - 0.08, z, rng() * TAU, s, s * (0.8 + rng() * 0.5), s, jitter(1));
    }
  }
  if (D.lilies) {
    const lilies = decoMesh(C.paint(C.G('lily', 5), W.map === 'moor' ? 'night' : null), C.stillNear, D.lilies + 10, false, nearR);
    for (let i = 0; i < 9000 && lilies.count < D.lilies; i++) {
      const x = (rng() * 2 - 1) * H, z = (rng() * 2 - 1) * H;
      if (gh(x, z) > WL - 0.4) continue;
      const s = 0.7 + rng() * 0.6;
      decoAdd(lilies, x, WL + 0.04, z, rng() * TAU, s, 1, s, jitter(1));
    }
  }
  W.ruins = C.sites.filter((s) => s.kind === 'ruin').map((s) => [s.x, s.z]);
  finalizeDeco();
  buildObstacleGrid();
}

// ---------- Orte der Karten ----------
// Jede Funktion baut n Orte (at: fester Platz für den ersten, ry: dessen Drehung). Feste Teile eines Ortes
// werden zu einem Mesh zusammengebacken (SiteBatch, ein Draw Call); Lichter sind Leuchtpunkte (decoGlow)
// und Lichtkreise am Boden (decoPool). L(lx, lz): Punkt im Ort (lokal, Tür bzw. Vorderseite nach +z) in der Welt.
function siteFrame(cx, cz, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return (lx, lz) => [cx + lx * c + lz * s, cz - lx * s + lz * c];
}
// Zaunfeld (Länge len, läuft entlang der eigenen x-Achse) zwischen zwei Punkten des Ortes, dem Hang nach
// geneigt; Hindernisse in 0,8-m-Schritten
function siteFence(C, B, L, geo, rot, lx, lz, along, len, s, oh) {
  const [x, z] = L(lx, lz), h = len / 2;
  const [ax, az] = along ? L(lx, lz - h) : L(lx - h, lz), [bx, bz] = along ? L(lx, lz + h) : L(lx + h, lz);
  const ya = C.gh(ax, az), yb = C.gh(bx, bz);
  B.add(geo, x, (ya + yb) / 2 - 0.06, z, rot + (along ? -Math.PI / 2 : 0), s, null, Math.atan2(yb - ya, len));
  for (let i = -2; i <= 2; i++) { const [ox, oz] = along ? L(lx, lz + i * 0.8) : L(lx + i * 0.8, lz); addObstacle(ox, oz, 0.3, oh); }
}
const MAP_SITES = {
  // Herbstwald: Hof mit Haus, Garten hinter einem Holzzaun, Heuballen, Säcken, Holzstapel, Vogelscheuche
  farm(C, n, at, ry0) {
    const { rng, gh, G, jitter } = C;
    const houseKK = G('house', 7), roofs = [null, 'roofBrown', 'roofBlue'];
    // Holzzaun im Paket: läuft entlang z bei x = −1 → mittig, entlang x
    const fence = G('fenceWood', 1).clone().translate(1, 0, 0).rotateY(Math.PI / 2);
    const pumpkin = G('pumpkin', 0.8), pumpkinY = C.paint(G('pumpkin', 0.8), 'pumpkinY'), sack = G('sack', 9), lumber = G('lumber', 6), well = G('well', 3.6);
    const bale = hayBale(), scare = scarecrow(C);
    for (let k = 0; k < n; k++) {
      const spot = at && k === 0 ? C.spot(30, 11, 2.2, at) : C.spot(30, 11, 2.2);
      if (!spot) continue;
      const [cx, cz] = spot, rot = at && k === 0 ? ry0 : rng() * TAU, L = siteFrame(cx, cz, rot);
      C.claim(cx, cz, 13, 'farm');
      const B = new SiteBatch();
      // Haus (Tür nach vorn), auf dem tiefsten Punkt seiner Grundfläche
      C.put(B, C.paint(houseKK, roofs[k % 3]), cx, cz, rot, 1, null, gh(cx, cz) - C.low(cx, cz, 3.2) + 0.08);
      for (const [hx, hz] of [[-1.4, -1.5], [1.4, -1.5], [-1.4, 1.4], [1.4, 1.4]]) { const [x, z] = L(hx, hz); addObstacle(x, z, 1.75, 99); }
      decoBlob(cx, cz, 4.6, 0.7);
      // Garten rechts vom Haus: Holzzaun (vorn und links offen), Kürbisreihen, Vogelscheuche
      for (const [lx, lz, along] of [[7, -4, false], [11, -4, false], [11, 4, false], [13, -2, true], [13, 2, true], [5, -2, true]]) siteFence(C, B, L, fence, rot, lx, lz, along, 3.9, [3.4, 2.0, 2.2], 1.1);
      for (let lx = 6.4; lx < 12.2; lx += 1.6) {
        for (let lz = -2.7; lz < 3.2; lz += 1.9) {
          if (rng() < 0.3 || (Math.abs(lx - 9) < 1 && Math.abs(lz) < 1)) continue;
          const [x, z] = L(lx + (rng() - 0.5) * 0.5, lz + (rng() - 0.5) * 0.5);
          C.put(B, rng() < 0.3 ? pumpkinY : pumpkin, x, z, rng() * TAU, 0.6 + rng() * 0.7, null, 0.04);
        }
      }
      { const [x, z] = L(9, 0.2); C.put(B, scare, x, z, rot + 0.3, 1, null, 0.05); addObstacle(x, z, 0.3, 99); }
      // Heuballen, Säcke und Holzstapel links vom Haus, Brunnen vorn
      for (let i = 0; i < 3; i++) {
        const [x, z] = L(-5.2 - (i % 2) * 1.5, 1.5 + i * 1.7);
        C.put(B, bale, x, z, rot + Math.PI / 2 + (rng() - 0.5) * 0.5, 1, jitter(1), 0.08);
        addObstacle(x, z, 0.8, 1.2); decoBlob(x, z, 1.2, 0.6);
      }
      for (let i = 0; i < 3; i++) { const [x, z] = L(2.6 + i * 0.6, 3.6 + (i % 2) * 0.4); C.put(B, sack, x, z, rng() * TAU, 1, jitter(1), 0.02); }
      { const [x, z] = L(-4.6, -2.6); C.put(B, lumber, x, z, rot + 0.2, 1, jitter(1), 0.02); addObstacle(x, z, 1.4, 1.0); decoBlob(x, z, 1.8, 0.6); }
      if (k % 2 === 0) { const [x, z] = L(-1.8, 6.4); C.put(B, well, x, z, rng() * TAU, 1, null, 0.1); addObstacle(x, z, 1.2, 99); decoBlob(x, z, 1.7, 0.7); }
      addSite(B.build(C.still), 'farm', cx, cz);
    }
  },
  // Windmühle; die Flügel drehen sich (eigenes Mesh in Deco.extra, gedreht über Deco.spin)
  mill(C, n, at, ry0) {
    const { rng, G } = C;
    const body = C.kk ? G('windmill', 7, { skip: 'building_windmill_top_fan_red' }) : G('windmill', 7);
    const fan0 = C.kk ? G('windmill', 7, { part: 'building_windmill_top_fan_red' }) : G('windmillFan', 7);
    // Flügel um die Nabe drehbar machen: Mitte in den Ursprung, dünnste Seite nach z (Drehachse)
    if (!fan0.boundingBox) fan0.computeBoundingBox();
    const hub = new THREE.Vector3(), size = new THREE.Vector3();
    fan0.boundingBox.getCenter(hub); fan0.boundingBox.getSize(size);
    if (!C.kk) hub.set(0, 7.6, 2.05);
    const fan = C.kk ? fan0.clone().translate(-hub.x, -hub.y, -hub.z) : fan0.clone();
    fan.userData = {};
    const sideways = C.kk && size.x < size.z; // Flügel zeigen zur Seite (x): um 90° gedreht einbauen
    if (sideways) fan.rotateY(Math.PI / 2);
    const sack = G('sack', 9), bale = hayBale();
    for (let k = 0; k < n; k++) {
      const spot = at && k === 0 ? C.spot(34, 7, 2.2, at) : C.spot(34, 7, 2.2);
      if (!spot) continue;
      const [cx, cz] = spot, rot = at && k === 0 ? ry0 : rng() * TAU;
      C.claim(cx, cz, 9, 'mill');
      const B = new SiteBatch(), y0 = C.low(cx, cz, 3.4) - 0.15;
      B.add(body, cx, y0, cz, rot, 1);
      addObstacle(cx, cz, 3.0, 99); decoBlob(cx, cz, 5, 0.75);
      for (let i = 0; i < 4; i++) {
        const a = rot + 2.2 + i * 0.5, x = cx + Math.sin(a) * 5.4, z = cz + Math.cos(a) * 5.4;
        if (i < 2) { C.put(B, bale, x, z, a + Math.PI / 2, 1, C.jitter(1), 0.08); addObstacle(x, z, 0.8, 1.2); decoBlob(x, z, 1.2, 0.6); }
        else C.put(B, sack, x, z, rng() * TAU, 1.2, C.jitter(1), 0.02);
      }
      addSite(B.build(C.still), 'mill', cx, cz);
      const pivot = new THREE.Group(), hw = hub.clone().applyAxisAngle(_up, rot);
      pivot.position.set(cx + hw.x, y0 + hw.y, cz + hw.z);
      pivot.rotation.y = rot - (sideways ? Math.PI / 2 : 0);
      const blades = new THREE.Mesh(fan, C.still);
      blades.castShadow = GFX.shadows;
      blades.userData.speed = 0.5 + rng() * 0.25;
      pivot.add(blades);
      W.scene.add(pivot);
      Deco.extra.push(pivot); Deco.spin.push(blades);
    }
  },
  // Kürbisfeld mit Vogelscheuche und Heuballen
  patch(C, n) {
    const { rng, G } = C;
    const pumpkin = G('pumpkin', 0.8), pumpkinY = C.paint(G('pumpkin', 0.8), 'pumpkinY'), jack = G('jack', 0.75), bale = hayBale(), scare = scarecrow(C);
    for (let k = 0; k < n; k++) {
      const spot = C.spot(24, 6, 2.0);
      if (!spot) continue;
      const [cx, cz] = spot, rot = rng() * TAU;
      C.claim(cx, cz, 7, 'patch');
      const B = new SiteBatch();
      for (let i = 0; i < 16; i++) {
        const a = rng() * TAU, d = 1.5 + Math.sqrt(rng()) * 4.5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
        const big = rng() < 0.2;
        C.put(B, big ? jack : rng() < 0.35 ? pumpkinY : pumpkin, x, z, rng() * TAU, big ? 0.9 : 0.6 + rng() * 0.9, null, 0.04);
        if (big) addObstacle(x, z, 0.6, 0.9);
      }
      C.put(B, scare, cx, cz, rot, 1, null, 0.05); addObstacle(cx, cz, 0.3, 99);
      for (let i = 0; i < 2; i++) {
        const a = rot + i * 2.6, x = cx + Math.cos(a) * 6.4, z = cz + Math.sin(a) * 6.4;
        C.put(B, bale, x, z, a, 1, C.jitter(1), 0.08); addObstacle(x, z, 0.8, 1.2); decoBlob(x, z, 1.2, 0.6);
      }
      addSite(B.build(C.still), 'patch', cx, cz);
    }
  },
  // Säulenkreis wie auf den Grünen Hügeln, in den Farben der Karte (Frost verschneit, Moor mit Fackel)
  ruin(C, n) {
    const { rng, gh, G, jitter } = C;
    const p = C.map === 'frost' ? 'frost' : null;
    const pillarG = C.paint(G('pillar', 1.15), p), brokenG = C.paint(G('pillarBroken', 2.0), p), archG = C.paint(G('arch', 1.1), p);
    const rubbleG = C.paint(G('rockC', 6), p), deadG = C.paint(G('deadTree', 1.05), p);
    for (let k = 0; k < n; k++) {
      const spot = C.spot(28, 7, 3);
      if (!spot) continue;
      const [cx, cz] = spot;
      C.claim(cx, cz, 8, 'ruin');
      const B = new SiteBatch();
      const m = 5 + Math.floor(rng() * 3), rot = rng() * TAU, archAt = k % 2 === 0 ? Math.floor(rng() * m) : -1;
      for (let i = 0; i < m; i++) {
        const a = rot + (i / m) * TAU, x = cx + Math.cos(a) * 6, z = cz + Math.sin(a) * 6;
        if (!C.dry(x, z)) continue;
        if (i === archAt) {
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
      for (let i = 0; i < 2 + Math.floor(rng() * 3); i++) {
        const a = rng() * TAU, d = 2 + rng() * 5, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, s = 0.3 + rng() * 0.35;
        B.add(rubbleG, x, gh(x, z) - 0.05, z, rng() * TAU, s, jitter(1));
        addObstacle(x, z, 0.85 * s, 0.95 * s);
      }
      if (rng() < 0.5) {
        const a = rng() * TAU, x = cx + Math.cos(a) * 3.2, z = cz + Math.sin(a) * 3.2;
        B.add(deadG, x, gh(x, z) - 0.2, z, rng() * TAU, 0.9 + rng() * 0.25, jitter(1));
        addObstacle(x, z, 0.4, 99); decoBlob(x, z, 1.5, 0.6);
      }
      if (C.map === 'moor') torchAt(C, B, cx + 1.2, cz - 0.8);
      addSite(B.build(C.still), 'ruin', cx, cz);
    }
  },
  // Geistermoor: Krypta hinter einem Friedhof mit Zaun, Grabreihen, Laternen, Fackeln, Kürbislaternen
  crypt(C, n, at, ry0) {
    const { rng, gh, G, jitter } = C;
    const crypt = G('crypt', 0.75), fence = G('fence', 1), post = G('fencePost', 1);
    const graves = [G('gravestone', 1), G('graveB', 0.9), G('grave', 0.95), G('cross', 1.05)];
    const lantern = G('lantern', 1), jack = G('jack', 0.75), candles = G('candles', 1), dead = G('deadTree', 1.05);
    const lampBox = C.kk ? Props.geo('lantern', 1, { part: 'post_lantern_lantern' }).boundingBox : new THREE.Box3(new THREE.Vector3(-0.2, 2.5, 0.8), new THREE.Vector3(0.2, 3.0, 1.2));
    const lampY = (lampBox.min.y + lampBox.max.y) / 2, lampZ = (lampBox.min.z + lampBox.max.z) / 2;
    for (let k = 0; k < n; k++) {
      const spot = at && k === 0 ? C.spot(36, 12, 2.4, at) : C.spot(36, 12, 2.4);
      if (!spot) continue;
      const [cx, cz] = spot, rot = at && k === 0 ? ry0 : rng() * TAU, L = siteFrame(cx, cz, rot);
      C.claim(cx, cz, 14, 'crypt');
      const B = new SiteBatch();
      // Krypta hinten in der Mitte, Tür nach vorn
      {
        const [x, z] = L(0, -5.2);
        B.add(crypt, x, C.low(x, z, 3) - 0.1, z, rot, 1);
        for (const [hx, hz] of [[-1.2, -6.6], [1.2, -6.6], [-1.2, -3.9], [1.2, -3.9]]) { const [ox, oz] = L(hx, hz); addObstacle(ox, oz, 1.6, 99); }
        decoBlob(x, z, 4.2, 0.8);
      }
      for (const sgn of [-1, 1]) { const [x, z] = L(sgn * 2.5, -1.4); torchAt(C, B, x, z); }
      // Zaun ringsum (vorn ein Tor), Pfosten an Ecken und Tor
      const hx = 10, hz = 8;
      for (const [lx, lz] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz], [-2, hz], [2, hz]]) { const [x, z] = L(lx, lz); C.put(B, post, x, z, rot, 1, jitter(0.95), 0.1); addObstacle(x, z, 0.36, 99); }
      for (const lx of [-8, -4, 4, 8]) siteFence(C, B, L, fence, rot, lx, hz, false, 4, 1, 1.7);
      for (const lx of [-8, -4, 0, 4, 8]) siteFence(C, B, L, fence, rot, lx, -hz, false, 4, 1, 1.7);
      for (const lz of [-6, -2, 2, 6]) { siteFence(C, B, L, fence, rot, -hx, lz, true, 4, 1, 1.7); siteFence(C, B, L, fence, rot, hx, lz, true, 4, 1, 1.7); }
      // Laternen am Tor
      for (const sgn of [-1, 1]) {
        const lx = sgn * 2.9, lz = hz + 0.9, [x, z] = L(lx, lz);
        C.put(B, lantern, x, z, rot + (sgn < 0 ? Math.PI / 2 : -Math.PI / 2), 1);
        addObstacle(x, z, 0.3, 99);
        const [gx, gz] = L(lx - sgn * lampZ, lz);
        C.glow(gx, gh(x, z) + lampY, gz, 2.8, 0xffb347, 0.6, 0.25);
        decoPool(gx, gz, 4.2, 0.8);
      }
      // Gräber in Reihen vor der Krypta (Mittelgang frei), Kerzen dazwischen, Kürbislaternen am Zaun
      for (const lz of [0.8, 3.5, 6.0]) {
        for (let lx = -7.6; lx <= 7.7; lx += 2.6) {
          if (Math.abs(lx) < 1.6 || rng() < 0.2) continue;
          const [x, z] = L(lx + (rng() - 0.5) * 0.5, lz + (rng() - 0.5) * 0.4), gi = Math.floor(rng() * graves.length);
          C.put(B, graves[gi], x, z, rot + (rng() - 0.5) * 0.3, 0.85 + rng() * 0.25, jitter(1));
          addObstacle(x, z, gi === 2 ? 0.85 : 0.55, 1.3); decoBlob(x, z, 1.0, 0.6);
          if (rng() < 0.22) {
            const [qx, qz] = L(lx + 0.8, lz + 0.7);
            C.put(B, candles, qx, qz, rng() * TAU, 1);
            C.glow(qx, gh(qx, qz) + 0.45, qz, 0.9, 0xffc46b, 0.55, 0.3);
          }
        }
      }
      for (let i = 0; i < 4; i++) {
        const [x, z] = L((i % 2 ? -1 : 1) * (8.4 + rng() * 0.6), -6 + i * 3.6 + rng());
        C.put(B, jack, x, z, rot + (rng() - 0.5) * 0.8, 0.9);
        C.glow(x, gh(x, z) + 0.5, z, 2.0, 0xff9a3a, 0.55, 0.35);
        decoPool(x, z, 2.6, 0.6);
      }
      { const [x, z] = L(rng() < 0.5 ? -7.6 : 7.6, -6.2); C.put(B, dead, x, z, rng() * TAU, 1.15, jitter(1), 0.2); addObstacle(x, z, 0.45, 99); decoBlob(x, z, 1.8, 0.6); }
      addSite(B.build(C.still), 'crypt', cx, cz);
    }
  },
  // Kleine Grabgruppen um einen toten Baum, mit einer Kürbislaterne
  graves(C, n) {
    const { rng, gh, G, jitter } = C;
    const graves = [G('gravestone', 1), G('graveB', 0.9), G('cross', 1.05), G('grave', 0.95)], dead = G('deadTreeB', 1.1), jack = G('jack', 0.75);
    for (let k = 0; k < n; k++) {
      const spot = C.spot(20, 5, 2.2);
      if (!spot) continue;
      const [cx, cz] = spot, rot = rng() * TAU;
      C.claim(cx, cz, 6, 'graves');
      const B = new SiteBatch();
      C.put(B, dead, cx, cz, rng() * TAU, 1 + rng() * 0.2, jitter(1), 0.2); addObstacle(cx, cz, 0.45, 99); decoBlob(cx, cz, 1.6, 0.6);
      const m = 3 + Math.floor(rng() * 3);
      for (let i = 0; i < m; i++) {
        const a = rot + (i / m) * Math.PI * 1.3, d = 2.6 + rng() * 1.4, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, gi = Math.floor(rng() * graves.length);
        C.put(B, graves[gi], x, z, -a + Math.PI / 2 + (rng() - 0.5) * 0.4, 0.85 + rng() * 0.2, jitter(1));
        addObstacle(x, z, gi === 3 ? 0.85 : 0.55, 1.3); decoBlob(x, z, 1.0, 0.55);
      }
      const a = rot - 0.9, x = cx + Math.cos(a) * 3.2, z = cz + Math.sin(a) * 3.2;
      C.put(B, jack, x, z, rng() * TAU, 0.85);
      C.glow(x, gh(x, z) + 0.5, z, 2.0, 0xff9a3a, 0.55, 0.35);
      decoPool(x, z, 2.6, 0.6);
      addSite(B.build(C.still), 'graves', cx, cz);
    }
  },
  // Fackeln an den Pfaden (eine Deko-Art, gezeichnet nur in Reichweite)
  torches(C, n) {
    const { rng, gh } = C;
    const t = decoMesh(C.torch(), C.stillFar, n + 4, false);
    const P = PATH, cand = [];
    for (let k = 0; k < 15; k++) {
      const u = -91 + k * 13 + (rng() - 0.5) * 3, side = k % 2 ? 2.9 : -2.9;
      cand.push([u, Math.sin(u * P[0]) * P[1] + side], [Math.cos(u * P[2]) * P[3] + P[4] - side, u]);
    }
    let placed = 0;
    for (const [x, z] of cand) {
      if (placed >= n) break;
      if (Math.max(Math.abs(x), Math.abs(z)) > C.H - 6 || Math.hypot(x, z) < 22 || !C.dry(x, z, 0.4) || !obstacleFree(x, z, 1.2)) continue;
      decoAdd(t, x, gh(x, z) - 0.05, z, rng() * TAU, 1, 1, 1);
      addObstacle(x, z, 0.25, 99);
      C.glow(x, gh(x, z) + 2.75, z, 2.4, 0xffa040, 0.65, 0.35);
      Film.feuerstelle(x, gh(x, z) + 3.0, z, 1.15);
      decoPool(x, z, 4.5, 0.85);
      placed++;
    }
  },
  // Riesenschädel, halb im Boden versunken, mit Kerzen davor
  skull(C, n) {
    const { rng, gh, G } = C;
    const skull = G('skull', 4.5), candles = G('candles', 1);
    for (let k = 0; k < n; k++) {
      const spot = C.spot(30, 4, 2.0);
      if (!spot) continue;
      const [cx, cz] = spot, rot = rng() * TAU;
      C.claim(cx, cz, 5, 'skull');
      const B = new SiteBatch();
      B.add(skull, cx, C.low(cx, cz, 1.6) - 0.6, cz, rot, 1);
      addObstacle(cx, cz, 1.9, 99); decoBlob(cx, cz, 3.0, 0.7);
      for (let i = 0; i < 3; i++) {
        const a = rot - 0.5 + i * 0.5, x = cx + Math.sin(a) * 2.9, z = cz + Math.cos(a) * 2.9;
        C.put(B, candles, x, z, rng() * TAU, 1.1);
        C.glow(x, gh(x, z) + 0.45, z, 1.0, 0xffc46b, 0.6, 0.3);
      }
      decoPool(cx + Math.sin(rot) * 2.9, cz + Math.cos(rot) * 2.9, 3.2, 0.6);
      addSite(B.build(C.still), 'skull', cx, cz);
    }
  },
  // Frostgipfel: Lager mit Lagerfeuer, Zelten, Holzstapel und Vorräten
  camp(C, n, at, ry0) {
    const { rng, gh, G, jitter } = C;
    const stone = C.paint(G('rockC', 6), 'frost'), log = G('lumber', 6), crate = C.paint(G('crate', 0.8), 'frost'), barrel = C.paint(G('barrel', 0.95), 'frost');
    const tent = tentShape(), sack = G('sack', 9);
    for (let k = 0; k < n; k++) {
      const spot = at && k === 0 ? C.spot(30, 7, 2.2, at) : C.spot(30, 7, 2.2);
      if (!spot) continue;
      const [cx, cz] = spot, rot = at && k === 0 ? ry0 : rng() * TAU, L = siteFrame(cx, cz, rot);
      C.claim(cx, cz, 9, 'camp');
      const B = new SiteBatch();
      // Feuerstelle: Steinkreis, gekreuzte Scheite, Glut
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, x = cx + Math.cos(a) * 1.05, z = cz + Math.sin(a) * 1.05; C.put(B, stone, x, z, rng() * TAU, 0.22, jitter(1), 0.02); }
      C.put(B, log, cx, cz, rot, [0.35, 0.5, 0.35], null, 0);
      C.put(B, log, cx, cz, rot + Math.PI / 2, [0.33, 0.5, 0.33], null, -0.12);
      addObstacle(cx, cz, 1.2, 0.6);
      C.glow(cx, gh(cx, cz) + 0.7, cz, 3.2, 0xff8a2a, 0.75, 0.45);
      C.glow(cx, gh(cx, cz) + 1.3, cz, 1.6, 0xffd36a, 0.6, 0.5);
      Film.feuerstelle(cx, gh(cx, cz) + 1.2, cz, 2.7);
      decoPool(cx, cz, 6.5, 1.0);
      for (const [lx, lz, r] of [[-3.6, -2.2, 0.5], [3.4, -2.6, -0.4]]) {
        const [x, z] = L(lx, lz);
        C.put(B, tent, x, z, rot + r, 1, jitter(1), 0.05);
        addObstacle(x, z, 1.5, 99); decoBlob(x, z, 2.2, 0.6);
      }
      { const [x, z] = L(0.5, -4.8); C.put(B, log, x, z, rot + 0.1, 1, jitter(1), 0.02); addObstacle(x, z, 1.4, 1.0); }
      { const [x, z] = L(4.6, 1.8); C.put(B, crate, x, z, rot, 1, jitter(1)); addObstacle(x, z, 0.75, 1.2); }
      { const [x, z] = L(5.4, 3.0); C.put(B, barrel, x, z, rng() * TAU, 1, jitter(1)); addObstacle(x, z, 0.5, 1.0); }
      for (let i = 0; i < 3; i++) { const [x, z] = L(-4.6 + i * 0.6, 2.4 + (i % 2) * 0.5); C.put(B, sack, x, z, rng() * TAU, 1, jitter(1), 0.02); }
      addSite(B.build(C.still), 'camp', cx, cz);
    }
  },
  // Eiskristalle: Gruppen schräg aus dem Schnee ragender, glänzender Spitzen
  crystals(C, n) {
    const { rng, gh } = C;
    const parts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU, d = i ? 0.9 + (i % 2) * 0.5 : 0, h = i ? 1.6 + (i % 3) * 0.7 : 3.4;
      parts.push({ geo: GEO.oct, color: i % 2 ? 0xbfe9ff : 0x9fdcff, pos: [Math.cos(a) * d, h * 0.42, Math.sin(a) * d], scale: [0.7, h, 0.7], dir: [Math.cos(a) * d * 0.35, 1, Math.sin(a) * d * 0.35], flat: true });
    }
    const t = decoMesh(mergeParts(parts), decoMat(0, 0.3, C.farR), n + 4, true);
    for (let k = 0; k < n; k++) {
      const spot = C.spot(14, 2.5, 2.4);
      if (!spot) continue;
      const [x, z] = spot, s = 0.8 + rng() * 0.7;
      C.claim(x, z, 3, 'crystals');
      decoAdd(t, x, gh(x, z) - 0.3, z, rng() * TAU, s, s, s, C.jitter(1));
      addObstacle(x, z, 1.1 * s, 99); decoBlob(x, z, 2.0 * s, 0.6);
      if (k % 2 === 0) C.glow(x, gh(x, z) + 1.6 * s, z, 3.2 * s, 0x9fe4ff, 0.25, 0.1);
    }
  },
};
// Heuballen (gerollt, liegend) und Zelt aus Grundformen; Vogelscheuche mit Kürbiskopf
function hayBale() {
  return mergeParts([
    { geo: GEO.cyl12, color: 0xd9b45a, pos: [0, 0.62, 0], scale: [1.25, 1.5, 1.25], rot: [0, 0, Math.PI / 2] },
    { geo: GEO.cyl12, color: 0xc49a45, pos: [0.76, 0.62, 0], scale: [1.05, 0.03, 1.05], rot: [0, 0, Math.PI / 2] },
    { geo: GEO.cyl12, color: 0xc49a45, pos: [-0.76, 0.62, 0], scale: [1.05, 0.03, 1.05], rot: [0, 0, Math.PI / 2] },
  ]);
}
function tentShape() {
  return mergeParts([
    { geo: GEO.box, color: 0xb9a27c, pos: [0.62, 0.95, 0], scale: [0.08, 2.3, 3.0], rot: [0, 0, 0.58] },
    { geo: GEO.box, color: 0xa88f68, pos: [-0.62, 0.95, 0], scale: [0.08, 2.3, 3.0], rot: [0, 0, -0.58] },
    { geo: GEO.cyl, color: 0x6b4226, pos: [0, 1.95, 0], scale: [0.1, 3.3, 0.1], rot: [Math.PI / 2, 0, 0] },
    { geo: GEO.box, color: 0xeef3f8, pos: [0.67, 1.02, 0], scale: [0.08, 1.9, 2.7], rot: [0, 0, 0.58] },
    { geo: GEO.box, color: 0xe4ebf3, pos: [-0.67, 1.02, 0], scale: [0.08, 1.9, 2.7], rot: [0, 0, -0.58] },
  ]);
}
function scarecrow(C) {
  const B = new SiteBatch();
  B.add(mergeParts([
    { geo: GEO.cyl, color: 0x6b4226, pos: [0, 1.0, 0], scale: [0.14, 2.0, 0.14] },
    { geo: GEO.cyl, color: 0x6b4226, pos: [0, 1.45, 0], scale: [0.11, 1.7, 0.11], rot: [0, 0, Math.PI / 2] },
    { geo: GEO.box, color: 0x7a5a9a, pos: [0, 1.25, 0], scale: [0.55, 0.7, 0.3] },
    { geo: GEO.cone, color: 0xc9a24a, pos: [0, 2.35, 0], scale: [0.75, 0.42, 0.75] },
  ]), 0, 0, 0, 0, 1);
  B.add(C.G('jack', 0.75), 0, 1.72, 0, 0, 0.42);
  return B.geometry();
}
// Fackel auf einem Pfahl in einen Ort setzen: Glut als Leuchtpunkt, Lichtkreis am Boden
function torchAt(C, B, x, z) {
  B.add(C.torch(), x, C.gh(x, z) - 0.05, z, 0, 1);
  addObstacle(x, z, 0.25, 99);
  C.glow(x, C.gh(x, z) + 2.75, z, 2.4, 0xffa040, 0.65, 0.35);
  Film.feuerstelle(x, C.gh(x, z) + 3.0, z, 1.15);
  decoPool(x, z, 4.5, 0.85);
}

// Warmup: alle Fassungen der Deko-Programme vorab übersetzen, auch die der Karten, die beim Laden nicht
// stehen (Windstärken, mit/ohne Instanzen, Kontaktschatten, Lichtkreise, Wasser, Wetter)
function mapProgramProbe() {
  const g = new THREE.Group(), far = decoReach('mittel');
  const amounts = Props.ok() ? [0, 0.02, 0.03, 0.1] : [0, 0.02, 0.03, 0.035, 0.045, 0.1, 0.12];
  const box = GEO.box;
  for (const a of amounts) {
    const m = decoMat(a, 0.9, far);
    const im = new THREE.InstancedMesh(box, m, 1);
    im.setColorAt(0, _white);
    g.add(im, new THREE.Mesh(box, m));
  }
  if (!Props.ok()) {
    // Grüne Hügel aus Grundformen: Felsen mit harten Kanten
    const m = mat({ vertexColors: true, rough: 0.95, flat: true, art: false });
    addWind(m, 0, far);
    const im = new THREE.InstancedMesh(box, m, 1);
    im.setColorAt(0, _white);
    g.add(im);
  }
  const plane = new THREE.PlaneGeometry(2, 2);
  plane.setAttribute('aStrength', new THREE.InstancedBufferAttribute(new Float32Array(1), 1));
  g.add(new THREE.InstancedMesh(plane, blobMaterial(), 1), new THREE.InstancedMesh(plane, poolMaterial(), 1));
  const wg = new THREE.BufferGeometry();
  wg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
  wg.setAttribute('depth', new THREE.BufferAttribute(new Float32Array(3), 1));
  g.add(new THREE.Mesh(wg, waterMaterial()));
  return g;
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
  const glow = new THREE.Mesh(ChestKK.glowGeo, saeulenMaterial(free ? 0xc58bff : 0xffd75e));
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
    ShrineKK.mat = mat({ vertexColors: true, rough: 0.9, art: false });
    addWind(ShrineKK.mat, 0); // nur der Durchblick: Pfosten verdecken nie die Spielfigur
    ShrineKK.ringGeo = new THREE.RingGeometry(3.25, 3.6, 48);
    ShrineKK.fillGeo = new THREE.RingGeometry(0, 3.25, 48, 4);
  }
  const g = new THREE.LOD();
  const base = new THREE.Mesh(ShrineKK.geo, ShrineKK.mat); base.castShadow = GFX.shadows;
  const baseFar = new THREE.Mesh(ShrineKK.farGeo, ShrineKK.mat); baseFar.castShadow = GFX.shadows;
  g.addLevel(base, 0); g.addLevel(baseFar, 30, 0.1);
  const crystalMat = Surf.figur(new THREE.MeshStandardMaterial({ color: 0xc9a6ff, emissive: 0x7a3cf0, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true }), 'juwel');
  const crystal = part(g, GEO.oct, crystalMat, 0.9, 1.6, 0.9, 0, 2.9, 0);
  const ringMat = amBoden(new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  const ring = new THREE.Mesh(ShrineKK.ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
  g.add(ring);
  const fillMat = amBoden(new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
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
  const glow = new THREE.Mesh(ChestParts.glowGeo, saeulenMaterial(free ? 0xc58bff : 0xffd75e));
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
    ShrineParts.fillGeo = new THREE.RingGeometry(0, 3.25, 48, 4);
  }
  const base = new THREE.Mesh(ShrineParts.geo, ShrineParts.mat); base.castShadow = GFX.shadows; g.add(base);
  const crystalMat = Surf.figur(new THREE.MeshStandardMaterial({ color: 0xc9a6ff, emissive: 0x7a3cf0, emissiveIntensity: 1.4, roughness: 0.2, flatShading: true }), 'juwel');
  const crystal = part(g, GEO.oct, crystalMat, 0.9, 1.6, 0.9, 0, 2.9, 0);
  const ringMat = amBoden(new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  const ring = new THREE.Mesh(ShrineParts.ringGeo, ringMat);
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.12;
  g.add(ring);
  const fillMat = amBoden(new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
  const fill = new THREE.Mesh(ShrineParts.fillGeo, fillMat);
  fill.rotation.x = -Math.PI / 2; fill.position.y = 0.14; fill.scale.setScalar(0.001);
  g.add(fill);
  g.userData = { crystal, crystalMat, ring, fill };
  return g;
}
