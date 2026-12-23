'use strict';
// Rumms! – Gegner in Massen flüssig animieren, ohne für jeden Gegner ein eigenes Modell.
//
// 1) Skelett-Gegner (KayKit, CC0): Beim Start werden die Animationen einmal abgespielt und die
//    Knochenmatrizen Bild für Bild (30 pro Sekunde) in eine Float-Textur geschrieben („backen“).
//    Alle Teile einer Figur und ihre Waffen werden zu einer Geometrie zusammengeführt. Je
//    Skeletttyp gibt es ein InstancedMesh; jede Instanz trägt nur ihre Bildnummern. Der
//    Vertex-Shader holt die Matrizen per texelFetch, mischt zwischen zwei gebackenen Bildern
//    und – bei Übergängen – zwischen zwei Clips. Ein Draw-Call pro Typ, egal wie viele laufen.
// 2) Formen-Gegner (models.js): Jeder Vertex kennt sein Körperteil (Bein, Arm, Flügel, Ohr …)
//    samt Drehpunkt; der Vertex-Shader bewegt die Teile nach Schrittphase und Tempo der Instanz.
//
// Beides braucht WebGL2 nicht zwingend: Teile-Animation läuft überall, die Skelette nur mit
// WebGL2 (texelFetch) und geladenen Modellen – sonst bleiben die Formen-Modelle.

const CROWD_FPS = 30;

// ---------- Hilfen ----------
// Instanzmatrix direkt schreiben (Euler-Reihenfolge YXZ wie bei den übrigen Instancern):
// rx = Neigung nach vorn, ry = Blickrichtung, rz = Seitenneigung.
function crowdMatrix(te, o, x, y, z, rx, ry, rz, sx, sy, sz) {
  const a = Math.cos(rx), b = Math.sin(rx), c = Math.cos(ry), d = Math.sin(ry), e = Math.cos(rz), f = Math.sin(rz);
  const ce = c * e, cf = c * f, de = d * e, df = d * f;
  te[o] = (ce + df * b) * sx; te[o + 1] = a * f * sx; te[o + 2] = (cf * b - de) * sx; te[o + 3] = 0;
  te[o + 4] = (de * b - cf) * sy; te[o + 5] = a * e * sy; te[o + 6] = (df + ce * b) * sy; te[o + 7] = 0;
  te[o + 8] = a * d * sz; te[o + 9] = -b * sz; te[o + 10] = a * c * sz; te[o + 11] = 0;
  te[o + 12] = x; te[o + 13] = y; te[o + 14] = z; te[o + 15] = 1;
}

// Hängt Shader-Änderungen an ein Material, ohne vorhandene (z. B. Randlicht) zu verlieren.
// Der Programm-Schlüssel muss eindeutig sein, sonst teilt three.js Programme zwischen Varianten.
function crowdPatch(m, key, fn) {
  const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey && m.onBeforeCompile ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => { if (prev) prev(sh, r); fn(sh, r); };
  m.customProgramCacheKey = () => prevKey + '|' + key;
  return m;
}

// Offene Fläche (Umhang, Schleier)? Kanten zählen, die nur zu einem Dreieck gehören – nach
// zusammengelegten Positionen, damit UV-Nähte nicht mitzählen. Geschlossene Teile brauchen
// keine Rückseite, auch wenn ihr Material doppelseitig ist.
function crowdOpen(geo) {
  const P = geo.attributes.position, ids = new Int32Array(P.count), seen = new Map();
  for (let i = 0; i < P.count; i++) {
    const k = Math.round(P.getX(i) * 1e4) + ',' + Math.round(P.getY(i) * 1e4) + ',' + Math.round(P.getZ(i) * 1e4);
    let id = seen.get(k);
    if (id === undefined) { id = seen.size; seen.set(k, id); }
    ids[i] = id;
  }
  const edges = new Map(), cnt = geo.index ? geo.index.count : P.count, at = (i) => ids[geo.index ? geo.index.getX(i) : i];
  for (let i = 0; i < cnt; i += 3) {
    for (let e = 0; e < 3; e++) {
      const a = at(i + e), b = at(i + ((e + 1) % 3)), k = a < b ? a * 65536 + b : b * 65536 + a;
      edges.set(k, (edges.get(k) || 0) + 1);
    }
  }
  let open = 0;
  for (const c of edges.values()) if (c === 1) open++;
  return open > edges.size * 0.04;
}

// ---------- GLSL: gebackene Skelett-Animation ----------
const CROWD_SKIN_PARS = `
  uniform highp sampler2D crowdBones;
  attribute vec4 crowdIdx;
  attribute vec4 crowdW;
  attribute vec4 crowdA; // Clip A: Zeile Bild 1, Zeile Bild 2, Mischanteil, Gewicht von Clip B
  attribute vec4 crowdB; // Clip B: Zeile Bild 1, Zeile Bild 2, Mischanteil, Treffer-Blitz
  mat4 crowdBone(float j, float row) {
    ivec2 c = ivec2(int(j + 0.5) * 3, int(row + 0.5));
    vec4 a = texelFetch(crowdBones, c, 0);
    vec4 b = texelFetch(crowdBones, c + ivec2(1, 0), 0);
    vec4 d = texelFetch(crowdBones, c + ivec2(2, 0), 0);
    return mat4(a.x, b.x, d.x, 0.0, a.y, b.y, d.y, 0.0, a.z, b.z, d.z, 0.0, a.w, b.w, d.w, 1.0);
  }
  mat4 crowdPose(float j) {
  #ifdef CROWD_LOW
    return crowdBone(j, crowdA.z < 0.5 ? crowdA.x : crowdA.y);
  #else
    mat4 m = crowdBone(j, crowdA.x) * (1.0 - crowdA.z) + crowdBone(j, crowdA.y) * crowdA.z;
    if (crowdA.w > 0.002) {
      mat4 n = crowdBone(j, crowdB.x) * (1.0 - crowdB.z) + crowdBone(j, crowdB.y) * crowdB.z;
      m = m * (1.0 - crowdA.w) + n * crowdA.w;
    }
    return m;
  #endif
  }
  mat4 crowdSkin() {
    mat4 s = crowdPose(crowdIdx.x) * crowdW.x;
    if (crowdW.y > 0.0) s += crowdPose(crowdIdx.y) * crowdW.y;
    if (crowdW.z > 0.0) s += crowdPose(crowdIdx.z) * crowdW.z;
    if (crowdW.w > 0.0) s += crowdPose(crowdIdx.w) * crowdW.w;
    return s;
  }
`;

// ---------- GLSL: Teile-Animation der Formen-Gegner ----------
// rigP.xyz: Drehpunkt des Teils, rigP.w: Art (ganzzahlig) + Phasenversatz (Nachkommastellen).
// rigPose: Schrittphase (Bogenmaß), Tempo 0..1, Aktion 0..1, Treffer-Blitz.
const CROWD_RIG_PARS = `
  attribute vec4 rigP;
  attribute vec4 rigPose;
  vec3 rigRot(vec3 v, float a, int ax) {
    float c = cos(a), s = sin(a);
    if (ax == 0) return vec3(v.x, c * v.y - s * v.z, s * v.y + c * v.z);
    if (ax == 1) return vec3(c * v.x + s * v.z, v.y, -s * v.x + c * v.z);
    return vec3(c * v.x - s * v.y, s * v.x + c * v.y, v.z);
  }
  void rigDeform(inout vec3 p, inout vec3 n) {
    float k = floor(rigP.w + 0.001);
    if (k < 0.5) return;
    float ph = rigPose.x + fract(rigP.w + 0.001) * 6.2831853, mv = rigPose.y, act = rigPose.z;
    vec3 piv = rigP.xyz;
    float side = piv.x < -0.001 ? -1.0 : 1.0;
    float a = 0.0; int ax = 0;
    if (k < 1.5) {          // Bein: schwingt vor und zurück
      a = sin(ph) * 0.62 * mv;
    } else if (k < 2.5) {   // Arm: gegenläufig zum Bein; Aktion = ausholen
      a = -sin(ph) * 0.42 * mv - act * 1.25;
    } else if (k < 3.5) {   // Flügel: schlagen um die Längsachse
      a = side * (sin(ph) * 0.8 + 0.15); ax = 2;
    } else if (k < 4.5) {   // Ohr, Blatt: wippt nach
      a = side * (sin(ph * 2.0 + 1.3) * (0.1 + 0.22 * mv) + act * 0.35); ax = 2;
    } else if (k < 5.5) {   // Schwanz, Zündschnur: wedelt
      a = sin(ph * 2.0) * (0.22 + 0.4 * mv) + act * sin(ph * 9.0) * 0.4; ax = 1;
    } else if (k < 6.5) {   // Spinnenbein: anheben und vor/zurück schwingen
      float s1 = sin(ph);
      vec3 q = rigRot(p - piv, side * max(s1, 0.0) * 0.5 * mv, 2);
      vec3 qn = rigRot(n, side * max(s1, 0.0) * 0.5 * mv, 2);
      p = rigRot(q, cos(ph) * 0.38 * mv * side, 1) + piv; n = rigRot(qn, cos(ph) * 0.38 * mv * side, 1);
      return;
    } else if (k < 7.5) {   // Deckel (Mimik): klappt auf und zu
      a = -act * 0.75;
    } else if (k < 8.5) {   // Schleppe/Schweif: wellt sich nach unten bzw. hinten stärker
      float d = clamp((piv.y - p.y) * 1.2 + (piv.z - p.z) * 1.5, 0.0, 1.5);
      p.x += sin(ph * 1.7 + p.y * 3.0 + p.z * 2.0) * 0.09 * d;
      p.z += cos(ph * 1.3 + p.y * 2.5) * 0.06 * d;
      return;
    } else {                // Kopf: nickt im Schritt, Aktion = vorschnellen
      a = sin(ph * 2.0) * 0.07 * mv + act * 0.3;
    }
    p = rigRot(p - piv, a, ax) + piv; n = rigRot(n, a, ax);
  }
`;

// Fragment: Blitz bei Treffern (weiß aufhellen + leuchten), optional Augenglühen
const CROWD_FLASH_FRAG = `
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(1.0, 0.97, 0.92), vCrowdFlash * 0.45);
`;

// ---------- Gemeinsame Materialien ----------
const Crowd = {
  ok: false,            // Skelett-Backen möglich (WebGL2)
  anims: {},            // Modell -> gebackene Animation { tex, clips, joints }
  types: {},            // Modell+Ausrüstung -> fertiger Typ { geo, height, clips, mats }
  gearLoading: null,
  init() {
    this.ok = !!(W.renderer && W.renderer.capabilities.isWebGL2 && window.THREE_ADDONS && typeof Assets !== 'undefined');
  },

  // Lädt Modelle und Waffen nach (falls nicht schon beim Start geladen). cb wird gerufen,
  // wenn alles da (oder endgültig fehlgeschlagen) ist; gibt false zurück, wenn nichts fehlt.
  loadGear(names, cb) {
    if (!this.ok) return false;
    const missing = names.filter((n) => !Assets.has(n) && !Assets.failed[n]);
    if (!missing.length) return false;
    Assets.load(missing).then(cb, cb);
    return true;
  },

  // ---------- Animationen backen ----------
  // Für jedes Modell eigene Matrizen (die vier Skelette haben leicht verschiedene Ruheposen).
  // Die Knochenbewegung wird einmal mit einem AnimationMixer abgespielt; für jedes weitere Modell
  // werden nur die lokalen Knochenwerte neu zusammengesetzt (ohne Mixer, sehr schnell).
  sampleClips(driverModel, clipNames) {
    const key = Assets.clipsFor(driverModel);
    if (this._samples && this._samples.src === key) return this._samples;
    const fig = Assets.instance(driverModel);
    if (!fig) return null;
    let skel = null;
    fig.root.traverse((o) => { if (!skel && o.isSkinnedMesh) skel = o.skeleton; });
    if (!skel) return null;
    const bones = skel.bones, J = bones.length;
    const saved = [];
    fig.root.traverse((o) => saved.push([o, o.position.clone(), o.quaternion.clone(), o.scale.clone()]));
    const clips = [], byName = {};
    let frames = 0;
    for (const name of clipNames) {
      const c = fig.clips[name];
      if (!c) continue;
      const n = Math.max(2, Math.round(c.duration * CROWD_FPS) + 1);
      // welche Knochen dieser Clip bewegt (sonst gilt die Ruhepose des jeweiligen Modells)
      const anim = new Uint8Array(J * 3);
      for (const tr of c.tracks) {
        const dot = tr.name.lastIndexOf('.'), bn = tr.name.slice(0, dot), prop = tr.name.slice(dot + 1);
        const j = bones.findIndex((b) => b.name === bn);
        if (j >= 0) anim[j * 3 + (prop === 'position' ? 0 : prop === 'quaternion' ? 1 : 2)] = 1;
      }
      const L = { name, dur: c.duration, n, row: frames, anim };
      clips.push(L); byName[name] = L;
      frames += n;
    }
    // zusammengesetzte Clips: Beine aus base, Oberkörper (ab Brust) aus layer
    const syn = [];
    for (const name in CROWD_LAYERED) {
      const d = CROWD_LAYERED[name], B = byName[d.base], Ly = byName[d.layer];
      if (!B || !Ly) continue;
      syn.push({ name, B, Ly, from: d.from, L: { name, dur: B.dur, n: B.n, row: frames, anim: new Uint8Array(J * 3) } });
      frames += B.n;
    }
    // lokale Werte je Bild und Knochen: Position (3), Drehung (4), Größe (3)
    const local = new Float32Array(frames * J * 10);
    for (const L of clips) {
      fig.mixer.stopAllAction();
      for (const [o, p, q, s] of saved) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
      const act = fig.actions[L.name];
      act.reset(); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
      for (let f = 0; f < L.n; f++) {
        fig.mixer.setTime((f / (L.n - 1)) * L.dur * 0.99999);
        for (let j = 0; j < J; j++) {
          const b = bones[j], o = ((L.row + f) * J + j) * 10;
          local[o] = b.position.x; local[o + 1] = b.position.y; local[o + 2] = b.position.z;
          local[o + 3] = b.quaternion.x; local[o + 4] = b.quaternion.y; local[o + 5] = b.quaternion.z; local[o + 6] = b.quaternion.w;
          local[o + 7] = b.scale.x; local[o + 8] = b.scale.y; local[o + 9] = b.scale.z;
        }
      }
    }
    fig.mixer.stopAllAction();
    for (const [o, p, q, s] of saved) { o.position.copy(p); o.quaternion.copy(q); o.scale.copy(s); }
    for (const S of syn) {
      const upper = bones.map((b) => { for (let o = b; o; o = o.parent) if (o.name === S.from) return true; return false; });
      for (let f = 0; f < S.L.n; f++) {
        const fl = Math.round((f * (S.Ly.n - 1)) / (S.L.n - 1));
        for (let j = 0; j < J; j++) {
          const src = upper[j] ? S.Ly : S.B, sf = upper[j] ? fl : f;
          local.copyWithin(((S.L.row + f) * J + j) * 10, ((src.row + sf) * J + j) * 10, ((src.row + sf) * J + j) * 10 + 10);
          if (f === 0) for (let k = 0; k < 3; k++) S.L.anim[j * 3 + k] = src.anim[j * 3 + k];
        }
      }
      clips.push(S.L);
    }
    this._samples = { src: key, names: bones.map((b) => b.name), J, clips, frames, local };
    return this._samples;
  },

  // Knochen-Textur für ein Modell: je Bild und Knochen die Matrix (Pose · Ruhepose⁻¹) als 3 Texel.
  bakeAnims(model, S) {
    const g = Assets.gltf[model];
    g.scene.updateMatrixWorld(true);
    const J = S.J, byName = {};
    g.scene.traverse((o) => { if (o.isBone) byName[o.name] = o; });
    const bones = S.names.map((n) => byName[n]);
    if (bones.some((b) => !b)) return null;
    // Reihenfolge Eltern vor Kindern; Eltern außerhalb des Skeletts sind unbewegt
    const idx = new Map(bones.map((b, i) => [b, i]));
    const order = [], seen = new Set();
    const visit = (i) => { if (seen.has(i)) return; const p = idx.get(bones[i].parent); if (p !== undefined) visit(p); seen.add(i); order.push(i); };
    for (let i = 0; i < J; i++) visit(i);
    const parentIdx = bones.map((b) => (idx.has(b.parent) ? idx.get(b.parent) : -1));
    const parentStatic = bones.map((b) => (b.parent ? b.parent.matrixWorld.clone() : new THREE.Matrix4()));
    const restInv = bones.map((b) => b.matrixWorld.clone().invert());
    const restLocal = bones.map((b) => [b.position.clone(), b.quaternion.clone(), b.scale.clone()]);
    const Wd = J * 3, rows = S.frames;
    const data = new Float32Array(Wd * rows * 4);
    const world = bones.map(() => new THREE.Matrix4());
    const lm = new THREE.Matrix4(), m = new THREE.Matrix4();
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    const foot = S.names.indexOf('footl'), hand = S.names.indexOf('handslotr');
    // rechte Hand zusätzlich auf der CPU (für Leuchtpunkte an Waffen, z. B. Stabspitze)
    const handD = new Float32Array(rows * 12);
    const clips = {};
    for (const L of S.clips) {
      let zMin = 1e9, zMax = -1e9;
      for (let f = 0; f < L.n; f++) {
        const row = L.row + f;
        for (const j of order) {
          const o = (row * J + j) * 10, rl = restLocal[j], an = L.anim;
          if (an[j * 3]) p.set(S.local[o], S.local[o + 1], S.local[o + 2]); else p.copy(rl[0]);
          if (an[j * 3 + 1]) q.set(S.local[o + 3], S.local[o + 4], S.local[o + 5], S.local[o + 6]); else q.copy(rl[1]);
          if (an[j * 3 + 2]) s.set(S.local[o + 7], S.local[o + 8], S.local[o + 9]); else s.copy(rl[2]);
          lm.compose(p, q, s);
          world[j].multiplyMatrices(parentIdx[j] >= 0 ? world[parentIdx[j]] : parentStatic[j], lm);
          m.multiplyMatrices(world[j], restInv[j]);
          const e = m.elements, d = (row * Wd + j * 3) * 4;
          data[d] = e[0]; data[d + 1] = e[4]; data[d + 2] = e[8]; data[d + 3] = e[12];
          data[d + 4] = e[1]; data[d + 5] = e[5]; data[d + 6] = e[9]; data[d + 7] = e[13];
          data[d + 8] = e[2]; data[d + 9] = e[6]; data[d + 10] = e[10]; data[d + 11] = e[14];
          if (j === hand) for (let k = 0; k < 12; k++) handD[row * 12 + k] = data[d + k];
        }
        if (foot >= 0) { const z = world[foot].elements[14]; zMin = Math.min(zMin, z); zMax = Math.max(zMax, z); }
      }
      // Schrittlänge: so weit wandert ein Fuß pro Zyklus (für passendes Abspieltempo)
      clips[L.name] = { row: L.row, n: L.n, dur: L.dur, stride: Math.max(0, zMax - zMin) * 2 };
    }
    // Halbe Genauigkeit reicht (Figuren sind ~2 Einheiten groß) und spart die halbe Bandbreite
    const half = new Uint16Array(data.length);
    for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
    const tex = new THREE.DataTexture(half, Wd, rows, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false; tex.flipY = false;
    tex.needsUpdate = true;
    return { tex, clips, bones, restInv, names: S.names, hand: handD };
  },

  // ---------- Geometrie zusammenführen ----------
  // Alle Teile in die Ruhepose umrechnen (Quantisierung und Bindung herausrechnen), Waffen fest an
  // ihre Knochen hängen. Ergebnis: eine indizierte Geometrie mit Knochen-Index/-Gewicht je Vertex.
  bakeGeometry(model, A, gear) {
    const g = Assets.gltf[model];
    const jointOf = {};
    A.names.forEach((n, i) => { jointOf[n] = i; });
    const pos = [], nor = [], uv = [], ji = [], jw = [], glow = [], index = [];
    let map = null, ok = true;
    const tips = {};
    const C = new THREE.Matrix4(), Cj = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
    // flip: Rückseite eines doppelseitigen Teils (Umhang, Hutkrempe) als eigene Dreiecke
    const addMesh = (geo, M, joints, weights, isGlow, flip) => {
      const base = pos.length / 3, P = geo.attributes.position, Nn = geo.attributes.normal, U = geo.attributes.uv;
      nm.getNormalMatrix(M);
      const sg = flip ? -1 : 1;
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(M); pos.push(v.x, v.y, v.z);
        if (Nn) { v.fromBufferAttribute(Nn, i).applyMatrix3(nm).normalize(); nor.push(v.x * sg, v.y * sg, v.z * sg); } else nor.push(0, sg, 0);
        if (U) uv.push(U.getX(i), U.getY(i)); else uv.push(0, 0);
        const jj = joints(i), ww = weights(i);
        ji.push(jj[0], jj[1], jj[2], jj[3]); jw.push(ww[0], ww[1], ww[2], ww[3]);
        glow.push(isGlow ? 1 : 0);
      }
      const cnt = geo.index ? geo.index.count : P.count, at = (i) => (geo.index ? geo.index.getX(i) : i);
      for (let i = 0; i < cnt; i += 3) {
        if (flip) index.push(base + at(i), base + at(i + 2), base + at(i + 1));
        else index.push(base + at(i), base + at(i + 1), base + at(i + 2));
      }
      if (!flip && geo.userData.crowdTwoSided && crowdOpen(geo)) addMesh(geo, M, joints, weights, isGlow, true);
    };
    g.scene.updateMatrixWorld(true);
    const bw = new THREE.Matrix4();
    g.scene.traverse((o) => {
      if (!ok || !o.isSkinnedMesh) return;
      const sk = o.skeleton, geo = o.geometry;
      const map2 = sk.bones.map((b) => jointOf[b.name]);
      if (map2.some((x) => x === undefined)) { ok = false; return; }
      // Ruhe-Matrix des Teils: Knochen(Ruhe) · Bindung⁻¹ · Bindmatrix – muss für alle benutzten Knochen gleich sein
      const SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight;
      const used = new Set();
      for (let i = 0; i < SI.count; i++) for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > 1e-4) used.add(SI.getComponent(i, c));
      let first = true;
      for (const b of used) {
        bw.multiplyMatrices(sk.bones[b].matrixWorld, sk.boneInverses[b]).multiply(o.bindMatrix);
        if (first) { C.copy(bw); first = false; continue; }
        const e1 = C.elements, e2 = bw.elements;
        for (let k = 0; k < 16; k++) if (Math.abs(e1[k] - e2[k]) > 2e-3 * (1 + Math.abs(e1[k]))) { ok = false; return; }
      }
      const mat = o.material, isGlow = !mat.map && mat.emissive && mat.emissive.getHex() !== 0;
      if (mat.map && !map) map = mat.map;
      geo.userData.crowdTwoSided = mat.side === THREE.DoubleSide;
      const jj = [0, 0, 0, 0], ww = [0, 0, 0, 0];
      addMesh(geo, C, (i) => {
        for (let c = 0; c < 4; c++) jj[c] = map2[SI.getComponent(i, c)];
        return jj;
      }, (i) => {
        // Winzige Gewichte weglassen (spart im Shader ganze Knochen-Abfragen), Rest normieren
        let sum = 0, big = 0;
        for (let c = 0; c < 4; c++) { ww[c] = SW.getComponent(i, c); if (ww[c] > big) big = ww[c]; }
        for (let c = 0; c < 4; c++) { if (ww[c] < 0.1 && ww[c] < big) ww[c] = 0; sum += ww[c]; }
        for (let c = 0; c < 4; c++) ww[c] /= sum || 1;
        return ww;
      }, isGlow);
    });
    // Starre Teile an Knochen (Helm, Hut, Kapuze …): hängen fest am nächsten Knochen darüber
    g.scene.traverse((o) => {
      if (!ok || !o.isMesh || o.isSkinnedMesh) return;
      let b = o.parent;
      while (b && !b.isBone) b = b.parent;
      const j = b ? jointOf[b.name] : 0;
      if (j === undefined) return;
      const mat = o.material, isGlow = !mat.map && mat.emissive && mat.emissive.getHex() !== 0;
      if (mat.map && !map) map = mat.map;
      o.geometry.userData.crowdTwoSided = mat.side === THREE.DoubleSide;
      addMesh(o.geometry, o.matrixWorld, () => [j, 0, 0, 0], () => [1, 0, 0, 0], isGlow);
    });
    if (!ok || !map) return null;
    // Waffen: fest am Hand-Knochen (Ruhepose), Gewicht 1
    for (const [name, boneName, off] of gear || []) {
      const gg = Assets.gltf[name], j = jointOf[boneName];
      if (!gg || j === undefined) continue;
      gg.scene.updateMatrixWorld(true);
      const boneRest = A.restInv[j].clone().invert();
      const offM = off ? new THREE.Matrix4().compose(new THREE.Vector3(...off[0]), new THREE.Quaternion().setFromEuler(new THREE.Euler(...off[1])), new THREE.Vector3(off[2], off[2], off[2])) : new THREE.Matrix4();
      const origin = new THREE.Vector3().setFromMatrixPosition(boneRest);
      let far = -1;
      gg.scene.traverse((o) => {
        if (!o.isMesh) return;
        Cj.multiplyMatrices(boneRest, offM).multiply(o.matrixWorld);
        addMesh(o.geometry, Cj, () => [j, 0, 0, 0], () => [1, 0, 0, 0], false);
        // Spitze: der Punkt, der am weitesten von der Hand entfernt ist (Ruhepose, Modellraum)
        const P = o.geometry.attributes.position;
        for (let i = 0; i < P.count; i++) {
          v.fromBufferAttribute(P, i).applyMatrix4(Cj);
          const dd = v.distanceToSquared(origin);
          if (dd > far) { far = dd; tips[name] = [v.x, v.y, v.z]; }
        }
      });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('crowdIdx', new THREE.BufferAttribute(new Uint8Array(ji), 4));
    geo.setAttribute('crowdW', new THREE.Float32BufferAttribute(jw, 4));
    geo.setAttribute('crowdGlow', new THREE.Float32BufferAttribute(glow, 1));
    // Weiche Normalen nur für den Umriss: harte Kanten würden die Kontur sonst aufreißen
    const smooth = new Float32Array(nor.length), keyOf = new Map();
    for (let i = 0; i < pos.length; i += 3) {
      const k = Math.round(pos[i] * 1e3) + ',' + Math.round(pos[i + 1] * 1e3) + ',' + Math.round(pos[i + 2] * 1e3);
      let a = keyOf.get(k);
      if (!a) { a = []; keyOf.set(k, a); }
      a.push(i);
    }
    for (const list of keyOf.values()) {
      let x = 0, y = 0, z = 0;
      for (const i of list) { x += nor[i]; y += nor[i + 1]; z += nor[i + 2]; }
      const l = Math.hypot(x, y, z) || 1;
      for (const i of list) { smooth[i] = x / l; smooth[i + 1] = y / l; smooth[i + 2] = z / l; }
    }
    geo.setAttribute('crowdN', new THREE.BufferAttribute(smooth, 3));
    geo.setIndex(index);
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    return { geo, map, tips, height: bb.max.y - Math.max(0, bb.min.y), radius: Math.max(bb.max.x, -bb.min.x, bb.max.z, -bb.min.z) };
  },

  // Fertiger Skeletttyp (gebacken und zusammengeführt) oder null
  build(def) {
    if (!this.ok || !Assets.has(def.model) || !Object.keys(Assets.clipsFor(def.model)).length) return null;
    for (const n of def.need || []) if (!Assets.has(n)) return null;
    const key = def.model + '|' + (def.gear || []).filter((x) => Assets.has(x[0])).map((x) => x[0] + x[1]).join(',');
    if (this.types[key]) return this.types[key];
    try {
      const S = this.sampleClips(def.model, CROWD_CLIPS);
      if (!S) return null;
      let A = this.anims[def.model];
      if (!A) A = this.anims[def.model] = this.bakeAnims(def.model, S);
      if (!A) return null;
      const G2 = this.bakeGeometry(def.model, A, (def.gear || []).filter((x) => Assets.has(x[0])));
      if (!G2) return null;
      return (this.types[key] = { geo: G2.geo, map: G2.map, height: G2.height, radius: G2.radius, tips: G2.tips, tex: A.tex, clips: A.clips, hand: A.hand });
    } catch (err) {
      console.warn('Skelett-Gegner nicht gebacken:', def.model, err && err.message);
      return null;
    }
  },

  // ---------- Materialien ----------
  // Lichtmaterial (wie die übrigen Figuren) mit gebackener Skelett-Animation
  skinMaterial(T, look) {
    const base = { map: T.map };
    const m = GFX.hq ? new THREE.MeshStandardMaterial(Object.assign(base, { roughness: 0.62, metalness: 0 })) : new THREE.MeshLambertMaterial(base);
    const low = Settings.quality === 'low';
    const eye = new THREE.Color(look.eyes !== undefined ? look.eyes : 0xffe566);
    const tint = new THREE.Color().setRGB(...(look.tint || [1, 1, 1]));
    const rec = look.recolor || [0, 0, 0, 0];
    const key = 'crowdSkin' + (low ? 'L' : '') + (GFX.hq ? 'S' : 'L');
    crowdPatch(m, key, (sh) => {
      sh.uniforms.crowdBones = { value: T.tex };
      sh.uniforms.crowdEye = { value: eye };
      sh.uniforms.crowdTint = { value: tint };
      sh.uniforms.crowdRecolor = { value: new THREE.Vector4(...rec) };
      sh.uniforms.rimStrength = { value: 0.26 };
      if (low) sh.vertexShader = '#define CROWD_LOW\n' + sh.vertexShader;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + CROWD_SKIN_PARS + '\nattribute float crowdGlow;\nvarying float vCrowdGlow;\nvarying float vCrowdFlash;')
        .replace('#include <beginnormal_vertex>', 'mat4 crowdM = crowdSkin();\nvec3 objectNormal = mat3(crowdM) * vec3(normal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = (crowdM * vec4(position, 1.0)).xyz;\nvCrowdGlow = crowdGlow; vCrowdFlash = crowdB.w;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 crowdEye; uniform vec3 crowdTint; uniform vec4 crowdRecolor; uniform float rimStrength;\nvarying float vCrowdGlow; varying float vCrowdFlash;')
        .replace('#include <map_fragment>', `#include <map_fragment>
          {
            // Umfärben: kräftig rote Stoffe (Umhang, Hut) in die Typfarbe, Knochen bleiben
            vec3 c = diffuseColor.rgb;
            float mx = max(c.r, 1e-4), red = (c.r - max(c.g, c.b)) / mx;
            float k = smoothstep(0.62, 0.8, red) * step(c.g * 0.75, c.b) * crowdRecolor.a;
            float l = dot(c, vec3(0.299, 0.587, 0.114));
            diffuseColor.rgb = mix(c, crowdRecolor.rgb * (l * 2.4 + 0.02), k);
            diffuseColor.rgb *= crowdTint;
            diffuseColor.rgb = mix(diffuseColor.rgb, crowdEye * 0.35, vCrowdGlow);
          }
          ${CROWD_FLASH_FRAG}`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += crowdEye * vCrowdGlow * 2.2 + vec3(1.0, 0.92, 0.85) * vCrowdFlash * 0.3;')
        .replace('#include <tonemapping_fragment>', `
          #ifdef USE_MAP
          {
            float facing = clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0);
            // Randlicht nur von oben und in der Stofffarbe getönt (sonst wirken Hutkrempen grau)
            float rimUp = smoothstep(-0.6, 0.15, normalize(vNormal).y);
            gl_FragColor.rgb += mix(vec3(1.0, 0.96, 0.88), diffuseColor.rgb * 1.6, 0.45) * pow(1.0 - facing, 2.6) * rimStrength * rimUp * (1.0 - vCrowdGlow);
          }
          #endif
          #include <tonemapping_fragment>`);
    });
    return m;
  },

  // Schatten (nur Grafikstufe Hoch): Tiefen-Material mit derselben Verformung
  depthMaterial(T) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    crowdPatch(m, 'crowdSkinDepth', (sh) => {
      sh.uniforms.crowdBones = { value: T.tex };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + CROWD_SKIN_PARS)
        .replace('#include <begin_vertex>', 'vec3 transformed = (crowdSkin() * vec4(position, 1.0)).xyz;');
    });
    return m;
  },

  // Umriss mit Verformung. kind: 'skin' (Skelett) oder 'rig' (Formen-Gegner)
  outlineMaterial(kind, width, tex) {
    const skin = kind === 'skin';
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { color: { value: new THREE.Color(0x1c1430) }, width: { value: width } }]);
    if (skin) uniforms.crowdBones = { value: tex };
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: true, uniforms,
      defines: Settings.quality === 'low' ? { CROWD_LOW: 1 } : {},
      vertexShader: `uniform float width;
        #include <common>
        #include <fog_pars_vertex>
        ${skin ? CROWD_SKIN_PARS + '\nattribute vec3 crowdN;' : CROWD_RIG_PARS}
        void main(){
          ${skin ? `mat4 crowdM = crowdSkin();
          vec3 objectNormal = mat3(crowdM) * crowdN;
          vec4 p = crowdM * vec4(position, 1.0);` : `vec3 pp = position, objectNormal = normal;
          rigDeform(pp, objectNormal);
          vec4 p = vec4(pp, 1.0);`}
          #ifdef USE_INSTANCING
            mat3 im = mat3(instanceMatrix);
            objectNormal /= vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
            objectNormal = im * objectNormal;
            p = instanceMatrix * p;
          #endif
          vec4 mvPosition = modelViewMatrix * p;
          mvPosition.xyz += normalize(normalMatrix * objectNormal) * width;
          gl_Position = projectionMatrix * mvPosition;
          #include <fog_vertex>
        }`,
      fragmentShader: `uniform vec3 color;
        #include <common>
        #include <fog_pars_fragment>
        void main(){
          gl_FragColor = vec4(color, 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  },

  // Teile-Animation in ein vorhandenes Material (Standard/Lambert/Basic) einbauen
  rigMaterial(m) {
    const lit = !m.isMeshBasicMaterial;
    return crowdPatch(m, 'crowdRig' + (lit ? '' : 'B'), (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + CROWD_RIG_PARS + '\nvarying float vCrowdFlash;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 rigPos = position;\nrigDeform(rigPos, objectNormal);')
        .replace('#include <begin_vertex>', lit ? 'vec3 transformed = rigPos;\nvCrowdFlash = rigPose.w;' : 'vec3 rigPos = position, rigN = vec3(0.0, 1.0, 0.0);\nrigDeform(rigPos, rigN);\nvec3 transformed = rigPos;\nvCrowdFlash = rigPose.w;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vCrowdFlash;')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + CROWD_FLASH_FRAG);
      if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(1.0, 0.92, 0.85) * vCrowdFlash * 0.6;');
    });
  },
  rigDepthMaterial() {
    if (this._rigDepth) return this._rigDepth;
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    crowdPatch(m, 'crowdRigDepth', (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + CROWD_RIG_PARS)
        .replace('#include <begin_vertex>', 'vec3 transformed = position, rigN = vec3(0.0, 1.0, 0.0);\nrigDeform(transformed, rigN);');
    });
    return (this._rigDepth = m);
  },
};
// Clips, die gebacken werden (aus dem Animationspaket anim_skel, siehe tools/models.config.mjs)
const CROWD_CLIPS = [
  'Idle', 'Walking_D_Skeletons', 'Walking_A', 'Running_C', 'Hit_A', 'Death_C_Skeletons', 'Spawn_Ground_Skeletons',
  '1H_Melee_Attack_Chop', '1H_Melee_Attack_Slice_Diagonal', 'Blocking', 'Block_Hit', 'Spellcast_Shoot', 'Cheer',
];
// Beim Backen zusammengesetzt: Schildträger rennen mit erhobenem Schild (Beine rennen, Arme blocken)
const CROWD_LAYERED = { Run_Block: { base: 'Running_C', layer: 'Blocking', from: 'chest' } };

// ---------- Instancer mit Animationsdaten ----------
// Dieselbe Schnittstelle wie Instancer (begin/add/end), dazu pose() bzw. anim() für die
// zuletzt hinzugefügte Instanz. Umriss und Schatten teilen sich alle Instanzdaten.
class CrowdMesh {
  constructor(geo, material, cap, opts = {}) {
    this.skin = !!opts.skin;
    this.cap = cap; this.n = 0;
    geo = geo.clone(); // eigene Instanz-Attribute je Typ
    this.mat = new Float32Array(cap * 16);
    this.col = new Float32Array(cap * 3).fill(1);
    this.mesh = new THREE.InstancedMesh(geo, material, cap);
    this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(this.mat, 16).setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.attrs = [];
    if (this.skin) {
      this.a = new Float32Array(cap * 4); this.b = new Float32Array(cap * 4);
      geo.setAttribute('crowdA', new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('crowdB', new THREE.InstancedBufferAttribute(this.b, 4).setUsage(THREE.DynamicDrawUsage));
      this.attrs.push(geo.attributes.crowdA, geo.attributes.crowdB);
    } else {
      this.p = new Float32Array(cap * 4);
      geo.setAttribute('rigPose', new THREE.InstancedBufferAttribute(this.p, 4).setUsage(THREE.DynamicDrawUsage));
      this.attrs.push(geo.attributes.rigPose);
    }
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.visible = false;
    this.mesh.castShadow = !!opts.shadow && GFX.shadows;
    if (this.mesh.castShadow) this.mesh.customDepthMaterial = opts.depth;
    this.outline = null;
    if (opts.outline && GFX.outline) {
      this.outline = new THREE.InstancedMesh(geo, opts.outline, cap);
      this.outline.instanceMatrix = this.mesh.instanceMatrix;
      this.outline.frustumCulled = false;
      this.outline.count = 0; this.outline.visible = false;
      W.scene.add(this.outline);
    }
    W.scene.add(this.mesh);
    Instancer.all.push(this);
  }
  begin() { this.n = 0; }
  // wie Instancer.add; Pose/Animation danach mit pose()/anim() setzen (sonst Ruhe)
  add(x, y, z, rx, ry, rz, sx, sy, sz, r, g, b) {
    if (this.n >= this.cap) return false;
    const i = this.n++;
    crowdMatrix(this.mat, i * 16, x, y, z, rx, ry, rz, sx, sy, sz);
    const c = this.col, k = i * 3;
    if (r !== undefined) { c[k] = r; c[k + 1] = g; c[k + 2] = b; } else { c[k] = c[k + 1] = c[k + 2] = 1; }
    if (this.skin) { const a = this.a, o = i * 4; a[o] = a[o + 1] = a[o + 2] = a[o + 3] = 0; this.b[o + 3] = 0; }
    else { const p = this.p, o = i * 4; p[o] = p[o + 1] = p[o + 2] = p[o + 3] = 0; }
    return true;
  }
  pose(phase, move, act, flash) {
    const o = (this.n - 1) * 4, p = this.p;
    p[o] = phase; p[o + 1] = move; p[o + 2] = act; p[o + 3] = flash;
  }
  // Clip A (Zeilen r0/r1, Mischanteil f), Clip B mit Gewicht w, Blitz
  anim(a0, a1, af, w, b0, b1, bf, flash) {
    const o = (this.n - 1) * 4, a = this.a, b = this.b;
    a[o] = a0; a[o + 1] = a1; a[o + 2] = af; a[o + 3] = w;
    b[o] = b0; b[o + 1] = b1; b[o + 2] = bf; b[o + 3] = flash;
  }
  end() {
    const n = this.n;
    this.mesh.count = n; this.mesh.visible = n > 0;
    if (this.outline) { this.outline.count = n; this.outline.visible = n > 0; }
    if (n === 0) return; // count 0 hieße beim Hochladen „alles“
    const up = (attr, size) => { attr.updateRange.offset = 0; attr.updateRange.count = n * size; attr.needsUpdate = true; };
    up(this.mesh.instanceMatrix, 16);
    up(this.mesh.instanceColor, 3);
    for (const at of this.attrs) up(at, 4);
  }
  // aus der Szene nehmen (z. B. wenn ein Typ auf gebackene Skelette umsteigt)
  dispose() {
    W.scene.remove(this.mesh);
    if (this.outline) W.scene.remove(this.outline);
    const i = Instancer.all.indexOf(this);
    if (i >= 0) Instancer.all.splice(i, 1);
  }
}

// Bildzeilen eines Clips zur Zeit t (loop: wiederholen, sonst am Ende stehen bleiben).
// Schreibt in Crowd.fr = [Zeile 1, Zeile 2, Mischanteil] (keine Allokation).
Crowd.fr = new Float32Array(3);
Crowd.frame = function (clip, t, loop) {
  const n1 = clip.n - 1;
  let u = t / clip.dur;
  if (loop) u -= Math.floor(u); else u = u < 0 ? 0 : u > 1 ? 1 : u;
  const f = u * n1;
  let i = Math.floor(f);
  if (i >= n1) i = n1 - 1;
  const fr = this.fr;
  fr[0] = clip.row + i; fr[1] = clip.row + i + 1; fr[2] = f - i;
  return fr;
};

// Punkt p (Modellraum, Ruhepose, z. B. Stabspitze) an der rechten Hand zum Bild r0/r1/f.
// Schreibt in Crowd.hp (keine Allokation).
Crowd.hp = new Float32Array(3);
Crowd.handPoint = function (T, r0, r1, f, p) {
  const H = T.hand, o0 = r0 * 12, o1 = r1 * 12, out = this.hp, g = 1 - f;
  for (let k = 0; k < 3; k++) {
    const q0 = o0 + k * 4, q1 = o1 + k * 4;
    out[k] = (H[q0] * g + H[q1] * f) * p[0] + (H[q0 + 1] * g + H[q1 + 1] * f) * p[1] + (H[q0 + 2] * g + H[q1 + 2] * f) * p[2] + H[q0 + 3] * g + H[q1 + 3] * f;
  }
  return out;
};
