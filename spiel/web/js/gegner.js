'use strict';
// Arschhero – Aussehen und Bewegung der Gegner. Spielwerte und Nachschub je Karte stehen in data.js (ENEMIES, MAPS.horde), die
// Figuren in assets/formen_<karte>.js (gebaut in tools/formen).
//
// Zwei Bauarten:
// 1) mit Skelett (lauf gesetzt): Clips aus dem Paket anim_skel. lauf (Beine), stil (Oberkörper dazu, laufstil.js), hieb (Nahkampf), zauber (Schuss, Wurf, Heilung), block,
//    tod; mass: Größe des Modells. Sie sterben und jubeln mit eigenen Bewegungen.
// 2) aus Teilen (Beine, Flügel, Kiefer …), bewegt im Shader (js/crowd.js). art: lauf (Beine), huepf (Schleime), flatter
//    (Flügel), schweb (Geister), schwarm (Irrlichter), truhe (Mimik) · gang: [Schrittlänge je Zyklus (m), Auf und Ab,
//    Watscheln] · takt: Tempo der Flügel oder Schleier in Bogenmaß je Sekunde [ruhig, dazu in Bewegung].
// Für beide: farbe der Brocken beim Platzen · klecks: Größe des Flecks am Boden · rauch: Farbe der Wolke beim Verschwinden ·
// licht: Leuchtpunkt { p: [x, y, z] im Modell (ohne p: Stab- oder Waffenspitze), g: Größe, f: [r, g, b], k: Stärke, a:
// Zuwachs bei einer Aktion } · geist: durchscheinend · zerfaellt: löst sich wie ein Elite-Gegner auf.
const ENEMY_LOOK = {
  // ---------- Grüne Hügel ----------
  slime: { art: 'huepf', gang: [1.7, 0.34], farbe: 0xa8b81e, klecks: 1 },
  goblin: { lauf: 'Running_C', stil: 'huschen', hieb: '1H_Melee_Attack_Chop', mass: 1.1, farbe: 0x5e6b2e, klecks: 0.55 },
  hornet: { art: 'flatter', takt: [40, 6], farbe: 0xc88a1c, klecks: 0.6 },
  sapper: { lauf: 'Running_A', stil: 'huschen', hieb: 'Unarmed_Melee_Attack_Punch_A', mass: 1.08, farbe: 0x7a4a2a, licht: { g: 0.5, f: [1, 0.62, 0.2], k: 0.8, a: 0.5 } },
  spitter: { gang: [1.2, 0.08, 0.1], farbe: 0x5c7c2e, klecks: 0.9 },
  bigSlime: { art: 'huepf', gang: [2.4, 0.42], farbe: 0x98a81c, klecks: 1.1 },
  kobold: { lauf: 'Running_A', stil: 'dolche', hieb: 'Dualwield_Melee_Attack_Slice', mass: 1.04, farbe: 0x4a3a52, klecks: 0.5, rauch: 0x4b5a3a },
  bull: { gang: [2.1, 0.09, 0.04], farbe: 0x3f2b22, klecks: 0.6 },
  golem: { lauf: 'Walking_A', stil: 'schwer', hieb: 'Unarmed_Melee_Attack_Punch_A', mass: 1.36, farbe: 0x76726a, zerfaellt: true },
  shaman: { lauf: 'Walking_A', stil: 'stab', hieb: '1H_Melee_Attack_Chop', zauber: 'Spellcast_Raise', mass: 1.08, farbe: 0x5e6b2e, licht: { g: 1.3, f: [0.45, 1, 0.35], k: 0.55, a: 0.9 } },
  troll: { lauf: 'Walking_A', stil: 'schwer', hieb: 'Unarmed_Melee_Attack_Punch_A', zauber: 'Throw', mass: 1.55, farbe: 0x5a6a44, zerfaellt: true },
  orcShield: { lauf: 'Running_C', stil: 'schild', hieb: '1H_Melee_Attack_Chop', block: 'Block_Hit', mass: 1.12, farbe: 0x4e5a34 },
  orc: { lauf: 'Running_A', stil: 'schulter', hieb: '2H_Melee_Attack_Chop', mass: 1.18, farbe: 0x4e5a34, klecks: 0.6 },

  // ---------- Herbstwald ----------
  rootling: { gang: [0.95, 0.07, 0.14], farbe: 0x72502f },
  wolf: { gang: [1.9, 0.1, 0.03], farbe: 0x5a3a28, klecks: 0.5 },
  raven: { art: 'flatter', takt: [11, 5], farbe: 0x1d1a22 },
  spider: { gang: [1.1, 0.04, 0.04], farbe: 0x6a7a2a, klecks: 0.9 },
  bomber: { gang: [0.95, 0.08, 0.16], farbe: 0xa08a5e, klecks: 0.7, licht: { p: [0, 1.35, 0.05], g: 0.8, f: [1, 0.6, 0.2], k: 0.55, a: 0.8 } },
  boar: { gang: [1.6, 0.08, 0.04], farbe: 0x5c3e2c, klecks: 0.6 },
  hedgehog: { gang: [1.0, 0.05, 0.08], farbe: 0x4a382c },
  pumpkin: { art: 'schweb', takt: [3.2, 2], farbe: 0xb8561a, klecks: 0.8, licht: { p: [0, 1.0, 0.3], g: 1.9, f: [1, 0.55, 0.15], k: 0.42, a: 0.9 } },
  beetle: { gang: [1.2, 0.04, 0.05], farbe: 0x6e2c16, klecks: 0.9 },
  scarecrow: { lauf: 'Walking_D_Skeletons', stil: 'greifen', hieb: '1H_Melee_Attack_Slice_Diagonal', zauber: 'Throw', mass: 1.0, farbe: 0xb89a5a, licht: { g: 1.4, f: [1, 0.55, 0.15], k: 0.5, a: 0.8 } },
  druid: { lauf: 'Walking_A', stil: 'stab', hieb: '1H_Melee_Attack_Chop', zauber: 'Spellcast_Raise', mass: 1.0, farbe: 0x5a4a2e, licht: { g: 1.3, f: [1, 0.66, 0.2], k: 0.55, a: 0.9 } },
  treant: { lauf: 'Walking_A', stil: 'schwer', hieb: 'Unarmed_Melee_Attack_Punch_A', mass: 1.35, farbe: 0x5a4028, zerfaellt: true },
  bear: { gang: [2.0, 0.09, 0.05], farbe: 0x553c2c, klecks: 0.7, zerfaellt: true },

  // ---------- Geistermoor ----------
  crawler: { gang: [0.8, 0.05, 0.1], farbe: 0xb8a878 },
  skeleton: { lauf: 'Running_C', stil: 'klinge', hieb: '1H_Melee_Attack_Chop', tod: 'Death_C_Skeletons', mass: 1.0, farbe: 0xcbbb90 },
  wisp: { art: 'schwarm', takt: [7, 0], farbe: 0x6dffb0, licht: { p: [0, 0.35, 0], g: 1.7, f: [0.3, 1, 0.62], k: 0.5, a: 0 } },
  bat: { art: 'flatter', takt: [15, 4], farbe: 0x3a2a3a, klecks: 0.4 },
  toad: { art: 'huepf', gang: [1.9, 0.3], farbe: 0x6a7a34, klecks: 0.9 },
  shade: { art: 'schweb', takt: [3.6, 2], farbe: 0x3a4a5a, geist: 0.78, rauch: 0x2e4a4a },
  zombie: { lauf: 'Walking_D_Skeletons', stil: 'greifen', hieb: 'Unarmed_Melee_Attack_Punch_A', mass: 1.0, farbe: 0x5a6a4a, klecks: 0.9 },
  nightmare: { gang: [2.2, 0.1, 0.03], farbe: 0x2a2430, licht: { p: [0, 1.3, 0.2], g: 1.6, f: [0.3, 1, 0.6], k: 0.3, a: 0.5 } },
  bogSlime: { art: 'huepf', gang: [2.0, 0.36], farbe: 0x4f7a2a, klecks: 1.1, licht: { p: [0, 0.8, 0], g: 2.2, f: [0.35, 1, 0.3], k: 0.3, a: 0 } },
  ghost: { art: 'schweb', takt: [3.2, 1.5], farbe: 0x9fd8c8, geist: 0.8 },
  necromancer: { lauf: 'Walking_A', stil: 'stab', hieb: '1H_Melee_Attack_Chop', zauber: 'Spellcast_Raise', tod: 'Death_C_Skeletons', mass: 1.0, farbe: 0x2e2838, licht: { g: 1.4, f: [0.4, 1, 0.55], k: 0.55, a: 1.0 } },
  shieldBearer: { lauf: 'Running_C', stil: 'schild', hieb: '1H_Melee_Attack_Chop', block: 'Block_Hit', tod: 'Death_C_Skeletons', mass: 1.1, farbe: 0x55585e },
  darkKnight: { lauf: 'Running_C', stil: 'grossschwert', hieb: '1H_Melee_Attack_Slice_Diagonal', tod: 'Death_A', mass: 1.15, farbe: 0x2e2a38, zerfaellt: true },

  // ---------- Frostgipfel ----------
  frostling: { gang: [0.9, 0.06, 0.12], farbe: 0x9fd4ee },
  snowWolf: { gang: [1.9, 0.1, 0.03], farbe: 0xb8c8d8 },
  drake: { art: 'flatter', takt: [9, 4], farbe: 0x5a8ab8 },
  frost: { lauf: 'Walking_A', stil: 'stab', hieb: '1H_Melee_Attack_Chop', zauber: 'Spellcast_Shoot', mass: 1.05, farbe: 0x7fb4d8, licht: { g: 1.1, f: [0.5, 0.88, 1], k: 0.5, a: 0.9 } },
  icicle: { gang: [0.9, 0.08, 0.14], farbe: 0xaee4ff, licht: { p: [0, 1.1, 0.05], g: 0.8, f: [0.5, 0.88, 1], k: 0.5, a: 0.8 } },
  iceSpider: { gang: [1.1, 0.04, 0.04], farbe: 0x7fb4d8 },
  ibex: { gang: [1.8, 0.09, 0.04], farbe: 0xc8ccd0 },
  iceGhost: { art: 'schweb', takt: [3.2, 1.5], farbe: 0xbfe8ff, geist: 0.92 },
  seer: { lauf: 'Walking_A', stil: 'stab', hieb: '1H_Melee_Attack_Chop', zauber: 'Spellcast_Raise', mass: 1.0, farbe: 0x8aa4b8, licht: { g: 1.3, f: [0.5, 0.88, 1], k: 0.55, a: 0.9 } },
  iceGolem: { lauf: 'Walking_A', stil: 'schwer', hieb: 'Unarmed_Melee_Attack_Punch_A', mass: 1.4, farbe: 0x9fd4ee, zerfaellt: true },
  yeti: { lauf: 'Walking_A', stil: 'schwer', hieb: 'Unarmed_Melee_Attack_Punch_A', zauber: 'Throw', mass: 1.55, farbe: 0xd8e0e8, zerfaellt: true },
  draugr: { lauf: 'Running_C', stil: 'schild', hieb: '1H_Melee_Attack_Chop', block: 'Block_Hit', mass: 1.1, farbe: 0x6a8494 },
  frostKnight: { lauf: 'Running_A', stil: 'schulter', hieb: '2H_Melee_Attack_Chop', mass: 1.18, farbe: 0x5a7a94, zerfaellt: true },

  // ---------- auf jeder Karte ----------
  mimic: { art: 'truhe', gang: [1.6, 0], farbe: 0x7a5030, klecks: 0.6, zerfaellt: true },
  treasure: { lauf: 'Running_A', stil: 'huschen', hieb: 'Unarmed_Melee_Attack_Punch_A', mass: 1.1, farbe: 0xc9983a, zerfaellt: true, licht: { g: 2.2, f: [1, 0.78, 0.22], k: 0.4, a: 0 } },
};
for (const id in ENEMY_LOOK) {
  const L = ENEMY_LOOK[id];
  if (L.lauf) { // Clip@Haltung, siehe Crowd.backen
    const h = '@' + L.stil;
    L.skelett = true; L.steh = 'Idle' + h; L.treff = 'Hit_A' + h; L.lauf += h;
    if (L.hieb && L.hieb.startsWith('1H_')) L.hieb += h; // mit einer Hand: Der andere Arm bleibt in der Haltung
  } else L.art = L.art || 'lauf';
}
// Alle Clips eines Skelett-Gegners
const gegnerClips = (L) => [L.steh, 'Spawn_Ground_Skeletons', L.treff, 'Cheer', L.tod || 'Death_A', L.lauf, L.hieb, L.zauber, L.block].filter(Boolean);
// Wer auf einer Karte vorkommt, in der Reihenfolge ihres Auftritts
const volkVon = (map) => [...Object.keys((MAPS[map] || MAPS.hills).horde).filter((id) => !ENEMY_UEBERALL.includes(id)), ...ENEMY_UEBERALL];
const volkVoll = (map) => volkVon(map).filter((id) => ENEMIES[id]);
