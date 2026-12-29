// Gegenprobe: derselbe Waffentest wie im Simulator, aber mit dem echten Spielcode im Browser ohne Bild.
// Aufruf: node werkzeug/echtes-spiel.mjs <Ordner spiel/web> [Durchläufe] [Prozesse] > gegenprobe.txt
// Ausgabe je Zeile: waffe lage schaden/s besiegte/min treffer/min
// Mit "gelaende" statt der Durchläufe: Hindernisse der Karte Grüne Hügel für gelaende.txt ausgeben.
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright');

const [, , root, runs = '4', pages = '4'] = process.argv;
if (!root) { console.error('Aufruf: node echtes-spiel.mjs <spiel/web> [Durchläufe] [Prozesse]'); process.exit(2); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' };
const srv = createServer(async (q, r) => {
  try {
    const p = normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const b = await readFile(join(root, p === '/' ? 'index.html' : p));
    r.writeHead(200, { 'content-type': MIME[extname(p)] || (p === '/' ? 'text/html' : 'application/octet-stream') }).end(b);
  } catch { r.writeHead(404).end(); }
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${srv.address().port}/`;

async function open() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  await page.goto(url);
  await page.waitForFunction(() => window.__rumms && App.running, null, { timeout: 120000 });
  await page.evaluate(() => {
    // Bild, Ton und Effekte abschalten: Es zählt nur die Spiellogik
    window.loop = () => {};
    for (const f of ['spawnParticle', 'spawnBurst', 'spawnSpark', 'sparkBurst', 'smokeBurst', 'hitFx', 'ringFx', 'slashFx', 'beamFx', 'addNumber', 'addText', 'splash', 'heroAttack', 'vibrate', 'openChoice']) window[f] = () => {};
    window.warnFx = () => ({ t: 0 });
    Effects.add = () => ({});
    for (const k of Object.keys(Sound)) if (typeof Sound[k] === 'function') Sound[k] = () => {};
    UI.banner = UI.hurtFlash = UI.goldBump = UI.rebuildWeapons = () => {};
    App.botRange = 30; // Ausweichen ab gut 5 m Abstand (ohne den Wert läuft der Test-Bot einfach geradeaus)
    window.waffentest = (id, L) => {
      const hero = CHARACTERS.find((c) => c.weapons.includes(id));
      startRun(hero.id);
      G.god = false; G.meta = Object.fromEntries(Object.keys(G.meta).map((k) => [k, 0])); recalcStats();
      endRun = () => { G.player.hp = 1e9; };
      G.weapons.length = 0; addWeapon(id);
      const w = G.weapons[0];
      while (w.level < L.level) applyCard(buildCard({ kind: 'weaponUp', id }, 0));
      if (L.evo) masterWeapon(w);
      G.time = L.minute * 60; G.nextHorde = G.time + 30; G.miniIdx = 9; G.nextLoot = 1e9; G.nextElite = G.time; G.finalSpawned = true;
      G.diff = { ...G.diff, hp: L.hp };
      let boss = null;
      if (L.boss) { G.diff.rate = 0; G.nextHorde = 1e9; G.diff.bossHp = 1e6; boss = spawnBoss('finalBoss'); boss.def = { ...boss.def, attacks: ['slam', 'charge', 'burst', 'rocks'] }; }
      let hits = 0;
      const warm = L.boss ? 5 : 25, secs = 60;
      let d0 = 0, k0 = 0;
      for (let i = 0; i < (warm + secs) * 60; i++) {
        if (i === warm * 60) { d0 = w.dmg; k0 = G.kills; G.player.hitN = 0; }
        G.player.hp = 1e9; G.xpNeed = 1e15;
        const [mx, my] = botMove(), l = Math.max(1, Math.hypot(mx, my));
        Input.moveX = mx / l; Input.moveY = my / l;
        savePrev(); step(1 / 60);
      }
      hits = G.player.hitN;
      const res = [(w.dmg - d0) / secs, G.kills - k0, hits];
      cleanupRun();
      return res;
    };
  });
  return { browser, page };
}
const LAGEN = [
  { id: 'frueh', level: 1, minute: 2, hp: 1 },
  { id: 'mitte', level: 6, minute: 6, hp: 1 / 3 },
  { id: 'spaet', level: 12, minute: 12, hp: 0.25 },
  { id: 'meister', level: 12, evo: true, minute: 12, hp: 0.25 },
  { id: 'boss', level: 12, minute: 15, hp: 1, boss: true },
];
if (runs === 'gelaende') {
  const { browser, page } = await open();
  const obs = await page.evaluate(() => W.obstacles.map((o) => [o.x, o.z, o.r, o.h].map((v) => +v.toFixed(2)).join(' ')));
  console.log(['# Hindernisse der Karte Grüne Hügel: x z Radius Höhe (werkzeug/echtes-spiel.mjs … gelaende)', ...obs.map((o) => `hindernis ${o}`)].join('\n'));
  await browser.close(); srv.close(); process.exit(0);
}
const only = process.env.WAFFEN ? process.env.WAFFEN.split(',') : null;
const workers = await Promise.all(Array.from({ length: +pages }, open));
const ids = only || await workers[0].page.evaluate(() => Object.keys(WEAPONS));
const jobs = LAGEN.flatMap((L) => ids.map((id) => [id, L]));
const out = new Map();
await Promise.all(workers.map(async ({ browser, page }) => {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    const [id, L] = j, sum = [0, 0, 0];
    for (let k = 0; k < +runs; k++) (await page.evaluate(([a, b]) => window.waffentest(a, b), [id, L])).forEach((v, i) => { sum[i] += v / +runs; });
    out.set(`${id} ${L.id}`, sum.map((v) => v.toFixed(1)).join(' '));
    process.stderr.write(`${id} ${L.id} ${out.get(`${id} ${L.id}`)}\n`);
  }
  await browser.close();
}));
for (const L of LAGEN) for (const id of ids) console.log(`${id} ${L.id} ${out.get(`${id} ${L.id}`)}`);
srv.close();
