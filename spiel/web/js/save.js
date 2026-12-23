'use strict';
// Arschhero – Runde sichern und fortsetzen.
// Geht die App mitten in einer Runde zu (Anruf, leerer Akku, Android braucht Speicher), fragt das Titelbild
// beim nächsten Start „Weiterspielen?“. Gesichert wird beim Verlassen der App, bei jeder Pause und sonst alle
// 15 Sekunden. Gegner stehen nicht im Spielstand: Der Nachschub füllt das Feld in ein paar Sekunden neu.
const RUN_KEY = 'rumms.run.v1';
const RunSave = {
  EVERY: 15, t: 0,
  // Diese Felder von G werden unverändert übernommen
  FIELDS: ['time', 'level', 'xp', 'xpNeed', 'pendingLevels', 'rerolls', 'paidRerolls', 'gold', 'goldEarned', 'kills', 'totalDamage', 'damageTaken',
    'hurtBy', 'seen', 'killsBy', 'bossIds', 'revives', 'chestsOpened', 'bossesKilled', 'bestCombo', 'miniIdx', 'finalSpawned', 'nextHorde',
    'nextElite', 'nextLoot', 'nextFood', 'tomes', 'mods'],
  save() {
    if (!G || (G.state !== 'playing' && G.state !== 'choice') || G.god) return;
    const p = G.player, s = { v: 1, at: Date.now(), char: G.char.id, map: G.map, lvl: G.lvlId, daily: G.daily, g: {} };
    for (const k of this.FIELDS) if (G[k] !== undefined) s.g[k] = G[k];
    s.p = { x: p.x, z: p.z, hp: p.hp };
    s.weapons = G.weapons.map((w) => ({ id: w.id, level: w.level, mods: w.mods, dmg: w.dmg, kills: w.kills, evo: !!w.evo }));
    s.bosses = G.bosses.filter((b) => b.alive).map((b) => ({ id: b.id, hp: b.hp / b.maxHp }));
    s.chests = G.chests.filter((c) => !c.opened).map((c) => [c.x, c.z, c.free ? 1 : 0, c.minRarity]);
    s.shrines = G.shrines.map((c) => [c.x, c.z, c.used ? 1 : 0]);
    // offene Kartenwahl aus Truhe oder Schrein (beim Stufenaufstieg zählt pendingLevels)
    const o = G.choice && G.choice.source !== 'level' ? G.choice : G.owed;
    if (o) s.owed = { source: o.source, minRarity: o.minRarity };
    Store.set(RUN_KEY, s);
    this.t = 0;
  },
  clear() { try { localStorage.removeItem(RUN_KEY); } catch (_) { /* privat / blockiert */ } },
  // Gültiger Spielstand oder null
  load() {
    const s = Store.get(RUN_KEY, {});
    const ok = s.v === 1 && s.g && s.p && s.g.time > 20 && CHARACTERS.some((c) => c.id === s.char) && MAPS[s.map] && DIFFICULTY[s.lvl]
      && Array.isArray(s.weapons) && s.weapons.length > 0 && s.weapons.every((w) => WEAPONS[w.id]) && s.p.hp > 0;
    return ok ? s : null;
  },
  // Läuft jedes Bild, solange gespielt wird
  tick(dt) {
    if (G.owed && (G.owed.t -= dt) <= 0) { const o = G.owed; G.owed = null; openChoice(o.source, o.minRarity); return; }
    this.t += dt;
    if (this.t >= this.EVERY) this.save();
  },
  // Aus startRun: Held, Karte und leere Runde stehen schon, jetzt kommt der gesicherte Stand hinein
  restore(s) {
    const p = G.player;
    for (const k of this.FIELDS) if (s.g[k] !== undefined) G[k] = k === 'mods' ? Object.assign(G.mods, s.g.mods) : s.g[k];
    G.weapons.length = 0;
    for (const o of s.weapons) {
      const w = newWeapon(o.id, G.weapons.length);
      Object.assign(w.mods, o.mods);
      w.level = o.level; w.dmg = o.dmg || 0; w.kills = o.kills || 0;
      if (o.evo) masterWeapon(w);
      G.weapons.push(w);
    }
    recalcStats();
    for (const w of G.weapons) computeWeaponStats(w);
    p.x = p.px = s.p.x; p.z = p.pz = s.p.z;
    p.y = p.py = groundHeight(p.x, p.z);
    p.hp = Math.min(G.stats.maxHp, Math.max(s.p.hp, G.stats.maxHp * 0.25)); // mit etwas Luft zurück ins Getümmel
    p.iframes = Math.max(p.iframes, 2.5);
    for (const b of s.bosses || []) {
      if (!BOSSES[b.id]) continue;
      spawnBoss(b.id);
      const n = G.bosses[G.bosses.length - 1];
      n.hp = Math.max(1, n.maxHp * b.hp);
    }
    if (s.owed) G.owed = { source: s.owed.source, minRarity: s.owed.minRarity, t: 1.2 };
    this.t = 0;
  },
};
