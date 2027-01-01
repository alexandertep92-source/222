'use strict';

// Truhen und Schreine: alle gleichen Teile in einem Zeichenaufruf (GPU Instancing).
// Auf der Karte stehen 16 Truhen (mit der Schatzkarte 32, dazu Gratistruhen) und 8 Schreine. Als einzelne Netze
// kostete jede Truhe bis zu sechs und jeder Schrein fünf Zeichenaufrufe, Schatten noch nicht mitgezählt – auf der
// Herbstkarte ein Viertel des ganzen Bildes. game.js führt nur noch Zahlen (Ort, Drehung, Deckel, Ladung);
// gezeichnet wird hier: Je Bild trägt Fund.jeBild() jedes Stück, das im Bild ist, in die gemeinsamen Netze ein.
const FUND_WEIT = 170;  // m zur Kamera: dahinter liegt alles im Nebel; auf den letzten 12 m schrumpfen die Stücke weg
const FUND_WURF = 46;   // m zur Spielfigur: so weit werfen sie Schatten (wie die Deko)
const _fundKasten = new Float32Array(6), _fundM = new THREE.Matrix4(), _fundR = new THREE.Matrix4();

const Fund = {
  teile: null, wurf: [], zeit: 0, saeule: null,

  // Gemeinsames Netz für ein Teil. max: höchste Anzahl; umriss: Breite; farbe: Instanzfarben (gleiches Programm
  // wie die Deko); folge: renderOrder; schatten: nur fürs Schattenbild (siehe finalizeDeco in world.js)
  netz(name, geo, material, o = {}) {
    const max = o.max || 64, m = new THREE.InstancedMesh(geo, material, max), t = { m, max, n: 0, umriss: null, schatten: !!o.schatten };
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    if (o.farbe) m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3).fill(1), 3);
    if (o.folge) m.renderOrder = o.folge;
    if (o.schatten) { m.castShadow = true; this.wurf.push(m); }
    if (o.umriss && GFX.outline) {
      t.umriss = new THREE.InstancedMesh(geo, outlineMaterial(o.umriss), max);
      t.umriss.instanceMatrix = m.instanceMatrix; // dieselben Orte, einmal hochgeladen
    }
    for (const k of [m, t.umriss]) if (k) { k.frustumCulled = false; k.matrixAutoUpdate = false; k.count = 0; k.visible = false; W.scene.add(k); }
    this.teile[name] = t;
    return t;
  },

  // Beim Laden (Warmup), einmal für alle Karten
  bauen() {
    if (this.teile) return;
    let T = null, S = null;
    try { T = truheGeknetet(); } catch (e) { console.warn('Truhe nicht nutzbar:', e && e.message); T = truheFormen(); }
    if (Props.ok()) {
      try { S = schreinKK(); } catch (e) { console.warn('Welt-Modelle nicht nutzbar:', e && e.message); Props.broken = true; }
    }
    if (!S) S = schreinFormen();
    this.teile = {};
    this.angel = T.angel;
    for (const art of ['normal', 'gratis']) {
      const g = T[art];
      this.netz(art + 'Zu', g.zu, T.mat, { umriss: T.umriss });
      this.netz(art + 'Fern', g.fern, T.mat, { max: 128 });
      this.netz(art + 'Offen', g.unten, T.mat, { max: 16, umriss: T.umriss });
      this.netz(art + 'Deckel', g.deckel, T.mat, { max: 16, umriss: T.umriss });
    }
    this.netz('schrein', S.nah, S.mat, { max: 16, farbe: true });
    this.netz('schreinFern', S.fern, S.mat, { max: 16, farbe: true });
    // Kristall: leuchtend oder (benutzt) erloschen – zwei Materialien, dasselbe Programm wie die Edelsteine
    const stein = GEO.oct.clone().scale(0.9, 1.6, 0.9);
    const kristall = (o) => GFX.hq ? Surf.figur(new THREE.MeshStandardMaterial(Object.assign({ roughness: 0.2, flatShading: true }, o)), 'juwel')
      : new THREE.MeshLambertMaterial(Object.assign({ flatShading: true }, o)); // wie die Edelsteine
    this.netz('kristall', stein, kristall({ color: 0xc9a6ff, emissive: 0x7a3cf0, emissiveIntensity: 1.4 }), { max: 16, farbe: true });
    this.netz('kristallAus', stein, kristall({ color: 0x77737f, emissive: 0x111111, emissiveIntensity: 0.2 }), { max: 16, farbe: true });
    // Ringe am Boden: bereit, benutzt, und die Füllung, die mit der Ladung wächst
    const flach = (deck) => amBoden(new THREE.MeshBasicMaterial({ color: 0xc58bff, transparent: true, opacity: deck, depthWrite: false }));
    const ring = new THREE.RingGeometry(3.25, 3.6, 48).rotateX(-Math.PI / 2), scheibe = new THREE.RingGeometry(0, 3.25, 48, 4).rotateX(-Math.PI / 2);
    this.netz('ring', ring, flach(0.45), { max: 16 });
    this.netz('ringAus', ring, flach(0.1), { max: 16 });
    this.netz('ladung', scheibe, flach(0.3), { max: 16 });
    // Lichtsäulen über den Truhen: Farbe und Stärke je Exemplar; nach dem Wasser gezeichnet, sonst deckt es sie zu
    const zyl = new THREE.CylinderGeometry(0.9, 0.9, 7, 16, 1, true).translate(0, 3.5, 0), sf = new THREE.InstancedBufferAttribute(new Float32Array(128 * 4), 4);
    zyl.setAttribute('aFarbe', sf.setUsage(THREE.DynamicDrawUsage));
    this.saeule = this.netz('saeule', zyl, saeulenMaterial(), { max: 128, folge: 4 });
    this.saeule.farbe = sf;
    const hell = GFX.bloom ? 1.25 : 1;
    this.selten = Rahmen.SELTEN.map((f) => new THREE.Color(f).multiplyScalar(hell)); // Farben der Ausrüstung
    this.gold = new THREE.Color(0xffd75e).multiplyScalar(hell); this.lila = new THREE.Color(0xc58bff).multiplyScalar(hell);
    if (GFX.shadows) {
      if (!Deco.casterMat) Deco.casterMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      this.netz('wurfTruhe', T.normal.fern, Deco.casterMat, { farbe: true, schatten: true });
      this.netz('wurfSchrein', S.fern, Deco.casterMat, { max: 16, farbe: true, schatten: true });
      this.netz('wurfKristall', stein, Deco.casterMat, { max: 16, farbe: true, schatten: true });
      schattenSchalter();
    }
  },

  // Ein Exemplar eintragen: Drehung um y als Kosinus und Sinus, g = Größe
  setze(t, x, y, z, c, s, g) {
    if (t.n >= t.max) return;
    const a = t.m.instanceMatrix.array, o = t.n++ * 16;
    a[o] = c * g; a[o + 1] = 0; a[o + 2] = -s * g; a[o + 3] = 0;
    a[o + 4] = 0; a[o + 5] = g; a[o + 6] = 0; a[o + 7] = 0;
    a[o + 8] = s * g; a[o + 9] = 0; a[o + 10] = c * g; a[o + 11] = 0;
    a[o + 12] = x; a[o + 13] = y; a[o + 14] = z; a[o + 15] = 1;
  },
  imBild(x, y, z, r, h) {
    const B = _fundKasten;
    B[0] = x - r; B[1] = y - 0.5; B[2] = z - r; B[3] = x + r; B[4] = y + h; B[5] = z + r;
    return imBlick(B, 0, 0.3);
  },

  // Je Bild nach dem Setzen der Kamera und vor FX.glow.end(). vdt: vergangene Spielzeit (Pause: 0, alles steht)
  jeBild(vdt) {
    if (!this.teile) { if (!G) return; this.bauen(); }
    const T = this.teile;
    for (const k in T) T[k].n = 0;
    if (G) {
      this.zeit += vdt;
      this.truhen(T); this.schreine(T, vdt);
    }
    for (const k in T) {
      const t = T[k], n = t.n;
      t.m.count = n; t.m.visible = n > 0 && !t.schatten; // Schattenwerfer schaltet Deco.casterSwitch ein
      if (t.umriss) { t.umriss.count = n; t.umriss.visible = n > 0; }
      if (!n) continue;
      const m = t.m.instanceMatrix;
      m.updateRange.offset = 0; m.updateRange.count = n * 16; m.needsUpdate = true;
      if (t.farbe) { t.farbe.updateRange.offset = 0; t.farbe.updateRange.count = n * 4; t.farbe.needsUpdate = true; }
    }
  },
  truhen(T) {
    const k = GFX.camPos, f = GFX.focusUniform.value;
    for (const c of G.chests) {
      const co = Math.cos(c.rot), si = Math.sin(c.rot), d = Math.hypot(c.x - k.x, c.y - k.y, c.z - k.z);
      if (T.wurfTruhe && (c.x - f.x) ** 2 + (c.z - f.z) ** 2 < FUND_WURF * FUND_WURF) this.setze(T.wurfTruhe, c.x, c.y, c.z, co, si, 1);
      if (d > FUND_WEIT || !this.imBild(c.x, c.y, c.z, 1.1, 7)) continue;
      const g = Math.min(1, (FUND_WEIT - d) / 12), art = c.free ? 'gratis' : 'normal';
      // nah mit Umriss, ab 28 m die schlichte Truhe ohne Umriss (der wäre dort schmaler als ein Pixel) – ein Viertel
      // der Dreiecke. Offen (Deckel klappt auf) immer in zwei Teilen
      if (c.deckel > 0) {
        this.setze(T[art + 'Offen'], c.x, c.y, c.z, co, si, 1);
        const t = T[art + 'Deckel'], h = this.angel;
        if (t.n < t.max) {
          _fundM.makeRotationY(c.rot).setPosition(c.x, c.y, c.z);
          _fundM.multiply(_fundR.makeRotationX(-c.deckel).setPosition(h.x, h.y, h.z)).toArray(t.m.instanceMatrix.array, t.n++ * 16);
        }
      } else this.setze(T[art + (d < 28 ? 'Zu' : 'Fern')], c.x, c.y, c.z, co, si, g);
      const S = this.saeule;
      if (!c.opened && S.n < S.max) {
        const a = S.farbe.array, o = S.n * 4, F = c.free ? this.lila : this.gold;
        a[o] = F.r; a[o + 1] = F.g; a[o + 2] = F.b; a[o + 3] = 0.2 + Math.sin(this.zeit * 3 + c.x) * 0.07;
        this.setze(S, c.x, c.y, c.z, 1, 0, g);
      }
    }
    // Erbeutete Ausrüstung: kleine Truhe, die schwebt und sich dreht, mit einer Lichtsäule in der Farbe ihrer Seltenheit
    for (const it of Pickups.items) {
      if (it.kind !== 'ding') continue;
      const a = App.alpha, r = it.was[1], F = this.selten[r], S = this.saeule;
      let x = ilerp(it.px, it.x, a), z = ilerp(it.pz, it.z, a), y = groundHeight(x, z) + 0.4 + Math.sin(it.t * 2.4) * 0.12, g = 0.6 * Math.min(1, it.t * 5);
      if (it.att && it.d0 > 0) { sogKurve(it, x, y, z, a); x = _sog.x; y = _sog.y; z = _sog.z; g *= _sog.k; }
      else if (S.n < S.max) {
        const f = S.farbe.array, o = S.n * 4;
        f[o] = F.r; f[o + 1] = F.g; f[o + 2] = F.b; f[o + 3] = 0.3 + r * 0.05 + Math.sin(this.zeit * 4 + it.t) * 0.06;
        this.setze(S, x, y - 0.5, z, 1, 0, 0.55 + r * 0.09);
      }
      FX.glow.add(x, y + 0.3, z, 2.4 + r * 0.3, F.r, F.g, F.b, 0.5);
      if (this.imBild(x, y, z, 0.8, 2)) this.setze(T[r >= 3 ? 'gratisZu' : 'normalZu'], x, y, z, Math.cos(it.t * 1.6), Math.sin(it.t * 1.6), g);
    }
  },
  schreine(T, vdt) {
    const k = GFX.camPos, f = GFX.focusUniform.value, wippe = Math.sin(this.zeit * 2) * 0.15;
    for (const s of G.shrines) {
      s.dreh += vdt * (s.used ? 0.2 : 1.5);
      const co = Math.cos(s.dreh), si = Math.sin(s.dreh), yk = s.y + 2.7 + wippe, d = Math.hypot(s.x - k.x, s.y - k.y, s.z - k.z);
      if (!s.used) FX.glow.add(s.x, yk + 0.2, s.z, 4 + s.charge * 3, 0.75, 0.5, 1, 0.45 + s.charge * 0.3);
      if (T.wurfSchrein && (s.x - f.x) ** 2 + (s.z - f.z) ** 2 < FUND_WURF * FUND_WURF) {
        this.setze(T.wurfSchrein, s.x, s.y, s.z, 1, 0, 1); this.setze(T.wurfKristall, s.x, yk, s.z, co, si, 1);
      }
      if (d > FUND_WEIT || !this.imBild(s.x, s.y, s.z, 4, 4.6)) continue;
      const g = Math.min(1, (FUND_WEIT - d) / 12);
      this.setze(d < 30 ? T.schrein : T.schreinFern, s.x, s.y, s.z, 1, 0, g);
      this.setze(s.used ? T.kristallAus : T.kristall, s.x, yk, s.z, co, si, g);
      if (d < 120) this.setze(s.used ? T.ringAus : T.ring, s.x, s.y + 0.12, s.z, 1, 0, 1);
      if (!s.used && s.charge > 0) this.setze(T.ladung, s.x, s.y + 0.14, s.z, 1, 0, s.charge);
    }
  },
};

// ---------- Formen ----------
// Zwei Geometrien zu einer
function fundPaar(a, b, h) {
  const B = new SiteBatch(); B.asche = false;
  B.add(a, 0, 0, 0, 0, 1); B.add(b, h ? h.x : 0, h ? h.y : 0, h ? h.z : 0, 0, 1);
  return B.geometry();
}
// Truhe (tools/formen/dinge.mjs): Eiche, Eisenbänder, Messing, als Schloss ein gehörnter Totenkopf; die Mimik ist aus
// denselben Teilen. Gratistruhen: Beschläge aus violettem Metall, geschwärztes Holz.
// zu: geschlossen; unten + deckel: offen, voller Gold; fern: geschlossen mit einem Fünftel der Dreiecke
const TRUHE_ANGEL = [0, 0.6, -0.42]; // Scharnier (ANGEL in dinge.mjs)
function truheGeknetet() {
  const g = (id, stufe) => { const B = new SiteBatch(); B.asche = false; B.add(Formen.geo('ding_' + id, stufe), 0, 0, 0, 0, 1); return B.geometry(); };
  const T = { zu: g('truhe', 0), fern: g('truhe', 1), unten: g('truheAuf', 0), deckel: g('truheDeckel', 0) }, gratis = {};
  const violett = (h) => {
    if (h.h > 0.085 && h.h < 0.17 && h.s > 0.4) { h.h = 0.77; h.s = Math.min(1, h.s * 0.95); h.l = Math.min(0.75, h.l * 1.12); return true; }
    if (h.h > 0.03 && h.h <= 0.085 && h.s > 0.2) { h.h = 0.74; h.s *= 0.45; h.l *= 0.8; return true; }
    return false;
  };
  const P = T.unten.attributes.position, innen = (i) => Math.abs(P.getX(i)) < 0.525 && Math.abs(P.getZ(i)) < 0.34 && P.getY(i) > 0.42; // das Gold darin bleibt Gold
  for (const k in T) gratis[k] = Props.recolor(T[k], k === 'unten' ? (h, i) => !innen(i) && violett(h) : violett);
  return { normal: T, gratis, angel: new THREE.Vector3(...TRUHE_ANGEL), umriss: 0.035, mat: mat({ vertexColors: true, rough: 0.55, metal: 0.15, rim: 0.2 }) };
}
// Schrein: Sockel mit Säulenstumpf, Kerzen und vier Eckpfosten (Abstand 3,4 – passend zu den Hindernissen aus game.js)
function schreinKK() {
  const B = new SiteBatch(); B.asche = false;
  B.add(mergeParts([
    { geo: GEO.cyl12, color: 0x8b959c, pos: [0, 0.12, 0], scale: [2.9, 0.34, 2.9] },
    { geo: GEO.cyl12, color: 0xa8b2b8, pos: [0, 0.36, 0], scale: [2.1, 0.2, 2.1] },
  ]), 0, 0, 0, 0, 1);
  B.add(Props.geo('column', 1.4), 0, 0.42, 0, Math.PI / 4, 1);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4;
    B.add(Props.geo('fencePost', 1.1), Math.cos(a) * 3.4, -0.05, Math.sin(a) * 3.4, -a, 1);
    const ca = a + Math.PI / 4;
    B.add(Props.geo('candles', 1), Math.cos(ca) * 0.95, 0.42, Math.sin(ca) * 0.95, -ca, 0.9);
  }
  const nah = B.geometry();
  // ferne Stufe (ab 30 m zur Kamera): ohne die kleinen Kerzen – 40 % der Dreiecke
  B.items = B.items.filter((it) => it.geo !== Props.geo('candles', 1));
  const m = mat({ vertexColors: true, rough: 0.9, art: false });
  addWind(m, 0); // nur der Durchblick: Pfosten verdecken nie die Spielfigur
  return { nah, fern: B.geometry(), mat: m };
}
// Ohne Modelle: aus Grundformen
function truheFormen() {
  const halb = new THREE.CylinderGeometry(0.5, 0.5, 1, 16, 1, false, 0, Math.PI), R = Math.PI / 2, angel = new THREE.Vector3(0, 0.76, -0.45);
  const satz = (holz) => {
    const unten = mergeParts([
      { geo: GEO.rbox, color: holz, pos: [0, 0.38, 0], scale: [1.3, 0.75, 0.9] },
      { geo: GEO.rbox, color: 0x3a2412, pos: [0, 0.78, 0], scale: [1.2, 0.08, 0.8] },
      { geo: GEO.rbox, color: 0xffcf4a, pos: [-0.42, 0.4, 0], scale: [0.14, 0.8, 0.96] },
      { geo: GEO.rbox, color: 0xffcf4a, pos: [0.42, 0.4, 0], scale: [0.14, 0.8, 0.96] },
    ]), deckel = mergeParts([
      { geo: halb, color: holz, pos: [0, 0, 0.45], scale: [0.9, 1.3, 0.9], rot: [0, 0, R] },
      { geo: halb, color: 0xffcf4a, pos: [-0.42, 0, 0.45], scale: [0.92, 0.14, 0.92], rot: [0, 0, R] },
      { geo: halb, color: 0xffcf4a, pos: [0.42, 0, 0.45], scale: [0.92, 0.14, 0.92], rot: [0, 0, R] },
      { geo: GEO.rbox, color: 0xffcf4a, pos: [0, -0.05, 0.93], scale: [0.24, 0.3, 0.1] },
    ]), zu = fundPaar(unten, deckel, angel);
    return { unten, deckel, zu, fern: zu };
  };
  return { normal: satz(0xa0612d), gratis: satz(0x7c46d8), angel, umriss: 0.04, mat: mat({ vertexColors: true, rough: 0.55, metal: 0.25, rim: 0.2 }) };
}
function schreinFormen() {
  const parts = [
    { geo: GEO.cyl12, color: 0xa39b89, pos: [0, 0.2, 0], scale: [2.4, 0.4, 2.4] },
    { geo: GEO.cyl12, color: 0xc4bcaa, pos: [0, 1.05, 0], scale: [1.1, 1.4, 1.1] },
    { geo: GEO.cyl12, color: 0xa39b89, pos: [0, 1.85, 0], scale: [1.4, 0.25, 1.4] },
    { geo: GEO.ball1, color: 0x6fa34a, pos: [0.3, 0.42, 0.4], scale: [1.2, 0.3, 1.0] },
  ];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI / 4, x = Math.cos(a) * 3.4, z = Math.sin(a) * 3.4;
    parts.push({ geo: GEO.rbox, color: 0xc4bcaa, pos: [x, 1.05, z], scale: [0.5, 2.3, 0.5] });
    parts.push({ geo: GEO.rbox, color: 0xa39b89, pos: [x, 2.3, z], scale: [0.7, 0.25, 0.7] });
  }
  const g = mergeParts(parts);
  return { nah: g, fern: g, mat: mat({ vertexColors: true, rough: 0.92 }) };
}
