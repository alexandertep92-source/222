'use strict';
// Arschhero – Fähigkeitenbaum: fünfzehn dauerhafte Fähigkeiten für alle Helden, jede mit 15 Stufen, bezahlt mit Seelen.
// Drei Äste zu je fünf. Der erste Knoten eines Astes ist offen, jeder weitere ab Stufe 3 des Vorgängers.
// Je höher die Stufe, desto mehr bringt die nächste (wert), und desto mehr kostet sie (preis).
const BAUM_MAX = 15, BAUM_OFFEN_AB = 3;
const AESTE = {
  krieg: { name: 'Krieg', farbe: '#ff5a3c' },
  leben: { name: 'Überleben', farbe: '#58c977' },
  beute: { name: 'Beute', farbe: '#ffc04a' },
};
// per: Wert der ersten Stufe · kosten: Faktor auf den Preis
const BAUM = [
  { id: 'kraft', ast: 'krieg', name: 'Rohe Kraft', stat: 'damage', per: 0.012, kosten: 1.25, icon: ['misc', 'power'] },
  { id: 'tempo', ast: 'krieg', name: 'Raserei', stat: 'attackSpeed', per: 0.008, kosten: 1.25, icon: ['faehig', 'raserei'] },
  { id: 'krit', ast: 'krieg', name: 'Schwachpunkt', stat: 'crit', per: 0.006, kosten: 1.1, icon: ['faehig', 'krit'] },
  { id: 'gnadenlos', ast: 'krieg', name: 'Gnadenlos', stat: 'critDmg', per: 0.02, kosten: 1.1, icon: ['faehig', 'gnadenlos'] },
  { id: 'flaeche', ast: 'krieg', name: 'Weiter Schwung', stat: 'area', per: 0.008, kosten: 1.1, icon: ['faehig', 'schwung'] },

  { id: 'leben', ast: 'leben', name: 'Lebenskraft', stat: 'maxHp', per: 3, kosten: 1, icon: ['misc', 'life'] },
  { id: 'panzer', ast: 'leben', name: 'Dicke Haut', stat: 'armor', per: 0.006, kosten: 1.1, icon: ['faehig', 'haut'] },
  { id: 'heilung', ast: 'leben', name: 'Zähigkeit', stat: 'regen', per: 0.06, kosten: 0.9, icon: ['faehig', 'zaeh'] },
  { id: 'reflex', ast: 'leben', name: 'Reflexe', stat: 'evasion', per: 0.004, kosten: 1, icon: ['faehig', 'reflex'] },
  { id: 'blutdurst', ast: 'leben', name: 'Blutdurst', stat: 'heal', per: 0.01, kosten: 1.1, icon: ['faehig', 'blut'] },

  { id: 'fuesse', ast: 'beute', name: 'Flinke Füße', stat: 'speed', per: 0.005, kosten: 1, icon: ['misc', 'speed'] },
  { id: 'gold', ast: 'beute', name: 'Goldgier', stat: 'gold', per: 0.01, kosten: 0.8, icon: ['misc', 'gold'] },
  { id: 'wissen', ast: 'beute', name: 'Weisheit', stat: 'xpGain', per: 0.008, kosten: 1, icon: ['faehig', 'wissen'] },
  { id: 'glueck', ast: 'beute', name: 'Dusel', stat: 'luck', per: 0.008, kosten: 0.9, icon: ['faehig', 'dusel'] },
  { id: 'feilschen', ast: 'beute', name: 'Feilscher', stat: 'chestDiscount', per: 0.008, kosten: 0.9, icon: ['faehig', 'feilschen'] },
];
// So viel hat die frühere Werkstatt je Stufe gekostet: wird einmal zurückgezahlt
const WERKSTATT_PREISE = {
  might: [10, 20, 35, 55, 80], vitality: [8, 16, 28, 44, 64], swift: [12, 26, 45], magnet: [8, 18, 32], luck: [15, 30, 50], wisdom: [12, 25, 42],
  gold: [10, 22, 38], reroll: [25, 60], revive: [120], armor: [20, 40, 70], regen: [15, 35, 60], haggle: [20, 45, 80],
};

const Baum = {
  sk: (id) => BAUM.find((s) => s.id === id),
  stufe: (id) => clamp(Math.floor(+Profile.baum[id]) || 0, 0, BAUM_MAX),
  wert: (s, l) => s.per * l * (1 + 0.05 * (l - 1)),
  // Preis der nächsten Stufe, wenn man auf Stufe l steht
  preis: (s, l) => Math.round(5 * Math.pow(l + 1, 1.2) * s.kosten),
  vor(s) { const A = BAUM.filter((x) => x.ast === s.ast), i = A.indexOf(s); return i > 0 ? A[i - 1] : null; },
  offen(s) { const v = this.vor(s); return !v || this.stufe(v.id) >= BAUM_OFFEN_AB; },
  kaufbar(s) { const l = this.stufe(s.id); return l < BAUM_MAX && this.offen(s) && Profile.stars >= this.preis(s, l); },
  etwasKaufbar() { return BAUM.some((s) => this.kaufbar(s)); },
  kaufen(id) {
    const s = this.sk(id), l = this.stufe(id);
    if (!s || !this.kaufbar(s)) return false;
    Profile.stars -= this.preis(s, l);
    Profile.baum[id] = l + 1;
    Aufgaben.zaehle('lernen', 1);
    saveProfile();
    return true;
  },
  summe: () => BAUM.reduce((n, s) => n + Baum.stufe(s.id), 0),
  bonus(b = {}) { for (const s of BAUM) { const l = this.stufe(s.id); if (l) b[s.stat] = (b[s.stat] || 0) + this.wert(s, l); } return b; },
};

(function () {
  if (!Profile.baum || typeof Profile.baum !== 'object') Profile.baum = {};
  // Umzug aus der Werkstatt: Was dort ausgegeben wurde, kommt als Seelen zurück
  if (Profile.shop) {
    let n = 0;
    for (const id in Profile.shop) n += (WERKSTATT_PREISE[id] || []).slice(0, Profile.shop[id]).reduce((a, b) => a + b, 0);
    delete Profile.shop;
    if (n) { Profile.stars += n; Profile.umzug = n; }
    saveProfile();
  }
})();
