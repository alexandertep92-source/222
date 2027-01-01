// Arschhero – Dinge der Welt, geknetet wie die Figuren (siehe knete.mjs), damit alles aus einem Guss ist. Im Spiel heißen sie
// „ding_…“ (js/fund.js). Vorn ist +z, unten 0. Die Mimik (tiere.mjs) benutzt dieselben Bausteine: Sie muss aussehen wie die
// echte Truhe, bis sie zubeißt.
import { K, Figur, stufe, lin } from './knete.mjs';
import { mische, wie, beide, flecken, linie, alle, totenkopf } from './mensch.mjs';
import { Traeger, quader, striche, plus, norm, kreuz, zufall, KOHLE, KNOCHEN } from './beiwerk.mjs';

const EICHE = 0x6a4527, EICHE2 = 0x20130a, BAND = 0x4a4643, MESSING = 0xc8923a, INNEN = 0x140b07;
export const ANGEL = [0, 0.6, -0.42]; // Scharnier des Deckels: hinten auf Höhe der Fuge (auch in js/fund.js)
const holz = beide(flecken(EICHE2, 0.35, 0.55, 1.1), wie(0x9a6c42, 0.35, 1, 0.45)), rost = flecken(0x6e3a22, 0.45, 0.6, 1.3);
// Nietenköpfe, aufgemalt: helle Punkte auf dem Band bei |x| = b
const nieten = (b, f) => ([x, y, z], n, c) => mische(c, lin(0xb8b0a6), 0.9 * stufe(0.024, 0.014, Math.hypot(Math.abs(x) - b, f(x, y, z))));

// Kasten: Eichenbohlen, zwei Eisenbänder, Messingrand, Klauenfüße, Schlossblech
export function truhenkasten(F, o = {}) {
  F.stueck({ art: 'brett', k: 0.012, farbe: EICHE, wichtig: 1.1, malen: beide(holz, linie(EICHE2, 0.009, (x, y) => alle(y - 0.275, 0.165))), ...o }).dazu(K.kasten([0, 0.35, 0], [0.6, 0.25, 0.41], 0.02)).weg(K.kasten([0, 0.64, 0], [0.53, 0.25, 0.34], 0.02), 0.01, INNEN);
  const E = F.stueck({ art: 'eisen', k: 0.008, farbe: BAND, wichtig: 1, malen: beide(wie(0x94908a, 0.2, 1, 0.6), rost, nieten(0.37, (x, y, z) => (Math.abs(z) > 0.4 ? alle(y - 0.33, 0.13) : alle(z - 0.1, 0.2)))), ...o });
  E.paar(K.kasten([0.37, 0.35, 0], [0.058, 0.262, 0.43], 0.012)).weg(K.kasten([0, 0.66, 0], [0.54, 0.25, 0.35], 0.02), 0.008, INNEN).paar(K.ring([0.635, 0.36, 0], 0.085, 0.017, { dir: [1, 0.12, 0] })).paar(K.kasten([0.61, 0.44, 0], [0.02, 0.03, 0.05], 0.01));
  const M = F.stueck({ art: 'gold', k: 0.01, farbe: MESSING, wichtig: 1, malen: beide(wie(0xf2c66a, 0.2, 1, 0.6), flecken(0x5a3a18, 0.45, 0.5, 1.2)), ...o });
  M.dazu(K.kasten([0, 0.576, 0], [0.622, 0.026, 0.434], 0.012)).weg(K.kasten([0, 0.6, 0], [0.545, 0.1, 0.355], 0.015), 0.008);
  for (const s of [1, -1]) M.paar(K.kasten([0.56, 0.165, 0.37 * s], [0.072, 0.07, 0.072], 0.02), { k: 0.004 });
  M.dazu(K.platte([0, 0.44, 0.425], [[-0.12, 0.11], [0.12, 0.11], [0.1, -0.06], [0, -0.15], [-0.1, -0.06]], 0.03, 0.01), { k: 0.004 }).weg(K.ei([0, 0.415, 0.45], [0.02, 0.022, 0.03]), 0.004, 0x0a0604).weg(K.kap([0, 0.41, 0.45], [0, 0.365, 0.45], 0.008, 0.012), 0.004, 0x0a0604);
  // Füße: Klauen, die sich in den Boden krallen
  const X = F.stueck({ art: 'eisen', k: 0.02, farbe: BAND, wichtig: 0.9, malen: wie(0x94908a, 0.2, 1, 0.6), ...o });
  for (const s of [1, -1]) { X.paar(K.ei([0.545, 0.075, 0.37 * s], [0.08, 0.07, 0.085])); for (const a of [-0.35, 0.35, 1.05]) X.paar(K.kap([0.55 + Math.sin(a) * 0.05, 0.05, s * (0.39 + Math.cos(a) * 0.05)], [0.55 + Math.sin(a) * 0.15, 0.01, s * (0.39 + Math.cos(a) * 0.15)], 0.03, 0.005), { k: 0.012 }); }
}
// Deckel: gewölbt, innen hohl, vorn der Totenkopf mit Hörnern als Schloss. o.gelenk: daran klappt er (Mimik)
export function truhendeckel(F, o = {}) {
  const rolle = (x, b, r, h) => K.dreh([x, 0.6, 0], [[0, -b], [r, -b], [r, b], [0, b]], 0.015, { rot: [0, 0, Math.PI / 2], s: [h, 1] }), unter = K.kasten([0, 0.3, 0], [0.9, 0.3, 0.7], 0.004), hohl = rolle(0, 0.53, 0.335, 0.9), w = (y, z) => Math.atan2(z, (y - 0.6) / 0.92) * 0.4;
  F.stueck({ art: 'brett', k: 0.01, farbe: EICHE, wichtig: 1.1, malen: beide(holz, linie(EICHE2, 0.009, (x, y, z) => alle(w(y, z) - 0.095, 0.19))), ...o }).dazu(rolle(0, 0.6, 0.41, 0.92)).weg(unter, 0.006, INNEN).weg(hohl, 0.01, INNEN);
  F.stueck({ art: 'eisen', k: 0.008, farbe: BAND, wichtig: 1, malen: beide(wie(0x94908a, 0.2, 1, 0.6), rost, nieten(0.37, (x, y, z) => alle(w(y, z) - 0.08, 0.16))), ...o }).dazu(rolle(0.37, 0.058, 0.432, 0.925)).dazu(rolle(-0.37, 0.058, 0.432, 0.925)).weg(unter, 0.006, INNEN).weg(hohl, 0.008, INNEN);
  const M = F.stueck({ art: 'gold', k: 0.01, farbe: MESSING, wichtig: 1, malen: beide(wie(0xf2c66a, 0.2, 1, 0.6), flecken(0x5a3a18, 0.45, 0.5, 1.2)), ...o }); M.dazu(K.kasten([0, 0.63, 0], [0.622, 0.026, 0.434], 0.012)).weg(K.kasten([0, 0.6, 0], [0.545, 0.1, 0.345], 0.015), 0.008);
  for (const s of [1, -1]) M.dazu(K.kette([[0.06 * s, 0.73, 0.44], [0.15 * s, 0.77, 0.45], [0.2 * s, 0.85, 0.44], [0.175 * s, 0.93, 0.42]], [0.034, 0.032, 0.022, 0.004]), { k: 0.004 }); totenkopf(F, [0, 0.665, 0.435], 0.1, [0, 0.12, 1], { art: 'gold', farbe: 0xdca44a, wichtig: 1.3, ...o });
}
// Was offen darin liegt: ein Haufen Münzen, Steine, ein Kelch
function schatz(F) {
  const H = (x, z) => 0.5 + 0.1 * Math.exp(-(x * x * 5 + z * z * 12)) + 0.018 * Math.sin(x * 19 + z * 7) * Math.cos(z * 23), S = F.stueck({ art: 'gold', k: 0.02, farbe: 0xd89c30, wichtig: 1, ao: 0.8, malen: beide(wie(0xffd976, 0.2, 1, 0.7), flecken(0x7a4a14, 0.35, 0.5, 2.2)) }); S.dazu(K.ei([0, 0.46, 0], [0.56, 0.13, 0.36]));
  let s = 5; const z = () => ((s = (s * 16807) % 2147483647) % 1000) / 1000, G = F.stueck({ art: 'gold', k: 0.003, farbe: 0xe8b040, wichtig: 1, ao: 0.5, malen: wie(0xffe490, 0.3, 1, 0.7) });
  for (let i = 0; i < 17; i++) { const x = (z() - 0.5) * 0.92, q = (z() - 0.5) * 0.54; G.dazu(K.dreh([x, H(x, q) + 0.01, q], [[0, -0.011], [0.055, -0.011], [0.055, 0.011], [0, 0.011]], 0.004, { rot: [(z() - 0.5) * 1.7, 0, (z() - 0.5) * 1.7] })); }
  G.dazu(K.dreh([-0.26, 0.6, -0.06], [[0, -0.1], [0.05, -0.1], [0.018, -0.06], [0.018, 0], [0.07, 0.04], [0.085, 0.13], [0.07, 0.13], [0.05, 0.05], [0, 0.03]], 0.006, { rot: [0.25, 0, 0.45] }));
  for (const [x, q, r, f] of [[0.2, 0.12, 0.05, 0xc42a3a], [-0.05, 0.2, 0.042, 0x2a8ac4], [0.34, -0.08, 0.045, 0x3aa85a]]) F.stueck({ art: 'juwel', k: 0.004, farbe: f, wichtig: 1 }).dazu(K.stein([x, H(x, q) + 0.03, q], [r, r * 0.9, r], 4, { n: 9 }));
}
// ---------- Portal in die zweite Ebene ----------
// Ein geborstener Bogen aus verkohlten Blöcken um eine freie Öffnung (Ellipse, in der im Spiel der Strudel steht, js/ebene.js). Die Blöcke
// sind behauene Steine (quader), Hörner und Krallen Rohre, nur die Schädel sind geknetet. Was glühen soll – Runen, Risse, Augen der
// Schädel –, ist ein eigenes Ding: portalRunen liegt genau auf portal.
const HORNFARBE = [[0, 0x2a1f1a], [0.3, 0x15100e], [0.7, 0x4a3a2e], [1, 0xc8b492]];
const TOR = { a: 1.68, b: 2.24, y: 2.45 }; // Öffnung: halbe Breite, halbe Höhe, Mitte
// Zeichen aus Strichzügen, −0,5…0,5 breit, −0,7…0,7 hoch: Auge, Dreizack, Klauen, Sanduhr … frei erfunden, keine echten Runen
const ZEICHEN = [
  [[[-0.42, 0.5], [0.42, 0.5], [0, -0.65], [-0.42, 0.5]], [[0, 0.32], [0, -0.12]]],
  [[[-0.45, -0.1], [0, 0.25], [0.45, -0.1], [0, -0.45], [-0.45, -0.1]], [[0, 0.05], [0, -0.25]], [[0, 0.4], [0, 0.7]], [[-0.3, 0.28], [-0.45, 0.55]], [[0.3, 0.28], [0.45, 0.55]]],
  [[[-0.36, 0.68], [-0.26, 0], [-0.38, -0.6]], [[0, 0.7], [0.08, 0], [-0.02, -0.7]], [[0.36, 0.68], [0.42, 0], [0.32, -0.6]]],
  [[[-0.3, -0.7], [-0.3, 0.7]], [[-0.3, 0.6], [0.36, 0.44]], [[-0.3, 0.06], [0.36, -0.1]], [[-0.3, -0.48], [0.36, -0.64]]],
  [[[-0.42, -0.65], [0, 0.7], [0.42, -0.65]], [[-0.25, -0.1], [0.25, -0.1]], [[0, -0.1], [0, -0.62]]],
  [[[-0.4, 0.65], [0.4, 0.65], [-0.4, -0.65], [0.4, -0.65], [-0.4, 0.65]]],
  [[[0.28, 0.66], [-0.28, 0.36], [-0.42, -0.1], [-0.16, -0.5], [0.3, -0.66]], [[0.1, 0.2], [0.22, -0.15]]],
  [[[-0.42, 0.66], [-0.3, 0.1], [0.3, 0.1], [0.42, 0.66]], [[0, 0.1], [0, -0.7]], [[-0.26, -0.36], [0.26, -0.36]], [[0, 0.66], [0, 0.36]]],
];
// Schädel eines Gehörnten ohne Unterkiefer, als Schlussstein und fürs Totem: Mitte p, Blick nach v, Maß s. Gibt ort(x, y, z) in seinen Maßen zurück
function daemonenschaedel(T, p, v, s, an, o = {}) {
  const f = norm(v), r = norm(kreuz([0, 1, 0], f)), h = kreuz(f, r), q = (x, y, z) => plus(plus(plus(p, r, x * s), h, y * s), f, z * s), tief = 0x0c0605, w = an.kn ? { knochen: an.kn } : {};
  const S = T.stueck({ art: 'knochen', k: 0.07 * s, farbe: 0xa8946e, wichtig: 1.5, ao: 0.8, malen: beide(flecken(0x3a2a1e, 0.35, 0.5, 1.2 / s), ([x, y, z], n, c) => c.map((e) => e * (0.5 + 0.5 * stufe(-0.5, 0.5, n[1]))), wie(0xe0d0a8, 0.3, 1, 0.5)), ...w, ...o });
  S.dazu(K.ei(q(0, 0.05, 0), [0.36 * s, 0.31 * s, 0.34 * s])).dazu(K.ei(q(0, -0.27, 0.24), [0.2 * s, 0.2 * s, 0.2 * s])).dazu(K.kap(q(0, -0.1, 0.33), q(0, -0.4, 0.4), 0.13 * s, 0.11 * s));
  for (const x of [1, -1]) {
    S.dazu(K.kap(q(x * 0.37, 0.12, 0.17), q(x * 0.07, -0.05, 0.38), 0.1 * s, 0.075 * s)).dazu(K.kap(q(x * 0.34, -0.08, 0.12), q(x * 0.16, -0.36, 0.32), 0.085 * s, 0.07 * s)).dazu(K.kap(q(x * 0.24, 0.2, -0.02), q(x * 0.46, 0.27, -0.04), 0.14 * s, 0.125 * s));
    S.weg(K.ei(q(x * 0.185, -0.1, 0.36), [0.105 * s, 0.085 * s, 0.17 * s]), 0.03 * s, tief);
  }
  S.weg(K.kap(q(0, -0.2, 0.5), q(0, -0.31, 0.53), 0.03 * s, 0.055 * s), 0.02 * s, tief);
  const Z = T.stueck({ art: 'knochen', k: 0.004 * s, farbe: 0xd8c8a0, wichtig: 1.1, grat: 0, nah: true, ...w, ...o, malen: wie(0xf0e4c4, 0, 1, 0.3) }); for (const [x, l, d] of [[0.045, 0.14, 0.032], [0.115, 0.3, 0.046], [0.18, 0.13, 0.03]]) for (const e of [1, -1]) Z.dazu(K.kap(q(x * e, -0.44, 0.44 - x * 0.6), q(x * 1.08 * e, -0.5 - l, 0.46 - x * 0.6), d * s, 0.004 * s));
  return q;
}
// Bogen und Runen in einem: [portal, portalRunen]
function torbau() {
  const T = new Traeger('portal', { stufen: [{ dreiecke: 3500 }, { dreiecke: 700, klein: 0.9 }], gitter: 0.026 }), R = new Traeger('portalRunen', { stufen: [{ dreiecke: 420 }] }), an = { g: null, w: 0 }, z = zufall(41), j = (a) => (z() - 0.5) * 2 * a;
  const { a: A, b: B, y: M } = TOR, innen = (w) => [A * Math.sin(w), M + B * Math.cos(w)], aussen = (w, t) => { const n = norm([Math.sin(w) / A, Math.cos(w) / B, 0]), p = innen(w); return [p[0] + n[0] * t, p[1] + n[1] * t]; }, rand = (y) => A * Math.sqrt(Math.max(0, 1 - ((y - M) / B) ** 2));
  // Farben: Kohle, oben Asche, zur Öffnung hin durchgeglüht, an den Kanten abgestoßen
  const ton = (hell, heiss = 0) => ([x, y], n) => { const e = Math.hypot(x / A, (y - M) / B), g = Math.max(heiss, stufe(1.34, 1.02, e) * (y > 0.3 ? 0.8 : 0.3)), c = mische(lin(0x221b1e), lin(0x564d4a), 0.12 + 0.75 * stufe(0.25, 0.95, n[1])).map((v) => v * hell * (0.7 + 0.3 * stufe(-0.9, 0.2, n[1]))); return mische(c, lin(0x6a1608), g * (n[1] > 0.5 ? 0.45 : 0.9)); };
  const kante = (hell, heiss = 0) => { const t = ton(hell, heiss); return (p, n) => mische(t(p, n).map((v) => v * 1.5), lin(0x7c6e66), 0.3); };
  const stein = (E, o = {}) => { const hell = 0.8 + z() * 0.45, f = Array.from({ length: 8 }, () => (o.f || 0.055) * (z() < 0.22 ? 2.6 : 0.8 + z() * 0.5)); T.dran(an, 'fels', (fern) => (fern && o.nah ? null : quader(E, { f: (i) => f[i], farbe: ton(hell, o.heiss), kante: kante(hell, o.heiss), fern, unten: !!o.unten }))); return E; };
  // Ein Block. Q: Viereck [innen unten, außen unten, außen oben, innen oben] von vorn gesehen, [hinten, vorn] · o.kipp: Vorderseite geneigt · o.dreh: danach verschoben
  const block = (Q, [z0, z1], o = {}) => { const cx = Q.reduce((s, q) => s + q[0], 0) / 4, cy = Q.reduce((s, q) => s + q[1], 0) / 4, k = o.kipp || [j(0.05), j(0.05)], F = [0, 1, 3, 2].map((i) => Q[i]), E = F.map((q) => [...q, z0]).concat(F.map(([x, y]) => [x, y, z1 + (x - cx) * k[0] + (y - cy) * k[1]])); return stein(o.dreh ? E.map(o.dreh) : E, o); };
  // Brocken: Mitte p, Maße m, gedreht um w [y, z]
  const brocken = (p, m, [wy, wz], o = {}) => stein(Array.from({ length: 8 }, (_, i) => { const q = m.map((v, k) => v * 0.5 * (((i >> k) & 1) * 2 - 1) * (1 - z() * 0.28)), a = [q[0] * Math.cos(wz) - q[1] * Math.sin(wz), q[0] * Math.sin(wz) + q[1] * Math.cos(wz), q[2]]; return [p[0] + a[0] * Math.cos(wy) + a[2] * Math.sin(wy), p[1] + a[1], p[2] - a[0] * Math.sin(wy) + a[2] * Math.cos(wy)]; }), { f: 0.05, unten: true, ...o });
  // Auf der Vorderseite eines Blocks: Ort (u nach außen, v nach oben, 0…1) und Normale
  const auf = (X, u, v) => [0, 1, 2].map((k) => (1 - v) * ((1 - u) * X[4][k] + u * X[5][k]) + v * ((1 - u) * X[6][k] + u * X[7][k])), lot = (X) => { const n = norm(kreuz(plus(X[7], X[4], -1), plus(X[6], X[5], -1))); return n[2] < 0 ? n.map((v) => -v) : n; };
  // Zeichen i mitten auf den Block X: dunkle Kerbe im Stein, darin die Glut. hoch: wo bei dem Zeichen oben ist
  const zeichen = (X, i, s, hoch = [0, 1, 0]) => {
    const m = auf(X, 0.5, 0.5), n = lot(X), r = norm(kreuz(hoch, n)), u = kreuz(n, r), L = ZEICHEN[i].flatMap((P) => P.slice(1).map((q, k) => [P[k], q].map(([x, y]) => plus(plus(m, r, x * s), u, y * s))));
    T.dran(an, 'fels', (fern) => (fern ? null : striche(L, n, 0.14 * s + 0.05, 0.008, lin(0x080404)))); R.dran(an, 'glut', () => striche(L, n, 0.14 * s, 0.016, lin(0xff5a14), lin(0xd02a08)));
  };
  const riss = (X, P, b = 0.04) => R.dran(an, 'glut', () => striche(P.slice(1).map((q, i) => [auf(X, ...P[i]), auf(X, ...q)]), lot(X), b, 0.012, lin(0xff4a10), lin(0xa01c04))); // gezackt über die Vorderseite

  // Zwei Stufen; sie reichen unter den Boden, damit am Hang nichts schwebt
  for (const [L, y, h, v] of [[[-2.8, -1.25, 0.2, 1.45, 2.75], 0.13, -0.95, 1.28], [[-2.3, -0.8, 0.75, 2.35], 0.25, -0.75, 0.9]]) for (let i = 1; i < L.length; i++) { const g = 0.018, x0 = L[i - 1] + g, x1 = L[i] - g, t = y + j(0.025), v1 = v + j(0.07); block([[x0, -0.35], [x1, -0.35], [x1, t], [x0, t + j(0.03)]], [h + j(0.06), v1], { f: 0.045, kipp: [j(0.04), 0] }); }
  // Pfeiler: waagerechte Lagen, innen dem Oval nach
  const Y = [0.24, 0.9, 1.5, 2.02, 2.5], W = [2.5, 2.42, 2.5, 2.4, 2.46], P = { '1': [], '-1': [] };
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const g = 0.02, y0 = Y[i] + g, y1 = Y[i + 1] - g, a0 = Math.max(0.42, rand(y0)), a1 = rand(y1), b0 = W[i] + j(0.06), b1 = W[i + 1] + j(0.06) * (i < 3 ? 1 : 0), t = [-0.56 + j(0.05), 0.55 + j(0.07)], e = (x, y) => [x * s, y + j(0.012)];
    if (i) { P[s].push(block([e(a0, y0), e(b0, y0), e(b1, y1), e(a1, y1)], t)); continue; }
    block([e(a0, y0), e(1.62, y0), e(1.6, y1), e(a1, y1)], [t[0], t[1] - 0.06]); P[s].push(block([e(1.66, y0), e(b0 + 0.12, y0), e(b1 + 0.1, y1), e(1.64, y1)], [t[0] - 0.1, t[1] + 0.12])); // unten: Keil unter der Öffnung, außen der Eckstein
  }
  // Bogen: Keilsteine. Rechts ist er geborsten: einer halb weggeschlagen, einer hängt schief im Nichts
  const g = Math.PI / 180, bogen = (w0, w1, t0, t1, tz, o = {}) => block([innen(w0 * g + 0.011), aussen(w0 * g + 0.008, t0), aussen(w1 * g - 0.008, t1), innen(w1 * g - 0.011)], tz, o), rad = (w) => [Math.sin(w * g) / A, Math.cos(w * g) / B, 0];
  const L = [[-89, -70, 0.8, 0.86], [-70, -50, 0.9, 0.84], [-50, -31, 0.8, 0.9], [-31, -11.5, 0.84, 0.8]].map(([a, b, s, t]) => bogen(a, b, s, t, [-0.54 + j(0.05), 0.54 + j(0.07)])), R1 = bogen(70, 89, 0.72, 0.8, [-0.55, 0.57]), R2 = bogen(11.5, 31, 0.82, 0.66, [-0.52, 0.56]);
  bogen(57, 70, 0.24, 0.6, [-0.42, 0.4], { f: 0.1, heiss: 0.35 }); bogen(-11.5, 11.5, 0.84, 0.84, [-0.6, 0.62]);
  const c = innen(43 * g), frei = bogen(33, 50, 0.78, 0.7, [-0.45, 0.44], { f: 0.075, heiss: 0.12, unten: true, dreh: (p) => { const x = p[0] - c[0], y = p[1] - c[1]; return [c[0] + x * Math.cos(0.3) + y * Math.sin(0.3) + 0.3, c[1] - x * Math.sin(0.3) + y * Math.cos(0.3) + 0.2, p[2] + 0.1]; } });
  for (const [p, m, w] of [[[2.45, 3.62, 0.25], [0.3, 0.22, 0.28], [0.6, 0.5]], [[2.0, 3.86, -0.2], [0.2, 0.26, 0.2], [1.2, -0.4]], [[2.72, 4.25, 0.05], [0.24, 0.17, 0.2], [0.3, 0.9]]]) brocken(p, m, w, { nah: true, heiss: 0.25 });
  // Trümmer am Fuß, die meisten unter der Bruchstelle
  for (const [p, m, w, nah] of [[[2.62, 0.3, 1.15], [0.78, 0.6, 0.62], [0.5, 0.35]], [[1.95, 0.22, 1.45], [0.5, 0.42, 0.44], [1.1, -0.3]], [[2.86, 0.12, 0.4], [0.4, 0.34, 0.5], [0.2, 0.2]], [[2.3, 0.06, 1.85], [0.3, 0.24, 0.3], [0.7, 0.4], 1], [[-2.75, 0.14, 1.3], [0.5, 0.4, 0.46], [0.9, 0.25]], [[-2.3, 0.06, 1.72], [0.3, 0.26, 0.28], [0.4, 0.6], 1]]) brocken(p, m, w, { nah: !!nah });

  // Hörner, Krallen, Stoßzähne
  const q = daemonenschaedel(T, [0, 4.94, 0.52], [0, 0.1, 1], 1.1, an);
  T.horn({ p: q(0.42, 0.26, -0.03), an }, { paar: true, tief: 0.4, d: [[1, 0.02, 0.05], [1, 0.25, 0.1], [0.55, 1, 0.2], [-0.35, 1, 0.3]], L: 1.95, r: 0.185, ringe: 12, n: 8, rillen: 0.06, voll: 1.7, farben: HORNFARBE, fern: 5 });
  T.horn({ p: q(0.3, 0.02, 0.2), an }, { paar: true, tief: 0.3, d: [[1, -0.2, 0.3], [0.8, -0.8, 0.5], [-0.2, -1, 0.7], [-0.8, -0.3, 0.7]], L: 0.95, r: 0.1, ringe: 8, n: 6, voll: 1.5, farben: HORNFARBE, fern: 2 });
  for (const [w, t, l, s] of [[-82, 0.74, 0.95], [-60, 0.78, 1.15], [-40, 0.76, 1.05], [-21, 0.72, 0.8], [80, 0.68, 1.1], [22, 0.66, 0.85]]) { const p = aussen(w * g, t), d = norm(rad(w)); T.horn({ p: [...p, j(0.12)], an }, { tief: 0.8, d: [d, [d[0], d[1] + 0.35, 0], [d[0] * 0.35, 1, 0.1]], L: l, r: 0.125, ringe: 5, n: 6, voll: 1.5, farben: KOHLE, fern: 2 }); }
  for (const s of [1, -1]) T.horn({ p: [2.34 * s, -0.12, 1.02], an }, { tief: 0, d: [[0.35 * s, 1, 0.45], [0.2 * s, 1, 0.15], [-0.35 * s, 1, -0.25], [-0.9 * s, 0.7, -0.4]], L: 2.3, r: 0.165, ringe: 9, n: 7, voll: 1.8, knick: 0.04, farben: KNOCHEN, bruch: s > 0 ? [0.62, 0xa89068] : null, fern: 3 });
  // Schädel im Mauerwerk
  const SCH = []; for (const [X, r, v] of [[P['-1'][2], 0.215, [0.1, 0.05, 1]], [L[1], 0.235, [-0.1, 0.15, 1]], [P['1'][1], 0.22, [-0.15, 0.05, 1]], [R1, 0.215, [0.1, 0.1, 1]]]) T.schaedel(plus(auf(X, 0.5, 0.52), [0, 0, 1], -0.02), r, v, an, { farbe: 0xa8987a, wichtig: 1 }), SCH.push([plus(auf(X, 0.5, 0.52), [0, 0, 1], -0.02), r, v]);
  // Zeichen und Risse
  [[P['-1'][0], 0, 0.3], [P['-1'][1], 3, 0.27], [P['-1'][3], 5, 0.24], [P['1'][0], 7, 0.3], [P['1'][2], 1, 0.25], [P['1'][3], 2, 0.24]].forEach(([X, i, s]) => zeichen(X, i, s));
  [[L[0], 4, 0.33, -79.5], [L[2], 6, 0.36, -40.5], [L[3], 2, 0.34, -21], [R2, 7, 0.34, 21]].forEach(([X, i, s, w]) => zeichen(X, i, s, rad(w))); zeichen(frei, 0, 0.3, [Math.sin(0.9), Math.cos(0.9), 0]);
  riss(R1, [[0.1, 1], [0.22, 0.72], [0.12, 0.5], [0.2, 0.2], [0.12, 0]]); riss(P['1'][3], [[0.16, 1], [0.1, 0.55], [0.2, 0.25], [0.14, 0]]); riss(L[1], [[0.02, 0.1], [0.12, 0.3], [0.06, 0.55], [0.16, 0.85], [0.1, 1]]); riss(R2, [[0, 0.85], [0.2, 0.78], [0.32, 0.92], [0.5, 0.86]]); riss(P['-1'][0], [[0.02, 0.9], [0.14, 0.7], [0.1, 0.4], [0.2, 0.05]]);
  // Glut in den Augenhöhlen: Mitte, Blick, Halbmesser
  const auge = (m, n, r) => { const e = norm(kreuz([0, 1, 0], n)), h = kreuz(norm(n), e), a = lin(0xffa030), b = lin(0xd02806), Z = [0, 1, 2, 3, 4, 5].map((i) => plus(plus(m, e, Math.cos(i * 1.0472) * r), h, Math.sin(i * 1.0472) * r * 0.75)), N = norm(n); R.dran(an, 'glut', () => ({ P: Float32Array.from([m, ...Z].flat()), N: Float32Array.from(Array(7).fill(N).flat()), C: Float32Array.from([a, ...Array(6).fill(b)].flat()), I: Uint32Array.from(Z.flatMap((_, i) => [0, i + 1, ((i + 1) % 6) + 1])) })); };
  for (const x of [1, -1]) auge(q(0.185 * x, -0.1, 0.27), [0.1 * x, 0.1, 1], 0.1);
  for (const [p, r, v] of SCH) { const n = norm(v), e = norm(kreuz([0, 1, 0], n)); for (const x of [1, -1]) auge(plus(plus(p, e, 0.4 * x * r), n, 0.66 * r), n, 0.22 * r); }
  return [T, R];
}
// Stufen: nah, fern (nur die geschlossene Truhe steht auch in der Ferne)
export const DINGE = {
  truhe() { const F = new Figur('truhe', { stufen: [{ dreiecke: 1700 }, { dreiecke: 300, klein: 0.95 }] }); truhenkasten(F); truhendeckel(F); return F; },
  truheAuf() { const F = new Figur('truheAuf', { stufen: [{ dreiecke: 1700 }] }); truhenkasten(F); schatz(F); return F; },
  // Das Scharnier liegt im Ursprung
  truheDeckel() { const F = new Figur('truheDeckel', { stufen: [{ dreiecke: 1000 }] }); F.in(ANGEL.map((v) => -v), 1, () => truhendeckel(F)); return F; },
  portal: () => torbau()[0], portalRunen: () => torbau()[1],
};
