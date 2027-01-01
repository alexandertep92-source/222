'use strict';
// Arschhero – Tagesherausforderung und Heldenlevel.
// Jeden Tag gibt es einen festen Helden mit zwei Regeländerungen (MUTATORS in data.js, Wirkung in
// game.js: recalcStats, startRun, updateSpawner …). Helden sammeln Ruhm (= in ihren Runden
// verdiente Seelen) und steigen damit im Level auf, jedes mit einem kleinen dauerhaften Bonus (HERO_RANKS).

// ---------- Datum ----------
// Lokales Datum als Schlüssel „2026-12-17“: Der neue Tag beginnt um Mitternacht Ortszeit.
function dayKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function todayKey() { return dayKey(new Date()); }
function prevDayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d - 1));
}
const DAY_NAMES = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTH_NAMES = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
function fmtDay(d) { return `${DAY_NAMES[d.getDay()]}, ${d.getDate()}. ${MONTH_NAMES[d.getMonth()]}`; }

// ---------- Tagesherausforderung ----------
// Gleicher Tag = gleicher Held und gleiche Regeln, auf jedem Gerät (Zufall mit dem Datum als Startwert).
function dailyInfo(date = new Date()) {
  const rnd = mulberry32(date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate());
  const hero = CHARACTERS[Math.floor(rnd() * CHARACTERS.length)].id;
  const ids = Object.keys(MUTATORS);
  const a = Math.floor(rnd() * ids.length);
  let b = Math.floor(rnd() * (ids.length - 1));
  if (b >= a) b++;
  const maps = Object.keys(MAPS), map = maps[Math.floor(rnd() * maps.length)]; // auch noch gesperrte Karten: ein Vorgeschmack
  return { key: dayKey(date), date, hero, mutators: [ids[a], ids[b]], map: typeof setMap === 'function' ? map : 'hills' };
}
// forced: feste Regeländerungen (Testhilfe); die Tagesherausforderung läuft nie im Albtraum-Modus.
function startDaily(forced, heroId) {
  const info = dailyInfo();
  const daily = { key: info.key, mutators: info.mutators, map: info.map };
  if (Array.isArray(forced)) { daily.mutators = forced.filter((id) => MUTATORS[id]); daily.forced = true; }
  withMap(daily.map, () => startRun(heroId || info.hero, daily));
}
function dailyDone(key = todayKey()) { return Profile.daily.last === key; }
// Aktuelle Serie: verfällt, sobald ein Tag ohne geschaffte Herausforderung vergangen ist
function dailyStreak() {
  const P = Profile.daily, t = todayKey();
  return P.last === t || P.last === prevDayKey(t) ? P.streak : 0;
}

// Belohnungen am Rundenende (aus grantRewards, vor den Erfolgen). Gibt { stars, done } zurück.
// Geschafft ist die Tagesherausforderung nach 5 Minuten Überleben; Seelen gibt es dafür einmal pro Tag, Diamanten für den Sieg.
function dailyRewards() {
  const out = { stars: 0, done: false }, d = G.daily;
  if (!d) return out;
  const P = Profile.daily, R = G.extraRewards, already = P.last === d.key;
  out.done = G.victory || Math.min(G.time, CONFIG.ROUND_SECONDS) >= DAILY.minTime;
  if (out.done && !already) {
    P.streak = P.last && P.last === prevDayKey(d.key) ? P.streak + 1 : 1;
    P.last = d.key; P.count++; P.best = Math.max(P.best, P.streak);
    const bonus = Math.min(DAILY.streakMax, DAILY.streakStars * P.streak);
    out.stars += DAILY.stars + bonus;
    R.push({ icon: 'calendar', title: 'Tagesherausforderung geschafft!', text: `+${DAILY.stars} Seelen · ${P.streak} ${P.streak === 1 ? 'Tag' : 'Tage'} in Folge: +${bonus} Seelen` });
  }
  if (G.victory && P.won !== d.key) {
    P.won = d.key; out.stars += DAILY.winStars;
    Profile.diamanten = (Profile.diamanten || 0) + DAILY.diamanten; G.diamanten += DAILY.diamanten;
    R.push({ icon: 'calendar', title: 'Tagesherausforderung gewonnen!', text: `+${DAILY.winStars} Seelen · +${DAILY.diamanten} Diamanten` });
  }
  if (!out.stars) {
    R.push({ icon: 'calendar', title: 'Tagesherausforderung', text: already ? 'Heute schon geschafft – morgen wartet eine neue.' : 'Halte mindestens 5 Minuten durch, dann ist sie geschafft.' });
  }
  return out;
}

// ---------- Heldenlevel ----------
function heroFame(id) { return Profile.heroXp[id] || 0; }
function heroRank(id) {
  const f = heroFame(id);
  let r = 0;
  while (r < HERO_RANKS.length && f >= HERO_RANKS[r].fame) r++;
  return r; // 1 … 20
}
// Alle Boni bis zum aktuellen Level zusammengezählt
function rankBonus(id) {
  const b = { damage: 0, attackSpeed: 0, crit: 0, maxHp: 0, armor: 0, speed: 0, rerolls: 0, gold: 0, xpGain: 0, startLevel: 1 }, r = heroRank(id);
  for (let i = 0; i < r; i++) for (const k in b) {
    const v = HERO_RANKS[i][k] || 0;
    b[k] = k === 'startLevel' ? Math.max(b[k], v) : b[k] + v;
  }
  return b;
}
// Für die Heldenauswahl: Level, Ruhm, Fortschritt und was das nächste Level bringt
function rankInfo(id) {
  const r = heroRank(id), f = heroFame(id), next = HERO_RANKS[r];
  if (!next) return { rank: r, fame: f, progress: 1, text: 'Höchstes Level erreicht' };
  const from = HERO_RANKS[r - 1].fame;
  return { rank: r, fame: f, progress: (f - from) / (next.fame - from), ziel: next.fame, text: `Level ${r + 1}: ${next.text}` };
}
// Ruhm gutschreiben; Levelaufstiege erscheinen auf dem Endbildschirm
function addFame(id, n) {
  if (!(n > 0)) return;
  const before = heroRank(id), c = CHARACTERS.find((x) => x.id === id);
  Profile.heroXp[id] = heroFame(id) + n;
  const after = heroRank(id);
  for (let r = before + 1; r <= after; r++) {
    if (G) G.extraRewards.push({ icon: 'medal', title: `${c.name} erreicht Level ${r}!`, text: `Neuer Bonus: ${HERO_RANKS[r - 1].text}` });
  }
}

// ---------- Symbole ----------
// Eigene SVG-Symbole im Stil von icons.js (dunkle Kontur, kräftige Farben)
const MetaIcons = (() => {
  const O = '#0b080d';
  const svg = (body) => `<svg class="ico" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
  const pa = (d, c) => `<path d="${d}" fill="${c}" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>`;
  const dot = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${O}"/>`;
  const hl = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.2" stroke-linecap="round"/>`;
  const icons = {
    // drei Schleime
    hordes: pa('M3 40Q3 26 12 26Q21 26 21 40Z', '#67c24a') + pa('M27 40Q27 26 36 26Q45 26 45 40Z', '#5ec0e0')
      + pa('M12 42Q12 18 24 18Q36 18 36 42Z', '#9b5de5') + dot(20, 30, 2.2) + dot(28, 30, 2.2) + dot(9, 34, 1.6) + dot(15, 34, 1.6)
      + dot(33, 34, 1.6) + dot(39, 34, 1.6) + hl('M17 26Q19 21 24 21'),
    // Elite: Gegnerkopf mit Krone
    elites: pa('M10 28Q10 44 24 44Q38 44 38 28Q38 18 24 18Q10 18 10 28Z', '#ffb347') + pa('M12 18L14 5L20 12L24 3L28 12L34 5L36 18Z', '#ffd84a')
      + dot(19, 30, 2.6) + dot(29, 30, 2.6) + `<path d="M19 38Q24 35 29 38" fill="none" stroke="${O}" stroke-width="2.5" stroke-linecap="round"/>`,
    // Schatzkarte mit Weg und rotem Kreuz
    treasure: pa('M5 11L17 6L31 11L43 6V37L31 42L17 37L5 42Z', '#f1dfb0') + `<path d="M17 6V37M31 11V42" stroke="${O}" stroke-width="1.5" stroke-opacity=".35"/>`
      + `<path d="M10 33Q16 22 22 27T31 19" fill="none" stroke="#a0522d" stroke-width="2.4" stroke-dasharray="3 3" stroke-linecap="round"/>`
      + `<path d="M31 13L39 21M39 13L31 21" stroke="${O}" stroke-width="6.5" stroke-linecap="round"/><path d="M31 13L39 21M39 13L31 21" stroke="#ff4d5a" stroke-width="3.5" stroke-linecap="round"/>`,
    // Kalender mit Stern
    calendar: pa('M7 11H41V42H7Z', '#fff6e0') + pa('M7 11H41V20H7Z', '#ff5a6a')
      + `<path d="M15 6V14M33 6V14" stroke="${O}" stroke-width="5" stroke-linecap="round"/>`
      + pa('M24 23L26.6 28.6L32.6 29.2L28 33.1L29.4 39L24 35.9L18.6 39L20 33.1L15.4 29.2L21.4 28.6Z', '#ffd84a'),
  };
  return { get: (id) => svg(icons[id] || '') };
})();
function mutatorIcon(id) {
  const [set, key] = MUTATORS[id].icon;
  return set === 'meta' ? MetaIcons.get(key) : Icons[set](key);
}

// ---------- Spielstand ----------
// Neue Felder mit Standardwerten anlegen, damit ältere Spielstände weiter funktionieren.
(function () {
  if (!Profile.heroXp || typeof Profile.heroXp !== 'object') Profile.heroXp = {};
  const d = Profile.daily && typeof Profile.daily === 'object' ? Profile.daily : {};
  Profile.daily = Object.assign({ last: '', streak: 0, best: 0, won: '', count: 0 }, d);
  if (dailyStreak() === 0) Profile.daily.streak = 0; // Serie gerissen
})();

// Testhilfen: daily(['glass', 'rapid']) startet die Tagesherausforderung mit festen Regeländerungen,
// fame('knight', 149) setzt den Ruhm eines Helden.
Object.assign(window.__rumms, {
  daily: (ids, hero) => startDaily(ids, hero),
  fame: (id, n) => { Profile.heroXp[id] = n; saveProfile(); if (UI.screen === 'select') UI.showHero(UI.selected); },
  dailyInfo, todayKey, heroRank, rankBonus,
  endRun: (victory) => endRun(!!victory),
});
