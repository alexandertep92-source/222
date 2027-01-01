'use strict';
// Arschhero – Ausrüstung: acht Plätze je Held, ein gemeinsames Lager, Beute aus den Runden, Schmiede.
// Ein Gegenstand ist { n: laufende Nummer, a: Art (DINGE), r: Seltenheit 0 … 4 }. Alles liegt in Profile.lager;
// Profile.traegt[held][platz] nennt die Nummer des getragenen Stücks. Jedes Stück trägt höchstens ein Held.
// Bilder: dingbilder.js, Oberfläche: menue.js, besondere Kräfte legendärer Stücke: kraefte.js.

// ---------- Werte ----------
// fmt: pct Prozent · flat ganze Zahl · fein zwei Nachkommastellen · minus Prozent weniger. hilfe: Erklärung auf der Karte
const WERTE = {
  damage: { name: 'Schaden', fmt: 'pct' },
  attackSpeed: { name: 'Angriffstempo', fmt: 'pct' },
  crit: { name: 'Krit-Chance', fmt: 'pct' },
  critDmg: { name: 'Krit-Schaden', fmt: 'pct' },
  area: { name: 'Fläche', fmt: 'pct', hilfe: 'So viel weiter reichen deine Angriffe.' },
  boss: { name: 'Schaden gegen Bosse', fmt: 'pct', hilfe: 'Gilt auch gegen Elite-Gegner.' },
  maxHp: { name: 'Max-LP', fmt: 'flat' },
  armor: { name: 'Rüstung', fmt: 'pct', hilfe: 'So viel weniger Schaden nimmt dir jeder Treffer.' },
  regen: { name: 'LP pro Sekunde', fmt: 'fein' },
  evasion: { name: 'Ausweichen', fmt: 'pct', hilfe: 'So oft geht ein Treffer daneben.' },
  heal: { name: 'LP je Besiegtem', fmt: 'fein' },
  dornen: { name: 'Rückschlag', fmt: 'pct', hilfe: 'Wirst du getroffen, verlieren alle Gegner ringsum so viel ihrer LP.' },
  speed: { name: 'Lauftempo', fmt: 'pct' },
  sprint: { name: 'Sprint-Pause', fmt: 'minus', hilfe: 'So viel früher kannst du wieder sprinten.' },
  pickup: { name: 'Sammelradius', fmt: 'pct' },
  gold: { name: 'Gold', fmt: 'pct' },
  xpGain: { name: 'Erfahrung', fmt: 'pct' },
  luck: { name: 'Glück', fmt: 'pct', hilfe: 'Bessere Karten beim Aufstieg und bessere Beute.' },
  seelen: { name: 'Seelen', fmt: 'pct', hilfe: 'So viel mehr Seelen bekommst du am Ende der Runde.' },
  startGold: { name: 'Gold zu Beginn', fmt: 'flat' },
  rerolls: { name: 'Neuwürfeln je Runde', fmt: 'flat' },
  chestDiscount: { name: 'Truhenpreis', fmt: 'minus' },
};
const zahlDe = (v, n) => v.toFixed(n).replace('.', ',');
// „+12,5 %“ – ohne überflüssige Nachkommastellen
function wertZahl(stat, v) {
  const f = WERTE[stat].fmt, p = Math.round(v * 1000) / 10;
  if (f === 'flat') return `+${Math.round(v)}`;
  if (f === 'fein') return `+${zahlDe(Math.round(v * 100) / 100, v >= 1 ? 1 : 2)}`;
  return `${f === 'minus' ? '−' : '+'}${zahlDe(p, p % 1 === 0 ? 0 : 1)}\u00a0%`;
}
const wertText = (stat, v) => `${wertZahl(stat, v)} ${WERTE[stat].name}`;

// ---------- Plätze und Gegenstände ----------
// Getragen wird an acht Stellen (Ringe zweimal), gesammelt werden sechs Sorten; die Waffe gehört zum Helden.
const SORTEN = {
  kopf: { name: 'Kopf', viele: 'Helme' }, brust: { name: 'Brust', viele: 'Rüstungen' }, umhang: { name: 'Umhang', viele: 'Umhänge' },
  kette: { name: 'Halskette', viele: 'Halsketten' }, ring: { name: 'Ring', viele: 'Ringe' }, schuhe: { name: 'Schuhe', viele: 'Schuhe' },
};
const PLAETZE = ['kopf', 'brust', 'umhang', 'schuhe', 'waffe', 'kette', 'ring1', 'ring2'];
const platzSorte = (platz) => (platz === 'ring1' || platz === 'ring2' ? 'ring' : platz);

// haupt: [Wert, gewöhnlich] · neben: zweiter Wert, ab Selten · kraft: nur legendär (KRAEFTE in kraefte.js)
const DINGE = {
  eisenhelm: { sorte: 'kopf', name: 'Eisenhelm', haupt: ['armor', 0.015], neben: ['maxHp', 12], kraft: 'dickschaedel' },
  jagdkapuze: { sorte: 'kopf', name: 'Jägerkapuze', haupt: ['crit', 0.02], neben: ['attackSpeed', 0.03], kraft: 'erstschlag' },
  hoernerhelm: { sorte: 'kopf', name: 'Hörnerhelm', haupt: ['damage', 0.03], neben: ['critDmg', 0.1], kraft: 'blutrausch' },
  totenmaske: { sorte: 'kopf', name: 'Totenmaske', haupt: ['heal', 0.04], neben: ['boss', 0.06], kraft: 'leichenknall' },
  dornenkrone: { sorte: 'kopf', name: 'Dornenkrone', haupt: ['dornen', 0.03], neben: ['luck', 0.04], kraft: 'dornenring' },

  kettenhemd: { sorte: 'brust', name: 'Kettenhemd', haupt: ['maxHp', 12], neben: ['armor', 0.02], kraft: 'zweitehaut' },
  plattenpanzer: { sorte: 'brust', name: 'Plattenpanzer', haupt: ['armor', 0.022], neben: ['maxHp', 15], kraft: 'bollwerk' },
  lederwams: { sorte: 'brust', name: 'Lederwams', haupt: ['evasion', 0.02], neben: ['speed', 0.02], kraft: 'gegenstoss' },
  stachelpanzer: { sorte: 'brust', name: 'Stachelpanzer', haupt: ['dornen', 0.04], neben: ['regen', 0.3], kraft: 'stachelsturm' },
  runenrobe: { sorte: 'brust', name: 'Runenrobe', haupt: ['area', 0.03], neben: ['xpGain', 0.04], kraft: 'nachhall' },

  blutstein: { sorte: 'kette', name: 'Blutstein', haupt: ['heal', 0.05], neben: ['maxHp', 12], kraft: 'aderlass' },
  wolfszahn: { sorte: 'kette', name: 'Wolfszahn', haupt: ['damage', 0.03], neben: ['crit', 0.02], kraft: 'fangbiss' },
  eulenauge: { sorte: 'kette', name: 'Eulenauge', haupt: ['xpGain', 0.035], neben: ['luck', 0.04], kraft: 'vorwissen' },
  seelenfaenger: { sorte: 'kette', name: 'Seelenfänger', haupt: ['seelen', 0.06], neben: ['gold', 0.06], kraft: 'seelenhandel' },
  sturmauge: { sorte: 'kette', name: 'Sturmauge', haupt: ['attackSpeed', 0.025], neben: ['area', 0.03], kraft: 'gewitter' },

  ringWut: { sorte: 'ring', name: 'Ring der Wut', haupt: ['damage', 0.025], neben: ['critDmg', 0.08], kraft: 'jaehzorn' },
  ringEile: { sorte: 'ring', name: 'Ring der Eile', haupt: ['attackSpeed', 0.02], neben: ['speed', 0.015], kraft: 'rausch' },
  ringLeben: { sorte: 'ring', name: 'Ring des Lebens', haupt: ['maxHp', 9], neben: ['regen', 0.2], kraft: 'letzterfunke' },
  ringGier: { sorte: 'ring', name: 'Ring der Gier', haupt: ['gold', 0.05], neben: ['pickup', 0.1], kraft: 'goldhand' },
  ringGlueck: { sorte: 'ring', name: 'Ring des Glücks', haupt: ['luck', 0.03], neben: ['xpGain', 0.03], kraft: 'vierblatt' },
  ringAuge: { sorte: 'ring', name: 'Ring der Präzision', haupt: ['critDmg', 0.08], neben: ['crit', 0.015], kraft: 'schwachstelle' },

  marschstiefel: { sorte: 'schuhe', name: 'Marschstiefel', haupt: ['speed', 0.025], neben: ['maxHp', 10], kraft: 'langstrecke' },
  eisenstiefel: { sorte: 'schuhe', name: 'Eisenstiefel', haupt: ['armor', 0.015], neben: ['dornen', 0.03], kraft: 'festerstand' },
  schattenschuhe: { sorte: 'schuhe', name: 'Schattenschuhe', haupt: ['evasion', 0.018], neben: ['sprint', 0.06], kraft: 'schattenschritt' },
  federstiefel: { sorte: 'schuhe', name: 'Federstiefel', haupt: ['sprint', 0.06], neben: ['speed', 0.02], kraft: 'federleicht' },
  magnetstiefel: { sorte: 'schuhe', name: 'Magnetstiefel', haupt: ['pickup', 0.1], neben: ['gold', 0.05], kraft: 'sog' },

  wolfspelz: { sorte: 'umhang', name: 'Wolfspelz', haupt: ['regen', 0.2], neben: ['maxHp', 12], kraft: 'wildesblut' },
  nachtumhang: { sorte: 'umhang', name: 'Nachtumhang', haupt: ['evasion', 0.018], neben: ['crit', 0.02], kraft: 'nebelschleier' },
  kriegsbanner: { sorte: 'umhang', name: 'Kriegsbanner', haupt: ['boss', 0.05], neben: ['damage', 0.025], kraft: 'kriegsruf' },
  frostmantel: { sorte: 'umhang', name: 'Frostmantel', haupt: ['armor', 0.015], neben: ['regen', 0.2], kraft: 'eiseskaelte' },
  glutmantel: { sorte: 'umhang', name: 'Glutmantel', haupt: ['area', 0.025], neben: ['damage', 0.025], kraft: 'glutkreis' },
};
const DING_SORTE = {}; // Sorte → Arten
for (const a in DINGE) (DING_SORTE[DINGE[a].sorte] || (DING_SORTE[DINGE[a].sorte] = [])).push(a);

// Je Seltenheit: Faktor auf den ersten und den zweiten Wert, Seelen beim Zerlegen, Anteil an der Stärke
const STUFEN = {
  haupt: [1, 1.5, 2.2, 3.1, 4.2],
  neben: [0, 0, 1, 1.5, 2.1],
  seelen: [1, 4, 12, 38, 120],
  staerke: [8, 14, 24, 40, 66],
};
const LAGER_MAX = 80;
const SCHMIEDE_ZAHL = 3; // so viele Stücke derselben Sorte und Seltenheit werden zu einem besseren

// Woher Beute kommt: chance und Gewichte der Seltenheiten. Glück verschiebt sie nach oben, in der zweiten Ebene und im
// Albtraum springt ein Stück öfter eine Stufe höher.
const BEUTE = {
  elite: { chance: 0.05, r: [72, 24, 4, 0, 0] },
  raeuber: { chance: 0.25, r: [48, 36, 14, 2, 0] },
  zwischenboss: { chance: 1, r: [42, 40, 15, 3, 0] },
  endboss: { chance: 1, zahl: 2, r: [16, 44, 30, 9, 1] },
  bonus1: { chance: 1, r: [0, 1, 0, 0, 0] }, // Login-Bonus: sicher ungewöhnlich, sicher selten
  bonus2: { chance: 1, r: [0, 0, 1, 0, 0] },
  sprung: [0.22, 0.18], // Ebene 2, Albtraum
};

// ---------- Lager ----------
const Lager = {
  get liste() { return Profile.lager; },
  ding(n) { return n ? Profile.lager.find((d) => d.n === n) || null : null; },
  voll() { return Profile.lager.length >= LAGER_MAX; },
  neu(a, r) { return { n: Profile.dingNr = (Profile.dingNr || 0) + 1, a, r, neu: 1 }; },
  // Ins Lager; ist es voll, wird das Stück gleich zu Seelen. Gibt { ding, seelen } zurück
  rein(a, r) {
    if (!DINGE[a]) return null;
    if (this.voll()) { const s = STUFEN.seelen[r]; Profile.stars += s; return { ding: { n: 0, a, r }, seelen: s }; }
    const d = this.neu(a, r);
    Profile.lager.push(d);
    return { ding: d, seelen: 0 };
  },
  // Wer trägt es? { held, platz } oder null
  traeger(n) {
    for (const held in Profile.traegt) for (const platz in Profile.traegt[held]) if (Profile.traegt[held][platz] === n) return { held, platz };
    return null;
  },
  getragen(held, platz) { const t = Profile.traegt[held]; return t ? this.ding(t[platz]) : null; },
  anlegen(held, n, platz) {
    const d = this.ding(n);
    if (!d) return false;
    const sorte = DINGE[d.a].sorte, T = Profile.traegt[held] || (Profile.traegt[held] = {});
    if (sorte === 'ring') { if (platz !== 'ring1' && platz !== 'ring2') platz = !T.ring1 || !this.ding(T.ring1) ? 'ring1' : !T.ring2 || !this.ding(T.ring2) ? 'ring2' : 'ring1'; } else platz = sorte;
    const wo = this.traeger(n);
    if (wo) delete Profile.traegt[wo.held][wo.platz];
    T[platz] = n;
    delete d.neu;
    saveProfile();
    return platz;
  },
  ablegen(held, platz) { const T = Profile.traegt[held]; if (T && T[platz]) { delete T[platz]; saveProfile(); } },
  // Ausbauen: das Stück ist weg, dafür gibt es Seelen
  zerlegen(n) {
    const d = this.ding(n);
    if (!d || this.traeger(n)) return 0;
    Profile.lager.splice(Profile.lager.indexOf(d), 1);
    const s = STUFEN.seelen[d.r];
    Profile.stars += s;
    saveProfile();
    return s;
  },
  // Alles Gewöhnliche auf einmal zerlegen, das niemand trägt
  lose(r) { return Profile.lager.filter((d) => d.r === r && !this.traeger(d.n)); },
  // Reihenfolge im Lager: getragen vom Helden zuerst, dann Seltenheit, Sorte, Art
  sortiert(liste = Profile.lager) {
    const so = Object.keys(SORTEN), ar = Object.keys(DINGE);
    return liste.slice().sort((a, b) => b.r - a.r || so.indexOf(DINGE[a.a].sorte) - so.indexOf(DINGE[b.a].sorte) || ar.indexOf(a.a) - ar.indexOf(b.a) || a.n - b.n);
  },
  neue() { return Profile.lager.reduce((n, d) => n + (d.neu ? 1 : 0), 0); },
  // Was ein einzelnes Stück bringt: [[Wert, Menge], …]
  werte(d) {
    const D = DINGE[d.a], W = [[D.haupt[0], D.haupt[1] * STUFEN.haupt[d.r]]];
    if (STUFEN.neben[d.r] && D.neben) W.push([D.neben[0], D.neben[1] * STUFEN.neben[d.r]]);
    return W;
  },
  kraft(d) { return d.r >= 4 ? DINGE[d.a].kraft : null; },
  // Alles, was der Held trägt, zusammengezählt
  bonus(held, b = {}) {
    const T = Profile.traegt[held];
    if (T) for (const platz in T) { const d = this.ding(T[platz]); if (d) for (const [k, v] of this.werte(d)) b[k] = (b[k] || 0) + v; }
    return b;
  },
  kraefte(held) {
    const K = {}, T = Profile.traegt[held];
    if (T) for (const platz in T) { const d = this.ding(T[platz]), k = d && this.kraft(d); if (k) K[k] = true; }
    return K;
  },
  // Liegt für einen leeren oder schwächeren Platz etwas Besseres bereit? (roter Punkt am Helden)
  besser(held, platz) {
    const sorte = platzSorte(platz), jetzt = this.getragen(held, platz);
    if (platz === 'waffe') return null;
    let best = null;
    for (const d of Profile.lager) if (DINGE[d.a].sorte === sorte && d.r > (best ? best.r : jetzt ? jetzt.r : -1) && !this.traeger(d.n)) best = d;
    return best;
  },
  // Für jeden Platz das seltenste freie Stück, wenn es besser ist als das getragene
  besteAnlegen(held) {
    let n = 0;
    for (const platz of PLAETZE) { const d = this.besser(held, platz); if (d) { this.anlegen(held, d.n, platz); n++; } }
    return n;
  },
};

// ---------- Schmiede ----------
const Schmiede = {
  // Was zum Hauptstück passt: gleiche Sorte, gleiche Seltenheit, von niemandem getragen
  passend(d) { return d && d.r < 4 ? Profile.lager.filter((x) => x.n !== d.n && x.r === d.r && DINGE[x.a].sorte === DINGE[d.a].sorte && !Lager.traeger(x.n)) : []; },
  geht(d) { return this.passend(d).length >= SCHMIEDE_ZAHL - 1; },
  // Gleiche Art zuerst: Wer drei Eisenhelme hat, soll nicht zufällig die Totenmaske verlieren
  vorschlag(d) { return this.passend(d).sort((a, b) => (b.a === d.a) - (a.a === d.a) || a.n - b.n).slice(0, SCHMIEDE_ZAHL - 1); },
  verschmelzen(n, mit) {
    const d = Lager.ding(n), M = mit.map((k) => Lager.ding(k)), P = this.passend(d);
    if (!d || M.length !== SCHMIEDE_ZAHL - 1 || new Set(mit).size !== mit.length || !M.every((m) => m && P.includes(m))) return null;
    Profile.lager = Profile.lager.filter((x) => !mit.includes(x.n));
    d.r++; d.neu = 1;
    Profile.geschmiedet = (Profile.geschmiedet || 0) + 1;
    Aufgaben.zaehle('schmieden', 1);
    saveProfile();
    return d;
  },
  // Gibt es irgendwo drei passende? Dann zeigt der Reiter einen Punkt
  moeglich() { return Profile.lager.some((d) => this.geht(d)); },
  // Alles Gewöhnliche und Ungewöhnliche von selbst verschmelzen; Getragenes bleibt als Hauptstück am Helden
  alles() {
    const neu = [];
    for (let r = 0; r < 2; r++) for (const sorte in SORTEN) for (;;) {
      const L = Profile.lager.filter((d) => d.r === r && DINGE[d.a].sorte === sorte), frei = L.filter((d) => !Lager.traeger(d.n));
      const haupt = L.find((d) => Lager.traeger(d.n)) || frei.slice().sort((a, b) => frei.filter((x) => x.a === b.a).length - frei.filter((x) => x.a === a.a).length)[0];
      if (!haupt || !this.geht(haupt)) break;
      const d = this.verschmelzen(haupt.n, this.vorschlag(haupt).map((x) => x.n));
      if (!d) break;
      if (!neu.includes(d)) neu.push(d);
    }
    return neu.filter((d) => Profile.lager.includes(d)); // was gleich weiterverschmolzen wurde, gibt es nicht mehr
  },
};

// ---------- Beute in der Runde ----------
// Gefundenes steht in G.beute ([Art, Seltenheit]) und wandert am Ende der Runde ins Lager – auch wenn der Held fällt.
const Beute = {
  seltenheit(quelle) {
    const Q = BEUTE[quelle], glueck = G ? Math.min(1.2, G.stats.luck) : 0;
    let r = weightedPick([0, 1, 2, 3, 4], (i) => Q.r[i] * Math.pow(1 + glueck * 0.6, i));
    if (r === null) r = 0;
    if (G && !quelle.startsWith('bonus')) {
      if (G.ebene === 2 && Math.random() < BEUTE.sprung[0]) r++;
      if (G.nightmare && Math.random() < BEUTE.sprung[1]) r++;
    }
    return Math.min(4, r);
  },
  art(sorte) { const L = DING_SORTE[sorte || pick(Object.keys(SORTEN))]; return pick(L); },
  // Ein Gegner fällt: lässt er etwas fallen?
  faellt(quelle, x, z) {
    const Q = BEUTE[quelle];
    for (let i = 0; i < (Q.zahl || 1); i++) {
      if (Q.chance < 1 && Math.random() >= Q.chance) continue;
      const a = Math.random() * TAU, d = (Q.zahl || 1) > 1 || Q.chance === 1 ? 1.6 : 0;
      dropItem(x + Math.sin(a) * d, z + Math.cos(a) * d, 'ding', [this.art(), this.seltenheit(quelle)]);
    }
  },
  // Aufgesammelt
  fund(was) {
    G.beute.push(was);
    const [a, r] = was;
    UI.fund(a, r);
    if (r >= 3) { Sound.reveal(r); vibrate(90); } else Sound.pick();
    const p = G.player, f = Rahmen.SELTEN[r];
    ringFx(p.x, p.z, 2.6 + r * 0.5, f, 0.5, 0.15);
    sparkBurst(p.x, p.y + 1.1, p.z, 10 + r * 6, f, 5, 0.4);
  },
  // Was noch auf dem Feld liegt, kommt mit (Portal, Rundenende)
  aufheben() {
    for (const it of Pickups.items) if (it.kind === 'ding' && !it.weg) { it.weg = true; G.beute.push(it.was); }
  },
  // Am Rundenende ins Lager. Ergebnis für die Auswertung: [{ a, r, seelen }]
  einlagern() { return G.beute.splice(0).map(([a, r]) => { const e = Lager.rein(a, r); return { a, r, n: e.ding.n, seelen: e.seelen }; }); },
};

// ---------- Spielstand ----------
(function () {
  if (!Array.isArray(Profile.lager)) Profile.lager = [];
  const da = new Set();
  Profile.lager = Profile.lager.filter((d) => d && DINGE[d.a] && STUFEN.haupt[d.r] && d.n > 0 && !da.has(d.n) && da.add(d.n));
  if (!Profile.traegt || typeof Profile.traegt !== 'object') Profile.traegt = {};
  Profile.dingNr = Math.max(Profile.dingNr || 0, ...Profile.lager.map((d) => d.n), 0);
  // Verweise auf fehlende Stücke und doppelt Getragenes entfernen
  const weg = new Set();
  for (const held in Profile.traegt) if (!Profile.traegt[held] || typeof Profile.traegt[held] !== 'object') delete Profile.traegt[held]; else for (const platz in Profile.traegt[held]) {
    const n = Profile.traegt[held][platz], d = Lager.ding(n);
    if (!d || weg.has(n) || DINGE[d.a].sorte !== platzSorte(platz)) delete Profile.traegt[held][platz]; else weg.add(n);
  }
})();
