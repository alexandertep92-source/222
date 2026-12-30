// Arschhero – Helden und Skelett-Gegner, geknetet (siehe knete.mjs). Sie hängen am Skelett der KayKit-Animationen
// (skelett.json; CC0, Kay Lousberg) und stehen darum in dessen Ruhepose: Arme waagrecht zur Seite, Daumen nach vorn, vorn ist
// +z, links +x. Waffen liegen in der Hand und zeigen nach +z.
import { K, Figur, TAU, stufe, lin, treffer } from './knete.mjs';
import { auge } from './gegner.mjs';

const mische = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const HAND = [0.8831, 1.0493, 0]; // Griff (handslot) in der Ruhepose
const re = (x, y, z) => [-HAND[0] + x, HAND[1] + y, z], li = (x, y, z) => [HAND[0] + x, HAND[1] + y, z];

// ---------- Knochen je Punkt ----------
// Der Rumpf biegt sich nach Höhe – alle Schichten (Hemd, Rüstung, Gürtel) mit derselben Funktion, so stößt nichts durch
const rumpf = (x, y) => { const a = stufe(0.5, 0.74, y), b = stufe(0.8, 1.02, y); return { hips: 1 - a, spine: a * (1 - b), chest: a * b }; };
const rock = (x, y, z) => { const s = 0.7 * stufe(0.58, 0.24, y), l = stufe(-0.14, 0.14, x); return Object.assign(rumpf(x, y), { hips: (1 - stufe(0.5, 0.74, y)) * (1 - s), upperlegl: s * l, upperlegr: s * (1 - l) }); };
const seite = (x) => (x > 0 ? 'l' : 'r');
const arm = (x) => { const s = seite(x), q = Math.abs(x), a = stufe(0.39, 0.53, q), b = stufe(0.68, 0.76, q); return { ['upperarm' + s]: 1 - a, ['lowerarm' + s]: a * (1 - b), ['hand' + s]: a * b }; };
const bein = (x, y, z) => { const s = seite(x), a = stufe(0.36, 0.22, y), b = stufe(0.17, 0.09, y), c = b * stufe(0.07, 0.15, z); return { ['upperleg' + s]: 1 - a, ['lowerleg' + s]: a * (1 - b), ['foot' + s]: a * (b - c), ['toes' + s]: a * c }; };
const schulter = (x) => ({ chest: 0.45, ['upperarm' + seite(x)]: 0.55 });
const kragen = (x) => { const s = 0.6 * stufe(0.2, 0.42, Math.abs(x)); return { chest: 1 - s, ['upperarm' + seite(x)]: s }; };
const bart = (x, y) => { const s = stufe(1.12, 0.86, y); return { head: 1 - s, chest: s }; };

// ---------- Farben, die mehrere Figuren teilen ----------
const GOLD = 0xffc542, STAHL = 0xc6d0de, LEDER = 0x7a4a2c, LEDER2 = 0x5b3524, WEISS = 0xfff6e2;
const wie = (c, hell, von, bis, s = 0.5) => ([x, y, z], n, k) => mische(k, lin(hell), s * stufe(von, bis, n[1])); // oben heller
const stern = (a, b, n = 5, dreh = 0) =>
  [...Array(n * 2)].map((_, i) => { const w = (i / (n * 2)) * TAU + dreh, r = i % 2 ? b : a; return [Math.sin(w) * r, Math.cos(w) * r]; });

// ---------- Bausteine ----------
// Kopf mit Gesicht: große runde Kugel, Backen, Nase, Ohren. Liefert das Stück zurück (für treffer)
function kopf(F, o) {
  const S = F.stueck({ art: 'haut', k: 0.1, mischung: 0.03, farbe: o.haut, knochen: 'head', ao: 0.3, malen: ([x, y, z], n, c) => mische(c, lin(o.wange || 0xf08a78), 0.42 * stufe(0.13, 0.03, Math.hypot(Math.abs(x) - 0.27, (y - 1.545) * 1.25)) * stufe(0.1, 0.5, n[2])) });
  S.dazu(K.ei([0, 1.7, 0], [0.47, 0.44, 0.44])).dazu(K.ei([0, 1.53, 0.07], [0.36, 0.24, 0.33]));
  if (o.ohr === 'spitz') S.paar(K.blatt([0.4, 1.64, -0.02], [0.36, 0.1, 0.045], { rot: [0, 0.45, -1.12], woelb: [-2.6, 0.3], form: [0.8, 1, 0.85, 0.55, 0.26, 0.05] }), { k: 0.05 });
  else if (o.ohr !== null) S.paar(K.ei([o.ohr || 0.455, 1.62, 0.0], [0.07, 0.115, 0.08], { rot: [0, 0.35, -0.1] }), { k: 0.05 });
  const n = o.nase || [0.06, 0.055, 0.06]; S.dazu(K.ei([0, 1.59 + (o.nasey || 0), 0.45], n), { k: 0.045, farbe: o.nasef || o.haut, vor: 0.6 });
  if (o.mund) { // [Höhe, halbe Breite, Krümmung nach oben, Dicke]: weiche Linie auf der Haut
    const [my, mb, mk, md] = o.mund, P = [-1, -0.55, 0, 0.55, 1].map((t) => treffer(S, [mb * t, my + mk * t * t, 2], [0, 0, -1], 0.004).p);
    F.stueck({ art: 'haut', k: 0.01, farbe: 0x7d2f2a, knochen: 'head', wichtig: 1.1, ao: 0 }).dazu(K.kette(P, [md * 0.45, md, md * 1.1, md, md * 0.45]));
  }
  const ax = o.augex || 0.175, p = treffer(S, [ax, 1.69 + (o.augey || 0), 2], [0, 0, -1], 0.028).p;
  F.augenPaar(p, o.auge || [0.098, 0.122, 0.06], { blick: [0.3, 0.05, 1], lid: o.lid || o.haut, sorte: o.sorte || auge(0, 0, 6) });
  if (o.wimpern) { // Lidstrich: folgt dem oberen Rand des Auges und schwingt außen aus
    const [rx, ry] = o.auge, b = (w, d, z) => [p[0] + Math.cos(w) * rx * d, p[1] + Math.sin(w) * ry * d, p[2] + z];
    F.stueck({ art: 'leder', k: 0.01, farbe: o.wimpern, wichtig: 1.5, knochen: 'head', ao: 0, grat: 0 }).paar(K.kette([b(2.55, 0.98, 0.05), b(2.0, 1.04, 0.052), b(1.4, 1.07, 0.044), b(0.85, 1.1, 0.026), b(0.5, 1.2, 0.0), b(0.52, 1.5, -0.03)], [0.006, 0.012, 0.016, 0.019, 0.015, 0.004]));
  }
  if (o.braue) {
    const B = F.stueck({ art: 'haar', k: 0.03, farbe: o.braue, wichtig: 1, knochen: 'head' }), h = 1.84 + (o.brauey || 0), r1 = o.brauer || 0.034, q = treffer(S, [ax - 0.085, h - (o.zorn || 0), 2], [0, 0, -1], -0.01).p, r = treffer(S, [ax + 0.085, h + (o.zorn || 0) * 0.4, 2], [0, 0, -1], -0.01).p;
    if (o.buschig) B.paar(K.kette([q, [ax, h + 0.03, (q[2] + r[2]) / 2 + 0.035], [ax + 0.15, h + 0.01 + o.buschig * 0.4, r[2] - 0.02], [ax + 0.22 + o.buschig * 0.5, h + o.buschig, r[2] - 0.07]], [r1, r1 * 1.25, r1 * 0.8, 0.006]));
    else B.paar(K.kap(q, r, r1, r1 * 0.7));
  }
  return S;
}
// Bartsträhnen: Ketten nebeneinander, unten spitz, dazwischen bleiben Rillen. L: [Abstand zur Mitte, unteres Ende, Dicke],
// von oben (Höhe y, Tiefe z) abwärts; schwung: Bogen der Spitzen zur Seite
function locken(S, L, y, z, schwung = 0) {
  for (const [x, u, r] of L) for (const s of x ? [1, -1] : [1]) {
    const t = (k) => z - x * k; S.dazu(K.kette([[s * x * 0.95, y, t(0.75)], [s * x * 1.1, mitte(y, u, 0.35), t(0.55) + 0.05], [s * x * 0.85 + schwung * 0.4, mitte(y, u, 0.72), t(0.45) + 0.04], [s * x * 0.7 + schwung, u, t(0.4) - 0.03]], [r * 0.7, r, r * 0.72, 0.012]), { k: 0.022 });
  }
}
const mitte = (a, b, t) => a + (b - a) * t;
// Schnauzbart aus zwei Strähnen je Seite, die obere (A) über der unteren (B)
function schnauz(F, farbe, tief, A, B, r) {
  const R = (n) => [0.75, 1.1, 0.95, 0.6, 0.1].slice(0, n - 1).concat(0.12).map((v) => v * r);
  F.stueck({ art: 'haar', k: 0.022, farbe, knochen: 'head', wichtig: 1.2, ao: 0.4, malen: ([x, y, z], n, c) => mische(c, lin(tief), 0.45 * stufe(0.1, -0.75, n[1])) }).paar(K.kette(A, R(A.length))).paar(K.kette(B, R(B.length)));
}
// Hand mit Daumen (greift um die z-Achse)
function hand(F, farbe, art = 'haut', r = 0.118) {
  return F.stueck({ art, k: 0.045, farbe, knochen: arm }).paar(K.ei([0.84, 1.095, 0], [r * 1.05, r * 0.9, r])).paar(K.kap([0.76, 1.1, 0], [0.7, 1.105, 0], r * 0.72, r * 0.66)).paar(K.kap([0.8, 1.08, 0.08], [0.87, 1.03, 0.125], 0.05, 0.042), { k: 0.03 });
}
function aermel(F, farbe, o = {}) {
  const S = F.stueck({ art: o.art || 'stoff', k: 0.05, farbe, knochen: arm, malen: o.malen }), r = o.r || [0.135, 0.115, 0.105], e = o.ende || 0.69;
  return S.paar(K.kap([0.24, 1.1, 0], [0.46, 1.105, -0.005], r[0], r[1])).paar(K.kap([0.46, 1.105, -0.005], [e, 1.105, 0], r[1], r[2]));
}
// Stulpe am Unterarm (Leder, Stahl), zur Hand hin schmaler
const stulpe = (F, farbe, o = {}) => F.stueck({ art: o.art || 'leder', k: 0.03, farbe, knochen: arm, malen: o.malen }).paar(K.dreh([o.von || 0.53, 1.105, 0], [[0, 0], [o.r || 0.138, 0], [(o.r || 0.138) - 0.004, 0.03], [o.r2 || 0.108, 0.2], [0, 0.21]], 0.02, { dir: [1, 0, 0] }));
const armring = (F, x, r, d, farbe, art = 'gold') => F.stueck({ art, k: 0.01, farbe, knochen: arm, wichtig: 0.9 }).paar(K.ring([x, 1.105, 0], r, d, { dir: [1, 0, 0] }));
// Schulterplatte: runde Schale, nach außen offen, mit Rand (steht bei hängendem Arm wie ein Dach über der Schulter)
function schulterplatte(F, farbe, rand, o = {}) {
  const r = o.r || 0.2, m = [0.325, 1.12, 0], q = o.weite || 0.125, art = o.art || 'stahl', schnitt = K.kasten([m[0] + q + 0.5, 1.12, 0], [0.5, 1, 1], 0.01, { rot: [0, 0, -0.18] }), R = r * Math.sqrt(1 - (q / r) ** 2);
  F.stueck({ art, k: 0.03, farbe, knochen: schulter, malen: o.malen }).paar(K.ei(m, [r, r * 0.98, r * 1.02])).weg({ d: (x, y, z) => schnitt.d(Math.abs(x), y, z) }, 0.02);
  F.stueck({ art: o.randArt || 'gold', k: 0.01, farbe: rand, knochen: schulter, wichtig: 1 }).paar(K.ring([m[0] + q - 0.004, 1.12 - q * 0.02, 0], R + 0.004, o.d || 0.03, { dir: [1, -0.18, 0] }));
}
// Flacher Aufnäher auf einem Stück: von p aus in Richtung r bis zur Oberfläche. R: Wölbung der Stelle
function aufnaeher(F, S, p, r, umriss, o) {
  const t = treffer(S, p, r), w = -1 / (2 * (o.R || 0.4));
  return F.stueck({ k: 0.01, wichtig: 1, grat: 0, ...o }).dazu(K.platte(t.p, umriss, o.dick || 0.05, 0.014, { nach: t.n, woelb: [w, w] }));
}
function beine(F, farbe, art = 'stoff', r = 0.135) { return F.stueck({ art, k: 0.05, farbe, knochen: bein, wichtig: 0.9 }).paar(K.kap([0.15, 0.5, 0], [0.17, 0.2, 0], r, r * 0.86)); }
// Stiefel: runde Kappe, Schaft; stulpe: umgeschlagener Rand
function stiefel(F, farbe, o = {}) {
  const S = F.stueck({ art: o.art || 'leder', k: 0.06, farbe, knochen: bein, malen: o.malen, wichtig: 0.95 }), h = o.hoch || 0.27;
  S.paar(K.ei([0.172, 0.085, 0.085], [0.118, 0.098, 0.19])).paar(K.ei([0.17, 0.09, -0.03], [0.108, 0.098, 0.11])).paar(K.kap([0.17, 0.12, -0.01], [0.17, h, 0], 0.112, o.schaft || 0.128));
  if (o.spitze) S.paar(K.kette([[0.172, 0.07, 0.2], [0.174, 0.075, 0.32], [0.176, 0.15, 0.385]], [0.075, 0.05, 0.02]));
  S.nur(K.kasten([0, 0.5, 0], [1, 0.5, 1], 0.01), 0.02); // flache Sohle
  if (o.stulpe) F.stueck({ art: o.stulpeArt || 'leder', k: 0.02, farbe: o.stulpe, knochen: bein, wichtig: 0.8 }).paar(K.ring([0.17, h, 0], 0.118, 0.04, { h: 1.25 }));
  return S;
}
// Umhang: gewölbte Bahn von den Schultern bis zu den Waden, unten in Falten. Schwingt an seiner Kette (js/schwung.js).
// saum: eigene Borte · zeichen: [Umriss, Höhe, Farbe, Oberfläche] aufgenäht
function umhang(F, farbe, innen, saum, o = {}) {
  const u = o.unten || 0.12, B = o.breit || [0.3, 0.46], falten = (x, y) => (o.falten || 0.028) * Math.sin(x * 15 + Math.sin(y * 3) * 0.6) * stufe(1.0, 0.25, y);
  const lage = (x, y, z) => z + 0.115 * stufe(1.15, 0.72, y) - 0.12 * stufe(0.9, 1.2, y) + falten(x, y);
  const bahn = (d, r, a) => { const P = []; for (let i = 0; i <= 8; i++) { const t = i / 8; P.push([B[0] + (B[1] - B[0]) * stufe(0, 0.75, t) + a, 0.55 + a - t * (1.13 + a * 2 - u)]); } const Q = P.map(([x, y]) => [-x, y]).reverse(); const k = K.platte([0, 0.66, -0.3], P.concat(o.zacken ? o.zacken(B[1], u - 0.58) : [], Q), d, r, { woelb: [0.5, 0] }); return { box: [k.box[0], k.box[1], k.box[2] - 0.2, k.box[3], k.box[4], k.box[5] + 0.25], d: (x, y, z) => k.d(x, y, lage(x, y, z)) }; };
  const S = F.stueck({ art: 'umhang', k: 0.02, farbe, knochen: 'chest', teil: 'Umhang', wichtig: 1.1, ao: 0.6, grat: 0.5, malen: ([x, y, z], n, c) => (n[2] > 0.25 ? lin(innen) : mische(c, lin(innen), 0.35 * stufe(0.5, -0.4, Math.sin(x * 15 + Math.sin(y * 3) * 0.6)) * stufe(1.0, 0.3, y))) });
  S.dazu(bahn(0.045, 0.018, 0));
  if (saum) F.stueck({ art: 'gold', k: 0.01, farbe: saum, knochen: 'chest', teil: 'Umhang', wichtig: 1, ao: 0.6, grat: 0 }).dazu(bahn(0.066, 0.02, 0.012)).nur(K.kasten([0, u - 0.17, -0.4], [1, 0.24, 1], 0.01), 0.01);
  if (o.zeichen) { const [P, y, f, art] = o.zeichen, k = K.platte([0, y, -0.4], P, 0.9, 0.012); F.stueck({ art: art || 'gold', k: 0.01, farbe: f, knochen: 'chest', teil: 'Umhang', wichtig: 1.1, ao: 0.5, grat: 0 }).dazu(bahn(0.066, 0.02, 0)).nur(k, 0.008).nur(K.kasten([0, y, -0.92], [1, 1, 0.5], 0.01), 0.01); }
  return S;
}

export const HELDEN = {
  // Bruno: Ritter in Blau und Gold, Schnauzbart, Helm mit Federbusch
  knight() {
    const F = new Figur('hero_knight', { haut: true, gitter: 0.0175, iris: 0x3f7fd0 }), blau = 0x3f74dc, dunkel = 0x2b4fa6;
    kopf(F, { haut: 0xf6c49c, braue: 0x6e4224, zorn: 0.02, brauer: 0.04, sorte: auge(0, 1, 6), nase: [0.085, 0.078, 0.085], nasef: 0xf0a080, ohr: 0.435 });
    const B = F.stueck({ art: 'haar', k: 0.04, farbe: 0x7c4b28, wichtig: 1, knochen: 'head', malen: wie(0, 0xa86c3e, 0.2, 0.8) });
    B.paar(K.kette([[0.02, 1.5, 0.45], [0.12, 1.49, 0.44], [0.23, 1.44, 0.37], [0.31, 1.49, 0.3]], [0.05, 0.066, 0.05, 0.015])).dazu(K.ei([0, 1.33, 0.36], [0.13, 0.075, 0.09])).dazu(K.kap([0, 1.31, 0.4], [0, 1.22, 0.42], 0.055, 0.02));
    haarkappe(F, 0x7c4b28, 0xa86c3e);
    // Helm: runde Glocke, vorn offen, goldener Rand, blauer Federbusch
    const aus1 = K.kasten([0, 1.52, 0.5], [0.34, 0.31, 0.42], 0.16), aus2 = K.kasten([0, 1.51, 0.5], [0.4, 0.375, 0.47], 0.2), unten = K.kasten([0, 0.93, 0], [1, 0.42, 1], 0.02), H = { knochen: 'head', teil: 'Helm', ohneSchatten: true };
    F.stueck({ art: 'stahl', k: 0.03, farbe: STAHL, ...H }).dazu(K.ei([0, 1.745, -0.03], [0.545, 0.5, 0.535])).dazu(K.ring([0, 1.37, -0.05], 0.44, 0.05), { k: 0.09 }).weg(aus1, 0.03).weg(unten, 0.02);
    F.stueck({ art: 'gold', k: 0.02, farbe: GOLD, ...H }).dazu(K.ei([0, 1.745, -0.03], [0.562, 0.517, 0.552])).dazu(K.ring([0, 1.37, -0.05], 0.44, 0.066), { k: 0.09 }).nur(aus2, 0.015).weg(aus1, 0.02).weg(unten, 0.02);
    F.stueck({ art: 'gold', k: 0.03, farbe: GOLD, ...H }).dazu(K.kette([[0, 2.03, 0.44], [0, 2.22, 0.27], [0, 2.29, -0.02], [0, 2.18, -0.35], [0, 1.95, -0.52]], [0.04, 0.05, 0.055, 0.05, 0.04])).paar(K.ei([0.548, 1.74, -0.02], [0.03, 0.085, 0.085]));
    F.stueck({ art: 'gold', k: 0.02, farbe: GOLD, ...H }).dazu(K.ring([0, 1.385, -0.05], 0.47, 0.03));
    const Q = F.stueck({ art: 'haar', k: 0.09, farbe: blau, knochen: 'head', teil: 'HelmBusch', wichtig: 1, malen: wie(0, 0x8fb8ff, 0.1, 0.9, 0.55) });
    Q.dazu(K.kette([[0, 2.24, 0.02], [0, 2.48, -0.03], [0, 2.6, -0.26], [0, 2.5, -0.54], [0, 2.24, -0.72], [0, 1.96, -0.74]], [0.06, 0.12, 0.155, 0.15, 0.11, 0.02]));
    // Waffenrock mit goldenem Stern
    const W = F.stueck({ art: 'stoff', k: 0.08, farbe: blau, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.55 * stufe(0.62, 0.34, y)) });
    W.dazu(K.ei([0, 0.93, 0], [0.345, 0.33, 0.275])).dazu(K.dreh([0, 0, 0], [[0, 0.32], [0.37, 0.32], [0.33, 0.52], [0.28, 0.72], [0, 0.75]], 0.025, { s: [1, 0.86] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: rock }).dazu(K.ring([0, 0.325, 0], 0.374, 0.033, { s: [1, 0.86] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: rumpf, wichtig: 1.2 }).dazu(K.ei([0, 0.93, 0], [0.357, 0.342, 0.289])).nur(K.platte([0, 0.95, 0.4], stern(0.165, 0.076), 0.6, 0.012), 0.012);
    F.stueck({ art: 'leder', k: 0.02, farbe: LEDER, knochen: rumpf }).dazu(K.ring([0, 0.66, 0], 0.3, 0.052, { s: [1, 0.86] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: rumpf, wichtig: 1 }).dazu(K.kasten([0, 0.66, 0.3], [0.085, 0.075, 0.035], 0.025));
    F.stueck({ art: 'stahl', k: 0.05, farbe: 0xa9b5c6, knochen: rumpf }).dazu(K.ring([0, 1.18, -0.01], 0.2, 0.08, { s: [1.05, 0.95] }));
    schulterplatte(F, STAHL, GOLD, { r: 0.21 });
    aermel(F, dunkel, { r: [0.13, 0.112, 0.105] }); stulpe(F, STAHL, { art: 'stahl' }); armring(F, 0.545, 0.142, 0.024, GOLD); hand(F, 0xaab6c6, 'stahl', 0.124);
    beine(F, 0x3a4a72); stiefel(F, 0xaebace, { art: 'stahl', hoch: 0.3, stulpe: GOLD, stulpeArt: 'gold', schaft: 0.122 });
    umhang(F, 0x2f57bd, 0x23418f, GOLD, { zeichen: [stern(0.17, 0.078), 0.66, GOLD] });
    // Schwert: breite, runde Klinge mit Hohlkehle
    const w = { knochen: 'handslotr', teil: 'Waffe' };
    F.stueck({ art: 'stahl', k: 0.02, farbe: 0xe4ecf6, wichtig: 1.3, malen: ([x, y, z], n, c) => mische(c, lin(0x9fb2cc), 0.75 * stufe(0.05, 0.025, Math.abs(x + HAND[0])) * stufe(1.2, 1.0, z)), ...w }).dazu(K.blatt(re(0, 0, 0.2), [1.26, 0.135, 0.036], { rot: [Math.PI / 2, 0, 0], form: [0.86, 0.92, 1, 1.02, 0.98, 0.74, 0.04] }));
    F.stueck({ art: 'gold', k: 0.03, farbe: GOLD, wichtig: 1.1, ...w }).dazu(K.kap(re(-0.2, 0, 0.21), re(0.2, 0, 0.21), 0.046, 0.046)).dazu(K.ei(re(-0.225, 0, 0.21), [0.066, 0.06, 0.066])).dazu(K.ei(re(0.225, 0, 0.21), [0.066, 0.06, 0.066])).dazu(K.ei(re(0, 0, -0.23), [0.078, 0.07, 0.078]));
    F.stueck({ art: 'juwel', k: 0.01, farbe: 0x4f8bff, wichtig: 0.8, ...w }).dazu(K.ei(re(0, 0, 0.22), [0.055, 0.068, 0.055]));
    F.stueck({ art: 'leder', k: 0.02, farbe: LEDER2, wichtig: 0.8, ...w }).dazu(K.kap(re(0, 0, -0.17), re(0, 0, 0.18), 0.046, 0.046));
    // Schild: gewölbt, unten spitz, goldener Rand
    const um = (f) => { const P = [[0, 0.46], [0.24, 0.44], [0.41, 0.4], [0.43, 0.2], [0.4, -0.02], [0.3, -0.25], [0.14, -0.43], [0, -0.52]].map(([x, y]) => [x * f, y * f]); return P.concat(P.slice(1, -1).reverse().map(([x, y]) => [-x, y])); };
    const sl = [0.8831, 1.235, 0.0], so = { rot: [Math.PI / 2, 0, 0], woelb: [0.42, 0.22] }, v = { knochen: 'handslotl', teil: 'Schild' };
    F.stueck({ art: 'gold', k: 0.02, farbe: GOLD, ...v }).dazu(K.platte(sl, um(1), 0.085, 0.035, so));
    F.stueck({ art: 'stahl', k: 0.02, farbe: blau, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.5 * stufe(0.1, -0.45, z)), ...v }).dazu(K.platte([sl[0], sl[1] + 0.03, sl[2]], um(0.84), 0.085, 0.03, so));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, wichtig: 1.1, ...v }).dazu(K.platte([sl[0], sl[1] + 0.056, sl[2] + 0.03], stern(0.2, 0.092), 0.07, 0.015, so));
    F.stueck({ art: 'leder', k: 0.02, farbe: LEDER2, wichtig: 0.5, ...v }).dazu(K.kap(li(0, 0, -0.16), li(0, 0, 0.16), 0.035, 0.035)).dazu(K.kap(li(0, 0, 0.16), li(0, 0.14, 0.17), 0.035, 0.035)).dazu(K.kap(li(0, 0, -0.16), li(0, 0.14, -0.17), 0.035, 0.035));
    return F;
  },

  // Lyra: Jägerin mit spitzer Kapuze, roten Zöpfen und Blätterumhang
  archer() {
    const F = new Figur('hero_archer', { haut: true, gitter: 0.0175, iris: 0x3f9a4a }), gruen = 0x43a556, dunkel = 0x2c7a45, hell = 0xa9d86a, haar = 0xe2672e, haarh = 0xffa25c;
    kopf(F, { haut: 0xffcb9c, wange: 0xf5907e, braue: 0xb84a1e, brauer: 0.024, brauey: 0.03, sorte: auge(0, 0, 7), auge: [0.102, 0.13, 0.06], nase: [0.045, 0.042, 0.045], nasey: -0.02, wimpern: 0x4a2418, ohr: 'spitz', mund: [1.452, 0.105, 0.04, 0.013] });
    // Stirnfransen und zwei Zöpfe
    const S = F.stueck({ art: 'haar', k: 0.05, farbe: haar, knochen: 'head', wichtig: 1, malen: ([x, y, z], n, c) => mische(c, lin(haarh), 0.6 * stufe(0.15, 0.85, n[1]) + 0.25 * stufe(0.3, 0.9, Math.sin(x * 38 + y * 9))) });
    S.dazu(K.kette([[0.09, 2.06, 0.18], [0.02, 1.985, 0.33], [-0.12, 1.905, 0.385], [-0.29, 1.8, 0.345]], [0.08, 0.078, 0.064, 0.015])).dazu(K.kette([[0.1, 2.06, 0.18], [0.16, 1.97, 0.33], [0.25, 1.88, 0.34], [0.33, 1.79, 0.31]], [0.08, 0.072, 0.056, 0.012])).paar(K.kette([[0.31, 1.95, 0.24], [0.37, 1.76, 0.31], [0.365, 1.56, 0.36], [0.33, 1.41, 0.41]], [0.05, 0.06, 0.062, 0.058]));
    const zopf = [[0.32, 1.36, 0.42], [0.3, 1.25, 0.43], [0.285, 1.14, 0.42], [0.275, 1.03, 0.4]], Z = F.stueck({ art: 'haar', k: 0.03, farbe: haar, knochen: bart, wichtig: 1, malen: wie(0, haarh, 0.1, 0.8, 0.6) });
    zopf.forEach((p, i) => Z.paar(K.ei(p, [0.085 - i * 0.006, 0.075, 0.075 - i * 0.005], { rot: [0, 0, i % 2 ? 0.4 : -0.4] }))); Z.paar(K.kap([0.27, 0.93, 0.385], [0.275, 0.82, 0.37], 0.055, 0.015));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: bart, wichtig: 0.9 }).paar(K.ring([0.272, 0.965, 0.39], 0.05, 0.026));
    haarkappe(F, haar, haarh);
    // Kapuze mit Zipfel, heller Saum
    const auf = K.ei([0, 1.66, 0.52], [0.405, 0.43, 0.42]), auf2 = K.ei([0, 1.66, 0.52], [0.465, 0.49, 0.47]), unten = K.kasten([0, 0.87, 0], [1, 0.42, 1], 0.02), ko = { knochen: 'head', teil: 'Helm', ohneSchatten: true };
    const kap = (S, d) => S.dazu(K.ei([0, 1.725, -0.04], [0.55 + d, 0.535 + d, 0.545 + d])).dazu(K.kette([[0, 2.06, -0.2], [0, 2.22, -0.46], [0, 2.18, -0.72], [0, 2.03, -0.88]], [0.3, 0.2, 0.11, 0.03 + d]), { k: 0.2 }).dazu(K.ring([0, 1.36, -0.03], 0.4, 0.09 + d), { k: 0.14 });
    kap(F.stueck({ art: 'stoff', k: 0.05, farbe: gruen, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.4 * stufe(1.75, 1.4, y)), ...ko }), 0).weg(K.ei([0, 1.66, 0.52], [0.44, 0.465, 0.45]), 0.03).weg(unten, 0.02);
    kap(F.stueck({ art: 'stoff', k: 0.02, farbe: hell, ...ko }), 0.026).nur(auf2, 0.03).weg(auf, 0.03).weg(unten, 0.02);
    F.stueck({ art: 'stoff', k: 0.02, farbe: hell, ...ko }).dazu(K.ring([0, 1.315, -0.03], 0.475, 0.03)).weg(K.ei([0, 1.66, 0.52], [0.42, 0.45, 0.44]), 0.03);
    // Kleid mit Blättersaum, Mieder, Köchergurt
    const W = F.stueck({ art: 'stoff', k: 0.07, farbe: gruen, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.5 * stufe(0.66, 0.42, y)) });
    W.dazu(K.ei([0, 0.95, 0], [0.31, 0.31, 0.25])).dazu(K.dreh([0, 0, 0], [[0, 0.42], [0.33, 0.42], [0.28, 0.58], [0.24, 0.72], [0, 0.75]], 0.03, { s: [1, 0.88] }));
    const L = F.stueck({ art: 'blatt', k: 0.02, farbe: 0x67bd57, knochen: rock, wichtig: 1, malen: ([x, y, z], n, c) => mische(c, lin(hell), 0.7 * stufe(0.36, 0.26, y)) });
    for (let i = 0; i < 9; i++) L.dazu(blattRing(((i + 0.5) / 9) * TAU, 0.29, 0.255, 0.56, 0.34));
    F.stueck({ art: 'leder', k: 0.03, farbe: 0x8a5632, knochen: rumpf }).dazu(K.dreh([0, 0, 0], [[0, 0.585], [0.29, 0.585], [0.265, 0.7], [0.3, 0.83], [0, 0.84]], 0.022, { s: [1, 0.86] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: rumpf, wichtig: 1 }).dazu(K.ring([0, 0.6, 0], 0.303, 0.026, { s: [1, 0.86] })).dazu(K.ei([0, 0.6, 0.28], [0.06, 0.06, 0.035]));
    F.stueck({ art: 'leder', k: 0.02, farbe: LEDER2, knochen: rumpf, wichtig: 0.9 }).dazu(K.ring([0, 0.95, 0], 0.32, 0.034, { rot: [0, 0, 0.72], s: [1.04, 0.86], h: 1.4 }));
    // Schultertuch
    const T = F.stueck({ art: 'stoff', k: 0.05, farbe: dunkel, knochen: kragen }); T.dazu(K.dreh([0, 0, -0.01], [[0, 1.02], [0.4, 1.0], [0.37, 1.1], [0.24, 1.24], [0, 1.27]], 0.028, { s: [1.02, 0.8] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: 'chest', wichtig: 1 }).dazu(K.blatt([0, 1.05, 0.3], [0.17, 0.055, 0.03], { rot: [0.25, 0, 0] }));
    aermel(F, 0xf6ead0, { r: [0.125, 0.135, 0.105] }); stulpe(F, 0x8a5632, { r: 0.134 }); armring(F, 0.54, 0.137, 0.02, hell, 'leder'); hand(F, 0xffcb9c, 'haut', 0.108);
    beine(F, 0x6b5238, 'stoff', 0.115); stiefel(F, 0x7d4d2c, { hoch: 0.31, stulpe: hell, schaft: 0.118, spitze: true });
    // Umhang aus zwei großen Blättern
    umhang(F, 0x3da557, 0x2c7a45, null, { unten: 0.22, breit: [0.24, 0.4], falten: 0.02, zacken: (b, u) => [[b * 0.8, u - 0.06], [b * 0.5, u - 0.2], [b * 0.2, u - 0.02], [0, u + 0.06], [-b * 0.2, u - 0.02], [-b * 0.5, u - 0.2], [-b * 0.8, u - 0.06]], zeichen: [[[0.02, 0.26], [0.02, -0.3], [-0.02, -0.3], [-0.02, 0.26]], 0.6, hell, 'blatt'] });
    // Köcher quer über dem Rücken, Pfeile mit bunten Federn
    const ka = [0.2, 0.62, -0.4], kb = [-0.33, 1.13, -0.42], kr = [kb[0] - ka[0], kb[1] - ka[1], kb[2] - ka[2]], kl = Math.hypot(...kr), an = (t, x, z) => { const d = kr.map((v) => v / kl); return [ka[0] + d[0] * t + d[1] * x, ka[1] + d[1] * t - d[0] * x, ka[2] + d[2] * t + z]; };
    F.stueck({ art: 'leder', k: 0.02, farbe: 0x8a5632, knochen: 'chest', malen: ([x, y, z], n, c) => mische(c, lin(LEDER2), 0.6 * stufe(0.85, 0.62, y)) }).dazu(K.dreh(ka, [[0, -0.02], [0.09, 0], [0.118, kl], [0, kl]], 0.018, { dir: kr }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: 'chest', wichtig: 0.9 }).dazu(K.ring(kb, 0.13, 0.027, { dir: kr })).dazu(K.ring(an(0.16, 0, 0), 0.107, 0.02, { dir: kr }));
    [[0.055, 0.03, 0.27, 0xf4524a], [-0.05, 0.045, 0.34, 0xffd34d], [-0.02, -0.055, 0.23, 0xfff3dc]].forEach(([x, z, h, f]) => { const p = an(kl + h, x, z), q = an(kl - 0.05, x * 0.6, z * 0.6), r = an(kl + h * 0.35, x, z); F.stueck({ art: 'griff', k: 0.01, farbe: 0xc89a62, knochen: 'chest', wichtig: 0.6 }).dazu(K.kap(q, p, 0.014, 0.014)); F.stueck({ art: 'blatt', k: 0.01, farbe: f, knochen: 'chest', wichtig: 0.9 }).dazu(K.blatt(r, [h * 0.75, 0.055, 0.014], { dir: kr, form: [0.6, 1, 1, 0.9, 0.75, 0.4] })).dazu(K.blatt(r, [h * 0.75, 0.055, 0.014], { dir: kr, dreh: Math.PI / 2, form: [0.6, 1, 1, 0.9, 0.75, 0.4] })); });
    bogen(F);
    return F;
  },

  // Zappo: alter Magier, weißer Bart bis zum Gürtel, geknickter Sternenhut
  mage() {
    const F = new Figur('hero_mage', { haut: true, gitter: 0.0175, iris: 0x8a55e0 }), lila = 0x8257dc, dunkel = 0x5a38ad, band = 0xffb43a, weiss = 0xf5f2fb, grau = 0xb9b2d8;
    kopf(F, { haut: 0xf6c49c, braue: weiss, buschig: 0.075, brauer: 0.04, brauey: 0.0, sorte: auge(0, 0, 6), nase: [0.088, 0.09, 0.115], nasef: 0xf09a80, nasey: -0.03, ohr: null });
    const straehne = ([x, y, z], n, c) => mische(c, lin(grau), 0.5 * stufe(0.2, -0.8, Math.sin(x * 34 + Math.sin(y * 7) * 1.4)) * stufe(1.5, 1.3, y));
    const B = F.stueck({ art: 'haar', k: 0.09, farbe: weiss, knochen: bart, wichtig: 1.1, ao: 0.7, malen: straehne });
    B.dazu(K.ei([0, 1.35, 0.22], [0.37, 0.18, 0.24])).dazu(K.kette([[0, 1.33, 0.3], [0, 1.12, 0.36], [0.01, 0.9, 0.36], [0.03, 0.76, 0.33]], [0.23, 0.19, 0.1, 0.02]));
    locken(B, [[0, 0.62, 0.1], [0.11, 0.73, 0.1], [0.21, 0.88, 0.095], [0.31, 1.06, 0.08]], 1.36, 0.46, 0.04);
    schnauz(F, 0xffffff, grau, [[0.02, 1.5, 0.52], [0.14, 1.495, 0.54], [0.28, 1.43, 0.47], [0.42, 1.47, 0.35]], [[0.02, 1.455, 0.53], [0.13, 1.425, 0.55], [0.26, 1.33, 0.49], [0.35, 1.24, 0.42]], 0.05);
    const H = F.stueck({ art: 'haar', k: 0.06, farbe: weiss, knochen: 'head', malen: straehne, ohneSchatten: true });
    H.dazu(K.ei([0, 1.57, -0.06], [0.515, 0.32, 0.47])); for (let i = 0; i < 7; i++) { const a = Math.PI + (i - 3) * 0.52; H.dazu(K.kap([Math.sin(a) * 0.44, 1.42, Math.cos(a) * 0.39 - 0.04], [Math.sin(a) * 0.54, 1.2 + (i % 2) * 0.05, Math.cos(a) * 0.49 - 0.04], 0.12, 0.02)); }
    H.weg(K.kasten([0, 1.6, 0.52], [0.44, 0.7, 0.48], 0.1), 0.05);
    haarkappe(F, 0xe6e2f2, 0xffffff);
    // Hut: breite Krempe, geknickte Spitze mit Goldstern, Sterne auf dem Stoff
    const hu = { knochen: 'head', teil: 'HelmSpitze', ohneSchatten: true }, M = F.stueck({ art: 'stoff', k: 0.13, farbe: lila, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.6 * stufe(2.0, 1.88, y)), ...hu });
    M.dazu(K.dreh([0, 1.93, -0.02], [[0, 0], [0.5, 0.0], [0.86, -0.02], [0.88, 0.0], [0.5, 0.07], [0, 0.08]], 0.022, { rot: [-0.13, 0, 0.05], bieg: [-0.14, 0.05] })).dazu(K.kette([[0, 1.98, -0.01], [0, 2.24, -0.05], [0.02, 2.52, -0.16], [0.05, 2.72, -0.4], [0.09, 2.62, -0.68]], [0.45, 0.37, 0.25, 0.145, 0.05]));
    F.stueck({ art: 'gold', k: 0.02, farbe: band, ...hu }).dazu(K.ring([0, 2.05, -0.02], 0.445, 0.06, { rot: [-0.13, 0, 0.05], h: 1.35 }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, wichtig: 1, ...hu }).dazu(K.platte([0.095, 2.53, -0.72], stern(0.12, 0.056), 0.07, 0.025, { rot: [0.2, 0.3, 0.2] }));
    aufnaeher(F, M, [0.0, 2.21, 2], [0, 0, -1], stern(0.125, 0.058), { art: 'gold', farbe: 0xfff0a8, dick: 0.075, R: 0.5, ...hu });
    for (const [a, y, r] of [[2.5, 2.3, 0.075], [3.7, 2.36, 0.06], [3.05, 2.2, 0.05], [1.2, 2.34, 0.06], [5.0, 2.28, 0.065], [0.55, 2.42, 0.05], [4.3, 2.52, 0.05]]) aufnaeher(F, M, [Math.sin(a) * 2, y, Math.cos(a) * 2 - 0.1], [-Math.sin(a), 0, -Math.cos(a)], stern(r, r * 0.46), { art: 'gold', farbe: 0xffe27a, dick: 0.04, R: 0.35, ...hu, wichtig: 0.8 });
    // Robe mit Goldborte, Schärpe
    const W = F.stueck({ art: 'stoff', k: 0.08, farbe: lila, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.55 * stufe(0.6, 0.2, y)) });
    W.dazu(K.ei([0, 0.94, 0], [0.32, 0.32, 0.26])).dazu(K.dreh([0, 0, 0], [[0, 0.17], [0.42, 0.17], [0.34, 0.46], [0.27, 0.72], [0, 0.75]], 0.03, { s: [1, 0.88] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: band, knochen: rock }).dazu(K.ring([0, 0.185, 0], 0.428, 0.036, { s: [1, 0.88] }));
    F.stueck({ art: 'gold', k: 0.02, farbe: band, knochen: rock, wichtig: 0.9 }).dazu(K.dreh([0, 0, 0], [[0, 0.17], [0.42, 0.17], [0.34, 0.46], [0.27, 0.72], [0, 0.75]], 0.046, { s: [1, 0.88] })).nur(K.kasten([0, 0.44, 0.4], [0.045, 0.27, 0.35], 0.01), 0.01);
    F.stueck({ art: 'stoff', k: 0.02, farbe: 0x3f2a86, knochen: rumpf }).dazu(K.ring([0, 0.68, 0], 0.275, 0.06, { s: [1, 0.88], h: 1.3 }));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: rumpf, wichtig: 1 }).dazu(K.ei([0, 0.67, 0.29], [0.075, 0.075, 0.04]));
    F.stueck({ art: 'stoff', k: 0.04, farbe: 0xb79cf5, knochen: kragen }).dazu(K.ring([0, 1.19, -0.02], 0.24, 0.085, { s: [1.05, 0.95] }));
    // Trank am Gürtel
    F.stueck({ art: 'glut', k: 0.02, farbe: 0x58e6ff, ao: 0, knochen: 'hips', wichtig: 0.9 }).dazu(K.ei([0.33, 0.55, 0.13], [0.07, 0.072, 0.07])); F.stueck({ art: 'leder', k: 0.02, farbe: 0xc9a27a, knochen: 'hips', wichtig: 0.8 }).dazu(K.kap([0.33, 0.61, 0.13], [0.33, 0.665, 0.13], 0.03, 0.032));
    // Weite Ärmel
    const A = F.stueck({ art: 'stoff', k: 0.05, farbe: lila, knochen: arm, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.8 * stufe(0.2, 0.75, Math.sign(x) * n[0])) }); A.paar(K.kap([0.22, 1.1, 0], [0.45, 1.105, 0], 0.135, 0.12)).paar(K.dreh([0.4, 1.1, 0], [[0, 0], [0.12, 0], [0.2, 0.29], [0.13, 0.25], [0, 0.2]], 0.018, { dir: [1, 0, 0] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: band, knochen: arm, wichtig: 0.9 }).paar(K.ring([0.695, 1.1, 0], 0.203, 0.024, { dir: [1, 0, 0] }));
    hand(F, 0xf6c49c, 'haut', 0.108); beine(F, 0x3f2a86, 'stoff', 0.115); stiefel(F, 0x6a4a9c, { hoch: 0.24, spitze: true });
    const mond = []; for (let i = 0; i <= 12; i++) { const a = 0.55 + (i / 12) * (TAU - 1.1); mond.push([Math.cos(a) * 0.17, Math.sin(a) * 0.17]); } for (let i = 8; i >= 0; i--) { const a = 0.95 + (i / 8) * (TAU - 1.9); mond.push([0.06 + Math.cos(a) * 0.125, Math.sin(a) * 0.125]); }
    umhang(F, 0x5b46cf, 0x3d2c9a, band, { unten: 0.14, zeichen: [mond, 0.68, 0xffe27a] });
    // Knorriger Stab, oben um den Kristall gewunden
    const w = { knochen: 'handslotr', teil: 'Waffe' };
    F.stueck({ art: 'griff', k: 0.03, farbe: 0x8a5a36, malen: ([x, y, z], n, c) => mische(c, lin(0xc08a54), 0.5 * stufe(0.1, 0.9, n[1]) + 0.25 * stufe(0.5, 1, Math.sin(z * 26 + x * 20))), ...w }).dazu(K.kette([re(0.01, 0, -0.9), re(-0.015, 0.01, -0.45), re(0.01, 0, 0), re(-0.01, 0, 0.42), re(0.0, 0, 0.72), re(0.14, 0, 0.9), re(0.15, 0, 1.12), re(0.0, 0, 1.25), re(-0.14, 0, 1.13), re(-0.11, 0, 0.98)], [0.04, 0.045, 0.042, 0.048, 0.06, 0.056, 0.05, 0.045, 0.035, 0.012]));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, wichtig: 0.9, ...w }).dazu(K.ring(re(0, 0, 0.66), 0.058, 0.026, { dir: [0, 0, 1] })).dazu(K.ei(re(0.01, 0, -0.92), [0.055, 0.055, 0.06]));
    F.stueck({ art: 'glut', k: 0.01, farbe: 0x66e8ff, ao: 0, wichtig: 1, ...w }).dazu(K.ei(re(0.01, 0, 1.07), [0.09, 0.09, 0.125]));
    return F;
  },

  // Kenji: Ninja in Nachtblau, rotes Stirnband mit Zipfeln, roter Schal, Klinge auf dem Rücken
  ninja() {
    const F = new Figur('hero_ninja', { haut: true, gitter: 0.0175, iris: 0x4a4fa8 }), blau = 0x3a4680, dunkel = 0x283160, rot = 0xe03b41, rotd = 0xa82436, tuch = 0xe6dfcf;
    kopf(F, { haut: 0xf3c39b, braue: 0x1f1c2c, zorn: 0.035, brauer: 0.032, brauey: 0.01, sorte: auge(0, 1, 6), nase: [0.045, 0.04, 0.04], ohr: null });
    // Kopftuch mit Sehschlitz
    F.stueck({ art: 'stoff', k: 0.1, farbe: blau, knochen: 'head', malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.6 * stufe(1.62, 1.4, y)) }).dazu(K.ei([0, 1.705, -0.005], [0.505, 0.475, 0.48])).dazu(K.ei([0, 1.52, 0.07], [0.4, 0.275, 0.385])).dazu(K.ei([0, 1.55, 0.44], [0.08, 0.075, 0.07]), { k: 0.09 }).weg(K.kasten([0, 1.728, 0.5], [0.355, 0.142, 0.36], 0.12, { bieg: [-0.25, 0] }), 0.035);
    const he = { knochen: 'head', teil: 'Helm', ohneSchatten: true };
    F.stueck({ art: 'stoff', k: 0.03, farbe: rot, malen: ([x, y, z], n, c) => mische(c, lin(rotd), 0.5 * stufe(0.3, -0.6, n[1])), ...he }).dazu(K.ring([0, 1.95, -0.005], 0.428, 0.043, { rot: [-0.13, 0, 0], h: 1.75, s: [1.02, 0.97] })).dazu(K.ei([0, 1.885, -0.48], [0.075, 0.07, 0.06])).paar(K.ei([0.095, 1.9, -0.5], [0.085, 0.055, 0.04], { rot: [0, 0.4, 0.35] }));
    F.stueck({ art: 'stahl', k: 0.01, farbe: 0xd5dcea, ...he, wichtig: 1 }).dazu(K.platte([0, 2.0, 0.455], [[-0.15, -0.05], [0.15, -0.05], [0.15, 0.05], [-0.15, 0.05]], 0.05, 0.02, { rot: [-0.15, 0, 0], woelb: [-1.1, 0] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: rotd, ...he, wichtig: 0.8 }).dazu(K.ei([0, 2.0, 0.482], [0.04, 0.036, 0.018], { rot: [-0.15, 0, 0] }));
    for (const s of [1, -1]) F.stueck({ art: 'umhang', k: 0.01, farbe: rot, knochen: 'head', teil: 'HelmZipfel' + (s > 0 ? 1 : 2), ohneSchatten: true, wichtig: 1, malen: ([x, y, z], n, c) => mische(c, lin(rotd), 0.5 * stufe(1.5, 1.85, y)) }).dazu(K.blatt([s * 0.03, 1.885, -0.5], [s > 0 ? 0.66 : 0.56, 0.08, 0.02], { rot: [Math.PI + 0.24, 0, -s * 0.24], form: [0.5, 0.75, 0.9, 1, 1, 0.55], woelb: [0, -0.12] }));
    F.stueck({ art: 'haar', k: 0.05, farbe: 0x2a2438, malen: wie(0, 0x6b5f96, 0.2, 0.9), ...he, wichtig: 1 }).dazu(K.kette([[0, 2.13, -0.1], [0, 2.3, -0.17], [0, 2.4, -0.36], [0, 2.3, -0.58]], [0.05, 0.12, 0.115, 0.012])).dazu(K.kette([[0.02, 2.25, -0.18], [0.09, 2.33, -0.34], [0.12, 2.22, -0.5]], [0.08, 0.07, 0.01])).dazu(K.kette([[-0.02, 2.25, -0.18], [-0.09, 2.31, -0.34], [-0.13, 2.18, -0.48]], [0.08, 0.07, 0.01]));
    F.stueck({ art: 'stoff', k: 0.01, farbe: rot, ...he, wichtig: 0.8 }).dazu(K.ring([0, 2.19, -0.125], 0.065, 0.034, { rot: [-0.35, 0, 0] }));
    // Jacke, über Kreuz geschlagen
    const W = F.stueck({ art: 'stoff', k: 0.07, farbe: blau, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(dunkel), 0.5 * stufe(0.66, 0.46, y)) });
    W.dazu(K.ei([0, 0.95, 0], [0.315, 0.315, 0.255])).dazu(K.dreh([0, 0, 0], [[0, 0.44], [0.325, 0.44], [0.285, 0.6], [0.25, 0.72], [0, 0.75]], 0.028, { s: [1, 0.88] }));
    for (const [s, d] of [[1, 0.024], [-1, 0.012]]) F.stueck({ art: 'stoff', k: 0.01, farbe: 0x8b98d6, knochen: rumpf, wichtig: 0.9, grat: 0 }).dazu(K.ei([0, 0.95, 0], [0.315 + d, 0.315 + d, 0.255 + d])).nur(K.kasten([s * 0.06, 0.98, 0.3], [0.036, 0.42, 0.28], 0.01, { rot: [0, 0, -s * 0.5] }), 0.01);
    const G = F.stueck({ art: 'stoff', k: 0.03, farbe: rot, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(rotd), 0.45 * stufe(0.62, 0.36, y)) });
    G.dazu(K.ring([0, 0.645, 0], 0.265, 0.066, { s: [1.02, 0.88], h: 1.35 })).dazu(K.ei([0.23, 0.62, 0.19], [0.075, 0.07, 0.065])).dazu(K.blatt([0.24, 0.62, 0.215], [0.33, 0.062, 0.022], { rot: [Math.PI - 0.12, 0, 0.12], form: [0.6, 0.85, 1, 1, 0.95, 0.5] })).dazu(K.blatt([0.27, 0.62, 0.17], [0.27, 0.058, 0.022], { rot: [Math.PI - 0.05, 0.5, -0.32], form: [0.6, 0.85, 1, 1, 0.95, 0.5] }));
    // Schal mit zwei langen Enden, die nachwehen
    F.stueck({ art: 'stoff', k: 0.05, farbe: rot, knochen: kragen, malen: ([x, y, z], n, c) => mische(c, lin(rotd), 0.5 * stufe(0.2, -0.7, n[1])) }).dazu(K.ring([0, 1.2, 0], 0.235, 0.095, { s: [1.08, 0.98] })).dazu(K.ei([0, 1.16, 0.24], [0.15, 0.1, 0.09])).dazu(K.ei([0, 1.2, -0.3], [0.11, 0.09, 0.07]));
    const E = F.stueck({ art: 'umhang', k: 0.01, farbe: rot, knochen: 'chest', teil: 'Umhang', wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(rotd), 0.55 * stufe(0.95, 1.2, y) + 0.3 * stufe(0.4, -0.4, Math.sin(y * 14 + x * 8))) });
    E.dazu(K.blatt([0.05, 1.2, -0.33], [1.0, 0.115, 0.022], { rot: [Math.PI + 0.06, 0, -0.13], form: [0.5, 0.75, 0.88, 0.96, 1, 0.8, 0.3], woelb: [0, -0.04] })).dazu(K.blatt([-0.05, 1.2, -0.35], [0.8, 0.105, 0.022], { rot: [Math.PI + 0.1, 0, 0.17], form: [0.5, 0.75, 0.88, 0.96, 1, 0.8, 0.3], woelb: [0, -0.04] }));
    // Schwert in der Scheide auf dem Rücken
    const ka = [0.26, 0.66, -0.29], kb = [-0.24, 1.14, -0.3], kc = [-0.47, 1.36, -0.305];
    F.stueck({ art: 'leder', k: 0.01, farbe: 0x2b2238, knochen: 'chest' }).dazu(K.kap(ka, kb, 0.036, 0.042)); F.stueck({ art: 'stoff', k: 0.01, farbe: rot, knochen: 'chest', wichtig: 0.9, malen: ([x, y, z], n, c) => mische(c, lin(0x2b2238), 0.8 * stufe(0.1, 0.5, Math.sin((x - y) * 62))) }).dazu(K.kap([-0.27, 1.17, -0.3], kc, 0.036, 0.034));
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: 'chest', wichtig: 0.9 }).dazu(K.dreh([-0.255, 1.155, -0.3], [[0, -0.014], [0.078, -0.014], [0.078, 0.014], [0, 0.014]], 0.01, { dir: [-0.72, 0.69, 0] })).dazu(K.ei(ka, [0.05, 0.05, 0.05])).dazu(K.ei(kc, [0.044, 0.044, 0.044]));
    // Arme mit Bandagen, Schulterplatten
    schulterplatte(F, 0x55649f, rot, { r: 0.175, weite: 0.11, d: 0.026, art: 'panzer', randArt: 'stoff' });
    aermel(F, blau, { r: [0.13, 0.12, 0.1], ende: 0.52 });
    const V = F.stueck({ art: 'stoff', k: 0.03, farbe: tuch, knochen: arm }).paar(K.kap([0.53, 1.105, 0], [0.71, 1.105, 0], 0.112, 0.095)); for (let i = 0; i < 5; i++) V.paar(K.ring([0.535 + i * 0.043, 1.105, 0], 0.103 - i * 0.004, 0.032, { dir: [1, i % 2 ? 0.14 : -0.14, 0.05] }));
    hand(F, dunkel, 'leder', 0.11); beine(F, blau, 'stoff', 0.135);
    const V2 = F.stueck({ art: 'stoff', k: 0.03, farbe: tuch, knochen: bein }).paar(K.kap([0.17, 0.33, 0], [0.17, 0.16, 0], 0.125, 0.108)); for (let i = 0; i < 4; i++) V2.paar(K.ring([0.17, 0.16 + i * 0.055, 0], 0.104 + i * 0.005, 0.034, { dir: [i % 2 ? 0.14 : -0.14, 1, 0.05] }));
    stiefel(F, dunkel, { hoch: 0.15, schaft: 0.1 });
    // Zwei kurze Klingen
    for (const s of [-1, 1]) {
      const g = s < 0 ? re : li, w = { knochen: s < 0 ? 'handslotr' : 'handslotl', teil: s < 0 ? 'Waffe' : 'Waffe2' };
      F.stueck({ art: 'stahl', k: 0.02, farbe: 0xdfe6f3, wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(0x7f8db4), 0.8 * stufe(0.045, 0.02, Math.abs(Math.abs(x) - HAND[0])) * stufe(0.85, 0.65, z)), ...w }).dazu(K.blatt(g(0, 0, 0.15), [0.82, 0.092, 0.03], { rot: [Math.PI / 2, 0, 0], form: [0.72, 0.86, 1, 0.98, 0.72, 0.04] }));
      F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, wichtig: 0.9, ...w }).dazu(K.kap(g(-0.1, 0, 0.14), g(0.1, 0, 0.14), 0.034, 0.034)).dazu(K.ring(g(0, 0, -0.22), 0.052, 0.022, { dir: [0, 1, 0] }));
      F.stueck({ art: 'stoff', k: 0.01, farbe: rot, wichtig: 0.8, malen: ([x, y, z], n, c) => mische(c, lin(rotd), 0.8 * stufe(0.1, 0.5, Math.sin(z * 62))), ...w }).dazu(K.kap(g(0, 0, -0.16), g(0, 0, 0.12), 0.04, 0.04));
    }
    return F;
  },

  // Grumbel: Zwerg und Bergmann, Helm mit Grubenlampe, Pulverfass auf dem Rücken, Spitzhacke und Bombe
  dwarf() {
    const F = new Figur('hero_dwarf', { haut: true, gitter: 0.0175, iris: 0x4f8f8a }), bar = 0xe6772b, barh = 0xffb469, eisen = 0x6b7486, messing = 0xe0a23c, hemd = 0xb5472c, hose = 0x44597f, haut = 0xf4b78f;
    kopf(F, { haut, braue: bar, buschig: 0.03, brauer: 0.046, brauey: -0.01, zorn: 0.02, sorte: auge(0, 1, 6), nase: [0.115, 0.1, 0.115], nasef: 0xee8668, nasey: -0.02, ohr: null });
    const str = ([x, y, z], n, c) => mische(mische(c, lin(barh), 0.55 * stufe(0.1, 0.9, n[1])), lin(0xb0501a), 0.5 * stufe(0.1, -0.9, Math.sin(x * 30 + Math.sin(y * 8) * 1.2)));
    const B = F.stueck({ art: 'haar', k: 0.1, farbe: bar, knochen: bart, wichtig: 1.1, ao: 0.7, malen: str });
    B.dazu(K.ei([0, 1.37, 0.19], [0.47, 0.22, 0.31])).dazu(K.ei([0, 1.13, 0.31], [0.35, 0.28, 0.22]));
    locken(B, [[0, 0.62, 0.125], [0.13, 0.76, 0.115], [0.36, 1.02, 0.1]], 1.27, 0.5, 0.03);
    [[0.22, 0.99, 0.46, 0.085], [0.235, 0.88, 0.47, 0.08], [0.24, 0.72, 0.46, 0.065]].forEach(([x, y, z, r]) => B.paar(K.ei([x, y, z], [r, r * 0.95, r]), { k: 0.03 })); B.paar(K.kap([0.24, 0.7, 0.46], [0.245, 0.6, 0.45], 0.05, 0.012), { k: 0.03 });
    F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: bart, wichtig: 1 }).paar(K.ring([0.24, 0.8, 0.465], 0.062, 0.032, { h: 1.3 })).dazu(K.ring([0, 0.8, 0.455], 0.072, 0.032, { h: 1.3 }));
    schnauz(F, 0xf79a4a, 0xc05a20, [[0.02, 1.52, 0.53], [0.15, 1.52, 0.565], [0.31, 1.43, 0.5], [0.44, 1.31, 0.39], [0.5, 1.3, 0.32]], [[0.02, 1.455, 0.545], [0.13, 1.42, 0.585], [0.27, 1.3, 0.535], [0.35, 1.14, 0.47], [0.35, 1.05, 0.46]], 0.062);
    const H = F.stueck({ art: 'haar', k: 0.06, farbe: bar, knochen: 'head', malen: str, ohneSchatten: true }); H.dazu(K.ei([0, 1.6, -0.06], [0.52, 0.36, 0.475])); for (let i = 0; i < 6; i++) { const a = Math.PI + (i - 2.5) * 0.55; H.dazu(K.kap([Math.sin(a) * 0.42, 1.42, Math.cos(a) * 0.38 - 0.04], [Math.sin(a) * 0.52, 1.23 + (i % 2) * 0.05, Math.cos(a) * 0.48 - 0.04], 0.12, 0.03)); } H.weg(K.kasten([0, 1.6, 0.54], [0.44, 0.7, 0.48], 0.1), 0.05);
    haarkappe(F, bar, barh);
    // Grubenhelm mit Lampe
    const he = { knochen: 'head', teil: 'Helm', ohneSchatten: true }, D = F.stueck({ art: 'stahl', k: 0.03, farbe: 0xb9c2d0, ...he }); D.dazu(K.ei([0, 1.85, -0.03], [0.545, 0.44, 0.535])).weg(K.kasten([0, 1.4, 0], [1, 0.5, 1], 0.01), 0.02);
    F.stueck({ art: 'gold', k: 0.03, farbe: messing, ...he }).dazu(K.ring([0, 1.905, -0.03], 0.535, 0.05, { s: [1, 0.985], h: 1.1 })).dazu(K.kette([[0, 2.0, 0.49], [0, 2.22, 0.27], [0, 2.3, -0.03], [0, 2.2, -0.35], [0, 1.95, -0.55]], [0.045, 0.05, 0.055, 0.05, 0.045]));
    const N = F.stueck({ art: 'gold', k: 0.005, farbe: 0xffd27a, ...he, wichtig: 0.6 }); for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * TAU; N.dazu(K.ei([Math.sin(a) * 0.575, 1.91, Math.cos(a) * 0.568 - 0.03], [0.026, 0.026, 0.026])); }
    F.stueck({ art: 'gold', k: 0.02, farbe: messing, ...he, wichtig: 1 }).dazu(K.dreh([0, 2.09, 0.36], [[0, 0], [0.13, 0], [0.155, 0.16], [0.15, 0.2], [0.12, 0.2], [0.11, 0.17], [0, 0.17]], 0.016, { dir: [0, 0.12, 1] }));
    F.stueck({ art: 'glut', k: 0.01, farbe: 0xffe9a0, ao: 0, ...he, wichtig: 1 }).dazu(K.ei([0, 2.112, 0.545], [0.118, 0.118, 0.05]));
    // Rumpf wie ein Fass: Hemd, Lederschürze, breiter Gürtel
    const W = F.stueck({ art: 'stoff', k: 0.08, farbe: hemd, knochen: rock, malen: ([x, y, z], n, c) => (y < 0.6 ? lin(hose) : c) }); W.dazu(K.ei([0, 0.92, 0.015], [0.385, 0.35, 0.33])).dazu(K.ei([0, 0.58, 0], [0.33, 0.2, 0.28]));
    F.stueck({ art: 'leder', k: 0.06, farbe: 0x9a6a40, knochen: rock }).dazu(K.ei([0, 0.92, 0.015], [0.402, 0.367, 0.35])).dazu(K.dreh([0, 0, 0], [[0, 0.33], [0.37, 0.33], [0.36, 0.55], [0.3, 0.75], [0, 0.76]], 0.03, { s: [1, 0.92] })).nur(K.kasten([0, 0.72, 0.4], [0.255, 0.4, 0.4], 0.06), 0.02);
    F.stueck({ art: 'leder', k: 0.02, farbe: LEDER2, knochen: rumpf }).dazu(K.ring([0, 0.67, 0.01], 0.365, 0.055, { s: [1, 0.88], h: 1.4 })); F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: rumpf, wichtig: 1 }).dazu(K.kasten([0, 0.67, 0.37], [0.12, 0.09, 0.04], 0.03)); F.stueck({ art: 'leder', k: 0.01, farbe: LEDER2, knochen: rumpf, wichtig: 0.8 }).dazu(K.kasten([0, 0.67, 0.405], [0.06, 0.04, 0.02], 0.012));
    F.stueck({ art: 'leder', k: 0.02, farbe: 0x7a4c2c, knochen: 'chest' }).paar(K.ring([0.225, 0.98, -0.02], 0.27, 0.04, { dir: [1, 0.05, 0], s: [1.14, 1] }));
    // Arme: kurze Ärmel, kräftige Unterarme, dicke Handschuhe
    const A = F.stueck({ art: 'stoff', k: 0.05, farbe: hemd, knochen: arm }); A.paar(K.kap([0.26, 1.09, 0], [0.42, 1.1, 0], 0.16, 0.145)); F.stueck({ art: 'stoff', k: 0.02, farbe: 0xe8c79a, knochen: arm, wichtig: 0.9 }).paar(K.ring([0.445, 1.1, 0], 0.13, 0.036, { dir: [1, 0, 0] }));
    F.stueck({ art: 'haut', k: 0.05, farbe: haut, knochen: arm }).paar(K.kap([0.42, 1.1, 0], [0.56, 1.105, 0], 0.115, 0.13)).paar(K.kap([0.56, 1.105, 0], [0.7, 1.105, 0], 0.13, 0.105));
    F.stueck({ art: 'leder', k: 0.02, farbe: 0xc58a4a, knochen: arm, wichtig: 0.9 }).paar(K.ring([0.69, 1.105, 0], 0.108, 0.036, { dir: [1, 0, 0], h: 1.3 })); hand(F, 0x9a6a40, 'leder', 0.136);
    beine(F, hose, 'stoff', 0.155); stiefel(F, 0x5e3f2b, { hoch: 0.25, stulpe: 0xe8d2ac, stulpeArt: 'haar', schaft: 0.135 }); F.stueck({ art: 'stahl', k: 0.02, farbe: 0xa9b3c3, knochen: bein, wichtig: 0.9 }).paar(K.ei([0.172, 0.085, 0.085], [0.13, 0.11, 0.203])).nur(K.kasten([0, 0.2, 0.42], [1, 0.19, 0.22], 0.02), 0.01);
    // Pulverfass mit Lunte, Dynamit
    const fz = -0.56, FA = F.stueck({ art: 'brett', k: 0.02, farbe: 0xb5733c, knochen: 'chest', malen: ([x, y, z], n, c) => mische(c, lin(0x7c4a24), 0.75 * stufe(0.86, 0.98, Math.cos(Math.atan2(x, z - fz) * 9))) }); FA.dazu(K.dreh([0, 0.62, fz], [[0, 0], [0.195, 0], [0.245, 0.15], [0.25, 0.27], [0.245, 0.39], [0.195, 0.54], [0, 0.54]], 0.018));
    const R = F.stueck({ art: 'eisen', k: 0.01, farbe: eisen, knochen: 'chest', wichtig: 1 }); for (const [y, r] of [[0.65, 0.212], [0.78, 0.262], [1.0, 0.262], [1.13, 0.212]]) R.dazu(K.ring([0, y, fz], r, 0.017, { h: 2 }));
    const t = aufnaeher(F, FA, [0, 0.89, -2], [0, 0, 1], [...Array(16)].map((_, i) => [Math.cos((i / 16) * TAU) * 0.145, Math.sin((i / 16) * TAU) * 0.145]), { art: 'stoff', farbe: 0xd8392f, knochen: 'chest', R: 0.25, dick: 0.04 });
    void t; F.stueck({ art: 'knochen', k: 0.03, farbe: WEISS, knochen: 'chest', wichtig: 1.1, ao: 0.3 }).dazu(K.ei([0, 0.915, fz - 0.262], [0.082, 0.07, 0.035])).dazu(K.kasten([0, 0.845, fz - 0.264], [0.045, 0.035, 0.025], 0.015)); F.stueck({ art: 'leder', k: 0.005, farbe: 0x2a1c22, knochen: 'chest', wichtig: 0.9, ao: 0 }).paar(K.ei([0.034, 0.912, fz - 0.29], [0.024, 0.027, 0.016]));
    F.stueck({ art: 'stoff', k: 0.01, farbe: 0xe9dcc2, knochen: 'chest', wichtig: 0.8 }).dazu(K.kette([[0.03, 1.15, fz], [0.05, 1.24, fz - 0.02], [0.12, 1.27, fz - 0.07], [0.17, 1.21, fz - 0.1]], [0.02, 0.02, 0.02, 0.02])); F.stueck({ art: 'glut', k: 0.01, farbe: 0xffc04a, ao: 0, knochen: 'chest', wichtig: 0.9 }).dazu(K.ei([0.175, 1.195, fz - 0.105], [0.04, 0.045, 0.04]));
    const T = F.stueck({ art: 'stoff', k: 0.01, farbe: 0xe2443a, knochen: 'chest', wichtig: 0.9 }); [[-0.3, 0.6, -0.42], [-0.37, 0.62, -0.36], [-0.36, 0.58, -0.47]].forEach(([x, y, z]) => T.dazu(K.dreh([x, y, z], [[0, 0], [0.044, 0], [0.044, 0.34], [0, 0.34]], 0.012, { rot: [0, 0, 0.08] })));
    F.stueck({ art: 'leder', k: 0.02, farbe: LEDER2, knochen: 'chest', wichtig: 0.8 }).dazu(K.ring([-0.352, 0.78, -0.415], 0.093, 0.022, { h: 1.4 }));
    // Spitzhacke
    const w = { knochen: 'handslotr', teil: 'Waffe' };
    F.stueck({ art: 'griff', k: 0.02, farbe: 0xa86d3c, ...w }).dazu(K.kap(re(0, 0, -0.3), re(0, 0, 0.9), 0.05, 0.043)); F.stueck({ art: 'leder', k: 0.02, farbe: LEDER2, wichtig: 0.8, ...w }).dazu(K.kap(re(0, 0, -0.12), re(0, 0, 0.12), 0.054, 0.054)).dazu(K.ei(re(0, 0, -0.31), [0.066, 0.066, 0.05]));
    F.stueck({ art: 'stahl', k: 0.03, farbe: 0xcdd6e3, wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(eisen), 0.8 * stufe(0.34, 0.2, Math.abs(x + HAND[0]))), ...w }).dazu(K.kette([re(-0.54, 0, 0.6), re(-0.34, 0, 0.78), re(0, 0, 0.88), re(0.34, 0, 0.78), re(0.54, 0, 0.6)], [0.01, 0.062, 0.085, 0.062, 0.01], { n: 5 }));
    F.stueck({ art: 'gold', k: 0.02, farbe: messing, wichtig: 1, ...w }).dazu(K.kasten(re(0, 0, 0.87), [0.1, 0.1, 0.1], 0.03));
    // Bombe in der linken Hand
    const b = { knochen: 'handslotl', teil: 'Schild' }; F.stueck({ art: 'panzer', k: 0.01, farbe: 0x3a3f55, ...b }).dazu(K.ei(li(0.17, 0, 0), [0.185, 0.185, 0.185])); F.stueck({ art: 'gold', k: 0.01, farbe: messing, wichtig: 1, ...b }).dazu(K.dreh(li(0.1, 0, 0.155), [[0, 0], [0.07, 0], [0.065, 0.055], [0, 0.055]], 0.012, { dir: [-0.42, 0, 0.9] }));
    F.stueck({ art: 'stoff', k: 0.01, farbe: 0xe9dcc2, wichtig: 0.8, ...b }).dazu(K.kette([li(0.08, 0, 0.2), li(0.05, 0.01, 0.27), li(0.07, 0.03, 0.33), li(0.12, 0.03, 0.36)], [0.018, 0.018, 0.018, 0.018])); F.stueck({ art: 'glut', k: 0.01, farbe: 0xffc04a, ao: 0, wichtig: 0.9, ...b }).dazu(K.ei(li(0.13, 0.03, 0.365), [0.042, 0.042, 0.046]));
    return F;
  },
};

// Haare für den Fall, dass statt der eigenen Kopfbedeckung ein Hut aus dem Laden auf dem Kopf sitzt
function haarkappe(F, farbe, hell, o = {}) {
  const S = F.stueck({ art: 'haar', k: 0.08, farbe, knochen: 'head', teil: 'NurHut', ohneSchatten: true, malen: wie(0, hell, 0.2, 0.9) });
  S.dazu(K.ei([0, 1.725, -0.05], [0.505, 0.455, 0.47])).weg(K.ei([0, 1.55, 0.52], [0.43, 0.44, 0.5]), 0.06).weg(K.kasten([0, 0.95, 0], [1, 0.45, 1], 0.02), 0.05);
  return S;
}
// Ein Blatt des Rocks: hängt am Winkel a von der Hüfte und steht unten etwas ab
function blattRing(a, rx, rz, y, l) {
  const c = Math.cos(a), s = Math.sin(a), k = K.blatt([0, 0, 0], [l, 0.13, 0.026], { woelb: [-1, 0.2], form: [0.7, 0.98, 1, 0.82, 0.45, 0.04] }), R = l + 0.15;
  const x0 = s * rx, z0 = c * rz, n = Math.hypot(s / rx, c / rz), nx = s / rx / n, nz = c / rz / n, kipp = 0.22, ck = Math.cos(kipp), sk = Math.sin(kipp);
  return { box: [x0 - R, y - R, z0 - R, x0 + R, y + 0.1, z0 + R], d: (x, yy, z) => { const dx = x - x0, dy = y - yy, dz = z - z0, h = dx * nx + dz * nz, u = dx * nz - dz * nx; return k.d(u, dy * ck + h * sk, h * ck - dy * sk); } };
}
// Lyras Bogen im Bogenraum (js/models.js, BOW): x entlang des Bogens (oben +), y in Schussrichtung, z zur Seite; Ursprung am
// Griff. Der Knochen „bow“ liegt in der Ruhepose auf handslotl, dessen Achsen zeigen nach −x, +z und +y. Sehne und Pfeil
// hängen an eigenen Knochen.
function bogen(F) {
  const b = (x, y, z) => li(-x, z, y), w = { teil: 'Bogen', wichtig: 1.1, ohneSchatten: true, ao: 0 };
  const half = [[0.06, 0.012], [0.23, 0.01], [0.38, -0.04], [0.5, -0.115], [0.59, -0.18], [0.66, -0.205], [0.72, -0.175], [0.76, -0.11]], R = [0.046, 0.05, 0.047, 0.043, 0.038, 0.034, 0.03, 0.02];
  const S = F.stueck({ art: 'griff', k: 0.03, farbe: 0xa05f34, knochen: 'bow', malen: ([x, y, z], n, c) => mische(c, lin(0xd79a5a), 0.5 * stufe(0.45, 0.7, Math.abs(x - HAND[0]))), ...w });
  for (const s of [1, -1]) S.dazu(K.kette(half.map(([x, y]) => b(x * s, y, 0)), R));
  F.stueck({ art: 'leder', k: 0.02, farbe: 0x2c7a45, knochen: 'bow', ...w }).dazu(K.kap(b(-0.11, 0.008, 0), b(0.11, 0.008, 0), 0.062, 0.062));
  const G = F.stueck({ art: 'gold', k: 0.01, farbe: GOLD, knochen: 'bow', ...w }); for (const s of [1, -1]) G.dazu(K.ring(b(0.14 * s, 0.012, 0), 0.05, 0.022, { dir: [1, 0, 0] })).dazu(K.ei(b(0.765 * s, -0.095, 0), [0.036, 0.036, 0.036]));
  const L = F.stueck({ art: 'blatt', k: 0.01, farbe: 0x67bd57, knochen: 'bow', ...w }); for (const s of [1, -1]) L.dazu(K.blatt(b(0.17 * s, 0.03, 0), [0.17, 0.05, 0.018], { dir: [-s, 0, 0.55] }));
  // Sehne: in der Mitte am Knochen „bowstring“, dort wird sie gezogen. Pfeil: Schaft, Spitze, Federn
  const nock = 0.06, y0 = -0.2, y1 = y0 + 0.76, p = (x, y, r) => [...b(x, y, 0), r], pf = (n) => Array(n).fill('bowarrow');
  F.schlauch([p(-0.68, y0 - 0.002, 0.011), p(nock, y0, 0.011), p(0.68, y0 - 0.002, 0.011)], 4, { farbe: 0xfff1d0, art: 'stoff', teil: 'Sehne', knochen: ['bow', 'bowstring', 'bow'] });
  F.schlauch([p(nock, y0, 0.016), p(nock, y1 - 0.1, 0.016)], 6, { farbe: 0xc89a62, art: 'griff', teil: 'Pfeil', knochen: pf(2) });
  F.schlauch([p(nock, y1 - 0.125, 0.004), p(nock, y1 - 0.115, 0.047), p(nock, y1, 0.002)], 6, { farbe: 0xdfe8f4, art: 'stahl', teil: 'Pfeil', knochen: pf(3) });
  for (const [dx, dz] of [[1, 0], [0, 1]]) for (const s of [1, -1]) { const q = (y, r) => [...b(nock + dx * s * r, y, dz * s * r), 0.012]; F.schlauch([q(y0 + 0.02, 0.055), q(y0 + 0.2, 0.012)], 3, { farbe: s > 0 ? 0xf4524a : 0xffd34d, art: 'blatt', teil: 'Pfeil', knochen: pf(2) }); }
}

// ---------- Skelett-Gegner ----------
// Sie kommen zu Dutzenden: wenige, große Formen. Nah etwa 2800, fern 560 Dreiecke
const KNOCHEN = 0xfff0d2, HOEHLE = 0x33243f;
function schaedel(F, o = {}) {
  const S = F.stueck({ art: 'knochen', k: 0.1, farbe: o.farbe || KNOCHEN, knochen: 'head', wichtig: 1.1, ao: 0.6, farbgenau: 2.2 });
  S.dazu(K.ei([0, 1.76, -0.01], [0.47, 0.42, 0.45])).dazu(K.ei([0, 1.5, 0.12], [0.31, 0.16, 0.29])).paar(K.ei([0.3, 1.55, 0.2], [0.11, 0.09, 0.13]), { k: 0.07 });
  S.weg(K.ei([0.185, 1.69, 0.44], [0.145, 0.155, 0.14]), 0.05, HOEHLE).weg(K.ei([-0.185, 1.69, 0.44], [0.145, 0.155, 0.14]), 0.05, HOEHLE).weg(K.ei([0, 1.535, 0.46], [0.045, 0.055, 0.08]), 0.03, HOEHLE);
  F.stueck({ art: 'knochen', k: 0.06, farbe: o.farbe || KNOCHEN, knochen: 'head', wichtig: 0.9 }).dazu(K.ei([0, 1.33, 0.1], [0.27, 0.085, 0.24]));
  const Z = F.stueck({ art: 'knochen', k: 0.008, farbe: 0xffffff, knochen: 'head', wichtig: 0.7, ao: 0.4 }); Z.paar(K.kasten([0.052, 1.4, 0.375], [0.046, 0.045, 0.035], 0.016)).paar(K.kasten([0.15, 1.405, 0.335], [0.043, 0.042, 0.035], 0.016, { rot: [0, 0.4, 0] }));
  return S;
}
function gerippe(F, f = KNOCHEN, panzer = false) {
  const R = F.stueck({ art: 'knochen', k: 0.03, farbe: f, knochen: rumpf, nah: !panzer }), rest = (R) => R.dazu(K.kap([0, 0.84, -0.03], [0, 0.55, -0.02], 0.06, 0.062)).dazu(K.kap([0, 1.15, -0.01], [0, 1.28, 0], 0.06)).dazu(K.ei([0, 0.52, 0], [0.21, 0.1, 0.13])).paar(K.ei([0.15, 0.5, 0], [0.09, 0.085, 0.09]), { k: 0.05 });
  if (panzer) { rest(R); return; }
  F.stueck({ art: 'stoff', k: 0.03, farbe: 0x57425e, knochen: rumpf, wichtig: 0.8, nah: true }).dazu(K.ei([0, 0.98, 0], [0.215, 0.22, 0.145]));
  // fern: statt der Rippen ein Brustkorb mit dunklen Streifen
  rest(F.stueck({ art: 'knochen', k: 0.04, farbe: f, knochen: rumpf, fern: true, farbgenau: 2, malen: ([x, y, z], n, c) => mische(c, lin(HOEHLE), 0.75 * stufe(0.75, 1, Math.cos((y - 0.905) * 50)) * stufe(0.82, 0.88, y) * stufe(1.09, 1.03, y)) }).dazu(K.ei([0, 0.98, 0], [0.265, 0.21, 0.2])).dazu(K.kap([-0.25, 1.13, 0], [0.25, 1.13, 0], 0.062)));
  for (const [y, r] of [[1.1, 0.215], [0.975, 0.245], [0.85, 0.205]]) R.dazu(K.ring([0, y, 0], r, 0.042, { s: [1.06, 0.8], rot: [0.12, 0, 0], h: 1.15 }));
  rest(R.dazu(K.kap([0, 1.13, 0.17], [0, 0.88, 0.2], 0.05, 0.045)).dazu(K.kap([-0.25, 1.13, 0], [0.25, 1.13, 0], 0.062)));
}
function knochenarme(F, f = KNOCHEN, o = {}) {
  const A = F.stueck({ art: 'knochen', k: 0.05, farbe: f, knochen: arm }); A.paar(K.ei([0.26, 1.1, 0], [0.085, 0.085, 0.085])).paar(K.kap([0.26, 1.1, 0], [0.45, 1.105, 0], 0.052, 0.052)).paar(K.ei([0.465, 1.105, 0], [0.078, 0.076, 0.078])).paar(K.kap([0.47, 1.105, 0], [0.7, 1.105, 0], 0.056, 0.05));
  if (!o.ohneHand) hand(F, f, 'knochen', 0.112);
}
function knochenbeine(F, f = KNOCHEN) {
  const B = F.stueck({ art: 'knochen', k: 0.05, farbe: f, knochen: bein }); B.paar(K.kap([0.145, 0.48, 0], [0.16, 0.31, 0], 0.058, 0.055)).paar(K.ei([0.165, 0.3, 0.005], [0.08, 0.075, 0.085])).paar(K.kap([0.165, 0.29, 0], [0.17, 0.12, -0.01], 0.056, 0.055));
  B.paar(K.ei([0.17, 0.065, 0.075], [0.1, 0.075, 0.18])).paar(K.ei([0.17, 0.065, -0.03], [0.085, 0.075, 0.09]));
}

export const SKELETTE = {
  // Knochenkerl: Kulleraugen in dunklen Höhlen, Lendenschurz, Knochenkeule
  skeleton() {
    const F = new Figur('skeleton', { haut: true, gitter: 0.02 }); schaedel(F); gerippe(F); knochenarme(F); knochenbeine(F);
    F.augenPaar([0.185, 1.69, 0.335], [0.1, 0.105, 0.06], { blick: [0.18, 0.02, 1], lid: 0xcdb58e, sorte: auge(0, 1, 6) });
    F.stueck({ art: 'stoff', k: 0.03, farbe: 0x9a5a3a, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(0x6a3828), 0.7 * stufe(0.5, 0.3, y)) }).dazu(K.ring([0, 0.555, 0], 0.2, 0.05, { s: [1.05, 0.8] })).dazu(K.blatt([0, 0.56, 0.165], [0.33, 0.15, 0.03], { rot: [Math.PI - 0.12, 0, 0], form: [0.85, 0.95, 1, 0.9, 0.7, 0.35] })).dazu(K.blatt([0, 0.56, -0.165], [0.3, 0.16, 0.03], { rot: [Math.PI + 0.14, 0, 0], form: [0.85, 0.95, 1, 0.9, 0.7, 0.35] }));
    F.stueck({ art: 'knochen', k: 0.05, farbe: 0xf2dfb8, knochen: 'handslotr', teil: 'Waffe' }).dazu(K.kap(re(0, 0, -0.2), re(0, 0, 0.6), 0.05, 0.058)).dazu(K.ei(re(-0.07, 0, 0.68), [0.095, 0.08, 0.1])).dazu(K.ei(re(0.07, 0, 0.68), [0.095, 0.08, 0.1])).dazu(K.ei(re(0, 0, -0.22), [0.075, 0.065, 0.06]));
    return F;
  },
  // Schattenritter: dunkle Rüstung, Hörner, rote Glut im Visier, zerschlissener Umhang, Doppelaxt
  darkKnight() {
    const F = new Figur('darkKnight', { haut: true, gitter: 0.02 }), dunkel = 0x5a4c86, hell = 0x9c8bd8, tief = 0x2c2346, rot = 0xb52a4a, horn = 0xe6d5b2;
    const H = F.stueck({ art: 'panzer', k: 0.08, farbe: dunkel, knochen: 'head', wichtig: 1.1, ao: 0.6, malen: wie(0, hell, 0.2, 1, 0.6) });
    H.dazu(K.ei([0, 1.73, -0.02], [0.5, 0.47, 0.49])).dazu(K.ei([0, 1.48, 0.12], [0.34, 0.24, 0.34])).dazu(K.kap([0, 2.02, 0.32], [0, 2.2, -0.12], 0.05, 0.06), { k: 0.05 });
    H.weg(K.kasten([0.17, 1.68, 0.5], [0.155, 0.075, 0.13], 0.05, { rot: [0, 0, 0.22] }), 0.02, tief).weg(K.kasten([-0.17, 1.68, 0.5], [0.155, 0.075, 0.13], 0.05, { rot: [0, 0, -0.22] }), 0.02, tief).weg(K.kasten([0, 1.46, 0.5], [0.028, 0.13, 0.12], 0.02), 0.02, tief);
    F.augenPaar([0.17, 1.678, 0.388], [0.11, 0.078, 0.05], { blick: [0.22, 0, 1], lid: tief, sorte: auge(3, 2, 6), kipp: 0.2 });
    F.stueck({ art: 'knochen', k: 0.03, farbe: horn, knochen: 'head', wichtig: 1.2, malen: ([x, y, z], n, c) => mische(c, lin(0x7a3b52), 0.85 * stufe(2.05, 1.86, y)) }).paar(K.kette([[0.38, 1.86, 0], [0.64, 1.95, 0.03], [0.78, 2.2, 0.06], [0.7, 2.5, 0.1]], [0.13, 0.115, 0.075, 0.008]));
    const W = F.stueck({ art: 'panzer', k: 0.06, farbe: dunkel, knochen: rock, malen: wie(0, hell, 0.3, 1, 0.5) }); W.dazu(K.ei([0, 0.96, 0], [0.36, 0.33, 0.29])).dazu(K.dreh([0, 0, 0], [[0, 0.38], [0.36, 0.36], [0.27, 0.68], [0, 0.72]], 0.03, { s: [1, 0.88] }));
    F.stueck({ art: 'leder', k: 0.02, farbe: tief, knochen: rumpf }).dazu(K.ring([0, 0.67, 0], 0.285, 0.05, { s: [1, 0.88] })); F.stueck({ art: 'glut', k: 0.01, farbe: 0xff4b3c, ao: 0, knochen: 'chest', wichtig: 0.9 }).dazu(K.ei([0, 0.98, 0.285], [0.07, 0.085, 0.04]));
    F.stueck({ art: 'panzer', k: 0.05, farbe: dunkel, knochen: schulter, wichtig: 1.1, malen: wie(0, hell, 0.2, 1, 0.6) }).paar(K.ei([0.36, 1.14, 0], [0.22, 0.19, 0.225], { rot: [0, 0, -0.25] })).paar(K.kap([0.38, 1.26, 0], [0.5, 1.52, -0.02], 0.085, 0.008), { farbe: horn, k: 0.04 });
    F.stueck({ art: 'stoff', k: 0.05, farbe: tief, knochen: arm, wichtig: 0.8 }).paar(K.kap([0.26, 1.1, 0], [0.5, 1.105, 0], 0.11, 0.1)); stulpe(F, dunkel, { art: 'panzer', r: 0.15, r2: 0.11 }); hand(F, 0x3c3260, 'panzer', 0.125);
    beine(F, tief, 'stoff', 0.125); const S = stiefel(F, dunkel, { art: 'panzer', hoch: 0.31, spitze: true }); S.o.malen = wie(0, hell, 0.3, 1, 0.5);
    F.stueck({ art: 'umhang', k: 0.02, farbe: rot, knochen: (x, y) => { const s = 0.6 * stufe(0.95, 0.3, y); return { chest: 1 - s, hips: s }; }, wichtig: 0.9, malen: ([x, y, z], n, c) => mische(c, lin(0x5c1230), 0.7 * stufe(0.7, 0.2, y)) }).dazu(K.platte([0, 0.68, -0.37], [[0.3, 0.5], [0.4, 0.1], [0.47, -0.4], [0.36, -0.56], [0.25, -0.4], [0.12, -0.6], [0, -0.42], [-0.12, -0.6], [-0.25, -0.4], [-0.36, -0.56], [-0.47, -0.4], [-0.4, 0.1], [-0.3, 0.5]], 0.045, 0.018, { woelb: [0.5, 0.05], rot: [0.2, 0, 0] }));
    const w = { knochen: 'handslotr', teil: 'Waffe' }; F.stueck({ art: 'griff', k: 0.02, farbe: 0x4a3340, wichtig: 0.8, ...w }).dazu(K.kap(re(0, 0, -0.3), re(0, 0, 0.98), 0.045, 0.042));
    const kl = [[0.03, -0.16], [0.17, -0.2], [0.35, -0.33], [0.42, -0.15], [0.44, 0], [0.42, 0.15], [0.35, 0.33], [0.17, 0.2], [0.03, 0.16]]; const A = F.stueck({ art: 'stahl', k: 0.02, farbe: 0xc9c3e6, wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(0x5c5285), 0.85 * stufe(0.36, 0.26, Math.hypot(x + HAND[0], (z - 0.72) * 0.6))), ...w });
    A.dazu(K.platte(re(0, 0, 0.72), kl, 0.07, 0.022, { rot: [Math.PI / 2, 0, 0] })).dazu(K.platte(re(0, 0, 0.72), kl.map(([x, y]) => [-x, y]), 0.07, 0.022, { rot: [Math.PI / 2, 0, 0] }));
    F.stueck({ art: 'glut', k: 0.01, farbe: 0xff4b3c, ao: 0, wichtig: 0.8, ...w }).dazu(K.ei(re(0, 0, 0.72), [0.075, 0.07, 0.075]));
    return F;
  },
  // Schildträger: Knochen in Bronze, Helm mit Kamm, großer Rundschild
  shieldBearer() {
    const F = new Figur('shieldBearer', { haut: true, gitter: 0.02 }), bronze = 0xd98a3c, hell = 0xffd08a, tuerkis = 0x2f9a98, tief = 0x1f5f66; schaedel(F); gerippe(F, KNOCHEN, true); knochenarme(F); knochenbeine(F);
    F.augenPaar([0.185, 1.69, 0.335], [0.1, 0.1, 0.06], { blick: [0.18, 0.02, 1], lid: 0x8a5a2c, sorte: auge(2, 2, 6) });
    // Helm mit Nasenschutz, Wangenklappen und heller Kante
    const kh = { knochen: 'head', ohneSchatten: true }, u = K.kasten([0, 0.98, 0], [1, 0.4, 1], 0.01), loch = K.kasten([0, 1.6, 0.52], [0.345, 0.2, 0.42], 0.1), mund = K.kasten([0, 1.4, 0.52], [0.17, 0.3, 0.42], 0.06);
    F.stueck({ art: 'gold', k: 0.04, farbe: bronze, wichtig: 1.1, malen: wie(0, hell, 0.3, 1, 0.45), ...kh }).dazu(K.ei([0, 1.76, -0.03], [0.545, 0.5, 0.525])).dazu(K.ei([0, 1.5, 0.05], [0.42, 0.24, 0.42]), { k: 0.1 }).weg(loch, 0.03).weg(mund, 0.03).weg(u, 0.02).dazu(K.kasten([0, 1.7, 0.505], [0.05, 0.19, 0.035], 0.03, { rot: [-0.06, 0, 0] }), { k: 0.01 });
    F.stueck({ art: 'gold', k: 0.02, farbe: hell, wichtig: 1, ...kh }).dazu(K.ring([0, 1.915, -0.03], 0.505, 0.036, { rot: [-0.06, 0, 0], h: 1.2 }));
    F.stueck({ art: 'haar', k: 0.03, farbe: 0xe2483f, knochen: 'head', wichtig: 1.1, malen: wie(0, 0xff8f6a, 0.2, 0.9, 0.6) }).dazu(K.platte([0, 2.0, -0.12], [[0.42, 0.16], [0.3, 0.42], [0, 0.52], [-0.32, 0.42], [-0.52, 0.1], [-0.56, -0.25], [-0.42, -0.2], [0, 0.1]], 0.13, 0.05, { rot: [0, -Math.PI / 2, 0] }));
    F.stueck({ art: 'gold', k: 0.05, farbe: bronze, knochen: rumpf, malen: wie(0, hell, 0.3, 1, 0.45) }).dazu(K.ei([0, 0.99, 0], [0.31, 0.27, 0.255])).paar(K.ei([0.12, 1.03, 0.13], [0.15, 0.13, 0.13]), { k: 0.05 }); F.stueck({ art: 'gold', k: 0.03, farbe: bronze, knochen: schulter, wichtig: 1, malen: wie(0, hell, 0.2, 1, 0.45) }).paar(K.ei([0.34, 1.13, 0], [0.165, 0.145, 0.175], { rot: [0, 0, -0.3] }));
    F.stueck({ art: 'stoff', k: 0.03, farbe: tuerkis, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(tief), 0.7 * stufe(0.55, 0.32, y)) }).dazu(K.dreh([0, 0, 0], [[0, 0.33], [0.32, 0.31], [0.25, 0.68], [0, 0.72]], 0.025, { s: [1, 0.86] })); F.stueck({ art: 'gold', k: 0.02, farbe: hell, knochen: rumpf, wichtig: 0.9 }).dazu(K.ring([0, 0.7, 0], 0.262, 0.048, { s: [1, 0.86] }));
    F.stueck({ art: 'gold', k: 0.03, farbe: bronze, knochen: bein, wichtig: 0.8 }).paar(K.kap([0.168, 0.3, 0.015], [0.17, 0.16, 0.01], 0.085, 0.075));
    const w = { knochen: 'handslotr', teil: 'Waffe' }; F.stueck({ art: 'stahl', k: 0.02, farbe: 0xe3e8f2, wichtig: 1.1, ...w }).dazu(K.blatt(re(0, 0, 0.12), [0.86, 0.115, 0.032], { rot: [Math.PI / 2, 0, 0], form: [0.66, 0.74, 0.95, 1.06, 0.82, 0.04] })); F.stueck({ art: 'gold', k: 0.03, farbe: bronze, wichtig: 0.9, ...w }).dazu(K.kap(re(-0.13, 0, 0.12), re(0.13, 0, 0.12), 0.045)).dazu(K.kap(re(0, 0, -0.18), re(0, 0, 0.1), 0.042)).dazu(K.ei(re(0, 0, -0.2), [0.062, 0.06, 0.06]));
    const m = [HAND[0], 1.2, 0], v = { knochen: 'handslotl', teil: 'Schild' }, woelb = (r, d, y) => K.dreh([m[0], m[1] + y, m[2]], [[0, 0.1], [r * 0.5, 0.085], [r * 0.82, 0.045], [r, 0], [r, -0.03], [r * 0.8, -0.005], [r * 0.5, 0.035], [0, 0.05]], d);
    const viertel = { d: (x, y, z) => { const a = Math.min(Math.abs(x - m[0]), Math.abs(z)); return (x - m[0]) * z > 0 ? -a : a; } };
    F.stueck({ art: 'brett', k: 0.02, farbe: tuerkis, wichtig: 1, malen: ([x, y, z], n, c) => (n[1] < -0.2 ? lin(0x7a4c2c) : c), ...v }).dazu(woelb(0.52, 0.02, 0));
    F.stueck({ art: 'brett', k: 0.01, farbe: 0xfff0cf, wichtig: 1, ...v }).dazu(woelb(0.47, 0.02, 0.018)).nur(viertel, 0.01).nur(K.kasten([m[0], m[1] + 0.3, 0], [1, 0.3, 1], 0.01), 0.01);
    F.stueck({ art: 'gold', k: 0.02, farbe: bronze, malen: wie(0, hell, 0.3, 1, 0.5), ...v }).dazu(K.ring([m[0], m[1] - 0.012, 0], 0.535, 0.048)); F.stueck({ art: 'gold', k: 0.02, farbe: hell, wichtig: 1, ...v }).dazu(K.ei([m[0], m[1] + 0.12, 0], [0.15, 0.085, 0.15]));
    return F;
  },
  // Frostmagier: Kapuze mit Eiskrone, Robe mit Pelzsaum, Stab mit Eiskristall
  frost() {
    const F = new Figur('frost', { haut: true, gitter: 0.02, glut: 0x5fdcff }), blau = 0x4a8fe6, tief = 0x2a56ae, eis = 0xbdf2ff, pelz = 0xf4fbff; schaedel(F, { farbe: 0xeaf4ff });
    F.augenPaar([0.185, 1.69, 0.335], [0.1, 0.1, 0.06], { blick: [0.18, 0.02, 1], lid: 0x7f9cc8, sorte: auge(3, 1, 6) });
    const auf = K.ei([0, 1.62, 0.55], [0.4, 0.4, 0.42]), k2 = { knochen: 'head', ohneSchatten: true }; F.stueck({ art: 'stoff', k: 0.12, farbe: blau, wichtig: 1, malen: ([x, y, z], n, c) => mische(c, lin(tief), 0.6 * stufe(1.8, 1.35, y)), ...k2 }).dazu(K.ei([0, 1.75, -0.05], [0.55, 0.51, 0.54])).dazu(K.kette([[0, 2.02, -0.3], [0, 2.1, -0.56], [0, 1.98, -0.78]], [0.26, 0.15, 0.02])).dazu(K.ring([0, 1.35, -0.03], 0.38, 0.09)).weg(auf, 0.04, 0x18285a).weg(K.kasten([0, 0.87, 0], [1, 0.42, 1], 0.02), 0.02);
    F.stueck({ art: 'haar', k: 0.03, farbe: pelz, wichtig: 0.9, ...k2 }).dazu(K.ei([0, 1.75, -0.05], [0.6, 0.56, 0.59])).dazu(K.ring([0, 1.35, -0.03], 0.38, 0.14), { k: 0.1 }).nur(K.ei([0, 1.62, 0.55], [0.47, 0.47, 0.45]), 0.03).weg(auf, 0.03).weg(K.kasten([0, 0.83, 0], [1, 0.42, 1], 0.02), 0.02);
    const Z = F.stueck({ art: 'juwel', k: 0.02, farbe: eis, wichtig: 1, malen: ([x, y, z], n, c) => mische(c, lin(0x6fc4f4), 0.7 * stufe(2.4, 2.1, y)), ...k2 }); for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.62, h = [0.3, 0.42, 0.6, 0.42, 0.3][i]; Z.dazu(K.kap([Math.sin(a) * 0.36, 2.05, Math.cos(a) * 0.32 - 0.04], [Math.sin(a) * 0.47, 2.05 + h, Math.cos(a) * 0.42 - 0.04], 0.085, 0.006)); }
    const W = F.stueck({ art: 'stoff', k: 0.08, farbe: blau, knochen: rock, malen: ([x, y, z], n, c) => mische(c, lin(tief), 0.6 * stufe(0.75, 0.2, y)) }); W.dazu(K.ei([0, 0.95, 0], [0.31, 0.31, 0.25])).dazu(K.dreh([0, 0, 0], [[0, 0.15], [0.41, 0.15], [0.33, 0.46], [0.26, 0.72], [0, 0.75]], 0.03, { s: [1, 0.88] }));
    F.stueck({ art: 'haar', k: 0.03, farbe: pelz, knochen: rock, wichtig: 0.9 }).dazu(K.ring([0, 0.16, 0], 0.415, 0.065, { s: [1, 0.88] })); F.stueck({ art: 'haar', k: 0.03, farbe: pelz, knochen: kragen, wichtig: 0.8 }).dazu(K.ring([0, 1.18, 0], 0.25, 0.095)); F.stueck({ art: 'gold', k: 0.02, farbe: 0xcfe6f5, knochen: rumpf, wichtig: 0.8 }).dazu(K.ring([0, 0.7, 0], 0.278, 0.05, { s: [1, 0.88] }));
    F.stueck({ art: 'stoff', k: 0.05, farbe: blau, knochen: arm, malen: ([x, y, z], n, c) => mische(c, lin(tief), 0.8 * stufe(0.2, 0.75, Math.sign(x) * n[0])) }).paar(K.kap([0.22, 1.1, 0], [0.45, 1.105, 0], 0.13, 0.12)).paar(K.dreh([0.4, 1.1, 0], [[0, 0], [0.12, 0], [0.19, 0.29], [0.12, 0.25], [0, 0.2]], 0.018, { dir: [1, 0, 0] })); F.stueck({ art: 'haar', k: 0.03, farbe: pelz, knochen: arm, wichtig: 0.8 }).paar(K.ring([0.69, 1.1, 0], 0.19, 0.045, { dir: [1, 0, 0] })); hand(F, 0xeaf4ff, 'knochen', 0.105);
    F.stueck({ art: 'leder', k: 0.05, farbe: tief, knochen: bein, wichtig: 0.8 }).paar(K.ei([0.172, 0.08, 0.075], [0.115, 0.095, 0.19]));
    const w = { knochen: 'handslotr', teil: 'Waffe' }; F.stueck({ art: 'griff', k: 0.03, farbe: 0x6a7fb0, ...w }).dazu(K.kap(re(0, 0, -0.75), re(0, 0, 0.8), 0.042, 0.05)).dazu(K.kette([re(0, 0, 0.74), re(0.17, 0, 0.86), re(0.16, 0, 1.08)], [0.055, 0.05, 0.012])).dazu(K.kette([re(0, 0, 0.74), re(-0.17, 0, 0.86), re(-0.16, 0, 1.08)], [0.055, 0.05, 0.012]));
    F.stueck({ art: 'glut', k: 0.01, farbe: 0x8fe9ff, ao: 0, wichtig: 1, ...w }).dazu(K.stein(re(0, 0, 1.03), [0.12, 0.12, 0.22], 3, { n: 10, k: 0.12 }));
    F.spitze = re(0, 0, 1.12);
    return F;
  },
};
