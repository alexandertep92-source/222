// Arschhero – Dämonenteile: was die Gegner der zweiten Ebene zusätzlich am Leib tragen (im Spiel „dae_<Name der Figur>“).
//
// Verkohlte Haut, glühende Risse und rote Augen macht der Shader (daemonFrag in js/ebene.js). Von hier kommt die neue Silhouette:
// je Figur wenige große Teile, die nur sie trägt, und je Karte ein gemeinsamer Stoff –
//   Hügel: verkohlte Hörner und Eisendorne · Herbstwald: verbrannte Dornenäste mit Glutspitzen · Moor: Knochen, Rippen, Schädel ·
//   Frost: schwarze Eisklingen mit blutroten Spitzen.
// Die Teile wachsen aus der Oberfläche ihrer Figur: sitz() schickt einen Strahl auf sie, der Treffer wird die Wurzel, und das Teil
// übernimmt Gelenk und Gewicht (oder die Knochen) dieser Stelle. So folgt es dem Körper starr, wohin der sich auch bewegt.
// Hörner, Dorne und Klingen sind Rohre aus Ringen, kein Geknetetes (beiwerk.mjs): Bei 450 Dreiecken je Gegner zählt jedes einzelne.
import { TAU } from './knete.mjs';
import { Traeger, reif, um, plus, norm, kreuz, GLUT, KOHLE, BRAND, HORN, KNOCHENGLUT, BALKEN, KNOCHEN, RUSSBEIN, EISEN } from './beiwerk.mjs';
import { TIERE } from './tiere.mjs'; import { HORDE } from './horde.mjs'; import { BOSSE } from './bosse.mjs';

const BRUST = { kn: { chest: 1 } }, KOPFAN = { kn: { head: 1 } }; // an einem Knochen allein
// Bequemer: Mitte des Kopfs je Körperbau (Köpfe sind um 1,9 herum gebaut, siehe amKopf in horde.mjs)
const KOPF = { mensch: [0, 1.9, -0.02], horde: [0, 1.9, -0.02], goblin: [0, 1.335, 0.03], ork: [0, 1.815, 0.03], koloss: [0, 1.7, 0.11] };
const oben = (x, z, h = 4) => [[x, h, z], [0, -1, 0]], hinten = (x, y) => [[x, y, -4], [0, 0, 1]];
// Eine Figur mit Teilen: fn(T, k) hängt sie an, k: Mitte des Kopfs
const mit = (name, mach, fn) => () => { const U = mach(), T = new Traeger('dae_' + name, { haut: U.haut, bau: U.bau, mass: U.mass, schwebt: U.schwebt, skelett: U.skelett }, U); fn(T, KOPF[T.bau]); return T; };
const satz = (tiere, horde, bosse, T) => Object.fromEntries(Object.entries(T).map(([n, fn]) => { const q = n.match(/^boss_[a-z]+_(.+)$/), mach = q ? bosse[q[1]] : n.startsWith('skel_') ? horde[n.slice(5)] : tiere[n]; if (!mach) throw new Error('Figur unbekannt: ' + n); const f = mit(n, mach, fn); return [n, q ? () => Object.assign(f(), { stufen: [{ dreiecke: 1400 }] }) : f]; }));

// ================================ Grüne Hügel: verkohlte Hörner, Eisendorne ================================
const HUEGEL = {
  // Schleim: zwei Stierhörner, eins abgebrochen, drei Eisen im Rücken
  slime(T) {
    T.horn(um([0, 0.5, 0], [0.85, 0.7, 0.12]), { d: [[0.9, 0.5, 0], [0.45, 1, 0.05], [-0.4, 1, 0.2]], L: 0.95, r: 0.13, farben: KOHLE });
    T.horn(um([0, 0.5, 0], [-0.85, 0.7, 0.12]), { d: [[-0.9, 0.5, 0], [-0.45, 1, 0.05], [0.4, 1, 0.2]], L: 0.95, r: 0.13, farben: KOHLE, bruch: [0.42, GLUT] });
    for (const [x, z, l] of [[0.02, -0.12, 0.42], [0.22, -0.36, 0.34], [-0.14, -0.42, 0.36]]) T.dorn(oben(x, z), { d: [[x * 1.4, 1, z * 1.3]], L: l, r: 0.06 });
  },
  // Großer Schleim: eingerollte Widderhörner, dahinter drei Pfähle
  bigSlime(T) {
    T.horn(um([0, 0.85, 0.05], [0.8, 0.8, 0.1]), { paar: true, d: [[0.1, 1, -0.1]], achse: [0.75, 0.1, 0.66], kringel: -7.4, steig: [0.3, -0.05, 0.26], L: 3.3, r: 0.25, ringe: 15, rillen: 0.12, voll: 1.7, fern: 6, farben: HORN });
    for (const [x, z, l] of [[0.02, -0.5, 0.9], [-0.5, -0.5, 0.7], [0.12, -0.95, 0.75]]) T.dorn(oben(x, z), { d: [[x * 0.6, 1, z * 0.8]], L: l, r: 0.12 });
  },
  // Hornisse: Nashornhorn, zwei Hörner am Brustpanzer, Klingen auf dem Hinterleib
  hornet(T) {
    T.horn(um([0, 0.72, 0.42], [0, 1, 0.4]), { d: [[0, 0.5, 1], [0, 1, 0.8], [0, 1, -0.4]], L: 0.82, r: [0.065, 0.095], farben: KOHLE });
    T.horn(um([0, 0.75, 0.05], [0.75, 0.6, 0.35]), { paar: true, d: [[1, 0.5, 0.4], [0.6, 0.8, 0.7], [-0.2, 0.7, 1]], L: 0.66, r: 0.062, ringe: 5, farben: KOHLE });
    for (const [z, l] of [[-0.36, 0.42], [-0.56, 0.5], [-0.76, 0.38]]) T.dorn(oben(0, z), { d: [[0, 1, -0.6]], L: l, r: [0.03, 0.08], quer: [1, 0, 0] });
  },
  // Schnappmaul: Hörner an der oberen Klappe, Hauer an der unteren, Halseisen mit Dornen
  spitter(T) {
    T.nur(0, 1, 2);
    T.horn(um([0, 1.4, 0.15], [0.85, 0.5, -0.35]), { paar: true, d: [[1, 0.35, -0.2], [0.55, 1, -0.1], [-0.35, 1, 0.4]], L: 1.05, r: 0.105, farben: KOHLE });
    T.horn(um([0, 1.1, 0.3], [1, -0.15, 0.55]), { paar: true, d: [[1, -0.2, 0.6], [0.6, 1, 0.5], [-0.1, 1, 0]], L: 0.55, r: 0.06, ringe: 5, farben: KNOCHEN });
    const c = [0.015, 0.7, -0.16], an = T.sitz(um(c, [1, 0, 0], 0.6)).an; T.schelle(an, c, [0, 1, -0.15], 0.15, { d: [0.03, 0.06] }); for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU + 0.3, v = [Math.sin(a), 0.1, Math.cos(a)]; T.dorn({ p: plus(c, v, 0.16), an }, { d: [v], L: 0.24, r: 0.042, fern: null }); }
  },
  // Kampfstier: ein zweites, steiles Hörnerpaar und eiserne Dornen das Rückgrat entlang
  bull(T) {
    T.horn(um([0, 1.15, 0.93], [0.45, 1, 0]), { paar: true, d: [[0.4, 1, 0.2], [0.5, 1, -0.4], [0, 0.9, -1]], L: 1.05, r: 0.105, ringe: 7, farben: KOHLE });
    for (const [z, l] of [[0.32, 0.5], [0.05, 0.62], [-0.24, 0.55], [-0.5, 0.44], [-0.74, 0.34]]) T.dorn(oben(0, z), { d: [[0, 1, -0.6]], L: l, r: 0.08 });
  },
  // Goblin: kurze Teufelshörner, das rechte abgebrochen, drei Dorne aus dem krummen Rücken
  skel_goblin(T, k) {
    for (const s of [1, -1]) T.horn(um(k, [0.5 * s, 1, 0.35]), { d: [[0.4 * s, 1, 0.6], [0.5 * s, 1, -0.1], [-0.35 * s, 1, -0.35]], L: 0.52, r: 0.075, farben: KOHLE, bruch: s < 0 ? [0.45, GLUT] : null });
    for (const [y, l] of [[1.0, 0.36], [0.87, 0.42], [0.72, 0.32]]) T.dorn(hinten(0, y), { d: [[0, 0.5, -1]], L: l, r: 0.055 });
  },
  // Meuchler: lange Gazellenhörner durch die Kapuze, Klingen an den Unterarmen
  skel_kobold(T, k) {
    T.horn(um(k, [0.5, 1, -0.05]), { paar: true, d: [[0.4, 1, 0], [0.6, 0.7, -0.9], [0.1, 1, -0.6]], L: 0.85, r: 0.06, ringe: 9, rillen: 0.12, fern: 3, farben: KOHLE });
    T.dorn(um([0.6, 0.97, 0], [0, 0.3, -1]), { paar: true, d: [[-0.8, 0, -1], [-0.5, 0, -1]], L: 0.4, r: [0.055, 0.02], quer: [1, 0, 0] });
  },
  // Sprenger: Hörner nach vorn wie bei einem Bock, das Fass mit Eisen gespickt
  skel_sapper(T, k) {
    T.horn(um(k, [0.8, 0.9, -0.1]), { paar: true, d: [[0.8, 0.9, -0.3], [0.7, 0.6, 0.9], [-0.2, 0.5, 1]], L: 0.55, r: 0.075, farben: KOHLE });
    const c = [0, 0.94, -0.33]; for (const [v, l] of [[[1, 0.25, -0.2], 0.3], [[-1, 0.25, -0.2], 0.3], [[0.75, 0.75, -0.8], 0.34], [[-0.75, 0.75, -0.8], 0.34], [[0, 0.05, -1], 0.3], [[0.8, -0.5, -0.7], 0.26], [[-0.8, -0.5, -0.7], 0.26]]) T.dorn(um(c, v, 0.8), { d: [v], L: l, r: 0.05, fern: v[1] < 0 ? null : 2 });
  },
  // Schamane: hohe Spießhörner über der Maske, auf dem Rücken ein aufgespießter Schädel
  skel_shaman(T, k) {
    T.horn(um(k, [0.25, 1, -0.05]), { paar: true, d: [[0.2, 1, 0], [0.3, 1, -0.4], [0.3, 1, -0.8]], L: 1.0, r: 0.055, ringe: 10, rillen: 0.13, fern: 2, farben: KOHLE });
    const S = T.sitz(hinten(0.03, 0.85)), d = norm([0.12, 1, -0.75]); T.horn(S, { art: 'eisen', d: [d], L: 0.95, r: 0.03, ringe: 1, n: 4, hart: true, voll: 3, tief: 2, farben: EISEN }); T.schaedel(plus(S.p, d, 0.66), 0.115, [0.1, 0.55, 0.8], S.an, { farbe: 0x8a7a60 });
  },
  // Ork-Schlächter: Stierhörner auf den Schultern, kurze Hörner an der Stirn
  skel_orc(T, k) {
    T.horn(um([0.26, 1.36, -0.08], [0.25, 1, -0.45]), { paar: true, an: BRUST, tief: 1.2, d: [[0.9, 0.6, -0.5], [0.8, 1, 0], [-0.4, 1, 0.55]], L: 1.05, r: 0.125, ringe: 7, farben: KOHLE });
    T.horn(um(k, [0.6, 1, 0.5]), { paar: true, d: [[0.5, 0.8, 0.9], [0.2, 1, 0.3]], L: 0.34, r: 0.05, ringe: 4, farben: KOHLE });
  },
  // Türbrecher: ausladende Steppenrinder-Hörner am Helm, eiserner Dornenrücken
  skel_orcShield(T, k) {
    T.horn(um(k, [1, 0.62, -0.25]), { paar: true, d: [[1, 0.2, -0.1], [1, 0.45, 0.1], [0.1, 1, 0.3]], L: 1.0, r: 0.115, ringe: 7, farben: KOHLE });
    for (const [y, l] of [[1.46, 0.42], [1.26, 0.5], [1.05, 0.4]]) T.dorn(hinten(0, y), { d: [[0, 0.45, -1]], L: l, r: 0.075 });
  },
  // Ruinenwächter: Teufelshörner aus Stein, Eisenpfähle in Schultern und Rücken, am Arm eine gesprengte Fessel
  skel_golem(T, k) {
    T.horn(um(k, [0.8, 0.8, -0.1]), { paar: true, art: 'fels', d: [[1, 0.6, -0.1], [0.5, 1, 0], [-0.1, 1, 0.2]], L: 0.72, r: 0.11, ringe: 4, n: 5, hart: true, farben: [[0, 0x5a564c], [0.5, 0x2a2420], [1, GLUT]] });
    for (const [c, v, l] of [[[0.52, 1.42, 0], [0.3, 1, -0.35], 0.62], [[-0.52, 1.42, 0], [-0.55, 1, 0.1], 0.55], [[-0.5, 1.42, 0], [-0.1, 0.8, -1], 0.6], [[0.2, 1.3, 0], [0.25, 0.75, -1], 0.75], [[-0.15, 1.15, 0], [-0.1, 0.3, -1], 0.62]]) T.dorn(um(c, v), { d: [v], L: l, r: 0.085 });
    const an = { kn: { lowerarml: 1 } }, p = [0.98, 1.4, -0.01]; T.schelle(an, p, [1, 0, 0], 0.235, { d: [0.035, 0.075] }); T.kette(an, [[1.02, 1.16, 0.02], [1.3, 1.08, 0.04]], 0.05);
  },
  // Hügeltroll: Mammutzähne, ein abgebrochenes Horn auf der Stirn, ein Kamm aus Dornen über den Buckel
  skel_troll(T, k) {
    T.horn(um([0, 1.5, 0.27], [1, 0.05, 0.75]), { paar: true, d: [[1, -0.35, 0.8], [0.6, 0.3, 1], [-0.1, 1, 0.5], [-0.4, 1, -0.2]], L: 0.85, r: 0.075, ringe: 7, farben: KNOCHEN });
    T.horn(um(k, [0, 1, 0.55]), { d: [[0, 1, 0.8], [0, 1, 0]], L: 0.6, r: 0.09, ringe: 4, farben: KOHLE, bruch: [0.6, GLUT] });
    for (const [x, y, l] of [[0, 1.6, 0.5], [0, 1.42, 0.62], [0, 1.18, 0.5], [0, 0.95, 0.36]]) T.dorn(y > 1.55 ? oben(0, -0.1) : hinten(x, y), { art: 'knochen', farben: KOHLE, d: [[0, 0.7, -1]], L: l, r: [0.06, 0.1], quer: [1, 0, 0] });
  },
  // Der Gefallene Wächter: aus dem Nacken ein Tor aus zwei Riesenhörnern, Stierhörner aus Stein am Kopf, von Pfählen durchbohrt, gesprengte Ketten
  boss_hills_golemLord(T, k) {
    T.horn(um([0.26, 1.35, -0.3], [0.4, 0.5, -1]), { paar: true, an: BRUST, tief: 1, d: [[0.7, 0.6, -0.9], [0.75, 1, -0.2], [0.1, 1, 0.25], [-0.75, 0.75, 0.55]], L: 1.75, r: 0.165, ringe: 11, n: 8, rillen: 0.07, voll: 1.7, farben: KOHLE });
    for (const s of [1, -1]) T.horn(um(k, [s, 0.45, 0]), { art: 'fels', bruch: s > 0 ? [0.42, GLUT] : null, d: [[s, 0.05, 0.75], [0.45 * s, 0.35, 1], [-0.1 * s, 1, 0.55], [-0.2 * s, 1, -0.2]], L: 0.9, r: 0.115, ringe: 7, n: 6, hart: true, farben: [[0, 0x4c4840], [0.45, 0x221c18], [1, GLUT]] });
    for (const [c, v, l, r] of [[[-0.3, 1.2, 0], [-0.55, 0.75, -1], 0.95, 0.1], [[0.1, 1.15, 0], [0.15, 0.35, -1], 1.0, 0.105], [[-0.12, 0.95, 0], [-0.3, -0.05, -1], 0.7, 0.09], [[0.2, 1.05, 0], [0.42, -0.25, 1], 0.5, 0.075], [[-0.3, 1.3, 0], [-0.35, 0.2, 1], 0.42, 0.07]]) T.dorn(um(c, v), { an: BRUST, d: [v], L: l, r, ringe: 3 });
    for (const [x, y, z, v, l] of [[-0.7, 1.4, 0, [-0.3, 1, -0.5], 0.5], [0.98, 1.4, 0, [0.1, 0.8, -1], 0.5], [-0.98, 1.4, 0, [0, 1, -0.5], 0.5]]) T.dorn(um([x, y, z], v), { d: [v], L: l, r: 0.08 });
    for (const s of [1, -1]) { const an = { kn: { ['lowerarm' + (s > 0 ? 'l' : 'r')]: 1 } }; T.schelle(an, [1.12 * s, 1.4, 0], [1, 0, 0], 0.27, { d: [0.045, 0.085], n: 10 }); T.kette(an, s > 0 ? [[1.16, 1.11, 0.02], [1.62, 1.0, 0.03]] : [[-1.16, 1.11, 0.02], [-1.46, 1.02, 0.05]], 0.055); }
  },
  // Der Kriegsherr: hinter dem Kopf ein Strahlenkranz aus Eisenpfählen, zwei davon mit Schädeln, am Helm Widderkringel, Stoßzähne an den Unterarmen
  boss_hills_finalBoss(T, k) {
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.44, v = [Math.sin(a), Math.cos(a), -0.1], p = [v[0] * 0.2, 1.36 + v[1] * 0.12, -0.3], l = [1.35, 1.25, 1.4, 1.5][Math.abs(i - 3)]; T.dorn({ p, an: BRUST }, { d: [v], L: l, r: [0.095, 0.055], quer: [1, 0, 0], ringe: 3, tief: 0 }); if (i === 1 || i === 5) T.schaedel(plus(p, v, l * 0.66), 0.13, [v[0] * 0.4, -0.1, 1], BRUST, { farbe: 0xb8a67c }); }
    T.horn({ p: [0.2, 1.8, -0.08], an: KOPFAN }, { paar: true, tief: 0, d: [[0.6, 0.6, -0.4]], achse: [0.75, 0.05, 0.66], kringel: -7, steig: [0.34, -0.12, 0.2], L: 1.5, r: 0.105, ringe: 14, n: 7, rillen: 0.12, voll: 1.8, farben: HORN });
    T.horn(um([0.85, 1.42, 0], [0, 0.4, -1]), { paar: true, d: [[-0.2, 0.3, -1], [-0.6, 0.2, -1], [-1, 0.1, -0.35]], L: 0.75, r: 0.085, ringe: 6, farben: KOHLE });
  },
};

// ================================ Herbstwald: verbrannte Dornenäste, glimmende Spitzen ================================
const HERBST = {
  // Wurzling: vier Ranken aus dem Rücken greifen über die Schultern nach vorn
  rootling(T) {
    T.ast(um([0, 0.72, 0], [0.5, 0.35, -1]), { paar: true, d: [[0.7, 0.9, -0.7], [0.5, 1, 0.1], [0.3, 0.2, 1], [0, -0.5, 1]], L: 1.25, r: 0.06, ringe: 8, dornen: 5, fern: 3 });
    T.ast(um([0, 0.5, 0], [0.7, 0.1, -1]), { paar: true, d: [[1, 0.5, -0.6], [1, 0.6, 0.2], [0.2, 0.1, 1]], L: 0.85, r: 0.05, dornen: 4, seed: 4 });
  },
  // Wolf: ein Kamm aus Dornenästen über dem Widerrist, zwei gebogene Asthörner nach hinten
  wolf(T) {
    T.ast(um([0, 0.95, 0.78], [0.55, 1, -0.4]), { paar: true, d: [[0.5, 0.9, -0.2], [0.5, 0.7, -0.8], [0, 0.6, -1]], L: 0.75, r: 0.055, dornen: 4, dl: 0.11 });
    [[0.34, 0.34, 0.62], [0.14, -0.4, 0.75], [-0.1, 0.36, 0.7], [-0.36, -0.32, 0.6], [-0.6, 0.2, 0.45]].forEach(([z, x, l], i) => T.ast(oben(x * 0.25, z), { d: [[x, 1, -0.3], [x * 1.4, 1, -0.9]], L: l, r: 0.05, ringe: 4, dornen: 3, seed: i + 2, fern: 1 }));
  },
  // Aaskrähe: Klauen an den Schwingen, Dornenkrone, drei Stacheln als Schwanz
  raven(T) {
    T.nur(4);
    for (const [x, l, d] of [[0.42, 0.62, [[0.1, 0.35, 1], [-0.5, -0.1, 1]]], [0.68, 0.5, [[0.5, 0.3, 1], [0, -0.1, 1]]]]) T.horn(um([x, 0.68, 0.12], [0.1, 0.5, 1], 0.5), { paar: true, d, L: l, r: 0.055, ringe: 4, n: 5, farben: KOHLE });
    for (const [x, l] of [[0, 0.36], [0.6, 0.3], [-0.6, 0.3]]) T.horn(um([0, 0.76, 0.38], [x, 1, -0.2]), { nur: [0], d: [[x, 1, 0], [x * 1.6, 1, -0.7]], L: l, r: 0.03, ringe: 3, n: 4, farben: BRAND, art: 'rinde' });
    const an = { g: [0, 0.46, -0.22, 5], w: 1 }; for (const x of [-0.45, 0, 0.45]) T.ast({ p: [x * 0.12, 0.46, -0.24], an }, { d: [[x, 0.1, -1], [x * 1.3, 0.35, -1]], L: x ? 0.62 : 0.78, r: 0.035, ringe: 4, dornen: 3, dl: 0.1, seed: 6 + x * 4, tief: 0, fern: 1 });
  },
  // Keiler: ein zweites, armlanges Hauerpaar, drei verkohlte Pfähle schräg aus jeder Flanke
  boar(T) {
    T.horn(um([0, 0.7, 0.86], [1, -0.1, 0.2]), { paar: true, d: [[1, -0.35, 0.5], [0.8, 0.5, 0.8], [-0.1, 1, 0.5], [-0.4, 1, -0.4]], L: 1.05, r: 0.095, ringe: 8, fern: 3, farben: KNOCHENGLUT });
    [[0.18, 0.7], [-0.14, 0.8], [-0.46, 0.65]].forEach(([z, l], i) => T.ast(um([0, 0.9, z], [0.75, 1, -0.1]), { paar: true, d: [[0.7, 1, -0.4], [0.8, 0.9, -0.9]], L: l, r: 0.065, ringe: 4, dornen: 3, seed: i + 5, fern: 1 }));
  },
  // Stachelbiest: zwischen den Stacheln schießen verbrannte Äste heraus, Dorn auf der Nase
  hedgehog(T) {
    [[0, -0.1, 0.95], [0.55, -0.18, 0.9], [-0.55, -0.16, 0.9], [1.05, -0.3, 0.8], [-1.05, -0.3, 0.8], [0.25, -0.5, 0.75], [-0.3, -0.52, 0.75]].forEach(([x, z, l], i) => T.ast(um([0, 0.44, z], [x, 1, 0]), { nur: [0], d: [[x, 1, -0.35], [x * 1.2, 0.8, -0.8]], L: l, r: 0.045, ringe: 4, n: 4, dornen: 2, seed: i + 3, fern: 1 }));
    T.horn(um([0, 0.46, 0.72], [0, 1, 0.3]), { nur: [0], d: [[0, 0.8, 1], [0, 1, 0]], L: 0.36, r: 0.045, ringe: 4, n: 5, farben: KOHLE });
  },
  // Grimmbär: ein verbranntes Hirschgeweih, links abgebrochen
  bear(T) {
    const g = (s, o) => T.ast(um([0, 1.24, 0.72], [0.5 * s, 1, -0.1]), { d: [[0.7 * s, 0.8, -0.3], [1 * s, 0.7, -0.4], [0.4 * s, 1, 0.1], [-0.2 * s, 1, 0.5]], L: 1.5, r: 0.1, ringe: 8, knick: 0.12, dornen: 3, seed: 3 + s, fern: 3, ...o });
    g(-1, { gabeln: [[0.22, [[-0.1, 0.6, 1], [0.1, 1, 0.5]], 0.5], [0.5, [[-0.9, 0.4, 0.5], [-0.5, 1, 0.4]], 0.55], [0.74, [[-0.8, 0.8, -0.4]], 0.4]] });
    g(1, { bruch: [0.46, GLUT], gabeln: [[0.22, [[0.1, 0.6, 1], [-0.1, 1, 0.5]], 0.5]] });
  },
  // Hirschkäfer: langes Gabelhorn über den Zangen, Dornen rings um den Panzer
  beetle(T) {
    T.horn(um([0, 0.7, 0.3], [0, 1, 0.25]), { nur: [2], art: 'panzer', d: [[0, 0.9, 0.7], [0, 0.6, 1], [0, -0.1, 1]], L: 1.25, r: [0.085, 0.11], ringe: 6, voll: 2.2, bruch: [0.86, 0x120a08], farben: KOHLE, gabeln: [[0.82, [[0.8, 0.5, 1], [0.1, 0.7, 1]], 0.42], [0.82, [[-0.8, 0.5, 1], [-0.1, 0.7, 1]], 0.42]] });
    for (const [z, l] of [[-0.12, 0.42], [-0.45, 0.48], [-0.8, 0.42]]) T.horn(um([0, 0.62, z], [1, 0.35, 0]), { nur: [0], paar: true, art: 'panzer', d: [[1, 0.5, -0.2], [0.8, 0.9, -0.6]], L: l, r: 0.07, ringe: 3, n: 5, fern: 1, farben: KOHLE });
  },
  // Kürbisspuk: Dornenkrone um das Feuer, zwei Rankenhörner von den Schläfen
  pumpkin(T) {
    T.ast(um([0, 1.12, 0], [1, 0.45, 0.1]), { paar: true, nur: [0], d: [[1, 0.35, 0], [0.7, 1, 0.1], [-0.3, 1, 0.25], [-0.6, 0.7, 0.2]], L: 1.0, r: 0.075, ringe: 7, dornen: 4, fern: 3 });
    for (let i = 0; i < 5; i++) { const a = ((i + 0.5) / 5) * TAU, v = [Math.sin(a), 1.5, Math.cos(a)]; T.horn(um([0, 1.05, 0], v), { nur: [0], art: 'rinde', d: [[v[0], 0.8, v[2]], [v[0] * 0.3, 1, v[2] * 0.3]], L: 0.42, r: 0.05, ringe: 3, n: 4, fern: 1, farben: BRAND }); }
  },
  // Knallpilz: Pfähle von innen durch die Kappe getrieben
  bomber(T) {
    [[0.35, 0.62, 0.7], [1.45, 0.5, 0.85], [2.6, 0.7, 0.7], [3.75, 0.45, 0.9], [4.85, 0.6, 0.75], [5.75, 0.8, 0.65]].forEach(([a, h, l], i) => { const v = [Math.sin(a), h, Math.cos(a)]; T.ast(um([0.02, 0.92, -0.06], v, 1.2), { nur: [4], d: [v, [v[0], h + 0.35, v[2]]], L: l, r: 0.055, ringe: 4, n: 4, dornen: 2, knick: 0.12, seed: i + 2, fern: 1 }); });
  },
  // Waldspinne: auf jedem Knie ein Dorn, auf dem Hinterleib drei verbrannte Äste
  spider(T) {
    [[0.0, -0.3, 0.75], [0.35, -0.58, 0.62], [-0.35, -0.58, 0.62]].forEach(([x, z, l], i) => T.ast(oben(x * 0.4, z), { nur: [0, 1], d: [[x, 1, -0.2], [x * 1.3, 0.8, -0.9]], L: l, r: 0.055, ringe: 5, dornen: 4, seed: i + 2, fern: 2 }));
    T.knie(0.34, 0.032);
  },
  // Vogelscheuche: vom Acker losgerissen, das Gestell steckt noch in ihr – der Balken quer hinter den Schultern, Dornen durch den Hut
  skel_scarecrow(T, k) {
    const c = [0, 1.47, -0.2]; T.horn({ p: c, an: BRUST }, { art: 'rinde', d: [[1, 0.03, 0]], L: 1.15, r: 0.09, ringe: 3, n: 4, hart: true, roll: 0.5, voll: 9, tief: 0, bruch: [0.95, 0x2a160c], farben: BALKEN, fern: 1 });
    T.horn({ p: c, an: BRUST }, { art: 'rinde', d: [[-1, 0.03, 0.02]], L: 1.15, r: 0.09, ringe: 3, n: 4, hart: true, roll: 0.5, voll: 9, tief: 0, bruch: [0.8, GLUT], farben: BALKEN, fern: 1, seed: 3 });
    T.horn({ p: [0, 0.75, -0.24], an: BRUST }, { art: 'rinde', d: [[0, 1, 0.01]], L: 1.6, r: 0.085, ringe: 3, n: 4, hart: true, roll: 0.5, voll: 9, tief: 0, bruch: [1, 0x2a160c], farben: BALKEN, fern: 1, seed: 5 });
    for (const [x, l] of [[0.92, 0.36], [0.62, 0.28], [-0.68, 0.32]]) T.dorn({ p: [x, 1.55, -0.2], an: BRUST }, { d: [[x * 0.3, 1, -0.1]], L: l, r: 0.036, tief: 0.5 });
    [[0.5, 0.62], [2.0, 0.5], [3.6, 0.6], [5.2, 0.52]].forEach(([a, l], i) => { const v = [Math.sin(a), 0.55, Math.cos(a)]; T.ast(um([0, 2.12, -0.04], v, 1), { an: KOPFAN, d: [v, [v[0], 1.1, v[2]]], L: l, r: 0.04, ringe: 4, n: 4, dornen: 2, seed: i + 2, fern: 1 }); });
  },
  // Druide: aus seinem Rücken wächst ein verbrannter Baum
  skel_druid(T) {
    T.ast(um([0, 1.35, -0.05], [0.4, 0.2, -1]), { paar: true, an: BRUST, d: [[0.7, 0.6, -0.6], [1, 0.8, -0.1], [0.5, 1, 0.1], [0.8, 0.8, 0]], L: 1.45, r: 0.075, ringe: 8, dornen: 4, fern: 3, gabeln: [[0.36, [[0, 1, -0.2], [0.3, 1, 0]], 0.75, [[0.5, 1, 0.12]]], [0.62, [[1, 0.1, 0.2], [0.8, 0.6, 0.2]], 0.5]] });
  },
  // Baumschrat: zwei gegabelte Riesendornen über den Schultern, gesplittertes Holz an Ellbogen und Rücken
  skel_treant(T, k) {
    T.horn(um([0.35, 1.35, -0.1], [0.4, 0.8, -0.8]), { paar: true, an: BRUST, tief: 1, art: 'rinde', d: [[0.8, 0.5, -0.6], [1, 0.7, 0.2], [0.3, 0.7, 1], [-0.4, 0.5, 1]], L: 1.45, r: 0.12, ringe: 8, knick: 0.08, fern: 3, farben: BRAND, dornen: [[0.3, 0, 0.26], [0.5, 0.3, 0.24], [0.68, -0.2, 0.19]] });
    for (const [x, y, v, l] of [[0.02, 1.35, [0.1, 0.9, -1], 0.85], [-0.2, 1.1, [-0.35, 0.4, -1], 0.7], [0.2, 0.98, [0.35, 0.1, -1], 0.6]]) T.horn(um([x, y, 0], v), { an: BRUST, art: 'rinde', d: [v], L: l, r: 0.105, ringe: 3, n: 5, hart: true, voll: 1.4, knick: 0.12, farben: BRAND, fern: 1, seed: Math.round(y * 10) });
    T.horn(um([0.88, 1.4, 0], [0, 0.3, -1]), { paar: true, art: 'rinde', d: [[-0.4, 0.2, -1], [-0.7, 0.2, -0.8]], L: 0.6, r: 0.08, ringe: 3, n: 5, fern: 1, farben: BRAND });
  },
  // Der Alte Waldkönig: Schwingen aus verbrannten Ästen, Hauer aus Holz, Splitter an Ellbogen und Rücken
  boss_autumn_golemLord(T, k) {
    T.ast(um([0.28, 1.4, -0.1], [0.3, 0.35, -1]), { paar: true, an: BRUST, tief: 1.2, d: [[0.6, 0.8, -0.9], [0.8, 1, -0.4], [1, 0.55, 0.1], [0.9, -0.2, 0.4]], L: 2.5, r: 0.13, ringe: 10, dornen: 7, dl: 0.2, knick: 0.12, gabeln: [[0.3, [[-0.2, 1, -0.2], [0.2, 1, 0.1]], 1.1, [[0.35, 0, 0.16], [0.65, 2.5, 0.12]]], [0.5, [[0.3, 1, 0], [0.7, 1, 0.1]], 1.15, [[0.4, 0.5, 0.16], [0.7, 3, 0.12]]], [0.68, [[0.8, 0.7, 0.1], [1, 0.5, 0.3]], 0.95, [[0.5, 1, 0.14]]], [0.42, [[0.4, -0.8, -0.4], [0.6, -1, 0]], 0.75, [[0.5, 1, 0.12]]], [0.62, [[0.5, -0.9, 0], [0.5, -1, 0.4]], 0.7, [[0.5, 2, 0.12]]]] });
    T.horn(um([0, 1.62, 0.2], [0.8, 0, 0.8]), { paar: true, an: KOPFAN, art: 'rinde', d: [[1, -0.3, 0.9], [0.5, 0.6, 1], [-0.2, 1, 0.3]], L: 0.62, r: 0.07, ringe: 6, farben: BRAND });
    for (const [x, y, v, l] of [[0.05, 1.3, [0.12, 0.7, -1], 0.9], [-0.24, 1.1, [-0.4, 0.3, -1], 0.75], [0.24, 0.98, [0.4, 0, -1], 0.7]]) T.horn(um([x, y, 0], v), { an: BRUST, art: 'rinde', d: [v], L: l, r: 0.11, ringe: 3, n: 5, hart: true, voll: 1.4, knick: 0.12, farben: BRAND, seed: Math.round(y * 10) });
    T.horn(um([0.9, 1.4, 0], [0, 0.3, -1]), { paar: true, art: 'rinde', d: [[-0.4, 0.2, -1], [-0.8, 0.2, -0.7]], L: 0.75, r: 0.095, ringe: 4, farben: BRAND, dornen: [[0.35, 0, 0.16], [0.6, 2, 0.13]] });
  },
  // Der Kürbiskönig: hinter dem Haupt ein brennender Dornenkranz, vier Ranken peitschen aus dem Rücken
  boss_autumn_finalBoss(T, k) {
    const c = [0, 2.02, -0.3], r = 0.66; T.dran(KOPFAN, 'rinde', (f) => reif(c, [0, 0.12, 1], r, [0.06, 0.06], 18, 5, 0x1a100c, { hart: false }));
    for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU, v = [Math.sin(a), Math.cos(a), -0.12 * Math.cos(a)]; T.horn({ p: plus(c, v, r), an: KOPFAN }, { art: 'rinde', d: [v, [v[0] + v[1] * 0.35, v[1] - v[0] * 0.35, 0]], L: i % 2 ? 0.36 : 0.62, r: 0.058, ringe: 3, n: 4, tief: 0.6, farben: BRAND }); }
    for (const [y, L, d, seed] of [[1.3, 2.0, [[0.9, 0.5, -1], [1, 0.7, 0], [0.4, 0.6, 1], [-0.1, -0.3, 1]], 2], [1.02, 1.8, [[1, 0, -1], [1, 0.4, 0.1], [0.3, 0.6, 1], [0, -0.2, 1]], 5]]) T.ast({ p: [0.12, y, -0.24], an: BRUST }, { paar: true, tief: 0, d, L, r: 0.08, ringe: 10, dornen: 7, dl: 0.15, knick: 0.16, seed });
  },
};

// ================================ Geistermoor: Knochen, Rippen, Schädel ================================
const MOOR = {
  // Kriechschädel: ein aufgebrochener Brustkorb wölbt sich über ihn
  crawler(T) { for (const [z, L, b] of [[0.12, 1.05, 0.25], [-0.08, 1.1, 0], [-0.26, 0.95, -0.3]]) T.rippe(um([0, 0.34, z], [1, 0, b * 0.3]), { paar: true, an: { g: null, w: 0 }, d: [[1, 0.35, b], [0.75, 1, b * 0.7], [-0.25, 1, 0], [-0.9, 0.5, 0]], L, r: 0.05, ringe: 7, farben: RUSSBEIN, fern: 2 }); },
  // Flammenschädel: Hauer wie ein Stier, auf dem Scheitel ein Kamm aus Knochenklingen
  wisp(T) {
    T.horn(um([0, 0.3, 0.02], [1, -0.05, 0.3]), { paar: true, d: [[1, -0.25, 0.35], [0.8, 0.35, 1], [-0.1, 0.9, 0.9], [-0.35, 1, 0.1]], L: 0.85, r: 0.07, ringe: 7, fern: 3, farben: RUSSBEIN });
    for (const [z, l] of [[0.14, 0.3], [0.03, 0.42], [-0.08, 0.36]]) T.horn(oben(0, z), { d: [[0, 1, -0.1], [0, 1, -0.6]], L: l, r: [0.03, 0.075], quer: [1, 0, 0], ringe: 3, n: 4, hart: true, farben: RUSSBEIN });
  },
  // Blutfledermaus: aus den Schwingen brechen Knochenspieße, zwei lange Hörner
  bat(T) {
    for (const [x, z, d, l] of [[0.5, -0.24, [0.05, 0.05, -1], 0.42], [0.72, -0.28, [0.25, 0.05, -1], 0.5], [0.98, -0.12, [0.7, 0.1, -1], 0.5], [0.6, 0.34, [0.35, 0.25, 1], 0.42]]) T.horn(oben(x, z), { nur: [8, 9], paar: true, d: [d, [d[0] * 1.5, d[1] + 0.2, d[2]]], L: l, r: 0.036, ringe: 3, n: 4, tief: 1, fern: 1, farben: KNOCHEN });
    T.horn(um([0, 0.62, 0.22], [0.35, 1, 0.1]), { nur: [0], paar: true, d: [[0.4, 1, 0.3], [0.5, 1, -0.5], [0.1, 0.8, -1]], L: 0.6, r: 0.045, ringe: 5, n: 5, farben: KNOCHEN });
  },
  // Giftkröte: aus dem Rücken klafft ein offener Brustkorb
  toad(T) { for (const [z, L] of [[0.12, 0.72], [-0.1, 0.92], [-0.33, 0.98], [-0.56, 0.8]]) T.rippe(um([0, 0.5, z], [0.5, 1, 0]), { nur: [0], paar: true, d: [[1, 0.9, z * 0.5], [0.45, 1, 0], [-0.75, 0.9, 0], [-1, 0.2, 0]], L, r: 0.065, ringe: 6, fern: 2 }); },
  // Seuchenschleim: auf seinem Kopf treibt der Schädel eines Moorrinds
  bogSlime(T) {
    const an = T.sitz(oben(0, 0.05)).an, q = T.rinderschaedel([0, 1.24, 0.12], [0, 0.12, 1], 1.35, an);
    T.horn({ p: q(0.2, 0.03, 0), an }, { paar: true, tief: 0.3, d: [[1, 0.1, -0.15], [1, 0.35, 0.1], [0.3, 1, 0.3], [-0.2, 1, 0.1]], L: 1.1, r: 0.095, ringe: 7, fern: 3, farben: RUSSBEIN });
    for (const [x, z, l] of [[0.05, -0.5, 0.5], [-0.35, -0.52, 0.4]]) T.rippe(oben(x, z), { d: [[x, 1, -0.4], [x, 1, 0.6]], L: l, r: 0.055, ringe: 4, fern: 1 });
  },
  // Nachtmahr: eine Lanze aus Bein auf der Stirn, Schwingen ohne Haut
  nightmare(T) {
    T.horn(um([0, 1.82, 0.98], [0, 1, 0.5]), { nur: [3], d: [[0, 0.65, 1], [0, 0.75, 1]], L: 1.0, r: 0.055, ringe: 9, n: 5, rillen: 0.14, voll: 1.1, fern: 1, farben: KNOCHEN });
    const an = { g: null, w: 0 }; T.beide((s, m) => {
      const a = m([0.1, 1.36, 0.08]), b = m([0.62, 1.98, -0.12]), d = plus(b, a, -1); T.gebein({ p: a, an }, { d: [d], L: Math.hypot(...d), r: 0.05, n: 5, tief: 0, fern: 1 });
      for (const [e, l] of [[[0.8, 0.45, -0.6], 1.0], [[0.6, 0.05, -1], 1.05], [[0.3, -0.35, -1], 0.9]]) T.horn({ p: b, an }, { d: [m(e), m([e[0], e[1] - 0.75, e[2]])], L: l, r: 0.042, ringe: 4, n: 4, tief: 0, fern: 1, voll: 1.8, farben: KNOCHEN });
    });
  },
  // Schemen: ein Geweih aus Bein durchstößt die Kapuze
  shade(T) { T.horn(um([0, 1.56, -0.04], [0.6, 1, 0]), { nur: [0], paar: true, knick: 0.1, d: [[0.6, 1, -0.2], [1, 0.8, -0.35], [0.5, 1, 0.1], [-0.15, 1, 0.45]], L: 1.05, r: 0.05, ringe: 7, n: 5, fern: 3, farben: KNOCHEN, gabeln: [[0.24, [[0, 0.7, 1], [0, 1, 0.5]], 0.4], [0.5, [[-0.5, 1, 0.5], [-0.3, 1, 0.3]], 0.42], [0.72, [[0.9, 0.9, -0.2]], 0.34]] }); },
  // Klagegeist: ihr Brautkleid spannt sich über einen Reifrock aus Rippen, Halseisen mit Dornen, ein Kamm aus Knochen im Haar
  ghost(T) {
    for (let i = 0; i < 8; i++) { const a = ((i + 0.5) / 8) * TAU, v = [Math.sin(a), 0, Math.cos(a)]; T.rippe(um([0, 0.98, 0], v, 0.7), { nur: [0, 3], an: { g: [0, 1, 0, 8], w: 0.8 }, d: [[v[0], 0.5, v[2]], [v[0], -0.7, v[2]], [v[0] * 0.25, -1, v[2] * 0.25], [v[0] * 0.7, -0.8, v[2] * 0.7]], L: 1.08, r: 0.04, ringe: 5, fern: 2, farben: KNOCHEN }); }
    const S = T.sitz(um([0, 1.27, 0.01], [0, 0, -1], 0.6)); T.schelle(S.an, [0, 1.27, 0.02], [0, 1, 0.1], 0.1, { d: [0.03, 0.045] }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26, v = [Math.sin(a), 0.25, Math.cos(a)]; T.dorn({ p: plus([0, 1.27, 0.02], v, 0.11), an: S.an }, { d: [v], L: 0.26, r: 0.036, ringe: 1, fern: null }); }
  },
  // Knochenkrieger: ein Kamm aus Knochenklingen von der Stirn bis zur Hüfte, Sicheln an den Ellbogen
  skel_skeleton(T, k) {
    for (const [v, l] of [[[0, 0.75, 0.75], 0.36], [[0, 1, 0.2], 0.5], [[0, 1, -0.45], 0.52], [[0, 0.55, -1], 0.42]]) T.horn(um(k, v), { an: KOPFAN, d: [v, [0, v[1] + 0.3, v[2] - 1]], L: l, r: [0.032, 0.09], quer: [1, 0, 0], ringe: 3, n: 4, hart: true, tief: 1.5, fern: 1, farben: RUSSBEIN });
    for (const [y, l] of [[1.46, 0.46], [1.31, 0.58], [1.15, 0.54], [0.99, 0.42]]) T.horn(hinten(0, y), { an: { kn: { [y > 1.1 ? 'chest' : 'spine']: 1 } }, d: [[0, 0.55, -1], [0, 1, -0.7]], L: l, r: [0.032, 0.075], quer: [1, 0, 0], ringe: 3, n: 4, hart: true, tief: 2, fern: 1, farben: RUSSBEIN });
    T.horn(um([0.62, 1.46, -0.02], [0, 0, -1]), { paar: true, d: [[-0.3, 0.1, -1], [-1, 0.1, -0.6]], L: 0.5, r: [0.03, 0.07], quer: [0, 1, 0], ringe: 3, n: 4, hart: true, fern: 1, farben: RUSSBEIN });
  },
  // Moorleiche: aus der rechten Schulter wuchern Knochen, aus dem linken Unterarm wächst eine Klinge
  skel_zombie(T, k) {
    for (const [c, v, l, r] of [[[-0.3, 1.4, 0], [-0.3, 1, -0.1], 0.85, 0.085], [[-0.36, 1.4, 0], [-0.85, 1, 0.1], 0.66, 0.07], [[-0.2, 1.4, -0.05], [0.1, 1, -0.7], 0.7, 0.07], [[-0.38, 1.38, -0.05], [-0.8, 0.7, -0.8], 0.55, 0.065], [[-0.34, 1.4, 0.05], [-0.35, 1, 0.7], 0.45, 0.06]]) T.horn(um(c, v), { an: BRUST, d: [v, [v[0] * 0.5, 1.1, v[2] * 0.5]], L: l, r: [r, r * 0.7], ringe: 3, n: 5, hart: true, tief: 1, knick: 0.12, fern: 1, farben: KNOCHEN });
    T.horn(um([0.88, 1.42, 0], [0, 0.4, -1]), { d: [[0.1, 0.2, -1], [-0.6, 0.2, -1]], L: 0.7, r: [0.04, 0.11], quer: [0, 1, 0], ringe: 4, n: 4, hart: true, tief: 1.5, farben: KNOCHEN });
    T.horn(um([0, 1.7, 0.1], [0.75, -0.2, 1]), { paar: true, an: KOPFAN, d: [[0.9, -0.2, 0.8], [0.3, 1, 0.6], [-0.2, 1, 0]], L: 0.4, r: 0.042, ringe: 4, n: 5, farben: KNOCHEN });
  },
  // Totenbeschwörer: ein Rad aus Rippen hinter den Schultern, drei Schädel darauf gespießt
  skel_necromancer(T) {
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.45, v = [Math.sin(a), Math.cos(a), -0.35], p = [v[0] * 0.12, 1.4 + v[1] * 0.1, -0.2], l = i % 2 ? 1.2 : 1.4; T.rippe({ p, an: BRUST }, { d: [v, [v[0], v[1], 0], [v[0], v[1] * 0.8, 0.7]], L: l, r: 0.06, ringe: 4, tief: 0, fern: 1 }); if (i % 2) T.schaedel(plus(plus(p, v, l * 0.56), [0, 0, 1], 0.04), 0.1, [v[0] * 0.5, -0.05, 1], BRUST); }
  },
  // Gruftwächter: auf dem Rücken eine Standarte aus Knochen und Schädeln
  skel_shieldBearer(T) {
    const d = norm([-0.14, 1, -0.1]), p = [0.02, 1.0, -0.3], q = (t) => plus(p, d, t); T.horn({ p, an: BRUST }, { art: 'rinde', d: [d], L: 1.95, r: 0.045, ringe: 2, n: 5, voll: 5, tief: 0, fern: 1, farben: [[0, 0x2a1d14], [1, 0x4a3626]] });
    T.schaedel(q(1.72), 0.16, [-0.1, -0.05, 1], BRUST); T.schaedel(q(1.4), 0.12, [0.15, -0.05, 1], BRUST);
    for (const s of [1, -1]) { T.gebein({ p: q(1.22), an: BRUST }, { d: [[s, 0.08 * s + 0.12, 0]], L: 0.5, r: 0.042, n: 4, ringe: 5, tief: 0, fern: 1 }); T.rippe({ p: plus(q(1.22), [s, 0.2, 0], 0.36), an: BRUST }, { d: [[s * 0.6, -0.4, 0.1], [0, -1, 0]], L: 0.42, r: 0.036, ringe: 3, tief: 0, fern: null }); }
  },
  // Schwarzer Ritter: ein Käfig aus Rippen steigt aus den Schultern um den Helm
  skel_darkKnight(T) { for (const [a, l] of [[0.35, 0.85], [0.85, 0.95], [1.35, 0.95], [1.8, 0.75]]) { const v = [Math.sin(a), 0, -Math.cos(a)]; T.rippe(um([v[0] * 0.12, 1.42, v[2] * 0.05], [v[0], 0.7, v[2]]), { paar: true, an: BRUST, tief: 1.2, d: [[v[0], 0.5, v[2]], [v[0] * 0.7, 1, v[2] * 0.7], [-v[0] * 0.35, 1, -v[2] * 0.35]], L: l, r: 0.052, ringe: 5, fern: 2 }); } },
  // Der Knochenkoloss: zwei weitere Arme aus Totengebein greifen über seine Schultern
  boss_moor_golemLord(T) {
    T.beide((s, m) => {
      const a = m([0.3, 1.5, -0.42]), b = m([0.98, 2.42, -0.62]), c = m([1.22, 2.3, 0.42]), st = (p, q, r, o) => { const d = plus(q, p, -1); T.gebein({ p, an: BRUST }, { d: [d], L: Math.hypot(...d), r, tief: 0, ...o }); };
      st(a, b, 0.105, { n: 7 }); st(plus(b, m([0.05, 0, 0]), 1), plus(c, m([0.05, 0.04, 0]), 1), 0.07, { n: 6 }); st(plus(b, m([-0.07, -0.02, 0]), 1), plus(c, m([-0.05, -0.02, 0]), 1), 0.06, { n: 6 });
      T.horn({ p: b, an: BRUST }, { d: [m([0.35, 0.7, -1]), m([0.2, 1, -0.6])], L: 0.62, r: 0.085, ringe: 4, tief: 0.3, farben: KNOCHEN });
      [[-0.75, 0.5, 0.42], [-0.3, 0.62, 0.56], [0.12, 0.62, 0.58], [0.55, 0.5, 0.5]].forEach(([x, f, l]) => { const e = norm(m([x, 0.25, 1])), g = plus(c, e, f * 0.75); T.gebein({ p: c, an: BRUST }, { d: [e], L: f * 0.75, r: 0.05, n: 5, ringe: 5, tief: 0 }); T.horn({ p: g, an: BRUST }, { d: [m([x * 0.6, -0.5, 0.9]), m([x * 0.2, -1, 0.1])], L: l, r: 0.052, ringe: 4, n: 5, tief: 0.5, farben: [[0, 0xa8946c], [0.4, 0x3a2c20], [1, 0x14100c]] }); });
    });
    for (const [y, l] of [[1.55, 0.7], [1.3, 0.85], [1.02, 0.7]]) T.horn(hinten(0, y), { an: BRUST, d: [[0, 0.5, -1], [0, 1, -0.7]], L: l, r: [0.05, 0.12], quer: [1, 0, 0], ringe: 3, n: 4, hart: true, tief: 1.5, farben: KNOCHEN });
  },
  // Der Moorkönig: ein Skorpionschweif aus Wirbeln schlägt über seine Krone, Rippenschwingen am Rücken
  boss_moor_finalBoss(T) {
    const an = { kn: { spine: 1 } }, w = 15, P = [[0, 1.0, -0.2], [0.12, 0.62, -0.62], [0.42, 0.72, -1.2], [0.6, 1.35, -1.5], [0.55, 2.1, -1.42], [0.36, 2.7, -1.05], [0.16, 2.98, -0.5], [0.04, 2.92, 0.02]];
    const S = T.strang(an, P, { ringe: w * 2, n: 6, r: (t, i) => (0.105 - 0.045 * t) * (i % 2 ? 0.62 : 1.12), farben: [[0, 0x6a5638], [0.3, 0xb8a67c], [1, 0xd8c8a0]], hell: (t, i) => (i % 2 ? 0.45 : 1) });
    for (let i = 2; i < w; i++) { const t = i / w, p = S.ort(t), e = S.richtung(t), v = norm(plus(kreuz(e, [1, 0, 0]), e, -0.35)), a = v[2] > 0 && t < 0.5 ? v.map((x) => -x) : v; T.horn({ p, an }, { d: [a, plus(a, e, -0.4)], L: 0.34 - 0.12 * t, r: [0.024, 0.05], quer: [1, 0, 0], ringe: 2, n: 4, hart: true, tief: 0, farben: KNOCHEN }); }
    T.horn({ p: S.ort(1), an }, { d: [[0, -0.15, 1], [-0.02, -0.7, 0.8], [0, -1, 0.1]], L: 0.95, r: [0.05, 0.15], quer: [1, 0, 0], ringe: 6, n: 4, hart: true, tief: 0.6, voll: 1.5, farben: [[0, 0x8a7452], [0.3, 0x3a2a1e], [1, 0x8a1c10]] });
    for (const [a, l] of [[0.5, 1.15], [0.85, 1.35], [1.2, 1.3], [1.55, 1.05]]) { const v = [Math.sin(a), Math.cos(a), -0.5]; T.rippe({ p: [v[0] * 0.14, 1.34 + v[1] * 0.1, -0.24], an: BRUST }, { paar: true, tief: 0, d: [v, [v[0], v[1] + 0.2, 0], [v[0] * 0.5, v[1], 0.9]], L: l, r: 0.06, ringe: 6 }); }
  },
};

// ================================ Frostgipfel: schwarze Eisklingen ================================
const FROST = {
  // Eisling: eine einzige große Rückenflosse, Sicheln an den Ellbogen
  frostling(T) {
    T.nur(0);
    T.klinge(um([0, 0.5, -0.05], [0, 0.9, -1]), { d: [[0, 1, -0.5], [0, 1, -0.7], [0, 0.35, -1]], L: 1.1, r: [0.04, 0.19], ringe: 5, fern: 2 });
    T.klinge(um([0.42, 0.45, -0.06], [0.6, 0.5, -1]), { paar: true, d: [[0.7, 0.3, -1], [0.5, 1, -0.9]], L: 0.62, r: [0.025, 0.085] });
  },
  // Frostwolf: Säbelzähne, drei Sicheln über dem Rückgrat, der Schwanz endet in einer Klinge
  snowWolf(T) {
    for (const [z, l] of [[0.4, 0.78], [0.08, 0.95], [-0.26, 0.74]]) T.klinge(oben(0, z), { nur: [0], d: [[0, 1, -0.2], [0, 1, -0.9], [0, 0.25, -1]], L: l, r: [0.032, 0.12] });
    T.klinge(um([0, 0.84, 1.05], [1, -0.1, 0.2]), { nur: [0], paar: true, d: [[0.5, -0.6, 0.3], [0.05, -1, 0.1], [-0.1, -1, -0.5]], L: 0.52, r: [0.022, 0.05] });
    T.klinge(um([0, 0.7, -1.0], [0, 0.1, -1]), { nur: [11], d: [[0, 0, -1], [0, 0.6, -1], [0, 1, -0.3]], L: 0.72, r: [0.028, 0.1] });
  },
  // Eisdrache: Sensen an den Schwingen greifen nach vorn, der Schwanz ist eine Doppelaxt
  drake(T) {
    T.klinge(oben(0.65, 0.37), { nur: [11], paar: true, d: [[0.5, 0.15, 1], [0, 0.1, 1], [-0.9, 0, 0.6]], L: 0.95, r: [0.026, 0.09], ringe: 5, fern: 2 });
    T.klinge(oben(1.35, 0.06), { nur: [11], paar: true, d: [[1, 0.25, -0.1], [1, 0.3, -0.9]], L: 0.6, r: [0.022, 0.075] });
    T.klinge(um([0, 0.42, -1.1], [1, 0, 0]), { nur: [0, 9], paar: true, d: [[1, 0, -0.9], [1, 0, 0.1], [0.5, 0, 1]], L: 0.6, r: [0.022, 0.085] });
    for (const [z, l] of [[0.12, 0.45], [-0.14, 0.5]]) T.klinge(oben(0, z), { nur: [0], d: [[0, 1, -0.5], [0, 0.6, -1]], L: l, r: [0.022, 0.08], ringe: 3 });
  },
  // Eiszünder: drei armlange Klingen stecken quer durch die Kugel
  icicle(T) {
    T.nur(0); const c = [0, 0.72, 0];
    for (const [v, a, b, q] of [[[0.85, 0.7, -0.15], 1.0, 0.5, [0.1, 0.1, 1]], [[-0.5, 1, -0.3], 1.05, 0.3, [0.2, 0.3, 1]], [[-0.15, 0.45, -1], 0.95, 0, [1, 0, 0]], [[-1, 0.1, -0.3], 0.8, 0.55, [0, 0.4, 1]]]) T.durch(c, v, (auf, d, vorn) => { if (vorn ? b : a) T.klinge(auf, { d: [d], quer: q, L: vorn ? b : a, r: vorn ? [0.035, 0.1] : [0.045, 0.14], ringe: 3, tief: 1.5 }); });
  },
  // Eisspinne: ein Fächer aus Klingen auf dem Hinterleib, vorn zwei Fangsicheln
  iceSpider(T) {
    for (const [a, l] of [[-1.15, 0.85], [-0.58, 1.02], [0, 1.15], [0.58, 1.02], [1.15, 0.85]]) { const v = [Math.sin(a), Math.cos(a), -0.2]; T.klinge(um([0, 0.62, -0.6], v), { nur: [1], d: [v, [v[0], v[1] + 0.15, -0.6]], quer: [0, 0.2, 1], L: l, r: [0.034, 0.12], tief: 1.5 }); }
    T.klinge(um([0, 0.52, 0.3], [0.6, 0.4, 1]), { nur: [0, 7], paar: true, d: [[0.9, 0.7, 0.6], [0.5, 0.3, 1], [-0.7, -0.5, 1]], L: 0.95, r: [0.024, 0.075], ringe: 5, fern: 2 });
  },
  // Sturmbock: Sichelwagen auf vier Beinen – Sensen an Schultern und Keulen
  ibex(T) {
    T.nur(0);
    T.klinge(um([0, 1.02, 0.26], [1, 0.1, 0.1]), { paar: true, d: [[1, 0.2, 0.1], [0.8, 0.1, 1], [-0.3, 0.05, 1]], L: 1.3, r: [0.034, 0.15], ringe: 5, fern: 2, tief: 1.5 });
    T.klinge(um([0, 1.0, -0.48], [1, 0.4, -0.2]), { paar: true, d: [[1, 0.7, -0.2], [0.5, 0.9, -1]], L: 0.9, r: [0.03, 0.12], tief: 1.5 });
    for (const [z, l] of [[0.02, 0.5], [-0.34, 0.5]]) T.klinge(oben(0, z), { d: [[0, 1, -0.4], [0, 0.7, -1]], L: l, r: [0.03, 0.1], ringe: 3 });
  },
  // Frostgeist: hinter dem Schädel ein dunkler Heiligenschein aus Klingen
  iceGhost(T) {
    const an = { g: [0, 1.27, 0.06, 9], w: 1 }, c = [0, 1.52, -0.2], n = [0, 0.12, 1]; T.schelle(an, c, n, 0.4, { d: [0.026, 0.034], n: 14, farbe: 0x141d30, fern: true });
    for (let i = 0; i < 11; i++) { const a = (i - 5) * 0.47, v = [Math.sin(a), Math.cos(a), -0.12 * Math.cos(a)], l = i % 2 ? 0.62 : 0.4; T.klinge({ p: plus(c, v, 0.41), an }, { d: [v], quer: n, L: l, r: [0.022, 0.075], ringe: 2, voll: 1.4, fern: i % 2 ? 1 : null }); }
  },
  // Frosthexer: zwei gekreuzte Riesenklingen auf dem Rücken, eine auf der Stirn
  skel_frost(T, k) {
    for (const s of [1, -1]) { const p = [0, 1.2, -0.31 - 0.04 * s]; T.klinge({ p, an: BRUST }, { d: [[0.85 * s, 1, 0], [1.05 * s, 1, 0.05], [0.6 * s, 1, 0.1]], quer: [0, 0, 1], L: 1.5, r: [0.035, 0.15], tief: 0, fern: 2 }); T.klinge({ p, an: BRUST }, { d: [[-0.85 * s, -1, 0], [-1.1 * s, -1, 0]], quer: [0, 0, 1], L: 1.0, r: [0.035, 0.15], ringe: 3, tief: 0 }); }
    T.klinge(um(k, [0, 0.75, 1]), { an: KOPFAN, d: [[0, 1, 0.5], [0, 1, -0.3]], L: 0.55, r: [0.025, 0.075] });
  },
  // Seherin: eine Mondsichel aus schwarzem Eis im Nacken, Nadeln in den Schultern
  skel_seer(T) {
    T.klinge({ p: [0, 1.42, -0.27], an: BRUST }, { paar: true, tief: 0, d: [[1, -0.25, 0], [1, 0.45, 0], [0.45, 1, 0], [-0.3, 1, 0.05], [-0.8, 0.8, 0.05]], quer: [0, 0, 1], L: 1.7, r: [0.04, 0.17], ringe: 7, voll: 1.5, fern: 3 });
    for (const [x, v, l] of [[0.3, [0.7, 1, -0.1], 0.5], [0.24, [0.25, 1, -0.5], 0.42], [-0.3, [-0.8, 1, 0], 0.46]]) T.klinge(um([x, 1.42, 0], v), { an: BRUST, d: [v], quer: [0, 0, 1], L: l, r: [0.025, 0.05], ringe: 2 });
  },
  // Eisgolem: Flossen wie Beilklingen an den Unterarmen, Spitzen aus den Schultern
  skel_iceGolem(T) {
    T.klinge(um([0.95, 1.4, 0], [0, 0.3, -1]), { paar: true, d: [[0, 0.3, -1], [-0.8, 0.3, -1], [-1, 0.3, -0.3]], L: 1.05, r: [0.05, 0.19], tief: 1.5, fern: 2 });
    for (const [x, v, l] of [[0.42, [0.5, 1, -0.1], 1.1], [-0.42, [-0.5, 1, -0.1], 0.95], [0.25, [0.15, 1, -0.7], 0.85], [-0.28, [-0.25, 1, -0.75], 1.05]]) T.klinge(um([x, 1.3, -0.05], v), { an: BRUST, d: [v, [v[0] * 1.3, 1, v[2]]], quer: [0, 0, 1], L: l, r: [0.05, 0.14], ringe: 3, tief: 1.5 });
  },
  // Yeti: Eissäulen sprengen den Buckel, Hauer aus schwarzem Eis
  skel_yeti(T, k) {
    for (const [x, y, v, l] of [[0.04, 1.5, [0.05, 1, -0.55], 1.25], [0.32, 1.35, [0.6, 1, -0.6], 1.0], [-0.34, 1.32, [-0.65, 1, -0.6], 1.1], [0.1, 1.12, [0.3, 0.6, -1], 0.85], [-0.16, 1.0, [-0.3, 0.45, -1], 0.75]]) T.klinge(hinten(x, y), { nur: [0], an: BRUST, d: [v], quer: [1, 0, 0], n: 5, L: l, r: [0.11, 0.13], ringe: 3, voll: 2.2, tief: 1.5 });
    T.klinge(um(plus(k, [0, -0.16, 0]), [0.55, -0.1, 1]), { paar: true, an: KOPFAN, d: [[0.7, -0.2, 1], [0.5, 1, 0.6], [-0.1, 1, 0]], L: 0.52, r: [0.03, 0.045] });
  },
  // Draugr: von fünf Schwertern durchbohrt und doch nicht gefallen
  skel_draugr(T) { for (const [c, v, l, q] of [[[0.12, 1.3, 0], [0.62, 1, -0.55], 0.66, [0.6, 0, 1]], [[-0.1, 1.28, 0], [-0.75, 0.9, -0.6], 0.72, [1, 0.5, 0]], [[0, 1.15, 0], [0.12, 0.55, -1], 0.62, [1, 0, 0]], [[0.05, 0.98, 0], [0.5, -0.1, -1], 0.55, [0.2, 1, 0]], [[-0.1, 1.14, 0], [-0.62, 0.3, 1], 0.42, [0.5, 1, 0]]]) T.schwert(c, v, l, { an: BRUST, quer: q, b: 0.082, nah: v[2] > 0 }); },
  // Frostritter: Schwingen aus Klingen
  skel_frostKnight(T) { for (const [v, l] of [[[0.45, 1, -0.3], 1.45], [[0.85, 0.72, -0.35], 1.35], [[1, 0.3, -0.45], 1.12], [[1, -0.15, -0.5], 0.85]]) T.klinge({ p: [0.1, 1.36, -0.22], an: BRUST }, { paar: true, tief: 0, d: [v, [v[0], v[1] + 0.05, v[2]], [v[0] * 0.7, v[1] + 0.3, v[2]]], quer: [0.35, 0, 1], L: l, r: [0.03, 0.1], fern: 1 }); },
  // Der Gletscherkoloss: gezackte Klingenfächer auf den Schultern, Sensen an den Unterarmen, am Bauch ein Rammsporn
  boss_frost_golemLord(T) {
    for (const [v, l] of [[[0.35, 1, -0.25], 1.6], [[0.85, 0.85, -0.2], 1.55], [[1.1, 0.35, -0.15], 1.3]]) T.klinge(um([0.4, 1.28, -0.12], v), { paar: true, an: BRUST, d: [v, [v[0], v[1] + 0.25, v[2]]], quer: [0, 0, 1], L: l, r: [0.065, 0.2], ringe: 10, rillen: 0.14, tief: 4 });
    T.klinge(um([1.12, 1.4, 0], [0, 0.2, -1]), { paar: true, d: [[0.1, 0.1, -1], [0.8, 0.1, -0.9], [1, 0, 0.3]], L: 1.15, r: [0.055, 0.2], ringe: 9, rillen: 0.12, tief: 1.5 });
    T.klinge(um([0, 0.95, 0], [0, 0, 1]), { an: { kn: { spine: 1 } }, d: [[0, -0.15, 1], [0, 0.5, 1], [0, 1, 0.5]], L: 1.0, r: [0.07, 0.17], ringe: 6, tief: 1.5 });
  },
  // Der Frostjarl: ein Thron aus Klingen ragt hinter ihm auf, eine schwarze Krone am Helm, Klingen an Schulter und Unterarm
  boss_frost_finalBoss(T, k) {
    for (let i = -4; i <= 4; i++) { const u = Math.abs(i), l = [2.05, 1.76, 1.52, 1.2, 0.85][u]; T.klinge({ p: [i * 0.17, 1.25 - u * 0.05, -0.44 - (u % 2) * 0.07], an: BRUST }, { d: [[i * 0.1, 1, -0.16], [i * 0.13, 1, -0.05]], quer: [0, 0, 1], L: l, r: [0.06, 0.155], ringe: 9, rillen: 0.1, tief: 0, voll: 2.6 }); }
    for (const [x, l] of [[0, 0.72], [0.14, 0.5], [-0.14, 0.5]]) T.klinge(um(k, [x * 3, 1, 0.55]), { an: KOPFAN, d: [[x * 2, 1, 0.45], [x, 1, -0.2]], quer: [1, 0, 0], L: l, r: [0.035, 0.085], tief: 1.5 });
    for (const [x, v, l] of [[0.95, [0, 0.45, -1], 0.5], [1.15, [0.1, 0.4, -1], 0.62], [0.78, [-0.2, 0.5, -1], 0.42]]) T.klinge(um([x, 1.4, 0], v), { an: { kn: { lowerarml: 1 } }, d: [v, [-0.7, 0.4, -1]], L: l, r: [0.035, 0.1], ringe: 3, tief: 1.5 });
    for (const [v, l] of [[[0.8, 1, 0.1], 0.85], [[1, 0.55, 0.15], 0.72]]) T.klinge(um([0.5, 1.38, 0], v), { an: BRUST, d: [v, [v[0] * 0.6, 1, 0]], quer: [0, 0, 1], L: l, r: [0.05, 0.13], ringe: 5, tief: 4 });
  },
};

// ================================ Auf jeder Karte ================================
const ALLE = {
  // Mimik: Spinnenbeine aus Knochen und zwei Hörner. Gelenkart 11: Schläft die Truhe, stecken sie in ihr und verraten nichts
  mimic(T) {
    [0.3, 0.02, -0.26].forEach((z, i) => T.beide((s, m) => T.horn({ p: m([0.5, 0.3, z]), an: { g: [0.42 * s, 0.34, z, 11.3 + i * 0.22 + (s < 0 ? 0.1 : 0)], w: 1 } }, { tief: 0, d: [[1, 0.9], [1, 0.5], [0.35, -1], [0.1, -1], [-0.1, -1]].map(([x, y]) => m([x, y, (i - 1) * -0.55])), L: 1.12, ringe: 6, n: 4, profil: (t) => (t < 0.35 ? 0.8 + t * 0.6 : t < 0.5 ? 1.25 : 1.1 - t) * (t > 0.99 ? 0 : 1), r: 0.068, fern: 2, farben: RUSSBEIN })));
    T.beide((s, m) => T.horn({ p: m([0.5, 0.5, 0.28]), an: { g: [0.4 * s, 0.46, 0.2, 11.3], w: 0 } }, { tief: 0, d: [[1, 0.15, 0.1], [0.8, 0.4, 0.8], [0, 1, 0.8], [-0.4, 1, 0]].map(m), L: 0.95, r: 0.085, ringe: 7, fern: 2, farben: KOHLE }));
  },
  // Schatzgoblin: Widderhörner unter der Krone, der Sack gespickt mit Eisen, ein Schädel als Anhänger
  skel_treasure(T, k) {
    T.horn(um(k, [0.75, 0.75, -0.25]), { paar: true, an: KOPFAN, d: [[0.35, 1, -0.3]], achse: [0.8, 0.1, 0.6], kringel: -6.2, steig: [0.3, -0.06, 0.2], L: 1.35, r: 0.085, ringe: 10, rillen: 0.13, voll: 1.7, fern: 4, farben: HORN });
    const c = [0, 1.0, -0.42]; for (const [v, l] of [[[0.25, 1, -0.5], 0.42], [[-0.3, 1, -0.3], 0.36], [[0.9, 0.5, -0.4], 0.38], [[-0.9, 0.45, -0.4], 0.38], [[0.35, 0.3, -1], 0.42], [[-0.4, 0.4, -1], 0.4]]) T.dorn(um(c, v), { nur: [26], an: BRUST, d: [v], L: l, r: 0.055 });
  },
};

export const DAEMON = {
  hills: satz(TIERE.hills, HORDE.hills, BOSSE.hills, HUEGEL),
  autumn: satz(TIERE.autumn, HORDE.autumn, BOSSE.autumn, HERBST),
  moor: satz(TIERE.moor, HORDE.moor, BOSSE.moor, MOOR),
  frost: satz(TIERE.frost, HORDE.frost, BOSSE.frost, FROST),
  alle: satz(TIERE.alle, HORDE.alle, {}, ALLE),
};
