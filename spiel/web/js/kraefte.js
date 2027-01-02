'use strict';
// Arschhero – Besondere Kräfte legendärer Ausrüstung (DINGE.kraft in ausruestung.js).
// G.kraft: { id: true } für alle Kräfte, die der Held in dieser Runde trägt; G.kr: ihre Uhren. Die meisten greifen an
// wenigen Stellen ein: beim Schaden (schaden, getroffen), bei Besiegten (besiegt), im Takt (schritt) und in den Werten.
const KRAEFTE = {
  dickschaedel: { name: 'Dickschädel', text: 'Ein einzelner Treffer kostet dich höchstens 20 % deiner Max-LP.' },
  erstschlag: { name: 'Erster Biss', text: 'Der erste Treffer gegen einen unverletzten Gegner ist immer kritisch.' },
  blutrausch: { name: 'Blutrausch', text: 'Unter 40 % LP machst du 35 % mehr Schaden.' },
  leichenknall: { name: 'Leichenknall', text: 'Jeder zehnte besiegte Gegner explodiert und reißt andere mit.' },
  dornenring: { name: 'Dornenring', text: 'Dein Rückschlag reicht doppelt so weit und schleudert alle zurück.' },

  zweitehaut: { name: 'Zweite Haut', text: 'Nach einem Treffer bist du doppelt so lange unverwundbar.' },
  bollwerk: { name: 'Bollwerk', text: 'Alle 15 Sekunden fängt ein Schild einen Treffer ganz ab.' },
  gegenstoss: { name: 'Gegenstoß', text: 'Nach jedem Ausweichen machst du 3 Sekunden lang 50 % mehr Schaden.' },
  stachelsturm: { name: 'Stachelsturm', text: 'Alle 7 Sekunden schießen Stacheln aus deinem Panzer und treffen alle ringsum.' },
  nachhall: { name: 'Nachhall', text: '+1 Projektil für alle Waffen.', meta: { amount: 1 } },

  aderlass: { name: 'Aderlass', text: 'Jeder besiegte Elite-Gegner und Boss heilt 20 % deiner LP.' },
  fangbiss: { name: 'Fangbiss', text: 'Angeschlagene Gegner (unter 35 % LP) erleiden 40 % mehr Schaden.' },
  vorwissen: { name: 'Vorwissen', text: 'Du beginnst jede Runde mit zwei Stufenaufstiegen.' },
  seelenhandel: { name: 'Seelenhandel', text: 'Jeder besiegte Boss bringt 5 Seelen extra.' },
  gewitter: { name: 'Gewitter', text: 'Alle 3 Sekunden schlägt ein Blitz in einen Gegner in deiner Nähe ein.' },

  jaehzorn: { name: 'Jähzorn', text: 'Nach einem Treffer gegen dich machst du 4 Sekunden lang 30 % mehr Schaden.' },
  rausch: { name: 'Rausch', text: 'Nach jedem Stufenaufstieg greifst du 8 Sekunden lang 30 % schneller an.' },
  letzterfunke: { name: 'Letzter Funke', text: 'Einmal je Runde überlebst du einen tödlichen Treffer mit 1 LP.' },
  goldhand: { name: 'Goldene Hand', text: 'Truhen kosten 15 % weniger.', meta: { chestDiscount: 0.15 } },
  vierblatt: { name: 'Vierblatt', text: '+2 Neuwürfeln je Runde.', meta: { rerolls: 2 } },
  schwachstelle: { name: 'Schwachstelle', text: 'Kritische Treffer gegen Bosse machen 50 % mehr Schaden.' },

  langstrecke: { name: 'Langstrecke', text: 'Wer 3 Sekunden am Stück läuft, wird 15 % schneller.' },
  festerstand: { name: 'Fester Stand', text: 'Feuer, Gift und Lava machen dir nur halb so viel Schaden.' },
  schattenschritt: { name: 'Schattenschritt', text: 'Nach dem Sprint bist du noch 0,8 Sekunden unverwundbar.' },
  federleicht: { name: 'Federleicht', text: '+1 Luftsprung.', meta: { jumps: 1 } },
  sog: { name: 'Sog', text: 'Alle 45 Sekunden fliegt alles zu dir, was auf dem Boden liegt.' },

  wildesblut: { name: 'Wildes Blut', text: 'Unter 50 % LP heilst du dich dreimal so schnell.' },
  nebelschleier: { name: 'Nebelschleier', text: 'Nach einem Treffer weichst du 3 Sekunden lang viel öfter aus.' },
  kriegsruf: { name: 'Kriegsruf', text: 'Während eines Ansturms machst du 30 % mehr Schaden.' },
  eiseskaelte: { name: 'Eiseskälte', text: 'Gegner in deiner Nähe sind 25 % langsamer.' },
  glutkreis: { name: 'Glutkreis', text: 'Gegner in deiner Nähe verbrennen.' },
};

const Kraft = {
  uhren: () => ({ schild: 15, stacheln: 4, blitz: 2, sog: 45, gegen: 0, zorn: 0, rausch: 0, nebel: 0, lauf: 0, takt: 0, gefallen: 0, tief: 0 }),
  // Schaden aus der Ausrüstung zählt wie eine eigene Waffe (Auswertung am Rundenende)
  quelle: () => ({ id: 'ruestung', dmg: 0, kills: 0, evo: null, def: { type: 'ruestung', name: 'Ausrüstung' } }),

  // Faktor auf den Schaden des Helden gegen diesen Gegner (damageEnemy)
  schaden(e, crit) {
    const k = G.kraft, u = G.kr, gross = e.boss || e.elite;
    let f = 1;
    if (gross && G.meta.boss) f += G.meta.boss;
    if (k.blutrausch && G.player.hp < G.stats.maxHp * 0.4) f += 0.35;
    if (k.fangbiss && e.hp < e.maxHp * 0.35) f += 0.4;
    if (u.gegen > 0) f += 0.5;
    if (u.zorn > 0) f += 0.3;
    if (k.kriegsruf && G.ansturm) f += 0.3;
    if (crit && k.schwachstelle && e.boss) f += 0.5;
    return f;
  },
  // Wucht einer Kraft: gewöhnliche Gegner verlieren einen Anteil ihrer LP, große einen festen Wert, der mit der Stufe wächst
  wucht(e, anteil) {
    return e.boss ? anteil * 220 * (1 + G.level * 0.35) * G.stats.damage : e.maxHp * anteil * (e.elite ? 0.3 : 1);
  },
  umkreis(r, anteil, stoss = 0) {
    const p = G.player, L = [];
    Grid.query(p.x, p.z, r, (e) => { L.push(e); });
    for (const e of L) {
      if (!e.alive) continue;
      const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
      damageEnemy(e, this.wucht(e, anteil), G.ruest, dx / d, dz / d, stoss);
    }
    return L.length;
  },

  // Der Held wird getroffen. Vor dem Abzug: fängt etwas den Treffer ab?
  faengtAb() {
    if (!G.kraft.bollwerk || G.kr.schild > 0) return false;
    const p = G.player;
    G.kr.schild = 15; p.iframes = Math.max(p.iframes, 0.6);
    ringFx(p.x, p.z, 3, 0x8fd0ff, 0.45, 0.2);
    Effects.add('disc', p.x, p.z, { color: 0xbfe6ff, dur: 0.3, r0: 0.6, r1: 2.6, op: 0.5, ease: true });
    sparkBurst(p.x, p.y + 1.1, p.z, 16, 0xbfe6ff, 6, 0.4);
    addText(p.x, p.y + 2.3, p.z, 'Geblockt!', '#9fd8ff');
    Sound.pick();
    return true;
  },
  // Schaden, der übrig bleibt
  abzug(dmg, boden) {
    const k = G.kraft;
    if (k.festerstand && boden) dmg *= 0.5;
    if (k.dickschaedel) dmg = Math.min(dmg, G.stats.maxHp * 0.2);
    return dmg;
  },
  // Nach dem Abzug. nah: Der Treffer kam von jemandem, nicht vom Boden
  getroffen(nah) {
    const k = G.kraft, u = G.kr, p = G.player, D = G.meta.dornen;
    if (k.zweitehaut) p.iframes *= 2;
    if (k.jaehzorn) u.zorn = 4;
    if (k.nebelschleier) u.nebel = 3;
    if (nah && D > 0) {
      const r = k.dornenring ? 6.4 : 3.2;
      this.umkreis(r, D, k.dornenring ? 12 : 3);
      ringFx(p.x, p.z, r, 0xc9d2dc, 0.28, 0.3);
      sparkBurst(p.x, p.y + 1, p.z, 10, 0xe6edf5, 8, 0.35);
    }
  },
  ausgewichen() { if (G.kraft.gegenstoss) G.kr.gegen = 3; },
  // Tödlicher Treffer: der letzte Funke
  rettung() {
    if (!G.kraft.letzterfunke || G.funke) return false;
    const p = G.player;
    G.funke = true; p.hp = 1; p.iframes = 2.5;
    ringFx(p.x, p.z, 7, 0xffb04a, 0.6, 0.1);
    sparkBurst(p.x, p.y + 1, p.z, 30, 0xffb04a, 7, 0.5);
    UI.banner('Letzter Funke!', 'Der Ring hat dich gerettet. Nur dieses eine Mal.', 2.2);
    Sound.levelUp(); vibrate(150);
    return true;
  },
  // Ein Gegner fällt (killEnemy, onBossKilled)
  besiegt(e) {
    const p = G.player, k = G.kraft;
    if (G.meta.heal > 0 && p.hp > 0) p.hp = Math.min(G.stats.maxHp, p.hp + G.meta.heal);
    if (k.aderlass && (e.elite || e.boss)) healPlayer(G.stats.maxHp * 0.2);
    if (k.leichenknall && !e.boss && ++G.kr.gefallen >= 10) {
      G.kr.gefallen = 0;
      const x = e.x, z = e.z, r = 3.4, L = [];
      Grid.query(x, z, r, (o) => { if (o !== e) L.push(o); });
      if (G.kr.tief < 3) { // ein Knall kann den nächsten auslösen, aber nicht endlos
        G.kr.tief++;
        try { for (const o of L) { if (!o.alive) continue; const dx = o.x - x, dz = o.z - z, d = Math.hypot(dx, dz) || 1; damageEnemy(o, this.wucht(o, 0.5), G.ruest, dx / d, dz / d, 9); } } finally { G.kr.tief--; }
      }
      const gy = groundHeight(x, z);
      ringFx(x, z, r, 0x9dff6a, 0.28);
      if (!knallBild(x, gy, z, r * 0.7, true)) smokeBurst(x, gy + 0.5, z, 2, 0x9a8f86, 1.4, 2);
    }
  },
  stufe() { if (G.kraft.rausch) { G.kr.rausch = 8; recalcStats(); } },
  // Faktor auf Lauftempo und Heilung (updatePlayer), Chance auszuweichen (hurtPlayer)
  tempo() { return G.kr.lauf >= 3 ? 1.15 : 1; },
  heilung() { const p = G.player; return G.kraft.wildesblut && p.hp < G.stats.maxHp * 0.5 ? 3 : 1; },
  ausweichen() { return G.stats.evasion + (G.kr.nebel > 0 ? 0.35 : 0); },

  // Läuft jeden Rechenschritt
  schritt(dt) {
    const k = G.kraft, u = G.kr, p = G.player;
    if (u.gegen > 0) u.gegen -= dt;
    if (u.zorn > 0) u.zorn -= dt;
    if (u.nebel > 0) { u.nebel -= dt; if (fxRand(0, 1) < dt * 14) smokeBurst(p.x + fxRand(-0.5, 0.5), p.y + 0.6, p.z + fxRand(-0.5, 0.5), 1, 0x6a5f8a, 0.9, 1.2); }
    if (u.rausch > 0 && (u.rausch -= dt) <= 0) recalcStats();
    if (!G.kraftN) return;
    if (k.langstrecke) { u.lauf = p.moving && p.dashT <= 0 ? u.lauf + dt : p.moving ? u.lauf : 0; if (u.lauf >= 3 && fxRand(0, 1) < dt * 9) spawnSpark(p.x + fxRand(-0.3, 0.3), p.y + fxRand(0.1, 0.9), p.z + fxRand(-0.3, 0.3), -p.vx * 0.4, 0.2, -p.vz * 0.4, 0.3, 0.26, 0xffe2a0, 0); }
    if (k.bollwerk && u.schild > 0 && (u.schild -= dt) <= 0) { ringFx(p.x, p.z, 1.6, 0x8fd0ff, 0.5, 1.4); sparkBurst(p.x, p.y + 1, p.z, 6, 0xbfe6ff, 2, 0.35); }
    if (k.stachelsturm && (u.stacheln -= dt) <= 0) {
      u.stacheln = this.umkreis(5.2, 0.35, 8) ? 7 : 0.5; // niemand da: gleich noch einmal nachsehen
      if (u.stacheln > 1) {
        ringFx(p.x, p.z, 5.2, 0xd8dee6, 0.35, 0.15);
        ohneSpielzufall(() => { for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; spawnSpark(p.x + Math.sin(a) * 0.6, p.y + 0.9, p.z + Math.cos(a) * 0.6, Math.sin(a) * 15, 0.6, Math.cos(a) * 15, 0.32, 0.42, 0xf1f4f8, 0); } });
      }
    }
    if (k.gewitter && (u.blitz -= dt) <= 0) {
      let ziel = null, best = -1;
      Grid.query(p.x, p.z, 11, (e) => { if (!e.alive) return; const w = (e.boss ? 3 : e.elite ? 2 : 0) + Math.random(); if (w > best) { best = w; ziel = e; } });
      u.blitz = ziel ? 3 : 0.4;
      if (ziel) {
        const e = ziel;
        beamFx([{ x: e.x + rand(-2, 2), y: e.y + 11, z: e.z + rand(-2, 2) }, { x: e.x, y: e.y + e.h * 0.5, z: e.z }], 0x9fe2ff);
        ringFx(e.x, e.z, 2.2, 0x9fe2ff, 0.25, 0.2);
        Sound.zap();
        damageEnemy(e, this.wucht(e, e.elite ? 1.6 : 1.2), G.ruest, 0, 0, 0);
      }
    }
    if (k.sog && (u.sog -= dt) <= 0) {
      u.sog = 45;
      if (Pickups.gems.length + Pickups.coins.length + Pickups.items.length) {
        for (const g of Pickups.gems) g.att = true;
        for (const c of Pickups.coins) c.att = true;
        for (const i of Pickups.items) if (i.kind === 'ding') i.att = true; // Essen und Magnete bleiben liegen
        ringFx(p.x, p.z, 9, 0xff6a78, 0.6, 1); Sound.pick();
      }
    }
    if (k.eiseskaelte || k.glutkreis) {
      u.takt -= dt;
      if (u.takt <= 0) {
        u.takt = 0.5;
        if (k.eiseskaelte) Grid.query(p.x, p.z, 5, (e) => { e.slow = Math.max(e.slowT > 0 ? e.slow : 0, 0.25); e.slowT = Math.max(e.slowT, 0.7); });
        if (k.glutkreis) { Evo.tint = '#ff9a4a'; try { this.umkreis(3.8, 0.05); } finally { Evo.tint = null; } }
      }
      const a = fxRand(0, TAU);
      if (k.glutkreis && fxRand(0, 1) < dt * 30) { const r = fxRand(3, 3.8); spawnSpark(p.x + Math.sin(a) * r, groundHeight(p.x, p.z) + 0.2, p.z + Math.cos(a) * r, 0, fxRand(1.2, 2.6), 0, 0.5, 0.42, fxRand(0, 1) < 0.5 ? 0xff7a1a : 0xffc93c, 0); }
      if (k.eiseskaelte && fxRand(0, 1) < dt * 22) { const r = fxRand(1.5, 5); spawnSpark(p.x + Math.sin(a) * r, groundHeight(p.x, p.z) + fxRand(0.4, 1.6), p.z + Math.cos(a) * r, 0, -0.5, 0, 0.7, 0.3, 0xbff4ff, 0); }
    }
  },
};
