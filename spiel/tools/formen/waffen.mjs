// Arschhero – Waffen der höheren Stufen: Gold, Gift, Blut, Feuer. Stufe 1 ist die Waffe, mit der jeder Held beginnt (helden.mjs). Im
// Spiel heißen sie „waffe_<Held>_<2…5>“; was leuchtet, ist eine eigene Form „waffe_<Held>_<2…5>Glut“, die genau darauf liegt.
//
// Waffenraum: Ursprung in der Faust, +z zur Spitze, x und y quer dazu – wie re(x, y, z) in helden.mjs. Beim Bogen läuft x am Bogen entlang
// und y zeigt in Schussrichtung. Die Formen stehen in der Ruhepose des Helden und hängen an denselben Knochen wie seine erste Waffe.
import { Figur, TAU, lin, zusammen } from './knete.mjs';
import { mische, masse } from './mensch.mjs';
import { plus, punkt, norm, kreuz, zufall, misch } from './beiwerk.mjs';
import { Netz, streifen, bahn, ast, kuppel, brocken, naehen, glaetten, verdecken, grau } from './kopf.mjs';
import { WAFFEN as ERSTE } from './helden.mjs';

const X = [1, 0, 0], Y = [0, 1, 0], Z = [0, 0, 1], BAU = { knight: 'mensch', archer: 'frau', mage: 'mensch', ninja: 'mensch', dwarf: 'zwerg' }, L = (h) => lin(h);

// ---------- Länge ----------
// Keine Waffe ist mehr als ein Viertel länger als die erste ihres Helden (Knauf bis Spitze): z im Waffenraum → z im fertigen Modell.
// Bei Bruno und Kenji rückt die Klinge ein wenig zusammen, bei Grumbel das Stück Stiel zwischen Hand und Knauf
const LAENGE = {
  knight: (z) => (z > 0.15 ? 0.15 + (z - 0.15) * 0.935 : z), ninja: (z) => (z > 0.12 ? 0.12 + (z - 0.12) * 0.965 : z),
  dwarf: (z, stufe) => { const k = stufe > 3 ? 0.12 : 0.08; return z > -0.18 ? z : z < -0.38 ? z + k : -0.18 + (z + 0.18) * (1 - k / 0.2); },
};
function kuerzen(N, held, stufe) {
  const f = LAENGE[held]; if (!f) return N; const K = new Netz();
  K.F = N.F.map((q) => { const p = q.p.map(([x, y, z]) => [x, y, f(z, stufe)]); return { ...q, p, n: norm(kreuz(plus(p[1], p[0], -1), plus(p[2], p[0], -1))) }; }); return K;
}

// ---------- Träger ----------
// Die Waffe eines Helden. Kenji trägt zwei gleiche: Jede Fläche entsteht dann für beide Hände
class Waffe extends Figur {
  constructor(held, stufe, glut) {
    super(`waffe_${held}_${stufe}${glut ? 'Glut' : ''}`, { haut: true, bau: BAU[held] }); this.leuchtet = glut; this.held = held; this.stufe = stufe; this.formen = []; const { re, li } = masse(BAU[held]), gerade = (n) => n;
    this.haende = held === 'archer' ? [['bow', 'Bogen', ([x, y, z]) => li(-x, z, y), ([x, y, z]) => [-x, z, y]]] : [['handslotr', 'Waffe', (p) => re(...p), gerade]]; if (held === 'ninja') this.haende.push(['handslotl', 'Waffe2', (p) => li(...p), gerade]);
    this.stufen = [{ dreiecke: glut ? 200 : 1000 }];
  }
  // N: ein Netz im Waffenraum
  netz(art, N) {
    N = kuerzen(N, this.held, this.stufe);
    for (const [knochen, teil, ort, dreh] of this.haende) {
      const M = N.fertig(180), n = M.P.length / 3; for (let i = 0; i < n * 3; i += 3) { M.P.set(ort([M.P[i], M.P[i + 1], M.P[i + 2]]), i); M.N.set(dreh([M.N[i], M.N[i + 1], M.N[i + 2]]), i); }
      this.formen.push(Object.assign(M, { art, teil, U: null, G: new Int32Array(n), W: new Float32Array(n), gelenke: [null], knochen: [knochen], K: new Float32Array(n).fill(1) }));
    }
    return this;
  }
  bauen([{ dreiecke }]) {
    const A = this.formen.concat(this.fest), d = A.reduce((s, m) => s + m.I.length / 3, 0); if (d > dreiecke) throw new Error(`${this.id}: ${d} Dreiecke, erlaubt sind ${dreiecke}`);
    const M = zusammen(A); return [this.leuchtet ? M : verdecken(M, { kopf: false, kraft: 0.55, weit: 0.1 })];
  }
}
// Ein Paar: die Waffe T und ihre Glut R. heiss, rand: Farben der Glut
const paar = (held, stufe, heiss, rand) => { const T = new Waffe(held, stufe), R = new Waffe(held, stufe, true); R.heiss = L(heiss); R.rand = L(rand); return [T, R]; };

// ---------- Platten ----------
// Ebenen, in denen eine Platte liegt: ort(a, b, h), h ist die Höhe über der Mitte
const FLACH = (a, b, h) => [a, h, b], HOCH = (a, b, h) => [h, a, b], BOGEN = (a, b, h) => [a, b, h];
const kreuz2 = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), inhalt = (P) => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
// Ohren abschneiden: einfaches Vieleck (gegen den Uhrzeiger) in Dreiecke zerlegen
function zerlegen(P) {
  const I = P.map((_, i) => i), D = []; let halt = 0;
  while (I.length > 3) {
    let gut = -1, mass = -1; for (let k = 0; k < I.length; k++) { const a = P[I[(k + I.length - 1) % I.length]], b = P[I[k]], c = P[I[(k + 1) % I.length]], f = kreuz2(a, b, c); if (f < 1e-9) continue; if (I.some((i) => { const p = P[i]; return p !== a && p !== b && p !== c && kreuz2(a, b, p) >= -1e-10 && kreuz2(b, c, p) >= -1e-10 && kreuz2(c, a, p) >= -1e-10; })) continue; const l = Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(c[0] - b[0], c[1] - b[1]), Math.hypot(a[0] - c[0], a[1] - c[1])), q = f / (l * l); if (q > mass) { mass = q; gut = k; } }
    if (gut < 0 || halt++ > 400) throw new Error('Platte: das innere Vieleck schneidet sich selbst bei ' + JSON.stringify(I.map((i) => P[i].slice(0, 2).map((v) => +v.toFixed(3)))));
    D.push([I[(gut + I.length - 1) % I.length], I[gut], I[(gut + 1) % I.length]]); I.splice(gut, 1);
  }
  D.push(I); return D;
}
// Ecken um w nach innen rücken. Ein Punkt kann [a, b, { w }] eine eigene Breite nennen
const einwaerts = (P, w) => P.map((p, i) => {
  const n = P.length, a = P[(i + n - 1) % n], c = P[(i + 1) % n], e = [p[0] - a[0], p[1] - a[1]], f = [c[0] - p[0], c[1] - p[1]], le = Math.hypot(...e) || 1, lf = Math.hypot(...f) || 1, m = [-e[1] / le - f[1] / lf, e[0] / le + f[0] / lf], q = (m[0] * m[0] + m[1] * m[1]) / 2, b = ((p[2] && p[2].w) || w) / Math.max(0.3, q); return [p[0] + m[0] * b, p[1] + m[1] * b, p[2]];
});
// Eine Platte mit angeschliffenem Rand. P: Umriss [[a, b, { z: Spitze eines Zahns (ohne eigene Fase), w, d }], …] · w: Breite der Fase · d: halbe Dicke, Zahl
// oder d(a, b) · hart: die Fasen beider Seiten haben eigene Normalen, der Rand fängt dann kein Randlicht (Schlacke bleibt schwarz) · farbe: { s: Schneide, f: Fase, g: Fläche } oder farbe(a, b, 's' | 'f' | 'g')
function platte(N, P, { w = 0.022, d = 0.018, ort = FLACH, farbe, hart = false }) {
  if (inhalt(P) < 0) P = P.slice().reverse(); const E = einwaerts(P, w), n = P.length, zahn = (i) => P[i][2] && P[i][2].z, dicke = (p) => (p[2] && p[2].d) || (typeof d === 'function' ? d(p[0], p[1]) : d), F = (p, k) => (typeof farbe === 'function' ? farbe(p[0], p[1], k) : farbe[k]), achse = plus(ort(0, 0, 1), ort(0, 0, 0), -1), innen = []; E.forEach((_, i) => { if (!zahn(i)) innen.push(i); });
  const J = innen.map((i) => E[i]), D = zerlegen(J);
  for (const s of [1, -1]) {
    const von = N.F.length, aus = achse.map((v) => v * s), o = (i) => ort(P[i][0], P[i][1], 0), h = (i) => ort(E[i][0], E[i][1], dicke(E[i]) * s);
    for (let k = 0; k < innen.length; k++) {
      const i = innen[k], j = innen[(k + 1) % innen.length], z = [], fi = F(E[i], 'f'), fj = F(E[j], 'f'); for (let q = (i + 1) % n; q !== j; q = (q + 1) % n) z.push(q);
      if (!z.length) N.flaeche([o(i), o(j), h(j), h(i)], [F(P[i], 's'), F(P[j], 's'), fj, fi], aus);
      else { const K = [i, ...z, j], m = Math.floor(K.length / 2); for (let q = 0; q < K.length - 1; q++) N.flaeche([o(K[q]), o(K[q + 1]), q < m ? h(i) : h(j)], [F(P[K[q]], 's'), F(P[K[q + 1]], 's'), q < m ? fi : fj], aus); N.flaeche([h(i), o(K[m]), h(j)], [fi, F(P[K[m]], 's'), fj], aus); }
    }
    const flach = N.F.length; for (const t of D) N.flaeche(t.map((k) => h(innen[k])), t.map((k) => F(J[k], 'g')), aus);
    for (let k = flach; k < N.F.length; k++) N.F[k].s = s * 2; if (hart) for (let k = von; k < flach; k++) N.F[k].s = s;
  }
  return N;
}
// Rechte Hälfte von unten nach oben (a ≥ 0) zu einem ganzen Umriss spiegeln
const spiegeln = (H) => H.concat(H.filter((p) => p[0] > 1e-6).reverse().map(([a, b, o]) => [-a, b, o]));
// Schollen: Ecken V, Vielecke S [[Namen], …]; zwischen ihnen bleibt ein Spalt von 2 · g. o(i): eigene Angaben je Scholle
function schollen(N, V, S, g, o) { S.forEach((s, i) => { let P = s.split(' ').map((k) => V[k]); if (inhalt(P) < 0) P = P.reverse(); platte(N, einwaerts(P, g), { hart: true, ...(typeof o === 'function' ? o(i) : o) }); }); return N; }

// ---------- Glut ----------
// Rinne auf beiden Seiten einer Platte: Linie P [[a, b, Breite], …], d: Höhe der Fläche. Darunter kommt auf T eine dunkle Kerbe. kalt: wie weit die Enden erloschen sind
function rinne([T, R], P, { d = 0.018, ort = FLACH, art = 'eisen', h = 0.006, breit = 1.9, kerbe = 0.012, kalt = 1, seiten = [1, -1], dunkel = 0x060405 } = {}) {
  const m = P.length - 1, achse = plus(ort(0, 0, 1), ort(0, 0, 0), -1), D = (a, b) => (typeof d === 'function' ? d(a, b) : d), A = new Netz(), B = new Netz();
  for (const s of seiten) { const n = achse.map((v) => v * s), Q = P.map(([a, b, w]) => [ort(a, b, D(a, b) * s), w]); if (art) streifen(Q.map(([p, w], i) => [p, w * breit + (i === 0 || i === m ? kerbe : 0)]), n, h * 0.45, () => L(dunkel), A); streifen(Q, n, h, (i) => mische(R.heiss, R.rand, (i === 0 || i === m ? kalt : 0)), B); }
  if (art) T.netz(art, A); R.netz('glut', B);
}
// Einlage aus Metall auf beiden Seiten
function einlage(N, P, { d = 0.018, ort = FLACH, h = 0.004, farbe, seiten = [1, -1] }) { const achse = plus(ort(0, 0, 1), ort(0, 0, 0), -1), D = (a, b) => (typeof d === 'function' ? d(a, b) : d); for (const s of seiten) streifen(P.map(([a, b, w]) => [ort(a, b, D(a, b) * s), w]), achse.map((v) => v * s), h, (i) => (Array.isArray(farbe[0]) ? farbe[i % farbe.length] : farbe), N); return N; }
// Raute, Auge: gewölbt auf beiden Seiten. K: Ecken [[a, b], …] um die Mitte m
function linse(N, m, K, hoch, { d = 0.018, ort = FLACH, mitte, rand, seiten = [1, -1] }) { const achse = plus(ort(0, 0, 1), ort(0, 0, 0), -1); for (const s of seiten) K.forEach((k, i) => { const q = K[(i + 1) % K.length]; N.flaeche([ort(m[0], m[1], (d + hoch) * s), ort(m[0] + k[0], m[1] + k[1], d * s), ort(m[0] + q[0], m[1] + q[1], d * s)], [mitte, rand, rand], achse.map((v) => v * s)); }); return N; }
const raute = (a, b) => [[a, 0], [0, b], [-a, 0], [0, -b]], rund = (a, b, n, w = 0) => Array.from({ length: n }, (_, i) => [Math.cos(w + (i / n) * TAU) * a, Math.sin(w + (i / n) * TAU) * b]);
// Tropfen an der Stelle p, er hängt in Richtung d
const tropfen = (N, p, d, r, l, oben, unten) => { d = norm(d); const u = norm(kreuz(Math.abs(d[1]) > 0.9 ? X : Y, d)), v = kreuz(d, u), ring = (t, q) => Array.from({ length: 5 }, (_, i) => { const w = (i / 5) * TAU; return plus(plus(plus(p, d, l * t), u, Math.cos(w) * q), v, Math.sin(w) * q); }); return N.schlauch([[p], ring(0.66, r), [plus(p, d, l)]], (i) => (i === 1 ? unten : oben)); };

// ---------- Schäfte ----------
// Gedrechseltes längs der Waffe: S [[z, r, Farbe, { x, y, px, py }], …]; die Enden sind zu
function stange(N, S, ecken, roll = 0, ort = (p) => p) {
  const E = S.map(([z, r, , o = {}]) => (r < 1e-5 ? [ort([o.x || 0, o.y || 0, z])] : Array.from({ length: ecken }, (_, i) => { const w = roll + (i / ecken) * TAU; return ort([(o.x || 0) + Math.cos(w) * r * (o.px || 1), (o.y || 0) + Math.sin(w) * r * (o.py || 1), z]); })));
  N.schlauch(E, (i) => S[i][2]); const v = Math.sign(S[S.length - 1][0] - S[0][0]), o = ort([0, 0, 0]); // v: Die Deckel schauen nach außen, auch wenn S rückwärts läuft
  for (const [i, d] of [[0, -v], [S.length - 1, v]]) if (S[i][1] > 1e-5) N.flaeche(E[i], grau(S[i][2], 0.6), plus(ort([0, 0, d]), o, -1)); return N;
}
const LAENGS = ([x, y, z]) => [z, x, y]; // Gedrechseltes längs des Bogens
// Stichblatt: flacher Stern quer zur Waffe auf der Höhe z, P: Ecken [[x, y], …]
function scheibe(N, z, P, dick, mitte, rand) { for (const s of [1, -1]) P.forEach((p, i) => { const q = P[(i + 1) % P.length]; N.flaeche([[0, 0, z + dick * s], [...p, z], [...q, z]], [mitte, rand, rand], [0, 0, s]); }); return N; }
// Mittellinie in einer Ebene: at(t, o) ist die Stelle t (0…1), um o nach links der Laufrichtung gerückt
const kurve = (Q) => { const B = bahn(Q.map(([a, b]) => [a, b, 0]), 60); return (t, o = 0, w) => { const x = Math.min(59.999, Math.max(0, t * 60)), i = Math.floor(x), p = misch(B[i].p, B[i + 1].p, x - i), d = misch(B[i].d, B[i + 1].d, x - i); return [p[0] - d[1] * o, p[1] + d[0] * o, w]; }; };
// Gewickelter Griff: Wülste im Wechsel hell und dunkel
const wickel = (z0, z1, r, n, hell, dunkel) => Array.from({ length: n * 2 + 1 }, (_, i) => [z0 + ((z1 - z0) * i) / (n * 2), r * (i % 2 ? 1.1 : 0.94), i % 2 ? hell : dunkel]);

// ---------- Farben ----------
const GOLD = { stahl: { s: L(0x8d8a90), f: L(0x3b3943), g: L(0x17161c) }, gold: { s: L(0xf0cf7c), f: L(0xc08f38), g: L(0x8a5f20) }, hell: L(0xe6bd62), tief: L(0x5c3c12), leder: L(0x1d1517), wulst: L(0x3c2b2a) };
const GIFT = { eisen: { s: L(0x93a083), f: L(0x414b3e), g: L(0x1b211b) }, knochen: [L(0x4c3d28), L(0xa8966a), L(0xe6dab2)], bein: L(0xb6a67a), beinTief: L(0x66553a), leder: L(0x1c2018), wulst: L(0x38402c), heiss: 0x8cff30, rand: 0x1f7a08 };
const BLUT = { eisen: { s: L(0x9a6a66), f: L(0x46262a), g: L(0x1b1013) }, dorn: [L(0x1d1114), L(0x3a1c20), L(0xb0685c)], leder: L(0x1a0d10), wulst: L(0x4a161c), heiss: 0xe80a20, rand: 0x7a0210, auge: L(0xff6a50) };
const FEUER = { heiss: { s: L(0xd2480a), f: L(0x38201a), g: L(0x171010) }, dorn: [L(0x26201f), L(0x3a2620), L(0xff5a10)], eisen: L(0x26201f), warm: L(0x43302a), leder: L(0x171010), wulst: L(0x3a201a), lava: 0xff8a1c, rand: 0xd82a02, verlauf: (R) => ({ s: R.rand, f: R.heiss, g: R.heiss }) };

const SPITZ = { z: 1 };

// ========== Bruno: Schwerter ==========
// Die Klinge liegt in x, ihre Flächen zeigen nach ±y
const KNIGHT = {
  // Gold: schmale schwarze Klinge, die sich vor der Spitze weitet; Parierhaken, Schwingen als Stange
  2() {
    const P = paar('knight', 2, 0xd89020, 0x6a3a06), [T, R] = P, S = new Netz(), A = new Netz(), K = new Netz(), d = (a, z) => 0.021 - 0.009 * Math.max(0, (z - 0.3) / 1.45);
    platte(S, spiegeln([[0, 0.17], [0.058, 0.17], [0.06, 0.29], [0.165, 0.42, SPITZ], [0.066, 0.425], [0.07, 0.8], [0.098, 1.2], [0.112, 1.34], [0.072, 1.53], [0, 1.745]]), { w: 0.026, d, farbe: GOLD.stahl }); T.netz('eisen', S);
    platte(A, spiegeln([[0, 0.1], [0.11, 0.105], [0.235, 0.15], [0.335, 0.285, SPITZ], [0.225, 0.222], [0.2, 0.3, SPITZ], [0.13, 0.2], [0.06, 0.235], [0, 0.215]]), { w: 0.024, d: 0.036, farbe: GOLD.gold });
    for (const s of [1, -1]) einlage(A, [[0.027 * s, 0.34, 0.012], [0.03 * s, 0.8, 0.012], [0.056 * s, 1.24, 0.014], [0.06 * s, 1.34, 0.014], [0.034 * s, 1.5, 0.012], [0, 1.62, 0.008]], { d, farbe: GOLD.hell });
    stange(A, [[-0.34, 0, GOLD.hell], [-0.25, 0.046, GOLD.gold.f], [-0.215, 0.05, GOLD.hell], [-0.18, 0.026, GOLD.tief], [-0.15, 0.032, GOLD.hell], [-0.135, 0.026, GOLD.tief]], 6); T.netz('gold', A);
    stange(K, wickel(-0.14, 0.11, 0.026, 4, GOLD.wulst, GOLD.leder), 6); T.netz('leder', K);
    for (const [z, l] of [[0.5, 0.07], [0.7, 0.07], [0.9, 0.075], [1.1, 0.08], [1.3, 0.09]]) R.netz('glut', linse(new Netz(), [0, z], raute(0.014 + (z - 0.5) * 0.012, l), 0.004, { d: d(0, z) + 0.002, mitte: R.heiss, rand: R.rand }));
    R.netz('glut', linse(new Netz(), [0, 0.165], raute(0.032, 0.036), 0.016, { d: 0.036, mitte: R.heiss, rand: R.rand })); return P;
  },
  // Gift: zerfressenes Eisen mit gespaltener Spitze, an einer Seite Reißzähne; Hauer als Stange
  3() {
    const P = paar('knight', 3, GIFT.heiss, GIFT.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz(), d = 0.02;
    platte(S, [[-0.07, 0.16], [0.07, 0.16], [0.078, 0.4], [0.05, 0.47], [0.084, 0.55], [0.088, 0.72], [0.04, 0.8], [0.06, 0.88], [0.098, 0.93], [0.106, 1.12], [0.066, 1.19], [0.104, 1.28], [0.128, 1.42], [0.118, 1.6, SPITZ], [0.062, 1.46], [0.012, 1.34, { w: 0.016 }], [-0.03, 1.48], [-0.05, 1.74, SPITZ], [-0.108, 1.44], [-0.1, 1.1], [-0.082, 0.7]], { w: 0.022, d, farbe: GIFT.eisen }); T.netz('eisen', S);
    for (const [z, l] of [[0.42, 0.11], [0.58, 0.135], [0.75, 0.145], [0.92, 0.15], [1.09, 0.14], [1.25, 0.12]]) { const x = -0.055 - (z - 0.4) * 0.03; ast(B, [[x, 0, z], [x - l * 0.62, 0, z + 0.03], [x - l, 0, z + 0.14]], 0.046, GIFT.knochen, { ecken: 4, n: 2, roll: TAU / 8 }); }
    for (const s of [1, -1]) { ast(B, [[0.02 * s, 0, 0.14], [0.17 * s, 0, 0.13], [0.265 * s, 0, 0.23], [0.25 * s, 0, 0.4]], 0.052, GIFT.knochen, { ecken: 6, n: 4, voll: 0.75 }); ast(B, [[0.1 * s, 0, 0.13], [0.165 * s, 0, 0.085], [0.19 * s, 0, 0.02]], 0.03, GIFT.knochen, { ecken: 4, n: 2 }); }
    stange(B, [[-0.27, 0.02, GIFT.beinTief], [-0.245, 0.05, GIFT.bein], [-0.2, 0.046, GIFT.bein], [-0.165, 0.024, GIFT.beinTief], [-0.14, 0.03, GIFT.bein]], 6); for (const s of [1, -1]) ast(B, [[0.03 * s, 0, -0.24], [0.075 * s, 0, -0.27], [0.07 * s, 0, -0.34]], 0.02, GIFT.knochen, { ecken: 4, n: 2 }); T.netz('knochen', B);
    stange(K, wickel(-0.15, 0.11, 0.026, 4, GIFT.wulst, GIFT.leder), 6); T.netz('leder', K);
    rinne(P, [[0, 0.26, 0.022], [-0.016, 0.45, 0.036], [0.01, 0.62, 0.024], [-0.018, 0.82, 0.044], [0.006, 1.0, 0.026], [0, 1.22, 0.05], [-0.052, 1.42, 0.03], [-0.056, 1.58, 0]], { d }); rinne(P, [[0.008, 1.23, 0.03], [0.07, 1.34, 0.032], [0.098, 1.48, 0]], { d, kalt: 0 }); rinne(P, [[0, 0.6, 0.02], [0.052, 0.66, 0]], { d, kalt: 0 }); rinne(P, [[0, 1.02, 0.02], [0.062, 1.06, 0]], { d, kalt: 0 });
    for (const [p, r, l] of [[[0.25, 0, 0.4], 0.02, 0.085], [[-0.25, 0, 0.4], 0.02, 0.085], [[0.118, 0, 1.585], 0.02, 0.09]]) R.netz('glut', tropfen(new Netz(), plus(p, Z, -0.02), Z, r, l, R.rand, R.heiss)); return P;
  },
  // Blut: geflammte Klinge, aus deren Wellen Dornen nach hinten wachsen; ein Auge sitzt in der Stange
  4() {
    const P = paar('knight', 4, BLUT.heiss, BLUT.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz(), d = 0.02, m = (z) => 0.03 * Math.sin((z - 0.2) * 9.2) * Math.min(1, (z - 0.15) * 3), w = (z) => 0.066 + 0.016 * Math.sin(z * 4);
    const re = [[0.06, 0.16]], li = [[-0.06, 0.16]]; for (const [z, s] of [[0.38, 1], [0.72, -1], [1.06, 1], [1.4, -1]]) { const A = s > 0 ? re : li, C = s > 0 ? li : re, x = m(z), b = w(z); A.push([x + s * b, z - 0.075], [x + s * (b + 0.105), z - 0.135, SPITZ], [x + s * (b + 0.022), z + 0.05]); C.push([x - s * b * 0.86, z]); }
    re.push([0.055, 1.56]); li.push([-0.03, 1.57]); platte(S, [...re, [0.07, 1.745], ...li.reverse()], { w: 0.022, d, farbe: BLUT.eisen }); T.netz('eisen', S);
    for (const s of [1, -1]) { ast(B, [[0.03 * s, 0, 0.13], [0.16 * s, 0, 0.1], [0.27 * s, 0, 0.16], [0.3 * s, 0, 0.33]], 0.05, BLUT.dorn, { ecken: 5, n: 4, voll: 0.8 }); ast(B, [[0.12 * s, 0, 0.11], [0.2 * s, 0, 0.08], [0.255 * s, 0, 0.0]], 0.032, BLUT.dorn, { ecken: 4, n: 2 }); ast(B, [[0.06 * s, 0, 0.15], [0.115 * s, 0, 0.24], [0.1 * s, 0, 0.36]], 0.03, BLUT.dorn, { ecken: 4, n: 2 }); }
    stange(B, [[0.085, 0.03, BLUT.dorn[1]], [0.1, 0.05, BLUT.dorn[1]], [0.15, 0.058, BLUT.eisen.f], [0.2, 0.05, BLUT.dorn[1]], [0.225, 0.02, BLUT.dorn[0]]], 6); stange(B, [[-0.34, 0, BLUT.dorn[2]], [-0.22, 0.036, BLUT.dorn[1]], [-0.19, 0.046, BLUT.eisen.f], [-0.155, 0.028, BLUT.dorn[0]]], 5); for (const s of [1, -1]) ast(B, [[0.03 * s, 0, -0.2], [0.085 * s, 0, -0.23], [0.09 * s, 0, -0.31]], 0.022, BLUT.dorn, { ecken: 4, n: 2 }); T.netz('panzer', B);
    stange(K, wickel(-0.16, 0.09, 0.027, 4, BLUT.wulst, BLUT.leder), 6); T.netz('leder', K);
    const at = (z, x = 0) => [m(z) + x, z]; rinne(P, [[...at(0.25), 0.03], [...at(0.42), 0.024], [...at(0.58), 0.03], [...at(0.76), 0.022], [...at(0.94), 0.028], [...at(1.12), 0.02], [...at(1.3), 0.024], [...at(1.48), 0.014], [0.045, 1.62, 0]], { d, kalt: 0 });
    for (const [z, s] of [[0.38, 1], [0.72, -1], [1.06, 1], [1.4, -1]]) rinne(P, [[...at(z + 0.06), 0.016], [...at(z - 0.02, s * 0.045), 0.013], [...at(z - 0.09, s * 0.1), 0]], { d, kalt: 0, h: 0.0055 });
    R.netz('glut', linse(new Netz(), [0, 0.152], rund(0.046, 0.027, 6), 0.016, { d: 0.052, mitte: BLUT.auge, rand: R.heiss })); return P;
  },
  // Feuer: eine breite Tafel aus geborstener Schlacke mit Flammenzungen am Rand, zwischen den Schollen steht die Lava
  5() {
    const P = paar('knight', 5, FEUER.lava, FEUER.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz();
    const V = { a: [-0.1, 0.16], b: [0.09, 0.16], c: [0.13, 0.4], c1: [0.255, 0.69, SPITZ], d: [0.155, 0.64], e: [0.175, 0.98], e1: [0.305, 1.33, SPITZ], f: [0.19, 1.25], g: [0.2, 1.43], i: [0.08, 1.755], i2: [-0.07, 1.64, SPITZ], j: [-0.11, 1.42], k1: [-0.29, 1.53, SPITZ], k: [-0.205, 1.2], l: [-0.175, 0.97], m1: [-0.31, 1.06, SPITZ], m: [-0.18, 0.74], n: [-0.15, 0.5], o1: [-0.27, 0.58, SPITZ], o: [-0.135, 0.3], p: [0.03, 0.3], q: [-0.05, 0.56], r: [0.06, 0.77], s: [-0.07, 0.99], t: [0.05, 1.2], u: [-0.02, 1.45] };
    const M = [['a b c p o', 0.036], ['c c1 d r q p', 0.041], ['o p q n o1', 0.034], ['n q r s l m1 m', 0.04], ['d e s r', 0.034], ['e e1 f t s', 0.04], ['l s t u j k1 k', 0.035], ['f g i u t', 0.03], ['j u i2', 0.024]];
    schollen(S, V, M.map((q) => q[0]), 0.0095, (i) => ({ w: 0.021, d: M[i][1], farbe: FEUER.heiss })); T.netz('fels', S);
    R.netz('glut', platte(new Netz(), einwaerts('a b c d e f g i u j k l m n o'.split(' ').map((q) => V[q].slice(0, 2)), 0.014), { w: 0.07, d: 0.02, farbe: FEUER.verlauf(R) }));
    for (const s of [1, -1]) { ast(B, [[0.04 * s, 0, 0.13], [0.2 * s, 0, 0.09], [0.31 * s, 0, 0.17], [0.34 * s, 0, 0.34]], 0.062, FEUER.dorn, { ecken: 5, n: 4, voll: 0.7 }); ast(B, [[0.13 * s, 0, 0.1], [0.21 * s, 0, 0.065], [0.255 * s, 0, -0.01]], 0.038, FEUER.dorn, { ecken: 4, n: 2 }); }
    stange(B, [[0.07, 0.03, FEUER.eisen], [0.095, 0.06, FEUER.warm], [0.17, 0.066, FEUER.eisen], [0.2, 0.05, FEUER.warm]], 6); stange(B, [[-0.33, 0.012, FEUER.dorn[2]], [-0.28, 0.05, FEUER.warm], [-0.22, 0.056, FEUER.eisen], [-0.17, 0.03, FEUER.eisen]], 5); T.netz('fels', B);
    stange(K, wickel(-0.17, 0.08, 0.028, 4, FEUER.wulst, FEUER.leder), 6); T.netz('leder', K);
    for (const L of [[[-0.15, 0.78, 0.012], [-0.09, 0.84, 0.016], [-0.12, 0.93, 0]], [[-0.14, 1.28, 0.012], [-0.07, 1.25, 0.018], [-0.06, 1.14, 0.0]], [[0.15, 1.34, 0.012], [0.09, 1.42, 0.018], [0.1, 1.54, 0]]]) rinne(P, L, { d: 0.0405, art: null, h: 0.003, kalt: 0 });
    R.netz('glut', linse(new Netz(), [0, 0.135], raute(0.04, 0.034), 0.014, { d: 0.058, mitte: R.heiss, rand: R.rand })); return P;
  },
};

// ========== Lyra: Bögen ==========
// Die Sehne bleibt, wo sie ist: Ihre Enden liegen bei x = ±0,820, y = −0,242, dort müssen die Wurfarme sein. at(t, o): o > 0 zur Schussrichtung
const sehne = (T) => { for (const f of ERSTE.archer0().fest) T.fest.push(f); };
// Der untere Wurfarm ist hinter der Sehne kürzer: Im Stehen hängt der Bogen bis dicht über den Boden
const arme = (fn, roh) => { for (const s of [1, -1]) fn(s, (p) => [(!roh && s < 0 && p[0] > 0.82 ? 0.82 + (p[0] - 0.82) * 0.42 : p[0]) * s, p[1], p[2]]); };
const ARCHER = {
  // Gold: geschwungene schwarze Klingen mit goldenen Federn, die Enden schlagen nach vorn um
  2() {
    const P = paar('archer', 2, 0xd89020, 0x6a3a06), [T, R] = P, S = new Netz(), A = new Netz(), K = new Netz(), d = 0.022, Q = [[0.05, 0.014], [0.28, 0.022], [0.48, -0.065], [0.66, -0.178], [0.82, -0.225]], oben = kurve([...Q, [0.96, -0.165], [1.06, -0.02], [1.09, 0.15]]), unten = kurve([...Q, [0.915, -0.175], [0.95, -0.06], [0.925, 0.08]]), n = 4 / 7;
    arme((s, m) => {
      const at = s > 0 ? oben : unten;
      platte(S, [[0, -0.036], [0.16, -0.036], [0.3, -0.038], [0.44, -0.034], [n, -0.028], [0.72, -0.03], [0.86, -0.026], [1, 0], [0.86, 0.03], [0.72, 0.036], [n, 0.034], [0.44, 0.044], [0.3, 0.05], [0.16, 0.044], [0, 0.036]].map(([t, o]) => m(at(t, o, t === 1 ? SPITZ : undefined))), { w: 0.018, d, ort: BOGEN, farbe: GOLD.stahl });
      platte(A, [[0.12, 0.022], [0.3, 0.02], [0.46, 0.014], [0.6, 0.02, SPITZ], [0.47, 0.06], [0.52, 0.135, SPITZ], [0.37, 0.085], [0.37, 0.19, SPITZ], [0.22, 0.09], [0.12, 0.055]].map(([t, o, z]) => m(at(t, o, z))), { w: 0.015, d: 0.031, ort: BOGEN, farbe: GOLD.gold });
      platte(A, [[n - 0.035, -0.036], [n + 0.035, -0.036], [n + 0.045, 0.04], [n - 0.045, 0.04]].map(([t, o]) => m(at(t, o))), { w: 0.012, d: 0.03, ort: BOGEN, farbe: GOLD.gold });
      platte(A, [[0.8, -0.034], [0.9, -0.028], [1, 0], [0.9, 0.034], [0.82, 0.05], [0.84, 0]].map(([t, o]) => m(at(t, o, t === 1 ? SPITZ : undefined))), { w: 0.014, d: 0.028, ort: BOGEN, farbe: GOLD.gold });
      einlage(A, [0.08, 0.2, 0.32, 0.44, 0.52].map((t) => [...m(at(t, -0.018)).slice(0, 2), 0.01]), { d, ort: BOGEN, farbe: GOLD.hell }); einlage(A, [0.62, 0.7, 0.79].map((t) => [...m(at(t, 0)).slice(0, 2), 0.011]), { d, ort: BOGEN, farbe: GOLD.hell });
      for (const [t, l] of [[0.2, 0.04], [0.32, 0.04], [0.43, 0.034]]) { const c = at(t, t > 0.4 ? 0.036 : 0.048), q = at(t + 0.02, 0.05), e = Math.atan2(q[1] - c[1], q[0] - c[0]), r = ([a, b]) => [(a * Math.cos(e) - b * Math.sin(e)) * s, a * Math.sin(e) + b * Math.cos(e)]; R.netz('glut', linse(new Netz(), m(c).slice(0, 2), raute(l, 0.013).map(r), 0.005, { d: 0.032, ort: BOGEN, mitte: R.heiss, rand: R.rand })); }
      stange(A, [[0.085 * s, 0.05, GOLD.tief], [0.1 * s, 0.054, GOLD.hell], [0.125 * s, 0.044, GOLD.tief]], 6, 0, (p) => plus(LAENGS(p), Y, 0.01));
    }, true);
    T.netz('eisen', S); T.netz('gold', A); stange(K, wickel(-0.09, 0.09, 0.042, 4, GOLD.wulst, GOLD.leder), 6, 0, (p) => plus(LAENGS(p), Y, 0.01)); T.netz('leder', K); sehne(T); return P;
  },
  // Gift: ein Rückgrat, aus dem nach vorn Rippen wachsen; im Mark steht das Gift
  3() {
    const P = paar('archer', 3, GIFT.heiss, GIFT.rand), [T, R] = P, B = new Netz(), K = new Netz(), d = 0.026, at = kurve([[0.05, 0.012], [0.25, 0.03], [0.46, -0.05], [0.65, -0.17], [0.82, -0.222], [0.97, -0.19], [1.1, -0.06]]), n = 4 / 6, F = { s: L(0xddd0a4), f: GIFT.bein, g: L(0x5f5138) };
    arme((s, m) => {
      const oben = [], unten = []; for (const [t, l] of [[0.13, 0.15], [0.27, 0.21], [0.41, 0.2], [0.55, 0.155], [0.69, 0.11], [0.83, 0.075]]) { oben.push([t - 0.055, 0.026], [t + 0.0, 0.044], [t + 0.075, l, SPITZ], [t + 0.052, 0.036]); unten.push([t - 0.045, -0.026], [t + 0.015, -0.042]); }
      platte(B, [[0, -0.03], ...unten, [0.91, -0.022], [1, 0, SPITZ], ...oben.reverse(), [0, 0.03]].map(([t, o, z]) => m(at(t, o, z))), { w: 0.017, d, ort: BOGEN, farbe: F });
      const l = [0.06, 0.14, 0.24, 0.34, 0.44, 0.54, n, 0.78, 0.9].map((t, i) => [...m(at(t, i % 2 ? 0.006 : -0.004)).slice(0, 2), i === 8 ? 0 : i % 2 ? 0.026 : 0.014]); rinne(P, l, { d, ort: BOGEN, art: 'knochen', kalt: 0 });
      for (const [t, l, q] of [[0.345, 0.21, 0.09], [0.625, 0.155, 0.075]]) { const a = at(t - 0.02, l - 0.05), b = at(t, l), v = m([b[0] - a[0], b[1] - a[1]]); R.netz('glut', tropfen(new Netz(), plus([...m(b).slice(0, 2), 0], [v[0], v[1], 0], -0.3), [v[0], v[1], 0], 0.019, q, R.rand, R.heiss)); }
      ast(B, [[0.1 * s, 0.03, 0], [0.13 * s, 0.1, 0], [0.11 * s, 0.17, 0]], 0.026, GIFT.knochen, { ecken: 4, n: 2 }); stange(B, [[0.08 * s, 0.03, GIFT.beinTief], [0.1 * s, 0.055, GIFT.bein], [0.13 * s, 0.034, GIFT.beinTief]], 6, 0, (p) => plus(LAENGS(p), Y, 0.01));
    });
    T.netz('knochen', B); stange(K, wickel(-0.09, 0.09, 0.041, 4, GIFT.wulst, GIFT.leder), 6, 0, (p) => plus(LAENGS(p), Y, 0.01)); T.netz('leder', K); sehne(T); return P;
  },
  // Blut: dornige Ranken aus dunklem Eisen; die Enden gabeln sich in eine Sichel nach hinten und eine Kralle nach vorn
  4() {
    const P = paar('archer', 4, BLUT.heiss, BLUT.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz(), d = 0.026, at = kurve([[0.05, 0.012], [0.24, 0.055], [0.44, 0.005], [0.64, -0.135], [0.82, -0.225], [0.98, -0.275], [1.11, -0.41]]), n = 4 / 6;
    arme((s, m) => {
      platte(S, [[0, -0.03], [0.14, -0.046], [0.28, -0.05], [0.42, -0.042], [0.56, -0.034], [n, -0.026], [0.82, -0.032], [1, 0, SPITZ], [0.86, 0.034], [0.79, 0.05], [0.845, 0.23, SPITZ], [0.7, 0.06], [0.62, 0.036], [0.54, 0.042], [0.44, 0.185, SPITZ], [0.43, 0.05], [0.34, 0.052], [0.2, 0.215, SPITZ], [0.2, 0.052], [0.1, 0.045], [0, 0.03]].map(([t, o, z]) => m(at(t, o, z))), { w: 0.018, d, ort: BOGEN, farbe: BLUT.eisen });
      rinne(P, [[0.07, 0, 0.02], [0.17, 0.008, 0.026], [0.28, -0.01, 0.018], [0.4, 0.01, 0.024], [0.52, -0.006, 0.016], [n, 0.006, 0.02], [0.8, 0, 0.014], [0.93, 0, 0]].map(([t, o, w]) => [...m(at(t, o)).slice(0, 2), w]), { d, ort: BOGEN, kalt: 0 });
      for (const q of [[[0.3, 0, 0.014], [0.26, 0.05, 0.012], [0.215, 0.15, 0]], [[0.53, 0, 0.013], [0.49, 0.05, 0.011], [0.45, 0.13, 0]], [[0.72, 0.004, 0.014], [0.765, 0.06, 0.012], [0.83, 0.17, 0]]]) rinne(P, q.map(([t, o, w]) => [...m(at(t, o)).slice(0, 2), w]), { d, ort: BOGEN, kalt: 0, h: 0.0055 });
      for (const z of [1, -1]) ast(B, [[0.1 * s, 0.02, 0.02 * z], [0.16 * s, 0.03, 0.075 * z], [0.24 * s, 0.05, 0.07 * z]], 0.024, BLUT.dorn, { ecken: 4, n: 2 }); stange(B, [[0.08 * s, 0.03, BLUT.dorn[0]], [0.105 * s, 0.056, BLUT.eisen.f], [0.135 * s, 0.03, BLUT.dorn[0]]], 6, 0, (p) => plus(LAENGS(p), Y, 0.01));
    });
    T.netz('eisen', S); T.netz('panzer', B); stange(K, wickel(-0.09, 0.09, 0.041, 4, BLUT.wulst, BLUT.leder), 6, 0, (p) => plus(LAENGS(p), Y, 0.01)); T.netz('leder', K); sehne(T); return P;
  },
  // Feuer: Schwingen aus Schlacke, deren Federn als Flammen nach vorn schlagen
  5() {
    const P = paar('archer', 5, FEUER.lava, FEUER.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz(), D = [0.03, 0.03, 0.03, 0.036, 0.042, 0.034, 0.041, 0.035];
    arme((s, m) => {
      const V = { a0: [0.1, -0.055], a1: [0.31, -0.055], a2: [0.5, -0.135], a3: [0.67, -0.222], a4: [0.84, -0.27], a5: [1.01, -0.25], T: [1.155, 0.03, SPITZ], c0: [0.1, 0.0], c1: [0.27, 0.01], c2: [0.45, -0.045], c3: [0.64, -0.14], c4: [0.82, -0.195], c5: [0.97, -0.165], b5: [0.99, -0.075], g: [0.97, 0.13, SPITZ], b4: [0.83, -0.09], F2: [0.79, 0.21, SPITZ], b3: [0.65, -0.03], b2: [0.5, 0.05], F1: [0.5, 0.28, SPITZ], b1: [0.29, 0.1], F0: [0.24, 0.21, SPITZ], b0: [0.1, 0.065] };
      const w = {}; for (const k in V) w[k] = m(V[k]); schollen(S, w, ['a0 a1 a2 c2 c1 c0', 'a2 a3 a4 c4 c3 c2', 'a4 a5 T b5 c5 c4', 'c0 c1 b1 F0 b0', 'c1 c2 b2 F1 b1', 'c2 c3 b3 b2', 'c3 c4 b4 F2 b3', 'c4 c5 b5 g b4'], 0.0095, (i) => ({ w: i < 3 ? 0.012 : 0.017, d: D[i], ort: BOGEN, farbe: FEUER.heiss }));
      R.netz('glut', platte(new Netz(), einwaerts((s > 0 ? (q) => q : (q) => q.reverse())('a0 a1 a2 a3 a4 a5 b5 b4 b3 b2 b1 b0'.split(' ').map((q) => w[q].slice(0, 2))), 0.014), { w: 0.045, d: 0.02, ort: BOGEN, farbe: FEUER.verlauf(R) }));
      rinne(P, [[0.4, 0.01, 0.014], [0.42, 0.07, 0.018], [0.46, 0.16, 0]].map(([a, b, c]) => [a * s, b, c]), { d: D[4], ort: BOGEN, art: null, h: 0.003, kalt: 0 }); rinne(P, [[0.74, -0.13, 0.014], [0.74, -0.05, 0.018], [0.77, 0.08, 0]].map(([a, b, c]) => [a * s, b, c]), { d: D[6], ort: BOGEN, art: null, h: 0.003, kalt: 0 });
      stange(B, [[0.08 * s, 0.04, FEUER.eisen], [0.105 * s, 0.062, FEUER.warm], [0.135 * s, 0.045, FEUER.eisen]], 6, 0, (p) => plus(LAENGS(p), Y, 0.01));
    });
    T.netz('fels', S); T.netz('fels', B); stange(K, wickel(-0.09, 0.09, 0.042, 4, FEUER.wulst, FEUER.leder), 6, 0, (p) => plus(LAENGS(p), Y, 0.01)); T.netz('leder', K); sehne(T); return P;
  },
};

// ========== Zappo: Stäbe ==========
// Der Stab steht aufrecht, vorn ist −x. Was nach vorn zeigen soll, liegt in der Ebene aus y und z
const VORN = (v, s, h) => [-v, s, h]; // nach vorn, zur Seite, hoch
const MAGE = {
  // Gold: eine schwarze Mondsichel mit goldener Schneide, in der ein Stein schwebt
  2() {
    const P = paar('mage', 2, 0xe09a28, 0x7a4408), [T, R] = P, S = new Netz(), A = new Netz(), K = new Netz(), c = [0, 1.12], kipp = 0.5, um = (r, w, off = 0) => [c[0] + Math.sin(w + kipp) * r + Math.sin(kipp) * off, c[1] + Math.cos(w + kipp) * r + Math.cos(kipp) * off], d = 0.026;
    const AUS = [0.16, 0.62, 1.0, 1.4, 1.8, 2.25, 2.7, 3.15, 3.6, 4.05, 4.45, 4.85, 5.3, 5.66, 6.1], IN = [5.62, 5.2, 4.7, 4.1, 3.5, 2.9, 2.3, 1.7, 1.05, 0.6], P0 = [];
    AUS.forEach((w, i) => { const e = i === 0 || i === AUS.length - 1; if ([3, 5, 9, 11].includes(i)) P0.push(um(0.32, w - 0.13), um(i === 5 || i === 9 ? 0.43 : 0.39, w, 0) .concat([SPITZ]), um(0.32, w + 0.13)); else P0.push(um(e ? 0.3 : 0.32, w).concat(e ? [SPITZ] : [])); }); for (const w of IN) P0.push(um(0.24, w, 0.045));
    platte(S, P0, { w: 0.018, d, ort: HOCH, farbe: GOLD.stahl }); T.netz('eisen', S);
    einlage(A, [0.75, 1.3, 1.9, 2.5, 3.14, 3.8, 4.4, 5.0, 5.55].map((w) => [...um(0.285 - 0.012 * Math.abs(w - 3.14) / 3, w, 0.006), 0.017]), { d, ort: HOCH, farbe: GOLD.hell });
    platte(A, spiegeln([[0, 0.6], [0.05, 0.63], [0.13, 0.66], [0.25, 0.78, SPITZ], [0.14, 0.76], [0.12, 0.86, SPITZ], [0.06, 0.8], [0, 0.94, SPITZ]]), { w: 0.018, d: 0.038, ort: HOCH, farbe: GOLD.gold });
    stange(A, [[0.5, 0.03, GOLD.tief], [0.53, 0.046, GOLD.hell], [0.6, 0.046, GOLD.gold.f], [0.66, 0.03, GOLD.tief]], 6); for (const z of [0.2, -0.2]) stange(A, [[z - 0.025, 0.03, GOLD.tief], [z, 0.04, GOLD.hell], [z + 0.025, 0.03, GOLD.tief]], 6); stange(A, [[-0.78, 0.004, GOLD.hell], [-0.66, 0.036, GOLD.gold.f], [-0.62, 0.042, GOLD.hell], [-0.58, 0.03, GOLD.tief]], 6);
    stange(K, [[-0.6, 0.024, GOLD.leder], [-0.2, 0.026, GOLD.stahl.f], [-0.16, 0.03, GOLD.leder]], 6); stange(K, wickel(-0.18, 0.18, 0.029, 5, GOLD.wulst, GOLD.leder), 6); stange(K, [[0.18, 0.026, GOLD.leder], [0.36, 0.03, GOLD.stahl.f], [0.54, 0.026, GOLD.leder]], 6); T.netz('gold', A); T.netz('leder', K);
    const g = [0, 0.03, 1.13], N = new Netz(), ring = Array.from({ length: 4 }, (_, i) => { const w = (i / 4) * TAU; return [Math.cos(w) * 0.06, g[1] + Math.sin(w) * 0.068, g[2]]; }); N.schlauch([[plus(g, Z, -0.15)], ring, [plus(g, Z, 0.13)]], (i) => (i === 1 ? R.heiss : R.rand)); R.netz('glut', N);
    for (const w of [1.9, 2.55, 3.75, 4.4]) { const m = um(0.262, w, 0.016), q = ([a, b]) => [a * Math.cos(w + kipp) + b * Math.sin(w + kipp), -a * Math.sin(w + kipp) + b * Math.cos(w + kipp)]; R.netz('glut', linse(new Netz(), m, raute(0.03, 0.009).map(q), 0.004, { d: d + 0.0045, ort: HOCH, mitte: R.heiss, rand: R.rand })); } return P;
  },
  // Gift: ein gehörnter Schlangenschädel auf einem Rückgrat
  3() {
    const P = paar('mage', 3, GIFT.heiss, GIFT.rand), [T, R] = P, B = new Netz(), K = new Netz(), H = 1.02, q = (v, s, h) => VORN(v, s, H + h);
    const ring = (v, h, w, e, o = 0.72) => [[-o, 1], [o, 1], [1, 0.25], [0.8, -0.7], [0.4, -1], [-0.4, -1], [-0.8, -0.7], [-1, 0.25]].map(([a, b]) => q(v - b * 0.02, a * w, h + b * e));
    const SCH = [[-0.16, 0.0, 0.05, 0.05], [-0.1, 0.03, 0.11, 0.1], [0, 0.04, 0.135, 0.115], [0.07, 0.03, 0.14, 0.085], [0.13, -0.012, 0.1, 0.062], [0.23, -0.05, 0.085, 0.048], [0.3, -0.08, 0.062, 0.03]], fs = [GIFT.beinTief, GIFT.bein, L(0xd2c596), L(0xddd0a4), GIFT.bein, L(0xddd0a4), L(0xe6dab2)];
    B.schlauch(SCH.map((r) => ring(...r)), (i, j) => grau(fs[i], j === 0 || j === 1 || j === 2 || j === 7 ? 1 : 0.6)); B.flaeche(ring(...SCH[6]), L(0xb3a173), q(1, 0, -H)); B.flaeche(ring(...SCH[0]), GIFT.beinTief, q(-1, 0, -H));
    for (const s of [1, -1]) {
      ast(B, [q(-0.03, 0.1 * s, 0.1), q(-0.07, 0.24 * s, 0.17), q(-0.03, 0.34 * s, 0.33), q(0.05, 0.29 * s, 0.51)], 0.058, GIFT.knochen, { ecken: 6, n: 5, voll: 0.8 }); ast(B, [q(0.05, 0.12 * s, 0.06), q(0.03, 0.2 * s, 0.07), q(-0.04, 0.27 * s, 0.03)], 0.034, GIFT.knochen, { ecken: 4, n: 2 });
      ast(B, [q(0.24, 0.06 * s, -0.08), q(0.3, 0.08 * s, -0.2), q(0.22, 0.07 * s, -0.33)], 0.036, GIFT.knochen, { ecken: 4, n: 2 }); ast(B, [q(0.12, 0.085 * s, -0.05), q(0.14, 0.1 * s, -0.13), q(0.1, 0.09 * s, -0.21)], 0.028, GIFT.knochen, { ecken: 4, n: 2 });
      ast(B, [q(0.15, 0.012 * s, 0.05), q(0.11, 0.09 * s, 0.118), q(0.02, 0.18 * s, 0.17)], (t) => 0.03 - 0.018 * t, [L(0xd2c596), L(0xe6dab2)], { ecken: 4, n: 2 });
      const m = q(0.118, 0.088 * s, 0.03), n = VORN(0.85, 0.5 * s, 0.22); kuppel(B, plus(m, norm(n), -0.01), n, 0.056, 0.018, 6, L(0x0d110a), L(0x2b2a1a)); R.netz('glut', kuppel(new Netz(), plus(m, norm(n), 0.002), n, 0.038, 0.014, 5, R.heiss, R.rand));
      R.netz('glut', tropfen(new Netz(), plus(q(0.22, 0.07 * s, -0.33), Z, 0.02), [0, 0, -1], 0.018, 0.085, R.rand, R.heiss)); R.netz('glut', streifen([[q(0.24, 0.034 * s, -0.002), 0.02], [q(0.29, 0.022 * s, -0.04), 0]], VORN(0.5, 0, 0.85), 0.006, () => R.heiss));
    }
    R.netz('glut', streifen([[q(-0.06, 0, 0.14), 0], [q(0, 0.012, 0.157), 0.026], [q(0.055, -0.006, 0.118), 0.02], [q(0.1, 0, 0.07), 0]], [Z, Z, VORN(0.5, 0, 0.8), VORN(0.6, 0, 0.7)], 0.006, () => R.heiss));
    const W = [], z0 = 0.26; for (let i = 0; i < 7; i++) { const z = z0 + i * 0.093, r = 0.036 + i * 0.0035; W.push([z, 0.022, GIFT.beinTief], [z + 0.03, r, GIFT.bein], [z + 0.06, r * 0.95, GIFT.bein]); } W.push([0.92, 0.03, GIFT.beinTief]); stange(B, W, 6);
    for (let i = 0; i < 6; i++) { const z = z0 + 0.05 + i * 0.093, l = 0.05 + i * 0.012; ast(B, [[0.02, 0, z], [0.02 + l * 0.7, 0, z + 0.01], [0.02 + l, 0, z - 0.04]], 0.022, GIFT.knochen, { ecken: 3, n: 1 }); } T.netz('knochen', B);
    for (const i of [1, 3, 5]) { const z = z0 + i * 0.093; R.netz('glut', stange(new Netz(), [[z - 0.02, 0.029, R.rand], [z + 0.02, 0.029, R.rand]], 5)); }
    stange(K, [[-0.78, 0.005, GIFT.bein], [-0.68, 0.03, GIFT.beinTief], [-0.62, 0.036, GIFT.leder], [-0.4, 0.026, GIFT.wulst], [-0.19, 0.03, GIFT.leder]], 5); stange(K, wickel(-0.2, 0.27, 0.029, 6, GIFT.wulst, GIFT.leder), 6); T.netz('leder', K); return P;
  },
  // Blut: eine Klaue, die aus dem Holz wächst und ein schlagendes Herz hält
  4() {
    const P = paar('mage', 4, BLUT.heiss, BLUT.rand), [T, R] = P, B = new Netz(), K = new Netz(), N = new Netz();
    const kl = (w, Q, r, n = 4) => ast(B, Q.map(([a, z, q = 0]) => [Math.cos(w + q) * a, Math.sin(w + q) * a, z]), r, BLUT.dorn, { ecken: 5, n, voll: 0.72 });
    for (const s of [1, -1]) { const w = (s * TAU) / 4; kl(w, [[0.02, 0.68], [0.17, 0.78], [0.25, 1.02], [0.2, 1.25], [0.33, 1.53]], 0.062, 5); ast(B, [[0, 0.22 * s, 0.9], [0, 0.34 * s, 0.9], [0, 0.4 * s, 0.78]], 0.034, BLUT.dorn, { ecken: 4, n: 2 }); ast(B, [[0, 0.23 * s, 1.13], [0, 0.33 * s, 1.15], [0, 0.4 * s, 1.08]], 0.03, BLUT.dorn, { ecken: 4, n: 2 }); }
    for (const [w, z] of [[0.3, 1.24], [-0.35, 1.3], [Math.PI, 1.33]]) kl(w, [[0.02, 0.7], [0.15, 0.82], [0.185, 1.02], [0.1, z - 0.06], [0.12, z + 0.08]], 0.042, 4);
    stange(B, [[0.5, 0.03, BLUT.dorn[0]], [0.62, 0.05, BLUT.eisen.f], [0.7, 0.07, BLUT.dorn[1]], [0.79, 0.05, BLUT.dorn[0]]], 6); for (const [z, w, l] of [[0.56, 0.6, 0.12], [0.44, 2.9, 0.11], [0.33, 4.8, 0.1], [-0.34, 1.6, 0.09], [-0.48, 4, 0.085]]) ast(B, [[0, 0, z], [Math.cos(w) * l * 0.7, Math.sin(w) * l * 0.7, z + 0.015], [Math.cos(w) * l, Math.sin(w) * l, z - 0.06]], 0.028, BLUT.dorn, { ecken: 4, n: 2 }); T.netz('panzer', B);
    const r = (z, x, y, a, b) => Array.from({ length: 6 }, (_, i) => { const w = (i / 6) * TAU; return [x + Math.cos(w) * a, y + Math.sin(w) * b, z]; }); N.schlauch([[[0, 0.01, 0.82]], r(0.9, 0, 0.01, 0.07, 0.085), r(1.0, 0, 0, 0.1, 0.125), r(1.08, 0, -0.01, 0.085, 0.115), [[0, -0.02, 1.13]]], (i) => [R.rand, R.rand, L(0xb00618), L(0xc00a1c), R.rand][i]); R.netz('glut', N);
    const M = new Netz(); for (const [w, k] of [[0.5, 0.35], [1.75, -0.3], [3.0, 0.3], [4.2, -0.35], [5.4, 0.25]]) { const p = (z, a, e) => [Math.cos(w + e) * a, Math.sin(w + e) * a * 1.22, z]; ast(M, [p(1.16, 0.03, 0), p(1.08, 0.095, k * 0.5), p(0.97, 0.108, k), p(0.88, 0.055, k * 1.4)], (t) => 0.019 * (1 - 0.75 * t), [BLUT.dorn[0], BLUT.dorn[1]], { ecken: 3, n: 3, stumpf: BLUT.dorn[1] }); } T.netz('panzer', M);
    stange(K, [[-0.78, 0.005, BLUT.dorn[1]], [-0.66, 0.03, BLUT.dorn[0]], [-0.5, 0.034, BLUT.leder], [-0.36, 0.026, BLUT.wulst], [-0.19, 0.03, BLUT.leder]], 5); stange(K, wickel(-0.2, 0.2, 0.029, 5, BLUT.wulst, BLUT.leder), 6); stange(K, [[0.2, 0.027, BLUT.leder], [0.32, 0.034, BLUT.wulst], [0.42, 0.028, BLUT.leder], [0.54, 0.034, BLUT.leder]], 6); T.netz('griff', K);
    const Q = Array.from({ length: 9 }, (_, i) => { const z = 0.24 + i * 0.058, w = 2.2 + i * 0.75; return [[Math.cos(w) * 0.034, Math.sin(w) * 0.034, z], i === 0 ? 0 : 0.018]; }); R.netz('glut', streifen(Q, Q.map(([p]) => [p[0], p[1], 0]), 0.003, () => R.heiss)); return P;
  },
  // Feuer: ein geborstener Brocken voller Lava, dessen Schollen als Flammen nach oben schlagen
  5() {
    const P = paar('mage', 5, FEUER.lava, FEUER.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz(), m = [0, 0, 1.08], z = zufall(5), g = 0.023, KERN = 0.205;
    // Schollen auf einer Kugel: unten so breit, dass ein Spalt bleibt, nach außen schmaler – sonst deckte ihr Umriss die Glut zu
    const D = [[1, 0.35, -0.1], [-1, 0.3, 0], [-0.15, 1, -0.1], [0.1, -1, 0], [0.75, -0.75, -0.35], [-0.8, -0.7, -0.2], [0.55, 0.45, 0.85], [-0.6, 0.35, 0.8], [-0.1, -0.7, 0.85], [0.3, 0.5, -0.95], [-0.4, -0.2, -1], [0.9, -0.3, 0.6], [-0.75, 0.75, -0.25]].map(norm), heiss = L(0xe0500c);
    D.forEach((n) => { const r = KERN + 0.026 + z() * 0.03, E = D.flatMap((k) => { if (k === n) return []; const q = norm(plus(k, n, -1)), e = norm(plus(q, n, 0.55)), x = plus(norm(plus(n, k)).map((v) => v * KERN), q, -g); return [[e, punkt(e, x), 'seite']]; }), Q = new Netz(), a = norm(kreuz(n, Math.abs(n[2]) > 0.8 ? X : Z)); E.push([norm(plus(n, a, (z() - 0.5) * 0.5)), r, 'aussen'], [n.map((v) => -v), -KERN * 0.8, 'seite']); brocken(Q, E, (p, k, art) => (art === 'aussen' ? FEUER.heiss.g : Math.hypot(...p) < KERN + 0.012 ? heiss : FEUER.heiss.f)); for (const f of Q.F) { f.s = f.c[0] === FEUER.heiss.g ? 1 : 2; f.p = f.p.map((p) => plus(p, m)); } S.F.push(...Q.F); });
    for (const [w, l, aus, h] of [[1.45, 1.55, 0.3, 0.05], [-1.7, 1.5, 0.3, 0.04], [0.1, 1.45, 0.24, 0], [2.8, 1.5, 0.25, 0.02]]) { const c = [Math.cos(w), Math.sin(w), 0], p = (a, b) => plus(c.map((v) => v * a), Z, b); ast(B, [p(0.12, 1.2), p(0.2, 1.28 + h), p(aus * 0.9, 1.37 + h), p(aus * 0.62, l)], 0.07, FEUER.dorn, { ecken: 4, n: 3, voll: 0.8, roll: TAU / 8 }); }
    for (const s of [1, -1]) ast(B, [[0, 0.03 * s, 0.68], [0, 0.16 * s, 0.74], [0, 0.27 * s, 0.9], [0, 0.34 * s, 1.1]], 0.05, FEUER.dorn, { ecken: 4, n: 3, voll: 0.75 }); for (const s of [1, -1]) ast(B, [[0.03 * s, 0, 0.68], [0.14 * s, 0, 0.76], [0.2 * s, 0, 0.9]], 0.042, FEUER.dorn, { ecken: 4, n: 2 });
    stange(B, [[0.5, 0.03, FEUER.eisen], [0.58, 0.056, FEUER.warm], [0.68, 0.066, FEUER.eisen], [0.8, 0.09, FEUER.warm], [0.86, 0.05, FEUER.eisen]], 6); stange(B, [[-0.78, 0.006, FEUER.dorn[2]], [-0.64, 0.044, FEUER.warm], [-0.58, 0.03, FEUER.eisen]], 5); T.netz('fels', S); T.netz('fels', B);
    stange(K, [[-0.6, 0.026, FEUER.leder], [-0.4, 0.032, FEUER.eisen], [-0.19, 0.029, FEUER.leder]], 5); stange(K, wickel(-0.2, 0.2, 0.029, 5, FEUER.wulst, FEUER.leder), 6); stange(K, [[0.2, 0.028, FEUER.leder], [0.36, 0.036, FEUER.eisen], [0.52, 0.03, FEUER.leder]], 6); T.netz('griff', K);
    const q = (h, a) => Array.from({ length: 9 }, (_, i) => { const w = (i / 9) * TAU; return [Math.cos(w) * a, Math.sin(w) * a, m[2] + h]; }); R.netz('glut', new Netz().schlauch([[plus(m, Z, -KERN)], ...[-50, -17, 17, 50].map((w) => q(Math.sin(w * TAU / 360) * KERN * 1.03, Math.cos(w * TAU / 360) * KERN * 1.03)), [plus(m, Z, KERN)]], (i) => (i < 2 || i > 4 ? R.rand : R.heiss)));
    const Q = Array.from({ length: 8 }, (_, i) => { const h = 0.22 + i * 0.045, w = 2.6 + (i % 2) * 0.55 + i * 0.1; return [[Math.cos(w) * 0.036, Math.sin(w) * 0.036, h], i === 0 || i === 7 ? 0 : 0.016]; }); for (const k of [1, -1]) R.netz('glut', streifen(Q.map(([p, b]) => [[p[0] * k, p[1] * k, p[2]], b]), Q.map(([p]) => [p[0] * k, p[1] * k, 0]), 0.004, () => R.heiss)); return P;
  },
};

// ========== Kenji: zwei Klingen ==========
// Die Klinge liegt in y und z: Schneide nach −y, Rücken nach +y. Alles hier zählt doppelt (zwei Hände)
const NINJA = {
  // Gold: lang und schlank, hinter der Spitze abgesetzt; goldener Stern als Stichblatt
  2() {
    const P = paar('ninja', 2, 0xd89020, 0x6a3a06), [T, R] = P, S = new Netz(), A = new Netz(), K = new Netz(), d = 0.014, at = kurve([[0, 0.1], [-0.005, 0.4], [-0.03, 0.75], [-0.075, 1.05], [-0.115, 1.265]]);
    platte(S, [[0, 0.046], [0.3, 0.048], [0.6, 0.048], [0.79, 0.044], [1, 0.012, SPITZ], [0.84, -0.02], [0.72, -0.034], [0.68, -0.1, SPITZ], [0.62, -0.046], [0.4, -0.044], [0, -0.044]].map(([t, o, z]) => at(t, o, z)), { w: 0.02, d, ort: HOCH, farbe: GOLD.stahl }); T.netz('eisen', S);
    einlage(A, [0.12, 0.24, 0.36, 0.48, 0.6, 0.7, 0.8, 0.9].map((t, i) => [...at(t, i % 2 ? 0.01 : 0.023).slice(0, 2), i === 7 ? 0.004 : 0.011]), { d, ort: HOCH, farbe: GOLD.hell });
    platte(A, [[0, -0.052], [0.1, -0.05], [0.07, 0], [0.16, 0.022], [0.5, 0.026], [0.62, 0.056, SPITZ], [0.4, 0.06], [0.33, 0.13, SPITZ], [0.24, 0.06], [0, 0.056]].map(([t, o, z]) => at(t, -o, z)), { w: 0.011, d: 0.022, ort: HOCH, farbe: GOLD.gold }); scheibe(A, 0.1, [[0.05, 0], [0.03, 0.04], [0, 0.16], [-0.03, 0.04], [-0.05, 0], [-0.03, -0.04], [0, -0.16], [0.03, -0.04]], 0.022, GOLD.hell, GOLD.gold.f);
    stange(A, [[-0.24, 0, GOLD.hell], [-0.19, 0.032, GOLD.gold.f], [-0.15, 0.026, GOLD.hell]], 4); T.netz('gold', A); stange(K, wickel(-0.16, 0.09, 0.025, 3, GOLD.wulst, GOLD.leder), 5); T.netz('leder', K);
    for (const t of [0.24, 0.42, 0.6]) { const a = at(t - 0.02), b = at(t + 0.02), w = Math.atan2(b[0] - a[0], b[1] - a[1]); R.netz('glut', linse(new Netz(), at(t, -0.014).slice(0, 2), raute(0.01, 0.055).map(([x, y]) => [x * Math.cos(w) + y * Math.sin(w), -x * Math.sin(w) + y * Math.cos(w)]), 0.004, { d: d + 0.001, ort: HOCH, mitte: R.heiss, rand: R.rand })); } return P;
  },
  // Gift: ein Schlangenzahn, der sich weit nach vorn krümmt
  3() {
    const P = paar('ninja', 3, GIFT.heiss, GIFT.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz(), d = 0.016, at = kurve([[0, 0.1], [0.045, 0.35], [0.045, 0.62], [-0.03, 0.88], [-0.16, 1.07], [-0.33, 1.19]]);
    platte(S, [[0, 0.05], [0.25, 0.058], [0.5, 0.056], [0.75, 0.042], [1, 0, SPITZ], [0.74, -0.048], [0.58, -0.066], [0.52, -0.036], [0.44, -0.07], [0.3, -0.066], [0.24, -0.034], [0.16, -0.062], [0, -0.046]].map(([t, o, z]) => at(t, -o, z)), { w: 0.02, d, ort: HOCH, farbe: GIFT.eisen }); T.netz('eisen', S);
    platte(B, [[0, 0.03], ...[[0.14, 0.125], [0.3, 0.15], [0.46, 0.145], [0.61, 0.115]].flatMap(([t, l]) => [[t - 0.04, 0.052], [t + 0.025, 0.066], [t - 0.06, l, SPITZ]].reverse()), [0.74, 0.05, SPITZ], [0.5, 0.034]].map(([t, o, z]) => at(t, -o, z)), { w: 0.011, d: 0.022, ort: HOCH, farbe: { s: L(0xddd0a4), f: GIFT.bein, g: L(0x86754f) } });
    ast(B, [[0, 0.02, 0.1], [0, 0.1, 0.1], [0, 0.15, 0.2]], 0.036, GIFT.knochen, { ecken: 4, n: 2 }); ast(B, [[0, -0.02, 0.1], [0, -0.1, 0.1], [0, -0.15, 0.19]], 0.036, GIFT.knochen, { ecken: 4, n: 2 }); stange(B, [[-0.23, 0.012, GIFT.beinTief], [-0.19, 0.036, GIFT.bein], [-0.15, 0.024, GIFT.beinTief]], 5); T.netz('knochen', B);
    stange(K, wickel(-0.16, 0.1, 0.025, 3, GIFT.wulst, GIFT.leder), 5); T.netz('leder', K);
    rinne(P, [[0.08, 0, 0.016], [0.22, -0.01, 0.03], [0.36, 0.006, 0.018], [0.5, -0.008, 0.032], [0.66, 0, 0.018], [0.84, 0, 0]].map(([t, o, w]) => [...at(t, o).slice(0, 2), w]), { d, ort: HOCH, kalt: 0 }); const a = at(0.96), b = at(1); R.netz('glut', tropfen(new Netz(), [0, ...a.slice(0, 2)], [0, b[0] - a[0], b[1] - a[1]], 0.018, 0.09, R.rand, R.heiss)); return P;
  },
  // Blut: steigt zur Spitze an, darunter drei Widerhaken; im Heft ein Auge
  4() {
    const P = paar('ninja', 4, BLUT.heiss, BLUT.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz(), d = 0.016, at = kurve([[0, 0.1], [-0.05, 0.35], [-0.045, 0.65], [0.03, 0.95], [0.17, 1.24]]);
    platte(S, [[0, 0.046], [0.3, 0.044], [0.55, 0.05], [0.68, 0.12, SPITZ], [0.7, 0.042], [1, 0, SPITZ], [0.84, -0.036], [0.76, -0.046], [0.62, -0.15, SPITZ], [0.64, -0.05], [0.54, -0.05], [0.38, -0.165, SPITZ], [0.42, -0.05], [0.32, -0.048], [0.16, -0.15, SPITZ], [0.2, -0.045], [0, -0.044]].map(([t, o, z]) => at(t, -o, z)), { w: 0.019, d, ort: HOCH, farbe: BLUT.eisen }); T.netz('eisen', S);
    for (const s of [1, -1]) ast(B, [[0, 0.02 * s, 0.1], [0, 0.11 * s, 0.07], [0, 0.16 * s, s > 0 ? 0.19 : -0.03]], 0.036, BLUT.dorn, { ecken: 4, n: 2 }); stange(B, [[0.07, 0.03, BLUT.dorn[0]], [0.105, 0.044, BLUT.eisen.f], [0.14, 0.03, BLUT.dorn[0]]], 5); ast(B, [[0, 0, -0.14], [0, 0.005, -0.19], [0, -0.05, -0.27]], 0.034, BLUT.dorn, { ecken: 4, n: 2 }); T.netz('panzer', B);
    stange(K, wickel(-0.16, 0.08, 0.025, 3, BLUT.wulst, BLUT.leder), 5); T.netz('leder', K);
    rinne(P, [[0.08, 0, 0.02], [0.24, 0.008, 0.024], [0.4, -0.006, 0.018], [0.58, 0.006, 0.022], [0.76, 0, 0.014], [0.92, 0, 0]].map(([t, o, w]) => [...at(t, -o).slice(0, 2), w]), { d, ort: HOCH, kalt: 0 }); for (const t of [0.26, 0.48, 0.71]) rinne(P, [[t, 0, 0.013], [t - 0.05, -0.1, 0]].map(([q, o, w]) => [...at(q, -o).slice(0, 2), w]), { d, ort: HOCH, kalt: 0, h: 0.0055 });
    R.netz('glut', linse(new Netz(), [0, 0.105], raute(0.034, 0.022), 0.012, { d: 0.036, ort: HOCH, mitte: BLUT.auge, rand: R.heiss })); return P;
  },
  // Feuer: ein Hackmesser aus Schlacke, über dessen Rücken Flammen schlagen
  5() {
    const P = paar('ninja', 5, FEUER.lava, FEUER.rand), [T, R] = P, S = new Netz(), B = new Netz(), K = new Netz();
    const V = { a: [-0.055, 0.1], b: [0.055, 0.1], c: [0.075, 0.32], c1: [0.2, 0.5, SPITZ], d: [0.095, 0.52], e: [0.1, 0.76], e1: [0.235, 0.98, SPITZ], f: [0.1, 1.0], g: [0.05, 1.285, SPITZ], h: [-0.17, 1.02], i: [-0.19, 0.8], i1: [-0.26, 0.7, SPITZ], j: [-0.165, 0.58], k: [-0.125, 0.34], p: [-0.02, 0.4], q: [0.01, 0.62], r: [-0.05, 0.86] }, D = [0.03, 0.033, 0.028, 0.032, 0.027];
    schollen(S, V, ['a b c p k', 'c c1 d q p', 'k p q r i i1 j', 'd e e1 f r q', 'f g h i r'], 0.0085, (i) => ({ w: 0.018, d: D[i], ort: HOCH, farbe: FEUER.heiss })); T.netz('fels', S);
    R.netz('glut', platte(new Netz(), einwaerts('a b c d e f h i j k'.split(' ').map((q) => V[q].slice(0, 2)), 0.013), { w: 0.05, d: 0.016, ort: HOCH, farbe: FEUER.verlauf(R) })); rinne(P, [[-0.13, 0.5, 0.012], [-0.08, 0.6, 0.017], [-0.11, 0.74, 0]], { d: D[2], ort: HOCH, art: null, h: 0.003, kalt: 0 });
    for (const s of [1, -1]) ast(B, [[0, 0.02 * s, 0.09], [0, 0.12 * s, 0.07], [0, 0.17 * s, 0.18]], 0.042, FEUER.dorn, { ecken: 4, n: 2 }); stange(B, [[0.06, 0.03, FEUER.eisen], [0.095, 0.046, FEUER.warm], [0.13, 0.034, FEUER.eisen]], 5); stange(B, [[-0.25, 0, FEUER.dorn[2]], [-0.2, 0.04, FEUER.warm], [-0.15, 0.026, FEUER.eisen]], 4); T.netz('fels', B);
    stange(K, wickel(-0.16, 0.07, 0.026, 3, FEUER.wulst, FEUER.leder), 5); T.netz('leder', K); return P;
  },
};

// ========== Grumbel: Kriegshacken ==========
// Der Kopf liegt in y und z: Dorn nach −y (damit schlägt er zu), Blatt nach +y. Trägt er sie, steckt der Dorn im Helm: Was nach −y zeigt, muss zwischen
// z 0,45 und 0,86 und vor y −0,5 enden, sonst sticht es hinten heraus. Den Umriss machen Blatt und Scheitel
const stiel = (T, art, hell, dunkel, E, leder, wulst) => { const B = new Netz(), K = new Netz(); stange(B, [[-0.42, 0.03, dunkel], [-0.3, 0.036, hell], [-0.16, 0.032, dunkel]], 6); stange(B, [[0.15, 0.032, dunkel], [0.36, 0.037, hell], [0.5, 0.033, dunkel], [0.8, 0.034, dunkel]], 6); T.netz(art, B); stange(K, wickel(-0.17, 0.17, 0.036, 5, wulst, leder), 6); T.netz('leder', K); void E; };
const DWARF = {
  // Gold: weites schwarzes Halbmondblatt und ein schlanker Schnabel, mit Gold beschlagen
  2() {
    const P = paar('dwarf', 2, 0xd89020, 0x6a3a06), [T, R] = P, S = new Netz(), A = new Netz(), d = (a) => 0.034 - 0.045 * Math.abs(a) * (a > 0 ? 1 : 0.6);
    platte(S, [[0.02, 0.62], [0.12, 0.6], [0.2, 0.5], [0.235, 0.33, SPITZ], [0.34, 0.5], [0.385, 0.72], [0.34, 0.94], [0.235, 1.11, SPITZ], [0.2, 0.94], [0.12, 0.84], [0.02, 0.82]], { w: 0.024, d, ort: HOCH, farbe: GOLD.stahl }); platte(S, [[-0.02, 0.61], [-0.02, 0.81], [-0.18, 0.83], [-0.36, 0.765], [-0.5, 0.57, SPITZ], [-0.35, 0.665], [-0.28, 0.675], [-0.25, 0.57, SPITZ], [-0.18, 0.66]], { w: 0.024, d, ort: HOCH, farbe: GOLD.stahl }); T.netz('eisen', S);
    platte(A, spiegeln([[0, 0.56], [0.055, 0.56], [0.06, 0.64], [0.115, 0.72, SPITZ], [0.06, 0.8], [0.055, 0.9], [0.1, 0.99, SPITZ], [0.035, 0.97], [0, 1.25, SPITZ]]), { w: 0.02, d: 0.056, ort: HOCH, farbe: GOLD.gold }); stange(A, [[-0.55, 0, GOLD.hell], [-0.46, 0.048, GOLD.gold.f], [-0.42, 0.052, GOLD.hell], [-0.39, 0.034, GOLD.tief]], 6); for (const z of [0.2, 0.5]) stange(A, [[z - 0.03, 0.034, GOLD.tief], [z, 0.047, GOLD.hell], [z + 0.03, 0.034, GOLD.tief]], 6);
    einlage(A, [[0.25, 0.43, 0.006], [0.305, 0.56, 0.013], [0.33, 0.72, 0.015], [0.305, 0.88, 0.013], [0.25, 1.01, 0.006]], { d, ort: HOCH, farbe: GOLD.hell }); einlage(A, [[-0.12, 0.755, 0.013], [-0.24, 0.755, 0.013], [-0.34, 0.715, 0.011], [-0.43, 0.64, 0.004]], { d, ort: HOCH, farbe: GOLD.hell }); T.netz('gold', A); stiel(T, 'griff', L(0x3a3034), L(0x1b1618), 0, GOLD.leder, GOLD.wulst);
    R.netz('glut', linse(new Netz(), [0, 0.72], raute(0.042, 0.055), 0.018, { d: 0.056, ort: HOCH, mitte: R.heiss, rand: R.rand })); for (const [y, z, a, b] of [[0.2, 0.72, 0.05, 0.016], [0.245, 0.6, 0.02, 0.04], [0.245, 0.84, 0.02, 0.04], [-0.16, 0.71, 0.05, 0.011]]) R.netz('glut', linse(new Netz(), [y, z], raute(a, b), 0.005, { d: d(y) + 0.001, ort: HOCH, mitte: R.heiss, rand: R.rand })); return P;
  },
  // Gift: der Schädel einer Bestie: Das Maul beißt zu, das Horn sticht
  3() {
    const P = paar('dwarf', 3, GIFT.heiss, GIFT.rand), [T, R] = P, B = new Netz(), F = { s: L(0xddd0a4), f: GIFT.bein, g: L(0x86754f) }, d = (a) => 0.06 - 0.05 * Math.abs(a);
    platte(B, [[-0.03, 0.6], [0.06, 0.56], [0.16, 0.48], [0.3, 0.44], [0.42, 0.5], [0.385, 0.6, SPITZ], [0.34, 0.525], [0.31, 0.635, SPITZ], [0.255, 0.54], [0.225, 0.645, SPITZ], [0.165, 0.6], [0.12, 0.69], [0.175, 0.765], [0.225, 0.7, SPITZ], [0.26, 0.8], [0.315, 0.69, SPITZ], [0.35, 0.805], [0.41, 0.66, SPITZ], [0.445, 0.82], [0.37, 0.92], [0.22, 0.965], [0.14, 1.0], [0.1, 1.12, SPITZ], [0.03, 1.0], [-0.04, 0.9]], { w: 0.022, d, ort: HOCH, farbe: F });
    platte(B, [[0, 0.6], [0, 0.86], [-0.16, 0.86], [-0.33, 0.79], [-0.45, 0.66], [-0.5, 0.47, SPITZ], [-0.37, 0.59], [-0.26, 0.65], [-0.14, 0.66]], { w: 0.03, d: (a) => 0.045 + 0.03 * a, ort: HOCH, farbe: F }); ast(B, [[0, 0.0, 0.9], [0, -0.06, 1.05], [0, 0.01, 1.22]], 0.048, GIFT.knochen, { ecken: 4, n: 2 });
    stange(B, [[-0.54, 0.014, GIFT.beinTief], [-0.5, 0.05, GIFT.bein], [-0.44, 0.052, GIFT.bein], [-0.4, 0.033, GIFT.beinTief]], 6); for (const s of [1, -1]) ast(B, [[0, 0.03 * s, -0.48], [0, 0.085 * s, -0.5], [0, 0.07 * s, -0.58]], 0.022, GIFT.knochen, { ecken: 4, n: 1 }); stange(B, [[0.5, 0.033, GIFT.beinTief], [0.53, 0.055, GIFT.bein], [0.57, 0.05, GIFT.bein], [0.62, 0.04, GIFT.beinTief]], 6);
    for (const s of [1, -1]) kuppel(B, [0.046 * s, 0.1, 0.86], [s, 0.15, 0], 0.056, 0.014, 6, L(0x0d110a), L(0x2b2a1a)); T.netz('knochen', B); for (const s of [1, -1]) R.netz('glut', kuppel(new Netz(), [0.058 * s, 0.105, 0.86], [s, 0.15, 0], 0.034, 0.012, 5, R.heiss, R.rand)); stiel(T, 'griff', GIFT.wulst, GIFT.leder, 0, GIFT.leder, GIFT.wulst);
    rinne(P, [[-0.06, 0.76, 0.016], [-0.16, 0.765, 0.032], [-0.27, 0.73, 0.022], [-0.37, 0.675, 0.028], [-0.45, 0.57, 0]], { d: (a) => 0.045 + 0.03 * a, ort: HOCH, art: 'knochen', kalt: 0 }); R.netz('glut', tropfen(new Netz(), [0, 0.408, 0.675], [0, 0, -1], 0.018, 0.08, R.rand, R.heiss)); R.netz('glut', tropfen(new Netz(), [0, 0.225, 0.71], [0, 0, -1], 0.014, 0.06, R.rand, R.heiss)); return P;
  },
  // Blut: eine gespreizte Flughaut mit Krallen, gegenüber drei Klauen; in der Mitte ein Auge
  4() {
    const P = paar('dwarf', 4, BLUT.heiss, BLUT.rand), [T, R] = P, S = new Netz(), B = new Netz(), d = (a) => 0.034 - 0.045 * Math.abs(a);
    platte(S, [[0, 0.58], [0.1, 0.55], [0.17, 0.35, SPITZ], [0.225, 0.52], [0.37, 0.43, SPITZ], [0.33, 0.62], [0.465, 0.7, SPITZ], [0.335, 0.8], [0.4, 1.02, SPITZ], [0.235, 0.91], [0.19, 1.18, SPITZ], [0.1, 0.9], [0, 0.87]], { w: 0.022, d, ort: HOCH, farbe: BLUT.eisen }); T.netz('eisen', S);
    for (const [Q, r] of [[[[-0.02, 0.8], [-0.18, 0.845], [-0.36, 0.78], [-0.5, 0.58]], 0.055], [[[-0.02, 0.72], [-0.16, 0.74], [-0.29, 0.67], [-0.39, 0.49]], 0.05], [[[-0.02, 0.64], [-0.11, 0.64], [-0.19, 0.57], [-0.24, 0.42]], 0.044], [[[0, 0.84], [-0.03, 0.98], [0.03, 1.1], [-0.02, 1.26]], 0.05]]) ast(B, Q.map(([y, z]) => [0, y, z]), r, BLUT.dorn, { ecken: 5, n: 4, voll: 0.72 });
    stange(B, [[0.54, 0.033, BLUT.dorn[0]], [0.61, 0.066, BLUT.dorn[1]], [0.72, 0.078, BLUT.eisen.f], [0.84, 0.066, BLUT.dorn[1]], [0.91, 0.03, BLUT.dorn[0]]], 6); for (const [z, s] of [[0.42, 1], [0.32, -1], [-0.27, 1]]) ast(B, [[0, 0.01 * s, z], [0, 0.08 * s, z + 0.01], [0, 0.11 * s, z - 0.06]], 0.028, BLUT.dorn, { ecken: 4, n: 2 }); stange(B, [[-0.58, 0, BLUT.dorn[2]], [-0.47, 0.044, BLUT.dorn[1]], [-0.4, 0.034, BLUT.dorn[0]]], 5); T.netz('panzer', B); stiel(T, 'griff', BLUT.wulst, BLUT.leder, 0, BLUT.leder, BLUT.wulst);
    for (const q of [[[0.08, 0.66, 0.02], [0.14, 0.55, 0.016], [0.165, 0.42, 0]], [[0.09, 0.69, 0.022], [0.21, 0.6, 0.018], [0.33, 0.48, 0]], [[0.09, 0.73, 0.024], [0.25, 0.72, 0.02], [0.41, 0.705, 0]], [[0.09, 0.77, 0.022], [0.23, 0.84, 0.018], [0.355, 0.96, 0]], [[0.07, 0.8, 0.02], [0.14, 0.92, 0.016], [0.182, 1.09, 0]]]) rinne(P, q, { d, ort: HOCH, kalt: 0 });
    R.netz('glut', linse(new Netz(), [0, 0.73], rund(0.05, 0.05, 6), 0.022, { d: 0.068, ort: HOCH, mitte: BLUT.auge, rand: R.heiss })); return P;
  },
  // Feuer: ein Felsblock aus Schlacke, halb Hammer, halb Keil, mit Flammen auf dem Scheitel
  5() {
    const P = paar('dwarf', 5, FEUER.lava, FEUER.rand), [T, R] = P, S = new Netz(), B = new Netz();
    const V = { a: [-0.05, 0.53], b: [0.08, 0.5], c: [0.26, 0.45], c1: [0.42, 0.34, SPITZ], d: [0.43, 0.56], e: [0.49, 0.77], f: [0.42, 0.96], f1: [0.48, 1.18, SPITZ], g: [0.26, 1.0], h: [0.13, 1.02], h1: [0.16, 1.27, SPITZ], i: [0.0, 1.0], i1: [-0.05, 1.18, SPITZ], j: [-0.11, 0.87], k: [-0.3, 0.85], l: [-0.43, 0.76], m: [-0.53, 0.52, SPITZ], n: [-0.37, 0.57], o: [-0.27, 0.46, SPITZ], p: [-0.15, 0.55], q: [0.05, 0.72], r: [0.23, 0.7], s: [-0.13, 0.71], t: [-0.29, 0.7] }, D = [0.088, 0.078, 0.068, 0.084, 0.074, 0.058];
    schollen(S, V, ['a b q s p', 'b c r q', 'c c1 d e r', 'r e f f1 g', 'q r g h h1 i i1 j s', 'p s t n o', 's j k t', 't k l m n'], 0.0105, (i) => ({ w: 0.027, d: [D[0], D[1], D[2], D[2], D[3], D[4], D[1], D[5]][i], ort: HOCH, farbe: FEUER.heiss })); T.netz('fels', S);
    R.netz('glut', platte(new Netz(), einwaerts('a b c d e f g h i j k l n p'.split(' ').map((q) => V[q].slice(0, 2)), 0.016), { w: 0.085, d: 0.046, ort: HOCH, farbe: FEUER.verlauf(R) }));
    stange(B, [[0.42, 0.034, FEUER.eisen], [0.48, 0.062, FEUER.warm], [0.56, 0.06, FEUER.eisen]], 6); stange(B, [[-0.58, 0.014, FEUER.dorn[2]], [-0.5, 0.062, FEUER.warm], [-0.43, 0.06, FEUER.eisen], [-0.39, 0.034, FEUER.eisen]], 5); T.netz('fels', B); stiel(T, 'griff', FEUER.warm, FEUER.eisen, 0, FEUER.leder, FEUER.wulst);
    for (const [q, h] of [[[[0.12, 0.54, 0.014], [0.14, 0.61, 0.022], [0.1, 0.68, 0]], D[1]], [[[0.31, 0.94, 0.014], [0.34, 0.85, 0.022], [0.43, 0.81, 0]], D[2]], [[[0.02, 0.96, 0.016], [0.06, 0.87, 0.024], [0.01, 0.79, 0]], D[3]], [[[0.34, 0.62, 0.014], [0.39, 0.68, 0.022], [0.37, 0.745, 0]], D[2]]]) rinne(P, q, { d: h, ort: HOCH, art: null, h: 0.0035, kalt: 0 }); return P;
  },
};

// ---------- Liste ----------
export const STUFEN = {};
for (const [held, D] of Object.entries({ knight: KNIGHT, archer: ARCHER, mage: MAGE, ninja: NINJA, dwarf: DWARF })) for (const n in D) { STUFEN[`${held}_${n}`] = () => D[n]()[0]; STUFEN[`${held}_${n}Glut`] = () => D[n]()[1]; }
