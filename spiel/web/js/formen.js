'use strict';
// Arschhero – „geknetete“ Figuren: Helden und Gegner entstehen in tools/formen (weich ineinanderfließende Körper statt
// zusammengesteckter Kugeln und Kegel). Helden, Waffen und was auf jeder Karte vorkommt, liegen in assets/formen.js, die Gegner
// einer Karte in assets/formen_<karte>.js (geladen über Assets, js/assets.js). Hier werden sie ausgepackt.
//
// Zwei Bauarten: Formen-Gegner bewegt der Vertex-Shader Teil für Teil (rigP, js/crowd.js); Helden („hero_…“) und
// Skelett-Gegner („skel_…“) hängen an einem Skelett (FORMEN_DATEN.knochen: Name, Eltern, Lage, Drehung in der Ruhepose), das
// zu den KayKit-Animationen passt. FORMEN_DATEN.koerper nennt den Körperbau (k im Kopf der Figur): andere Lagen der Gelenke.
// Je Figur eine oder mehrere Stufen (0 nah, 1 fern). Kopf: n Ecken, e davon Augen [ab, Zahl], d Dreiecke, lo/gr Lage und Größe
// des Kastens, a Namen der Oberflächen (SURF_ARTEN), o Beginn in den Daten; Formen-Gegner: g Gelenke [Drehpunkt, Art +
// Versatz]; mit Skelett: t Teile [Name, erste Ecke, Ecken, erster Index, Indizes], dazu iris, glut (Augenfarben), spitze.
// Daten: Lage (3 × 16 Bit, je Achse am Stück), Normale (Oktaeder, 2 × 16 Bit), Farbe (3 × 8 Bit, Wurzel), Oberfläche, dann
// Gewicht und Gelenk bzw. drei Knochen und zwei Gewichte (je 8 Bit), Augenwerte (3 × 8 Bit), Dreiecke (Abstand zur höchsten
// bisherigen Ecke).
const TON_FIGUR = 1.6;
const Formen = {
  lager: {}, pakete: {}, // ausgepackte Geometrien; Pakete der Karten: Name -> { kopf, daten }
  // Das Paket, in dem eine Figur liegt (oder null)
  paket(id) {
    if (typeof FORMEN_DATEN !== 'undefined' && FORMEN_DATEN.kopf[id]) return FORMEN_DATEN;
    for (const n in this.pakete) if (this.pakete[n].kopf[id]) return this.pakete[n];
    return null;
  },
  da(id) { return !!this.paket(id); },
  kopf(id, stufe = 0) { const L = this.paket(id).kopf[id]; return L[Math.min(stufe, L.length - 1)]; },
  // Geometrie einer Figur oder null, wenn es sie nicht gibt
  geo(id, stufe = 0) {
    const key = id + stufe;
    if (this.lager[key]) return this.lager[key];
    const P = this.paket(id);
    if (!P) return null;
    if (!P.roh) { P.roh = Assets.bytes(P.daten); P.daten = ''; }
    return (this.lager[key] = this.auspacken(this.kopf(id, stufe), P.roh));
  },
  // Geometrien einer Figur freigeben (Kartenwechsel). Gebraucht, werden sie neu ausgepackt
  weg(id) { for (let k = 0; k < 2; k++) if (this.lager[id + k]) { this.lager[id + k].dispose(); delete this.lager[id + k]; } },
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
    for (let i = 0; i < n * 3; i++) { C[i] = Math.pow(D[p++] / 255, TON_FIGUR); } // gespeichert ist die Wurzel; ein Wert unter 2 hellt dunkle Stoffe auf, ohne helle auszubleichen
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
    for (const [v0, m] of K.e) for (let i = v0; i < v0 + m; i++, p += 3) { U[i * 4] = D[p]; U[i * 4 + 1] = D[p + 1]; U[i * 4 + 2] = D[p + 2]; }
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
  // Zwei Figuren mit Skelett zu einem Netz (Held a und seine Waffe b): { geo, kopf } mit gemeinsamer Teileliste. Die Waffe kommt
  // vor die eigene Kopfbedeckung, damit diese am Ende bleibt (setDrawRange, siehe heldDaten)
  verbinden(a, b) {
    const A = this.geo(a), B = this.da(b) ? this.geo(b) : null, KA = this.kopf(a), KB = B && this.kopf(b), geo = new THREE.BufferGeometry(), n = KA.n;
    for (const k in A.attributes) { const p = A.attributes[k], q = B ? B.attributes[k].array : [], F = new p.array.constructor(p.array.length + q.length); F.set(p.array); F.set(q, p.array.length); geo.setAttribute(k, new THREE.BufferAttribute(F, p.itemSize, p.normalized)); }
    const IA = A.index.array, IB = B ? B.index.array : [], h = KA.t.findIndex((t) => /^Helm/.test(t[0])), i0 = h < 0 ? IA.length : KA.t[h][3], I = new Uint16Array(IA.length + IB.length);
    I.set(IA.subarray(0, i0)); for (let i = 0; i < IB.length; i++) I[i0 + i] = IB[i] + n; I.set(IA.subarray(i0), i0 + IB.length);
    geo.setIndex(new THREE.BufferAttribute(I, 1)); geo.computeBoundingBox(); geo.computeBoundingSphere();
    const T = KA.t.map((t) => (t[3] >= i0 && h >= 0 ? [t[0], t[1], t[2], t[3] + IB.length, t[4]] : t)), W = KB ? KB.t.map(([t, v0, m, j0, z]) => [t, v0 + n, m, j0 + i0, z]) : [];
    T.splice(h < 0 ? T.length : h, 0, ...W);
    return { geo, kopf: Object.assign({}, KA, { t: T, e: KA.e.concat(KB ? KB.e.map(([v0, m]) => [v0 + n, m]) : []) }) };
  },
  bau(id) { return (this.da(id) && this.kopf(id).k) || ''; }, // Körperbau einer Figur
  // Ein frisches Skelett in der Ruhepose: { root, bones: Knochen nach Namen, liste: in der Reihenfolge der Daten }.
  // bau: Körperbau (tools/formen/koerper.mjs), ohne ihn das Skelett der KayKit-Figuren
  skelett(bau) {
    const root = new THREE.Group(), bones = {}, liste = [], K = bau ? FORMEN_DATEN.koerper[bau] : null;
    FORMEN_DATEN.knochen.forEach(([name, eltern, p, q], i) => {
      const b = bones[name] = new THREE.Bone();
      b.name = name; b.position.set(...(K ? K.p[i] : p)); b.quaternion.set(...q);
      (eltern < 0 ? root : liste[eltern]).add(b);
      liste.push(b);
    });
    root.updateMatrixWorld(true);
    return { root, bones, liste };
  },
  bein(bau) { return bau ? FORMEN_DATEN.koerper[bau].bein : 1; }, // so viel länger sind die Beine
  // Bewegungen eines Pakets (KayKit) für einen Körperbau. Die Drehungen gelten für jeden Körper; Lagen wachsen mit den Beinen.
  // Danach wird die Hüfte Bild für Bild so gehoben, dass der tiefste Punkt der Figur (im Stehen die Sohle, im Liegen Rücken
  // oder Kopf) so über dem Boden ist wie im Original: Füße versinken nicht und schweben nicht.
  // namen: nur diese Bewegungen (ohne Angabe alle); was schon umgerechnet ist, wird nicht noch einmal gerechnet.
  _bew: {},
  bewegungen(paket, bau, namen) {
    const clips = Assets.clips[paket], K = bau ? FORMEN_DATEN.koerper[bau] : null, key = paket + ':' + bau;
    if (!K || !clips) return clips;
    const aus = this._bew[key] || (this._bew[key] = {}), fehlt = (namen || Object.keys(clips)).filter((n) => clips[n] && !aus[n]);
    if (!fehlt.length) return aus;
    const alt = this.skelett(), neu = this.skelett(bau), v = new THREE.Vector3(), q = new THREE.Quaternion(), nr = {}, dazu = {};
    FORMEN_DATEN.knochen.forEach(([name], i) => { nr[name] = i; });
    for (const n in K.haltung || {}) dazu[n] = new THREE.Quaternion().setFromAxisAngle(v.set(1, 0, 0), K.haltung[n]).clone();
    const punkte = (f, L) => L.map(([n, x, y, z, r]) => [f.bones[n].matrixWorld, f.bones[n].worldToLocal(new THREE.Vector3(x, y, z)), r]);
    const PA = punkte(alt, FORMEN_DATEN.koerper.alt.boden), PN = punkte(neu, K.boden);
    const tief = (f, P) => { let m = 1e9; f.root.updateMatrixWorld(true); for (const [M, p, r] of P) { const e = M.elements, y = e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13] - r; if (y < m) m = y; } return m; };
    for (const name of fehlt) {
      const c = clips[name], S = [];
      for (const t of c.tracks) {
        const d = t.name.lastIndexOf('.'), b = t.name.slice(0, d), i = nr[b];
        if (t.name.endsWith('.position')) {
          const von = FORMEN_DATEN.knochen[i][2], nach = K.p[i], m = /^(root|hips|upperleg)/.test(b) ? K.bein : 1, V = t.values.slice();
          for (let j = 0; j < V.length; j++) V[j] = nach[j % 3] + (V[j] - von[j % 3]) * m;
          S.push(new THREE.VectorKeyframeTrack(t.name, t.times, V));
        } else if (dazu[b]) {
          const V = t.values.slice();
          for (let j = 0; j < V.length; j += 4) q.fromArray(V, j).multiply(dazu[b]).toArray(V, j);
          S.push(new THREE.QuaternionKeyframeTrack(t.name, t.times, V));
        } else S.push(t);
      }
      for (const b in dazu) if (!S.some((t) => t.name === b + '.quaternion')) S.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', [0], neu.bones[b].quaternion.clone().multiply(dazu[b]).toArray()));
      const roh = new THREE.AnimationClip(name, c.duration, S), n = Math.max(2, Math.round(c.duration * 30) + 1), T = new Float32Array(n), H = new Float32Array(n * 3), D = new Float32Array(n);
      const spieler = [[alt, c], [neu, roh]].map(([f, k]) => { const m = new THREE.AnimationMixer(f.root), a = m.clipAction(k); a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; a.play(); return m; });
      for (let i = 0; i < n; i++) {
        const t = (i / (n - 1)) * c.duration * 0.99999;
        spieler[0].setTime(t); spieler[1].setTime(t);
        const h = tief(alt, PA);
        T[i] = (i / (n - 1)) * c.duration; D[i] = (h > 0 ? h * K.bein : h) - tief(neu, PN);
        neu.bones.hips.position.toArray(H, i * 3);
      }
      for (let i = 0; i < n; i++) H[i * 3 + 1] += (D[Math.max(0, i - 1)] + 2 * D[i] + D[Math.min(n - 1, i + 1)]) / 4; // etwas geglättet
      spieler.forEach((m) => { m.stopAllAction(); m.uncacheRoot(m.getRoot()); });
      roh.tracks = S.filter((t) => t.name !== 'hips.position').concat(new THREE.VectorKeyframeTrack('hips.position', T, H));
      aus[name] = roh;
    }
    return aus;
  },
};

// Augen im Shader: Das Modell liefert nur den Augapfel; Lid, Iris, Glanzpunkt zeichnet der Fragment-Shader. So sind sie auf
// jede Entfernung scharf, und die Figuren blinzeln und kneifen bei Treffern die Augen zu.
// vAuge: u, v (0…1 auf dem Augapfel), Sorte (siehe unten; 0 = kein Auge), w: wie weit das Lid zu ist.
// Sorte: Art · 64 + Seite · 32 + Zorn (0…3) · 8 + Öffnung (0…7). Je zorniger, desto schräger das obere und höher das untere
// Lid. Art 0 weiß mit Pupille, 1 dunkle Knopfaugen, 2 leuchtend ohne Pupille (Untote, Sehschlitze), 3 leuchtend mit
// Schlitzpupille (Raubtiere). Die Farbe der Ecke ist die des Lids. AUGE_IRIS (Helden): farbige Iris · AUGE_GLUT: Farbe der Glut.
const AUGEN_FRAG = `
  #ifndef AUGE_GLUT
  #define AUGE_GLUT vec3(1.0, 0.62, 0.12)
  #endif
  float augeW = max(fwidth(vAuge.x), fwidth(vAuge.y)) * 1.6 + 0.001;
  if (vAuge.z > 0.001) {
    float code = floor(vAuge.z * 255.0 + 0.5), sorte = floor(code / 64.0), rest = code - sorte * 64.0, seite = rest >= 32.0 ? -1.0 : 1.0;
    rest = mod(rest, 32.0);
    float zorn = floor(rest / 8.0), offen = mod(rest, 8.0) * (1.0 - vAuge.w), w = augeW;
    vec2 e = vAuge.xy * 2.0 - 1.0;
    float r = length(e), bogen = 0.18 * (1.0 - e.x * e.x), lidU = (offen / 7.0) * 2.1 - 1.15 + (0.3 * e.x * seite - 0.12) * zorn + bogen;
    float zu = max(smoothstep(-w, w, e.y - lidU), smoothstep(-w, w, -0.86 + 0.1 * zorn - e.y + 0.1 * e.x * e.x));
    vec2 b = e - vec2(-0.16 * seite, 0.0);
    vec3 c;
    float glut = 0.0;
    if (sorte > 1.5) { // innen fast weiß, außen satt
      glut = 1.0; c = mix(AUGE_GLUT * 1.25 + 0.42, AUGE_GLUT, smoothstep(0.1, 0.8, length(e * vec2(0.8, 1.0))));
      if (sorte > 2.5) { float q = smoothstep(w, -w, length(b * vec2(3.4, 0.8)) - 0.55); c = mix(c, vec3(0.06, 0.012, 0.01), q); glut -= q; }
    } else {
      #ifdef AUGE_IRIS
      float q = length(b * vec2(1.0, 0.9));
      vec3 iris = mix(AUGE_IRIS * 0.35, AUGE_IRIS * 1.6 + 0.03, smoothstep(0.3, -0.5, b.y));
      iris = mix(iris, vec3(0.012, 0.01, 0.02), max(smoothstep(w, -w, q - 0.21), smoothstep(-w, w, q - 0.42)));
      c = mix(vec3(0.86, 0.84, 0.8) * (1.0 - 0.45 * smoothstep(0.4, 1.0, r)), iris, smoothstep(w, -w, q - 0.5));
      #else
      if (sorte < 0.5) c = mix(vec3(0.86, 0.82, 0.7) * (1.0 - 0.45 * smoothstep(0.4, 1.0, r)), vec3(0.02, 0.016, 0.02), smoothstep(w, -w, length(b) - 0.3));
      else c = mix(vec3(0.022, 0.014, 0.018), vec3(0.2, 0.09, 0.05), smoothstep(-0.1, -0.8, e.y) * 0.8);
      #endif
      c = mix(c, vec3(1.0), 0.9 * smoothstep(w, -w, length(e - vec2(0.14, 0.24)) - 0.1));
      c *= 1.0 - 0.6 * smoothstep(0.4, 0.0, lidU - e.y); // das Lid wirft Schatten
    }
    float rand = smoothstep(w * 2.5, 0.0, abs(e.y - lidU) - 0.05);
    c = mix(mix(c, diffuseColor.rgb * 0.18, rand * 0.9), diffuseColor.rgb * (1.0 - 0.7 * rand), zu);
    diffuseColor.rgb = c; augeGlut = c * (glut * (1.0 - zu) * (1.0 - rand)); augeZu = max(zu, rand);
  }`;
// Ein Lid ist Haut und glänzt nicht wie der Augapfel (sonst sehen geschlossene Augen wie Knöpfe aus); kommt hinter
// <emissivemap_fragment>, da steht die Rauheit fest. Auf Niedrig rechnet das Licht ohne Rauheit.
const LID_FRAG = `
  #ifdef STANDARD
  roughnessFactor = mix(roughnessFactor, 0.72, augeZu);
  #endif`;
// Gleich hinter AUGEN_FRAG: Was kein Auge ist, bekommt unten einen Hauch der Bodenfarbe (vAuge.w: wie viel, uBoden: Farbe der
// Karte). So steht die Figur auf der Wiese und klebt nicht davor.
const FUSS_FRAG = `
  else diffuseColor.rgb = mix(diffuseColor.rgb, uBoden * (0.12 + 0.88 * dot(diffuseColor.rgb, vec3(0.4, 0.5, 0.1))), vAuge.w);`;
