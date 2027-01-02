// Arschhero – die fünf Helden (Baukasten: mensch.mjs, Körperbau: koerper.mjs). Dunkle Comic-Fantasy: erwachsene Körper,
// ernste Gesichter, gebrauchte Ausrüstung. Der Gegner-Teil steht in horde.mjs.
import { K, Figur, TAU, stufe, lin, treffer } from './knete.mjs';
import {
  kante, linie, saum, strecke, alle, zopf, masse, mische, mitte, auge, wie, unten, beide, flecken, leib, halsstueck, arme, hand, beine, stiefel, schulterplatten, armschienen, beinschienen, guertel, bahn, umhang,
  fell, fellkragen, federn, fetzen, maske, trichter, kopf, haarkappe, straehnen, aufnaeher, totenkopf, GOLD, STAHL, DUNKELSTAHL, LEDER, LEDER2,
} from './mensch.mjs';

const held = (id, bau, o) => { const F = new Figur('hero_' + id, { haut: true, gitter: 0.0165, bau, ...o }); F.B = masse(bau); return F; };
// Alles am Kopf ist für das Gelenk bei Höhe 1,6 entworfen; s macht ihn kleiner oder größer
const amKopf = (F, s, fn) => F.in([0, F.B.ny - 1.6 * s, 0], s, fn);
const sparren = (b, h, d) => [[-b, 0], [0, h], [b, 0], [b, -d], [0, h - d], [-b, -d]];

export const HELDEN = {
  // Bruno: Ritter in zerschrammtem Stahl. Der Helm ist geschlossen: im dunklen Sehschlitz glühen nur die Augen, unten hängt der
  // geflochtene Bart heraus. Unter einem Hut aus dem Laden sieht man sein Gesicht.
  knight() {
    const F = held('knight', 'mensch', { iris: 0x3f9cff }), B = F.B, { re, li } = B, stahl = 0x8c96a6, tief = 0x3b4252, gold = 0xb58a40, blau = 0x34569f, nacht = 0x1a2650, haut = 0xd09a76, bart = 0x4a2d1c;
    const alt = beide(wie(0xa9b4c4, 0.3, 1, 0.5), flecken(0x4b4038, 0.55, 0.5, 1.3)); // oben heller, Rost und Schrammen
    amKopf(F, 0.87, () => {
      kopf(F, { haut, braue: bart, zorn: 0.022, brauer: 0.015, nase: 1.1, teil: 'NurHut', sorte: auge(0, 2, 5), mund: { y: 1.735 }, narbe: [[[0.095, 1.905], [0.1, 1.8]]] });
      haarkappe(F, bart, 0x7a4e30);
      const BO = F.stueck({ art: 'haar', k: 0.03, farbe: bart, knochen: B.bart, teil: 'NurHut', wichtig: 1, ao: 0.6, malen: wie(0x8a5a36, 0.1, 0.9, 0.5) });
      BO.dazu(K.ei([0, 1.685, 0.1], [0.095, 0.06, 0.09])).paar(K.kap([0.115, 1.78, 0.03], [0.07, 1.68, 0.12], 0.04, 0.05)).paar(K.kette([[0.004, 1.768, 0.222], [0.035, 1.76, 0.214], [0.07, 1.725, 0.18], [0.078, 1.69, 0.16]], [0.012, 0.017, 0.014, 0.004]), { k: 0.012 });
      // Bart unter dem Helm: zwei Zöpfe mit Ringen und eine Spitze in der Mitte
      const BA = F.stueck({ art: 'haar', k: 0.022, farbe: bart, knochen: B.bart, wichtig: 1.1, ao: 0.6, malen: wie(0x8a5a36, 0.1, 0.9, 0.55) });
      BA.dazu(K.kap([-0.05, 1.655, 0.12], [0.05, 1.655, 0.12], 0.05)); straehnen(BA, [[0, 1.5, 0.034, 0.05], [0.028, 1.53, 0.026, 0.05]], 1.66, 0.15, { k: 0.018 });
      for (const i of [0, 1, 2, 3, 4]) BA.paar(K.ei([0.066 + i * 0.003, 1.625 - i * 0.04, 0.165 + 0.012 * Math.sin(i)], [0.029 - i * 0.002, 0.028, 0.027 - i * 0.002]), { k: 0.008 }); BA.paar(K.kap([0.079, 1.43, 0.165], [0.082, 1.37, 0.16], 0.02, 0.004), { k: 0.008 });
      F.stueck({ art: 'gold', k: 0.01, farbe: gold, knochen: B.bart, wichtig: 0.9 }).paar(K.ring([0.078, 1.447, 0.165], 0.02, 0.009, { h: 1.4 }));
      // Helm: Glocke mit Grat und Nackenschutz, T-förmiger Schlitz, Goldkante, Kamm mit dunkelblauem Rosshaar
      const he = { knochen: 'head', teil: 'Helm', ohneSchatten: true }, schlitz = (d) => ({ d: (x, y, z) => Math.min(K.kasten([0, 1.868 + d * 0.1, 0.3], [0.15 + d, 0.03 + d, 0.125], 0.02, { bieg: [-0.9, 0] }).d(x, y, z), K.kasten([0, 1.7, 0.31], [0.026 + d, 0.17, 0.13], 0.012).d(x, y, z)) });
      const s0 = schlitz(0), glocke = (S, d) => S.dazu(K.dreh([0, 0, -0.012], [[0, 2.15 + d], [0.08, 2.135 + d], [0.155, 2.08 + d], [0.2 + d, 1.985], [0.212 + d, 1.88], [0.202 + d, 1.74], [0.186 + d, 1.66], [0.17 + d, 1.655], [0, 1.655]], 0.01, { s: [0.96, 1.14] })).dazu(K.kap([0, 2.0, 0.215], [0, 1.68, 0.235], 0.02 + d, 0.012 + d), { k: 0.09 }).dazu(K.kap([-0.1, 1.67, -0.2], [0.1, 1.67, -0.2], 0.04 + d), { k: 0.06 }).weg(K.kasten([0, 1.55, 0.2], [1, 0.1, 0.34], 0.01), 0.02);
      const H = glocke(F.stueck({ art: 'stahl', k: 0.02, farbe: stahl, malen: beide(alt, kante(gold, 0.019, s0.d, 'gold'), kante(0x040407, 0.002, s0.d, 'stoff')), fein: 0.0125, wichtig: 1.3, ...he }), 0).weg(s0, 0.008);
      for (const [a, b] of [[[0.09, 1.79], [0.13, 1.7]], [[0.075, 1.8], [0.1, 1.69]], [[0.105, 1.775], [0.155, 1.715]]]) H.wegPaar(K.kap([a[0], a[1], 0.26], [b[0], b[1], 0.24], 0.012, 0.009), 0.006, 0x12141c); // Atemlöcher
      F.augenPaar([0.075, 1.868, 0.19], [0.05, 0.034, 0.03], { blick: [0.3, 0, 1], lid: 0x05060a, sorte: auge(2, 3, 6), kipp: 0.12, teil: 'Helm' });
      F.stueck({ art: 'stahl', k: 0.02, farbe: 0x96a2b4, malen: alt, wichtig: 1, ...he }).dazu(K.kette([[0, 1.93, 0.245], [0, 2.07, 0.195], [0, 2.165, 0.02], [0, 2.1, -0.17], [0, 1.95, -0.25]], [0.014, 0.02, 0.026, 0.024, 0.016]));
      const RH = F.stueck({ art: 'haar', k: 0.03, farbe: nacht, knochen: 'head', teil: 'HelmBusch', wichtig: 1.1, malen: wie(0x4a68b8, 0.1, 0.95, 0.6) });
      RH.dazu(K.kette([[0, 2.15, 0.12], [0, 2.25, 0.03], [0, 2.27, -0.14], [0, 2.17, -0.3], [0, 1.96, -0.38], [0, 1.72, -0.4], [0, 1.56, -0.38]], [0.02, 0.042, 0.054, 0.058, 0.05, 0.036, 0.008]));
      for (const [x, a, u] of [[0.035, 0.0, 1.46], [-0.035, 0.02, 1.5], [0.012, -0.03, 1.4]]) RH.dazu(K.kette([[x, 2.2, -0.24], [x * 1.5, 1.98, -0.4 + a], [x * 1.8, 1.72, -0.43 + a], [x * 1.2, u, -0.4 + a]], [0.03, 0.036, 0.028, 0.004]), { k: 0.02 });
    });
    halsstueck(F, { farbe: tief, art: 'eisen', r: 0.09 });
    // Körper: Kettenhemd, Brustpanzer mit Grat, Bauchreifen, zerrissener Waffenrock
    leib(F, { art: 'eisen', farbe: tief, dick: 1.02, malen: ([x, y, z], n, c) => mische(c, lin(0x2a2f3c), 0.6 * stufe(0.2, -0.3, Math.sin(y * 170) * Math.sin(Math.atan2(x, z) * 34))) });
    const P = F.stueck({ art: 'stahl', k: 0.05, farbe: stahl, knochen: B.rumpf, malen: beide(alt, kante(gold, 0.024, (x, y) => y - 1.1, 'gold')), wichtig: 1.2 }); P.dazu(K.ei([0, 1.285, 0.0], [0.272, 0.215, 0.188])).paar(K.ei([0.1, 1.33, 0.1], [0.125, 0.105, 0.085])).dazu(K.kap([0, 1.42, 0.15], [0, 1.05, 0.172], 0.02, 0.02), { k: 0.07 }).weg(K.kasten([0, 0.86, 0], [1, 0.24, 1], 0.02), 0.015).weg(K.kap([0, 1.47, 0.03], [0, 1.7, 0.05], 0.135), 0.02);
    for (const [a, b] of [[0.05, 0.09], [0.1, 0.165], [0.145, 0.225]]) { const p = treffer(P, [a, 1.13, 2], [0, 0, -1], 0.002).p, q = treffer(P, [b, 1.33, 2], [0, 0, -1], 0.004).p, m = treffer(P, [mitte(a, b, 0.4), 1.23, 2], [0, 0, -1], 0.001).p; P.paar(K.kette([p, m, q], [0.011, 0.014, 0.004]), { k: 0.014 }); } // getriebene Rippen
    for (const [y, rx, rz] of [[1.075, 0.225, 0.158], [1.03, 0.218, 0.156], [0.985, 0.222, 0.162]]) F.stueck({ art: 'stahl', k: 0.01, farbe: 0x6d7789, knochen: B.rumpf, malen: alt, wichtig: 0.8 }).dazu(K.dreh([0, y, 0], [[rx * 0.6, -0.03], [rx + 0.01, -0.03], [rx - 0.012, 0.03], [rx * 0.6, 0.03]], 0.006, { s: [1, rz / rx] }));
    guertel(F, { y: 0.945, rx: 0.222, rz: 0.165, farbe: LEDER2, schnalle: gold });
    const rot = { farbe: blau, malen: beide(unten(nacht, 0.95, 0.6, 0.75), unten(0x11172e, 0.62, 0.48, 0.8)) }, vorn = bahn(F, 1, { ...rot, b: 0.115, b2: 0.15, bis: 0.44, z: 0.175, tief: 0.09, zacken: 4, seed: 4 }); bahn(F, -1, { ...rot, b: 0.13, b2: 0.17, bis: 0.44, z: 0.165, tief: 0.09, zacken: 5, seed: 8 });
    for (const y of [0.8, 0.7]) F.stueck({ art: 'gold', k: 0.006, farbe: gold, knochen: B.rock, wichtig: 1, grat: 0 }).dazu(K.platte([0, y, 0.183 + (0.9 - y) * 0.1], sparren(0.085, 0.055, 0.03), 0.05, 0.006, { woelb: [-0.9, 0], rot: [-0.06, 0, 0] })); void vorn;
    // Hüftplatten
    F.stueck({ art: 'stahl', k: 0.02, farbe: stahl, knochen: B.rock, malen: alt, wichtig: 1 }).paar(K.platte([0.205, 0.81, 0.0], [[-0.1, 0.12], [0.1, 0.12], [0.11, -0.05], [0, -0.14], [-0.11, -0.05]], 0.03, 0.012, { rot: [0, Math.PI / 2, 0], woelb: [-1.6, -0.6] }));
    schulterplatten(F, { farbe: stahl, rand: gold, malen: alt, r: 0.178, lagen: 3, dorn: 0.1, dornFarbe: 0xb8c2d2 });
    arme(F, { art: 'eisen', farbe: tief, von: 0.2, bis: 1.4 }); armschienen(F, { art: 'stahl', farbe: stahl, malen: alt, r: 0.098, r2: 0.072, rand: gold }); hand(F, { art: 'panzer', farbe: 0x5a6476, r: 1.12 });
    beine(F, { art: 'stoff', farbe: 0x2a2f42, bis: 1.6 }); F.stueck({ art: 'stahl', k: 0.03, farbe: stahl, knochen: B.bein, malen: alt }).paar(K.kap([B.px * 1.04, B.beiny(0.4), 0.022], [B.px * 1.02, B.beiny(0.8), 0.022], 0.128, 0.104)).nur(K.kasten([0, B.beiny(0.6), 0.5], [1, 0.14, 0.49], 0.02), 0.012);
    beinschienen(F, { farbe: stahl, malen: alt, rand: gold, dorn: 0.03 }); stiefel(F, { art: 'stahl', farbe: 0x6d7789, malen: alt, hoch: 1.7, spitz: true, r: 1.05 });
    umhang(F, { farbe: blau, innen: nacht, saum: 0x0e1428, zeichen: [sparren(0.17, 0.12, 0.06), 0.95, gold, 'gold'], seed: 6 }); fellkragen(F, { farbe: 0x77767c, malen: wie(0xc4c4c8, 0.1, 0.9, 0.7), l: 0.12 });
    // Schild: Stahl mit Kampfspuren, Sparren, Dorn in der Mitte
    const um = (f) => { const P = [[0, 0.44], [0.2, 0.42], [0.35, 0.37], [0.37, 0.16], [0.33, -0.08], [0.24, -0.3], [0.1, -0.5], [0, -0.6]].map(([x, y]) => [x * f, y * f]); return P.concat(P.slice(1, -1).reverse().map(([x, y]) => [-x, y])); };
    const sl = [B.H[0], B.H[1] + 0.13, 0.0], so = { rot: [Math.PI / 2, 0, 0], woelb: [0.5, 0.2] }, v = { knochen: 'handslotl', teil: 'Schild' };
    F.stueck({ art: 'stahl', k: 0.015, farbe: 0x8b97a9, malen: alt, ...v }).dazu(K.platte(sl, um(1), 0.055, 0.02, so)); const SF = F.stueck({ art: 'stahl', k: 0.015, farbe: blau, malen: beide(([x, y, z], n, c) => mische(c, lin(nacht), 0.7 * stufe(0.1, -0.5, z)), flecken(0x8b97a9, 0.75, 0.6, 1.6)), ...v }).dazu(K.platte([sl[0], sl[1] + 0.02, sl[2]], um(0.88), 0.055, 0.018, so));
    for (const [x0, z0, x1, z1] of [[-0.2, 0.2, 0.02, -0.12], [0.08, 0.28, 0.24, 0.02], [-0.16, -0.12, -0.04, -0.3]]) SF.weg(K.kap([sl[0] + x0, sl[1] + 0.075, z0], [sl[0] + x1, sl[1] + 0.075, z1], 0.012, 0.004), 0.008, 0xa8b3c4);
    for (const z of [0.12, -0.02]) F.stueck({ art: 'gold', k: 0.006, farbe: gold, wichtig: 1, grat: 0, ...v }).dazu(K.platte([sl[0], sl[1] + 0.045, z], sparren(0.24, 0.14, 0.065), 0.05, 0.008, so)); F.stueck({ art: 'stahl', k: 0.03, farbe: 0xb8c2d2, wichtig: 1, ...v }).dazu(K.ei([sl[0], sl[1] + 0.05, 0.12], [0.085, 0.045, 0.085])).dazu(K.kap([sl[0], sl[1] + 0.07, 0.12], [sl[0], sl[1] + 0.2, 0.12], 0.034, 0.003), { k: 0.03 });
    F.stueck({ art: 'leder', k: 0.01, farbe: LEDER2, wichtig: 0.5, ...v }).dazu(K.kap(li(0, 0, -0.14), li(0, 0, 0.14), 0.024)).dazu(K.kap(li(0, 0, 0.14), li(0, 0.1, 0.15), 0.024)).dazu(K.kap(li(0, 0, -0.14), li(0, 0.1, -0.15), 0.024));
    return F;
  },

  // Lyra: Jägerin mit tiefer Kapuze, Tuch vor dem Mund und Kriegsbemalung; roter Zopf, Rabenfedern, dunkles Leder
  archer() {
    const F = held('archer', 'frau', { iris: 0x58d06a }), B = F.B, gruen = 0x35573a, dunkel = 0x15241b, leder = 0x54392a, tief = 0x2a201c, kupfer = 0xa86a3a, haar = 0xa83c1c, haut = 0xdba583;
    const gebraucht = beide(wie(0x8a6448, 0.35, 1, 0.45), flecken(0x241812, 0.5, 0.5, 1.5));
    amKopf(F, 0.87, () => {
      const G = kopf(F, { haut, kiefer: 0.78, wangen: 0.7, nase: 0.85, ohr: 'spitz', braue: 0x5e2412, brauer: 0.011, zorn: 0.02, schatten: 0x6a3a30, sorte: auge(0, 2, 5), kipp: 0.2, auge: [0.044, 0.029, 0.027], mund: null,
        malen: kante(0x1d1618, 0, (x, y, z) => Math.max(Math.abs(y - 1.872 - 0.16 * Math.abs(x) + 0.008) - 0.026 - 0.006 * Math.sin(Math.abs(x) * 120), Math.abs(x) - 0.165, 0.05 - z)) }); void G;
      maske(F, { farbe: 0x243229, malen: beide(wie(0x4c6650, 0.1, 0.9, 0.5), ([x, y], n, c) => mische(c, lin(dunkel), 0.6 * stufe(0.3, 0.9, Math.sin(y * 130 + x * x * 60)))) });
      haarkappe(F, haar, 0xd8683a); const HA = F.stueck({ art: 'haar', k: 0.03, farbe: haar, knochen: B.hals, teil: 'NurHut', malen: wie(0xd8683a, 0.1, 0.9, 0.5) }); HA.dazu(K.kette([[0, 1.98, -0.2], [0, 1.8, -0.24], [0.02, 1.6, -0.2], [0.06, 1.5, -0.12]], [0.13, 0.12, 0.08, 0.05]));
      // Strähnen im Gesicht
      const ST = F.stueck({ art: 'haar', k: 0.015, farbe: haar, knochen: 'head', wichtig: 1, malen: wie(0xe07a48, 0.1, 0.9, 0.55) });
      ST.dazu(K.kette([[0.02, 2.09, 0.15], [0.075, 2.03, 0.205], [0.135, 1.94, 0.19], [0.168, 1.8, 0.14], [0.16, 1.69, 0.13]], [0.03, 0.034, 0.028, 0.02, 0.004])).dazu(K.kette([[0.01, 2.09, 0.15], [-0.06, 2.04, 0.2], [-0.125, 1.97, 0.19], [-0.168, 1.84, 0.14]], [0.03, 0.032, 0.026, 0.005])).dazu(K.kette([[0.02, 2.08, 0.17], [0.03, 2.0, 0.215], [0.02, 1.93, 0.222]], [0.022, 0.018, 0.004]));
      // Kapuze: spitz nach vorn gezogen, innen schwarz, hinten ein kurzer Zipfel
      const ko = { knochen: 'head', teil: 'Helm', ohneSchatten: true }, loch = K.ei([0, 1.8, 0.3], [0.165, 0.265, 0.26]), KA = F.stueck({ art: 'stoff', k: 0.07, fein: 0.0115, farbe: gruen, wichtig: 1.2, malen: beide(wie(0x5c8560, 0.3, 1, 0.4), kante(0x1b2b20, 0.02, loch.d), kante(0x0a0d0b, 0.0, loch.d)), ...ko });
      KA.dazu(K.ei([0, 1.9, -0.025], [0.235, 0.265, 0.265])).dazu(K.kap([-0.12, 1.66, -0.02], [0.12, 1.66, -0.02], 0.12)).dazu(K.kette([[0, 2.1, 0.06], [0, 2.13, 0.17], [0, 2.1, 0.265]], [0.1, 0.07, 0.022])).dazu(K.kette([[0, 2.05, -0.14], [0, 2.08, -0.29], [0, 1.99, -0.41]], [0.14, 0.09, 0.02])).weg(loch, 0.02).weg(K.ei([0, 1.87, 0.02], [0.205, 0.235, 0.24]), 0.012).weg(K.kasten([0, 1.49, 0], [1, 0.1, 1], 0.01), 0.02);
      // Zopf über der Schulter
      const ZP = [[0.13, 1.64, 0.15], [0.165, 1.56, 0.2], [0.175, 1.47, 0.235], [0.175, 1.38, 0.255], [0.17, 1.29, 0.26], [0.16, 1.2, 0.255]], Z = F.stueck({ art: 'haar', k: 0.012, farbe: haar, knochen: 'head', teil: 'Zopf', wichtig: 1, malen: wie(0xe07a48, 0.1, 0.85, 0.6) });
      zopf(Z, [...Array(9)].map((_, i) => { const t = i / 8, k = Math.min(4, Math.floor(t * 5)); return mische(ZP[k], ZP[k + 1], t * 5 - k); }), 0.052, 0.04); Z.dazu(K.kette([[0.156, 1.14, 0.25], [0.15, 1.05, 0.245], [0.155, 0.97, 0.235]], [0.026, 0.032, 0.004]));
      F.stueck({ art: 'gold', k: 0.01, farbe: kupfer, knochen: 'head', teil: 'Zopf', wichtig: 0.8 }).dazu(K.ring([0.157, 1.15, 0.252], 0.024, 0.012, { h: 1.5 }));
    });
    halsstueck(F, { farbe: 0x243229, art: 'stoff', r: 0.074 });
    // Leib: dunkles Tuch, Lederpanzer mit Schnürung, Gurte
    leib(F, { art: 'stoff', farbe: 0x26382b, breit: [0.205, 0.142, 0.172], dick: 0.98 });
    const PZ = F.stueck({ art: 'leder', k: 0.05, farbe: leder, knochen: B.rumpf, wichtig: 1.2, malen: beide(gebraucht, kante(tief, 0.018, (x, y) => y - 0.985), kante(tief, 0.02, (x, y, z) => Math.max(Math.abs(x), -z))) });
    PZ.dazu(K.ei([0, 1.27, -0.005], [0.212, 0.2, 0.152])).paar(K.ei([0.082, 1.285, 0.085], [0.088, 0.082, 0.082])).dazu(K.ei([0, 1.05, 0], [0.158, 0.17, 0.122])).weg(K.kasten([0, 0.76, 0], [1, 0.22, 1], 0.01), 0.012).weg(K.kap([0, 1.5, 0.05], [0, 1.7, 0.08], 0.14), 0.02);
    const SN = F.stueck({ art: 'leder', k: 0.004, farbe: 0xb08a5c, knochen: B.rumpf, wichtig: 1, grat: 0 }); for (const y of [1.04, 1.1, 1.16]) { const a = treffer(PZ, [-0.028, y - 0.016, 2], [0, 0, -1], -0.002).p, b = treffer(PZ, [0.028, y + 0.016, 2], [0, 0, -1], -0.002).p; SN.dazu(K.kap(a, b, 0.0075)).dazu(K.kap([-a[0], a[1], a[2]], [-b[0], b[1], b[2]], 0.0075)); }
    F.stueck({ art: 'leder', k: 0.015, farbe: tief, knochen: B.rumpf, wichtig: 0.9 }).dazu(K.ring([0, 1.25, 0.012], 0.226, 0.026, { rot: [0, 0, -0.78], s: [1.06, 0.8], h: 1.3 })); F.stueck({ art: 'gold', k: 0.01, farbe: kupfer, knochen: B.rumpf, wichtig: 0.9 }).dazu(K.kasten([0.03, 1.275, 0.205], [0.034, 0.03, 0.014], 0.01, { rot: [0, 0, -0.78] }));
    guertel(F, { y: 0.965, rx: 0.17, rz: 0.13, farbe: tief, schnalle: kupfer }); F.stueck({ art: 'leder', k: 0.02, farbe: 0x3a2a20, knochen: B.rumpf, wichtig: 0.8 }).dazu(K.ring([0, 0.92, 0], 0.192, 0.022, { rot: [0, 0, 0.16], s: [1, 0.8] })).dazu(K.kasten([-0.18, 0.86, 0.05], [0.04, 0.05, 0.045], 0.018)).dazu(K.kasten([-0.135, 0.865, 0.13], [0.035, 0.042, 0.032], 0.015, { rot: [0, -0.7, 0] }));
    const rk = { farbe: gruen, malen: beide(unten(dunkel, 0.92, 0.55, 0.85), wie(0x5c8560, 0.4, 1, 0.3)) }; bahn(F, 1, { ...rk, y: 0.95, b: 0.08, b2: 0.12, bis: 0.5, z: 0.15, tief: 0.12, zacken: 3, seed: 7 }); bahn(F, -1, { ...rk, y: 0.95, b: 0.12, b2: 0.17, bis: 0.44, z: 0.15, tief: 0.12, zacken: 4, seed: 12 });
    F.stueck({ art: 'leder', k: 0.02, farbe: leder, knochen: B.rock, malen: gebraucht, wichtig: 1 }).paar(K.platte([0.182, 0.81, 0.0], [[-0.085, 0.13], [0.085, 0.13], [0.095, -0.03], [0.0, -0.16], [-0.095, -0.03]], 0.024, 0.01, { rot: [0, Math.PI / 2, 0], woelb: [-1.8, -0.5] }));
    // Dolch am Oberschenkel
    F.stueck({ art: 'leder', k: 0.012, farbe: tief, knochen: B.bein, wichtig: 0.8 }).dazu(K.ring([-0.14, 0.7, 0.01], 0.108, 0.017, { h: 1.5 })).dazu(K.blatt([-0.255, 0.8, 0.02], [0.3, 0.038, 0.02], { dir: [0.05, -1, 0], form: [0.9, 1, 0.95, 0.8, 0.3] })); F.stueck({ art: 'griff', k: 0.01, farbe: 0x1f1a1c, knochen: B.bein, wichtig: 0.7 }).dazu(K.kap([-0.257, 0.81, 0.02], [-0.262, 0.9, 0.018], 0.017)).dazu(K.kap([-0.257, 0.812, -0.022], [-0.257, 0.812, 0.062], 0.013));
    // Arme: Tuch, Binden, lange Lederstulpen; links ein Schulterstück mit Federn
    arme(F, { art: 'stoff', farbe: 0x26382b, dick: 0.8, bis: 1.3 }); armschienen(F, { farbe: leder, malen: gebraucht, r: 0.074, r2: 0.053, von: 1.05, bis: 1.94, rand: tief }); hand(F, { art: 'leder', farbe: tief, r: 0.86 });
    const sr = (i) => K.ei([B.sx + 0.005 + i * 0.05, B.sy + 0.008 - i * 0.012, 0], [0.118 - i * 0.01, 0.115 - i * 0.01, 0.125 - i * 0.01]);
    for (let i = 0; i < 3; i++) F.stueck({ art: 'leder', k: 0.015, farbe: leder, knochen: B.schulter, malen: beide(gebraucht, kante(kupfer, 0.012, (x) => B.sx + 0.055 + i * 0.056 - x, 'gold')), wichtig: 1 }).dazu(sr(i)).weg(K.kasten([B.sx + 0.055 + i * 0.056 + 0.5, B.sy, 0], [0.5, 1, 1], 0.006, { rot: [0, 0, -0.35] }), 0.01).weg(K.kasten([0, B.sy - 0.64, 0], [1, 0.6, 1], 0.01), 0.01);
    const FE = []; for (let i = 0; i < 8; i++) { const a = -1.3 + i * 0.37; FE.push([[B.sx + 0.01, B.sy + 0.075, Math.sin(a) * 0.09], [0.8, 0.5 - Math.abs(a) * 0.32, Math.sin(a) * 0.85], 0.2 + 0.035 * (i % 2), 0.034]); } federn(F, FE, { farbe: 0x20262e, knochen: B.schulter, malen: wie(0x5a7480, 0.1, 0.9, 0.6) });
    // Rabenfedern um den Kragen, zwei Lagen
    const RF = []; for (const [n, r, l, h, d] of [[15, 0.2, 0.2, 0.045, -0.75], [13, 0.155, 0.16, 0.085, -0.45]]) for (let i = 0; i < n; i++) { const a = (i / n) * TAU + (n & 1) * 0.1, vorn = stufe(0.5, 1, Math.cos(a)); RF.push([[Math.sin(a) * r * 1.12, B.sy + h - 0.01 * (i % 2), Math.cos(a) * r * 0.66 - 0.015], [Math.sin(a), d - 0.12 * (i % 2) - 0.5 * vorn, Math.cos(a) * 0.95], (l + 0.025 * (i % 3)) * (1 - 0.25 * vorn), 0.042]); } federn(F, RF, { farbe: 0x1c222b, knochen: B.kragen, malen: wie(0x56707e, 0.1, 0.9, 0.6) });
    F.stueck({ art: 'stoff', k: 0.03, farbe: gruen, knochen: B.kragen, malen: wie(0x5c8560, 0.3, 1, 0.4) }).dazu(K.ring([0, B.sy + 0.06, -0.012], 0.115, 0.045, { s: [1, 0.86] })).dazu(K.ring([0, B.sy + 0.02, -0.012], 0.145, 0.045, { s: [1.1, 0.8] }));
    beine(F, { art: 'leder', farbe: 0x2b2624, dick: 0.9, bis: 1.4, malen: wie(0x55483f, 0.3, 1, 0.35) }); stiefel(F, { farbe: 0x3d2b21, malen: gebraucht, hoch: 1.08, schaft: 0.088, r: 0.94, spitz: true, sohle: 0x15110f });
    F.stueck({ art: 'leder', k: 0.015, farbe: leder, knochen: B.bein, malen: gebraucht, wichtig: 0.9 }).paar(K.dreh([B.px, B.beiny(1.05), 0.008], [[0.05, -0.06], [0.086, -0.05], [0.108, 0.035], [0.05, 0.035]], 0.01)).paar(K.ei([B.px, B.ky + 0.03, 0.075], [0.052, 0.062, 0.04]), { k: 0.02 });
    umhang(F, { farbe: 0x34583b, innen: 0x15241b, saum: 0x0f1712, breit: [0.2, 0.34], unten: 0.26, falten: 0.02, tief: 0.17, zacken: 6, seed: 9, loch: [[0.2, 0.55, 0.022], [-0.13, 0.42, 0.018]] });
    // Köcher quer über dem Rücken, schwarze Pfeile
    const ka = [0.17, 0.98, -0.27], kb = [-0.2, 1.47, -0.265], kr = kb.map((v, i) => v - ka[i]), kl = Math.hypot(...kr), an = (t, x, z) => { const d = kr.map((v) => v / kl); return [ka[0] + d[0] * t + d[1] * x, ka[1] + d[1] * t - d[0] * x, ka[2] + d[2] * t + z]; };
    F.stueck({ art: 'leder', k: 0.02, farbe: leder, knochen: 'chest', malen: beide(gebraucht, kante(kupfer, 0, (x, y, z) => { const t = ((x - ka[0]) * kr[0] + (y - ka[1]) * kr[1] + (z - ka[2]) * kr[2]) / kl; return Math.min(kl - t - 0.03, Math.abs(t - 0.13) - 0.018); }, 'gold')) }).dazu(K.dreh(ka, [[0, -0.02], [0.056, 0], [0.076, kl], [0, kl]], 0.012, { dir: kr }));
    [[0.034, 0.02, 0.16, 0xa8382c], [-0.034, 0.028, 0.2, 0x23262c], [-0.01, -0.036, 0.13, 0xc9bfa8], [0.012, 0.0, 0.18, 0x23262c]].forEach(([x, z, h, f]) => { const p = an(kl + h, x, z), q = an(kl - 0.05, x * 0.6, z * 0.6), r = an(kl + h * 0.42, x, z); F.stueck({ art: 'griff', k: 0.01, farbe: 0x3a2c22, knochen: 'chest', wichtig: 0.6 }).dazu(K.kap(q, p, 0.0085)); F.stueck({ art: 'blatt', k: 0.006, farbe: f, knochen: 'chest', wichtig: 0.7 }).dazu(K.blatt(r, [h * 0.62, 0.028, 0.007], { dir: kr, form: [0.4, 1, 1, 0.9, 0.5] })).dazu(K.blatt(r, [h * 0.62, 0.007, 0.028], { dir: kr, form: [0.4, 1, 1, 0.9, 0.5] })); });
    return F;
  },

  // Zappo: ausgezehrter Hexer. Unter der zerrissenen Krempe glühen violette Augen; langer grauer Bart, Knochen am Hut, Klauenstab
  mage() {
    const F = held('mage', 'mensch', { iris: 0xa94dff }), B = F.B, lila = 0x46307a, dunkel = 0x1c1238, gold = 0xa8803c, haut = 0xb39a8c, grau = 0x9c97a6, weiss = 0xd8d4de;
    const falten = ([x, y, z], n, c) => mische(c, lin(dunkel), 0.45 * stufe(0.1, -0.7, Math.sin(Math.atan2(x, z) * 11 + Math.sin(y * 5) * 0.8)) * stufe(1.0, 0.7, y)), stoff = beide(wie(0x6f52ad, 0.25, 1, 0.4), falten, unten(dunkel, 0.62, 0.12, 0.75));
    amKopf(F, 0.89, () => {
      kopf(F, { haut, kiefer: 0.85, wangen: 1.4, nase: 1.35, ohr: null, braue: weiss, brauer: 0.02, zorn: 0.026, wulst: 0.004, schatten: 0x3c2432, sorte: auge(2, 2, 5), kipp: 0.14, mund: null });
      haarkappe(F, 0x8d8896, weiss);
      const str = ([x, y, z], n, c) => mische(mische(c, lin(weiss), 0.55 * stufe(0.1, 0.8, n[1]) + 0.25 * stufe(0.2, 0.9, Math.sin(x * 70 + y * 12))), lin(0x5d5866), 0.5 * stufe(1.5, 1.2, y));
      const HA = F.stueck({ art: 'haar', k: 0.03, farbe: grau, knochen: B.hals, wichtig: 1, malen: str }); HA.dazu(K.ei([0, 1.86, -0.05], [0.2, 0.17, 0.2])); for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.42; HA.dazu(K.kette([[Math.sin(a) * 0.17, 1.86, Math.cos(a) * 0.17 - 0.04], [Math.sin(a) * 0.21, 1.72, Math.cos(a) * 0.2 - 0.05], [Math.sin(a) * 0.23, 1.55 - 0.03 * (i % 3), Math.cos(a) * 0.21 - 0.05]], [0.055, 0.045, 0.006])); } HA.weg(K.ei([0, 1.84, 0.2], [0.155, 0.2, 0.2]), 0.02);
      const BA = F.stueck({ art: 'haar', k: 0.03, farbe: grau, knochen: 'head', teil: 'Bart', wichtig: 1.2, ao: 0.6, malen: str });
      BA.dazu(K.ei([0, 1.69, 0.11], [0.09, 0.06, 0.085])).paar(K.kap([0.125, 1.8, 0.05], [0.08, 1.69, 0.12], 0.03, 0.045)); straehnen(BA, [[0, 1.1, 0.046, 0.05], [0.036, 1.2, 0.04, 0.045], [0.075, 1.36, 0.034, 0.03], [0.108, 1.5, 0.026, 0.02]], 1.7, 0.165, { k: 0.018 });
      BA.paar(K.kette([[0.006, 1.768, 0.232], [0.05, 1.755, 0.222], [0.1, 1.7, 0.19], [0.125, 1.6, 0.165], [0.12, 1.5, 0.16]], [0.012, 0.019, 0.018, 0.014, 0.003]), { k: 0.012 });
      F.stueck({ art: 'gold', k: 0.01, farbe: gold, knochen: 'head', teil: 'Bart', wichtig: 0.8 }).dazu(K.ring([0, 1.28, 0.21], 0.04, 0.014, { h: 1.5 }));
      // Hut: ausgefranste Krempe, geknickte Spitze, Lederband mit Schädel, glühende Runen
      const hu = { knochen: 'head', teil: 'Helm', ohneSchatten: true }, hs = beide(wie(0x6f52ad, 0.25, 1, 0.45), ([x, y, z], n, c) => mische(c, lin(dunkel), 0.8 * stufe(2.13, 2.03, y) * stufe(0.6, -0.3, n[1])), flecken(0x130c28, 0.7, 0.5, 1.2));
      const KR = F.stueck({ art: 'stoff', k: 0.03, farbe: lila, malen: hs, wichtig: 1.2, grat: 0.7, ...hu }).dazu(K.dreh([0, 2.015, -0.02], [[0, 0], [0.24, -0.004], [0.41, -0.03], [0.475, -0.02], [0.41, 0.01], [0.24, 0.05], [0, 0.07]], 0.008, { rot: [-0.1, 0, 0.06], bieg: [-0.35, 0.45], s: [1, 1.02] }));
      for (const [a, r, t] of [[0.75, 0.055, 0.47], [1.9, 0.07, 0.49], [2.6, 0.045, 0.46], [3.6, 0.075, 0.49], [4.7, 0.05, 0.46], [5.5, 0.06, 0.48]]) KR.weg(K.ei([Math.sin(a) * t, 2.0, Math.cos(a) * t - 0.02], [r, 0.3, r]), 0.01);
      const SP = F.stueck({ art: 'stoff', k: 0.06, farbe: lila, malen: hs, wichtig: 1.2, ...hu, teil: 'HelmSpitze' }).dazu(K.kette([[0, 2.03, -0.02], [0, 2.2, -0.045], [0.01, 2.36, -0.09], [0.03, 2.5, -0.2], [0.06, 2.52, -0.36], [0.085, 2.41, -0.5]], [0.215, 0.165, 0.12, 0.08, 0.05, 0.008])); for (const [y, z, r] of [[2.17, 0.13, 0.02], [2.33, 0.03, 0.017]]) SP.dazu(K.kap([-0.09, y, z - 0.02], [0.09, y - 0.02, z - 0.01], r), { k: 0.05 }); // Knicke im Stoff
      F.stueck({ art: 'leder', k: 0.01, farbe: 0x2b1d1c, wichtig: 1, ...hu }).dazu(K.ring([0, 2.085, -0.025], 0.205, 0.028, { rot: [-0.1, 0, 0.06], h: 1.3 }));
      totenkopf(F, [0, 2.15, 0.2], 0.07, [0, 0.2, 1], { ...hu }); F.stueck({ art: 'knochen', k: 0.01, farbe: 0xcabb98, wichtig: 0.8, ...hu }).paar(K.kap([0.03, 2.1, 0.215], [0.17, 2.21, 0.12], 0.017, 0.012)).paar(K.kap([0.03, 2.19, 0.19], [0.18, 2.09, 0.14], 0.017, 0.012)).paar(K.ei([0.172, 2.212, 0.118], [0.022, 0.022, 0.022])).paar(K.ei([0.182, 2.09, 0.138], [0.022, 0.022, 0.022]));
      const RU = F.stueck({ art: 'glut', k: 0.004, farbe: 0xa94dff, ao: 0, grat: 0, wichtig: 1, ...hu, teil: 'HelmSpitze' }); for (const [a, y] of [[0.9, 2.2], [-0.9, 2.2], [2.2, 2.22], [-2.2, 2.22]]) { const t = treffer(SP, [Math.sin(a) * 2, y, Math.cos(a) * 2 - 0.04], [-Math.sin(a), 0, -Math.cos(a)], 0.001).p, u = treffer(SP, [Math.sin(a + 0.25) * 2, y + 0.075, Math.cos(a + 0.25) * 2 - 0.04], [-Math.sin(a + 0.25), 0, -Math.cos(a + 0.25)], 0.001).p, v = treffer(SP, [Math.sin(a - 0.25) * 2, y + 0.06, Math.cos(a - 0.25) * 2 - 0.04], [-Math.sin(a - 0.25), 0, -Math.cos(a - 0.25)], 0.001).p; RU.dazu(K.kap(t, u, 0.011)).dazu(K.kap(t, v, 0.011)); }
    });
    halsstueck(F, { farbe: haut, r: 0.07 });
    // Robe: schmaler Leib, weiter zerrissener Rock
    // Stola mit Goldkante und glühenden Zeichen, aufgemalt: So reißt beim Laufen nichts auf
    const stola = (x, y, z) => Math.max(Math.abs(x) - mitte(0.115, 0.075, stufe(0.24, 1.3, y)), y - 1.36, 0.22 + 0.55 * Math.abs(alle(x, 0.075)) - y, 0.03 - z);
    const zeichen = [[0.82, 1], [0.64, -1], [0.46, 1]].flatMap(([y, f]) => [[[-0.036, y - 0.052], [0.036 * f, y + 0.055]], [[0.038, y - 0.046], [-0.004, y + 0.012]], [[-0.038, y + 0.036], [0.005, y]]]).map(([a, b]) => strecke(a, b));
    const RO = F.stueck({ art: 'stoff', k: 0.08, farbe: lila, knochen: B.rock, wichtig: 1.3, fein: 0.0145, malen: beide(stoff, kante(0x241746, 0, stola), linie(gold, 0.0095, (x, y, z) => stola(x, y, z) + 0.0065, null, 'gold'), kante(0xa94dff, 0.0115, (x, y, z) => (z > 0 ? Math.min(...zeichen.map((f) => f(x, y, z))) : 1), 'glut')) });
    RO.dazu(K.ei([0, 1.27, -0.01], [0.225, 0.21, 0.155])).dazu(K.ei([0, 1.02, 0], [0.165, 0.17, 0.13])).dazu(K.dreh([0, 0, 0], [[0, 0.13], [0.345, 0.13], [0.3, 0.35], [0.225, 0.68], [0.175, 0.95], [0, 0.98]], 0.015, { s: [1, 0.86] })).dazu(K.kap([-B.sx * 0.7, B.sy - 0.02, -0.01], [B.sx * 0.7, B.sy - 0.02, -0.01], 0.085));
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + 0.2, q = 0.03 + 0.03 * ((i * 7) % 5) / 4; RO.weg(K.ei([Math.sin(a) * 0.35, 0.1, Math.cos(a) * 0.3], [q, 0.09 + 0.12 * ((i * 3) % 4) / 3, q]), 0.012); } RO.weg(K.dreh([0, 0, 0], [[0, 0.02], [0.32, 0.02], [0.24, 0.4], [0, 0.42]], 0.02, { s: [1, 0.84] }), 0.01, 0x0c0818);
    guertel(F, { y: 0.965, rx: 0.19, rz: 0.15, farbe: 0x2b1d1c, schnalle: null }); totenkopf(F, [0, 0.965, 0.215], 0.07, [0, 0, 1], { knochen: B.rumpf });
    // am Gürtel: Buch und zwei Fläschchen
    F.stueck({ art: 'leder', k: 0.01, farbe: 0x5b2430, knochen: B.rock, wichtig: 0.9 }).dazu(K.kasten([0.215, 0.83, 0.03], [0.035, 0.085, 0.065], 0.012, { rot: [0, 0, 0.12] })); F.stueck({ art: 'knochen', k: 0.006, farbe: 0xcfc09a, knochen: B.rock, wichtig: 0.6 }).dazu(K.kasten([0.217, 0.83, 0.038], [0.024, 0.078, 0.066], 0.006, { rot: [0, 0, 0.12] })); F.stueck({ art: 'gold', k: 0.006, farbe: gold, knochen: B.rock, wichtig: 0.7 }).dazu(K.kasten([0.252, 0.83, 0.03], [0.006, 0.02, 0.07], 0.005, { rot: [0, 0, 0.12] }));
    for (const [x, z, f] of [[-0.195, 0.09, 0x7dff5a], [-0.225, 0.0, 0xa94dff]]) { F.stueck({ art: 'glut', k: 0.02, farbe: f, knochen: B.rock, wichtig: 0.7, ao: 0 }).dazu(K.ei([x, 0.84, z], [0.03, 0.036, 0.03])).dazu(K.kap([x, 0.86, z], [x, 0.9, z], 0.013)); F.stueck({ art: 'griff', k: 0.01, farbe: 0x6b4a30, knochen: B.rock, wichtig: 0.5 }).dazu(K.kap([x, 0.9, z], [x, 0.92, z], 0.016)); }
    // Schultern: hochstehende Flügel aus Stoff mit Goldkante, darunter ein ausgefranster Kragen
    const KG = F.stueck({ art: 'stoff', k: 0.04, farbe: 0x2b1c52, knochen: B.kragen, malen: wie(0x6f52ad, 0.3, 1, 0.45), wichtig: 1 }).dazu(K.dreh([0, 0, -0.015], [[0, B.sy - 0.13], [0.335, B.sy - 0.13], [0.3, B.sy - 0.02], [0.17, B.sy + 0.07], [0, B.sy + 0.1]], 0.02, { s: [1, 0.66] })); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; KG.weg(K.ei([Math.sin(a) * 0.34, B.sy - 0.15, Math.cos(a) * 0.23 - 0.015], [0.035, 0.05 + 0.03 * (i % 3), 0.035]), 0.01); }
    const fl = [B.sx + 0.09, B.sy + 0.125, 0], FP = [[-0.17, 0.1], [-0.08, 0.135], [0.03, 0.14], [0.11, 0.115], [0.17, 0.06], [0.215, -0.01], [0.16, -0.05], [0.1, -0.1], [0.0, -0.135], [-0.1, -0.135], [-0.17, -0.1]], fo = { rot: [Math.PI / 2, 0, 0.4], woelb: [-1.3, 2.4] };
    F.stueck({ art: 'stoff', k: 0.02, farbe: lila, knochen: B.schulter, wichtig: 1.2, malen: beide(wie(0x6f52ad, 0.3, 1, 0.4), saum(gold, 0.024, fl, FP, fo, 'gold')) }).paar(K.platte(fl, FP, 0.032, 0.012, fo));
    arme(F, { art: 'stoff', farbe: lila, malen: wie(0x6f52ad, 0.25, 1, 0.4), dick: 0.84, bis: 1.0 }); trichter(F, { farbe: lila, malen: wie(0x6f52ad, 0.25, 1, 0.4), r: 0.078, r2: 0.15, bis: 1.98 }); hand(F, { farbe: haut, r: 0.88, kralle: 0x2a2024, malen: unten(0x5a4048, B.sy, B.sy - 0.06, 0.4) });
    beine(F, { art: 'stoff', farbe: 0x17102c, dick: 0.8, von: 0.7, bis: 1.8 }); stiefel(F, { farbe: 0x2b1d1c, hoch: 1.6, spitz: true, r: 0.95 });
    umhang(F, { farbe: 0x2c1e55, innen: 0x120b26, saum: 0x090514, breit: [0.22, 0.4], unten: 0.16, tief: 0.2, zacken: 6, seed: 14, loch: [[0.17, 0.5, 0.025], [-0.22, 0.62, 0.02], [-0.06, 0.36, 0.022]] });
    return F;
  },

  // Kenji: Attentäter mit Dämonenmaske, geschlitzten weißen Augen, Rüstung aus geschnürten Platten und blutrotem Schal
  ninja() {
    const F = held('ninja', 'mensch', { iris: 0xf2f6ff }), B = F.B, schwarz = 0x25262d, grau = 0x3b3d47, rot = 0x9e2024, rotd = 0x4a0f14, stahl = 0x7f8794, haut = 0xc99a78;
    const tuch = beide(wie(0x4e515e, 0.3, 1, 0.5), ([x, y, z], n, c) => mische(c, lin(0x121318), 0.35 * stufe(0.3, 0.9, Math.sin(y * 55 + x * 25)))), lack = beide(wie(0x6c7282, 0.45, 1, 0.5), flecken(0x15161a, 0.6, 0.5, 1.4));
    amKopf(F, 0.86, () => {
      kopf(F, { haut, kiefer: 1, wangen: 1, braue: 0x141216, brauer: 0.014, zorn: 0.026, schatten: 0x3a2420, sorte: auge(2, 3, 5), kipp: 0.2, mund: null, ohr: null, malen: ([x, y, z], n, c) => mische(c, lin(0x17161b), 0.8 * stufe(0.045, 0.03, Math.abs(y - 1.875)) * stufe(0.05, 0.12, z)) });
      haarkappe(F, 0x1a1a20, 0x4a4c5a); const ZO = F.stueck({ art: 'haar', k: 0.03, farbe: 0x1a1a20, knochen: 'head', teil: 'NurHut', malen: wie(0x4a4c5a, 0.1, 0.9) }); ZO.dazu(K.kette([[0, 2.12, -0.16], [0, 2.16, -0.28], [0, 2.02, -0.38], [0, 1.86, -0.38]], [0.05, 0.055, 0.045, 0.006]));
      // Maske: rotschwarzes Metall mit Hauern und Zähnen
      const MA = maske(F, { art: 'stahl', farbe: 0x5c1a1e, oben: 1.84, wichtig: 1.4, malen: beide(wie(0xa8383a, 0.2, 0.9, 0.55), kante(0x0d0708, 0, (x, y, z) => Math.max(Math.abs(y - 1.725 + 0.9 * x * x) - 0.024 - 0.1 * Math.abs(x), Math.abs(x) - 0.088, 0.08 - z)), linie(0x1b0a0c, 0.005, (x, y) => y - 1.79 - 0.35 * Math.abs(x), (x, y, z) => Math.max(0.045 - Math.abs(x), Math.abs(x) - 0.14, 0.05 - z))) });
      const ZA = F.stueck({ art: 'knochen', k: 0.004, farbe: 0xd9c9a4, knochen: 'head', wichtig: 1.2, ao: 0.3 }); for (const [x, u, l, r] of [[0.013, 1, 0.024, 0.011], [0.036, 1, 0.026, 0.011], [0.061, 1, 0.042, 0.014], [0.024, -1, 0.022, 0.01], [0.05, -1, 0.046, 0.014]]) { const y = 1.725 - 0.9 * x * x + u * 0.026, a = treffer(MA, [x, y, 2], [0, 0, -1], 0.004).p; ZA.paar(K.kap(a, [a[0] * 1.02, a[1] - u * l, a[2] + 0.008], r, 0.002)); }
      F.stueck({ art: 'stahl', k: 0.02, farbe: 0x7a2226, knochen: 'head', wichtig: 1 }).paar(K.kap([0.034, 1.795, 0.232], [0.112, 1.832, 0.178], 0.02, 0.012));
      // Kopftuch und Stirnplatte mit Hörnern
      const ko = { knochen: 'head', teil: 'Helm', ohneSchatten: true }, schl = K.ei([0, 1.835, 0.26], [0.172, 0.085, 0.24]), KT = F.stueck({ art: 'stoff', k: 0.05, farbe: schwarz, malen: tuch, wichtig: 1.1, ...ko }).dazu(K.ei([0, 1.92, -0.02], [0.216, 0.246, 0.245])).dazu(K.ei([0, 1.72, -0.03], [0.168, 0.12, 0.175])).weg(K.ei([0, 1.74, 0.26], [0.17, 0.155, 0.235]), 0.02).weg(schl, 0.015); void KT;
      F.stueck({ art: 'stoff', k: 0.012, farbe: rot, malen: wie(0xd0393a, 0.2, 0.9, 0.5), ...ko }).dazu(K.ring([0, 1.985, -0.018], 0.205, 0.03, { rot: [0.1, 0, 0], s: [1.01, 1.13], h: 1.25 }));
      const PL = F.stueck({ art: 'stahl', k: 0.01, farbe: stahl, malen: lack, wichtig: 1.2, ...ko }).dazu(K.platte([0, 1.985, 0.218], [[-0.105, 0.036], [0, 0.05], [0.105, 0.036], [0.105, -0.032], [0, -0.042], [-0.105, -0.032]], 0.028, 0.01, { woelb: [-2.6, -0.6], rot: [-0.12, 0, 0] })); for (const [a, b] of [[[-0.08, 0.02], [-0.02, -0.02]], [[0.03, 0.03], [0.07, -0.015]]]) PL.weg(K.kap([a[0], 1.985 + a[1], 0.236], [b[0], 1.985 + b[1], 0.238], 0.006), 0.004, 0x2a2d35);
      F.stueck({ art: 'gold', k: 0.012, farbe: 0xa8803c, wichtig: 1, ...ko }).paar(K.kette([[0.012, 2.01, 0.232], [0.05, 2.09, 0.225], [0.075, 2.2, 0.2]], [0.02, 0.018, 0.003]));
      for (const s of [1, -1]) F.stueck({ art: 'stoff', k: 0.01, farbe: rot, knochen: 'head', teil: s > 0 ? 'HelmZipfel1' : 'HelmZipfel2', ohneSchatten: true, wichtig: 1, malen: unten(rotd, 1.9, 1.5, 0.8) }).dazu(K.platte([0.05 * s, 1.75, -0.275], [[-0.03, 0.22], [0.03, 0.22], [0.042, -0.14], [0.01, -0.22 - (s > 0 ? 0.05 : 0)], [-0.012, -0.17], [-0.04, -0.2]], 0.02, 0.008, { rot: [0.1, 0, 0.1 * s] }));
      F.stueck({ art: 'stoff', k: 0.02, farbe: rot, wichtig: 0.8, ...ko }).dazu(K.ei([0, 1.965, -0.265], [0.045, 0.036, 0.03]));
    });
    halsstueck(F, { farbe: schwarz, art: 'stoff', r: 0.086 });
    leib(F, { art: 'stoff', farbe: schwarz, malen: tuch, dick: 0.98 });
    // Brustpanzer aus Reihen, rot verschnürt
    const reihen = beide(linie(0x0b0b0e, 0.005, (x, y) => alle(y - 1.0, 0.08)), linie(rot, 0.0075, (x, y) => alle(y - 1.022, 0.08), null, 'stoff'));
    F.stueck({ art: 'panzer', k: 0.05, farbe: 0x33353f, knochen: B.rumpf, malen: beide(lack, reihen), wichtig: 1.3 }).dazu(K.ei([0, 1.26, 0], [0.255, 0.23, 0.18])).paar(K.ei([0.095, 1.31, 0.085], [0.11, 0.09, 0.085])).dazu(K.ei([0, 1.04, 0], [0.19, 0.14, 0.142])).weg(K.kasten([0, 0.78, 0], [1, 0.2, 1], 0.01), 0.012).weg(K.kap([0, 1.48, 0.04], [0, 1.7, 0.06], 0.15), 0.02).wegPaar(K.kap([0.31, 1.44, 0], [0.31, 1.7, 0], 0.09), 0.02);
    // Schurz aus Platten, roter Gürtel mit Knoten
    for (let i = 0; i < 7; i++) { const a = -2.55 + i * 0.85, sn = Math.sin(a), cs = Math.cos(a); for (const [y, r, h] of [[0.84, 0.195, 0.07], [0.72, 0.215, 0.065]]) F.stueck({ art: 'panzer', k: 0.01, farbe: 0x33353f, knochen: B.rock, malen: beide(lack, kante(rot, 0.008, (x, yy) => Math.abs(yy - y + h - 0.026), 'stoff')), wichtig: 0.9 }).dazu(K.platte([sn * r, y, cs * r * 0.82], [[-0.07, h], [0.07, h], [0.078, -h], [-0.078, -h]], 0.028, 0.01, { rot: [-0.12, a, 0], woelb: [-1.6, 0] })); }
    F.stueck({ art: 'stoff', k: 0.03, farbe: rot, knochen: B.rumpf, malen: wie(0xd0393a, 0.2, 0.9, 0.5), wichtig: 1 }).dazu(K.ring([0, 0.955, 0], 0.192, 0.032, { s: [1, 0.79], h: 1.5 })).dazu(K.ei([0.06, 0.955, 0.175], [0.05, 0.045, 0.035])); F.stueck({ art: 'stoff', k: 0.01, farbe: rot, knochen: B.rock, malen: unten(rotd, 0.9, 0.5, 0.8), wichtig: 0.9 }).dazu(K.platte([0.055, 0.76, 0.2], [[-0.022, 0.18], [0.022, 0.18], [0.034, -0.12], [0.004, -0.2], [-0.03, -0.14]], 0.018, 0.007, { rot: [-0.06, 0, 0.06] })).dazu(K.platte([0.1, 0.8, 0.185], [[-0.02, 0.14], [0.02, 0.14], [0.032, -0.09], [0.0, -0.15], [-0.026, -0.1]], 0.018, 0.007, { rot: [-0.06, 0.2, 0.2] }));
    // Schulterplatten (Sode): je drei breite Lamellen
    for (let i = 0; i < 4; i++) F.stueck({ art: 'panzer', k: 0.01, farbe: i ? 0x33353f : 0x5c1a1e, knochen: B.schulter, malen: beide(lack, kante(rot, 0.008, (x) => Math.abs(Math.abs(x) - (B.sx + 0.072 + i * 0.066)), 'stoff')), wichtig: 1 }).paar(K.platte([B.sx + 0.045 + i * 0.066, B.sy + 0.128 - i * 0.019, 0], [[-0.05, 0.15], [0.05, 0.158], [0.05, -0.158], [-0.05, -0.15]], 0.034, 0.012, { rot: [Math.PI / 2, 0, 0], woelb: [0.2, 3.2] }));
    arme(F, { art: 'stoff', farbe: schwarz, malen: tuch, dick: 0.9 }); armschienen(F, { art: 'stahl', farbe: 0x3a3d48, malen: lack, r: 0.08, r2: 0.06, rand: rot, randArt: 'stoff', dorn: 0.05, dornFarbe: stahl }); hand(F, { art: 'leder', farbe: 0x1b1b21, r: 0.94 });
    beine(F, { art: 'stoff', farbe: schwarz, malen: tuch, dick: 1.02, bis: 1.8 }); beinschienen(F, { art: 'stahl', farbe: 0x3a3d48, malen: lack, rand: rot, randArt: 'stoff', dorn: 0.02 }); stiefel(F, { art: 'stoff', farbe: 0x1f2026, hoch: 1.75, r: 0.94, schaft: 0.068 });
    const BI = F.stueck({ art: 'stoff', k: 0.006, farbe: 0x6b6d77, knochen: B.bein, wichtig: 0.6 }); for (const y of [0.17, 0.205]) BI.paar(K.ring([B.px, y, -0.012], 0.064, 0.011, { rot: [0.12, 0, 0.1] }));
    // Schal: Wickel um den Hals, hinten zwei lange zerrissene Enden
    F.stueck({ art: 'stoff', k: 0.025, farbe: rot, knochen: B.kragen, malen: beide(wie(0xd0393a, 0.2, 0.9, 0.5), ([x, y, z], n, c) => mische(c, lin(rotd), 0.5 * stufe(0.0, -0.8, Math.sin(y * 110 + Math.atan2(x, z) * 2)))), wichtig: 1.1 }).dazu(K.ring([0, B.sy + 0.065, 0.0], 0.115, 0.05, { rot: [0.16, 0, 0.05], s: [1.05, 0.95] })).dazu(K.ring([0, B.sy + 0.015, 0.0], 0.14, 0.05, { rot: [0.24, 0, -0.08], s: [1.15, 0.92] })).dazu(K.ei([-0.06, B.sy + 0.03, -0.16], [0.06, 0.05, 0.045]));
    const ende = (x0, x1, b, u, sd) => { const yo = B.sy + 0.04, L = yo - u, P = [[-b * 0.6, L / 2], [b * 0.6, L / 2], [b, 0], ...fetzen(b * 1.15, -b * 1.1, -L / 2, 3, 0.16, sd), [-b * 0.95, 0]], z = -0.215, k = K.platte([0, (yo + u) / 2, z], P, 0.026, 0.01), f = (y) => mitte(x0, x1, stufe(yo, u, y)); return { box: [Math.min(x0, x1) - b * 1.3, k.box[1], z - 0.12, Math.max(x0, x1) + b * 1.3, k.box[4], z + 0.12], d: (x, y, zz) => k.d(x - f(y), y, zz + 0.02 * Math.sin(x * 26 + y * 4) + 0.045 * stufe(B.sy, 1.0, y)) }; };
    F.stueck({ art: 'umhang', k: 0.006, farbe: rot, knochen: 'chest', teil: 'Umhang', wichtig: 1.1, ao: 0.5, malen: beide(wie(0xd0393a, 0.4, 1, 0.3), unten(rotd, 1.05, 0.4, 0.85), ([x, y, z], n, c) => (n[2] > 0.3 ? mische(c, lin(rotd), 0.6) : c)) }).dazu(ende(-0.07, -0.2, 0.105, 0.42, 5)).dazu(ende(-0.02, 0.14, 0.095, 0.62, 11));
    // Schwertscheiden gekreuzt auf dem Rücken
    for (const s of [1, -1]) { const a = [0.22 * s, 0.98, -0.195 - (s > 0 ? 0.03 : 0)], b = [-0.17 * s, 1.52, -0.2 - (s > 0 ? 0.03 : 0)]; F.stueck({ art: 'panzer', k: 0.01, farbe: 0x1c1c22, knochen: 'chest', wichtig: 0.8, malen: wie(0x5a5f70, 0.3, 1, 0.5) }).dazu(K.kap(a, b, 0.024, 0.029)); F.stueck({ art: 'gold', k: 0.006, farbe: 0xa8803c, knochen: 'chest', wichtig: 0.6 }).dazu(K.kap(mische(a, b, 0.97), mische(a, b, 1.02), 0.036)).dazu(K.kap(mische(a, b, -0.02), mische(a, b, 0.05), 0.029)); }
    return F;
  },

  // Grumbel: Zwergenkrieger. Gehörnter Helm, Augenklappe, Narben, eiserner Bart, nackte Arme mit Tätowierungen, Pulverfass
  dwarf() {
    const F = held('dwarf', 'zwerg', { iris: 0xffab3d }), B = F.B, haut = 0xc48562, bart = 0xb4501c, hell = 0xe88a3e, eisen = 0x5f6672, leder = 0x54362a, gold = 0xa8803c, tinte = 0x24344a;
    const rost = beide(wie(0x98a2b0, 0.3, 1, 0.5), flecken(0x6b4126, 0.45, 0.55, 1.2)), alt = beide(wie(0x8a5f45, 0.3, 1, 0.45), flecken(0x23160f, 0.5, 0.5, 1.4));
    amKopf(F, 1.0, () => {
      kopf(F, { haut, kiefer: 1.3, wangen: 0.6, nase: 1.6, ohr: 'rund', braue: bart, brauer: 0.026, zorn: 0.03, wulst: -0.004, schatten: 0x7a3f2e, sorte: auge(0, 3, 5), kipp: 0.12, mund: { y: 1.73, b: 0.05 }, narbe: [[[0.045, 1.97], [0.1, 1.76]], [[-0.13, 1.83], [-0.09, 1.79]]] });
      // Augenklappe links
      F.stueck({ art: 'leder', k: 0.01, farbe: 0x1f1715, knochen: 'head', wichtig: 1.2, ao: 0.4, malen: wie(0x4f3d35, 0.1, 0.9) }).dazu(K.ei([0.076, 1.873, 0.198], [0.056, 0.047, 0.026], { rot: [0, 0.35, 0.1] })).dazu(K.kette([[0.12, 1.89, 0.172], [0.17, 1.93, 0.09], [0.19, 1.95, 0]], [0.011, 0.011, 0.011])).dazu(K.kette([[0.04, 1.9, 0.215], [-0.03, 1.955, 0.21], [-0.12, 1.99, 0.16]], [0.011, 0.011, 0.011]));
      haarkappe(F, bart, hell);
      const MH = F.stueck({ art: 'haar', k: 0.022, farbe: bart, knochen: B.hals, wichtig: 1.1, ao: 0.7, malen: beide(wie(hell, 0.1, 0.9, 0.55), unten(0x5f2610, 1.7, 1.45, 0.6)) }).dazu(K.ei([0, 1.86, -0.09], [0.205, 0.17, 0.19]));
      for (let i = 0; i < 9; i++) { const a = Math.PI + (i - 4) * 0.36, l = 0.05 * ((i * 5) % 3), u = Math.sin(a), v = Math.cos(a); MH.dazu(K.kette([[u * 0.17, 1.86, v * 0.18 - 0.03], [u * 0.225, 1.7, v * 0.23 - 0.03], [u * 0.235, 1.56 - l * 0.5, v * 0.25 - 0.02], [u * 0.21, 1.44 - l, v * 0.27 - 0.03]], [0.06, 0.056, 0.042, 0.006])); } MH.weg(K.ei([0, 1.82, 0.2], [0.2, 0.24, 0.2]), 0.02);
      const BA = F.stueck({ art: 'haar', k: 0.03, farbe: bart, knochen: 'head', teil: 'Bart', wichtig: 1.3, ao: 0.6, malen: beide(wie(hell, 0.1, 0.85, 0.6), ([x, y, z], n, c) => mische(c, lin(0x6b2a10), 0.4 * stufe(0.1, -0.7, Math.sin(x * 60 + y * 14)))) });
      BA.dazu(K.ei([0, 1.665, 0.09], [0.15, 0.09, 0.11])).paar(K.kap([0.165, 1.84, 0.02], [0.13, 1.68, 0.09], 0.045, 0.07)); straehnen(BA, [[0, 1.26, 0.062, 0.06], [0.055, 1.33, 0.054, 0.055], [0.11, 1.42, 0.05, 0.045], [0.16, 1.54, 0.042, 0.03]], 1.67, 0.17, { k: 0.02 });
      BA.paar(K.kette([[0.006, 1.772, 0.245], [0.06, 1.765, 0.235], [0.125, 1.71, 0.2], [0.17, 1.62, 0.175], [0.18, 1.5, 0.185]], [0.016, 0.03, 0.03, 0.024, 0.005]), { k: 0.014 });
      const RI = F.stueck({ art: 'stahl', k: 0.008, farbe: 0x8a929e, knochen: 'head', teil: 'Bart', wichtig: 0.9, malen: rost }).paar(K.ring([0.177, 1.57, 0.178], 0.026, 0.013, { h: 1.7 })).dazu(K.ring([0, 1.375, 0.225], 0.055, 0.017, { h: 1.7 })).paar(K.ring([0.075, 1.43, 0.2], 0.044, 0.014, { h: 1.6 })); void RI;
      // Helm: Eisenglocke mit Stirnband, Nasenschutz und zwei mächtigen Hörnern
      const he = { knochen: 'head', teil: 'Helm', ohneSchatten: true }, HM = F.stueck({ art: 'stahl', k: 0.02, farbe: eisen, malen: beide(rost, kante(gold, 0.032, (x, y) => Math.abs(y - 1.983), 'gold')), wichtig: 1.2, ...he }); HM.dazu(K.dreh([0, 0, -0.01], [[0, 2.19], [0.08, 2.175], [0.155, 2.12], [0.205, 2.03], [0.224, 1.95], [0.21, 1.945], [0, 1.945]], 0.012, { s: [1, 1.12] })).dazu(K.kap([0, 1.99, 0.235], [0, 1.845, 0.262], 0.026, 0.02), { k: 0.02 }).dazu(K.kap([0, 2.18, -0.12], [0, 2.0, 0.21], 0.03, 0.024), { k: 0.03 }).dazu(K.kap([-0.13, 1.9, -0.19], [0.13, 1.9, -0.19], 0.05), { k: 0.05 }).paar(K.kap([0.205, 1.96, 0.0], [0.2, 1.83, 0.01], 0.05, 0.032), { k: 0.03 });
      for (const a of [-1.2, -0.75, 0.75, 1.2, 2.1, 2.6, 3.14, -2.1, -2.6]) HM.dazu(K.ei([Math.sin(a) * 0.226, 1.985, Math.cos(a) * 0.253 - 0.01], [0.014, 0.014, 0.014]), { k: 0.004, farbe: 0xd8c08a });
      F.stueck({ art: 'knochen', k: 0.02, farbe: 0xcdbb92, wichtig: 1.2, malen: ([x, y, z], n, c) => { const t = stufe(0.2, 0.46, Math.abs(x) + 0.35 * (y - 2.0)); return mische(mische(c, lin(0x3a2a20), 0.75 * t), lin(0x6e5a42), 0.4 * stufe(0.2, 0.9, Math.sin((Math.abs(x) + y * 0.8) * 95)) * (1 - t)); }, ...he }).paar(K.kette([[0.19, 2.04, 0.0], [0.29, 2.06, 0.01], [0.385, 2.13, 0.03], [0.425, 2.25, 0.05], [0.395, 2.37, 0.075]], [0.062, 0.058, 0.047, 0.032, 0.004])); F.stueck({ art: 'gold', k: 0.01, farbe: gold, wichtig: 0.8, ...he }).paar(K.ring([0.215, 2.045, 0.002], 0.06, 0.016, { dir: [1, 0.15, 0] }));
    });
    halsstueck(F, { farbe: haut, r: 0.13 });
    leib(F, { art: 'leder', farbe: leder, malen: alt, dick: 1.3, breit: [0.27, 0.215, 0.215] });
    // Eiserne Brustplatten auf Leder
    const BP = F.stueck({ art: 'stahl', k: 0.05, farbe: eisen, knochen: B.rumpf, malen: beide(rost, kante(gold, 0.024, (x, y) => y - 0.8, 'gold')), wichtig: 1.2 }).dazu(K.ei([0, 0.95, 0.0], [0.35, 0.215, 0.235])).paar(K.ei([0.13, 0.98, 0.12], [0.15, 0.11, 0.115])).weg(K.kasten([0, 0.56, 0], [1, 0.24, 1], 0.01), 0.012).weg(K.kap([0, 1.06, 0.06], [0, 1.4, 0.1], 0.17), 0.02);
    guertel(F, { y: 0.655, rx: 0.3, rz: 0.24, farbe: 0x2f1f18, schnalle: null }); F.stueck({ art: 'gold', k: 0.01, farbe: gold, knochen: B.rumpf, wichtig: 1, malen: wie(0xe6c078, 0.2, 0.9, 0.5) }).dazu(K.dreh([0, 0.655, 0.25], [[0, -0.02], [0.095, -0.02], [0.1, 0.005], [0.075, 0.02], [0, 0.022]], 0.008, { dir: [0, 0, 1] })); totenkopf(F, [0, 0.66, 0.29], 0.066, [0, 0, 1], { knochen: B.rumpf });
    // Lederschurz mit Eisenplatten
    bahn(F, 1, { art: 'leder', farbe: leder, malen: alt, y: 0.64, b: 0.14, b2: 0.18, bis: 0.2, z: 0.235, tief: 0.05, zacken: 4, seed: 6 }); bahn(F, -1, { art: 'leder', farbe: leder, malen: alt, y: 0.64, b: 0.17, b2: 0.21, bis: 0.2, z: 0.21, tief: 0.05, zacken: 4, seed: 9 });
    for (const [x, y] of [[-0.075, 0.5], [0.075, 0.5], [-0.085, 0.37], [0.085, 0.37]]) F.stueck({ art: 'stahl', k: 0.008, farbe: eisen, knochen: B.rock, malen: rost, wichtig: 0.8 }).dazu(K.kasten([x, y, 0.262 + (0.6 - y) * 0.05], [0.06, 0.05, 0.012], 0.008, { rot: [-0.06, x * 1.5, 0] }));
    schulterplatten(F, { farbe: eisen, rand: gold, malen: rost, r: 0.2, lagen: 2, weite: 0.07, dorn: 0.11, dornArt: 'knochen', dornFarbe: 0xc9b78e });
    const arm = beide(wie(0xe6ab84, 0.3, 1, 0.4), linie(tinte, 0.0085, (x, y, z) => alle(Math.abs(x) - B.sx - 0.6 * Math.abs(z) - 0.03, 0.05), (x) => Math.max(B.sx + 0.09 - Math.abs(x), Math.abs(x) - B.sx - 0.25)));
    arme(F, { art: 'haut', farbe: haut, malen: arm, dick: 1.4, von: 0, bis: 1.5, wichtig: 1.1 }); armschienen(F, { art: 'stahl', farbe: eisen, malen: rost, r: 0.112, r2: 0.086, rand: gold, dorn: 0.05, dornFarbe: 0xc9b78e }); hand(F, { art: 'leder', farbe: 0x3a271e, r: 1.3 });
    beine(F, { art: 'stoff', farbe: 0x33312f, dick: 1.25, bis: 1.6 }); stiefel(F, { art: 'stahl', farbe: eisen, malen: rost, hoch: 1.3, r: 1.28, schaft: 0.088, sohle: 0x1d1715 }); F.stueck({ art: 'leder', k: 0.02, farbe: 0x3a271e, knochen: B.bein, wichtig: 0.8 }).paar(K.ring([B.px, B.beiny(1.3), 0], 0.112, 0.028, { h: 1.3 }));
    // Pulverfass mit aufgemaltem Totenkopf, glimmende Lunte
    const fa = [0, 0.93, -0.36], FA = F.stueck({ art: 'brett', k: 0.01, farbe: 0x6b4326, knochen: 'chest', wichtig: 1.1, malen: beide(wie(0x9a693f, 0.2, 0.9, 0.35), linie(0x2c1a10, 0.006, (x, y, z) => alle(Math.atan2(x, z - fa[2]), TAU / 12) * 0.15, (x, y) => Math.abs(y - fa[1]) - 0.19)) }).dazu(K.dreh(fa, [[0, -0.2], [0.125, -0.2], [0.158, -0.08], [0.158, 0.08], [0.125, 0.2], [0, 0.2]], 0.012));
    F.stueck({ art: 'eisen', k: 0.006, farbe: 0x3d424b, knochen: 'chest', wichtig: 0.8 }).dazu(K.ring([0, fa[1] + 0.13, fa[2]], 0.147, 0.013, { h: 1.7 })).dazu(K.ring([0, fa[1] - 0.13, fa[2]], 0.147, 0.013, { h: 1.7 })); totenkopf(F, [0, fa[1] + 0.005, fa[2] - 0.145], 0.075, [0, 0, -1], { knochen: 'chest', farbe: 0xe6dcc2 }); void FA;
    F.stueck({ art: 'stoff', k: 0.006, farbe: 0x8d7a5a, knochen: 'chest', wichtig: 0.6 }).dazu(K.kette([[0.03, fa[1] + 0.19, fa[2]], [0.05, fa[1] + 0.26, fa[2] - 0.02], [0.1, fa[1] + 0.29, fa[2] - 0.03]], [0.011, 0.01, 0.009])); F.stueck({ art: 'glut', k: 0.01, farbe: 0xff8a2a, knochen: 'chest', wichtig: 0.7, ao: 0 }).dazu(K.ei([0.105, fa[1] + 0.292, fa[2] - 0.03], [0.02, 0.02, 0.02]));
    const gu = (x, y) => treffer(BP, [x, y, 2], [0, 0, -1], -0.004).p; F.stueck({ art: 'leder', k: 0.01, farbe: 0x2f1f18, knochen: B.rumpf, wichtig: 0.9 }).paar(K.kette([gu(0.15, 0.83), gu(0.17, 0.91), gu(0.185, 1.0), [0.19, 1.11, 0.1], [0.18, 1.14, -0.05], [0.15, 1.06, -0.22], [0.11, 0.98, -0.28]], [0.022, 0.024, 0.024, 0.024, 0.024, 0.024, 0.022]));
    return F;
  },
};

// ---------- Waffen ----------
// Je Held mehrere Stufen (0 = von Anfang an). Jede ist eine eigene kleine Figur in der Hand der Ruhepose; das Spiel verbindet sie
// mit dem Körper (js/formen.js, verbinden).
const waffe = (id, bau, o) => { const F = new Figur('waffe_' + id, { haut: true, gitter: 0.0135, bau, ...o }); F.B = masse(bau); return F; };
const RW = { knochen: 'handslotr', teil: 'Waffe' };
export const WAFFEN = {
  // Bruno: Langschwert mit Hohlkehle, Scharten in der Schneide, umwickelter Griff
  knight0() {
    const F = waffe('knight0', 'mensch'), { re, H } = F.B, gold = 0xb58a40, d = (x) => Math.abs(x + H[0]);
    const S = F.stueck({ art: 'stahl', k: 0.012, farbe: 0xb9c4d2, wichtig: 1.3, malen: beide(kante(0x5b687c, 0, (x, y, z) => Math.max(d(x) - 0.019, z - 1.0, 0.16 - z)), kante(0xe8eef6, 0, (x, y, z) => 0.062 - 0.9 * Math.max(0, z - 1.15) - d(x))), ...RW });
    S.dazu(K.blatt(re(0, 0, 0.13), [1.24, 0.082, 0.022], { rot: [Math.PI / 2, 0, 0], form: [0.62, 0.92, 0.94, 0.98, 1.02, 0.84, 0.03] })).weg(K.kap(re(0, 0.03, 0.28), re(0, 0.03, 0.98), 0.02, 0.014), 0.006).weg(K.kap(re(0, -0.03, 0.28), re(0, -0.03, 0.98), 0.02, 0.014), 0.006);
    for (const [x, z, r] of [[0.094, 0.62, 0.016], [-0.095, 0.86, 0.014], [0.097, 0.98, 0.012]]) S.weg(K.ei(re(x, 0, z), [r, 0.1, r * 1.3]), 0.005);
    F.stueck({ art: 'gold', k: 0.022, farbe: gold, malen: wie(0xe6c078, 0.2, 0.9, 0.5), wichtig: 1.2, ...RW }).dazu(K.kette([re(-0.2, 0, 0.215), re(-0.12, 0, 0.16), re(0, 0, 0.135), re(0.12, 0, 0.16), re(0.2, 0, 0.215)], [0.008, 0.024, 0.032, 0.024, 0.008])).dazu(K.kap(re(0, 0, 0.13), re(0, 0, 0.21), 0.036, 0.006)).dazu(K.ei(re(0, 0, -0.175), [0.044, 0.034, 0.04])).dazu(K.kap(re(0, 0, -0.18), re(0, 0, -0.23), 0.024, 0.006));
    const G = F.stueck({ art: 'leder', k: 0.006, farbe: 0x33221a, wichtig: 0.8, malen: wie(0x6a4a34, 0.2, 0.9), ...RW }).dazu(K.kap(re(0, 0, -0.15), re(0, 0, 0.12), 0.024, 0.026)); for (const z of [-0.12, -0.075, 0.085]) G.dazu(K.ring(re(0, 0, z), 0.026, 0.0075, { dir: [0, 0.25, 1] }));
    return F;
  },
  // Lyra: schwarzer Recurvebogen mit Knochenspitzen und Dornen. Bogenraum: x entlang des Bogens, y in Schussrichtung (BOW, js/models.js)
  archer0() {
    const F = waffe('archer0', 'frau'), { li } = F.B, b = (x, y, z) => li(-x, z, y), w = { teil: 'Bogen', wichtig: 1.1, ohneSchatten: true, ao: 0, knochen: 'bow' }, q = 1.18;
    const half = [[0.06, 0.014], [0.22, 0.02], [0.38, -0.03], [0.5, -0.115], [0.6, -0.195], [0.67, -0.235], [0.735, -0.21], [0.785, -0.13]].map(([x, y]) => [x * q, y]), R = [0.032, 0.034, 0.031, 0.027, 0.023, 0.02, 0.018, 0.006];
    const S = F.stueck({ art: 'griff', k: 0.02, farbe: 0x2c2322, malen: beide(wie(0x6a5548, 0.2, 1, 0.5), kante(0xcdbb92, 0, (x) => 0.68 * q - Math.abs(x - F.B.H[0]), 'knochen')), ...w }); for (const s of [1, -1]) S.dazu(K.kette(half.map(([x, y]) => b(x * s, y, 0)), R));
    const D = F.stueck({ art: 'knochen', k: 0.012, farbe: 0xcdbb92, ...w }); for (const s of [1, -1]) for (const [x, y, l] of [[0.2, 0.035, 0.075], [0.31, 0.02, 0.06], [0.41, -0.015, 0.045]]) D.dazu(K.kap(b(x * s * q, y, 0), b((x + 0.035) * s * q, y + l, 0), 0.015, 0.002));
    F.stueck({ art: 'leder', k: 0.012, farbe: 0x5a2a1c, malen: wie(0x8f5236, 0.2, 0.9), ...w }).dazu(K.kap(b(-0.09, 0.01, 0), b(0.09, 0.01, 0), 0.04)); const G = F.stueck({ art: 'gold', k: 0.01, farbe: 0xa86a3a, ...w }); for (const s of [1, -1]) G.dazu(K.ring(b(0.115 * s, 0.014, 0), 0.034, 0.013, { dir: [1, 0, 0] })).dazu(K.ring(b(0.645 * q * s, -0.225, 0), 0.02, 0.01, { dir: [1, 0, 0] }));
    const nock = 0.06, y0 = -0.24, y1 = y0 + 0.82, p = (x, y, r) => [...b(x, y, 0), r], pf = (n) => Array(n).fill('bowarrow');
    F.schlauch([p(-0.695 * q, y0 - 0.002, 0.007), p(nock, y0, 0.007), p(0.695 * q, y0 - 0.002, 0.007)], 4, { farbe: 0xe6dcc2, art: 'stoff', teil: 'Sehne', knochen: ['bow', 'bowstring', 'bow'] });
    F.schlauch([p(nock, y0, 0.011), p(nock, y1 - 0.1, 0.011)], 6, { farbe: 0x3a2c22, art: 'griff', teil: 'Pfeil', knochen: pf(2) }); F.schlauch([p(nock, y1 - 0.13, 0.003), p(nock, y1 - 0.12, 0.034), p(nock, y1, 0.002)], 4, { farbe: 0xb9c4d2, art: 'stahl', teil: 'Pfeil', knochen: pf(3) });
    for (const [dx, dz] of [[1, 0], [0, 1]]) for (const s of [1, -1]) { const g = (y, r) => [...b(nock + dx * s * r, y, dz * s * r), 0.008]; F.schlauch([g(y0 + 0.02, 0.04), g(y0 + 0.19, 0.01)], 3, { farbe: s > 0 ? 0xa8382c : 0x23262c, art: 'blatt', teil: 'Pfeil', knochen: pf(2) }); }
    return F;
  },
  // Zappo: verdrehter Knochenholzstab, drei Klauen umfassen einen glühenden Kristall
  mage0() {
    const F = waffe('mage0', 'mensch'), { re } = F.B, S = F.stueck({ art: 'griff', k: 0.022, farbe: 0x3a2a2c, malen: beide(wie(0x7a6058, 0.2, 1, 0.5), ([x, y, z], n, c) => mische(c, lin(0x150e14), 0.5 * stufe(0.3, 0.9, Math.sin(z * 60 + Math.atan2(y - F.B.H[1], x + F.B.H[0]) * 2)))), wichtig: 1.1, ...RW });
    S.dazu(K.kette([re(0.02, 0, -0.78), re(-0.012, 0.01, -0.45), re(0.0, 0, -0.1), re(0, 0, 0.12), re(0.014, -0.008, 0.45), re(-0.01, 0.006, 0.78)], [0.012, 0.025, 0.027, 0.027, 0.028, 0.036]));
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5, c = Math.cos(a), s = Math.sin(a), g = (r, z) => re(c * r - 0.008, s * r + 0.005, z); S.dazu(K.kette([g(0.012, 0.74), g(0.095, 0.84), g(0.115, 0.96), g(0.06, 1.1), g(0.026, 1.13)], [0.03, 0.026, 0.02, 0.012, 0.003])); }
    F.stueck({ art: 'glut', k: 0.01, farbe: 0xa94dff, ao: 0, wichtig: 1.2, malen: ([x, y, z], n, c) => mische(c, lin(0xf0d8ff), 0.6 * stufe(0.3, 0.9, n[1])), ...RW }).dazu(K.stein(re(-0.008, 0.005, 0.96), [0.058, 0.058, 0.1], 5, { n: 11, k: 0.004 }));
    F.stueck({ art: 'leder', k: 0.006, farbe: 0x4a1f35, wichtig: 0.8, ...RW }).dazu(K.kap(re(0, 0, -0.1), re(0, 0, 0.1), 0.032)); F.stueck({ art: 'gold', k: 0.006, farbe: 0xa8803c, wichtig: 0.8, ...RW }).dazu(K.ring(re(0, 0, -0.11), 0.032, 0.011, { dir: [0, 0, 1] })).dazu(K.ring(re(0, 0, 0.11), 0.032, 0.011, { dir: [0, 0, 1] })).dazu(K.ring(re(-0.008, 0.005, 0.71), 0.04, 0.014, { dir: [0, 0, 1] }));
    for (const [x, z, l] of [[0.05, 0.66, 0.1], [-0.045, 0.64, 0.13]]) { F.stueck({ art: 'leder', k: 0.004, farbe: 0x2b1d1c, wichtig: 0.6, ...RW }).dazu(K.kap(re(x * 0.6, -0.02, z), re(x, -l, z), 0.006)); F.stueck({ art: 'knochen', k: 0.01, farbe: 0xcabb98, wichtig: 0.7, ...RW }).dazu(K.kap(re(x, -l, z), re(x * 1.1, -l - 0.06, z), 0.014, 0.003)); }
    return F;
  },
  // Kenji: zwei gebogene schwarze Klingen mit heller Schneide
  ninja0() {
    const F = waffe('ninja0', 'mensch'), { re, li } = F.B;
    for (const [q, w] of [[re, RW], [li, { knochen: 'handslotl', teil: 'Waffe2' }]]) {
      const c = q(0, 0, 0), kl = (z) => c[1] + 0.02 - 0.09 * (z / 0.9) ** 2;
      const S = F.stueck({ art: 'stahl', k: 0.01, farbe: 0x3b404c, wichtig: 1.3, malen: kante(0xdfe6f0, 0, (x, y, z) => y - kl(z) + 0.008), ...w });
      const P = [], n = 7; for (let i = 0; i <= n; i++) { const t = i / n, z = 0.11 + t * 0.84; P.push([z, -0.09 * (z / 0.9) ** 2 + 0.05]); } const U = P.map(([z, y], i) => [z + (i === n ? 0.05 : 0), y - (i === n ? 0.0 : 0.075)]).reverse(); // Rücken oben, Schneide unten
      const pl = K.platte([0, 0, 0], P.concat(U), 0.022, 0.006); S.dazu({ d: (x, y, z) => pl.d(z, y - c[1], x - c[0]) + 0.0, box: [c[0] - 0.03, c[1] - 0.16, 0.08, c[0] + 0.03, c[1] + 0.09, 1.04] });
      F.stueck({ art: 'gold', k: 0.006, farbe: 0xa8803c, wichtig: 0.9, ...w }).dazu(K.kasten(q(0, 0.01, 0.1), [0.028, 0.056, 0.011], 0.009)).dazu(K.ei(q(0, 0.006, -0.17), [0.026, 0.034, 0.016]));
      const G = F.stueck({ art: 'leder', k: 0.005, farbe: 0x5c1a1e, wichtig: 0.8, malen: wie(0xb04044, 0.2, 0.9), ...w }).dazu(K.kap(q(0, 0.005, -0.15), q(0, 0.01, 0.09), 0.023)); for (const z of [-0.11, -0.06, -0.01, 0.045]) G.dazu(K.ring(q(0, 0.007, z), 0.024, 0.006, { dir: [0, 0.4, 1] }));
    }
    return F;
  },
  // Grumbel: Kriegshacke, eine Seite Spitze, andere Seite Axtblatt
  dwarf0() {
    const F = waffe('dwarf0', 'zwerg'), { re, H } = F.B, rost = beide(wie(0xb8c2d0, 0.3, 1, 0.5), flecken(0x6b4126, 0.5, 0.5, 1.6));
    F.stueck({ art: 'griff', k: 0.01, farbe: 0x4a2f1f, malen: wie(0x87603f, 0.2, 1, 0.5), wichtig: 0.9, ...RW }).dazu(K.kap(re(0, 0, -0.42), re(0, 0, 0.82), 0.032, 0.034)); const L = F.stueck({ art: 'leder', k: 0.006, farbe: 0x2f1f18, wichtig: 0.8, ...RW }).dazu(K.kap(re(0, 0, -0.14), re(0, 0, 0.14), 0.039)); for (const z of [-0.12, -0.04, 0.04, 0.12]) L.dazu(K.ring(re(0, 0, z), 0.04, 0.008, { dir: [0, 0.3, 1] }));
    // unten (−y) schlägt sie zu: dort die Spitze, oben das Axtblatt
    const S = F.stueck({ art: 'stahl', k: 0.02, farbe: 0x7d8694, malen: beide(rost, kante(0xe4eaf2, 0, (x, y, z) => { const u = z - 0.72; return 0.236 - 1.1 * u * u - (y - H[1]); })), wichtig: 1.3, ...RW });
    S.dazu(K.kasten(re(0, 0, 0.72), [0.058, 0.075, 0.075], 0.018)).dazu(K.kette([re(0, -0.05, 0.725), re(0, -0.2, 0.735), re(0, -0.36, 0.69), re(0, -0.49, 0.6)], [0.052, 0.045, 0.03, 0.003]));
    const A = [[0.05, -0.035], [0.13, -0.09], [0.24, -0.18], [0.275, -0.06], [0.28, 0.06], [0.235, 0.17], [0.13, 0.08], [0.05, 0.035]], pl = K.platte([0, 0, 0], A.map(([y, z]) => [z, y]), 0.034, 0.012); S.dazu({ d: (x, y, z) => pl.d(z - 0.72, y - H[1], x + H[0]) + 0.05 * Math.max(0, y - H[1] - 0.12) * 0.5, box: [-H[0] - 0.05, H[1], 0.5, -H[0] + 0.05, H[1] + 0.31, 0.95] }, { k: 0.02 });
    S.dazu(K.kap(re(0, 0, 0.78), re(0, 0, 0.92), 0.034, 0.004)); F.stueck({ art: 'gold', k: 0.006, farbe: 0xa8803c, wichtig: 0.8, ...RW }).dazu(K.ring(re(0, 0, 0.62), 0.036, 0.014, { dir: [0, 0, 1] })).dazu(K.ei(re(0, 0, -0.43), [0.045, 0.045, 0.045]));
    return F;
  },
};
