'use strict';
// ---------- Farbstimmung (Color Grading) ----------
// Wie beim Film: Das fertige Bild läuft durch eine Farbtafel (3D-LUT, 16 × 16 × 16 Farben). Sie wird beim Laden der
// Karte aus wenigen Reglern berechnet: Farbstich getrennt für Schatten und Lichter, Kontrastkurve, Sättigung und
// einzelne Farbbereiche (Grün, Himmel, Feuer …) für sich. Dazu kommen Stimmungen, die weich ein- und ausgeblendet werden:
// Zwischenboss, Endboss, wenig Leben, Sieg, Niederlage. Gemischt wird auf dem Prozessor, die Grafikkarte braucht je
// Bildpunkt nur einen einzigen Zugriff. Hoch: im letzten Durchgang (Post.comp) oder in der Hochrechnung, Mittel: in der
// Hochrechnung. Niedrig hat keinen solchen Durchgang und bleibt, wie es ist.
//   tief/hoch  Farbstich für Schatten/Lichter (wird addiert)   satt  Sättigung   kurve  Kontrast 0…1
//   farben     [Farbwinkel 0–360, Breite, Drehung, Sättigung ×, Helligkeit ×]
const FARBTON_KARTEN = {
  hills: { tief: [-0.01, 0.006, 0.024], hoch: [0.03, 0.014, -0.02], satt: 1, kurve: 0.14, farben: [[120, 50, -16, 0.72, 0.95], [205, 40, -6, 0.96, 1]] },
  autumn: { tief: [0.014, -0.012, 0.042], hoch: [0.026, 0.012, -0.02], satt: 1, kurve: 0.1, farben: [[8, 26, 7, 0.8, 1], [36, 26, 2, 0.92, 1.02], [120, 50, -26, 0.62, 0.92]] },
  moor: { tief: [-0.01, 0.006, 0.02], hoch: [0.022, 0.016, -0.006], satt: 1.02, kurve: 0.05, farben: [[240, 34, -20, 0.8, 1.04], [30, 30, -2, 1.2, 1.06], [105, 34, 0, 1.16, 1.05]] },
  frost: { tief: [-0.014, 0.0, 0.024], hoch: [0.018, 0.008, -0.008], satt: 1, kurve: 0.16, farben: [[218, 45, -8, 0.8, 0.98], [25, 35, 2, 1.2, 1.03]] },
  // Dämonische Ebene (ebene.js): alles kippt nach Ruß und Glut, Grün und Blau sterben ab. Farbton.karte('daemon')
  daemon: { tief: [0.012, -0.008, 0.014], hoch: [0.03, 0.004, -0.018], satt: 1, kurve: 0.26, farben: [[120, 60, -58, 0.5, 0.8], [220, 55, 40, 0.6, 0.9], [14, 34, 3, 0.86, 1.03]] },
};
const FARBTON_STIMMUNG = {
  boss: { tief: [0.014, -0.012, 0.012], hoch: [0.026, 0.004, -0.014], satt: 0.94, kurve: 0.3, farben: [[10, 35, 0, 1.2, 1.04]] },
  endboss: { tief: [0.028, -0.022, 0.034], hoch: [0.034, -0.006, 0.006], satt: 0.9, kurve: 0.36, farben: [[330, 50, 0, 1.24, 1.05], [110, 50, 12, 0.72, 0.94]] },
  not: { tief: [0.03, -0.014, -0.012], hoch: [0.022, -0.004, -0.008], satt: 0.52, kurve: 0.26, farben: [[0, 32, 0, 1.75, 1.04]] },
  sieg: { tief: [0.03, 0.012, -0.01], hoch: [0.05, 0.024, -0.024], satt: 1.03, kurve: 0.05, farben: [[42, 32, 0, 1.12, 1.04], [100, 45, -6, 0.9, 1]] },
  tod: { tief: [0.0, 0.004, 0.02], hoch: [-0.01, 0.0, 0.012], satt: 0.16, kurve: 0.24, farben: [] },
};
const FARBTON_N = 16;
const Farbton = {
  an: false, inSchaerfe: false, tex: null, basis: null, tafeln: {}, w: {}, ziel: {}, stand: '', letzte: 0,
  uLut: { value: null },
  waehlen() {
    this.an = GFX.hq && (Schaerfe.an || GFX.bloom) && typeof WebGL2RenderingContext !== 'undefined';
    this.inSchaerfe = this.an && Schaerfe.an;
    if (!this.an) return;
    this.tex = new THREE.Data3DTexture(new Uint8Array(FARBTON_N ** 3 * 4), FARBTON_N, FARBTON_N, FARBTON_N);
    Object.assign(this.tex, { format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, unpackAlignment: 4 });
    this.uLut.value = this.tex;
    for (const k in FARBTON_STIMMUNG) { this.w[k] = 0; this.ziel[k] = 0; }
  },
  // Eine Farbe (0…1, wie auf dem Bildschirm) durch die Regler schicken
  farbe(c, S) {
    let [r, g, b] = c;
    const lum = () => r * 0.299 + g * 0.587 + b * 0.114, st = (a, e, x) => { const t = clamp((x - a) / (e - a), 0, 1); return t * t * (3 - 2 * t); };
    // einzelne Farbbereiche: Winkel im Farbkreis; graue Farben haben keinen
    for (const [mitte, breite, dreh, satt, hell] of S.farben) {
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
      if (d < 0.02) continue;
      const h = 60 * (mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4);
      const ab = Math.abs(((h - mitte + 540) % 360) - 180), k = st(breite, breite * 0.35, ab) * st(0.02, 0.2, d);
      if (k <= 0) continue;
      const h2 = (h + dreh * k + 360) % 360, s2 = d * (1 + (satt - 1) * k), m2 = (mx + mn) * 0.5 * (1 + (hell - 1) * k), x = h2 / 60;
      const f = (n) => clamp(Math.abs(((x + n) % 6) - 3) - 1, 0, 1) - 0.5;
      r = m2 + f(0) * s2; g = m2 + f(4) * s2; b = m2 + f(2) * s2;
    }
    let l = lum();
    const schatten = 1 - st(0.02, 0.5, l), licht = st(0.42, 0.95, l), rand = clamp(l * 12, 0, 1) * clamp((1 - l) * 9, 0, 1); // Schwarz bleibt schwarz, Weiß weiß
    r += (S.tief[0] * schatten + S.hoch[0] * licht) * rand; g += (S.tief[1] * schatten + S.hoch[1] * licht) * rand; b += (S.tief[2] * schatten + S.hoch[2] * licht) * rand;
    l = lum();
    r = l + (r - l) * S.satt; g = l + (g - l) * S.satt; b = l + (b - l) * S.satt;
    const kv = (x) => { x = clamp(x, 0, 1); return x + (x * x * (3 - 2 * x) - x) * S.kurve; };
    return [kv(r), kv(g), kv(b)];
  },
  tafel(S, basis) {
    const n = FARBTON_N, o = new Float32Array(n * n * n * 3);
    for (let i = 0, z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++, i += 3) {
      const c = this.farbe(basis ? [basis[i], basis[i + 1], basis[i + 2]] : [x / (n - 1), y / (n - 1), z / (n - 1)], S);
      o[i] = c[0]; o[i + 1] = c[1]; o[i + 2] = c[2];
    }
    return o;
  },
  karte(id) {
    if (!this.an) return;
    this.basis = this.tafel(FARBTON_KARTEN[id] || FARBTON_KARTEN.hills);
    for (const k in FARBTON_STIMMUNG) this.tafeln[k] = this.tafel(FARBTON_STIMMUNG[k], this.basis);
    this.stand = '';
  },
  // Welche Stimmung passt gerade?
  lage() {
    const Z = this.ziel, spiel = G && (App.state === 'playing' || App.state === 'paused' || App.state === 'choice' || App.state === 'ending' || App.state === 'over' || App.state === 'gefallen');
    for (const k in Z) Z[k] = 0;
    if (!spiel) return;
    if (App.state === 'ending' || App.state === 'over' || App.state === 'gefallen') { Z[G.gefallen ? 'tod' : 'sieg'] = 1; return; }
    for (const b of G.bosses) if (b.alive) Z[b.def.final ? 'endboss' : 'boss'] = b.enraged || b.def.final ? 1 : 0.75;
    const hp = G.player.hp / Math.max(1, G.stats.maxHp);
    if (hp < 0.35) Z.not = clamp((0.35 - hp) / 0.2, 0, 0.85);
  },
  jeBild() {
    if (!this.an || !this.basis) return;
    this.lage();
    const dt = clamp((App.lastT - this.letzte) / 1000 || 0, 0, 0.1); this.letzte = App.lastT;
    let key = '';
    for (const k in this.w) {
      const d = this.ziel[k] - this.w[k], v = k === 'not' ? 3 : 1.4;
      this.w[k] = Math.abs(d) < 0.004 ? this.ziel[k] : this.w[k] + d * Math.min(1, dt * v);
      key += Math.round(this.w[k] * 250) + ',';
    }
    if (key === this.stand) return;
    this.stand = key;
    const o = this.tex.image.data, B = this.basis, L = Object.keys(this.w).filter((k) => this.w[k] > 0.002);
    for (let i = 0, j = 0; i < B.length; i += 3, j += 4) {
      let r = B[i], g = B[i + 1], b = B[i + 2];
      for (const k of L) { const T = this.tafeln[k], w = this.w[k]; r += (T[i] - r) * w; g += (T[i + 1] - g) * w; b += (T[i + 2] - b) * w; }
      o[j] = r * 255 + 0.5; o[j + 1] = g * 255 + 0.5; o[j + 2] = b * 255 + 0.5; o[j + 3] = 255;
    }
    this.tex.needsUpdate = true;
  },
};
// Mitte der ersten bis Mitte der letzten Zelle; das Rauschen verhindert Farbstufen
const FARBTON_GLSL = `
  precision mediump sampler3D; uniform sampler3D uLut;
  vec3 farbton(vec3 c) {
    c = texture(uLut, clamp(c, 0.0, 1.0) * ${((FARBTON_N - 1) / FARBTON_N).toFixed(6)} + ${(0.5 / FARBTON_N).toFixed(6)}).rgb;
    return c + (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }`;
