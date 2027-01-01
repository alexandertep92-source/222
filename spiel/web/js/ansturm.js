'use strict';
// Arschhero – Ansturm: alle drei Minuten eine Horde, die ein Zwischenboss anführt. Zeiten: CONFIG.MINI_BOSSES, Werte:
// CONFIG.ANSTURM, welche Gegner: ANSTURM_VOLK (alles in data.js).
//  - Zehn Sekunden vorher die Warnung: Meldung, Horn, Herzschlag, roter Rand, der Boden bebt immer stärker.
//  - Dann rollt er 40 Sekunden: Der Boss erscheint, ein Ring aus Gegnern schließt sich, danach kommt alle paar Sekunden eine
//    Welle, jede von einer anderen Seite (rote Winkel zeigen, woher). Später stoßen Elite-Gegner als Anführer dazu.
//  - Wer durchhält, bekommt Gold, Essen und alle Kristalle, die noch liegen. Wer den Boss schafft, solange der Ansturm rollt,
//    bekommt eine zweite Gratistruhe. Danach bleibt der Boss, bis er besiegt ist.
// G.ansturm steht so im Spielstand: { nr, id: Rolle des Bosses, t0: Beginn, welle: Nummer der nächsten Welle, seite: Winkel der
// letzten, fuehrer: schon da?, schnell: Boss während des Ansturms besiegt }
const Ansturm = {
  warte: [],                    // Gegner, die noch aus dem Boden kommen: je Schritt ein paar, damit kein Bild stockt
  gewarnt: '', schlag: 0,       // für wen schon gewarnt wurde, letzter Herzschlag
  winkel: 0, winkelT: -9,       // woher die letzte Welle kommt und seit wann (rote Winkel, siehe zeichnen)
  neu() { this.warte.length = 0; this.gewarnt = ''; this.schlag = 0; this.winkelT = -9; },

  // Sekunden bis zum nächsten Ansturm oder Endboss; Infinity, wenn keiner mehr kommt
  bis() {
    if (!G || G.finalSpawned) return Infinity;
    const mb = Ebene.plan()[G.miniIdx];
    return (mb ? mb.t : Ebene.dauer()) - Ebene.zeit();
  },
  // Sekunden, die der laufende noch rollt; 0, wenn keiner läuft
  rest() { return G && G.ansturm ? Math.max(0, G.ansturm.t0 + CONFIG.ANSTURM.dauer - G.time) : 0; },

  // Läuft in jedem Schritt aus updateSpawner, bevor der normale Nachschub kommt. alive: lebende Gegner
  schritt(dt, alive) {
    const A = CONFIG.ANSTURM, t = G.time, mb = G.finalSpawned ? null : Ebene.plan()[G.miniIdx];
    if (mb && Ebene.zeit() >= mb.t) { G.miniIdx++; this.los(mb, Ebene.horde(G.miniIdx - 1)); }
    else {
      const bis = this.bis();
      if (bis <= A.warnung && bis > 0) this.warnen(mb ? mb.id : 'finalBoss', bis, dt);
    }
    if (this.warte.length) this.nachruecken(alive);
    const a = G.ansturm;
    if (!a) return;
    const s = t - a.t0;
    if (s >= A.dauer) { this.ende(a); return; }
    if (s >= a.welle * A.welle && s < A.dauer - 4) this.welle(a, alive);
    if (!a.fuehrer && s >= A.fuehrerAb) this.fuehrer(a);
  },

  // Die letzten Sekunden davor: einmal die Meldung, dann jede Sekunde ein Herzschlag, der Boden bebt, am Rand steigt Staub auf
  warnen(id, bis, dt) {
    const A = CONFIG.ANSTURM, p = G.player, k = 1 - bis / A.warnung;
    if (this.gewarnt !== id) {
      const d = bossDef(id);
      this.gewarnt = id; this.schlag = Math.ceil(bis) + 1;
      UI.banner('Warnung!', d.final ? `Der Endboss kommt. Mach dich bereit für ${d.wen}!` : `Eine riesige Horde rückt an. Mach dich bereit für ${d.wen}!`, 4, 'warnung');
      Sound.warnung(d);
      vibrate([60, 90, 60, 90, 160]);
    }
    const s = Math.ceil(bis);
    if (s < this.schlag) {
      this.schlag = s;
      Wucht.beben(p.x, p.z, 0.22 + 0.5 * k, 0.95);
      if (s <= 7) Sound.play('herz', -1, 0.8 + 0.8 * k, 0.9);
    }
    if (bis < 6 && GFX.hq && fxRand(0, 1) < dt * 9 * k) this.staub(fxRand(0, TAU), fxRand(24, 33));
  },
  staub(w, d) {
    const p = G.player, x = p.x + Math.sin(w) * d, z = p.z + Math.cos(w) * d;
    if (Math.max(Math.abs(x), Math.abs(z)) < CONFIG.MAP_HALF + 6) ohneSpielzufall(() => smokeBurst(x, groundHeight(x, z) + 0.3, z, 2, 0x8f8270, 2.6, 1.6));
  },

  // Es geht los: Boss und Ring
  los(mb, nr) {
    const A = CONFIG.ANSTURM;
    G.ansturm = { nr, id: mb.id, t0: G.time, welle: 0, seite: Math.random() * TAU, fuehrer: false, schnell: false };
    G.nextHorde = G.time + (G.mut.hordes ? CONFIG.HORDE_RIESEN : CONFIG.HORDE_FIRST);
    this.winkelT = -9;
    spawnBoss(mb.id, `Halte dem Ansturm ${A.dauer} Sekunden stand!`);
    Foes.meetBoss(mb.id);
    Music.boost(A.dauer + 2);
    Wucht.beben(G.player.x, G.player.z, 0.8, 2);
  },

  // Gegner je Welle: so viele, dass die Welle zusammen so viel aushält wie der normale Nachschub in dieser Zeit mal menge.
  // Schwache Gegner kommen also in Scharen, von den Brocken nur wenige.
  zahl(nr, volk) {
    const A = CONFIG.ANSTURM, m = Math.min(G.reife, REIFE), w = spawnWeights(m, G.mapDef), menge = A.menge[Math.min(nr, A.menge.length - 1)];
    let sw = 0, sh = 0, vw = 0, vh = 0;
    for (const id in w) { const e = ENEMIES[id]; sw += w[id]; sh += w[id] * e.hp * (e.swarm ? (e.swarm[0] + e.swarm[1]) / 2 : 1); }
    for (const id in volk) { vw += volk[id]; vh += volk[id] * ENEMIES[id].hp; }
    const n = spawnRate(m) * G.diff.rate * A.welle * menge * (sh / Math.max(1, sw)) / (vh / vw);
    return Math.round(clamp(n, 24, 130) * (G.mut.hordes ? 1.25 : 1));
  },
  volk(nr) { const V = ANSTURM_VOLK[G.map] || ANSTURM_VOLK.hills; return V[Math.min(nr, V.length - 1)]; },
  welle(a, alive) {
    const volk = this.volk(a.nr), ids = Object.keys(volk), p = G.player, k = a.welle++;
    const frei = CONFIG.MAX_ENEMIES + 30 - alive - this.warte.length;
    const n = Math.min(this.zahl(a.nr, volk), Math.max(12, frei));
    if (k === 0) { // Ring: ringsum die Masse, die Schweren bleiben für die Wellen
      const je = Math.ceil(n / Math.ceil(n / 62));
      for (let i = 0; i < n; i++) { const w = ((i % je) / je + Math.floor(i / je) * 0.5 / je) * TAU; this.dazu(ids[0], p.x, p.z, w, 21 + Math.floor(i / je) * 2.2); }
      Sound.ansturmWelle(k);
      return;
    }
    // Die nächste Welle kommt nie von derselben Seite: gegenüber, dann von rechts, dann links …
    a.seite += k % 2 ? Math.PI : Math.PI * (k % 4 ? 0.5 : -0.5);
    let w = a.seite;
    const H = CONFIG.MAP_HALF - 4;
    for (const dw of [0, Math.PI, Math.PI / 2, -Math.PI / 2]) { // vom Kartenrand her käme sie auf einen Haufen
      const x = p.x + Math.sin(w + dw) * 27, z = p.z + Math.cos(w + dw) * 27;
      if (Math.abs(x) < H && Math.abs(z) < H) { w += dw; break; }
    }
    a.seite = w;
    const je = Math.min(n, 30);
    for (let i = 0; i < n; i++) {
      const reihe = Math.floor(i / je), q = Math.min(je, n - reihe * je);
      this.dazu(weightedPick(ids, (id) => volk[id]), p.x, p.z, w + ((i % je + 0.5) / q - 0.5) * 1.9, 25 + reihe * 1.9 + rand(-0.5, 0.5));
    }
    this.winkel = w; this.winkelT = G.time;
    Wucht.beben(p.x, p.z, 0.4, 0.7);
    Sound.ansturmWelle(k);
  },
  // Platz merken; außerhalb der Karte ans andere Ende spiegeln
  dazu(type, px, pz, w, d) {
    const H = CONFIG.MAP_HALF;
    let x = px + Math.sin(w) * d, z = pz + Math.cos(w) * d;
    if (Math.abs(x) > H) x = 2 * px - x;
    if (Math.abs(z) > H) z = 2 * pz - z;
    this.warte.push({ type, x, z });
  },
  nachruecken(alive) {
    const n = Math.min(this.warte.length, 8), opts = { hpMul: G.mut.rapid ? 1.3 : 1 };
    for (let i = 0; i < n; i++) {
      const q = this.warte.shift();
      if (alive + i >= CONFIG.MAX_ENEMIES + 40) continue;
      if (!G.seen[q.type]) { G.seen[q.type] = true; Foes.meet(q.type); }
      Enemies.spawn(q.type, q.x, q.z, opts);
    }
  },
  // Anführer: Elite-Gegner der zähesten Art, die in diesem Ansturm mitläuft (jeder lässt eine Gratistruhe fallen)
  fuehrer(a) {
    a.fuehrer = true;
    const volk = this.volk(a.nr), id = Object.keys(volk).filter((q) => !ENEMIES[q].noElite).sort((x, y) => ENEMIES[y].hp - ENEMIES[x].hp)[0];
    const n = CONFIG.ANSTURM.fuehrer[Math.min(a.nr, CONFIG.ANSTURM.fuehrer.length - 1)], p = G.player, H = CONFIG.MAP_HALF;
    for (let i = 0; i < n && id; i++) {
      const w = a.seite + Math.PI + (i - (n - 1) / 2) * 0.35;
      let x = p.x + Math.sin(w) * 25, z = p.z + Math.cos(w) * 25;
      if (Math.abs(x) > H) x = 2 * p.x - x;
      if (Math.abs(z) > H) z = 2 * p.z - z;
      Enemies.spawn(id, x, z, { elite: true });
    }
  },

  // Der Boss ist gefallen, während der Ansturm noch rollt (aus onBossKilled). true: Es gibt eine zweite Truhe
  bossTot(b) {
    const a = G.ansturm;
    if (!a || a.id !== b.id || a.schnell) return false;
    return (a.schnell = true);
  },
  ende(a) {
    const p = G.player, gold = Math.round(chestPrice() * (1 + 0.25 * a.nr)), lebt = G.bosses.find((b) => b.alive && b.id === a.id);
    G.ansturm = null;
    G.anstuerme = (G.anstuerme || 0) + 1;
    this.warte.length = 0;
    for (const g of Pickups.gems) g.att = true;
    for (const c of Pickups.coins) c.att = true;
    for (let i = 0; i < 6; i++) { const w = (i / 6) * TAU; dropCoins(p.x + Math.sin(w) * 2.6, p.z + Math.cos(w) * 2.6, gold / 6 / Math.max(1, G.stats.gold)); }
    dropItem(clamp(p.x + Math.sin(p.facing) * 3, -CONFIG.MAP_HALF, CONFIG.MAP_HALF), clamp(p.z + Math.cos(p.facing) * 3, -CONFIG.MAP_HALF, CONFIG.MAP_HALF), 'food');
    ringFx(p.x, p.z, 9, 0xffd23f, 0.6, 0.15);
    UI.banner('Ansturm überstanden!', lebt ? `Alle Kristalle gehören dir. Jetzt besiege noch ${lebt.def.wen}!` : `${gold} Gold und alle Kristalle gehören dir.`, 2.8);
    Sound.ansturmEnde();
    vibrate(60);
  },

  // Rote Winkel um den Helden: Von dort kommt die Welle (Aufruf aus Overlay.draw). 1,7 s lang, laufen nach innen
  zeichnen(ctx) {
    const t = G.time - this.winkelT;
    if (t < 0 || t > 1.7) return;
    const p = G.player, m = p.model.position, s = Overlay.project(m.x, m.y + 0.8, m.z);
    if (!s) return;
    const dx = Math.sin(this.winkel), dz = Math.cos(this.winkel), c = Math.cos(G.camYaw), sn = Math.sin(G.camYaw);
    const r = clamp(Math.min(View.w, View.h) * 0.36, 96, 190), a = Math.min(1, t * 6) * Math.min(1, (1.7 - t) * 3);
    ctx.save(); ctx.translate(s[0], s[1]); ctx.rotate(Math.atan2(dx * c - dz * sn, -dx * sn - dz * c)); // wie edgeArrow
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const y = -r + i * 15, b = 34 - i * 6, hell = 0.45 + 0.55 * Math.max(0, Math.cos((t * 2.6 - i * 0.28) * TAU * 0.5));
      ctx.beginPath(); ctx.moveTo(-b, y - b * 0.42); ctx.lineTo(0, y); ctx.lineTo(b, y - b * 0.42);
      ctx.globalAlpha = a; ctx.lineWidth = 12; ctx.strokeStyle = 'rgba(30,6,12,0.75)'; ctx.stroke();
      ctx.globalAlpha = a * hell; ctx.lineWidth = 7; ctx.strokeStyle = '#ff4a3a'; ctx.stroke();
    }
    ctx.restore();
  },
};
