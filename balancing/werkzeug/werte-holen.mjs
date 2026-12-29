// Zieht alle Balancing-Werte aus der data.js des Spiels in werte.txt (eine Zeile je Eintrag).
// Aufruf: node werkzeug/werte-holen.mjs <Pfad zu data.js> [Herkunft] > werte.txt
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const [, , file, source = file] = process.argv;
if (!file) { console.error('Aufruf: node werte-holen.mjs <data.js> [Herkunft]'); process.exit(2); }
const names = ['CONFIG', 'RARITIES', 'WEAPON_UPGRADES', 'WEAPONS', 'EVOLUTIONS', 'EVO_STATS', 'EVO_FX', 'TOMES', 'TOME_MAX_LEVEL',
  'CHARACTERS', 'ENEMIES', 'BOSSES', 'DIFFICULTY', 'enemyHpScale', 'enemyDmgScale', 'spawnRate', 'crowdTarget', 'xpForLevel', 'spawnWeights'];
const D = vm.runInNewContext(`${readFileSync(file, 'utf8')}\n;({${names.join(',')}})`, {}, { filename: file });

const out = [`# Aus ${source} erzeugt (werkzeug/werte-holen.mjs) – nicht von Hand ändern.`];
const num = (v) => String(Math.round(v * 1e9) / 1e9);
// Zahlen und Wahrheitswerte eines Objekts als schluessel=wert, verschachtelte mit Vorsilbe
const pairs = (o, pre = '') => Object.entries(o).flatMap(([k, v]) => {
  if (typeof v === 'number') return [`${pre}${k}=${num(v)}`];
  if (v === true) return [`${pre}${k}=1`];
  if (v && typeof v === 'object' && !Array.isArray(v)) return pairs(v, `${pre}${k}.`);
  return [];
});
const line = (...p) => out.push(p.flat().join(' '));

const C = D.CONFIG;
line('regel', pairs(C), `eliteGap0=${C.ELITE_GAP[0]}`, `eliteGap1=${C.ELITE_GAP[1]}`, `refill0=${C.REFILL[0]}`, `refill1=${C.REFILL[1]}`,
  `shot0=${C.SHOT_RATE[0]}`, `shot1=${C.SHOT_RATE[1]}`, `tomeMax=${D.TOME_MAX_LEVEL}`);
for (const b of C.MINI_BOSSES) line('termin', b.id, `t=${b.t}`);
for (const r of D.RARITIES) line('seltenheit', r.id, `mult=${r.mult}`, `weight=${r.weight}`);
for (const [id, u] of Object.entries(D.WEAPON_UPGRADES)) line('ausbau', id, pairs(u));
for (const c of D.CHARACTERS) line('held', c.id, c.name, pairs(c.stats));
for (const c of D.CHARACTERS) {
  for (const id of c.weapons) {
    const w = D.WEAPONS[id], ev = D.EVOLUTIONS[id];
    line('waffe', id, w.name.replaceAll(' ', '_'), w.type, c.id, w.upgrades.join(','), ev.tome, ev.fx, pairs(w), w.target === 'facing' ? ['facing=1'] : []);
  }
}
line('meister', pairs(D.EVO_STATS));
for (const [id, f] of Object.entries(D.EVO_FX)) line('effekt', id, pairs(f));
for (const [id, t] of Object.entries(D.TOMES)) line('buch', id, t.stat, pairs(t));
for (const [id, e] of Object.entries(D.ENEMIES)) {
  line('gegner', id, pairs(e), e.swarm ? [`swarm0=${e.swarm[0]}`, `swarm1=${e.swarm[1]}`] : []);
}
for (const [id, b] of Object.entries(D.BOSSES)) line('boss', id, b.attacks.join(','), (b.summon || ['-']).join(','), pairs(b));
for (const [id, d] of Object.entries(D.DIFFICULTY)) line('stufe', id, pairs(d));
// Kurven als Tabelle: alle Viertelminute, von 0 bis 30
const curve = (id, f) => line('kurve', id, Array.from({ length: 121 }, (_, i) => num(f(i / 4))));
curve('hp', D.enemyHpScale); curve('dmg', D.enemyDmgScale); curve('spawn', D.spawnRate); curve('crowd', D.crowdTarget);
line('kurve', 'xp', Array.from({ length: 300 }, (_, i) => num(D.xpForLevel(i))));
// Gegner-Mischung: alle 10 Sekunden, Karte Grüne Hügel
for (let t = 0; t <= 900; t += 10) line('mischung', String(t), Object.entries(D.spawnWeights(t, null)).map(([k, v]) => `${k}=${num(v)}`));
console.log(out.join('\n'));
