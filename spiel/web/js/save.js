'use strict';
// Arschhero – Runde sichern und fortsetzen.
// Geht die App mitten in einer Runde zu (Anruf, leerer Akku, Android braucht Speicher), fragt das Titelbild
// beim nächsten Start „Weiterspielen?“. Gesichert wird beim Verlassen der App, bei jeder Pause und sonst alle
// 15 Sekunden. Gewöhnliche Gegner stehen nicht im Spielstand: Der Nachschub füllt das Feld in ein paar
// Sekunden neu. Kristalle, Essen, Magnete und Elite-Gegner (samt ihrer Truhe) bleiben, Münzen zählen als Gold.
const RUN_KEY = 'rumms.run.v1';
const RunSave = {
  EVERY: 15, t: 0,
  neustart: false, // „Jetzt neu starten“ in den Einstellungen: nach dem Laden gleich weiterfragen, auch bei ganz kurzen Runden
  // Diese Felder von G werden unverändert übernommen
  FIELDS: ['time', 'level', 'xp', 'xpNeed', 'pendingLevels', 'rerolls', 'paidRerolls', 'gold', 'goldEarned', 'kills', 'totalDamage', 'damageTaken',
    'hurtBy', 'seen', 'killsBy', 'bossIds', 'eliteKills', 'beute', 'funke', 'auferstanden', 'chestsOpened', 'bossesKilled', 'bestCombo', 'miniIdx', 'finalSpawned', 'ansturm', 'anstuerme', 'nextHorde',
    'nextElite', 'nextLoot', 'nextFood', 'tomes', 'mods', 'ebene', 't0', 'gewonnen', 'siegT', 'ruhe', 'portal', 'tief', 'diamanten'],
  save() {
    if (!G || (G.state !== 'playing' && G.state !== 'choice') || G.god) return;
    const p = G.player, s = { v: 1, rd: this.laengen(), at: Date.now(), char: G.char.id, map: G.map, lvl: G.lvlId, daily: G.daily, g: {} };
    for (const k of this.FIELDS) if (G[k] !== undefined) s.g[k] = G[k];
    s.p = { x: p.x, z: p.z, hp: p.hp };
    s.weapons = G.weapons.map((w) => ({ id: w.id, level: w.level, mods: w.mods, dmg: w.dmg, kills: w.kills, evo: !!w.evo }));
    s.bosses = G.bosses.filter((b) => b.alive).map((b) => ({ id: b.id, hp: b.hp / b.maxHp }));
    s.chests = G.chests.filter((c) => !c.opened).map((c) => [c.x, c.z, c.free ? 1 : 0, c.minRarity]);
    s.shrines = G.shrines.map((c) => [c.x, c.z, c.used ? 1 : 0]);
    // offene Kartenwahl aus Truhe oder Schrein (beim Stufenaufstieg zählt pendingLevels)
    const o = G.choice && G.choice.source !== 'level' ? G.choice : G.owed;
    if (o) s.owed = { source: o.source, minRarity: o.minRarity };
    // Kristalle flach als x, z, Wert
    const r = (v) => Math.round(v * 100) / 100;
    s.gems = [];
    for (const q of Pickups.gems) s.gems.push(r(q.x), r(q.z), r(q.v));
    s.coins = r(Pickups.coins.reduce((n, q) => n + q.v, 0));
    s.items = Pickups.items.map((q) => [q.kind, r(q.x), r(q.z), Math.ceil(q.life), q.was]);
    s.elites = G.enemies.filter((e) => e.alive && e.elite).map((e) => [e.type, r(e.x), r(e.z), r(e.hp / e.maxHp)]);
    if (this.neustart) s.neustart = this.neustart;
    Store.set(RUN_KEY, s);
    this.t = 0;
  },
  clear() { Store.weg(RUN_KEY); },
  // Gültiger Spielstand oder null
  load() {
    const s = Store.get(RUN_KEY, {});
    const ok = s.v === 1 && s.g && s.p && (s.g.time > 20 || s.neustart) && CHARACTERS.some((c) => c.id === s.char) && MAPS[s.map] && DIFFICULTY[s.lvl]
      && Array.isArray(s.weapons) && s.weapons.length > 0 && s.weapons.every((w) => WEAPONS[w.id]) && s.p.hp > 0;
    return ok ? this.umrechnen(s) : null;
  },
  laengen() { return [CONFIG.ROUND_SECONDS, CONFIG.EBENE2.dauer]; }, // so lang sind die beiden Ebenen
  // Stammt der Stand aus einer Fassung mit längeren oder kürzeren Runden, rückt die Uhr an die gleiche Stelle der Runde
  // (bis Build 43: 20 und 12 Minuten, da stand die Länge noch nicht dabei)
  umrechnen(s) {
    const g = s.g, e = g.ebene === 2 ? 1 : 0, alt = (s.rd || [1200, 720])[e], neu = this.laengen()[e];
    s.rd = this.laengen();
    if (alt === neu) return s;
    const t = g.time - (g.t0 || 0), d = Math.min(t, alt) * (neu / alt - 1);
    for (const k of ['time', 'nextHorde', 'nextElite', 'nextLoot', 'nextFood']) if (g[k] !== undefined) g[k] += d;
    if (!e && g.siegT) g.siegT += d;
    if (g.ansturm) g.ansturm.t0 += d;
    if (g.portal) g.portal.auf += d;
    return s;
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
    // Wie viele Anstürme schon waren, sagt die Uhr (Stände aus kürzeren Runden zählten anders)
    Ebene.regeln();
    G.reife = Ebene.reife();
    G.miniIdx = Ebene.plan().filter((m) => m.t <= Ebene.zeit()).length;
    if (G.portal) G.portal.zu = 0;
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
    const gems = s.gems || [];
    for (let i = 0; i + 2 < gems.length; i += 3) dropXp(gems[i], gems[i + 1], gems[i + 2]);
    G.gold += s.coins || 0; G.goldEarned += s.coins || 0;
    for (const [kind, x, z, life, was] of s.items || []) { dropItem(x, z, kind, was); Pickups.items[Pickups.items.length - 1].life = life; }
    for (const [type, x, z, k] of s.elites || []) {
      if (!ENEMIES[type] || !G.mapDef.horde[type]) continue; // älterer Stand: Der Typ kommt hier nicht mehr vor
      const e = Enemies.spawn(type, x, z, { elite: true });
      e.hp = Math.max(1, e.maxHp * k);
    }
    if (s.owed) G.owed = { source: s.owed.source, minRarity: s.owed.minRarity, t: 1.2 };
    this.t = 0;
  },
};
