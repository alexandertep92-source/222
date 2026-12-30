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
    ground: { own: null, rim: 20, wave: 9, peak: 0, path: [0.035, 30, 0.029, 38, 12], pathB: 0 },
    colors: {
      grassDeep: 0x3f8f34, grassMid: 0x5cad3f, grassLight: 0x92cc55, grassShade: 0x2f7a32, grassSun: 0xa6d65e,
      dirtDark: 0x9a7448, meadow: 0xb8cf5c, dirt: 0xc59a62, sand: 0xe2cf96, lakeBed: 0x6f8a5a, rock: 0x8f8a7e, snow: 0xf4f7fb,
      snowY: 60, extra: null,
    },
    grass: { base: [[0.035, 0.14, 0.02], [0.06, 0.2, 0.025]], tip: [[0.15, 0.4, 0.05], [0.28, 0.5, 0.07]], light: 1, density: 1 },
    sky: { top: 0x1f6fd6, mid: 0x6db8f2, bottom: 0xcbe8fb, sun: [1.0, 0.93, 0.75], sunGlow: 1, moon: null, moonGlow: 0, stars: 0 },
    berge: { hoch: 0.27, zack: 0.6, schnee: 0.8, fern: 0x8db3dd, nah: 0x7fb0a8 }, // Fernberge am Himmel: Gipfelhöhe, zackig 0…1, Schnee 0…1, Farbe der hinteren und vorderen Kette
    fog: { color: 0xd2e5ef, near: 55, far: 185 },
    haze: { density: 0.015, fall: 0.3, max: 0.6, scale: 0.11, patch: 0.55, wind: 0.07, sun: [1.0, 0.9, 0.7, 0.6], focus: 5, horizon: 0.24 },
    rays: { color: [1.0, 0.86, 0.6], power: 2.4, density: 0.02, fall: 0.12, sun: 1.6, base: 0.45, fake: 0.62 }, bloom: { from: 1.15, knee: 0.5, power: 0.55, cover: 0.45 },
    grade: { contrast: 1.05, sat: 1.08, edge: 0.5, low: [0.97, 0.99, 1.05], high: [1.02, 1.0, 0.97] },
    sun: { dir: [0.55, 0.75, 0.36], color: 0xffdcaa, power: 3.7 },
    hemi: { sky: 0xb8d6ff, ground: 0x62513a, power: 1.05 },
    surf: { durch: [0.5, 0.62, 0.06, 1], rand: [1.0, 0.93, 0.78, 1.5, 0.35], moos: [0x6f9a3c, 0.9] }, // Durchlicht: Farbe, Stärke (, Bäume mal); Randlicht: Farbe, Stärke, Anteil Himmel; Moos auf Fels (Hoch): Farbe, Deckung (surface.js)
    exposure: 1.05, clear: 0x9fd6ff,
    water: { shallow: [0.12, 0.62, 0.62], deep: [0.02, 0.17, 0.34], sky: [0.42, 0.66, 0.9], spec: [1.0, 0.92, 0.75], foam: [0.95, 0.98, 1.0], alpha: [0.55, 0.9], ice: 0, mirror: [0.36, 0.75, 1], caustics: [0.62, 0.66, 0.46] },
    clouds: { color: 0xffffff, emissive: 0xdfeaf6, glow: 0.8 }, cloudShade: 0.42,
    blob: [0.06, 0.08, 0.04],
    dust: [0.77, 0.68, 0.5], ring: 0xeadfc4,
    weather: null, mist: null, pools: null,
    deco: null, // eigener Erbauer (buildDecorationsProps / buildDecorationsShapes)
  },

  // ---------- Herbstwald: tiefe, warme Abendsonne, ockerfarbene Wiesen, Höfe und eine Mühle ----------
  autumn: {
    ground: {
      own: [2.7, 0.037, 1.9, 0.043, 0.6, 1.25, 0.096, 2.4, 0.083, 1.9, 1.5, 0.027, 0.019, 2.2, 1.3, 0.024, 0.029, 0.8, 0.35],
      rim: 22, wave: 9, peak: 0, path: [0.031, 26, 0.034, 34, -18], pathB: 1,
    },
    colors: {
      grassDeep: 0x6f8a32, grassMid: 0x9d9a3e, grassLight: 0xc9ac52, grassShade: 0x5e7030, grassSun: 0xdcb862,
      dirtDark: 0x8c5a35, meadow: 0xd2913f, dirt: 0xb98450, sand: 0xd9c08a, lakeBed: 0x6a6440, rock: 0x8e8378, snow: 0x9a8f7f,
      snowY: 99, extra: 'leaves',
    },
    grass: { base: [[0.11, 0.1, 0.02], [0.16, 0.12, 0.025]], tip: [[0.5, 0.36, 0.08], [0.62, 0.48, 0.13]], light: 1, density: 0.85 },
    sky: { top: 0x4a74b8, mid: 0x96b4d6, bottom: 0xf3d3a0, sun: [1.0, 0.66, 0.36], sunGlow: 1.3, moon: null, moonGlow: 0, stars: 0 },
    berge: { hoch: 0.22, zack: 0.25, schnee: 0, fern: 0xb7a6b8, nah: 0xb08a6c },
    fog: { color: 0xeed2a2, near: 48, far: 180 },
    haze: { density: 0.024, fall: 0.28, max: 0.7, scale: 0.12, patch: 0.6, wind: 0.05, sun: [1.0, 0.6, 0.26, 0.85], focus: 4, horizon: 0.26 },
    rays: { color: [1.0, 0.68, 0.36], power: 2.4, density: 0.024, fall: 0.1, sun: 1.8, base: 0.45, fake: 0.62 }, bloom: { from: 1.15, knee: 0.5, power: 0.6, cover: 0.45 },
    grade: { contrast: 1.05, sat: 1.05, edge: 0.55, low: [0.97, 0.97, 1.06], high: [1.03, 1.0, 0.95] },
    sun: { dir: [0.66, 0.42, 0.62], color: 0xffbf7a, power: 3.5 },
    hemi: { sky: 0xc4cde0, ground: 0x6e4a2a, power: 1.05 },
    surf: { durch: [0.95, 0.42, 0.05, 1], rand: [1.0, 0.74, 0.36, 1.7, 0.3], moos: [0x9a8a34, 0.85] },
    exposure: 1.05, clear: 0xe8c99a,
    water: { shallow: [0.16, 0.42, 0.36], deep: [0.03, 0.12, 0.18], sky: [0.85, 0.66, 0.45], spec: [1.0, 0.78, 0.5], foam: [0.98, 0.93, 0.82], alpha: [0.6, 0.92], ice: 0, mirror: [0.42, 0.75, 1], caustics: [0.62, 0.46, 0.26] },
    clouds: { color: 0xfff6ea, emissive: 0xf6d6ae, glow: 0.7 }, cloudShade: 0.38,
    blob: [0.09, 0.06, 0.03],
    dust: [0.72, 0.56, 0.38], ring: 0xe2c79c,
    weather: { kind: 1, count: 110, colors: [0xe8742a, 0xc9461f, 0xf0b23a], size: 0.26 },
    mist: null, pools: null,
    deco: {
      seed: 4711,
      hero: { kind: 'farm', x: -6.7, z: -31, ry: 0.4 }, // im Titelbild hinter den Helden
      trees: [
        { key: 'pineAutumn', s: 0.95, w: 4 }, { key: 'pineAutumnY', s: 1.15, w: 3 },
        { key: 'pine', s: 4.2, w: 3, paint: 'red' }, { key: 'pineRound', s: 4.0, w: 3, paint: 'orange' },
        { key: 'pineRound', s: 4.0, w: 2, paint: 'gold' }, { key: 'pine', s: 4.2, w: 1.5 },
      ],
      groves: 15, grovePer: [6, 12], scatter: 90, border: 200, borderMix: [0, 1, 2, 3, 4, 5],
      bushes: { n: 220, colors: [0xb4542a, 0xd4762e, 0x9a3b22, 0xe5a33e] },
      rocks: 80, stumps: 44, flowers: { n: 70, colors: [0xffd166, 0xff8a5a, 0xffffff] }, shrooms: 90,
      litter: { n: 260, colors: [0xd0602a, 0xb33a1e, 0xe29a35, 0x8f4a22] },
      reeds: 120, lilies: 40,
      sites: { farm: 4, mill: 2, ruin: 3, patch: 5 },
    },
  },

  // ---------- Geistermoor: Mondnacht, violett-blauer Bodennebel, Gräber, Krypten und Lichter ----------
  moor: {
    ground: {
      own: [1.7, 0.052, 0.4, 0.058, 2.1, 1.4, 0.128, 0.9, 0.118, 2.6, 1.2, 0.031, 0.026, 1.1, 1.0, 0.027, 0.036, 2.0, -0.7],
      rim: 16, wave: 7, peak: 0, path: [0.04, 24, 0.026, 30, 26], pathB: 1,
    },
    colors: {
      grassDeep: 0x2f5446, grassMid: 0x41664d, grassLight: 0x5d7d58, grassShade: 0x274639, grassSun: 0x6e875f,
      dirtDark: 0x4a3d4c, meadow: 0x6c5d84, dirt: 0x75665a, sand: 0x6a6656, lakeBed: 0x29312f, rock: 0x6b6d7c, snow: 0x6b6d7c,
      snowY: 99, extra: 'moor',
    },
    grass: { base: [[0.02, 0.05, 0.05], [0.035, 0.065, 0.06]], tip: [[0.1, 0.16, 0.15], [0.16, 0.2, 0.2]], light: 1, density: 0.7 },
    sky: { top: 0x0b0d2b, mid: 0x262a5c, bottom: 0x4b4a80, sun: [0.6, 0.65, 1.0], sunGlow: 0, moon: [0.3, 0.13, -0.945], moonGlow: 1, stars: 1 },
    berge: { hoch: 0.2, zack: 0.95, schnee: 0, fern: 0x2b2e62, nah: 0x1c1e48 },
    fog: { color: 0x3b3b6c, near: 28, far: 165 },
    haze: { density: 0.06, fall: 0.4, max: 0.75, scale: 0.13, patch: 0.75, wind: 0.09, sun: [0.3, 0.33, 0.62, 0.7], focus: 6, horizon: 0.26 },
    rays: { color: [0.34, 0.42, 0.85], power: 1.35, density: 0.03, fall: 0.14, sun: 1.4, base: 0.4, fake: 0.42 }, bloom: { from: 0.85, knee: 0.45, power: 0.85, cover: 0.15 },
    grade: { contrast: 1.06, sat: 1.1, edge: 0.7, low: [0.95, 0.97, 1.08], high: [1.02, 1.01, 0.98] },
    sun: { dir: [0.5, 0.72, 0.48], color: 0xa8b4ff, power: 2.3 },
    hemi: { sky: 0x8b95e0, ground: 0x3a3352, power: 1.45 },
    surf: { durch: [0.22, 0.42, 0.4, 0.9, 12], rand: [0.5, 0.68, 1.0, 1.5, 0.6], moos: [0x4d7a5e, 0.85] },
    exposure: 1.18, clear: 0x262a5c,
    water: { shallow: [0.05, 0.1, 0.12], deep: [0.008, 0.015, 0.04], sky: [0.2, 0.2, 0.42], spec: [0.85, 0.9, 1.0], foam: [0.45, 0.5, 0.7], alpha: [0.75, 0.95], ice: 0, mirror: [0.55, 0.6, 0.8, 0.55], caustics: [0.07, 0.1, 0.19] },
    clouds: { color: 0x5a5a88, emissive: 0x2c2c58, glow: 0.6 }, cloudShade: 0,
    blob: [0.02, 0.02, 0.06],
    dust: [0.42, 0.42, 0.58], ring: 0x8f8fc0,
    tritt: { farbe: [0.1, 0.1, 0.12], deck: 0.5, relief: 2, dauer: 11 }, // Fußspuren (effekte.js)
    weather: { kind: 2, count: 70, colors: [0xc8ff6a, 0x9dff8a, 0xfff07a], size: 0.42 },
    mist: { color: [0.36, 0.36, 0.66], alpha: 0.2, count: 34 },
    pools: { color: [1.0, 0.55, 0.22], player: [0.22, 0.22, 0.3] },
    deco: {
      seed: 1313,
      hero: { kind: 'crypt', x: -3, z: -46, ry: 0 },
      trees: [
        { key: 'deadTree', s: 1.05, w: 3 }, { key: 'deadTreeB', s: 1.1, w: 3 }, { key: 'deadTreeS', s: 1.25, w: 2 },
        { key: 'pine', s: 4.2, w: 3, paint: 'night' }, { key: 'pineRound', s: 4.0, w: 1.5, paint: 'night' },
      ],
      groves: 14, grovePer: [5, 10], scatter: 85, border: 220, borderMix: [3, 3, 4, 0, 1],
      bushes: { n: 150, colors: [0x2d4a48, 0x3a5a55, 0x274040, 0x4b4a66] },
      rocks: 80, stumps: 50, flowers: null, shrooms: 110, glowShrooms: true,
      litter: null,
      reeds: 170, lilies: 30,
      sites: { crypt: 3, graves: 7, ruin: 4, torches: 14, skull: 2 },
    },
  },

  // ---------- Frostgipfel: Schnee, Berge, zugefrorene Seen und Schneefall ----------
  frost: {
    ground: {
      own: [3.4, 0.034, 2.8, 0.039, 1.2, 1.4, 0.085, 0.3, 0.075, 1.4, 1.9, 0.021, 0.025, 3.1, 1.5, 0.018, 0.027, 2.5, 0.2],
      rim: 26, peak: 26, lake: 0.016, path: [0.033, 28, 0.03, 36, 4], pathB: 1,
    },
    colors: {
      grassDeep: 0xc4d0de, grassMid: 0xd6e0ea, grassLight: 0xe6edf4, grassShade: 0xaebdd2, grassSun: 0xf2f6fa,
      dirtDark: 0x8d929a, meadow: 0xdde6ef, dirt: 0xb6b2ab, sand: 0xd2dce6, lakeBed: 0x7e93a8, rock: 0x6f7886, snow: 0xf7fafd,
      snowY: 7, extra: 'frost',
    },
    grass: { base: [[0.42, 0.48, 0.56], [0.5, 0.56, 0.62]], tip: [[0.36, 0.3, 0.16], [0.46, 0.4, 0.22]], light: 0.95, density: 0.35 },
    sky: { top: 0x3e74bd, mid: 0x93bce4, bottom: 0xdfeaf5, sun: [1.0, 0.96, 0.88], sunGlow: 0.9, moon: null, moonGlow: 0, stars: 0 },
    berge: { hoch: 0.32, zack: 0.9, schnee: 1, fern: 0x9fbbe0, nah: 0x86a6cf },
    fog: { color: 0xdbe5ef, near: 50, far: 185 },
    geist: 0x8fa6ff, // weiße Geister wären auf Schnee kaum zu sehen
    haze: { density: 0.014, fall: 0.22, max: 0.65, scale: 0.1, patch: 0.6, wind: 0.12, sun: [0.95, 0.97, 1.0, 0.35], focus: 6, horizon: 0.26 },
    rays: { color: [0.86, 0.93, 1.0], power: 1.7, density: 0.02, fall: 0.12, sun: 1.6, base: 0.4, fake: 0.5 }, bloom: { from: 1.35, knee: 0.5, power: 0.5, cover: 0.8 },
    grade: { contrast: 1.14, sat: 1.13, edge: 0.45, low: [0.92, 0.98, 1.08], high: [0.99, 1.0, 1.02] },
    sun: { dir: [0.5, 0.62, 0.6], color: 0xffefd8, power: 3.7 },
    hemi: { sky: 0xaac6ff, ground: 0x7d8ea6, power: 1.0 },
    surf: { durch: [0.4, 0.62, 0.45, 0.8], rand: [0.72, 0.9, 1.0, 1.4, 0.35], moos: [0xf2f7fd, 1] },
    exposure: 1.14, clear: 0xc8dcf0,
    water: { shallow: [0.5, 0.68, 0.8], deep: [0.18, 0.34, 0.52], sky: [0.75, 0.85, 0.95], spec: [1.0, 0.98, 0.92], foam: [0.92, 0.95, 1.0], alpha: [0.92, 0.97], ice: 1, mirror: [0.26, 0.6, 0.5], caustics: null },
    clouds: { color: 0xf7faff, emissive: 0xdde8f5, glow: 0.78 }, cloudShade: 0.36,
    blob: [0.1, 0.14, 0.24],
    dust: [0.93, 0.95, 1.0], ring: 0xf2f6ff,
    tritt: { farbe: [0.6, 0.7, 0.86], deck: 0.6, relief: 2.8, dauer: 16 },
    weather: { kind: 3, count: 120, colors: [0xffffff, 0xeef4ff, 0xdde9ff], size: 0.13 },
    mist: null,
    pools: { color: [1.0, 0.6, 0.28], player: null },
    deco: {
      seed: 2626,
      hero: { kind: 'camp', x: 5, z: -34, ry: 0.2 },
      trees: [
        { key: 'pine', s: 4.2, w: 6, paint: 'snow' }, { key: 'pineRound', s: 4.0, w: 2, paint: 'snow' },
        { key: 'deadTreeB', s: 1.1, w: 1, paint: 'frost' },
      ],
      groves: 18, grovePer: [6, 14], scatter: 90, border: 320, borderMix: [0, 0, 0, 1],
      bushes: { n: 110, colors: [0x3f6f5a, 0x4f7f68, 0x2f5c4c, 0x6a8f7c], snow: true },
      rocks: 110, stumps: 30, flowers: null, shrooms: 0,
      litter: null,
      reeds: 0, lilies: 0,
      sites: { camp: 4, ruin: 3, crystals: 9 },
    },
  },
};
