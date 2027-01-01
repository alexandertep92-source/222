'use strict';
// Arschhero – Spieldaten: Helden, Waffen, Bücher, Gegner, Bosse.
// Alle Zahlen hier sind Balancing-Werte; die Logik steckt in den anderen Dateien.

const CONFIG = {
  KAMERA: { quer: 7.2, hoch: 9.4, boss: 2.4 }, // Abstand der Kamera: Querformat, Hochformat, Zuschlag bei einem Boss in der Nähe
  ROUND_SECONDS: 20 * 60, // 20 Minuten pro Runde, dann kommt der Endboss
  MAP_HALF: 104,          // begehbarer Bereich: -MAP_HALF … +MAP_HALF
  WATER_LEVEL: -3.3,      // Teiche in den Senken
  WORLD_HALF: 140,        // Gelände inkl. Randgebirge
  MAX_ENEMIES: 340,
  BASE_REGEN: 0.25,       // LP pro Sekunde für alle Helden
  MAX_WEAPONS: 4,
  WEAPON_MAX_LEVEL: 12,
  REROLLS: 3,
  // Alle sechs Minuten ein Ansturm (ansturm.js): Dieser Zwischenboss führt ihn an
  MINI_BOSSES: [
    { t: 6 * 60, id: 'slimeKing' },
    { t: 12 * 60, id: 'golemLord' },
    { t: 18 * 60, id: 'witch' },
  ],
  // warnung: Sekunden vorher · dauer: so lange rollt er · welle: Sekunden zwischen zwei Wellen · menge: Gegner gemessen am normalen
  // Nachschub, je Ansturm · dazu: Anteil des normalen Nachschubs, der währenddessen weiterläuft · fuehrer: Elite-Gegner je Ansturm, wann
  ANSTURM: { warnung: 10, dauer: 40, welle: 5, menge: [1.1, 1.45, 1.6], dazu: 0.15, fuehrer: [1, 2, 3], fuehrerAb: 17 },
  // Zweite, dämonische Ebene hinter dem Portal (ebene.js). dauer: Sekunden bis zum Endboss · bosse: Zwischenbosse wie MINI_BOSSES, stufe:
  // welche Horde der Karte · reife: von … bis · hp, dmg: so viel stärker als oben · heilung: Anteil der LP beim Eintritt · lava: Anteil je Treffer
  EBENE2: { dauer: 12 * 60, bosse: [{ t: 6 * 60, id: 'golemLord', stufe: 2 }], reife: [12, 18], hp: 1.25, dmg: 1.2, heilung: 0.5, lava: 0.05,
    bossHp: { golemLord: 240000, finalBoss: 450000 } },
  // Diamanten je geschaffter Ebene, dazu beim ersten Mal auf dieser Karte, Faktor im Albtraum
  DIAMANTEN: { ebene: [20, 40], erst: [30, 60], albtraum: 1.5 },
  HORDE_FIRST: 80,        // kleine Horden: die erste, Abstand, Abstand nach dem Beginn eines Ansturms
  HORDE_EVERY: 100,
  CHESTS: 16,
  SHRINES: 8,
  CHEST_BASE_PRICE: 15,
  CHEST_PRICE_STEP: 8,
  CHEST_PRICE_CURVE: 0.12, // jede gekaufte Truhe macht die nächste teurer (Anzahl hoch drei)
  ELITE_FROM: 120,         // ab wann Elite-Gegner kommen
  ELITE_GAP: [42, 22],     // Sekunden zwischen zwei Elite-Gegnern: zu Beginn, beim Endboss
  LOOT_FIRST: 105,         // erster Schatzräuber nach so vielen Sekunden (± 15)
  LOOT_GAP: [80, 125],     // Pause bis zum nächsten, ab dem Verschwinden des letzten
  REFILL: [1.5, 0.35],     // Nachschub-Faktor bei leerem und bei überfülltem Feld (siehe crowdTarget)
  SHOT_RATE: [0.5, 0.2],   // Geschosse aller Gegner pro Sekunde: zu Beginn, dazu je Reife
  HIT_PAUSE: 0.8,          // Sekunden Schonzeit nach einem Treffer
  FOOD: { base: 0.012, hurt: 0.15, below: 0.65, pause: 14, pausePerMin: 1.6 }, // Essen: Chance je Gegner, Zuschlag für Angeschlagene, Abstand in Sekunden (dazu je Reife)
};

// Reife der Runde (G.reife): 0 am Anfang, 15 beim Endboss, egal wie lange die Runde dauert. Alle Kurven rechnen damit, nicht mit
// der Uhr. Zu Beginn läuft sie fast mit der Uhr – der Einstieg soll zügig sein –, zum Ende hin gut halb so schnell. Danach
// wieder mit der Uhr: Wer den Endboss stehen lässt, geht unter.
const REIFE = 15;
function reife(t) {
  const R = CONFIG.ROUND_SECONDS / 60, x = t / 60, a = 0.9;
  return x < R ? a * x - (a * R - REIFE) * (x / R) ** 2 : REIFE + x - R;
}
// Gegner werden mit der Reife m stärker. Die Kurven sind mit simulierten Runden abgestimmt: sanfter Einstieg, ab der Mitte
// wächst der Druck mit der Kraft des Helden, im letzten Drittel (spaet) noch einmal schneller.
const spaet = (m) => Math.max(0, m - 7);
function enemyHpScale(m) { return (1.1 + 0.25 * m + 0.05 * m * m + 0.0135 * m ** 3) * (1 + 0.04 * spaet(m)); }
function enemyDmgScale(m) { return 0.78 + 0.085 * m + 0.0145 * m * m + 0.028 * spaet(m) ** 2; }
function spawnRate(m) { return (1.8 + 0.78 * m + 0.048 * m * m) * (1 + 0.015 * spaet(m)); } // Gegner pro Sekunde
function crowdTarget(m) { return 24 + 15 * m; } // so viele Gegner sollen gleichzeitig da sein
function xpForLevel(l) { return Math.floor(6 + 5 * l + 0.48 * l * l + 0.005 * l ** 3); }

const RARITIES = [
  { id: 'common', name: 'Gewöhnlich', color: '#d7d2e6', mult: 1.0, weight: 62 },
  { id: 'uncommon', name: 'Ungewöhnlich', color: '#5ee08a', mult: 1.3, weight: 24 },
  { id: 'rare', name: 'Selten', color: '#46c2ff', mult: 1.6, weight: 10 },
  { id: 'epic', name: 'Episch', color: '#c58bff', mult: 2.0, weight: 3.4 },
  { id: 'legendary', name: 'Legendär', color: '#ffc93c', mult: 2.6, weight: 0.9 },
];

// Werte, die eine Waffen-Verbesserung erhöhen kann. base × Seltenheits-Multiplikator.
const WEAPON_UPGRADES = {
  damage: { label: 'Schaden', base: 0.2 },
  cooldown: { label: 'Angriffstempo', base: 0.09 },
  area: { label: 'Größe', base: 0.12 },
  speed: { label: 'Tempo', base: 0.14 },
  duration: { label: 'Dauer', base: 0.15 },
  knockback: { label: 'Rückstoß', base: 0.25 },
  amount: { label: 'Anzahl', int: true, minRarity: 2 },
  pierce: { label: 'Durchschlag', int: true, minRarity: 1 },
  bounces: { label: 'Sprünge', int: true, minRarity: 1 },
};

// type bestimmt das Verhalten (weapons.js). Jede Heldin / jeder Held hat fünf eigene Waffen,
// von denen bis zu vier gleichzeitig getragen werden.
const WEAPONS = {
  // Ritter
  sword: {
    name: 'Schwert', icon: '⚔️', type: 'swing',
    desc: 'Schlägt in einem weiten Bogen zu und schleudert Gegner weg.',
    damage: 18, cooldown: 1.0, area: 4.0, arc: 2.5, knockback: 9, amount: 1,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'amount', 'knockback'], maxAmount: 4,
  },
  holyCircle: {
    name: 'Heiliger Kreis', icon: '✨', type: 'aura',
    desc: 'Ein leuchtender Kreis verbrennt und verlangsamt Gegner um dich herum.',
    damage: 6, cooldown: 0.5, area: 3.2, slow: 0.35,
    upgrades: ['damage', 'damage', 'cooldown', 'area'],
  },
  shieldThrow: {
    name: 'Schildwurf', icon: '🛡️', type: 'boomerang',
    desc: 'Wirft einen Schild, der alles auf dem Hin- und Rückweg trifft.',
    damage: 22, cooldown: 2.0, area: 1.1, range: 9.5, speed: 17, amount: 1, knockback: 5,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'area', 'speed'], maxAmount: 4,
  },
  lance: {
    name: 'Lanzenstoß', type: 'thrust',
    desc: 'Stößt eine lange Lanze nach vorn und durchbohrt alle Gegner in einer Linie.',
    damage: 26, cooldown: 1.5, area: 1.0, range: 8, amount: 1, knockback: 7,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'amount', 'knockback'], maxAmount: 4,
  },
  hammers: {
    name: 'Himmelshämmer', type: 'spiral',
    desc: 'Goldene Hämmer drehen sich in einer Spirale nach außen und treffen alles auf ihrem Weg.',
    damage: 17, cooldown: 3.2, area: 1.0, amount: 3, duration: 1, speed: 4.2, range: 9, knockback: 5,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'area', 'duration'], maxAmount: 7,
  },
  // Jägerin
  longbow: {
    name: 'Langbogen', icon: '🏹', type: 'projectile', visual: 'arrow',
    desc: 'Schießt durchschlagende Pfeile auf den nächsten Gegner.',
    damage: 15, cooldown: 0.85, speed: 32, pierce: 2, amount: 1, range: 14, spread: 0.1,
    target: 'nearest', knockback: 2,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'pierce', 'speed'], maxAmount: 6,
  },
  arrowRain: {
    name: 'Pfeilregen', icon: '🌧️', type: 'rain',
    desc: 'Lässt Pfeile auf die größte Gegnergruppe in der Nähe regnen.',
    damage: 11, cooldown: 3.0, area: 3.8, duration: 1, amount: 1, range: 12,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'amount', 'duration'], maxAmount: 4,
  },
  knives: {
    name: 'Wurfmesser', icon: '🔪', type: 'projectile', visual: 'knife',
    desc: 'Wirft schnell Messer in Laufrichtung.',
    damage: 9, cooldown: 0.5, speed: 28, pierce: 1, amount: 2, range: 10.5, spread: 0.2,
    target: 'facing', knockback: 1.5,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'pierce', 'speed'], maxAmount: 7,
  },
  falcon: {
    name: 'Falke', type: 'pet',
    desc: 'Ein treuer Falke stößt auf Gegner herab und kehrt danach zu dir zurück.',
    damage: 19, cooldown: 0.8, amount: 1, speed: 21, range: 13, area: 1.0, knockback: 3,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'speed', 'area'], maxAmount: 4,
  },
  vines: {
    name: 'Dornenranken', type: 'root',
    desc: 'Dornen schießen aus dem Boden, halten Gegner fest und stechen zu.',
    damage: 9, cooldown: 4.2, area: 3.4, duration: 1, amount: 1, range: 11,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'amount', 'duration'], maxAmount: 4,
  },
  // Magier
  lightning: {
    name: 'Blitzstab', icon: '⚡', type: 'chain',
    desc: 'Ein Blitz springt von Gegner zu Gegner.',
    damage: 15, cooldown: 1.25, bounces: 3, range: 10, amount: 1,
    upgrades: ['damage', 'damage', 'cooldown', 'bounces', 'amount'], maxAmount: 4,
  },
  fireball: {
    name: 'Feuerball', icon: '🔥', type: 'projectile', visual: 'fireball',
    desc: 'Ein Feuerball, der beim Aufprall explodiert.',
    damage: 20, cooldown: 1.6, speed: 16, pierce: 0, explode: 2.7, amount: 1, range: 12,
    target: 'nearest', knockback: 4,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'area', 'speed'], maxAmount: 5,
  },
  meteor: {
    name: 'Meteor', icon: '☄️', type: 'strike',
    desc: 'Ruft Meteore vom Himmel auf zufällige Gegner herab.',
    damage: 46, cooldown: 3.6, area: 3.3, amount: 1, range: 12, knockback: 8,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'area'], maxAmount: 5,
  },
  vortex: {
    name: 'Schwarzes Loch', type: 'vortex',
    desc: 'Ein Strudel aus dunkler Magie saugt Gegner an und zermalmt sie.',
    damage: 10, cooldown: 5.5, area: 4.2, duration: 1, amount: 1, range: 11,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'duration', 'amount'], maxAmount: 3,
  },
  arcaneBeam: {
    name: 'Arkanstrahl', type: 'beam',
    desc: 'Ein Lichtstrahl dreht sich einmal um dich und brennt sich durch alle Gegner.',
    damage: 24, cooldown: 3.6, area: 1.0, range: 9, duration: 1, amount: 1,
    upgrades: ['damage', 'damage', 'cooldown', 'duration', 'amount', 'area'], maxAmount: 3,
  },
  // Ninja
  shuriken: {
    name: 'Shuriken', icon: '✴️', type: 'orbit',
    desc: 'Wurfsterne kreisen um dich und zerschneiden alles in der Nähe.',
    damage: 12, cooldown: 0.4, area: 3.0, speed: 3.4, amount: 2, knockback: 2,
    upgrades: ['damage', 'damage', 'amount', 'area', 'speed'], maxAmount: 7,
  },
  kunai: {
    name: 'Kunai', icon: '🗡️', type: 'projectile', visual: 'kunai',
    desc: 'Blitzschnelle Kunai auf den nächsten Gegner.',
    damage: 10, cooldown: 0.38, speed: 36, pierce: 0, amount: 1, range: 11, spread: 0.08,
    target: 'nearest', knockback: 1,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'pierce', 'speed'], maxAmount: 6,
  },
  dragonBlade: {
    name: 'Drachenklinge', icon: '🐉', type: 'boomerang',
    desc: 'Zwei Klingen fliegen hinaus und kehren zurück.',
    damage: 16, cooldown: 1.8, area: 1.3, range: 10, speed: 20, amount: 2, knockback: 3,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'area', 'speed'], maxAmount: 6,
  },
  smokeBomb: {
    name: 'Rauchbombe', type: 'smoke',
    desc: 'Eine Rauchwolke verwirrt Gegner: Sie irren umher, greifen nicht an und nehmen Schaden.',
    damage: 7, cooldown: 6, area: 3.8, duration: 1, amount: 1,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'duration', 'amount'], maxAmount: 3,
  },
  kusarigama: {
    name: 'Kettensichel', type: 'whirl',
    desc: 'Eine Sichel an einer Kette wirbelt in einem weiten Kreis um dich herum.',
    damage: 21, cooldown: 2.2, area: 5.2, amount: 1, knockback: 7,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'amount', 'knockback'], maxAmount: 3,
  },
  // Zwerg
  bombs: {
    name: 'Bomben', icon: '💣', type: 'lob',
    desc: 'Wirft Bomben, die in einem großen Radius explodieren.',
    damage: 26, cooldown: 1.55, area: 3.1, amount: 1, range: 10.5, knockback: 7,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'area'], maxAmount: 5,
  },
  quake: {
    name: 'Erdbeben', icon: '🌋', type: 'nova',
    desc: 'Eine Schockwelle stößt alle Gegner um dich herum weg.',
    damage: 17, cooldown: 2.8, area: 6.5, knockback: 14,
    upgrades: ['damage', 'damage', 'cooldown', 'area', 'knockback'],
  },
  mines: {
    name: 'Minen', icon: '🧨', type: 'mine',
    desc: 'Legt Minen, die hochgehen, sobald Gegner darauf treten.',
    damage: 38, cooldown: 2.2, area: 3.5, amount: 1, duration: 14, knockback: 9,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'area'], maxAmount: 5,
  },
  turret: {
    name: 'Kanonenturm', type: 'turret',
    desc: 'Baut einen Kanonenturm, der eine Weile selbstständig auf Gegner feuert.',
    damage: 14, cooldown: 9, duration: 1, amount: 1, range: 12, speed: 22, area: 1.0, knockback: 3,
    upgrades: ['damage', 'damage', 'cooldown', 'duration', 'amount', 'area'], maxAmount: 3,
  },
  pickaxe: {
    name: 'Spitzhacken', type: 'toss',
    desc: 'Wirft Spitzhacken hoch in die Luft, die beim Herunterfallen alles durchschlagen.',
    damage: 23, cooldown: 1.4, amount: 1, area: 1.0, pierce: 3, range: 9.5, knockback: 5,
    upgrades: ['damage', 'damage', 'cooldown', 'amount', 'pierce', 'area'], maxAmount: 6,
  },
};

// Meisterwaffen: Waffe auf Höchststufe + passendes Buch → goldene Meisterwaffe mit Spezialeffekt.
// tome = Schlüssel in TOMES, fx = Schlüssel in EVO_FX.
const EVOLUTIONS = {
  // Ritter
  sword: { name: 'Sturmklinge', tome: 'might', fx: 'knall' },
  holyCircle: { name: 'Sonnenkranz', tome: 'regen', fx: 'glut' },
  shieldThrow: { name: 'Frostschild', tome: 'armor', fx: 'frost' },
  lance: { name: 'Sternenlanze', tome: 'crit', fx: 'funken' },
  hammers: { name: 'Donnerhämmer', tome: 'size', fx: 'funken' },
  // Jägerin
  longbow: { name: 'Adlerbogen', tome: 'haste', fx: 'funken' },
  arrowRain: { name: 'Pfeilgewitter', tome: 'size', fx: 'knall' },
  knives: { name: 'Eismesser', tome: 'swift', fx: 'frost' },
  falcon: { name: 'Glutfalke', tome: 'luck', fx: 'glut' },
  vines: { name: 'Dornenwald', tome: 'regen', fx: 'frost' },
  // Magier
  lightning: { name: 'Gewitterstab', tome: 'haste', fx: 'funken' },
  fireball: { name: 'Glutkomet', tome: 'might', fx: 'glut' },
  meteor: { name: 'Sternenhagel', tome: 'size', fx: 'knall' },
  vortex: { name: 'Sternenschlund', tome: 'magnet', fx: 'frost' },
  arcaneBeam: { name: 'Prismastrahl', tome: 'wisdom', fx: 'glut' },
  // Ninja
  shuriken: { name: 'Sturmsterne', tome: 'swift', fx: 'funken' },
  kunai: { name: 'Schattenkunai', tome: 'crit', fx: 'frost' },
  dragonBlade: { name: 'Drachenzorn', tome: 'might', fx: 'glut' },
  smokeBomb: { name: 'Nebelfalle', tome: 'evasion', fx: 'frost' },
  kusarigama: { name: 'Sensensturm', tome: 'haste', fx: 'knall' },
  // Zwerg
  bombs: { name: 'Donnerfässer', tome: 'might', fx: 'knall' },
  quake: { name: 'Glutspalte', tome: 'vitality', fx: 'glut' },
  mines: { name: 'Goldminen', tome: 'greed', fx: 'knall' },
  turret: { name: 'Festungsturm', tome: 'armor', fx: 'funken' },
  pickaxe: { name: 'Diamanthacken', tome: 'luck', fx: 'frost' },
};
// So viel stärker wird die Waffe (Anzahl und Höchstanzahl +1, wo vorhanden)
const EVO_STATS = { damage: 1.5, cooldown: 0.85, area: 1.15, amount: 1 };
// Spezialeffekte der Meisterwaffen
const EVO_FX = {
  glut: { name: 'Glut', desc: 'Getroffene Gegner brennen', burn: 0.3, time: 2, tick: 1 }, // 30 % des Treffers pro Sekunde
  frost: { name: 'Frost', desc: 'Getroffene Gegner werden langsamer', slow: 0.45, bossSlow: 0.2, time: 1.5 },
  funken: { name: 'Funken', desc: 'Funken springen auf Gegner nebenan über', chance: 0.3, range: 6, n: 2, dmg: 0.5 },
  knall: { name: 'Knall', desc: 'Besiegte Gegner explodieren', r: 2.2, dmg: 0.6 },
};

// Bücher (Tomes): gelten für alle Waffen und den Helden.
const TOMES = {
  might: { name: 'Buch der Stärke', icon: '💪', stat: 'damage', base: 0.08, fmt: 'pct', label: 'Schaden' },
  haste: { name: 'Buch der Eile', icon: '⏱️', stat: 'attackSpeed', base: 0.06, fmt: 'pct', label: 'Angriffstempo' },
  size: { name: 'Buch der Größe', icon: '🔮', stat: 'area', base: 0.1, fmt: 'pct', label: 'Fläche' },
  amount: { name: 'Buch der Menge', icon: '➕', stat: 'amount', int: true, minRarity: 3, max: 2, label: 'Projektil' },
  swift: { name: 'Buch der Schnelligkeit', icon: '👟', stat: 'speed', base: 0.06, fmt: 'pct', label: 'Lauftempo' },
  vitality: { name: 'Buch der Vitalität', icon: '❤️', stat: 'maxHp', base: 18, fmt: 'flat', label: 'Max-LP' },
  regen: { name: 'Buch der Erholung', icon: '💚', stat: 'regen', base: 0.5, fmt: 'regen', label: 'LP pro Sekunde' },
  armor: { name: 'Buch des Schutzes', icon: '🪖', stat: 'armor', base: 0.045, fmt: 'pct', label: 'Rüstung' },
  evasion: { name: 'Buch der Flinkheit', icon: '💨', stat: 'evasion', base: 0.04, fmt: 'pct', label: 'Ausweichen' },
  crit: { name: 'Buch der Präzision', icon: '🎯', stat: 'crit', base: 0.05, fmt: 'pct', label: 'Krit-Chance', max: 6 },
  luck: { name: 'Buch des Glücks', icon: '🍀', stat: 'luck', base: 0.07, fmt: 'pct', label: 'Glück', max: 5 },
  wisdom: { name: 'Buch der Weisheit', icon: '📘', stat: 'xpGain', base: 0.1, fmt: 'pct', label: 'Erfahrung', max: 5 },
  magnet: { name: 'Buch des Magnetismus', icon: '🧲', stat: 'pickup', base: 0.22, fmt: 'pct', label: 'Sammelradius', max: 5 },
  greed: { name: 'Buch der Gier', icon: '💰', stat: 'gold', base: 0.15, fmt: 'pct', label: 'Gold', max: 5 },
  feather: { name: 'Buch der Feder', icon: '🪶', stat: 'jumps', int: true, minRarity: 3, max: 2, label: 'Luftsprung' },
};
const TOME_MAX_LEVEL = 8;

const CHARACTERS = [
  {
    id: 'knight', name: 'Bruno', title: 'Ritter', icon: '🛡️', color: '#5b8def',
    desc: 'Robust und gern mittendrin. Haut alles weg, was ihm zu nahe kommt.',
    weapons: ['sword', 'holyCircle', 'shieldThrow', 'lance', 'hammers'],
    stats: { maxHp: 135, speed: 6.6, armor: 0.08 },
    passive: '+35 Max-LP, +8 % Rüstung', difficulty: 'Für Einsteiger',
  },
  {
    id: 'archer', name: 'Lyra', title: 'Jägerin', icon: '🏹', color: '#3fae5a',
    desc: 'Trifft aus der Entfernung und lässt es Pfeile regnen.',
    weapons: ['longbow', 'arrowRain', 'knives', 'falcon', 'vines'],
    stats: { maxHp: 100, speed: 7.2, crit: 0.15, projSpeed: 0.15 },
    passive: '+10 % Krit-Chance, +15 % Projektiltempo', difficulty: 'Für Geübte',
  },
  {
    id: 'mage', name: 'Zappo', title: 'Magier', icon: '🧙', color: '#9b5de5',
    desc: 'Zerbrechlich, aber seine Blitze und Meteore räumen ganze Horden ab.',
    weapons: ['lightning', 'fireball', 'meteor', 'vortex', 'arcaneBeam'],
    stats: { maxHp: 90, speed: 6.9, xpGain: 0.2, area: 0.1 },
    passive: '+20 % Erfahrung, +10 % Fläche', difficulty: 'Für Profis',
  },
  {
    id: 'ninja', name: 'Kenji', title: 'Ninja', icon: '🥷', color: '#2b2d42',
    desc: 'Der Schnellste von allen. Springt doppelt und weicht Treffern aus.',
    weapons: ['shuriken', 'kunai', 'dragonBlade', 'smokeBomb', 'kusarigama'],
    stats: { maxHp: 90, speed: 7.9, jumps: 1, evasion: 0.08 },
    passive: 'Doppelsprung, +15 % Tempo, +8 % Ausweichen', difficulty: 'Für Geübte',
  },
  {
    id: 'dwarf', name: 'Grumbel', title: 'Zwerg', icon: '⛏️', color: '#e07a2f',
    desc: 'Langsam, zäh und laut. Alles explodiert irgendwann.',
    weapons: ['bombs', 'quake', 'mines', 'turret', 'pickaxe'],
    stats: { maxHp: 120, speed: 6.3, area: 0.15, regen: 0.6 },
    passive: '+15 % Fläche, +0,6 LP/s Regeneration', difficulty: 'Für Einsteiger',
  },
];

// Jede Karte hat ihr eigenes Volk (MAPS.horde nennt, wer wann kommt; Aussehen: ENEMY_LOOK in gegner.js).
// h: Körperhöhe, fly: Flughöhe über dem Boden, mass: Widerstand gegen Rückstoß.
// Besondere Fähigkeiten: ranged (Fernkampf), keep (hält Abstand), swarm (kommt im Rudel), weave (fliegt Schlangenlinien),
// fuse (explodiert neben dir), split (zerfällt in kleine Gegner), charge (Ansturm), heal (heilt andere Gegner), raise (ruft
// Tote aus dem Boden), shield (blockt Treffer von vorn), pounce (Sprungangriff), blink (steht plötzlich neben dir), spikes
// (Stachelring), trail (hinterlässt Pfützen), lache (Giftlache beim Sterben), lob (wirft im Bogen), phase (geht durch
// Hindernisse), wut (rastet unter halber Kraft aus).
const ENEMIES = {
  // ---------- Grüne Hügel: die Goblin-Horde und ihre Bestien ----------
  slime: { name: 'Ätzschleim', info: 'Verdaut alles, was liegen bleibt. Der Anfang jeder Runde.', hp: 9, speed: 2.8, dmg: 6, xp: 1, r: 0.6, h: 1.0, mass: 1 },
  goblin: { name: 'Goblin', info: 'Allein ein Feigling, im Dutzend ein Albtraum.', hp: 18, speed: 3.4, dmg: 8, xp: 2, r: 0.5, h: 1.5, mass: 1 },
  hornet: { name: 'Riesenhornisse', info: 'Schnell, wütend und kaum aufzuhalten.', hp: 8, speed: 4.9, dmg: 5, xp: 1, r: 0.55, h: 1.0, fly: 0.75, mass: 0.6 },
  sapper: {
    name: 'Sprengkobold', info: 'Zündet die Bombe in deiner Nähe. Erwisch ihn vorher, dann sprengt er seine Freunde.', hint: 'Brennt die Lunte, lauf weg! Abgeschossen sprengt er seine Freunde.', hp: 14, speed: 3.9, dmg: 6, xp: 2, r: 0.5, h: 1.5, mass: 0.9, noElite: true,
    fuse: { range: 2.3, time: 0.85, r: 3.0, dmg: 22 },
  },
  spitter: {
    name: 'Schnappmaul', info: 'Eine Pflanze mit Hunger. Hält Abstand und spuckt Säure, lauf quer zur Flugbahn.', hp: 24, speed: 2.5, dmg: 7, xp: 3, r: 0.65, h: 1.7, mass: 1.2,
    ranged: { range: 9.5, keep: 6, cd: 3.4, speed: 10, dmg: 9, color: 0xc8e632 },
  },
  bigSlime: { name: 'Fressschleim', info: 'Hat schon Ritter verschluckt. Zerplatzt in drei Ätzschleime.', hint: 'Zerplatzt in drei Ätzschleime.', hp: 50, speed: 2.2, dmg: 12, xp: 4, r: 1.15, h: 2.0, mass: 2.4, split: { into: 'slime', n: 3 } },
  kobold: {
    name: 'Meuchelkobold', info: 'Verschwindet in einer Rauchwolke und steht mit zwei Dolchen neben dir.', hint: 'Taucht plötzlich direkt neben dir auf.',
    hp: 22, speed: 3.6, dmg: 10, xp: 3, r: 0.5, h: 1.6, mass: 0.8, blink: { cd: 4.5, min: 8 },
  },
  bull: {
    name: 'Kampfstier', info: 'Scharrt mit den Hufen, dann stürmt er geradeaus. Weich zur Seite aus.', hint: 'Scharrt er mit „!“, weich zur Seite aus!', hp: 46, speed: 3.0, dmg: 14, xp: 4, r: 0.85, h: 1.6, mass: 2.4,
    charge: { min: 4.5, max: 15, windup: 0.75, speed: 16, time: 0.85, cd: 4.5 },
  },
  golem: { name: 'Runengolem', info: 'Langsam, aber ein echter Brocken. Lass dich nicht einklemmen.', hp: 95, speed: 2.2, dmg: 16, xp: 8, r: 1.15, h: 2.4, mass: 4 },
  shaman: {
    name: 'Goblin-Schamane', info: 'Heilt die ganze Horde um sich herum. Den zuerst!', hint: 'Heilt alle Gegner um sich herum – zuerst ausschalten!', hp: 55, speed: 2.7, dmg: 9, xp: 6, r: 0.6, h: 1.7, mass: 1.2, keep: 10, noHorde: true,
    heal: { r: 8, cd: 3.2, pct: 0.25 },
  },
  troll: {
    name: 'Felsentroll', info: 'Wirft Felsbrocken. Der rote Kreis zeigt, wo sie landen.', hint: 'Wirft Felsbrocken – raus aus dem roten Kreis!',
    hp: 160, speed: 2.0, dmg: 20, xp: 12, r: 1.1, h: 2.8, mass: 4.5, lob: { range: 12.5, min: 4, cd: 4.5, dmg: 16 },
  },
  orcShield: { name: 'Ork-Schildwache', info: 'Sein Schild hält Treffer von vorn ab. Flächenschaden trifft voll.', hint: 'Blockt Treffer von vorn. Flächenschaden von oben trifft voll.', hp: 100, speed: 2.5, dmg: 18, xp: 9, r: 0.85, h: 2.3, mass: 3.5, shield: 0.65 },
  orc: { name: 'Ork-Schlächter', info: 'Zäh, brutal und unter halber Kraft nicht mehr zu bremsen.', hint: 'Unter halber Kraft rastet er aus.', hp: 150, speed: 3.0, dmg: 22, xp: 12, r: 0.85, h: 2.4, mass: 3, wut: 1.4 },

  // ---------- Herbstwald: Bestien und verfluchtes Holz ----------
  rootling: { name: 'Wurzling', info: 'Totes Holz auf zwei Beinen. Wo einer steht, stehen zwanzig.', hp: 10, speed: 2.9, dmg: 6, xp: 1, r: 0.5, h: 1.3, mass: 1 },
  wolf: { name: 'Schattenwolf', info: 'Jagt im Rudel und kreist seine Beute ein.', hint: 'Kommt immer im Rudel.', hp: 14, speed: 4.6, dmg: 8, xp: 2, r: 0.55, h: 1.2, mass: 1, swarm: [3, 5] },
  raven: { name: 'Galgenkrähe', info: 'Stürzt sich auf alles, was noch zuckt.', hp: 8, speed: 5.0, dmg: 5, xp: 1, r: 0.5, h: 0.9, fly: 0.9, mass: 0.6 },
  spider: {
    name: 'Lauerspinne', info: 'Springt dich aus der Entfernung an. Im letzten Moment ausweichen!', hint: 'Springt dich aus der Entfernung an – im letzten Moment ausweichen!',
    hp: 16, speed: 4.3, dmg: 9, xp: 2, r: 0.65, h: 0.9, mass: 0.9, pounce: { min: 3.5, max: 9, cd: 4.4, time: 0.55, height: 2.0 },
  },
  bomber: {
    name: 'Knallpilz', info: 'Bläht sich auf und platzt in deiner Nähe. Wer ihn vorher erwischt, sprengt seine Freunde mit.', hint: 'Blinkt er, lauf weg! Abgeschossen sprengt er seine Freunde.', hp: 14, speed: 3.9, dmg: 6, xp: 2, r: 0.55, h: 1.5, mass: 0.9, noElite: true,
    fuse: { range: 2.3, time: 0.85, r: 3.0, dmg: 22 },
  },
  boar: {
    name: 'Narbenkeiler', info: 'Hat schon Pfeile im Rücken und immer noch schlechte Laune. Weich zur Seite aus.', hint: 'Scharrt er mit „!“, weich zur Seite aus!', hp: 42, speed: 3.1, dmg: 13, xp: 4, r: 0.8, h: 1.4, mass: 2.2,
    charge: { min: 4.5, max: 15, windup: 0.75, speed: 16.5, time: 0.85, cd: 4.3 },
  },
  hedgehog: {
    name: 'Stachelbiest', info: 'Schießt Stacheln in alle Richtungen. Spring drüber.', hint: 'Schießt Stacheln in alle Richtungen – drüberspringen!',
    hp: 40, speed: 2.4, dmg: 10, xp: 4, r: 0.75, h: 1.1, mass: 1.6, spikes: { cd: 3.8, n: 10, speed: 9, dmg: 8, range: 8, color: 0xe8b26a },
  },
  pumpkin: {
    name: 'Kürbisspuk', info: 'Schwebt auf Abstand und spuckt Feuerbälle.', hint: 'Spuckt Feuerbälle – lauf quer zur Flugbahn.', hp: 30, speed: 2.7, dmg: 8, xp: 4, r: 0.65, h: 1.8, fly: 0.3, mass: 1.1,
    ranged: { range: 10, keep: 6, cd: 3.3, speed: 10.5, dmg: 10, color: 0xff7a1e },
  },
  beetle: { name: 'Panzerkäfer', info: 'Von vorn prallt fast alles ab. Pack ihn von der Seite.', hint: 'Sein Panzer blockt Treffer von vorn.', hp: 85, speed: 2.6, dmg: 16, xp: 8, r: 0.95, h: 1.1, mass: 3.5, shield: 0.65 },
  scarecrow: {
    name: 'Vogelscheuche', info: 'Schleudert brennende Kürbisse. Raus aus dem roten Kreis!', hint: 'Wirft brennende Kürbisse – raus aus dem roten Kreis!',
    hp: 75, speed: 2.4, dmg: 14, xp: 8, r: 0.6, h: 2.2, mass: 1.6, lob: { range: 12, min: 4, cd: 4.6, dmg: 15, art: 'kuerbis' },
  },
  druid: {
    name: 'Faulholz-Druide', info: 'Lässt verfluchtes Holz wieder zusammenwachsen. Den zuerst!', hint: 'Heilt alle Gegner um sich herum – zuerst ausschalten!', hp: 60, speed: 2.6, dmg: 9, xp: 6, r: 0.6, h: 2.4, mass: 1.3, keep: 10, noHorde: true,
    heal: { r: 8, cd: 3.2, pct: 0.25 },
  },
  treant: { name: 'Baumschrat', info: 'Ein hohler Baum voller Hass. Langsam, aber kaum umzuhauen.', hp: 140, speed: 2.0, dmg: 19, xp: 11, r: 1.1, h: 3.1, mass: 4.5 },
  bear: {
    name: 'Grimmbär', info: 'Halb Bär, halb Wald. Stürmt los, sobald er dich riecht.', hint: 'Bleibt er mit „!“ stehen, stürmt er gleich los!', hp: 165, speed: 3.0, dmg: 22, xp: 13, r: 1.0, h: 2.15, mass: 3.8,
    charge: { min: 4, max: 11, windup: 0.7, speed: 13, time: 0.75, cd: 5.5 },
  },

  // ---------- Geistermoor: die Untoten ----------
  crawler: { name: 'Kriechschädel', info: 'Ein Kopf, zu viele Finger. Krabbelt aus jedem Loch.', hp: 10, speed: 3.0, dmg: 6, xp: 1, r: 0.5, h: 0.95, mass: 0.9 },
  skeleton: { name: 'Knochenkrieger', info: 'Schon tot, trotzdem bewaffnet.', hp: 19, speed: 3.3, dmg: 8, xp: 2, r: 0.55, h: 1.8, mass: 1 },
  wisp: { name: 'Flammenschädel', info: 'Kommt im Schwarm und fliegt Schlangenlinien. Ein Treffer genügt.', hint: 'Kommen im Schwarm und fliegen Schlangenlinien.', hp: 5, speed: 6.0, dmg: 5, xp: 1, r: 0.4, h: 0.7, fly: 1.1, mass: 0.4, swarm: [5, 7], weave: 0.75, noElite: true },
  bat: { name: 'Blutfledermaus', info: 'Riecht dich, lange bevor du sie hörst.', hp: 8, speed: 5.0, dmg: 5, xp: 1, r: 0.5, h: 0.8, fly: 1.2, mass: 0.6 },
  toad: {
    name: 'Giftkröte', info: 'Hält Abstand und spuckt Giftklumpen.', hint: 'Spuckt Gift – lauf quer zur Flugbahn.', hp: 28, speed: 2.4, dmg: 8, xp: 3, r: 0.75, h: 1.2, mass: 1.4,
    ranged: { range: 9.5, keep: 6, cd: 3.4, speed: 10, dmg: 10, color: 0x8dff3a },
  },
  shade: {
    name: 'Schemen', info: 'Löst sich im Nebel auf und greift aus dem Nichts an.', hint: 'Taucht plötzlich direkt neben dir auf.', hp: 24, speed: 3.7, dmg: 10, xp: 3, r: 0.5, h: 1.8, fly: 0.15, mass: 0.7, blink: { cd: 4.3, min: 7.5 },
  },
  zombie: { name: 'Moorleiche', info: 'Zäh wie Torf. Fällt sie, bleibt eine Giftlache.', hint: 'Hinterlässt eine Giftlache, wenn sie fällt.', hp: 80, speed: 2.1, dmg: 15, xp: 6, r: 0.75, h: 2.0, mass: 2.6, lache: { r: 2.0, dmg: 9 } },
  nightmare: {
    name: 'Nachtmahr', info: 'Ein totes Pferd mit brennenden Hufen. Weich zur Seite aus.', hint: 'Scharrt er mit „!“, weich zur Seite aus!', hp: 48, speed: 3.6, dmg: 14, xp: 5, r: 0.8, h: 2.0, mass: 2.0,
    charge: { min: 5, max: 16, windup: 0.7, speed: 18, time: 0.85, cd: 4.6 },
  },
  bogSlime: {
    name: 'Seuchenschleim', info: 'Zieht eine Giftspur hinter sich her.', hint: 'Hinterlässt Giftpfützen – nicht hineinlaufen!', hp: 48, speed: 2.6, dmg: 12, xp: 4, r: 0.8, h: 1.45, mass: 1.8,
    trail: { every: 0.5, r: 1.2, life: 3.2, dmg: 7, art: 'gift' },
  },
  ghost: { name: 'Klagegeist', info: 'Schwebt durch Bäume und Felsen, als wären sie nicht da.', hint: 'Kommt durch Bäume und Felsen.', hp: 34, speed: 4.1, dmg: 10, xp: 4, r: 0.6, h: 1.8, fly: 0.35, phase: true, mass: 0.8 },
  necromancer: {
    name: 'Totenbeschwörer', info: 'Holt gefallene Krieger aus dem Boden zurück. Den zuerst!', hint: 'Ruft Knochenkrieger aus dem Boden – zuerst ausschalten!', hp: 65, speed: 2.6, dmg: 9, xp: 7, r: 0.6, h: 2.0, mass: 1.3, keep: 10, noHorde: true,
    raise: { into: 'skeleton', n: 2, cd: 5.5, r: 3 },
  },
  shieldBearer: { name: 'Gruftwächter', info: 'Sein Schild hält Treffer von vorn ab. Flächenschaden trifft voll.', hint: 'Blockt Treffer von vorn. Flächenschaden von oben trifft voll.', hp: 105, speed: 2.5, dmg: 18, xp: 9, r: 0.85, h: 2.2, mass: 3.5, shield: 0.65 },
  darkKnight: { name: 'Schattenritter', info: 'Schnell, zäh und schlägt hart zu. Der Stolz der Untoten.', hp: 155, speed: 3.3, dmg: 22, xp: 12, r: 0.8, h: 2.45, mass: 3 },

  // ---------- Frostgipfel: der Eisclan ----------
  frostling: { name: 'Eisling', info: 'Klein, spitz und in Lawinen unterwegs.', hp: 10, speed: 2.9, dmg: 7, xp: 1, r: 0.5, h: 1.1, mass: 1 },
  snowWolf: { name: 'Frostwolf', info: 'Jagt im Rudel. Sein Atem gefriert zuerst.', hint: 'Kommt immer im Rudel.', hp: 16, speed: 4.6, dmg: 9, xp: 2, r: 0.55, h: 1.3, mass: 1.1, swarm: [3, 5] },
  drake: { name: 'Eisdrache', info: 'Noch jung, aber schon bissig.', hp: 12, speed: 4.8, dmg: 7, xp: 2, r: 0.6, h: 1.0, fly: 1.1, mass: 0.8 },
  frost: {
    name: 'Frostmagier', info: 'Seine Eiskugeln bremsen dich für zwei Sekunden.', hint: 'Seine Eiskugeln verlangsamen dich.', hp: 30, speed: 2.6, dmg: 7, xp: 4, r: 0.6, h: 2.0, mass: 1.1,
    ranged: { range: 11, keep: 6.5, cd: 3.4, speed: 12, dmg: 6, color: 0x8fe3ff, slow: 0.35, slowT: 2 },
  },
  icicle: {
    name: 'Eiszünder', info: 'Zerspringt in deiner Nähe und friert dir die Beine ein.', hint: 'Leuchtet er auf, lauf weg! Die Explosion bremst dich.', hp: 15, speed: 3.8, dmg: 6, xp: 2, r: 0.5, h: 1.4, mass: 0.9, noElite: true,
    fuse: { range: 2.3, time: 0.85, r: 3.2, dmg: 18, slow: 0.4, slowT: 2.2 },
  },
  iceSpider: {
    name: 'Eisspinne', info: 'Springt dich aus der Entfernung an. Im letzten Moment ausweichen!', hint: 'Springt dich aus der Entfernung an – im letzten Moment ausweichen!',
    hp: 20, speed: 4.3, dmg: 10, xp: 2, r: 0.65, h: 0.9, mass: 0.9, pounce: { min: 3.5, max: 9.5, cd: 4.2, time: 0.55, height: 2.1 },
  },
  ibex: {
    name: 'Sturmbock', info: 'Senkt die Hörner und kommt den ganzen Hang herunter.', hint: 'Scharrt er mit „!“, weich zur Seite aus!', hp: 45, speed: 3.2, dmg: 14, xp: 4, r: 0.8, h: 1.85, mass: 2.2,
    charge: { min: 4.5, max: 15, windup: 0.75, speed: 16.5, time: 0.85, cd: 4.4 },
  },
  iceGhost: { name: 'Frostgeist', info: 'Erfroren, aber nicht fertig. Schwebt durch Fels und Eis.', hint: 'Kommt durch Bäume und Felsen.', hp: 34, speed: 4.0, dmg: 10, xp: 4, r: 0.6, h: 2.0, fly: 0.35, phase: true, mass: 0.8 },
  seer: {
    name: 'Runenseherin', info: 'Ihre Runen schließen jede Wunde des Clans. Die zuerst!', hint: 'Heilt alle Gegner um sich herum – zuerst ausschalten!', hp: 60, speed: 2.6, dmg: 9, xp: 6, r: 0.6, h: 2.0, mass: 1.3, keep: 10, noHorde: true,
    heal: { r: 8, cd: 3.1, pct: 0.25 },
  },
  iceGolem: { name: 'Gletschergolem', info: 'Ein Stück Gletscher, das zuschlägt.', hp: 120, speed: 2.1, dmg: 18, xp: 9, r: 1.15, h: 2.7, mass: 4.2 },
  yeti: {
    name: 'Yeti', info: 'Reißt Eisbrocken aus dem Boden und wirft sie nach dir.', hint: 'Wirft Eisbrocken – raus aus dem roten Kreis!',
    hp: 165, speed: 2.3, dmg: 20, xp: 12, r: 1.1, h: 3.1, mass: 4.5, lob: { range: 12.5, min: 4, cd: 4.4, dmg: 16, art: 'eis' },
  },
  draugr: { name: 'Draugr', info: 'Ein erfrorener Krieger, der seinen Schild nie losgelassen hat.', hint: 'Blockt Treffer von vorn. Flächenschaden von oben trifft voll.', hp: 105, speed: 2.5, dmg: 18, xp: 9, r: 0.85, h: 2.2, mass: 3.5, shield: 0.65 },
  frostKnight: { name: 'Eisjarl', info: 'Anführer des Clans. Unter halber Kraft wird er erst richtig wütend.', hint: 'Unter halber Kraft rastet er aus.', hp: 160, speed: 3.1, dmg: 23, xp: 13, r: 0.85, h: 2.5, mass: 3.2, wut: 1.35 },

  // ---------- auf jeder Karte ----------
  mimic: {
    name: 'Mimik', info: 'Sieht aus wie eine Truhe und beißt. Dafür steckt viel Gold drin.', hint: 'Diese Truhe beißt! Besiegt lässt sie viel Gold fallen.',
    hp: 90, speed: 5.0, dmg: 14, xp: 10, r: 0.8, h: 1.3, mass: 2.5, gold: 25, noElite: true, noHorde: true, mimic: { wake: 7 },
  },
  // Steht nicht in der Gegner-Mischung: kommt im eigenen Takt (siehe Treasure in entities.js).
  // stay: Sekunden, bis er entwischt · value: Beute in Truhenpreisen · shake: Anteil je Schüttler
  treasure: {
    name: 'Schatzräuber', info: 'Rennt mit einem Sack voll Gold davon. Jeder Treffer schüttelt Münzen heraus.', hint: 'Schnapp ihn dir, bevor er entwischt! Treffer schütteln Gold heraus.',
    hp: 105, speed: 5.9, dmg: 0, xp: 14, r: 0.6, h: 1.8, mass: 5, noElite: true, noHorde: true,
    loot: { stay: 22, value: 1.6, shake: 0.07, every: 0.17 },
  },
};
const ENEMY_UEBERALL = ['mimic', 'treasure'];

// Gewichte beim Auftauchen bei der Reife m (siehe MAPS.horde): Zwischen Anfang und Ende wird gleichmäßig angepasst, damit sich
// die Horde nach und nach verändert.
function spawnWeights(m, map) {
  const out = {}, H = (map || MAPS.hills).horde, t = m * 1200 / REIFE;
  for (const id in H) {
    const [start, w0, w1, to = 1110] = H[id];
    if (t < start) continue;
    const w = w0 + (w1 - w0) * Math.min(1, (t - start) / Math.max(1, to - start));
    if (w > 0.01) out[id] = w;
  }
  return out;
}

// ---------- Karten ----------
// Aussehen und Gelände: MAP_LOOKS (setMap). hier: Regeln. hp/dmg: Stärke aller Gegner und Bosse, stars: Sterne,
// need: Erfolg, der die Karte freischaltet. horde: Gegner der Karte [ab wann, Gewicht beim Auftauchen, Gewicht am Ende, Ende
// (Standard 1110)]. Die Zeiten sind Anteile der Reife: 0 = Start, 1200 = Endboss (siehe spawnWeights).
const MAPS = {
  hills: {
    name: 'Grüne Hügel', info: 'Goblins, Orks und ihre Bestien', hp: 1, dmg: 1, stars: 1,
    horde: {
      slime: [0, 10, 0, 600], goblin: [20, 3.5, 4.5], hornet: [95, 3.4, 2.4], sapper: [170, 1.8, 2.2], mimic: [215, 0.2, 0.25], spitter: [245, 1.8, 1.6], bigSlime: [320, 1.2, 1.3],
      kobold: [395, 1.5, 1.7], bull: [470, 1.3, 2.1], golem: [560, 1.2, 2.3], shaman: [640, 0.6, 0.9], troll: [730, 0.9, 1.4], orcShield: [820, 1.1, 1.8], orc: [910, 2, 3],
    },
  },
  autumn: {
    name: 'Herbstwald', info: 'Bestien und verfluchtes Holz', hp: 1.12, dmg: 1.05, stars: 1.2,
    horde: {
      rootling: [0, 10, 1.5, 700], wolf: [20, 0.8, 1.1], raven: [95, 3, 2.2], spider: [165, 1.6, 2], mimic: [215, 0.2, 0.25], bomber: [240, 1.8, 2.2], boar: [315, 1.4, 2.4],
      pumpkin: [390, 1.7, 1.7], hedgehog: [470, 1.3, 1.7], beetle: [560, 1.1, 1.8], druid: [640, 0.6, 0.9], scarecrow: [730, 1, 1.6], treant: [820, 1, 1.9], bear: [910, 1.7, 2.6],
    },
    need: 'slimeKing', needText: 'Besiege den ersten Zwischenboss',
  },
  moor: {
    name: 'Geistermoor', info: 'Untote, Geister und Gift', hp: 1.25, dmg: 1.1, stars: 1.4,
    horde: {
      crawler: [0, 10, 1, 650], skeleton: [20, 3.5, 4.5], wisp: [85, 0.8, 0.8], bat: [150, 3, 2.2], mimic: [215, 0.2, 0.25], toad: [235, 1.7, 1.6], shade: [310, 1.5, 1.8],
      zombie: [385, 1.3, 2.3], bogSlime: [465, 1.1, 1.5], nightmare: [550, 1.3, 2], ghost: [635, 2.4, 3], necromancer: [725, 0.6, 0.9], shieldBearer: [815, 1.1, 1.8], darkKnight: [910, 2, 3],
    },
    need: 'golemLord', needText: 'Besiege den zweiten Zwischenboss',
  },
  frost: {
    name: 'Frostgipfel', info: 'Der Eisclan und seine Bestien', hp: 1.4, dmg: 1.15, stars: 1.6,
    horde: {
      frostling: [0, 10, 1.5, 700], snowWolf: [20, 0.8, 1.1], drake: [95, 2.8, 2.2], frost: [165, 1.4, 1.7], mimic: [215, 0.2, 0.25], icicle: [240, 1.8, 2.2], iceSpider: [315, 1.6, 2],
      ibex: [390, 1.3, 2.1], iceGhost: [470, 2, 2.6], iceGolem: [560, 1.1, 2.1], seer: [640, 0.6, 0.9], yeti: [730, 0.9, 1.4], draugr: [820, 1.1, 1.8], frostKnight: [910, 1.9, 2.8],
    },
    need: 'firstWin', needText: 'Gewinne eine Runde',
  },
};
// Wer beim Ansturm mitläuft (ansturm.js): je Karte die drei Anstürme mit ihren Gegnern und deren Anteil. Der erste Eintrag
// schließt den Ring um den Helden, der zäheste stellt die Anführer.
const ANSTURM_VOLK = {
  hills: [{ goblin: 6, hornet: 2.5, bigSlime: 1 }, { goblin: 5, kobold: 2, bull: 2, golem: 0.6 }, { goblin: 4, orc: 3, bull: 1.5, troll: 0.7 }],
  autumn: [{ rootling: 4, wolf: 4, boar: 1.2 }, { spider: 5, boar: 2, raven: 2, beetle: 1 }, { wolf: 5, spider: 2, bear: 2.4, treant: 1 }],
  moor: [{ skeleton: 6, bat: 2.5, shade: 1.2 }, { skeleton: 5, shade: 2, zombie: 1.8, nightmare: 1.2 }, { skeleton: 4.5, ghost: 2.5, darkKnight: 2.4, shieldBearer: 1 }],
  frost: [{ frostling: 4, snowWolf: 4, iceSpider: 1.2 }, { iceSpider: 5, ibex: 2, iceGhost: 2, iceGolem: 0.6 }, { iceSpider: 4, iceGhost: 2.5, frostKnight: 2.4, yeti: 0.8 }],
};

// ---------- Bosse ----------
// Vier Rollen, auf jeder Karte dieselben: Stärke, Lohn und Art zu kämpfen. Wer sie spielt, steht in BOSS_VOLK. Erfolge,
// Spielstände und Tests nennen die Rolle.
const BOSSES = {
  slimeKing: { hp: 6000, speed: 3.0, dmg: 18, r: 2.3, h: 3.6, xp: 160, gold: 100, model: 'slimeKing' },
  golemLord: { hp: 90000, speed: 2.8, dmg: 34, r: 2.5, h: 5.2, xp: 400, gold: 200, model: 'golemLord' },
  witch: { hp: 140000, speed: 4.4, dmg: 36, r: 1.5, h: 4.6, xp: 600, gold: 260, model: 'witch', hover: true, keep: 8 },
  finalBoss: { hp: 340000, speed: 3.4, dmg: 42, r: 3.0, h: 7, xp: 0, gold: 0, model: 'finalBoss', final: true },
};
// Jede Karte hat vier eigene Bosse. Modell: assets/formen_<karte>_bosse.js, Name boss_<karte>_<rolle>; Bewegungen je stil in
// bosskoerper.js. wen: Name im 4. Fall · gross: Maßstab der Figur · zauber: Farbe der Kugeln und Ringe · rauch: Wolke beim
// Verschwinden · pfuetze: was die Pfützen sind (gift, feuer) · boden: Farbe der Schleimpfützen · brocken: was abplatzt · stimme: Klang und Tonhöhe
// (sonst die der Rolle, audio.js) · alles andere ersetzt den Wert der Rolle
const BOSS_VOLK = {
  hills: {
    slimeKing: { name: 'Schleimkönig', wen: 'den Schleimkönig', info: 'Hat eine Krone verschluckt und ihren König dazu. Springt hoch, kracht herunter und ruft seinen Hofstaat.', stil: 'schleim', gross: 2.15, attacks: ['slam', 'summon', 'slam'], zauber: 0x8fff3a, boden: [0.2, 0.42, 0.08] },
    golemLord: { name: 'Golemfürst', wen: 'den Golemfürsten', info: 'Eine Burgruine, die aufgestanden ist. Stampft, stürmt los und wirft mit Mauern.', stil: 'faust', gross: 2.6, attacks: ['slam', 'charge', 'rocks', 'charge'], zauber: 0xffae30 },
    witch: { name: 'Schamane Urgoth', wen: 'den Schamanen Urgoth', info: 'Spricht mit den Toten seines Stammes. Schickt Totenköpfe, Giftpfützen und Verstärkung.', stimme: ['stimmeRummser', 1.35], stil: 'stab', gross: 1.95, hover: false, attacks: ['homing', 'summon', 'puddles', 'spiral', 'blink', 'homing', 'puddles', 'spiral'], zauber: 0x9dff3a, rauch: 0x4a5a34, pfuetze: 'gift' },
    finalBoss: { name: 'Kriegsherr Brakka', wen: 'Kriegsherrn Brakka', info: 'Der Herr der Hügel. Seine Axt hat noch niemand zweimal gesehen – und wütend wird er schneller.', stil: 'waffe', gross: 3, attacks: ['slam', 'charge', 'burst', 'rocks', 'summon', 'burst'], zauber: 0xff7b3a },
  },
  autumn: {
    slimeKing: { name: 'Faulschlund', wen: 'den Faulschlund', info: 'Laub, Pilze und alles, was im Wald verrottet. Springt hoch und spuckt seine Brut aus.', stimme: ['stimmeSchleim', 0.88], stil: 'schleim', gross: 2.15, attacks: ['slam', 'summon', 'slam'], zauber: 0xffb040, boden: [0.3, 0.17, 0.05] },
    golemLord: { name: 'Wurzelvater', wen: 'den Wurzelvater', info: 'Der älteste Baum des Waldes. Er hat Füße bekommen, und er ist nicht gut gelaunt.', stimme: ['stimmeGolem', 0.85], stil: 'faust', gross: 2.6, attacks: ['slam', 'rocks', 'charge', 'summon'], brocken: 0x5a3d22, zauber: 0xff9a2a },
    witch: { name: 'Hexe Morla', wen: 'die Hexe Morla', info: 'Schwebt über dem Laub, zaubert Kugelspiralen und kocht aus Wanderern Giftpfützen.', stil: 'stab', gross: 1.95, attacks: ['spiral', 'homing', 'blink', 'puddles', 'summon', 'spiral', 'blink', 'homing'], zauber: 0xc07aff, rauch: 0x6a4a8a, pfuetze: 'gift' },
    finalBoss: { name: 'Der Erntefürst', wen: 'den Erntefürsten', info: 'Unter dem Kürbis ist nur Feuer. Er mäht, bis nichts mehr steht.', stimme: ['stimmeRummser', 1.12], stil: 'waffe', gross: 3, attacks: ['burst', 'charge', 'slam', 'summon', 'burst', 'rocks'], brocken: 0x9a4a18, zauber: 0xff8a20 },
  },
  moor: {
    slimeKing: { name: 'Seelenpfuhl', wen: 'den Seelenpfuhl', info: 'Das Moor selbst, voll mit denen, die darin versanken. Springt hoch und lässt sie frei.', stimme: ['stimmeSchleim', 0.75], stil: 'schleim', gross: 2.15, attacks: ['slam', 'summon', 'slam'], zauber: 0x58ff9a, boden: [0.05, 0.14, 0.09] },
    golemLord: { name: 'Knochenkoloss', wen: 'den Knochenkoloss', info: 'Aus hundert Gräbern zusammengesetzt. Schlägt mit den Fäusten derer zu, die er zerdrückt hat.', stimme: ['stimmeGolem', 1.15], stil: 'faust', gross: 2.6, attacks: ['charge', 'slam', 'rocks', 'slam'], brocken: 0xc4b794, zauber: 0x6affb0 },
    witch: { name: 'Banshee', wen: 'die Banshee', info: 'Wer sie schreien hört, hat nicht mehr viel Zeit. Taucht auf, verschwindet, schreit wieder.', stimme: ['stimmeHexe', 1.3], stil: 'stab', gross: 1.95, attacks: ['blink', 'spiral', 'homing', 'blink', 'summon', 'homing', 'spiral'], brocken: 0x9aa8a0, zauber: 0x7affd0, rauch: 0x3a5a58, pfuetze: 'gift' },
    finalBoss: { name: 'Der Moorkönig', wen: 'den Moorkönig', info: 'Seit vierhundert Jahren tot und immer noch im Amt. Sein Schwert ist schwerer als du.', stimme: ['stimmeRummser', 0.86], stil: 'waffe', gross: 3, attacks: ['slam', 'summon', 'burst', 'charge', 'rocks', 'burst'], brocken: 0x6a4c36, zauber: 0x4affa0 },
  },
  frost: {
    slimeKing: { name: 'Frostschlund', wen: 'den Frostschlund', info: 'Eis, das Hunger hat. Springt hoch, und wo er landet, splittert der Boden.', stimme: ['stimmeSchleim', 1.12], stil: 'schleim', gross: 2.15, attacks: ['slam', 'summon', 'slam'], zauber: 0x9fe4ff, boden: [0.4, 0.62, 0.75] },
    golemLord: { name: 'Gletscherfürst', wen: 'den Gletscherfürsten', info: 'Hat tausend Jahre geschlafen. Du hast ihn geweckt. Stürmt los und schleudert Eisblöcke.', stimme: ['stimmeGolem', 0.92], stil: 'faust', gross: 2.6, attacks: ['slam', 'charge', 'rocks', 'charge'], brocken: 0x9fcbe0, zauber: 0x8fdcff },
    witch: { name: 'Winterhexe Skadra', wen: 'die Winterhexe Skadra', info: 'Der Wind gehorcht ihr. Schwebt, friert den Boden ein und schickt Splitter, die dich finden.', stimme: ['stimmeHexe', 0.88], stil: 'stab', gross: 1.95, attacks: ['homing', 'spiral', 'blink', 'puddles', 'summon', 'spiral', 'blink', 'homing'], brocken: 0xa8d4e6, zauber: 0x8fe0ff, rauch: 0x8aa4b8, pfuetze: 'gift' },
    finalBoss: { name: 'Frostriese Hrungnir', wen: 'den Frostriesen Hrungnir', info: 'Der letzte der Riesen. Sein Hammer ist ein Stück Gletscher, und er zielt gut.', stimme: ['stimmeRummser', 0.74], stil: 'waffe', gross: 3, attacks: ['slam', 'rocks', 'charge', 'burst', 'summon', 'slam'], brocken: 0x9fcbe0, zauber: 0x7fe0ff },
  },
};
// Alles über den Boss einer Rolle auf einer Karte (einmal zusammengesetzt)
const BOSS_DEF = {};
// In der zweiten Ebene (ebene, sonst die der laufenden Runde) trägt er einen dämonischen Namen und hält mehr aus
const BOSS_TIEF = {
  hills: { golemLord: ['Der Aschekoloss', 'den Aschekoloss'], finalBoss: ['Höllenfürst Brakka', 'den Höllenfürsten Brakka'] },
  autumn: { golemLord: ['Der Glutwurzler', 'den Glutwurzler'], finalBoss: ['Der Seelenschnitter', 'den Seelenschnitter'] },
  moor: { golemLord: ['Der Schädelturm', 'den Schädelturm'], finalBoss: ['Der verdammte König', 'den verdammten König'] },
  frost: { golemLord: ['Der Schwarzeisfürst', 'den Schwarzeisfürsten'], finalBoss: ['Hrungnir der Verdammte', 'Hrungnir den Verdammten'] },
};
function bossDef(rolle, karte, ebene) {
  const k = (karte || (G && G.map) || 'hills') + ':' + rolle;
  if ((ebene || (!karte && G && G.ebene) || 1) === 2) {
    const o = BOSS_DEF[k + ':2'];
    if (o) return o;
    const B = bossDef(rolle, k.split(':')[0], 1), T = (BOSS_TIEF[B.karte] || {})[rolle], hp = CONFIG.EBENE2.bossHp[rolle];
    return (BOSS_DEF[k + ':2'] = Object.assign({}, B, { tief: true, hp: hp || B.hp * 2 }, T && { name: T[0], wen: T[1] }));
  }
  return BOSS_DEF[k] || (BOSS_DEF[k] = Object.assign({ rolle, karte: k.split(':')[0], figur: 'boss_' + k.replace(':', '_') }, BOSSES[rolle], BOSS_VOLK[k.split(':')[0]][rolle]));
}
// Im Gegnerbuch heißt jeder Boss wie seine Figur
const BOSS_FIGUREN = {};
for (const k in BOSS_VOLK) for (const r in BOSSES) BOSS_FIGUREN['boss_' + k + '_' + r] = [r, k];
function bossFigur(id) { const f = BOSS_FIGUREN[id]; return f ? bossDef(f[0], f[1]) : null; }

// ---------- Freischaltbares ----------
// Sterne gibt es am Ende jeder Runde und für Erfolge. In der Werkstatt werden sie gegen
// dauerhafte Verbesserungen getauscht, die für alle Helden gelten.
const SHOP = [
  { id: 'might', name: 'Kraft', desc: '+5 % Schaden', icon: ['tome', 'might'], stat: 'damage', per: 0.05, cost: [10, 20, 35, 55, 80] },
  { id: 'vitality', name: 'Lebenskraft', desc: '+10 Max-LP', icon: ['tome', 'vitality'], stat: 'maxHp', per: 10, cost: [8, 16, 28, 44, 64] },
  { id: 'swift', name: 'Flinke Füße', desc: '+3 % Lauftempo', icon: ['tome', 'swift'], stat: 'speed', per: 0.03, cost: [12, 26, 45] },
  { id: 'magnet', name: 'Magnet', desc: '+12 % Sammelradius', icon: ['tome', 'magnet'], stat: 'pickup', per: 0.12, cost: [8, 18, 32] },
  { id: 'luck', name: 'Glückspilz', desc: '+4 % Glück', icon: ['tome', 'luck'], stat: 'luck', per: 0.04, cost: [15, 30, 50] },
  { id: 'wisdom', name: 'Weisheit', desc: '+5 % Erfahrung', icon: ['tome', 'wisdom'], stat: 'xpGain', per: 0.05, cost: [12, 25, 42] },
  { id: 'gold', name: 'Startkapital', desc: '+15 Gold zu Beginn', icon: ['misc', 'gold'], stat: 'startGold', per: 15, cost: [10, 22, 38] },
  { id: 'reroll', name: 'Glückswürfel', desc: '+1 Neuwürfeln pro Runde', icon: ['misc', 'dice'], stat: 'rerolls', per: 1, cost: [25, 60] },
  { id: 'revive', name: 'Zweites Leben', desc: 'Einmal pro Runde mit halben LP wieder aufstehen', icon: ['misc', 'revive'], stat: 'revive', per: 1, cost: [120] },
  { id: 'armor', name: 'Dicke Haut', desc: '+2 % Rüstung', icon: ['tome', 'armor'], stat: 'armor', per: 0.02, cost: [20, 40, 70] },
  { id: 'regen', name: 'Zähigkeit', desc: '+0,2 LP pro Sekunde', icon: ['tome', 'regen'], stat: 'regen', per: 0.2, cost: [15, 35, 60] },
  { id: 'haggle', name: 'Feilscher', desc: 'Truhen 5 % billiger', icon: ['tome', 'greed'], stat: 'chestDiscount', per: 0.05, cost: [20, 45, 80] },
];

// Kosmetische Hüte, freigeschaltet über Erfolge
const HATS = {
  crown: { name: 'Krone' },
  slime: { name: 'Schleimhut' },
  tophat: { name: 'Zylinder' },
  witch: { name: 'Hexenhut' },
  party: { name: 'Partyhut' },
  propeller: { name: 'Propellermütze' },
  flowers: { name: 'Blumenkranz' },
  mushroom: { name: 'Pilzkappe' },
  halo: { name: 'Heiligenschein' },
  devil: { name: 'Teufelshörner' },
};

// Besiegte Gegner mit Zündschnur (Sprengkobold, Knallpilz, Eiszünder) über alle Runden
function sprenger(prof) { let n = 0; for (const id in ENEMIES) if (ENEMIES[id].fuse) n += prof.totals[id] || 0; return n; }
// run: Zusammenfassung der gerade beendeten Runde, prof: Spielerprofil, rec: Rekorde je Held
const ACHIEVEMENTS = [
  { id: 'firstWin', name: 'Erster Sieg', desc: 'Gewinne eine Runde.', stars: 20, hat: 'crown', extra: 'Albtraum und Karte Frostgipfel', check: (run) => run.victory },
  { id: 'slimeKing', name: 'Schleimbezwinger', desc: 'Besiege den ersten Zwischenboss.', stars: 5, hat: 'slime', extra: 'Karte Herbstwald', check: (run) => run.bosses.includes('slimeKing') },
  { id: 'golemLord', name: 'Kolossbrecher', desc: 'Besiege den zweiten Zwischenboss.', stars: 10, hat: 'tophat', extra: 'Karte Geistermoor', check: (run) => run.bosses.includes('golemLord') },
  { id: 'witch', name: 'Hexenjäger', desc: 'Besiege den dritten Zwischenboss.', stars: 15, hat: 'witch', check: (run) => run.bosses.includes('witch') },
  { id: 'kills', name: 'Arschtritt-Maschine', desc: 'Besiege 1000 Gegner in einer Runde.', stars: 10, hat: 'party', check: (run) => run.kills >= 1000 },
  { id: 'level', name: 'Überflieger', desc: 'Erreiche Stufe 60 in einer Runde.', stars: 15, hat: 'propeller', check: (run) => run.level >= 60 },
  { id: 'shrines', name: 'Pilger', desc: 'Nutze 5 Schreine in einer Runde.', stars: 10, hat: 'flowers', check: (run) => run.shrines >= 5 },
  {
    id: 'bombers', name: 'Sprengmeister', desc: 'Besiege insgesamt 250 Gegner, die explodieren.', stars: 10, hat: 'mushroom',
    check: (run, prof) => sprenger(prof) >= 250, progress: (prof) => [sprenger(prof), 250],
  },
  {
    id: 'allHeroes', name: 'Heldenhaft', desc: 'Gewinne mit allen fünf Helden.', stars: 40, hat: 'halo',
    check: (run, prof, rec) => CHARACTERS.every((c) => rec[c.id] && rec[c.id].wins),
    progress: (prof, rec) => [CHARACTERS.filter((c) => rec[c.id] && rec[c.id].wins).length, CHARACTERS.length],
  },
  {
    id: 'treasure', name: 'Schatzjäger', desc: 'Fang insgesamt 10 Schatzräuber.', stars: 15,
    check: (run, prof) => (prof.totals.treasure || 0) >= 10, progress: (prof) => [prof.totals.treasure || 0, 10],
  },
  { id: 'nightmare', name: 'Albtraumbezwinger', desc: 'Gewinne im Albtraum-Modus.', stars: 50, hat: 'devil', check: (run) => run.victory && run.nightmare },
  // ohne Hut: Karten, Tagesaufgabe und Heldenränge (Daten am Ende dieser Datei, Logik in meta.js)
  { id: 'mapAutumn', name: 'Laubsammler', desc: 'Gewinne im Herbstwald.', stars: 20, check: (run) => run.victory && run.map === 'autumn' },
  { id: 'mapMoor', name: 'Geisterjäger', desc: 'Gewinne im Geistermoor.', stars: 30, check: (run) => run.victory && run.map === 'moor' },
  { id: 'mapFrost', name: 'Gipfelstürmer', desc: 'Gewinne auf dem Frostgipfel.', stars: 40, check: (run) => run.victory && run.map === 'frost' },
  { id: 'daily', name: 'Tagwerk', desc: 'Schaffe eine Tagesaufgabe.', stars: 10, check: (run) => run.dailyDone },
  {
    id: 'streak', name: 'Dranbleiber', desc: 'Schaffe die Tagesaufgabe an 5 Tagen in Folge.', stars: 25,
    check: (run, prof) => (prof.daily.streak || 0) >= 5, progress: (prof) => [prof.daily.streak || 0, 5],
  },
  {
    id: 'rank5', name: 'Meisterheld', desc: 'Bringe einen Helden auf Rang 5.', stars: 30,
    check: (run, prof) => CHARACTERS.some((c) => (prof.heroXp[c.id] || 0) >= HERO_RANKS[4].fame),
    progress: (prof) => [Math.max(0, ...CHARACTERS.map((c) => prof.heroXp[c.id] || 0)), HERO_RANKS[4].fame],
  },
];

// Schwierigkeit: Faktoren auf LP, Schaden, Nachschub, Elite-Takt und Bosse; stars = Sterne am Rundenende.
// Albtraum gibt es erst nach dem ersten Sieg.
const DIFFICULTY = {
  easy: { name: 'Leicht', info: 'Schwächere Gegner, dafür weniger Sterne', hp: 0.75, grow: 0, dmg: 0.65, speed: 1, rate: 0.9, crowd: 1, elite: 1, bossHp: 0.7, bossDmg: 0.65, stars: 0.7 },
  normal: { name: 'Normal', info: 'So ist das Spiel gedacht', hp: 1, grow: 0, dmg: 1, speed: 1, rate: 1, crowd: 1, elite: 1, bossHp: 1, bossDmg: 1, stars: 1 },
  nightmare: { name: 'Albtraum', info: 'Viel stärkere Gegner, doppelt so viele Sterne', hp: 2.1, grow: 0.07, dmg: 1.75, speed: 1.1, rate: 1.25, crowd: 1.2, elite: 1.3, bossHp: 2, bossDmg: 1.35, stars: 2 },
};

// ---------- Tagesaufgabe ----------
// Jeden Tag ein fester Held und zwei Regeländerungen (Auswahl in meta.js, Wirkung in game.js).
// icon: [Symbolgruppe, id] wie beim SHOP; 'meta' = eigene Symbole aus meta.js.
const MUTATORS = {
  hordes: { name: 'Riesenhorden', desc: 'Jede Minute eine Horde, und sie ist 50 % größer.', icon: ['meta', 'hordes'] },
  glass: { name: 'Glaskanone', desc: '+50 % Schaden, aber 40 % weniger Max-LP.', icon: ['tome', 'might'] },
  goldRush: { name: 'Goldrausch', desc: 'Doppelt so viel Gold, Truhen kosten 50 % mehr.', icon: ['tome', 'greed'] },
  elites: { name: 'Eliteparade', desc: '2,5-mal so viele Elite-Gegner – und ihre Gratistruhen.', icon: ['meta', 'elites'] },
  tailwind: { name: 'Rückenwind', desc: '+25 % Lauftempo und ein zusätzlicher Luftsprung.', icon: ['tome', 'feather'] },
  bookworm: { name: 'Bücherwurm', desc: 'Du startest mit zwei zufälligen Büchern.', icon: ['tome', 'wisdom'] },
  treasure: { name: 'Schatzkarte', desc: 'Doppelt so viele Truhen in der Welt.', icon: ['meta', 'treasure'] },
  rapid: { name: 'Dauerfeuer', desc: '+30 % Angriffstempo, aber die Gegner haben 30 % mehr LP.', icon: ['tome', 'haste'] },
};
const DAILY = { minTime: 5 * 60, stars: 20, winStars: 40, streakStars: 5, streakMax: 25 };

// Heldenränge: Ruhm = Sterne, die ein Held in seinen Runden verdient. Die Boni zählen zusammen.
const HERO_RANKS = [
  { fame: 0 },
  { fame: 25, text: '+5 % Schaden', damage: 0.05 },
  { fame: 70, text: '+1 Neuwürfeln', rerolls: 1 },
  { fame: 150, text: 'Startwaffe auf Stufe 3', startLevel: 3 },
  { fame: 300, text: '+10 % Gold und Erfahrung', gold: 0.1, xpGain: 0.1 },
];
