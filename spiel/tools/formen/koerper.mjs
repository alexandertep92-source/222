// Arschhero – Körperbau der Figuren mit Skelett.
//
// Die Bewegungen stammen von KayKit (CC0, Kay Lousberg). Deren Figuren haben kurze Beine und einen Kopf so groß wie der
// halbe Körper. Hier stehen erwachsene Maße: lange Beine, breite Schultern, kleiner Kopf. Drehungen passen auf jeden
// Körper, nur die Lagen der Gelenke ändern sich; js/formen.js (bewegungen) überträgt die Bewegungen darauf.
//   lage: Gelenke in der Ruhepose (Welt, linke Seite; rechts gespiegelt) · haltung: Drehungen, die in jeder Bewegung
//   dazukommen (Bogenmaß um x: + nach vorn) · boden: Dicken, die den Boden berühren können (siehe boden)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';

export const KNOCHEN = JSON.parse(fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'skelett.json')));

const MENSCH = {
  hips: [0, 0.704, 0], spine: [0, 0.95, 0], chest: [0, 1.25, 0], head: [0, 1.6, 0],
  upperarm: [0.285, 1.46, 0], lowerarm: [0.6, 1.46, -0.018], wrist: [0.885, 1.46, 0], hand: [0.955, 1.46, 0], handslot: [1.04, 1.412, 0],
  upperleg: [0.135, 0.9, 0], lowerleg: [0.135, 0.49, 0.012], foot: [0.135, 0.125, -0.02], toes: [0.135, 0.03, 0.075],
};
export const BAU = {
  mensch: { lage: MENSCH },
  frau: { lage: { ...MENSCH, upperarm: [0.235, 1.45, 0], lowerarm: [0.53, 1.45, -0.017], wrist: [0.795, 1.45, 0], hand: [0.862, 1.45, 0], handslot: [0.945, 1.404, 0] } },
  zwerg: { lage: {
    hips: [0, 0.454, 0], spine: [0, 0.63, 0], chest: [0, 0.88, 0], head: [0, 1.15, 0],
    upperarm: [0.33, 1.04, 0], lowerarm: [0.6, 1.04, -0.015], wrist: [0.85, 1.04, 0], hand: [0.925, 1.04, 0], handslot: [1.015, 0.985, 0],
    upperleg: [0.165, 0.58, 0], lowerleg: [0.165, 0.33, 0.01], foot: [0.165, 0.125, -0.02], toes: [0.165, 0.03, 0.08],
  } },
  // Untote und Vogelscheuchen: derselbe Körper, geduckt und mit vorgeschobenem Kopf
  horde: { lage: MENSCH, haltung: { spine: 0.13, chest: 0.09, head: -0.1 } },
  // Goblins: klein, krumm, lange Arme, kurze krumme Beine, großer Kopf vor den Schultern
  goblin: { lage: {
    hips: [0, 0.46, 0], spine: [0, 0.62, 0], chest: [0, 0.83, 0], head: [0, 1.03, 0.055],
    upperarm: [0.215, 0.97, 0], lowerarm: [0.49, 0.97, -0.015], wrist: [0.75, 0.97, 0], hand: [0.815, 0.97, 0], handslot: [0.9, 0.925, 0],
    upperleg: [0.125, 0.56, 0], lowerleg: [0.15, 0.32, 0.012], foot: [0.145, 0.11, -0.02], toes: [0.145, 0.03, 0.07],
  }, haltung: { spine: 0.27, chest: 0.2, head: -0.42 }, boden: { hand: 0.09, arm: 0.08, knie: 0.09, kopf: [0.28, 0.24], brust: 0.2, becken: 0.17 } },
  // Orks und Bären auf zwei Beinen: massig, breite Schultern, der Kopf sitzt tief dazwischen
  ork: { lage: {
    hips: [0, 0.66, 0], spine: [0, 0.9, 0], chest: [0, 1.2, 0], head: [0, 1.5, 0.06],
    upperarm: [0.37, 1.42, 0], lowerarm: [0.71, 1.42, -0.018], wrist: [1.03, 1.42, 0], hand: [1.11, 1.42, 0], handslot: [1.215, 1.36, 0],
    upperleg: [0.17, 0.83, 0], lowerleg: [0.185, 0.46, 0.012], foot: [0.18, 0.125, -0.02], toes: [0.18, 0.03, 0.085],
  }, haltung: { spine: 0.15, chest: 0.11, head: -0.18 }, boden: { ferse: -0.1, ballen: 0.11, zehe: 0.26, hand: 0.12, arm: 0.12, knie: 0.13, kopf: [0.27, 0.24], brust: 0.29, becken: 0.26 } },
  // Golem, Troll, Yeti, Baumschrat: Schultern wie ein Tor, Arme fast bis zum Boden, kurze Beine, kleiner Kopf
  koloss: { lage: {
    hips: [0, 0.6, 0], spine: [0, 0.84, 0], chest: [0, 1.16, 0], head: [0, 1.42, 0.14],
    upperarm: [0.47, 1.4, 0], lowerarm: [0.87, 1.4, -0.02], wrist: [1.25, 1.4, 0], hand: [1.35, 1.4, 0], handslot: [1.48, 1.32, 0],
    upperleg: [0.23, 0.74, 0], lowerleg: [0.25, 0.41, 0.015], foot: [0.245, 0.13, -0.02], toes: [0.245, 0.04, 0.1],
  }, haltung: { spine: 0.19, chest: 0.13, head: -0.27 }, boden: { ferse: -0.13, ballen: 0.14, zehe: 0.32, hand: 0.17, arm: 0.16, knie: 0.17, kopf: [0.24, 0.24], brust: 0.4, becken: 0.35 } },
};

// ---------- Rechnen ----------
const mal = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const kehr = (q) => [-q[0], -q[1], -q[2], q[3]];
const dreh = (q, v) => mal(mal(q, [...v, 0]), kehr(q)).slice(0, 3);
// Lage jedes Gelenks in der Ruhepose (Welt), in der Reihenfolge von KNOCHEN
export function gelenke(bau) {
  const L = BAU[bau].lage;
  return KNOCHEN.map(([n]) => { if (n === 'root') return [0, 0, 0]; if (L[n]) return L[n]; const s = n.slice(-1), p = L[n.slice(0, -1)]; if (!p) throw new Error('Lage fehlt: ' + n); return s === 'l' ? p : [-p[0], p[1], p[2]]; });
}
// Punkte, die den Boden berühren können: [Knochen, x, y, z, Halbmesser], Sohlen und die großen Rundungen des Körpers
function boden(W, m) {
  const g = (n) => W[KNOCHEN.findIndex((k) => k[0] === n)], P = [], [x] = g('footl');
  for (const s of [1, -1]) { const q = s > 0 ? 'l' : 'r'; P.push(['foot' + q, s * x, 0, m.ferse, 0], ['foot' + q, s * x, 0, m.ballen, 0], ['toes' + q, s * x, 0, m.zehe, 0], ['hand' + q, s * (g('handl')[0] + 0.04), g('handl')[1], 0, m.hand], ['lowerarm' + q, s * g('lowerarml')[0], g('lowerarml')[1], 0, m.arm], ['lowerleg' + q, s * g('lowerlegl')[0], g('lowerlegl')[1], 0, m.knie]); }
  P.push(['head', 0, g('head')[1] + m.kopf[0], 0, m.kopf[1]], ['chest', 0, g('chest')[1], 0, m.brust], ['hips', 0, g('upperlegl')[1], 0, m.becken]);
  return P;
}
const rund = (v) => +v.toFixed(4);
// Was das Spiel braucht (FORMEN_DATEN.koerper): p Lage zum Eltern-Gelenk, bein Maßstab der Beine, boden Berührpunkte
export function fuersSpiel() {
  const q = []; KNOCHEN.forEach(([, e, , r], i) => { q[i] = e < 0 ? r : mal(q[e], r); });
  const alt = []; KNOCHEN.forEach(([, e, p], i) => { alt[i] = e < 0 ? p : dreh(q[e], p).map((v, k) => v + alt[e][k]); });
  const knie = KNOCHEN.findIndex((k) => k[0] === 'upperlegl'), aus = { alt: { boden: boden(alt, { ferse: -0.13, ballen: 0.1, zehe: 0.27, hand: 0.11, arm: 0.11, knie: 0.13, kopf: [0.46, 0.45], brust: 0.3, becken: 0.27 }).map((z) => z.map((v) => (typeof v === 'number' ? rund(v) : v))) } };
  for (const n in BAU) {
    const W = gelenke(n), kl = n === 'zwerg', m = Object.assign({ ferse: -0.09, ballen: 0.09, zehe: 0.22, hand: 0.09, arm: kl ? 0.1 : 0.085, knie: kl ? 0.12 : 0.1, kopf: [0.3, 0.26], brust: kl ? 0.27 : 0.21, becken: kl ? 0.26 : 0.19 }, BAU[n].boden);
    aus[n] = {
      p: W.map((w, i) => { const e = KNOCHEN[i][1]; return (e < 0 ? w : dreh(kehr(q[e]), w.map((v, k) => v - W[e][k]))).map(rund); }),
      bein: rund(W[knie][1] / alt[knie][1]),
      boden: boden(W, m).map((z) => z.map((v) => (typeof v === 'number' ? rund(v) : v))),
    };
    if (BAU[n].haltung) aus[n].haltung = BAU[n].haltung;
  }
  return aus;
}
