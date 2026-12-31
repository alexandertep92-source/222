// ===== Lichtnetz (Light Probes): Umgebungslicht als Gitter über der Karte =====
// Beim Laden der Karte wird auf einem Gitter (rund 2,5 m) berechnet, welches Licht dort außer der Sonne ankommt: was der
// Boden zurückwirft (Gras, Weg, Schnee, Wasser, Eis), wie viel Himmel unter Bäumen und in Mulden noch zu sehen ist und
// was Feuer, Laternen, Kristalle und Leuchtpilze in der Nähe beisteuern – samt Richtung. Figuren, Boden und Gras fragen
// das Gitter im Vertex-Shader ab (eine kleine Textur, kein weiteres Attribut), Bäume, Felsen und Ruinen bekommen das
// Ergebnis beim Bauen in ihre Farben gerechnet. Dazu kommen kurze Lichtblitze (Explosionen, Einschläge).
//
// Gitter (feld): Licht r, g, b · freier Himmel 0…1 · Richtung der Lampen x, z (mal Anteil) · Anteil der Lampen · Dichte
// des Waldes. In der Textur stehen zwei Tafeln übereinander: unten Licht (Quadratwurzel) und Himmel, oben Richtung,
// Anteil und Dichte.
const NETZ_N = 96, NETZ_HALB = 118, NETZ_MAX = 5, NETZ_BLITZE = 3;
const Netz = {
  an: false, feld: null, tex: null, ms: 0, blitze: [],
  uNetz: { value: null }, uFlacker: { value: 1 },
  uNetzB: { value: Array.from({ length: NETZ_BLITZE }, () => new THREE.Vector4(0, -999, 0, 1)) }, // Ort, 1 / Halbmesser²
  uNetzF: { value: Array.from({ length: NETZ_BLITZE }, () => new THREE.Vector3()) },
  // Einmal nach dem Renderer, vor dem ersten Material (setupRenderer)
  init(renderer) {
    this.an = renderer.capabilities.maxVertexTextures > 0;
    const d = new Uint8Array(NETZ_N * NETZ_N * 8);
    for (let i = 0; i < NETZ_N * NETZ_N; i++) { d[i * 4 + 3] = 255; d[(NETZ_N * NETZ_N + i) * 4] = d[(NETZ_N * NETZ_N + i) * 4 + 1] = 128; }
    const t = this.tex = new THREE.DataTexture(d, NETZ_N, NETZ_N * 2, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.uNetz.value = t;
    this.feld = new Float32Array(NETZ_N * NETZ_N * 8).fill(0);
  },
  // Aus finalizeDeco: Bäume (Deco.blobs), Leuchten (Deco.glows) und Lichtkreise (Deco.pools) der Karte stehen fest
  bauen() {
    const t0 = performance.now(), N = NETZ_N, L = W.look, F = this.feld, WL = CONFIG.WATER_LEVEL, zell = (NETZ_HALB * 2) / N;
    const ort = (i) => (i + 0.5) * zell - NETZ_HALB, H = this.hoehe || (this.hoehe = new Float32Array(N * N));
    const c = new THREE.Color(), so = new THREE.Color(L.sun.color).multiplyScalar(L.sun.power * GFX.sunDir.y * 0.19), hi = new THREE.Color(L.hemi.sky).multiplyScalar(L.hemi.power * 0.12);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) H[j * N + i] = groundHeight(ort(i), ort(j));
    const h = (i, j) => H[clamp(j, 0, N - 1) * N + clamp(i, 0, N - 1)];
    // Boden: Farbe mal Licht, das er zurückwirft; Mulden sehen weniger Himmel
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const k = (j * N + i) * 8, y = H[j * N + i], dx = h(i - 1, j) - h(i + 1, j), dz = h(i, j - 1) - h(i, j + 1);
        if (y < WL) c.setRGB(L.water.shallow[0], L.water.shallow[1], L.water.shallow[2]).lerp(_netzC.setRGB(L.water.deep[0], L.water.deep[1], L.water.deep[2]), smoothstep(WL, WL - 2, y));
        else groundColor(ort(i), y, ort(j), (2 * zell) / Math.hypot(dx, 2 * zell, dz), c);
        F[k] = c.r * (so.r + hi.r); F[k + 1] = c.g * (so.g + hi.g); F[k + 2] = c.b * (so.b + hi.b);
        const tief = (h(i - 3, j) + h(i + 3, j) + h(i, j - 3) + h(i, j + 3)) / 4 - y;
        F[k + 3] = 1 - clamp(tief * 0.05, 0, 0.22);
        F[k + 4] = F[k + 5] = F[k + 6] = F[k + 7] = 0;
      }
    }
    // Fleck mit weichem Rand über alle Felder im Umkreis r
    const fleck = (x, z, r, fn) => {
      const a = clamp(Math.floor((x - r + NETZ_HALB) / zell), 0, N - 1), b = clamp(Math.ceil((x + r + NETZ_HALB) / zell), 0, N - 1), p = clamp(Math.floor((z - r + NETZ_HALB) / zell), 0, N - 1), q = clamp(Math.ceil((z + r + NETZ_HALB) / zell), 0, N - 1);
      for (let j = p; j <= q; j++) for (let i = a; i <= b; i++) {
        const dx = x - ort(i), dz = z - ort(j), f = 1 - (dx * dx + dz * dz) / (r * r);
        if (f > 0) fn((j * N + i) * 8, f * f, dx, dz);
      }
    };
    // Kronendach: unter jedem Baum weniger Himmel; stehen viele beisammen, wird der ganze Fleck dunkler (Dichte)
    const B = Deco.blobs;
    for (let i = 0; i < B.length; i += 4) {
      const r = B[i + 2], a = B[i + 3];
      if (r < 1.15 || a < 0.58) continue;
      fleck(B[i], B[i + 1], Math.max(3, r * 1.9 + 1), (k, f) => { F[k + 3] *= 1 - 0.5 * a * f; });
      fleck(B[i], B[i + 1], 8.5, (k, f) => { F[k + 7] += NETZ_BAUM * a * f; });
    }
    // Lampen: Feuer, Laternen, Kristalle, Leuchtpilze und die Lichtkreise der Karte
    const lampe = (x, z, r, cr, cg, cb) => fleck(x, z, r, (k, f, dx, dz) => {
      const s = (cr * 0.3 + cg * 0.55 + cb * 0.15) * f, d = Math.sqrt(dx * dx + dz * dz) + 0.8;
      F[k] += cr * f; F[k + 1] += cg * f; F[k + 2] += cb * f;
      F[k + 4] += (dx / d) * s; F[k + 5] += (dz / d) * s; F[k + 6] += s;
    });
    // Kräftiger gefärbt als die Lampe selbst: Auf blauem Moor bliebe von Orange sonst nur Grau
    for (const g of Deco.glows) { const s = (g.a * g.size * 2.8) / Math.max(g.r, g.g, g.b, 0.01); lampe(g.x, g.z, 2.4 + g.size * 2.3, g.r * g.r * s, g.g * g.g * s, g.b * g.b * s); }
    const P = Deco.pools, pc = L.pools && L.pools.color;
    if (pc) for (let i = 0; i < P.length; i += 4) { const s = (P[i + 3] * 2.2) / Math.max(pc[0], pc[1], pc[2], 0.01); lampe(P[i], P[i + 1], P[i + 2] * 1.7, pc[0] * pc[0] * s, pc[1] * pc[1] * s, pc[2] * pc[2] * s); }
    // Fertig rechnen und packen
    const D = this.tex.image.data, oben = N * N * 4;
    for (let n = 0; n < N * N; n++) {
      const k = n * 8, q = n * 4, wald = (F[k + 7] = Math.min(F[k + 7], 1)), lum = F[k + 6], alles = F[k] * 0.3 + F[k + 1] * 0.55 + F[k + 2] * 0.15;
      F[k + 3] = Math.max(F[k + 3] * (1 - 0.3 * wald), 0.45);
      const teil = clamp(lum / Math.max(alles, 0.001), 0, 1), w = lum > 0.0001 ? teil / lum : 0;
      F[k + 4] *= w; F[k + 5] *= w; F[k + 6] = teil;
      for (let e = 0; e < 3; e++) { F[k + e] = Math.min(F[k + e], NETZ_MAX); D[q + e] = Math.sqrt(F[k + e] / NETZ_MAX) * 255 + 0.5; }
      D[q + 3] = F[k + 3] * 255 + 0.5;
      D[oben + q] = F[k + 4] * 127 + 128; D[oben + q + 1] = F[k + 5] * 127 + 128; D[oben + q + 2] = teil * 255 + 0.5; D[oben + q + 3] = wald * 255 + 0.5;
    }
    this.tex.needsUpdate = true;
    for (const m of Deco.sites) this.toeneEcken(m.geometry);
    if (!Surf.on) this.toeneBoden();
    this.ms = Math.round(performance.now() - t0);
  },
  // Gitterwert an einem Ort (zwischen den Feldern gemittelt) → o[0…7]
  hol(x, z, o) {
    const N = NETZ_N, u = clamp(((x + NETZ_HALB) / (NETZ_HALB * 2)) * N - 0.5, 0, N - 1.001), v = clamp(((z + NETZ_HALB) / (NETZ_HALB * 2)) * N - 0.5, 0, N - 1.001);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, F = this.feld, k = (j * N + i) * 8, w = N * 8;
    for (let e = 0; e < 8; e++) o[e] = (F[k + e] * (1 - a) + F[k + 8 + e] * a) * (1 - b) + (F[k + w + e] * (1 - a) + F[k + w + 8 + e] * a) * b;
    return o;
  },
  // Requisiten: Farbe des Exemplars dunkler im Wald, warm bzw. bunt neben einer Lampe. eigen: Anteil des Baums selbst
  farbe(x, z, eigen, o) {
    const g = this.hol(x, z, _netzO), k = 1 - 0.46 * clamp(g[7] - eigen, 0, 1), l = g[6] * 0.26;
    o.r = k + g[0] * l; o.g = k + g[1] * l; o.b = k + g[2] * l;
    return o;
  },
  toeneEcken(geo) {
    const C = geo.attributes.color, P = geo.attributes.position;
    if (!C || !P) return;
    for (let i = 0; i < P.count; i++) { this.farbe(P.getX(i), P.getZ(i), 0.1, _netzC); C.setXYZ(i, C.getX(i) * _netzC.r, C.getY(i) * _netzC.g, C.getZ(i) * _netzC.b); }
    C.needsUpdate = true;
  },
  // Niedrig: Der Boden hat nur Eckenfarben – dort steht auch das Licht der Lampen und der Schatten des Waldes
  toeneBoden() { for (const m of W.terrainChunks) this.toeneEcken(m.geometry); },
  // Kurzer Lichtblitz am Ort (Explosion, Einschlag); farbe: [r, g, b] oder Zahl, r: Halbmesser in m
  blitz(x, y, z, r, farbe, kraft, dauer) {
    if (!this.an || !Surf.on) return;
    const B = this.blitze;
    let b = B.length < NETZ_BLITZE ? null : B[0];
    if (b) { for (const o of B) if (o.kraft * (1 - (GFX.time - o.t) / o.dauer) < b.kraft * (1 - (GFX.time - b.t) / b.dauer)) b = o; } else B.push((b = { c: new THREE.Color() }));
    if (farbe.length) { const g = 1 / Math.max(farbe[0], farbe[1], farbe[2], 0.01); b.c.setRGB(farbe[0] * g, farbe[1] * g, farbe[2] * g); } else b.c.set(farbe);
    b.x = x; b.y = y; b.z = z; b.r = r; b.kraft = kraft; b.dauer = dauer; b.t = GFX.time;
  },
  // Je Bild (updateSun): Feuer flackern, Blitze klingen ab
  jeBild(t) {
    this.uFlacker.value = 0.93 + 0.07 * Math.sin(t * 9.1) * Math.sin(t * 5.3 + 1) + 0.04 * Math.sin(t * 23);
    for (let i = 0; i < NETZ_BLITZE; i++) {
      const b = this.blitze[i], f = this.uNetzF.value[i];
      const k = b ? 1 - (t - b.t) / b.dauer : 0;
      if (!(k > 0) || k > 1.001) { f.set(0, 0, 0); continue; }
      this.uNetzB.value[i].set(b.x, b.y, b.z, 1 / (b.r * b.r));
      f.set(b.c.r, b.c.g, b.c.b).multiplyScalar(b.kraft * k * k);
    }
  },
  anhaengen(sh) { sh.uniforms.uNetz = this.uNetz; sh.uniforms.uFlacker = this.uFlacker; sh.uniforms.uNetzB = this.uNetzB; sh.uniforms.uNetzF = this.uNetzF; },
};
const NETZ_BAUM = 0.24; // so viel trägt ein Baum zur Dichte bei
const _netzO = new Float32Array(8), _netzC = new THREE.Color();
// Abfrage im Vertex-Shader; p: Ort in der Welt. Licht (r, g, b), freier Himmel (a) · Richtung im Bildraum mal Anteil, Anteil
const NETZ_ORT = `vec2 nq = clamp(p.xz * ${(0.5 / NETZ_HALB).toFixed(7)} + 0.5, ${(0.5 / NETZ_N).toFixed(6)}, ${(1 - 0.5 / NETZ_N).toFixed(6)}); nq.y *= 0.5;`;
const NETZ_VERT = `
uniform sampler2D uNetz; uniform float uFlacker; uniform vec4 uNetzB[${NETZ_BLITZE}]; uniform vec3 uNetzF[${NETZ_BLITZE}];
varying vec4 vNetz; varying vec4 vNetzL;
void netz(vec3 p) {
  ${NETZ_ORT}
  vec4 a = texture2D(uNetz, nq), b = texture2D(uNetz, nq + vec2(0.0, 0.5));
  vec3 l = vec3(b.x * 2.0 - 1.0, b.z * 0.3, b.y * 2.0 - 1.0), n = a.rgb * a.rgb * (${NETZ_MAX.toFixed(1)} * mix(1.0, uFlacker, b.z));
  float s = b.z;
  for (int i = 0; i < ${NETZ_BLITZE}; i++) {
    vec3 d = uNetzB[i].xyz - p; float f = max(1.0 - dot(d, d) * uNetzB[i].w, 0.0); f *= f;
    float k = min(f * (uNetzF[i].r + uNetzF[i].g), 1.0);
    n += uNetzF[i] * f; l = mix(l, d / (length(d) + 0.5), k); s = mix(s, 1.0, k);
  }
  vNetz = vec4(n, a.a);
  vNetzL = vec4((viewMatrix * vec4(l, 0.0)).xyz, s);
}
`;
// Im Fragment-Shader nach lights_fragment_begin: Himmelslicht dämpfen, Bodenlicht von unten, Lampenlicht von der Seite
const NETZ_FRAG = `
    {
      float auf = dot(geometryNormal, viewMatrix[1].xyz);
      irradiance = irradiance * vNetz.a + vNetz.rgb * max(0.55 - 0.45 * auf * (1.0 - vNetzL.w) + 0.55 * dot(geometryNormal, vNetzL.xyz), 0.0);
    }`;
// Boden und Gras: nur das Licht der Lampen (rgb) und der Schatten des Waldes (a)
const NETZ_BODEN = `
uniform sampler2D uNetz; uniform float uFlacker; uniform vec4 uNetzB[${NETZ_BLITZE}]; uniform vec3 uNetzF[${NETZ_BLITZE}];
varying vec4 vNetz;
void netz(vec3 p) {
  ${NETZ_ORT}
  vec4 a = texture2D(uNetz, nq), b = texture2D(uNetz, nq + vec2(0.0, 0.5));
  vNetz = vec4(a.rgb * a.rgb * (${NETZ_MAX.toFixed(1)} * 0.5 * b.z * uFlacker), 1.0 - 0.46 * b.w);
  for (int i = 0; i < ${NETZ_BLITZE}; i++) { vec3 d = uNetzB[i].xyz - p; float f = max(1.0 - dot(d, d) * uNetzB[i].w, 0.0); vNetz.rgb += uNetzF[i] * (f * f); }
}
`;
// Niedrig (Lambert, addRim in gfx.js): ein Zugriff, ohne Richtung; ohne Schattenkarte wird auch die Sonne unter Bäumen schwächer
const NETZ_LV = `
uniform sampler2D uNetz; varying vec4 vNetz;
void netz(vec3 p) { ${NETZ_ORT} vNetz = texture2D(uNetz, nq); vNetz.rgb *= vNetz.rgb * ${NETZ_MAX.toFixed(1)}; }
`;
const NETZ_LF = `
    irradiance = irradiance * vNetz.a + vNetz.rgb * (0.62 - 0.3 * dot(geometryNormal, viewMatrix[1].xyz));
    reflectedLight.directDiffuse *= 0.5 + 0.5 * vNetz.a;`;
const NETZ_AUFRUF = '\n  netz(mvPosition.xyz * mat3(viewMatrix) + cameraPosition);';
