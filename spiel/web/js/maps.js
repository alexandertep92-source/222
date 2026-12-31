'use strict';
// Arschhero – Aussehen der Karten. Regeln, Namen und Freischaltung stehen in MAPS (data.js); hier steht nur,
// wie eine Karte aussieht: Bodenform und -farben, Gras, Himmel, Nebel, Licht, Wasser, Wolken, Deko und
// Wetter. setMap(id) in world.js baut die Welt danach um.
//
// Farben als Hex (sRGB). Wasser-, Gras-, Nebelschwaden- und Sonnenscheinfarben (sky.sun) stehen als
// lineare RGB-Werte (so rechnen die Shader).
// ground.own: vier Wellen und eine Grundhöhe (siehe groundHeight in core.js); null = Grüne Hügel.
// surf: Oberflächen auf Mittel/Hoch – durch: Farbe und Stärke des Lichts, das durch Blätter scheint; rand: Farbe und
// Stärke des Randlichts und Anteil, der vom Himmel kommt; moos: was auf Hoch oben auf Fels und Mauern liegt.
// ground.lake: Tiefe der Teiche als Anteil (ohne Angabe 0,3 wie auf den Grünen Hügeln).
// haze: Bodennebel (nur Mittel und Hoch, siehe Dunst in atmos.js). density: Dichte auf Höhe der Seen (1/m), fall:
// Abfall nach oben (1/m), max: höchster Anteil; Schwaden: scale (1/m), patch Stärke, wind Tempo; sun: Farbe zur Sonne
// (im Moor zum Mond) hin (lineares RGB) und Stärke, focus Bündelung; horizon: bis zu welcher Höhe der Himmel dunstig ist.
// rays (nur Hoch): Lichtstrahlen im Dunst (color lineares RGB, power Stärke, density 1/m, fall Abfall nach oben, sun
// Streuung zur Sonne hin, base in alle Richtungen; fake: Stärke der vorgetäuschten Bahnen an den Bäumen, auch auf
// Mittel, siehe Schacht in atmos.js). bloom: from ab dieser Helligkeit, knee weicher Übergang, power
// Stärke (alles nur Hoch); cover: wie stark ein Schein den Untergrund abdeckt – auf hellem Schnee nötig, damit er
// Farbe behält. grade: contrast, sat Sättigung, low/high Farbstich in Schatten und Lichtern, edge Randabdunklung (Hoch).
// deco: Baumarten mit Gewicht (w), Haine, verstreute Bäume, Waldrand; Orte (sites) mit Anzahl; hero: Ort, der im
// Titelbild hinter den Helden steht (mit freier Sicht dorthin).

const MAP_LOOKS = {
  // ---------- Grüne Hügel: Sommernachmittag (die ursprüngliche Welt, bleibt genau so) ----------
  hills: {
    // Pflanzen (pflanzen.js): Art, Würfel (nr), Gewicht (w), Farben, Eigenheiten (o). rand: welche den Waldrand bilden
    pflanzen: {
      baeume: [
        { art: 'eiche', nr: 1, w: 3, farben: { rinde: 0x2c231c, rindeHell: 0x5f4d3a, bruch: 0xa07c50, tief: 0x1c2c16, mittel: 0x47662a, hell: 0x8c9c42, akzent: 0xb9a545 }, o: { akzent: 0.05 } },
        { art: 'eiche', nr: 6, w: 2, farben: { rinde: 0x2f2620, rindeHell: 0x66543f, bruch: 0xa07c50, tief: 0x1d2e1a, mittel: 0x3f6030, hell: 0x7c9446, akzent: 0xb9a545 }, o: { stamm: 2.2, weit: 0.85, akzent: 0.04, kahl: 3 } },
        { art: 'tanne', nr: 2, w: 3, farben: { rinde: 0x281f1a, rindeHell: 0x55463a, tief: 0x13251b, mittel: 0x2c4f34, hell: 0x5b7d47 }, o: { luecken: 0.1 } },
        { art: 'tanne', nr: 5, w: 2.4, farben: { rinde: 0x2d2520, rindeHell: 0x62533f, tief: 0x15271c, mittel: 0x345335, hell: 0x6c8346 }, o: { hoehe: 6.1, breit: 1.55, luecken: 0.2, kahl: true, tot: 6 } },
      ],
      akzent: [
        { art: 'eiche', nr: 9, w: 1, farben: { rinde: 0x2a211c, rindeHell: 0x5d4a3a, bruch: 0xa07c50, tief: 0x33190f, mittel: 0x77431f, hell: 0xa9742f, akzent: 0xc89a40 }, o: { akzent: 0.08, luecken: 0.12, kahl: 3 } },
        { art: 'tot', nr: 3, w: 0.5, farben: { rinde: 0x2f2822, rindeHell: 0x6d5d4b, bruch: 0xa8875c, tief: 0x35250f, mittel: 0x7d5a26, hell: 0xb08a3a }, o: { laub: 0.4 } },
      ],
      buesche: [
        { art: 'busch', nr: 1, w: 3, farben: { rinde: 0x2c231c, rindeHell: 0x5f4d3a, tief: 0x1c2c16, mittel: 0x446228, hell: 0x829440, akzent: 0xb9a545 }, o: { akzent: 0.05, zweige: 3 } },
        { art: 'busch', nr: 4, w: 2, farben: { rinde: 0x2c231c, rindeHell: 0x5f4d3a, tief: 0x18291a, mittel: 0x365832, hell: 0x6b8a44 }, o: { teile: 3, laenge: 0.5, breite: 0.2, haengt: 0.3, zweige: 2 } },
        { art: 'farn', nr: 2, w: 3, farben: { tief: 0x16290f, mittel: 0x3c6128, hell: 0x7b9640 } },
      ],
    },
    ground: { own: null, rim: 20, wave: 9, peak: 0, path: [0.035, 30, 0.029, 38, 12], pathB: 0 },
    colors: {
      grassDeep: 0x3a5c2a, grassMid: 0x4f7a34, grassLight: 0x719240, grassShade: 0x2c4d27, grassSun: 0x8a9e48,
      dirtDark: 0x66503a, meadow: 0x7e904a, dirt: 0x8d7050, sand: 0xa8936a, lakeBed: 0x46523a, rock: 0x67645c, snow: 0xf4f7fb,
      snowY: 60, extra: null,
    },
    grass: { base: [[0.02, 0.055, 0.012], [0.032, 0.075, 0.014]], tip: [[0.13, 0.21, 0.04], [0.25, 0.29, 0.06]], light: 1, density: 1 },
    sky: { top: 0x2f5f94, mid: 0x86a9bd, bottom: 0xf2d09a, sun: [1.0, 0.74, 0.4], sunGlow: 1.25, moon: null, moonGlow: 0, stars: 0 },
    berge: { hoch: 0.27, zack: 0.6, schnee: 0.5, fern: 0x8f93ab, nah: 0x6d7d72 }, // Fernberge am Himmel: Gipfelhöhe, zackig 0…1, Schnee 0…1, Farbe der hinteren und vorderen Kette
    fog: { color: 0xd6bf98, near: 48, far: 180 },
    haze: { density: 0.02, fall: 0.3, max: 0.62, scale: 0.11, patch: 0.55, wind: 0.07, sun: [1.0, 0.7, 0.36, 0.8], focus: 4, horizon: 0.24 },
    rays: { color: [1.0, 0.86, 0.6], power: 2.4, density: 0.02, fall: 0.12, sun: 1.6, base: 0.45, fake: 0.34 }, bloom: { from: 1.15, knee: 0.5, power: 0.55, cover: 0.45 },
    grade: { contrast: 1.08, sat: 1.02, edge: 0.6, low: [0.94, 0.98, 1.06], high: [1.04, 1.0, 0.94] },
    sun: { dir: [0.74, 0.52, 0.42], color: 0xffc584, power: 4.1 },
    hemi: { sky: 0x9fb6de, ground: 0x4c3f28, power: 1.1 },
    surf: { durch: [0.5, 0.62, 0.06, 1], rand: [1.0, 0.8, 0.5, 1.15, 0.35], moos: [0x6f9a3c, 0.9] }, // Durchlicht: Farbe, Stärke (, Bäume mal); Randlicht: Farbe, Stärke, Anteil Himmel; Moos auf Fels (Hoch): Farbe, Deckung (surface.js)
    exposure: 1.2, clear: 0xd0b890,
    water: { shallow: [0.1, 0.33, 0.29], deep: [0.014, 0.085, 0.12], sky: [0.6, 0.58, 0.5], spec: [1.0, 0.82, 0.55], foam: [0.9, 0.88, 0.78], alpha: [0.55, 0.9], ice: 0, mirror: [0.36, 0.75, 1], caustics: [0.62, 0.66, 0.46] },
    clouds: { color: 0xffeed8, emissive: 0xe9cfae, glow: 0.62 }, cloudShade: 0.42,
    blob: [0.035, 0.045, 0.02],
    dust: [0.77, 0.68, 0.5], ring: 0xeadfc4,
    weather: null, mist: null, pools: null,
    deco: null, // eigener Erbauer (buildDecorationsProps / buildDecorationsShapes)
  },

  // ---------- Herbstwald: tiefe, warme Abendsonne, ockerfarbene Wiesen, Höfe und eine Mühle ----------
  autumn: {
    pflanzen: {
      baeume: [
        { art: 'eiche', nr: 3, w: 4, farben: { rinde: 0x211a1a, rindeHell: 0x524239, bruch: 0x9c7850, tief: 0x2e1411, mittel: 0x86401f, hell: 0xc2742e, akzent: 0xdca33c }, o: { akzent: 0.08, haengt: 0.6, wirr: 0.75, luecken: 0.12, kahl: 4 } },
        { art: 'eiche', nr: 8, w: 3, farben: { rinde: 0x261d1b, rindeHell: 0x5a493d, bruch: 0x9c7850, tief: 0x3a2610, mittel: 0x977026, hell: 0xcba444, akzent: 0xb0562a }, o: { stamm: 2.3, weit: 0.8, akzent: 0.1, haengt: 0.5, wirr: 0.7, luecken: 0.15, kahl: 3 } },
        { art: 'tot', nr: 4, w: 3, farben: { rinde: 0x201a1c, rindeHell: 0x54453f, bruch: 0x9c7850, tief: 0x2a0f14, mittel: 0x732728, hell: 0xad4a2f, akzent: 0xd0762e }, o: { laub: 0.55, aeste: 6, akzent: 0.08 } },
        { art: 'tanne', nr: 3, w: 1.6, farben: { rinde: 0x241c1b, rindeHell: 0x55463c, tief: 0x14201b, mittel: 0x33483a, hell: 0x66734a }, o: { luecken: 0.18, kahl: true, tot: 6 } },
      ],
      rand: [0, 1, 2, 0, 1, 3],
      buesche: [
        { art: 'busch', nr: 2, w: 3, farben: { rinde: 0x261d1b, rindeHell: 0x5a493d, tief: 0x33150f, mittel: 0x8a4222, hell: 0xbf7c34, akzent: 0xd8a63e }, o: { akzent: 0.08, zweige: 4, luecken: 0.12 } },
        { art: 'farn', nr: 3, w: 2, farben: { tief: 0x38260f, mittel: 0x8a672c, hell: 0xc4a352 } },
        { art: 'dorn', nr: 1, w: 2, farben: { rinde: 0x2a1e1e, rindeHell: 0x6a5149, tief: 0x33150f, mittel: 0x8a4222, hell: 0xbf7c34 }, o: { laub: 0.4 } },
      ],
    },
    ground: {
      own: [2.7, 0.037, 1.9, 0.043, 0.6, 1.25, 0.096, 2.4, 0.083, 1.9, 1.5, 0.027, 0.019, 2.2, 1.3, 0.024, 0.029, 0.8, 0.35],
      rim: 22, wave: 9, peak: 0, path: [0.031, 26, 0.034, 34, -18], pathB: 1,
    },
    colors: {
      grassDeep: 0x6d7354, grassMid: 0x8d8f69, grassLight: 0xaeaa80, grassShade: 0x5c654e, grassSun: 0xc2b588,
      dirtDark: 0x6a5a50, meadow: 0x9c8f64, dirt: 0x928070, sand: 0x9a835c, lakeBed: 0x46432e, rock: 0x625a58, snow: 0x9a8f7f,
      leafA: 0xa06a48, leafB: 0xbd9a62, snowY: 99, extra: 'leaves',
    },
    grass: { base: [[0.05, 0.042, 0.014], [0.075, 0.052, 0.016]], tip: [[0.27, 0.21, 0.07], [0.36, 0.28, 0.1]], light: 1, density: 0.85 },
    sky: { top: 0x2c2f5e, mid: 0x7a6a92, bottom: 0xf0a468, sun: [1.0, 0.5, 0.24], sunGlow: 1.5, moon: null, moonGlow: 0, stars: 0 },
    berge: { hoch: 0.22, zack: 0.25, schnee: 0, fern: 0x7d6c8e, nah: 0x5d4a5c },
    fog: { color: 0xb98a78, near: 40, far: 172 },
    haze: { density: 0.034, fall: 0.34, max: 0.72, scale: 0.12, patch: 0.65, wind: 0.05, sun: [1.0, 0.46, 0.2, 0.95], focus: 4, horizon: 0.26 },
    rays: { color: [1.0, 0.68, 0.36], power: 2.4, density: 0.024, fall: 0.1, sun: 1.8, base: 0.45, fake: 0.36 }, bloom: { from: 1.15, knee: 0.5, power: 0.6, cover: 0.45 },
    grade: { contrast: 1.08, sat: 1.02, edge: 0.7, low: [0.95, 0.94, 1.1], high: [1.03, 1.0, 0.94] },
    sun: { dir: [0.66, 0.38, 0.62], color: 0xffbd8a, power: 3.9 },
    hemi: { sky: 0xaaa4d8, ground: 0x4a3828, power: 1.25 },
    surf: { durch: [0.95, 0.42, 0.05, 1], rand: [1.0, 0.58, 0.26, 1.35, 0.3], moos: [0x9a8a34, 0.85], gegner: [1.12, 1.1, 1.1, 1.06] },
    exposure: 1.22, clear: 0xc08a70,
    water: { shallow: [0.12, 0.24, 0.22], deep: [0.02, 0.055, 0.1], sky: [0.75, 0.45, 0.36], spec: [1.0, 0.66, 0.4], foam: [0.9, 0.78, 0.68], alpha: [0.6, 0.92], ice: 0, mirror: [0.42, 0.75, 1], caustics: [0.62, 0.46, 0.26] },
    clouds: { color: 0xf2c4b0, emissive: 0xb07a86, glow: 0.55 }, cloudShade: 0.38,
    blob: [0.05, 0.03, 0.03],
    dust: [0.72, 0.56, 0.38], ring: 0xe2c79c,
    weather: { kind: 1, count: 110, colors: [0xe8742a, 0xc9461f, 0xf0b23a], size: 0.26 },
    mist: null, pools: null,
    deco: {
      seed: 4711,
      hero: { kind: 'farm', x: -6.7, z: -31, ry: 0.4 }, // im Titelbild hinter den Helden
      groves: 15, grovePer: [6, 12], scatter: 90, border: 200,
      bushes: 220,
      rocks: 80, stumps: 44, flowers: { n: 70, colors: [0xffd166, 0xff8a5a, 0xffffff] }, shrooms: 90,
      litter: { n: 260, colors: [0xd0602a, 0xb33a1e, 0xe29a35, 0x8f4a22] },
      reeds: 120, lilies: 40,
      sites: { farm: 4, mill: 2, ruin: 3, patch: 5 },
    },
  },

  // ---------- Geistermoor: Mondnacht, violett-blauer Bodennebel, Gräber, Krypten und Lichter ----------
  moor: {
    pflanzen: {
      baeume: [
        { art: 'tot', nr: 1, w: 3, farben: { rinde: 0x1b2327, rindeHell: 0x4c5d61, bruch: 0x8f9a86, tief: 0x19302f, mittel: 0x35574c, hell: 0x6b8a6e, leucht: 0x66f0a8 }, o: { moos: 0.55, schwamm: 5 } },
        { art: 'tot', nr: 7, w: 3, farben: { rinde: 0x20262b, rindeHell: 0x566468, bruch: 0x8f9a86, tief: 0x182e2b, mittel: 0x324f42, hell: 0x647f62 }, o: { aeste: 4, stamm: 2.4, dick: 1.25, moos: 0.75 } },
        { art: 'tot', nr: 12, w: 2, farben: { rinde: 0x1d2529, rindeHell: 0x52646a, bruch: 0x8f9a86, tief: 0x19302f, mittel: 0x35574c, hell: 0x6b8a6e, leucht: 0x66f0a8 }, o: { aeste: 6, stamm: 1.2, weit: 0.8, moos: 0.3, schwamm: 7 } },
        { art: 'tanne', nr: 4, w: 2.6, farben: { rinde: 0x1b2226, rindeHell: 0x47555a, tief: 0x0e2327, mittel: 0x234849, hell: 0x4e7c72 }, o: { luecken: 0.3, kahl: true, tot: 7, breit: 1.6 } },
      ],
      rand: [3, 3, 0, 1],
      buesche: [
        { art: 'dorn', nr: 2, w: 3, farben: { rinde: 0x1c2428, rindeHell: 0x55686e, tief: 0x15302f, mittel: 0x2d5049, hell: 0x567f6c }, o: { laub: 0.35 } },
        { art: 'farn', nr: 4, w: 3, farben: { tief: 0x102a2a, mittel: 0x264c46, hell: 0x4f7d6a } },
      ],
    },
    ground: {
      own: [1.7, 0.052, 0.4, 0.058, 2.1, 1.4, 0.128, 0.9, 0.118, 2.6, 1.2, 0.031, 0.026, 1.1, 1.0, 0.027, 0.036, 2.0, -0.7],
      rim: 16, wave: 7, peak: 0, path: [0.04, 24, 0.026, 30, 26], pathB: 1,
    },
    colors: {
      grassDeep: 0x21403a, grassMid: 0x2f5046, grassLight: 0x466552, grassShade: 0x1a332f, grassSun: 0x587060,
      dirtDark: 0x2e2c33, meadow: 0x3f4f5c, dirt: 0x4d4843, sand: 0x555a52, lakeBed: 0x1d2a28, rock: 0x535a66, snow: 0x535a66,
      bog: 0x141d1c, moss: 0x46604a, snowY: 99, extra: 'moor',
    },
    grass: { base: [[0.014, 0.042, 0.036], [0.024, 0.055, 0.046]], tip: [[0.07, 0.14, 0.13], [0.12, 0.18, 0.17]], light: 1, density: 0.7 },
    sky: { top: 0x070b1f, mid: 0x16294a, bottom: 0x2f5f6c, sun: [0.5, 0.75, 0.95], sunGlow: 0, moon: [0.3, 0.13, -0.945], moonGlow: 1, stars: 1 },
    berge: { hoch: 0.2, zack: 0.95, schnee: 0, fern: 0x1f3a52, nah: 0x122236 },
    fog: { color: 0x24464f, near: 26, far: 162 },
    haze: { density: 0.065, fall: 0.4, max: 0.76, scale: 0.13, patch: 0.75, wind: 0.09, sun: [0.22, 0.5, 0.55, 0.7], focus: 6, horizon: 0.26 },
    rays: { color: [0.34, 0.42, 0.85], power: 1.35, density: 0.03, fall: 0.14, sun: 1.4, base: 0.4, fake: 0.42 }, bloom: { from: 0.85, knee: 0.45, power: 0.85, cover: 0.15 },
    grade: { contrast: 1.08, sat: 1.06, edge: 0.75, low: [0.94, 0.99, 1.06], high: [1.02, 1.01, 0.97] },
    sun: { dir: [0.5, 0.72, 0.48], color: 0xa9c8e8, power: 2.4 },
    hemi: { sky: 0x6f98c4, ground: 0x24302e, power: 1.45 },
    surf: { durch: [0.22, 0.42, 0.4, 0.9, 12], rand: [0.36, 0.86, 0.95, 1.1, 0.5], moos: [0x4d7a5e, 0.85] },
    exposure: 1.38, clear: 0x16294a,
    water: { shallow: [0.05, 0.13, 0.1], deep: [0.008, 0.02, 0.025], sky: [0.14, 0.26, 0.32], spec: [0.8, 0.95, 1.0], foam: [0.4, 0.62, 0.55], alpha: [0.75, 0.95], ice: 0, mirror: [0.55, 0.6, 0.8, 0.55], caustics: [0.07, 0.1, 0.19] },
    clouds: { color: 0x42586e, emissive: 0x1f3346, glow: 0.6 }, cloudShade: 0,
    blob: [0.01, 0.02, 0.03],
    rauch: [0.72, 0.5, 2.1], // dünner, kürzer und heller: sonst bleibt im Dunkeln ein schwarzer Fleck stehen
    dust: [0.42, 0.42, 0.58], ring: 0x8f8fc0,
    tritt: { farbe: [0.1, 0.1, 0.12], deck: 0.5, relief: 2, dauer: 11 }, // Fußspuren (effekte.js)
    weather: { kind: 2, count: 70, colors: [0xc8ff6a, 0x9dff8a, 0xfff07a], size: 0.42 },
    mist: { color: [0.26, 0.46, 0.5], alpha: 0.2, count: 34 },
    pools: { color: [1.0, 0.55, 0.22], player: [0.22, 0.22, 0.3] },
    deco: {
      seed: 1313,
      hero: { kind: 'crypt', x: -3, z: -46, ry: 0 },
      groves: 14, grovePer: [5, 10], scatter: 85, border: 220,
      bushes: 150,
      rocks: 80, stumps: 50, flowers: null, shrooms: 110, glowShrooms: true,
      litter: null,
      reeds: 170, lilies: 30,
      sites: { crypt: 3, graves: 7, ruin: 4, torches: 14, skull: 2 },
    },
  },

  // ---------- Frostgipfel: Schnee, Berge, zugefrorene Seen und Schneefall ----------
  frost: {
    pflanzen: {
      baeume: [
        { art: 'tanne', nr: 6, w: 4, farben: { rinde: 0x2a2a31, rindeHell: 0x5c5c68, tief: 0x122436, mittel: 0x28475b, hell: 0x52768a, schnee: 0xe4ecf7 }, o: { luecken: 0.08 } },
        { art: 'tanne', nr: 9, w: 3, farben: { rinde: 0x2a2a31, rindeHell: 0x5c5c68, tief: 0x142839, mittel: 0x2d4d5c, hell: 0x5a7d8a, schnee: 0xe4ecf7 }, o: { hoehe: 6.2, breit: 1.5, luecken: 0.18, kahl: true } },
        { art: 'tot', nr: 5, w: 1.4, farben: { rinde: 0x292d38, rindeHell: 0x687086, bruch: 0xb9c4d6, auf: 0xdfe8f5, eis: 0xa9d4f0 }, o: { zapfen: 0.45 } },
      ],
      rand: [0, 0, 1, 1],
      buesche: [
        { art: 'tanne', nr: 11, w: 3, farben: { rinde: 0x2a2a31, rindeHell: 0x5c5c68, tief: 0x142839, mittel: 0x2d4d5c, hell: 0x5a7d8a, schnee: 0xe4ecf7 }, o: { hoehe: 1.5, breit: 0.9, etagen: 3, tot: 0, ab: 0.14 } },
        { art: 'dorn', nr: 3, w: 2, farben: { rinde: 0x343b4a, rindeHell: 0x9fb2cc }, o: { laub: 0 } },
      ],
    },
    ground: {
      own: [3.4, 0.034, 2.8, 0.039, 1.2, 1.4, 0.085, 0.3, 0.075, 1.4, 1.9, 0.021, 0.025, 3.1, 1.5, 0.018, 0.027, 2.5, 0.2],
      rim: 26, peak: 26, lake: 0.016, path: [0.033, 28, 0.03, 36, 4], pathB: 1,
    },
    colors: {
      grassDeep: 0x92a6bf, grassMid: 0xa5b6cc, grassLight: 0xbac8da, grassShade: 0x7a8fac, grassSun: 0xcdd9e6,
      dirtDark: 0x666e7b, meadow: 0xadbcd0, dirt: 0x7d818c, sand: 0xa3b2c4, lakeBed: 0x5d7690, rock: 0x454e5c, snow: 0xe6eef7,
      snowY: 7, extra: 'frost',
    },
    grass: { base: [[0.3, 0.38, 0.5], [0.36, 0.44, 0.56]], tip: [[0.24, 0.2, 0.13], [0.32, 0.27, 0.17]], light: 0.95, density: 0.35 },
    sky: { top: 0x284f86, mid: 0x6d94bf, bottom: 0xc3d4e6, sun: [1.0, 0.92, 0.82], sunGlow: 0.8, moon: null, moonGlow: 0, stars: 0 },
    berge: { hoch: 0.32, zack: 0.9, schnee: 1, fern: 0x7f9cc6, nah: 0x5f7fae },
    fog: { color: 0xb3c6dc, near: 42, far: 172 },
    geist: 0x8fa6ff, // weiße Geister wären auf Schnee kaum zu sehen
    haze: { density: 0.02, fall: 0.22, max: 0.66, scale: 0.1, patch: 0.65, wind: 0.14, sun: [0.86, 0.9, 1.0, 0.35], focus: 6, horizon: 0.26 },
    rays: { color: [0.86, 0.93, 1.0], power: 1.7, density: 0.02, fall: 0.12, sun: 1.6, base: 0.4, fake: 0.5 }, bloom: { from: 1.35, knee: 0.5, power: 0.5, cover: 0.8 },
    grade: { contrast: 1.14, sat: 1.1, edge: 0.6, low: [0.95, 0.98, 1.06], high: [1.0, 1.0, 1.01] },
    sun: { dir: [0.6, 0.5, 0.6], color: 0xffe6cf, power: 3.4 },
    hemi: { sky: 0xa2b9e2, ground: 0x66758c, power: 1.05 },
    surf: { durch: [0.4, 0.62, 0.45, 0.8], rand: [0.5, 0.76, 1.0, 0.55, 0.15], moos: [0xdfe9f4, 1], gegner: [0.42, 0.5, 0.64, 1.25] },
    exposure: 1.1, clear: 0xa9c0da,
    water: { shallow: [0.34, 0.52, 0.68], deep: [0.1, 0.22, 0.38], sky: [0.6, 0.74, 0.9], spec: [1.0, 0.96, 0.9], foam: [0.85, 0.92, 1.0], alpha: [0.92, 0.97], ice: 1, mirror: [0.26, 0.6, 0.5], caustics: null },
    clouds: { color: 0xdfe8f4, emissive: 0xaebfd6, glow: 0.7 }, cloudShade: 0.4,
    blob: [0.06, 0.09, 0.17],
    dust: [0.93, 0.95, 1.0], ring: 0xf2f6ff,
    tritt: { farbe: [0.6, 0.7, 0.86], deck: 0.6, relief: 2.8, dauer: 16 },
    weather: { kind: 3, count: 120, colors: [0xffffff, 0xeef4ff, 0xdde9ff], size: 0.13 },
    mist: null,
    pools: { color: [1.0, 0.6, 0.28], player: null },
    deco: {
      seed: 2626,
      hero: { kind: 'camp', x: 5, z: -34, ry: 0.2 },
      groves: 18, grovePer: [6, 14], scatter: 90, border: 320,
      bushes: 110,
      rocks: 110, stumps: 30, flowers: null, shrooms: 0,
      litter: null,
      reeds: 0, lilies: 0,
      sites: { camp: 4, ruin: 3, crystals: 9 },
    },
  },
};
