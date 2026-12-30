// Arschhero – Dinge der Welt, geknetet wie die Figuren (siehe knete.mjs), damit alles aus einem Guss ist. Im Spiel heißen sie
// „ding_…“ (js/fund.js). Vorn ist +z, unten 0. Die Mimik (tiere.mjs) benutzt dieselben Bausteine: Sie muss aussehen wie die
// echte Truhe, bis sie zubeißt.
import { K, Figur, TAU, stufe, lin } from './knete.mjs';
import { mische, wie, beide, flecken, linie, alle, totenkopf } from './mensch.mjs';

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
// Stufen: nah, fern (nur die geschlossene Truhe steht auch in der Ferne)
export const DINGE = {
  truhe() { const F = new Figur('truhe', { stufen: [{ dreiecke: 1700 }, { dreiecke: 300, klein: 0.95 }] }); truhenkasten(F); truhendeckel(F); return F; },
  truheAuf() { const F = new Figur('truheAuf', { stufen: [{ dreiecke: 1700 }] }); truhenkasten(F); schatz(F); return F; },
  // Das Scharnier liegt im Ursprung
  truheDeckel() { const F = new Figur('truheDeckel', { stufen: [{ dreiecke: 1000 }] }); F.in(ANGEL.map((v) => -v), 1, () => truhendeckel(F)); return F; },
};
