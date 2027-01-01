'use strict';
// Arschhero – Zwischenbosse (sie führen den Ansturm an, siehe ansturm.js) und der Endboss am Ende der Runde.

// Auftritt je Rolle: fällt vom Himmel, steigt aus dem Boden oder erscheint in einer Rauchwolke
const BOSS_INTRO = { slimeKing: 'drop', golemLord: 'rise', witch: 'poof', finalBoss: 'drop' };
const BOSS_INTRO_T = { drop: 0.55, rise: 1.0, poof: 0.6 };
// Schrittlänge (m pro Doppelschritt, nur für die einfachen Modelle) und Federhärte der Drehung (schwere Bosse drehen träger)
const BOSS_GAIT = { slimeKing: [3.4, 8], golemLord: [3.8, 7], witch: [3.2, 8], finalBoss: [4.4, 7.5] };
// Angriffe, die mit Magie angekündigt werden (lila), sonst mit Kraft (rot-orange)
const BOSS_MAGIC = { burst: 1, spiral: 1, homing: 1, puddles: 1, summon: 1, blink: 1 };
const BOSS_WIND = 0.55; // so lange vor einem Angriff holt der Boss sichtbar aus
const BOSS_STEHT = 0.35; // … und die letzten Augenblicke davon bleibt er dafür stehen

// Das Modell des nächsten Bosses schon während des Countdowns (die letzten 30 s vor dem Ansturm oder dem Endboss) bauen
// und der Grafikkarte einmal zeigen: Beim Auftritt selbst ist dann alles da.
const BossPrep = {
  id: '', mesh: null, outline: false,
  leeren() { if (this.mesh) { W.scene.remove(this.mesh); bossKoerperWeg(this.mesh); } this.id = ''; this.mesh = null; Strom.weg('boss'); },
};
function bossModel(id) {
  const d = bossDef(id);
  if (bossBereit(d)) { try { return bossKoerper(d); } catch (e) { console.warn('Boss nicht gebaut, nutze einfaches Modell:', d.figur, e); } }
  const m = buildBossModel(d.model);
  m.userData.auf = Aufloesen.regler(d.model);
  addOutline(m, 0.08, true);
  return seeThrough(m); // steht er vor der Kamera, bleibt der Held trotzdem sichtbar
}
function bossPrepare() {
  if (!G || G.state !== 'playing') return;
  const mb = Ebene.plan()[G.miniIdx], t = Ebene.zeit();
  const id = G.ruhe ? '' : mb && mb.t - t < 30 ? mb.id : !G.finalSpawned && Ebene.dauer() - t < 30 ? 'finalBoss' : '';
  if (!id || !BOSSES[id] || (BossPrep.id === id && BossPrep.outline === !!GFX.outline)) return;
  BossPrep.leeren();
  BossPrep.id = id; BossPrep.outline = !!GFX.outline;
  Strom.an('boss', function * () {
    yield Strom.an('bosse:' + G.map, () => bossStrom(G.map)); // falls sie noch unterwegs sind
    const m = bossModel(id);
    BossPrep.mesh = m; m.position.y = -300; // tief unter der Welt: gezeichnet, aber nicht zu sehen
    W.scene.add(m);
    yield 'bild'; yield 'bild';
    if (BossPrep.mesh === m) W.scene.remove(m);
  });
}
function bossTakeModel(id) {
  const m = BossPrep.id === id && BossPrep.outline === !!GFX.outline ? BossPrep.mesh : null;
  if (m) BossPrep.mesh = null; else BossPrep.leeren();
  BossPrep.id = '';
  Strom.weg('boss');
  return m || bossModel(id);
}

// text: Unterzeile der Meldung (der Ansturm hat eine eigene)
function spawnBoss(id, text) {
  const def = bossDef(id), p = G.player;
  let x = 0, z = 0;
  for (let i = 0; i < 12; i++) {
    const a = Math.random() * TAU;
    x = clamp(p.x + Math.sin(a) * 24, -CONFIG.MAP_HALF + 4, CONFIG.MAP_HALF - 4);
    z = clamp(p.z + Math.cos(a) * 24, -CONFIG.MAP_HALF + 4, CONFIG.MAP_HALF - 4);
    if (Math.hypot(x - p.x, z - p.z) > 16) break;
  }
  const mesh = bossTakeModel(id);
  W.scene.add(mesh);
  const hp = def.hp * G.diff.bossHp;
  const b = {
    boss: true, id, def, x, z, y: groundHeight(x, z), r: def.r, h: def.h,
    hp, maxHp: hp, speed: def.speed, dmg: def.dmg * enemyDmgScale(G.reife) * 0.7 * G.diff.bossDmg,
    mass: 999, alive: true, dying: false, deathT: 0,
    state: 'walk', stateT: 0, atkCd: 3, atkIdx: 0, rot: Math.atan2(p.x - x, p.z - z),
    flash: 0, slowT: 0, slow: 0, hitT: new Float32Array(4), lift: 0, enraged: false,
    mesh, sx: 0, sz: 0, tx: 0, tz: 0, cx: 0, cz: 0, waves: 0, phase: 0,
    px: x, pz: z, pvy: groundHeight(x, z), prot: 0, hitAt: -9, haltT: -9, haltD: 0, haltX: 0, haltY: 0, haltZ: 0, emitT: 0, circle: Math.random() < 0.5 ? -1 : 1,
    // nur Darstellung: Blickrichtung (Feder), Schritt, Auftritt, Landung, Tod
    vrot: 0, pvrot: 0, vrotV: 0, gait: 0, mv: 0, introT: 0, landAt: -9, deathFx: 0, schattenlos: false,
    gaitD: 0, akt: '', blende: new ZahlenBlende(BOSS_HALTUNG, 6), quer: 0, lauf: [0, 0],
    intro: BOSS_INTRO[def.model], introZ: BOSS_INTRO_T[BOSS_INTRO[def.model]], bruell: 0, fall: mesh.userData.koerper ? 1.1 : 0.9,
  };
  b.prot = b.vrot = b.pvrot = b.rot;
  mesh.userData.parts.rig.rotation.order = 'YXZ';
  mesh.position.set(x, b.y, z);
  if (b.intro === 'poof') { smokeBurst(x, b.y + 2, z, 12, def.rauch || 0x5a5048, 2.4, 3); ringFx(x, z, 4, def.zauber, 0.5, 0.2); Wucht.knall(x, z, 0.8, 16); }
  if (b.intro === 'rise') smokeBurst(x, b.y + 0.4, z, 10, 0x8a7a66, 2.2, 2.5);
  G.bosses.push(b);
  G.bossBar = b;
  Sound.boss();
  G.slowMo = Math.max(G.slowMo || 0, 0.6); // Bosswucht: kurze Zeitlupe beim Auftritt
  vibrate(120);
  ringFx(x, z, 6, 0xff3b3b, 0.8, 0.1);
  UI.banner(def.name, text || (def.final ? 'Besiege ihn, um die Runde zu gewinnen!' : 'Ein Zwischenboss ist erschienen.'), 3);
  return b;
}

function startBossAttack(b) {
  const atk = b.def.attacks[b.atkIdx++ % b.def.attacks.length];
  const p = G.player;
  b.state = atk; b.stateT = 0; b.waves = 0; b.emitT = 0;
  if (atk === 'slam') {
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1, j = Math.min(d, 12);
    b.sx = b.x; b.sz = b.z; b.tx = b.x + (dx / d) * j; b.tz = b.z + (dz / d) * j;
    warnFx(b.tx, b.tz, b.r + 1.5, 1.0);
  } else if (atk === 'charge') {
    Sound.boss();
  }
}

// Was von ihm abplatzt: Brocken aus seinem Stoff, dazwischen Splitter seiner Magie
const BOSS_BROCKEN = { golemLord: 0x7d766a, witch: 0x51424c, finalBoss: 0x85745c };
function bossSplitter(b, x, y, z, n, v, gr) {
  const q = b.def.boden, stoff = b.def.brocken || (q ? _pc.setRGB(q[0], q[1], q[2]).getHex() : BOSS_BROCKEN[b.def.rolle]);
  spawnBurst(x, y, z, Math.ceil(n * 0.65), stoff, v, gr * 1.15);
  spawnBurst(x, y, z, Math.floor(n * 0.35), b.def.zauber, v * 1.15, gr * 0.7);
}

// Zerfall eines besiegten Bosses, 0…1. Beim Endboss etwas früher: Danach kommt der Siegbildschirm
function bossZerfall(b) { return clamp(b.def.final ? (b.deathT - b.fall - 0.05) / 1.2 : (b.deathT - b.fall - 0.15) / 1.6, 0, 1); }

function updateBosses(dt) {
  const p = G.player;
  bossPrepare();
  for (let i = G.bosses.length - 1; i >= 0; i--) {
    const b = G.bosses[i];
    if (b.dying) {
      // Taumeln (0–0,5 s), in die Knie gehen (bis 0,9 s), Aufprall, Zerfallen (bossZerfall) – Bild in renderBosses
      b.deathT += dt;
      if (b.flash > 0) b.flash -= dt; // sonst bliebe er bis zuletzt weiß
      if (b.deathT < b.fall && !b.def.hover) Wucht.beben(b.x, b.z, 0.35 + 0.5 * b.deathT, 0.12, 18); // er wankt, der Boden grollt
      b.px = b.x; b.pz = b.z; b.pvy = b.y + b.lift; b.pvrot = b.vrot;
      if (b.lift > 0) b.lift = Math.max(0, b.lift - dt * (4 + b.deathT * 30)); // im Sprung besiegt: erst landen
      if (b.deathT < b.fall && Math.random() < 0.5) bossSplitter(b, b.x + rand(-2, 2), b.y + rand(1, b.h * 0.8), b.z + rand(-2, 2), 4, 6, 0.5);
      if (b.deathT >= 0.5 && !(b.deathFx & 1)) {
        b.deathFx |= 1;
        smokeBurst(b.x, b.y + 0.3, b.z, 5, 0xd8c9a8, b.r * 0.55, 1.4);
      }
      if (b.deathT >= b.fall && !(b.deathFx & 2)) {
        b.deathFx |= 2;
        const purple = b.def.model === 'witch', zauber = b.def.zauber;
        // flacher Staub am Boden: Der Körper soll beim Zerfallen zu sehen sein
        if (!bossKrachen(b, 2.1, 8, 0.42)) smokeBurst(b.x, b.y + 0.3, b.z, 8, (purple && b.def.rauch) || 0xb0a58f, b.r * 0.6, 3);
        bossSplitter(b, b.x, b.y + 1.5, b.z, 30, 11, 0.6);
        ringFx(b.x, b.z, b.r + 4, zauber, 0.5, 0.2);
        Sound.stomp(); vibrate(80);
        Wucht.stampf(b.x, b.z, 1, 16);
      }
      const auf = bossZerfall(b);
      if (auf > 0 && auf < 0.9) Aufloesen.funken(b.x, b.y, b.z, b.r * 1.1, b.h * 0.5, b.def.zauber, 2);
      if (auf >= 1) { W.scene.remove(b.mesh); bossKoerperWeg(b.mesh); G.bosses.splice(i, 1); }
      continue;
    }
    b.px = b.x; b.pz = b.z; b.pvy = b.y + b.lift; b.prot = b.rot;
    const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz) || 1;
    b.stateT += dt;
    if (b.slowT > 0) b.slowT -= dt;
    if (b.flash > 0) b.flash -= dt;
    const slow = b.slowT > 0 ? 1 - b.slow : 1;
    if (!b.enraged && b.hp < b.maxHp * 0.5) {
      b.enraged = true; b.speed *= 1.2; b.wut = true; // brüllt, sobald der laufende Angriff vorbei ist
      UI.banner(`${b.def.name} wird wütend!`, '', 1.6);
      Sound.boss(); Wucht.beben(b.x, b.z, 0.7, 0.7, 18);
    }
    const cdMul = b.enraged ? 0.65 : 1;
    let lift = b.def.hover ? 0.9 + Math.sin(G.time * 2) * 0.25 : 0;
    const face = (rate) => { b.rot += angleDiff(b.rot, Math.atan2(dx, dz)) * Math.min(1, dt * rate); };
    switch (b.state) {
      case 'walk': {
        face(4);
        // Nach dem Auftritt und wenn er wütend wird, bleibt er stehen und brüllt
        if (b.wut) { b.wut = false; bossBruellt(b); }
        if (b.introT < b.introZ) break;
        if (b.bruell > 0) { b.bruell -= dt; if (b.atkCd > BOSS_WIND) b.atkCd = Math.max(BOSS_WIND, b.atkCd - dt); break; }
        const los = clamp(b.atkCd / BOSS_STEHT, 0, 1); // holt er aus, bleibt er stehen
        if (b.def.keep) {
          // Abstand halten und seitlich um den Spieler kreisen
          const want = b.def.keep;
          let mx = (-dz / d) * 0.7 * b.circle, mz = (dx / d) * 0.7 * b.circle;
          if (d > want + 3) { mx += dx / d; mz += dz / d; } else if (d < want - 3) { mx -= dx / d; mz -= dz / d; }
          if (Math.random() < dt * 0.15) b.circle *= -1;
          b.x += mx * b.speed * slow * los * dt; b.z += mz * b.speed * slow * los * dt;
        } else if (d > b.r + 0.4) { b.x += (dx / d) * b.speed * slow * los * dt; b.z += (dz / d) * b.speed * slow * los * dt; }
        b.atkCd -= dt;
        if (b.atkCd <= 0) startBossAttack(b);
        break;
      }
      case 'slam': {
        const T = 1.0, k = Math.min(1, b.stateT / T);
        lift = Math.sin(k * Math.PI) * 4.5;
        b.x = lerp(b.sx, b.tx, k); b.z = lerp(b.sz, b.tz, k);
        if (k >= 1) {
          addShockwave(b.x, b.z, 26, 12, b.dmg * 0.6);
          if (d < b.r + 1.6 && p.y - groundHeight(p.x, p.z) < 1) hurtPlayer(b.dmg, 'boss', b.x, b.z);
          ringFx(b.x, b.z, b.r + 3, 0xd9a066, 0.5, 0.2);
          spawnBurst(b.x, b.y + 0.3, b.z, 24, 0xb08a5a, 10, 0.8);
          bossKrachen(b, 1.8, 7);
          Sound.stomp(); vibrate(60);
          Wucht.stampf(b.x, b.z, 1, 14); Wucht.aufprall(b.x, b.z, 0.06);
          b.landAt = G.time;
          b.state = 'walk'; b.atkCd = rand(2.0, 3.0) * cdMul;
        }
        break;
      }
      case 'charge': {
        if (b.stateT < 0.85) {
          face(6);
          b.flash = Math.sin(b.stateT * 30) > 0 ? 0.05 : 0;
          b.cx = Math.sin(b.rot); b.cz = Math.cos(b.rot);
        } else if (b.stateT < 1.95) {
          const sp = 17 * slow;
          b.x += b.cx * sp * dt; b.z += b.cz * sp * dt;
          Wucht.beben(b.x, b.z, 0.75, 0.12, 14);
          if (Math.random() < 0.6) spawnParticle(b.x, b.y + 0.3, b.z, rand(-2, 2), rand(1, 3), rand(-2, 2), 0.5, 0.6, 0.75, 0.65, 0.5, 8);
        } else { b.state = 'walk'; b.atkCd = rand(1.8, 2.8) * cdMul; }
        break;
      }
      case 'burst': {
        face(3);
        if (b.stateT > 0.4 + b.waves * 0.5 && b.waves < 3) {
          const n = 16, off = b.waves * 0.2;
          for (let k = 0; k < n; k++) {
            const a = off + (k / n) * TAU;
            const o = fireEnemyOrb(b.x + Math.sin(a) * b.r, groundHeight(b.x, b.z) + 0.55, b.z + Math.cos(a) * b.r, Math.sin(a), Math.cos(a), 8, b.dmg * 0.45, b.def.zauber);
            if (o) { o.low = true; o.src = 'boss'; }
          }
          b.waves++;
          Sound.zap(); Wucht.knall(b.x, b.z, 0.5, 12);
        }
        if (b.stateT > 1.9) { b.state = 'walk'; b.atkCd = rand(2.0, 3.0) * cdMul; }
        break;
      }
      case 'rocks': {
        face(4);
        if (b.stateT > 0.35 && b.waves === 0) {
          b.waves = 1; Wucht.stampf(b.x, b.z, 0.55, 12);
          const n = b.def.final ? 6 : 4;
          for (let k = 0; k < n; k++) {
            const a = Math.random() * TAU, r = k === 0 ? 0 : rand(2, 7);
            addRock(b.x, b.z, p.x + Math.sin(a) * r + p.vx * 0.6, p.z + Math.cos(a) * r + p.vz * 0.6, b.dmg * 0.7, 2.2, 'boss', bossWurf());
          }
        }
        if (b.stateT > 1.2) { b.state = 'walk'; b.atkCd = rand(1.8, 2.6) * cdMul; }
        break;
      }
      case 'summon': {
        if (b.stateT > 0.5 && b.waves === 0) {
          b.waves = 1;
          const n = b.def.final ? 10 : b.def.hover ? 8 : 6;
          for (let k = 0; k < n; k++) {
            const a = (k / n) * TAU;
            const x = b.x + Math.sin(a) * (b.r + 3), z = b.z + Math.cos(a) * (b.r + 3);
            Enemies.spawn(pickSpawnType(), clamp(x, -CONFIG.MAP_HALF, CONFIG.MAP_HALF), clamp(z, -CONFIG.MAP_HALF, CONFIG.MAP_HALF));
          }
          ringFx(b.x, b.z, b.r + 3, b.def.zauber, 0.5, 0.3);
        }
        if (b.stateT > 1.0) { b.state = 'walk'; b.atkCd = rand(1.5, 2.5) * cdMul; }
        break;
      }
      // ---- Zauberer: Schamane, Hexe, Banshee, Winterhexe ----
      case 'spiral': {
        // Drei Arme aus niedrigen Kugeln drehen sich nach außen: drüberspringen oder durch die Lücken
        face(2);
        if (b.stateT > 0.3 && b.stateT < 2.3) {
          b.emitT += dt;
          while (b.emitT >= 0.09) {
            b.emitT -= 0.09;
            for (let k = 0; k < 3; k++) {
              const a = b.stateT * 2.6 * b.circle + (k / 3) * TAU;
              const o = fireEnemyOrb(b.x + Math.sin(a) * b.r, groundHeight(b.x, b.z) + 0.55, b.z + Math.cos(a) * b.r, Math.sin(a), Math.cos(a), 7.5, b.dmg * 0.35, b.def.zauber);
              if (o) { o.low = true; o.src = 'boss'; }
            }
          }
          if (Math.random() < dt * 8) Sound.zap();
        }
        if (b.stateT > 2.6) { b.state = 'walk'; b.atkCd = rand(1.6, 2.4) * cdMul; }
        break;
      }
      case 'homing': {
        // Verfolgende Totenköpfe: wegrennen oder mit Sprint ausweichen
        face(4);
        if (b.stateT > 0.5 && b.waves === 0) {
          b.waves = 1;
          for (let k = 0; k < 3; k++) {
            const a = b.rot + (k - 1) * 0.8;
            const sh = fireEnemyOrb(b.x + Math.sin(a) * 1.6, b.y + lift + 3.2, b.z + Math.cos(a) * 1.6, Math.sin(a), Math.cos(a), 6.4, b.dmg * 0.55, b.def.zauber);
            if (sh) { sh.homing = 4.2; sh.r = 0.55; sh.life = 6.5; sh.src = 'boss'; }
          }
          Sound.whoom();
        }
        if (b.stateT > 1.0) { b.state = 'walk'; b.atkCd = rand(1.2, 2.0) * cdMul; }
        break;
      }
      case 'blink': {
        // verschwindet in einer Rauchwolke und taucht woanders wieder auf
        if (b.stateT >= 0.45 && b.waves === 0) {
          b.waves = 1;
          smokeBurst(b.x, b.y + 2, b.z, 10, b.def.rauch || 0x5a5048, 2.2, 3);
          const a = Math.random() * TAU, r = rand(8, 11), H = CONFIG.MAP_HALF - 4;
          b.x = clamp(p.x + Math.sin(a) * r, -H, H); b.z = clamp(p.z + Math.cos(a) * r, -H, H);
          b.px = b.x; b.pz = b.z;
          smokeBurst(b.x, groundHeight(b.x, b.z) + 2, b.z, 10, b.def.rauch || 0x5a5048, 2.2, 3);
          ringFx(b.x, b.z, 3, b.def.zauber, 0.4, 0.2);
          Sound.whoom();
        }
        if (b.stateT > 0.9) { b.state = 'walk'; b.atkCd = 0.5; }
        break;
      }
      case 'puddles': {
        face(4);
        if (b.stateT > 0.4 && b.waves === 0) {
          b.waves = 1;
          for (let k = 0; k < 3; k++) {
            const a = Math.random() * TAU, r = k === 0 ? 0 : rand(2.5, 5);
            addPoison(p.x + Math.sin(a) * r + p.vx * 0.4, p.z + Math.cos(a) * r + p.vz * 0.4, 2.6, b.dmg * 0.22);
          }
          Sound.puff();
        }
        if (b.stateT > 1.0) { b.state = 'walk'; b.atkCd = rand(1.5, 2.3) * cdMul; }
        break;
      }
      default: b.state = 'walk';
    }
    const H = CONFIG.MAP_HALF;
    b.x = clamp(b.x, -H, H); b.z = clamp(b.z, -H, H);
    b.y = groundHeight(b.x, b.z);
    b.lift = lift;
    // Berührung
    const ddx = p.x - b.x, ddz = p.z - b.z, dd = Math.hypot(ddx, ddz) || 0.01;
    if (b.state !== 'blink' && dd < b.r + 0.45 && p.y < b.y + lift + b.h * 0.85 && p.y + 1.7 > b.y + lift) {
      hurtPlayer(b.state === 'charge' ? b.dmg * 1.2 : b.dmg, 'boss', b.x, b.z);
      const push = (b.r + 0.45 - dd);
      p.x += (ddx / dd) * push; p.z += (ddz / dd) * push;
    }
    b.phase += dt * (b.state === 'charge' && b.stateT > 0.85 ? 14 : 5);
    bossVisualStep(b, dt);
  }
}

// Gebrüll: Er bleibt stehen, die Erde bebt
function bossBruellt(b) {
  if (!b.mesh.userData.koerper) return; // die einfachen Modelle haben keine Bewegung dafür
  b.bruell = BOSS_BRUELL;
  Wucht.beben(b.x, b.z, 0.6, 0.9, 20);
}

// Nur Darstellung: Schrittphase, Tempo, weiche Drehung (Feder), Auftritt
function bossVisualStep(b, dt) {
  const gt = BOSS_GAIT[b.def.model] || BOSS_GAIT.golemLord, K = b.mesh.userData.koerper;
  const ddx = b.x - b.px, ddz = b.z - b.pz, mvd = b.state === 'slam' ? 0 : Math.hypot(ddx, ddz);
  const g0 = b.gait;
  // Wohin er läuft, von seiner Blickrichtung aus: Quer zum Helden gehen die Beine in Laufrichtung, rückwärts laufen sie rückwärts
  let quer = 0, zurueck = 1;
  const si = Math.sin(b.vrot), co = Math.cos(b.vrot), k = Math.min(1, dt * 6), sprung = mvd > 1 ? 0 : 1 / dt;
  b.lauf[0] += ((ddx * co - ddz * si) * sprung - b.lauf[0]) * k; b.lauf[1] += ((ddx * si + ddz * co) * sprung - b.lauf[1]) * k;
  if (K && !b.def.hover && b.def.keep && mvd > 0.004) {
    quer = Math.atan2(b.lauf[0], b.lauf[1]);
    if (Math.abs(quer) > 1.75) { zurueck = -1; quer = angleDiff(Math.PI, quer); }
    quer = clamp(quer, -1.2, 1.2);
  }
  b.quer += (quer - b.quer) * k;
  b.gaitD = ((mvd * zurueck) / (K ? K.anim.weite() : gt[0])) * TAU;
  b.gait += b.gaitD;
  bossTritt(b, g0);
  if (b.gait > 628.3185) b.gait -= 628.3185; else if (b.gait < 0) b.gait += 628.3185;
  b.mv += (Math.min(1.5, mvd / dt / Math.max(0.1, b.def.speed)) - b.mv) * Math.min(1, dt * 6);
  b.pvrot = b.vrot;
  const w = gt[1];
  b.vrotV += (angleDiff(b.vrot, b.rot) * w * w - b.vrotV * 2 * w) * dt;
  b.vrot += b.vrotV * dt;
  if (b.vrot > Math.PI) b.vrot -= TAU; else if (b.vrot < -Math.PI) b.vrot += TAU;
  // Auftritt: Landung bzw. Ende des Aufsteigens mit Staub und Rumms
  const kind = b.intro, T = b.introZ;
  if (b.introT < T) {
    b.introT += dt;
    if (kind === 'rise') Wucht.beben(b.x, b.z, 0.75, 0.12, 22);
    if (kind === 'rise' && Math.random() < dt * 12) smokeBurst(b.x + rand(-1.5, 1.5), b.y + 0.3, b.z + rand(-1.5, 1.5), 1, 0x8a7a66, 1.4, 2);
    if (b.introT >= T) bossBruellt(b);
    if (b.introT >= T && kind !== 'poof') {
      b.landAt = G.time;
      if (!bossKrachen(b, 2, 8)) smokeBurst(b.x, b.y + 0.4, b.z, 12, 0xd8c9a8, b.r * 1.1, 3);
      spawnBurst(b.x, b.y + 0.4, b.z, 16, kind === 'rise' ? 0x8a8e97 : 0xb08a5a, 8, 0.6);
      ringFx(b.x, b.z, b.r + 3.5, 0xffd27a, 0.45, 0.2);
      Sound.stomp(); vibrate(60);
      Wucht.stampf(b.x, b.z, 1, 30); // den Auftritt spürt man auch von weitem
    }
  }
}

// Darstellung mit Zwischenwerten (flüssig auch bei 90/120 Hz). Alles hier ist nur Bild:
// Gang (Beine, Arme, Wippen), Atmen, Ausholen vor Angriffen, Angriffs-Posen, Auftritt und Tod.
// Die Haltung einer Aktion geht über ZahlenBlende (blende.js) weich in die nächste über; was schlagartig kommen soll
// (Treffer, Landung) und was die Größe malnimmt (Auftritt, Verschwinden, Tod), liegt danach obenauf.
const BOSS_HALTUNG = 14, _bh = new Float32Array(BOSS_HALTUNG); // Reihenfolge siehe renderBosses, 6: Drehung
const BOSS_WEICH = { slam: 0.05, blink: 0.05, tod: 0.05, lauf: 0.06 }; // Halbwertszeit des Übergangs, sonst 0,085 s
function bossJoint(o, rx, ry, rz) {
  if (!o) return;
  const r = o.userData.rest;
  o.position.y = r[1];
  o.rotation.set(r[3] + rx, r[4] + ry, r[5] + rz);
}
function renderBosses(a, dt) {
  const t = G.time, da = a * SIM_DT; // da: noch nicht gerechneter Rest, steckt in G.time schon drin (siehe loop)
  for (const b of G.bosses) {
    const m = b.mesh, P = m.userData.parts, rig = P.rig, model = b.def.model, st = b.stateT + da;
    m.position.set(ilerp(b.px, b.x, a), ilerp(b.pvy, b.y + b.lift, a), ilerp(b.pz, b.z, a));
    m.rotation.y = alerp(b.pvrot, b.vrot, a);
    // Ankündigung: kurz vor dem nächsten Angriff sichtbar ausholen
    let wu = 0, next = '';
    if (b.state === 'walk' && !b.dying) {
      wu = clamp(1 - (b.atkCd - da) / BOSS_WIND, 0, 1);
      wu = wu * wu * (3 - 2 * wu);
      if (wu > 0) next = b.def.attacks[b.atkIdx % b.def.attacks.length];
    }
    if (m.userData.koerper) { bossBild(b, a, dt || 0, t, da, next, wu); bossGlut(b, m, wu, next, b.dying && b.deathT + da < 0.6 && Math.sin((b.deathT + da) * 30) > 0.3, t); continue; }
    const mv = b.dying ? 0 : Math.min(1, b.mv), ph = b.gait + b.gaitD * a, slime = model === 'slimeKing', witch = model === 'witch';
    let ry = 0, sx = 1, sy = 1, sz = 1, tilt = 0, roll = 0, spin = 0;
    let aL = 0, aR = 0, aLz = 0, aRz = 0, lL = 0, lR = 0, hx = 0, hy = 0, glowK = 1;
    // Atmen
    const br = Math.sin(t * 2.2 + b.circle);
    sy += br * 0.025; sx -= br * 0.012; sz -= br * 0.012;
    // Gang: Beine schwingen gegenläufig, Arme dagegen, Körper wippt und watschelt
    if (slime) {
      // Schleimkönig hüpft: gestreckt in der Luft, platt bei der Landung
      const s1 = Math.sin(ph);
      ry += Math.max(0, s1) * 0.55 * mv;
      sy += s1 * 0.1 * mv; sx -= s1 * 0.05 * mv; sz -= s1 * 0.05 * mv;
    } else {
      const s1 = Math.sin(ph);
      lL = s1 * 0.5 * mv; lR = -s1 * 0.5 * mv;
      aL = -s1 * 0.4 * mv; aR = s1 * 0.4 * mv;
      ry += Math.abs(Math.cos(ph)) * 0.16 * mv;
      roll += s1 * 0.045 * mv;
      tilt += 0.07 * mv;
      hx = Math.sin(ph * 2) * 0.04 * mv;
    }
    if (witch) { const f = b.phase + da * 5; aL = Math.sin(f) * 0.3; aR = -0.3 - Math.sin(f) * 0.2; roll += Math.sin(f * 0.7) * 0.05; }
    // in Kurven hineinlegen
    roll += clamp(-b.vrotV * 0.05, -0.16, 0.16);
    if (wu > 0) {
      if (next === 'slam') { sy -= 0.14 * wu; sx += 0.07 * wu; sz += 0.07 * wu; aL -= 2.5 * wu; aR -= 2.5 * wu; tilt -= 0.12 * wu; }
      else if (next === 'charge') { tilt += 0.22 * wu; hx += 0.3 * wu; aL += 0.6 * wu; aR += 0.6 * wu; roll += Math.sin(t * 30) * 0.03 * wu; }
      else if (next === 'rocks') { aR += 1.3 * wu; roll -= 0.08 * wu; spin -= 0.25 * wu; }
      else if (next === 'summon') { aL -= 2.7 * wu; aR -= 2.7 * wu; sy += 0.05 * wu; glowK += wu; }
      else if (next === 'blink') { spin += wu * wu * 2.5; sy += 0.06 * wu; }
      else if (next === 'homing' || next === 'puddles') { aR -= 1.5 * wu; hx -= 0.1 * wu; glowK += wu; }
      else { const pf = 0.08 * wu; sx += pf; sy += pf; sz += pf; aLz -= 0.9 * wu; aRz += 0.9 * wu; glowK += wu; }
    }
    // Angriffs-Posen: Jede beginnt, wo das Ausholen aufhört
    let mal = 1; // Größe beim Verschwinden
    switch (b.dying ? '' : b.state) {
      case 'slam': {
        const k = Math.min(1, st), up = Math.sin(k * Math.PI);
        sy += 0.14 * up; sx -= 0.06 * up; sz -= 0.06 * up;
        aL = aR = k < 0.5 ? -2.5 - 0.2 * up : -2.7 * up; // Arme bleiben oben und schlagen mit der Landung herunter
        lL = lR = -0.45 * up; tilt = 0.12 * (k - 0.5);
        break;
      }
      case 'charge':
        if (st < 0.85) { tilt = 0.2; hx = 0.3; lL = Math.sin(t * 22) * 0.4; lR = -lL; aL = aR = 0.5; roll += Math.sin(t * 30) * 0.04; }
        else { tilt = 0.34; hx = 0.2; aL = aR = 0.8; }
        break;
      case 'burst': {
        const pk = b.waves > 0 ? Math.exp(-Math.max(0, st - (0.4 + (b.waves - 1) * 0.5)) * 9) : 0;
        const pf = 0.06 + pk * 0.1;
        sx += pf; sy += pf * 0.6; sz += pf; aLz = -0.9; aRz = 0.9; glowK += 1 + pk;
        break;
      }
      case 'rocks':
        // ausholen, werfen, zurückschwingen
        aR = 1.3 + 0.1 * smoothstep(0, 0.25, st) - 3.0 * smoothstep(0.26, 0.46, st);
        if (st > 0.46) aR *= Math.exp(-(st - 0.46) * (st - 0.46) * 11);
        spin = -0.25 + 0.5 * smoothstep(0.26, 0.5, st);
        break;
      case 'summon': {
        const pk = st > 0.44 ? smoothstep(0.44, 0.5, st) * Math.exp(-Math.max(0, st - 0.5) * 7) : 0;
        aL = aR = -2.7; sy += 0.06 + pk * 0.12; glowK += 1 + pk * 2;
        break;
      }
      case 'spiral':
        // Hexe dreht sich beim Zaubern zweimal im Kreis
        spin = smoothstep(0.2, 2.4, st) * 2 * TAU * b.circle;
        aLz = -0.8; aRz = 0.8; aR = -1.2; glowK += 1;
        break;
      case 'homing': aR = -1.5 - 0.5 * smoothstep(0, 0.4, st) + 1.2 * smoothstep(0.48, 0.75, st); glowK += 1.5; break;
      case 'puddles': aR = -1.5 + 1.7 * smoothstep(0.36, 0.6, st); hx = -0.1 + 0.25 * smoothstep(0, 0.4, st); break;
      case 'blink': {
        mal = Math.max(0.02, st < 0.45 ? 1 - st / 0.45 : Math.min(1, (st - 0.45) / 0.45));
        spin = st < 0.45 ? 2.5 + st * st * 31 : (0.9 - Math.min(0.9, st)) ** 2 * 31; // wirbelt davon und wieder herein
        break;
      }
    }
    // Tod: taumeln, in die Knie gehen (bzw. zerfließen/zerwirbeln), zerfallen
    let blink = false, tx = 1, ty = 1;
    if (b.dying) {
      const d = b.deathT + da, k1 = Math.min(1, d / 0.5);
      blink = d < 0.6 && Math.sin(d * 30) > 0.3;
      roll += Math.sin(d * 38) * 0.1 * (1 - k1 * 0.6);
      aL = -0.65 * (1 - Math.cos(d * 18)); aR = -0.65 * (1 + Math.cos(d * 18)); // rudert mit den Armen
      const u = clamp((d - 0.5) / 0.4, 0, 1), e = u * u, h = 1 - Math.exp(-Math.max(0, d - 0.9) * 3); // h: danach zusammensacken
      if (slime) { ty = 1 - 0.28 * e - 0.2 * h; tx = 1 + 0.2 * e + 0.2 * h; }
      else if (witch) { spin = u * 5 + h * 6; ry += e * 0.8 + h * 0.8; hx = 0.4 * e; }
      else {
        ry -= b.h * (0.13 * e + 0.03 * h); lL = lR = -1.15 * e; tilt = 0.16 * e + 0.14 * h; hx = 0.35 * e + 0.25 * h;
        aL = aL * (1 - e) + 0.35 * e; aR = aR * (1 - e) + 0.35 * e; aLz *= 1 - e; aRz *= 1 - e;
      }
    }
    // --- Haltung weich weiterführen, wenn die Aktion wechselt ---
    const akt = b.dying ? 'tod' : b.state === 'charge' && st >= 0.85 ? 'lauf' : b.state, H = _bh;
    if (akt !== b.akt) { if (b.akt) b.blende.weich(BOSS_WEICH[akt] || 0.085); b.akt = akt; }
    H[0] = ry; H[1] = sx; H[2] = sy; H[3] = sz; H[4] = tilt; H[5] = roll; H[6] = spin; H[7] = aL; H[8] = aR; H[9] = aLz; H[10] = aRz; H[11] = lL; H[12] = lR; H[13] = hx;
    b.blende.nach(H, dt || 0);
    ry = H[0]; sx = H[1]; sy = H[2]; sz = H[3]; tilt = H[4]; roll = H[5]; spin = H[6]; aL = H[7]; aR = H[8]; aLz = H[9]; aRz = H[10]; lL = H[11]; lR = H[12]; hx = H[13];
    // Treffer: kurz stauchen und zurückzucken
    const hk = Math.exp(-(t - b.hitAt) * 16) * 0.05;
    sx += hk; sy -= hk; sz += hk; tilt -= hk * 1.5;
    // Landung (Sprung, Auftritt): kräftig stauchen und nachfedern
    const ld = t - b.landAt;
    if (ld >= 0 && ld < 0.8) {
      const lk = Math.exp(-ld * 6) * Math.cos(ld * 16) * Math.min(1, ld * 30);
      sy -= lk * 0.22; sx += lk * 0.12; sz += lk * 0.12;
    }
    sx *= mal * tx; sy *= mal * ty; sz *= mal * tx;
    // Auftritt
    const kind = b.intro, IT = b.introZ;
    if (b.introT < IT && !b.dying) {
      const k = clamp((b.introT + a * SIM_DT) / IT, 0, 1);
      if (kind === 'drop') { ry += 15 * (1 - k * k); sy += 0.2 * (1 - k); sx -= 0.08 * (1 - k); sz -= 0.08 * (1 - k); }
      else if (kind === 'rise') { ry -= b.h * 1.1 * (1 - k) * (1 - k); roll += Math.sin(t * 40) * 0.05 * (1 - k); tilt -= 0.25 * (1 - k); }
      else { const u = k - 1, s = Math.max(0.02, 1 + 2.7 * u * u * u + 1.7 * u * u); sx *= s; sy *= s; sz *= s; spin += (1 - k) * (1 - k) * 9; }
    }
    if (b.dying) {
      const v = bossZerfall(b), A = m.userData.auf;
      A.uAuf.value.set(v, b.y, 1 / Math.max(1, slime ? b.h * 0.5 : b.h * 0.9), 0);
      if (v > 0.6 && !b.schattenlos) { b.schattenlos = true; m.traverse((o) => { if (o.isMesh) o.castShadow = false; }); }
    }
    rig.position.set(0, ry, 0);
    rig.rotation.set(tilt, spin, roll);
    rig.scale.set(sx, sy, sz);
    bossJoint(P.armL, aL, 0, aLz); bossJoint(P.armR, aR, 0, aRz);
    bossJoint(P.legL, lL, 0, 0); bossJoint(P.legR, lR, 0, 0);
    bossJoint(P.head, hx, hy, 0);
    if (P.crown) bossJoint(P.crown, -tilt * 0.4 + Math.sin(t * 3.1) * 0.04, 0, -roll * 0.8);
    if (P.hem) bossJoint(P.hem, -0.12 * mv + Math.sin(t * 2.1) * 0.05, 0, Math.sin(t * 1.7) * 0.06);
    if (P.eyes) for (const e of P.eyes) e.scale.y = b.dying ? 0.3 : Math.sin(t * 0.7) > 0.985 ? 0.15 : 1;
    if (P.club) { bossJoint(P.club, 0, 0, 0); }
    if (P.hat) { bossJoint(P.hat, 0, 0, 0); bossJoint(P.tip, 0, 0, 0); bossJoint(P.zopfL, 0, 0, 0); bossJoint(P.zopfR, 0, 0, 0); }
    m.updateMatrixWorld();
    for (const K of P.schwung) { Schwung.teilSchwingen(K, dt || 0); K.o.updateMatrixWorld(true); }
    const alive = !b.dying;
    if (witch && alive) {
      P.staff.localToWorld(_bv.set(0, 2.45, 0));
      const casting = b.state !== 'walk' && b.state !== 'blink';
      FX.glow.add(_bv.x, _bv.y, _bv.z, (casting ? 4.5 : 3) * Math.min(1.6, sx) * (0.8 + glowK * 0.2), 0.75, 0.45, 1, 0.75);
      if (Math.random() < 0.35) spawnSpark(_bv.x + rand(-0.4, 0.4), _bv.y, _bv.z + rand(-0.4, 0.4), 0, rand(0.5, 1.5), 0, 0.6, 0.4, 0xc58bff, 0);
    }
    if (P.glowPts && alive) {
      const at = P.glowAt || m;
      for (const g of P.glowPts) {
        _bv.set(g[0], g[1], g[2]).applyMatrix4(at.matrixWorld);
        if (witch) FX.glow.add(_bv.x, _bv.y, _bv.z, 1.2 * glowK, 0.75, 1, 0.3, 0.8);
        else FX.glow.add(_bv.x, _bv.y, _bv.z, 1.6 * glowK, 1, 0.75, 0.2, 0.7);
      }
    }
    bossLeuchten(b, m, wu, next, blink, t);
  }
}
// Leuchten: Treffer weiß, Ansturm rot, Ankündigung pulsierend (Kraft rot-orange, Magie lila), Tod blinkt
function bossLeuchten(b, m, wu, next, blink, t) {
  const pulse = wu * (0.6 + 0.4 * Math.sin(t * 18)) * 0.4, magic = BOSS_MAGIC[next];
  for (const mt of m.userData.mats) {
    if (!mt.userData.baseEmissive) mt.userData.baseEmissive = mt.emissive.clone();
    if (b.flash > 0) mt.emissive.copy(CROWD_BLITZ.value).multiplyScalar(0.36 * Enemies.blitz); // Farbe je Karte wie bei den Gegnern
    else if (blink) mt.emissive.setRGB(0.3, 0.27, 0.22);
    else if (b.state === 'charge' && b.stateT < 0.85) mt.emissive.setRGB(0.7, 0.05, 0.05);
    else {
      mt.emissive.copy(mt.userData.baseEmissive);
      if (pulse > 0) { mt.emissive.r += pulse * (magic ? 0.6 : 1); mt.emissive.g += pulse * (magic ? 0.2 : 0.3); mt.emissive.b += pulse * (magic ? 1 : 0.05); }
    }
  }
}
const _bv = new THREE.Vector3();

// Truhe eines Bosses: neben dem fallenden Körper, zum Helden hin, auf freiem Boden
function bossTruhe(b, seite, selten) {
  const p = G.player, a0 = Math.atan2(p.x - b.x, p.z - b.z) + seite, r = b.r + 2.4;
  for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, 3.1]) {
    const x = b.x + Math.sin(a0 + d) * r, z = b.z + Math.cos(a0 + d) * r;
    if (goodSpot(x, z, 1)) return spawnChest(x, z, true, selten);
  }
  spawnChest(b.x + 2, b.z, true, selten);
}
function onBossKilled(b) {
  b.alive = false; b.dying = true; b.deathT = 0;
  G.bossesKilled++;
  G.bossIds.push(b.id); G.tief.push(b.id);
  if (G.bossBar === b) G.bossBar = G.bosses.find((o) => o.alive && o !== b) || null;
  Sound.stomp(); Sound.chest();
  Wucht.knall(b.x, b.z, 0.9, 18);
  G.slowMo = Math.max(G.slowMo || 0, 1.2); // Bosswucht: Zeitlupe beim Fall
  G.camKick = Math.max(G.camKick, 1);
  Wucht.schlag(0.12, 0, b.x - G.player.x, b.z - G.player.z, 1.3); // Todesstoß: Alles hält den Atem an
  vibrate(200);
  bossSplitter(b, b.x, b.y + b.h * 0.5, b.z, 34, 12, 0.62);
  Beute.faellt(b.def.final ? 'endboss' : 'zwischenboss', b.x, b.z);
  if (b.def.final && G.ebene === 1 && !G.daily) { Ebene.geschafft(b); return; } // das Portal öffnet sich (ebene.js)
  if (b.def.final) {
    if (G.ebene === 2) { G.sieg2 = Ebene.zeit(); G.diamanten += Ebene.diamanten(2); }
    UI.banner('Sieg!', `${b.def.name} ist gefallen.`, 3);
    endRun(true);
    return;
  }
  dropXp(b.x, b.z, b.def.xp);
  dropCoins(b.x, b.z, b.def.gold);
  bossTruhe(b, 0.45, 3);
  const flott = Ansturm.bossTot(b); // noch mitten im Ansturm besiegt: eine zweite Truhe
  if (flott) bossTruhe(b, -0.45, 2);
  UI.banner(`${b.def.name} besiegt!`, flott ? 'Mitten im Ansturm! Eine epische und eine seltene Truhe sind erschienen.' : 'Eine epische Truhe ist erschienen.', 2.5);
}
