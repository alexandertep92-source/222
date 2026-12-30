// Arschhero – die Gegner mit Skelett, nach Karten geordnet (Baukasten: mensch.mjs, Körperbau: koerper.mjs). Im Spiel heißen
// sie „skel_…“. Jede Karte hat ihr eigenes Volk: Grüne Hügel Goblins und Orks, Herbstwald verfluchtes Holz, Geistermoor
// Untote, Frostgipfel den Eisclan. Dunkle Comic-Fantasy: kantige Umrisse, Zähne, Rost, Knochen, glühende Augen.
import { K, Figur, TAU, stufe, lin, treffer } from './knete.mjs';
import {
  kante, linie, saum, strecke, alle, zopf, masse, mische, mitte, auge, wie, unten, beide, flecken, leib, halsstueck, arme, hand, beine, stiefel, schulterplatten, armschienen, beinschienen, guertel, bahn, umhang,
  fell, fellkragen, federn, fetzen, maske, trichter, kopf, straehnen, aufnaeher, totenkopf, GOLD, STAHL, DUNKELSTAHL, LEDER, LEDER2,
} from './mensch.mjs';

const figur = (id, bau, o) => { const F = new Figur('skel_' + id, { haut: true, gitter: 0.02, bau, ...o }); F.B = masse(bau); return F; };
// Köpfe sind für das Gelenk bei Höhe 1,6 entworfen (z ab dem Gelenk); s macht sie kleiner oder größer
const amKopf = (F, s, fn) => F.in([0, F.B.ny - 1.6 * s, F.B.nz], s, fn);
const KNOCHENFARBE = 0xd8c9a4, ROST = 0x8a4a2a, EISEN = 0x6f6d6c;
const rostig = (s = 0.7, m = 1.3) => flecken(ROST, 0.35, s, m);
const zufall = (seed) => { let s = seed * 7919 + 13; return () => ((s = (s * 16807) % 2147483647) % 10000) / 10000; };

// ---------- Bausteine für Ungeheuer ----------
// Zähne entlang eines Mauls auf der Fläche S: n Stück von −b bis b, Höhe y + k·x², Länge l (nach unten +, nach oben −)
function zaehne(F, S, o) {
  const T = F.stueck({ art: 'knochen', k: 0.003, farbe: o.farbe || KNOCHENFARBE, knochen: 'head', ao: 0.4, grat: 0, wichtig: o.wichtig || 0.75, teil: o.teil }), n = o.n;
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? (i / (n - 1)) * 2 - 1 : 0, x = o.b * t, q = treffer(S, [x, o.y + (o.k || 0) * x * x, 2], [0, 0, -1], o.tief === undefined ? 0.012 : o.tief).p, l = o.l * (o.hauer && (i === o.hauer || i === n - 1 - o.hauer) ? 1.9 : i % 2 ? 1 : 0.72);
    T.dazu(K.kap(q, [q[0] * 1.03, q[1] - l, q[2] + (o.vor === undefined ? 0.012 : o.vor)], o.r || 0.012, 0.002));
  }
  return T;
}
// Krallen an Hand und Fuß, nackte Füße mit drei Zehen
function klauenfuss(F, o) {
  const B = F.B, r = o.r || 1, x = B.fx, S = F.stueck({ art: 'haut', k: 0.035, knochen: B.bein, wichtig: 0.9, ...o });
  S.paar(K.ei([x, 0.055 * r, 0.03], [0.062 * r, 0.055 * r, 0.1 * r])).paar(K.kap([x, B.ay, -0.02], [x, 0.05 * r, -0.03], 0.048 * r, 0.05 * r));
  const Z = F.stueck({ art: 'knochen', k: 0.01, farbe: o.kralle || 0x2e2620, knochen: B.bein, wichtig: 0.7, grat: 0 });
  for (const [a, l] of [[-0.42, 0.9], [0, 1], [0.42, 0.9]]) {
    const q = (t, y) => [x + Math.sin(a) * t * r, y * r, 0.05 + Math.cos(a) * t * r * l];
    S.paar(K.kap(q(0.03, 0.045), q(0.105, 0.032), 0.032 * r, 0.027 * r), { k: 0.02 }); Z.paar(K.kap(q(0.115, 0.04), q(0.17, 0.012), 0.017 * r, 0.003));
  }
  S.nur(K.kasten([0, 0.7, 0], [1, 0.7, 1], 0.004), 0.01); return S;
}
function krallenhand(F, o) {
  const B = F.B, S = hand(F, o), Z = F.stueck({ art: 'knochen', k: 0.004, farbe: o.krallen || 0x2e2620, knochen: B.arm, wichtig: 0.6, grat: 0 }), [gx, gy] = B.H, r = o.r || 1;
  for (const z of [-0.052, -0.018, 0.017, 0.05]) Z.paar(K.kap([gx + 0.004, gy - 0.05 * r, z], [gx - 0.05 * r, gy - 0.066 * r, z], 0.014 * r, 0.002)); return S;
}
// Bandage: Wickel um ein Glied (Achse x oder y)
const wickel = (farbe, von, bis, n, achse = 0) => { const s = (bis - von) / n; return ([x, y, z], norm, c) => { const p = achse ? y : Math.abs(x), q = (achse ? x : y) * 0.35 + z * 0.2, u = p + q; return p > von && p < bis ? mische(lin(farbe), [0.02, 0.014, 0.01], 0.75 * stufe(0.32, 0.5, Math.abs((((u / s) % 1) + 1) % 1 - 0.5))) : c; }; };

// ================================ Grüne Hügel: die Goblin-Horde ================================
const GOB = { haut: 0x6f7f3c, dunkel: 0x313a1c, hell: 0x9aa35c, fleck: 0x47542a };
const gobHaut = (g) => beide(([x, y, z], n, c) => mische(c, lin(g.hell), 0.55 * stufe(0.35, 0.95, n[2]) * stufe(1.0, 0.75, y)), unten(g.dunkel, 0.5, 0.1, 0.45), flecken(g.fleck, 0.45, 0.6, 1.25));
// Nackter Goblinkörper: sehnig, krummer Rücken, kurze krumme Beine, lange Arme
function goblinleib(F, g, o = {}) {
  const B = F.B, m = gobHaut(g), S = F.stueck({ art: 'haut', k: 0.07, farbe: g.haut, knochen: B.rumpf, malen: beide(m, ...(o.malen ? [o.malen] : []), ([x, y, z], n, c) => (z > 0.05 && y > 0.74 && y < 0.86 && Math.abs(x) > 0.03 ? mische(c, lin(g.dunkel), 0.4 * stufe(0.35, 0.5, Math.abs((((y + Math.abs(x) * 0.25) / 0.045) % 1) - 0.5))) : c)) });
  S.dazu(K.ei([0, 0.875, -0.015], [0.175, 0.14, 0.13])).dazu(K.kap([-0.15, 0.965, -0.03], [0.15, 0.965, -0.03], 0.068)).dazu(K.ei([0, 0.7, 0.015], [0.125, 0.13, 0.1])).dazu(K.ei([0, 0.555, 0], [0.145, 0.09, 0.115])).paar(K.ei([0.075, 0.9, 0.085], [0.075, 0.05, 0.045]), { k: 0.03 });
  F.stueck({ art: 'haut', k: 0.04, farbe: g.haut, knochen: B.hals, wichtig: 0.6, malen: m }).dazu(K.kap([0, 0.95, -0.01], [0, B.ny + 0.06, B.nz], 0.095, 0.085));
  if (o.arme !== false) arme(F, { art: 'haut', farbe: g.haut, malen: m, dick: 0.78, ...(o.arme || {}) });
  krallenhand(F, { farbe: g.haut, malen: m, r: 1.06, krallen: 0x2b241c, ...(o.hand || {}) });
  const L = F.stueck({ art: 'haut', k: 0.055, farbe: g.haut, knochen: B.bein, malen: m, wichtig: 0.9 }); L.paar(K.kap([B.px * 0.95, B.py - 0.01, 0], [B.kx + 0.012, B.ky, 0.025], 0.094, 0.064)).paar(K.kap([B.kx + 0.012, B.ky, 0.025], [B.fx, B.ay, -0.015], 0.062, 0.045)).paar(K.ei([B.kx + 0.006, B.ky - 0.06, -0.012], [0.058, 0.08, 0.06]));
  if (o.fuss !== false) klauenfuss(F, { farbe: g.haut, malen: m, r: 1.02 });
  return S;
}
// Ohren mit Kerbe und Ring (Maße des Kopfs)
function goblinohren(F, g, L, o = {}) {
  const D = o.dir || [1, 0.34, -0.5], l = Math.hypot(...D), an = (t, y, z) => [0.18 + (D[0] / l) * L * t, 1.86 + (D[1] / l) * L * t + y, -0.03 + (D[2] / l) * L * t + z], E = F.stueck({ art: 'haut', k: 0.03, farbe: g.haut, knochen: 'head', wichtig: 1.2, teil: o.ohrteil || o.teil, malen: ([x, y, z], n, c) => mische(c, lin(g.ohr || 0x7d4a36), 0.7 * stufe(0.2, 0.75, n[2])) });
  E.paar(K.blatt(an(0, 0, 0), [L, 0.1, 0.03], { dir: D, roll: 1.35, woelb: [2.6, 0.3], form: [0.62, 1, 0.84, 0.56, 0.3, 0.05] })).wegPaar(K.kap(an(0.52, 0.09, 0.2), an(0.52, 0.09, -0.2), 0.034), 0.006).wegPaar(K.kap(an(0.74, -0.05, 0.2), an(0.74, -0.05, -0.2), 0.022), 0.006);
  if (o.ring !== null) F.stueck({ art: 'gold', k: 0.004, farbe: o.ring || 0xb08a3a, knochen: 'head', wichtig: 0.6, grat: 0, teil: o.ohrteil || o.teil, nah: true }).dazu(K.ring(an(0.4, -0.075, 0.0), 0.034, 0.01, { rot: [Math.PI / 2, 0, 0.3] }));
  return E;
}
// Goblinkopf: flacher Schädel, breites Maul voller Zähne, Hakennase, lange zerfetzte Ohren, glühende Schlitzaugen
function goblinkopf(F, g, o = {}) {
  const h = g.haut, dun = lin(g.dunkel), teil = o.teil, S = F.stueck({ art: 'haut', k: 0.05, mischung: 0.025, farbe: h, knochen: 'head', fein: 0.0145, wichtig: 1.5, ao: 0.6, teil, malen: beide(flecken(g.fleck, 0.45, 0.55, 1.1),
    ([x, y, z], n, c) => mische(c, dun, 0.75 * stufe(0.075, 0.03, Math.hypot(Math.abs(x) - 0.09, (y - 1.878) * 1.25)) * stufe(0.05, 0.4, n[2])), ([x, y, z], n, c) => mische(c, lin(g.hell), 0.5 * stufe(1.8, 1.72, y) * stufe(0.1, 0.8, n[2])), ...(o.malen ? [o.malen] : [])) });
  S.dazu(K.ei([0, 1.905, -0.03], [0.225, 0.175, 0.235])).dazu(K.ei([0, 1.785, 0.065], [0.185, 0.115, 0.17])).dazu(K.ei([0, 1.695, 0.125], [0.08, 0.05, 0.068])).paar(K.ei([0.14, 1.83, 0.12], [0.07, 0.04, 0.07]), { k: 0.04 }).paar(K.kap([0.02, 1.915, 0.21], [0.165, 1.975, 0.13], 0.038, 0.024), { k: 0.03 });
  if (o.nase !== null) S.dazu(K.kette([[0, 1.905, 0.2], [0, 1.88, 0.285], [0, 1.832, 0.345], [0, 1.778, 0.335]], [0.03, 0.042, 0.04, 0.018]), { k: 0.03, farbe2: g.nase || 0x7a5a38 }).paar(K.ei([0.036, 1.832, 0.275], [0.03, 0.023, 0.036]), { k: 0.015 });
  S.wegPaar(K.ei([0.092, 1.878, 0.235], [0.055, 0.034, 0.055]), 0.025);
  if (o.ohr !== null) goblinohren(F, g, o.ohr || 0.4, { teil, ring: o.ring, dir: o.ohrdir, ohrteil: o.ohrteil });
  if (o.maul !== null) {
    const m = o.maul || {}, y = m.y || 1.748, b = m.b || 0.15, kr = m.k === undefined ? 1.7 : m.k, auf = m.auf || 0.034;
    S.weg(K.ei([0, y, 0.25], [b, auf, 0.12], { bieg: [kr, 0] }), 0.012, m.farbe || 0x2a0d0c, 0.004);
    zaehne(F, S, { y: y + auf + 0.004, k: kr, b: b * 0.86, n: m.n || 9, l: m.l || 0.058, r: 0.0165, teil, vor: 0.004 }); zaehne(F, S, { y: y - auf - 0.004, k: kr, b: b * 0.72, n: (m.n || 9) - 1, l: -(m.l || 0.058) * 0.9, r: 0.016, teil, hauer: m.hauer || 1, vor: 0.006 });
  }
  const p = treffer(S, [0.1, 1.872, 2], [0, 0, -1], 0.004).p;
  F.augenPaar(p, o.auge || [0.052, 0.035, 0.036], { blick: [0.3, 0.02, 1], lid: g.dunkel, sorte: o.sorte || auge(3, 3, 5), kipp: o.kipp === undefined ? 0.3 : o.kipp, teil });
  return S;
}
// Lendenschurz aus Lappen und Fell, Riemen quer über die Brust, Knochenkette
function lumpen(F, farbe, dunkel, o = {}) {
  const B = F.B, m = beide(unten(dunkel, B.py + 0.05, B.ky, 0.8), flecken(dunkel, 0.3, 0.6, 1.6));
  bahn(F, 1, { farbe, malen: m, b: 0.085, b2: 0.1, bis: B.ky - 0.02, z: 0.135, y: B.py + 0.09, zacken: 3, tief: 0.07, seed: o.seed || 4 }); bahn(F, -1, { farbe, malen: m, b: 0.1, b2: 0.12, bis: B.ky - 0.01, z: 0.13, y: B.py + 0.09, zacken: 3, tief: 0.08, seed: (o.seed || 4) + 3 });
  guertel(F, { y: B.py + 0.085, rx: 0.158, rz: 0.13, farbe: LEDER2, schnalle: o.schnalle === undefined ? null : o.schnalle });
}
// Riemen quer über Brust und Rücken, aufgemalt: von der rechten Schulter (x0, y0) zur linken Hüfte (x1, y1)
const riemen = (farbe, [x0, y0], [x1, y1], b = 0.02, art = 'leder') => { const l = Math.hypot(x1 - x0, y1 - y0), nx = (y1 - y0) / l, ny = -(x1 - x0) / l; return linie(farbe, b, (x, y) => (x - x0) * nx + (y - y0) * ny, (x, y) => Math.max(y1 - 0.05 - y, y - y0 - 0.06), art); };
function knochenkette(F, y, rx, rz, n, o = {}) {
  const S = F.stueck({ art: 'knochen', k: 0.006, farbe: KNOCHENFARBE, knochen: F.B.kragen, wichtig: 0.8, grat: 0.4, ...o });
  for (let i = 0; i < n; i++) { const a = ((i / (n - 1)) * 2 - 1) * 1.15, p = [Math.sin(a) * rx, y - Math.cos(a) * 0.05, Math.cos(a) * rz]; S.dazu(K.kap(p, [p[0] * 1.03, p[1] - (i % 2 ? 0.06 : 0.085), p[2] + 0.02], 0.017, 0.004)); } return S;
}

// ---------- Orks und Kolosse ----------
const ORK = { haut: 0x5d6a48, dunkel: 0x262e1c, hell: 0x8c9468, fleck: 0x3f4b2e };
const orkHaut = (g, y0 = 1.3) => beide(([x, y, z], n, c) => mische(c, lin(g.hell), 0.4 * stufe(0.4, 0.95, n[2]) * stufe(y0 + 0.2, y0 - 0.1, y)), unten(g.dunkel, 0.7, 0.1, 0.5), flecken(g.fleck, 0.45, 0.6, 0.9));
function orkleib(F, g, o = {}) {
  const B = F.B, m = orkHaut(g), S = F.stueck({ art: 'haut', k: 0.09, farbe: g.haut, knochen: B.rumpf, wichtig: 1.1, malen: beide(m, ([x, y, z], n, c) => (z > 0.1 && y > 0.88 && y < 1.16 ? mische(c, lin(g.dunkel), 0.45 * Math.max(stufe(0.022, 0.008, Math.abs(x)), stufe(0.022, 0.008, Math.abs(alle(y - 0.96, 0.1))) * stufe(0.15, 0.08, Math.abs(x)))) : c), ...(o.malen ? [o.malen] : [])) });
  S.dazu(K.ei([0, 1.25, -0.01], [0.33, 0.24, 0.235])).dazu(K.kap([-0.26, 1.43, -0.04], [0.26, 1.43, -0.04], 0.125)).dazu(K.ei([0, 0.99, 0.02], [0.24, 0.2, 0.19])).dazu(K.ei([0, 0.81, 0], [0.235, 0.13, 0.19])).paar(K.ei([0.135, 1.3, 0.155], [0.14, 0.1, 0.085], { rot: [0, 0, 0.15] }), { k: 0.035 }).dazu(K.ei([0, 1.5, -0.08], [0.19, 0.1, 0.13]));
  F.stueck({ art: 'haut', k: 0.05, farbe: g.haut, knochen: B.hals, wichtig: 0.6, malen: m }).dazu(K.kap([0, 1.42, -0.02], [0, B.ny + 0.08, B.nz], 0.15, 0.13));
  arme(F, { art: 'haut', farbe: g.haut, malen: m, dick: 1.5 }); krallenhand(F, { farbe: g.haut, malen: m, r: 1.55, krallen: 0x2b241c });
  F.stueck({ art: 'stoff', k: 0.06, farbe: o.hose || 0x3a2e26, knochen: B.bein, wichtig: 0.8, malen: flecken(0x211812, 0.3, 0.6) }).paar(K.kap([B.px * 0.95, B.py - 0.02, 0], [B.kx, B.ky, 0.015], 0.165, 0.11)).paar(K.kap([B.kx, B.ky, 0.015], [B.fx, B.ay + 0.1, -0.01], 0.108, 0.088));
  stiefel(F, { art: 'leder', farbe: 0x3a2a20, malen: beide(wie(0x6a5240, 0.2, 1), flecken(0x1e1510, 0.3, 0.5)), hoch: 1.35, r: 1.42, schaft: 0.088 });
  const Fe = [], z = zufall(3); for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; Fe.push([[B.fx + Math.sin(a) * 0.115, B.beiny(1.36), Math.cos(a) * 0.115 - 0.006], [Math.sin(a) * 0.6, -0.9 + z() * 0.3, Math.cos(a) * 0.6], 0.1, 0.034]); }
  const W = F.stueck({ art: 'haar', k: 0.03, farbe: 0x5c4c3c, knochen: B.bein, wichtig: 0.8, malen: wie(0x8c7860, 0, 0.8) }); for (const [p, d, l, r] of Fe) W.paar(K.kap(p, p.map((v, i) => v + d[i] * l), r, r * 0.15)); return S;
}
// Orkkopf: niedrige Stirn, mächtiger Unterkiefer mit Hauern, breite Nase, tief liegende glühende Augen
function orkkopf(F, g, o = {}) {
  const dun = lin(g.dunkel), S = F.stueck({ art: 'haut', k: 0.05, mischung: 0.025, farbe: g.haut, knochen: 'head', fein: 0.0145, wichtig: 1.5, ao: 0.6, malen: beide(flecken(g.fleck, 0.45, 0.5, 1.1), ([x, y, z], n, c) => mische(c, dun, 0.8 * stufe(0.075, 0.03, Math.hypot(Math.abs(x) - 0.08, (y - 1.876) * 1.3)) * stufe(0.05, 0.4, n[2])), ...(o.malen ? [o.malen] : [])) });
  S.dazu(K.ei([0, 1.915, -0.035], [0.195, 0.185, 0.215])).dazu(K.ei([0, 1.8, 0.06], [0.165, 0.13, 0.155])).dazu(K.ei([0, 1.705, 0.115], [0.135, 0.075, 0.12])).paar(K.kap([0.15, 1.76, -0.02], [0.07, 1.69, 0.12], 0.07, 0.06)).paar(K.ei([0.12, 1.84, 0.13], [0.06, 0.036, 0.06]), { k: 0.035 }).paar(K.kap([0.02, 1.925, 0.19], [0.15, 1.96, 0.13], 0.042, 0.03), { k: 0.03 });
  S.dazu(K.kap([0, 1.89, 0.2], [0, 1.835, 0.235], 0.024, 0.036), { k: 0.025 }).paar(K.ei([0.036, 1.826, 0.218], [0.032, 0.024, 0.032]), { k: 0.015 }).wegPaar(K.ei([0.022, 1.812, 0.25], [0.012, 0.01, 0.02]), 0.006, 0x1a0e0a).wegPaar(K.ei([0.082, 1.876, 0.225], [0.048, 0.026, 0.05]), 0.025);
  S.paar(K.blatt([0.18, 1.86, -0.04], [0.17, 0.05, 0.022], { dir: [1, 0.45, -0.5], roll: 1.3, woelb: [3, 0.6], form: [0.8, 1, 0.8, 0.5, 0.22, 0.04] }), { k: 0.03 });
  const y = 1.752; S.weg(K.ei([0, y, 0.25], [0.105, 0.017, 0.09], { bieg: [-2.2, 0] }), 0.012, 0x1e0b0a, 0.004); zaehne(F, S, { y: y + 0.018, k: -2.2, b: 0.07, n: 6, l: 0.026, r: 0.012, wichtig: 0.7 });
  const H = F.stueck({ art: 'knochen', k: 0.004, farbe: KNOCHENFARBE, knochen: 'head', wichtig: 1.1, malen: ([x, yy, z], n, c) => mische(c, lin(0x7a5c38), 0.7 * stufe(1.8, 1.74, yy)) }); H.paar(K.kette([[0.082, 1.725, 0.205], [0.098, 1.79, 0.235], [0.1, 1.875, 0.235]], [0.026, 0.022, 0.003])).paar(K.kap([0.04, 1.73, 0.225], [0.045, 1.775, 0.24], 0.015, 0.003));
  F.augenPaar(treffer(S, [0.084, 1.872, 2], [0, 0, -1], 0.006).p, [0.043, 0.026, 0.03], { blick: [0.26, 0, 1], lid: g.dunkel, sorte: o.sorte || auge(3, 3, 5), kipp: 0.26 }); return S;
}
function orkschurz(F, farbe, dunkel, o = {}) {
  const B = F.B, m = beide(unten(dunkel, B.py + 0.05, B.ky, 0.8), flecken(dunkel, 0.3, 0.6, 1.2)), b = o.b || 0.14, y = B.py + 0.08;
  for (const s of [1, -1]) bahn(F, s, { farbe, malen: m, b, b2: o.b2 || 0.17, bis: B.ky - 0.02, z: (o.z || 0.205), y, zacken: 4, tief: 0.09, seed: 4 + s });
  guertel(F, { y, rx: o.rx || 0.25, rz: o.rz || 0.205, farbe: LEDER2, schnalle: null });
}
// Koloss (Troll, Yeti): Buckel, Brustkorb wie ein Fass, Arme fast bis zum Boden
function kolossleib(F, g, o = {}) {
  const B = F.B, m = o.haut || orkHaut(g, 1.1), art = o.art || 'haut', S = F.stueck({ art, k: 0.12, farbe: g.haut, knochen: B.rumpf, wichtig: 1.1, malen: beide(m, ...(o.malen ? [o.malen] : [])) });
  S.dazu(K.ei([0, 1.24, -0.03], [0.44, 0.31, 0.32])).dazu(K.kap([-0.36, 1.42, -0.06], [0.36, 1.42, -0.06], 0.17)).dazu(K.ei([0, 0.94, 0.04], [0.33, 0.25, 0.28])).dazu(K.ei([0, 0.72, 0], [0.31, 0.15, 0.25])).paar(K.ei([0.19, 1.28, 0.2], [0.19, 0.12, 0.1], { rot: [0, 0, 0.15] }), { k: 0.05 }).dazu(K.ei([0, 1.5, -0.13], [0.27, 0.13, 0.19]));
  F.stueck({ art, k: 0.06, farbe: g.haut, knochen: B.hals, wichtig: 0.6, malen: m }).dazu(K.kap([0, 1.36, 0.0], [0, B.ny + 0.08, B.nz], 0.19, 0.14));
  const A = F.stueck({ art, k: 0.06, farbe: g.haut, knochen: B.arm, malen: m }), y = B.sy; A.paar(K.ei([B.sx + 0.02, y, 0], [0.2, 0.18, 0.19])).paar(K.kap([B.sx, y, 0], [B.ex, y, -0.01], 0.14, 0.105)).paar(K.ei([B.armx(0.5), y + 0.02, 0.02], [0.17, 0.125, 0.125])).paar(K.kap([B.ex, y, -0.01], [B.wx, y, 0], 0.125, 0.105)).paar(K.ei([B.armx(1.35), y, 0], [0.19, 0.145, 0.145]));
  krallenhand(F, { art, farbe: g.haut, malen: m, r: 2.2, krallen: 0x2b241c });
  F.stueck({ art, k: 0.08, farbe: g.haut, knochen: B.bein, wichtig: 0.9, malen: m }).paar(K.kap([B.px * 0.95, B.py - 0.02, 0], [B.kx, B.ky, 0.02], 0.2, 0.14)).paar(K.kap([B.kx, B.ky, 0.02], [B.fx, B.ay, -0.01], 0.14, 0.115)); klauenfuss(F, { art, farbe: g.haut, malen: m, r: 1.75 });
  if (o.warzen !== false) { const z = zufall(9), W = F.stueck({ art, k: 0.02, farbe: g.hell, knochen: B.rumpf, wichtig: 0.6, nah: true }); for (let i = 0; i < 9; i++) { const q = treffer(S, [(z() - 0.5) * 0.6, 0.85 + z() * 0.5, 2], [0, 0, -1], 0.01).p, r = 0.018 + z() * 0.018; W.dazu(K.ei(q, [r, r, r])); } }
  return S;
}
// Trollkopf: kleiner Schädel, Unterkiefer wie eine Schublade, Knollennase, winzige Augen
function trollkopf(F, g, o = {}) {
  const dun = lin(g.dunkel), S = F.stueck({ art: 'haut', k: 0.055, mischung: 0.025, farbe: g.haut, knochen: 'head', fein: 0.017, wichtig: 1.5, ao: 0.6, malen: beide(flecken(g.fleck, 0.4, 0.5, 1), ([x, y, z], n, c) => mische(c, dun, 0.85 * stufe(0.08, 0.03, Math.hypot(Math.abs(x) - 0.085, (y - 1.87) * 1.3)) * stufe(0.05, 0.4, n[2])), ...(o.malen ? [o.malen] : [])) });
  S.dazu(K.ei([0, 1.88, -0.03], [0.2, 0.17, 0.21])).dazu(K.ei([0, 1.77, 0.07], [0.19, 0.13, 0.17])).dazu(K.ei([0, 1.665, 0.13], [0.185, 0.09, 0.15])).paar(K.kap([0.02, 1.915, 0.2], [0.17, 1.93, 0.13], 0.05, 0.034), { k: 0.03 });
  S.dazu(K.kap([0, 1.88, 0.21], [0, 1.8, 0.29], 0.036, 0.058), { k: 0.03 }).paar(K.ei([0.05, 1.795, 0.25], [0.036, 0.03, 0.04]), { k: 0.02 }).wegPaar(K.ei([0.088, 1.868, 0.235], [0.05, 0.026, 0.05]), 0.025);
  S.paar(K.blatt([0.19, 1.84, -0.03], [0.2, 0.06, 0.028], { dir: [1, -0.1, -0.4], roll: 1.3, woelb: [2.5, -0.6], form: [0.8, 1, 0.85, 0.55, 0.28, 0.05] }), { k: 0.03 });
  const y = 1.727; S.weg(K.ei([0, y, 0.27], [0.15, 0.022, 0.1], { bieg: [-1.6, 0] }), 0.012, 0x1e0b0a, 0.004); zaehne(F, S, { y: y - 0.02, k: -1.6, b: 0.115, n: 8, l: -0.045, r: 0.017, hauer: 1, wichtig: 0.8 }); zaehne(F, S, { y: y + 0.022, k: -1.6, b: 0.09, n: 5, l: 0.03, r: 0.015, wichtig: 0.7 });
  F.stueck({ art: 'knochen', k: 0.004, farbe: KNOCHENFARBE, knochen: 'head', wichtig: 1.1, malen: ([x, yy, z], n, c) => mische(c, lin(0x6a4c30), 0.8 * stufe(1.8, 1.7, yy)) }).paar(K.kette([[0.13, 1.68, 0.2], [0.17, 1.77, 0.25], [0.165, 1.9, 0.24]], [0.04, 0.032, 0.004]));
  F.augenPaar(treffer(S, [0.09, 1.866, 2], [0, 0, -1], 0.006).p, [0.04, 0.027, 0.03], { blick: [0.26, 0, 1], lid: g.dunkel, sorte: o.sorte || auge(3, 2, 5), kipp: 0.22 }); return S;
}

export const HUEGEL = {
  // Goblin-Plünderer: rostiges Hackmesser, ein Schulterblech, zerlumpter Schurz
  goblin() {
    const F = figur('goblin', 'goblin', { glut: 0xffb42a }), B = F.B, g = GOB; goblinleib(F, g, { malen: riemen(LEDER2, [-0.13, 0.98], [0.13, 0.64], 0.021), arme: { malen: beide(gobHaut(g), wickel(0xa89a78, 0.55, 0.74, 5)) } });
    amKopf(F, 1.0, () => goblinkopf(F, g, { ohr: 0.42 }));
    lumpen(F, 0x8c3325, 0x3a1512); knochenkette(F, 0.955, 0.13, 0.145, 7);
    // Schulterblech mit Nägeln, nur rechts
    const P = F.stueck({ art: 'eisen', k: 0.015, farbe: EISEN, knochen: B.schulter, malen: rostig(0.85), wichtig: 1 }), sx = -B.sx; P.dazu(K.ei([sx - 0.01, B.sy + 0.012, 0], [0.125, 0.115, 0.13])).weg(K.kasten([sx, B.sy - 0.42, 0], [0.4, 0.4, 0.4], 0.01), 0.01);
    F.stueck({ art: 'stahl', k: 0.01, farbe: 0x9298a2, knochen: B.schulter, wichtig: 0.9 }).dazu(K.kap([sx - 0.01, B.sy + 0.11, 0], [sx - 0.03, B.sy + 0.25, 0], 0.026, 0.002)).dazu(K.kap([sx - 0.075, B.sy + 0.075, 0.05], [sx - 0.17, B.sy + 0.17, 0.09], 0.022, 0.002)).dazu(K.kap([sx - 0.075, B.sy + 0.075, -0.05], [sx - 0.17, B.sy + 0.17, -0.09], 0.022, 0.002));
    // Hackmesser: breit, schartig, Loch in der Spitze
    const w = { knochen: 'handslotr', teil: 'Waffe' }, re = B.re, bl = [[0.05, -0.2], [0.055, 0.24], [-0.03, 0.39], [-0.15, 0.36], [-0.235, 0.2], [-0.18, 0.14], [-0.225, 0.06], [-0.17, 0.0], [-0.19, -0.1], [-0.115, -0.2]];
    F.stueck({ art: 'stahl', k: 0.006, farbe: 0x8c929c, wichtig: 1.2, malen: beide(([x, y, z], n, c) => mische(c, lin(0xc3c8cf), 0.8 * stufe(-B.H[0] - 0.075, -B.H[0] - 0.13, x)), rostig(0.8, 1.7)), ...w }).dazu(K.platte(re(0, 0, 0.39), bl, 0.042, 0.012, { rot: [Math.PI / 2, 0, 0] })).weg(K.kap(re(-0.06, -0.1, 0.65), re(-0.06, 0.1, 0.65), 0.028), 0.006);
    F.stueck({ art: 'griff', k: 0.01, farbe: 0x4a3324, wichtig: 0.8, ...w }).dazu(K.kap(re(0, 0, -0.13), re(0, 0, 0.2), 0.026, 0.028)).dazu(K.ei(re(0, 0, -0.145), [0.036, 0.034, 0.034]));
    return F;
  },
  // Goblin-Meuchler: Kapuze, Gesicht im Schatten, zwei krumme Dolche mit Gift
  kobold() {
    const F = figur('kobold', 'goblin', { glut: 0xc8ff3a }), B = F.B, g = { haut: 0x56663a, dunkel: 0x1c2214, hell: 0x7b8a4e, fleck: 0x35422a, ohr: 0x5e3a30, nase: 0x5e4a34 }, tuch = 0x30332e, nacht = 0x141612, gift = 0xb6f03c;
    goblinleib(F, g, { arme: { malen: beide(gobHaut(g), wickel(0x4a443c, 0.4, 0.74, 8)) } });
    amKopf(F, 1.0, () => {
      goblinkopf(F, g, { ohr: 0.4, maul: null, ring: null, auge: [0.056, 0.03, 0.036], sorte: auge(2, 3, 5), malen: ([x, y, z], n, c) => mische(c, lin(nacht), 0.75 * stufe(1.8, 1.93, y)) });
      const H = F.stueck({ art: 'stoff', k: 0.06, farbe: tuch, knochen: 'head', ohneSchatten: true, wichtig: 1.1, malen: beide(wie(0x545a4c, 0.1, 0.95, 0.7), ([x, y, z], n, c) => (n[2] > 0.2 && z > 0.12 && y > 1.7 && Math.hypot(x * 1.2, y - 1.86) < 0.19 ? lin(nacht) : c)) });
      H.dazu(K.ei([0, 1.93, -0.045], [0.262, 0.222, 0.265])).dazu(K.kette([[0, 2.09, -0.1], [0, 2.13, -0.27], [0, 2.02, -0.42]], [0.13, 0.09, 0.012])).dazu(K.kap([0, 1.72, -0.06], [0, 1.6, -0.03], 0.2, 0.17)).weg(K.ei([0, 1.86, 0.27], [0.2, 0.165, 0.22]), 0.03).wegPaar(K.kap([0.2, 1.87, -0.05], [0.5, 1.97, -0.25], 0.075, 0.05), 0.015);
      F.stueck({ art: 'stoff', k: 0.04, farbe: 0x7a2320, knochen: 'head', wichtig: 1.1, malen: unten(0x3a0f10, 1.8, 1.68, 0.7) }).dazu(K.ei([0, 1.77, 0.075], [0.2, 0.09, 0.185])).dazu(K.ei([0, 1.7, 0.115], [0.1, 0.07, 0.09])).weg(K.kasten([0, 2.11, 0], [1, 0.31, 1], 0.01, { rot: [0.12, 0, 0] }), 0.012);
    });
    F.stueck({ art: 'stoff', k: 0.05, farbe: tuch, knochen: B.kragen, wichtig: 1, malen: unten(nacht, 1.0, 0.8, 0.8) }).dazu(K.dreh([0, 0, -0.015], [[0.1, 1.04], [0.2, 1.0], [0.27, 0.86], [0.25, 0.85], [0.18, 0.97], [0.09, 1.0]], 0.012, { s: [1, 0.78] }));
    lumpen(F, 0x3b3a33, nacht, { seed: 9 });
    F.stueck({ art: 'glut', k: 0.004, farbe: gift, knochen: B.rumpf, wichtig: 0.7, ao: 0, nah: true }).dazu(K.kap([0.1, 0.6, 0.135], [0.1, 0.66, 0.135], 0.022)).dazu(K.kap([-0.045, 0.6, 0.15], [-0.045, 0.655, 0.15], 0.02));
    for (const [w, h, x] of [['handslotr', B.re, 1], ['handslotl', B.li, -1]]) {
      const q = { knochen: w, teil: x > 0 ? 'Waffe' : 'Waffe2' }, f = [0.8, 1, 0.95, 0.8, 0.5, 0.04];
      F.stueck({ art: 'stahl', k: 0.006, farbe: 0x767d86, wichtig: 1.1, malen: ([a, y, z], n, c) => mische(c, lin(gift), 0.9 * stufe(0.012, 0.034, -x * (a + x * B.H[0]) + 0.35 * (z - 0.1) * (z - 0.1))), ...q }).dazu(K.blatt(h(0, 0, 0.05), [0.46, 0.05, 0.016], { dir: [x * -0.1, 0, 1], form: f, bieg: [0, 0], roll: Math.PI / 2, woelb: [0, 0.35 * x] }));
      F.stueck({ art: 'griff', k: 0.01, farbe: 0x2c2420, wichtig: 0.7, ...q }).dazu(K.kap(h(0, 0, -0.09), h(0, 0, 0.05), 0.022)).dazu(K.kap(h(-0.05, 0, 0.055), h(0.05, 0, 0.055), 0.015));
    }
    return F;
  },
  // Goblin-Sprenger: Pulverfass mit Totenkopf auf dem Rücken, Lunte brennt, Fackel in der Hand
  sapper() {
    const F = figur('sapper', 'goblin', { glut: 0xffd23a }), B = F.B, g = { haut: 0x7c8440, dunkel: 0x3a3a1c, hell: 0xa8aa62, fleck: 0x4a4a2a }, holz = 0x7a4a26;
    goblinleib(F, g, { malen: beide(riemen(LEDER2, [-0.11, 0.98], [-0.09, 0.62], 0.02), riemen(LEDER2, [0.11, 0.98], [0.09, 0.62], 0.02)), arme: { malen: beide(gobHaut(g), ([x, y, z], n, c) => mische(c, lin(0x1c1512), 0.75 * stufe(0.62, 0.78, Math.abs(x)))) } });
    amKopf(F, 1.0, () => {
      goblinkopf(F, g, { ohr: 0.4, auge: [0.06, 0.046, 0.042], sorte: auge(3, 2, 7), kipp: 0.2, maul: { b: 0.165, auf: 0.045, n: 7, l: 0.05 }, malen: flecken(0x2a201a, 0.5, 0.7, 1.6) });
      F.stueck({ art: 'leder', k: 0.03, farbe: 0x5a3822, knochen: 'head', wichtig: 1, ohneSchatten: true, malen: beide(wie(0x8a5c38, 0.3, 1, 0.6), linie(0x2c1a10, 0.007, (x) => x)) }).dazu(K.ei([0, 1.93, -0.04], [0.243, 0.196, 0.25])).weg(K.kasten([0, 1.72, 0.14], [1, 0.22, 0.4], 0.02, { rot: [0.2, 0, 0] }), 0.015).weg(K.kasten([0, 1.6, 0], [1, 0.22, 1], 0.02), 0.015).wegPaar(K.kap([0.18, 1.87, -0.05], [0.5, 1.95, -0.25], 0.08, 0.05), 0.015);
      const Br = F.stueck({ art: 'stahl', k: 0.01, farbe: 0x8a7a4a, knochen: 'head', wichtig: 1 }); Br.paar(K.dreh([0.085, 2.035, 0.165], [[0.055, 0], [0.066, 0.0], [0.066, 0.05], [0.05, 0.05]], 0.007, { dir: [0.18, 0.62, 0.75] })); F.stueck({ art: 'juwel', k: 0.004, farbe: 0x2c4a3a, knochen: 'head', wichtig: 0.8, ao: 0 }).paar(K.ei([0.09, 2.058, 0.195], [0.05, 0.05, 0.02], { nach: [0.18, 0.62, 0.75] }));
      F.stueck({ art: 'leder', k: 0.004, farbe: 0x2c1a10, knochen: 'head', wichtig: 0.7 }).dazu(K.ring([0, 1.985, -0.03], 0.237, 0.016, { rot: [-0.2, 0, 0], h: 1.5 }));
    });
    lumpen(F, 0x6a4a2c, 0x2c1c12, { seed: 6 });
    // Fass: Dauben, Eisenreifen, aufgemalter Schädel, Lunte
    const c = [0, 0.94, -0.33], o = { rot: [-0.24, 0, 0] }, v = { knochen: 'chest', teil: 'Fass' }, um = [[0, -0.3], [0.165, -0.3], [0.205, -0.15], [0.215, 0], [0.205, 0.15], [0.165, 0.3], [0, 0.3]], achse = (y) => { const a = -0.24; return [c[0], c[1] + y * Math.cos(a), c[2] + y * Math.sin(a)]; };
    const lok = (x, y, z) => { const a = 0.24, Y = y - c[1], Z = z - c[2]; return [x, Y * Math.cos(a) - Z * Math.sin(a), Y * Math.sin(a) + Z * Math.cos(a)]; };
    F.stueck({ art: 'griff', k: 0.01, farbe: holz, wichtig: 1.1, malen: ([x, y, z], n, f) => { const [a, , e] = lok(x, y, z), w = (Math.atan2(a, e) / TAU) * 14; return mische(f, lin(0x2e1a0e), 0.85 * stufe(0.38, 0.5, Math.abs(w - Math.floor(w) - 0.5))); }, ...v }).dazu(K.dreh(c, um, 0.012, o));
    for (const [y, r] of [[-0.2, 0.197], [0.2, 0.197]]) F.stueck({ art: 'eisen', k: 0.005, farbe: EISEN, wichtig: 0.8, malen: rostig(0.8), ...v }).dazu(K.ring(achse(y), r, 0.018, { ...o, h: 1.6 }));
    totenkopf(F, [c[0], c[1] - 0.0, c[2] - 0.165], 0.105, [0, 0.24, -1], { ...v, farbe: 0xe6dcc0, wichtig: 0.9 });
    F.stueck({ art: 'stoff', k: 0.01, farbe: 0xb8a070, wichtig: 0.8, ...v }).dazu(K.kette([achse(0.3), [0.03, 1.33, -0.41], [0.09, 1.42, -0.36], [0.06, 1.5, -0.3]], [0.014, 0.014, 0.013, 0.012]));
    F.stueck({ art: 'glut', k: 0.01, farbe: 0xffc04a, ao: 0, wichtig: 0.8, ...v }).dazu(K.ei([0.06, 1.515, -0.295], [0.034, 0.045, 0.034]));
    const w = { knochen: 'handslotr', teil: 'Waffe' }, re = B.re; F.stueck({ art: 'griff', k: 0.01, farbe: 0x4e3120, wichtig: 0.8, ...w }).dazu(K.kap(re(0, 0, -0.14), re(0, 0, 0.3), 0.024, 0.034)); F.stueck({ art: 'stoff', k: 0.02, farbe: 0x2a1c14, wichtig: 0.7, ...w }).dazu(K.ei(re(0, 0, 0.33), [0.055, 0.055, 0.07]));
    F.stueck({ art: 'glut', k: 0.03, farbe: 0xff8a1e, ao: 0, wichtig: 1, malen: ([x, y, z], n, q) => mische(q, lin(0xffe27a), stufe(0.5, 0.36, z)), ...w }).dazu(K.ei(re(0, 0, 0.4), [0.06, 0.06, 0.08])).dazu(K.kette([re(0, 0, 0.42), re(0.02, 0.02, 0.52), re(-0.01, 0.0, 0.62)], [0.05, 0.036, 0.004])).dazu(K.kap(re(-0.03, 0.01, 0.42), re(-0.06, 0.02, 0.54), 0.034, 0.003));
    F.spitze = re(0, 0, 0.5); return F;
  },
  // Goblin-Schamane: Widderschädel als Maske, Federn, Fellumhang, Stab mit brennendem Schädel
  shaman() {
    const F = figur('shaman', 'goblin', { glut: 0x7dff6a }), B = F.B, g = { haut: 0x62754a, dunkel: 0x26301c, hell: 0x8ea06a, fleck: 0x3c4a30, ohr: 0x6e4434 }, gruen = 0x7dff6a, blut = 0x7a2320;
    goblinleib(F, g, { arme: { malen: beide(gobHaut(g), ([x, y, z], n, c) => { const q = Math.abs(x); return (q > 0.52 && q < 0.55) || (q > 0.58 && q < 0.6) ? lin(blut) : c; }) } });
    amKopf(F, 1.0, () => {
      F.stueck({ art: 'haut', k: 0.05, farbe: g.dunkel, knochen: 'head', wichtig: 0.8 }).dazu(K.ei([0, 1.88, -0.04], [0.21, 0.2, 0.22])).dazu(K.ei([0, 1.72, 0.05], [0.13, 0.09, 0.13])); goblinohren(F, g, 0.36);
      const S = F.stueck({ art: 'knochen', k: 0.05, farbe: 0xd2c29a, knochen: 'head', wichtig: 1.4, ao: 0.8, malen: beide(unten(0x7a6040, 1.86, 1.68, 0.7), linie(blut, 0.012, (x) => Math.abs(x) - 0.03, (x, y, z) => Math.max(1.86 - y, y - 2.05))) });
      S.dazu(K.ei([0, 1.92, 0.06], [0.205, 0.175, 0.2])).dazu(K.kap([0, 1.86, 0.2], [0, 1.72, 0.37], 0.105, 0.06)).paar(K.ei([0.12, 1.84, 0.19], [0.07, 0.045, 0.07]), { k: 0.03 }).paar(K.kap([0.03, 1.96, 0.24], [0.16, 1.98, 0.17], 0.034, 0.026), { k: 0.02 });
      S.wegPaar(K.ei([0.095, 1.9, 0.27], [0.058, 0.05, 0.08], { rot: [0, 0, 0.3] }), 0.015, 0x140d0a, 0.006).wegPaar(K.ei([0.022, 1.745, 0.43], [0.013, 0.03, 0.04]), 0.008, 0x140d0a).weg(K.kasten([0, 1.6, 0.1], [0.5, 0.1, 0.5], 0.01, { rot: [0.72, 0, 0] }), 0.015).weg(K.ei([0, 1.86, -0.1], [0.18, 0.2, 0.2]), 0.01);
      zaehne(F, S, { y: 1.735, k: 6, b: 0.055, n: 5, l: 0.05, r: 0.014 });
      F.augenPaar([0.095, 1.898, 0.235], [0.036, 0.03, 0.03], { blick: [0.25, 0, 1], lid: 0x140d0a, sorte: auge(2, 2, 7), kipp: 0.2 });
      F.stueck({ art: 'knochen', k: 0.02, farbe: 0x5c4a36, knochen: 'head', wichtig: 1.2, malen: ([x, y, z], n, c) => mische(c, lin(0xb59c70), 0.8 * stufe(0.3, 0.55, Math.abs(x))) }).paar(K.kette([[0.13, 2.04, 0.02], [0.3, 2.12, -0.08], [0.45, 2.02, -0.1], [0.47, 1.84, 0.02], [0.38, 1.76, 0.14]], [0.062, 0.062, 0.052, 0.036, 0.005]));
      federn(F, [-2, -1, 0, 1, 2].map((i) => [[i * 0.05, 2.06, -0.06 - Math.abs(i) * 0.012], [i * 0.24, 1, -0.5 - Math.abs(i) * 0.05], 0.36 - Math.abs(i) * 0.05, 0.036]), { farbe: 0x3a1f1c, knochen: 'head', malen: ([x, y, z], n, c) => mische(c, lin(blut), stufe(2.24, 2.3, y)) });
    });
    fellkragen(F, { farbe: 0x4a3c30, malen: wie(0x85725c, 0.1, 0.9, 0.8), l: 0.12, rx: 0.2, rz: 0.14, n: 20 });
    lumpen(F, 0x5a4630, 0x20160e, { seed: 12 }); knochenkette(F, 0.93, 0.15, 0.17, 7);
    F.stueck({ art: 'haar', k: 0.03, farbe: 0x4a3c30, knochen: (x, y) => { const t = 0.7 * stufe(0.9, 0.45, y); return { chest: 1 - t, hips: t }; }, wichtig: 0.9, malen: beide(wie(0x7a6850, 0, 0.8), unten(0x1e1710, 0.6, 0.35, 0.7)) }).dazu(K.platte([0, 0.66, -0.19], [[-0.16, 0.3], [0.16, 0.3], [0.23, 0.05], ...fetzen(0.25, -0.25, -0.24, 5, 0.1, 5), [-0.23, 0.05]], 0.05, 0.02, { woelb: [0.9, 0.2], rot: [0.14, 0, 0] }));
    const w = { knochen: 'handslotr', teil: 'Waffe' }, re = B.re; F.stueck({ art: 'griff', k: 0.02, farbe: 0x4a3524, wichtig: 0.9, malen: flecken(0x241710, 0.2, 0.6, 1.4), ...w }).dazu(K.kette([re(0.02, 0, -0.62), re(-0.02, 0.01, -0.25), re(0.0, 0, 0.1), re(0.03, 0, 0.5), re(-0.02, 0, 0.72)], [0.024, 0.03, 0.028, 0.034, 0.045]));
    totenkopf(F, re(0, 0.0, 0.84), 0.105, [0, 1, 0.12], { ...w, farbe: 0xd8c9a4 }); F.stueck({ art: 'glut', k: 0.04, farbe: gruen, ao: 0, wichtig: 1, malen: ([x, y, z], n, c) => mische(c, lin(0xe8ffb0), stufe(1.02, 0.9, z)), ...w }).dazu(K.kette([re(0, -0.02, 0.92), re(0.03, 0.0, 1.05), re(0.0, 0.02, 1.2)], [0.075, 0.055, 0.004])).dazu(K.kap(re(-0.05, 0, 0.92), re(-0.09, 0.02, 1.07), 0.045, 0.003)).dazu(K.kap(re(0.055, 0, 0.92), re(0.1, 0, 1.03), 0.04, 0.003));
    federn(F, [[re(0.03, 0, 0.68), [0.9, -0.3, -0.7], 0.2, 0.026], [re(-0.03, 0, 0.66), [-0.9, -0.3, -0.7], 0.2, 0.026]], { farbe: blut, ...w, wichtig: 0.7 });
    F.spitze = re(0, 0, 1.02); return F;
  },
  // Ork-Schlächter: Kriegsbemalung, Hauer, Stachelschultern, riesiges Beil
  orc() {
    const F = figur('orc', 'ork', { glut: 0xff5a1e }), B = F.B, g = ORK, blut = 0x8a1f1a; orkleib(F, g, { malen: beide(linie(blut, 0.03, (x, y) => (y - 1.24) * 0.9 + Math.abs(x) * 0.5, (x, y, z) => 0.05 - z), riemen(LEDER2, [-0.25, 1.46], [0.24, 0.9], 0.034)) });
    amKopf(F, 1.0, () => { orkkopf(F, g, { malen: beide(kante(blut, 0.0, (x, y, z) => Math.max(Math.abs(y - 1.878) - 0.035 - 0.015 * Math.sin(x * 60), 0.05 - z))) }); // Schopf mit Knochen
      const S = F.stueck({ art: 'haar', k: 0.02, farbe: 0x1d1614, knochen: 'head', wichtig: 1.1, malen: wie(0x4a3a30, 0, 1) }); for (const [x, l, d] of [[0, 0.36, 0], [0.03, 0.3, 0.3], [-0.03, 0.31, -0.3], [0.015, 0.25, 0.7], [-0.02, 0.26, -0.7]]) S.dazu(K.kette([[x, 2.08, -0.09], [x * 2 + d * 0.05, 2.2, -0.2], [x * 2 + d * 0.16, 2.12, -0.2 - l * 0.6], [x * 2 + d * 0.2, 1.95, -0.2 - l * 0.75]], [0.042, 0.045, 0.034, 0.004]));
      F.stueck({ art: 'knochen', k: 0.01, farbe: KNOCHENFARBE, knochen: 'head', wichtig: 0.9 }).dazu(K.kap([-0.11, 2.115, -0.1], [0.11, 2.115, -0.1], 0.018)).paar(K.ei([0.115, 2.13, -0.1], [0.026, 0.024, 0.026])).paar(K.ei([0.115, 2.1, -0.1], [0.026, 0.024, 0.026])); });
    orkschurz(F, 0x5a2a20, 0x20100c); totenkopf(F, [0, B.py + 0.09, 0.225], 0.085, [0, 0.1, 1], { knochen: B.rumpf });
    // Schultern: links Eisen mit Stacheln, rechts ein Tierschädel
    const eis = { art: 'eisen', k: 0.02, farbe: EISEN, knochen: B.schulter, malen: rostig(0.8), wichtig: 1.1 }, y = B.sy;
    for (const [dx, r, dy] of [[0, 0.215, 0.02], [0.085, 0.19, -0.005]]) F.stueck(eis).dazu(K.ei([B.sx - 0.03 + dx, y + dy, 0], [r, r * 0.93, r * 1.08])).weg(K.kasten([B.sx + dx, y - 0.66 + dy, 0], [0.6, 0.6, 0.6], 0.01, { rot: [0, 0, -0.15] }), 0.012);
    const D = F.stueck({ art: 'stahl', k: 0.02, farbe: 0x9a9894, knochen: B.schulter, wichtig: 1 }); for (const [a, b, l] of [[0.05, 0, 0.2], [0.5, 0.45, 0.17], [0.5, -0.45, 0.17], [0.95, 0, 0.18]]) { const n = [Math.sin(a), Math.cos(a) * Math.cos(b), Math.sin(b)], c = [B.sx + 0.0, y + 0.01, 0]; D.dazu(K.kap(c.map((v, i) => v + n[i] * 0.19), c.map((v, i) => v + n[i] * (0.21 + l)), 0.038, 0.003)); }
    F.stueck({ art: 'leder', k: 0.03, farbe: 0x3c2a20, knochen: B.schulter, wichtig: 0.8 }).dazu(K.ei([-B.sx + 0.01, y + 0.01, 0], [0.195, 0.17, 0.2])).weg(K.kasten([-B.sx, y - 0.62, 0], [0.5, 0.5, 0.5], 0.01), 0.012); totenkopf(F, [-B.sx - 0.06, y + 0.13, 0.02], 0.12, [-0.75, 0.75, 0.35], { knochen: B.schulter });
    armschienen(F, { art: 'leder', farbe: LEDER2, r: 0.135, r2: 0.105, dorn: 0.1, dornFarbe: 0x9a9894, malen: wie(0x6a4a34, 0.1, 0.9) });
    // Beil: langer Schaft, breites schartiges Blatt, Dorn hinten
    const w = { knochen: 'handslotr', teil: 'Waffe' }, re = B.re, bl = [[0.02, -0.12], [0.02, 0.12], [-0.14, 0.19], [-0.31, 0.37], [-0.4, 0.2], [-0.37, 0.12], [-0.425, 0.03], [-0.38, -0.05], [-0.42, -0.16], [-0.34, -0.33], [-0.14, -0.17]];
    F.stueck({ art: 'griff', k: 0.01, farbe: 0x4a3020, wichtig: 0.9, malen: ([x, y, z], n, c) => (z < 0.18 && z > -0.2 ? mische(c, lin(0x241510), stufe(0.3, 0.45, Math.abs(((z / 0.05) % 1 + 1) % 1 - 0.5))) : c), ...w }).dazu(K.kap(re(0, 0, -0.42), re(0, 0, 1.08), 0.034, 0.04));
    F.stueck({ art: 'stahl', k: 0.006, farbe: 0x77797c, wichtig: 1.3, malen: beide(([x, y, z], n, c) => mische(c, lin(0xc4c6c8), 0.85 * stufe(0.27, 0.33, -x - B.H[0] + 0.25 * (z - 0.82) * (z - 0.82))), rostig(0.75, 1.1), kante(0x6a1512, 0, (x, y, z) => -x - B.H[0] < 0.2 ? 1 : Math.hypot(-x - B.H[0] - 0.36, z - 0.7) - 0.1)), ...w }).dazu(K.platte(re(0, 0, 0.82), bl, 0.055, 0.016, { rot: [Math.PI / 2, 0, 0] })).dazu(K.kap(re(0.02, 0, 0.82), re(0.22, 0, 0.8), 0.05, 0.004));
    F.stueck({ art: 'eisen', k: 0.01, farbe: 0x4c4a4a, wichtig: 0.9, malen: rostig(0.6), ...w }).dazu(K.kasten(re(0, 0, 0.82), [0.058, 0.05, 0.13], 0.02)).dazu(K.kap(re(0, 0, 1.08), re(0, 0, 1.2), 0.045, 0.004));
    return F;
  },
  // Ork-Türbrecher: trägt ein Burgtor als Schild, eiserner Topfhelm, Streitkolben
  orcShield() {
    const F = figur('orcShield', 'ork', { glut: 0xff7a1e }), B = F.B, g = { ...ORK, haut: 0x66694a, fleck: 0x43472e }; orkleib(F, g, { malen: beide(riemen(LEDER2, [-0.24, 1.46], [0.22, 0.9], 0.03), riemen(LEDER2, [0.24, 1.46], [-0.22, 0.9], 0.03)) });
    amKopf(F, 1.0, () => { orkkopf(F, g, { sorte: auge(2, 2, 5) });
      const H = F.stueck({ art: 'eisen', k: 0.02, farbe: 0x5e5d5e, knochen: 'head', wichtig: 1.2, ohneSchatten: true, malen: beide(wie(0x98989a, 0.2, 1, 0.6), rostig(0.8), linie(0x2a2826, 0.008, (x, y, z) => x, (x, y, z) => -y + 1.98)) }); H.dazu(K.ei([0, 1.94, -0.02], [0.236, 0.235, 0.27])).weg(K.kasten([0, 1.6, 0.18], [1, 0.345, 0.28], 0.02), 0.012).weg(K.kasten([0, 1.5, 0], [1, 0.27, 1], 0.02), 0.012);
      F.stueck({ art: 'eisen', k: 0.01, farbe: 0x4a4848, knochen: 'head', wichtig: 1, malen: rostig(0.6) }).dazu(K.ring([0, 1.965, -0.018], 0.236, 0.022, { s: [1, 1.13], h: 1.6 })).dazu(K.kasten([0, 1.89, 0.262], [0.022, 0.085, 0.016], 0.012, { rot: [-0.06, 0, 0] })); F.stueck({ art: 'stahl', k: 0.02, farbe: 0x9a9894, knochen: 'head', wichtig: 1 }).dazu(K.kap([0, 2.13, -0.03], [0, 2.34, -0.05], 0.04, 0.003));
      F.stueck({ art: 'knochen', k: 0.02, farbe: 0x8a7a5c, knochen: 'head', wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(0x3a2c20), 0.8 * stufe(0.42, 0.25, Math.abs(x))) }).dazu(K.kette([[0.2, 1.98, 0], [0.36, 2.02, 0.03], [0.44, 2.2, 0.08]], [0.06, 0.052, 0.005])).dazu(K.kette([[-0.2, 1.98, 0], [-0.33, 2.01, 0.03], [-0.38, 2.08, 0.05]], [0.06, 0.052, 0.036])); });
    orkschurz(F, 0x4a3a2a, 0x1c140e); schulterplatten(F, { art: 'eisen', farbe: 0x5e5d5e, malen: rostig(0.8), r: 0.21, lagen: 2, weite: 0.08, dorn: 0.14, dornFarbe: 0x9a9894, dornArt: 'stahl' });
    armschienen(F, { art: 'eisen', farbe: 0x5e5d5e, malen: rostig(0.7), r: 0.132, r2: 0.105 });
    // Tor: Bohlen, Eisenbänder, Stacheln, Kratzer
    const v = { knochen: 'handslotl', teil: 'Schild' }, m = [B.H[0] - 0.05, B.H[1] + 0.17, 0.0], um = [[-0.44, 0.52], [-0.3, 0.66], [0, 0.72], [0.3, 0.66], [0.44, 0.52], [0.44, -0.5], [0.3, -0.6], [0.24, -0.52], [0.05, -0.64], [-0.1, -0.54], [-0.44, -0.6]], q = { rot: [Math.PI / 2, 0, 0], woelb: [0.18, 0] };
    F.stueck({ art: 'brett', k: 0.008, farbe: 0x6a4628, wichtig: 1.2, malen: beide(flecken(0x3c2614, 0.2, 0.6, 0.9), linie(0x1c100a, 0.011, (x) => alle(x - m[0] + 0.0, 0.176))), ...v }).dazu(K.platte(m, um, 0.08, 0.018, q));
    const Bd = F.stueck({ art: 'eisen', k: 0.006, farbe: 0x55534f, wichtig: 1, malen: rostig(0.85), ...v }), wz = (x) => m[1] - 0.18 * (x - m[0]) ** 2; for (const z of [0.36, -0.3]) for (const s of [-1, 1]) Bd.dazu(K.kasten([m[0] + s * 0.22, wz(m[0] + s * 0.22) + 0.045, z], [0.235, 0.022, 0.055], 0.012, { rot: [0, 0, -s * 0.08] })); Bd.dazu(K.ei([m[0], m[1] + 0.04, 0.03], [0.14, 0.09, 0.14]));
    const St = F.stueck({ art: 'stahl', k: 0.012, farbe: 0x9a9894, wichtig: 1, ...v }); St.dazu(K.kap([m[0], m[1] + 0.1, 0.03], [m[0], m[1] + 0.32, 0.03], 0.05, 0.003)); for (const z of [0.36, -0.3]) for (const x of [-0.32, 0.32, 0]) St.dazu(K.kap([m[0] + x, wz(m[0] + x) + 0.05, z], [m[0] + x, wz(m[0] + x) + 0.18, z], 0.036, 0.003));
    const w = { knochen: 'handslotr', teil: 'Waffe' }, re = B.re; F.stueck({ art: 'griff', k: 0.01, farbe: 0x4a3020, wichtig: 0.8, ...w }).dazu(K.kap(re(0, 0, -0.2), re(0, 0, 0.62), 0.034, 0.036)); F.stueck({ art: 'eisen', k: 0.02, farbe: 0x5c5a58, wichtig: 1.1, malen: rostig(0.7), ...w }).dazu(K.ei(re(0, 0, 0.72), [0.115, 0.115, 0.14]));
    const Do = F.stueck({ art: 'stahl', k: 0.015, farbe: 0x9a9894, wichtig: 0.9, ...w }); for (let i = 0; i < 9; i++) { const a = (i % 4) * (TAU / 4) + (i > 3 ? 0.785 : 0), z = i === 8 ? 0 : i > 3 ? 0.055 : -0.05, n = i === 8 ? [0, 0, 1] : [Math.cos(a), Math.sin(a), z * 3]; Do.dazu(K.kap(re(n[0] * 0.09, n[1] * 0.09, 0.72 + z + n[2] * 0.08), re(n[0] * 0.21, n[1] * 0.21, 0.72 + z * 1.4 + n[2] * 0.2), 0.03, 0.003)); }
    return F;
  },
  // Ruinenwächter: Trümmer eines alten Tempels, Runen glühen, ein Arm ist eine zerbrochene Säule
  golem() {
    const F = figur('golem', 'koloss', { glut: 0xffb030, mass: 1.2, gitter: 0.024 }), B = F.B, stein = 0x7c786c, dunkel = 0x45443c, moos = 0x5c6e2c, licht = 0xffa726;
    const m = beide(([x, y, z], n, c) => mische(c, lin(moos), 0.85 * stufe(0.45, 0.85, n[1] + 0.3 * Math.sin(x * 9 + z * 7))), unten(dunkel, 0.7, 0.05, 0.5), flecken(0x9a9482, 0.5, 0.5, 0.8)), P = (o) => F.stueck({ art: 'fels', k: 0.02, farbe: stein, malen: m, wichtig: 1, ...o });
    const riss = (f, wo, b = 0.019) => linie(licht, b, f, wo, 'glut');
    P({ knochen: 'chest', wichtig: 1.2, malen: beide(m, riss((x, y) => Math.abs(x) * 0.8 - 0.12 - 0.05 * Math.sin(y * 22), (x, y, z) => Math.max(0.12 - z, Math.abs(y - 1.2) - 0.24)), riss((x, y) => y - 1.22 + 0.04 * Math.sin(x * 26), (x, y, z) => Math.max(0.1 - z, Math.abs(x) - 0.33))) }).dazu(K.stein([0, 1.22, 0.0], [0.47, 0.34, 0.36], 5, { n: 15, k: 0.1 })).dazu(K.stein([-0.16, 1.46, -0.1], [0.24, 0.16, 0.22], 8, { n: 12 }), { k: 0.01 }).dazu(K.stein([0.2, 1.43, -0.13], [0.22, 0.17, 0.2], 9, { n: 12 }), { k: 0.01 });
    P({ knochen: 'spine', wichtig: 0.9 }).dazu(K.stein([0, 0.87, 0.0], [0.27, 0.17, 0.23], 3, { n: 12 })); P({ knochen: 'hips' }).dazu(K.stein([0, 0.68, 0.0], [0.33, 0.16, 0.25], 6, { n: 12 }));
    for (const [s, q] of [[1, 'l'], [-1, 'r']]) {
      P({ knochen: 'upperarm' + q, wichtig: 1.1, malen: beide(m, riss((x, y, z) => z - 0.04 * Math.sin(y * 24) - 0.03, (x, y) => Math.max(B.sy - 0.18 - y, B.sx - 0.1 - Math.abs(x), Math.abs(x) - B.sx - 0.2))) }).dazu(K.stein([s * (B.sx + 0.04), B.sy + 0.02, 0], [0.25, 0.24, 0.26], s > 0 ? 11 : 12, { n: 14 })).dazu(K.stein([s * (B.sx + 0.27), B.sy - 0.01, 0], [0.15, 0.13, 0.14], 14, { n: 11 }), { k: 0.01 });
      P({ knochen: 'upperleg' + q, wichtig: 0.8 }).dazu(K.stein([s * B.px, 0.56, 0], [0.16, 0.2, 0.17], 21 + s, { n: 11 })); P({ knochen: 'lowerleg' + q, malen: beide(m, riss((x, y) => s * x - B.fx - 0.05 * Math.sin(y * 20), (x, y, z) => Math.max(0.02 - z, Math.abs(y - 0.28) - 0.16))) }).dazu(K.stein([s * B.fx, 0.27, 0.0], [0.185, 0.21, 0.19], 24 + s, { n: 12 })); P({ knochen: 'foot' + q }).dazu(K.stein([s * B.fx, 0.085, 0.07], [0.2, 0.1, 0.26], 27 + s, { n: 12 }));
    }
    P({ knochen: 'lowerarml', wichtig: 1.1, malen: beide(m, riss((x, y, z) => z - 0.02 + 0.05 * Math.sin(x * 14), (x, y, z) => Math.max(B.sy + 0.1 - y, 0.98 - x, x - 1.2))) }).dazu(K.stein([B.wx - 0.16, B.sy, 0], [0.24, 0.2, 0.21], 31, { n: 13 }));
    P({ knochen: 'handl' }).dazu(K.stein([B.hx + 0.03, B.sy - 0.02, 0], [0.17, 0.16, 0.19], 33, { n: 12 })).dazu(K.stein([B.hx + 0.14, B.sy - 0.06, 0.09], [0.1, 0.07, 0.07], 34, { n: 9 }), { k: 0.01 }).dazu(K.stein([B.hx + 0.15, B.sy - 0.06, -0.05], [0.1, 0.07, 0.07], 35, { n: 9 }), { k: 0.01 }).dazu(K.stein([B.hx - 0.02, B.sy - 0.06, 0.2], [0.08, 0.06, 0.08], 36, { n: 9 }), { k: 0.01 });
    // rechter Unterarm: kannelierte Säule mit Kapitell, vorn abgebrochen
    const zs = -B.ex, S = F.stueck({ art: 'mauer', k: 0.012, farbe: 0x9c9682, knochen: 'lowerarmr', wichtig: 1.2, malen: beide(flecken(0x6a6656, 0.3, 0.6, 1), ([x, y, z], n, c) => mische(c, lin(moos), 0.8 * stufe(0.6, 0.95, n[1]))) }), rille = (x, y, z) => { const a = Math.atan2(z, y - B.sy); return 0.013 * Math.abs(Math.sin(a * 7)); };
    S.dazu(K.dreh([zs - 0.02, B.sy, 0], [[0, 0], [0.2, 0], [0.2, 0.06], [0.165, 0.09], [0.158, 0.58], [0, 0.64]], 0.012, { dir: [-1, 0, 0] })).weg(K.stein([zs - 0.78, B.sy + 0.06, 0.03], [0.24, 0.3, 0.3], 41, { n: 10 }), 0.01); S.o.rauh = (x, y, z) => (x < zs - 0.09 && x > zs - 0.62 ? rille(x, y, z) : 0);
    amKopf(F, 1.0, () => {
      const H = P({ knochen: 'head', wichtig: 1.4, fein: 0.017, malen: beide(m, riss((x, y) => x - 0.06 - 0.03 * Math.sin(y * 26), (x, y, z) => Math.max(0.05 - z, 1.95 - y), 0.01)) }); H.dazu(K.stein([0, 1.8, 0.02], [0.2, 0.2, 0.2], 51, { n: 16, k: 0.08 })).dazu(K.kasten([0, 1.85, 0.15], [0.17, 0.035, 0.07], 0.02, { rot: [0.1, 0, 0] }), { k: 0.02 }).dazu(K.kasten([0, 1.665, 0.1], [0.145, 0.055, 0.12], 0.025), { k: 0.02 });
      H.wegPaar(K.kasten([0.08, 1.792, 0.21], [0.055, 0.028, 0.08], 0.012, { rot: [0, 0, 0.18] }), 0.01, 0x14110c); F.augenPaar([0.08, 1.79, 0.165], [0.05, 0.028, 0.03], { blick: [0.12, 0, 1], lid: 0x14110c, sorte: auge(2, 3, 6), kipp: 0.3 });
    });
    return F;
  },
  // Hügeltroll: warzige Haut, Moosmähne, Hauer, Felsbrocken in der Faust
  troll() {
    const F = figur('troll', 'koloss', { glut: 0xffd23a, mass: 1.2, gitter: 0.024 }), B = F.B, g = { haut: 0x837d60, dunkel: 0x3d3d2b, hell: 0xb8ad86, fleck: 0x5c6a40 }, moos = 0x5c7429; kolossleib(F, g);
    amKopf(F, 1.0, () => trollkopf(F, g, {}));
    // Moos und Zotteln auf Nacken und Schultern
    const L = [], z = zufall(5); for (let i = 0; i < 74; i++) { const a = z() * TAU, r = Math.sqrt(z()), x = Math.cos(a) * r * 0.62, zz = -0.17 + Math.sin(a) * r * 0.27, y = 1.565 - Math.abs(x) * 0.12 - 0.5 * Math.max(0, -zz - 0.2); L.push([[x, y, zz], [x * 0.9, 0.12 - 0.5 * z(), -0.7 - z() * 0.5], 0.13 + z() * 0.09, 0.05]); }
    fell(F, L, { farbe: moos, malen: beide(wie(0x8a9c44, 0.1, 0.9, 0.7), flecken(0x33421a, 0.3, 0.6)), knochen: B.kragen, ao: 0.8 });
    const St = F.stueck({ art: 'fels', k: 0.01, farbe: 0x77736a, knochen: B.kragen, wichtig: 0.9, malen: ([x, y, zz], n, c) => mische(c, lin(moos), 0.7 * stufe(0.5, 0.95, n[1])) }); St.dazu(K.stein([0.27, 1.55, -0.2], [0.13, 0.12, 0.13], 3)).dazu(K.stein([-0.2, 1.52, -0.29], [0.11, 0.12, 0.1], 4)).dazu(K.stein([-0.42, 1.55, -0.05], [0.1, 0.09, 0.1], 7));
    orkschurz(F, 0x5c4630, 0x20160e, { b: 0.19, b2: 0.24, rx: 0.33, rz: 0.27, z: 0.27 }); totenkopf(F, [0.02, B.py + 0.07, 0.285], 0.08, [0.1, 0.05, 1], { knochen: B.rumpf });
    knochenkette(F, 1.36, 0.3, 0.32, 7, { malen: null });
    F.stueck({ art: 'fels', k: 0.01, farbe: 0x7e7a70, knochen: 'handslotr', teil: 'Waffe', wichtig: 1, malen: ([x, y, zz], n, c) => mische(c, lin(moos), 0.6 * stufe(0.6, 0.95, n[1])) }).dazu(K.stein([-B.H[0] - 0.07, B.H[1] - 0.12, 0.02], [0.25, 0.23, 0.25], 17, { n: 14 }));
    return F;
  },
};

// ================================ Herbstwald: verfluchtes Holz ================================
// Rinde: Rillen um die Achse y (Rumpf) oder x (Arme)
const rinde = (dunkel, x0 = 0, m = 1) => ([x, y, z], n, c) => mische(c, lin(dunkel), 0.75 * stufe(0.35, 0.85, Math.sin(Math.atan2(x - (x > 0 ? x0 : -x0), z) * 8 + Math.sin(y * 7 * m) * 1.5) * 0.5 + 0.5));
const rindeX = (dunkel, y0) => ([x, y, z], n, c) => mische(c, lin(dunkel), 0.75 * stufe(0.35, 0.85, Math.sin(Math.atan2(y - y0, z) * 7 + Math.sin(Math.abs(x) * 9) * 1.5) * 0.5 + 0.5));
// Ring aus Büscheln (Stroh, Fell): Mitte c, Halbmesser r, Achse 0 = x, 1 = y; Richtung entlang der Achse a
const kranz = (c, r, n, achse, a, l, d, seed = 3) => { const z = zufall(seed), L = []; for (let i = 0; i < n; i++) { const w = (i / n) * TAU + z() * 0.3, s = Math.sin(w), q = Math.cos(w), o = 0.35 + z() * 0.4; L.push(achse ? [[c[0] + s * r, c[1], c[2] + q * r], [s * o, a, q * o], l * (0.7 + z() * 0.6), d] : [[c[0], c[1] + s * r, c[2] + q * r], [a, s * o, q * o], l * (0.7 + z() * 0.6), d]); } return L; };
const buschPaar = (F, L, o) => { const S = F.stueck({ art: 'haar', k: 0.02, wichtig: 1, ao: 0.8, ...o }); for (const [p, d, l, r] of L) S.paar(K.kap(p, p.map((v, i) => v + d[i] * l), r, r * 0.12)); return S; };
const laub = (F, L, o) => { const S = F.stueck({ art: 'blatt', k: 0.004, wichtig: 0.9, grat: 0.4, ...o }); L.forEach(([p, d, l], i) => S.dazu(K.blatt(p.map((v, k) => v - d[k] * 0.055), [(l || 0.17) + 0.035, 0.06, 0.012], { dir: d, roll: i, woelb: [2, 0.8], form: [0.24, 0.42, 1, 1, 0.75, 0.42, 0.05] }), { farbe: [0xc4701e, 0x8a2a18, 0xa8842a, 0xb4501c][i % 4] })); return S; };
export const HERBST = {
  // Vogelscheuche: Jutesack als Gesicht, Stroh quillt aus den Ärmeln, brennender Kürbis zum Werfen, Sichel
  scarecrow() {
    const F = figur('scarecrow', 'horde', { glut: 0xffa01e }), B = F.B, jute = 0xb8965e, jd = 0x4c3622, rock = 0x5e4c3a, rd = 0x241b15, stroh = 0xb08a3a, sh = 0xdcc06a, m = beide(unten(rd, 1.15, 0.8, 0.6), flecken(0x2a2019, 0.3, 0.6), wie(0x7a6650, 0.4, 1, 0.4));
    leib(F, { art: 'stoff', farbe: rock, malen: beide(m, kante(0x6a4a2a, 0, (x, y, z) => Math.max(Math.abs(x + 0.1) - 0.05, Math.abs(y - 1.22) - 0.055, 0.05 - z)), kante(0x5a5a3a, 0, (x, y, z) => Math.max(Math.abs(x - 0.09) - 0.045, Math.abs(y - 1.02) - 0.05, 0.03 - z)), linie(0x17110d, 0.008, (x) => x - 0.012 * Math.sin(1), (x, y, z) => -z)) });
    halsstueck(F, { art: 'stoff', farbe: jd }); arme(F, { art: 'stoff', farbe: rock, malen: beide(flecken(0x2a2019, 0.3, 0.6), wie(0x7a6650, 0.4, 1, 0.4)), dick: 1.0, bis: 1.7 }); hand(F, { art: 'leder', farbe: 0x3a2a20, r: 1.08 });
    beine(F, { art: 'stoff', farbe: 0x3a332a, malen: flecken(0x1c1712, 0.3, 0.7), dick: 0.92, bis: 1.6 }); stiefel(F, { farbe: 0x33241b, malen: wie(0x5c4634, 0.2, 1), hoch: 1.72, r: 1.05, schaft: 0.07 });
    buschPaar(F, [...kranz([B.armx(1.66), B.sy, 0], 0.05, 9, 0, 1, 0.13, 0.021, 3), ...kranz([B.armx(1.6), B.sy, 0], 0.052, 7, 0, 0.6, 0.12, 0.02, 5)], { farbe: stroh, malen: wie(sh, 0, 1), knochen: B.arm }); buschPaar(F, kranz([B.px, B.beiny(1.6), 0], 0.055, 10, 1, -0.9, 0.13, 0.021, 7), { farbe: stroh, malen: wie(sh, 0, 1), knochen: B.bein });
    for (const s of [1, -1]) bahn(F, s, { farbe: rock, malen: beide(unten(rd, B.py, B.ky, 0.8), flecken(rd, 0.3, 0.6, 1.4)), b: 0.17, b2: 0.22, bis: B.ky - 0.08, z: 0.145, zacken: 5, tief: 0.14, seed: 6 + s }); guertel(F, { y: B.py + 0.1, rx: 0.195, rz: 0.15, farbe: 0x8a7040, schnalle: null });
    // Strick um den Hals, Stroh aus dem Kragen
    fell(F, kranz([0, B.sy + 0.03, 0], 0.13, 16, 1, 0.25, 0.16, 0.026, 9), { farbe: stroh, malen: wie(sh, 0, 1), knochen: B.kragen }); F.stueck({ art: 'griff', k: 0.01, farbe: 0x9a8050, knochen: B.hals, wichtig: 0.8 }).dazu(K.ring([0, B.sy + 0.1, 0.0], 0.125, 0.022, { rot: [0.12, 0, 0.08] })); F.stueck({ art: 'griff', k: 0.01, farbe: 0x9a8050, knochen: 'chest', wichtig: 0.8 }).dazu(K.kette([[0.05, B.sy + 0.07, 0.13], [0.07, B.sy - 0.06, 0.185], [0.06, B.sy - 0.24, 0.18]], [0.02, 0.019, 0.017])).dazu(K.ei([0.06, B.sy - 0.25, 0.18], [0.028, 0.034, 0.028]));
    amKopf(F, 1.0, () => {
      const naht = (x, y) => y - 1.765 - 0.9 * x * x, S = F.stueck({ art: 'stoff', k: 0.05, farbe: jute, knochen: 'head', wichtig: 1.4, fein: 0.014, ao: 0.4, malen: beide(unten(jd, 1.72, 1.55, 0.7), flecken(0x5c4426, 0.35, 0.6, 1.2), wie(0xc4a674, 0.3, 1, 0.4), linie(0x1c120c, 0.009, naht, (x, y, z) => Math.max(Math.abs(x) - 0.14, 0.05 - z)), linie(0x1c120c, 0.006, (x) => alle(x - 0.018, 0.036), (x, y, z) => Math.max(Math.abs(x) - 0.135, Math.abs(naht(x, y)) - 0.03, 0.05 - z)), linie(0x1c120c, 0.007, (x, y, z) => x - 0.12 * (y - 1.9), (x, y, z) => Math.max(1.93 - y, -z))) });
      S.dazu(K.ei([0, 1.9, 0.0], [0.2, 0.22, 0.21])).dazu(K.ei([0, 1.75, 0.04], [0.155, 0.12, 0.16])).dazu(K.kap([0, 1.66, 0.0], [0, 1.55, 0.0], 0.115, 0.14)).paar(K.kap([0.03, 1.925, 0.19], [0.13, 1.965, 0.14], 0.03, 0.02), { k: 0.03 }).wegPaar(K.ei([0.078, 1.872, 0.21], [0.05, 0.036, 0.06], { rot: [0, 0, 0.35] }), 0.012, 0x120b08);
      F.augenPaar([0.078, 1.872, 0.165], [0.042, 0.032, 0.03], { blick: [0.2, 0, 1], lid: 0x120b08, sorte: auge(2, 2, 6), kipp: 0.35 });
      // Hut: krumme Spitze, ausgefranste Krempe
      const h = { knochen: 'head', wichtig: 1.2 }, H = F.stueck({ art: 'leder', k: 0.03, farbe: 0x3a2d22, ohneSchatten: true, malen: beide(wie(0x6e5a46, 0.2, 1, 0.7), flecken(0x1c1510, 0.3, 0.6)), ...h }); H.dazu(K.dreh([0, 2.0, -0.02], [[0, 0.02], [0.2, 0.03], [0.37, -0.045], [0.385, -0.03], [0.2, 0.07], [0, 0.08]], 0.008, { rot: [-0.12, 0, 0.05], s: [1, 1.04] })).dazu(K.kette([[0, 2.04, -0.03], [0.01, 2.22, -0.07], [0.05, 2.36, -0.17], [0.13, 2.4, -0.3]], [0.2, 0.135, 0.075, 0.012]));
      for (const [a, r] of [[0.7, 0.05], [2.2, 0.07], [3.7, 0.05], [5.3, 0.06]]) H.weg(K.kap([Math.sin(a) * 0.4, 2.2, Math.cos(a) * 0.41], [Math.sin(a) * 0.4, 1.8, Math.cos(a) * 0.41], r), 0.01);
      F.stueck({ art: 'stoff', k: 0.01, farbe: 0x7a2a1c, ...h }).dazu(K.ring([0, 2.075, -0.035], 0.192, 0.018, { rot: [-0.12, 0, 0.05], h: 1.7 })); fell(F, kranz([0, 2.0, -0.02], 0.17, 14, 1, -0.7, 0.14, 0.022, 4).filter(([p]) => p[2] < 0.1), { farbe: stroh, malen: wie(sh, 0, 1), knochen: 'head' });
      federn(F, [[[0.17, 2.1, -0.1], [0.55, 1, -0.5], 0.3, 0.032], [[0.15, 2.1, -0.14], [0.25, 1, -0.9], 0.26, 0.03]], { farbe: 0x1a1820, knochen: 'head' });
    });
    // Kürbis: Grinsen, brennt
    const w = { knochen: 'handslotr', teil: 'Waffe' }, c = B.re(-0.03, -0.17, 0.03), Ku = F.stueck({ art: 'kuerbis', k: 0.05, farbe: 0xc0601c, wichtig: 1.2, fein: 0.015, malen: unten(0x6a2a10, c[1] - 0.02, c[1] - 0.14, 0.7), ...w }); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35; Ku.dazu(K.ei([c[0] + Math.sin(a) * 0.085, c[1], c[2] + Math.cos(a) * 0.085], [0.1, 0.135, 0.1])); }
    const lo = (P) => K.platte([c[0], c[1], c[2] + 0.17], P, 0.14, 0.003); for (const s of [1, -1]) Ku.weg(lo([[0.022 * s, 0.03], [0.1 * s, 0.075], [0.085 * s, 0.02]]), 0.006, 0xffb030, 0.004); Ku.weg(lo([[-0.11, -0.01], [-0.075, -0.035], [-0.05, -0.02], [-0.02, -0.045], [0.01, -0.025], [0.045, -0.045], [0.075, -0.025], [0.11, -0.01], [0.07, -0.08], [0.03, -0.065], [0.0, -0.09], [-0.035, -0.07], [-0.07, -0.08]]), 0.006, 0xffb030, 0.004);
    F.stueck({ art: 'glut', k: 0.02, farbe: 0xffa82a, ao: 0, wichtig: 0.9, ...w }).dazu(K.ei([c[0], c[1], c[2] + 0.02], [0.125, 0.1, 0.12])).dazu(K.kette([[c[0], c[1] + 0.1, c[2]], [c[0] + 0.03, c[1] + 0.21, c[2] - 0.02], [c[0] - 0.01, c[1] + 0.33, c[2] - 0.01]], [0.06, 0.045, 0.004])).dazu(K.kap([c[0] - 0.05, c[1] + 0.11, c[2]], [c[0] - 0.08, c[1] + 0.22, c[2]], 0.035, 0.003));
    const v = { knochen: 'handslotl', teil: 'Waffe2' }, li = B.li; F.stueck({ art: 'griff', k: 0.01, farbe: 0x5a4028, wichtig: 0.8, ...v }).dazu(K.kap(li(0, 0, -0.16), li(0, 0, 0.26), 0.024)); F.stueck({ art: 'stahl', k: 0.006, farbe: 0x82868c, wichtig: 1.1, malen: rostig(0.85, 1.6), ...v }).dazu(K.kette([li(0, 0, 0.26), li(0.09, 0, 0.4), li(0.26, 0, 0.47), li(0.42, 0, 0.36), li(0.47, 0, 0.19)], [0.026, 0.036, 0.04, 0.03, 0.004])).nur(K.kasten(li(0.2, 0, 0.3), [0.5, 0.012, 0.5], 0.004), 0.008);
    return F;
  },
  // Druide des toten Waldes: Hirschschädel mit Geweih, Umhang aus Moos und Laub, Wurzelstab mit Glutkern
  druid() {
    const F = figur('druid', 'horde', { glut: 0xffb03a }), B = F.B, tuch = 0x50532f, td = 0x1c1d12, glut = 0xffa030, m = beide(unten(td, 1.1, 0.4, 0.75), flecken(0x24261a, 0.3, 0.6), wie(0x6a6c40, 0.4, 1, 0.4));
    leib(F, { art: 'stoff', farbe: tuch, malen: m, dick: 1.02 }); halsstueck(F, { art: 'stoff', farbe: td }); arme(F, { art: 'haut', farbe: 0x5a4a3a, malen: wickel(0x7a6a4a, 0.5, 0.86, 9), dick: 0.8 }); trichter(F, { farbe: tuch, malen: m, von: 0.55, bis: 1.62, r: 0.09, r2: 0.17 }); krallenhand(F, { farbe: 0x5a4636, malen: flecken(0x2a2018, 0.3, 0.6), krallen: 0x1a130e });
    // Kutte bis zu den Knöcheln, unten zerrissen
    const u = 0.14; F.stueck({ art: 'stoff', k: 0.04, farbe: tuch, malen: beide(m, ([x, y, z], n, c) => mische(c, lin(td), 0.5 * stufe(0.3, 0.9, Math.sin(Math.atan2(x, z) * 9) * 0.5 + 0.5) * stufe(1.0, 0.7, y))), knochen: B.rock, wichtig: 1.2 }).dazu(K.dreh([0, 0, 0], [[0, 1.02], [0.17, 1.02], [0.2, 0.86], [0.27, 0.5], [0.335, u], [0, u]], 0.02, { s: [1, 0.86] })).weg(K.dreh([0, 0, 0], [[0, 0.05], [0.31, 0.05], [0.31, u + 0.03], [0.2, 0.42], [0, 0.44]], 0.01, { s: [1, 0.86] }), 0.01, 0x0c0c08).weg(K.kap([0.2, 0.0, 0.26], [0.13, 0.36, 0.22], 0.07, 0.01), 0.01).weg(K.kap([-0.24, 0.0, 0.2], [-0.19, 0.3, 0.17], 0.06, 0.01), 0.01).weg(K.kap([0.05, 0.0, -0.33], [0.03, 0.34, -0.26], 0.07, 0.01), 0.01);
    stiefel(F, { farbe: 0x2c2018, hoch: 1.75, r: 1.0 }); guertel(F, { y: 0.99, rx: 0.19, rz: 0.155, farbe: 0x5a4428, schnalle: null }); totenkopf(F, [0.1, 0.93, 0.17], 0.055, [0.4, 0.1, 1], { knochen: B.rock });
    // Schultern: Moos, Zweige, Laub
    fellkragen(F, { farbe: 0x4c5422, malen: beide(wie(0x8a8c3c, 0.1, 0.9, 0.8), flecken(0x2a2e14, 0.3, 0.6)), l: 0.15, rx: 0.29, rz: 0.17, n: 26 }); const Z = F.stueck({ art: 'rinde', k: 0.03, farbe: 0x4a3626, knochen: B.kragen, wichtig: 1, malen: wie(0x8a6a48, 0.2, 1) }); for (const s of [1, -1]) for (const L of [[[0.24, 1.5, -0.06], [0.37, 1.68, -0.1], [0.4, 1.88, -0.06]], [[0.34, 1.62, -0.09], [0.48, 1.7, -0.14], [0.58, 1.82, -0.12]], [[0.16, 1.54, -0.12], [0.22, 1.72, -0.24], [0.2, 1.88, -0.32]]]) Z.dazu(K.kette(L.map(([x, y, z]) => [x * s, y + (s < 0 ? 0.02 : 0), z]), [0.038, 0.028, 0.006]));
    laub(F, [[[0.4, 1.87, -0.06], [0.2, 1, 0.3]], [[-0.4, 1.88, -0.06], [-0.3, 1, 0.1]], [[0.57, 1.81, -0.12], [1, 0.4, 0]], [[-0.57, 1.82, -0.12], [-1, 0.5, 0.3]], [[0.2, 1.87, -0.31], [0, 0.8, -0.6]], [[-0.2, 1.88, -0.31], [-0.2, 0.9, -0.5]], [[0.47, 1.7, -0.13], [0.7, -0.4, 0.4]]], { knochen: B.kragen });
    umhang(F, { farbe: 0x32351f, innen: td, saum: 0x1c1a10, unten: 0.28, breit: [0.25, 0.4], zacken: 7, tief: 0.2, z: -0.19 });
    amKopf(F, 1.0, () => {
      F.stueck({ art: 'stoff', k: 0.05, farbe: td, knochen: 'head', wichtig: 0.9 }).dazu(K.ei([0, 1.9, -0.05], [0.2, 0.23, 0.22])).dazu(K.kap([0, 1.75, -0.02], [0, 1.6, 0.0], 0.15, 0.17));
      const S = F.stueck({ art: 'knochen', k: 0.05, farbe: 0xcdbd96, knochen: 'head', wichtig: 1.5, ao: 0.8, fein: 0.014, malen: beide(unten(0x6e5636, 1.84, 1.6, 0.7), flecken(0x8a7450, 0.45, 0.5, 1.4), linie(0x4a3826, 0.005, (x) => x + 0.012 * Math.sin(9), (x, y, z) => 1.9 - y)) });
      S.dazu(K.ei([0, 1.935, 0.04], [0.165, 0.15, 0.19])).dazu(K.kap([0, 1.87, 0.17], [0, 1.67, 0.36], 0.1, 0.052)).dazu(K.ei([0, 1.64, 0.385], [0.06, 0.036, 0.05])).paar(K.ei([0.11, 1.865, 0.15], [0.065, 0.045, 0.08]), { k: 0.03 }).paar(K.kap([0.035, 1.965, 0.2], [0.145, 1.975, 0.13], 0.032, 0.026), { k: 0.02 });
      S.wegPaar(K.ei([0.095, 1.905, 0.225], [0.05, 0.05, 0.075], { rot: [0, 0, 0.3] }), 0.015, 0x120c08, 0.006).wegPaar(K.ei([0.021, 1.69, 0.42], [0.012, 0.045, 0.04]), 0.008, 0x120c08).weg(K.kasten([0, 1.5, 0.05], [0.5, 0.12, 0.5], 0.01, { rot: [0.82, 0, 0] }), 0.015).weg(K.ei([0, 1.85, -0.12], [0.17, 0.2, 0.2]), 0.01); zaehne(F, S, { y: 1.66, k: 5, b: 0.045, n: 4, l: 0.045, r: 0.012 });
      F.augenPaar([0.092, 1.902, 0.195], [0.036, 0.034, 0.03], { blick: [0.25, 0, 1], lid: 0x120c08, sorte: auge(2, 1, 7), kipp: 0.2 });
      const G = F.stueck({ art: 'knochen', k: 0.025, farbe: 0x6a4e34, knochen: 'head', wichtig: 1.2, malen: ([x, y, z], n, c) => mische(c, lin(0xd2c09a), 0.8 * stufe(2.25, 2.5, y)) }); for (const s of [1, -1]) for (const [L, r] of [[[[0.09, 2.04, 0.0], [0.25, 2.2, -0.1], [0.4, 2.36, -0.1], [0.42, 2.58, 0.0]], 0.042], [[[0.17, 2.13, -0.05], [0.2, 2.28, 0.08], [0.17, 2.4, 0.16]], 0.03], [[[0.31, 2.27, -0.11], [0.45, 2.33, -0.2], [0.58, 2.46, -0.22]], 0.03], [[[0.39, 2.38, -0.09], [0.33, 2.52, -0.12], [0.27, 2.6, -0.1]], 0.026]]) G.dazu(K.kette(L.map(([x, y, z], i) => [x * s, y - (s < 0 && i > 2 ? 0.12 : 0), z]), L.map((_, i) => (i === L.length - 1 ? 0.004 : r * (1 - i * 0.22)))));
      fell(F, [[-0.09, 0.0], [-0.03, 0.03], [0.03, 0.03], [0.09, 0.0]].map(([x, z]) => [[x, 1.7, 0.14 + z], [x, -1, 0.25], 0.36 - Math.abs(x), 0.045]), { farbe: 0x5a5a34, malen: unten(0x2a2a18, 1.6, 1.36), knochen: B.bart }); laub(F, [[[0.42, 2.57, 0], [0.3, 1, 0.2]], [[-0.3, 2.26, -0.1], [-0.6, -0.3, 0.5]]], { knochen: 'head' });
    });
    const w = { knochen: 'handslotr', teil: 'Waffe' }, re = B.re; F.stueck({ art: 'rinde', k: 0.025, farbe: 0x4e3826, wichtig: 1, malen: beide(wie(0x8a6a48, 0.2, 1, 0.5), flecken(0x241810, 0.2, 0.6, 1.4)), ...w }).dazu(K.kette([re(0.02, 0, -0.75), re(-0.02, 0.01, -0.3), re(0, 0, 0.1), re(0.03, 0, 0.55), re(0, 0, 0.74)], [0.018, 0.03, 0.028, 0.036, 0.05]))
      .dazu(K.kette([re(0.0, 0, 0.72), re(0.12, 0.03, 0.84), re(0.13, 0.02, 1.02), re(0.02, 0.0, 1.14)], [0.042, 0.036, 0.028, 0.005])).dazu(K.kette([re(0.0, 0, 0.72), re(-0.12, -0.02, 0.84), re(-0.15, 0, 1.0), re(-0.08, 0.03, 1.2)], [0.042, 0.036, 0.026, 0.005])).dazu(K.kette([re(0, 0, 0.72), re(0.01, 0.12, 0.84), re(0.0, 0.12, 1.0)], [0.04, 0.03, 0.005]));
    F.stueck({ art: 'glut', k: 0.02, farbe: glut, ao: 0, wichtig: 1.1, malen: ([x, y, z], n, c) => mische(c, lin(0xffe9a0), 0.8 * stufe(0.2, 0.9, n[2])), ...w }).dazu(K.stein(re(0, 0.0, 0.93), [0.075, 0.075, 0.105], 5, { n: 12 })); laub(F, [[re(0.13, 0.02, 1.0), [0.8, 0.3, 0.6]], [re(-0.14, 0, 0.98), [-0.9, 0.2, 0.3]]], w); F.spitze = re(0, 0, 0.95); return F;
  },
  // Baumschrat: hohler Stamm mit glühendem Schlund, Äste wachsen aus Schultern und Schädel, Fäuste aus Wurzeln
  treant() {
    const F = figur('treant', 'koloss', { glut: 0xffa01e, mass: 1.25, gitter: 0.025 }), B = F.B, holz = 0x5c422c, dunkel = 0x1d130c, hell = 0x9c7a50, g = { haut: holz, dunkel, hell, fleck: 0x3c2a1c }, m = beide(wie(hell, 0.4, 1, 0.4), flecken(0x5c5a2a, 0.5, 0.5, 0.8)), glut = 0xff8a1e;
    kolossleib(F, g, { art: 'rinde', warzen: false, haut: beide(m, ([x, y, z], n, c) => (Math.abs(x) > 0.5 ? rindeX(dunkel, B.sy) : rinde(dunkel, y < 0.7 ? B.px : 0))([x, y, z], n, c)), malen: linie(glut, 0.017, (x, y) => x - 0.05 * Math.sin(y * 14) - 0.03, (x, y, z) => Math.max(0.12 - z, Math.abs(y - 1.12) - 0.24), 'glut') });
    const S = F.stueck({ art: 'rinde', k: 0.05, farbe: holz, knochen: B.kragen, wichtig: 1.1, malen: beide(m, ([x, y, z], n, c) => mische(c, lin(hell), 0.3 * stufe(1.6, 2.1, y))) }); for (const L of [[[0.3, 1.5, -0.08], [0.46, 1.8, -0.14], [0.44, 2.1, -0.06], [0.56, 2.36, -0.1]], [[0.45, 1.82, -0.13], [0.64, 1.94, -0.2], [0.8, 2.12, -0.16]], [[0.45, 2.08, -0.06], [0.32, 2.24, 0.02], [0.3, 2.38, 0.1]], [[-0.32, 1.5, -0.1], [-0.5, 1.72, -0.2], [-0.66, 1.98, -0.16]], [[-0.5, 1.74, -0.19], [-0.46, 1.98, -0.32], [-0.5, 2.16, -0.36]], [[0.05, 1.52, -0.26], [0.04, 1.78, -0.42], [0.12, 2.02, -0.5]]]) S.dazu(K.kette(L, L.map((_, i) => (i === L.length - 1 ? 0.008 : 0.085 - i * 0.022))));
    laub(F, [[[0.56, 2.35, -0.1], [0.3, 1, 0], 0.22], [[0.8, 2.11, -0.16], [1, 0.4, 0.2], 0.22], [[0.3, 2.37, 0.1], [-0.4, 0.8, 0.5], 0.2], [[-0.66, 1.97, -0.16], [-0.8, 0.8, 0], 0.22], [[-0.5, 2.15, -0.36], [0, 1, -0.4], 0.2], [[0.12, 2.01, -0.5], [0.4, 0.8, -0.6], 0.2], [[0.64, 1.95, -0.2], [0.5, -0.6, -0.6], 0.2], [[0.5, 2.2, -0.08], [-0.7, 0.3, -0.6], 0.2], [[-0.58, 1.86, -0.18], [-0.4, 0.2, 0.9], 0.2]], { knochen: B.kragen });
    // Kopf: geborstener Stamm
    amKopf(F, 1.12, () => {
      const H = F.stueck({ art: 'rinde', k: 0.045, farbe: holz, knochen: 'head', wichtig: 1.5, fein: 0.016, malen: beide(m, rinde(dunkel)) }); H.dazu(K.kap([0, 1.72, 0.03], [0, 1.94, -0.01], 0.2, 0.195)).dazu(K.ei([0, 1.68, 0.12], [0.17, 0.1, 0.13])).paar(K.kap([0.02, 1.93, 0.19], [0.17, 2.0, 0.12], 0.05, 0.034), { k: 0.03 }).dazu(K.kap([0, 1.9, 0.2], [0.01, 1.8, 0.25], 0.03, 0.04), { k: 0.03 });
      for (const [a, h, r] of [[0.2, 0.3, 0.075], [1.2, 0.19, 0.07], [2.3, 0.34, 0.08], [3.4, 0.22, 0.07], [4.4, 0.38, 0.075], [5.4, 0.2, 0.065]]) { const x = Math.sin(a) * 0.12, z = Math.cos(a) * 0.12 - 0.01; H.dazu(K.kap([x, 2.0, z], [x * 1.55, 2.0 + h, z * 1.5], r, 0.004), { k: 0.03 }); } H.weg(K.ei([0, 2.16, -0.01], [0.1, 0.14, 0.1]), 0.03, 0x0f0906);
      H.wegPaar(K.ei([0.09, 1.885, 0.22], [0.062, 0.042, 0.08], { rot: [0, 0, 0.4] }), 0.02, 0x0f0906).weg(K.ei([0, 1.705, 0.24], [0.145, 0.055, 0.13], { bieg: [-2.2, 0] }), 0.016, 0x3a1006); F.stueck({ art: 'glut', k: 0.02, farbe: glut, knochen: 'head', ao: 0, wichtig: 0.8 }).dazu(K.ei([0, 1.69, 0.13], [0.13, 0.05, 0.08]));
      zaehne(F, H, { y: 1.755, k: -2.2, b: 0.115, n: 7, l: 0.075, r: 0.02, farbe: 0xa88a5c }); zaehne(F, H, { y: 1.652, k: -2.2, b: 0.1, n: 6, l: -0.065, r: 0.02, farbe: 0xa88a5c }); F.augenPaar([0.09, 1.882, 0.168], [0.05, 0.036, 0.036], { blick: [0.22, 0, 1], lid: 0x0f0906, sorte: auge(2, 2, 6), kipp: 0.36 });
    });
    // Baumpilze, Moos, Ranken
    const P = F.stueck({ art: 'pilz', k: 0.01, farbe: 0xb8682a, knochen: B.rumpf, wichtig: 0.9, malen: ([x, y, z], n, c) => mische(c, lin(0xe8c890), 0.8 * stufe(0.0, -0.5, n[1])) }); for (const [x, y, r] of [[0.34, 1.12, 0.1], [0.36, 0.98, 0.075], [-0.33, 0.9, 0.09], [-0.36, 1.18, 0.07]]) P.dazu(K.ei([x, y, 0.16], [r, r * 0.34, r * 0.95]));
    fell(F, (() => { const z = zufall(6), L = []; for (let i = 0; i < 34; i++) { const x = (z() - 0.5) * 1.0; L.push([[x, 1.57 - Math.abs(x) * 0.12, -0.26 + z() * 0.3], [x * 0.5, -0.6 - z() * 0.4, -0.7], 0.14 + z() * 0.12, 0.045]); } return L; })(), { art: 'moos', farbe: 0x5a5e24, malen: wie(0x8c8a3a, 0.1, 0.9), knochen: B.kragen });
    return F;
  },
};
// Nach Karten; „alle“ kommt überall vor
export const HORDE = { hills: HUEGEL, autumn: HERBST };
export const EINZELN = Object.assign({}, ...Object.values(HORDE));
