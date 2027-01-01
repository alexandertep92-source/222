'use strict';
// Arschhero – Übersicht im Kampf: Wie viel Effekt darf ins Bild?
//
// Held, Gegner, Geschosse und rote Warnkreise gehen immer vor und bleiben, wie sie sind. Alles, was nur schmückt (Funken, Rauch,
// Ringe, Explosionen, Brandflecken, Zahlen), ordnet sich unter: durchscheinend, kleiner, kürzer und im Gedränge weniger davon.
// Die Spieler wählen unter „Effekte“ in den Einstellungen Wenig, Normal oder Viel. Die Spiellogik merkt nichts davon.
//
//   funken, rauch, splitter: so viele Teilchen höchstens gleichzeitig (ab der Hälfte kommen schon weniger dazu, siehe Klar.platz)
//   schein, gr, fleck: Leuchtpunkte – Deckkraft, Größe, größter Durchmesser in m · eigen: Deckkraft des Scheins um eigene Geschosse
//   dunst: Deckkraft von Rauchwolken · qualm: die der Rauchbombe
//   flaeche: Deckkraft von Ringen, Scheiben und Hieben · reif: große Ringe werden schmale Reifen · aura: der Lichtkreis [Fläche, Rand]
//   knall: Explosionen [Größe, Dauer, Deckkraft, höchstens so viele m groß], filme: so viele höchstens auf einmal · flammen: brennende Gegner mit Flamme
//   spur: Brandflecken und Risse [Deckkraft, Dauer, Glut in den Ritzen]
//   blitz: weißes Aufleuchten Getroffener [Stärke, ab so vielen zugleich schwächer] · rand: Glut an zerfallenden Körpern
//   kristall: [Größe, Schein] der Erfahrungskristalle · nachbild: blaue Schatten beim Sprint [Anzahl, Deckkraft] · licht: Explosion erhellt die Umgebung
//   zahlen: Anteil der Schadenszahlen, weit: so nah beieinander zählen sie zusammen [sonst, im Gedränge] (m), menge: ab so vielen Gegnern nur noch Krits, schrift: Größe
//   wackeln: Anteil am Wackeln des Bildes
const KLARHEIT = {
  wenig: { funken: 50, rauch: 24, splitter: 24, schein: 0.35, gr: 0.6, fleck: 1.3, eigen: 0.35, dunst: 0.3, qualm: 0.16, flaeche: 0.28, reif: true, aura: [0.035, 0.22],
    knall: [0.52, 0.55, 0.4, 3.6], filme: 3, flammen: 2, spur: [0.22, 0.25, 0.15], blitz: [0.09, 3], rand: 0.35, kristall: [0.72, 0.1], nachbild: [1, 0.16], licht: 0.14, zahlen: 0.2, weit: [2, 4], menge: 40, schrift: 0.78, wackeln: 0.35 },
  normal: { funken: 120, rauch: 56, splitter: 50, schein: 0.5, gr: 0.72, fleck: 1.9, eigen: 0.5, dunst: 0.42, qualm: 0.24, flaeche: 0.42, reif: true, aura: [0.05, 0.3],
    knall: [0.62, 0.62, 0.55, 5], filme: 4, flammen: 3, spur: [0.34, 0.32, 0.3], blitz: [0.16, 5], rand: 0.5, kristall: [0.82, 0.16], nachbild: [2, 0.24], licht: 0.26, zahlen: 0.35, weit: [1.4, 3], menge: 80, schrift: 0.85, wackeln: 0.55 },
  viel: { funken: 600, rauch: 380, splitter: 1e4, schein: 1, gr: 1, fleck: 99, eigen: 1, dunst: 1, qualm: 0.55, flaeche: 1, reif: false, aura: [0.15, 0.75],
    knall: [1, 1, 1, 99], filme: 99, flammen: 10, spur: [1, 1, 1], blitz: [1, 14], rand: 1, kristall: [1, 0.32], nachbild: [4, 0.5], licht: 1, zahlen: 1, weit: [0.7, 2], menge: 220, schrift: 1, wackeln: 1 },
};
const Klar = {
  w: KLARHEIT.normal, // was gerade gilt
  neu() { this.w = KLARHEIT[Settings.fx] || KLARHEIT.normal; },
  // Darf bei n von höchstens max noch eins dazu? Bis zur Hälfte immer, danach immer seltener
  platz(n, max) { return n < max * 0.5 || (n < max && fxZufall() > (n / max - 0.5) * 1.7); },
};
Klar.neu();
// Schein um eigene Geschosse und Waffen (weapons.js)
const EigenSchein = { add(x, y, z, size, r, g, b, a) { const K = Klar.w; FX.glow.add(x, y, z, size * K.gr, r, g, b, a * K.eigen); } };
