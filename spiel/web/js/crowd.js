'use strict';
// Arschhero – Gegner in Massen flüssig animieren, ohne für jeden Gegner ein eigenes Modell.
//
// 1) Skelett-Gegner (KayKit, CC0): Beim Start werden die Animationen einmal abgespielt und die
//    Knochen (Drehung und Lage) Bild für Bild (30 pro Sekunde) in eine Textur geschrieben („backen“).
//    Alle Teile einer Figur und ihre Waffen werden zu einer Geometrie zusammengeführt. Je
//    Skeletttyp gibt es ein InstancedMesh; jede Instanz trägt nur ihre Bildnummern. Der
//    Vertex-Shader holt die Knochen per texelFetch, mischt zwischen zwei gebackenen Bildern
//    und – bei Übergängen – zwischen zwei Clips. Ein Draw-Call pro Typ, egal wie viele laufen.
//    Ferne Skelette (Animation-LOD) brauchen keine Knochen mehr: Ihre Ecken stehen fertig in
//    einer eigenen Textur (Vertex Animation Texture, Crowd.vat).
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
// Je Bild und Knochen zwei Texel: Drehung (Quaternion) und Lage des Gelenks. Gemischt wird beides getrennt und
// erst danach angewendet: Gelenke bleiben beim Überblenden zusammen, und Arme und Beine behalten ihre Länge (das
// Mischen ganzer Matrizen, wie früher, ließ sie dabei schrumpfen).
const CROWD_KNOCHEN = 23; // sichtbare Knochen der KayKit-Figuren, ohne Hilfsknochen (HILFSKNOCHEN)
const HILFSKNOCHEN = /IK|^control/;
const CROWD_SKIN_PARS = `
  uniform highp sampler2D crowdBones;
  uniform vec3 crowdRuhe[${CROWD_KNOCHEN}]; // Gelenke in der Ruhepose
  attribute vec4 crowdIdx;
  attribute vec4 crowdW;
  attribute vec4 crowdA; // Clips A, B und C: Zeile des Bilds + Anteil des nächsten (eine Zeile tiefer) · Treffer-Blitz
  attribute vec2 crowdB; // Gewicht von B über A und von C über beiden
  void crowdLage(int x, float bild, out vec4 q, out vec3 c) {
  #ifdef CROWD_LOW
    int z = int(bild + 0.5);
    q = texelFetch(crowdBones, ivec2(x, z), 0); c = texelFetch(crowdBones, ivec2(x + 1, z), 0).xyz;
  #else
    int z = int(bild); float f = bild - float(z);
    q = mix(texelFetch(crowdBones, ivec2(x, z), 0), texelFetch(crowdBones, ivec2(x, z + 1), 0), f);
    c = mix(texelFetch(crowdBones, ivec2(x + 1, z), 0).xyz, texelFetch(crowdBones, ivec2(x + 1, z + 1), 0).xyz, f);
  #endif
  }
  void crowdDazu(int x, float bild, float w, inout vec4 q, inout vec3 c) {
    if (w < 0.002) return;
    vec4 q2; vec3 c2;
    crowdLage(x, bild, q2, c2);
    q = mix(q, dot(q, q2) < 0.0 ? -q2 : q2, w); c = mix(c, c2, w);
  }
  void crowdKnochen(float j, float w, vec3 p, vec3 n, inout vec3 P, inout vec3 N) {
    int k = int(j + 0.5);
    vec4 q; vec3 c;
    crowdLage(k * 2, crowdA.x, q, c);
  #ifndef CROWD_LOW
    crowdDazu(k * 2, crowdA.y, crowdB.x, q, c);
    crowdDazu(k * 2, crowdA.z, crowdB.y, q, c);
  #endif
    q = normalize(q); p -= crowdRuhe[k];
    P += (p + 2.0 * cross(q.xyz, cross(q.xyz, p) + q.w * p) + c) * w;
    N += (n + 2.0 * cross(q.xyz, cross(q.xyz, n) + q.w * n)) * w;
  }
  void crowdSkin(vec3 p, vec3 n, out vec3 P, out vec3 N) {
    P = vec3(0.0); N = vec3(0.0);
    crowdKnochen(crowdIdx.x, crowdW.x, p, n, P, N);
    if (crowdW.y > 0.0) crowdKnochen(crowdIdx.y, crowdW.y, p, n, P, N);
    if (crowdW.z > 0.0) crowdKnochen(crowdIdx.z, crowdW.z, p, n, P, N);
    if (crowdW.w > 0.0) crowdKnochen(crowdIdx.w, crowdW.w, p, n, P, N);
  }
`;
// ---------- GLSL: ferne Skelette als Vertex-Animation (VAT) ----------
// Weit weg lohnt kein Skelett: Dort steht für jede Ecke und jedes Bild (15 je Sekunde) die fertige Lage samt Normale in
// einer Textur, ein Texel statt vier bis zwölf. Zwei Bilder werden gemischt, Übergänge zwischen Clips entfallen.
const CROWD_VAT_PARS = `
  uniform highp usampler2D crowdVat; uniform vec3 vatLo; uniform vec3 vatGr;
  attribute float crowdV;
  attribute vec4 crowdA;
  void crowdSkin(vec3 p, vec3 n, out vec3 P, out vec3 N) {
    int v = int(crowdV + 0.5), z = int(crowdA.x);
    float f = crowdA.x - float(z);
    uvec4 a = texelFetch(crowdVat, ivec2(v, z), 0), b = texelFetch(crowdVat, ivec2(v, z + 1), 0);
    P = mix(vec3(a.xyz), vec3(b.xyz), f) / 65535.0 * vatGr + vatLo;
    uint w = f < 0.5 ? a.w : b.w;
    N = vec3(vec2(float(w & 255u), float(w >> 8u)) / 127.5 - 1.0, 0.0); // Oktaeder-Kodierung
    N.z = 1.0 - abs(N.x) - abs(N.y);
    if (N.z < 0.0) N.xy = (1.0 - abs(N.yx)) * vec2(N.x < 0.0 ? -1.0 : 1.0, N.y < 0.0 ? -1.0 : 1.0);
    N = normalize(N);
  }
`;

// ---------- GLSL: Teile-Animation der Formen-Gegner ----------
// rigP.xyz: Drehpunkt des Teils, rigP.w: Gewicht (0…255) · 16 + Art (ganzzahlig) + Phasenversatz (Nachkommastellen).
// Das Gewicht wächst vom Rumpf zur Spitze: Der Winkel wird damit malgenommen, so biegt sich der Übergang weich, statt zu
// reißen. rigPose: Schrittphase (Bogenmaß), Tempo 0..1, Aktion 0..1, Treffer-Blitz.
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
    float g = floor(rigP.w * 0.0625), rest = rigP.w - g * 16.0 + 0.001, k = floor(rest);
    if (k < 0.5) return;
    g /= 255.0;
    float ph = rigPose.x + fract(rest) * 6.2831853, mv = rigPose.y, act = rigPose.z;
    vec3 piv = rigP.xyz;
    float side = piv.x < -0.001 ? -1.0 : 1.0, l = distance(p, piv);
    float a = 0.0; int ax = 0;
    if (k < 1.5) {          // Bein: schwingt vor und zurück; beim Vorholen knickt das Knie ein
      float kn = piv.y * 0.5, b = max(-cos(ph), 0.0) * 0.95 * mv * smoothstep(1.3, 0.7, p.y / kn);
      vec3 K = vec3(piv.x, kn, piv.z);
      p = rigRot(p - K, b, 0) + K; n = rigRot(n, b, 0);
      a = sin(ph) * 0.62 * mv;
    } else if (k < 2.5) {   // Arm: gegenläufig zum Bein; Aktion = ausholen
      a = -sin(ph) * 0.42 * mv - act * 1.25;
    } else if (k < 3.5) {   // Flügel: schlagen um die Längsachse, die Spitze kommt später
      a = side * (sin(ph - l * 1.1) * 0.95 + 0.12); ax = 2;
    } else if (k < 4.5) {   // Ohr, Blatt: wippt nach, die Spitze später
      a = side * (sin(ph * 2.0 + 1.3 - l * 2.5) * (0.1 + 0.24 * mv) + act * 0.35); ax = 2;
    } else if (k < 5.5) {   // Schwanz, Zündschnur: wedelt wie eine Peitsche
      a = sin(ph * 2.0 - l * 3.0) * (0.22 + 0.4 * mv) + act * sin(ph * 9.0) * 0.4; ax = 1;
    } else if (k < 6.5) {   // Spinnenbein: anheben und vor/zurück schwingen
      float s1 = side * max(sin(ph), 0.0) * 0.5 * mv * g, s2 = cos(ph) * 0.38 * mv * side * g;
      p = rigRot(rigRot(p - piv, s1, 2), s2, 1) + piv; n = rigRot(rigRot(n, s1, 2), s2, 1);
      return;
    } else if (k < 7.5) {   // Deckel (Mimik): klappt auf und zu
      a = -act * 0.75;
    } else if (k < 8.5) {   // Schleppe/Schweif: wellt sich nach unten bzw. hinten stärker
      float d = clamp((piv.y - p.y) * 1.2 + (piv.z - p.z) * 1.5, 0.0, 1.5) * g;
      p.x += sin(ph * 1.7 + p.y * 3.0 + p.z * 2.0) * 0.1 * d;
      p.z += cos(ph * 1.3 + p.y * 2.5) * 0.07 * d;
      return;
    } else if (k < 9.5) {   // Kopf: nickt im Schritt, Aktion = vorschnellen
      a = sin(ph * 2.0) * 0.07 * mv + act * 0.3;
    } else {                // Gelee: oben schwingt es nach, Wülste laufen durch den Leib
      float s1 = (0.3 + 0.7 * mv) * p.y;
      p.x += sin(ph - p.y * 1.5) * 0.06 * s1; p.z += cos(ph - p.y * 1.3) * 0.07 * s1;
      p.xz *= 1.0 + sin(ph * 2.0 - p.y * 3.4) * 0.04 * (0.4 + 0.6 * mv);
      return;
    }
    a *= g;
    p = rigRot(p - piv, a, ax) + piv; n = rigRot(n, a, ax);
  }
`;

// Fragment: Blitz bei Treffern (weiß aufhellen + leuchten), optional Augenglühen
const CROWD_FLASH_FRAG = `
  diffuseColor.rgb = mix(diffuseColor.rgb, uBlitz, vCrowdFlash * 0.45);
`;
// Farbe des Trefferblitzes, eine für alle Gegner (je Karte, siehe Enemies.karte)
const CROWD_BLITZ = { value: new THREE.Color().setRGB(1, 0.97, 0.92) };
// Bodenfarbe der Karte: färbt die Füße der Gegner etwas ein, damit sie auf der Wiese stehen und nicht davor kleben
const CROWD_BODEN = { value: new THREE.Color(0x5f8a3a) };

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
    const bones = skel.bones.filter((b) => !HILFSKNOCHEN.test(b.name)), J = bones.length;
    if (J > CROWD_KNOCHEN) return null;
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

  // Knochen-Textur für ein Modell: je Bild und Knochen Drehung (gegen die Ruhepose) und Lage des Gelenks, 2 Texel.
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
    const Wd = J * 2, rows = S.frames, ruhe = [];
    for (let j = 0; j < CROWD_KNOCHEN; j++) ruhe.push(new THREE.Vector3().setFromMatrixPosition(bones[Math.min(j, J - 1)].matrixWorld));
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
          const e = m.elements, d = (row * Wd + j * 2) * 4, v = d - Wd * 4;
          m.decompose(p, q, s);
          if (Math.abs(s.x - 1) > 0.01 || Math.abs(s.y - 1) > 0.01 || Math.abs(s.z - 1) > 0.01) return null; // Format kennt keine Größe
          // Vorzeichen wie im Bild davor (q und −q sind dieselbe Drehung), sonst dreht das Mischen den langen Weg
          const sg = f > 0 && q.x * data[v] + q.y * data[v + 1] + q.z * data[v + 2] + q.w * data[v + 3] < 0 ? -1 : 1, w = world[j].elements;
          data[d] = q.x * sg; data[d + 1] = q.y * sg; data[d + 2] = q.z * sg; data[d + 3] = q.w * sg;
          data[d + 4] = w[12]; data[d + 5] = w[13]; data[d + 6] = w[14];
          if (j === hand) for (let k = 0; k < 12; k++) handD[row * 12 + k] = e[(k & 3) * 4 + (k >> 2)];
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
    return { tex, clips, bones, restInv, names: S.names, hand: handD, ruhe, pose: data };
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
      // Ruhe-Matrix des Teils: Knochen(Ruhe) · Bindung⁻¹ · Bindmatrix – muss für alle benutzten Knochen gleich sein
      const SI = geo.attributes.skinIndex, SW = geo.attributes.skinWeight;
      const used = new Set();
      for (let i = 0; i < SI.count; i++) for (let c = 0; c < 4; c++) if (SW.getComponent(i, c) > 1e-4) used.add(SI.getComponent(i, c));
      for (const b of used) if (map2[b] === undefined) { ok = false; return; } // hängt an einem Hilfsknochen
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
        for (let c = 0; c < 4; c++) jj[c] = map2[SI.getComponent(i, c)] || 0;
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
    Surf.tagPalette(geo, 'skel');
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
      return (this.types[key] = { geo: G2.geo, map: G2.map, height: G2.height, radius: G2.radius, tips: G2.tips, tex: A.tex, clips: A.clips, hand: A.hand, ruhe: A.ruhe, pose: A.pose });
    } catch (err) {
      console.warn('Skelett-Gegner nicht gebacken:', def.model, err && err.message);
      return null;
    }
  },

  // ---------- Materialien ----------
  // Lichtmaterial (wie die übrigen Figuren) mit gebackener Skelett-Animation
  // vat: Vertex-Animation für ferne Skelette (Crowd.vat) statt der Knochen-Textur
  skinWerte(T, vat) { return vat ? { crowdVat: { value: vat.tex }, vatLo: { value: vat.lo }, vatGr: { value: vat.gr } } : { crowdBones: { value: T.tex }, crowdRuhe: { value: T.ruhe } }; },
  skinMaterial(T, look, vat) {
    const base = { map: T.map };
    const m = GFX.hq ? new THREE.MeshStandardMaterial(Object.assign(base, { roughness: 0.62, metalness: 0 })) : new THREE.MeshLambertMaterial(base);
    const low = Settings.quality === 'low';
    const eye = new THREE.Color(look.eyes !== undefined ? look.eyes : 0xffe566);
    const tint = new THREE.Color().setRGB(...(look.tint || [1, 1, 1]));
    const rec = look.recolor || [0, 0, 0, 0];
    const key = (vat ? 'crowdVat' : 'crowdSkin') + (low ? 'L' : '') + (GFX.hq ? 'S' : 'L');
    crowdPatch(m, key, (sh) => {
      Object.assign(sh.uniforms, this.skinWerte(T, vat));
      sh.uniforms.crowdEye = { value: eye };
      sh.uniforms.crowdTint = { value: tint };
      sh.uniforms.crowdRecolor = { value: new THREE.Vector4(...rec) };
      sh.uniforms.rimStrength = { value: 0.26 };
      sh.uniforms.uBlitz = CROWD_BLITZ;
      if (low) sh.vertexShader = '#define CROWD_LOW\n' + sh.vertexShader;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + (vat ? CROWD_VAT_PARS : CROWD_SKIN_PARS) + '\nattribute float crowdGlow;\nvarying float vCrowdGlow;\nvarying float vCrowdFlash;')
        .replace('#include <beginnormal_vertex>', 'vec3 crowdP, objectNormal;\ncrowdSkin(position, normal, crowdP, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = crowdP;\nvCrowdGlow = crowdGlow; vCrowdFlash = crowdA.w;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 crowdEye; uniform vec3 crowdTint; uniform vec4 crowdRecolor; uniform float rimStrength; uniform vec3 uBlitz;\nvarying float vCrowdGlow; varying float vCrowdFlash;')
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
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += crowdEye * vCrowdGlow * 2.2 + uBlitz * uBlitz * vCrowdFlash * 0.3;')
        .replace('#include <tonemapping_fragment>', Surf.on ? '#include <tonemapping_fragment>' : `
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
    m.userData.rand = 0.75;
    return Surf.figur(m, '', 1); // Randlicht dort als Fresnel, sonst (Niedrig) das feste oben
  },

  // Schatten (nur Grafikstufe Hoch): Tiefen-Material mit derselben Verformung
  depthMaterial(T, vat) {
    const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    crowdPatch(m, vat ? 'crowdVatDepth' : 'crowdSkinDepth', (sh) => {
      Object.assign(sh.uniforms, this.skinWerte(T, vat));
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + (vat ? CROWD_VAT_PARS : CROWD_SKIN_PARS))
        .replace('#include <begin_vertex>', 'vec3 transformed, crowdNn;\ncrowdSkin(position, vec3(0.0, 1.0, 0.0), transformed, crowdNn);');
    });
    return m;
  },

  // Umriss mit Verformung, im dunklen Ton der eigenen Farbe (kein Schwarz: Das wirkt wie aufgeklebt).
  // kind: 'skin' (Skelett, Farbe aus der Palette) oder 'rig' (Formen-Gegner, Farbe der Ecke)
  outlineMaterial(kind, width, T) {
    const skin = kind === 'skin';
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { width: { value: width } }]);
    if (skin) Object.assign(uniforms, this.skinWerte(T), { map: { value: T.map } });
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: true, uniforms,
      defines: Settings.quality === 'low' ? { CROWD_LOW: 1 } : {},
      vertexShader: `uniform float width;
        attribute float crowdOut; // Stärke je Instanz
        #include <common>
        #include <fog_pars_vertex>
        ${skin ? CROWD_SKIN_PARS + '\nattribute vec3 crowdN;\nvarying vec2 vPal;' : CROWD_RIG_PARS + '\nattribute vec3 color;\nvarying vec3 vTon;'}
        void main(){
          ${skin ? 'vPal = uv;' : 'vTon = color;'}
          ${skin ? `vec3 pp, objectNormal;
          crowdSkin(position, crowdN, pp, objectNormal);
          vec4 p = vec4(pp, 1.0);` : `vec3 pp = position, objectNormal = normal;
          rigDeform(pp, objectNormal);
          vec4 p = vec4(pp, 1.0);`}
          #ifdef USE_INSTANCING
            mat3 im = mat3(instanceMatrix);
            objectNormal /= vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2]));
            objectNormal = im * objectNormal;
            p = instanceMatrix * p;
          #endif
          vec4 mvPosition = modelViewMatrix * p;
          mvPosition.xyz += normalize(normalMatrix * objectNormal) * (width * crowdOut);
          // ohne Umriss: ganz aus dem Bild schieben (alle Ecken der Instanz gleich, nichts wird gezeichnet)
          gl_Position = crowdOut > 0.001 ? projectionMatrix * mvPosition : vec4(0.0, 0.0, 2.0, 1.0);
          #include <fog_vertex>
        }`,
      fragmentShader: `${skin ? 'uniform sampler2D map;\nvarying vec2 vPal;' : 'varying vec3 vTon;'}
        #include <common>
        #include <fog_pars_fragment>
        void main(){
          gl_FragColor = vec4(${skin ? 'texture2D(map, vPal).rgb' : 'vTon'} * 0.2 + vec3(0.008, 0.006, 0.014), 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  },

  // Teile-Animation in ein vorhandenes Material (Standard/Lambert/Basic) einbauen, dazu die Augen (formen.js).
  // boden: wie stark die Bodenfarbe die Füße tönt (0 = fliegt)
  rigMaterial(m, boden = 0.4) {
    const lit = !m.isMeshBasicMaterial;
    return crowdPatch(m, 'crowdRig' + (lit ? '' : 'B'), (sh) => {
      sh.uniforms.uBlitz = CROWD_BLITZ; sh.uniforms.uBoden = CROWD_BODEN; sh.uniforms.uFuss = { value: boden };
      const auge = `vCrowdFlash = rigPose.w;
        // w: beim Auge, wie weit das Lid zu ist (Blinzeln, bei Treffern zugekniffen), sonst die Tönung der Füße
        vAuge = vec4(aAuge, aAuge.z > 0.001 ? max(smoothstep(0.972, 0.992, sin(rigPose.x * 0.23 + instanceMatrix[3].x * 0.2)), step(0.3, rigPose.w) * 0.8) : uFuss * clamp(1.0 - position.y * 2.2, 0.0, 1.0));`;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + CROWD_RIG_PARS + '\nattribute vec3 aAuge;\nuniform float uFuss;\nvarying vec4 vAuge;\nvarying float vCrowdFlash;')
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 rigPos = position;\nrigDeform(rigPos, objectNormal);')
        .replace('#include <begin_vertex>', (lit ? 'vec3 transformed = rigPos;\n' : 'vec3 rigPos = position, rigN = vec3(0.0, 1.0, 0.0);\nrigDeform(rigPos, rigN);\nvec3 transformed = rigPos;\n') + auge);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform vec3 uBlitz; uniform vec3 uBoden; varying float vCrowdFlash; varying vec4 vAuge;\nvec3 augeGlut = vec3(0.0);')
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + AUGEN_FRAG + `
          else diffuseColor.rgb = mix(diffuseColor.rgb, uBoden * (0.35 + 0.65 * dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1))), vAuge.w);` + CROWD_FLASH_FRAG);
      if (lit) sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uBlitz * uBlitz * vCrowdFlash * 0.6 + augeGlut * 0.9;');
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

// ---------- Vereinfachen (Detailstufen der Skelett-Gegner) ----------
// Kanten zusammenziehen, billigste zuerst. Kosten: Abstand zu den Ebenen der ursprünglichen
// Dreiecke (Fehler-Quadriken nach Garland & Heckbert). Es wird immer eine Ecke auf eine
// Nachbarecke gezogen (Halbkanten-Kollaps): Übrig bleiben nur Original-Vertices, Knochen,
// UV und Normalen stimmen also genau. Nähte (gleiche Stelle, andere UV/Normale) und offene
// Ränder werden nur entlang ihrer selbst verkürzt – so verlaufen keine Farben und es reißen
// keine Löcher auf. W: reine Zahlenfelder (siehe crowdWeld), targets: absteigende Dreieckszahlen;
// Ergebnis: je Ziel eine Index-Liste. Als Generator: gibt zwischendurch ab (yield), damit es auch
// in kleinen Häppchen laufen kann; ohne DOM und three.js, darum auch im Hintergrund-Thread.
function* crowdSimplify(W, targets) {
  const PA = W.pos, IA = W.index, NA = W.nor;
  const nv = PA.length / 3, nt = IA.length / 3;
  // Ecken mit gleicher Position zusammenfassen (Nähte, Vorder- und Rückseiten)
  const pid = new Int32Array(nv), seen = new Map(), P = [];
  for (let v = 0; v < nv; v++) {
    const k = Math.round(PA[v * 3] * 1e4) + ',' + Math.round(PA[v * 3 + 1] * 1e4) + ',' + Math.round(PA[v * 3 + 2] * 1e4);
    let id = seen.get(k);
    if (id === undefined) { id = P.length / 3; seen.set(k, id); P.push(PA[v * 3], PA[v * 3 + 1], PA[v * 3 + 2]); }
    pid[v] = id;
  }
  yield;
  const np = P.length / 3, tri = Int32Array.from(IA), alive = new Uint8Array(nt), around = [];
  for (let i = 0; i < np; i++) around.push([]);
  let tris = 0;
  for (let t = 0; t < nt; t++) {
    const a = pid[tri[t * 3]], b = pid[tri[t * 3 + 1]], c = pid[tri[t * 3 + 2]];
    if (a === b || b === c || a === c) continue;
    alive[t] = 1; tris++;
    around[a].push(t); around[b].push(t); around[c].push(t);
  }
  // Kanten zwischen Vertices (nicht Positionen) zählen: 1 = Rand oder Naht
  const ek = (x, y) => (x < y ? x * nv + y : y * nv + x), edges = new Map();
  const addEdge = (x, y, d) => { const k = ek(x, y); edges.set(k, (edges.get(k) || 0) + d); };
  for (let t = 0; t < nt; t++) if (alive[t]) for (let e = 0; e < 3; e++) addEdge(tri[t * 3 + e], tri[t * 3 + (e + 1) % 3], 1);
  // Quadriken: Dreiecksebenen (nach Fläche gewichtet), an Rändern/Nähten zusätzlich senkrechte Ebenen
  const Q = new Float64Array(np * 10);
  const plane = (p, nx, ny, nz, d, w) => {
    const o = p * 10;
    Q[o] += w * nx * nx; Q[o + 1] += w * nx * ny; Q[o + 2] += w * nx * nz; Q[o + 3] += w * nx * d;
    Q[o + 4] += w * ny * ny; Q[o + 5] += w * ny * nz; Q[o + 6] += w * ny * d;
    Q[o + 7] += w * nz * nz; Q[o + 8] += w * nz * d; Q[o + 9] += w * d * d;
  };
  const border = new Uint8Array(np);
  // Helligkeit: Die Farbfelder der Textur verlaufen senkrecht von hell nach dunkel. Wer eine Ecke auf
  // eine mit anderem V zieht, verschiebt die Schattierung – das kostet zusätzlich (kuv · ΔV² · Fläche).
  const UA = W.uv, V0 = new Float32Array(np), AR = new Float64Array(np);
  if (UA) for (let v = nv - 1; v >= 0; v--) V0[pid[v]] = UA[v * 2 + 1];
  // Leuchtteile (Augen) sind klein, aber wichtig: ihre Fehler zählen achtfach
  const GL = W.glow;
  for (let t = 0; t < nt; t++) {
    if (!alive[t]) continue;
    const i0 = pid[tri[t * 3]] * 3, i1 = pid[tri[t * 3 + 1]] * 3, i2 = pid[tri[t * 3 + 2]] * 3;
    const ux = P[i1] - P[i0], uy = P[i1 + 1] - P[i0 + 1], uz = P[i1 + 2] - P[i0 + 2];
    const vx = P[i2] - P[i0], vy = P[i2 + 1] - P[i0 + 1], vz = P[i2 + 2] - P[i0 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) continue;
    nx /= l; ny /= l; nz /= l;
    const d = -(nx * P[i0] + ny * P[i0 + 1] + nz * P[i0 + 2]), wt = GL && GL[tri[t * 3]] > 0 ? 4 : 0.5;
    for (let e = 0; e < 3; e++) { const q = pid[tri[t * 3 + e]]; plane(q, nx, ny, nz, d, l * wt); AR[q] += l / 6; }
    for (let e = 0; e < 3; e++) {
      const va = tri[t * 3 + e], vb = tri[t * 3 + (e + 1) % 3];
      if (edges.get(ek(va, vb)) !== 1) continue;
      const a = pid[va], b = pid[vb];
      border[a] = border[b] = 1;
      const ex = P[b * 3] - P[a * 3], ey = P[b * 3 + 1] - P[a * 3 + 1], ez = P[b * 3 + 2] - P[a * 3 + 2];
      let mx = ey * nz - ez * ny, my = ez * nx - ex * nz, mz = ex * ny - ey * nx;
      const ml = Math.hypot(mx, my, mz);
      if (ml < 1e-12) continue;
      mx /= ml; my /= ml; mz /= ml;
      const md = -(mx * P[a * 3] + my * P[a * 3 + 1] + mz * P[a * 3 + 2]), w = (ex * ex + ey * ey + ez * ez) * 8;
      plane(a, mx, my, mz, md, w); plane(b, mx, my, mz, md, w);
    }
  }
  yield;
  // Kosten, Ecke a auf Ecke b zu ziehen
  const kuv = 0.1;
  const cost = (a, b) => {
    const o = a * 10, p = b * 10, x = P[b * 3], y = P[b * 3 + 1], z = P[b * 3 + 2];
    const q = (k) => Q[o + k] + Q[p + k];
    const dv = V0[a] - V0[b];
    return q(0) * x * x + 2 * q(1) * x * y + 2 * q(2) * x * z + 2 * q(3) * x + q(4) * y * y + 2 * q(5) * y * z + 2 * q(6) * y + q(7) * z * z + 2 * q(8) * z + q(9) +
      kuv * dv * dv * AR[a];
  };
  // Vorrangschlange (Binärheap über parallele Felder)
  let hc = new Float64Array(4096), ha = new Int32Array(4096), hb = new Int32Array(4096), hn = 0;
  const push = (c, a, b) => {
    if (hn === hc.length) {
      const c2 = new Float64Array(hn * 2), a2 = new Int32Array(hn * 2), b2 = new Int32Array(hn * 2);
      c2.set(hc); a2.set(ha); b2.set(hb); hc = c2; ha = a2; hb = b2;
    }
    let i = hn++;
    while (i > 0) {
      const j = (i - 1) >> 1;
      if (hc[j] <= c) break;
      hc[i] = hc[j]; ha[i] = ha[j]; hb[i] = hb[j]; i = j;
    }
    hc[i] = c; ha[i] = a; hb[i] = b;
  };
  let pc = 0, pa = 0, pb = 0;
  const pop = () => {
    pc = hc[0]; pa = ha[0]; pb = hb[0];
    const c = hc[--hn], a = ha[hn], b = hb[hn];
    let i = 0;
    for (;;) {
      let j = i * 2 + 1;
      if (j >= hn) break;
      if (j + 1 < hn && hc[j + 1] < hc[j]) j++;
      if (hc[j] >= c) break;
      hc[i] = hc[j]; ha[i] = ha[j]; hb[i] = hb[j]; i = j;
    }
    hc[i] = c; ha[i] = a; hb[i] = b;
  };
  const dead = new Uint8Array(np), mark = new Int32Array(np).fill(-1), oppMark = new Int32Array(np).fill(-1);
  let stamp = 0;
  const neighbors = (a, out) => {
    out.length = 0; stamp++;
    for (const t of around[a]) {
      if (!alive[t]) continue;
      for (let e = 0; e < 3; e++) { const q = pid[tri[t * 3 + e]]; if (q !== a && mark[q] !== stamp) { mark[q] = stamp; out.push(q); } }
    }
    return out;
  };
  const nb = [], nb2 = [];
  for (let a = 0; a < np; a++) for (const b of neighbors(a, nb)) push(cost(a, b), a, b);
  yield;
  // Zuordnung der Vertices an Stelle a zu Vertices an Stelle b (über gemeinsame Dreiecke)
  const mapFrom = [], mapTo = [];
  const mapGet = (v) => { for (let i = 0; i < mapFrom.length; i++) if (mapFrom[i] === v) return mapTo[i]; return -1; };
  const tryCollapse = (a, b) => {
    mapFrom.length = 0; mapTo.length = 0;
    const ta = around[a];
    let shared = 0;
    for (const t of ta) {
      if (!alive[t]) continue;
      let va = -1, vb = -1;
      for (let e = 0; e < 3; e++) { const v = tri[t * 3 + e], q = pid[v]; if (q === a) va = v; else if (q === b) vb = v; }
      if (vb < 0) continue;
      shared++;
      const m = mapGet(va);
      if (m < 0) { mapFrom.push(va); mapTo.push(vb); } else if (m !== vb) return false;
    }
    if (!shared) return false;
    for (const t of ta) {
      if (!alive[t]) continue;
      for (let e = 0; e < 3; e++) { const v = tri[t * 3 + e]; if (pid[v] === a && mapGet(v) < 0) return false; }
    }
    // Rand-/Nahtecken nur entlang des Randes bzw. der Naht
    if (border[a]) for (let i = 0; i < mapFrom.length; i++) if (edges.get(ek(mapFrom[i], mapTo[i])) !== 1) return false;
    // keine neuen Verbindungen über Kreuz (sonst entstehen Flossen)
    neighbors(a, nb); const sa = stamp;
    let common = 0;
    for (const t of around[b]) {
      if (!alive[t]) continue;
      for (let e = 0; e < 3; e++) { const q = pid[tri[t * 3 + e]]; if (q !== a && q !== b && mark[q] === sa) { mark[q] = -2; common++; } }
    }
    let opp = 0;
    for (const t of ta) {
      if (!alive[t]) continue;
      let hasB = false, o = -1;
      for (let e = 0; e < 3; e++) { const q = pid[tri[t * 3 + e]]; if (q === b) hasB = true; else if (q !== a) o = q; }
      if (hasB && o >= 0 && oppMark[o] !== sa) { oppMark[o] = sa; opp++; }
    }
    if (common > opp) return false;
    // nichts umklappen lassen, nichts entarten lassen
    const bx = P[b * 3], by = P[b * 3 + 1], bz = P[b * 3 + 2];
    for (const t of ta) {
      if (!alive[t]) continue;
      let hasB = false;
      for (let e = 0; e < 3; e++) if (pid[tri[t * 3 + e]] === b) hasB = true;
      if (hasB) continue;
      const q0 = pid[tri[t * 3]] * 3, q1 = pid[tri[t * 3 + 1]] * 3, q2 = pid[tri[t * 3 + 2]] * 3;
      const X = (q, k) => (q === a * 3 ? (k === 0 ? bx : k === 1 ? by : bz) : P[q + k]);
      const n0 = [(P[q1 + 1] - P[q0 + 1]) * (P[q2 + 2] - P[q0 + 2]) - (P[q1 + 2] - P[q0 + 2]) * (P[q2 + 1] - P[q0 + 1]),
        (P[q1 + 2] - P[q0 + 2]) * (P[q2] - P[q0]) - (P[q1] - P[q0]) * (P[q2 + 2] - P[q0 + 2]),
        (P[q1] - P[q0]) * (P[q2 + 1] - P[q0 + 1]) - (P[q1 + 1] - P[q0 + 1]) * (P[q2] - P[q0])];
      const ux = X(q1, 0) - X(q0, 0), uy = X(q1, 1) - X(q0, 1), uz = X(q1, 2) - X(q0, 2);
      const vx = X(q2, 0) - X(q0, 0), vy = X(q2, 1) - X(q0, 1), vz = X(q2, 2) - X(q0, 2);
      const n1x = uy * vz - uz * vy, n1y = uz * vx - ux * vz, n1z = ux * vy - uy * vx;
      const l0 = Math.hypot(n0[0], n0[1], n0[2]), l1 = Math.hypot(n1x, n1y, n1z);
      if (l1 < 1e-10 || n0[0] * n1x + n0[1] * n1y + n0[2] * n1z < 0.3 * l0 * l1) return false;
      // Die neue Fläche muss zu den Normalen ihrer (neuen) Ecken passen, sonst wäre sie von hinten
      // beleuchtet bzw. weggeschnitten (passiert, wenn dünne Teile von beiden Seiten zuklappen)
      let mx = 0, my = 0, mz = 0;
      for (let e = 0; e < 3; e++) {
        let v = tri[t * 3 + e];
        if (pid[v] === a) v = mapGet(v);
        mx += NA[v * 3]; my += NA[v * 3 + 1]; mz += NA[v * 3 + 2];
      }
      if (n1x * mx + n1y * my + n1z * mz < 0.2 * l1 * Math.hypot(mx, my, mz)) return false;
    }
    // ausführen
    for (const t of ta) {
      if (!alive[t]) continue;
      let hasB = false;
      for (let e = 0; e < 3; e++) if (pid[tri[t * 3 + e]] === b) hasB = true;
      for (let e = 0; e < 3; e++) addEdge(tri[t * 3 + e], tri[t * 3 + (e + 1) % 3], -1);
      if (hasB) { alive[t] = 0; tris--; continue; }
      for (let e = 0; e < 3; e++) { const v = tri[t * 3 + e]; if (pid[v] === a) tri[t * 3 + e] = mapGet(v); }
      for (let e = 0; e < 3; e++) addEdge(tri[t * 3 + e], tri[t * 3 + (e + 1) % 3], 1);
      around[b].push(t);
    }
    dead[a] = 1; around[a] = [];
    for (let k = 0; k < 10; k++) Q[b * 10 + k] += Q[a * 10 + k];
    AR[b] += AR[a];
    if (border[a]) border[b] = 1;
    // Nachbarschaft von b neu bewerten
    neighbors(b, nb2);
    for (const q of nb2) { push(cost(b, q), b, q); push(cost(q, b), q, b); }
    return true;
  };
  const snap = () => {
    const out = [];
    for (let t = 0; t < nt; t++) if (alive[t]) out.push(tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]);
    return nv < 65536 ? new Uint16Array(out) : new Uint32Array(out);
  };
  const res = [];
  let step = 0;
  for (const maxTris of targets) {
    while (tris > maxTris && hn > 0) {
      if (++step % 96 === 0) yield;
      pop();
      const a = pa, b = pb;
      if (dead[a] || dead[b]) continue;
      const c = cost(a, b);
      if (c > pc * 1.0001 + 1e-12) { push(c, a, b); continue; } // veraltet: neu einreihen
      tryCollapse(a, b);
    }
    res.push(snap());
  }
  return res;
}
// Vorstufe fürs Vereinfachen: Die KayKit-Figuren haben fast überall harte Kanten und UV-Inseln
// (zwei Drittel der Ecken liegen auf einer Naht) – so ließe sich kaum etwas zusammenziehen.
// Ihre Textur ist ein Farbatlas aus 8 × 4 Feldern mit senkrechtem Verlauf (Licht oben, Schatten
// unten). Ecken an derselben Stelle werden verschmolzen, wenn sie im selben Farbfeld liegen
// (Normalen gemittelt = weich schattiert); Nähte bleiben nur an echten Farbgrenzen.
// A und Ergebnis: { pos, nor, uv, ji (Knochen), jw (Gewichte), glow, cn (Umriss-Normalen), index }
function crowdWeld(A) {
  const PA = A.pos, NA = A.nor, UA = A.uv, JA = A.ji, WA = A.jw, GA = A.glow, CN = A.cn, IA = A.index;
  const nv = PA.length / 3, nt = IA.length / 3;
  // Farbfeld je Vertex: Feld in der Mitte seines (ersten) Dreiecks – Ecken liegen oft auf Feldgrenzen
  const col = new Int32Array(nv).fill(-1);
  for (let t = 0; t < nt; t++) {
    const a = IA[t * 3], b = IA[t * 3 + 1], c = IA[t * 3 + 2];
    const u = (UA[a * 2] + UA[b * 2] + UA[c * 2]) / 3, v = (UA[a * 2 + 1] + UA[b * 2 + 1] + UA[c * 2 + 1]) / 3;
    const k = Math.floor((u - Math.floor(u)) * 8) + Math.floor((v - Math.floor(v)) * 4) * 8;
    if (col[a] < 0) col[a] = k;
    if (col[b] < 0) col[b] = k;
    if (col[c] < 0) col[c] = k;
  }
  // Rückseiten (Umhang, Hutkrempe) zeigen in die Gegenrichtung: nicht mit der Vorderseite verschmelzen
  const side = new Uint8Array(nv), firstN = new Map();
  for (let v = 0; v < nv; v++) {
    const k = Math.round(PA[v * 3] * 1e4) + ',' + Math.round(PA[v * 3 + 1] * 1e4) + ',' + Math.round(PA[v * 3 + 2] * 1e4);
    const f = firstN.get(k);
    if (f === undefined) firstN.set(k, v);
    else side[v] = NA[v * 3] * NA[f * 3] + NA[v * 3 + 1] * NA[f * 3 + 1] + NA[v * 3 + 2] * NA[f * 3 + 2] < -0.2 ? 1 : 0;
  }
  const keyOf = new Map(), remap = new Int32Array(nv), first = [];
  for (let v = 0; v < nv; v++) {
    const k = Math.round(PA[v * 3] * 1e4) + ',' + Math.round(PA[v * 3 + 1] * 1e4) + ',' + Math.round(PA[v * 3 + 2] * 1e4) +
      '|' + col[v] + '|' + JA[v * 4] + ',' + JA[v * 4 + 1] + '|' + (GA[v] > 0 ? 1 : 0) + side[v];
    let j = keyOf.get(k);
    if (j === undefined) { j = first.length; keyOf.set(k, j); first.push(v); }
    remap[v] = j;
  }
  const m = first.length, pos = new Float32Array(m * 3), nor = new Float32Array(m * 3), uv = new Float32Array(m * 2);
  const ji = new Uint8Array(m * 4), jw = new Float32Array(m * 4), glow = new Float32Array(m), cn = new Float32Array(m * 3);
  for (let j = 0; j < m; j++) {
    const v = first[j];
    pos.set(PA.subarray(v * 3, v * 3 + 3), j * 3); uv.set(UA.subarray(v * 2, v * 2 + 2), j * 2); cn.set(CN.subarray(v * 3, v * 3 + 3), j * 3);
    ji.set(JA.subarray(v * 4, v * 4 + 4), j * 4); jw.set(WA.subarray(v * 4, v * 4 + 4), j * 4); glow[j] = GA[v];
  }
  // gemittelte Normalen (die Umriss-Normalen cn bleiben die weichen des Originals)
  for (let v = 0; v < nv; v++) { const j = remap[v] * 3; nor[j] += NA[v * 3]; nor[j + 1] += NA[v * 3 + 1]; nor[j + 2] += NA[v * 3 + 2]; }
  for (let j = 0; j < m; j++) { const l = Math.hypot(nor[j * 3], nor[j * 3 + 1], nor[j * 3 + 2]) || 1; nor[j * 3] /= l; nor[j * 3 + 1] /= l; nor[j * 3 + 2] /= l; }
  const idx = [];
  for (let t = 0; t < nt; t++) {
    const a = remap[IA[t * 3]], b = remap[IA[t * 3 + 1]], c = remap[IA[t * 3 + 2]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  return { pos, nor, uv, ji, jw, glow, cn, index: m < 65536 ? new Uint16Array(idx) : new Uint32Array(idx) };
}
// Beides nacheinander; als Generator (yield = Pause). Ergebnis: { W, idx: [nah, fern …] }
function* crowdLodJob(A, targets) {
  const W = crowdWeld(A);
  yield;
  const idx = yield* crowdSimplify(W, targets);
  return { W, idx };
}
// Geometrien der Detailstufen: gemeinsame Vertex-Daten (einmal auf der GPU), je Stufe ein Index
function crowdLodGeos(W, idx) {
  const A = {
    position: new THREE.BufferAttribute(W.pos, 3), normal: new THREE.BufferAttribute(W.nor, 3), uv: new THREE.BufferAttribute(W.uv, 2),
    crowdIdx: new THREE.BufferAttribute(W.ji, 4), crowdW: new THREE.BufferAttribute(W.jw, 4), crowdGlow: new THREE.BufferAttribute(W.glow, 1),
    crowdN: new THREE.BufferAttribute(W.cn, 3),
  };
  return idx.map((ix) => {
    const g = new THREE.BufferGeometry();
    for (const k in A) g.setAttribute(k, A[k]);
    g.setIndex(new THREE.BufferAttribute(ix, 1));
    if (!A.aArt && Surf.on) A.aArt = Surf.tagPalette(g, 'skel').attributes.aArt; // Oberfläche je Ecke, auch von allen geteilt
    return g;
  });
}
// Detailstufen einer gebackenen Figur berechnen; done([nah, fern …]) bekommt Geometrien.
// Bevorzugt in einem Hintergrund-Thread (kein Ruckeln, auch mitten im Spiel), sonst in Häppchen.
Crowd.lods = function (T, targets, done) {
  const g = T.geo, at = g.attributes;
  const A = {
    pos: at.position.array, nor: at.normal.array, uv: at.uv.array, ji: at.crowdIdx.array, jw: at.crowdW.array,
    glow: at.crowdGlow.array, cn: at.crowdN.array, index: g.index.array,
  };
  const job = { A, targets, finish: (r) => done(crowdLodGeos(r.W, r.idx)) };
  const w = this.worker();
  if (w) {
    const id = ++this.wid;
    this.wjobs.set(id, job);
    try { w.postMessage({ id, A, targets }); return; } catch (_) { this.wjobs.delete(id); }
  }
  this.later(crowdLodJob(A, targets), job.finish);
};
Crowd.vatTex = function (data, w, h) {
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAIntegerFormat, THREE.UnsignedShortType);
  tex.internalFormat = 'RGBA16UI'; tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.needsUpdate = true;
  return tex;
};
Crowd.vatLeer = function () { return { tex: this.vatTex(new Uint16Array(4), 1, 1), lo: new THREE.Vector3(), gr: new THREE.Vector3(1, 1, 1) }; };
// Vertex-Animation der fernen Fassung (als Generator, in Häppchen): nur die Ecken, die ihr Index braucht, 15 Bilder je
// Sekunde, nur die genannten Clips. Ergebnis: { geo, tex, lo, gr }; clip.fern nennt die Zeilen eines Clips.
Crowd.vat = function* (T, far, namen) {
  const I = far.index, neu = new Map(), idx = new Uint16Array(I.count), alt = [];
  for (let i = 0; i < I.count; i++) { const v = I.getX(i); let k = neu.get(v); if (k === undefined) { k = alt.length; neu.set(v, k); alt.push(v); } idx[i] = k; }
  const n = alt.length, at = far.attributes, geo = new THREE.BufferGeometry();
  for (const k of ['position', 'normal', 'uv', 'crowdGlow', 'aArt']) {
    if (!at[k]) continue;
    const s = at[k].itemSize, o = new Float32Array(n * s);
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) o[i * s + c] = at[k].array[alt[i] * s + c];
    geo.setAttribute(k, new THREE.BufferAttribute(o, s));
  }
  geo.setAttribute('crowdV', new THREE.BufferAttribute(Float32Array.from(alt, (_, i) => i), 1));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  const zeilen = [];
  for (const c of namen) {
    const L = T.clips[c];
    if (!L) continue;
    const m = Math.max(2, Math.round((L.n - 1) / 2) + 1);
    L.fern = { row: zeilen.length, n: m, dur: L.dur };
    for (let i = 0; i < m; i++) zeilen.push(L.row + Math.round((i / (m - 1)) * (L.n - 1)));
  }
  const D = T.pose, Wd = T.tex.image.width * 4, P = at.position.array, N = at.normal.array, J = at.crowdIdx.array, G = at.crowdW.array;
  const O = new Float32Array(n * zeilen.length * 3), Q = new Uint16Array(n * zeilen.length), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let z = 0, o = 0; z < zeilen.length; z++) {
    const row = zeilen[z] * Wd;
    for (let i = 0; i < n; i++, o++) {
      const v = alt[i];
      let X = 0, Y = 0, Z = 0, U = 0, V = 0, W2 = 0;
      for (let c = 0; c < 4; c++) {
        const w = G[v * 4 + c];
        if (w <= 0) continue;
        const j = J[v * 4 + c], d = row + j * 8, R = T.ruhe[j], a = D[d], b = D[d + 1], e = D[d + 2], f = D[d + 3];
        const px = P[v * 3] - R.x, py = P[v * 3 + 1] - R.y, pz = P[v * 3 + 2] - R.z, nx = N[v * 3], ny = N[v * 3 + 1], nz = N[v * 3 + 2];
        let tx = b * pz - e * py + f * px, ty = e * px - a * pz + f * py, tz = a * py - b * px + f * pz;
        X += (px + 2 * (b * tz - e * ty) + D[d + 4]) * w; Y += (py + 2 * (e * tx - a * tz) + D[d + 5]) * w; Z += (pz + 2 * (a * ty - b * tx) + D[d + 6]) * w;
        tx = b * nz - e * ny + f * nx; ty = e * nx - a * nz + f * ny; tz = a * ny - b * nx + f * nz;
        U += (nx + 2 * (b * tz - e * ty)) * w; V += (ny + 2 * (e * tx - a * tz)) * w; W2 += (nz + 2 * (a * ty - b * tx)) * w;
      }
      O[o * 3] = X; O[o * 3 + 1] = Y; O[o * 3 + 2] = Z;
      if (X < lo[0]) lo[0] = X; if (Y < lo[1]) lo[1] = Y; if (Z < lo[2]) lo[2] = Z;
      if (X > hi[0]) hi[0] = X; if (Y > hi[1]) hi[1] = Y; if (Z > hi[2]) hi[2] = Z;
      const l = Math.abs(U) + Math.abs(V) + Math.abs(W2) || 1;
      let x = U / l, y = V / l;
      if (W2 < 0) { const h = x; x = (1 - Math.abs(y)) * (h < 0 ? -1 : 1); y = (1 - Math.abs(h)) * (y < 0 ? -1 : 1); }
      Q[o] = Math.round((x + 1) * 127.5) | (Math.round((y + 1) * 127.5) << 8);
    }
    if (z % 12 === 11) yield;
  }
  const gr = [hi[0] - lo[0] || 1, hi[1] - lo[1] || 1, hi[2] - lo[2] || 1], data = new Uint16Array(n * zeilen.length * 4);
  for (let i = 0; i < Q.length; i++) {
    for (let c = 0; c < 3; c++) data[i * 4 + c] = Math.round(((O[i * 3 + c] - lo[c]) / gr[c]) * 65535);
    data[i * 4 + 3] = Q[i];
  }
  return { geo, tex: this.vatTex(data, n, zeilen.length), lo: new THREE.Vector3(...lo), gr: new THREE.Vector3(...gr) };
};
Crowd.wid = 0;
Crowd.wjobs = new Map();
Crowd._w = undefined;
// Hintergrund-Thread aus dem Quelltext der Rechenfunktionen (keine eigene Datei nötig)
Crowd.worker = function () {
  if (this._w !== undefined) return this._w;
  this._w = null;
  if (typeof Worker === 'undefined' || typeof Blob === 'undefined') return null;
  const src = "'use strict';\n" + crowdWeld.toString() + '\n' + crowdSimplify.toString() + '\n' + crowdLodJob.toString() + `
    onmessage = function (ev) {
      const d = ev.data;
      try {
        const it = crowdLodJob(d.A, d.targets);
        let r;
        do r = it.next(); while (!r.done);
        const W = r.value.W, idx = r.value.idx;
        W.index = null;
        postMessage({ id: d.id, W, idx }, [W.pos.buffer, W.nor.buffer, W.uv.buffer, W.ji.buffer, W.jw.buffer, W.glow.buffer, W.cn.buffer].concat(idx.map((i) => i.buffer)));
      } catch (err) { postMessage({ id: d.id, err: String((err && err.message) || err) }); }
    };`;
  const urls = [() => URL.createObjectURL(new Blob([src], { type: 'text/javascript' })), () => 'data:text/javascript;charset=utf-8,' + encodeURIComponent(src)];
  for (const url of urls) {
    try {
      const w = new Worker(url());
      w.onmessage = (ev) => this.workerDone(ev.data);
      w.onerror = (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); this.workerFail(); };
      this._w = w;
      break;
    } catch (_) { /* nächster Weg */ }
  }
  return this._w;
};
Crowd.workerDone = function (d) {
  const job = this.wjobs.get(d.id);
  if (!job) return;
  this.wjobs.delete(d.id);
  if (d.err) this.later(crowdLodJob(job.A, job.targets), job.finish);
  else try { job.finish(d); } catch (err) { console.warn('Detailstufe nicht übernommen:', err && err.message); }
  // nichts mehr zu tun: Thread beenden (bei Bedarf neu anlegen)
  if (!this.wjobs.size && this._w) { this._w.terminate(); this._w = undefined; }
};
// Thread geht nicht (z. B. verboten): offene Aufträge in Häppchen rechnen, nicht noch einmal versuchen
Crowd.workerFail = function () {
  if (this._w) this._w.terminate();
  this._w = null;
  const jobs = [...this.wjobs.values()];
  this.wjobs.clear();
  for (const j of jobs) this.later(crowdLodJob(j.A, j.targets), j.finish);
};

// ---------- Instancer mit Animationsdaten ----------
// Dieselbe Schnittstelle wie Instancer (begin/add/end), dazu pose() bzw. anim() für die
// zuletzt hinzugefügte Instanz. Umriss und Schatten teilen sich alle Instanzdaten.
// Nur den beschriebenen Anfang eines Instanz-Attributs hochladen
function crowdUpload(attr, n, size) {
  attr.updateRange.offset = 0; attr.updateRange.count = n * size; attr.needsUpdate = true;
}
// Neue Hülle: im nächsten Bild einmal mit Anzahl 0 durch den Renderer schicken (gezeichnet wird
// nichts), damit ihre Puffer schon dann auf der GPU liegen (Menü, Ladebildschirm) und nicht erst beim
// ersten Auftritt des Typs mitten in der Runde
function crowdFresh(o) { o.visible = true; o.onAfterRender = crowdFreshDone; }
function crowdFreshDone() {
  this.onAfterRender = THREE.Object3D.prototype.onAfterRender;
  if (this.count === 0) this.visible = false;
}

class CrowdMesh {
  constructor(geo, material, cap, opts = {}) {
    this.skin = !!opts.skin;
    this.cap = cap; this.n = 0;
    this.m = -1; // Instanzen mit Umriss (die ersten m); -1 = alle
    this.tri = 0;
    this.want = 0; // vorgemerkte Instanzen (Enemies.render)
    this.use = false; // ferne Stufe: lohnt sich ihr eigener Draw-Call gerade? (Enemies.render)
    this.mat = new Float32Array(cap * 16);
    this.col = new Float32Array(cap * 3).fill(1);
    // eigene Instanz-Daten (Animation bzw. Pose); die Vertex-Daten werden nur geteilt
    this.inst = {};
    if (this.skin) {
      this.a = new Float32Array(cap * 4); this.b = new Float32Array(cap * 2);
      this.inst.crowdA = new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage);
      this.inst.crowdB = new THREE.InstancedBufferAttribute(this.b, 2).setUsage(THREE.DynamicDrawUsage);
    } else {
      this.p = new Float32Array(cap * 4);
      this.inst.rigPose = new THREE.InstancedBufferAttribute(this.p, 4).setUsage(THREE.DynamicDrawUsage);
    }
    this.attrs = Object.values(this.inst);
    // Umriss: Stärke je Instanz (0 = keiner, z. B. weiter weg)
    const outline = !!opts.outline && GFX.outline;
    this.o = outline ? new Float32Array(cap).fill(1) : null;
    this.oAttr = outline ? new THREE.InstancedBufferAttribute(this.o, 1).setUsage(THREE.DynamicDrawUsage) : null;
    this.mesh = new THREE.InstancedMesh(this.wrap(geo, false), material, cap);
    this.mesh.instanceMatrix = new THREE.InstancedBufferAttribute(this.mat, 16).setUsage(THREE.DynamicDrawUsage);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    crowdFresh(this.mesh);
    this.mesh.castShadow = !!opts.shadow && GFX.shadows;
    if (this.mesh.castShadow) this.mesh.customDepthMaterial = opts.depth;
    this.outline = null;
    if (outline) {
      this.outline = new THREE.InstancedMesh(this.wrap(geo, true), opts.outline, cap);
      this.outline.instanceMatrix = this.mesh.instanceMatrix;
      this.outline.frustumCulled = false;
      this.outline.count = 0; crowdFresh(this.outline);
      W.scene.add(this.outline);
    }
    W.scene.add(this.mesh);
    Instancer.all.push(this);
  }
  // Geometrie dieses Instancers: Vertex-Daten und Index der Vorlage (einmal auf der GPU, auch wenn
  // mehrere Instancer sie nutzen) plus die eigenen Instanz-Daten
  wrap(src, outline) {
    this.tri = (src.index ? src.index.count : src.attributes.position.count) / 3; // Dreiecke je Instanz
    const g = new THREE.BufferGeometry();
    for (const k in src.attributes) g.setAttribute(k, src.attributes[k]);
    for (const k in this.inst) g.setAttribute(k, this.inst[k]);
    if (outline) g.setAttribute('crowdOut', this.oAttr);
    g.setIndex(src.index);
    if (!src.boundingSphere) src.computeBoundingSphere();
    g.boundingSphere = src.boundingSphere;
    return g;
  }
  // andere Vorlage (z. B. vereinfachte Fassung), Instanz-Daten bleiben. Die alten Hüllen geben ihre
  // GPU-Puffer frei (die alte Vorlage wird nicht mehr gezeichnet); die eigenen Instanz-Daten lädt
  // der Renderer mit den neuen Hüllen wieder hoch.
  setGeometry(src) {
    const g0 = this.mesh.geometry, g1 = this.outline && this.outline.geometry;
    this.mesh.geometry = this.wrap(src, false);
    crowdFresh(this.mesh);
    if (this.outline) { this.outline.geometry = this.wrap(src, true); crowdFresh(this.outline); }
    g0.dispose();
    if (g1) g1.dispose();
  }
  begin() { this.n = 0; this.m = -1; }
  // Alles bis hierher bekommt einen Umriss, was danach kommt nicht
  cut() { this.m = this.n; }
  // wie Instancer.add; Pose/Animation danach mit pose()/anim() setzen (sonst Ruhe)
  add(x, y, z, rx, ry, rz, sx, sy, sz, r, g, b) {
    if (this.n >= this.cap) return false;
    const i = this.n++;
    crowdMatrix(this.mat, i * 16, x, y, z, rx, ry, rz, sx, sy, sz);
    const c = this.col, k = i * 3;
    if (r !== undefined) { c[k] = r; c[k + 1] = g; c[k + 2] = b; } else { c[k] = c[k + 1] = c[k + 2] = 1; }
    if (this.skin) { const a = this.a, o = i * 4; a[o] = a[o + 1] = a[o + 2] = a[o + 3] = 0; this.b[i * 2] = this.b[i * 2 + 1] = 0; }
    else { const p = this.p, o = i * 4; p[o] = p[o + 1] = p[o + 2] = p[o + 3] = 0; }
    if (this.o) this.o[i] = 1;
    return true;
  }
  pose(phase, move, act, flash) {
    const o = (this.n - 1) * 4, p = this.p;
    p[o] = phase; p[o + 1] = move; p[o + 2] = act; p[o + 3] = flash;
  }
  // Bilder dreier Clips (Crowd.frame): B mit Gewicht wb über A, C mit Gewicht wc über beiden; Blitz
  anim(a, b, wb, c, wc, flash) {
    const i = this.n - 1, A = this.a, B = this.b, o = i * 4;
    A[o] = a; A[o + 1] = b; A[o + 2] = c; A[o + 3] = flash;
    B[i * 2] = wb; B[i * 2 + 1] = wc;
  }
  // Umriss der zuletzt hinzugefügten Instanz: 1 = voll, 0 = keiner
  fade(k) { if (this.o) this.o[this.n - 1] = k; }
  // Eine Instanz tief unter dem Boden zeigen, bis zum nächsten begin()/end(): So entsteht auch das
  // Schatten-Programm schon im ersten Bild hinter dem Ladebildschirm (renderer.compile übersetzt
  // nur die Hauptmaterialien, nicht customDepthMaterial).
  prime() {
    crowdMatrix(this.mat, 0, 0, -1000, 0, 0, 0, 0, 1, 1, 1);
    this.mesh.count = 1; this.mesh.visible = true;
    crowdUpload(this.mesh.instanceMatrix, 1, 16);
  }
  end() {
    const n = this.n, m = this.m < 0 ? n : this.m;
    this.mesh.count = n; this.mesh.visible = n > 0 || this.mesh.onAfterRender === crowdFreshDone;
    if (this.outline) { this.outline.count = m; this.outline.visible = m > 0 || this.outline.onAfterRender === crowdFreshDone; }
    if (n === 0) return; // count 0 hieße beim Hochladen „alles“
    crowdUpload(this.mesh.instanceMatrix, n, 16);
    crowdUpload(this.mesh.instanceColor, n, 3);
    for (const at of this.attrs) crowdUpload(at, n, at.itemSize);
    if (this.oAttr) crowdUpload(this.oAttr, n, 1);
  }
  // aus der Szene nehmen (z. B. wenn ein Typ auf gebackene Skelette umsteigt) und die GPU-Puffer
  // freigeben: Hüllen (damit auch die Puffer ihrer Vorlage) und Instanz-Daten. Zeichnet später
  // jemand dieselbe Vorlage, lädt der Renderer sie neu hoch.
  dispose() {
    W.scene.remove(this.mesh);
    this.mesh.geometry.dispose(); this.mesh.dispose();
    if (this.outline) { W.scene.remove(this.outline); this.outline.geometry.dispose(); this.outline.dispose(); }
    const i = Instancer.all.indexOf(this);
    if (i >= 0) Instancer.all.splice(i, 1);
  }
}

// Rechenarbeit in kleinen Häppchen, wenn der Browser Luft hat (Ladebildschirm, Menü).
// gen: Generator (gibt mit yield ab), done(Ergebnis) danach.
Crowd.jobs = [];
Crowd.later = function (gen, done) {
  this.jobs.push({ gen, done });
  if (this.jobs.length > 1) return;
  const idle = typeof requestIdleCallback === 'function';
  const run = (dl) => {
    const t0 = performance.now();
    const budget = dl && !dl.didTimeout ? Math.min(10, Math.max(3, dl.timeRemaining())) : 4;
    while (this.jobs.length && performance.now() - t0 < budget) {
      const j = this.jobs[0];
      let r;
      try { r = j.gen.next(); } catch (err) { console.warn('Detailstufe nicht berechnet:', err && err.message); this.jobs.shift(); continue; }
      if (!r.done) continue;
      this.jobs.shift();
      try { j.done(r.value); } catch (err) { console.warn('Detailstufe nicht übernommen:', err && err.message); }
    }
    if (this.jobs.length) next();
  };
  const next = () => (idle ? requestIdleCallback(run, { timeout: 120 }) : setTimeout(run, 0));
  next();
};

// Bildzeilen eines Clips zur Zeit t (loop: wiederholen, sonst am Ende stehen bleiben).
// Ergebnis: Zeile des Bilds + Anteil des nächsten (das steht immer eine Zeile tiefer).
Crowd.frame = function (clip, t, loop) {
  const n1 = clip.n - 1;
  let u = t / clip.dur;
  if (loop) u -= Math.floor(u); else u = u < 0 ? 0 : u > 1 ? 1 : u;
  const f = u * n1;
  let i = Math.floor(f);
  if (i >= n1) i = n1 - 1;
  return clip.row + i + Math.min(f - i, 0.9999);
};

// Punkt p (Modellraum, Ruhepose, z. B. Stabspitze) an der rechten Hand, gemischt wie im Shader (siehe CrowdMesh.anim).
// Schreibt in Crowd.hp (keine Allokation).
Crowd.hp = new Float32Array(3);
Crowd.handPoint = function (T, a, b, wb, c, wc, p) {
  const H = T.hand, out = this.hp;
  for (let s = 0; s < 3; s++) {
    const w = s === 0 ? 1 : s === 1 ? wb : wc;
    if (w < 0.002) continue;
    const bild = s === 0 ? a : s === 1 ? b : c, r = Math.floor(bild), f = bild - r, g = 1 - f;
    for (let k = 0; k < 3; k++) {
      const q = r * 12 + k * 4, n = q + 12;
      const v = (H[q] * g + H[n] * f) * p[0] + (H[q + 1] * g + H[n + 1] * f) * p[1] + (H[q + 2] * g + H[n + 2] * f) * p[2] + H[q + 3] * g + H[n + 3] * f;
      out[k] = s === 0 ? v : out[k] + (v - out[k]) * w;
    }
  }
  return out;
};
