'use strict';
// Arschhero – Farbrampe (Ramp Shading): Der Weg vom Schatten ins Licht ist gemalt statt gerechnet.
//
// Üblicherweise wird eine Fläche einfach heller, je mehr sie zur Sonne zeigt. Hier schlägt der Shader den Winkel in
// einer kleinen Tafel nach: eine Zeile je Stoffgruppe (Boden, Stein, Laub, Holz, Haut, Stoff, Metall, Durchscheinendes),
// links der abgewandte Teil, rechts das volle Licht. Darin stehen Schattenfarbe, ein klarer Halbton und das Licht der
// Karte – Haut wird im Halbton rötlich, Metall schaltet hart um, Laub bleibt weich. Geworfene Schatten laufen durch
// dieselbe Tafel: Ihr Rand bekommt den Halbton, ihr Inneres die Schattenfarbe der Karte. Die Tafel wird beim
// Kartenwechsel neu gemalt (Rampe.karte), die Programme bleiben dieselben.
//   Farbe  Licht der Sonne an dieser Stelle (geteilt durch RAMPE_MAX)
//   Alpha  wie stark die eigene Farbe hier satter wird (Saum zwischen Licht und Schatten)
// Mittel und Hoch: eine Abfrage je Bildpunkt (surface.js, RE_Direct_Stil). Niedrig: dieselbe Stufe als kurze Formel im
// einfachen Lichtmodell (Rampe.niedrig), ohne Textur.
const RAMPE_B = 64, RAMPE_MAX = 1.35, RAMPE_TIEF = -0.3; // Breite der Tafel, größter Wert, Kosinus im geworfenen Schatten
// [erste Stufe: Ort, Weite · Halbton: Helligkeit · zweite Stufe: Ort, Weite · volles Licht · Aufhellung der abgewandten
//  Seite · Sattheit am Saum · Farbton des Halbtons × r, g, b]. Orte: Kosinus des Winkels zur Sonne, −1 … 1
const RAMPE_ZEILEN = {
  boden:  [0.10, 0.30, 0.46, 0.46, 0.34, 1.00, 0.50, 0.22, 1, 1, 1],
  fels:   [0.08, 0.10, 0.40, 0.42, 0.12, 0.94, 0.80, 0.34, 1, 1, 1],
  laub:   [-0.22, 0.26, 0.40, 0.34, 0.22, 0.96, 0.90, 0.55, 0.98, 1.05, 0.80],
  holz:   [0.06, 0.12, 0.42, 0.40, 0.16, 0.94, 0.70, 0.55, 1.05, 0.97, 0.90],
  haut:   [0.02, 0.10, 0.46, 0.38, 0.14, 0.95, 0.90, 0.75, 1.10, 0.94, 0.90],
  stoff:  [0.00, 0.14, 0.44, 0.42, 0.20, 0.94, 0.80, 0.60, 1.02, 0.98, 1.00],
  metall: [0.10, 0.08, 0.34, 0.50, 0.09, 1.00, 0.95, 0.30, 0.98, 1.00, 1.04],
  weich:  [-0.20, 0.30, 0.56, 0.40, 0.30, 0.96, 1.00, 0.45, 1, 1, 1],
};
// Welche Stoffe (SURF_ARTEN in surface.js) in welcher Zeile stehen; alles andere: stoff
const RAMPE_STOFFE = {
  fels: 'fels mauer knochen dach kuerbis', laub: 'nadeln blaetter halm blatt moos pilz', holz: 'rinde brett griff leder', haut: 'haut fell haar',
  metall: 'eisen gold stahl panzer juwel auge', weich: 'gelee geist eis schnee glut leuchtpilz',
};
// Farben je Karte: Schatten (füllt die abgewandte Seite), Halbton, Licht
const RAMPE_KARTEN = {
  hills:  { schatten: [0.13, 0.15, 0.24], halb: [1.16, 0.92, 0.68], licht: [1.03, 1.00, 0.93] },
  autumn: { schatten: [0.22, 0.12, 0.26], halb: [1.20, 0.84, 0.62], licht: [1.05, 0.99, 0.88] },
  moor:   { schatten: [0.05, 0.17, 0.20], halb: [0.70, 1.04, 1.02], licht: [0.98, 1.02, 1.00] },
  frost:  { schatten: [0.10, 0.18, 0.34], halb: [0.74, 0.92, 1.20], licht: [1.03, 1.00, 0.96] },
  daemon: { schatten: [0.24, 0.04, 0.08], halb: [1.26, 0.60, 0.36], licht: [1.06, 0.96, 0.86] }, // für die dämonische Ebene
};
const Rampe = {
  an: false,
  uRampe: { value: null },
  schatten: [0, 0, 0], // so viel Sonnenlicht (je Farbe) füllt den Schatten auf dem Boden
  halb: { value: new THREE.Vector3(1, 1, 1) }, // Halbton des Bodens: Rand der Schatten auf dem Gras
  w: new Float32Array([1, 0.9, 0.75, 1]), // Niedrig: Farbe des Halbtons (Feld: gilt sofort für alle Materialien)
  zeilen: Object.keys(RAMPE_ZEILEN),
  // Nummer der Zeile eines Stoffs
  nr(stoff) {
    for (const z in RAMPE_STOFFE) if (RAMPE_STOFFE[z].split(' ').includes(stoff)) return this.zeilen.indexOf(z);
    return this.zeilen.indexOf('stoff');
  },
  init() {
    const n = this.zeilen.length, t = this.uRampe.value = new THREE.DataTexture(new Uint8Array(RAMPE_B * n * 4), RAMPE_B, n, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false;
    t.clone = function () { return this; }; // Uniform-Listen werden je Material kopiert – alle sollen dieselbe Tafel sehen
    this.an = true;
  },
  // Licht (r, g, b) und Sattheit einer Zeile Z beim Kosinus x, mit den Farben K der Karte
  punkt(Z, K, x, o) {
    const st = (a, b) => { const t = clamp((x - a + b) / (2 * b), 0, 1); return t * t * (3 - 2 * t); };
    const v = Z[2] * st(Z[0], Z[1]) + (1 - Z[2]) * st(Z[3], Z[4]), hell = v * Z[5] * (0.9 + 0.1 * Math.max(x, 0));
    const a = clamp((v - 0.3) / 0.62, 0, 1), k = a * a * (3 - 2 * a), dunkel = (1 - v) * Z[6] * (0.55 + 0.45 * clamp(-x * 1.4, 0, 1));
    for (let i = 0; i < 3; i++) o[i] = hell * (K.halb[i] * Z[8 + i] * (1 - k) + K.licht[i] * k) + K.schatten[i] * dunkel;
    o[3] = 4 * v * (1 - v) * Z[7];
    return o;
  },
  // Tafel für die Karte malen. Ebener Boden bleibt so hell, wie ihn Sonne und Bodenfarbe der Karte vorgeben
  karte(id, sonneY) {
    const K = RAMPE_KARTEN[id] || RAMPE_KARTEN.hills, o = [0, 0, 0, 0], hell = (q) => q[0] * 0.25 + q[1] * 0.6 + q[2] * 0.15;
    const mal = sonneY / hell(this.punkt(RAMPE_ZEILEN.boden, K, sonneY, o));
    this.punkt(RAMPE_ZEILEN.boden, K, RAMPE_TIEF, o);
    for (let c = 0; c < 3; c++) { this.schatten[c] = o[c] * mal; this.w[c] = K.halb[c]; }
    this.halb.value.fromArray(K.halb);
    if (!this.an) return;
    const d = this.uRampe.value.image.data;
    let q = 0;
    for (const z of this.zeilen) for (let i = 0; i < RAMPE_B; i++, q += 4) {
      this.punkt(RAMPE_ZEILEN[z], K, (i / (RAMPE_B - 1)) * 2 - 1, o);
      for (let c = 0; c < 3; c++) d[q + c] = clamp((o[c] * (z === 'boden' ? mal : 1)) / RAMPE_MAX, 0, 1) * 255 + 0.5;
      d[q + 3] = clamp(o[3], 0, 1) * 255 + 0.5;
    }
    this.uRampe.value.needsUpdate = true;
  },
  // Niedrig: die Stufe in das einfache Lichtmodell von three.js einsetzen (aus setupRenderer, vor dem ersten Material).
  // Schneller hell, dann eine ruhige Lichtfläche; der Halbton in der Farbe der Karte. Der Boden (RAMPE_BODEN) behält den
  // einfachen Verlauf
  niedrig() {
    const C = THREE.ShaderChunk, a = 'vec3 irradiance = dotNL * directLight.color;';
    if (GFX.hq || !C.lights_lambert_pars_fragment.includes(a)) return;
    C.lights_lambert_pars_fragment = 'uniform vec4 uRampeW;\n' + C.lights_lambert_pars_fragment.replace(a, `#ifdef RAMPE_BODEN
		vec3 irradiance = dotNL * directLight.color;
	#else
		float stufe = min( dotNL * 1.7, 1.0 );
		vec3 irradiance = directLight.color * ( stufe * 0.92 ) * mix( uRampeW.rgb, vec3( 1.0 ), stufe );
	#endif`);
    THREE.ShaderLib.lambert.uniforms.uRampeW = { value: this.w };
  },
};
// Für surface.js: Abfrage der Rampe; x: Kosinus zur Sonne, zeile: Ort der Zeile (0…1)
const RAMPE_GLSL = `
uniform mediump sampler2D uRampe;
vec4 rampe(float x, float zeile) {
  vec4 r = textureLod(uRampe, vec2(x * ${(0.5 - 0.5 / RAMPE_B).toFixed(6)} + 0.5, zeile), 0.0);
  r.rgb *= ${RAMPE_MAX.toFixed(2)};
  return r;
}
`;
