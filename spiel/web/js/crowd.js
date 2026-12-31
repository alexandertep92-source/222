'use strict';
// Arschhero – Gegner in Massen flüssig animieren, ohne für jeden Gegner ein eigenes Modell.
//
// 1) Skelett-Gegner (geknetet wie alle Figuren, js/formen.js; Bewegungen von KayKit, CC0): Beim Start werden die
//    Animationen einmal abgespielt und die Knochen (Drehung und Lage) Bild für Bild (30 pro Sekunde) in eine Textur
//    geschrieben („backen“) – eine je Körperbau, nur mit den Bewegungen, die das Volk der Karte braucht (gegner.js: ENEMY_LOOK).
//    Je Skeletttyp gibt es ein InstancedMesh; jede
//    Instanz trägt nur ihre Bildnummern. Der Vertex-Shader holt die Knochen per texelFetch, mischt zwischen zwei gebackenen
//    Bildern und – bei Übergängen – zwischen zwei Clips. Ein Draw-Call pro Typ, egal wie viele laufen.
//    Ferne Skelette (Animation-LOD) brauchen keine Knochen mehr: Ihre Ecken stehen fertig in
//    einer eigenen Textur (Vertex Animation Texture, Crowd.vat).
// 2) Formen-Gegner (models.js): Jeder Vertex kennt sein Körperteil (Bein, Arm, Flügel, Ohr …)
//    samt Drehpunkt; der Vertex-Shader bewegt die Teile nach Schrittphase und Tempo der Instanz.
//
// Beides braucht WebGL2 nicht zwingend: Teile-Animation läuft überall, die Skelette nur mit
// WebGL2 (texelFetch) und geladenen Bewegungen – sonst bleiben die einfachen Formen-Modelle.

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

// ---------- GLSL: gebackene Skelett-Animation ----------
// Je Bild und Knochen zwei Texel: Drehung (Quaternion) und Lage des Gelenks. Gemischt wird beides getrennt und
// erst danach angewendet: Gelenke bleiben beim Überblenden zusammen, und Arme und Beine behalten ihre Länge (das
// Mischen ganzer Matrizen, wie früher, ließ sie dabei schrumpfen).
const CROWD_KNOCHEN = 23; // so viele hat das Skelett (FORMEN_DATEN.knochen)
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
    } else if (k < 7.5) {   // Deckel und Oberkiefer klappen nach oben auf (Versatz 0.1: ganz weit), Unterkiefer (ab 0.25) nach unten
      a = fract(rest) > 0.25 ? act * 0.5 : -act * (0.75 + fract(rest) * 8.0);
    } else if (k < 8.5) {   // Schleppe/Schweif: wellt sich nach unten bzw. hinten stärker
      float d = clamp((piv.y - p.y) * 1.2 + (piv.z - p.z) * 1.5, 0.0, 1.5) * g;
      p.x += sin(ph * 1.7 + p.y * 3.0 + p.z * 2.0) * 0.1 * d;
      p.z += cos(ph * 1.3 + p.y * 2.5) * 0.07 * d;
      return;
    } else if (k < 9.5) {   // Kopf: nickt im Schritt, Aktion = vorschnellen
      a = sin(ph * 2.0) * 0.07 * mv + act * 0.3;
    } else if (k > 10.5) {  // Zunge und Arme der Mimik: stecken in der Truhe, bis sie losläuft; Arme (Versatz ab 0.25) greifen nach vorn
      p = piv + (p - piv) * max(smoothstep(0.05, 0.4, mv), 0.001);
      if (fract(rest) > 0.25) a = (sin(ph) - 0.85) * 0.28 * mv; else { a = sin(ph - l * 3.0) * 0.4 * mv; ax = 1; }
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
  anim: {},             // gebackene Bewegungen je Körperbau (alle Skelett-Gegner mit ihm teilen sie) { tex, clips, ruhe, pose, hand }
  types: {},            // Gegnertyp -> fertiger Typ { geo, fern, height, tip } und die Bewegungen
  volk: [],             // wer gerade aufgestellt wird (Enemies.besetzen): Ihre Bewegungen werden zusammen gebacken
  init() { this.ok = !!(W.renderer && W.renderer.capabilities.isWebGL2 && typeof Assets !== 'undefined'); },

  // ---------- Animationen backen ----------
  // Spielt die Bewegungen einmal ab und schreibt je Bild und Knochen zwei Texel: Drehung (gegen die Ruhepose) und Lage des
  // Gelenks. namen: welche. clips: Name -> { erste Zeile, Bilder, Dauer, Schrittlänge }.
  backen(bau, namen) {
    const bewegungen = Formen.bewegungen('anim_skel', bau, namen.flatMap((n) => { const S = CROWD_LAYERED[n]; return S ? [S.base, S.layer] : [n]; })), spieler = (clip) => {
      const f = Formen.skelett(bau), mixer = new THREE.AnimationMixer(f.root), a = mixer.clipAction(clip);
      a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play();
      f.bei = (u) => mixer.setTime(u * clip.duration * 0.99999);
      return f;
    };
    const R = Formen.skelett(bau), J = R.liste.length, nr = (n) => R.liste.indexOf(R.bones[n]), hand = nr('handslotr'), fuss = nr('footl'), plan = [];
    if (J !== CROWD_KNOCHEN) throw new Error('Skelett passt nicht');
    let zeilen = 0;
    for (const name of namen) {
      const S = CROWD_LAYERED[name], c = bewegungen[S ? S.base : name], d = S ? bewegungen[S.layer] : null;
      if (!c || (S && !d)) continue;
      const n = Math.max(2, Math.round(c.duration * CROWD_FPS) + 1);
      plan.push({ name, c, d, von: S && S.from, n, row: zeilen }); zeilen += n;
    }
    const ruheInv = R.liste.map((b) => b.matrixWorld.clone().invert()), ruhe = R.liste.map((b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld));
    const Wd = J * 2, data = new Float32Array(Wd * zeilen * 4), handD = new Float32Array(zeilen * 12), clips = {};
    const m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    for (const L of plan) {
      const F = spieler(L.c), O = L.d ? spieler(L.d) : null, oben = O && F.liste.map((b) => { for (let o = b; o; o = o.parent) if (o.name === L.von) return true; return false; });
      let zMin = 1e9, zMax = -1e9;
      for (let f = 0; f < L.n; f++) {
        F.bei(f / (L.n - 1));
        if (O) { O.bei(f / (L.n - 1)); F.liste.forEach((b, j) => { if (oben[j]) { b.position.copy(O.liste[j].position); b.quaternion.copy(O.liste[j].quaternion); } }); }
        F.root.updateMatrixWorld(true);
        const row = L.row + f;
        for (let j = 0; j < J; j++) {
          const w = F.liste[j].matrixWorld.elements, e = m.multiplyMatrices(F.liste[j].matrixWorld, ruheInv[j]).elements, d = (row * Wd + j * 2) * 4, v = d - Wd * 4;
          m.decompose(p, q, s);
          // Vorzeichen wie im Bild davor (q und −q sind dieselbe Drehung), sonst dreht das Mischen den langen Weg
          const sg = f > 0 && q.x * data[v] + q.y * data[v + 1] + q.z * data[v + 2] + q.w * data[v + 3] < 0 ? -1 : 1;
          data[d] = q.x * sg; data[d + 1] = q.y * sg; data[d + 2] = q.z * sg; data[d + 3] = q.w * sg;
          data[d + 4] = w[12]; data[d + 5] = w[13]; data[d + 6] = w[14];
          // rechte Hand zusätzlich auf der CPU (für Leuchtpunkte an Waffen, z. B. Stabspitze)
          if (j === hand) for (let k = 0; k < 12; k++) handD[row * 12 + k] = e[(k & 3) * 4 + (k >> 2)];
          if (j === fuss) { zMin = Math.min(zMin, w[14]); zMax = Math.max(zMax, w[14]); }
        }
      }
      // Schrittlänge: so weit wandert ein Fuß pro Zyklus (für passendes Abspieltempo)
      clips[L.name] = { row: L.row, n: L.n, dur: L.c.duration, stride: Math.max(0, zMax - zMin) * 2 };
    }
    // Halbe Genauigkeit reicht (Figuren sind ~2 Einheiten groß) und spart die halbe Bandbreite
    const half = new Uint16Array(data.length);
    for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]);
    const tex = new THREE.DataTexture(half, Wd, zeilen, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter;
    tex.generateMipmaps = false; tex.flipY = false;
    tex.needsUpdate = true;
    return { tex, clips, hand: handD, ruhe, pose: data };
  },

  // Fertiger Skeletttyp oder null, solange die Bewegungen fehlen
  build(id) {
    const fig = 'skel_' + id;
    if (!this.ok || !Assets.clips.anim_skel || !Formen.da(fig)) return null;
    if (this.types[id]) return this.types[id];
    try {
      const bau = Formen.bau(fig), namen = gegnerClips(ENEMY_LOOK[id]);
      let A = this.anim[bau];
      if (!A || namen.some((n) => !A.clips[n])) { // für alle aus dem Volk mit diesem Körper auf einmal
        for (const o of this.volk) if (Formen.bau('skel_' + o) === bau) namen.push(...gegnerClips(ENEMY_LOOK[o]));
        A = this.anim[bau] = this.backen(bau, [...new Set(namen)]);
      }
      const geo = this.knochenGeo(Formen.geo('skel_' + id)), K = Formen.kopf('skel_' + id), clips = {};
      for (const n in A.clips) clips[n] = Object.assign({}, A.clips[n]); // eigene Einträge: vat() trägt die Zeilen der fernen Fassung ein
      return (this.types[id] = Object.assign({}, A, { geo, fern: this.knochenGeo(Formen.geo('skel_' + id, 1)), clips, height: geo.boundingBox.max.y, tip: K.spitze || null, glut: new THREE.Color(K.glut || 0xff855f) }));
    } catch (err) {
      console.warn('Skelett-Gegner nicht gebacken:', id, err && err.message);
      return null;
    }
  },
  // Alles vom alten Volk freigeben (Kartenwechsel); angefangene ferne Fassungen werden nicht mehr gebraucht
  weg() {
    this.jobs.length = 0;
    for (const id in this.types) { const T = this.types[id]; if (T.lod) { T.lod.tex.dispose(); T.lod.geo.dispose(); } Formen.weg('skel_' + id); }
    for (const b in this.anim) this.anim[b].tex.dispose();
    this.types = {}; this.anim = {};
  },
  // Leerer Skeletttyp für die Muster der Shader-Programme (Enemies.proben)
  leer() {
    const tex = new THREE.DataTexture(new Uint16Array(4), 1, 1, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.minFilter = tex.magFilter = THREE.NearestFilter; tex.needsUpdate = true;
    return { tex, ruhe: Array.from({ length: CROWD_KNOCHEN }, () => new THREE.Vector3()), glut: new THREE.Color(0xffffff) };
  },
  // dieselben Daten unter den Namen, die CROWD_SKIN_PARS erwartet (skinIndex/skinWeight belegt three.js selbst)
  knochenGeo(g) {
    if (g.attributes.skinIndex) { g.setAttribute('crowdIdx', g.attributes.skinIndex); g.setAttribute('crowdW', g.attributes.skinWeight); g.deleteAttribute('skinIndex'); g.deleteAttribute('skinWeight'); }
    return g;
  },

  // ---------- Materialien ----------
  // Augen, Bodenton der Füße und Trefferblitz, für Skelett- und Formen-Gegner gleich. takt: Ausdruck für das Blinzeln, blitz:
  // Trefferblitz der Instanz. boden: wie stark die Bodenfarbe die Füße tönt (0 = fliegt), glut: Farbe leuchtender Augen
  augen(sh, takt, blitz, boden, glut) {
    Object.assign(sh.uniforms, { uBlitz: CROWD_BLITZ, uBoden: CROWD_BODEN, uFuss: { value: boden }, uAugenGlut: { value: glut }, uDaemon: DAEMON });
    const lose = Surf.on ? '' : 'varying vec3 vDaemonP;\n'; // auf Niedrig gibt es vRuhe nicht
    sh.vertexShader = lose + 'attribute vec3 aAuge;\nuniform float uFuss;\nvarying vec4 vAuge;\nvarying float vCrowdFlash;\n' + sh.vertexShader.replace('#include <project_vertex>', `vCrowdFlash = ${blitz};${lose ? '\nvDaemonP = position;' : ''}
        // w: beim Auge, wie weit das Lid zu ist (Blinzeln, bei Treffern zugekniffen), sonst die Tönung der Füße
        vAuge = vec4(aAuge, aAuge.z > 0.001 ? max(smoothstep(0.972, 0.992, sin(${takt} + instanceMatrix[3].x * 0.2)), step(0.3, ${blitz}) * 0.8) : uFuss * clamp(1.0 - position.y * 2.2, 0.0, 1.0));
        #include <project_vertex>`);
    sh.fragmentShader = DAEMON_PARS + lose + 'uniform vec3 uAugenGlut;\n#define AUGE_GLUT mix(uAugenGlut, vec3(1.0, 0.1, 0.02), uDaemon.x)\nuniform vec3 uBlitz; uniform vec3 uBoden; varying float vCrowdFlash; varying vec4 vAuge;\nvec3 augeGlut = vec3(0.0); float augeZu = 0.0;\n' + sh.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + AUGEN_FRAG + FUSS_FRAG + daemonFrag(DAEMON_ORT()) + CROWD_FLASH_FRAG)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += uBlitz * uBlitz * vCrowdFlash * 0.6 + augeGlut * 0.9;' + LID_FRAG);
  },
  // Lichtmaterial (wie die übrigen Figuren) mit gebackener Skelett-Animation
  // vat: Vertex-Animation für ferne Skelette (Crowd.vat) statt der Knochen-Textur
  skinWerte(T, vat) { return vat ? { crowdVat: { value: vat.tex }, vatLo: { value: vat.lo }, vatGr: { value: vat.gr } } : { crowdBones: { value: T.tex }, crowdRuhe: { value: T.ruhe } }; },
  skinMaterial(T, vat) {
    const low = Settings.quality === 'low';
    return crowdPatch(mat({ vertexColors: true, rim: 0.3, rough: 0.7 }), (vat ? 'crowdVat' : 'crowdSkin') + (low ? 'L' : ''), (sh) => {
      Object.assign(sh.uniforms, this.skinWerte(T, vat));
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + (vat ? CROWD_VAT_PARS : CROWD_SKIN_PARS))
        .replace('#include <beginnormal_vertex>', 'vec3 crowdP, objectNormal;\ncrowdSkin(position, normal, crowdP, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = crowdP;');
      if (low) sh.vertexShader = '#define CROWD_LOW\n' + sh.vertexShader;
      this.augen(sh, 'crowdA.x * 0.045', 'crowdA.w', 0.4, T.glut);
    });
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
  // T: Skeletttyp, ohne ihn für Formen-Gegner
  outlineMaterial(width, T) {
    const uniforms = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { width: { value: width } }]);
    if (T) Object.assign(uniforms, this.skinWerte(T));
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, fog: true, uniforms,
      defines: Settings.quality === 'low' ? { CROWD_LOW: 1 } : {},
      vertexShader: `uniform float width;
        attribute float crowdOut; // Stärke je Instanz
        attribute vec3 color;
        varying vec3 vTon;
        #include <common>
        #include <fog_pars_vertex>
        ${T ? CROWD_SKIN_PARS : CROWD_RIG_PARS}
        void main(){
          vTon = color;
          ${T ? 'vec3 pp, objectNormal;\ncrowdSkin(position, normal, pp, objectNormal);' : 'vec3 pp = position, objectNormal = normal;\nrigDeform(pp, objectNormal);'}
          vec4 p = vec4(pp, 1.0);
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
      fragmentShader: `varying vec3 vTon;
        #include <common>
        #include <fog_pars_fragment>
        void main(){
          gl_FragColor = vec4(vTon * 0.2 + vec3(0.008, 0.006, 0.014), 1.0);
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
  },

  // Teile-Animation in ein vorhandenes Material (Standard/Lambert) einbauen, dazu die Augen (glut: ihre Farbe)
  rigMaterial(m, boden = 0.4, glut = new THREE.Color(0xffa01e)) {
    return crowdPatch(m, 'crowdRig', (sh) => {
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\n' + CROWD_RIG_PARS)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 rigPos = position;\nrigDeform(rigPos, objectNormal);')
        .replace('#include <begin_vertex>', 'vec3 transformed = rigPos;');
      this.augen(sh, 'rigPose.x * 0.23', 'rigPose.w', boden, glut);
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
// Beim Backen zusammengesetzt: Schildträger rennen mit erhobenem Schild (Beine rennen, Arme blocken)
const CROWD_LAYERED = { Run_Block: { base: 'Running_C', layer: 'Blocking', from: 'chest' } };

// ---------- Ferne Skelette ----------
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
  for (const k of ['position', 'normal', 'color', 'aArt', 'aAuge']) {
    if (!at[k]) continue;
    const s = at[k].itemSize, o = new at[k].array.constructor(n * s);
    for (let i = 0; i < n; i++) for (let c = 0; c < s; c++) o[i * s + c] = at[k].array[alt[i] * s + c];
    geo.setAttribute(k, new THREE.BufferAttribute(o, s, at[k].normalized));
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
        const w = G[v * 4 + c] / 255;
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
