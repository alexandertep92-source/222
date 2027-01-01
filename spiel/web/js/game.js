'use strict';
// Arschhero – Spielablauf: Runde, Eingabe, Kamera, Gegnerwellen, Truhen, Schreine, Level-ups, Hauptschleife.

let G = null; // Zustand der laufenden Runde
const App = { state: 'loading', lastT: 0, menuT: 0, fps: 60, frameAcc: 0, frames: 0, autoQ: 0, acc: 0, slowAcc: 0, slowState: null, redraw: false,
  steady: 0, resT: 0, lowN: 0, highN: 0, upBlock: 0, lastUp: false, zuLahm: 0,
  alpha: 1, cpuAcc: 0, cpuMs: 0, downBlock: 0, probe: null, pr: 1, resKey: '', running: false };

// ---------- Bildschirm: Querformat erzwingen, auch wenn die App im Hochformat bleibt ----------
// Im erzwungenen Querformat wird #app um 90° gedreht. Alle Koordinaten im Spiel
// beziehen sich auf die gedrehte Fläche (View.w × View.h).
const View = {
  w: 1, h: 1, rot: 0, sw: 1, sh: 1,
  update() {
    const sw = window.innerWidth, sh = window.innerHeight;
    this.sw = sw; this.sh = sh;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const mode = Settings.landscape || 'auto';
    let rot = 0;
    if (sh > sw * 1.05 && mode !== 'off' && (coarse || mode !== 'auto')) rot = mode === 'ccw' ? -90 : 90;
    this.rot = rot;
    const app = document.getElementById('app');
    if (rot) {
      this.w = sh; this.h = sw;
      app.style.width = `${sh}px`; app.style.height = `${sw}px`;
      app.style.transformOrigin = '0 0';
      app.style.transform = rot === 90 ? `translate(${sw}px, 0) rotate(90deg)` : `translate(0, ${sh}px) rotate(-90deg)`;
      app.classList.add('rotated');
    } else {
      this.w = sw; this.h = sh;
      app.style.width = ''; app.style.height = ''; app.style.transform = ''; app.style.transformOrigin = '';
      app.classList.remove('rotated');
    }
  },
  // Bildschirmpunkt → Punkt auf der (evtl. gedrehten) Spielfläche
  toGame(cx, cy) {
    if (this.rot === 90) return [cy, this.sw - cx];
    if (this.rot === -90) return [this.sh - cy, cx];
    return [cx, cy];
  },
  get portrait() { return this.h > this.w; },
};

// ---------- Eingabe ----------
const Input = {
  moveX: 0, moveY: 0, jumpPressed: false, jumpHeld: false, dashPressed: false,
  keys: new Set(),
  joy: { id: null, ox: 0, oy: 0, x: 0, y: 0, active: false },
  cam: { id: null, lx: 0, ly: 0 },
  touchUsed: false, bot: false,
  init(el) {
    el.addEventListener('pointerdown', (e) => this.down(e));
    window.addEventListener('pointermove', (e) => this.move(e), { passive: false });
    window.addEventListener('pointerup', (e) => this.up(e));
    window.addEventListener('pointercancel', (e) => this.up(e));
    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      // Esc/P in der Pause: zuerst ein offenes Fenster (Einstellungen) schließen, sonst weiterspielen
      if (App.state === 'paused' && (e.code === 'Escape' || e.code === 'KeyP')) { if (!UI.back()) resumeGame(); return; }
      if (App.state !== 'playing') return;
      if (e.code === 'Space') { this.jumpPressed = true; this.jumpHeld = true; e.preventDefault(); }
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'KeyK') this.dashPressed = true;
      if (e.code === 'Escape' || e.code === 'KeyP') pauseGame();
    });
    window.addEventListener('keyup', (e) => { this.keys.delete(e.code); if (e.code === 'Space') this.jumpHeld = false; });
    window.addEventListener('blur', () => { this.keys.clear(); this.reset(); });
  },
  reset() {
    this.joy.active = false; this.joy.id = null; this.cam.id = null;
    this.moveX = this.moveY = 0; this.jumpHeld = false;
  },
  down(e) {
    if (App.state !== 'playing') return;
    if (e.pointerType === 'touch') this.touchUsed = true;
    const [gx, gy] = View.toGame(e.clientX, e.clientY);
    const w = View.w, L = Settings.lefty; // Linkshänder: laufen rechts, Kamera und Knöpfe links
    if ((L ? gx > w * 0.55 : gx < w * 0.45) && this.joy.id === null) {
      this.joy.id = e.pointerId; this.joy.active = true;
      this.joy.ox = L ? clamp(gx, w * 0.55, w - 70) : clamp(gx, 70, w * 0.45); this.joy.oy = clamp(gy, 70, View.h - 60);
      this.joy.x = gx; this.joy.y = gy;
    } else if (this.cam.id === null) {
      this.cam.id = e.pointerId; this.cam.lx = gx; this.cam.ly = gy;
    }
    e.preventDefault();
  },
  move(e) {
    if (e.pointerId !== this.joy.id && e.pointerId !== this.cam.id) return;
    const [gx, gy] = View.toGame(e.clientX, e.clientY);
    if (e.pointerId === this.joy.id) {
      this.joy.x = gx; this.joy.y = gy;
      const R = 56, dx = gx - this.joy.ox, dy = gy - this.joy.oy, d = Math.hypot(dx, dy);
      if (d > R * 1.6) { this.joy.ox += (dx / d) * (d - R * 1.6); this.joy.oy += (dy / d) * (d - R * 1.6); }
      e.preventDefault();
    } else if (G) {
      const s = 0.0068 * Settings.sensitivity;
      G.camYawT -= (gx - this.cam.lx) * s;
      G.camPitchT = clamp(G.camPitchT + (gy - this.cam.ly) * s * 0.6, 0.18, 1.1);
      this.cam.lx = gx; this.cam.ly = gy;
      G.camTouched = 1.5;
      e.preventDefault();
    }
  },
  up(e) {
    if (e.pointerId === this.joy.id) { this.joy.id = null; this.joy.active = false; }
    if (e.pointerId === this.cam.id) this.cam.id = null;
  },
  update(dt) {
    let mx = 0, my = 0;
    if (this.joy.active) {
      const R = 56, dx = (this.joy.x - this.joy.ox) / R, dy = (this.joy.y - this.joy.oy) / R;
      const d = Math.hypot(dx, dy);
      // Totzone gegen Zittern; danach eine sanfte Kurve (fein dosierbares Gehen, kein Sprung
      // am Rand der Totzone) und volle Geschwindigkeit schon kurz vor dem Rand
      if (d > 0.1) {
        const t = Math.min(1, (d - 0.1) / 0.68), m = 0.45 * t + 0.55 * t * t * (3 - 2 * t), k = m / d;
        mx = dx * k; my = -dy * k;
      }
    }
    const K = this.keys;
    if (K.has('KeyW') || K.has('ArrowUp')) my += 1;
    if (K.has('KeyS') || K.has('ArrowDown')) my -= 1;
    if (K.has('KeyA') || K.has('ArrowLeft')) mx -= 1;
    if (K.has('KeyD') || K.has('ArrowRight')) mx += 1;
    if (G) {
      if (K.has('KeyQ')) { G.camYawT += dt * 2.4; G.camTouched = 1.5; }
      if (K.has('KeyE')) { G.camYawT -= dt * 2.4; G.camTouched = 1.5; }
    }
    if (this.bot && G) { const b = botMove(); mx = b[0]; my = b[1]; this.jumpHeld = true; }
    const l = Math.hypot(mx, my);
    if (l > 1) { mx /= l; my /= l; }
    // Leicht glätten (≈ 30 ms): Fingerzittern und ungleichmäßig eintreffende Touch-Ereignisse
    // ergeben sonst eine unruhige Laufrichtung. Spürbare Verzögerung entsteht dadurch nicht.
    const k = 1 - Math.exp(-dt / 0.03);
    this.moveX += (mx - this.moveX) * k; this.moveY += (my - this.moveY) * k;
    if (Math.abs(this.moveX) < 1e-3 && Math.abs(this.moveY) < 1e-3 && !mx && !my) this.moveX = this.moveY = 0;
  },
};

// ---------- Runde ----------
// Dauerhafte Boni: Fähigkeitenbaum (baum.js, für alle Helden) und was dieser Held trägt (ausruestung.js, kraefte.js)
function metaBonus(held) {
  const b = { damage: 0, attackSpeed: 0, crit: 0, critDmg: 0, area: 0, boss: 0, amount: 0, maxHp: 0, armor: 0, regen: 0, evasion: 0, heal: 0, dornen: 0,
    speed: 0, sprint: 0, jumps: 0, pickup: 0, luck: 0, xpGain: 0, gold: 0, seelen: 0, startGold: 0, rerolls: 0, chestDiscount: 0 };
  Baum.bonus(b); Lager.bonus(held, b);
  for (const k in Lager.kraefte(held)) { const M = KRAEFTE[k].meta; for (const s in M) b[s] += M[s]; }
  return b;
}
function nightmareUnlocked() { return !!Profile.ach.firstWin; }
// Gewählte Schwierigkeit. Albtraum erst nach dem ersten Sieg; ältere Spielstände kennen nur nightmare: true/false.
function difficultyId() {
  const id = Profile.level || (Profile.nightmare ? 'nightmare' : 'normal');
  return !DIFFICULTY[id] || (id === 'nightmare' && !nightmareUnlocked()) ? 'normal' : id;
}

// ---------- Karten (Regeln: MAPS in data.js, Aussehen: setMap) ----------
function mapUnlocked(id) { const M = MAPS[id]; return !!M && (!M.need || !!Profile.ach[M.need]); }
function mapId() { return mapUnlocked(Profile.map) ? Profile.map : 'hills'; }
// Die Pakete mit den Gegnern einer Karte: in der zweiten Ebene dazu ihre Hörner und Stacheln
const formenPakete = (karte, ebene) => ['formen_' + karte].concat(ebene === 2 ? ['formen_' + karte + '_daemon'] : []);
// Steht eine andere Karte, kurz abblenden, umbauen und dann weiter mit done()
function withMap(id, done, ebene = 1) {
  clearTimeout(withMap.t);
  const nr = withMap.nr = (withMap.nr || 0) + 1, app = document.getElementById('app');
  if (typeof setMap !== 'function' || (W.map === id && W.ebene === ebene)) { app.classList.remove('map-fade'); if (done) done(); return; }
  app.classList.add('map-fade');
  const paket = Assets.load(formenPakete(id, ebene)); // die Gegner der Karte (einmal geladen, bleiben sie da)
  withMap.t = setTimeout(() => paket.then(() => {
    if (nr !== withMap.nr) return; // inzwischen wurde etwas anderes gewählt
    setMap(id, ebene); if (done) done(); requestAnimationFrame(() => app.classList.remove('map-fade'));
  }), 170);
}
// Schwierigkeit und Karte zusammengerechnet
function runRules(level, map) {
  const D = DIFFICULTY[level], M = MAPS[map], r2 = (v) => Math.round(v * 100) / 100;
  return Object.assign({}, D, {
    hp: D.hp * M.hp, dmg: D.dmg * M.dmg, bossHp: D.bossHp * M.hp, bossDmg: D.bossDmg * M.dmg, stars: r2(D.stars * M.stars),
    label: [level !== 'normal' ? D.name : '', M.stars !== 1 ? M.name : ''].filter(Boolean).join(' · '),
  });
}

// daily: { key, mutators, map } bei der Tagesherausforderung (meta.js), sonst leer; saved: gesicherte Runde (save.js)
function newRunState(charDef, daily, saved) {
  const kraft = Lager.kraefte(charDef.id);
  const mut = {}, level = saved ? saved.lvl : daily ? 'normal' : difficultyId(); // Tagesherausforderung: für alle gleich schwer
  const map = saved ? saved.map : daily ? (MAPS[daily.map] ? daily.map : 'hills') : mapId();
  if (daily) for (const id of daily.mutators) mut[id] = true;
  return {
    state: 'playing', char: charDef, time: 0, timeScale: 1,
    stats: null, mods: { maxHp: 0, regen: 0, armor: 0, evasion: 0, speed: 0, damage: 0, attackSpeed: 0, area: 0, amount: 0, crit: 0, luck: 0, xpGain: 0, pickup: 0, gold: 0, jumps: 0 },
    player: null, weapons: [], tomes: {}, enemies: [], bosses: [], chests: [], shrines: [],
    level: 1, xp: 0, xpNeed: xpForLevel(1), pendingLevels: 0, rerolls: CONFIG.REROLLS,
    gold: 0, goldEarned: 0, kills: 0, totalDamage: 0, damageTaken: 0, hurtBy: {}, seen: {}, killsBy: {}, bossIds: [], eliteKills: 0,
    map, mapDef: MAPS[map], lvlId: level, owed: null, meta: metaBonus(charDef.id), diff: daily ? runRules('normal', 'hills') : runRules(level, map), nightmare: level === 'nightmare', starsEarned: 0, newAch: [], chestsOpened: 0, bossesKilled: 0,
    ebene: 1, t0: 0, gewonnen: 0, siegT: 0, sieg2: 0, ruhe: false, portal: null, tief: [], diamanten: 0, gefallen: false, // zwei Ebenen (ebene.js)
    kraft, kraftN: Object.keys(kraft).length, kr: Kraft.uhren(), ruest: Kraft.quelle(), funke: false, auferstanden: false, fallT: 0, beute: [], funde: [], // Ausrüstung und Wiederbelebung
    daily: daily || null, mut, rank: heroRank(charDef.id), rankBonus: rankBonus(charDef.id), extraRewards: [], dailyStars: 0,
    reife: 0, spawnAcc: 0, nextHorde: mut.hordes ? CONFIG.HORDE_RIESEN : CONFIG.HORDE_FIRST, miniIdx: 0, ansturm: null, anstuerme: 0, finalSpawned: false, relocateT: 0, alive: 0, nextElite: CONFIG.ELITE_FROM, nextLoot: CONFIG.LOOT_FIRST + rand(-15, 15), loot: null, nextFood: 0, shotTok: 0,
    camYaw: 0, camYawT: 0, camPitch: 0.54, camPitchT: 0.54, camT: new THREE.Vector3(), camTouched: 0, camKick: 0, camFov: 60,
    look: new THREE.Vector2(),
    bossBar: null, choice: null, endT: 0, victory: false, god: false,
  };
}

function recalcStats() {
  const c = G.char.stats, m = G.mods, mb = G.meta, before = G.stats ? G.stats.maxHp : null;
  const mu = G.mut, rb = G.rankBonus; // Regeländerungen der Tagesherausforderung, Boni des Heldenlevels
  G.stats = {
    maxHp: (c.maxHp + m.maxHp + mb.maxHp + rb.maxHp) * (mu.glass ? 0.6 : 1),
    regen: CONFIG.BASE_REGEN + (c.regen || 0) + m.regen + mb.regen,
    armor: Math.min(0.7, (c.armor || 0) + m.armor + mb.armor + rb.armor),
    evasion: Math.min(0.6, (c.evasion || 0) + m.evasion + mb.evasion),
    speed: c.speed * (1 + m.speed + mb.speed + rb.speed) * (mu.tailwind ? 1.25 : 1),
    damage: (1 + m.damage + mb.damage + rb.damage) * (mu.glass ? 1.5 : 1),
    attackSpeed: (1 + m.attackSpeed + mb.attackSpeed + rb.attackSpeed + (G.kr.rausch > 0 ? 0.3 : 0)) * (mu.rapid ? 1.3 : 1),
    area: 1 + (c.area || 0) + m.area + mb.area,
    amount: m.amount + mb.amount,
    crit: 0.05 + (c.crit || 0) + m.crit + mb.crit + rb.crit,
    critDmg: 2 + mb.critDmg,
    luck: m.luck + mb.luck,
    xpGain: 1 + (c.xpGain || 0) + m.xpGain + mb.xpGain + rb.xpGain,
    pickup: 3.2 * (1 + m.pickup + mb.pickup),
    gold: (1 + m.gold + mb.gold + rb.gold) * (mu.goldRush ? 2 : 1),
    projSpeed: 1 + (c.projSpeed || 0),
    jumps: 1 + (c.jumps || 0) + m.jumps + mb.jumps + (mu.tailwind ? 1 : 0),
  };
  if (before !== null && G.stats.maxHp > before) G.player.hp += G.stats.maxHp - before;
  if (G.player) G.player.hp = Math.min(G.player.hp, G.stats.maxHp);
  for (const w of G.weapons) w.dirty = true;
}

function cleanupRun() {
  if (!G) return;
  clearWeaponVisuals();
  if (G.player) { W.scene.remove(G.player.model, G.player.shadow); Nachbild.weg(); }
  Portal.weg(); Ebene.welle = null; Ebene.wechselt = false;
  raeumeFeld();
  G = null;
  // leeren – auch die Umriss-Meshes, sonst bleiben Silhouetten im Menü stehen
  for (const inst of Instancer.all) { inst.begin(); inst.end(); }
}
// Alles, was auf dem Feld steht, fliegt und liegt, verschwindet: am Rundenende und beim Gang durchs Portal
function raeumeFeld() {
  Beute.aufheben(); // was an Ausrüstung noch herumliegt, geht nicht verloren
  for (const b of G.bosses) { W.scene.remove(b.mesh); bossKoerperWeg(b.mesh); }
  G.bosses.length = 0; G.bossBar = null;
  BossPrep.leeren();
  Projectiles.list.length = 0; Projectiles.zones.length = 0;
  for (const it of Pickups.items) if (it.mesh) W.scene.remove(it.mesh);
  for (const w of EnemyShots.waves) W.scene.remove(w.mesh);
  Pickups.gems.length = 0; Pickups.coins.length = 0; Pickups.items.length = 0;
  EnemyShots.list.length = 0; EnemyShots.waves.length = 0; EnemyShots.rocks.length = 0;
  EnemyShots.blasts.length = 0; EnemyShots.pools.length = 0; EnemyShots.fires.length = 0; Enemies.queue.length = 0;
  Particles.list.length = 0; Particles.sparks.length = 0; Particles.smoke.length = 0; Popups.list.length = 0;
  Effects.clear(); Spuren.leeren(); Film.leeren();
  for (const e of G.enemies) Enemies.pool.push(e);
  G.enemies.length = 0;
}

// daily: siehe newRunState; die Tagesherausforderung ändert den gewählten Helden in der Auswahl nicht
// saved: gesicherte Runde fortsetzen (save.js)
function startRun(charId, daily, saved) {
  cleanupRun();
  hidePreview();
  if (typeof setMap === 'function') setMap(saved ? saved.map : daily ? daily.map : mapId(), saved && saved.g.ebene === 2 ? 2 : 1); // tut nichts, wenn die Karte schon steht (withMap)
  const charDef = CHARACTERS.find((c) => c.id === charId) || CHARACTERS[0];
  // falls bereits ein Lauf aktiv war, Kamera und Takt zurücksetzen
  if (!daily) { Settings.char = charDef.id; saveSettings(); }
  if (!saved) RunSave.clear(); // sonst bleibt der alte Stand liegen, bis der nächste ihn ersetzt
  G = newRunState(charDef, daily, saved);
  G.player = createPlayer(charDef);
  recalcStats();
  G.player.hp = G.stats.maxHp;
  G.player.jumpsLeft = G.stats.jumps - 1;
  G.gold = G.meta.startGold; G.rerolls += G.meta.rerolls + G.rankBonus.rerolls;
  addWeapon(charDef.weapons[0]);
  if (G.kraft.vorwissen && !saved) { G.pendingLevels += 2; G.level += 2; G.xpNeed = xpForLevel(G.level); } // Kette Eulenauge
  // Heldenlevel 4 und 10: Die Startwaffe beginnt auf einer höheren Stufe (gewöhnliche Verbesserungen)
  const w0 = G.weapons[0];
  for (let l = 1; l < G.rankBonus.startLevel; l++) {
    const U = w0.def.upgrades.filter((k) => !WEAPON_UPGRADES[k].int), key = U[(l - 1) % U.length] || 'damage';
    w0.mods[key] += WEAPON_UPGRADES[key].base; w0.level++; w0.dirty = true;
  }
  // Bücherwurm: zwei zufällige Bücher (ungewöhnlich) zum Start
  if (G.mut.bookworm && !saved) {
    const ids = Object.keys(TOMES).filter((id) => !TOMES[id].int);
    for (let k = 0; k < 2; k++) {
      const id = ids.splice(Math.floor(Math.random() * ids.length), 1)[0], T = TOMES[id];
      G.tomes[id] = 1; G.mods[T.stat] += T.base * RARITIES[1].mult;
    }
    recalcStats(); G.player.hp = G.stats.maxHp;
  }
  BossLager.hole(G.map); // die Bosse dieser Karte laden im Hintergrund (strom.js)
  if (saved) RunSave.restore(saved);
  placeChestsAndShrines(saved);
  G.camT.set(G.player.x, G.player.y + 1.4, G.player.z);
  App.acc = 0; Wucht.neu(); Ansturm.neu();
  App.resT = 0; App.lowN = 0; App.highN = 0; // Ladehänger am Rundenstart nicht mitzählen
  Input.reset();
  UI.wipe();
  App.state = 'playing';
  Sound.init();
  Music.intensity = 0; Music.start();
  UI.showHud(true);
  Guide.start();
  UI.rebuildWeapons();
  if (saved) UI.banner('Weiter geht\'s!', `${charDef.name} · ${fmtTime(G.time)} · Stufe ${G.level}`, 2.6);
  else if (daily) UI.banner('Tagesherausforderung', daily.mutators.map((id) => MUTATORS[id].name).join(' · '), 3);
  else UI.banner(G.map === 'hills' ? `${charDef.title} ${charDef.name}` : G.mapDef.name, G.nightmare ? 'Albtraum: Die Gegner sind viel stärker!' : `Überlebe ${CONFIG.ROUND_SECONDS / 60} Minuten und besiege den Endboss!`, 2.6);
  requestWakeLock();
}

function addWeapon(id) {
  const w = newWeapon(id, G.weapons.length);
  G.weapons.push(w);
  computeWeaponStats(w);
  UI.rebuildWeapons();
}

// Freier, trockener Platz? Im Teich wären Schreinkreis und Truhe unter Wasser.
function goodSpot(x, z, r) {
  if (!obstacleFree(x, z, 2.5)) return false;
  for (let i = 0; i < 8; i++) if (groundHeight(x + Math.sin(i * TAU / 8) * r, z + Math.cos(i * TAU / 8) * r) < CONFIG.WATER_LEVEL + 0.12) return false;
  return groundHeight(x, z) > CONFIG.WATER_LEVEL + 0.12;
}
function placeShrine(x, z, used) {
  G.shrines.push({ x, y: groundHeight(x, z) - 0.1, z, charge: 0, used: !!used, dreh: 0 }); // gezeichnet in fund.js; benutzt: Kristall erloschen
  addObstacle(x, z, 0.6, 99);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI / 4;
    addObstacle(x + Math.cos(a) * 3.4, z + Math.sin(a) * 3.4, 0.35, 99);
  }
}
function placeChestsAndShrines(saved) {
  // Schreine sind Hindernisse nur für diese Runde: Liste auf die feste Deko zurücksetzen.
  if (W.baseObstacles === undefined) W.baseObstacles = W.obstacles.length;
  W.obstacles.length = W.baseObstacles;
  if (saved) { // fortgesetzte Runde: alles steht, wo es stand
    for (const [x, z, used] of saved.shrines) placeShrine(x, z, used);
    for (const [x, z, free, rar] of saved.chests) spawnChest(x, z, !!free, rar);
    buildObstacleGrid();
    return;
  }
  const H = CONFIG.MAP_HALF - 6, spots = [];
  const ok = (x, z, minD, r) => Math.hypot(x, z) > 16 && goodSpot(x, z, r) && spots.every((s) => Math.hypot(s[0] - x, s[1] - z) > minD);
  for (let i = 0; i < CONFIG.SHRINES; i++) {
    for (let t = 0; t < 80; t++) {
      const x = rand(-H, H), z = rand(-H, H);
      if (ok(x, z, 30, 3.8)) {
        spots.push([x, z]);
        placeShrine(x, z, false);
        break;
      }
    }
  }
  const chests = CONFIG.CHESTS * (G.mut.treasure ? 2 : 1); // Schatzkarte: doppelt so viele Truhen
  for (let i = 0; i < chests; i++) {
    for (let t = 0; t < 80; t++) {
      const x = rand(-H, H), z = rand(-H, H);
      if (ok(x, z, 16, 1.4)) { spots.push([x, z]); spawnChest(x, z, false); break; }
    }
  }
  buildObstacleGrid();
}

function spawnChest(x, z, free, minRarity) {
  x = clamp(x, -CONFIG.MAP_HALF + 1, CONFIG.MAP_HALF - 1); z = clamp(z, -CONFIG.MAP_HALF + 1, CONFIG.MAP_HALF - 1);
  // y, rot (Drehung), deckel (Winkel des Deckels): gezeichnet in fund.js
  const c = { x, y: groundHeight(x, z), z, rot: Math.random() * TAU, deckel: 0, free, minRarity: minRarity !== undefined ? minRarity : free ? 2 : 1, opened: false, openT: 0, hintT: 0 };
  G.chests.push(c);
  if (free) ringFx(x, z, 2.5, 0xc58bff, 0.6, 0.2);
  return c;
}
function respawnChest() {
  const p = G.player, H = CONFIG.MAP_HALF - 6;
  for (let t = 0; t < 60; t++) {
    const x = rand(-H, H), z = rand(-H, H);
    if (Math.hypot(x - p.x, z - p.z) > 35 && goodSpot(x, z, 1.4) && G.chests.every((c) => Math.hypot(c.x - x, c.z - z) > 14)) { spawnChest(x, z, false); return; }
  }
}
function chestPrice() {
  const k = (1 - Math.min(0.6, G.meta.chestDiscount)) * (G.mut.goldRush ? 1.5 : 1); // Feilscher, Goldrausch
  const n = G.chestsOpened, base = CONFIG.CHEST_BASE_PRICE + CONFIG.CHEST_PRICE_STEP * n + CONFIG.CHEST_PRICE_CURVE * n ** 3;
  return Math.round(base * (1 + 0.05 * G.reife) * k);
}

function updateWorldObjects(dt) {
  const p = G.player;
  Ebene.schritt(dt);
  for (let i = G.chests.length - 1; i >= 0; i--) {
    const c = G.chests[i];
    if (c.opened) {
      c.openT += dt;
      c.deckel = Math.min(1, c.openT * 4) * 1.9;
      if (c.openT > 2.5) c.y -= dt * 2; // versinkt
      if (c.openT > 4) G.chests.splice(i, 1);
      continue;
    }
    c.hintT -= dt;
    const d = Math.hypot(p.x - c.x, p.z - c.z);
    // Funkeln: etwa 5 pro Sekunde, nur bei Truhen in der Nähe
    if (d < 30 && Math.random() < dt * 4.8) {
      const an = Math.random() * TAU;
      spawnSpark(c.x + Math.sin(an) * 0.8, groundHeight(c.x, c.z) + 0.4, c.z + Math.cos(an) * 0.8, 0, rand(1.2, 2.5), 0, 0.9, 0.35, c.free ? 0xd9b8ff : 0xffe27a, 0);
    }
    if (d < 1.9 && p.y - groundHeight(p.x, p.z) < 1.5) {
      const price = c.free ? 0 : chestPrice();
      if (G.gold >= price) {
        G.gold -= price;
        c.opened = true;
        if (!c.free) { G.chestsOpened++; respawnChest(); }
        Sound.chest();
        const cy = groundHeight(c.x, c.z), col = c.free ? 0xc58bff : 0xffd23f;
        spawnBurst(c.x, cy + 1, c.z, 26, col, 7, 0.5);
        sparkBurst(c.x, cy + 1.2, c.z, 22, c.free ? 0xe7cfff : 0xfff1a8, 9, 0.5);
        ringFx(c.x, c.z, 4.5, col, 0.45, 0.15);
        openChoice('chest', c.minRarity);
        return;
      } else if (c.hintT <= 0) {
        c.hintT = 2.5;
        Sound.pick();
      }
    }
  }
  for (const s of G.shrines) {
    if (s.used) continue;
    const d = Math.hypot(p.x - s.x, p.z - s.z);
    if (d < 3.4) s.charge = Math.min(1, s.charge + dt / 3);
    else s.charge = Math.max(0, s.charge - dt / 2);
    if (s.charge >= 1) {
      s.used = true;
      Sound.chest();
      ringFx(s.x, s.z, 6, 0xc58bff, 0.6, 0.2);
      spawnBurst(s.x, groundHeight(s.x, s.z) + 2.5, s.z, 24, 0xc58bff, 7, 0.5);
      openChoice('shrine', 1);
      return;
    }
  }
}

// ---------- Gegnerwellen ----------
function pickSpawnType() {
  const w = spawnWeights(G.reife, G.mapDef);
  return weightedPick(Object.keys(w), (k) => w[k]);
}
function spawnPos(minD, maxD) {
  const p = G.player, H = CONFIG.MAP_HALF;
  for (let i = 0; i < 8; i++) {
    const a = Math.random() * TAU, d = rand(minD, maxD);
    const x = clamp(p.x + Math.sin(a) * d, -H, H), z = clamp(p.z + Math.cos(a) * d, -H, H);
    if (Math.hypot(x - p.x, z - p.z) > minD * 0.75) return [x, z];
  }
  return [clamp(p.x + minD, -H, H), p.z];
}
function updateSpawner(dt) {
  const t = G.time, m = G.reife, p = G.player, mu = G.mut, A = CONFIG.ANSTURM;
  let alive = 0, elites = 0;
  for (const e of G.enemies) if (e.alive) { alive++; if (e.elite) elites++; }
  G.alive = alive; G.elites = elites;
  if (G.ruhe) { Music.intensity = 0; return; } // der Boss ist gefallen, das Portal offen: nichts kommt nach
  Ansturm.schritt(dt, alive); // Zwischenboss mit Horde, alle drei Minuten
  let rate = spawnRate(Math.min(m, REIFE));
  const lz = Ebene.zeit(), ld = Ebene.dauer(); // Zeit in dieser Ebene, ihre Länge
  if (lz > ld) rate *= 1.35 + (lz - ld) / 90;
  if (G.ansturm) rate *= A.dazu; // jetzt kommen die Wellen
  else if (G.bosses.some((b) => b.alive && !b.def.final)) rate *= 0.45;
  // Nachschub passt sich an: Wer schnell aufräumt, bekommt mehr Gegner; wer untergeht, etwas Luft
  const full = alive / (crowdTarget(Math.min(m, REIFE)) * G.diff.crowd);
  rate *= full < 1 ? lerp(CONFIG.REFILL[0], 1, full) : Math.max(CONFIG.REFILL[1], 2 - full);
  G.spawnAcc += rate * G.diff.rate * dt;
  G.shotTok = Math.min(4 + m * 0.4, G.shotTok + (CONFIG.SHOT_RATE[0] + CONFIG.SHOT_RATE[1] * m) * dt); // siehe mayShoot
  // Elite-Gegner kommen im Takt, nicht nach Zufall: Sonst fluten sie das Ende mit Gratistruhen
  const eliteGap = lerp(CONFIG.ELITE_GAP[0], CONFIG.ELITE_GAP[1], Math.min(1, m / REIFE)) / (G.diff.elite * (mu.elites ? 2.5 : 1));
  // Höchstzahl lebender Elite-Gegner (jeder lässt eine Gratistruhe fallen)
  const eliteCap = (3 + Math.floor(m / 3) + (G.nightmare ? 2 : 0)) * (mu.elites ? 2 : 1);
  const hpMul = mu.rapid ? 1.3 : 1; // Dauerfeuer: zähere Gegner
  while (G.spawnAcc >= 1) {
    G.spawnAcc -= 1;
    if (alive >= CONFIG.MAX_ENEMIES) { G.spawnAcc = Math.min(G.spawnAcc, 3); break; }
    const [x, z] = spawnPos(26, 36);
    const type = pickSpawnType(), def = ENEMIES[type];
    if (!G.seen[type]) {
      G.seen[type] = true;
      Foes.meet(type);
    }
    if (def.swarm) {
      // Schwärme kommen gemeinsam aus einer Richtung
      const n = Math.round(rand(def.swarm[0], def.swarm[1] + 0.49));
      for (let k = 0; k < n && alive < CONFIG.MAX_ENEMIES; k++, alive++) Enemies.spawn(type, x + rand(-1.6, 1.6), z + rand(-1.6, 1.6), { hpMul });
      continue;
    }
    const elite = !def.noElite && elites < eliteCap && t >= G.nextElite;
    if (elite) G.nextElite = t + eliteGap * rand(0.7, 1.3);
    Enemies.spawn(type, x, z, { elite, hpMul });
    alive++; if (elite) elites++;
  }
  // Gegner, die zu weit weg sind, wieder in die Nähe holen
  G.relocateT -= dt;
  if (G.relocateT <= 0) {
    G.relocateT = 0.5;
    for (const e of G.enemies) {
      if (!e.alive || e.elite || e.def.loot) continue;
      if ((e.x - p.x) ** 2 + (e.z - p.z) ** 2 > 48 * 48) {
        const [x, z] = spawnPos(26, 34);
        e.x = x; e.z = z; e.kvx = e.kvz = 0;
      }
    }
  }
  // Kleine Horden zwischen den Anstürmen
  if (t >= G.nextHorde && lz < ld && !G.ansturm) {
    G.nextHorde += mu.hordes ? CONFIG.HORDE_RIESEN : CONFIG.HORDE_EVERY; // Riesenhorden: öfter und 50 % größer
    let type = pickSpawnType();
    for (let i = 0; i < 6 && ENEMIES[type].noHorde; i++) type = pickSpawnType();
    if (ENEMIES[type].noHorde) type = Object.keys(G.mapDef.horde)[0];
    // Ist das Feld schon voll, kommen weniger: Die Höchstzahl gilt (fast) auch für Horden
    const n = Math.min(Math.round(Math.min(22 + Math.floor(m * 3.6), 70) * (mu.hordes ? 1.5 : 1)), Math.max(20, CONFIG.MAX_ENEMIES + 30 - alive));
    G.lastHorde = n;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const x = clamp(p.x + Math.sin(a) * 21, -CONFIG.MAP_HALF, CONFIG.MAP_HALF), z = clamp(p.z + Math.cos(a) * 21, -CONFIG.MAP_HALF, CONFIG.MAP_HALF);
      Enemies.spawn(type, x, z, { hpMul });
    }
    Wucht.beben(G.player.x, G.player.z, 0.62, 1.5); // der Boden zittert, bevor sie da sind
    UI.banner('Horde!', `${ENEMIES[type].name}-Schwarm kreist dich ein.`, 2);
    Sound.boss();
  }
  // Schatzräuber (nicht mitten im Bosskampf)
  if (!G.loot && t >= G.nextLoot && lz < ld - 20 && !G.bosses.some((b) => b.alive) && !Treasure.spawn()) G.nextLoot = t + 2;
  // Endboss
  if (!G.finalSpawned && lz >= ld) {
    G.finalSpawned = true;
    spawnBoss('finalBoss');
    Foes.meetBoss('finalBoss');
  }
  Music.intensity = lz > ld || G.ansturm ? 3 : m > 9.5 ? 2 : m > 2.9 ? 1 : 0;
}

// ---------- Level-ups, Truhen und Schreine: Kartenwahl ----------
function gainXp(v) {
  G.xp += v * G.stats.xpGain;
  while (G.xp >= G.xpNeed) {
    G.xp -= G.xpNeed;
    G.level++;
    G.xpNeed = xpForLevel(G.level);
    G.pendingLevels++;
    Kraft.stufe();
  }
}

function rollRarity(minIdx) {
  const luck = G.stats.luck;
  const r = weightedPick(RARITIES.map((x, i) => i), (i) => (i < minIdx ? 0 : RARITIES[i].weight * Math.pow(1 + Math.min(luck, 1.2), i)));
  return r === null ? minIdx : r;
}

function fmtTomeValue(T, v) {
  if (T.int) return `+${v} ${T.label}`;
  if (T.fmt === 'flat') return `+${Math.round(v)} ${T.label}`;
  if (T.fmt === 'regen') return `+${v.toFixed(1).replace('.', ',')} ${T.label}`;
  return `+${Math.round(v * 100)} % ${T.label}`;
}

function buildCard(c, minRarity) {
  let ri = rollRarity(minRarity);
  if (c.kind === 'newWeapon') {
    const d = WEAPONS[c.id];
    return { kind: 'newWeapon', id: c.id, rarity: -1, icon: d.icon, title: d.name, sub: 'Neue Waffe', desc: d.desc };
  }
  if (c.kind === 'evolve') {
    const w = G.weapons.find((x) => x.id === c.id), ev = EVOLUTIONS[c.id], fx = EVO_FX[ev.fx];
    return {
      kind: 'evolve', id: c.id, rarity: RARITIES.length - 1, icon: w.def.icon, title: ev.name, sub: `${w.def.name} → Meisterwaffe`,
      desc: `+${Math.round((EVO_STATS.damage - 1) * 100)} % Schaden · ${fx.name}: ${fx.desc}`,
    };
  }
  if (c.kind === 'weaponUp') {
    const w = G.weapons.find((x) => x.id === c.id), d = w.def;
    const opts = d.upgrades.filter((key) => key !== 'amount' || (d.maxAmount && (d.amount || 1) + w.mods.amount < d.maxAmount));
    const key = pick(opts), U = WEAPON_UPGRADES[key];
    let value, text;
    if (U.int) {
      ri = Math.max(ri, U.minRarity || 0);
      value = key === 'amount' ? (ri >= 4 ? 2 : 1) : ri >= 3 ? 2 : 1;
      if (key === 'amount') value = Math.min(value, d.maxAmount - (d.amount || 1) - w.mods.amount);
      text = `+${value} ${U.label}`;
    } else {
      value = U.base * RARITIES[ri].mult;
      text = `+${Math.round(value * 100)} % ${U.label}`;
    }
    const ev = !w.evo && EVOLUTIONS[c.id];
    const max = w.level + 1 >= CONFIG.WEAPON_MAX_LEVEL ? ` (max.)${ev ? ` · danach Meisterwaffe mit ${TOMES[ev.tome].name}` : ''}` : '';
    return { kind: 'weaponUp', id: c.id, stat: key, value, rarity: ri, icon: d.icon, title: d.name, sub: `Stufe ${w.level} → ${w.level + 1}${max}`, desc: text };
  }
  const T = TOMES[c.id];
  let value;
  if (T.int) { ri = Math.max(ri, T.minRarity || 0); value = 1; } else value = T.base * RARITIES[ri].mult;
  const lvl = G.tomes[c.id] || 0;
  // Ein neues Buch kann der Schlüssel zu einer Meisterwaffe sein
  const evoW = c.kind === 'tome' && !lvl && G.weapons.find((w) => !w.evo && EVOLUTIONS[w.id] && EVOLUTIONS[w.id].tome === c.id);
  return {
    kind: c.kind, id: c.id, stat: T.stat, value, rarity: ri, icon: T.icon,
    title: c.kind === 'blessing' ? `Segen: ${T.label}` : T.name,
    sub: c.kind === 'blessing' ? 'Schreinsegen' : lvl ? `Stufe ${lvl} → ${lvl + 1}` : evoW ? `Neues Buch · Schlüssel zur Meisterwaffe: ${evoW.def.name}` : 'Neues Buch',
    desc: fmtTomeValue(T, value),
  };
}

function makeCards(source, minRarity) {
  const cands = [], ch = G.char;
  if (source !== 'shrine') {
    // Meisterwaffe: in Truhen fast sicher, beim Stufenaufstieg ab und zu, an Schreinen nie
    for (const w of G.weapons) if (canEvolve(w)) cands.push({ kind: 'evolve', id: w.id, weight: source === 'chest' ? 50 : 3 });
    if (G.weapons.length < CONFIG.MAX_WEAPONS) {
      for (const id of ch.weapons) if (!G.weapons.some((w) => w.id === id)) cands.push({ kind: 'newWeapon', id, weight: source === 'chest' ? 1.5 : 2.6 });
    }
    for (const w of G.weapons) if (w.level < CONFIG.WEAPON_MAX_LEVEL) cands.push({ kind: 'weaponUp', id: w.id, weight: 1.6 });
    for (const id of Object.keys(TOMES)) {
      const T = TOMES[id], lvl = G.tomes[id] || 0;
      if (lvl < (T.max || TOME_MAX_LEVEL)) cands.push({ kind: 'tome', id, weight: T.int ? 0.22 : 0.55 });
    }
  } else {
    for (const id of Object.keys(TOMES)) if (!TOMES[id].int) cands.push({ kind: 'blessing', id, weight: 1 });
  }
  const out = [];
  while (out.length < 3 && cands.length) {
    const c = weightedPick(cands, (x) => x.weight);
    cands.splice(cands.indexOf(c), 1);
    const card = buildCard(c, minRarity);
    if (card) out.push(card);
  }
  // Meisterwaffen-Karten stehen vorn
  out.sort((a, b) => (b.kind === 'evolve') - (a.kind === 'evolve'));
  if (!out.length) {
    out.push({ kind: 'gold', value: 25, rarity: 0, icon: '💰', title: 'Goldbeutel', sub: 'Alles maximiert', desc: '+25 Gold' });
    out.push({ kind: 'heal', value: 0.5, rarity: 0, icon: '🍖', title: 'Festmahl', sub: 'Alles maximiert', desc: 'Heilt 50 % deiner LP' });
  }
  return out;
}

function openChoice(source, minRarity = 0) {
  if (G.state !== 'playing') return;
  const p = G.player;
  G.state = 'choice';
  App.state = 'choice';
  Input.reset();
  G.choice = { source, minRarity, cards: makeCards(source, minRarity) };
  if (source === 'level') {
    Sound.levelUp();
    // Kleine Druckwelle: verschafft Luft beim Aufsteigen
    Grid.query(p.x, p.z, 5, (e) => {
      if (e.boss) return;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
      e.kvx += (dx / d) * 14 / e.mass; e.kvz += (dz / d) * 14 / e.mass;
    });
    ringFx(p.x, p.z, 5, 0x46c2ff, 0.5, 0.2);
  }
  UI.showChoice(G.choice);
  if (App.autoPick) setTimeout(() => { if (G && G.choice) chooseCard(0); }, 30);
}

function applyCard(c) {
  switch (c.kind) {
    case 'newWeapon': addWeapon(c.id); break;
    case 'weaponUp': {
      const w = G.weapons.find((x) => x.id === c.id);
      w.mods[c.stat] += c.value; w.level++; w.dirty = true;
      break;
    }
    case 'tome':
      G.tomes[c.id] = (G.tomes[c.id] || 0) + 1;
      G.mods[c.stat] += c.value; recalcStats();
      break;
    case 'blessing': G.mods[c.stat] += c.value; recalcStats(); break;
    case 'evolve': {
      const w = G.weapons.find((x) => x.id === c.id);
      if (w) evolveWeapon(w);
      break;
    }
    case 'gold': G.gold += c.value; break;
    case 'heal': healPlayer(G.stats.maxHp * c.value); break;
  }
  UI.rebuildWeapons();
}

function chooseCard(i) {
  if (!G || !G.choice) return;
  const c = G.choice.cards[i];
  if (!c) return;
  applyCard(c);
  closeChoice();
  Sound.pick();
}
function rerollChoice() {
  if (!G || !G.choice) return;
  if (G.rerolls > 0) G.rerolls--;
  else {
    const cost = rerollCost();
    if (G.gold < cost) return;
    G.gold -= cost;
    G.paidRerolls = (G.paidRerolls || 0) + 1;
    Sound.coin();
  }
  G.choice.cards = makeCards(G.choice.source, G.choice.minRarity);
  UI.showChoice(G.choice);
}
// Gold-Würfeln: Sind die freien Würfe verbraucht, kostet Neuwürfeln Gold – jedes Mal etwas mehr
function rerollCost() {
  return Math.round((40 + 40 * (G.paidRerolls || 0)) * (1 + 0.05 * G.reife));
}
function skipChoice() {
  if (!G || !G.choice) return;
  G.gold += 8; G.goldEarned += 8;
  closeChoice();
}
function closeChoice() {
  if (G.choice.source === 'level') G.pendingLevels--;
  G.choice = null;
  UI.hideChoice();
  G.state = 'playing';
  App.state = 'playing';
}

// ---------- Pause, Ende ----------
function pauseGame() {
  RunSave.save();
  if (App.state !== 'playing') return;
  App.state = 'paused';
  Input.reset();
  UI.showPause();
}
function resumeGame() {
  if (App.state !== 'paused') return;
  App.state = G.choice ? 'choice' : 'playing';
  UI.hidePause();
  App.lastT = performance.now();
}
// Tödlich getroffen. Wer noch nicht aufgestanden ist und genug Diamanten hat, wird gefragt: Der Held fällt in Zeitlupe (G.fallT),
// dann steht die Welt still, bis entschieden ist. Sonst ist die Runde vorbei.
function kannAufstehen() { return !!G && !G.auferstanden && (Profile.diamanten || 0) >= CONFIG.WIEDERBELEBUNG; }
function heldFaellt() {
  if (!kannAufstehen()) { endRun(false); return; }
  G.state = App.state = 'gefallen'; G.gefallen = true; G.fallT = 1.5;
  Input.reset(); Sound.lose();
}
function aufstehen() {
  if (App.state !== 'gefallen' || !kannAufstehen()) return;
  Profile.diamanten -= CONFIG.WIEDERBELEBUNG; saveProfile();
  G.auferstanden = true; G.gefallen = false;
  G.state = App.state = 'playing';
  App.lastT = performance.now(); App.acc = 0;
  revivePlayer();
  RunSave.save();
}
function endRun(victory) {
  if (!G || G.state === 'ending' || G.state === 'over') return;
  const lag = G.state === 'gefallen'; // liegt schon am Boden
  RunSave.clear();
  // Wer die erste Ebene geschafft hat, hat gewonnen, auch wenn er in der zweiten fällt
  const T1 = CONFIG.ROUND_SECONDS;
  G.state = 'ending'; G.victory = victory || !!G.gewonnen; G.gefallen = !victory; G.endT = victory ? 3.4 : 1.4; // Sieg: Zeit, den Endboss zerfallen zu sehen
  App.state = 'ending';
  Input.reset();
  if (victory && !(G.ruhe && G.gewonnen)) Sound.win(); else if (!victory && !lag) Sound.lose(); // nach dem Sieg über den Endboss klang es schon
  if (lag) G.endT = 0.2;
  Beute.aufheben();
  const rec = Store.get(RECORDS_KEY, {});
  const r = rec[G.char.id] || { best: 0, level: 0, kills: 0, wins: 0 };
  const survived = Math.min(G.time, T1), siegT = G.siegT || G.time;
  victory = G.victory;
  r.best = Math.min(r.best, T1); // Rekorde aus den früheren, längeren Runden
  G.newBest = survived > r.best + 0.5 || (victory && !r.wins);
  r.best = Math.max(r.best, survived);
  r.level = Math.max(r.level, G.level);
  r.kills = Math.max(r.kills, G.kills);
  if (victory) { r.wins++; r.bestWin = r.bestWin >= T1 ? Math.min(r.bestWin, siegT) : siegT; } // ältere Zeiten können aus Runden anderer Länge stammen
  if (G.sieg2) { r.wins2 = (r.wins2 || 0) + 1; r.bestWin2 = Math.min(r.bestWin2 || Infinity, G.sieg2); }
  rec[G.char.id] = r;
  Store.set(RECORDS_KEY, rec);
  grantRewards(rec);
}

// Seelen für die Runde: pro Minute, pro Boss, für viele Besiegte und den Sieg
function starsForRun() {
  const minutes = Math.floor(Math.min(G.siegT || G.time, CONFIG.ROUND_SECONDS) / 60) + (G.ebene === 2 ? Math.floor(Math.min(Ebene.zeit(), Ebene.dauer()) / 60) * 2 : 0); // in der zweiten Ebene zählt jede Minute doppelt
  const s = minutes + G.bossIds.length * (4 + (G.kraft.seelenhandel ? 5 : 0)) + Math.floor(G.kills / 400) + (G.victory ? 15 : 0) + (G.sieg2 ? 25 : 0);
  return Math.round(s * G.diff.stars * (1 + G.meta.seelen));
}
function grantRewards(rec) {
  const T = Profile.totals;
  T.runs = (T.runs || 0) + 1;
  T.kills = (T.kills || 0) + G.kills;
  T.bomber = (T.bomber || 0) + (G.killsBy.bomber || 0);
  T.treasure = (T.treasure || 0) + (G.killsBy.treasure || 0);
  Foes.add(G.killsBy, G.bossIds);
  if (G.victory) { const M = Profile.mapWins || (Profile.mapWins = {}); M[G.map] = (M[G.map] || 0) + 1; }
  G.starsEarned = starsForRun();
  // Tagesherausforderung und Heldenlevel (meta.js): füllen G.extraRewards für den Endbildschirm
  const daily = dailyRewards();
  G.dailyStars = daily.stars;
  G.ruhm = { vor: heroFame(G.char.id), plus: G.starsEarned + daily.stars };
  addFame(G.char.id, G.ruhm.plus);
  G.funde = Beute.einlagern(); // Gefundenes ins Lager (ausruestung.js)
  const run = {
    victory: G.victory, nightmare: G.nightmare, map: G.map, level: G.level, kills: G.kills, bosses: G.bossIds,
    shrines: G.shrines.filter((s) => s.used).length, char: G.char.id, daily: !!G.daily, dailyDone: daily.done,
    elite: G.eliteKills, truhen: G.chestsOpened, minuten: G.time / 60, gold: G.goldEarned, anstuerme: G.anstuerme, raeuber: G.killsBy.treasure || 0,
    serie: G.bestCombo || 0, meister: G.weapons.filter((w) => w.evo).length, beute: G.funde.length,
  };
  G.aufgaben = Aufgaben.runde(run); // heute fertig geworden
  G.newAch = [];
  for (const a of ACHIEVEMENTS) {
    if (Profile.ach[a.id] || !a.check(run, Profile, rec)) continue;
    Profile.ach[a.id] = true;
    G.newAch.push(a);
  }
  const total = G.starsEarned + G.dailyStars + G.newAch.reduce((n, a) => n + a.stars, 0);
  Profile.stars += total; Profile.starsTotal = (Profile.starsTotal || 0) + total;
  saveProfile();
}
function hatUnlocked(id) { return ACHIEVEMENTS.some((a) => a.hat === id && Profile.ach[a.id]); }
function quitToMenu() {
  RunSave.clear();
  Music.stop();
  cleanupRun();
  UI.showHud(false);
  App.state = 'title';
  UI.showScreen('title');
  showPreview();
}

// ---------- Kamera ----------
// Gefedert: folgt dem Spieler mit leichtem Vorausblick, Drehung und Neigung werden geglättet.
function updateCamera(dt, a) {
  const p = G.player, cam = W.camera;
  const portrait = View.portrait;
  const px = ilerp(p.px, p.x, a), py = ilerp(p.py, p.y, a), pz = ilerp(p.pz, p.z, a);
  if (Settings.autoCam && p.moving && G.camTouched <= 0 && Input.cam.id === null) {
    // Laufrichtung statt Blickrichtung: Waffen drehen p.facing zum Ziel, die Kamera soll dem nicht folgen
    G.camYawT += angleDiff(G.camYawT, p.moveYaw + Math.PI) * (1 - Math.exp(-dt * 1.2));
  }
  G.camTouched -= dt;
  const ky = 1 - Math.exp(-dt * 16);
  G.camYaw += angleDiff(G.camYaw, G.camYawT) * ky;
  G.camPitch += (G.camPitchT - G.camPitch) * ky;
  // Vorausblick in Laufrichtung, weich (etwas größer, weil die Feder unten etwas mehr nachzieht)
  const lk = 1 - Math.exp(-dt * 3);
  G.look.x += (p.vx * 0.2 - G.look.x) * lk;
  G.look.y += (p.vz * 0.2 - G.look.y) * lk;
  // Zielpunkt als kritisch gedämpfte Feder: keine Geschwindigkeitssprünge beim Losrennen, Anhalten
  // oder Landen und kein Überschwingen. Exakt gelöst für ein gleichmäßig wanderndes Ziel, darum
  // zittert die Figur auch bei ungleichmäßigen Bildzeiten nicht im Bild.
  const T = G.camT;
  if (!G.camV) { G.camV = new THREE.Vector3(); G.camGoal = T.clone(); G.camDist = 0; }
  const V = G.camV, goal = G.camGoal;
  camSpring(T, V, goal, 'x', px + G.look.x, 16, dt);
  camSpring(T, V, goal, 'z', pz + G.look.y, 16, dt);
  camSpring(T, V, goal, 'y', py + 1.4, 11, dt);
  // Abstand weich ändern (Boss in der Nähe, Drehen des Handys) statt zu springen
  const bossNear = G.bosses.some((b) => b.alive && (b.x - p.x) ** 2 + (b.z - p.z) ** 2 < 900);
  const K = CONFIG.KAMERA, distT = (portrait ? K.hoch : K.quer) + (bossNear ? K.boss : 0);
  G.camDist = G.camDist > 0 ? G.camDist + (distT - G.camDist) * (1 - Math.exp(-dt * 2.2)) : distT;
  const dist = G.camDist;
  const pitch = G.camPitch;
  let cx = T.x + Math.sin(G.camYaw) * Math.cos(pitch) * dist;
  let cz = T.z + Math.cos(G.camYaw) * Math.cos(pitch) * dist;
  let cy = T.y + Math.sin(pitch) * dist;
  // Nicht in Hügel tauchen – weich begrenzt, damit die Kamera an Hängen nicht ruckt
  const minY = groundHeight(cx, cz) + 1.2, over = cy - minY;
  if (over < 0.8) cy = minY + 0.8 * Math.exp((over - 0.8) / 0.8);
  G.camKick = Math.max(0, G.camKick - dt * 3);
  const fovT = (portrait ? 68 : 58) + (p.dashT > 0 ? 8 : 0) + G.camKick * 4;
  G.camFov += (fovT - G.camFov) * (1 - Math.exp(-dt * 8));
  cam.fov = G.camFov;
  cam.position.set(cx, cy, cz);
  cam.lookAt(T.x, T.y + 0.5, T.z);
  Wucht.jeBild(dt, App.state === 'playing' || App.state === 'ending'); // Stoß und Wackeln (wackeln.js)
  Wucht.anwenden(cam, G.camYaw);
}
// Ein Schritt einer kritisch gedämpften Feder: Wert X[k] (Geschwindigkeit V[k]) folgt dem Ziel, das
// während des Schritts gleichmäßig von goal[k] nach g1 wandert.
function camSpring(X, V, goal, k, g1, w, dt) {
  const g0 = goal[k];
  goal[k] = g1;
  if (!(dt > 0)) return;
  const u = (g1 - g0) / dt, lag = (2 * u) / w, e = Math.exp(-w * dt);
  const A = X[k] - g0 + lag, B = V[k] - u + w * A, C = A + B * dt;
  X[k] = g1 - lag + C * e;
  V[k] = u + (B - w * C) * e;
}

// ---------- Menüszene: alle Helden als Gruppe, in der Auswahl nur der gewählte ----------
const Menu = { heroes: {}, pedestal: null, built: false, warm: false, lastSel: null,
  // Eingabe für die Animation der KayKit-Figuren im Menü (stehen, jubeln)
  animIn: { speed: 0, grounded: true, vy: 0, dashing: false, dead: false, victory: false } };
function buildMenuScene() {
  if (Menu.built) return;
  Menu.built = true;
  const gh = groundHeight(0, 0);
  const ped = new THREE.Group();
  part(ped, GEO.cyl12, mat({ color: 0xcfc6b3, rough: 0.9, art: 'mauer' }), 2.6, 0.3, 2.6, 0, 0.15, 0).receiveShadow = true;
  part(ped, GEO.cyl12, mat({ color: 0xa79f8c, rough: 0.95, art: 'mauer' }), 3.1, 0.16, 3.1, 0, 0.05, 0).receiveShadow = true;
  ped.position.set(0, gh - 0.05, 0);
  W.scene.add(ped);
  Menu.pedestal = ped;
  CHARACTERS.forEach((c, i) => {
    const h = buildHero(c.id);
    attachHat(h, c.id, Profile.hats[c.id]);
    if (!GFX.shadows) { // Niedrig: runder Fleck statt eines echten Schattens
      const fleck = new THREE.Mesh(new THREE.CircleGeometry(0.62, 20).rotateX(-Math.PI / 2), Effects.flaeche({ color: 0x000000, opacity: 0.28 }));
      fleck.position.y = 0.04; h.add(fleck);
    }
    W.scene.add(h);
    h.userData.slot = i;
    h.userData.phase = i * 1.3;
    Menu.heroes[c.id] = h;
  });
  // Shader, die im Menü nicht vorkommen (Kopfbedeckungen), mit vorab übersetzen – falls es das Vorwärmen gibt
  if (typeof Warmup !== 'undefined') Warmup.add(() => { const g = new THREE.Group(); for (const id of ['crown', 'halo']) { const h = hatModel(id); addOutline(h, 0.035); g.add(h); } return g; });
}
function showPreview() {
  buildMenuScene();
  Menu.pedestal.visible = true;
  W.scene.add(Menu.pedestal);
  for (const id in Menu.heroes) { const h = Menu.heroes[id]; h.visible = true; W.scene.add(h); }
}
// Während einer Runde sind die Menüfiguren ganz aus der Szene: Unsichtbare Knochen würden sonst jedes
// Bild mitgerechnet (updateMatrixWorld läuft auch durch Unsichtbares).
function hidePreview() {
  W.camera.clearViewOffset(); // Bildausschnitt des Menüs (menuCamera) aufheben
  if (!Menu.built) return;
  W.scene.remove(Menu.pedestal);
  for (const id in Menu.heroes) W.scene.remove(Menu.heroes[id]);
}
// Bewohner der gewählten Karte ziehen in drei langgezogenen Bahnen hinter den Helden vorbei, nie zwischen
// Kamera und Helden. Gezeichnet werden sie wie im Kampf (Enemies.animate/render) über einen kleinen
// Spielstand, der nur dafür kurz an die Stelle von G tritt.
const MenuFoes = {
  // je Bahn (innen, mitte, außen): wer dort läuft
  cast: {
    hills: [['goblin', 'slime', 'goblin'], ['bull', 'orc'], ['kobold', 'orcShield', 'shaman']],
    autumn: [['wolf', 'rootling', 'wolf'], ['bear', 'scarecrow'], ['boar', 'spider', 'druid']],
    moor: [['skeleton', 'wisp', 'skeleton'], ['nightmare', 'zombie'], ['ghost', 'darkKnight', 'ghost']],
    frost: [['snowWolf', 'frostling', 'snowWolf'], ['yeti', 'frostKnight'], ['ibex', 'frost', 'draugr']],
  },
  lanes: [[1, -1.7], [1.3, 2.1], [1.62, -2.3]], // Größe der Bahn, Tempo in m/s (− andersherum)
  map: '', g: null,
  build() {
    const list = G.enemies;
    this.map = W.map;
    for (const e of list) Enemies.pool.push(e);
    list.length = 0;
    (this.cast[W.map] || this.cast.hills).forEach((who, k) => who.forEach((id, i) => {
      const e = Enemies.spawn(id, 0, -8, { instant: true });
      e.healT = k; e.trailT = ((i + k * 0.37) / who.length) * TAU; e.mv = 1; // Bahn und Ort darauf (keine neuen Felder)
    }));
  },
  draw(dt) {
    const run = G;
    G = this.g || (this.g = { state: 'menu', victory: false, time: 0, reife: 0, camDist: 24, enemies: [], player: { x: 0, z: 0 }, diff: DIFFICULTY.normal });
    try {
      if (this.map !== W.map) this.build();
      G.time += dt;
      for (const e of G.enemies) {
        const L = this.lanes[e.healT], ax = 5.3 * L[0], az = 2.2 * L[0], sn = Math.sin(e.trailT), cs = Math.cos(e.trailT);
        const k = L[1] / Math.hypot(ax * cs, az * sn); // gleichmäßiges Tempo auf der ganzen Bahn
        e.trailT += k * dt;
        e.x = e.px = sn * ax + 0.8; e.z = e.pz = cs * az - 6.4; e.y = e.py = groundHeight(e.x, e.z) + (e.def.fly || 0);
        e.vx = ax * cs * k; e.vz = -az * sn * k;
        e.rot = Math.atan2(e.vx, e.vz);
      }
      Enemies.animate(dt);
      Enemies.render(1);
    } finally { G = run; }
  },
};
// Freie Fläche im Menü [links, oben, rechts, unten] als Anteil der Spielfläche: unter „Kampf“ neben Auswahl und
// Kacheln, unter „Held“ die Bühne zwischen den Ausrüstungsplätzen, sonst die ganze Fläche. Gemessen wird nur bei einem Wechsel von Bildschirm
// oder Größe und kurz danach noch einmal (wenn Schrift und Umbruch fertig sind).
const MenuView = { key: '', t: 0, cur: [0, 0, 1, 1], goal: [0, 0, 1, 1] };
function measureMenu(select) {
  const app = document.getElementById('app'), W2 = Math.max(1, View.w), H2 = Math.max(1, View.h);
  const rect = (el) => { // Lage ohne Drehung und laufende Auftritts-Animationen
    let x = 0, y = 0;
    for (let o = el; o && o !== app; o = o.offsetParent) { x += o.offsetLeft; y += o.offsetTop; }
    return el.offsetWidth ? [x, y, x + el.offsetWidth, y + el.offsetHeight] : null;
  };
  let r = null;
  if (select) {
    const st = document.querySelector('.sel-stage'), b = st && rect(st);
    if (b) r = [b[0] - 20, b[1], b[2] + 20, b[3]];
  } else {
    // „Kampf“: rechts neben der Auswahl und über den Kacheln, hochkant zwischen Schriftzug und Auswahl
    const q = (s) => { const el = document.querySelector(s); return el && rect(el); };
    const links = q('#scr-title .kampf-wahl'), unten = q('#scr-title .kampf-unten'), kopf = q('.kopf'), logo = q('#scr-title .logo');
    if (links && unten && kopf && logo) r = View.portrait ? [0, logo[3], W2, links[1]] : [links[2], kopf[3], W2, unten[1] + 4];
  }
  if (!r || r[2] - r[0] < 60 || r[3] - r[1] < 60) r = [0, 0, W2, H2];
  MenuView.goal = [r[0] / W2, r[1] / H2, r[2] / W2, r[3] / H2];
}
// Aufstellung im Titelbild [x, z]: zwei Reihen, die drei mit den breiten Umrissen (Schild, Zauberhut,
// Bärenfell) hinten, damit sie niemanden verdecken
const MENU_SPOTS = [[-2.05, -0.45], [-1.04, 0.45], [0, -0.45], [1.02, 0.45], [2.1, -0.48]];
// Zusätzliche Drehung, damit Stab und Axt der hinteren Reihe zwischen den vorderen Helden durch zeigen
const MENU_TURN = { mage: 0.42, dwarf: 0.5 };
const MENU_STAGE = [[0, 0]];
// Stellt die Kamera so, dass alle Figuren (Zylinder mit Halbmesser r von lo bis hi über y an den Plätzen
// spots) in die freie Fläche passen, und zwar über den ganzen Schwenk (±sway): Der Abstand bleibt dabei
// gleich. Die Mitte wandert per Bildausschnitt (setViewOffset) in die freie Fläche, so verzerrt nichts.
function menuCamera(dt, select, y, spots, r, lo, hi, yaw, sway) {
  const cam = W.camera, M = MenuView, key = `${UI.screen}|${View.w}x${View.h}`;
  if (key !== M.key) { M.key = key; M.t = 0.4; measureMenu(select); M.cur = M.goal.slice(); }
  else if (M.t > 0 && (M.t -= dt) <= 0) measureMenu(select);
  const k = 1 - Math.exp(-dt * 8);
  for (let i = 0; i < 4; i++) M.cur[i] += (M.goal[i] - M.cur[i]) * k;
  const [x0, y0, x1, y1] = M.cur, W2 = Math.max(1, View.w), H2 = Math.max(1, View.h);
  cam.fov = View.portrait ? 54 : 38;
  const tan = Math.tan((cam.fov * Math.PI) / 360), tw = ((x1 - x0) * tan * W2) / H2, th = (y1 - y0) * tan;
  // Tief stehende Kamera: Die Helden ragen vor Bergen und Himmel auf. Hochkant steht sie weiter weg und darum höher
  const pitch = (select ? 0.07 : 0.09) + (View.portrait ? 0.05 : 0), sp = Math.sin(pitch), cp = Math.cos(pitch);
  let dist = 4.5;
  for (let j = -1; j < 2; j++) {
    const sn = Math.sin(j * sway), cs = Math.cos(j * sway);
    for (const [x, z] of spots) {
      const side = Math.abs(x * cs - z * sn) + r, near = x * sn + z * cs; // quer zur und entlang der Blickrichtung
      dist = Math.max(dist, near * cp + side / tw, (near + r) * cp + hi * sp + (hi * cp - near * sp) / th, (near + r) * cp + lo * sp + ((near + r) * sp - lo * cp) / th);
    }
  }
  cam.position.set(Math.sin(yaw) * cp * dist, y + sp * dist, Math.cos(yaw) * cp * dist);
  cam.lookAt(0, y, 0);
  cam.setViewOffset(W2, H2, -((x0 + x1) / 2 - 0.5) * W2, -((y0 + y1) / 2 - 0.5) * H2, W2, H2);
}
function updateMenuScene(dt) {
  App.menuT += dt;
  const t = App.menuT, gh = groundHeight(0, 0);
  const select = App.state === 'select';
  // Kamera schwenkt langsam um den gewählten Helden bzw. die Gruppe
  if (select) menuCamera(dt, true, gh + 1.45, MENU_STAGE, 1.35, -1.45, 1.4, Math.sin(t * 0.15) * 0.1, 0.1);
  else menuCamera(dt, false, gh + 1.15, MENU_SPOTS, 1.25, -1.15, 1.5, Math.sin(t * 0.08) * 0.18, 0.18);
  const sel = UI.selected;
  // Auswahl: der neu gewählte Held jubelt kurz
  const cheerSel = select && Menu.lastSel !== sel;
  Menu.lastSel = select ? sel : null;
  CHARACTERS.forEach((c, i) => {
    const h = Menu.heroes[c.id];
    if (!h) return;
    const u = h.userData;
    let x, z, ry;
    if (select) {
      h.visible = c.id === sel;
      x = 0; z = 0; ry = Math.sin(t * 0.7) * 0.5;
    } else {
      h.visible = true;
      [x, z] = MENU_SPOTS[i % MENU_SPOTS.length];
      ry = -x * 0.13 + (MENU_TURN[c.id] || 0) + Math.sin(t * 0.6 + u.phase) * 0.18;
    }
    const y = select ? Menu.pedestal.position.y + 0.3 : groundHeight(x, z);
    if (u.kay) {
      // KayKit-Figur: Atmen/Umschauen aus der Idle-Animation, ab und zu (versetzt) Jubeln
      const an = u.kay.anim;
      if (select) { if (cheerSel && c.id === sel) an.cheer(1); } else {
        if (u.cheerT === undefined) u.cheerT = 2.5 + i * 1.9;
        u.cheerT -= dt;
        if (u.cheerT <= 0) { an.cheer(1); u.cheerT = 8 + Math.random() * 4; }
      }
      h.position.set(x, y, z);
      h.rotation.y = ry;
      if (h.visible) { an.update(dt, Menu.animIn); Schwung.held(u.kay, h, dt); }
    } else {
      // kleiner Freudensprung im Titelbild
      const hop = select ? 0 : Math.max(0, Math.sin(t * 2.2 + u.phase * 2.1)) ** 8 * 0.6;
      h.position.set(x, y + hop, z);
      h.rotation.y = ry;
      u.armR.rotation.x = Math.sin(t * 2 + u.phase) * 0.18 - (hop > 0.05 ? 0.8 : 0);
      u.armL.rotation.x = -Math.sin(t * 2 + u.phase) * 0.12;
      u.armL.rotation.z = hop > 0.05 ? -0.8 : 0; u.armR.rotation.z = hop > 0.05 ? 0.8 : 0;
      u.rig.scale.y = 1 + Math.sin(t * 2.6 + u.phase) * 0.02;
      u.head.position.y = u.head.userData.baseY + Math.sin(t * 2 + u.phase) * 0.025;
      const blink = ((t + u.phase) % 3.7) < 0.12;
      for (const e of u.eyes) e.scale.y = blink ? 0.12 : 1;
    }
  });
  // Im allerersten Bild (noch hinter dem Ladebildschirm) mitzeichnen: So ist auch der Schatten-Shader für
  // einfache Teile fertig, bevor im Spiel die erste Truhe oder der erste Boss auftaucht.
  Menu.pedestal.visible = select || !Menu.warm;
  Menu.warm = true;
  MenuFoes.draw(dt);
  updateSun(0, 0);
  updateGrass(0, 0);
}

function renderGameObjects(a, dt) {
  renderPlayer(a, dt);
  renderBosses(a, dt);
  Portal.jeBild();
  Enemies.render(a);
  renderPickups(a);
  renderProjectiles(a);
  renderEnemyShots(a);
}

// ---------- Hauptschleife ----------
// Fester Takt (60 Schritte pro Sekunde) + Zwischenwerte beim Zeichnen = gleichmäßige Bewegung,
// egal ob das Handy mit 30, 60 oder 120 Bildern pro Sekunde läuft.
const SIM_DT = 1 / 60;
function savePrev() {
  const p = G.player;
  p.px = p.x; p.py = p.y; p.pz = p.z; p.pfacing = p.facing;
  for (const e of G.enemies) { e.px = e.x; e.py = e.y; e.pz = e.z; e.prot = e.rot; }
}
function step(h) {
  // Jedes System prüft erneut: Sieg, Niederlage oder eine Kartenwahl beenden den Schritt.
  if (G.state === 'playing') {
    G.time += h; G.reife = Ebene.reife();
    updatePlayer(h);
  }
  Enemies.update(h);
  updateBosses(h);
  if (G.state === 'playing') updateWeapons(h); else updateProjectiles(h);
  if (G.state === 'playing') updateEnemyShots(h);
  if (G.state === 'playing') updatePickups(h);
  if (G.state === 'playing') updateWorldObjects(h);
  if (G.state === 'playing') updateSpawner(h);
  Enemies.removeDead();
}

// Pause, Kartenwahl und Rundenende: Die Welt steht still, also nur ~10 Bilder/s zeichnen (spart Akku).
// Beim Zustandswechsel und nach einer Größenänderung (App.redraw) wird sofort gezeichnet.
const SLOW_STATES = { paused: true, choice: true, over: true, liegt: true };
const SLOW_DT = 0.095; // knapp unter 0,1 s, damit es bei 60 Hz genau jedes 6. Bild ist
function loop(now) {
  requestAnimationFrame(loop);
  const t0 = performance.now(); // Rechenzeit dieses Bildes (für die Auflösungsanpassung)
  let dt = (now - App.lastT) / 1000;
  App.lastT = now;
  if (!(dt > 0)) dt = 0;
  const zustand = App.state === 'gefallen' && G && G.fallT <= 0 ? 'liegt' : App.state;
  if (G && SLOW_STATES[zustand]) {
    App.slowAcc += dt;
    if (App.slowAcc < SLOW_DT && App.slowState === zustand && !App.redraw) return;
    dt = App.slowAcc;
  }
  App.slowAcc = 0; App.slowState = zustand; App.redraw = false;
  dt = Math.min(dt, 0.1);
  trackFps(dt);
  GFX.time += dt;
  GFX.timeUniform.value = DAEMON.value.y = GFX.time;
  Dunst.jeBild(GFX.time);
  FX.glow.begin(); FX.soft.begin();
  let alpha = 1, vdt = dt;
  const faellt = zustand === 'gefallen';
  if (G && (App.state === 'playing' || App.state === 'ending' || faellt)) {
    Input.update(dt);
    // Bosswucht: kurze Zeitlupe, wenn ein Boss erscheint oder fällt (G.slowMo in echten Sekunden)
    if (G.slowMo > 0) G.slowMo -= dt;
    const scale = faellt ? 0.3 : App.state === 'ending' ? (G.gefallen ? 0.3 : G.endT > 2.4 ? 0.45 : 0.85) : G.timeScale * (G.slowMo > 0 ? 0.35 : 1);
    Wucht.tempo = 0.35 + 0.65 * Math.min(1, scale); // in der Zeitlupe wackelt auch das Bild langsamer
    vdt = Wucht.zeit(dt) * scale; // schwerer Treffer: ein paar Hundertstel Stillstand (Hit Stop)
    App.acc += vdt;
    const maxSteps = Math.ceil(6 * Math.max(1, scale));
    let n = 0;
    while (App.acc >= SIM_DT && n < maxSteps && G && (G.state === 'playing' || G.state === 'ending' || G.state === 'gefallen')) {
      savePrev();
      step(SIM_DT);
      App.acc -= SIM_DT; n++;
      if (G.state === 'choice') { App.acc = 0; break; }
    }
    if (n >= maxSteps) App.acc = Math.min(App.acc, SIM_DT);
    alpha = App.alpha = clamp(App.acc / SIM_DT, 0, 1);
    if (G && G.state === 'playing' && G.pendingLevels > 0) openChoice('level', 0);
    if (G && G.state === 'playing') RunSave.tick(dt);
    if (G && App.state === 'ending') {
      G.endT -= dt;
      if (G.endT <= 0) { G.state = 'over'; App.state = 'over'; Music.stop(); UI.showGameOver(); }
    }
    if (G && faellt && App.state === 'gefallen' && (G.fallT -= dt) <= 0) UI.zeigeGefallen();
  } else if (G) { vdt = 0; alpha = App.alpha; } // Pause/Kartenwahl: Bild bleibt genau stehen, kein Sprung
  FX.dt = SIM_DT;
  Schwung.jeBild(G ? vdt : dt);
  if (G) {
    updateParticles(vdt);
    Effects.update(vdt);
    updatePopups(vdt);
    // Beim Zeichnen enthält G.time auch den noch nicht gerechneten Rest (App.acc). So laufen Wippen,
    // Blinken und Drehungen, die an G.time hängen, auch bei 90/120 Hz oder schwankender Bildrate
    // gleichmäßig weiter statt nur in 1/60-s-Sprüngen. Vorwärts statt rückwärts versetzt, damit „Zeit seit
    // Treffer“ (G.time − hitAt) nie negativ wird. Nur während die Zeit läuft; danach gilt wieder die
    // echte Spielzeit (die Spiellogik sieht den Wert nie).
    const simT = G.time, lerpT = G.state === 'playing' && App.state === 'playing';
    if (lerpT) G.time = simT + alpha * SIM_DT;
    try { renderGameObjects(alpha, vdt); } finally { if (G) G.time = simT; }
    updateCamera(dt, alpha);
    const p = G.player;
    updateSun(ilerp(p.px, p.x, alpha), ilerp(p.pz, p.z, alpha));
    updateGrass(ilerp(p.px, p.x, alpha), ilerp(p.pz, p.z, alpha));
  } else {
    updateMenuScene(dt);
    updateParticles(dt);
  }
  moveClouds(dt);
  W.sky.position.copy(W.camera.position);
  W.camera.aspect = View.w / Math.max(1, View.h);
  W.camera.updateProjectionMatrix();
  const scaleU = App.pr * View.h / (2 * Math.tan((W.camera.fov * Math.PI) / 360));
  FX.glow.uniforms.scale.value = scaleU; FX.soft.uniforms.scale.value = scaleU;
  Fund.jeBild(vdt); Spuren.jeBild(vdt); Film.jeBild(vdt, dt);
  FX.glow.end(); FX.soft.end();
  const tr = performance.now();
  renderFrame();
  const tr2 = performance.now();
  Overlay.draw();
  if (G) UI.updateHud(dt);
  // Rechenzeit ohne Zeichnen: Daran sieht trackFps, ob eine kleinere Auflösung überhaupt helfen kann
  App.cpuAcc += performance.now() - t0 - (tr2 - tr);
  Strom.jeBild(G && App.state === 'playing' ? Strom.MS : Strom.MENU_MS); // im Hintergrund nachladen (strom.js)
}

// Passt die Auflösung an, wenn das Handy nicht hinterherkommt.
// Gemessen wird nur beim Spielen in Sekundenfenstern. Geändert wird höchstens alle 6 s und in
// großen Schritten (jede Änderung ruckelt kurz). Stabile ~30 Bilder/s senken die Auflösung nicht:
// Dann ist die Bildrate gedeckelt (Stromsparmodus, 30-Hz-Anzeige) und das Handy hat noch Luft.
// Gesenkt wird nur, wenn es etwas bringen kann: Füllt die Rechenzeit (ohne Zeichnen) schon fast das
// ganze Bild, bremst der Prozessor und nicht die Grafik. Nach dem Senken wird nachgemessen; wird es
// nicht spürbar schneller, kommt die alte Auflösung zurück (lieber scharf als unnötig matschig).
const RES = { step: 0.16, min: -0.48, wait: 6, lowWin: 3, highWin: 6, cpuLimit: 0.7, gain: 1.1, block: 120 };
function trackFps(dt) {
  if (App.state !== 'playing' || !G || G.timeScale !== 1) { App.frameAcc = 0; App.frames = 0; App.steady = 0; App.cpuAcc = 0; return; }
  App.frameAcc += dt; App.frames++;
  if (Math.abs(dt - 1 / 30) < 0.005) App.steady++;
  App.resT += dt;
  if (App.upBlock > 0) App.upBlock -= dt;
  if (App.downBlock > 0) App.downBlock -= dt;
  if (App.frameAcc < 1) return;
  App.fps = App.frames / App.frameAcc;
  App.cpuMs = App.cpuAcc / App.frames;
  const capped30 = App.fps > 26 && App.fps < 35 && App.steady >= App.frames * 0.8;
  const cpuBound = App.cpuMs > RES.cpuLimit * (1000 / App.fps);
  App.frameAcc = 0; App.frames = 0; App.steady = 0; App.cpuAcc = 0;
  if (App.fps < 42 && !capped30 && !cpuBound) { App.lowN++; App.highN = 0; }
  else if (App.fps > 56) { App.highN++; App.lowN = 0; if (App.highN >= RES.highWin) App.zuLahm = 0; }
  else { App.lowN = 0; App.highN = 0; }
  // Nachmessen nach dem Senken (das erste Fenster mit dem Umschalt-Ruckler zählt nicht)
  const pb = App.probe;
  if (pb) {
    if (App.resT > 1.5) { pb.sum += App.fps; pb.n++; }
    if (pb.n < 2) return;
    App.probe = null;
    const after = pb.sum / pb.n;
    if (after < pb.before * RES.gain && after < 55) {
      App.autoQ = pb.q; App.downBlock = RES.block; App.lowN = 0; App.resT = 0;
      applyResolution();
    }
    return;
  }
  if (App.resT < RES.wait) return;
  // Zuerst am Licht sparen (Spiegelbild kleiner und seltener, dann AO aus), erst danach an der Schärfe. Zurück geht
  // es umgekehrt; war es kurz nach dem Hochschalten wieder zu langsam, bleibt es eine Weile dabei.
  if (App.lowN >= RES.lowWin && Licht.weniger()) {
    if (App.lastUp && App.resT < 20) App.upBlock = 90;
    App.lowN = 0; App.resT = 0; App.lastUp = false;
  } else if (App.lowN >= RES.lowWin && App.autoQ > RES.min && !(App.downBlock > 0)) {
    const q = Math.max(RES.min, Math.round((App.autoQ - RES.step) * 100) / 100);
    App.lowN = 0;
    if (targetPixelRatio(q) >= targetPixelRatio(App.autoQ)) return ausgereizt(); // schon an der Untergrenze
    // kurz nach dem Hochschalten wieder zu langsam: eine Weile nicht mehr hochschalten
    if (App.lastUp && App.resT < 20) App.upBlock = 90;
    App.probe = { q: App.autoQ, before: App.fps, sum: 0, n: 0 };
    App.autoQ = q;
    App.resT = 0; App.lastUp = false;
    applyResolution();
  } else if (App.lowN >= RES.lowWin) ausgereizt();
  else if (App.highN >= RES.highWin && App.autoQ < 0 && !(App.upBlock > 0)) {
    App.autoQ = Math.min(0, Math.round((App.autoQ + RES.step) * 100) / 100);
    App.resT = 0; App.highN = 0; App.lastUp = true;
    applyResolution();
  } else if (App.highN >= RES.highWin && !(App.upBlock > 0) && Licht.mehr()) {
    App.resT = 0; App.highN = 0; App.lastUp = true;
  }
}
// Nichts mehr zu sparen und trotzdem zu langsam: nach gut 25 s die nächsttiefere Grafikstufe für den nächsten Start merken
function ausgereizt() {
  App.lowN = 0; App.resT = 0;
  if (++App.zuLahm >= 4) AutoQuality.tiefer(App.fps);
}
// Pixeldichte der 3D-Zeichenfläche für eine Stufe der automatischen Anpassung
function targetPixelRatio(autoQ) {
  const q = QUALITY[Settings.quality] || QUALITY.mid;
  const base = Math.min(window.devicePixelRatio || 1, Schaerfe.an ? q.klein : q.pixelRatio);
  let pr = Math.max(Math.min(base, q.minPR || 0.5), base * (1 + autoQ));
  // Retro-Pixel-Look (wahlweise): höchstens ~320 Bildzeilen, kantig hochskaliert (spart nebenbei Leistung)
  if (Settings.pixel === true) pr = Math.min(pr, Math.max(0.25, 320 / Math.max(1, View.h)));
  return Math.round(pr * 1000) / 1000;
}
// Wird bei jeder Größenänderung aufgerufen (auch von der Android-Hülle, wenn sich nur die
// Kamera-Aussparung meldet). Die Zeichenfläche wird nur neu angelegt, wenn sich wirklich etwas
// ändert – jedes Neuanlegen leert sie und kostet einen kleinen Ruckler.
function applyResolution() {
  View.update();
  const pr = targetPixelRatio(App.autoQ);
  W.renderer.domElement.classList.toggle('retro', Settings.pixel === true);
  document.body.classList.toggle('q-low', Settings.quality === 'low');
  // Mit Hochrechnung behält die Zeichenfläche ihre feine Auflösung, nur das Zwischenbild ändert sich
  const aus = Schaerfe.an && Settings.pixel !== true ? Schaerfe.ziel : pr;
  const key = `${View.w}x${View.h}@${pr}/${aus}`;
  if (key !== App.resKey) {
    App.resKey = key; App.pr = pr;
    W.renderer.setDrawingBufferSize(View.w, View.h, aus);
    Schaerfe.groesse(View.w, View.h, pr, aus > pr * 1.01);
    Post.resize(View.w, View.h, pr);
    Licht.groesse(View.w, View.h, pr);
    App.redraw = true; // Zeichenfläche ist jetzt leer: im nächsten Bild sofort neu zeichnen
  }
  Overlay.resize();
  if (typeof UI !== 'undefined' && UI.measureSafe) UI.measureSafe();
}

let wakeLock = null;
function requestWakeLock() {
  try {
    if (navigator.wakeLock && !wakeLock) navigator.wakeLock.request('screen').then((l) => { wakeLock = l; l.addEventListener('release', () => { wakeLock = null; }); }).catch(() => {});
  } catch (_) { /* nicht verfügbar */ }
}

// ---------- Übersichtsebene: Joystick, Zahlen, Minikarte ----------
const Overlay = {
  canvas: null, ctx: null, dpr: 1, v: new THREE.Vector3(), fontSize: 0, pt: [0, 0], grads: {},
  init(canvas) { this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.resize(); },
  resize() {
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(View.w * this.dpr), h = Math.round(View.h * this.dpr);
    // Neu setzen leert und verwirft die Zeichenfläche – nur bei echter Größenänderung
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; this.grads = {}; }
  },
  // Bildschirmpunkt eines Weltpunkts; das Ergebnis-Feld wird wiederverwendet (sofort auslesen!)
  project(x, y, z) {
    const v = this.v.set(x, y, z).project(W.camera);
    if (v.z > 1) return null;
    const pt = this.pt;
    pt[0] = (v.x * 0.5 + 0.5) * View.w; pt[1] = (-v.y * 0.5 + 0.5) * View.h;
    return pt;
  },
  // Farbverläufe einmal anlegen und wiederverwenden (sonst jedes Bild neue Objekte)
  grad(key, make) { return this.grads[key] || (this.grads[key] = make(this.ctx)); },
  label(ctx, txt, x, y, size, fill) {
    // Schrift nur bei geänderter Größe setzen: das Zerlegen des Schrift-Texts ist teuer
    if (size !== this.fontSize) { this.fontSize = size; ctx.font = `800 ${Math.round(size * 1.14)}px 'Barlow Condensed', system-ui, sans-serif`; }
    ctx.lineWidth = Math.max(3, size * 0.28); ctx.strokeStyle = 'rgba(20,14,40,0.9)';
    ctx.strokeText(txt, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(txt, x, y);
  },
  draw() {
    const ctx = this.ctx, W2 = View.w, H2 = View.h;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, W2, H2);
    if (!G) return;
    this.fontSize = 0; // nach einer Größenänderung ist die Schrift zurückgesetzt
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    const p = G.player;
    for (const c of G.chests) {
      if (c.opened || (c.x - p.x) ** 2 + (c.z - p.z) ** 2 > 26 * 26) continue;
      const s = this.project(c.x, groundHeight(c.x, c.z) + 2.0, c.z);
      if (!s) continue;
      const price = c.free ? 0 : chestPrice();
      this.label(ctx, c.free ? 'Gratis' : `${price} Gold`, s[0], s[1], 14, c.free ? '#e2c8ff' : G.gold >= price ? '#ffd23f' : '#ff9a9a');
    }
    for (const sh of G.shrines) {
      if (sh.used || sh.charge <= 0) continue;
      const s = this.project(sh.x, groundHeight(sh.x, sh.z) + 4.4, sh.z);
      if (!s) continue;
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(20,14,40,0.7)';
      ctx.beginPath(); ctx.arc(s[0], s[1], 17, 0, TAU); ctx.stroke();
      ctx.lineWidth = 5; ctx.strokeStyle = '#c58bff';
      ctx.beginPath(); ctx.arc(s[0], s[1], 17, -Math.PI / 2, -Math.PI / 2 + TAU * sh.charge); ctx.stroke();
    }
    // Schadenszahlen: springen kurz auf und schweben weg. Hinten im Bild kleiner, viele Treffer in einer Zahl etwas größer
    const cam = W.camera.position, nah = (G.camDist || 11) * 1.35;
    for (const n of Popups.list) {
      const s = this.project(n.x, n.y, n.z);
      if (!s) continue;
      const k = n.life / n.max, age = 1 - k;
      const pop = age < 0.12 ? 0.6 + (age / 0.12) * 0.75 : age < 0.22 ? 1.35 - ((age - 0.12) / 0.1) * 0.35 : 1;
      const gr = (n.mal > 9 ? 1.25 : n.mal > 3 ? 1.12 : 1) * clamp(nah / Math.hypot(n.x - cam.x, n.z - cam.z), 0.62, 1);
      if (!n.text) n.text = fmtNum(n.wert) + (n.crit ? '!' : '');
      // auf gerade Pixel: wenige verschiedene Schriftgrößen statt jedes Bild neue
      const size = Math.round((n.crit ? 10.5 : 7.5) * pop * gr * Klar.w.schrift) * 2;
      ctx.globalAlpha = Math.min(1, k * 3);
      this.label(ctx, n.text, s[0], s[1], size, n.color);
    }
    ctx.globalAlpha = 1;
    for (const t of p.treffer) this.trefferBogen(ctx, t);
    // Wegweiser: Pfeile am Rand zu Truhen und Schreinen außerhalb des Bildes
    if (Settings.pointers !== false && App.state !== 'ending') this.drawPointers(ctx);
    // Portal: Pfeil, solange es nicht zu sehen ist; Ring, während es den Helden hineinzieht
    const tor = G.portal;
    if (tor && tor.da && App.state !== 'ending') {
      const ty = groundHeight(tor.x, tor.z) + 2.4;
      this.edgeArrow(ctx, tor.x, ty, tor.z, '#ff5a2a', 'Portal', 1.05 + Math.sin(performance.now() / 160) * 0.12);
      const s = tor.zu > 0 && this.project(tor.x, ty, tor.z);
      if (s) {
        ctx.lineWidth = 9; ctx.strokeStyle = 'rgba(20,6,8,0.75)'; ctx.beginPath(); ctx.arc(s[0], s[1], 34, 0, TAU); ctx.stroke();
        ctx.lineWidth = 6; ctx.strokeStyle = '#ff6a2a'; ctx.beginPath(); ctx.arc(s[0], s[1], 34, -Math.PI / 2, -Math.PI / 2 + TAU * tor.zu); ctx.stroke();
      }
    }
    // Boss außerhalb des Bildes: großer roter Pfeil am Rand
    const b = G.bossBar;
    Ansturm.zeichnen(ctx);
    if (b && b.alive) this.edgeArrow(ctx, b.x, b.y + b.h * 0.5, b.z, '#ff4d5a', `${Math.round(Math.hypot(b.x - p.x, b.z - p.z))} m`, 1 + Math.sin(performance.now() / 120) * 0.12);
    // Joystick
    if (App.state === 'playing' || App.state === 'paused' || App.state === 'choice') {
      const j = Input.joy;
      const coarse = Input.touchUsed || UI.coarse;
      if (j.active) {
        const dx = j.x - j.ox, dy = j.y - j.oy, d = Math.hypot(dx, dy), k = d > 56 ? 56 / d : 1;
        this.drawStick(ctx, j.ox, j.oy, j.ox + dx * k, j.oy + dy * k, 1);
      } else if (coarse) {
        const x = Settings.lefty ? W2 - 112 - UI.safeRight() : 112 + UI.safeLeft(), y = H2 - 108;
        this.drawStick(ctx, x, y, x, y, 0.4);
      }
    }
    this.drawMinimap(ctx, W2);
  },
  // Woher kam der Treffer? Roter Bogen um den Helden auf dieser Seite, blendet in 0,8 s aus (Einträge: heldGetroffen)
  trefferBogen(ctx, t) {
    const k = (t.bis - performance.now()) / 800;
    if (k <= 0 || k > 1) return;
    const p = G.player, m = p.model.position, s = this.project(m.x, m.y + 0.8, m.z);
    if (!s) return;
    const c = Math.cos(G.camYaw), sn = Math.sin(G.camYaw);
    const ang = Math.atan2(t.x * c - t.z * sn, -t.x * sn - t.z * c); // wie edgeArrow
    // springt nach außen und bleibt dort stehen
    const r = clamp(Math.min(View.w, View.h) * 0.2, 64, 120) * (1 - 0.22 * Math.pow(k, 8)), f = r / 100;
    ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(ang);
    ctx.globalAlpha = Math.min(1, k * 1.8);
    ctx.drawImage(this.bogen || this.bogenMalen(), -80 * f, -124 * f, 160 * f, 64 * f);
    ctx.restore();
  },
  // Sichel mit weichem Rand, einmal vorgezeichnet: Radius 100, Mitte bei (80, 124), doppelt aufgelöst
  bogenMalen() {
    const c = this.bogen = document.createElement('canvas'); c.width = 320; c.height = 128;
    const x = c.getContext('2d'); x.scale(2, 2);
    const g = x.createLinearGradient(12, 0, 148, 0);
    g.addColorStop(0, 'rgba(255,60,70,0)'); g.addColorStop(0.3, 'rgba(255,60,70,0.95)'); g.addColorStop(0.5, '#ff7a5c'); g.addColorStop(0.7, 'rgba(255,60,70,0.95)'); g.addColorStop(1, 'rgba(255,60,70,0)');
    x.beginPath(); x.arc(80, 124, 104, -Math.PI / 2 - 0.68, -Math.PI / 2 + 0.68); x.arc(80, 138, 108, -Math.PI / 2 + 0.6, -Math.PI / 2 - 0.6, true); x.closePath();
    x.shadowColor = 'rgba(60,0,16,0.85)'; x.shadowBlur = 8; x.fillStyle = g; x.fill();
    return c;
  },
  // Joystick: Verläufe liegen um den Ursprung und werden mit translate an ihren Platz geschoben
  drawStick(ctx, ox, oy, kx, ky, alpha) {
    const a = alpha === 1 ? 'a' : 'b';
    ctx.save(); ctx.translate(ox, oy);
    ctx.fillStyle = this.grad('base' + a, (c) => {
      const g = c.createRadialGradient(0, 0, 10, 0, 0, 60);
      g.addColorStop(0, `rgba(15,12,20,${0.05 * alpha})`); g.addColorStop(1, `rgba(15,12,20,${0.35 * alpha})`);
      return g;
    });
    ctx.beginPath(); ctx.arc(0, 0, 58, 0, TAU); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = alpha === 1 ? 'rgba(255,246,224,0.5)' : 'rgba(255,246,224,0.2)';
    ctx.stroke();
    ctx.translate(kx - ox, ky - oy);
    ctx.fillStyle = this.grad('knob' + a, (c) => {
      const g = c.createRadialGradient(-8, -8, 4, 0, 0, 28);
      g.addColorStop(0, `rgba(255,236,150,${0.95 * alpha})`); g.addColorStop(1, `rgba(230,160,20,${0.9 * alpha})`);
      return g;
    });
    ctx.beginPath(); ctx.arc(0, 0, 27, 0, TAU); ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = alpha === 1 ? 'rgba(15,12,20,0.8)' : 'rgba(15,12,20,0.32)'; ctx.stroke();
    ctx.restore();
  },
  // Pfeil am Bildschirmrand zu einem Punkt außerhalb des Bildes; false, wenn er im Bild liegt
  edgeArrow(ctx, x, y, z, color, label, size) {
    const W2 = View.w, H2 = View.h, p = G.player;
    const s = this.project(x, y, z);
    if (s && s[0] > 0 && s[0] < W2 && s[1] > 0 && s[1] < H2) return false;
    const dx = x - p.x, dz = z - p.z, c = Math.cos(G.camYaw), sn = Math.sin(G.camYaw);
    const ang = Math.atan2(dx * c - dz * sn, -dx * sn - dz * c); // 0 = oben, positiv = rechts
    // Rechteck am Rand: oben bleibt die Anzeige frei. Unten in der Mitte ist Platz (Pfeile nach hinten
    // landen dort unter dem Helden), die unteren Ecken mit Joystick und Knöpfen bleiben frei.
    const sl = UI.safeLeft(), sr = UI.safeRight();
    const l = 36 + sl, r = W2 - 36 - sr, t = 96, bt = Math.max(t + 40, H2 - 26);
    const cx = (l + r) / 2, cy = (t + bt) / 2, ux = Math.sin(ang), uy = -Math.cos(ang);
    const k = Math.min(Math.abs(ux) > 1e-4 ? (r - cx) / Math.abs(ux) : 1e9, Math.abs(uy) > 1e-4 ? (bt - cy) / Math.abs(uy) : 1e9);
    let ax = cx + ux * k, ay = cy + uy * k;
    const low = Math.max(t + 20, H2 - 130);
    if (ay > low && (ax < 230 + sl || ax > W2 - 240 - sr)) ay = low;
    // nicht unter die Minikarte und die Serienanzeige rechts oben, nicht unter die Waffen links oben
    if (ay < 230) ax = Math.min(ax, W2 - 150 - sr);
    if (ax < 300 + sl) ay = Math.max(ay, Math.min(136, low));
    ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang); ctx.scale(size, size);
    ctx.fillStyle = color; ctx.strokeStyle = 'rgba(20,14,40,0.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, -18); ctx.lineTo(14, 11); ctx.lineTo(-14, 11); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
    if (label) this.label(ctx, label, ax - ux * 30 * size, ay - uy * 26 * size, 13, color);
    return true;
  },
  drawPointers(ctx) {
    const p = G.player, price = chestPrice(), free = [];
    let gold = null, gd = Infinity, shrine = null, sd = Infinity;
    for (const c of G.chests) {
      if (c.opened) continue;
      const d = (c.x - p.x) ** 2 + (c.z - p.z) ** 2;
      if (c.free) free.push([d, c]);
      else if (G.gold >= price && d < gd) { gd = d; gold = c; }
    }
    for (const s of G.shrines) {
      const d = (s.x - p.x) ** 2 + (s.z - p.z) ** 2;
      if (!s.used && d < sd) { sd = d; shrine = s; }
    }
    const arrow = (o, d, col) => this.edgeArrow(ctx, o.x, groundHeight(o.x, o.z) + 1, o.z, col, `${Math.round(Math.sqrt(d))} m`, 0.62);
    if (shrine) arrow(shrine, sd, '#c58bff');
    if (gold) arrow(gold, gd, '#ffd23f');
    free.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(3, free.length); i++) arrow(free[i][1], free[i][0], '#d9b8ff');
    // Schatzräuber: größer und mit der Zeit, die noch bleibt
    const L = G.loot;
    if (L && L.alive) this.edgeArrow(ctx, L.x, L.y + 1, L.z, '#ffa826', `${Math.max(0, Math.ceil(L.healT))} s`, 0.9 + Math.sin(performance.now() / 110) * 0.1);
  },
  drawMinimap(ctx, W2) {
    const p = G.player, R = W2 < 700 ? 46 : 56;
    const cx = W2 - R - 14 - UI.safeRight(), cy = 66 + R;
    const scale = R / 62;
    const yaw = G.camYaw;
    const c = Math.cos(yaw), sn = Math.sin(yaw), mp = this.pt;
    const toMap = (x, z) => {
      const dx = x - p.x, dz = z - p.z;
      mp[0] = (dx * c - dz * sn) * scale; mp[1] = (dx * sn + dz * c) * scale;
      return mp;
    };
    ctx.save();
    ctx.beginPath(); ctx.arc(cx, cy, R + 2, 0, TAU);
    // Schrift und Zahlen darunter wegradieren, sonst scheinen sie durch die Karte
    ctx.globalCompositeOperation = 'destination-out'; ctx.fillStyle = '#000'; ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU);
    ctx.fillStyle = this.grad(`map${cx},${cy},${R}`, (c) => {
      const bg = c.createRadialGradient(cx, cy, 4, cx, cy, R);
      bg.addColorStop(0, 'rgba(70,110,70,0.75)'); bg.addColorStop(1, 'rgba(15,12,20,0.8)');
      return bg;
    });
    ctx.fill();
    ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(15,12,20,0.95)'; ctx.stroke();
    ctx.clip();
    const H = CONFIG.MAP_HALF;
    ctx.strokeStyle = 'rgba(255,140,100,0.7)'; ctx.lineWidth = 2;
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const m = toMap(i === 1 || i === 2 ? H : -H, i >= 2 ? H : -H);
      if (i) ctx.lineTo(cx + m[0], cy + m[1]); else ctx.moveTo(cx + m[0], cy + m[1]);
    }
    ctx.closePath(); ctx.stroke();
    const dot = (x, z, r, col, edge) => {
      const m = toMap(x, z);
      let mx = m[0], my = m[1];
      const d = Math.hypot(mx, my);
      if (d > R - r - 2) { if (!edge) return; mx *= (R - r - 2) / d; my *= (R - r - 2) / d; }
      ctx.fillStyle = col; ctx.beginPath(); ctx.arc(cx + mx, cy + my, r, 0, TAU); ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = 'rgba(20,14,40,0.8)'; ctx.stroke();
    };
    for (const e of G.enemies) if (e.alive && e.elite) dot(e.x, e.z, 2.5, '#ffb347', false);
    for (const s of G.shrines) if (!s.used) dot(s.x, s.z, 3.5, '#c58bff', true);
    const price = chestPrice();
    for (const c of G.chests) if (!c.opened) dot(c.x, c.z, 3.5, c.free ? '#d9b8ff' : G.gold >= price ? '#ffd23f' : '#a08a4a', true);
    if (G.loot) dot(G.loot.x, G.loot.z, 4.5 + Math.sin(performance.now() / 110), '#ffa826', true);
    if (G.portal && G.portal.da) dot(G.portal.x, G.portal.z, 5.5 + Math.sin(performance.now() / 160), '#ff6a2a', true);
    for (const b of G.bosses) if (b.alive) dot(b.x, b.z, 5, '#ff4d5a', true);
    ctx.restore();
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI - (p.facing - yaw));
    ctx.fillStyle = '#ffffff'; ctx.strokeStyle = 'rgba(20,14,40,0.9)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(6, 6); ctx.lineTo(-6, 6); ctx.closePath(); ctx.stroke(); ctx.fill();
    ctx.restore();
  },
};

// ---------- Testhilfe: einfacher Bot für automatische Probeläufe ----------
function botMove() {
  const p = G.player;
  let vx = 0, vz = 0;
  for (const e of G.enemies) {
    if (!e.alive) continue;
    const dx = p.x - e.x, dz = p.z - e.z, d2 = dx * dx + dz * dz;
    if (d2 < App.botRange) { const w = 2 / Math.max(d2, 0.3); vx += dx * w; vz += dz * w; }
    // wie ein Mensch: vor brennenden Lunten weglaufen, Anstürmen seitlich ausweichen
    if (e.fuseT > 0 && d2 < 16) { const w = 10 / Math.max(d2, 0.3); vx += dx * w; vz += dz * w; }
    if (e.mode >= 1 && d2 < 250) {
      const fx = Math.sin(e.rot), fz = Math.cos(e.rot), side = Math.sign(dx * fz - dz * fx) || 1;
      vx += fz * side * 1.6; vz -= fx * side * 1.6;
    }
  }
  // Ziel: Boss auf Abstand halten, sonst Truhen und Schreine ansteuern
  let tx = null, tz = null, keep = 0;
  const boss = G.bosses.find((b) => b.alive);
  if (boss) { tx = boss.x; tz = boss.z; keep = boss.r + 5; } else {
    let best = 1e9;
    const price = chestPrice();
    for (const c of G.chests) if (!c.opened && (c.free || G.gold >= price)) { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < best) { best = d; tx = c.x; tz = c.z; } }
    for (const s of G.shrines) if (!s.used) { const d = Math.hypot(s.x - p.x, s.z - p.z) + 10; if (d < best) { best = d; tx = s.x; tz = s.z; } }
  }
  if (tx !== null) {
    const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz) || 1;
    const k = keep ? clamp((d - keep) / 3, -1.5, 1) : 1;
    vx += (dx / d) * k * 0.8 + (dz / d) * 0.5 * (keep ? 1 : 0); vz += (dz / d) * k * 0.8 - (dx / d) * 0.5 * (keep ? 1 : 0);
  }
  const l = Math.hypot(vx, vz);
  if (l < 0.05) { vx = Math.sin(G.time * 0.3); vz = Math.cos(G.time * 0.3); }
  if (Math.random() < 0.01) Input.jumpPressed = true;
  if (Math.random() < 0.004) Input.dashPressed = true;
  // Giftpfützen meiden, Verfolgern mit dem Sprint ausweichen
  for (const pl of EnemyShots.pools) {
    const dx = p.x - pl.x, dz = p.z - pl.z, d = Math.hypot(dx, dz) || 0.1;
    if (d < pl.r + 1.5) { vx += (dx / d) * 3; vz += (dz / d) * 3; }
  }
  for (const s of EnemyShots.list) if (s.homing > 0 && (s.x - p.x) ** 2 + (s.z - p.z) ** 2 < 6) Input.dashPressed = true;
  // Feuer meiden, über niedrige Kugeln und Stacheln springen
  for (const f of EnemyShots.fires) {
    const dx = p.x - f.x, dz = p.z - f.z, d = Math.hypot(dx, dz) || 0.1;
    if (d < f.r + 0.8) { vx += (dx / d) * 1.5; vz += (dz / d) * 1.5; }
  }
  for (const s of EnemyShots.list) {
    if (!s.low || !p.grounded) continue;
    const dx = p.x - s.x, dz = p.z - s.z;
    if (dx * dx + dz * dz < 2.2 * 2.2 && dx * s.vx + dz * s.vz > 0) { Input.jumpPressed = true; break; }
  }
  // Schockwellen überspringen, wie es ein Mensch tun würde
  for (const w of EnemyShots.waves) { const d = Math.hypot(p.x - w.x, p.z - w.z); if (d - w.R > 0 && d - w.R < 1.6 && p.grounded) Input.jumpPressed = true; }
  const fx = -Math.sin(G.camYaw), fz = -Math.cos(G.camYaw), rx = -fz, rz = fx;
  return [vx * rx + vz * rz, vx * fx + vz * fz];
}

// ---------- Start ----------
function boot() {
  View.update();
  const canvas = document.getElementById('gl');
  initWorld(canvas);
  Grid.init();
  Enemies.init();
  initPickups();
  initParticles();
  Effects.init();
  Spuren.init(); Film.init();
  initWeaponVisuals();
  Overlay.init(document.getElementById('overlay'));
  Input.init(document.getElementById('touch'));
  applyResolution();
  window.addEventListener('resize', applyResolution);
  window.addEventListener('orientationchange', () => setTimeout(applyResolution, 200));
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { pauseGame(); if (Sound.ctx && Sound.ctx.state === 'running') Sound.ctx.suspend(); return; }
    if (Sound.ctx) Sound.ctx.resume();
    if (G) requestWakeLock(); // der Browser gibt die Sperre beim Verstecken frei
  });
  // Android darf dem Spiel im Hintergrund den Grafikspeicher wegnehmen. Dann ruht die Runde; three.js baut nach der
  // Rückgabe alles neu auf. Bleibt sie aus, hilft nur ein Neustart (die Runde ist gesichert und geht danach weiter).
  let warten = 0;
  const pruefen = () => {
    clearTimeout(warten);
    if (App.ohneBild) warten = setTimeout(() => { if (document.hidden) pruefen(); else UI.restart('grafik'); }, 4000);
  };
  canvas.addEventListener('webglcontextlost', () => { App.ohneBild = true; pauseGame(); pruefen(); });
  canvas.addEventListener('webglcontextrestored', () => { App.ohneBild = false; App.redraw = true; clearTimeout(warten); });
  UI.init();
  showPreview();
  App.state = 'title';
  UI.showScreen('title');
  // Shader hinter dem Ladebildschirm übersetzen, erst dann die Schleife starten (siehe Warmup)
  return Warmup.run().then(startLoop, startLoop);
}
function startLoop() {
  if (App.running) return;
  App.running = true;
  App.lastT = performance.now();
  requestAnimationFrame(loop);
  // Sicherheitsnetz: Normalerweise startet index.html die Auftritte beim Ausblenden des Ladebildschirms
  setTimeout(() => UI.enter(), 4000);
}

// ---------- Shader vorab übersetzen ----------
// Jedes neue Material braucht beim ersten Zeichnen ein Shader-Programm. Das Übersetzen kostet auf dem
// Handy oft 20–200 ms pro Programm – das Spiel bliebe kurz stehen (erstes Bild, erster Boss, erste
// Truhe …). Deshalb wird hinter dem Ladebildschirm alles übersetzt, was vorkommen kann: die ganze Szene
// (auch unsichtbare Vorräte) und Modelle, die erst im Spiel entstehen. Mit KHR_parallel_shader_compile
// läuft das im Hintergrund, und der Ladebildschirm bleibt flüssig.
// Weitere Modelle: Warmup.add(() => object3D) vor boot() aufrufen. Ein Erbauer, der scheitert, wird
// stillschweigend übersprungen. Die Hilfsobjekte werden danach entfernt, nicht entsorgt: So bleiben die
// fertigen Programme im Zwischenspeicher von three.js und werden später nur wiederverwendet.
const Warmup = {
  makers: [], ms: 0,
  add(fn) { this.makers.push(fn); },
  build() {
    const g = new THREE.Group();
    g.visible = false; // compile() erfasst auch Unsichtbares, gezeichnet wird es nie
    for (const fn of this.makers) {
      try { const o = fn(); if (o && o.isObject3D) g.add(o); } catch (e) { console.warn('Warmup:', e); } // Erbauer passt nicht (mehr): überspringen
    }
    return g;
  },
  run(maxMs = 6000) {
    const R = W.renderer, t0 = performance.now();
    if (!R.compile) return Promise.resolve();
    const g = this.build();
    W.scene.add(g);
    if (Licht.an) Licht.erfassen(); // Schatten auf Figuren, Lichter im Spiegelbild: gehört mit zum Programm
    let mats = null;
    try {
      // Stufe Hoch zeichnet die Szene erst in einen Zwischenpuffer (Bloom): für genau dieses Ziel übersetzen
      R.setRenderTarget(GFX.bloom && Post.ready ? Post.rtScene : Schaerfe.rt);
      mats = R.compile(W.scene, W.camera);
      Licht.vorwaermen(mats);
    } catch (e) { mats = null; console.warn('Warmup:', e); } finally { R.setRenderTarget(null); } // nie still: three.js käme danach aus dem Tritt
    W.scene.remove(g);
    return this.warten(mats, maxMs).then(() => { this.ms = Math.round(performance.now() - t0); });
  },
  // Mit KHR_parallel_shader_compile übersetzt der Treiber im Hintergrund: warten, bis alle fertig sind
  // (höchstens maxMs). Ohne die Erweiterung wird nicht gewartet – die ersten Bilder hinter dem
  // Ladebildschirm warten dann den Rest ab. (has() statt get(): get() warnt in der Konsole.)
  warten(mats, maxMs = 6000) {
    const R = W.renderer, t0 = performance.now();
    if (!mats || !R.properties || !R.extensions || !R.extensions.has('KHR_parallel_shader_compile')) return Promise.resolve();
    return new Promise((resolve) => {
      const poll = () => {
        try {
          for (const m of mats) {
            const prog = R.properties.get(m).currentProgram;
            if (!prog || prog.isReady()) mats.delete(m);
          }
        } catch (_) { mats.clear(); }
        if (mats.size === 0 || performance.now() - t0 > maxMs) resolve(); else setTimeout(poll, 16);
      };
      poll();
    });
  },
};
// Modelle, die erst während einer Runde gebaut werden
Warmup.add(() => { Fund.bauen(); return null; }); // Truhen und Schreine
Warmup.add(() => heroMarker());
Warmup.add(() => { // Silhouette und Nachbilder des Helden (siehe heroGhost, Nachbild)
  const h = buildHero(CHARACTERS[0].id), k = h.userData.kay;
  if (k) { heroGhost(k).visible = true; const n = new THREE.SkinnedMesh(k.mesh.geometry, Nachbild.material(0)); n.bind(k.mesh.skeleton, k.mesh.bindMatrix); h.add(n); }
  return h;
});
Warmup.add(() => Portal.bauen());
Warmup.add(() => bossProbe()); // Bosse laden erst in der Runde nach; ihre Shader stehen damit schon bereit
Warmup.add(() => { for (const k of ['ring', 'disc', 'warn', 'slash']) Effects.get(k).visible = false; return null; });
// (Die Helden mit Skelett stehen beim Übersetzen schon in der Menüszene, siehe boot().)
// einfache durchsichtige Fläche (z. B. Spielerschatten ohne Schattenwurf)
Warmup.add(() => new THREE.Mesh(GEO.box, new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.28, depthWrite: false })));

// Android-App: Zurück-Taste und Pausieren beim Verlassen.
// Während einer Runde gibt sie immer true zurück, sonst schließt Android die App und die Runde ist weg.
window.rummsBack = function () {
  // Zuerst ein offenes Fenster schließen (z. B. Einstellungen über der Pause)
  const top = UI.modalStack[UI.modalStack.length - 1];
  if (top && top !== 'choice' && top !== 'over' && top !== 'pause' && top !== 'gefallen') { UI.closeModal(top); return true; }
  if (App.state === 'playing') { pauseGame(); return true; }
  if (App.state === 'paused') { resumeGame(); return true; }
  if (App.state === 'choice' || App.state === 'ending' || App.state === 'gefallen') return true; // Karte muss gewählt werden
  if (App.state === 'over') { UI.closeModal('over'); quitToMenu(); return true; }
  return UI.back();
};
window.rummsPause = function () { pauseGame(); };

// Testschnittstelle (für automatische Probeläufe)
window.__rumms = {
  get G() { return G; }, App, Input,
  start: (id) => startRun(id),
  timeScale: (n) => { if (G) G.timeScale = n; },
  god: (on) => { if (G) G.god = on; },
  skipTo: (sec) => { if (G) { G.time = G.t0 + sec; G.reife = Ebene.reife(); G.nextHorde = G.time + 30; G.ansturm = null; Ansturm.neu(); while (G.miniIdx < Ebene.plan().length && Ebene.plan()[G.miniIdx].t < sec) G.miniIdx++; } },
  autoPick: (on) => { App.autoPick = on; if (on && G && G.choice) chooseCard(0); },
  bot: (on) => { Input.bot = on; },
};
