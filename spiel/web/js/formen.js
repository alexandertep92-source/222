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
// Versatz]; mit Skelett: t Teile [Name, erste Ecke, Ecken, erster Index, Indizes], dazu iris, glut (Augenfarben), spitze und
// s: eigene Knochen [Name, Eltern, x, y, z] in Metern (Schleim-Bosse).
// Daten: Lage (3 × 16 Bit, je Achse am Stück), Normale (Oktaeder, 2 × 16 Bit), Farbe (3 × 8 Bit, Wurzel), Oberfläche, dann
// Gewicht und Gelenk bzw. drei Knochen und zwei Gewichte (je 8 Bit), Augenwerte (3 × 8 Bit), Dreiecke (Abstand zur höchsten
// bisherigen Ecke).
const TON_FIGUR = 1.6;
// Einen Ablauf in Schritten (Generator, siehe strom.js) ohne Pause zu Ende bringen
function zuEnde(g) { let r; do r = g.next(); while (!r.done); return r.value; }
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
  // Zweite Ebene (ebene.js): Mit zusatz 'dae_' wächst jeder Figur an, was unter dae_<Figur> liegt – Hörner, Stacheln, Knochen
  // (assets/formen_<karte>_daemon.js). Solche Fassungen liegen im Lager unter '+<Figur>'.
  zusatz: '',
  teil(id) { return this.zusatz && this.da(this.zusatz + id) ? this.zusatz + id : ''; },
  // Geometrie einer Figur oder null, wenn es sie nicht gibt
  geo(id, stufe = 0) {
    const teil = this.teil(id), key = (teil ? '+' : '') + id + stufe;
    return this.lager[key] || zuEnde(this.geoNach(id, stufe));
  },
  // Dasselbe in kleinen Schritten (für Strom, strom.js)
  * geoNach(id, stufe = 0) {
    const teil = this.teil(id), key = (teil ? '+' : '') + id + stufe;
    if (this.lager[key] || !this.paket(id)) return this.lager[key] || null;
    let g = yield * this.roh(id, stufe);
    if (teil) { const q = g, t = yield * this.roh(teil, stufe); g = this.anhaengen(q, t); }
    return this.lager[key] || (this.lager[key] = g);
  },
  * roh(id, stufe) {
    const P = this.paket(id);
    if (!P.roh) { const roh = yield * Assets.bytesNach(P.daten); if (!P.roh) { P.roh = roh; P.daten = ''; } }
    return yield * this.auspacken(this.kopf(id, stufe), P.roh);
  },
  // b an a hängen (gleiche Bauart). Die Ecken von a behalten ihre Nummern: Teileliste und Augen von a gelten weiter
  anhaengen(a, b) {
    const g = new THREE.BufferGeometry(), n = a.attributes.position.count, m = b.attributes.position.count, I = a.index.array, J = b.index.array, K = new Uint16Array(I.length + J.length);
    for (const k in a.attributes) {
      const p = a.attributes[k], q = b.attributes[k], F = new p.array.constructor((n + m) * p.itemSize);
      F.set(p.array); if (q) F.set(q.array, n * p.itemSize);
      g.setAttribute(k, new THREE.BufferAttribute(F, p.itemSize, p.normalized));
    }
    K.set(I); for (let i = 0; i < J.length; i++) K[I.length + i] = J[i] + n;
    g.setIndex(new THREE.BufferAttribute(K, 1)); g.computeBoundingBox(); g.computeBoundingSphere();
    return g;
  },
  // Geometrien einer Figur freigeben (Kartenwechsel). Gebraucht, werden sie neu ausgepackt
  weg(id) { for (const k of [id + 0, id + 1, '+' + id + 0, '+' + id + 1]) if (this.lager[k]) { this.lager[k].dispose(); delete this.lager[k]; } },
  * auspacken(K, D) {
    const n = K.n, P = new Float32Array(n * 3), N = new Float32Array(n * 3), C = new Float32Array(n * 3), A = new Float32Array(n), U = new Uint8Array(n * 4);
    let p = K.o;
    const u16 = () => { p += 2; return D[p - 2] | (D[p - 1] << 8); };
    for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) P[i * 3 + k] = K.lo[k] + (u16() / 65535) * K.gr[k];
    yield;
    for (let i = 0; i < n; i++) {
      let x = u16() / 32767.5 - 1, y = u16() / 32767.5 - 1;
      const z = 1 - Math.abs(x) - Math.abs(y);
      if (z < 0) { const h = x; x = (1 - Math.abs(y)) * (h < 0 ? -1 : 1); y = (1 - Math.abs(h)) * (y < 0 ? -1 : 1); }
      const l = Math.hypot(x, y, z);
      N[i * 3] = x / l; N[i * 3 + 1] = y / l; N[i * 3 + 2] = z / l;
    }
    yield;
    for (let i = 0; i < n * 3; i++) { C[i] = Math.pow(D[p++] / 255, TON_FIGUR); } // gespeichert ist die Wurzel; ein Wert unter 2 hellt dunkle Stoffe auf, ohne helle auszubleichen
    yield;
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
    yield;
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
  // bau: Körperbau (tools/formen/koerper.mjs), ohne ihn das Skelett der KayKit-Figuren · eigen: eigene Knochen der Figur (kopf.s)
  skelett(bau, eigen) {
    const root = new THREE.Group(), bones = {}, liste = [], K = bau ? FORMEN_DATEN.koerper[bau] : null;
    const dazu = (name, eltern, p, q) => {
      const b = bones[name] = new THREE.Bone();
      b.name = name; b.position.set(...p); if (q) b.quaternion.set(...q);
      (eltern < 0 ? root : liste[eltern]).add(b);
      liste.push(b);
    };
    if (eigen) eigen.forEach(([name, e, x, y, z]) => { const v = e < 0 ? [0, 0, 0, 0, 0] : eigen[e]; dazu(name, e, [x - v[2], y - v[3], z - v[4]]); });
    else FORMEN_DATEN.knochen.forEach(([name, eltern, p, q], i) => dazu(name, eltern, K ? K.p[i] : p, q));
    root.updateMatrixWorld(true);
    return { root, bones, liste };
  },
  bein(bau) { return bau ? FORMEN_DATEN.koerper[bau].bein : 1; }, // so viel länger sind die Beine
  // Bewegungen eines Pakets (KayKit) für einen Körperbau. Die Drehungen gelten für jeden Körper; Lagen wachsen mit den Beinen.
  // Danach wird die Hüfte Bild für Bild so gehoben, dass der tiefste Punkt der Figur (im Stehen die Sohle, im Liegen Rücken
  // oder Kopf) so über dem Boden ist wie im Original: Füße versinken nicht und schweben nicht.
  // namen: nur diese Bewegungen (ohne Angabe alle); was schon umgerechnet ist, wird nicht noch einmal gerechnet.
  // was: Wünsche je Bewegung (Bosse, bosskoerper.js): vor: so viel vom Vorrücken der Hüfte bleibt (0…1) · boden: die Füße
  // bleiben am Boden, gesprungen wird im Spiel · griff: so weit vor der rechten Hand fasst die linke den Stiel (m) ·
  // stange: Richtung, in die die Waffe zeigt [x, y, z] (Stab aufrecht) · faeuste: die linke Faust schlägt neben der rechten
  // zu, so weit auseinander (m) · was.stil: eigener Name im Zwischenspeicher
  _bew: {},
  bewegungen(paket, bau, namen, was) { return zuEnde(this.bewegungenNach(paket, bau, namen, was)); },
  // Dasselbe in kleinen Schritten (für Strom, strom.js): Nach jedem yield darf ein Bild gezeichnet werden
  * bewegungenNach(paket, bau, namen, was = {}) {
    const clips = Assets.clips[paket], K = bau ? FORMEN_DATEN.koerper[bau] : null, key = paket + ':' + bau + (was.stil ? ':' + was.stil : '');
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
      const c = clips[name], S = [], O = was[name] || {}, hand = O.griff !== undefined || O.stange || O.faeuste ? { up: [], lo: [], sl: [] } : null;
      for (const t of c.tracks) {
        const d = t.name.lastIndexOf('.'), b = t.name.slice(0, d), i = nr[b];
        if (t.name.endsWith('.position')) {
          const von = FORMEN_DATEN.knochen[i][2], nach = K.p[i], m = /^(root|hips|upperleg)/.test(b) ? K.bein : 1, V = t.values.slice();
          for (let j = 0; j < V.length; j++) V[j] = nach[j % 3] + (V[j] - von[j % 3]) * (j % 3 === 2 && O.vor !== undefined ? m * O.vor : m);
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
        T[i] = (i / (n - 1)) * c.duration; D[i] = (O.boden ? Math.min(0, h) : h > 0 ? h * K.bein : h) - tief(neu, PN);
        neu.bones.hips.position.toArray(H, i * 3);
        if (hand) this.haende(neu.bones, O, hand);
        if (i % 12 === 11) yield;
      }
      for (let i = 0; i < n; i++) H[i * 3 + 1] += (D[Math.max(0, i - 1)] + 2 * D[i] + D[Math.min(n - 1, i + 1)]) / 4; // etwas geglättet
      spieler.forEach((m) => { m.stopAllAction(); m.uncacheRoot(m.getRoot()); });
      const weg = { 'hips.position': 1 }, neueSpuren = [new THREE.VectorKeyframeTrack('hips.position', T, H)];
      if (hand) for (const [k, b] of [['up', 'upperarml'], ['lo', 'lowerarml'], ['sl', 'handslotr']]) if (hand[k].length) { weg[b + '.quaternion'] = 1; neueSpuren.push(new THREE.QuaternionKeyframeTrack(b + '.quaternion', T, hand[k])); }
      roh.tracks = S.filter((t) => !weg[t.name]).concat(neueSpuren);
      aus[name] = roh;
      yield;
    }
    return aus;
  },
  // Waffe und linke Hand in dieser Pose zurechtrücken und die Drehungen anhängen (Vorzeichen ohne Sprung). Die Arme der Figuren
  // sind länger und die Schultern breiter als im Original: Ohne das griffe die linke Hand neben den Stiel.
  haende(B, O, aus) {
    const q = _fq, r = B.handslotr, dazu = (L, b) => { const a = b.quaternion, l = L.length, s = l && L[l - 4] * a.x + L[l - 3] * a.y + L[l - 2] * a.z + L[l - 1] * a.w < 0 ? -1 : 1; L.push(a.x * s, a.y * s, a.z * s, a.w * s); };
    if (O.stange) {
      r.quaternion.copy(r.userData.ruhe || (r.userData.ruhe = r.quaternion.clone())); r.updateMatrixWorld(true);
      r.getWorldQuaternion(q);
      _fa.set(0, 1, 0).applyQuaternion(q); // im Raum des Griffs zeigt die Waffe entlang y
      q.premultiply(_fq2.setFromUnitVectors(_fa, _fb.set(...O.stange).normalize()));
      r.quaternion.copy(r.parent.getWorldQuaternion(_fq2).invert().multiply(q)); r.updateMatrixWorld(true);
      dazu(aus.sl, r);
    }
    if (O.griff !== undefined) {
      _fa.setFromMatrixPosition(r.matrixWorld); _fb.set(0, 1, 0).transformDirection(r.matrixWorld);
      _fc.setFromMatrixPosition(B.handslotl.matrixWorld);
      const u = _fd.copy(_fc).sub(_fa).dot(_fb), weit = Math.sqrt(Math.max(0, _fd.lengthSq() - u * u));
      // Lässt die Hand die Waffe im Original los (weit weg vom Stiel), bleibt sie frei
      const k = 1 - smoothstep(0.65, 1.05, weit), ziel = _fd.copy(_fa).addScaledVector(_fb, O.griff).sub(_fc).multiplyScalar(k).add(_fc);
      const u0 = B.upperarml.quaternion.clone(), l0 = B.lowerarml.quaternion.clone();
      this.armGreift(B, 'l', ziel);
      dazu(aus.up, B.upperarml); dazu(aus.lo, B.lowerarml);
      B.upperarml.quaternion.copy(u0); B.lowerarml.quaternion.copy(l0); // der Mixer schreibt nur, was sich ändert
    } else if (O.faeuste) {
      _fb.setFromMatrixPosition(B.upperarml.matrixWorld).sub(_fc.setFromMatrixPosition(B.upperarmr.matrixWorld)).normalize();
      const ziel = _fd.setFromMatrixPosition(r.matrixWorld).addScaledVector(_fb, O.faeuste), u0 = B.upperarml.quaternion.clone(), l0 = B.lowerarml.quaternion.clone();
      this.armGreift(B, 'l', ziel.clone());
      dazu(aus.up, B.upperarml); dazu(aus.lo, B.lowerarml);
      B.upperarml.quaternion.copy(u0); B.lowerarml.quaternion.copy(l0);
    }
  },
  // Arm so beugen, dass der Griffpunkt der Hand (handslot) bei ziel (Welt) liegt; der Ellbogen bleibt auf seiner Seite
  armGreift(B, s, ziel) {
    const up = B['upperarm' + s], lo = B['lowerarm' + s], sl = B['handslot' + s], S = new THREE.Vector3().setFromMatrixPosition(up.matrixWorld), E = new THREE.Vector3().setFromMatrixPosition(lo.matrixWorld), T = new THREE.Vector3().setFromMatrixPosition(sl.matrixWorld);
    const a = S.distanceTo(E), b = E.distanceTo(T), dir = ziel.clone().sub(S), d = clamp(dir.length(), Math.abs(a - b) + 0.01, (a + b) * 0.995);
    dir.normalize();
    const aus = E.clone().sub(S); aus.addScaledVector(dir, -aus.dot(dir));
    if (aus.lengthSq() < 1e-5) aus.set(0, -1, -0.3).addScaledVector(dir, dir.y + 0.3 * dir.z);
    aus.normalize();
    const c = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1);
    this.schwenken(up, E, S.clone().addScaledVector(dir, a * c).addScaledVector(aus, a * Math.sqrt(1 - c * c)));
    this.schwenken(lo, T.setFromMatrixPosition(sl.matrixWorld), S.addScaledVector(dir, d));
  },
  // Knochen um sein Gelenk schwenken, bis der Punkt von (Welt) in Richtung nach zeigt
  schwenken(knochen, von, nach) {
    const p = _fa.setFromMatrixPosition(knochen.matrixWorld);
    _fq.setFromUnitVectors(_fb.copy(von).sub(p).normalize(), _fc.copy(nach).sub(p).normalize()).multiply(knochen.getWorldQuaternion(_fq2));
    knochen.quaternion.copy(knochen.parent.getWorldQuaternion(_fq2).invert().multiply(_fq));
    knochen.updateMatrixWorld(true);
  },
};
const _fq = new THREE.Quaternion(), _fq2 = new THREE.Quaternion(), _fa = new THREE.Vector3(), _fb = new THREE.Vector3(), _fc = new THREE.Vector3(), _fd = new THREE.Vector3();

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
