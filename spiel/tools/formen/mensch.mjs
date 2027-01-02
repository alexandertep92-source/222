// Arschhero – Baukasten für Figuren mit Skelett (Helden, Untote, Orks), geknetet (siehe knete.mjs).
// Alle stehen in der Ruhepose der KayKit-Bewegungen: Arme waagrecht zur Seite, Daumen nach vorn, vorn ist +z, links +x. Wo die
// Gelenke liegen, sagt der Körperbau (koerper.mjs); die Bausteine richten sich danach. Waffen liegen in der Hand und zeigen
// nach +z.
import { K, TAU, stufe, lin, treffer } from './knete.mjs';
import { gelenke, KNOCHEN } from './koerper.mjs';

export const mische = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const mitte = (a, b, t) => a + (b - a) * t;
export const auge = (sorte, zorn, offen) => ({ sorte, zorn, offen });
export const GOLD = 0xc9983a, STAHL = 0x9aa6b8, DUNKELSTAHL = 0x5d6678, LEDER = 0x5f3d28, LEDER2 = 0x3f291f;
// Verläufe: oben heller · unten dunkler
export const wie = (hell, von, bis, s = 0.5) => ([x, y, z], n, c) => mische(c, lin(hell), s * stufe(von, bis, n[1]));
export const unten = (dunkel, von, bis, s = 0.6) => ([x, y, z], n, c) => mische(c, lin(dunkel), s * stufe(von, bis, y));
export const beide = (...L) => { const f = (p, n, c) => L.reduce((q, g) => g(p, n, q) || q, c); f.kanten = L.flatMap((g) => g.kanten || []); return f; };
// Schrammen und Rost: unregelmäßige Flecken in anderer Farbe
const rausch = (x, y, z) => Math.sin(x * 13.1 + y * 7.3 + 1.7) * Math.sin(y * 17.9 - z * 11.3 + 0.6) + 0.6 * Math.sin(z * 29.3 + x * 23.7) * Math.sin(y * 31.1 + 2.1);
export const flecken = (farbe, ab = 0.35, s = 0.5, m = 1) => ([x, y, z], n, c) => mische(c, lin(farbe), s * stufe(ab, ab + 0.35, rausch(x * m, y * m, z * m)));

// Scharf begrenzte Farbe: wo d(x, y, z) kleiner als breite ist. Das Netz wird an der Grenze aufgetrennt (auftrennen, knete.mjs).
// art: eigene Oberfläche für die Fläche (Goldrand auf Stahl)
export const kante = (farbe, breite, d, art) => { const k = { wert: (p) => d(...p) - breite, seite: 0, art }, C = lin(farbe), f = (p, n, c) => (k.seite ? (k.seite < 0 ? C : c) : mische(c, C, stufe(breite, breite * 0.65, d(...p)))); f.kanten = [k]; return f; };
// Scharfe Linie, wo f(x, y, z) = 0 ist, breite: halbe Dicke. wo: nur, wo diese Funktion kleiner als 0 ist
export const linie = (farbe, breite, f, wo, art) => { const g = kante(farbe, 0, (x, y, z) => Math.max(Math.abs(f(x, y, z)) - breite, wo ? wo(x, y, z) : -1), art); g.kanten = [{ wert: (p) => f(...p), nurSchnitt: true }, ...g.kanten]; return g; };
// Saum einer Platte (K.platte mit denselben c, P, o): Streifen dieser Breite am Umriss entlang
export const saum = (farbe, breite, c, P, o, art) => { const k = K.platte(c, P, 3, 0.001, o); return kante(farbe, breite, (x, y, z) => -k.d(Math.abs(x), y, z), art); };
// Abstand zu einer Strecke von a nach b in der Ebene der Achsen i, j (für Linien auf Flächen)
export const strecke = (a, b, i = 0, j = 1) => (...p) => { const x = p[i] - a[0], y = p[j] - a[1], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, (x * u + y * v) / (u * u + v * v))); return Math.hypot(x - u * t, y - v * t); };
// Wiederholung alle s: Abstand zur nächsten Linie, mit Vorzeichen
export const alle = (v, s) => v - s * Math.round(v / s);

// ---------- Maße und Knochen je Punkt ----------
export function masse(bau) {
  const W = gelenke(bau), g = (n) => W[KNOCHEN.findIndex((k) => k[0] === n)], [sx, sy] = g('upperarml'), ex = g('lowerarml')[0], wx = g('wristl')[0], hx = g('handl')[0], H = g('handslotl'), [px, py] = g('upperlegl'), ky = g('lowerlegl')[1], ay = g('footl')[1], tz = g('toesl')[2], hy = g('hips')[1], ty = g('spine')[1], by = g('chest')[1], [, ny, nz] = g('head'), kx = g('lowerlegl')[0], fx = g('footl')[0];
  const seite = (x) => (x > 0 ? 'l' : 'r');
  const B = { bau, sx, sy, ex, wx, hx, H, px, py, ky, ay, tz, hy, ty, by, ny, nz, kx, fx };
  // Rumpf biegt sich nach Höhe – alle Schichten mit derselben Funktion, so stößt nichts durch
  B.rumpf = (x, y) => { const a = stufe(mitte(hy, ty, 0.35), mitte(ty, by, 0.3), y), b = stufe(mitte(ty, by, 0.45), mitte(by, sy, 0.45), y); return { hips: 1 - a, spine: a * (1 - b), chest: a * b }; };
  B.rock = (x, y, z) => { const s = 0.8 * stufe(py + 0.04, mitte(py, ky, 0.85), y), l = stufe(-px, px, x), R = B.rumpf(x, y); return { hips: R.hips * (1 - s), spine: R.spine * (1 - s), chest: R.chest * (1 - s), upperlegl: s * l, upperlegr: s * (1 - l) }; };
  B.arm = (x) => { const s = seite(x), q = Math.abs(x), k = stufe(sx + 0.03, sx - 0.11, q), a = stufe(ex - 0.07, ex + 0.07, q), b = stufe(wx - 0.02, wx + 0.05, q); return { chest: k, ['upperarm' + s]: (1 - k) * (1 - a), ['lowerarm' + s]: a * (1 - b), ['hand' + s]: a * b }; };
  B.bein = (x, y, z) => { const s = seite(x), h = stufe(py - 0.03, py + 0.1, y), a = stufe(ky + 0.08, ky - 0.07, y), b = stufe(ay + 0.06, ay - 0.03, y), c = b * stufe(tz - 0.03, tz + 0.05, z); return { hips: h, ['upperleg' + s]: (1 - h) * (1 - a), ['lowerleg' + s]: a * (1 - b), ['foot' + s]: a * (b - c), ['toes' + s]: a * c }; };
  B.schulter = (x) => ({ chest: 0.35, ['upperarm' + seite(x)]: 0.65 });
  B.kragen = (x) => { const s = 0.55 * stufe(sx * 0.6, sx * 1.35, Math.abs(x)); return { chest: 1 - s, ['upperarm' + seite(x)]: s }; };
  B.hals = (x, y) => { const s = stufe(ny - 0.09, ny + 0.05, y); return { chest: 1 - s, head: s }; };
  B.bart = (x, y) => { const s = stufe(ny + 0.02, ny - 0.26, y); return { head: 1 - s, chest: s }; };
  B.re = (x, y, z) => [-H[0] + x, H[1] + y, z]; B.li = (x, y, z) => [H[0] + x, H[1] + y, z];
  // Punkt am Arm: 0 Schulter, 1 Ellbogen, 2 Handgelenk · am Bein: 0 Hüfte, 1 Knie, 2 Knöchel
  B.armx = (t) => (t < 1 ? mitte(sx, ex, t) : mitte(ex, wx, t - 1)); B.beiny = (t) => (t < 1 ? mitte(py, ky, t) : mitte(ky, ay, t - 1));
  return B;
}

// ---------- Körper ----------
// d: Umfang (1 = kräftig). Brust, Taille, Becken fließen ineinander
export function leib(F, o) {
  const B = F.B, d = o.dick || 1, [bx, tx, hx] = o.breit || [0.25, 0.175, 0.185];
  return F.stueck({ k: 0.1, knochen: B.rumpf, ...o }).dazu(K.ei([0, B.by + 0.05, -0.005], [bx * d, 0.21, 0.16 * d])).dazu(K.kap([-B.sx * 0.62, B.sy - 0.02, -0.015], [B.sx * 0.62, B.sy - 0.02, -0.015], 0.085 * d))
    .dazu(K.ei([0, B.ty + 0.05, 0], [tx * d, 0.17, 0.125 * d])).dazu(K.ei([0, B.py - 0.02, 0], [hx * d, 0.12, 0.14 * d]));
}
export function halsstueck(F, o) { const B = F.B; return F.stueck({ art: 'haut', k: 0.05, knochen: B.hals, wichtig: 0.7, ...o }).dazu(K.kap([0, B.sy - 0.01, -0.02], [0, B.ny + 0.09, 0.0], (o.r || 0.085) * 1.1, o.r || 0.085)); }
// Arm mit Muskeln von t0 bis t1 (0 Schulter, 1 Ellbogen, 2 Handgelenk)
export function arme(F, o) {
  const B = F.B, d = o.dick || 1, y = B.sy, t0 = o.von || 0, t1 = o.bis === undefined ? 2 : o.bis, S = F.stueck({ k: 0.05, knochen: B.arm, ...o });
  if (t0 < 0.5) S.paar(K.ei([B.sx + 0.015, y + 0.004, 0], [0.108 * d, 0.102 * d, 0.106 * d])).paar(K.kap([B.sx - 0.09, y - 0.01, -0.01], [B.sx, y, 0], 0.09 * d, 0.09 * d));
  if (t0 < 1) S.paar(K.kap([B.armx(t0), y, 0], [B.armx(Math.min(1, t1)), y, -0.012], mitte(0.084, 0.066, t0) * d, mitte(0.084, 0.066, Math.min(1, t1)) * d)).paar(K.ei([B.armx(0.5), y + 0.008, 0.022], [0.105, 0.072 * d, 0.07 * d]));
  if (t1 > 1) { const a = Math.max(1, t0) - 1, b = t1 - 1; S.paar(K.kap([B.armx(1 + a), y, -0.012], [B.armx(1 + b), y, 0], mitte(0.07, 0.049, a) * d, mitte(0.07, 0.049, b) * d)); if (a < 0.3) S.paar(K.ei([B.armx(1.3), y + 0.004, 0.004], [0.1, 0.072 * d, 0.072 * d])); }
  return S;
}
// Faust um den Griff (Achse z)
export function hand(F, o) {
  const B = F.B, r = o.r || 1, [gx, gy] = B.H, m = B.hx, y = B.sy, S = F.stueck({ art: 'haut', k: 0.028, knochen: B.arm, wichtig: 1, ...o });
  S.paar(K.kap([B.wx - 0.01, y, 0], [m, y - 0.004, 0], 0.046 * r, 0.056 * r)).paar(K.ei([m + 0.022, y - 0.006, 0], [0.066 * r, 0.052 * r, 0.074 * r]));
  for (const z of [-0.052, -0.018, 0.017, 0.05]) S.paar(K.kette([[m + 0.05, y + 0.014, z], [gx + 0.052 * r, gy + 0.012, z], [gx + 0.01, gy - 0.046 * r, z]], [0.026 * r, 0.026 * r, 0.02 * r], { n: 3 }), { k: 0.012 });
  S.paar(K.kap([m - 0.01, y - 0.02, 0.055 * r], [gx - 0.004, gy - 0.02, 0.082 * r], 0.028 * r, 0.022 * r), { k: 0.02 });
  if (o.kralle) S.paar(K.kap([gx + 0.0, gy - 0.05, 0.05], [gx - 0.05, gy - 0.07, 0.055], 0.018, 0.003), { farbe: o.kralle, k: 0.008 });
  return S;
}
export function beine(F, o) {
  const B = F.B, d = o.dick || 1, t0 = o.von || 0, t1 = o.bis === undefined ? 1.75 : o.bis, S = F.stueck({ k: 0.06, knochen: B.bein, wichtig: 0.9, ...o });
  if (t0 < 1) S.paar(K.kap([B.px * 0.94, B.beiny(t0), 0], [B.px, B.ky, 0.012], 0.112 * d, 0.076 * d)).paar(K.ei([B.px * 1.04, B.beiny(0.38), 0.02], [0.1 * d, 0.17, 0.105 * d]));
  if (t1 > 1) S.paar(K.kap([B.px, B.ky, 0.012], [B.px, B.beiny(t1), -0.012], 0.074 * d, 0.054 * d)).paar(K.ei([B.px, B.beiny(1.32), -0.03], [0.075 * d, 0.115, 0.075 * d]));
  return S;
}
// Stiefel mit Sohle, Absatz und Schaft bis hoch (1 = Knie, 2 = Knöchel)
export function stiefel(F, o) {
  const B = F.B, r = o.r || 1, h = B.beiny(o.hoch || 1.45), S = F.stueck({ art: 'leder', k: 0.045, knochen: B.bein, ...o }), x = B.px;
  S.paar(K.ei([x + 0.004, 0.062, 0.085], [0.07 * r, 0.068, 0.15 * r])).paar(K.ei([x, 0.075, -0.035], [0.062 * r, 0.075, 0.075 * r])).paar(K.kap([x, 0.11, -0.018], [x, h, -0.006], 0.062 * r, (o.schaft || 0.082) * r));
  if (o.spitz) S.paar(K.kap([x + 0.006, 0.05, 0.17 * r], [x + 0.01, 0.035, 0.29 * r], 0.05, 0.008));
  S.nur(K.kasten([0, 0.7, 0], [1, 0.7, 1], 0.004), 0.01);
  F.stueck({ art: 'leder', k: 0.02, farbe: o.sohle || 0x241a18, knochen: B.bein, wichtig: 0.6, grat: 0 }).paar(K.ei([x + 0.004, 0.03, 0.085], [0.078 * r, 0.07, 0.158 * r])).paar(K.ei([x, 0.035, -0.035], [0.07 * r, 0.07, 0.083 * r]), { k: 0.03 }).nur(K.kasten([0, 0.018, 0], [1, 0.018, 1], 0.004), 0.004);
  return S;
}
// ---------- Rüstung ----------
// Schulterstück aus mehreren überlappenden Platten; dorn: Länge der Stacheln, rand: Farbe der Kante
export function schulterplatten(F, o) {
  const B = F.B, n = o.lagen || 3, r = o.r || 0.165, art = o.art || 'stahl', y = B.sy + (o.hoch || 0.015), sp = (q) => ({ d: (a, b, c) => q.d(Math.abs(a), b, c) });
  for (let i = 0; i < n; i++) { // innen die größte, nach außen kleiner und tiefer; jede endet in einer schrägen Kante
    const R = r * (1 - i * 0.09), cx = B.sx - 0.035 + i * (o.weite || 0.05), cy = y - i * 0.012, ende = cx + R * (0.5 + i * 0.07), rot = [0, 0, -0.42], un = sp(K.kasten([cx, cy - 0.6 - R * 0.05, 0], [1, 0.6, 1], 0.006, { rot: [0, 0, -0.12] })), aus = sp(K.kasten([ende + 0.5, cy, 0], [0.5, 1, 1], 0.006, { rot }));
    F.stueck({ art, k: 0.02, farbe: o.farbe, knochen: B.schulter, wichtig: 1.05, malen: beide(...[o.malen, o.rand && kante(o.rand, 0.02, aus.d, o.randArt || 'gold')].filter(Boolean)) }).paar(K.ei([cx, cy, 0], [R, R * 0.96, R * 1.06])).weg(aus, 0.012).weg(un, 0.012);
  }
  const top = y + r * 0.9;
  if (o.dorn) F.stueck({ art: o.dornArt || art, k: 0.025, farbe: o.dornFarbe || o.farbe, knochen: B.schulter, wichtig: 1 }).paar(K.kap([B.sx - 0.03, top, 0], [B.sx + 0.03, top + o.dorn, -0.01], 0.034, 0.003)).paar(K.kap([B.sx + 0.055, top - 0.035, 0], [B.sx + 0.15, top + o.dorn * 0.55, -0.01], 0.03, 0.003)).paar(K.kap([B.sx - 0.03, top - 0.02, 0.085], [B.sx, top + o.dorn * 0.5, 0.12], 0.026, 0.003)).paar(K.kap([B.sx - 0.03, top - 0.02, -0.085], [B.sx, top + o.dorn * 0.5, -0.12], 0.026, 0.003));
}
// Armschiene: außen weiter, mit Kante
export function armschienen(F, o) {
  const B = F.B, a = B.armx(o.von || 1.12), l = B.armx(o.bis || 1.92) - a, r = o.r || 0.09, r2 = o.r2 || 0.066;
  const S = F.stueck({ art: 'leder', k: 0.02, knochen: B.arm, ...o, malen: beide(...[o.malen, o.rand && kante(o.rand, 0.02, (x) => Math.min(Math.abs(x) - a, a + l - Math.abs(x)), o.randArt || 'gold')].filter(Boolean)) }).paar(K.dreh([a, B.sy, -0.004], [[0, 0], [r + 0.004, 0], [r, l * 0.12], [r * 0.95, l * 0.3], [r2, l], [0, l]], 0.012, { dir: [1, 0, 0] }));
  if (o.dorn) F.stueck({ art: 'stahl', k: 0.01, farbe: o.dornFarbe || STAHL, knochen: B.arm, wichtig: 0.8 }).paar(K.kap([a + l * 0.25, B.sy + r * 0.8, 0], [a + l * 0.1, B.sy + r * 0.8 + o.dorn, 0], 0.022, 0.002)).paar(K.kap([a + l * 0.62, B.sy + r * 0.66, 0], [a + l * 0.5, B.sy + r * 0.66 + o.dorn * 0.8, 0], 0.02, 0.002));
  return S;
}
// Beinschiene mit Kniebuckel
export function beinschienen(F, o) {
  const B = F.B, x = B.px, oben = B.beiny(1.13), S = F.stueck({ art: 'stahl', k: 0.03, knochen: B.bein, ...o, malen: beide(...[o.malen, o.rand && kante(o.rand, 0.022, (a, y) => oben - y, o.randArt || 'gold')].filter(Boolean)) });
  S.paar(K.kap([x, B.beiny(1.08), 0.012], [x, B.beiny(1.86), 0.0], 0.09, 0.066)).nur(K.kasten([0, oben - 0.4, 0.5], [1, 0.4, 0.515], 0.02), 0.012);
  F.stueck({ art: 'stahl', k: 0.03, knochen: B.bein, farbe: o.farbe, malen: o.malen }).paar(K.ei([x, B.ky + 0.008, 0.028], [0.084, 0.09, 0.08])).paar(K.kap([x, B.ky + 0.01, 0.09], [x, B.ky + 0.018, 0.12 + (o.dorn || 0)], 0.03, o.dorn ? 0.003 : 0.02), { k: 0.03 });
  return S;
}
export function guertel(F, o) {
  const B = F.B, y = o.y || B.py + 0.1, r = o.rx || 0.205, s = (o.rz || 0.155) / r;
  F.stueck({ art: 'leder', k: 0.02, farbe: o.farbe || LEDER, knochen: B.rumpf, wichtig: 0.9 }).dazu(K.ring([0, y, 0], r, 0.026, { s: [1, s], h: 1.5 }));
  if (o.schnalle !== null) F.stueck({ art: 'gold', k: 0.01, farbe: o.schnalle || GOLD, knochen: B.rumpf, wichtig: 1 }).dazu(K.kasten([0, y, r * s + 0.022], [0.052, 0.046, 0.016], 0.012)).weg(K.kasten([0, y, r * s + 0.05], [0.028, 0.022, 0.03], 0.006), 0.006, LEDER2);
}
// ---------- Stoff ----------
// Zerrissener Saum: Zacken von x0 nach x1 bei der Höhe y, bis zu tief nach unten
export function fetzen(x0, x1, y, n, tief, seed = 1) {
  let s = seed * 7919; const zu = () => ((s = (s * 16807) % 2147483647) % 1000) / 1000, P = [];
  for (let i = 0; i <= n * 2; i++) { const t = i / (n * 2), q = i % 2 ? tief * (0.45 + 0.55 * zu()) : -tief * 0.35 * zu(); P.push([mitte(x0, x1, t + (i > 0 && i < n * 2 ? (zu() - 0.5) * 0.6 / (n * 2) : 0)), y - q]); }
  return P;
}
// Stoffbahn vom Gürtel (vorn s = 1, hinten s = −1), Breite b oben und b2 unten, bis zur Höhe u
export function bahn(F, s, o) {
  const B = F.B, y = o.y || B.py + 0.1, u = o.bis || B.ky + 0.02, b = o.b || 0.1, b2 = o.b2 || 0.13, h = (y - u) / 2, P = [[-b, h], [b, h], [mitte(b, b2, 0.6), 0], ...fetzen(b2, -b2, -h, o.zacken || 4, o.tief || 0.07, o.seed || 3), [-mitte(b, b2, 0.6), 0]];
  return F.stueck({ art: 'stoff', k: 0.01, knochen: B.rock, grat: 0.4, ...o }).dazu(K.platte([0, y - h, s * (o.z || 0.165)], P, 0.03, 0.01, { woelb: [-s * 0.9, 0], rot: [-s * (o.schraeg || 0.06), 0, 0] }));
}
// Umhang: Bahn von den Schultern bis zu den Waden mit Falten und zerrissenem Saum; schwingt an seiner Kette (js/schwung.js)
export function umhang(F, o) {
  const B = F.B, yo = B.sy + 0.03, u = o.unten || 0.2, L = yo - u, [b0, b1] = o.breit || [0.24, 0.4], m = (yo + u) / 2, z0 = o.z || -0.17, falten = (x, y) => (o.falten || 0.022) * Math.sin(x * 19 + Math.sin(y * 2.6) * 0.7) * stufe(B.by, u + 0.2, y);
  const lage = (x, y, z) => z + 0.1 * stufe(yo - 0.05, B.ty, y) - 0.1 * stufe(B.by + 0.05, yo + 0.06, y) + falten(x, y);
  const re = [], li = []; for (let i = 0; i <= 8; i++) { const t = i / 8, x = mitte(b0, b1, stufe(0, 0.8, t)), y = L / 2 - t * L; re.push([x, y]); li.push([-x, y]); }
  const P = re.slice(0, -1).concat(fetzen(b1, -b1, -L / 2, o.zacken || 6, o.tief || 0.13, o.seed || 5), li.slice(0, -1).reverse());
  const k = K.platte([0, m, z0], P, 0.034, 0.012, { woelb: [0.55, 0] }), q = { box: [k.box[0], k.box[1], k.box[2] - 0.2, k.box[3], k.box[4], k.box[5] + 0.2], d: (x, y, z) => k.d(x, y, lage(x, y, z)) };
  const S = F.stueck({ art: 'umhang', k: 0.02, farbe: o.farbe, knochen: 'chest', teil: 'Umhang', wichtig: 1.1, ao: 0.6, grat: 0.4, malen: ([x, y, z], n, c) => { c = n[2] > 0.25 ? lin(o.innen) : mische(c, lin(o.innen), 0.45 * stufe(0.5, -0.4, Math.sin(x * 19 + Math.sin(y * 2.6) * 0.7)) * stufe(B.by, u + 0.2, y)); return mische(c, lin(o.saum || o.innen), 0.7 * stufe(u + 0.34, u + 0.02, y)); } });
  S.dazu(q); if (o.loch) for (const [x, y, r] of o.loch) S.weg(K.ei([x, y, z0 - 0.05], [r, r * 1.5, 0.3]), 0.01);
  if (o.zeichen) { const [Z, y, f, art] = o.zeichen, kk = K.platte([0, y, z0 - 0.1], Z, 0.6, 0.008), dick = K.platte([0, m, z0], P, 0.048, 0.012, { woelb: [0.55, 0] }); F.stueck({ art: art || 'stoff', k: 0.01, farbe: f, knochen: 'chest', teil: 'Umhang', wichtig: 1, ao: 0.5, grat: 0 }).dazu({ box: q.box, d: (x, yy, z) => dick.d(x, yy, lage(x, yy, z)) }).nur(kk, 0.006).nur(K.kasten([0, y, z0 - 0.55], [1, 1, 0.5], 0.01), 0.01); }
  return S;
}
// Fell- oder Haarkranz aus Büscheln: Punkte P, Richtungen D (nach außen), Länge l, Dicke r
export function fell(F, L, o) { const S = F.stueck({ art: 'haar', k: 0.03, wichtig: 1, ...o }); for (const [p, d, l, r] of L) S.dazu(K.kap(p, p.map((v, i) => v + d[i] * l), r, r * 0.12)); return S; }
export function fellkragen(F, o) {
  const B = F.B, L = [], n = o.n || 26; let s = 11; const zu = () => ((s = (s * 16807) % 2147483647) % 1000) / 1000;
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + zu() * 0.15; for (const [q, h, d] of [[1, 0.0, -0.5], [0.82, 0.055, 0.35]]) { const c = Math.cos(a), si = Math.sin(a); L.push([[si * (o.rx || 0.26) * q, B.sy + h, c * (o.rz || 0.15) * q - 0.02], [si * 0.85, d - zu() * 0.4, c * 0.85], (o.l || 0.11) * (0.8 + zu() * 0.5), 0.038]); } }
  return fell(F, L, { knochen: B.kragen, ao: 0.8, ...o }).dazu(K.ring([0, B.sy + 0.01, -0.02], (o.rx || 0.26) * 0.9, 0.05, { s: [1, (o.rz || 0.15) / (o.rx || 0.26)] }));
}

// ---------- Kopf ----------
// Maße für das Gelenk bei Höhe 1,6 (Bau mensch); andere Körper bauen ihn in einem versetzten Raum (F.in). Ernstes Gesicht:
// Brauenwulst, Wangenknochen, kantiger Kiefer, schmale Augen.
export function kopf(F, o) {
  const j = o.kiefer || 1, w = o.wangen === undefined ? 1 : o.wangen, teil = o.teil, S = F.stueck({ art: 'haut', k: 0.05, mischung: 0.02, farbe: o.haut, knochen: 'head', teil, ao: 0.5, fein: 0.0125, wichtig: 1.5, malen: beide(
    ([x, y, z], n, c) => mische(c, lin(o.schatten || 0x8a4a3c), 0.5 * stufe(0.055, 0.02, Math.hypot(Math.abs(x) - 0.072, (y - 1.872) * 1.3)) * stufe(0.1, 0.5, n[2])), // Augenhöhlen
    ([x, y, z], n, c) => mische(c, lin(o.schatten || 0x8a4a3c), 0.35 * stufe(1.8, 1.72, y) * stufe(0.07, 0.12, Math.abs(x)) * w), ...(o.malen ? [o.malen] : [])) });
  S.dazu(K.ei([0, 1.925, -0.015], [0.19, 0.22, 0.22])).dazu(K.ei([0, 1.79, 0.045], [0.138, 0.16, 0.15]))
    .dazu(K.ei([0, 1.676, 0.122], [0.058 * j, 0.045, 0.05])).paar(K.kap([0.12 * j, 1.76, -0.02], [0.05 * j, 1.677, 0.105], 0.05, 0.042))
    .paar(K.ei([0.105, 1.832, 0.122], [0.05, 0.032, 0.055]), { k: 0.035 }).paar(K.kap([0.026, 1.918, 0.196], [0.122, 1.938 + (o.wulst || 0), 0.15], 0.027, 0.02), { k: 0.03 });
  const n = o.nase || 1; S.dazu(K.kap([0, 1.9, 0.2], [0, 1.822, 0.245 + 0.02 * (n - 1)], 0.018 * n, 0.028 * n), { k: 0.022 }).paar(K.ei([0.022 * n, 1.814, 0.218], [0.02 * n, 0.016 * n, 0.022]), { k: 0.012 });
  S.wegPaar(K.ei([0.073, 1.874, 0.226], [0.045, 0.026, 0.05]), 0.028);
  if (o.ohr === 'spitz') S.paar(K.blatt([0.175, 1.85, -0.02], [0.2, 0.05, 0.022], { rot: [0, 0.5, -0.85], woelb: [-3, 0.4], form: [0.8, 1, 0.8, 0.5, 0.22, 0.04] }), { k: 0.03 });
  else if (o.ohr !== null) S.paar(K.ei([0.188, 1.868, -0.02], [0.022, 0.05, 0.034], { rot: [0, 0.35, -0.12] }), { k: 0.02 });
  if (o.narbe) for (const [a, b, d] of o.narbe) S.weg(K.kap(treffer(S, [...a, 2], [0, 0, -1]).p, treffer(S, [...b, 2], [0, 0, -1]).p, d || 0.007, d || 0.007), 0.008, o.narbenfarbe || 0xb0584a);
  if (o.mund !== null) { // Mundwinkel nach unten, Unterlippe darunter
    const m = o.mund || {}, my = m.y || 1.738, mb = m.b || 0.052, P = [-1, -0.5, 0, 0.5, 1].map((t) => treffer(S, [mb * t, my - (m.k === undefined ? 0.012 : m.k) * t * t, 2], [0, 0, -1], 0.003).p);
    F.stueck({ art: 'haut', k: 0.006, farbe: m.farbe || 0x4a1f1c, knochen: 'head', teil, wichtig: 1.2, ao: 0, grat: 0 }).dazu(K.kette(P, [0.003, 0.007, 0.0075, 0.007, 0.003]));
    S.dazu(K.kap([-0.022, my - 0.022, P[2][2] - 0.006], [0.022, my - 0.022, P[2][2] - 0.006], 0.012), { k: 0.012, farbe: m.lippe || o.haut });
  }
  const p = treffer(S, [0.073, 1.874 + (o.augey || 0), 2], [0, 0, -1], 0.012).p;
  F.augenPaar(p, o.auge || [0.041, 0.027, 0.026], { blick: [0.28, 0, 1], lid: o.lid || o.schatten || 0x8a4a3c, sorte: o.sorte || auge(0, 2, 5), kipp: o.kipp || 0.1, teil });
  if (o.braue) { const z = o.zorn === undefined ? 0.018 : o.zorn, d = o.brauer || 0.013, q = (x, y) => treffer(S, [x, y, 2], [0, 0, -1], -0.004).p; F.stueck({ art: 'haar', k: 0.012, farbe: o.braue, knochen: 'head', wichtig: 1.2, ao: 0.3, teil: o.brauenteil || teil }).paar(K.kette([q(0.022, 1.913 - z), q(0.06, 1.932 - z * 0.3), q(0.105, 1.946), q(0.142, 1.932)], [d * 0.9, d * 1.25, d, d * 0.25])); }
  return S;
}
// Tuch oder Metall vor Mund und Nase (Maße des Kopfs): oben schräg geschnitten
export function maske(F, o) {
  const y = o.oben || 1.815, S = F.stueck({ art: 'stoff', k: 0.035, knochen: 'head', wichtig: 1.2, fein: 0.0125, ao: 0.7, ...o });
  S.dazu(K.ei([0, 1.755, 0.045], [0.16, 0.13, 0.172])).dazu(K.ei([0, 1.68, 0.105], [0.09, 0.072, 0.09])).paar(K.kap([0.135, 1.75, -0.02], [0.05, 1.665, 0.1], 0.052, 0.05)).dazu(K.kap([0, 1.83, 0.226], [0, 1.79, 0.247], 0.024, 0.032), { k: 0.03 });
  return S.weg(K.kasten([0, y + 0.5, 0], [1, 0.5, 1], 0.01, { rot: [0.1, 0, 0] }), 0.012);
}
// Federn: L = [[Ansatz, Richtung, Länge, Breite], …], leicht gewölbt
export function federn(F, L, o) { const S = F.stueck({ art: 'blatt', k: 0.006, wichtig: 0.9, grat: 0.5, ...o }); for (const [p, d, l, b] of L) S.dazu(K.blatt(p, [l, b, 0.013], { dir: d, woelb: [0.9, 1.2], form: [0.4, 0.85, 1, 0.9, 0.6, 0.05] })); return S; }
// Weiter Ärmel vom Ellbogen bis über die Hand, innen dunkel
export function trichter(F, o) {
  const B = F.B, a = B.armx(o.von || 0.95), e = B.armx(o.bis || 1.95), r = o.r || 0.08, r2 = o.r2 || 0.165, l = e - a, S = F.stueck({ art: 'stoff', k: 0.03, knochen: B.arm, grat: 0.5, ...o });
  return S.paar(K.dreh([a, B.sy, 0], [[0, 0], [r, 0], [mitte(r, r2, 0.35), l * 0.5], [r2, l], [0, l]], 0.012, { dir: [1, 0, 0], s: [1.15, 0.92] })).paar(K.kap([a - 0.06, B.sy, 0], [a + 0.05, B.sy, 0], r * 0.92, r)).wegPaar(K.dreh([a, B.sy, 0], [[0, l * 0.55], [mitte(r, r2, 0.35) - 0.02, l * 0.6], [r2 - 0.022, l + 0.02], [0, l + 0.02]], 0.01, { dir: [1, 0, 0], s: [1.15, 0.92] }), 0.01, o.innen || 0x0c0a14);
}

// Haare für den Fall, dass statt der eigenen Kopfbedeckung ein Hut aus dem Laden auf dem Kopf sitzt
export function haarkappe(F, farbe, hell, o = {}) {
  return F.stueck({ art: 'haar', k: 0.05, farbe, knochen: 'head', teil: 'NurHut', ohneSchatten: true, malen: wie(hell, 0.2, 0.9), ...o }).dazu(K.ei([0, 1.935, -0.03], [0.21, 0.235, 0.228])).weg(K.ei([0, 1.84, 0.27], [0.175, 0.2, 0.22]), 0.03).weg(K.kasten([0, 1.55, 0], [1, 0.2, 1], 0.02), 0.03);
}
// Strähnen (Bart, Haar): Ketten nebeneinander, unten spitz. L: [Abstand zur Mitte, unteres Ende, Dicke, Vorwölbung]
export function straehnen(S, L, y, z, o = {}) {
  for (const [x, u, r, v = 0.03] of L) for (const s of x ? [1, -1] : [1]) S.dazu(K.kette([[s * x, y, z - x * 0.75], [s * x * 1.12, mitte(y, u, 0.4), z - x * 0.5 + v], [s * x * 0.9 + (o.schwung || 0) * 0.4, mitte(y, u, 0.75), z - x * 0.4 + v], [s * x * 0.7 + (o.schwung || 0), u, z - x * 0.35 - 0.01]], [r * 0.7, r, r * 0.7, 0.006]), { k: o.k || 0.014 });
}
// Geflochtener Zopf entlang der Punkte P (dicht gesetzt): je Glied zwei schräge Lappen, r: Dicke oben und unten
export function zopf(S, P, r, r2, o = {}) {
  P.forEach((p, i) => { const t = i / (P.length - 1), q = mitte(r, r2, t); for (const s of [1, -1]) S.dazu(K.ei([p[0] + s * q * 0.42, p[1] + (s > 0 ? 0 : q * 0.42), p[2]], [q * 0.62, q * 1.02, q * 0.72], { rot: [0, 0, s * 0.75] }), { k: q * 0.16, ...o }); }); return S;
}
// Flaches Zeichen auf einem Stück: von p aus in Richtung r bis zur Oberfläche. R: Wölbung der Stelle
export function aufnaeher(F, S, p, r, umriss, o) {
  const t = treffer(S, p, r), w = -1 / (2 * (o.R || 0.3));
  return F.stueck({ k: 0.006, wichtig: 1, grat: 0, ...o }).dazu(K.platte(t.p, umriss, o.dick || 0.03, 0.008, { nach: t.n, woelb: [w, w] }));
}
// Totenschädel als Verzierung: Mitte p, Größe r, Blick nach n
export function totenkopf(F, p, r, n, o) {
  const l = Math.hypot(...n), z = n.map((v) => v / l), h = Math.abs(z[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0]; let x = [h[1] * z[2] - h[2] * z[1], h[2] * z[0] - h[0] * z[2], h[0] * z[1] - h[1] * z[0]]; const m = Math.hypot(...x); x = x.map((v) => v / m); const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  const q = (a, b, c) => [0, 1, 2].map((i) => p[i] + (x[i] * a + y[i] * b + z[i] * c) * r), S = F.stueck({ art: 'knochen', k: 0.25 * r, farbe: 0xd9cba8, wichtig: 1.1, ao: 0.5, ...o });
  S.dazu(K.ei(q(0, 0.12, 0), [r, r * 0.92, r * 0.95])).dazu(K.ei(q(0, -0.62, 0.22), [r * 0.55, r * 0.42, r * 0.55]));
  for (const s of [1, -1]) S.weg(K.ei(q(0.4 * s, 0.0, 0.86), [r * 0.3, r * 0.3, r * 0.34]), 0.08 * r, 0x1d1418); return S.weg(K.ei(q(0, -0.36, 0.88), [r * 0.13, r * 0.16, r * 0.2]), 0.05 * r, 0x1d1418).weg(K.kasten(q(0, -0.78, 0.8), [r * 0.4, r * 0.06, r * 0.3], 0.02 * r), 0.04 * r, 0x1d1418);
}
// Totenschädel als Kopf (Maße wie kopf(): Gelenk bei 1,6, Oberkante 2,13): Stirnwulst im Zorn, leere Höhlen mit Glut, Zähne.
// an: woran er hängt ({ knochen } oder { gelenk }), kiefer: dasselbe für den Unterkiefer, zahnl: Länge der Zähne
export function schaedel(F, o = {}) {
  const f = o.farbe || 0xcdbd94, d = o.dunkel || 0x4c3d29, tief = 0x0b0806, an = { knochen: 'head', teil: o.teil, ...(o.an || {}) }, uk = o.kiefer ? { ...an, knochen: undefined, ...o.kiefer } : an, l = o.zahnl || 0.05, auf = o.auf || 0;
  // Riss vom Scheitel zur linken Braue, verästelt
  const R = [[[0.03, 2.13], [0.062, 2.06]], [[0.062, 2.06], [0.04, 2.02]], [[0.04, 2.02], [0.085, 1.955]], [[0.062, 2.06], [0.115, 2.035]]].map(([a, b]) => strecke(a, b)), riss = kante(0x1a120c, 0.0075, (x, y, z) => (z < 0 ? 1 : Math.min(...R.map((f) => f(x, y, z)))));
  if (an.gelenk) delete an.knochen; if (uk.gelenk) delete uk.knochen;
  const S = F.stueck({ art: 'knochen', k: 0.032, farbe: f, wichtig: 1.5, fein: 0.014, ao: 0.7, ...an, malen: beide(flecken(d, 0.3, 0.55, 1.05), ([x, y, z], n, c) => mische(c, lin(d), 0.8 * stufe(0.105, 0.05, Math.hypot(Math.abs(x) - 0.08, (y - 1.868) * 1.15)) * stufe(0.1, 0.5, n[2])), ([x, y, z], n, c) => mische(c, lin(0xf0e4c0), 0.45 * stufe(0.2, 0.9, n[1]) * stufe(1.9, 2.05, y)), ...(o.riss === null ? [] : [riss]), ...(o.malen ? [o.malen] : [])) });
  S.dazu(K.ei([0, 1.94, -0.025], [0.2, 0.19, 0.225])).dazu(K.ei([0, 1.835, 0.075], [0.142, 0.1, 0.138])).paar(K.kap([0.095, 1.79, 0.135], [0.185, 1.835, 0.0], 0.036, 0.022)).paar(K.kap([0.018, 1.9, 0.212], [0.165, 1.975, 0.13], 0.037, 0.022), { k: 0.022 }).dazu(K.kasten([0, 1.758, 0.118], [0.078, 0.038, 0.066], 0.03), { k: 0.03 });
  S.wegPaar(K.ei([0.082, 1.863, 0.215], [0.06, 0.043, 0.09], { rot: [0, 0, 0.34] }), 0.012, tief).wegPaar(K.kap([0.009, 1.836, 0.27], [0.026, 1.8, 0.25], 0.011, 0.017), 0.007, tief).wegPaar(K.ei([0.24, 1.9, 0.055], [0.06, 0.075, 0.09]), 0.03);
  const T = F.stueck({ art: 'knochen', k: 0.003, farbe: o.zahn || 0xb8a67e, wichtig: 0.95, grat: 0, ao: 0.5, ...an }), n = o.zaehne || 7; for (let i = 0; i < n; i++) { const t = (i / (n - 1)) * 2 - 1, x = 0.076 * t, z = 0.188 - 0.05 * t * t, e = l * (i === 1 || i === n - 2 ? 1.5 : 1); T.dazu(K.kap([x, 1.742, z], [x * 1.02, 1.738 - e, z + 0.004], 0.0145, 0.005)); }
  const U = F.stueck({ art: 'knochen', k: 0.022, farbe: f, wichtig: 1.1, ao: 0.6, ...uk, malen: beide(flecken(d, 0.3, 0.6, 1.1), unten(d, 1.68, 1.58, 0.6)) }), y = 1.628 - auf; U.paar(K.kette([[0.158, 1.815, -0.01], [0.15, 1.69 - auf * 0.5, 0.02], [0.082, y, 0.13]], [0.026, 0.034, 0.03])).dazu(K.kap([-0.075, y, 0.138], [0.075, y, 0.138], 0.031)).dazu(K.ei([0, y - 0.014, 0.17], [0.05, 0.036, 0.03]));
  const Z = F.stueck({ art: 'knochen', k: 0.003, farbe: o.zahn || 0xb8a67e, wichtig: 0.85, grat: 0, ao: 0.5, ...uk }); for (let i = 0; i < n - 1; i++) { const t = (i / (n - 2)) * 2 - 1, x = 0.066 * t, z = 0.172 - 0.04 * t * t; Z.dazu(K.kap([x, y + 0.02, z], [x, y + 0.026 + l * 0.85, z + 0.004], 0.0135, 0.004)); }
  F.augenPaar([0.082, 1.862, 0.15], o.auge || [0.04, 0.03, 0.03], { blick: [0.12, 0, 1], lid: tief, sorte: o.sorte || auge(2, 2, 6), kipp: 0.36, teil: o.teil, gelenk: an.gelenk, ...(typeof an.knochen === 'object' ? { knochen: an.knochen } : {}) });
  return S;
}

// ---------- Eis (Frostgipfel) ----------
export const EIS = 0x2466a4, EIS2 = 0x092440, EISHELL = 0xb0e8ff, FROSTGLUT = 0x7fe0ff;
// Eis: jede Fläche anders hell, oben Reif
export const eis = (dunkel = EIS2, hell = EISHELL, s = 0.55) => ([x, y, z], n, c) => mische(mische(c, lin(dunkel), 0.6 * stufe(-0.5, 0.7, Math.sin(n[0] * 5 + n[1] * 3 + n[2] * 7 + 1))), lin(hell), s * stufe(0.45, 1, n[1]));
// Kristalle: L = [[Fuß, Richtung, Länge, Halbmesser, Gelenk?], …], am Fuß dunkel, zur Spitze hell. paar: beide Seiten; Figuren mit
// Skelett geben den Knochen in o an
export function kristalle(F, L, o = {}) {
  const S = F.stueck({ art: 'eis', k: 0.003, farbe: EIS, wichtig: 0.9, ao: 0.5, malen: ([x, y, z], n, c) => mische(c, lin(0x1a5a94), 0.5 * stufe(-0.4, 0.8, Math.sin(n[0] * 6 + n[1] * 4 + n[2] * 8))), ...o });
  L.forEach(([p, d, l, r, g], i) => S[o.paar ? 'paar' : 'dazu'](K.kristall(p, [l, r], { dir: d, seed: i + (o.seed || 1), kanten: 5 + (i % 2) }), { farbe: o.fuss || 0x175a9a, farbe2: o.spitze || EISHELL, ...(g ? { gelenk: g } : {}) })); return S;
}
// Kristalle, die auf der Fläche S sitzen: [[Punkt außen, Blick zur Fläche, Richtung, Länge, Halbmesser, Gelenk?], …]
export const eiskamm = (F, S, L, o) => kristalle(F, L.map(([a, r, d, l, w, g]) => { const t = treffer(S, a, r, w * 0.9); return Math.hypot(...t.p) < 6 && [t.p, d, l, w, g]; }).filter(Boolean), o);
