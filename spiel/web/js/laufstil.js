'use strict';
// Arschhero – Körperhaltung der Helden und Gegner: Rumpf, Kopf und Arme beim Stehen, Gehen, Rennen, Springen und Sprinten.
// Die Bewegungen aus dem KayKit-Paket gehören zu kleinen, großköpfigen Figuren: Sie halten die Arme starr vom Körper weg, im Sprung
// sogar waagrecht. An den großen, breiten Helden sah das nach ausgestreckten Armen aus. Hier bekommt jeder Held seine eigene
// Bewegung: gebeugte Arme, die gegengleich zu den Beinen schwingen, ein mitdrehender Rumpf, ein ruhiger Kopf und eine Haltung,
// die zur Waffe passt. Die Beine bleiben, ihr Takt wird am Clip gemessen.
//
// Winkel in Grad:
//   neigung: Oberkörper nach vorn · dreh: Schultern gegen die Hüfte (+ = rechte Schulter vor) · wiege: seitlich
//   r, l: Arm · schulter: Oberarm nach vorn (+) und hinten (−) · ab: Abstand vom Körper · ellbogen: Beugung (0 = gestreckt)
//   ein: Unterarm nach innen vor den Körper · rolle: Waffe nach außen (+) kippen · hand: Waffe nach vorn (+) neigen; der
//   Ausschlag gleicht das Auf und Ab des Unterarms aus (das Handgelenk hält die Waffe ruhig)
// Gehen und Rennen: [Mitte, Ausschlag] im Takt der Beine, die Arme gegeneinander, der rechte mit dem linken Bein; nick: Federn bei
// jedem Schritt. Stehen: [Mitte, Ausschlag] im Atem, beide Arme gleich. Sprung, Sprint, Jubel: feste Haltungen zu Zeiten (folge).
const LAUFSTIL = {
  knight: {
    Idle: { neigung: 2, dreh: -4, nick: 1.2, wiege: 0,
      r: { schulter: [-4, 1.5], ab: 20, ellbogen: [32, 3], ein: [4, 0], rolle: 16, hand: [42, 2] },
      l: { schulter: [12, 1.5], ab: 22, ellbogen: [78, 3], ein: [34, 0], rolle: 0, hand: [0, 0] } },
    Walking_A: { neigung: 3, dreh: 7, nick: 1, wiege: 1.5,
      r: { schulter: [-4, 16], ab: 18, ellbogen: [66, 7], ein: [2, 3], rolle: 20, hand: [30, 10] },
      l: { schulter: [8, 8], ab: 20, ellbogen: [80, 4], ein: [30, 3], rolle: 0, hand: [0, 0] } },
    Running_A: { neigung: 15, dreh: 12, nick: 2.5, wiege: 2,
      r: { schulter: [-12, 34], ab: 19, ellbogen: [84, 12], ein: [2, 5], rolle: 24, hand: [36, 24] },
      l: { schulter: [5, 18], ab: 20, ellbogen: [86, 7], ein: [32, 5], rolle: 0, hand: [0, 0] } },
    // Absprung: Schild hoch, Schwert holt aus · Flug: Schild vor dem Körper, Schwert hinten oben zum Schlag
    auf: { neigung: 6, dreh: -8, wiege: 0, r: { schulter: 8, ab: 24, ellbogen: 70, ein: 0, rolle: 22, hand: 16 }, l: { schulter: 44, ab: 24, ellbogen: 82, ein: 34, rolle: 0, hand: 0 } },
    flug: { neigung: 12, dreh: -16, wiege: 2, r: { schulter: -30, ab: 32, ellbogen: 82, ein: -6, rolle: 26, hand: 6 }, l: { schulter: 34, ab: 26, ellbogen: 84, ein: 32, rolle: 0, hand: 0 } },
    land: { neigung: 24, dreh: -6, wiege: 0, r: { schulter: -6, ab: 30, ellbogen: 52, ein: 0, rolle: 20, hand: 34 }, l: { schulter: 26, ab: 26, ellbogen: 80, ein: 32, rolle: 0, hand: 0 } },
    // Sprint: Schild voran wie ein Rammbock, das Schwert schleift hinterher
    sprint: { neigung: 20, dreh: -20, wiege: 0, r: { schulter: -46, ab: 24, ellbogen: 46, ein: 0, rolle: 20, hand: 30 }, l: { schulter: 46, ab: 20, ellbogen: 84, ein: 48, rolle: 0, hand: 0 } },
    sieg: { neigung: -5, dreh: 8, wiege: 0, r: { schulter: 158, ab: 16, ellbogen: 18, ein: 20, rolle: 0, hand: 78 }, l: { schulter: 18, ab: 28, ellbogen: 86, ein: 30, rolle: 0, hand: 0 } },
    // So hält er den freien Arm, während die andere Hand zuschlägt
    frei: { l: { schulter: 20, ab: 24, ellbogen: 84, ein: 30, rolle: 0, hand: 0 } },
  },
  archer: {
    Idle: { neigung: 1, dreh: 6, nick: 1.2, wiege: 1,
      r: { schulter: [-5, 1.5], ab: 15, ellbogen: [26, 3], ein: [14, 0], rolle: 0, hand: [0, 0] },
      l: { schulter: [8, 1.5], ab: 20, ellbogen: [42, 3], ein: [4, 0], rolle: 0, hand: [0, 0] } },
    Walking_A: { neigung: 2, dreh: 8, nick: 1, wiege: 2,
      r: { schulter: [-3, 22], ab: 12, ellbogen: [38, 12], ein: [10, 6], rolle: 0, hand: [0, 0] },
      l: { schulter: [0, 14], ab: 16, ellbogen: [52, 6], ein: [6, 3], rolle: 0, hand: [0, 0] } },
    Running_A: { neigung: 17, dreh: 13, nick: 2.5, wiege: 2,
      r: { schulter: [-8, 44], ab: 13, ellbogen: [92, 16], ein: [16, 12], rolle: 0, hand: [0, 0] },
      l: { schulter: [-6, 28], ab: 17, ellbogen: [74, 10], ein: [6, 6], rolle: 0, hand: [0, 0] } },
    auf: { neigung: 2, dreh: 8, wiege: 0, r: { schulter: 42, ab: 20, ellbogen: 88, ein: 22, rolle: 0, hand: 0 }, l: { schulter: 4, ab: 22, ellbogen: 62, ein: 4, rolle: 0, hand: 0 } },
    flug: { neigung: 12, dreh: -14, wiege: -3, r: { schulter: -36, ab: 28, ellbogen: 78, ein: 6, rolle: 0, hand: 0 }, l: { schulter: 34, ab: 24, ellbogen: 62, ein: 6, rolle: 0, hand: 0 } },
    land: { neigung: 26, dreh: 6, wiege: 0, r: { schulter: 10, ab: 26, ellbogen: 46, ein: 14, rolle: 0, hand: 0 }, l: { schulter: -4, ab: 26, ellbogen: 54, ein: 4, rolle: 0, hand: 0 } },
    sprint: { neigung: 24, dreh: 10, wiege: 0, r: { schulter: -48, ab: 22, ellbogen: 30, ein: 6, rolle: 0, hand: 0 }, l: { schulter: -34, ab: 22, ellbogen: 44, ein: 4, rolle: 0, hand: 0 } },
    sieg: { neigung: -5, dreh: -10, wiege: 0, r: { schulter: -16, ab: 44, ellbogen: 90, ein: 62, rolle: 0, hand: 0 }, l: { schulter: 152, ab: 16, ellbogen: 18, ein: 10, rolle: 0, hand: 84 } },
  },
  mage: {
    Idle: { neigung: 4, dreh: 4, nick: 1.2, wiege: 0,
      r: { schulter: [10, 1], ab: 24, ellbogen: [58, 1.5], ein: [0, 0], rolle: 20, hand: [-18, 1] },
      l: { schulter: [-4, 1.5], ab: 17, ellbogen: [44, 4], ein: [26, 2], rolle: 0, hand: [0, 0] } },
    Walking_A: { neigung: 5, dreh: 6, nick: 1, wiege: 2,
      r: { schulter: [14, 11], ab: 20, ellbogen: [78, 7], ein: [0, 2], rolle: 18, hand: [8, 12] },
      l: { schulter: [-2, 20], ab: 14, ellbogen: [46, 10], ein: [16, 6], rolle: 0, hand: [0, 0] } },
    Running_A: { neigung: 14, dreh: 10, nick: 2.5, wiege: 2,
      r: { schulter: [4, 22], ab: 21, ellbogen: [82, 9], ein: [0, 3], rolle: 26, hand: [20, 22] },
      l: { schulter: [-6, 42], ab: 15, ellbogen: [86, 16], ein: [18, 12], rolle: 0, hand: [0, 0] } },
    auf: { neigung: 2, dreh: 6, wiege: 0, r: { schulter: 34, ab: 24, ellbogen: 88, ein: 0, rolle: 24, hand: 4 }, l: { schulter: 10, ab: 26, ellbogen: 64, ein: 10, rolle: 0, hand: 0 } },
    flug: { neigung: 9, dreh: 12, wiege: 3, r: { schulter: 26, ab: 28, ellbogen: 92, ein: -4, rolle: 26, hand: 10 }, l: { schulter: -30, ab: 32, ellbogen: 66, ein: 4, rolle: 0, hand: 0 } },
    land: { neigung: 24, dreh: 6, wiege: 0, r: { schulter: 20, ab: 26, ellbogen: 74, ein: 0, rolle: 22, hand: 8 }, l: { schulter: -4, ab: 30, ellbogen: 46, ein: 10, rolle: 0, hand: 0 } },
    sprint: { neigung: 22, dreh: 16, wiege: 0, r: { schulter: 42, ab: 20, ellbogen: 70, ein: 4, rolle: 16, hand: 36 }, l: { schulter: -48, ab: 24, ellbogen: 34, ein: 4, rolle: 0, hand: 0 } },
    sieg: { neigung: -6, dreh: 6, wiege: 0, r: { schulter: 146, ab: 18, ellbogen: 26, ein: 10, rolle: 0, hand: 66 }, l: { schulter: 34, ab: 34, ellbogen: 74, ein: 0, rolle: 0, hand: 0 } },
  },
  ninja: {
    Idle: { neigung: 12, dreh: -8, nick: 1.4, wiege: 0,
      r: { schulter: [-14, 2], ab: 26, ellbogen: [50, 4], ein: [4, 0], rolle: 24, hand: [44, 2] },
      l: { schulter: [14, 2], ab: 24, ellbogen: [66, 4], ein: [14, 0], rolle: 20, hand: [34, 2] } },
    Walking_A: { neigung: 8, dreh: 8, nick: 1, wiege: 2,
      r: { schulter: [-6, 18], ab: 18, ellbogen: [58, 8], ein: [2, 4], rolle: 24, hand: [30, 10] },
      l: { schulter: [-6, 18], ab: 18, ellbogen: [58, 8], ein: [2, 4], rolle: 24, hand: [30, 10] } },
    Running_A: { neigung: 24, dreh: 13, nick: 2, wiege: 2,
      r: { schulter: [-18, 38], ab: 19, ellbogen: [80, 14], ein: [2, 8], rolle: 30, hand: [24, 22] },
      l: { schulter: [-18, 38], ab: 19, ellbogen: [80, 14], ein: [2, 8], rolle: 30, hand: [24, 22] } },
    auf: { neigung: 6, dreh: 10, wiege: 0, r: { schulter: 30, ab: 22, ellbogen: 92, ein: 10, rolle: 22, hand: 14 }, l: { schulter: -14, ab: 24, ellbogen: 66, ein: 0, rolle: 24, hand: 22 } },
    flug: { neigung: 20, dreh: -18, wiege: -4, r: { schulter: -44, ab: 32, ellbogen: 70, ein: -4, rolle: 30, hand: 14 }, l: { schulter: 40, ab: 22, ellbogen: 96, ein: 26, rolle: 16, hand: 20 } },
    land: { neigung: 32, dreh: 8, wiege: 0, r: { schulter: -18, ab: 30, ellbogen: 44, ein: 0, rolle: 28, hand: 40 }, l: { schulter: 16, ab: 26, ellbogen: 60, ein: 10, rolle: 24, hand: 36 } },
    // Sprint: beide Klingen weit nach hinten
    sprint: { neigung: 30, dreh: 0, wiege: 0, r: { schulter: -62, ab: 24, ellbogen: 16, ein: 0, rolle: 34, hand: 52 }, l: { schulter: -62, ab: 24, ellbogen: 16, ein: 0, rolle: 34, hand: 52 } },
    sieg: { neigung: -4, dreh: 0, wiege: 0, r: { schulter: 150, ab: 12, ellbogen: 34, ein: 54, rolle: 0, hand: 84 }, l: { schulter: 150, ab: 12, ellbogen: 34, ein: 54, rolle: 0, hand: 84 } },
    frei: { l: { schulter: -6, ab: 24, ellbogen: 78, ein: 8, rolle: 26, hand: 26 } },
  },
  dwarf: {
    // Axt auf der Schulter, die linke Faust in der Hüfte
    Idle: { neigung: 1, dreh: 5, nick: 1.4, wiege: 0,
      r: { schulter: [6, 1.5], ab: 26, ellbogen: [104, 2], ein: [0, 0], rolle: 18, hand: [-22, 1] },
      l: { schulter: [-16, 1], ab: 46, ellbogen: [88, 2], ein: [66, 0], rolle: 0, hand: [0, 0] } },
    Walking_A: { neigung: 4, dreh: 9, nick: 1.5, wiege: 4,
      r: { schulter: [6, 10], ab: 24, ellbogen: [100, 6], ein: [0, 3], rolle: 16, hand: [-14, 8] },
      l: { schulter: [-2, 24], ab: 20, ellbogen: [50, 12], ein: [14, 6], rolle: 0, hand: [0, 0] } },
    Running_A: { neigung: 13, dreh: 14, nick: 3, wiege: 4,
      r: { schulter: [2, 18], ab: 25, ellbogen: [104, 8], ein: [0, 4], rolle: 20, hand: [-14, 14] },
      l: { schulter: [-6, 44], ab: 20, ellbogen: [88, 18], ein: [18, 12], rolle: 0, hand: [0, 0] } },
    auf: { neigung: 0, dreh: -6, wiege: 0, r: { schulter: 34, ab: 26, ellbogen: 108, ein: 0, rolle: 18, hand: -16 }, l: { schulter: 34, ab: 24, ellbogen: 88, ein: 20, rolle: 0, hand: 0 } },
    // Flug: Axt über dem Kopf, bereit zum Spalten
    flug: { neigung: 4, dreh: -14, wiege: 3, r: { schulter: 72, ab: 24, ellbogen: 102, ein: -6, rolle: 14, hand: -20 }, l: { schulter: 28, ab: 32, ellbogen: 70, ein: 14, rolle: 0, hand: 0 } },
    land: { neigung: 26, dreh: 8, wiege: 0, r: { schulter: 30, ab: 24, ellbogen: 74, ein: 0, rolle: 16, hand: 10 }, l: { schulter: -8, ab: 32, ellbogen: 52, ein: 8, rolle: 0, hand: 0 } },
    // Sprint: mit der linken Schulter voran
    sprint: { neigung: 22, dreh: -22, wiege: 0, r: { schulter: -18, ab: 28, ellbogen: 98, ein: 0, rolle: 22, hand: -12 }, l: { schulter: 40, ab: 28, ellbogen: 108, ein: 40, rolle: 0, hand: 0 } },
    sieg: { neigung: -6, dreh: 6, wiege: 0, r: { schulter: 150, ab: 20, ellbogen: 22, ein: 10, rolle: 0, hand: 80 }, l: { schulter: 138, ab: 26, ellbogen: 62, ein: 20, rolle: 0, hand: 0 } },
  },
};
// Sprung und Sprint als Folge von Haltungen: [Zeitanteil, Haltung]; flattern: Arme schwingen im Flug leicht nach (Grad)
const LAUF_FOLGE = {
  Jump_Start: { folge: [[0, 'land'], [0.42, 'land'], [0.68, 'auf'], [1, 'flug']], flattern: 0 },
  Jump_Idle: { folge: [[0, 'flug'], [1, 'flug']], flattern: 5 },
  Jump_Land: { folge: [[0, 'flug'], [0.3, 'land'], [0.62, 'land'], [1, 'Idle']], flattern: 0 },
  Dodge_Forward: { folge: [[0, 'sprint'], [1, 'sprint']], flattern: 2 },
  Cheer: { folge: [[0, 'holt'], [0.22, 'sieg'], [0.5, 'holt'], [0.72, 'sieg'], [1, 'holt']], flattern: 0 }, // reißt die Waffe zweimal hoch
};
// Gegner mit Skelett (gegner.js, stil): Haltung beim Laufen; im Stehen dieselbe, nur im Atem statt im Schritt. Dazu kommt die
// gebeugte Haltung ihres Körperbaus (tools/formen/koerper.mjs).
const GEGNERSTIL = {
  // kleine Diebe: huschen geduckt, beide Arme angewinkelt vor dem Leib
  huschen: { neigung: 2, dreh: 15, nick: 4, wiege: 6,
    r: { schulter: [26, 30], ab: 24, ellbogen: [82, 14], ein: [8, 8], rolle: 14, hand: [22, 20] }, l: { schulter: [24, 32], ab: 22, ellbogen: [86, 14], ein: [18, 10], rolle: 0, hand: [0, 0] } },
  dolche: { neigung: 6, dreh: 14, nick: 4, wiege: 5,
    r: { schulter: [26, 32], ab: 24, ellbogen: [78, 12], ein: [8, 8], rolle: 22, hand: [30, 18] }, l: { schulter: [26, 32], ab: 24, ellbogen: [78, 12], ein: [8, 8], rolle: 22, hand: [30, 18] } },
  // Kolosse: Die schweren Arme hängen und pendeln, die Schultern rollen mit
  schwer: { neigung: 3, dreh: 17, nick: 2, wiege: 7,
    r: { schulter: [22, 26], ab: 25, ellbogen: [34, 10], ein: [14, 5], rolle: 0, hand: [0, 0] }, l: { schulter: [22, 26], ab: 25, ellbogen: [34, 10], ein: [14, 5], rolle: 0, hand: [0, 0] } },
  // große Waffe auf der Schulter, der freie Arm schwingt kräftig
  schulter: { neigung: 5, dreh: 13, nick: 3, wiege: 4,
    r: { schulter: [18, 14], ab: 30, ellbogen: [106, 7], ein: [-6, 4], rolle: 30, hand: [-36, 12] }, l: { schulter: [14, 40], ab: 22, ellbogen: [72, 16], ein: [14, 10], rolle: 0, hand: [0, 0] } },
  // Großschwert seitlich nach hinten, wie zum Schlag geholt
  grossschwert: { neigung: 10, dreh: 10, nick: 2.5, wiege: 3,
    r: { schulter: [-6, 16], ab: 26, ellbogen: [44, 8], ein: [0, 4], rolle: 22, hand: [96, 10] }, l: { schulter: [14, 36], ab: 20, ellbogen: [84, 14], ein: [18, 10], rolle: 0, hand: [0, 0] } },
  schild: { neigung: 5, dreh: 9, nick: 3, wiege: 3,
    r: { schulter: [8, 28], ab: 24, ellbogen: [80, 10], ein: [0, 5], rolle: 20, hand: [24, 20] }, l: { schulter: [40, 8], ab: 20, ellbogen: [88, 4], ein: [66, 4], rolle: 0, hand: [0, 0] } },
  // Zauberer: Stab in der Rechten, die Linke krallt vor dem Leib
  stab: { neigung: 3, dreh: 8, nick: 1.5, wiege: 3,
    r: { schulter: [22, 12], ab: 22, ellbogen: [70, 7], ein: [0, 3], rolle: 16, hand: [-4, 12] }, l: { schulter: [20, 20], ab: 20, ellbogen: [70, 10], ein: [26, 8], rolle: 0, hand: [0, 0] } },
  // Gerippe: Klinge erhoben, die andere Hand greift nach vorn
  klinge: { neigung: 4, dreh: 12, nick: 4, wiege: 7,
    r: { schulter: [36, 16], ab: 30, ellbogen: [98, 10], ein: [-4, 4], rolle: 22, hand: [-4, 12] }, l: { schulter: [46, 26], ab: 20, ellbogen: [54, 14], ein: [12, 8], rolle: 0, hand: [0, 0] } },
  // Untote: beide Arme nach vorn gestreckt, schlurfend
  greifen: { neigung: 5, dreh: 9, nick: 2, wiege: 8,
    r: { schulter: [98, 9], ab: 15, ellbogen: [24, 10], ein: [6, 4], rolle: 0, hand: [0, 0] }, l: { schulter: [84, 11], ab: 17, ellbogen: [36, 10], ein: [8, 4], rolle: 0, hand: [0, 0] } },

  // Bosse (bosskoerper.js): groß und langsam, jeder Schritt hat Gewicht
  koloss: { neigung: 4, dreh: 15, nick: 2, wiege: 6,
    r: { schulter: [14, 26], ab: 27, ellbogen: [36, 12], ein: [14, 6], rolle: 0, hand: [0, 0] }, l: { schulter: [14, 26], ab: 27, ellbogen: [36, 12], ein: [14, 6], rolle: 0, hand: [0, 0] } },
  // Axt, Sense, Schwert oder Hammer aufrecht neben dem Kopf, der freie Arm schwingt breit mit
  traeger: { neigung: 2, dreh: 12, nick: 1.5, wiege: 4,
    r: { schulter: [20, 12], ab: 34, ellbogen: [72, 8], ein: [-6, 3], rolle: 26, hand: [2, 14] }, l: { schulter: [4, 30], ab: 24, ellbogen: [44, 14], ein: [12, 6], rolle: 0, hand: [0, 0] } },
  zauberin: { neigung: 2, dreh: 7, nick: 1.5, wiege: 3,
    r: { schulter: [30, 12], ab: 24, ellbogen: [66, 7], ein: [0, 3], rolle: 16, hand: [-6, 12] }, l: { schulter: [18, 18], ab: 24, ellbogen: [72, 10], ein: [22, 8], rolle: 0, hand: [0, 0] } },
};
// Hiebe mit einer Hand: Der andere Arm bleibt in der Haltung „frei“, statt zur Seite auszufahren
const LAUF_FREI = ['1H_Melee_Attack_Slice_Horizontal', '1H_Melee_Attack_Stab'];

// Ruck eines Treffers zur Zeit t (s): in 50 ms voll da, federt dann aus
const laufRuck = (t) => (t < 0.05 ? t / 0.05 : Math.exp(-(t - 0.05) * 9) * Math.cos((t - 0.05) * 14));

const Laufstil = {
  _fertig: {},
  // Bewegungen eines Helden: wie clips, aber mit seinem eigenen Oberkörper. Einmal gerechnet, dann geteilt.
  clips(id, clips, bau) {
    const S = LAUFSTIL[id];
    if (!S || !clips) return clips;
    if (!this._fertig[id]) {
      const neu = {};
      for (const name of ['Idle', 'Walking_A', 'Running_A']) if (S[name] && clips[name]) neu[name] = this.bewegung(clips[name], bau, name === 'Idle' ? this.atem(S.Idle) : this.gang(S[name], clips[name], bau), 24);
      for (const name in LAUF_FOLGE) if (clips[name]) neu[name] = this.bewegung(clips[name], bau, this.folge(S, LAUF_FOLGE[name]), 12);
      if (S.frei) for (const name of LAUF_FREI) if (clips[name]) neu[name] = this.einarmig(clips[name], bau, S.frei);
      this._fertig[id] = Object.assign({}, clips, neu);
    }
    return this._fertig[id];
  },

  // Gegner (Crowd.backen) und Bosse: Clip zum Laufen, Stehen, für Treffer oder Hiebe mit der Haltung stil
  gegner(stil, clip, bau) {
    const S = GEGNERSTIL[stil], n = clip.name;
    if (!S) throw new Error('Laufstil fehlt: ' + stil);
    if (n.startsWith('1H_')) return this.einarmig(clip, bau, { l: this.atem(this.ruhig(S))(0).l });
    return this.bewegung(clip, bau, n.startsWith('Idle') ? this.atem(this.ruhig(S)) : n.startsWith('Hit') ? this.treffer(this.ruhig(S)) : this.gang(S, clip, bau), 24);
  },
  // Aus einer Laufhaltung die zum Stehen: dieselbe Mitte, nur ein Hauch Bewegung
  ruhig(S) {
    const arm = (A) => Object.assign({}, A, { schulter: [A.schulter[0], 2], ellbogen: [A.ellbogen[0], 4], ein: [A.ein[0], 1], hand: [A.hand[0], 2] });
    return { neigung: S.neigung, dreh: 0, nick: 1.8, wiege: 0, r: arm(S.r), l: arm(S.l) };
  },

  // ---------- Haltungen über die Zeit (t: 0…1) ----------
  // Gehen und Rennen: null0 ist der Zeitpunkt, zu dem der linke Fuß am weitesten vorn steht
  gang(S, clip, bau) {
    const null0 = this.takt(clip, bau, 24), welle = (t, spaet) => Math.cos((t - null0 - spaet) * TAU);
    const arm = (A, seite, t) => {
      const sw = welle(t, 0.02) * seite, sp = welle(t, 0.07) * seite; // der Unterarm läuft dem Oberarm etwas nach
      return { schulter: A.schulter[0] + A.schulter[1] * sw, ab: A.ab, ellbogen: A.ellbogen[0] + A.ellbogen[1] * sp, ein: A.ein[0] + A.ein[1] * sp, rolle: A.rolle, hand: A.hand[0] + A.hand[1] * sp };
    };
    return (t) => ({ neigung: S.neigung + Math.cos((t - null0 - 0.07) * 2 * TAU) * S.nick, dreh: S.dreh * welle(t, 0), wiege: Math.sin((t - null0) * TAU) * S.wiege, r: arm(S.r, 1, t), l: arm(S.l, -1, t) });
  },
  atem(S) {
    const arm = (A, t) => {
      const w = Math.sin((t - 0.06) * TAU), v = (x) => x[0] + x[1] * w;
      return { schulter: v(A.schulter), ab: A.ab + w * 0.8, ellbogen: v(A.ellbogen), ein: v(A.ein), rolle: A.rolle, hand: v(A.hand) };
    };
    return (t) => ({ neigung: S.neigung - Math.sin(t * TAU) * S.nick, dreh: S.dreh, wiege: S.wiege, r: arm(S.r, t), l: arm(S.l, t) });
  },
  // Getroffen: Der Rumpf wird zurückgeworfen und federt nach, die Arme bleiben fast in ihrer Haltung
  treffer(S) {
    const P0 = this.atem(S)(0);
    return (t) => {
      const k = laufRuck(t * 0.5), P = this.mische(P0, P0, 0);
      P.neigung -= 22 * k; P.dreh += 16 * k; P.wiege += 6 * k;
      for (const A of [P.r, P.l]) { A.schulter += 20 * k; A.ab += 7 * k; A.ellbogen -= 10 * k; }
      return P;
    };
  },
  folge(S, F) {
    const fest = (n) => (n === 'Idle' ? this.atem(S.Idle)(0) : n === 'holt' ? this.mische(S.sieg, fest('Idle'), 0.24) : S[n]);
    return (t) => {
      const L = F.folge;
      let i = 0;
      while (i < L.length - 2 && t > L[i + 1][0]) i++;
      const P = this.mische(fest(L[i][1]), fest(L[i + 1][1]), smoothstep(L[i][0], L[i + 1][0], t)), w = Math.sin(t * TAU) * F.flattern, v = Math.cos(t * TAU) * F.flattern;
      P.r.schulter += w; P.l.schulter += w * 0.8; P.r.ab += v * 0.6; P.l.ab += v * 0.6; P.r.ellbogen += v; P.l.ellbogen += v;
      return P;
    };
  },
  mische(a, b, k) {
    const o = {};
    for (const n in a) o[n] = typeof a[n] === 'number' ? lerp(a[n], b[n], k) : this.mische(a[n], b[n], k);
    return o;
  },
  // Takt der Beine: Zeitpunkt (0…1), zu dem der linke Fuß am weitesten vorn ist (erste Welle von links minus rechts)
  takt(clip, bau, n) {
    const f = Formen.skelett(bau), mixer = new THREE.AnimationMixer(f.root), l = new THREE.Vector3(), r = new THREE.Vector3();
    let c = 0, s = 0;
    mixer.clipAction(clip).play();
    for (let i = 0; i < n; i++) {
      mixer.setTime((i / n) * clip.duration); f.root.updateMatrixWorld(true);
      const d = l.setFromMatrixPosition(f.bones.footl.matrixWorld).z - r.setFromMatrixPosition(f.bones.footr.matrixWorld).z, w = (i / n) * TAU;
      c += d * Math.cos(w); s += d * Math.sin(w);
    }
    mixer.stopAllAction(); mixer.uncacheRoot(f.root);
    return Math.atan2(s, c) / TAU;
  },

  // ---------- Haltung → Knochen ----------
  // Arm (a: 'l' oder 'r') in die Haltung A bringen, gemessen im Raum der Brust. ruhe: Drehungen der Armknochen in der Ruhepose
  // (Arme waagrecht zur Seite, Ellbogenachse senkrecht)
  arm(B, a, A, ruhe) {
    const G = Math.PI / 180, V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion(), aus = a === 'l' ? 1 : -1;
    const schulter = A.schulter * G, ab = A.ab * G, beuge = A.ellbogen * G, ein = A.ein * G;
    // Oberarm o: hängt, schwingt um die Querachse, steht um ab vom Körper weg; Unterarm u: gebeugt nach vorn und innen
    const o = V().set(aus * Math.sin(ab), -Math.cos(ab) * Math.cos(schulter), Math.cos(ab) * Math.sin(schulter));
    const vor = V().set(0, Math.sin(schulter), Math.cos(schulter)), innen = V().crossVectors(vor, o);
    if (innen.x * aus > 0) innen.negate();
    const biege = vor.multiplyScalar(Math.cos(ein)).addScaledVector(innen, Math.sin(ein)).normalize();
    const u = o.clone().multiplyScalar(Math.cos(beuge)).addScaledVector(biege, Math.sin(beuge)), h = V().crossVectors(o, biege).normalize();
    const basis = (x, y) => new THREE.Matrix4().makeBasis(x, y, V().crossVectors(x, y)), E = basis(V().set(aus, 0, 0), V().set(0, -aus, 0)).transpose();
    const qo = Q().setFromRotationMatrix(basis(o, h).multiply(E)), qu = Q().setFromRotationMatrix(basis(u, h).multiply(E));
    qu.premultiply(Q().setFromAxisAngle(u, -A.rolle * G * aus));
    const waffe = V().set(0, 0, 1).applyQuaternion(qu), quer = V().crossVectors(waffe, u).normalize(), qh = Q().setFromAxisAngle(quer, A.hand * G).multiply(qu);
    const wo = qo.multiply(ruhe['upperarm' + a]), wu = qu.multiply(ruhe['lowerarm' + a]), wh = qh.multiply(ruhe['wrist' + a]);
    B['upperarm' + a].quaternion.copy(wo);
    B['lowerarm' + a].quaternion.copy(wo.clone().invert().multiply(wu));
    B['wrist' + a].quaternion.copy(wu.clone().invert().multiply(wh));
  },
  ruhe(B) {
    const R = {};
    for (const a of ['l', 'r']) for (const k of ['upperarm', 'lowerarm', 'wrist']) R[k + a] = B[k + a].getWorldQuaternion(new THREE.Quaternion());
    return R;
  },
  haltung(B, P, ruhe, bau) {
    const X = new THREE.Vector3(1, 0, 0), Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1);
    const dreh = (k, achse, grad) => B[k].quaternion.multiply(_lq.setFromAxisAngle(achse, grad * Math.PI / 180));
    for (const k of ['spine', 'chest', 'head']) B[k].quaternion.identity();
    dreh('spine', Y, P.dreh * 0.4); dreh('spine', X, P.neigung * 0.55); dreh('spine', Z, P.wiege * 0.5);
    dreh('chest', Y, P.dreh * 0.6); dreh('chest', X, P.neigung * 0.45); dreh('chest', Z, P.wiege * 0.5);
    dreh('head', X, -P.neigung * 0.8); dreh('head', Y, -P.dreh * 0.9); dreh('head', Z, -P.wiege * 0.8); // der Kopf bleibt ruhig
    for (const k in bau) B[k].quaternion.multiply(_lq.setFromAxisAngle(X, bau[k]));
    for (const a of ['l', 'r']) this.arm(B, a, P[a], ruhe);
  },
  // Clip mit neuem Oberkörper: Alles vom alten fällt weg (die Hände bleiben in der Ruhelage am Unterarm), die Beine bleiben
  bewegung(clip, bau, lage, n) {
    const B = Formen.skelett(bau).bones, K = bau && FORMEN_DATEN.koerper[bau].haltung, ruhe = this.ruhe(B), eigen = ['spine', 'chest', 'head', 'upperarml', 'lowerarml', 'wristl', 'upperarmr', 'lowerarmr', 'wristr'], T = [], R = {};
    for (const k of eigen) R[k] = [];
    for (let i = 0; i <= n; i++) {
      this.haltung(B, lage(i / n), ruhe, K);
      T.push((i / n) * clip.duration);
      for (const k of eigen) this.merke(R[k], B[k].quaternion);
    }
    return this.neuerClip(clip, (k) => KAY_UPPER.has(k), eigen.map((k) => new THREE.QuaternionKeyframeTrack(k + '.quaternion', T, R[k])));
  },
  // Hieb mit einer Hand: nur der freie Arm wechselt in seine Haltung
  einarmig(clip, bau, frei) {
    const B = Formen.skelett(bau).bones, ruhe = this.ruhe(B), dazu = [], weg = new Set();
    for (const a in frei) {
      this.arm(B, a, frei[a], ruhe);
      for (const k of ['upperarm', 'lowerarm', 'wrist', 'hand', 'handslot']) weg.add(k + a);
      for (const k of ['upperarm', 'lowerarm', 'wrist']) dazu.push(new THREE.QuaternionKeyframeTrack(k + a + '.quaternion', [0], B[k + a].quaternion.toArray()));
    }
    return this.neuerClip(clip, (k) => weg.has(k), dazu);
  },
  neuerClip(clip, weg, dazu) { return new THREE.AnimationClip(clip.name, clip.duration, clip.tracks.filter((t) => !weg(t.name.slice(0, t.name.lastIndexOf('.')))).concat(dazu)); },
  // Drehung anhängen, ohne Vorzeichenwechsel zur vorigen (q und −q sind dieselbe Drehung)
  merke(L, q) {
    const l = L.length, v = l && L[l - 4] * q.x + L[l - 3] * q.y + L[l - 2] * q.z + L[l - 1] * q.w < 0 ? -1 : 1;
    L.push(q.x * v, q.y * v, q.z * v, q.w * v);
  },
};
const _lq = new THREE.Quaternion();
