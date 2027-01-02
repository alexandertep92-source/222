// Arschhero – die Gegner aus Grundformen, geknetet (siehe knete.mjs). Vorn ist +z, oben +y, die Füße stehen auf 0.
import { K, Figur, TAU, stufe, lin, treffer } from './knete.mjs';

// Gelenke für die Teile-Animation (js/crowd.js): [Drehpunkt x, y, z, Art + Phasenversatz]
const ART = { leg: 1, arm: 2, wing: 3, ear: 4, tail: 5, spider: 6, lid: 7, wave: 8, head: 9, gelee: 10 };
const gel = (art, p, off = 0) => [p[0], p[1], p[2], ART[art] + off];
// Beinpaar: links und rechts gegenläufig
const beine = (x, y, z, off = 0) => (s) => gel('leg', [x * s, y, z], (off + (s < 0 ? 0.5 : 0)) % 1);
const arme = (x, y, z, off = 0) => (s) => gel('arm', [x * s, y, z], (off + (s < 0 ? 0.5 : 0)) % 1);
const ohren = (x, y, z) => (s) => gel('ear', [x * s, y, z]);
const rausch = (x, y, z) => (Math.sin(x * 1.7 + Math.sin(y * 2.3 + z)) + Math.sin(y * 1.9 + Math.sin(z * 2.1 + x * 1.3)) + Math.sin(z * 1.6 + Math.sin(x * 2.7 + y * 0.7))) / 3; // -1 … 1
const mische = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Augenlid: Zorn 0…3 (Neigung zur Nase hin) und Öffnung 0 (zu) … 7 (weit offen). Sorte 0 Tier, 1 dunkel, 2 Bernsteinglut, 3 rote Glut
export const auge = (sorte, zorn, offen) => ({ sorte, zorn, offen });

export const GEGNER = {
  slime() {
    const F = new Figur('slime'), kopf = gel('gelee', [0, 0, 0]);
    const S = F.stueck({ art: 'gelee', k: 0.24, gelenk: kopf, farbe: 0x5ecb58, malen: ([x, y, z], n, c) => mische(mische(c, lin(0x2f9a4a), 0.75 * (1 - stufe(0.02, 0.3, y))), lin(0xb4f58c), 0.65 * stufe(0.62, 1.02, y)) });
    S.dazu(K.ei([0, 0.44, 0], [0.62, 0.46, 0.58])).dazu(K.ei([0, 0.13, 0], [0.72, 0.15, 0.7]));
    S.dazu(K.kette([[0, 0.8, -0.02], [0.02, 0.98, -0.06], [0.1, 1.08, -0.14]], [0.2, 0.1, 0.035]), { k: 0.2 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.3, r = 0.68 + (i % 3) * 0.03; S.dazu(K.ei([Math.sin(a) * r, 0.07, Math.cos(a) * r], [0.17, 0.085, 0.17]), { k: 0.12 }); }
    S.weg(K.ei([0, 0.33, 0.62], [0.15, 0.065, 0.16], { bieg: [2.2, 0] }), 0.05, 0x14502a);
    F.stueck({ art: 'haut', k: 0.03, farbe: 0xff7d8c, wichtig: 0.6, gelenk: kopf }).dazu(K.ei([0, 0.3, 0.52], [0.075, 0.035, 0.07]));
    F.augenPaar([0.19, 0.55, 0.51], [0.135, 0.17, 0.1], { blick: [0.3, 0.16, 1], lid: 0x3da54a, sorte: auge(0, 0, 6), gelenk: kopf });
    return F;
  },
  bigSlime() {
    const F = new Figur('bigSlime', { mass: 1.6 }), kopf = gel('gelee', [0, 0, 0]);
    const S = F.stueck({ art: 'gelee', k: 0.4, gelenk: kopf, farbe: 0x4b9be8, malen: ([x, y, z], n, c) => mische(mische(c, lin(0x2766b8), 0.75 * (1 - stufe(0.02, 0.55, y))), lin(0xb5e4ff), 0.6 * stufe(1.15, 1.85, y)) });
    S.dazu(K.ei([0, 0.82, 0], [1.04, 0.82, 0.98])).dazu(K.ei([0, 0.24, 0], [1.2, 0.26, 1.16]));
    S.paar(K.kette([[0.46, 1.42, 0], [0.62, 1.68, -0.04], [0.6, 1.9, -0.12]], [0.24, 0.13, 0.05]), { k: 0.26 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.2, r = 1.12 + (i % 3) * 0.05; S.dazu(K.ei([Math.sin(a) * r, 0.11, Math.cos(a) * r], [0.27, 0.13, 0.27]), { k: 0.18 }); }
    S.weg(K.ei([0, 0.62, 1.02], [0.42, 0.17, 0.3], { bieg: [0.5, 0] }), 0.08, 0x122c60);
    F.stueck({ art: 'knochen', k: 0.01, farbe: 0xfff6e0, wichtig: 0.7, gelenk: kopf }).paar(K.kap([0.2, 0.62, 0.92], [0.2, 0.75, 0.95], 0.065, 0.02));
    F.stueck({ art: 'haut', k: 0.03, farbe: 0xff8296, wichtig: 0.6, gelenk: kopf }).dazu(K.ei([0, 0.52, 0.86], [0.22, 0.08, 0.16]));
    F.augenPaar([0.36, 1.08, 0.83], [0.24, 0.28, 0.17], { blick: [0.32, 0.18, 1], lid: 0x2f74c8, sorte: auge(0, 2, 5), gelenk: kopf });
    return F;
  },
  lavaSlime() {
    const F = new Figur('lavaSlime', { mass: 1.3 }), kopf = gel('gelee', [0, 0, 0]);
    const S = F.stueck({ art: 'glut', k: 0.25, ao: 0.5, gelenk: kopf, farbe: 0xff7a1c, malen: ([x, y, z], n, c) => mische(mische(c, lin(0xffc94a), 0.85 * stufe(0.75, 1.2, y)), lin(0xd6431a), 0.7 * stufe(0.35, 0.02, y)) });
    S.dazu(K.ei([0, 0.58, 0], [0.74, 0.58, 0.71])).dazu(K.ei([0, 0.17, 0], [0.84, 0.18, 0.82])); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.25; S.dazu(K.ei([Math.sin(a) * 0.8, 0.09, Math.cos(a) * 0.78], [0.19, 0.1, 0.19]), { k: 0.13 }); }
    S.weg(K.ei([0, 0.45, 0.76], [0.23, 0.08, 0.2], { bieg: [-1.1, 0] }), 0.05, 0x6b1408);
    // Schollen aus erkalteter Kruste: wie ein Panzer über Scheitel und Rücken, dazwischen leuchtet die Lava. Das Gesicht bleibt frei
    const R = F.stueck({ art: 'fels', k: 0.02, gelenk: kopf, farbe: 0x6d4a40, wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(0xb08468), 0.65 * stufe(0.25, 0.95, n[1])) });
    [[0, 1.32, 0.23], [0.95, 0.98, 0.2], [-0.95, 1.0, 0.19], [2.0, 0.95, 0.24], [-2.05, 0.93, 0.23], [3.14, 0.9, 0.24], [1.6, 0.5, 0.2], [-1.6, 0.52, 0.21], [2.35, 0.42, 0.23], [-2.35, 0.4, 0.23], [3.14, 0.32, 0.24], [2.0, -0.02, 0.17], [-2.0, 0.0, 0.18], [2.75, -0.06, 0.18], [-2.75, -0.06, 0.18]].forEach(([a, e, r], i) => { const c = Math.cos(e), d = [Math.sin(a) * c, Math.sin(e), Math.cos(a) * c], t = treffer(S, [d[0] * 2, 0.55 + d[1] * 2, d[2] * 2], d.map((v) => -v), 0.0); R.dazu(K.stein(t.p, [r, 0.075, r * (0.82 + (i % 3) * 0.09)], i + 3, { dir: t.n, n: 11, k: 0.35 })); });
    F.stueck({ art: 'knochen', k: 0.01, farbe: 0xffe9c0, wichtig: 0.8, gelenk: kopf }).paar(K.kap([0.14, 0.37, 0.7], [0.145, 0.5, 0.74], 0.05, 0.012));
    F.augenPaar([0.215, 0.76, 0.6], [0.15, 0.165, 0.11], { blick: [0.3, 0.22, 1], lid: 0x5a2c20, sorte: auge(0, 3, 5), gelenk: kopf });
    return F;
  },
  boar() {
    const F = new Figur('boar', { mass: 1.2 }), kopf = gel('head', [0, 0.86, 0.34]), fell = 0x8a5c3c, dunkel = 0x4c3022;
    const B = F.stueck({ art: 'fell', k: 0.2, farbe: fell, malen: ([x, y, z], n, c) => mische(c, lin(0xc09068), 0.55 * (1 - stufe(0.42, 0.72, y)) * stufe(-0.95, 0.1, z)) });
    B.dazu(K.ei([0, 0.82, -0.3], [0.47, 0.45, 0.56])).dazu(K.ei([0, 0.94, 0.08], [0.47, 0.46, 0.46])).dazu(K.ei([0, 0.88, -0.66], [0.36, 0.36, 0.32]));
    B.dazu(K.ei([0, 0.88, 0.56], [0.36, 0.35, 0.36]), { gelenk: kopf }).dazu(K.kap([0, 0.76, 0.72], [0, 0.7, 1.02], 0.24, 0.165), { gelenk: kopf, farbe: 0xa9744c });
    B.paar(K.ei([0.17, 0.7, 0.78], [0.15, 0.13, 0.17]), { gelenk: kopf, farbe: 0xa9744c }); // Backen
    // Stirnwulst: zieht die Brauen herunter
    B.paar(K.kap([0.08, 1.06, 0.8], [0.3, 1.17, 0.72], 0.075, 0.06), { gelenk: kopf, farbe: 0x6b4630, k: 0.08 });
    // Beine: kurz und kräftig, im Kreuzgang
    B.paar(K.kap([0.27, 0.66, 0.24], [0.29, 0.2, 0.3], 0.19, 0.115), { gelenk: beine(0.27, 0.62, 0.24), farbe: 0x714a32, k: 0.12 });
    B.paar(K.kap([0.27, 0.66, -0.56], [0.29, 0.2, -0.62], 0.2, 0.115), { gelenk: beine(0.27, 0.62, -0.56, 0.5), farbe: 0x714a32, k: 0.12 });
    const H = F.stueck({ art: 'leder', k: 0.02, farbe: 0x35231c, wichtig: 0.7 });
    H.paar(K.dreh([0.29, 0.02, 0.31], [[0, 0], [0.12, 0], [0.105, 0.16], [0, 0.17]], 0.03), { gelenk: beine(0.27, 0.62, 0.24) }).paar(K.dreh([0.29, 0.02, -0.61], [[0, 0], [0.12, 0], [0.105, 0.16], [0, 0.17]], 0.03), { gelenk: beine(0.27, 0.62, -0.56, 0.5) });
    // Rüssel
    const N = F.stueck({ art: 'haut', k: 0.03, farbe: 0xe0a08c, wichtig: 0.9, gelenk: kopf }).dazu(K.dreh([0, 0.7, 1.12], [[0, -0.06], [0.16, -0.06], [0.17, 0.05], [0, 0.06]], 0.035, { rot: [Math.PI / 2 - 0.12, 0, 0], s: [1.08, 0.86] }));
    { const t = treffer(N, [0.07, 0.73, 2], [0, 0, -1]); F.stueck({ art: 'haut', k: 0.01, farbe: 0x5e2a28, wichtig: 2, gelenk: kopf }).paar(K.ei(t.p, [0.034, 0.05, 0.02], { rot: [-0.12, 0, 0] })); }
    // Hauer
    F.stueck({ art: 'knochen', k: 0.01, farbe: 0xfff4dc, wichtig: 1.1, gelenk: kopf }).paar(K.kette([[0.15, 0.56, 0.98], [0.25, 0.58, 1.08], [0.29, 0.72, 1.12], [0.26, 0.86, 1.1]], [0.06, 0.06, 0.042, 0.012]));
    // Mähne: Büschel vom Kopf bis zum Rücken
    const M = F.stueck({ art: 'haar', k: 0.09, farbe: dunkel, malen: ([x, y, z], n, c) => mische(c, lin(0x7d5236), 0.35 * stufe(1.3, 1.6, y)) });
    for (let i = 0; i < 8; i++) { const u = i / 7, z = 0.62 - u * 1.3, y = 1.17 + Math.sin(u * 2.2) * 0.13 - u * 0.1, h = 0.17 + Math.sin(u * Math.PI) * 0.13; M.dazu(K.kap([0, y, z], [0, y + h, z - 0.16 - u * 0.05], 0.12 - u * 0.035, 0.018), { gelenk: i < 2 ? kopf : null }); }
    // Ohren
    const O = F.stueck({ art: 'fell', k: 0.05, farbe: 0x6b4630, wichtig: 0.9 });
    O.paar(K.blatt([0.25, 1.1, 0.5], [0.36, 0.135, 0.05], { rot: [-0.3, 0.45, -0.75], woelb: [2.6, 0.5], form: [0.7, 1, 0.95, 0.7, 0.34, 0.06] }), { gelenk: ohren(0.24, 1.12, 0.52) });
    // Schwanz
    F.stueck({ art: 'haar', k: 0.03, farbe: dunkel, wichtig: 0.7 }).dazu(K.kette([[0, 0.98, -0.92], [0, 1.06, -1.05], [0.05, 0.98, -1.14], [0.07, 0.86, -1.15]], [0.035, 0.028, 0.045, 0.012]), { gelenk: gel('tail', [0, 0.95, -0.88]) });
    F.augenPaar([0.195, 0.965, 0.82], [0.085, 0.095, 0.07], { blick: [0.42, 0.22, 1], lid: 0x6b4630, sorte: auge(0, 3, 5), gelenk: kopf });
    return F;
  },
  hedgehog() {
    const F = new Figur('hedgehog'), kopf = gel('head', [0, 0.45, 0.35]), creme = 0xe3bf94;
    const B = F.stueck({ art: 'haut', k: 0.16, farbe: creme });
    B.dazu(K.ei([0, 0.44, 0.02], [0.52, 0.41, 0.56])).dazu(K.ei([0, 0.46, 0.42], [0.33, 0.3, 0.27]), { gelenk: kopf }).dazu(K.kap([0, 0.42, 0.6], [0, 0.4, 0.82], 0.15, 0.075), { gelenk: kopf });
    B.paar(K.ei([0.28, 0.1, 0.3], [0.12, 0.1, 0.17]), { gelenk: beine(0.28, 0.3, 0.28), farbe: 0xb98a63, k: 0.09 }).paar(K.ei([0.28, 0.1, -0.32], [0.12, 0.1, 0.17]), { gelenk: beine(0.28, 0.3, -0.32, 0.5), farbe: 0xb98a63, k: 0.09 });
    B.paar(K.ei([0.24, 0.72, 0.4], [0.09, 0.1, 0.05], { rot: [-0.2, 0.4, -0.4] }), { gelenk: kopf, k: 0.04, farbe: 0xcf9f78 });
    F.stueck({ art: 'auge', k: 0.01, farbe: 0x241a1c, wichtig: 1.8, gelenk: kopf }).dazu(K.ei([0, 0.44, 0.89], [0.07, 0.06, 0.055]));
    F.stueck({ art: 'haut', k: 0.01, farbe: 0xe89a80, wichtig: 1.4, gelenk: kopf }).paar(K.ei([0.215, 0.4, 0.6], [0.055, 0.036, 0.03], { rot: [0, 0.75, 0] }));
    // Stachelkleid: dunkler Pelz, helle Spitzen
    const P = F.stueck({ art: 'fell', k: 0.07, farbe: 0x5b4334 });
    P.dazu(K.ei([0, 0.53, -0.1], [0.56, 0.47, 0.6]));
    P.nur(K.ei([0, 0.62, -0.32], [0.8, 0.62, 0.78]), 0.08);
    const S = F.stueck({ art: 'knochen', k: 0.012, farbe: 0x6b4c38, ao: 0.8, wichtig: 1.2 }), n = 74;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + 0.5) / n * 1.12, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.39996, d = [Math.cos(a) * r, y, Math.sin(a) * r];
      if (d[2] > 0.52 - Math.max(0, d[1]) * 0.2 || d[1] < -0.02) continue;
      const m = [d[0] * 0.52, 0.52 + d[1] * 0.43, -0.12 + d[2] * 0.56], z = [d[0], d[1] + 0.12, d[2] - 0.5], l = Math.hypot(...z), L = 0.24 + (i % 3) * 0.035;
      S.dazu(K.kap(m, [m[0] + (z[0] / l) * L, m[1] + (z[1] / l) * L, m[2] + (z[2] / l) * L], 0.056, 0.008), { farbe2: 0xf3dfb2 });
    }
    F.augenPaar([0.155, 0.54, 0.64], [0.075, 0.09, 0.05], { blick: [0.45, 0.2, 1], lid: 0xc49a70, sorte: auge(1, 2, 6), gelenk: kopf });
    return F;
  },
  bat() {
    const F = new Figur('bat', { schwebt: true }), pelz = 0x6d4a92;
    const B = F.stueck({ art: 'fell', k: 0.1, farbe: pelz, malen: ([x, y, z], n, c) => mische(c, lin(0xb79ad6), 0.7 * stufe(0.0, 0.2, z) * (1 - stufe(0.2, 0.36, y + Math.abs(x) * 0.6))) });
    B.dazu(K.ei([0, 0.38, 0], [0.31, 0.3, 0.29])).dazu(K.ei([0, 0.18, -0.02], [0.2, 0.19, 0.19])).dazu(K.ei([0, 0.33, 0.24], [0.13, 0.09, 0.1]), { farbe: 0x8a66b2 });
    for (const [x, y] of [[0, 0.1], [0.09, 0.14], [-0.09, 0.14]]) B.dazu(K.kap([x, y + 0.08, 0.14], [x * 1.1, y - 0.04, 0.23], 0.06, 0.012), { k: 0.05, farbe: 0xb79ad6 }); // Brustfell
    B.paar(K.kap([0.09, 0.04, 0.0], [0.1, -0.06, 0.04], 0.045, 0.03), { k: 0.04, farbe: 0x3f2a5c });
    const O = F.stueck({ art: 'fell', k: 0.04, farbe: pelz });
    O.paar(K.blatt([0.13, 0.52, -0.01], [0.44, 0.125, 0.045], { rot: [0, -0.15, -0.35], woelb: [-3, 0], form: [0.8, 1, 0.9, 0.66, 0.32, 0.05] }), { gelenk: ohren(0.16, 0.6, 0) });
    O.weg(K.ei([0.21, 0.72, 0.06], [0.055, 0.14, 0.04], { rot: [0, -0.15, -0.35] }), 0.03, 0xd88fae).weg(K.ei([-0.21, 0.72, 0.06], [0.055, 0.14, 0.04], { rot: [0, 0.15, 0.35] }), 0.03, 0xd88fae);
    // Flügel: Haut mit Bogenrand, darauf die Fingerknochen. Zur Spitze hin schlagen sie weiter aus
    const fl = (s) => gel('wing', [0.2 * s, 0.4, 0]), W = F.stueck({ art: 'umhang', k: 0.03, farbe: 0x6440a0, wichtig: 1.1, ao: 0.25, gewicht: ([x]) => stufe(0.12, 0.85, Math.abs(x)) * 0.75 + 0.25, malen: ([x, y, z], n, c) => mische(c, lin(0x9a6cc8), 0.5 * stufe(0.35, 1.0, Math.abs(x))) });
    W.paar(K.platte([0.2, 0.4, -0.03], [[0, -0.12], [0, 0.12], [0.3, 0.3], [0.62, 0.42], [0.98, 0.34], [0.86, 0.16], [0.88, -0.06], [0.7, 0.0], [0.6, -0.2], [0.44, -0.08], [0.3, -0.28], [0.18, -0.12]], 0.04, 0.018, { woelb: [-0.12, 0] }), { gelenk: fl });
    const A = F.stueck({ art: 'fell', k: 0.03, farbe: 0x452c6e, wichtig: 0.9, gewicht: ([x]) => stufe(0.12, 0.85, Math.abs(x)) * 0.75 + 0.25 });
    A.paar(K.kette([[0.2, 0.44, 0], [0.46, 0.68, -0.02], [0.82, 0.8, -0.08], [1.17, 0.74, -0.16]], [0.06, 0.045, 0.035, 0.014]), { gelenk: fl }).paar(K.kap([0.8, 0.8, -0.07], [0.79, 0.24, -0.09], 0.024, 0.01), { gelenk: fl }).paar(K.kap([0.6, 0.74, -0.04], [0.5, 0.16, -0.05], 0.024, 0.01), { gelenk: fl });
    F.stueck({ art: 'auge', k: 0.01, farbe: 0x2a1838, wichtig: 0.6 }).dazu(K.ei([0, 0.38, 0.33], [0.045, 0.032, 0.03]));
    F.stueck({ art: 'knochen', k: 0.005, farbe: 0xfff4e0, wichtig: 0.8 }).paar(K.kap([0.055, 0.28, 0.3], [0.055, 0.19, 0.315], 0.024, 0.006));
    F.augenPaar([0.135, 0.45, 0.235], [0.085, 0.095, 0.06], { blick: [0.4, 0.1, 1], lid: 0x4d3270, sorte: auge(2, 3, 5) });
    return F;
  },
  spider() {
    const F = new Figur('spider'), leib = 0x40304f;
    const B = F.stueck({ art: 'panzer', k: 0.09, farbe: leib, malen: ([x, y, z], n, c) => mische(c, lin(0x6a5486), 0.5 * stufe(0.2, 0.9, n[1])) });
    B.dazu(K.ei([0, 0.46, 0.2], [0.27, 0.21, 0.28])).dazu(K.ei([0, 0.6, -0.42], [0.42, 0.36, 0.46])).dazu(K.kap([0, 0.5, 0], [0, 0.52, -0.15], 0.12, 0.13)).dazu(K.kap([0, 0.56, -0.8], [0, 0.54, -0.96], 0.12, 0.03));
    F.stueck({ art: 'panzer', k: 0.01, farbe: 0xe6505a, wichtig: 1.4, ao: 0.6 }).dazu(K.ei([0, 0.6, -0.42], [0.428, 0.368, 0.468])).nur(K.platte([0, 0.9, -0.44], [[0, 0.34], [-0.1, 0.2], [-0.05, 0.1], [-0.2, 0.0], [-0.09, -0.06], [-0.15, -0.2], [0, -0.33], [0.15, -0.2], [0.09, -0.06], [0.2, 0.0], [0.05, 0.1], [0.1, 0.2]], 0.7, 0.02, { rot: [Math.PI / 2, 0, 0] }), 0.012);
    const L = F.stueck({ art: 'panzer', k: 0.03, farbe: 0x4a3a60, wichtig: 1.5, ao: 0.7 });
    for (let i = 0; i < 4; i++) {
      const z = 0.34 - i * 0.19, r = (s) => gel('spider', [s * 0.2, 0.44, z], ((i + (s > 0 ? 1 : 0)) % 2) * 0.5 + i * 0.06), v = [0.5, 0.16, -0.2, -0.56][i];
      L.paar(K.kette([[0.18, 0.44, z], [0.44, 0.74, z + v * 0.45], [0.72, 0.6, z + v * 0.8], [0.9, 0.26, z + v * 1.05], [1.0, 0.0, z + v * 1.2]], [0.075, 0.062, 0.055, 0.04, 0.018]), { gelenk: r, farbe2: 0x8b6fae });
    }
    const Z = F.stueck({ art: 'panzer', k: 0.02, farbe: 0x2c2038, wichtig: 0.8 }); Z.paar(K.kap([0.085, 0.36, 0.42], [0.075, 0.27, 0.5], 0.06, 0.045), { gelenk: (s) => gel('ear', [s * 0.08, 0.38, 0.4]) });
    F.stueck({ art: 'knochen', k: 0.005, farbe: 0xffe9d2, wichtig: 0.8 }).paar(K.kap([0.075, 0.27, 0.5], [0.055, 0.15, 0.49], 0.032, 0.006), { gelenk: (s) => gel('ear', [s * 0.08, 0.38, 0.4]) });
    F.augenPaar([0.1, 0.52, 0.425], [0.078, 0.08, 0.05], { blick: [0.25, 0.3, 1], lid: 0x2c2038, sorte: auge(3, 2, 6) });
    F.augenPaar([0.205, 0.565, 0.33], [0.045, 0.045, 0.035], { blick: [0.9, 0.4, 1], lid: 0x2c2038, sorte: auge(3, 0, 7) });
    return F;
  },
  kobold() {
    const F = new Figur('kobold'), kopf = gel('head', [0, 0.68, 0]), haut = 0x8f66d8, hellv = 0xc7a4f2;
    const B = F.stueck({ art: 'haut', k: 0.09, farbe: haut, malen: ([x, y, z], n, c) => mische(c, lin(hellv), 0.75 * stufe(0.35, 0.9, n[2]) * stufe(0.22, 0.12, Math.abs(x)) * stufe(0.3, 0.4, y) * stufe(0.66, 0.56, y)) });
    B.dazu(K.ei([0, 0.44, 0.0], [0.19, 0.2, 0.17])).dazu(K.kap([0, 0.5, 0], [0, 0.64, 0.0], 0.15, 0.1));
    B.dazu(K.ei([0, 0.94, 0.03], [0.36, 0.29, 0.3]), { gelenk: kopf }).dazu(K.ei([0, 0.81, 0.12], [0.25, 0.15, 0.2]), { gelenk: kopf }).dazu(K.kap([0, 0.93, 0.3], [0, 0.9, 0.4], 0.055, 0.05), { gelenk: kopf, farbe: 0xa57fe6, k: 0.06 });
    B.paar(K.kap([0.07, 1.06, 0.26], [0.27, 1.13, 0.2], 0.055, 0.045), { gelenk: kopf, k: 0.06 }); // Brauenwulst
    B.weg(K.ei([0, 0.79, 0.35], [0.17, 0.05, 0.14], { bieg: [1.6, 0] }), 0.03, 0x3a1030);
    B.paar(K.kap([0.15, 0.58, 0], [0.29, 0.44, 0.06], 0.075, 0.058), { gelenk: arme(0.17, 0.6, 0.02), k: 0.06 }).paar(K.kap([0.29, 0.44, 0.06], [0.32, 0.36, 0.2], 0.055, 0.05), { gelenk: arme(0.17, 0.6, 0.02), k: 0.05 }).paar(K.ei([0.325, 0.35, 0.24], [0.075, 0.07, 0.085]), { gelenk: arme(0.17, 0.6, 0.02), k: 0.04 });
    B.paar(K.kap([0.1, 0.34, 0], [0.13, 0.12, 0.01], 0.09, 0.062), { gelenk: beine(0.1, 0.34, 0), k: 0.06 }).paar(K.ei([0.14, 0.055, 0.08], [0.085, 0.058, 0.15]), { gelenk: beine(0.1, 0.34, 0), k: 0.06 });
    B.paar(K.blatt([0.24, 0.96, -0.01], [0.62, 0.135, 0.05], { rot: [0.05, 0.3, -1.12], woelb: [-3.4, 0.35], form: [0.75, 1, 0.92, 0.66, 0.34, 0.05] }), { gelenk: ohren(0.28, 1.0, 0), k: 0.05 });
    B.dazu(K.kette([[0, 0.4, -0.12], [0, 0.28, -0.3], [0.03, 0.36, -0.48], [0.04, 0.56, -0.54]], [0.06, 0.04, 0.032, 0.026]), { gelenk: gel('tail', [0, 0.4, -0.12]) }).dazu(K.platte([0.04, 0.64, -0.55], [[-0.1, -0.04], [0, 0.0], [0.1, -0.04], [0, 0.14]], 0.05, 0.022, { rot: [-0.2, 0, 0] }), { gelenk: gel('tail', [0, 0.4, -0.12]), k: 0.02, farbe: 0xe0525c });
    const Z = F.stueck({ art: 'knochen', k: 0.005, farbe: 0xfff6e2, wichtig: 0.8, gelenk: kopf });
    Z.paar(K.kap([0.1, 0.775, 0.3], [0.105, 0.85, 0.325], 0.028, 0.008)).paar(K.kap([0.035, 0.83, 0.335], [0.035, 0.775, 0.345], 0.024, 0.01));
    F.stueck({ art: 'knochen', k: 0.03, farbe: 0xf2c65a, wichtig: 1, gelenk: kopf }).paar(K.kette([[0.16, 1.14, 0.04], [0.25, 1.28, 0.02], [0.22, 1.42, -0.04]], [0.07, 0.05, 0.012]), { farbe2: 0xfff0c4 });
    const T = F.stueck({ art: 'leder', k: 0.02, farbe: 0x6b3f2c, wichtig: 0.8 }); T.dazu(K.ring([0, 0.35, 0], 0.17, 0.038, { s: [1.08, 0.98] })).dazu(K.platte([0, 0.25, 0.15], [[-0.11, 0.1], [0.11, 0.1], [0.08, -0.1], [0, -0.13], [-0.08, -0.1]], 0.03, 0.012, { rot: [-0.12, 0, 0], woelb: [-2, 0] }));
    F.stueck({ art: 'stahl', k: 0.005, farbe: 0xdfe8f2, wichtig: 1, gelenk: gel('arm', [0.17, 0.6, 0.02]) }).dazu(K.platte([0.33, 0.42, 0.52], [[-0.045, -0.2], [0.045, -0.2], [0.055, 0.02], [0, 0.22], [-0.045, 0.02]], 0.03, 0.01, { rot: [1.3, 0, 0] }));
    F.stueck({ art: 'leder', k: 0.01, farbe: 0x5b3a28, wichtig: 0.7, gelenk: gel('arm', [0.17, 0.6, 0.02]) }).dazu(K.kap([0.33, 0.33, 0.18], [0.33, 0.365, 0.32], 0.032, 0.032)).dazu(K.kap([0.25, 0.37, 0.33], [0.41, 0.37, 0.33], 0.028, 0.028), { farbe: 0xe8b94c });
    F.augenPaar([0.145, 0.985, 0.275], [0.095, 0.1, 0.06], { blick: [0.4, 0.14, 1], lid: 0x7a54c0, sorte: auge(2, 3, 5), gelenk: kopf });
    return F;
  },
  shaman() {
    const F = new Figur('shaman'), haut = 0x86bf58, kopf = gel('head', [0, 0.86, 0]), stab = gel('arm', [0.24, 0.8, 0.05], 0.5);
    // Umhang aus Leder mit Fransen
    const R = F.stueck({ art: 'stoff', k: 0.05, farbe: 0xa8744a, malen: ([x, y, z], n, c) => mische(c, lin(0x6d4630), 0.5 * stufe(0.16, 0.02, y)) });
    R.dazu(K.dreh([0, 0, 0], [[0, 0.06], [0.36, 0.05], [0.4, 0.1], [0.32, 0.4], [0.2, 0.72], [0.12, 0.84], [0, 0.86]], 0.03));
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; R.dazu(K.kap([Math.sin(a) * 0.37, 0.12, Math.cos(a) * 0.37], [Math.sin(a) * 0.42, 0.015, Math.cos(a) * 0.42], 0.075, 0.03), { k: 0.03 }); }
    F.stueck({ art: 'stoff', k: 0.005, farbe: 0xf2cf82, wichtig: 0.8 }).dazu(K.ring([0, 0.3, 0], 0.372, 0.017)).dazu(K.ring([0, 0.235, 0], 0.388, 0.017));
    // Fellkragen
    const P = F.stueck({ art: 'haar', k: 0.06, farbe: 0xe9dcc0, wichtig: 0.9 });
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; P.dazu(K.kap([Math.sin(a) * 0.17, 0.79, Math.cos(a) * 0.17], [Math.sin(a) * 0.31, 0.66 + (i % 2) * 0.03, Math.cos(a) * 0.3], 0.085, 0.022), { k: 0.05 }); }
    const B = F.stueck({ art: 'haut', k: 0.08, farbe: haut, malen: ([x, y, z], n, c) => mische(c, lin(0xb7dc7c), 0.5 * stufe(1.08, 0.92, y) * stufe(0, 0.6, n[2])) });
    B.dazu(K.ei([0, 1.13, 0.03], [0.35, 0.29, 0.31]), { gelenk: kopf }).dazu(K.ei([0, 1.0, 0.12], [0.26, 0.15, 0.21]), { gelenk: kopf });
    B.dazu(K.kette([[0, 1.13, 0.3], [0, 1.09, 0.42], [0, 1.0, 0.47]], [0.06, 0.075, 0.06]), { gelenk: kopf, k: 0.07, farbe: 0xa0d06a });
    B.paar(K.blatt([0.26, 1.13, -0.02], [0.72, 0.135, 0.05], { rot: [0.05, 0.3, -1.32], woelb: [-3.4, 0.3], form: [0.75, 1, 0.92, 0.66, 0.34, 0.05] }), { gelenk: ohren(0.3, 1.16, 0), k: 0.05 });
    B.weg(K.ei([0, 0.945, 0.33], [0.15, 0.03, 0.14], { bieg: [-1.2, 0] }), 0.025, 0x35210f);
    // Arme: links hebt beschwörend die Hand, rechts hält sie den Stab
    const la = gel('arm', [-0.24, 0.8, 0.05]);
    B.dazu(K.kap([-0.22, 0.76, 0.02], [-0.4, 0.68, 0.16], 0.075, 0.055), { gelenk: la }).dazu(K.kap([-0.4, 0.68, 0.16], [-0.44, 0.8, 0.3], 0.05, 0.05), { gelenk: la }).dazu(K.ei([-0.445, 0.86, 0.33], [0.07, 0.085, 0.06]), { gelenk: la, k: 0.04 });
    B.dazu(K.kap([0.22, 0.76, 0.02], [0.38, 0.64, 0.12], 0.075, 0.055), { gelenk: stab }).dazu(K.kap([0.38, 0.64, 0.12], [0.46, 0.68, 0.24], 0.05, 0.05), { gelenk: stab }).dazu(K.ei([0.47, 0.7, 0.26], [0.075, 0.085, 0.075]), { gelenk: stab, k: 0.04 });
    F.stueck({ art: 'knochen', k: 0.005, farbe: 0xfff6e2, wichtig: 0.8, gelenk: kopf }).paar(K.kap([0.1, 0.93, 0.32], [0.115, 1.03, 0.35], 0.03, 0.008));
    // Kopfputz: Band mit Federn
    const D = F.stueck({ art: 'leder', k: 0.02, farbe: 0x7b4a2c, wichtig: 0.8, gelenk: kopf }); D.dazu(K.ring([0, 1.29, 0.0], 0.285, 0.045, { s: [1.04, 0.95], rot: [-0.12, 0, 0] }));
    F.stueck({ art: 'juwel', k: 0.01, farbe: 0x6df0a0, wichtig: 0.6, gelenk: kopf }).dazu(K.ei([0, 1.27, 0.29], [0.055, 0.06, 0.035]));
    const feder = (x, y, z, rot, f, l) => { const Q = F.stueck({ art: 'stoff', k: 0.01, farbe: f, wichtig: 1, gelenk: gel('ear', [0, 1.3, -0.05], 0.25), malen: ([X, Y, Z], n, c) => mische(c, lin(0xfff2d6), 0.8 * stufe(y + l * 0.55, y + l * 0.85, Y)) }); Q.dazu(K.blatt([x, y - l * 0.05, z], [l * 1.02, 0.082, 0.022], { rot, woelb: [-1.5, -0.25], form: [0.35, 0.6, 0.92, 1, 0.82, 0.4, 0.05] })); };
    feder(0, 1.36, -0.12, [-0.2, 0, 0], 0xe0503f, 0.5); feder(-0.16, 1.33, -0.1, [-0.15, 0.2, 0.42], 0xf2b63c, 0.42); feder(0.16, 1.33, -0.1, [-0.15, -0.2, -0.42], 0x3fa6d8, 0.42);
    // Stab: krummes Holz, oben eingerollt um den Kristall
    F.stueck({ art: 'griff', k: 0.03, farbe: 0x7a4e30, wichtig: 1.1, gelenk: stab }).dazu(K.kette([[0.5, 0.02, 0.24], [0.46, 0.5, 0.27], [0.49, 0.95, 0.27], [0.45, 1.4, 0.27], [0.36, 1.6, 0.27], [0.38, 1.84, 0.27], [0.58, 1.86, 0.27], [0.62, 1.68, 0.27]], [0.035, 0.04, 0.042, 0.045, 0.048, 0.045, 0.036, 0.018], { n: 5 }));
    F.stueck({ art: 'glut', k: 0.01, farbe: 0x7dffa4, ao: 0, wichtig: 0.9, gelenk: stab }).dazu(K.ei([0.48, 1.7, 0.27], [0.085, 0.115, 0.085]));
    F.augenPaar([0.15, 1.185, 0.28], [0.095, 0.1, 0.06], { blick: [0.38, 0.14, 1], lid: 0x6ea347, sorte: auge(0, 2, 5), gelenk: kopf });
    return F;
  },
  treasure() {
    const F = new Figur('treasure', { mass: 1.2 }), haut = 0x8fc85a, tuch = 0x23808c, kopf = gel('head', [0, 0.86, 0.04]), sack = gel('ear', [0, 0.7, -0.24]), ra = gel('arm', [0.24, 0.82, 0.02]);
    const W2 = F.stueck({ art: 'stoff', k: 0.07, farbe: tuch, malen: ([x, y, z], n, c) => mische(c, lin(0x155460), 0.6 * stufe(0.62, 0.38, y)) });
    W2.dazu(K.ei([0, 0.62, 0.02], [0.25, 0.25, 0.22])).dazu(K.dreh([0, 0.34, 0.02], [[0, 0], [0.27, 0], [0.24, 0.16], [0, 0.2]], 0.03, { s: [1, 0.9] }));
    W2.dazu(K.kap([0.2, 0.8, 0.02], [0.36, 0.64, 0.06], 0.095, 0.08), { gelenk: ra }).dazu(K.kap([-0.2, 0.8, 0.02], [-0.32, 0.88, -0.1], 0.095, 0.08));
    F.stueck({ art: 'stoff', k: 0.02, farbe: 0xf4b93f, wichtig: 0.7 }).dazu(K.ring([0, 0.36, 0.02], 0.27, 0.05, { s: [1, 0.9] })).dazu(K.ring([0.375, 0.62, 0.065], 0.055, 0.042, { dir: [0.16, -0.16, 0.04] }), { gelenk: ra });
    const G2 = F.stueck({ art: 'leder', k: 0.02, farbe: 0x4b2c1c, wichtig: 0.7 }); G2.dazu(K.ring([0, 0.5, 0.02], 0.235, 0.045, { s: [1.03, 0.92] }));
    F.stueck({ art: 'stoff', k: 0.07, farbe: 0xf4b93f, wichtig: 0.9 }).dazu(K.ei([0, 0.62, 0.02], [0.257, 0.257, 0.229])).dazu(K.dreh([0, 0.34, 0.02], [[0, 0], [0.27, 0], [0.24, 0.16], [0, 0.2]], 0.038, { s: [1, 0.9] })).nur(K.kasten([0, 0.62, 0.3], [0.04, 0.34, 0.26], 0.015), 0.01);
    F.stueck({ art: 'gold', k: 0.01, farbe: 0xffcb3d, wichtig: 1 }).dazu(K.kasten([0, 0.5, 0.245], [0.075, 0.065, 0.03], 0.018));
    const B = F.stueck({ art: 'haut', k: 0.08, farbe: haut, malen: ([x, y, z], n, c) => { c = mische(c, lin(0xbfe586), 0.5 * stufe(1.12, 0.98, y) * stufe(0, 0.6, n[2])); return c; } });
    B.dazu(K.ei([0, 1.16, 0.08], [0.37, 0.3, 0.31]), { gelenk: kopf }).dazu(K.ei([0, 1.03, 0.17], [0.28, 0.16, 0.22]), { gelenk: kopf }).dazu(K.kette([[0, 1.15, 0.36], [0, 1.13, 0.48], [0, 1.08, 0.55]], [0.07, 0.085, 0.07]), { gelenk: kopf, k: 0.07, farbe: 0xa9d96e });
    B.paar(K.blatt([0.27, 1.14, 0.04], [0.72, 0.135, 0.05], { rot: [0.05, 0.3, -1.2], woelb: [-3.4, 0.35], form: [0.75, 1, 0.92, 0.66, 0.34, 0.05] }), { gelenk: ohren(0.32, 1.18, 0.06), k: 0.05 });
    B.weg(K.ei([0, 0.985, 0.385], [0.2, 0.06, 0.15], { bieg: [1.8, 0] }), 0.03, 0x4a1420);
    B.dazu(K.ei([0.4, 0.55, 0.12], [0.085, 0.09, 0.085]), { gelenk: ra }).dazu(K.ei([-0.34, 0.95, -0.2], [0.085, 0.085, 0.085]));
    F.stueck({ art: 'stoff', k: 0.08, farbe: 0x322848, gelenk: kopf, wichtig: 1 }).dazu(K.ei([0, 1.16, 0.08], [0.384, 0.314, 0.324])).nur(K.kasten([0, 1.262, 0.12], [0.5, 0.115, 0.42], 0.05, { bieg: [0.15, 0] }), 0.02);
    const Z = F.stueck({ art: 'knochen', k: 0.004, farbe: 0xfff8e6, wichtig: 0.8, gelenk: kopf }); Z.dazu(K.kasten([0, 1.02, 0.36], [0.15, 0.028, 0.05], 0.015, { bieg: [1.6, 0] }));
    F.stueck({ art: 'gold', k: 0.004, farbe: 0xffcb3d, wichtig: 0.4, gelenk: kopf }).dazu(K.ei([0.07, 1.02, 0.41], [0.028, 0.034, 0.02]));
    const L = F.stueck({ art: 'stoff', k: 0.04, farbe: 0x3f639a, wichtig: 0.8 }); L.paar(K.kap([0.13, 0.36, 0.02], [0.15, 0.17, 0.02], 0.1, 0.075), { gelenk: beine(0.14, 0.42, 0.02) });
    F.stueck({ art: 'leder', k: 0.05, farbe: 0x744428, wichtig: 0.9 }).paar(K.ei([0.16, 0.08, 0.09], [0.1, 0.085, 0.17]), { gelenk: beine(0.14, 0.42, 0.02) }).paar(K.kette([[0.16, 0.07, 0.2], [0.16, 0.08, 0.3], [0.16, 0.17, 0.35]], [0.07, 0.05, 0.022]), { gelenk: beine(0.14, 0.42, 0.02) });
    // Zipfelmütze
    const M = F.stueck({ art: 'stoff', k: 0.06, farbe: tuch, gelenk: kopf }); M.dazu(K.dreh([0, 1.34, 0.04], [[0, 0], [0.3, 0], [0.24, 0.17], [0.12, 0.34], [0, 0.4]], 0.03, { s: [1.02, 0.94], rot: [-0.12, 0, 0] })).dazu(K.kette([[0, 1.62, 0], [0.12, 1.8, -0.03], [0.28, 1.8, -0.02], [0.36, 1.66, 0.02]], [0.13, 0.095, 0.07, 0.045]));
    F.stueck({ art: 'stoff', k: 0.03, farbe: 0xf4b93f, wichtig: 0.8, gelenk: kopf }).dazu(K.ring([0, 1.36, 0.045], 0.29, 0.062, { s: [1.04, 0.95], rot: [-0.12, 0, 0] }));
    F.stueck({ art: 'gold', k: 0.01, farbe: 0xffcb3d, wichtig: 0.8, gelenk: kopf }).dazu(K.ei([0.37, 1.6, 0.03], [0.075, 0.075, 0.075]));
    // Goldsack
    const S = F.stueck({ art: 'stoff', k: 0.16, farbe: 0xd0a163, gelenk: sack, wichtig: 0.9, malen: ([x, y, z], n, c) => mische(c, lin(0x9a6e3f), 0.6 * stufe(0.75, 0.42, y)) }); S.dazu(K.ei([0, 0.86, -0.66], [0.55, 0.47, 0.47])).dazu(K.ei([0, 0.62, -0.62], [0.52, 0.32, 0.45])).dazu(K.kap([0, 1.24, -0.56], [0, 1.4, -0.54], 0.2, 0.18));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; S.dazu(K.kap([Math.sin(a) * 0.16, 1.36, -0.54 + Math.cos(a) * 0.16], [Math.sin(a) * 0.31, 1.52, -0.54 + Math.cos(a) * 0.29], 0.055, 0.04), { k: 0.06 }); }
    F.stueck({ art: 'leder', k: 0.02, farbe: 0x6b3f22, wichtig: 0.7, gelenk: sack }).dazu(K.ring([0, 1.31, -0.555], 0.21, 0.045, { rot: [0.05, 0, 0] }));
    const C = F.stueck({ art: 'gold', k: 0.006, farbe: 0xffcb3d, gelenk: sack, wichtig: 1.1 }); C.dazu(K.ei([0, 1.46, -0.54], [0.24, 0.1, 0.22]));
    [[0.12, 1.56, -0.44, 0.9, 0.3], [-0.13, 1.55, -0.5, -0.3, 0.9], [0.03, 1.6, -0.62, -0.9, -0.2], [0.17, 1.55, -0.64, 0.4, -0.9]].forEach(([x, y, z, a, b]) => C.dazu(K.dreh([x, y, z], [[0, -0.018], [0.1, -0.018], [0.1, 0.018], [0, 0.018]], 0.012, { rot: [a, 0, b] })));
    F.augenPaar([0.165, 1.25, 0.335], [0.1, 0.115, 0.065], { blick: [0.36, 0.12, 1], lid: 0x2d2440, sorte: auge(0, 1, 6), gelenk: kopf });
    return F;
  },
  troll() {
    const F = new Figur('troll', { mass: 2.2 }), haut = 0x7d9a66, kopf = gel('head', [0, 2.3, 0.15]), al = gel('arm', [-0.95, 2.15, 0.1], 0.5), ar = gel('arm', [0.95, 2.15, 0.1]);
    const B = F.stueck({ art: 'haut', k: 0.3, farbe: haut, gelenkWeich: 0.14, malen: ([x, y, z], n, c) => {
      c = mische(c, lin(0xbccb98), 0.8 * stufe(0.15, 0.75, n[2]) * stufe(0.62, 0.35, Math.abs(x)) * stufe(0.95, 1.2, y) * stufe(2.1, 1.8, y)); // Bauch
      const m = stufe(0.35, 0.7, n[1] + 0.35 * rausch(x * 5, y * 5, z * 5)) * stufe(1.95, 2.15, y) * stufe(0.35, 0.05, z); return mische(c, lin(0x4f8a3a), m * 0.95); // Moos auf dem Buckel
    } });
    B.dazu(K.ei([0, 1.62, -0.02], [0.8, 0.74, 0.62])).dazu(K.ei([0, 1.42, 0.24], [0.66, 0.58, 0.54])).dazu(K.ei([0, 2.1, -0.14], [0.86, 0.46, 0.5]));
    B.paar(K.kap([0.36, 1.05, 0], [0.42, 0.34, 0.04], 0.32, 0.23), { gelenk: beine(0.38, 1.0, 0), k: 0.2 }).paar(K.ei([0.44, 0.13, 0.16], [0.28, 0.15, 0.4]), { gelenk: beine(0.38, 1.0, 0), k: 0.16 });
    for (const q of [-0.14, 0, 0.14]) B.paar(K.ei([0.44 + q, 0.1, 0.5], [0.075, 0.075, 0.09]), { gelenk: beine(0.38, 1.0, 0), k: 0.05, farbe: 0x9fb283 }); // Zehen
    // links hängt der Arm fast bis zum Boden, rechts stemmt er den Felsbrocken
    B.dazu(K.kap([-0.82, 2.08, 0], [-1.12, 1.5, 0.08], 0.31, 0.22), { gelenk: al, k: 0.22 }).dazu(K.kap([-1.12, 1.5, 0.08], [-1.2, 0.92, 0.24], 0.22, 0.25), { gelenk: al, k: 0.14 }).dazu(K.ei([-1.2, 0.76, 0.28], [0.27, 0.26, 0.28]), { gelenk: al, k: 0.12 });
    for (let i = 0; i < 3; i++) B.dazu(K.kap([-1.32 + i * 0.13, 0.66, 0.42], [-1.29 + i * 0.12, 0.52, 0.42], 0.085, 0.075), { gelenk: al, k: 0.05 });
    B.dazu(K.kap([0.82, 2.08, 0], [1.2, 1.62, 0.12], 0.31, 0.22), { gelenk: ar, k: 0.22 }).dazu(K.kap([1.2, 1.62, 0.12], [1.22, 1.86, 0.5], 0.22, 0.22), { gelenk: ar, k: 0.14 }).dazu(K.ei([1.2, 1.98, 0.58], [0.3, 0.2, 0.3]), { gelenk: ar, k: 0.12 });
    for (let i = 0; i < 4; i++) { const a = -0.7 + i * 0.75; B.dazu(K.kap([1.2 + Math.sin(a) * 0.22, 1.98, 0.6 + Math.cos(a) * 0.22], [1.2 + Math.sin(a) * 0.4, 2.2, 0.6 + Math.cos(a) * 0.4], 0.085, 0.07), { gelenk: ar, k: 0.05 }); }
    F.stueck({ art: 'fels', k: 0.02, farbe: 0x9a958c, wichtig: 0.9, gelenk: ar, malen: ([x, y, z], n, c) => mische(c, lin(0x6f6a66), 0.6 * stufe(0.1, -0.6, n[1])) }).dazu(K.stein([1.2, 2.47, 0.6], [0.47, 0.42, 0.45], 4, { k: 0.3, n: 13 }));
    // Kopf: klein auf dem Buckel, dicke Knollennase, Unterkiefer mit Hauern
    const H = F.stueck({ art: 'haut', k: 0.12, farbe: haut, wichtig: 1.2, gelenk: kopf, malen: ([x, y, z], n, c) => mische(c, lin(0xa8ba86), 0.6 * stufe(2.5, 2.35, y) * stufe(0, 0.5, n[2])) });
    H.dazu(K.ei([0, 2.66, 0.26], [0.4, 0.36, 0.37])).dazu(K.ei([0, 2.42, 0.4], [0.37, 0.2, 0.28])).dazu(K.ei([0, 2.56, 0.7], [0.14, 0.17, 0.14]), { k: 0.08, farbe: 0xa3a06f }).paar(K.ei([0.1, 2.5, 0.66], [0.08, 0.075, 0.08]), { k: 0.06, farbe: 0xa3a06f });
    H.paar(K.kap([0.07, 2.83, 0.57], [0.33, 2.9, 0.45], 0.085, 0.07), { k: 0.08 });
    H.paar(K.blatt([0.32, 2.66, 0.14], [0.46, 0.125, 0.06], { rot: [0, 0.35, -1.35], woelb: [-3, 0.3], form: [0.8, 1, 0.92, 0.66, 0.34, 0.06] }), { gelenk: kopf, k: 0.06 });
    H.weg(K.ei([0, 2.37, 0.66], [0.24, 0.035, 0.16], { bieg: [-0.9, 0] }), 0.03, 0x3b2b20);
    F.stueck({ art: 'knochen', k: 0.005, farbe: 0xfff2d8, wichtig: 0.9, gelenk: kopf }).paar(K.kap([0.17, 2.35, 0.65], [0.2, 2.58, 0.69], 0.055, 0.014));
    const R = F.stueck({ art: 'haar', k: 0.06, farbe: 0x4c3a2c, wichtig: 0.8, gelenk: kopf }); // Haarschopf
    [[0, 0.24], [0.14, 0.2], [-0.14, 0.2], [0.05, 0.06], [-0.07, 0.05]].forEach(([x, z], i) => R.dazu(K.kap([x, 2.97, z], [x * 1.9, 3.18 - (i % 3) * 0.04, z - 0.12], 0.1, 0.02)));
    // Lendenschurz mit Strick und Knochen
    const L = F.stueck({ art: 'leder', k: 0.06, farbe: 0x7a5238, wichtig: 0.9, malen: ([x, y, z], n, c) => mische(c, lin(0x4d3222), 0.6 * stufe(0.95, 0.7, y)) });
    L.dazu(K.dreh([0, 0.86, 0.06], [[0.4, 0], [0.74, 0], [0.78, 0.26], [0.4, 0.3]], 0.03, { s: [1, 0.86] }));
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; L.dazu(K.kap([Math.sin(a) * 0.7, 0.9, 0.06 + Math.cos(a) * 0.6], [Math.sin(a) * 0.74, 0.7 - (i % 2) * 0.05, 0.06 + Math.cos(a) * 0.64], 0.13, 0.05), { k: 0.05 }); }
    F.stueck({ art: 'griff', k: 0.02, farbe: 0xc9a868, wichtig: 0.6 }).dazu(K.ring([0, 1.13, 0.05], 0.755, 0.055, { s: [1, 0.88] }));
    F.stueck({ art: 'knochen', k: 0.03, farbe: 0xf4ead2, wichtig: 0.6 }).dazu(K.kap([-0.17, 1.1, 0.76], [0.17, 1.13, 0.76], 0.045, 0.045)).dazu(K.ei([-0.21, 1.14, 0.76], [0.06, 0.055, 0.055])).dazu(K.ei([-0.21, 1.06, 0.76], [0.06, 0.055, 0.055])).dazu(K.ei([0.21, 1.17, 0.76], [0.06, 0.055, 0.055])).dazu(K.ei([0.21, 1.09, 0.76], [0.06, 0.055, 0.055]));
    F.augenPaar([0.165, 2.73, 0.565], [0.095, 0.095, 0.06], { blick: [0.3, 0.1, 1], lid: 0x62794f, sorte: auge(0, 2, 5), gelenk: kopf });
    return F;
  },
  golem() {
    const F = new Figur('golem', { mass: 2 }), kopf = gel('head', [0, 2.0, 0.1]), G2 = 0xffa52e;
    const farbe = ([x, y, z], n, c) => {
      c = mische(c, lin(0x6b665f), 0.6 * stufe(0.15, -0.7, n[1])); c = mische(c, lin(0xcac8bf), 0.4 * stufe(0.2, 0.9, n[1]));
      return mische(c, lin(0x5fa03e), 0.95 * stufe(0.55, 0.8, n[1] + 0.3 * rausch(x * 6, y * 5, z * 6)) * stufe(1.45, 1.75, y)); // Moos liegt oben auf
    };
    const S = F.stueck({ art: 'fels', k: 0.04, farbe: 0xa09e98, gelenkWeich: 0.02, malen: farbe });
    S.dazu(K.stein([0, 1.55, -0.02], [0.86, 0.68, 0.62], 1, { k: 0.24, n: 15 })).dazu(K.stein([0, 1.02, 0], [0.52, 0.34, 0.44], 7, { k: 0.24, n: 12 }));
    S.paar(K.stein([0.4, 0.7, 0], [0.29, 0.34, 0.3], 3, { k: 0.24, n: 12 }), { gelenk: beine(0.38, 0.9, 0) }).paar(K.stein([0.43, 0.25, 0.06], [0.37, 0.27, 0.42], 5, { k: 0.24, n: 13 }), { gelenk: beine(0.38, 0.9, 0) });
    S.paar(K.stein([1.0, 1.98, 0.02], [0.42, 0.36, 0.4], 6, { k: 0.24, n: 13 }), { gelenk: arme(0.95, 1.85, 0.1) }).paar(K.stein([1.1, 1.41, 0.08], [0.27, 0.27, 0.28], 9, { k: 0.24, n: 12 }), { gelenk: arme(0.95, 1.85, 0.1) }).paar(K.stein([1.14, 0.83, 0.16], [0.38, 0.38, 0.39], 11, { k: 0.24, n: 14 }), { gelenk: arme(0.95, 1.85, 0.1) });
    const H = F.stueck({ art: 'fels', k: 0.05, farbe: 0xaaa8a2, wichtig: 1.2, gelenk: kopf, malen: farbe });
    H.dazu(K.stein([0, 2.36, 0.18], [0.46, 0.37, 0.4], 2, { k: 0.24, n: 14 })).dazu(K.stein([0, 2.13, 0.32], [0.4, 0.17, 0.34], 8, { k: 0.24, n: 11 }), { k: 0.02 }).dazu(K.kasten([0, 2.52, 0.5], [0.38, 0.085, 0.13], 0.06, { bieg: [-0.45, 0] }), { k: 0.05 });
    H.weg(K.ei([0.17, 2.37, 0.6], [0.14, 0.08, 0.13]), 0.04, 0x2b2622).weg(K.ei([-0.17, 2.37, 0.6], [0.14, 0.08, 0.13]), 0.04, 0x2b2622);
    F.stueck({ art: 'glut', k: 0.01, farbe: 0xffc24a, ao: 0, wichtig: 1.8, gelenk: kopf }).paar(K.ei([0.17, 2.37, 0.52], [0.085, 0.05, 0.05], { rot: [0, 0, 0.18] }));
    // Glut in den Ritzen: Rune auf der Brust, Fäuste
    const R = F.stueck({ art: 'glut', k: 0.012, farbe: G2, ao: 0, wichtig: 1, malen: (p, n, c) => mische(c, lin(0xfff0a0), 0.25) }), auf = ([x, y]) => treffer(S, [x, y, 2], [0, 0, -1], 0.008).p;
    [[[0, 1.86], [-0.21, 1.62]], [[-0.21, 1.62], [0.02, 1.4]], [[0.02, 1.4], [0.21, 1.62]], [[0.21, 1.62], [0, 1.86]], [[0.02, 1.4], [0.02, 1.2]]].forEach(([a, b]) => { for (let i = 0; i < 4; i++) { const m = (u) => [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]; R.dazu(K.kap(auf(m(i / 4)), auf(m((i + 1) / 4)), 0.034, 0.034)); } });
    const G3 = F.stueck({ art: 'glut', k: 0.02, farbe: 0xff8a24, ao: 0, wichtig: 0.6 }); G3.dazu(K.ei([0, 2.1, 0.14], [0.26, 0.14, 0.22])).paar(K.ei([0.68, 1.86, 0.02], [0.2, 0.2, 0.2])).paar(K.ei([0.38, 0.96, 0.02], [0.2, 0.14, 0.2]));
    F.stueck({ art: 'glut', k: 0.02, farbe: 0xff8a24, ao: 0, wichtig: 0.6 }).paar(K.ei([1.04, 1.66, 0.06], [0.2, 0.13, 0.2]), { gelenk: arme(0.95, 1.85, 0.1) }).paar(K.ei([1.12, 1.14, 0.12], [0.19, 0.12, 0.19]), { gelenk: arme(0.95, 1.85, 0.1) });
    // Zwei runde Pilze auf der Schulter
    const pi = { gelenk: gel('arm', [-0.95, 1.85, 0.1], 0.5), k: 0.01 };
    for (const [x, y, z, r] of [[-1.04, 2.42, -0.02, 0.2], [-1.2, 2.3, 0.2, 0.13]]) {
      F.stueck({ art: 'pilz', farbe: 0xf3e7cf, wichtig: 0.9, ...pi }).dazu(K.kap([x, y - 0.24, z], [x, y, z], r * 0.36, r * 0.3));
      F.stueck({ art: 'pilz', farbe: 0xe2574c, wichtig: 1.4, ...pi }).dazu(K.ei([x, y, z], [r, r * 0.78, r])).weg(K.kasten([x, y - r, z], [r * 1.3, r, r * 1.3], 0.01), 0.02);
    }
    return F;
  },
  spitter() {
    const F = new Figur('spitter'), kopf = gel('head', [0, 0.75, 0]), gruen = 0x5cae4b, rosa = 0xe8709b;
    const S = F.stueck({ art: 'blatt', k: 0.08, farbe: gruen }); S.dazu(K.kette([[0, 0.0, 0], [0.03, 0.28, -0.07], [-0.02, 0.55, -0.07], [0, 0.86, 0]], [0.2, 0.135, 0.115, 0.14])).dazu(K.ei([0, 0.05, 0], [0.34, 0.1, 0.32]));
    // Blattkranz am Boden
    const L = F.stueck({ art: 'blatt', k: 0.02, farbe: gruen, wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(0x9ed56a), 0.7 * stufe(0.35, 0.75, Math.hypot(x, z))) });
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.6; L.dazu(K.blatt([Math.sin(a) * 0.08, 0.07, Math.cos(a) * 0.08], [0.74, 0.18, 0.035], { rot: [0.95, 0, 0], dreh: a, woelb: [1.5, 0.75], form: [0.4, 0.7, 0.95, 1, 0.8, 0.42, 0.05] }), { gelenk: gel('ear', [Math.sin(a) * 0.12, 0.2, Math.cos(a) * 0.12], (i * 0.23) % 1) }); }
    // Kopf: dicke Blüte mit Kussmund
    const H = F.stueck({ art: 'haut', k: 0.12, farbe: rosa, gelenk: kopf, malen: ([x, y, z], n, c) => { c = mische(c, lin(0xf7b7cf), 0.7 * stufe(0.1, 0.75, n[1])); return c; } });
    H.dazu(K.ei([0, 1.15, -0.02], [0.43, 0.4, 0.42])).dazu(K.kap([0, 1.1, 0.2], [0, 1.08, 0.42], 0.26, 0.2)).paar(K.ei([0.17, 1.42, 0.2], [0.13, 0.13, 0.12]), { k: 0.08 });
    const W = F.stueck({ art: 'haut', k: 0.01, farbe: 0xffdbe8, wichtig: 0.7, gelenk: kopf, ao: 0.6 }); [[-1.15, 0.45, 0.1], [1.25, 0.3, 0.09], [-2.5, 0.65, 0.11], [2.4, 0.75, 0.085], [-1.75, 0.0, 0.085], [3.0, 0.1, 0.11], [2.0, 0.02, 0.08], [0.2, 1.2, 0.075]].forEach(([a, e, r]) => { const d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], t = treffer(H, [d[0] * 2, 1.15 + d[1] * 2, d[2] * 2], d.map((v) => -v), 0.003); W.dazu(K.ei(t.p, [r, 0.026, r * 0.92], { dir: t.n })); });
    H.weg(K.kap([0, 1.08, 0.36], [0, 1.08, 0.75], 0.1, 0.15), 0.03, 0x4a0f28);
    F.stueck({ art: 'haut', k: 0.01, farbe: 0xc43f73, gelenk: kopf, wichtig: 2 }).dazu(K.ring([0, 1.08, 0.57], 0.165, 0.062, { rot: [Math.PI / 2, 0, 0] }));
    // Kelchblätter
    const C = F.stueck({ art: 'blatt', k: 0.02, farbe: 0x4c9a40, wichtig: 1, gelenk: kopf });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.52, d = [Math.sin(a), 0, Math.cos(a)]; C.dazu(K.kette([[d[0] * 0.08, 0.78, d[2] * 0.08], [d[0] * 0.33, 0.82, d[2] * 0.33], [d[0] * 0.5, 0.98, d[2] * 0.5], [d[0] * 0.6, 0.96, d[2] * 0.6]], [0.09, 0.105, 0.06, 0.012])); }
    F.augenPaar([0.175, 1.455, 0.275], [0.095, 0.1, 0.06], { blick: [0.25, 0.2, 1], lid: 0xcf5a86, sorte: auge(0, 1, 5), gelenk: kopf });
    return F;
  },
  bomber() {
    const F = new Figur('bomber'), S = F.stueck({ art: 'haut', k: 0.09, farbe: 0xf4e4c4, malen: ([x, y, z], n, c) => mische(c, lin(0xd9b88a), 0.55 * stufe(0.3, 0.1, y)) });
    S.dazu(K.ei([0, 0.42, 0], [0.27, 0.32, 0.26])).dazu(K.kap([0, 0.5, 0], [0, 0.78, 0], 0.22, 0.24)).paar(K.kap([0.13, 0.2, 0.02], [0.15, 0.08, 0.07], 0.1, 0.085), { gelenk: beine(0.13, 0.24, 0.02), k: 0.06, farbe: 0xe2c79c }).paar(K.kap([0.22, 0.46, 0.04], [0.36, 0.38, 0.1], 0.06, 0.055), { gelenk: arme(0.22, 0.48, 0.04), k: 0.05 });
    S.weg(K.ei([0, 0.36, 0.3], [0.085, 0.045, 0.1], { bieg: [2.4, 0] }), 0.02, 0x5a2418);
    // Hut mit Tupfen, unten Lamellen
    const H = F.stueck({ art: 'haut', k: 0.05, farbe: 0xe24a3c, wichtig: 1.2, malen: ([x, y, z], n, c) => {
      return mische(c, lin(0xb02c2a), 0.65 * stufe(1.0, 0.8, y));
    } });
    const TUPFEN = [[0.5, 0.55, 0.13], [-0.55, 0.42, 0.115], [1.6, 0.4, 0.12], [2.6, 0.62, 0.13], [-1.6, 0.6, 0.13], [-2.6, 0.38, 0.12], [3.6, 0.2, 0.1], [1.05, 0.12, 0.085], [-1.05, 0.1, 0.09], [0.0, 1.02, 0.11], [2.1, 1.05, 0.1], [2.1, 0.12, 0.085], [-2.1, 0.08, 0.09], [0.0, 0.18, 0.09]];
    F.stueck({ art: 'haut', k: 0.01, farbe: 0xf2d8ae, wichtig: 0.8, malen: ([x, y, z], n, c) => mische(c, lin(0xc79a6c), 0.75 * stufe(0.42, 0.2, Math.hypot(x, z))) }).dazu(K.dreh([0, 0.755, 0], [[0, 0], [0.5, 0], [0.53, 0.03], [0, 0.04]], 0.02));
    H.dazu(K.dreh([0, 0.81, 0], [[0, -0.02], [0.3, -0.03], [0.55, -0.02], [0.57, 0.08], [0.46, 0.3], [0.26, 0.46], [0, 0.52]], 0.035));
    const W = F.stueck({ art: 'haut', k: 0.01, farbe: 0xfff4e0, wichtig: 0.8, ao: 0.6 }); TUPFEN.forEach(([a, e, r]) => { const d = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], t = treffer(H, [d[0] * 2, 0.86 + d[1] * 2, d[2] * 2], d.map((v) => -v), 0.004); W.dazu(K.ei(t.p, [r, 0.032, r * 0.94], { dir: t.n })); });
    F.stueck({ art: 'griff', k: 0.01, farbe: 0x5a4030, wichtig: 0.7, gelenk: gel('tail', [0, 1.28, 0]) }).dazu(K.kette([[0, 1.27, 0], [0.01, 1.4, -0.02], [0, 1.5, 0.04]], [0.045, 0.036, 0.03]));
    F.augenPaar([0.105, 0.545, 0.205], [0.075, 0.095, 0.055], { blick: [0.3, 0.05, 1], lid: 0xdcc193, sorte: auge(0, 2, 6) });
    return F;
  },
  mimic() {
    const F = new Figur('mimic', { mass: 1.2 }), lid = gel('lid', [0, 0.84, -0.42]), holz = 0xa8693a, gold = 0xf5bf45, kipp = -0.5;
    const bretter = (v, k) => ([x, y, z], n, c) => { const q = v(x, y, z), r = Math.abs(((q * k) % 1 + 1) % 1 - 0.5) * 2, nr = Math.floor(q * k); c = c.map((w) => w * (0.88 + 0.2 * Math.abs(Math.sin(nr * 12.9)))); return mische(c, lin(0x4a2814), 0.85 * stufe(0.86, 0.97, r)); };
    F.stueck({ art: 'brett', k: 0.02, farbe: holz, farbgenau: 4, malen: bretter((x, y) => y, 5) }).dazu(K.kasten([0, 0.42, 0], [0.64, 0.37, 0.44], 0.1));
    F.stueck({ art: 'haut', k: 0.02, farbe: 0x5b1226, wichtig: 0.7 }).dazu(K.kasten([0, 0.76, 0], [0.54, 0.05, 0.36], 0.05));
    const G2 = F.stueck({ art: 'gold', k: 0.02, farbe: gold, wichtig: 1 }); G2.paar(K.kasten([0.46, 0.42, 0], [0.075, 0.4, 0.475], 0.055)); G2.paar(K.kasten([0.6, 0.07, 0.38], [0.1, 0.07, 0.11], 0.05)).paar(K.kasten([0.6, 0.07, -0.38], [0.1, 0.07, 0.11], 0.05)).dazu(K.kasten([0, 0.72, 0.0], [0.67, 0.045, 0.47], 0.04)).dazu(K.kasten([0, 0.53, 0.46], [0.13, 0.13, 0.05], 0.045));
    F.stueck({ art: 'auge', k: 0.01, farbe: 0x2a1410, wichtig: 0.4 }).dazu(K.ei([0, 0.55, 0.505], [0.035, 0.04, 0.02])).dazu(K.kap([0, 0.54, 0.505], [0, 0.47, 0.5], 0.018, 0.024));
    F.stueck({ art: 'haut', k: 0.05, farbe: 0xf0708e, wichtig: 1, gelenk: gel('tail', [0, 0.86, 0.1]), gewicht: ([, , z]) => stufe(0.1, 0.5, z), malen: ([x], n, c) => mische(c, lin(0xb83e60), 0.5 * stufe(0.05, 0.0, Math.abs(x))) }).dazu(K.kette([[0, 0.8, -0.2], [0, 0.9, 0.12], [0.02, 0.88, 0.46], [0.05, 0.66, 0.6], [0.09, 0.46, 0.66]], [0.12, 0.13, 0.135, 0.12, 0.06]));
    const Z = F.stueck({ art: 'knochen', k: 0.004, farbe: 0xfff3da, wichtig: 1.2 }); for (const x of [-0.46, -0.28, 0.28, 0.46]) Z.dazu(K.kap([x, 0.76, 0.38], [x, 0.99, 0.4], 0.07, 0.014)); for (const z of [0.12, -0.14]) Z.paar(K.kap([0.55, 0.76, z], [0.55, 0.93, z], 0.06, 0.014));
    // Deckel: gewölbt, klappt hinten auf
    const dreh2 = (y, z) => { const c = Math.cos(kipp), s = Math.sin(kipp), Y = y - 0.84, Z2 = z + 0.42; return [0.84 + Y * c - Z2 * s, -0.42 + Y * s + Z2 * c]; }, D = (x, y, z) => [x, ...dreh2(y, z)];
    const um = (y, z) => { const c = Math.cos(-kipp), s = Math.sin(-kipp), Y = y - 0.84, Z2 = z + 0.42; return [0.84 + Y * c - Z2 * s, -0.42 + Y * s + Z2 * c]; };
    const deckel = (r, h, b, o) => K.dreh(D(0, 0.84, 0.0), [[0, -b], [r, -b], [r, b], [0, b]], 0.045, { rot: [kipp, 0, Math.PI / 2], s: [h, 1] });
    const L = F.stueck({ art: 'brett', k: 0.02, farbe: holz, farbgenau: 4, gelenk: lid, malen: ([x, y, z], n, c) => { const [Y, Z2] = um(y, z); return bretter(() => Math.atan2(Z2, Y - 0.84) / 0.52, 1)([x, y, z], n, c); } }).dazu(deckel(0.41, 0.86, 0.6)); L.weg(K.kasten(D(0, 0.54, 0), [0.9, 0.3, 0.7], 0.01, { rot: [kipp, 0, 0] }), 0.05, 0x5b1226);
    const E = F.stueck({ art: 'gold', k: 0.02, farbe: gold, gelenk: lid }); for (const x of [-0.46, 0.46]) E.dazu(K.dreh([x, ...dreh2(0.84, 0)], [[0, -0.075], [0.45, -0.075], [0.45, 0.075], [0, 0.075]], 0.03, { rot: [kipp, 0, Math.PI / 2], s: [0.88, 1] })); E.dazu(K.kasten(D(0, 0.86, 0), [0.67, 0.045, 0.47], 0.04, { rot: [kipp, 0, 0] })); E.weg(K.kasten(D(0, 0.52, 0), [0.9, 0.3, 0.7], 0.01, { rot: [kipp, 0, 0] }), 0.02).weg(K.kasten(D(0, 0.86, 0), [0.57, 0.1, 0.37], 0.03, { rot: [kipp, 0, 0] }), 0.01); F.stueck({ art: 'haut', k: 0.02, farbe: 0x7a1c34, wichtig: 0.6, gelenk: lid }).dazu(K.kasten(D(0, 0.885, 0), [0.56, 0.03, 0.36], 0.02, { rot: [kipp, 0, 0] }));
    const O = F.stueck({ art: 'knochen', k: 0.004, farbe: 0xfff3da, wichtig: 1.1, gelenk: lid }); for (const x of [-0.37, -0.19, 0, 0.19, 0.37]) O.dazu(K.kap(D(x, 0.86, 0.37), D(x, 0.66, 0.39), 0.065, 0.014));
    F.augenPaar(D(0.24, 1.13, 0.31), [0.13, 0.135, 0.09], { blick: [0.22, 0.12, 1], lid: 0x8a5230, sorte: auge(0, 2, 6), gelenk: lid });
    return F;
  },
  ghost() {
    const F = new Figur('ghost', { schwebt: true }), welle = gel('wave', [0, 1.15, 0]);
    const S = F.stueck({ art: 'geist', k: 0.14, farbe: 0xe8f4ff, ao: 0.8, gewicht: ([, y]) => stufe(1.05, 0.2, y), malen: ([x, y, z], n, c) => mische(c, lin(0x8fb8e8), 0.7 * stufe(0.75, 0.05, y)) });
    S.dazu(K.ei([0, 1.28, 0], [0.47, 0.46, 0.45])).dazu(K.dreh([0, 0, 0], [[0, 0.34], [0.46, 0.3], [0.44, 0.75], [0.42, 1.25], [0, 1.3]], 0.03), { gelenk: welle });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2, l = i % 2 ? 0.12 : 0.02; S.dazu(K.kap([Math.sin(a) * 0.38, 0.42, Math.cos(a) * 0.38], [Math.sin(a) * 0.47, l, Math.cos(a) * 0.47 - 0.05], 0.16, 0.05), { gelenk: welle, k: 0.09 }); }
    S.paar(K.kette([[0.36, 1.1, 0.1], [0.56, 1.08, 0.24], [0.66, 1.2, 0.36]], [0.14, 0.105, 0.075]), { gelenk: arme(0.4, 1.25, 0.02), k: 0.12 });
    const M = F.stueck({ art: 'auge', k: 0.01, farbe: 0x25304f, wichtig: 2.5 }); M.dazu(K.ei([0, 1.08, 0.435], [0.1, 0.125, 0.05]));
    F.stueck({ art: 'haut', k: 0.01, farbe: 0xf58fb0, wichtig: 2 }).dazu(K.ei([0, 1.02, 0.465], [0.06, 0.04, 0.03])).paar(K.ei([0.285, 1.185, 0.345], [0.06, 0.036, 0.04], { rot: [0, 0.65, 0] }));
    F.augenPaar([0.165, 1.34, 0.415], [0.1, 0.135, 0.05], { blick: [0.36, 0.1, 1], lid: 0xb7d3f2, sorte: auge(1, 1, 7) });
    return F;
  },
  wisp() {
    const F = new Figur('wisp', { schwebt: true }), w = gel('wave', [0, 0.34, 0.05]), w2 = gel('wave', [0, 0.45, 0.05], 0.3);
    const S = F.stueck({ art: 'geist', k: 0.1, farbe: 0x8ff0ff, ao: 0, gewicht: ([, , z]) => stufe(0.05, -0.55, z), malen: ([x, y, z], n, c) => mische(mische(c, lin(0xe6ffff), 0.9 * stufe(-0.1, 0.22, z)), lin(0x38a8f0), 0.85 * stufe(-0.25, -0.75, z)) });
    S.dazu(K.ei([0, 0.32, 0.02], [0.29, 0.28, 0.28]), { gelenk: w }).dazu(K.kette([[0, 0.33, -0.05], [0, 0.4, -0.38], [0.02, 0.5, -0.66], [0.0, 0.66, -0.88]], [0.25, 0.17, 0.09, 0.014]), { gelenk: w }).dazu(K.kette([[0, 0.5, -0.02], [0, 0.68, -0.16], [0, 0.8, -0.36]], [0.13, 0.085, 0.012]), { gelenk: w2 }).paar(K.kette([[0.17, 0.3, -0.05], [0.28, 0.34, -0.26], [0.3, 0.44, -0.46]], [0.12, 0.07, 0.012]), { gelenk: w });
    F.stueck({ art: 'auge', k: 0.01, farbe: 0x17405c, wichtig: 0.5 }).dazu(K.ei([0, 0.235, 0.275], [0.05, 0.035, 0.03], { bieg: [2, 0] }));
    F.augenPaar([0.1, 0.355, 0.262], [0.062, 0.085, 0.035], { blick: [0.36, 0.06, 1], lid: 0x7fdcf2, sorte: auge(1, 1, 7) });
    return F;
  },
};
