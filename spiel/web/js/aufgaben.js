'use strict';
// Arschhero – Tägliche Aufgaben und Login-Bonus.
// Jeden Tag drei Aufgaben aus AUFGABEN; wer alle drei schafft, bekommt dazu Diamanten. Gezählt wird am Ende jeder Runde
// (Aufgaben.runde) und beim Schmieden und Lernen (Aufgaben.zaehle). Profile.tag: { key, liste: [{ id, ziel, n, geholt }], alle }
// Login-Bonus: sieben Felder, jeden Tag eines. Ein verpasster Tag setzt nichts zurück. Profile.login: { key, tag }
// Die Uhr zurückzustellen bringt nichts: Ein neuer Tag zählt nur, wenn sein Datum größer ist als das letzte.

// ziele: [leicht, schwer] – je nach Erfahrung des Spielers · wert: was eine Runde beiträgt · max: zählt die beste Runde, nicht
// die Summe · geht: nur anbieten, wenn es machbar ist · seelen: Belohnung
const AUFGABEN = {
  toeten: { text: (n) => `Besiege ${n} Gegner`, ziele: [800, 3000], seelen: [25, 40], icon: ['misc', 'skull'], wert: (r) => r.kills },
  elite: { text: (n) => `Besiege ${n} Elite-Gegner`, ziele: [5, 20], seelen: [25, 40], icon: ['meta', 'elites'], wert: (r) => r.elite },
  bosse: { text: (n) => (n === 1 ? 'Besiege einen Boss' : `Besiege ${n} Bosse`), ziele: [1, 4], seelen: [25, 45], icon: ['misc', 'daemon'], wert: (r) => r.bosses.length },
  truhen: { text: (n) => `Öffne ${n} Truhen`, ziele: [6, 18], seelen: [20, 35], icon: ['faehig', 'truhe'], wert: (r) => r.truhen },
  schreine: { text: (n) => `Nutze ${n} Schreine`, ziele: [2, 5], seelen: [20, 35], icon: ['misc', 'shrine'], wert: (r) => r.shrines },
  zeit: { text: (n) => `Überlebe insgesamt ${n} Minuten`, ziele: [12, 30], seelen: [25, 40], icon: ['misc', 'clock'], wert: (r) => r.minuten },
  stufe: { text: (n) => `Erreiche Stufe ${n} in einer Runde`, ziele: [15, 40], seelen: [25, 40], icon: ['misc', 'level'], max: true, wert: (r) => r.level },
  gold: { text: (n) => `Sammle ${n} Gold`, ziele: [1500, 6000], seelen: [20, 35], icon: ['misc', 'gold'], wert: (r) => r.gold },
  ansturm: { text: (n) => (n === 1 ? 'Überstehe einen Ansturm' : `Überstehe ${n} Anstürme`), ziele: [1, 3], seelen: [30, 45], icon: ['meta', 'hordes'], wert: (r) => r.anstuerme },
  raeuber: { text: (n) => `Fang ${n} Schatzräuber`, ziele: [2, 6], seelen: [25, 40], icon: ['meta', 'treasure'], wert: (r) => r.raeuber },
  serie: { text: (n) => `Schaffe eine Serie von ${n} Besiegten`, ziele: [80, 300], seelen: [25, 40], icon: ['misc', 'power'], max: true, wert: (r) => r.serie },
  meister: { text: (n) => (n === 1 ? 'Erschaffe eine Meisterwaffe' : `Erschaffe ${n} Meisterwaffen`), ziele: [1, 2], seelen: [35, 50], icon: ['misc', 'trophy'], geht: () => Profile.ach.slimeKing, wert: (r) => r.meister },
  beute: { text: (n) => `Erbeute ${n} Ausrüstungsstücke`, ziele: [2, 6], seelen: [25, 40], icon: ['faehig', 'ruestung'], wert: (r) => r.beute },
  held: { text: (n, c) => `Spiele ${n} Minuten mit ${c.name}`, ziele: [10, 20], seelen: [30, 45], held: true, icon: ['faehig', 'held'], wert: (r, a) => (r.char === a.held ? r.minuten : 0) },
  karte: { text: (n, c, m) => `Halte ${n} Minuten durch: ${m.name}`, ziele: [10, 20], seelen: [30, 45], karte: true, icon: ['misc', 'map'], max: true, wert: (r, a) => (r.map === a.karte ? r.minuten : 0) },
  herausforderung: { text: () => 'Schaffe die Tagesherausforderung', ziele: [1, 1], seelen: [30, 30], icon: ['meta', 'calendar'], wert: (r) => (r.dailyDone ? 1 : 0) },
  schmieden: { text: (n) => (n === 1 ? 'Verschmelze einmal Ausrüstung' : `Verschmelze ${n}-mal Ausrüstung`), ziele: [1, 2], seelen: [25, 35], icon: ['faehig', 'amboss'], geht: () => Schmiede.moeglich(), wert: () => 0 },
  lernen: { text: (n) => `Verbessere ${n}-mal eine Fähigkeit`, ziele: [2, 3], seelen: [20, 30], icon: ['faehig', 'baum'], wert: () => 0 },
};
const AUFGABEN_ZAHL = 3, AUFGABEN_ALLE = 10; // Diamanten für alle drei
const LOGIN = [
  { seelen: 20 }, { seelen: 30 }, { beute: 'bonus1' }, { seelen: 50 }, { beute: 'bonus2' }, { seelen: 80 }, { diamanten: 50 },
];

// Ist seit key ein neuer Tag? Wer die Uhr etwas zurückstellt, holt nichts doppelt. Stand sie einmal weit in der
// Zukunft, darf das den Spieler nicht für immer aussperren.
function neuerTag(key) { const h = todayKey(); return h > key || !/^\d{4}-/.test(key) || new Date(key) - new Date(h) > 2.5 * 864e5; }

const Aufgaben = {
  // Liste für heute; legt sie an, sobald ein neuer Tag beginnt
  heute() {
    const key = todayKey();
    let T = Profile.tag;
    if (!T || !Array.isArray(T.liste) || neuerTag(T.key) || T.liste.some((a) => !a || !AUFGABEN[a.id])) {
      const d = new Date(), rnd = mulberry32(d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate() + 77);
      const geuebt = (Profile.totals.kills || 0) > 25000 ? 1 : (Profile.totals.kills || 0) > 6000 ? 0.5 : 0;
      const ids = Object.keys(AUFGABEN).filter((id) => !AUFGABEN[id].geht || AUFGABEN[id].geht()), liste = [];
      while (liste.length < AUFGABEN_ZAHL && ids.length) {
        const id = ids.splice(Math.floor(rnd() * ids.length), 1)[0], A = AUFGABEN[id], z = A.ziele, roh = z[0] + (z[1] - z[0]) * geuebt;
        const ziel = roh >= 1000 ? Math.round(roh / 500) * 500 : roh >= 100 ? Math.round(roh / 50) * 50 : Math.max(1, Math.round(roh));
        const a = { id, ziel, n: 0, seelen: Math.round((A.seelen[0] + (A.seelen[1] - A.seelen[0]) * geuebt) / 5) * 5 };
        if (A.held) a.held = CHARACTERS[Math.floor(rnd() * CHARACTERS.length)].id;
        if (A.karte) { const M = Object.keys(MAPS).filter(mapUnlocked); a.karte = M[Math.floor(rnd() * M.length)]; }
        liste.push(a);
      }
      T = Profile.tag = { key, liste, alle: false };
      saveProfile();
    }
    return T;
  },
  text(a) { const n = a.ziel.toLocaleString('de-DE'); return AUFGABEN[a.id].text(a.ziel === 1 ? 1 : n, CHARACTERS.find((c) => c.id === a.held), MAPS[a.karte]); },
  fertig: (a) => a.n >= a.ziel,
  // Fortschritt außerhalb der Runde
  zaehle(id, n) { for (const a of this.heute().liste) if (a.id === id) a.n = Math.min(a.ziel, a.n + n); },
  // Nach jeder Runde. Gibt die Aufgaben zurück, die dabei fertig wurden
  runde(r) {
    const neu = [];
    for (const a of this.heute().liste) {
      if (!AUFGABEN[a.id] || this.fertig(a)) continue;
      const v = Math.floor(AUFGABEN[a.id].wert(r, a) || 0);
      a.n = Math.min(a.ziel, AUFGABEN[a.id].max ? Math.max(a.n, v) : a.n + v);
      if (this.fertig(a)) neu.push(a);
    }
    return neu;
  },
  holen(i) {
    const a = this.heute().liste[i];
    if (!a || a.geholt || !this.fertig(a)) return 0;
    a.geholt = true; Profile.stars += a.seelen; saveProfile();
    return a.seelen;
  },
  alleFertig() { return this.heute().liste.every((a) => a.geholt); },
  alleHolen() {
    const T = this.heute();
    if (T.alle || !this.alleFertig()) return 0;
    T.alle = true; Profile.diamanten = (Profile.diamanten || 0) + AUFGABEN_ALLE; saveProfile();
    return AUFGABEN_ALLE;
  },
  // Liegt etwas zum Abholen bereit?
  offen() { const T = this.heute(); return T.liste.filter((a) => !a.geholt && this.fertig(a)).length + (!T.alle && this.alleFertig() ? 1 : 0); },
};

const Login = {
  // Welches Feld ist dran (0 … 6), und darf heute abgeholt werden?
  tag() { return Profile.login.tag % LOGIN.length; },
  bereit() { return neuerTag(Profile.login.key); },
  // Abholen: gibt { seelen } | { diamanten } | { ding, seelen } zurück
  holen() {
    if (!this.bereit()) return null;
    const B = LOGIN[this.tag()], out = {};
    Profile.login.key = todayKey(); Profile.login.tag++;
    if (B.seelen) { Profile.stars += B.seelen; out.seelen = B.seelen; }
    if (B.diamanten) { Profile.diamanten = (Profile.diamanten || 0) + B.diamanten; out.diamanten = B.diamanten; }
    if (B.beute) { const e = Lager.rein(Beute.art(), Beute.seltenheit(B.beute)); out.ding = e.ding; out.seelen = e.seelen; }
    saveProfile();
    return out;
  },
};

(function () {
  const L = Profile.login;
  Profile.login = { key: L && L.key ? L.key : '', tag: L && L.tag > 0 ? L.tag : 0 };
})();
