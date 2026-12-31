// Arschhero – Bausatz der Bosse: was sich die Bosse aller vier Karten teilen (bosse.mjs, bosse-herbst.mjs, bosse-moor.mjs,
// bosse-frost.mjs). Der Körper des Schleimkönigs samt eigenem Skelett und Kleinkram, der in den Bossen steckt.
import { K, Figur, TAU, stufe, lin, treffer, richtung } from './knete.mjs';
import { masse, mische, auge, wie, unten, beide, flecken, kante } from './mensch.mjs';
import { KNOCHENFARBE, BEIN, rostig, zufall, gebein } from './horde.mjs';

export const STUFEN = [{ dreiecke: 11500, augen: [4, 18] }];
export const boss = (id, bau, o) => { const F = new Figur('boss_' + id, { haut: true, gitter: 0.02, bau, stufen: STUFEN, ...o }); if (bau) F.B = masse(bau); return F; };

// ================================ Der Schleimkönig: ein Bau, vier Karten ================================
// Eigene Knochen [Name, Eltern, x, y, z], in Ruhe ungedreht. Bewegt wird er in js/bosse.js (SchleimKoerper): basis klebt am
// Boden, leib, mitte und krone wabbeln nach, der Kiefer reißt auf, zwei Arme greifen.
export const SCHLEIM = [['root', -1, 0, 0, 0], ['basis', 0, 0, 0, 0], ['leib', 1, 0, 0.34, 0], ['mitte', 2, 0, 0.86, 0], ['krone', 3, 0, 1.36, 0], ['kiefer', 2, 0, 0.66, 0.16],
  ...[['l', 1], ['r', -1]].flatMap(([q, s]) => [['arm' + q, 3, 0.5 * s, 1.02, 0.06], ['unterarm' + q, s > 0 ? 6 : 9, 0.99 * s, 1.0, 0.14], ['hand' + q, s > 0 ? 7 : 10, 1.2 * s, 0.6, 0.46]])];
const ARM = K.kette([[0.36, 1.0, 0.03], [0.68, 1.06, 0.06], [0.99, 1.0, 0.14], [1.16, 0.8, 0.32], [1.2, 0.6, 0.46], [1.19, 0.48, 0.55]], [0.27, 0.22, 0.19, 0.18, 0.2, 0.17]), BAUCH = [K.ei([0, 0.52, 0], [0.84, 0.58, 0.78]), K.ei([0, 1.0, -0.04], [0.6, 0.55, 0.55]), K.ei([0, 1.34, -0.03], [0.4, 0.32, 0.37])];
// Gewichte der Knochen an einem Punkt des Leibs
export function amSchleim(x, y, z) {
  const u = stufe(0.05, 0.36, y), m = stufe(0.5, 1.02, y), k = stufe(1.2, 1.52, y), b = Math.abs(x), W = { basis: 1 - u, leib: u * (1 - m), mitte: u * m * (1 - k), krone: u * m * k };
  const kf = stufe(0.2, 0.52, z) * stufe(0.84, 0.7, y) * stufe(0.16, 0.42, y) * stufe(0.66, 0.36, b), a = stufe(-0.1, 0.12, Math.min(...BAUCH.map((q) => q.d(b, y, z))) - ARM.d(b, y, z) * 0.6) * stufe(0.4, 0.62, b) * stufe(0.17, 0.3, y), t = ARM.t(b, y, z), q = x > 0 ? 'l' : 'r', e = stufe(0.32, 0.48, t), h = stufe(0.56, 0.7, t);
  for (const n in W) W[n] *= (1 - kf) * (1 - a);
  W.kiefer = kf * (1 - a); W['arm' + q] = a * (1 - e); W['unterarm' + q] = a * e * (1 - h); W['hand' + q] = a * e * h;
  return W;
}
// o: farbe, dunkel, hell, maul (Rachen), zahn, zahnArt, kralle, augen [[x, y, Halbmesser, Öffnung]…], sorte, faeden (Farbe)
export function schleimkoenig(id, o) {
  const F = boss(id, null, { glut: o.glut, skelett: SCHLEIM, mass: 1.2, gitter: 0.026 }), an = (...p) => ({ knochen: amSchleim(...p) });
  const S = F.S = F.stueck({ art: o.art || 'gelee', k: 0.24, farbe: o.farbe, knochen: amSchleim, wichtig: 1.1, malen: beide(([x, y, z], n, c) => mische(mische(c, lin(o.dunkel), 0.88 * (1 - stufe(0.02, 0.5, y))), lin(o.hell), 0.55 * stufe(0.9, 1.5, y + 0.12 * Math.sin(x * 6 + z * 4))), flecken(o.dunkel, 0.45, 0.55, 0.8), o.malen || (() => {})) });
  for (const b of BAUCH) S.dazu(b); S.dazu(K.ei([0, 0.1, 0], [1.04, 0.14, 0.98])).paar(ARM, { k: 0.2 }).paar(K.ei([1.2, 0.5, 0.52], [0.21, 0.17, 0.19]), { k: 0.12 });
  // Brauen über den Augen, Lippen um den Rachen, Fladen am Boden
  S.paar(K.kap([0.05, 1.29, 0.42], [0.34, 1.41, 0.24], 0.095, 0.07), { k: 0.1 }).paar(K.kette([[0, 0.985, 0.6], [0.27, 1.0, 0.55], [0.47, 0.95, 0.42]], [0.075, 0.075, 0.05]), { k: 0.09 }).paar(K.kette([[0, 0.58, 0.73], [0.27, 0.62, 0.68], [0.5, 0.78, 0.47]], [0.09, 0.085, 0.06]), { k: 0.1 });
  const z = zufall(o.seed || 4); for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU + z() * 0.3, r = 0.96 + z() * 0.16; S.dazu(K.ei([Math.sin(a) * r, 0.065, Math.cos(a) * r], [0.16 + z() * 0.12, 0.08, 0.16 + z() * 0.12]), { k: 0.12 }); }
  for (const [x, y, w, r] of [[0.52, 0.62, 0.5, 0.13], [-0.6, 0.5, 0.36, 0.15], [0.32, 1.2, -0.42, 0.12], [-0.28, 1.05, -0.5, 0.14], [-0.44, 1.22, 0.12, 0.1], [0.7, 0.42, -0.3, 0.14]]) S.dazu(K.ei([x, y, w], [r, r, r * 0.9]), { k: 0.1 }); // Blasen
  S.weg(K.ei([0, 0.79, 0.72], [0.43, 0.165, 0.4], { bieg: [0.5, 0] }), 0.03, o.maul, 0.012);
  // Zähne: oben und unten, außen die langen Hauer; Schleimfäden dazwischen
  const Z = F.stueck({ art: o.zahnArt || 'knochen', k: 0.004, farbe: o.zahn || KNOCHENFARBE, knochen: amSchleim, wichtig: 1, grat: 0, ao: 0.5, malen: o.zahnMalen || ((q, n, c) => c) });
  for (const [y0, kr, b, n, l, r] of [[0.955, 0.42, 0.37, 9, -0.2, 0.038], [0.625, 0.5, 0.33, 8, 0.17, 0.036]]) for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * 2 - 1, x = b * t, q = treffer(S, [x, y0 + kr * x * x, 2], [0, 0, -1], 0.05).p, L = l * (i === 1 || i === n - 2 ? 1.5 : i % 2 ? 0.95 : 0.7) * (0.9 + z() * 0.25); Z.dazu(K.kette([q, [q[0] * 1.02, q[1] + L * 0.55, q[2] + 0.035], [q[0] * 0.98, q[1] + L, q[2] - 0.01]], [r, r * 0.75, 0.003])); }
  const Fd = F.stueck({ art: o.art || 'gelee', k: 0.02, farbe: o.faeden || o.hell, knochen: amSchleim, wichtig: 0.8, grat: 0, fein: 0.012 }); for (const [x, w] of [[-0.2, 0.62], [0.06, 0.66], [0.27, 0.58]]) Fd.dazu(K.kette([[x, 0.98, w], [x + 0.01, 0.8, w - 0.02], [x - 0.01, 0.6, w + 0.03]], [0.026, 0.0085, 0.024]));
  // Augen: verschieden groß, wie zufällig aufgegangen
  for (const [x, y, r, auf] of o.augen) { const q = treffer(S, [x, y, 2], [0, 0, -1], r * 0.3), l = Math.sign(x) || 1; F.auge(q.p, [r, r * 0.8, r * 0.7], { blick: [q.n[0] * 0.7, 0.05, 1], lid: mischHex(o.farbe, o.dunkel, 0.55), sorte: auge(o.sorte || 3, 2, auf), kipp: 0.22 * l, ...an(...q.p) }); }
  // Krallenhände: Finger und Krallen sitzen fest an der Hand (nicht über amSchleim: Dicht am Boden zöge sonst die Pfütze an ihnen)
  const Kr = F.stueck({ art: o.krallenArt || 'knochen', k: 0.012, farbe: o.kralle || 0xb8a67c, knochen: 'hand*', wichtig: 1, grat: 0, malen: o.krallenMalen || (([x, y], n, c) => mische(c, lin(0x2a1e14), 0.75 * stufe(0.36, 0.12, y))) }), Fi = F.stueck({ art: o.art || 'gelee', k: 0.06, farbe: o.farbe, knochen: 'hand*', wichtig: 0.9, malen: unten(o.dunkel, 0.5, 0.2, 0.6) });
  for (const [dx, dz, l] of [[-0.17, 0.14, 0.26], [-0.055, 0.2, 0.32], [0.07, 0.19, 0.32], [0.18, 0.11, 0.27], [-0.2, -0.04, 0.2]]) { const p = [1.19 + dx, 0.42, 0.55 + dz], q = [1.19 + dx * 1.35, 0.3, 0.55 + dz * 1.55]; Fi.paar(K.kap([1.19 + dx * 0.4, 0.5, 0.55 + dz * 0.4], p, 0.08, 0.055)); Kr.paar(K.kette([p, q, [1.19 + dx * 1.3, 0.3 - l * 0.8, 0.55 + dz * 1.75]], [0.046, 0.04, 0.003])); }
  // Knochen des Letzten, den er gefressen hat, stecken in den Oberarmen
  const Kn = F.stueck({ art: 'knochen', k: 0.02, farbe: BEIN, malen: gebein, knochen: 'arm*', wichtig: 0.9 }), a = [0.58, 1.27, 0.13], b = [0.93, 1.17, 0.21]; Kn.paar(K.kap(a, b, 0.036)); for (const [p, w] of [[a, -1], [b, 1]]) for (const e of [1, -1]) Kn.paar(K.ei([p[0] + w * 0.02, p[1] + e * 0.035, p[2]], [0.045, 0.045, 0.045]));
  F.an = an; return F;
}
export const mischHex = (a, b, t) => { const f = (v, s) => (v >> s) & 255; return [16, 8, 0].reduce((s, q) => s | (Math.round(f(a, q) + (f(b, q) - f(a, q)) * t) << q), 0); };
// Pfeil, der bei p in Richtung d herausragt
export function pfeil(F, p, d, l, an, feder = 0x8a2a1c) { const n = Math.hypot(...d), e = d.map((v) => v / n), q = (t) => p.map((v, i) => v + e[i] * t); F.stueck({ art: 'griff', k: 0.004, farbe: 0x4a3524, wichtig: 0.7, ...an }).dazu(K.kap(q(-0.1), q(l), 0.014)); const Fe = F.stueck({ art: 'blaetter', k: 0.003, farbe: feder, wichtig: 0.7, grat: 0, ...an }); for (let i = 0; i < 3; i++) Fe.dazu(K.blatt(q(l * 0.72), [l * 0.34, 0.04, 0.007], { dir: e, roll: (i / 3) * TAU, form: [0.4, 0.8, 1, 1, 0.95, 0.5] })); }
// Schwert, das bei p steckt: d zeigt zum Griff
export function steckschwert(F, p, d, l, an, o = {}) { const n = Math.hypot(...d), e = d.map((v) => v / n), q = (t) => p.map((v, i) => v + e[i] * t), s = o.s || 1; F.stueck({ art: o.art || 'stahl', k: 0.006, farbe: o.farbe || 0x7c8088, wichtig: 1, malen: o.malen || rostig(0.9), ...an }).dazu(K.kristall(q(l), [l + 0.18, 0.085 * s], { dir: e.map((v) => -v), kanten: 4, fuss: 1, spitz: 0.2, k: 0.02, seed: 3 })); const u = [e[1], -e[0], 0], m = Math.hypot(...u) || 1; F.stueck({ art: 'gold', k: 0.01, farbe: o.gold || 0x8a6a38, wichtig: 0.9, malen: flecken(0x3a2814, 0.3, 0.6), ...an }).dazu(K.kap(q(l).map((v, i) => v + (u[i] / m) * 0.19 * s), q(l).map((v, i) => v - (u[i] / m) * 0.19 * s), 0.028 * s)).dazu(K.ei(q(l + 0.3 * s), [0.045 * s, 0.045 * s, 0.045 * s])); F.stueck({ art: 'griff', k: 0.004, farbe: 0x2e2018, wichtig: 0.8, ...an }).dazu(K.kap(q(l), q(l + 0.28 * s), 0.026 * s)); }

// ================================ Bausteine, die mehrere Bosse tragen ================================
const plus = (a, b, t = 1) => a.map((v, i) => v + b[i] * t);
// Eigenes Achsenkreuz: Fuß p, y zeigt nach hoch, z möglichst nach vorn, Maßstab s. q(x, y, z): Punkt in der Welt, d: Richtung, M: für
// die Grundkörper
export function rahmen(p, hoch, vorn, s = 1) {
  const n = (v) => { const l = Math.hypot(...v); return v.map((w) => w / l); }, kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], y = n(hoch), x = n(kreuz(y, vorn)), z = kreuz(x, y), d = (a, b, c) => [0, 1, 2].map((i) => x[i] * a + y[i] * b + z[i] * c);
  return { s, d, q: (a, b, c) => plus(p, d(a, b, c), s), M: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]] };
}
// Grabstein mit eingemeißeltem Kreuz auf beiden Seiten, abgeschlagener Ecke und Moos. o.licht: das Kreuz glüht
export function grabstein(F, R, an, o = {}) {
  const { q, M, s } = R, g = (L) => L.map((v) => v.map((w) => w * s)), kreuz = K.platte(q(0, 0.29, 0), g([[-0.024, -0.15], [0.024, -0.15], [0.024, 0.035], [0.088, 0.035], [0.088, 0.078], [0.024, 0.078], [0.024, 0.14], [-0.024, 0.14], [-0.024, 0.078], [-0.088, 0.078], [-0.088, 0.035], [-0.024, 0.035]]), 0.4 * s, 0.001, { M });
  const S = F.stueck({ art: 'mauer', k: 0.012 * s, farbe: o.farbe || 0x5e6866, wichtig: 1.1, malen: beide(wie(0xa6b4ae, 0.25, 1, 0.5), flecken(0x262e2c, 0.35, 0.55, 1.3), flecken(0x5a7a30, 0.45, 0.8, 1.05), kante(o.licht || 0x141a18, 0, kreuz.d, o.licht ? 'glut' : undefined)), ...an });
  S.dazu(K.platte(q(0, 0.2, 0), g([[-0.17, -0.32], [0.17, -0.32], [0.18, 0.1], [0.165, 0.22], [0.1, 0.3], [0, 0.33], [-0.1, 0.3], [-0.165, 0.22], [-0.18, 0.1]]), 0.105 * s, 0.02 * s, { M }));
  return S.weg(K.stein(q(0.185, 0.45, 0), [0.075 * s, 0.09 * s, 0.12 * s], 5, { M, n: 9 }), 0.008 * s).weg(K.stein(q(-0.21, 0.1, 0.02), [0.055 * s, 0.05 * s, 0.1 * s], 8, { M, n: 9 }), 0.008 * s);
}
// Grabkreuz aus Stein mit Ring, an den Enden verbreitert
export function grabkreuz(F, R, an, o = {}) {
  const { q, M, s, d } = R, S = F.stueck({ art: 'mauer', k: 0.012 * s, farbe: o.farbe || 0x5e6866, wichtig: 1.1, malen: beide(wie(0xa6b4ae, 0.25, 1, 0.5), flecken(0x262e2c, 0.35, 0.55, 1.3), flecken(0x5a7a30, 0.45, 0.8, 1.05)), ...an });
  S.dazu(K.kasten(q(0, 0.16, 0), [0.05 * s, 0.4 * s, 0.042 * s], 0.012 * s, { M })).dazu(K.kasten(q(0, 0.34, 0), [0.21 * s, 0.048 * s, 0.042 * s], 0.012 * s, { M })).dazu(K.ring(q(0, 0.34, 0), 0.128 * s, 0.026 * s, { dir: d(0, 0, 1) }));
  for (const [x, y, a, b] of [[0.205, 0.34, 0.022, 0.07], [-0.205, 0.34, 0.022, 0.07], [0, 0.55, 0.074, 0.022]]) S.dazu(K.kasten(q(x, y, 0), [a * s, b * s, 0.05 * s], 0.01 * s, { M }));
  if (o.licht) F.stueck({ art: 'glut', k: 0.004, farbe: o.licht, ao: 0, grat: 0, wichtig: 0.8, ...an }).dazu(K.ei(q(0, 0.34, 0), [0.036 * s, 0.036 * s, 0.056 * s], { M }));
  return S.weg(K.stein(q(-0.22, 0.42, 0.02), [0.06 * s, 0.05 * s, 0.09 * s], 4, { M, n: 9 }), 0.006 * s);
}
// Arm eines Gerippes: ragt bei p heraus, greift nach d, der Handrücken zeigt nach n. s: Größe
export function knochenarm(F, p, d, n, s, an, o = {}) {
  const { q, M } = rahmen(p, d, n, s), S = F.stueck({ art: 'knochen', k: 0.012 * s, farbe: BEIN, malen: gebein, wichtig: 1, ...an, ...o }), r = (L) => L.map((v) => v * s);
  S.dazu(K.kap(q(0.02, -0.12, 0.004), q(0.016, 0.3, 0.004), 0.022 * s, 0.018 * s)).dazu(K.kap(q(-0.022, -0.12, -0.008), q(-0.015, 0.3, -0.004), 0.02 * s, 0.017 * s)).dazu(K.ei(q(0, 0.32, 0), r([0.042, 0.03, 0.028]), { M })).dazu(K.ei(q(0, 0.375, 0), r([0.05, 0.05, 0.022]), { M }));
  for (const [x, l, w] of [[-0.04, 0.86, 0.02], [-0.014, 1.08, 0], [0.014, 1.12, -0.01], [0.042, 0.92, 0.01]]) S.dazu(K.kette([q(x, 0.4, 0), q(x * 1.8, 0.4 + 0.085 * l, 0.022 + w), q(x * 2.3, 0.4 + 0.15 * l, 0.006 + w), q(x * 2.3, 0.4 + 0.165 * l, -0.07 + w)], r([0.0165, 0.0145, 0.0135, 0.003])));
  return S.dazu(K.kette([q(-0.04, 0.345, 0), q(-0.1, 0.38, -0.012), q(-0.12, 0.42, -0.06)], r([0.0165, 0.014, 0.003])));
}
// Schilf: Halme [Fuß, Richtung, Länge], dazwischen Rohrkolben, wenn das vierte Element gesetzt ist
export function schilf(F, L, an) {
  const z = zufall(31); F.laub(L.map(([p, d, l], i) => ({ p, d, n: [z() - 0.5, 0.3, 1], l, b: 0.026 + z() * 0.012, farbe: i % 2 ? 0x3e5426 : 0x4e6a2c, spitze: i % 3 ? 0x9a9a4a : 0xb8a45a, bieg: 0.12 + z() * 0.25 })), { ...an, umriss: [[0, 0.5], [0.25, 1], [0.6, 0.85], [0.85, 0.4], [1, 0]], knick: 0.6 });
  const K1 = L.filter((q) => q[3]); if (!K1.length) return; const S = F.stueck({ art: 'griff', k: 0.004, farbe: 0x6a7038, wichtig: 0.8, grat: 0, ...an }), S2 = F.stueck({ art: 'moos', k: 0.01, farbe: 0x5a3820, wichtig: 0.9, malen: wie(0x9a6a40, 0.1, 1, 0.5), ...an });
  for (const [p, d, l] of K1) { const n = Math.hypot(...d), q = (t) => plus(p, d, (t * l) / n); S.dazu(K.kap(q(0), q(1.12), 0.0125, 0.008)); S2.dazu(K.kap(q(0.78), q(1.0), 0.036)); }
}
// Kürbis aus Rippen um die Mitte c. r: [quer, hoch, tief], o.achse: wohin der Stiel zeigt, o.paar: links und rechts. Zurück
// kommt das Stück, es lässt sich weiter aufschneiden
export function kuerbis(F, c, r, o = {}) {
  const n = o.rippen || 10, d = o.achse, M = d && richtung(d), x = M ? [M[0], M[3], M[6]] : [1, 0, 0], z = M ? [M[2], M[5], M[8]] : [0, 0, 1], S = F.stueck({ art: 'kuerbis', k: 0.09 * r[0], farbe: 0xa84a16, wichtig: 1.3, ...o }), mach = (k) => (o.paar ? S.paar(k) : S.dazu(k)), l = d ? { dir: d } : {};
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + (o.dreh || 0); mach(K.ei(plus(plus(c, x, Math.sin(a) * r[0] * 0.63), z, Math.cos(a) * r[2] * 0.63), [r[0] * 0.37, r[1], r[2] * 0.37], l)); }
  mach(K.ei(c, [r[0] * 0.8, r[1] * 0.84, r[2] * 0.8], l)); return S;
}
// Flammenzungen [Fuß, Richtung mit Länge, Halbmesser]: unten hell, an der Spitze satt
export function flammen(F, L, o = {}) {
  const S = F.stueck({ art: 'glut', k: 0.018, farbe: 0xffb02a, ao: 0, grat: 0, wichtig: 1, ...o }), [a, b] = o.verlauf || [0xffe48a, 0xff5206];
  L.forEach(([p, d, r], i) => { const l = Math.hypot(...d), q = Math.abs(d[1]) > 0.9 * l ? [1, 0, 0] : [0, 1, 0], w = (i % 2 ? -1 : 1) * r * 0.5; S.dazu(K.kette([p, plus(plus(p, d, 0.34), q, w), plus(plus(p, d, 0.68), q, -w * 0.8), plus(p, d)], [r * 0.85, r, r * 0.55, 0.003]), { farbe: a, farbe2: b }); }); return S;
}
// Kettenglieder entlang der Punkte P, abwechselnd quer gestellt. r: Halbmesser eines Glieds
export function kettenglieder(F, P, r, o = {}) {
  const S = F.stueck({ art: 'eisen', k: 0.002, farbe: 0x4c4844, wichtig: 0.8, grat: 0, malen: rostig(0.8, 2), ...o }); let rest = 0, nr = 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], d = plus(P[i], a, -1), l = Math.hypot(...d), e = d.map((v) => v / l), M = richtung(e); let t = rest; for (; t <= l; t += r * 1.5, nr++) S.dazu(K.ring(plus(a, e, t), r, r * 0.34, { dir: nr % 2 ? [M[0], M[3], M[6]] : [M[2], M[5], M[8]] })); rest = t - l; }
  return S;
}
// Laterne aus Eisen, der Haken hängt bei p (o.kette: so weit darunter), s: Größe, o.hoch: wo für sie oben ist (an einem Stab, der in
// der Ruhepose liegt). Zurück kommt die Mitte des Lichts
export function laterne(F, p, s, o = {}) {
  const an = { knochen: o.knochen, teil: o.teil }, y = p[1] - (o.kette || 0) - 0.055 * s, L = o.hoch && rahmen(p, o.hoch, [0.02, 1, 0.01], s), M = L ? { M: L.M } : {}, y0 = -(o.kette || 0) / s - 0.055, q = L ? (x, h, z) => L.q(x, y0 + h, z) : (x, h, z) => [p[0] + x * s, y + h * s, p[2] + z * s], hell = (x, h, z) => (L ? stufe(y0 - 0.1, y0 - 0.24, ((x - p[0]) * L.M[1] + (h - p[1]) * L.M[4] + (z - p[2]) * L.M[7]) / s) : stufe(q(0, -0.1, 0)[1], q(0, -0.24, 0)[1], h)), E = F.stueck({ art: 'eisen', k: 0.008 * s, farbe: o.farbe || 0x4a4541, wichtig: 1, malen: beide(wie(0x9a9288, 0.2, 1, 0.5), rostig(0.8, 1.8)), ...an });
  if (o.kette) kettenglieder(F, [p, q(0, 0.06, 0)], 0.02 * s, an);
  E.dazu(K.ring(q(0, 0.035, 0), 0.03 * s, 0.01 * s, { dir: L ? L.d(0, 0, 1) : [0, 0, 1] })).dazu(K.dreh(q(0, 0, 0), [[0, 0.015], [0.022, 0.015], [0.045, -0.025], [0.115, -0.06], [0.115, -0.075], [0, -0.075]].map((v) => v.map((w) => w * s)), 0.006 * s, M)).dazu(K.dreh(q(0, 0, 0), [[0, -0.275], [0.1, -0.275], [0.1, -0.3], [0.04, -0.325], [0, -0.33]].map((v) => v.map((w) => w * s)), 0.006 * s, M));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3, x = Math.sin(a) * 0.088, z = Math.cos(a) * 0.088; E.dazu(K.kap(q(x, -0.07, z), q(x, -0.28, z), 0.0135 * s)); }
  F.stueck({ art: 'glut', k: 0.02 * s, farbe: o.licht || 0xffa02a, ao: 0, grat: 0, wichtig: 0.9, malen: ([x, h, z], n, c) => mische(c, lin(o.kern || 0xfff0b0), 0.75 * hell(x, h, z)), ...an }).dazu(K.ei(q(0, -0.2, 0), [0.068 * s, 0.074 * s, 0.068 * s])).dazu(K.kap(q(0, -0.18, 0), q(0.008, -0.085, 0), 0.045 * s, 0.006 * s));
  return q(0, -0.18, 0);
}
// Krähe, sitzt mit den Füßen bei p, schaut um w gedreht (0 = nach vorn), s: Größe
export function kraehe(F, p, s, w, an, o = {}) {
  const c = Math.cos(w), t = Math.sin(w), d = (x, y, z) => [x * c + z * t, y, z * c - x * t], q = (x, y, z) => plus(p, d(x, y, z), s), S = F.stueck({ art: 'blatt', k: 0.022 * s, farbe: o.farbe || 0x22242e, wichtig: 1, malen: wie(0x68708a, 0.1, 1, 0.75), ...an });
  S.dazu(K.kette([q(0, 0.095, -0.075), q(0, 0.155, -0.01), q(0, 0.25, 0.045)], [0.045 * s, 0.076 * s, 0.05 * s])).dazu(K.ei(q(0, 0.315, 0.07), [0.049 * s, 0.05 * s, 0.056 * s]), { k: 0.03 * s }).dazu(K.blatt(q(0, 0.12, -0.07), [0.26 * s, 0.05 * s, 0.014 * s], { dir: d(0, -0.62, -1), form: [0.5, 0.75, 0.9, 1, 1, 0.55] }), { k: 0.01 * s });
  if (o.offen) for (const u of [1, -1]) for (const [x, h, z, l, b] of [[1, 0.95, -0.25, 0.46, 0.085], [1, 0.55, -0.45, 0.42, 0.08], [1, 0.12, -0.6, 0.34, 0.075]]) S.dazu(K.blatt(q(u * 0.045, 0.2, 0.03), [l * s, b * s, 0.017 * s], { dir: d(u * x, h, z), roll: u * 0.5, woelb: [1.2, -0.5], form: [0.6, 0.85, 1, 0.95, 0.7, 0.06] }), { k: 0.01 * s });
  else for (const u of [1, -1]) S.dazu(K.blatt(q(u * 0.058, 0.255, 0.035), [0.33 * s, 0.062 * s, 0.018 * s], { dir: d(u * 0.1, -0.8, -1), roll: u * 1.2, woelb: [1.5, 0.3], form: [0.7, 1, 0.92, 0.75, 0.45, 0.05] }), { k: 0.008 * s });
  const H = F.stueck({ art: 'knochen', k: 0.006 * s, farbe: 0x4a4238, wichtig: 0.8, grat: 0, ...an }); H.dazu(K.kette([q(0, 0.318, 0.105), q(0, 0.31, 0.175), q(0, 0.268, 0.228)], [0.028 * s, 0.021 * s, 0.003 * s])); for (const u of [1, -1]) H.dazu(K.kap(q(u * 0.03, 0.09, 0.0), q(u * 0.032, 0.0, 0.015), 0.01 * s)).dazu(K.kap(q(u * 0.032, 0.005, -0.03), q(u * 0.036, 0.0, 0.06), 0.009 * s));
  F.stueck({ art: 'glut', k: 0.002, farbe: o.auge || 0xffa01e, ao: 0, grat: 0, wichtig: 0.6, ...an }).dazu(K.ei(q(0.036, 0.33, 0.098), [0.015 * s, 0.015 * s, 0.015 * s])).dazu(K.ei(q(-0.036, 0.33, 0.098), [0.015 * s, 0.015 * s, 0.015 * s])); return S;
}
// Tiefe des Umhangs (umhang in mensch.mjs, gleiche Angaben o) bei x, y: damit liegt auf, was auf ihm sitzt
export const umhangz = (B, o) => { const yo = B.sy + 0.03, u = o.unten || 0.2; return (x, y) => (o.z || -0.17) + 0.55 * x * x - 0.1 * stufe(yo - 0.05, B.ty, y) + 0.1 * stufe(B.by + 0.05, yo + 0.06, y) - (o.falten || 0.022) * Math.sin(x * 19 + Math.sin(y * 2.6) * 0.7) * stufe(B.by, u + 0.2, y); };
// Bahnen, die ringsum von einem Rock hängen: L = [Winkel, Höhe, Halbmesser, Länge, halbe Breite]. o.weit: wie schräg sie abstehen
export function lappen(F, L, o = {}) {
  const w = o.weit || 0.3, S = F.stueck({ art: 'stoff', k: 0.01, knochen: F.B.rock, wichtig: 1, grat: 0.5, ...o });
  for (const [a, y, r, l, b] of L) S.dazu(K.blatt([Math.sin(a) * r, y, Math.cos(a) * r * (o.flach || 0.86)], [l, b, o.dick || 0.014], { dir: [Math.sin(a) * w, -1, Math.cos(a) * w], woelb: [2.2, o.fall === undefined ? 0.35 : o.fall], form: o.form || [0.7, 0.95, 1, 0.9, 0.62, 0.05] })); return S;
}
// Vogelschädel mit langem Schnabel bei p, schaut nach n (grob waagrecht), s: Größe
export function vogelschaedel(F, p, s, w, an, o = {}) {
  const c = Math.cos(w), t = Math.sin(w), q = (x, y, z) => [p[0] + (x * c + z * t) * s, p[1] + y * s, p[2] + (z * c - x * t) * s], S = F.stueck({ art: 'knochen', k: 0.02 * s, farbe: 0xcfc09a, wichtig: 1.2, ao: 0.6, malen: beide(gebein, unten(0x5a4428, p[1], p[1] - 0.14 * s, 0.6)), ...an });
  S.dazu(K.ei(q(0, 0.02, -0.01), [0.075 * s, 0.07 * s, 0.085 * s])).dazu(K.kette([q(0, 0.02, 0.05), q(0, -0.0, 0.14), q(0, -0.06, 0.22), q(0, -0.14, 0.25)], [0.05 * s, 0.036 * s, 0.024 * s, 0.003 * s])); for (const u of [1, -1]) S.weg(K.ei(q(u * 0.058, 0.02, 0.045), [0.03 * s, 0.032 * s, 0.034 * s]), 0.008 * s, 0x120b08);
  if (o.glut) F.stueck({ art: 'glut', k: 0.002, farbe: o.glut, ao: 0, grat: 0, wichtig: 0.8, ...an }).dazu(K.ei(q(0.045, 0.02, 0.04), [0.018 * s, 0.018 * s, 0.018 * s])).dazu(K.ei(q(-0.045, 0.02, 0.04), [0.018 * s, 0.018 * s, 0.018 * s])); return S;
}
// Große Blätter [Ort, Richtung, Länge], reihum in den Farben o.farben [Wurzel, Spitze]
export function blattwerk(F, L, o = {}) {
  const Z = o.farben || [[0xd88a2a, 0xa83a14], [0xa8341a, 0x6a1a10], [0xd0a63a, 0xc8641c], [0xc85a1e, 0x8a2814]], z = zufall(o.seed || 21);
  return F.laub(L.map(([p, d, l], i) => { const [a, b] = Z[i % Z.length], w = z() * TAU, n = Math.hypot(...d); return { p: plus(p, d, -0.03 / n), d, n: [Math.sin(w) * 0.6, 1, Math.cos(w) * 0.6], l, b: l * (o.breit || 0.42), farbe: a, spitze: b, bieg: 0.1 + z() * 0.3 }; }), { art: 'blatt', knochen: o.knochen, teil: o.teil });
}
