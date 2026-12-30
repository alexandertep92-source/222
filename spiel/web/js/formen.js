'use strict';
// Arschhero – „geknetete“ Figuren: Helden und Gegner entstehen in tools/formen (weich ineinanderfließende Körper statt
// zusammengesteckter Kugeln und Kegel) und liegen fertig in assets/formen.js. Hier werden sie ausgepackt.
//
// Zwei Bauarten: Formen-Gegner bewegt der Vertex-Shader Teil für Teil (rigP, js/crowd.js); Helden („hero_…“) und
// Skelett-Gegner („skel_…“) hängen an einem Skelett (FORMEN_DATEN.knochen: Name, Eltern, Lage, Drehung in der Ruhepose), das
// zu den KayKit-Animationen passt.
// Je Figur eine oder mehrere Stufen (0 nah, 1 fern). Kopf: n Ecken, davon e Augen ab ea, d Dreiecke, lo/gr Lage und Größe
// des Kastens, a Namen der Oberflächen (SURF_ARTEN), o Beginn in den Daten; Formen-Gegner: g Gelenke [Drehpunkt, Art +
// Versatz]; mit Skelett: t Teile [Name, erste Ecke, Ecken, erster Index, Indizes], dazu iris, glut (Augenfarben), spitze.
// Daten: Lage (3 × 16 Bit, je Achse am Stück), Normale (Oktaeder, 2 × 16 Bit), Farbe (3 × 8 Bit, Wurzel), Oberfläche, dann
// Gewicht und Gelenk bzw. drei Knochen und zwei Gewichte (je 8 Bit), Augenwerte (3 × 8 Bit), Dreiecke (Abstand zur höchsten
// bisherigen Ecke).
const Formen = {
  lager: {}, roh: null,
  da(id) { return typeof FORMEN_DATEN !== 'undefined' && !!FORMEN_DATEN.kopf[id]; },
  kopf(id, stufe = 0) { const L = FORMEN_DATEN.kopf[id]; return L[Math.min(stufe, L.length - 1)]; },
  // Geometrie einer Figur oder null, wenn es sie nicht gibt
  geo(id, stufe = 0) {
    const key = id + stufe;
    if (this.lager[key]) return this.lager[key];
    if (!this.da(id)) return null;
    if (!this.roh) { const s = atob(FORMEN_DATEN.daten), D = this.roh = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) D[i] = s.charCodeAt(i); FORMEN_DATEN.daten = ''; }
    return (this.lager[key] = this.auspacken(this.kopf(id, stufe), this.roh));
  },
  auspacken(K, D) {
    const n = K.n, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n), U = new Uint8Array(n * 4);
    let p = K.o;
    const u16 = () => { p += 2; return D[p - 2] | (D[p - 1] << 8); };
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) P[i * 3 + k] = K.lo[k] + (u16() / 65535) * K.gr[k];
    for (let i = 0; i < n; i++) {
      let x = u16() / 32767.5 - 1, y = u16() / 32767.5 - 1;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const h = x; x = (1 - Math.abs(y)) * (h < 0 ? -1 : 1); y = (1 - Math.abs(h)) * (y < 0 ? -1 : 1); }
      const l = Math.hypot(x, y, z);
      N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
    }
    for (let i = 0; i < n * 3; i++) { const c = D[p++] / 255; C[i] = c * c; }
    for (let i = 0; i < n; i++) A[i] = (typeof SURF_NR !== 'undefined' && SURF_NR[K.a[D[p++]]]) || 0;
    const g = new THREE.BufferGeometry(), dazu = (k, a, s, norm) => g.setAttribute(k, new THREE.BufferAttribute(a, s, norm));
    dazu('position', P, 3); dazu('normal', N, 3); dazu('color', C, 3);
    if (K.t) {
      const J = new Uint8Array(n * 4), G = new Uint8Array(n * 4);
      for (let i = 0; i < n; i++) {
        const b = D[p + 3 * n + i], c = D[p + 4 * n + i];
        for (let k = 0; k < 3; k++) J[i * 4 + k] = D[p + k * n + i];
        G[i * 4] = 255 - b - c; G[i * 4 + 1] = b; G[i * 4 + 2] = c;
      }
      p += 5 * n;
      dazu('skinIndex', J, 4); dazu('skinWeight', G, 4, true);
    } else {
      const R = new Float32Array(n * 4);
      for (let i = 0; i < n; i++) { const g = K.g[D[p + n + i]]; R[i * 4] = g[0]; R[i * 4 + 1] = g[1]; R[i * 4 + 2] = g[2]; R[i * 4 + 3] = g[3] + D[p + i] * 16; }
      p += 2 * n;
      dazu('rigP', R, 4);
    }
    for (let i = K.ea; i < K.ea + K.e; i++, p += 3) { U[i * 4] = D[p]; U[i * 4 + 1] = D[p + 1]; U[i * 4 + 2] = D[p + 2]; }
    const I = new Uint16Array(K.d * 3);
    for (let i = 0, hoch = 0; i < I.length; i++) {
      let d = 0, s = 0, b;
      do { b = D[p++]; d |= (b & 127) << s; s += 7; } while (b > 127);
      I[i] = hoch - d;
      if (d === 0) hoch++;
    }
    if (Surf.on) dazu('aArt', A, 1);
    dazu('aAuge', U, 4, true);
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  },
  // Ein frisches Skelett in der Ruhepose: { root, bones: Knochen nach Namen, liste: in der Reihenfolge der Daten }
  skelett() {
    const root = new THREE.Group(), bones = {}, liste = [];
    for (const [name, eltern, p, q] of FORMEN_DATEN.knochen) {
      const b = bones[name] = new THREE.Bone();
      b.name = name; b.position.set(...p); b.quaternion.set(...q);
      (eltern < 0 ? root : liste[eltern]).add(b);
      liste.push(b);
    }
    root.updateMatrixWorld(true);
    return { root, bones, liste };
  },
};

// Augen im Shader: Das Modell liefert nur den Augapfel; Lid, Iris, Glanzpunkt zeichnet der Fragment-Shader. So sind sie auf
// jede Entfernung scharf, alle Figuren haben dieselben Augen, und sie blinzeln und kneifen bei Treffern die Augen zu.
// vAuge: u, v (0…1 auf dem Augapfel), Sorte (siehe unten; 0 = kein Auge), w: wie weit das Lid zu ist.
// Sorte: Art · 64 + Seite · 32 + Zorn (0…3) · 8 + Öffnung (0…7). Art 0 weiß mit Pupille, 1 dunkle Knopfaugen,
// 2 bernsteinfarbene, 3 rote Glut. Die Farbe der Ecke ist die des Lids. AUGE_IRIS (Helden): größere, farbige Iris.
// AUGE_GLUT: andere Farbe für die leuchtenden Arten 2 und 3 (Skelett-Gegner).
const AUGEN_FRAG = `
  #ifndef AUGE_GLUT
  #define AUGE_GLUT (sorte < 2.5 ? vec3(1.0, 0.72, 0.16) : vec3(1.0, 0.24, 0.12))
  #endif
  float augeW = max(fwidth(vAuge.x), fwidth(vAuge.y)) * 1.6 + 0.001;
  if (vAuge.z > 0.001) {
    float code = floor(vAuge.z * 255.0 + 0.5), sorte = floor(code / 64.0), rest = code - sorte * 64.0, seite = rest >= 32.0 ? -1.0 : 1.0;
    rest = mod(rest, 32.0);
    float zorn = floor(rest / 8.0), offen = mod(rest, 8.0) * (1.0 - vAuge.w), w = augeW;
    vec2 e = vAuge.xy * 2.0 - 1.0;
    float r = length(e), bogen = 0.18 * (1.0 - e.x * e.x), lidU = (offen / 7.0) * 2.1 - 1.15 + (0.2 * e.x * seite - 0.12) * zorn + bogen;
    float zu = max(smoothstep(-w, w, e.y - lidU), smoothstep(-w, w, -0.86 - e.y + 0.1 * e.x * e.x));
    vec2 b = e - vec2(-0.16 * seite, 0.06);
    vec3 c;
    float glut = 0.0;
    #ifdef AUGE_IRIS
    float q = length(b * vec2(1.08, 0.82));
    vec3 iris = mix(AUGE_IRIS * 0.3, AUGE_IRIS * 1.7 + 0.03, smoothstep(0.35, -0.6, b.y));
    iris = mix(iris, vec3(0.018, 0.014, 0.03), max(smoothstep(w, -w, q - 0.33), smoothstep(-w, w, q - 0.57)));
    c = mix(vec3(0.95, 0.94, 0.92) * (1.0 - 0.3 * smoothstep(0.6, 1.05, r)), iris, smoothstep(w, -w, q - 0.66));
    #else
    if (sorte < 0.5) c = mix(vec3(0.93, 0.92, 0.88) * (1.0 - 0.35 * smoothstep(0.55, 1.05, r)), mix(vec3(0.02, 0.018, 0.03), vec3(0.16, 0.09, 0.05), smoothstep(-0.05, -0.5, b.y)), smoothstep(w, -w, length(b * vec2(1.0, 0.88)) - 0.5));
    else if (sorte < 1.5) c = mix(vec3(0.03, 0.02, 0.035), vec3(0.2, 0.11, 0.07), smoothstep(-0.1, -0.8, e.y) * 0.8);
    else { float q = smoothstep(w, -w, length(b * vec2(1.6, 0.85)) - 0.4); c = mix(AUGE_GLUT, vec3(0.09, 0.02, 0.02), q); glut = 1.0 - q; }
    #endif
    c = mix(c, vec3(1.0), smoothstep(w, -w, length(e - vec2(0.2, 0.36)) - 0.17));
    c = mix(c, vec3(1.0), 0.55 * smoothstep(w, -w, length(e - vec2(-0.22, -0.26)) - 0.08));
    c *= 1.0 - 0.45 * smoothstep(0.32, 0.0, lidU - e.y); // das Lid wirft Schatten
    float rand = smoothstep(w * 2.5, 0.0, abs(e.y - lidU) - 0.035);
    c = mix(mix(c, diffuseColor.rgb * 0.25, rand * 0.8), diffuseColor.rgb * (1.0 - 0.6 * rand), zu);
    diffuseColor.rgb = c; augeGlut = c * (glut * (1.0 - zu));
  }`;
// Gleich hinter AUGEN_FRAG: Was kein Auge ist, bekommt unten einen Hauch der Bodenfarbe (vAuge.w: wie viel, uBoden: Farbe der
// Karte). So steht die Figur auf der Wiese und klebt nicht davor.
const FUSS_FRAG = `
  else diffuseColor.rgb = mix(diffuseColor.rgb, uBoden * (0.35 + 0.65 * dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1))), vAuge.w);`;
