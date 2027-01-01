'use strict';
// Arschhero – Effekte aus gerechneten Bildern (assets/effekte.js, erzeugt von spiel/tools/effekte.py):
//   Bilder   lädt die beiden Bilderbögen hinter dem Ladebildschirm
//   Spuren   bleibende Spuren am Boden (Decals): Brandflecken mit Glut, Risse, Kleckse, Reif, Fußabdrücke; verbranntes Gras
//   Film     Explosionen, Staub und Flammen als Bilderfolge (Flipbook)
// Alles hier ist nur Bild: Kein Spielwert ändert sich, und gewürfelt wird mit dem eigenen Zufall der Effekte (fxRand).
// Fehlen die Bilder, bleibt das Spiel beim alten Rauch (Film.an und Spuren.an sind dann false).

// ---------- Bilder ----------
const Bilder = {
  bogen: null, spuren: null,
  // Aus index.html, zusammen mit den Figuren. Löst nie mit Fehler aus.
  laden() {
    const B = window.RUMMS_BILDER;
    if (!B) return Promise.resolve();
    window.RUMMS_BILDER = null; // Base64-Text freigeben
    const eins = (url) => new Promise((ok, fehler) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fehler; i.src = url; });
    return Promise.all([eins(B.bogen), eins(B.spuren)]).then((b) => { this.bogen = b[0]; this.spuren = b[1]; })
      .catch(() => { console.warn('Effekt-Bilder nicht geladen'); });
  },
  // Daten, keine Farben: ohne Farbumrechnung und ungespiegelt hochladen
  textur(img, aniso) {
    const t = new THREE.Texture(img);
    t.colorSpace = THREE.NoColorSpace; t.flipY = false; t.premultiplyAlpha = false;
    t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = Math.min(aniso || 1, W.maxAniso || 1);
    t.needsUpdate = true;
    return t;
  },
};
// Mischung für beide: Farbe ist schon mit der Deckung malgenommen, so passen Ruß (deckt ab) und Glut (leuchtet dazu) in
// einen Zeichenaufruf. Der Alphakanal des Bildes bleibt, wie er ist (Auf Hoch steht dort der Nebel, siehe Post.comp).
const EFFEKT_MISCHUNG = {
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
};
// Beide rechnen in Bildschirmfarben. Auf Hoch wird in linearem Licht gemischt: umrechnen, Deckung ebenso, und die Glut
// darf dort heller als Weiß sein (löst das Leuchten aus). Im Nebel verblassen sie.
const effektEnde = () => `
  float nebelK = 1.0;
  #ifdef USE_FOG
    nebelK = (1.0 - smoothstep(fogNear, fogFar, vFogDepth))${Dunst.an ? ' * (1.0 - vDunst.x)' : ''};
  #endif
  ${GFX.bloom ? 'farbe = pow(max(farbe, 0.0), vec3(2.2)); deck = 1.0 - pow(1.0 - min(deck, 1.0), 2.2); glut = pow(max(glut, 0.0), vec3(2.0)) * 2.6;' : ''}
  gl_FragColor = vec4(farbe * deck + glut, min(deck, 1.0)) * nebelK;`;

// ---------- Spuren am Boden ----------
// Ein Zeichenaufruf für alle. Jede Spur ist ein kleines Netz, dessen Ecken im Shader auf der Bodenhöhe sitzen; Alter und
// Verblassen rechnet der Shader aus der Uhr. Der Prozessor schreibt eine Spur also genau einmal. Ist der Vorrat voll,
// ersetzt die neue die älteste; dicht beieinander liegende werden zusammengelegt (weniger übereinander gemalte Flächen).
// z: Felder im Bogen [links, oben, Breite] (Höhe = doppelte Breite, der Bogen ist 2:1). farbe: Bildschirmfarbe.
// relief: Stärke von Licht und Schatten in den Vertiefungen. glut: Leuchten in den Ritzen, kühlt in glutT Sekunden ab.
const SPUR_ARTEN = {
  brand: { z: [[0, 0, 0.25], [0.25, 0, 0.25]], farbe: [0.055, 0.045, 0.04], relief: 1.5, deck: 0.9, dauer: 17, glut: 1 },
  riss: { z: [[0.5, 0, 0.25], [0.75, 0, 0.25]], farbe: [0.09, 0.07, 0.055], relief: 2.6, deck: 0.92, dauer: 20, glut: 0 },
  klecks: { z: [[0, 0.5, 0.25], [0.25, 0.5, 0.25]], farbe: [0.3, 0.62, 0.1], relief: 1.7, deck: 0.86, dauer: 12, glut: 0 },
  reif: { z: [[0.5, 0.5, 0.25]], farbe: [0.82, 0.94, 1], relief: 1.4, deck: 0.8, dauer: 7, glut: 0 },
  fuss: { z: [[0.75, 0.5, 0.125]], farbe: [0.5, 0.5, 0.5], relief: 2.2, deck: 0.5, dauer: 14, glut: 0 },
  tritt: { z: [[0.875, 0.5, 0.125], [0.75, 0.75, 0.125]], farbe: [0.3, 0.27, 0.22], relief: 2.6, deck: 0.55, dauer: 18, glut: 0 },
};
const GLUT_FARBEN = [[1, 0.4, 0.08], [0.72, 0.3, 1], [0.45, 1, 0.25], [0.3, 0.8, 1]]; // Feuer, Magie, Gift, Eis
const Spuren = {
  an: false, mesh: null, uhr: 0, bis: 0, fuss: 0, n: 0, iF: 0, iS: 0, lo: 1e9, hi: -1,
  FUSS: { low: 0, mid: 26, high: 40 }, MENGE: { low: 26, mid: 64, high: 110 },
  uHell: { value: new THREE.Vector3(1, 1, 1) }, uSonne: { value: new THREE.Vector2(0.7, 0.7) }, uJetzt: { value: 0 },
  // Verbranntes Gras: die letzten Brandflecken gehen an den Gras-Shader (x, z, Radius, Stärke); Druck: Halme biegen sich weg
  BRAND: 6, uBrand: { value: null }, braende: [], iB: 0,
  spurF: null, schrittX: 0, schrittZ: 0, seite: 1, zuletztKlecks: -9, arten: [], weg: [0, 0, -1],
  init() {
    if (!Bilder.spuren) return;
    const q = Settings.quality;
    this.fuss = this.FUSS[q]; this.n = this.fuss + this.MENGE[q];
    const g = new THREE.InstancedBufferGeometry(), S = q === 'low' ? 4 : 6, pos = [], idx = [];
    for (let j = 0; j <= S; j++) for (let i = 0; i <= S; i++) pos.push((i / S) * 2 - 1, 0, (j / S) * 2 - 1);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = j * (S + 1) + i, b = a + S + 1; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
    this.at = ['aOrt', 'aBild', 'aZeit', 'aFarbe'].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(this.n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a;
    });
    g.instanceCount = 0;
    const wl = CONFIG.WATER_LEVEL, hell = !GFX.bloom && Dunst.an;
    const m = new THREE.ShaderMaterial(Object.assign({
      transparent: true, depthWrite: false, fog: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      uniforms: Object.assign({}, THREE.UniformsLib.fog, groundUniforms(), {
        uBild: { value: Bilder.textur(Bilder.spuren, 4) }, uJetzt: this.uJetzt, uHell: this.uHell, uSonne: this.uSonne,
        uFern: { value: new THREE.Vector2(q === 'low' ? 26 : 40, q === 'low' ? 34 : 54) },
        uGlut: { value: GLUT_FARBEN.map((c) => new THREE.Vector3(...c)) },
      }),
      vertexShader: `attribute vec4 aOrt; attribute vec4 aBild; attribute vec4 aZeit; attribute vec4 aFarbe;
        uniform float uJetzt; uniform vec2 uFern; uniform vec2 uSonne; uniform vec3 uGlut[4];
        varying vec2 vUv; varying vec2 vLicht; varying vec4 vFarbe; varying float vA; varying vec3 vGlut;
        #include <fog_pars_vertex>
        ${GLSL_GROUND}
        void main(){
          float alter = uJetzt - aZeit.x, rest = aZeit.y - alter;
          float a = aZeit.z * smoothstep(0.0, 0.05, alter) * smoothstep(0.0, aZeit.y * 0.45, rest);
          a *= 1.0 - smoothstep(uFern.x, uFern.y, distance(aOrt.xy, cameraPosition.xz));
          gl_Position = vec4(0.0, 0.0, 2.0, 1.0); // verblasst oder leer: ganz aus dem Bild
          vUv = vLicht = vec2(0.0); vFarbe = vec4(0.0); vA = 0.0; vGlut = vec3(0.0);
          if (a > 0.004) {
            float c = cos(aOrt.w), s = sin(aOrt.w);
            vec2 q = position.xz, p = aOrt.xy + vec2(c * q.x - s * q.y, s * q.x + c * q.y) * aOrt.z;
            float h = groundH(p);
            vec4 mvPosition = viewMatrix * vec4(p.x, h + 0.05, p.y, 1.0);
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
            vec2 feld = vec2(aBild.z, abs(aBild.z) * 2.0); // negativ: gespiegelt (linker Fuß)
            vUv = aBild.xy + (q * 0.5 + 0.5) * feld;
            vLicht = vec2(c * uSonne.x + s * uSonne.y, -s * uSonne.x + c * uSonne.y) * feld * 0.016;
            vFarbe = aFarbe;
            vA = a * smoothstep(${(wl + 0.02).toFixed(2)}, ${(wl + 0.25).toFixed(2)}, h);
            float heiss = max(1.0 - alter / 3.4, 0.0);
            vGlut = uGlut[int(aBild.w + 0.5)] * aZeit.w * heiss * heiss * (0.85 + 0.15 * sin(uJetzt * 9.0 + aOrt.x * 3.0));
          }
        }`,
      fragmentShader: `uniform sampler2D uBild; uniform vec3 uHell;
        varying vec2 vUv; varying vec2 vLicht; varying vec4 vFarbe; varying float vA; varying vec3 vGlut;
        #include <fog_pars_fragment>
        void main(){
          vec3 t = texture2D(uBild, vUv).rgb;
          // Vertiefungen: Zur Sonne hin abfallende Flächen sind hell, die anderen liegen im Schatten
          float rel = clamp((t.g - texture2D(uBild, vUv + vLicht).g) * vFarbe.a, -1.0, 1.0) * vA;
          float d = t.r * vA, dunkel = max(-rel, 0.0) * 0.75, licht = max(rel, 0.0) * 0.42;
          float deck = 1.0 - (1.0 - d) * (1.0 - dunkel) * (1.0 - licht);
          vec3 farbe = (vFarbe.rgb * uHell * d * (1.0 - dunkel) * (1.0 - licht) + uHell * licht) / max(deck, 0.001);
          ${hell ? 'farbe = bildton(farbe);' : ''}
          vec3 glut = vGlut * t.b * (1.0 + t.b);
          ${effektEnde()}
        }`,
    }, EFFEKT_MISCHUNG));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 1; this.mesh.visible = false;
    W.scene.add(this.mesh);
    W.renderer.initTexture(m.uniforms.uBild.value); // jetzt hochladen, nicht erst beim ersten Knall
    this.an = true;
  },
  // Aus buildGrass: Gras in Brandflecken fehlt, am Rand ist es angesengt (die Druckwelle macht Biege.stoss)
  gras(m) {
    this.uBrand.value = this.uBrand.value || Array.from({ length: this.BRAND }, () => new THREE.Vector4(0, 0, 1, 0));
    m.uniforms.uBrand = this.uBrand;
    m.vertexShader = m.vertexShader.replace('void main(){', `uniform vec4 uBrand[${this.BRAND}];
      varying float vRuss;
      void main(){`)
      .replace('float h = aScale * fade;', `float brand = 0.0;
        for (int i = 0; i < ${this.BRAND}; i++) {
          if (uBrand[i].w <= 0.0) continue;
          vec2 bw = wp - uBrand[i].xy; float bd = length(bw) / uBrand[i].z;
          brand = max(brand, uBrand[i].w * (1.0 - smoothstep(0.35, 0.95, bd + 0.25 * (aTint - 0.5))));
        }
        vRuss = min(brand * 1.7, 1.0);
        fade *= 1.0 - brand * 0.88;
        float h = aScale * fade;`);
    m.fragmentShader = m.fragmentShader.replace('void main(){', 'varying float vRuss;\n      void main(){')
      .replace('* uLight * vShade;', '* uLight * vShade;\n        c = mix(c, vec3(0.012, 0.009, 0.007), vRuss * 0.85);');
  },
  // Aus applyLook: Licht der Karte (Kleckse und helle Kanten leuchten nachts nicht) und Richtung der Sonne; Fußspuren
  karte(L) {
    const s = _spF.set(L.sun.color), h = _spG.set(L.hemi.sky), a = L.sun.power * 0.17, b = L.hemi.power * 0.34, v = this.uHell.value;
    v.set(s.r * a + h.r * b, s.g * a + h.g * b, s.b * a + h.b * b);
    v.set(Math.pow(v.x, 0.55), Math.pow(v.y, 0.55), Math.pow(v.z, 0.55));
    const g = v.x * 0.3 + v.y * 0.59 + v.z * 0.11; // nur halb so bunt wie das Licht selbst, sonst wird Staub im Mondschein knallblau
    v.set(lerp(v.x, g, 0.5), lerp(v.y, g, 0.5), lerp(v.z, g, 0.5));
    const l = Math.max(v.x, v.y, v.z); if (l > 1) v.multiplyScalar(1 / l);
    this.uSonne.value.set(GFX.sunDir.x, GFX.sunDir.z).normalize();
    this.spurF = L.tritt || null;
  },
  leeren() {
    if (!this.an) return;
    this.uhr = this.bis = 0; this.iF = this.iS = 0; this.zuletztKlecks = -9;
    this.at[2].array.fill(0); this.arten.length = 0;
    this.lo = 0; this.hi = this.n - 1; // auch die Grafikkarte muss die alten Spuren vergessen
    this.mesh.geometry.instanceCount = 0; this.mesh.visible = false;
    for (const v of this.uBrand.value || []) v.w = 0;
    this.braende.length = 0;
  },
  // Eine Spur setzen. o: farbe, dauer, deck, glut, ton (Farbe der Glut), dreh, relief
  setzen(art, x, z, r, o = _leer) {
    if (!this.an || !(r > 0.05)) return;
    const A = SPUR_ARTEN[art], T = this.at, laufend = art === 'fuss';
    if (laufend && !this.fuss) return;
    if (Klar.w.reif && (art === 'brand' || art === 'riss' || art === 'klecks')) r *= 0.72;
    if (groundHeight(x, z) < CONFIG.WATER_LEVEL + 0.04 || Math.max(Math.abs(x), Math.abs(z)) > CONFIG.MAP_HALF + 4) return;
    const ort = T[0].array, zeit = T[2].array, bild = T[1].array;
    const c = A.z.length > 1 ? A.z[(fxZufall() * A.z.length) | 0] : A.z[0];
    const gross = art === 'brand' || art === 'riss' || art === 'klecks', KS = Klar.w.spur, dauer = (o.dauer || A.dauer) * (Settings.quality === 'low' ? 0.6 : 1) * (gross ? KS[1] : 1), glut = (o.glut === undefined ? A.glut : o.glut) * (gross ? KS[2] : 1);
    let i;
    if (laufend) { i = this.iF; this.iF = (this.iF + 1) % this.fuss; } else {
      // Liegt dicht daneben schon eine junge Spur derselben Art? Dann die auffrischen
      const voll = this.n - this.fuss;
      for (let k = 1; k <= 12; k++) {
        const j = this.fuss + ((this.iS - k + voll) % voll), q = j * 4;
        if (this.arten[j] !== art || art === 'tritt' || this.uhr - zeit[q] > zeit[q + 1] * 0.6) continue;
        if (o.farbe && Math.abs(T[3].array[q] - o.farbe[0]) + Math.abs(T[3].array[q + 1] - o.farbe[1]) > 0.2) continue;
        const d2 = (ort[q] - x) ** 2 + (ort[q + 1] - z) ** 2, rm = Math.max(r, ort[q + 2]);
        if (d2 > rm * rm * 0.2) continue;
        ort[q + 2] = Math.min(rm * 1.06, r * 1.7);
        zeit[q] = this.uhr - 0.06; zeit[q + 1] = Math.max(zeit[q + 1], dauer); zeit[q + 3] = glut;
        this.melden(j, zeit[q + 1]);
        return;
      }
      i = this.fuss + this.iS; this.iS = (this.iS + 1) % voll;
    }
    const q = i * 4, F = o.farbe || A.farbe, f = T[3].array;
    ort[q] = x; ort[q + 1] = z; ort[q + 2] = r; ort[q + 3] = o.dreh === undefined ? fxZufall() * TAU : o.dreh;
    bild[q] = c[0]; bild[q + 1] = c[1]; bild[q + 2] = c[2]; bild[q + 3] = o.ton || 0;
    if (o.spiegeln) { bild[q] += c[2]; bild[q + 2] = -c[2]; }
    this.arten[i] = art;
    zeit[q] = this.uhr; zeit[q + 1] = dauer; zeit[q + 2] = (o.deck === undefined ? A.deck : o.deck) * (gross ? KS[0] : 1); zeit[q + 3] = glut;
    f[q] = F[0]; f[q + 1] = F[1]; f[q + 2] = F[2]; f[q + 3] = o.relief || A.relief;
    this.melden(i, dauer);
  },
  melden(i, dauer) {
    if (i < this.lo) this.lo = i;
    if (i > this.hi) this.hi = i;
    this.bis = Math.max(this.bis, this.uhr + dauer);
    const g = this.mesh.geometry;
    if (i >= g.instanceCount) g.instanceCount = i + 1;
  },
  // Explosion: Brandfleck, verbranntes Gras
  brand(x, z, r, o) {
    if (!this.an) return;
    this.setzen('brand', x, z, r, o);
    if (!W.grass || r < 0.8) return;
    let b = this.braende.find((q) => (q.x - x) ** 2 + (q.z - z) ** 2 < r * r * 0.3);
    if (!b) {
      if (this.braende.length < this.BRAND) this.braende.push(b = { x: 0, z: 0, r: 0, t: 0, d: 0 }); else { b = this.braende[this.iB]; this.iB = (this.iB + 1) % this.BRAND; }
    }
    b.x = x; b.z = z; b.r = r * 0.86; b.t = 0; b.d = 0;
  },
  // Fußabdrücke der Spielfigur: alle gut 80 cm, abwechselnd links und rechts (nur auf Karten mit weichem Boden: L.tritt)
  schritte(p) {
    const F = this.spurF;
    if (!F || !this.fuss || !p.grounded || p.wet || p.dashT > 0) { this.schrittX = p.x; this.schrittZ = p.z; return; }
    const dx = p.x - this.schrittX, dz = p.z - this.schrittZ, d = Math.hypot(dx, dz);
    if (d < 0.82) return;
    this.schrittX = p.x; this.schrittZ = p.z;
    if (d > 3) return; // versetzt (Start, Rückstoß)
    const ux = dx / d, uz = dz / d, s = (this.seite = -this.seite) * 0.17;
    this.setzen('fuss', p.x - uz * s, p.z + ux * s, 0.34, { dreh: Math.atan2(ux, -uz), spiegeln: s > 0, farbe: F.farbe, deck: F.deck, relief: F.relief, dauer: F.dauer });
  },
  jeBild(dt) {
    if (!this.an) return;
    this.uhr += dt; this.uJetzt.value = this.uhr;
    if (dt > 0 && typeof G !== 'undefined' && G && G.player) this.schritte(G.player);
    this.mesh.visible = this.uhr < this.bis;
    if (this.hi >= 0) {
      // Wurde seit dem letzten Hochladen nichts davon gezeichnet, kam auch nichts an: diesen Teil noch einmal mitnehmen
      const bild = W.renderer.info.render.frame, w = this.weg;
      if (w[2] === bild || w[2] === -2) { this.lo = Math.min(this.lo, w[0]); this.hi = Math.max(this.hi, w[1]); }
      w[0] = this.lo; w[1] = this.hi; w[2] = this.mesh.visible ? bild : -2;
      for (const a of this.at) { a.updateRange.offset = this.lo * 4; a.updateRange.count = (this.hi - this.lo + 1) * 4; a.needsUpdate = true; }
      this.lo = 1e9; this.hi = -1;
    }
    const B = this.uBrand.value, [kd, kt] = Klar.w.spur, stark = Math.min(1, kd * 1.5);
    if (B) for (let i = 0; i < this.braende.length; i++) {
      const b = this.braende[i];
      b.t += dt;
      // sofort weg, bleibt 9 s kahl und wächst in 7 s nach
      B[i].set(b.x, b.z, b.r, stark * clamp(b.t * 9, 0, 1) * (1 - clamp((b.t - 9 * kt) / 7, 0, 1)));
    }
  },
};
const _leer = {}, _spF = new THREE.Color(), _spG = new THREE.Color();

// ---------- Filme ----------
// Wenige große Bilderfolgen statt vieler kleiner Rauchflocken: sieht nach Feuer aus und malt weniger durchsichtige
// Flächen übereinander. Rot = Glut, Grün = Dichte, Blau = Licht auf dem Rauch; Farben je Einsatz. Zwischen zwei Bildern
// wird übergeblendet, am Boden laufen sie weich aus. Ein Zeichenaufruf für alle.
const FILM_ARTEN = { knall: [0, 32], staub: [32, 16], flamme: [48, 16] };
const RAUCH_FARBEN = [[0.36, 0.32, 0.31], [0.38, 0.28, 0.48], [0.3, 0.38, 0.22], [0.56, 0.66, 0.76]], FEUER = GLUT_FARBEN[0], RAUCH_NORMAL = [1, 1, 1], _rauchF = [0, 0, 0];
const Film = {
  an: false, mesh: null, list: [], pool: [], dauer: [], zeit: 0, cap: 0, nF: 0, maxF: 0,
  MENGE: { low: 20, mid: 44, high: 64 }, FLAMMEN: { low: 6, mid: 16, high: 28 },
  init() {
    if (!Bilder.bogen) return;
    const n = this.cap = this.MENGE[Settings.quality]; this.maxF = this.FLAMMEN[Settings.quality];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.at = ['aOrt', 'aBild', 'aFeuer', 'aRauch'].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(k, a);
      return a;
    });
    g.instanceCount = 0;
    const hell = !GFX.bloom && Dunst.an;
    const m = new THREE.ShaderMaterial(Object.assign({
      transparent: true, depthWrite: false, fog: true,
      uniforms: Object.assign({}, THREE.UniformsLib.fog, groundUniforms(), { uBogen: { value: Bilder.textur(Bilder.bogen) }, uHell: Spuren.uHell, uFocus: GFX.focusUniform }),
      vertexShader: `attribute vec4 aOrt; attribute vec4 aBild; attribute vec4 aFeuer; attribute vec4 aRauch;
        uniform vec3 uFocus;
        varying vec4 vUv; varying vec2 vMix; varying vec4 vFeuer; varying vec4 vRauch; varying vec4 vBoden; varying vec2 vQ; varying vec4 vFrei;
        #include <fog_pars_vertex>
        ${GLSL_GROUND}
        vec2 feld(float i, vec2 q) { return (vec2(mod(i, 8.0), floor(i / 8.0)) + q) / 8.0; }
        void main(){
          float r = aOrt.w * 0.5, c = cos(aBild.w), s = sin(aBild.w), sp = aFeuer.w < 0.0 ? -1.0 : 1.0;
          vec3 X = vec3(viewMatrix[0].x, viewMatrix[1].x, viewMatrix[2].x), Y = vec3(viewMatrix[0].y, viewMatrix[1].y, viewMatrix[2].y);
          vec2 q = position.xy; vQ = q;
          vec3 p = aOrt.xyz + (X * q.x + Y * q.y) * r;
          vec4 mvPosition = viewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          // etwas nach vorn: Die Wolke hüllt ein, was in ihr steht, statt von ihm durchstochen zu werden
          vec4 vorn = projectionMatrix * vec4(mvPosition.xy, mvPosition.z + r * 0.55, 1.0);
          if (vorn.w > 0.5) gl_Position.z = vorn.z / vorn.w * gl_Position.w;
          #include <fog_vertex>
          vec2 b = vec2(c * q.x - s * q.y, s * q.x + c * q.y) * vec2(sp, -1.0) * 0.5 + 0.5;
          b = clamp(b, 0.012, 0.988);
          vUv = vec4(feld(aBild.x, b), feld(aBild.y, b)); vMix = vec2(aBild.z, aBild.w == 0.0 ? 0.0 : 1.0);
          vFeuer = vec4(aFeuer.rgb, abs(aFeuer.w)); vRauch = aRauch;
          // Abstand zur Linie Kamera–Held: Davor wird Rauch durchsichtig, damit man sich nie aus den Augen verliert
          vec3 zu = uFocus - cameraPosition, v = p - cameraPosition; float l = length(zu); zu /= max(l, 0.01);
          float t = dot(v, zu);
          vFrei = vec4(v - zu * t, 1.0 - smoothstep(l - 0.3, l + 1.2, t));
          vFeuer.a *= smoothstep(0.3, 1.0, -mvPosition.z / max(r, 1.0)); vRauch.a *= smoothstep(0.4, 2.2, -mvPosition.z / max(r, 1.0)); // direkt vor der Kamera
          float h = groundH(aOrt.xz);
          vBoden = vec4(aOrt.y - h, h - groundH(aOrt.xz + X.xz * r), Y.y * r + h - groundH(aOrt.xz + Y.xz * r), 1.0 / max(r * 0.3, 0.12));
        }`,
      fragmentShader: `uniform sampler2D uBogen; uniform vec3 uHell;
        varying vec4 vUv; varying vec2 vMix; varying vec4 vFeuer; varying vec4 vRauch; varying vec4 vBoden; varying vec2 vQ; varying vec4 vFrei;
        #include <fog_pars_fragment>
        void main(){
          vec3 t = mix(texture2D(uBogen, vUv.xy).rgb, texture2D(uBogen, vUv.zw).rgb, vMix.x);
          // Zum Bildrand hin läuft alles aus, sonst endete eine große Wolke an einer geraden Kante (Flammen stehen auf dem Boden)
          t.rg *= vMix.y > 0.5 ? smoothstep(1.0, 0.72, length(vQ)) : smoothstep(1.0, 0.78, abs(vQ.x)) * smoothstep(1.0, 0.8, vQ.y);
          float boden = smoothstep(0.0, 1.0, (vBoden.x + vBoden.y * vQ.x + vBoden.z * vQ.y) * vBoden.w);
          float frei = vFrei.w * (1.0 - smoothstep(0.6, 2.3, length(vFrei.xyz)));
          // Glut: Der stärkste Farbanteil kommt zuerst, die übrigen erst, wenn es heiß wird (rot → gelb → weiß, blau → weiß)
          float e = min(t.r * vFeuer.w, 1.0) * (1.0 - 0.65 * frei);
          vec3 heiss = pow(vec3(max(e, 0.0001)), 0.42 / (vFeuer.rgb + 0.07)) * smoothstep(0.0, 0.08, e);
          float dicht = smoothstep(0.02, 0.62, t.g) * vRauch.a * boden * (1.0 - 0.82 * frei);
          vec3 farbe = vRauch.rgb * uHell * (0.42 + 0.95 * t.b);
          ${hell ? 'farbe = bildton(farbe);' : ''}
          float deck = max(dicht, e * 0.92 * boden);
          farbe *= 1.0 - e;
          vec3 glut = heiss * boden * ${GFX.bloom ? '1.0' : '1.08'};
          ${effektEnde()}
        }`,
    }, EFFEKT_MISCHUNG));
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.visible = false;
    W.scene.add(this.mesh);
    W.renderer.initTexture(m.uniforms.uBogen.value);
    this.A = this.at.map((a) => a.array);
    this.an = true;
  },
  // art: knall, staub, flamme. gr: Kantenlänge des Bildes in m (der Feuerball füllt etwa drei Viertel davon)
  zeigen(art, x, y, z, gr, dauer, feuer, rauch, deck = 1) {
    if (!this.an) return false;
    if (this.list.length >= this.cap) return true; // voll: lieber einer weniger als ein Ruckler
    const f = this.pool.pop() || { a: null, x: 0, y: 0, z: 0, gr: 1, t: 0, T: 1, fr: 0, fg: 0, fb: 0, sp: 1, rr: 0, rg: 0, rb: 0, deck: 1, dreh: 0, d: 0, vx: 0, vz: 0 };
    f.a = FILM_ARTEN[art]; f.x = x; f.y = y; f.z = z; f.gr = gr; f.t = 0; f.T = dauer;
    f.fr = feuer[0]; f.fg = feuer[1]; f.fb = feuer[2]; f.sp = fxZufall() < 0.5 ? -1 : 1;
    f.rr = rauch[0]; f.rg = rauch[1]; f.rb = rauch[2]; f.deck = deck;
    f.dreh = art === 'flamme' ? 0 : (fxZufall() - 0.5) * 0.7; f.vx = f.vz = 0;
    this.list.push(f);
    return true;
  },
  // Explosion mit Radius r (ton: Feuer, Magie, Gift, Eis – siehe GLUT_FARBEN). Zwei fast gleichzeitig an derselben Stelle sind eine
  knall(x, y, z, r, klein, ton = 0) {
    if (!this.an) return false;
    for (const f of this.list) if (f.a === FILM_ARTEN.knall && f.t < 0.1 && (f.x - x) ** 2 + (f.z - z) ** 2 < r * r * 0.25) return true;
    const K = Klar.w, [kg, kt, kd, kmax] = K.knall;
    let n = 0; for (const f of this.list) if (f.a === FILM_ARTEN.knall) n++;
    if (n >= K.filme) return true; // genug auf einmal: Ring und Funken zeigen den Rest
    Netz.blitz(x, y + 0.8, z, 2.5 + r * 2.1, GLUT_FARBEN[ton], (klein ? 3 : 6) * K.licht, klein ? 0.24 : 0.42); // beleuchtet kurz die Umgebung (lichtnetz.js)
    // Im Gedränge (viele Bomben auf einmal) kleiner, kürzer und dünner: Der Held bleibt zu sehen. Dunkle Karten bringen
    // eigene Werte für den Rauch mit (maps.js, rauch: Dauer, Deckung, Helligkeit), sonst stünde er dort als schwarzer Fleck
    const voll = clamp((this.list.length - 6) / 14, 0, 1), [dauer, deck, hell] = (W.look && W.look.rauch) || RAUCH_NORMAL, f = RAUCH_FARBEN[ton];
    for (let i = 0; i < 3; i++) _rauchF[i] = f[i] * hell;
    const gr = Math.min(kmax, r * (klein ? 2.3 : 2.7) * kg) * (1 - 0.35 * voll), c = W.camera.position;
    // Direkt vor der Kamera füllt sie sonst den ganzen Schirm: dort dünner
    const nah = K.reif ? clamp((Math.hypot(x - c.x, y - c.y, z - c.z) - gr * 0.5) / (gr * 1.1), 0.2, 1) : 1;
    return this.zeigen('knall', x, y + Math.min(r, gr * 0.5) * 0.42, z, gr, ((klein ? 0.62 : 0.86) + r * 0.07) * kt * dauer * (1 - 0.4 * voll), GLUT_FARBEN[ton], _rauchF, 0.96 * kd * nah * deck * (1 - 0.45 * voll));
  },
  // Staub rundum am Boden: n Wolken, die nach außen ziehen (Landungen, Stampfer, einstürzende Brocken)
  staub(x, z, r, n, farbe, dauer = 0.9, groesse = 1.4, deck = 0.85) {
    if (!this.an) return false;
    const a0 = fxZufall() * TAU;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * TAU, d = n > 1 ? r * 0.55 : 0, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d, gr = r * groesse * fxRand(0.88, 1.14);
      if (!this.zeigen('staub', px, groundHeight(px, pz) + gr * 0.24, pz, gr, dauer * fxRand(0.85, 1.15), _null, farbe, deck)) return false;
      const f = this.list[this.list.length - 1];
      if (n > 1 && f && f.a === FILM_ARTEN.staub && f.t === 0) { f.vx = Math.sin(a) * r * 0.5; f.vz = Math.cos(a) * r * 0.5; }
    }
    return true;
  },
  // Eine lodernde Flamme nur für dieses Bild (brennende Gegner, Feuerspur, Meteor). ph: eigener Takt, k: Stärke 0…1
  flamme(x, y, z, gr, ph = 0, k = 1, f = FEUER) {
    if (!this.an || this.nF >= this.maxF) return false;
    const [O, B, F, R] = this.A, q = this.nF++ * 4, u = (this.zeit * 17 + Math.abs(ph) * 5.3) % 16, i0 = u | 0;
    O[q] = x; O[q + 1] = y; O[q + 2] = z; O[q + 3] = gr;
    B[q] = 48 + i0; B[q + 1] = 48 + ((i0 + 1) & 15); B[q + 2] = u - i0; B[q + 3] = 0;
    F[q] = f[0]; F[q + 1] = f[1]; F[q + 2] = f[2]; F[q + 3] = ((ph * 7) & 1) ? -k : k;
    R[q] = 0.3; R[q + 1] = 0.28; R[q + 2] = 0.27; R[q + 3] = 0.3 * k;
    return true;
  },
  // Dauerfeuer der Karte (Fackeln, Lagerfeuer): einmal beim Bau der Welt anmelden, gezeichnet werden die nahen
  feuerstelle(x, y, z, gr) { this.dauer.push({ x, y, z, gr, f: FEUER, ph: this.dauer.length * 1.37 }); },
  leeren() { while (this.list.length) this.pool.push(this.list.pop()); this.nF = 0; },
  jeBild(dt, echt) {
    if (!this.an) return;
    this.zeit += echt;
    const L = this.list, cam = W.camera.position;
    for (let i = L.length - 1; i >= 0; i--) {
      const f = L[i];
      f.t += dt;
      if (f.t >= f.T) { this.pool.push(f); L[i] = L[L.length - 1]; L.pop(); continue; }
      if (f.vx || f.vz) { const k = Math.exp(-f.t * 5) * dt; f.x += f.vx * k * 4; f.z += f.vz * k * 4; }
      f.d = (f.x - cam.x) ** 2 + (f.y - cam.y) ** 2 + (f.z - cam.z) ** 2;
    }
    // von hinten nach vorn (kurze, fast sortierte Liste: Einfügen genügt)
    for (let i = 1; i < L.length; i++) { const f = L[i]; let k = i - 1; while (k >= 0 && L[k].d < f.d) { L[k + 1] = L[k]; k--; } L[k + 1] = f; }
    for (const s of this.dauer) {
      const d2 = (s.x - cam.x) ** 2 + (s.z - cam.z) ** 2;
      if (d2 < 48 * 48) this.flamme(s.x, s.y, s.z, s.gr, s.ph, clamp((48 - Math.sqrt(d2)) / 8, 0, 1), s.f);
    }
    const [O, B, F, R] = this.A;
    let n = this.nF;
    this.nF = 0;
    for (const f of L) {
      if (n >= this.cap) break;
      const q = n++ * 4, a = f.a, u = (f.t / f.T) * (a[1] - 1), i0 = u | 0;
      O[q] = f.x; O[q + 1] = f.y; O[q + 2] = f.z; O[q + 3] = f.gr;
      B[q] = a[0] + i0; B[q + 1] = a[0] + Math.min(i0 + 1, a[1] - 1); B[q + 2] = u - i0; B[q + 3] = f.dreh;
      F[q] = f.fr; F[q + 1] = f.fg; F[q + 2] = f.fb; F[q + 3] = f.sp;
      R[q] = f.rr; R[q + 1] = f.rg; R[q + 2] = f.rb; R[q + 3] = f.deck * clamp((1 - f.t / f.T) * 5, 0, 1);
    }
    this.mesh.geometry.instanceCount = n; this.mesh.visible = n > 0;
    if (n) for (const a of this.at) { a.updateRange.offset = 0; a.updateRange.count = n * 4; a.needsUpdate = true; }
  },
};
const _null = [0, 0, 0];

// ---------- Was im Spiel passiert ----------
const staubFarbe = () => (W.look && W.look.dust) || _dustDef;
// Explosion (explode, bomberBlast): Feuerball, Brandfleck, verbranntes Gras. true: Der Film läuft, dann genügt wenig alter Rauch
function knallBild(x, y, z, r, klein, ton = 0) {
  Biege.stoss(x, z, r * 2.2, klein ? 3.5 : 6.5); // Gras und Büsche biegen sich weg
  if (ton) Spuren.setzen('riss', x, z, r * 0.8, { glut: 1, ton, dauer: 9 });
  else if (klein) Spuren.setzen('brand', x, z, r * 0.72, { deck: 0.6, dauer: 7, glut: 0.7 });
  else Spuren.brand(x, z, r * 0.92);
  return Film.knall(x, y, z, r, klein, ton);
}
// Etwas Schweres kracht auf den Boden (Boss, Felsbrocken, Erdbeben): Risse und eine Staubwolke rundum
function krachen(x, z, r, wolken, o, staub = 1) {
  Biege.stoss(x, z, r * 1.9, 5.5);
  Spuren.setzen('riss', x, z, r, o);
  return Film.staub(x, z, r * 1.05 * staub, wolken, staubFarbe(), 0.95 * (0.5 + staub * 0.5));
}
// Boss landet, stampft oder fällt. Schleim hinterlässt eine Pfütze in seiner Farbe, beim Endboss glühen die Risse
const schleimSpur = (b) => ({ farbe: b.def.boden || [0.27, 0.66, 0.2], dauer: 16, deck: 0.8 }), RISS_GLUT = { glut: 1.1, relief: 3 };
function bossKrachen(b, k, wolken, staub = 1) {
  const r = b.r * k, art = b.def.model;
  if (art === 'slimeKing') { Spuren.setzen('klecks', b.x, b.z, r, schleimSpur(b)); return Film.staub(b.x, b.z, r * staub, wolken, staubFarbe(), 0.9); }
  return krachen(b.x, b.z, r, wolken, art === 'finalBoss' ? RISS_GLUT : art === 'witch' ? { glut: 0.9, ton: 1 } : _leer, staub);
}
// Bosse zu Fuß: bei jedem Auftreten ein Abdruck (Schleim: kleine Pfütze); die Hexe schwebt
function bossTritt(b, alt) {
  if (b.mv < 0.25 || b.def.hover || Math.floor(alt / Math.PI) === Math.floor(b.gait / Math.PI)) return;
  const slime = b.def.model === 'slimeKing';
  if (slime && b.mesh.userData.koerper) { if (!(Math.floor(b.gait / Math.PI) & 1)) return; b.landAt = G.time; } // ein Aufklatschen je Hüpfer
  Wucht.stampf(b.x, b.z, b.def.final ? 0.55 : 0.48, 9); // je näher, desto mehr zittert der Boden
  if (!Spuren.an) return;
  if (slime) { Spuren.setzen('klecks', b.x, b.z, b.r * 0.85, schleimSpur(b)); return; }
  const s = (Math.floor(b.gait / Math.PI) & 1 ? 1 : -1) * b.r * 0.36, a = b.vrot;
  Spuren.setzen('tritt', b.x + Math.cos(a) * s, b.z - Math.sin(a) * s, b.r * 0.42, { dreh: Math.PI - a - (b.quer || 0), farbe: Spuren.spurF && Spuren.spurF.farbe });
}
// Kettenblitz: kleiner Brandfleck mit blauer Glut; Giftpfützen der Hexe
const BLITZ_SPUR = { deck: 0.55, dauer: 6, glut: 1.2, ton: 3 }, GIFT_SPUR = { farbe: [0.2, 0.5, 0.08], dauer: 10 }, BEBEN_SPUR = { dauer: 5, deck: 0.8 };
// Weiche und fleischige Gegner hinterlassen einen Fleck in ihrer Farbe (ENEMY_LOOK: klecks), Elite-Gegner schlagen hart auf
function gegnerSpur(e) {
  if (!Spuren.an || !e.vis) return;
  const t = Spuren.uhr, k = e.look.klecks;
  if (e.elite) Spuren.setzen('riss', e.x, e.z, e.r * 1.7, { dauer: 10 });
  if (!k || (t - Spuren.zuletztKlecks < 0.12 && !e.elite)) return; // im Massengetümmel nicht jeder
  Spuren.zuletztKlecks = t;
  _spF.set(e.look.farbe).convertLinearToSRGB();
  Spuren.setzen('klecks', e.x, e.z, e.r * 1.55 * k, { farbe: [_spF.r * 0.72, _spF.g * 0.72, _spF.b * 0.72], dauer: e.r > 1 ? 12 : 8 });
}
