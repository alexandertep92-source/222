// Arschhero – Tiere, Pflanzen und Ungeheuer ohne Skelett, geknetet (siehe knete.mjs). Vorn ist +z, oben +y, die Füße stehen
// auf 0. Sie bewegen sich über Teile mit Drehpunkten (js/crowd.js): Bein, Arm, Flügel, Ohr, Schwanz, Spinnenbein, Kiefer,
// Schleppe, Kopf, Gelee. Nach Karten geordnet wie horde.mjs; Vierbeiner teilen sich einen Bauplan.
import { K, Figur, TAU, stufe, lin, treffer } from './knete.mjs';
import { mische, mitte, auge, wie, unten, beide, flecken, kante, linie, alle, LEDER, LEDER2 } from './mensch.mjs';

const ART = { leg: 1, arm: 2, wing: 3, ear: 4, tail: 5, spider: 6, lid: 7, wave: 8, head: 9, gelee: 10 };
const gel = (art, p, off = 0) => [p[0], p[1], p[2], ART[art] + off];
const beine = (x, y, z, off = 0) => (s) => gel('leg', [x * s, y, z], (off + (s < 0 ? 0.5 : 0)) % 1);
const ohren = (x, y, z) => (s) => gel('ear', [x * s, y, z]);
const zufall = (seed) => { let s = seed * 7919 + 13; return () => ((s = (s * 16807) % 2147483647) % 10000) / 10000; };
const ZAHN = 0xd8c9a4, KRALLE = 0x2a231d, EISEN = 0x6f6d6c, ROST = 0x8a4a2a, rostig = (s = 0.7, m = 1.3) => flecken(ROST, 0.35, s, m);

// ---------- Bausteine ----------
// Büschel: L = [[Ansatz, Richtung, Länge, Dicke, Gelenk?], …]
function zottel(F, L, o) { const S = F.stueck({ art: 'haar', k: 0.03, wichtig: 1, ao: 0.8, ...o }); for (const [p, d, l, r, g] of L) S.dazu(K.kap(p, p.map((v, i) => v + d[i] * l), r, r * 0.1), g ? { gelenk: g } : {}); return S; }
// Mähne: Büschel, die auf der Fläche S sitzen. P = [[Punkt außen, Blick zur Fläche, Richtung, Länge, Dicke, Gelenk?], …]
const maehne = (F, S, P, o) => zottel(F, P.map(([a, r, d, l, w, g]) => { const t = treffer(S, a, r, w * 0.5); return [t.p, d, l, w, g]; }), o);
// Zähne entlang eines Mauls: n Stück von −b bis b auf der Fläche S, Höhe y + k·x², Länge l (nach unten +, nach oben −)
function zaehne(F, S, o) {
  const T = F.stueck({ art: 'knochen', k: 0.003, farbe: o.farbe || ZAHN, ao: 0.4, grat: 0, wichtig: o.wichtig || 0.75, gelenk: o.gelenk }), n = o.n;
  for (let i = 0; i < n; i++) { const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, x = o.b * t, q = treffer(S, [x, o.y + (o.k || 0) * x * x, 3], [0, 0, -1], o.tief === undefined ? 0.012 : o.tief).p, l = o.l * (i % 2 ? 1 : 0.7); T.dazu(K.kap(q, [q[0] * 1.02, q[1] - l, q[2] + (o.vor || 0.01)], o.r || 0.014, 0.002)); }
  return T;
}
// Zahnreihe seitlich an Schnauzen: von a nach b, n Stück je Seite, Länge l nach unten
function reihe(F, a, b, n, l, r, o = {}) { const T = F.stueck({ art: 'knochen', k: 0.003, farbe: ZAHN, ao: 0.4, grat: 0, wichtig: 0.75, ...o }); for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0, p = a.map((v, k) => mitte(v, b[k], t)), q = l * (o.fang === i ? 1.8 : i % 2 ? 0.75 : 1); T.paar(K.kap(p, [p[0] * 1.02, p[1] - q, p[2]], r * (o.fang === i ? 1.4 : 1), 0.002)); } return T; }
// Rumpf und vier Beine. m: zv/zh vordere und hintere Hüfte, y Höhe der Beingelenke, x/xh halber Abstand, yb/yh Mitte von Brust
// und Becken, brust/bauch/becken Halbmesser, bein [oben, unten], fuss huf | tatze, r Fußgröße
function vierbeiner(F, m, o) {
  const S = F.stueck({ art: o.art || 'fell', k: m.k || 0.16, farbe: o.fell, malen: o.malen, wichtig: 1.1 }), xh = m.xh || m.x, [r0, r1] = m.bein, y = m.y, vb = beine(m.x, y, m.zv), hb = beine(xh, y, m.zh, 0.5), bf = o.beinfarbe !== undefined ? { farbe: o.beinfarbe } : {};
  S.dazu(K.ei([0, m.yb, m.zv - 0.04], m.brust)).dazu(K.ei([0, (m.yb + m.yh) / 2 - (m.tief || 0), (m.zv + m.zh) / 2], m.bauch)).dazu(K.ei([0, m.yh, m.zh + 0.03], m.becken));
  S.paar(K.ei([m.x * 1.02, y + 0.03, m.zv], [r0 * 1.15, r0 * 1.9, r0 * 1.6]), { k: 0.1 }).paar(K.ei([xh * 1.02, y + 0.02, m.zh + 0.02], [r0 * 1.2, r0 * 2.1, r0 * 2]), { k: 0.1 });
  S.paar(K.kap([m.x, y, m.zv], [m.x + 0.015, y * 0.5, m.zv - 0.02], r0, r0 * 0.7), { gelenk: vb, k: 0.08, ...bf }).paar(K.kap([m.x + 0.015, y * 0.5, m.zv - 0.02], [m.x + 0.02, 0.1, m.zv + 0.015], r0 * 0.68, r1), { gelenk: vb, k: 0.05, ...bf });
  S.paar(K.kette([[xh, y, m.zh], [xh + 0.02, y * 0.56, m.zh + r0 * 0.9], [xh + 0.02, y * 0.34, m.zh - r0 * 0.9], [xh + 0.02, 0.09, m.zh - r0 * 0.35]], [r0 * 1.15, r0 * 0.88, r1 * 1.1, r1], { n: 3 }), { gelenk: hb, k: 0.07, ...bf });
  const r = m.r, fz = [[m.x + 0.02, m.zv + 0.03, vb], [xh + 0.02, m.zh - r0 * 0.25, hb]];
  if (m.fuss === 'huf') { const H = F.stueck({ art: o.hufart || 'knochen', k: 0.012, farbe: o.huf || 0x241c18, wichtig: 0.8, malen: o.hufmalen }); for (const [x, z, g] of fz) H.paar(K.dreh([x, 0.0, z], [[0, 0], [r * 1.12, 0], [r * 0.94, r * 1.25], [0, r * 1.35]], 0.012, { s: [1, 1.12] }), { gelenk: g }); } else {
    const Z = F.stueck({ art: 'knochen', k: 0.006, farbe: o.kralle || KRALLE, wichtig: 0.8, grat: 0 });
    for (const [x, z, g] of fz) { S.paar(K.ei([x, r * 0.62, z + r * 0.35], [r * 0.95, r * 0.66, r * 1.25]), { gelenk: g, k: 0.04, ...bf }); for (const a of [-0.5, 0, 0.5]) { const q = (t, h) => [x + Math.sin(a) * t * r, h * r, z + r * 0.35 + Math.cos(a) * t * r]; S.paar(K.ei(q(0.95, 0.45), [r * 0.36, r * 0.42, r * 0.5]), { gelenk: g, k: 0.02, ...bf }); Z.paar(K.kap(q(1.3, 0.42), q(1.95, 0.08), r * 0.17, 0.003), { gelenk: g }); } }
  }
  return S;
}

// ================================ Grüne Hügel ================================
// Schleim: giftgrünes Gelee mit Knochenresten und einem Maul voller Reißzähne
function schleim(F, o) {
  const m = o.mass || 1, kopf = gel('gelee', [0, 0, 0]), v = (p) => p.map((q) => q * m), S = F.stueck({ art: 'gelee', k: 0.22 * m, gelenk: kopf, farbe: o.farbe, malen: beide(([x, y, z], n, c) => mische(mische(c, lin(o.dunkel), 0.85 * (1 - stufe(0.02 * m, 0.4 * m, y))), lin(o.hell), 0.6 * stufe(0.66 * m, 1.0 * m, y)), flecken(o.dunkel, 0.45, 0.5, 1.2 / m)) });
  S.dazu(K.ei(v([0, 0.46, -0.02]), v([0.62, 0.48, 0.58]))).dazu(K.ei(v([0, 0.12, 0]), v([0.76, 0.14, 0.74]))).paar(K.kap(v([0.06, 0.8, 0.36]), v([0.36, 0.87, 0.26]), 0.09 * m, 0.06 * m), { k: 0.1 * m });
  const z = zufall(o.seed || 4); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + z() * 0.4, r = 0.68 + z() * 0.14; S.dazu(K.ei(v([Math.sin(a) * r, 0.06, Math.cos(a) * r]), v([0.13 + z() * 0.08, 0.075, 0.13 + z() * 0.08])), { k: 0.1 * m }); }
  for (const [a, h, l] of o.dornen || []) { const d = [Math.sin(a) * 0.5, 0.8, Math.cos(a) * 0.5]; S.dazu(K.kap(v([Math.sin(a) * 0.32, h, Math.cos(a) * 0.32 - 0.04]), v([Math.sin(a) * 0.32 + d[0] * l, h + d[1] * l, Math.cos(a) * 0.32 - 0.04 + d[2] * l]), 0.1 * m, 0.012 * m), { k: 0.12 * m }); }
  // Maul: breit, Mundwinkel hoch, innen fast schwarz
  S.weg(K.ei(v([0, 0.37, 0.62]), v([0.35, 0.115, 0.26]), { bieg: [0.75 / m, 0] }), 0.03 * m, o.maul, 0.01 * m);
  zaehne(F, S, { gelenk: kopf, y: 0.475 * m, k: 0.75 / m, b: 0.27 * m, n: 7, l: 0.115 * m, r: 0.032 * m, tief: 0.03 * m, vor: 0.01 }); zaehne(F, S, { gelenk: kopf, y: 0.262 * m, k: 0.75 / m, b: 0.23 * m, n: 6, l: -0.105 * m, r: 0.031 * m, tief: 0.03 * m, vor: 0.015 });
  F.augenPaar(v([0.2, 0.7, 0.485]), v([0.115, 0.085, 0.08]), { blick: [0.32, 0.2, 1], lid: o.dunkel, sorte: o.sorte || auge(3, 2, 6), kipp: 0.16, gelenk: kopf });
  return S;
}
const knochenrest = (F, L, gelenk) => { const S = F.stueck({ art: 'knochen', k: 0.03, farbe: 0xcbbb90, wichtig: 0.9, gelenk }); for (const [a, b, r] of L) { const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d), q = [d[1], -d[0], 0].map((v) => (v / (Math.hypot(d[0], d[1]) || 1)) * r * 0.9); S.dazu(K.kap(a, b, r * 0.72)); for (const p of [a, b]) for (const s of [1, -1]) S.dazu(K.ei([p[0] + q[0] * s, p[1] + q[1] * s, p[2]], [r, r, r])); } return S; };

export const HUEGEL = {
  slime() { const F = new Figur('slime', { glut: 0xffd23a }); schleim(F, { farbe: 0x9aa81c, dunkel: 0x3c4a10, hell: 0xe4e860, maul: 0x1a1a08, dornen: [[2.4, 0.78, 0.22], [-2.5, 0.8, 0.2], [3.1, 0.72, 0.26]], seed: 4 }); knochenrest(F, [[[-0.36, 0.72, -0.28], [-0.62, 0.98, -0.42], 0.05]], gel('gelee', [0, 0, 0])); return F; },
  bigSlime() {
    const F = new Figur('bigSlime', { mass: 1.6, glut: 0xffd23a }), kopf = gel('gelee', [0, 0, 0]); schleim(F, { mass: 1.65, farbe: 0x86921c, dunkel: 0x2c360e, hell: 0xd2d648, maul: 0x16160a, dornen: [[2.2, 0.8, 0.26], [-2.2, 0.82, 0.24], [2.9, 0.76, 0.3], [-3.0, 0.7, 0.26], [1.5, 0.74, 0.18], [-1.5, 0.76, 0.16]], seed: 9 });
    knochenrest(F, [[[0.7, 1.05, -0.5], [1.05, 1.5, -0.72], 0.075], [[-0.86, 0.6, 0.2], [-1.24, 0.86, 0.3], 0.065]], kopf);
    // verschluckt: Schädel und ein Schwert, das im Rücken steckt
    const X = F.stueck({ art: 'knochen', k: 0.05, farbe: 0xd8c9a4, gelenk: kopf, wichtig: 1 }); X.dazu(K.ei([-0.42, 1.42, -0.1], [0.2, 0.19, 0.2])).dazu(K.ei([-0.45, 1.27, 0.02], [0.12, 0.09, 0.12])).weg(K.ei([-0.36, 1.43, 0.09], [0.055, 0.06, 0.08]), 0.02, 0x1d1418).weg(K.ei([-0.52, 1.43, 0.08], [0.055, 0.06, 0.08]), 0.02, 0x1d1418);
    F.stueck({ art: 'stahl', k: 0.01, farbe: 0x84888e, gelenk: kopf, wichtig: 0.9, malen: rostig(0.8) }).dazu(K.kasten([0.3, 1.72, -0.35], [0.06, 0.34, 0.016], 0.01, { rot: [-0.35, 0.5, -0.3] })); F.stueck({ art: 'gold', k: 0.01, farbe: 0x8a7440, gelenk: kopf, wichtig: 0.9 }).dazu(K.kasten([0.4, 2.02, -0.47], [0.17, 0.03, 0.03], 0.014, { rot: [-0.35, 0.5, -0.3] })).dazu(K.kap([0.4, 2.02, -0.47], [0.45, 2.2, -0.54], 0.032)).dazu(K.ei([0.46, 2.23, -0.55], [0.055, 0.055, 0.055]));
    return F;
  },
  // Hornisse: gepanzerter Leib, Giftstachel, Beißzangen, Facettenaugen
  hornet() {
    const F = new Figur('hornet', { schwebt: true, glut: 0xff5a1e }), gelb = 0xc88a1c, schwarz = 0x1c1512, hinten = gel('head', [0, 0.62, -0.1], 0.5), kopf = gel('head', [0, 0.72, 0.3]);
    const bein = F.stueck({ art: 'panzer', k: 0.012, farbe: 0x3a2214, wichtig: 0.7 }); for (const [z, z2, y] of [[0.14, 0.34, 0.2], [0.02, 0.06, 0.14], [-0.08, -0.22, 0.16]]) bein.paar(K.kette([[0.1, 0.56, z], [0.27, 0.6, (z + z2) / 2], [0.32, 0.4, z2], [0.29, y, z2 + 0.03]], [0.034, 0.032, 0.022, 0.006], { n: 2 }), { gelenk: (s) => gel('ear', [0.1 * s, 0.56, z], Math.abs(z)) });
    F.stueck({ art: 'fell', k: 0.08, farbe: 0x4a2c16, malen: wie(0x8a5a26, 0.2, 1) }).dazu(K.ei([0, 0.72, 0.05], [0.2, 0.2, 0.25])).dazu(K.ei([0, 0.78, 0.0], [0.17, 0.17, 0.2]));
    const leib = K.kette([[0, 0.7, -0.16], [0, 0.66, -0.28], [0, 0.56, -0.55], [0, 0.36, -0.82], [0, 0.16, -0.92]], [0.075, 0.13, 0.235, 0.15, 0.04], { n: 6 }), H = F.stueck({ art: 'panzer', k: 0.05, farbe: gelb, gelenk: hinten, wichtig: 1.2, malen: beide(unten(0x6a3c10, 0.55, 0.3, 0.6), kante(schwarz, 0, (x, y, z) => { const t = leib.t(x, y, z); return Math.max(t > 0.86 || t < 0.2 ? -0.05 : Math.abs(alle(t - 0.3, 0.155)) - 0.042 + 0.012 * Math.abs(Math.sin(Math.atan2(x, 0.6 - y) * 2.5)), -1); })) });
    H.dazu(leib);
    F.stueck({ art: 'stahl', k: 0.01, farbe: 0x2a1d18, gelenk: hinten, wichtig: 1 }).dazu(K.kette([[0, 0.17, -0.91], [0, 0.05, -0.9], [0, -0.08, -0.82]], [0.04, 0.026, 0.003]));
    const C = F.stueck({ art: 'panzer', k: 0.05, farbe: gelb, gelenk: kopf, wichtig: 1.2, malen: ([x, y, z], n, c) => mische(c, lin(schwarz), stufe(0.8, 0.88, y)) }); C.dazu(K.ei([0, 0.72, 0.42], [0.19, 0.17, 0.15])).dazu(K.kap([0, 0.64, 0.52], [0, 0.58, 0.55], 0.09, 0.07)).paar(K.kap([0.03, 0.83, 0.52], [0.16, 0.86, 0.44], 0.035, 0.025));
    F.stueck({ art: 'knochen', k: 0.02, farbe: 0x3a1c10, gelenk: kopf, wichtig: 1.1 }).paar(K.kette([[0.07, 0.58, 0.56], [0.15, 0.52, 0.68], [0.1, 0.5, 0.8], [0.02, 0.5, 0.83]], [0.045, 0.042, 0.028, 0.005])); F.stueck({ art: 'panzer', k: 0.01, farbe: schwarz, gelenk: kopf, wichtig: 0.7 }).paar(K.kette([[0.05, 0.86, 0.5], [0.12, 1.02, 0.62], [0.22, 1.02, 0.78]], [0.02, 0.018, 0.012]));
    F.augenPaar([0.13, 0.745, 0.475], [0.105, 0.075, 0.075], { blick: [0.75, 0.1, 1], lid: schwarz, sorte: auge(2, 3, 6), kipp: 0.45, gelenk: kopf });
    // vier Flügel: durchscheinend, dunkle Adern
    const W = F.stueck({ art: 'geist', k: 0.005, farbe: 0xc9b98a, wichtig: 1, grat: 0, ao: 0.3, malen: ([x, y, z], n, c) => mische(c, lin(0x4a3218), 0.75 * stufe(0.35, 0.5, Math.abs((((Math.atan2(z - 0.02, Math.abs(x) - 0.05) * 3.2) % 1) + 1) % 1 - 0.5))) });
    W.paar(K.blatt([0.1, 0.9, 0.08], [0.86, 0.16, 0.02], { dir: [1, 0.35, -0.35], roll: 0.15, form: [0.3, 0.72, 1, 1, 0.8, 0.3] }), { gelenk: (s) => gel('wing', [0.08 * s, 0.88, 0.08]) }).paar(K.blatt([0.1, 0.88, -0.04], [0.6, 0.13, 0.02], { dir: [1, 0.2, -0.75], roll: 0.15, form: [0.3, 0.72, 1, 1, 0.75, 0.3] }), { gelenk: (s) => gel('wing', [0.08 * s, 0.87, -0.04], 0.12) });
    return F;
  },
  // Schnappmaul: fleischfressende Pflanze auf Wurzelbeinen, spuckt Gift. Augen braucht sie nicht
  spitter() {
    const F = new Figur('spitter', { mass: 1.1, glut: 0xffd23a }), gruen = 0x46602a, dunkel = 0x1b2812, rot = 0x9a1c30, kopf = gel('head', [0, 0.62, -0.05]), oben = gel('lid', [0, 1.2, -0.16]);
    const S = F.stueck({ art: 'blatt', k: 0.09, farbe: gruen, malen: beide(unten(dunkel, 0.5, 0.05, 0.7), flecken(0x5a2430, 0.35, 0.6, 1.2)) }); S.dazu(K.ei([0, 0.24, 0], [0.26, 0.22, 0.26])).dazu(K.kette([[0, 0.3, 0], [0.03, 0.6, -0.14], [0, 0.86, -0.18], [0, 1.02, -0.06]], [0.17, 0.115, 0.11, 0.14]), { gelenk: kopf });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5, s = Math.sin(a), c = Math.cos(a), sx = s > 0 ? 1 : -1; S.dazu(K.kette([[s * 0.14, 0.26, c * 0.14], [s * 0.36, 0.34, c * 0.36], [s * 0.56, 0.12, c * 0.56], [s * 0.74, 0.02, c * 0.72]], [0.09, 0.075, 0.05, 0.01]), { gelenk: gel('spider', [sx * 0.05 + s * 0.08, 0.26, c * 0.1], (i % 2) * 0.5), k: 0.05, farbe: 0x4a3a22 }); }
    // zwei Klappen: außen dunkelgrün mit roten Adern, innen rohes Fleisch, tief im Schlund glüht das Gift
    const ader = (y0) => kante(0x7a1c2a, 0.012, (x, y, z) => { const a = Math.atan2(x, z + 0.12), r = Math.hypot(x, z + 0.12); return Math.abs(alle(a, 0.42)) * r * (r > 0.28 ? 1 : 9); });
    const klappe = (o_, y0, kipp) => { const T = F.stueck({ art: 'blatt', k: 0.03, farbe: gruen, gelenk: o_ ? oben : kopf, wichtig: 1.3, malen: beide(flecken(dunkel, 0.3, 0.6), ader(y0)) }); T.dazu(K.ei([0, y0, 0.27], [0.45, 0.2, 0.52], { rot: [kipp, 0, 0] })).weg(K.ei([0, y0 + (o_ ? -0.11 : 0.11), 0.31], [0.4, 0.17, 0.475], { rot: [kipp, 0, 0] }), 0.03, rot, 0.01); return T; };
    klappe(true, 1.4, -0.5); klappe(false, 1.09, 0.2);
    F.stueck({ art: 'glut', k: 0.03, farbe: 0xe0d02a, ao: 0, gelenk: kopf, wichtig: 0.9, malen: ([x, y, z], n, c) => mische(c, lin(0x7a8a10), stufe(0.1, -0.02, z)) }).dazu(K.ei([0, 1.17, 0.02], [0.17, 0.12, 0.13])); F.stueck({ art: 'haut', k: 0.03, farbe: 0xb8405a, gelenk: kopf, wichtig: 0.9 }).dazu(K.kette([[0, 1.12, 0.12], [0.02, 1.13, 0.4], [-0.03, 1.06, 0.72], [-0.12, 0.9, 0.84]], [0.085, 0.085, 0.06, 0.014]));
    const D = F.stueck({ art: 'knochen', k: 0.004, farbe: 0xd8cfa0, wichtig: 0.9, grat: 0 }), n = 13; for (let i = 0; i < n; i++) { const a = ((i / (n - 1)) * 2 - 1) * 1.95, s = Math.sin(a), c = Math.cos(a), l = 0.17 + 0.09 * (i % 2); D.dazu(K.kap([s * 0.43, 1.37 + c * 0.22, 0.24 + c * 0.44], [s * 0.47, 1.37 + c * 0.22 - l, 0.27 + c * 0.52], 0.03, 0.002), { gelenk: oben }); if (i < n - 1) { const b = a + 0.16, u = Math.sin(b), v = Math.cos(b); D.dazu(K.kap([u * 0.42, 1.1 - v * 0.085, 0.26 + v * 0.47], [u * 0.47, 1.1 - v * 0.085 + l * 0.95, 0.29 + v * 0.54], 0.029, 0.002), { gelenk: kopf }); } }
    // Dornenkamm, Halskrause aus gezackten Blättern
    const N = F.stueck({ art: 'knochen', k: 0.004, farbe: 0x5a3a24, wichtig: 0.8, gelenk: oben }); for (const [z, h] of [[-0.12, 0.17], [0.03, 0.22], [0.18, 0.2], [0.33, 0.16]]) N.dazu(K.kap([0, 1.5 + z * 0.42, z], [0, 1.52 + z * 0.42 + h, z - 0.1], 0.045, 0.003));
    const B = F.stueck({ art: 'blatt', k: 0.01, farbe: 0x55702c, wichtig: 1, malen: ([x, y, z], n, c) => mische(c, lin(0x8a3a2a), 0.75 * stufe(0.38, 0.75, Math.hypot(x, z))) }); for (const [a, l, y, e] of [[1.1, 0.66, 0.4, 0.45], [-1.2, 0.62, 0.42, 0.5], [2.5, 0.6, 0.44, 0.5], [-2.4, 0.64, 0.38, 0.4], [3.14, 0.42, 0.9, 0.7], [1.7, 0.38, 0.94, 0.6], [-1.7, 0.38, 0.94, 0.6]]) B.dazu(K.blatt([Math.sin(a) * 0.1, y, Math.cos(a) * 0.1 - (y > 0.8 ? 0.16 : 0)], [l, 0.14, 0.02], { dir: [Math.sin(a), e, Math.cos(a)], woelb: [0.8, -0.9], form: [0.35, 0.85, 1, 0.85, 0.5, 0.04] }), { gelenk: y > 0.8 ? kopf : gel('ear', [Math.sin(a) * 0.12, y, Math.cos(a) * 0.12], 0.2) });
    return F;
  },
  // Kampfstier: Eisenkappen auf den Hörnern, Nasenring, Stachelgeschirr
  bull() {
    const F = new Figur('bull', { mass: 1.3, glut: 0xff4a1e }), fell = 0x3f2b22, dunkel = 0x1a1210, kopf = gel('head', [0, 1.05, 0.5]);
    const S = vierbeiner(F, { zv: 0.42, zh: -0.62, y: 0.74, x: 0.25, xh: 0.22, yb: 1.08, yh: 0.96, brust: [0.42, 0.47, 0.46], bauch: [0.36, 0.34, 0.5], becken: [0.32, 0.34, 0.34], bein: [0.155, 0.082], fuss: 'huf', r: 0.1 }, { fell, malen: beide(unten(dunkel, 0.7, 0.2, 0.7), wie(0x6e4a34, 0.3, 1, 0.5), flecken(0x2a1b16, 0.35, 0.5, 0.8)) });
    S.dazu(K.ei([0, 1.36, 0.28], [0.32, 0.25, 0.4])).dazu(K.kap([0, 1.16, 0.6], [0, 1.08, 0.86], 0.33, 0.24), { gelenk: kopf }).dazu(K.ei([0, 1.09, 0.98], [0.23, 0.22, 0.22]), { gelenk: kopf, k: 0.1 }).dazu(K.kap([0, 0.98, 1.08], [0, 0.84, 1.28], 0.165, 0.135), { gelenk: kopf, k: 0.08 }).paar(K.kap([0.06, 1.2, 1.12], [0.2, 1.21, 1.02], 0.055, 0.045), { gelenk: kopf, k: 0.05 });
    const N = F.stueck({ art: 'haut', k: 0.03, farbe: 0x2a1c1a, gelenk: kopf, wichtig: 1 }).dazu(K.ei([0, 0.85, 1.33], [0.135, 0.1, 0.085])).wegPaar(K.ei([0.06, 0.875, 1.41], [0.03, 0.026, 0.04]), 0.015, 0x080404); F.stueck({ art: 'eisen', k: 0.004, farbe: 0x8a8886, gelenk: kopf, wichtig: 0.9, grat: 0 }).dazu(K.ring([0, 0.8, 1.41], 0.072, 0.016, { rot: [Math.PI / 2 - 0.25, 0, 0] }));
    F.stueck({ art: 'knochen', k: 0.02, farbe: 0xa8977a, gelenk: kopf, wichtig: 1.2, malen: ([x, y, z], n, c) => mische(c, lin(0x3a2c22), 0.8 * stufe(0.38, 0.2, Math.abs(x))) }).paar(K.kette([[0.14, 1.27, 0.95], [0.36, 1.29, 0.96], [0.56, 1.33, 1.05], [0.62, 1.48, 1.18]], [0.088, 0.084, 0.066, 0.045])); F.stueck({ art: 'eisen', k: 0.01, farbe: EISEN, gelenk: kopf, wichtig: 1.2, malen: rostig(0.7) }).paar(K.kette([[0.565, 1.35, 1.07], [0.62, 1.48, 1.18], [0.6, 1.68, 1.28]], [0.075, 0.056, 0.004]));
    F.stueck({ art: 'fell', k: 0.03, farbe: fell, gelenk: kopf, wichtig: 0.8 }).paar(K.blatt([0.19, 1.16, 0.9], [0.27, 0.085, 0.035], { dir: [1, -0.12, -0.2], roll: 0.4, form: [0.6, 1, 0.9, 0.7, 0.4, 0.06] }), { gelenk: ohren(0.19, 1.16, 0.9) });
    F.augenPaar([0.145, 1.13, 1.135], [0.058, 0.042, 0.04], { blick: [0.62, 0.08, 1], lid: dunkel, sorte: auge(2, 3, 5), kipp: 0.3, gelenk: kopf });
    // Mähne auf Stirn und Buckel
    const z = zufall(7), L = []; for (let i = 0; i < 40; i++) { const u = i / 40, x = (z() - 0.5) * 0.46; L.push([[x, 3, mitte(0.98, -0.2, u)], [0, -1, 0], [x * 1.6, 0.5 - u * 0.35, -0.85 + (u < 0.2 ? 1.1 : 0)], 0.15 + z() * 0.1, 0.055, u < 0.4 ? kopf : null]); } maehne(F, S, L, { farbe: 0x17100e, malen: wie(0x4a3226, 0.2, 0.95) });
    // Geschirr: Riemen mit Eisendornen über den Schultern
    const R = F.stueck({ art: 'leder', k: 0.01, farbe: LEDER2, wichtig: 1 }).dazu(K.ring([0, 1.1, 0.12], 0.47, 0.035, { s: [0.97, 1.05], h: 1.9, rot: [Math.PI / 2 - 0.1, 0, 0] })); const E = F.stueck({ art: 'eisen', k: 0.01, farbe: 0x8a8886, wichtig: 1 }); for (const a of [-1.1, -0.55, 0, 0.55, 1.1]) { const s = Math.sin(a), c = Math.cos(a); E.dazu(K.kap([s * 0.47, 1.1 + c * 0.48, 0.17], [s * 0.66, 1.1 + c * 0.7, 0.14], 0.055, 0.004)); }
    F.stueck({ art: 'fell', k: 0.02, farbe: fell, wichtig: 0.8, gelenk: gel('tail', [0, 1.12, -0.92]) }).dazu(K.kette([[0, 1.12, -0.92], [0, 0.98, -1.06], [0.03, 0.72, -1.1]], [0.045, 0.034, 0.028])).dazu(K.ei([0.03, 0.6, -1.1], [0.06, 0.13, 0.06]), { farbe: 0x1a1210 });
    return F;
  },
};

// ================================ Herbstwald ================================
// Zerfurchte Rinde: Rillen längs der Achse y
const rinde = (dunkel, b = 0.05, m = 1) => ([x, y, z], n, c) => mische(c, lin(dunkel), 0.7 * stufe(0.35, 0.8, Math.sin((Math.atan2(x, z) * 7 + Math.sin(y * 9 * m) * 1.3)) * 0.5 + 0.5));
export const HERBST = {
  // Wurzling: krummer Holzkobold aus Wurzeln, Astloch als Maul
  rootling() {
    const F = new Figur('rootling', { glut: 0xff9a1e }), holz = 0x5e4028, dunkel = 0x24160e, hell = 0x9a7448, kopf = gel('head', [0, 0.5, 0]), m = beide(rinde(dunkel), wie(hell, 0.4, 1, 0.35));
    const S = F.stueck({ art: 'rinde', k: 0.09, farbe: holz, malen: m }); S.dazu(K.ei([0, 0.42, 0], [0.22, 0.24, 0.2])).dazu(K.kap([0, 0.5, 0], [0.02, 0.84, 0.0], 0.23, 0.2), { gelenk: kopf }).dazu(K.kap([0.02, 0.84, 0], [0.05, 0.98, -0.02], 0.2, 0.15), { gelenk: kopf });
    // Äste als Geweih, einer abgebrochen
    for (const L of [[[0.12, 0.96, 0], [0.24, 1.16, -0.02], [0.4, 1.26, 0.03]], [[0.22, 1.12, -0.02], [0.2, 1.3, -0.08], [0.26, 1.42, -0.1]], [[-0.1, 0.96, 0], [-0.2, 1.14, -0.03], [-0.36, 1.2, -0.08], [-0.42, 1.36, -0.06]], [[-0.2, 1.12, -0.03], [-0.15, 1.28, 0.03]]]) S.dazu(K.kette(L, L.map((_, i) => 0.06 - i * 0.017)), { gelenk: kopf, k: 0.03 });
    S.paar(K.kette([[0.13, 0.3, 0.02], [0.17, 0.16, 0.05], [0.16, 0.03, 0.09]], [0.085, 0.06, 0.055]), { gelenk: beine(0.13, 0.32, 0.02), k: 0.05 }); for (const a of [-0.6, 0, 0.6]) S.paar(K.kap([0.16, 0.04, 0.09], [0.16 + Math.sin(a) * 0.17, 0.015, 0.09 + Math.cos(a) * 0.17], 0.045, 0.01), { gelenk: beine(0.13, 0.32, 0.02), k: 0.03 });
    // lange Arme mit Zweigfingern, zum Greifen vorgestreckt
    const am = (s) => gel('arm', [0.2 * s, 0.62, 0.02], s < 0 ? 0.5 : 0); S.paar(K.kette([[0.18, 0.62, 0.02], [0.4, 0.56, 0.12], [0.42, 0.4, 0.34]], [0.075, 0.06, 0.05]), { gelenk: am, k: 0.05 }); for (const [dx, dy] of [[-0.09, 0.05], [0.0, 0.1], [0.09, 0.04], [0.02, -0.06]]) S.paar(K.kette([[0.42, 0.4, 0.34], [0.42 + dx, 0.42 + dy, 0.44], [0.42 + dx * 1.1, 0.36 + dy, 0.55]], [0.034, 0.026, 0.004], { n: 2 }), { gelenk: am, k: 0.02 });
    S.wegPaar(K.ei([0.095, 0.83, 0.21], [0.075, 0.05, 0.09], { rot: [0, 0, 0.35] }), 0.02, 0x140a06).weg(K.ei([0.01, 0.62, 0.23], [0.14, 0.075, 0.11], { bieg: [-2.4, 0] }), 0.02, 0x140a06); F.augenPaar([0.095, 0.828, 0.135], [0.05, 0.04, 0.045], { blick: [0.2, 0, 1], lid: 0x140a06, sorte: auge(2, 2, 6), kipp: 0.3, gelenk: kopf });
    zaehne(F, S, { gelenk: kopf, y: 0.695, k: -2.4, b: 0.11, n: 5, l: 0.075, r: 0.022, farbe: 0xb09468 }); zaehne(F, S, { gelenk: kopf, y: 0.545, k: -2.4, b: 0.1, n: 4, l: -0.07, r: 0.022, farbe: 0xb09468 });
    const B = F.stueck({ art: 'blatt', k: 0.004, farbe: 0xb4501c, wichtig: 0.9, grat: 0.4 }); [[0.4, 1.26, 0.03, 1, 0.3], [0.26, 1.42, -0.1, 0.2, 1], [-0.42, 1.36, -0.06, -0.5, 1], [-0.36, 1.2, -0.08, -1, -0.1], [0.3, 1.2, 0, 0.6, -0.5]].forEach(([x, y, z, a, b], i) => B.dazu(K.blatt([x, y, z], [0.17, 0.062, 0.012], { dir: [a, b, 0.4 - (i % 3) * 0.4], woelb: [2, 0.8], form: [0.3, 0.9, 1, 0.8, 0.45, 0.05] }), { gelenk: gel('ear', [x * 0.8, y - 0.05, z], i * 0.17), farbe: i % 2 ? 0x8a2a18 : 0xc4701e }));
    F.stueck({ art: 'moos', k: 0.03, farbe: 0x6a6a24, wichtig: 0.8 }).dazu(K.ei([0.13, 0.66, -0.12], [0.12, 0.05, 0.09])).dazu(K.ei([-0.1, 0.52, -0.16], [0.09, 0.05, 0.07])); return F;
  },
  // Wolf: mager, Fell gesträubt, gefletschte Zähne
  wolf() { const F = new Figur('wolf', { glut: 0xffa01e }); wolf(F, { fell: 0x6b442e, dunkel: 0x1e1614, bauch: 0x9c7a58, maehne: 0x2a1c18, spitze: 0x7a5038 }); return F; },
  // Aaskrähe: zerrupft, blutiger Schnabel, Krallen voraus
  raven() {
    const F = new Figur('raven', { schwebt: true, glut: 0xff5a1e }), sw = 0x1d1a22, blau = 0x3c4258, kopf = gel('head', [0, 0.62, 0.22]);
    const S = F.stueck({ art: 'haar', k: 0.09, farbe: sw, malen: beide(wie(blau, 0.2, 1, 0.8), flecken(0x0c0a10, 0.3, 0.6)) }); S.dazu(K.ei([0, 0.52, -0.02], [0.18, 0.17, 0.3], { rot: [-0.3, 0, 0] })).dazu(K.kap([0, 0.6, 0.18], [0, 0.72, 0.34], 0.13, 0.1), { gelenk: kopf }).dazu(K.ei([0, 0.76, 0.4], [0.115, 0.105, 0.13]), { gelenk: kopf });
    F.stueck({ art: 'knochen', k: 0.02, farbe: 0x3a3430, gelenk: kopf, wichtig: 1.2, malen: ([x, y, z], n, c) => mische(c, lin(0x8a1a14), 0.85 * stufe(0.68, 0.76, z)) }).dazu(K.kette([[0, 0.775, 0.48], [0, 0.765, 0.64], [0, 0.7, 0.8], [0, 0.63, 0.81]], [0.062, 0.05, 0.028, 0.003])); F.stueck({ art: 'knochen', k: 0.02, farbe: 0x2c2624, gelenk: gel('lid', [0, 0.7, 0.46]), wichtig: 1 }).dazu(K.kette([[0, 0.7, 0.46], [0, 0.63, 0.6], [0, 0.6, 0.72]], [0.045, 0.036, 0.004]));
    F.augenPaar([0.082, 0.795, 0.465], [0.042, 0.036, 0.032], { blick: [0.85, 0.1, 1], lid: 0x0c0a10, sorte: auge(2, 3, 5), kipp: 0.3, gelenk: kopf });
    const Z = []; for (let i = 0; i < 9; i++) { const a = ((i % 3) - 1) * 0.5; Z.push([[Math.sin(a) * 0.09, 0.85 - (i > 5 ? 0.09 : i > 2 ? 0.03 : 0), 0.4 - (i / 9) * 0.26], [Math.sin(a) * 0.6, 0.55, -0.85], 0.12 + (i % 2) * 0.05, 0.03, kopf]); } zottel(F, Z, { farbe: sw, malen: wie(blau, 0, 1) });
    // Schwingen: Oberarm und einzelne Handschwingen, dazwischen Lücken
    const W = F.stueck({ art: 'blatt', k: 0.008, farbe: sw, wichtig: 1.1, grat: 0.6, malen: beide(wie(blau, 0.3, 1, 0.8), ([x, y, z], n, c) => c) }), wg = (s) => gel('wing', [0.12 * s, 0.6, 0.06]); W.paar(K.kette([[0.1, 0.6, 0.08], [0.42, 0.7, 0.14], [0.72, 0.66, 0.1]], [0.07, 0.055, 0.03]), { gelenk: wg, k: 0.04 });
    for (let i = 0; i < 9; i++) { const t = i / 8, x = mitte(0.14, 0.76, t), a = mitte(-0.05, 1.05, t * t), l = [0.38, 0.42, 0.44, 0.46, 0.5, 0.56, 0.6, 0.58, 0.48][i] * (i === 3 ? 0.7 : 1); W.paar(K.blatt([x, 0.6 + Math.sin(t * 3) * 0.07, 0.08], [l, 0.055, 0.013], { dir: [Math.sin(a), 0.0 + t * 0.08, -Math.cos(a)], woelb: [0, -0.35], form: [0.6, 0.9, 1, 0.95, 0.75, 0.15] }), { gelenk: wg }); }
    const T = F.stueck({ art: 'blatt', k: 0.008, farbe: sw, wichtig: 0.9, malen: wie(blau, 0.3, 1) }); for (const a of [-0.35, -0.12, 0.12, 0.35]) T.dazu(K.blatt([a * 0.12, 0.44, -0.24], [0.4 - Math.abs(a) * 0.2, 0.055, 0.013], { dir: [Math.sin(a), -0.12, -Math.cos(a)], form: [0.6, 0.9, 1, 0.95, 0.8, 0.2] }), { gelenk: gel('tail', [0, 0.46, -0.22]) });
    const B = F.stueck({ art: 'leder', k: 0.015, farbe: 0x3a2c24, wichtig: 0.8 }); B.paar(K.kap([0.075, 0.4, 0.0], [0.085, 0.26, 0.1], 0.035, 0.024)); for (const a of [-0.5, 0, 0.5]) B.paar(K.kette([[0.085, 0.26, 0.1], [0.085 + Math.sin(a) * 0.08, 0.24, 0.19], [0.085 + Math.sin(a) * 0.1, 0.16, 0.23]], [0.022, 0.02, 0.003], { n: 2 })); return F;
  },
  // Waldspinne: dürre Beine, Totenkopfzeichnung, triefende Kieferklauen, acht Augen
  spider() { const F = new Figur('spider', { mass: 1.1, glut: 0xff7a1e }); spinne(F, { leib: 0x3a2418, bein: 0x4c2e1c, spitze: 0x120c0a, zeichen: 0xc8641c, haar: 0x7a4c2c }); return F; },
};
// Wolf (Herbstwald und Frostgipfel)
function wolf(F, o) {
  const kopf = gel('head', [0, 0.82, 0.42]), maul = gel('lid', [0, 0.9, 0.74]), S = vierbeiner(F, { zv: 0.36, zh: -0.52, y: 0.62, x: 0.155, xh: 0.14, yb: 0.76, yh: 0.76, tief: -0.04, brust: [0.225, 0.29, 0.33], bauch: [0.165, 0.18, 0.42], becken: [0.185, 0.22, 0.26], bein: [0.095, 0.045], fuss: 'tatze', r: 0.075, k: 0.12 }, { fell: o.fell, malen: beide(([x, y, z], n, c) => mische(mische(c, lin(o.bauch), 0.65 * stufe(0.1, -0.8, n[1])), lin(o.dunkel), 0.8 * stufe(0.35, 0.95, n[1])), unten(o.dunkel, 0.3, 0.02, 0.7)) });
  S.dazu(K.kap([0, 0.82, 0.4], [0, 0.94, 0.66], 0.2, 0.15), { gelenk: kopf }).dazu(K.ei([0, 0.99, 0.78], [0.145, 0.13, 0.17]), { gelenk: kopf }).dazu(K.kap([0, 0.98, 0.88], [0, 0.93, 1.17], 0.088, 0.055), { gelenk: kopf, k: 0.06 }).paar(K.kap([0.035, 1.045, 0.93], [0.11, 1.07, 0.84], 0.035, 0.028), { gelenk: kopf, k: 0.03 });
  S.paar(K.blatt([0.085, 1.07, 0.72], [0.22, 0.066, 0.026], { dir: [0.45, 1, -0.35], roll: 0.5, woelb: [3, 0.4], form: [0.8, 1, 0.85, 0.6, 0.32, 0.05] }), { gelenk: ohren(0.085, 1.07, 0.72), k: 0.03 });
  // Lefzen hochgezogen: rohes Zahnfleisch, Reißzähne; Unterkiefer klappt auf
  F.stueck({ art: 'haut', k: 0.02, farbe: 0x6a1c1e, gelenk: kopf, wichtig: 0.8 }).dazu(K.kap([0, 0.925, 0.9], [0, 0.895, 1.13], 0.066, 0.04)); reihe(F, [0.066, 0.918, 0.93], [0.034, 0.893, 1.15], 5, 0.052, 0.013, { gelenk: kopf, fang: 4 });
  F.stueck({ art: 'fell', k: 0.03, farbe: o.fell, gelenk: maul, wichtig: 1, malen: unten(o.dunkel, 0.86, 0.78, 0.7) }).dazu(K.kap([0, 0.86, 0.76], [0, 0.79, 1.08], 0.075, 0.036)); F.stueck({ art: 'haut', k: 0.02, farbe: 0x9a3038, gelenk: maul, wichtig: 0.7 }).dazu(K.kap([0, 0.89, 0.8], [0, 0.825, 1.08], 0.045, 0.026)); reihe(F, [0.05, 0.868, 0.88], [0.028, 0.82, 1.09], 4, -0.045, 0.012, { gelenk: maul, fang: 3 });
  F.stueck({ art: 'panzer', k: 0.01, farbe: 0x120c0c, gelenk: kopf, wichtig: 0.8 }).dazu(K.ei([0, 0.955, 1.215], [0.036, 0.03, 0.03])); F.augenPaar([0.082, 1.022, 0.905], [0.036, 0.027, 0.028], { blick: [0.55, 0.12, 1], lid: o.dunkel, sorte: auge(2, 3, 5), kipp: 0.32, gelenk: kopf });
  const z = zufall(3), L = []; for (let i = 0; i < 46; i++) { const u = i / 45, a = (z() - 0.5) * 1.5 * (1 - u * 0.75), zz = mitte(0.68, -0.55, u); L.push([[Math.sin(a) * 2, 0.8 + Math.cos(a) * 2, zz], [-Math.sin(a), -Math.cos(a), 0], [Math.sin(a) * 0.55, 0.5 * Math.cos(a) + 0.12, -0.8], (0.2 - u * 0.09) * (0.75 + z() * 0.5), 0.045 - u * 0.012, u < 0.28 ? kopf : null]); } maehne(F, S, L, { farbe: o.maehne, malen: ([x, y, zz], n, c) => mische(c, lin(o.spitze), 0.8 * stufe(0.2, 0.9, n[1])) });
  F.stueck({ art: 'haar', k: 0.03, farbe: o.maehne, gelenk: gel('tail', [0, 0.84, -0.72]), wichtig: 1, malen: wie(o.spitze, 0, 1) }).dazu(K.kette([[0, 0.84, -0.72], [0, 0.78, -0.94], [0, 0.62, -1.12], [0, 0.42, -1.18]], [0.055, 0.085, 0.08, 0.01])).dazu(K.kap([0.03, 0.74, -1.0], [0.07, 0.56, -1.16], 0.05, 0.005)).dazu(K.kap([-0.03, 0.78, -0.95], [-0.07, 0.62, -1.12], 0.05, 0.005));
  if (o.narbe !== null) F.stueck({ art: 'haut', k: 0.004, farbe: 0x8a4038, gelenk: kopf, wichtig: 0.6, nah: true, ao: 0 }).dazu(K.kette([[0.05, 1.1, 0.88], [0.075, 1.05, 0.93], [0.07, 0.99, 0.97]].map((p) => treffer(S, [p[0], p[1], 2], [0, 0, -1], 0.002).p), [0.004, 0.009, 0.004])); return S;
}
// Spinne (Herbstwald und Frostgipfel). haar: gesträubte Borsten, stachel: Eisstacheln statt Borsten
function spinne(F, o) {
  const kopf = gel('head', [0, 0.42, 0.1]), hinten = gel('head', [0, 0.44, -0.12], 0.5), S = F.stueck({ art: 'panzer', k: 0.05, farbe: o.leib, malen: beide(wie(mischHex(o.bein, 0xffffff, 0.18), 0.4, 1, 0.5), flecken(o.spitze, 0.35, 0.6)) });
  S.dazu(K.ei([0, 0.42, 0.12], [0.2, 0.13, 0.22])).dazu(K.ei([0, 0.43, 0.34], [0.15, 0.115, 0.13]), { gelenk: kopf });
  const A = F.stueck({ art: o.leibart || 'panzer', k: 0.08, farbe: o.leib, gelenk: hinten, wichtig: 1.2, malen: beide(wie(o.bein, 0.3, 1, 0.5), kante(o.zeichen, 0, (x, y, z) => { const u = Math.abs(x), v = -(z + 0.58); return n3(u, v, y); })) }); A.dazu(K.ei([0, 0.56, -0.52], [0.33, 0.3, 0.42], { rot: [0.35, 0, 0] })).dazu(K.kap([0, 0.42, -0.9], [0, 0.34, -1.02], 0.07, 0.02), { k: 0.05 });
  const B = F.stueck({ art: 'panzer', k: 0.016, farbe: o.bein, wichtig: 1, malen: beide(([x, y, z], n, c) => mische(c, lin(o.spitze), 0.9 * stufe(0.26, 0.04, y)), ([x, y, z], n, c) => mische(c, lin(o.spitze), 0.7 * stufe(0.35, 0.5, Math.abs((((Math.hypot(x, z) * 5) % 1) + 1) % 1 - 0.5)))) }), N = F.stueck({ art: 'haar', k: 0.004, farbe: o.haar, wichtig: 0.6, nah: true });
  [[0.32, 0.95, 0], [0.12, 0.34, 0.5], [-0.05, -0.38, 0.05], [-0.18, -1.0, 0.55]].forEach(([z0, a, off], i) => { const g = (s) => gel('spider', [0.12 * s, 0.42, z0 * 0.6 + 0.05], (off + (s < 0 ? 0.5 : 0)) % 1), c = Math.cos(a), si = Math.sin(a), l = i === 1 || i === 2 ? 0.94 : 1.08, q = (r, y) => [0.1 + c * r * l, y, z0 * 0.6 + 0.05 + si * r * l]; B.paar(K.kette([q(0.02, 0.42), q(0.26, 0.74), q(0.44, 0.8), q(0.68, 0.4), q(0.88, 0.0)], [0.06, 0.055, 0.046, 0.032, 0.005], { n: 3 }), { gelenk: g }); for (const [r, y] of [[0.3, 0.77], [0.42, 0.81], [0.56, 0.62]]) N.paar(K.kap(q(r, y), [q(r, y)[0] + 0.02, y + 0.12, q(r, y)[2] - 0.03], 0.013, 0.002), { gelenk: g }); });
  // Kieferklauen, Taster, Augen: zwei große, sechs kleine
  F.stueck({ art: 'panzer', k: 0.03, farbe: o.spitze, gelenk: kopf, wichtig: 1.1 }).paar(K.kap([0.06, 0.38, 0.45], [0.075, 0.27, 0.52], 0.055, 0.042)); F.stueck({ art: 'knochen', k: 0.006, farbe: o.gift || 0xb8c83a, gelenk: kopf, wichtig: 1, malen: ([x, y, z], n, c) => mische(lin(0x2a1a14), c, stufe(0.22, 0.12, y)) }).paar(K.kette([[0.078, 0.27, 0.52], [0.08, 0.17, 0.57], [0.045, 0.08, 0.55]], [0.034, 0.024, 0.002]));
  F.augenPaar([0.05, 0.475, 0.452], [0.036, 0.034, 0.026], { blick: [0.3, 0.25, 1], lid: o.spitze, sorte: auge(2, 0, 7), gelenk: kopf }); F.augenPaar([0.105, 0.488, 0.415], [0.024, 0.023, 0.02], { blick: [0.8, 0.4, 1], lid: o.spitze, sorte: auge(2, 0, 7), gelenk: kopf }); F.augenPaar([0.034, 0.522, 0.42], [0.018, 0.018, 0.016], { blick: [0.3, 0.8, 1], lid: o.spitze, sorte: auge(2, 0, 7), gelenk: kopf });
  const z = zufall(8), L = []; for (let i = 0; i < (o.stachel ? 11 : 26); i++) { const a = (z() - 0.5) * 2.2, u = z(); L.push([[Math.sin(a) * 2, 0.55 + Math.cos(a) * 2, mitte(-0.2, -0.85, u)], [-Math.sin(a), -Math.cos(a), 0], [Math.sin(a) * 0.8, 0.75, -0.55], o.stachel ? 0.16 + z() * 0.16 : 0.09 + z() * 0.07, o.stachel ? 0.042 : 0.017, hinten]); } maehne(F, A, L, { art: o.stachel ? 'juwel' : 'haar', farbe: o.haar, k: 0.006, wichtig: 0.8 }); return S;
}
// Schädelzeichnung auf dem Hinterleib der Spinne: < 0 = innen
const n3 = (u, v, y) => { if (y < 0.56) return 1; const kopf = Math.hypot(u / 1.0, (v + 0.1) / 0.95) - 0.135, kiefer = Math.max(Math.abs(u) - 0.075, Math.abs(v - 0.06) - 0.07), augen = Math.hypot(u - 0.058, (v + 0.075) * 1.0) - 0.04, nase = Math.hypot(u, (v - 0.0) * 0.8) - 0.016; return Math.max(Math.min(kopf, kiefer), -augen, -nase); };
const mischHex = (a, b, t) => [16, 8, 0].reduce((s, k) => s | (Math.round(((a >> k) & 255) * (1 - t) + ((b >> k) & 255) * t) << k), 0);

export const TIERE = { ...HUEGEL, ...HERBST };
