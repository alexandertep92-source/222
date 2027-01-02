'use strict';
// Arschhero – Wind und Biegung.
//
//   Wind    ein gemeinsamer Wind für alles, was wächst: Breite Böen ziehen in Windrichtung über die Karte. Bäume, Büsche,
//           Schilf und Gras rechnen im Shader dieselbe Formel (WIND_GLSL) und neigen sich deshalb nacheinander, so wie
//           die Böe über sie hinwegläuft. Wind.boe(x, z) gibt denselben Wert für den Prozessor.
//   Biege   ein kleines Gitter um die Spielfigur (Mittel und Hoch): Held und Gegner drücken Gras und Büsche zur Seite,
//           Explosionen stoßen sie weg. Jede Zelle ist eine Feder und schwingt danach zurück. Der Vertex-Shader liest
//           das Gitter als Textur (BIEGE_GLSL). Nur Optik, keine Spielregel hängt daran.

const WIND_GLSL = `
  uniform vec4 uWind; // Richtung x/z, Grundwind, Stärke der Böen
  float boe(vec2 p, float t) {
    float a = dot(p, uWind.xy), b = dot(p, vec2(-uWind.y, uWind.x));
    float s = sin(a * 0.1 - t * 1.05 + 1.7 * sin(b * 0.055 + t * 0.11)) * 0.5 + 0.5;
    return s * s * (0.3 + 0.7 * (sin(a * 0.037 - t * 0.41 + b * 0.029) * 0.5 + 0.5));
  }
`;
// Wiegen in drei Lagen (addWind in gfx.js, Schattenwurf in world.js). Braucht wp (Fuß in der Welt), position, aWind, uTime und
// uFar.z (Stärke); ergibt zug (Meter in der Welt) und zittern (Meter entlang der Normale)
const WIND_WIEGEN = `
        float bo = boe(wp, uTime) * uWind.w, hgt = max(position.y - 0.4, 0.0);
        // Stamm: neigt sich in der Böe mit dem Wind und wippt darin
        float neig = uWind.z * 0.5 + bo * 1.35 + (0.22 + 0.5 * bo) * sin(uTime * 1.9 + wp.x * 0.7 + wp.y * 0.9);
        vec3 zug = vec3(uWind.x, 0.0, uWind.y) * (neig * uFar.z * hgt * (0.5 + 0.12 * hgt));
        // Äste: jeder in seinem Takt, vor allem auf und ab
        float takt = uTime * 2.3 + aWind.y * 6.2832 + wp.x * 0.5, ast = aWind.x * (0.22 + 1.1 * bo) * min(uFar.z * 2.6, 0.1);
        zug += vec3(uWind.x, 0.0, uWind.y) * (ast * 1.7 * sin(takt * 0.8)) + vec3(-uWind.y, 0.0, uWind.x) * (ast * 1.2 * cos(takt * 0.67));
        zug.y += ast * 1.6 * sin(takt);
        // Blätter: zittern an der Spitze
        float zittern = aWind.z * (0.012 + 0.045 * bo) * sin(uTime * (6.0 + 4.0 * aWind.w) + aWind.w * 40.0 + position.x * 3.0);`;
const Wind = {
  u: { value: new THREE.Vector4(0.86, 0.51, 0.35, 1) },
  boe(x, z, t = GFX.time) {
    const w = this.u.value, a = x * w.x + z * w.y, b = z * w.x - x * w.y;
    const s = Math.sin(a * 0.1 - t * 1.05 + 1.7 * Math.sin(b * 0.055 + t * 0.11)) * 0.5 + 0.5;
    return s * s * (0.3 + 0.7 * (Math.sin(a * 0.037 - t * 0.41 + b * 0.029) * 0.5 + 0.5)) * w.w;
  },
  // L.wind: Richtung in Grad, Grundwind, Stärke der Böen
  karte(L) {
    const w = L.wind || { grad: 30, ruhe: 0.35, boe: 1 }, a = w.grad / 180 * Math.PI;
    this.u.value.set(Math.cos(a), Math.sin(a), w.ruhe, w.boe);
  },
};

const BIEGE_N = 64, BIEGE_ZELLE = 0.6, BIEGE_WEIT = BIEGE_N * BIEGE_ZELLE;
// xy: wohin die Spitze gedrückt wird (Meter in der Welt, höchstens 1), z: wie flach (0…1)
const BIEGE_GLSL = `
  uniform sampler2D uBiege; uniform vec2 uBiegeM;
  vec3 biege(vec2 p) {
    vec2 d = abs(p - uBiegeM);
    float r = 1.0 - smoothstep(${(BIEGE_WEIT / 2 - 5).toFixed(1)}, ${(BIEGE_WEIT / 2 - 1.2).toFixed(1)}, max(d.x, d.y));
    if (r <= 0.0) return vec3(0.0);
    vec3 t = textureLod(uBiege, p * ${(1 / BIEGE_WEIT).toFixed(7)}, 0.0).xyz * 255.0;
    return vec3((t.xy - 128.0) / 127.0, t.z / 255.0) * r;
  }
`;
const Biege = {
  an: false, uM: { value: new THREE.Vector2(0, 0) }, uT: { value: null }, tex: null, mx: 1e9, mz: 1e9, zeit: 0, wach: false,
  init() {
    this.an = GFX.hq;
    if (!this.an) return;
    const n = BIEGE_N * BIEGE_N;
    this.px = new Float32Array(n); this.pz = new Float32Array(n); this.vx = new Float32Array(n); this.vz = new Float32Array(n); this.fl = new Float32Array(n);
    this.bild = new Uint8Array(n * 4);
    for (let i = 0; i < n; i++) { this.bild[i * 4] = this.bild[i * 4 + 1] = 128; this.bild[i * 4 + 3] = 255; }
    const t = this.tex = new THREE.DataTexture(this.bild, BIEGE_N, BIEGE_N, THREE.RGBAFormat, THREE.UnsignedByteType);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.uT.value = t;
  },
  leeren() { if (this.an) for (const a of [this.px, this.pz, this.vx, this.vz, this.fl]) a.fill(0); this.wach = this.neu = this.an; },
  // Ein Kreis drückt alles nach außen und nieder (Figur steht oder läuft darin)
  druck(x, z, r, kraft) {
    const R = r + 0.6, x0 = Math.ceil((x - R) / BIEGE_ZELLE - 0.5), x1 = Math.floor((x + R) / BIEGE_ZELLE - 0.5), z0 = Math.ceil((z - R) / BIEGE_ZELLE - 0.5), z1 = Math.floor((z + R) / BIEGE_ZELLE - 0.5);
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const dx = (i + 0.5) * BIEGE_ZELLE - x, dz = (j + 0.5) * BIEGE_ZELLE - z, d = Math.sqrt(dx * dx + dz * dz);
      if (d >= R) continue;
      const o = (j & (BIEGE_N - 1)) * BIEGE_N + (i & (BIEGE_N - 1)), w = Math.min(1, (R - d) / 0.6) * kraft, ux = dx / (d + 0.05), uz = dz / (d + 0.05);
      const jetzt = this.px[o] * ux + this.pz[o] * uz;
      if (jetzt < w) { const m = (w - jetzt) * 0.45; this.px[o] += ux * m; this.pz[o] += uz * m; this.vx[o] *= 0.7; this.vz[o] *= 0.7; }
      if (this.fl[o] < w) this.fl[o] += (w - this.fl[o]) * 0.4;
    }
    this.wach = true;
  },
  // Druckwelle: stößt bis zum Abstand r nach außen, danach schwingt alles zurück
  stoss(x, z, r, kraft) {
    if (!this.an) return;
    r = Math.min(r, BIEGE_WEIT / 2 - 1);
    if (Math.abs(x - this.uM.value.x) > BIEGE_WEIT / 2 + r || Math.abs(z - this.uM.value.y) > BIEGE_WEIT / 2 + r) return;
    const x0 = Math.max(this.mx, Math.floor((x - r) / BIEGE_ZELLE)), x1 = Math.min(this.mx + BIEGE_N - 1, Math.floor((x + r) / BIEGE_ZELLE));
    const z0 = Math.max(this.mz, Math.floor((z - r) / BIEGE_ZELLE)), z1 = Math.min(this.mz + BIEGE_N - 1, Math.floor((z + r) / BIEGE_ZELLE));
    for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
      const dx = (i + 0.5) * BIEGE_ZELLE - x, dz = (j + 0.5) * BIEGE_ZELLE - z, d = Math.sqrt(dx * dx + dz * dz);
      if (d >= r) continue;
      const o = (j & (BIEGE_N - 1)) * BIEGE_N + (i & (BIEGE_N - 1)), t = 1 - d / r, w = kraft * t * (2 - t) / (d + 0.3);
      this.vx[o] += dx * w; this.vz[o] += dz * w; this.fl[o] = Math.min(1, this.fl[o] + t * 0.5);
    }
    this.wach = true;
  },
  // Einmal je Bild vor dem Zeichnen: Fenster nachziehen, Figuren eindrücken, Federn rechnen, Textur füllen
  jeBild(x, z) {
    if (!this.an) return;
    const N = BIEGE_N, M = N - 1, mx = Math.floor(x / BIEGE_ZELLE) - N / 2, mz = Math.floor(z / BIEGE_ZELLE) - N / 2;
    this.uM.value.set(x, z);
    const dt = Math.min(Math.max(GFX.time - this.zeit, 0), 0.05);
    this.zeit = GFX.time;
    if (mx !== this.mx || mz !== this.mz) {
      // Neu ins Fenster gekommene Zeilen und Spalten sind noch in Ruhe
      if (Math.abs(mx - this.mx) >= N || Math.abs(mz - this.mz) >= N) this.leeren();
      else {
        for (let i = Math.min(mx, this.mx); i < Math.max(mx, this.mx); i++) for (let j = 0, s = i & M; j < N; j++) this.ruhe(j * N + s);
        for (let j = Math.min(mz, this.mz); j < Math.max(mz, this.mz); j++) for (let i = 0, s = (j & M) * N; i < N; i++) this.ruhe(s + i);
      }
      this.mx = mx; this.mz = mz;
    }
    if (dt > 0 && typeof G !== 'undefined' && G && G.player) {
      const W2 = BIEGE_WEIT / 2 - 1.4, p = G.player;
      if (p.y === undefined || p.y - groundHeight(p.x, p.z) < 0.9) this.druck(p.x, p.z, 0.45, 0.85);
      for (const e of G.enemies) {
        if (e.def.fly || e.ay > 0.5 || Math.abs(e.x - x) > W2 || Math.abs(e.z - z) > W2) continue;
        this.druck(e.x, e.z, Math.min(e.r || 0.5, 2.6) * 0.8, 0.75);
      }
    }
    if (!this.wach) return;
    const { px, pz, vx, vz, fl, bild } = this, ab = Math.exp(-dt * 1.7);
    let wach = false;
    for (let o = 0, q = 0; o < N * N; o++, q += 4) {
      let x = px[o], z = pz[o], a = vx[o], b = vz[o], f = fl[o];
      if (x === 0 && z === 0 && a === 0 && b === 0 && f === 0) { bild[q] = bild[q + 1] = 128; bild[q + 2] = 0; continue; }
      // Feder mit etwa 1,6 Schwingungen je Sekunde, deutlich gedämpft
      a += (-100 * x - 5.5 * a) * dt; b += (-100 * z - 5.5 * b) * dt; x += a * dt; z += b * dt; f *= ab;
      const l = x * x + z * z;
      if (l > 1) { const s = 1 / Math.sqrt(l); x *= s; z *= s; a *= 0.6; b *= 0.6; }
      if (l < 1e-5 && a * a + b * b < 1e-3 && f < 0.004) x = z = a = b = f = 0; else wach = true;
      px[o] = x; pz[o] = z; vx[o] = a; vz[o] = b; fl[o] = f;
      bild[q] = 128 + x * 127; bild[q + 1] = 128 + z * 127; bild[q + 2] = f * 255;
    }
    this.wach = wach;
    this.tex.needsUpdate = true;
  },
  ruhe(o) { this.px[o] = this.pz[o] = this.vx[o] = this.vz[o] = this.fl[o] = 0; this.wach = true; },
};
