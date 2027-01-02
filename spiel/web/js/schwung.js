'use strict';
// ---------- Nachschwingen (Secondary Motion) ----------
// Umhänge, Hutspitzen, Stirnband-Zipfel, Waffen und lose Teile der Bosse hängen an Federn: Sie bleiben beim Anlaufen
// zurück, wehen im Lauf nach hinten, steigen beim Fallen auf und pendeln beim Anhalten aus. Gerechnet wird in
// Weltkoordinaten – darum reagieren sie auf jede Bewegung, ob Lauf, Sprung, Drehung, Salto oder Animation.
//
// Eine Kette besteht aus Gelenken mit fester Länge. Jedes freie Ende zieht mit der Kraft k (1/s²) in die Lage, die es
// starr hätte. luft: Widerstand gegen die Welt (weht im Lauf nach hinten) · reib: Dämpfung gegen die Figur (lässt das
// Pendeln ausklingen) · fall: Zug nach unten · max: größter Winkel je Glied · enge: so weit darf es nach vorn schwingen
// (der Umhang soll nicht durch den Körper) · heben: hebt sich beim Fallen vom Sitz ab (Hut, Krone), höchstens so weit.
const _sm = new THREE.Matrix4(), _sq = new THREE.Quaternion(), _sq2 = new THREE.Quaternion(), _sq3 = new THREE.Quaternion();
const _sv = new THREE.Vector3(), _sw = new THREE.Vector3(), _sr = new THREE.Vector3(), _sd = new THREE.Vector3(), _sp = new THREE.Vector3();

const Schwung = {
  WIND: { hills: 0.7, autumn: 1.1, moor: 0.5, frost: 1.7 }, // Brise je Karte in m/s
  zeit: 0, wind: 0.7, nr: 0,

  // n Gelenke, p: n + 1 Punkte im Raum des Trägers (p[n] = freies Ende)
  kette(o, p) {
    const n = p.length - 1, V = () => new THREE.Vector3(), L = () => Array.from({ length: n }, V);
    return Object.assign({ n, p, neu: true, X: L(), V: L(), T: L(), R0: L(), R1: L(), S0: L(), S1: L(), P0: V(), P1: V(), hinten: V(),
      Q: Array.from({ length: n }, () => new THREE.Quaternion()), hy: 0, hv: 0, hub: 0, phase: (this.nr = (this.nr * 1.7 + 1) % 6) }, o);
  },

  // Rechnet die Kette dt Sekunden weiter. M: Weltmatrix des Trägers. Danach steht in K.Q je Glied die Drehung im Raum
  // des Trägers (gegen die Ruhelage) und in K.hub die Höhe über dem Sitz (Welt).
  rechnen(K, dt, M, kugeln) {
    const n = K.n;
    K.P1.copy(K.p[0]).applyMatrix4(M);
    for (let j = 0; j < n; j++) {
      K.S1[j].copy(K.p[j + 1]).applyMatrix4(M);                            // Ende in Ruhe
      K.R1[j].copy(K.S1[j]).sub(j ? K.S1[j - 1] : K.P1);                   // Glied in Ruhe
    }
    if (K.neu || K.P0.distanceToSquared(K.P1) > 9) {                       // erster Aufruf oder versetzt: starr anfangen
      K.neu = false; K.hy = K.P1.y; K.hv = K.hub = 0;
      for (let j = 0; j < n; j++) { K.X[j].copy(K.S1[j]); K.V[j].set(0, 0, 0); K.T[j].copy(K.S1[j]); K.Q[j].identity(); }
    } else if (dt > 0) {
      const m = Math.min(12, Math.ceil(dt * 120)), h = dt / m, t = this.zeit + K.phase, wind = this.wind;
      const g = K.fall * (K.stuerzt ? 3.5 : 1), gr = K.stuerzt ? 0 : g; // Ruhe enthält die Schwere schon (gr); im Sturz fällt der Umhang schwer auf den Rücken
      for (let s = 1; s <= m; s++) {
        const f = s / m, P = _sp.copy(K.P0).lerp(K.P1, f), tt = t - dt + s * h;
        _sq.identity();                                                    // Drehung des Glieds davor
        for (let j = 0; j < n; j++) {
          const X = K.X[j], V = K.V[j], T = K.T[j], r = _sr.copy(K.R0[j]).lerp(K.R1[j], f), len = r.length();
          if (len < 1e-3) { X.copy(P); V.set(0, 0, 0); K.Q[j].copy(_sq); continue; }
          r.applyQuaternion(_sq);
          const tx = P.x + r.x, ty = P.y + r.y, tz = P.z + r.z;
          // Luft: Brise und Flattern, das mit dem Tempo zunimmt
          const v = V.length(), fl = K.flattern ? (0.25 * wind + 0.16 * v) * K.flattern : 0;
          const wx = wind * 0.8 + Math.sin(tt * 9.1 - j * 1.1) * fl, wy = Math.sin(tt * 12.7 - j * 1.5) * fl, wz = wind * 0.5 + Math.cos(tt * 7.9 - j * 1.3) * fl;
          const b = 1 / (1 + h * (K.luft + K.reib));
          V.x = (V.x + h * (K.k * (tx - X.x) + K.reib * (tx - T.x) / h + K.luft * wx - gr * r.x / len)) * b;
          V.y = (V.y + h * (K.k * (ty - X.y) + K.reib * (ty - T.y) / h + K.luft * wy - g - gr * r.y / len)) * b;
          V.z = (V.z + h * (K.k * (tz - X.z) + K.reib * (tz - T.z) / h + K.luft * wz - gr * r.z / len)) * b;
          if (K.stuerzt && V.y > 0.3) V.y = 0.3;                           // er schwingt dabei nicht nach oben
          T.set(tx, ty, tz);
          const ax = X.x, ay = X.y, az = X.z;
          X.addScaledVector(V, h);
          if (K.enge !== undefined) {                                      // nicht durch den Körper
            _sv.copy(K.S0[j]).lerp(K.S1[j], f);
            const d = _sw.copy(X).sub(_sv).dot(K.hinten) + K.enge * len;
            if (d < 0) X.addScaledVector(K.hinten, -d);
            if (kugeln && j) for (const c of kugeln) {
              _sw.copy(X).sub(c);
              const q = c.r * c.r - _sw.lengthSq();
              if (q > 0) { const a = _sw.dot(K.hinten); X.addScaledVector(K.hinten, Math.sqrt(a * a + q) - a); }
            }
          }
          // Länge und größter Winkel
          _sd.copy(X).sub(P);
          if (_sd.lengthSq() < 1e-8) _sd.copy(r);
          _sd.normalize(); r.multiplyScalar(1 / len);
          _sq2.setFromUnitVectors(r, _sd);
          const w = 2 * Math.acos(Math.min(1, Math.abs(_sq2.w))), mx = K.max[j];
          if (w > mx) { _sq2.slerp(_sq3.identity(), 1 - mx / w); _sd.copy(r).applyQuaternion(_sq2); }
          X.copy(P).addScaledVector(_sd, len);
          V.set((X.x - ax) / h, (X.y - ay) / h, (X.z - az) / h);
          _sq.premultiply(_sq2);
          K.Q[j].copy(_sq);
          P.copy(X);
        }
        if (K.heben) {
          const y = lerp(K.P0.y, K.P1.y, f), vy = (K.P1.y - K.P0.y) / dt;
          K.hv = (K.hv + h * (K.k * (y - K.hy) + K.reib * vy)) / (1 + h * (K.reib + K.luft));
          K.hy += K.hv * h;
          const d = K.hy - y, mx = K.heben;
          if (d < 0) { K.hy = y; K.hv = vy; } else if (d > mx) { K.hy = y + mx; K.hv = Math.min(K.hv, vy); }
        }
      }
      // Weltdrehung → Drehung im Raum des Trägers
      M.decompose(_sv, _sq, _sw);
      _sq2.copy(_sq).invert();
      for (let j = 0; j < n; j++) K.Q[j].premultiply(_sq2).multiply(_sq);
      K.hub = K.heben ? K.hy - K.P1.y : 0;
    } else for (let j = 0; j < n; j++) {                                   // Zeit steht (schwerer Treffer): starr mitgehen, sonst gäbe es danach einen Schlag
      _sv.copy(K.S1[j]).sub(K.S0[j]); K.X[j].add(_sv); K.T[j].add(_sv);
    }
    K.P0.copy(K.P1);
    for (let j = 0; j < n; j++) { K.R0[j].copy(K.R1[j]); K.S0[j].copy(K.S1[j]); }
  },

  jeBild(dt) { this.zeit += dt; this.wind = (this.WIND[W.map] || 0.7) * (1 + 0.6 * Math.sin(this.zeit * 0.7) * Math.sin(this.zeit * 1.9 + 1)); },

  // Loses Teil (Object3D, z. B. Hut oder Bossarm): dreht sich um seinen Ursprung. spitze: freies Ende im Raum des Teils.
  // Erst die Haltung aus der Animation setzen, dann aufrufen; der Träger braucht seine aktuelle Weltmatrix.
  teil(o, was, spitze) {
    const K = this.kette(was, [new THREE.Vector3(), new THREE.Vector3()]);
    K.o = o; K.spitze = new THREE.Vector3(...spitze); K.sitz = o.position.y;
    return K;
  },
  teilSchwingen(K, dt) {
    const o = K.o, M = o.parent.matrixWorld;
    if (K.heben) o.position.y = K.sitz;
    K.p[0].copy(o.position);
    K.p[1].copy(K.spitze).multiply(o.scale).applyQuaternion(o.quaternion).add(o.position);
    this.rechnen(K, dt, M);
    o.quaternion.premultiply(K.Q[0]);
    if (K.heben) { const e = M.elements; o.position.y += K.hub / (Math.hypot(e[4], e[5], e[6]) || 1); }
  },
};

// ---------- Helden: zusätzliche Knochen ----------
// teile: Namen der Teile (tools/formen/helden.mjs), deren Punkte an der Kette hängen · an: Knochen, der sie trägt · p: Gelenke
// in der Ruhepose der Figur (relativ: vom Knochen aus) · achse/ab: So weit entlang der Achse [von, bis] geht ein Punkt vom Glied
// davor in dieses über.
const SCHWUNG_UMHANG = (p, ab, was) => ({ teile: /^Umhang$/, an: 'chest', p, achse: [0, -1, 0], ab, was: Object.assign({ k: 58, luft: 1.5, reib: 3, fall: 7, flattern: 1, enge: 0.06, max: [1.25, 0.6, 0.6] }, was) });
const SCHWUNG_LANG = SCHWUNG_UMHANG([[0, 1.42, -0.2], [0, 1.04, -0.26], [0, 0.62, -0.28], [0, 0.18, -0.28]], [[-1.5, -1.24], [-1.14, -0.86], [-0.74, -0.44]]);
const SCHWUNG_WAFFE = (teile, an, laenge) => ({
  teile, an, p: [[0, 0, 0], [0, 0, laenge]], relativ: true, achse: [0, 0, 1], ab: [[-9, -8]],
  was: { k: 620, luft: 0.6, reib: 17, fall: 0, max: [0.3] },
});
// Bart und Zopf hängen vorn herab: Sie dürfen nicht nach hinten in den Körper schwingen (vorn)
const SCHWUNG_BART = (teile, p, ab, was) => ({ teile, an: 'head', p, achse: [0, -1, 0], ab, vorn: true, was: Object.assign({ k: 95, luft: 0.9, reib: 5, fall: 9, enge: 0.12, max: [0.7, 0.6, 0.5] }, was) });
const SCHWUNG_HELD = {
  knight: [SCHWUNG_LANG, SCHWUNG_WAFFE(/^Waffe$/, 'handslotr', 1.4), { // Rosshaar am Helm
    teile: /^HelmBusch$/, an: 'head', p: [[0, 2.139, -0.209], [0, 1.913, -0.339], [0, 1.67, -0.357], [0, 1.426, -0.339]], achse: [0, -1, -1], ab: [[-2.02, -1.72], [-1.68, -1.44], [-1.4, -1.22]],
    was: { k: 70, luft: 1.5, reib: 3.4, fall: 5, flattern: 0.7, enge: 0.1, max: [0.7, 0.6, 0.6] },
  }],
  // Lyra: Über dem oberen Teil des Umhangs sitzt der Köcher, dort bleibt er fest. Der Zopf liegt über der Schulter
  archer: [SCHWUNG_UMHANG([[0, 0.95, -0.27], [0, 0.6, -0.28], [0, 0.24, -0.28]], [[-1.03, -0.84], [-0.72, -0.48]], { max: [0.9, 0.6] }),
    SCHWUNG_BART(/^Zopf$/, [[0.113, 1.635, 0.131], [0.152, 1.443, 0.213], [0.139, 1.252, 0.222], [0.135, 1.052, 0.204]], [[-1.63, -1.5], [-1.5, -1.36], [-1.31, -1.17]])],
  mage: [SCHWUNG_LANG, SCHWUNG_WAFFE(/^Waffe$/, 'handslotr', 1.25), { // Hutspitze: kippt nach hinten über und wippt
    teile: /^HelmSpitze$/, an: 'head', p: [[0, 2.134, -0.04], [0.027, 2.401, -0.178], [0.076, 2.321, -0.445]], achse: [0, 1, -0.9], ab: [[2.2, 2.44], [2.54, 2.68]],
    was: { k: 110, luft: 1.6, reib: 4.2, fall: 0, max: [0.4, 0.7] },
  }, SCHWUNG_BART(/^Bart$/, [[0, 1.671, 0.134], [0, 1.44, 0.187], [0, 1.155, 0.142]], [[-1.68, -1.52], [-1.47, -1.3]])],
  // Kenji: Schalenden, beide Klingen und die zwei Zipfel des Stirnbands
  ninja: [SCHWUNG_UMHANG([[0, 1.44, -0.2], [0, 1.1, -0.26], [0, 0.8, -0.25], [0, 0.45, -0.24]], [[-1.47, -1.24], [-1.18, -0.96], [-0.88, -0.66]], { k: 40, luft: 1.8, flattern: 1.3 }),
    SCHWUNG_WAFFE(/^Waffe$/, 'handslotr', 0.9), SCHWUNG_WAFFE(/^Waffe2$/, 'handslotl', 0.9),
    ...[1, -1].map((s) => ({
      teile: s > 0 ? /^HelmZipfel1$/ : /^HelmZipfel2$/, an: 'head', p: [[s * 0.043, 1.901, -0.224], [s * 0.043, 1.729, -0.249], [s * 0.043, 1.531, -0.267]], achse: [0, -1, 0], ab: [[-1.92, -1.82], [-1.78, -1.66]],
      was: { k: 34, luft: 1.9, reib: 2, fall: 5, flattern: 1.3, enge: 0.02, max: [1.5, 0.9] },
    }))],
  dwarf: [SCHWUNG_WAFFE(/^Waffe$/, 'handslotr', 1), SCHWUNG_BART(/^Bart$/, [[0, 1.21, 0.12], [0, 1.0, 0.22], [0, 0.81, 0.2]], [[-1.22, -1.08], [-1.04, -0.9]], { k: 150, reib: 6, max: [0.45, 0.4] })],
};

// Legt die Zusatzknochen an (die Figur steht in der Ruhepose). liste: Ketten wie in SCHWUNG_HELD. Rückgabe: neue Knochen.
Schwung.knochen = function (liste, f) {
  const neu = [];
  f.schwung = [];
  f.root.updateMatrixWorld(true);
  for (const c of liste || []) {
    const an = f.bones[c.an];
    if (!an) continue;
    const o = _sv.setFromMatrixPosition(an.matrixWorld).clone();
    const welt = c.p.map((q) => new THREE.Vector3(...q).add(c.relativ ? o : _sw.set(0, 0, 0)));
    _sm.copy(an.matrixWorld).invert();
    const K = this.kette(c.was, welt.map((q) => q.clone().applyMatrix4(_sm)));
    K.an = an; K.c = c; K.namen = []; K.knochen = [];
    _sm.copy(an.matrixWorld).invert().decompose(_sv, _sq, _sw);
    K.rueck = new THREE.Vector3(0, 0, c.vorn ? 1 : -1).applyQuaternion(_sq); // weg vom Körper, im Raum des Trägers
    for (let j = 0, par = an; j < K.n; j++) {
      const b = new THREE.Bone();
      b.name = 'schwung_' + f.schwung.length + '_' + j;
      b.position.copy(K.p[j]);
      if (j) b.position.sub(K.p[j - 1]);
      par.add(b); par = b;
      f.bones[b.name] = b; K.namen.push(b.name); K.knochen.push(b); neu.push(b);
    }
    f.schwung.push(K);
  }
  f.root.updateMatrixWorld(true);
  return neu;
};
// Gewichte eines Punkts (Lage in der Ruhepose der Figur): out = [Glied, Gewicht, …], Glied −1 = Träger
Schwung.gewichte = function (K, v, out) {
  const A = K.c.achse, u = v.x * A[0] + v.y * A[1] + v.z * A[2];
  let vor = 1;
  out.length = 0;
  for (let j = -1; j < K.n; j++) {
    const nach = j + 1 < K.n ? smoothstep(K.c.ab[j + 1][0], K.c.ab[j + 1][1], u) : 0;
    if (vor - nach > 1e-3) out.push(j, vor - nach);
    vor = nach;
  }
  return out;
};
// Punkte der losen Teile weich auf die Glieder ihrer Kette verteilen. teile: [Name, erste Ecke, Ecken] der Figur, A: Geometrie
// Hängt ein Teil an mehreren Knochen (c.misch; Fahne auf der Schulter), gehört der Kette nur der Anteil ihres Trägers: So
// bleibt das Teil an dem, was unter ihm sitzt.
Schwung.verteilen = function (f, teile, A) {
  const nr = new Map(f.liste.map((b, i) => [b.name, i])), gl = [], v = new THREE.Vector3(), J = A.skinIndex.array, G = A.skinWeight.array;
  for (const kette of f.schwung) for (const [t, v0, vn] of teile) {
    if (!kette.c.teile.test(t)) continue;
    const an = nr.get(kette.an.name);
    for (let i = v0; i < v0 + vn; i++) {
      this.gewichte(kette, v.fromBufferAttribute(A.position, i), gl);
      const L = [];
      let teil = 255;
      if (kette.c.misch) for (let k = 0; k < 4; k++) if (G[i * 4 + k] && J[i * 4 + k] !== an) { L.push([J[i * 4 + k], G[i * 4 + k]]); teil -= G[i * 4 + k]; }
      for (let k = 0; k < gl.length; k += 2) L.push([gl[k] < 0 ? an : nr.get(kette.namen[gl[k]]), Math.round(gl[k + 1] * teil)]);
      L.sort((a, b) => b[1] - a[1]);
      L.length = Math.min(L.length, 4);
      L[0][1] += 255 - L.reduce((n, q) => n + q[1], 0);
      for (let k = 0; k < 4; k++) { const q = L[k]; J[i * 4 + k] = q && q[1] ? q[0] : 0; G[i * 4 + k] = q ? q[1] : 0; }
    }
  }
};
// Jedes Bild nach der Skelett-Animation. Die Füße stoßen den Umhang beim Laufen nach hinten weg.
const _fuss = [new THREE.Vector3(), new THREE.Vector3()];
Schwung.held = function (k, modell, dt, stuerzt = false) {
  if (!k.schwung) return;
  modell.updateMatrixWorld(true);
  const B = k.anim.bones;
  if (B.footl && B.footr) { _fuss[0].setFromMatrixPosition(B.footl.matrixWorld); _fuss[1].setFromMatrixPosition(B.footr.matrixWorld); _fuss[0].r = _fuss[1].r = 0.2 * k.scale; }
  for (const K of k.schwung) {
    K.stuerzt = stuerzt;
    if (K.enge !== undefined) K.hinten.copy(K.rueck).transformDirection(K.an.matrixWorld);
    this.rechnen(K, dt, K.an.matrixWorld, K.c.vorn ? null : _fuss);
    for (let j = 0; j < K.n; j++) {
      const q = K.knochen[j].quaternion.copy(K.Q[j]);
      if (j) q.premultiply(_sq.copy(K.Q[j - 1]).invert());
    }
  }
  const hut = modell.userData.hat;
  if (hut && hut.userData.feder) { // nur was locker sitzt (KOPF_FEDER in models.js)
    if (!hut.userData.schwung) hut.userData.schwung = this.teil(hut, hut.userData.feder, [0, 0.8, 0]);
    hut.quaternion.identity();
    this.teilSchwingen(hut.userData.schwung, dt);
  }
};
