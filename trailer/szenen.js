'use strict';
// Szenen für den Trailer. Läuft in der Spielseite (siehe aufnahme.mjs) und benutzt das Spiel selbst:
// echte Figuren, Waffen, Gegner, Karten und Effekte, nur Kamera, Zeitlupe und Einsätze sind gestellt.
// Eine Szene: frames (60 je Sekunde), hero, karte, pre (Sekunden Vorlauf ohne Bild), setup(S), tick(S, t, i)
// vor jedem Bild, cam(c, t, S) freie Kamera, speed(t) Zeitlupe, hud: 'nichts' | 'zahlen' | 'voll'.
const ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const easeOut = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
const easeIn = (k) => Math.pow(clamp(k, 0, 1), 3);
const mix = (a, b, k) => a + (b - a) * k;
const _blick = new THREE.Vector3();
const Trailer = {
  clock: 100000, t: 0, S: null, cv: null, draw: false,
  freeze() {
    performance.now = () => this.clock;
    const base = Date.now(), c0 = this.clock;
    Date.now = () => base + Math.round(this.clock - c0);
    window.requestAnimationFrame = () => 0;
    window.trackFps = () => {};
    Profile.tips = new Proxy({}, { get: () => 1, set: () => true });
    window.saveProfile = () => {};
    RunSave.save = () => {}; RunSave.tick = () => {};
    Foes.meet = () => {}; Foes.meetBoss = () => {};
    ENEMY_LOD.budget.high = 1e12; ENEMY_LOD.high = 6; ENEMY_LOD.skinNear = 3000; ENEMY_LOD.skinFar = 1400;
    window.vibrate = () => {};
    const T = this, cam0 = updateCamera, sun0 = updateSun, frame0 = renderFrame, cover0 = heroCover, kill0 = killEnemy, menu0 = updateMenuScene;
    window.updateCamera = (dt, a) => { cam0(dt, a); this.camera(); };
    window.updateMenuScene = (dt) => { menu0(dt); this.camera(); };
    window.updateSun = (x, z) => { sun0(x, z); if (this.S && this.S.def.cam) GFX.focusUniform.value.y = -999; };
    window.heroCover = (p) => (this.S && this.S.def.cam ? 0 : cover0(p));
    window.renderFrame = () => { if (this.draw) frame0(); };
    // Besiegte fliegen im Trailer etwas höher und länger. Fällt eine ganze Horde auf einmal, wären Staub,
    // Brocken und Beute im Bild zu viel: Davon bleibt nur ein Teil (S.def.staub, S.def.beute).
    let tod = false;
    const teil = (f0, k) => { const f = window[f0]; window[f0] = (x, y, z, n, ...r) => { if (tod) { const m = n * k(); n = Math.floor(m) + (Math.random() < m % 1 ? 1 : 0); } if (n > 0) f(x, y, z, n, ...r); }; };
    teil('smokeBurst', () => T.S.def.staub ?? 0.1); teil('spawnBurst', () => T.S.def.brocken ?? 0.25); teil('sparkBurst', () => T.S.def.funken ?? 0.7);
    for (const f0 of ['dropXp', 'dropCoins']) { const f = window[f0]; window[f0] = (x, z, v) => { if (!tod || Math.random() < (T.S.def.beute ?? 0.1)) f(x, z, v); }; }
    window.killEnemy = (e, w, dx, dz) => {
      if (!e.boss && this.S && this.S.def.hud !== 'voll') tod = true;
      kill0(e, w, dx, dz);
      tod = false;
      e.flash = 0; e.hitAt = G.time;
      const f = this.S && this.S.flug;
      if (f && e.dying) { e.vy *= f; e.kvx *= f; e.kvz *= f; e.dyingT = 1.1; }
    };
    // Freie Sicht: Gegner in der Sichtlinie zum Helden und direkt vor der Linse schrumpfen weg (0…1)
    window.__weg = (e, x, y, z) => {
      const B = this.blick; if (!B || e.keep) return 1;
      const dx = x - B.x, dy = y + e.h * 0.5 - B.y, dz = z - B.z, d = dx * B.fx + dy * B.fy + dz * B.fz;
      if (d < -e.r) return 1;
      let k = clamp((d - B.nah - e.r) / 0.8, 0, 1);
      const s = dx * B.ux + dy * B.uy + dz * B.uz;
      if (B.kegel && s > 0 && s < B.L - 0.8) {
        const q = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - s * s));
        k = Math.min(k, clamp((q - (e.r + mix(0.35, 0.8, s / B.L)) * B.kegel) / 0.5, 0, 1));
      }
      return k;
    };
    // Beute, Brocken, Funken und Rauch direkt vor der Linse weglassen
    const tiefe = (x, y, z) => { const B = this.blick; return B ? (x - B.x) * B.fx + (y - B.y) * B.fy + (z - B.z) * B.fz : 99; };
    for (const I of [Pickups.gemInst, Pickups.coinInst, Particles.inst]) if (I) { const a0 = I.add; I.add = function (x, y, z, ...r) { if (tiefe(x, y, z) > (T.S.def.nahKram ?? 3.2)) a0.call(this, x, y, z, ...r); }; }
    for (const [P, d0, d1] of [[FX.glow, 0.8, 0.3], [FX.soft, 1.6, 0.45]]) { const a0 = P.add; P.add = function (x, y, z, size, r, g, b, a) { const k = clamp((tiefe(x, y, z) - d0 - size * d1) / 1.6, 0, 1); if (k > 0) a0.call(this, x, y, z, size, r, g, b, a * k); }; }
  },
  camera() {
    const S = this.S;
    if (!S || !S.def.cam) return;
    const c = W.camera;
    c.up.set(0, 1, 0);
    S.def.cam(c, this.t, S);
    c.clearViewOffset();
    const gy = groundHeight(c.position.x, c.position.z) + 0.25;
    if (c.position.y < gy) c.position.y = gy;
    c.lookAt(S.ziel);
    if (S.roll) c.rotateZ(S.roll);
    // Wackeln wie im Spiel
    const k = G ? G.shake : 0, s = k * k * (S.def.shake ?? 0.4), t = this.clock / 1000;
    c.position.x += (Math.sin(t * 37) + Math.sin(t * 23.3)) * 0.5 * s;
    c.position.y += (Math.sin(t * 31.7) + Math.sin(t * 19.1)) * 0.5 * s;
    c.position.z += (Math.sin(t * 29.3) + Math.sin(t * 41.9)) * 0.5 * s;
    c.updateMatrixWorld();
    if (!G) return;
    const f = c.getWorldDirection(_blick), p = S.def.held ? S.def.held(S) : G.player;
    const ux = p.x - c.position.x, uy = p.y + 0.9 - c.position.y, uz = p.z - c.position.z, L = Math.hypot(ux, uy, uz) || 1;
    this.blick = { x: c.position.x, y: c.position.y, z: c.position.z, fx: f.x, fy: f.y, fz: f.z, ux: ux / L, uy: uy / L, uz: uz / L, L, nah: S.def.nah ?? 2.4, kegel: S.def.kegel ?? 1 };
  },
  start(name) {
    const def = SZENEN[name];
    if (!def) throw new Error('Szene fehlt: ' + name);
    this.freeze();
    __saat(def.seed || 7);
    const S = this.S = { def, name, roll: 0, ziel: new THREE.Vector3(), flug: def.flug ?? 1.15 };
    if (def.menu) {
      if (def.karte) setMap(def.karte);
      document.getElementById('app').querySelectorAll('.screen, #hud, #banner').forEach((e) => { e.style.visibility = 'hidden'; });
      if (def.setup) def.setup(S);
    } else {
      window.updateSpawner = () => {};
      if (!def.kisten) window.placeChestsAndShrines = () => {};
      window.mapId = () => def.karte || 'hills';
      startRun(def.hero || 'knight');
      Toast.reset(); Toast.show = () => {};
      G.god = true; G.weapons.length = 0; G.nextLoot = 1e9; G.time = 200;
      G.xpNeed = 1e15; // keine Kartenwahl mitten in der Szene
      if (def.hud !== 'voll') { UI.banner = () => {}; document.getElementById('hud').style.visibility = 'hidden'; const b = document.getElementById('banner'); if (b) b.style.visibility = 'hidden'; }
      if (def.cam && G.player.ring) G.player.ring.scale.setScalar(0.001);
      if (def.setup) def.setup(S);
      UI.rebuildWeapons();
    }
    // Vorlauf: Welt läuft an, ohne zu zeichnen; die letzten Bilder mit Zeichnen (Sichtkegel, Texturen)
    App.acc = SIM_DT / 2; // damit Rundungsfehler nie einen Schritt verschlucken
    const n = Math.round((def.pre || 0.5) * 60);
    for (let i = -n; i < 0; i++) { this.draw = i > -3; this.advance(i); }
    return { frames: def.frames, hud: def.hud || 'nichts' };
  },
  advance(i) {
    const S = this.S, def = S.def;
    this.t = i / 60;
    if (G) {
      G.timeScale = def.speed ? def.speed(this.t) : 1;
      if (def.zeitlupe !== 'spiel') G.slowMo = 0;
    }
    if (def.tick) def.tick(S, this.t, i);
    this.clock += 1000 / 60;
    App.lastT = this.clock - 1000 / 60;
    loop(this.clock);
    // CSS-Animationen an dieselbe Uhr hängen
    if (def.hud === 'voll') for (const a of document.getAnimations()) {
      if (a.__t0 === undefined) { a.__t0 = this.clock; a.pause(); }
      a.currentTime = this.clock - a.__t0;
    }
  },
  frame(i, want, q) {
    const def = this.S.def;
    this.draw = want;
    this.advance(i);
    if (!want || def.hud === 'voll') return '';
    const gl = W.renderer.domElement;
    if (def.hud !== 'zahlen') return gl.toDataURL('image/jpeg', q);
    const cv = this.cv || (this.cv = document.createElement('canvas')); cv.width = gl.width; cv.height = gl.height;
    const x = cv.getContext('2d'); x.drawImage(gl, 0, 0); x.drawImage(document.getElementById('overlay'), 0, 0, cv.width, cv.height);
    return cv.toDataURL('image/jpeg', q);
  },
};

// ---------- Helfer ----------
// Held an einen Ort stellen, Blick in Richtung yaw
function ort(x, z, yaw) {
  const p = G.player;
  p.x = p.px = x; p.z = p.pz = z; p.y = p.py = groundHeight(x, z);
  p.facing = p.yaw = p.moveYaw = yaw; p.yawV = 0;
  G.camYaw = G.camYawT = yaw + Math.PI; G.camT.set(x, p.y + 1.4, z);
}
function lauf(yaw) { G.camYaw = G.camYawT = yaw + Math.PI; Input.keys.clear(); Input.keys.add('KeyW'); }
function halt() { Input.keys.clear(); Input.moveX = Input.moveY = 0; }
function springen() { Input.jumpPressed = true; Input.jumpHeld = true; }
function sprint() { G.player.dashCd = 0; Input.dashPressed = true; }
// Punkt relativ zum Helden: vorn, rechts, oben
function rel(v, yaw, f, r, h, o = G.player) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  v.set(o.x + s * f - c * r, (o.y ?? groundHeight(o.x, o.z)) + h, o.z + c * f + s * r);
  return v;
}
// Punkt am Boden: Höhe über dem Gelände
function boden(v, x, z, h) { v.set(x, groundHeight(x, z) + h, z); return v; }
function geste(kind, yaw) {
  const p = G.player, k = p.model.userData.kay;
  if (yaw !== undefined) { p.aimYaw = yaw; p.aimT = 0.5; }
  if (k) k.anim.gesture(kind);
}
function waffe(id, level, mods, evo) {
  const w = newWeapon(id, G.weapons.length);
  w.level = level || 8; Object.assign(w.mods, mods || {});
  if (evo !== false) masterWeapon(w);
  G.weapons.push(w); w.dirty = true;
  computeWeaponStats(w);
  w.timer = 1e9; // schießt nur auf Einsatz
  return w;
}
function feuer(w) { w.timer = 0; }
function mischung(M) { const L = []; for (const id in M) for (let i = 0; i < M[id]; i++) L.push(id); for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } return L; }
function setze(id, x, z, o = {}) {
  const e = Enemies.spawn(id, x, z, { instant: true, hpMul: o.hp || 0.4, elite: o.elite });
  e.speed *= o.speed ?? 1;
  return e;
}
// Heer in einem Rechteck vor dem Helden (Richtung o.yaw): quer x0…x1, Tiefe z0…z1, gleichmäßig verteilt
function heer(M, x0, x1, z0, z1, o = {}) {
  const L = mischung(M), n = L.length, w = x1 - x0, h = z1 - z0, cell = Math.sqrt((w * h) / n), nx = Math.max(1, Math.round(w / cell)), out = [];
  const s = Math.sin(o.yaw || 0), c = Math.cos(o.yaw || 0), ox = o.x ?? G.player.x, oz = o.z ?? G.player.z;
  L.forEach((id, i) => {
    const x = x0 + ((i % nx) + 0.5 + rand(-0.35, 0.35)) * (w / nx), z = z0 + (Math.floor(i / nx) + 0.5 + rand(-0.35, 0.35)) * (h / Math.ceil(n / nx));
    out.push(setze(id, ox + s * z - c * x, oz + c * z + s * x, o));
  });
  return out;
}
// Horde als Ring um einen Punkt (a0: Mitte, arc: Winkel)
function horde(M, r0, r1, o = {}) {
  const L = mischung(M), ox = o.x ?? G.player.x, oz = o.z ?? G.player.z, out = [];
  L.forEach((id, i) => {
    const a = (o.a0 ?? 0) + ((i * 0.618034) % 1 - 0.5) * (o.arc ?? TAU), r = Math.sqrt(r0 * r0 + (r1 * r1 - r0 * r0) * ((i + Math.random()) / L.length));
    out.push(setze(id, ox + Math.sin(a) * r, oz + Math.cos(a) * r, o));
  });
  return out;
}
// Feuerball aus den Funken und Wolken des Spiels
function feuerball(x, z, r, farbe = 0xff5a10, kern = 0xffc870, h = 0.8) {
  const y = groundHeight(x, z) + h;
  spawnSpark(x, y + 0.4, z, 0, 0, 0, 0.1, r * 1.7, kern, 0);
  for (let i = 0; i < 13; i++) { const a = i / 13 * TAU + Math.random(), u = rand(0.15, 1); spawnSpark(x + Math.sin(a) * r * 0.2, y, z + Math.cos(a) * r * 0.2, Math.sin(a) * r * 2.4 * u, rand(1.5, 7), Math.cos(a) * r * 2.4 * u, rand(0.3, 0.6), r * rand(0.4, 0.75), i % 4 ? farbe : kern, -2); }
  sparkBurst(x, y, z, 16, kern, 10, 0.45);
  smokeBurst(x, y + 0.8, z, 4, 0x4a3c38, r * 0.6, 3);
  spawnBurst(x, y, z, 7, 0x5a4636, 10, 0.45);
}
// Alles im Umkreis wegfegen, mit den Effekten des Spiels
function wucht(x, z, r, o = {}) {
  const f = o.flug || 1, L = [];
  for (const e of G.enemies) if (e.alive && !e.keep && Math.hypot(e.x - x, e.z - z) < r) L.push(e);
  for (const e of L) {
    const dx = e.x - x, dz = e.z - z, d = Math.hypot(dx, dz) || 1, k = f * (1.25 - 0.5 * d / r) * rand(0.65, 1.3);
    killEnemy(e, null, dx / d, dz / d);
    e.vy *= k; e.kvx *= k; e.kvz *= k; e.dyingT = 1.8;
  }
  ringFx(x, z, r * 1.25, o.color ?? 0xffe9a0, 0.5, 0.15);
  if (o.feuer) feuerball(x, z, r * 0.8, o.feuer === true ? undefined : o.feuer, o.kern);
  else { Effects.add('disc', x, z, { color: o.color ?? 0xfff1b0, dur: 0.22, r0: r * 0.4, r1: r, op: o.scheibe ?? 0.2, ease: true }); spawnSpark(x, groundHeight(x, z) + 0.8, z, 0, 0, 0, 0.12, r * 1.1, o.color ?? 0xffe0a0, 0); sparkBurst(x, groundHeight(x, z) + 0.5, z, 20, o.color ?? 0xffe9a0, 10, 0.45); }
  if (o.wolke) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; Particles.smoke.push(_setParticle(_particle(), x + Math.sin(a) * 0.8, groundHeight(x, z) + 0.3, z + Math.cos(a) * 0.8, Math.sin(a) * r * 1.5, 0.8, Math.cos(a) * r * 1.5, 0.6, o.wolke, ...(W.look ? W.look.dust : [0.8, 0.7, 0.55]), 0)); }
  if (o.brocken) spawnBurst(x, groundHeight(x, z) + 0.4, z, o.brocken, o.stein ?? 0x7a6248, 11, 0.6);
  G.shake = Math.max(G.shake, o.shake ?? 0.8);
}
function meteor(x, z, r, w) {
  Projectiles.list.push({ mode: 'meteor', kind: 'meteor', tx: x, tz: z, t: 0, T: 0.6, x, y: 30, z, w, dmg: 0, r, knock: 0, spin: 0 });
  warnFx(x, z, r, 0.6);
}
// Blitz vom Himmel
function himmelsblitz(x, z, farbe = 0x7fe9ff) {
  const y = groundHeight(x, z);
  for (let k = 0; k < 2; k++) beamFx([{ x: x + rand(-2.5, 2.5), y: y + 15, z: z + rand(-2.5, 2.5) }, { x: x + rand(-0.8, 0.8), y: y + 7, z: z + rand(-0.8, 0.8) }, { x, y: y + 0.1, z }], k ? 0xffffff : farbe);
  spawnSpark(x, y + 0.6, z, 0, 0, 0, 0.12, 5, farbe, 0); sparkBurst(x, y + 0.4, z, 12, farbe, 8, 0.4); ringFx(x, z, 4, farbe, 0.35, 0.1);
}
// Boss genau an einen Ort stellen
function boss(id, x, z, yaw) {
  const b = spawnBoss(id);
  b.x = b.px = x; b.z = b.pz = z; b.y = b.pvy = groundHeight(x, z); b.rot = b.vrot = b.pvrot = b.prot = yaw; b.speed = 0; b.atkCd = 1e9;
  b.hp = b.maxHp = 1e9;
  b.mesh.position.set(x, b.y, z);
  return b;
}
// Held fällt in T Bildern aus der Höhe H genau auf den Boden
function sturz(i, T, H) {
  const p = G.player, g = groundHeight(p.x, p.z), k = clamp((i + 1) / T, 0, 1);
  p.grounded = false; p.vy = (g + H * (1 - k * k) - p.y) * 60 + 0.4;
}
// Bogenflug des Helden: y über dem Boden nach Bild i (Sprungbild)
function hoehe(h) { const p = G.player; p.grounded = false; p.vy = (groundHeight(p.x, p.z) + h - p.y) * 60 + 0.4; }
const HEER = { skeleton: 100, darkKnight: 28, slime: 26, boar: 18 };
const viele = (n, M = HEER) => { const s = Object.values(M).reduce((a, b) => a + b, 0), o = {}; for (const k in M) o[k] = Math.round(M[k] * n / s); return o; };
const vorn = (S, f, r) => ({ x: Math.sin(S.a) * f - Math.cos(S.a) * r, z: Math.cos(S.a) * f + Math.sin(S.a) * r });

const SZENEN = {
  // ---------- Intro ----------
  // Einer gegen alle: Bruno von hinten, ein ganzes Heer rennt im Gegenlicht auf ihn zu
  s01: {
    frames: 98, hero: 'knight', karte: 'autumn', pre: 1.4, seed: 3, speed: () => 0.55,
    setup(S) { S.a = 0.82; ort(0, 0, S.a); heer({ skeleton: 390, darkKnight: 150, slime: 90, boar: 80, golem: 20, bigSlime: 26, shaman: 14 }, -40, 40, 11, 66, { speed: 1.5, yaw: S.a }); },
    cam(c, t, S) { const k = easeOut((t + 0.1) / 1.9); c.fov = 46; rel(c.position, S.a, mix(-5.4, -3.5, k), mix(-1.7, -1.05, k), mix(0.55, 0.85, k)); rel(S.ziel, S.a, 9, 0.3, mix(3.0, 2.5, k)); },
  },
  // ---------- Drop 1: Ritter ----------
  // Bruno stürzt mit erhobenem Schwert vom Himmel, schlägt vor der Kamera ein und fegt die Horde weg
  s06: {
    frames: 50, hero: 'knight', karte: 'hills', pre: 0.8, seed: 21, flug: 1.25, nah: 2.0,
    speed: (t) => (t < 0.41 ? 1 : t < 0.7 ? 0.38 : 0.6),
    setup(S) { ort(0, -2.6, 0); S.w = waffe('sword', 8); heer(viele(300), -16, 16, -24, 2, { x: 0, z: 0, speed: 0.12 }); G.player.y = G.player.py = groundHeight(0, 0) + 4.4; hoehe(4.4); },
    tick(S, t, i) {
      const p = G.player;
      if (i < 24) { p.z = mix(-2.2, 0, clamp((i + 1) / 24, 0, 1)); if (i < 0) hoehe(4.4); else sturz(i, 24, 4.4); }
      if (i === 13) geste('chop', 0);
      if (i === 24) { p.grounded = true; wucht(0, 0, 10, { flug: 1.2, shake: 1, wolke: 0.7, brocken: 22, color: 0xffc860 }); for (let k = 0; k < 3; k++) slashFx(0, 0, k * 2.1, 5, k ? 0xffe27a : 0xffffff); for (let k = 0; k < 10; k++) sparkBurst(Math.sin(k) * 2, groundHeight(0, 0) + 0.3, Math.cos(k) * 2, 6, 0xffd66a, 11, 0.45); }
    },
    cam(c, t, S) {
      const p = G.player, k = easeOut((t - 0.4) / 0.4), v = easeIn(t / 0.4);
      c.fov = mix(56, 52, k); boden(c.position, mix(1.5, 1.8, k), mix(3.4, 5.0, k), mix(0.45, 1.1, k));
      S.ziel.set(0, t < 0.4 ? p.y + mix(0.75, 1.15, v) : groundHeight(0, 0) + mix(1.15, 1.7, k), p.z); S.roll = mix(-0.14, 0.03, ease(t / 0.55));
    },
  },
  // Goldene Himmelshämmer kreisen, die Kamera kreist gegenläufig
  s07: {
    frames: 50, hero: 'knight', karte: 'hills', pre: 1.1, seed: 22, nah: 2.8, kegel: 1.2,
    setup(S) { ort(0, 0, 0); S.w = waffe('hammers', 8, { amount: 5, area: 0.15, damage: 9, duration: 0.2, speed: 0.5 }); horde(viele(330), 3.4, 24, { speed: 0.9 }); },
    tick(S, t, i) { lauf(0); if (i === -26 || i === -4 || i === 18) feuer(S.w); if (i === 0 || i === 24) wucht(G.player.x, G.player.z, 6.5, { flug: 1.2, shake: 0.7, color: 0xffd23f }); },
    cam(c, t, S) { const k = t / 0.8, a = mix(-0.9, 0.55, ease(k)), r = 6.2, p = G.player; c.fov = 54; c.position.set(p.x + Math.sin(a) * r, p.y + mix(4.8, 4.0, k), p.z + Math.cos(a) * r); S.ziel.set(p.x, p.y + 1.1, p.z); S.roll = mix(-0.12, 0.1, k); },
  },
  s08: {
    frames: 26, hero: 'knight', karte: 'hills', pre: 0.7, seed: 23, flug: 1.2,
    setup(S) { S.a = 2.6; ort(0, 0, S.a); const y = { yaw: S.a, speed: 1.3 }; S.w = waffe('lance', 8, { area: 0.9, damage: 20 }); S.L = heer({ skeleton: 44, darkKnight: 8 }, -1.6, 1.6, 3, 28, y); heer(viele(130), -24, -4.5, 5, 36, y); heer(viele(130), 4.5, 24, 5, 36, y); },
    tick(S, t, i) {
      if (i === -2) feuer(S.w);
      if (i === 0) { G.shake = 0.6; const s = Math.sin(S.a), c = Math.cos(S.a); S.L.forEach((e, k) => { if (!e.alive) return; const r = k % 2 ? 1 : -1; killEnemy(e, null, s * 0.6 - c * r, c * 0.6 + s * r); e.dyingT = 1.6; }); for (let k = 1; k < 9; k++) sparkBurst(s * k * 3, G.player.y + 1, c * k * 3, 10, 0xfff2c0, 8, 0.55); }
    },
    cam(c, t, S) { const k = easeOut(t / 0.4); c.fov = 58; rel(c.position, S.a, mix(-3.6, -2.7, k), 1.3, mix(2.0, 1.55, k)); rel(S.ziel, S.a, 9, -0.2, 1.9); },
  },
  // Ein Skelett fliegt in die Linse
  s09: {
    frames: 26, hero: 'knight', karte: 'hills', pre: 0.6, seed: 24, nah: 1.2,
    setup(S) { ort(0, 0, 0); S.w = waffe('sword', 8); heer(viele(150), -14, 14, -26, -2.2, { speed: 0.5 }); S.e = setze('skeleton', 0.35, 1.9, { speed: 0.01 }); S.e.keep = 1; S.f = [setze('skeleton', -1.6, 1.6, { speed: 0.01 }), setze('skeleton', 1.9, 1.0, { speed: 0.01 }), setze('slime', -0.9, 2.5, { speed: 0.01 }), setze('boar', 2.4, 2.2, { speed: 0.01 })]; S.f.forEach((e) => { e.keep = 1; }); },
    tick(S, t, i) {
      if (i === -5) geste('slash', 0);
      if (i === 0) {
        slashFx(0, 0, 0, 3.4, 0xffffff); G.shake = 0.5; sparkBurst(0.3, G.player.y + 1, 1.6, 24, 0xffe27a, 11, 0.4);
        const e = S.e; killEnemy(e, null, 0, 1); e.kvx = -0.5; e.kvz = 13.5; e.vy = 6.6; e.dyingT = 3; e.bumps = 9;
        S.f.forEach((o, k) => { killEnemy(o, null, k * 0.9 - 1.3, 0.5); o.dyingT = 2; });
      }
    },
    cam(c, t, S) { c.fov = 54; boden(c.position, 0.05, 6.6, 1.15); S.ziel.set(0, G.player.y + 1.35, 0); S.roll = mix(0, 0.12, t / 0.4); },
  },
  // ---------- Drop 1: Jägerin ----------
  // Lyra im Profil, von rechts rennt die Horde an, ein Pfeilgewitter fällt vom Himmel
  s10: {
    frames: 50, hero: 'archer', karte: 'autumn', pre: 1.2, seed: 31, flug: 1.15,
    setup(S) { S.a = 1.75; ort(0, 0, S.a); S.w = waffe('arrowRain', 8, { amount: 6, area: 0.3, damage: 8, duration: 0.6 }); S.b = waffe('longbow', 8, { amount: 3 }); heer(viele(320), -20, 9, 5.0, 42, { speed: 1.3, yaw: S.a, hp: 0.01 }); },
    tick(S, t, i) {
      if (i === -26 || i === -4 || i === 14) feuer(S.w);
      if (i === -18) G.player.model.userData.kay.anim.draw(0.3);
      if (i === 0 || i === 24) { geste('shoot', S.a); feuer(S.b); }
      for (const [f, r, k, R] of [[7.5, 1, 0, 4.2], [11, -4, 7, 4.2], [13, 4, 13, 4], [8.5, -2, 24, 5], [14, 1, 29, 5], [17, -7, 34, 5], [10, 5, 40, 4]]) if (i === k) {
        const v = vorn(S, f, r); wucht(v.x, v.z, R, { color: 0xb8ff8a, shake: 0.6, flug: 1.15 });
        for (let n = 0; n < 9; n++) { const x = v.x + rand(-R, R) * 0.8, z = v.z + rand(-R, R) * 0.8, y = groundHeight(x, z); beamFx([{ x: x + 0.8, y: y + 9, z: z + 0.4 }, { x, y, z }], n % 3 ? 0xd8ff9a : 0xffffff); }
      }
    },
    cam(c, t, S) { const k = ease(t / 0.8); c.fov = 50; rel(c.position, S.a, mix(-0.6, 0.5, k), mix(5.0, 4.2, k), mix(0.7, 1.05, k)); rel(S.ziel, S.a, mix(2.2, 2.7, k), 0, mix(2.0, 1.75, k)); S.roll = mix(0.07, -0.02, k); },
  },
  // ---------- Drop 1: Magier im Geistermoor ----------
  s11: {
    frames: 50, hero: 'mage', karte: 'moor', pre: 1.0, seed: 41,
    setup(S) { S.a = 2.83; ort(0, 0, S.a); S.w = waffe('meteor', 8); heer(viele(330), -26, 26, 5, 42, { speed: 0.7, yaw: S.a }); S.P = [[-5, 11, 0], [6, 14, 0.08], [-11, 17, 0.17], [2, 20, 0.25], [1.5, 9, 0.4], [9, 17, 0.46], [-7, 21, 0.52], [5, 10, 0.6], [-4, 13, 0.67], [13, 13, 0.75]]; },
    tick(S, t, i) {
      for (const m of S.P) {
        const v = vorn(S, m[1], m[0]), k = Math.round(m[2] * 60);
        if (i === k - 36) meteor(v.x, v.z, 4.4, S.w);
        if (i === k) wucht(v.x, v.z, 5.4, { feuer: true, shake: 0.85, flug: 1.2 });
      }
      if (i === -10 || i === 20) geste('raise', S.a);
    },
    cam(c, t, S) { const k = ease(t / 0.8); c.fov = 58; rel(c.position, S.a, mix(-4.2, -3.4, k), mix(1.7, 1.2, k), mix(0.7, 1.0, k)); rel(S.ziel, S.a, 9, -0.6, mix(3.7, 3.0, k)); },
  },
  // Gewitter: Die Kamera rast um Zappo herum, Blitze schlagen rundum ein
  s12: {
    frames: 50, hero: 'mage', karte: 'moor', pre: 0.9, seed: 42, kegel: 1.3,
    setup(S) { ort(0, 0, 0); S.w = waffe('lightning', 8, { amount: 5, bounces: 5, damage: 0.4 }); horde(viele(300), 3.4, 22, { speed: 0.4, hp: 0.9 }); },
    tick(S, t, i) {
      if (i >= -4 && i % 7 === 0) feuer(S.w);
      if (i === -4 || i === 20) geste('raise');
      if (i >= 0 && i % 4 === 0) { const a = i * 2.4, r = 5 + (i % 5) * 1.6, x = Math.sin(a) * r, z = Math.cos(a) * r; himmelsblitz(x, z, i % 8 ? 0x7fe9ff : 0xb08aff); wucht(x, z, 2.4, { color: 0x7fe9ff, shake: 0.45 }); }
      if (i === 0 || i === 24) { wucht(0, 0, 6.5, { color: 0x9fd8ff, shake: 0.9, flug: 1.15 }); }
    },
    cam(c, t, S) { const k = ease(t / 0.8), a = mix(1.4, 3.3, k), r = mix(4.6, 4.0, k); c.fov = 56; c.position.set(Math.sin(a) * r, G.player.y + mix(0.7, 1.2, k), Math.cos(a) * r); S.ziel.set(0, G.player.y + 1.55, 0); S.roll = mix(-0.12, 0.05, k); },
  },
  // Schwarzes Loch: Die Horde wird eingesogen, dann fliegt alles in die Luft
  s18: {
    frames: 98, hero: 'mage', karte: 'moor', pre: 0.8, seed: 43, flug: 1.3,
    setup(S) {
      S.a = 2.83; ort(-Math.sin(S.a) * 12, -Math.cos(S.a) * 12, S.a); S.w = waffe('vortex', 8);
      S.L = horde(viele(300), 3.2, 21, { x: 0, z: 0, speed: 0 }).map((e) => ({ e, a: Math.atan2(e.x, e.z), r: Math.hypot(e.x, e.z), r1: rand(1.6, 5.2), h1: rand(0.4, 5.6), v: rand(0.8, 1.25) }));
    },
    tick(S, t, i) {
      if (i === -30) {
        Projectiles.zones.push({ kind: 'vortex', x: 0, z: 0, r: 9.5, age: 0, life: 99, t: 999, interval: 999, w: S.w, dmg: 0 });
        Effects.add('disc', 0, 0, { color: 0x1a0630, dur: 3, r0: 7, r1: 12, op: 0.6 }); Effects.add('ring', 0, 0, { color: 0xc58bff, dur: 1.7, r0: 18, r1: 3, op: 0.9 });
      }
      if (i > -30 && i < 72) {
        const k = clamp((i + 30) / 102, 0, 1), K = k * k;
        if (i % 14 === 0) geste('cast', S.a);
        for (const o of S.L) {
          const e = o.e; if (!e.alive) continue;
          o.r += (o.r1 - o.r) * (0.004 + 0.075 * K) * o.v; o.a += (0.004 + 0.13 * K * Math.min(1.6, 5 / o.r)) * o.v;
          e.x = Math.sin(o.a) * o.r; e.z = Math.cos(o.a) * o.r;
          const h = o.h1 * smoothstep(11, 3.5, o.r) * smoothstep(0.1, 0.8, k);
          e.ay = Math.max(0.001, h); e.avy = 0; if (h > 0.2) e.spin += 0.05 + 0.2 * K;
        }
        for (let n = 0; n < 2; n++) { const a = Math.random() * TAU, r = rand(7, 12); spawnSpark(Math.sin(a) * r, groundHeight(0, 0) + rand(0.5, 5), Math.cos(a) * r, -Math.sin(a) * 18 + Math.cos(a) * 9, 0, -Math.cos(a) * 18 - Math.sin(a) * 9, 0.45, rand(0.5, 1.2), n ? 0xc58bff : 0x8fb4ff, 0); }
        spawnSpark(0, groundHeight(0, 0) + 2.6, 0, 0, 0, 0, 0.1, 5 + 5 * K + Math.random(), 0x7a3ad0, 0);
        G.shake = Math.max(G.shake, 0.15 + 0.5 * K);
      }
      if (i === 72) {
        for (const zn of Projectiles.zones) zn.life = 0;
        for (const o of S.L) if (o.e.alive) o.e.yOff = o.e.ay;
        wucht(0, 0, 17, { feuer: 0xb06aff, kern: 0xffffff, color: 0xe7cfff, flug: 1.7, shake: 1 });
        for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; feuerball(Math.sin(a) * 5, Math.cos(a) * 5, 4, 0xc58bff, 0xffffff, 1.5); ringFx(0, 0, 8 + k * 3, 0xe7cfff, 0.35 + k * 0.05, 0.1); }
      }
    },
    cam(c, t, S) { const k = ease(t / 1.2), b = easeOut((t - 1.2) / 0.4); c.fov = mix(56, 50, k) + 12 * b; rel(c.position, S.a, mix(-6.2, -4.6, k) - 1.0 * b, mix(2.6, 1.0, k), mix(3.8, 3.1, k)); boden(S.ziel, 0, 0, mix(1.4, 2.6, k)); S.roll = mix(0.08, -0.05, k); },
  },
  // ---------- Drop 1: Ninja im Schnee ----------
  s13: {
    frames: 50, hero: 'ninja', karte: 'frost', pre: 0.9, seed: 51, flug: 1.1, nah: 2.0, kegel: 1.15, brocken: 0.08, nahKram: 3.8,
    setup(S) { ort(0, -16, 0); S.w = waffe('dragonBlade', 8); heer(viele(260), -11, 11, 5, 46, { speed: 0.5 }); },
    tick(S, t, i) {
      lauf(0);
      if (i === 0 || i === 24) { sprint(); G.shake = 0.6; const p = G.player; sparkBurst(p.x, p.y + 0.8, p.z + 1, 26, 0xff7a3a, 10, 0.5); ringFx(p.x, p.z, 5, 0xff6a3a, 0.35, 0.1); }
      const p = G.player;
      if (i >= -10) { const L = []; Grid.query(p.x, p.z + 1.0, 2.4, (e) => { if (e.alive) L.push(e); }); for (const e of L) { killEnemy(e, null, (e.x - p.x) || 0.4, 0.5); e.dyingT = 1.5; sparkBurst(e.x, e.y + 0.8, e.z, 4, 0xff8a3a, 8, 0.45); } if (i % 4 === 0) slashFx(p.x, p.z + 0.6, rand(-1, 1), 2.7, i % 8 ? 0xff3a1a : 0xffd0a0); }
      for (let n = 0; n < 2; n++) spawnSpark(p.x + rand(-0.4, 0.4), p.y + rand(0.2, 1.3), p.z - 0.3, rand(-0.5, 0.5), rand(0, 1), -2, 0.35, rand(0.3, 0.7), n ? 0xff5a1a : 0xffb050, -1);
    },
    cam(c, t, S) { const k = ease(t / 0.8); c.fov = mix(64, 70, k); rel(c.position, 0, mix(-3.9, -3.0, k), mix(1.6, -1.1, k), mix(1.9, 1.25, k)); rel(S.ziel, 0, 4.5, 0, 1.25); S.roll = mix(0.14, -0.08, k); },
  },
  s14: {
    frames: 26, hero: 'ninja', karte: 'frost', pre: 0.7, seed: 52, nah: 2.2,
    setup(S) { ort(0, 0, 0.3); S.w = waffe('shuriken', 8, { amount: 6, area: 0.6, damage: 9, speed: 0.6 }); S.k = waffe('kunai', 8, { amount: 7, damage: 9 }); horde(viele(230), 2.6, 16, { speed: 0.6 }); },
    tick(S, t, i) {
      hoehe(2.3 - 5.5 * Math.pow((i - 6) / 60, 2));
      if (i === -3 || i === 6 || i === 14) feuer(S.k);
      if (i === -6 || i === 9) feuer(S.w);
      if (i === -2) geste('spin', 0.3);
      if (i === 0) { wucht(0, 0, 5, { color: 0xbfe9ff, shake: 0.6 }); for (let k = 0; k < 9; k++) { const a = 2.2 + k / 9 * 4.0, y = G.player.y + 0.9; beamFx([{ x: Math.sin(a) * 1.2, y, z: Math.cos(a) * 1.2 }, { x: Math.sin(a) * 12, y: y - 2, z: Math.cos(a) * 12 }], k % 2 ? 0xffb020 : 0x9fd8ff); } }
    },
    cam(c, t, S) { const k = t / 0.4, a = mix(0.9, 0.2, k); c.fov = 56; c.position.set(Math.sin(a) * 4.1, groundHeight(0, 0) + 0.8, Math.cos(a) * 4.1); S.ziel.set(0, G.player.y + 0.55, 0); S.roll = mix(0.2, 0.05, k); },
  },
  s15: {
    frames: 26, hero: 'ninja', karte: 'frost', pre: 0.9, seed: 53, flug: 1.25, kegel: 1.3,
    setup(S) { ort(0, 0, 0); S.w = waffe('kusarigama', 8, { amount: 2, area: 0.1, damage: 9 }); horde(viele(260), 2.4, 17, { speed: 0.5 }); },
    tick(S, t, i) { if (i === -8 || i === 8) feuer(S.w); if (i === 0) wucht(0, 0, 6.5, { color: 0x7fb4ff, shake: 0.8, scheibe: 0.08 }); if ((i + 3) % 9 === 0) geste('spin'); if (i >= 0 && i % 5 === 0) slashFx(0, 0, i * 0.9, 3.2, 0xffffff); },
    cam(c, t, S) { const k = t / 0.4, a = mix(-0.7, 0.3, k); c.fov = 56; c.position.set(Math.sin(a) * 4.9, groundHeight(0, 0) + mix(2.6, 1.6, k), Math.cos(a) * 4.9); S.ziel.set(0, G.player.y + 1.0, 0); S.roll = -0.12; },
  },
  // ---------- Drop 1: Zwerg ----------
  // Grumbel geht seelenruhig auf die Kamera zu, hinter ihm fliegt alles in die Luft
  s16: {
    frames: 50, hero: 'dwarf', karte: 'autumn', pre: 1.0, seed: 61, flug: 1.25,
    setup(S) { S.a = 0.4; ort(0, 0, S.a); S.w = waffe('bombs', 8); heer(viele(300), -20, 20, -40, -5, { speed: 0.45, yaw: S.a }); S.P = [[-3.4, -7, 0], [4, -9, 0.02], [-8, -11, 0.1], [8, -14, 0.16], [0, -15, 0.24], [-4.5, -9, 0.4], [4.5, -7, 0.4], [-11, -15, 0.45], [11, -17, 0.5], [1, -19, 0.55], [-6, -21, 0.62], [6, -22, 0.7]]; },
    tick(S, t, i) {
      const p = G.player; lauf(S.a); const v = Math.hypot(p.vx, p.vz), m = 2.2; if (v > m) { p.vx *= m / v; p.vz *= m / v; }
      const s = Math.sin(S.a), c = Math.cos(S.a);
      for (const b of S.P) if (i === Math.round(b[2] * 60)) wucht(p.x + s * b[1] - c * b[0], p.z + c * b[1] + s * b[0], 5, { feuer: true, flug: 1.3, shake: 0.7 });
    },
    cam(c, t, S) { const k = t / 0.8; c.fov = 42; rel(c.position, S.a, mix(4.8, 4.3, k), 0.55, 0.7); rel(S.ziel, S.a, 0, -0.1, mix(1.75, 1.6, k)); },
  },
  // Grumbel spaltet die Erde: Glut bricht im Kreis auf
  s17: {
    frames: 50, hero: 'dwarf', karte: 'hills', pre: 0.9, seed: 62, flug: 1.2, kegel: 1.3, nahKram: 4.2, speed: (t) => (t < 0.05 ? 1 : t < 0.36 ? 0.5 : 0.8),
    setup(S) { ort(0, 0, 0); S.w = waffe('quake', 8, { area: 0.6, damage: 0 }); horde(viele(330), 2.6, 21, { speed: 0.3 }); },
    tick(S, t, i) {
      if (i === -9) geste('chop', 0);
      if (i === 0) { feuer(S.w); wucht(0, 0, 8, { color: 0xff7a2a, shake: 1, wolke: 0.6, brocken: 24 }); }
      if (i >= 0 && i < 24 && i % 3 === 0) for (let k = 0; k < 7; k++) { const a = k / 7 * TAU + 0.3, r = 1.5 + i * 0.35, x = Math.sin(a) * r, z = Math.cos(a) * r; spawnSpark(x, groundHeight(x, z) + 0.3, z, 0, rand(3, 7), 0, 0.5, 1.3, k % 2 ? 0xff5a10 : 0xffa030, 6); }
      if (i === 24) { wucht(0, 0, 15, { color: 0xff6a2a, flug: 1.2, shake: 1 }); for (let k = 0; k < 9; k++) feuerball(Math.sin(k / 9 * TAU) * 8, Math.cos(k / 9 * TAU) * 8, 3.2); }
    },
    cam(c, t, S) { const k = easeOut(t / 0.8), a = mix(-0.5, 0.35, k), r = mix(3.6, 6.4, k); c.fov = 58; c.position.set(Math.sin(a) * r, G.player.y + mix(0.6, 1.9, k), Math.cos(a) * r); S.ziel.set(0, G.player.y + mix(1.0, 1.8, k), 0); S.roll = mix(0.1, -0.03, k); },
  },
  // ---------- Pause: Schatzkobold ----------
  // Erst lacht er in die Kamera, dann rennt er mit dem Sack davon, Bruno und die halbe Welt hinterher
  s19: {
    frames: 98, hero: 'knight', karte: 'hills', pre: 0.7, seed: 81, nah: 1.6, kegel: 0, beute: 1, held: (S) => S.k,
    setup(S) {
      ort(0.4, -7.5, 0); S.w = waffe('sword', 8);
      const e = S.k = setze('treasure', 0, 0, {}); e.keep = 1; e.scale = 1.3; e.healT = 999; e.mode = TR_LAUGH; e.modeT = 999; e.cdx = 1; e.cdz = 40; e.trailT = -1; G.loot = e;
      Treasure.steer = function (o) {
        this.mx = this.mz = this.sp = 0; this.face = S.lauf ? 0 : Math.sin(G.time * 3) * 0.2 - 0.1;
        if (Math.random() < 0.25) spawnSpark(o.x + rand(-0.6, 0.6), o.y + rand(0.6, 1.9), o.z + rand(-0.5, 0.5), 0, 0.6, 0, 0.5, 0.25, 0xffe27a, 1.5);
        if (S.lauf) { const w = Math.sin(G.time * 5.5) * 0.35; this.mx = Math.sin(w); this.mz = Math.cos(w); this.sp = 7.2; this.face = w; }
        return true;
      };
    },
    tick(S, t, i) {
      const p = G.player, e = S.k;
      if (i === 48) {
        S.lauf = true; e.mode = TR_RUN; e.modeT = 999; e.x = e.px = 0; e.z = e.pz = -14; p.x = p.px = -1.5; p.z = p.pz = -16.6;
        heer(viele(190), -9, 9, -17, -1.6, { x: 0, z: -17.6, speed: 0 }).forEach((o) => { o.speed = rand(6.6, 7.8); });
      }
      if (i >= 48) { lauf(0); { const v = Math.hypot(p.vx, p.vz); if (v > 7.3) { p.vx *= 7.3 / v; p.vz *= 7.3 / v; } p.x += (-1.5 + Math.sin(t * 9) * 0.2 - p.x) * 0.2; } if (i % 16 === 0) geste('slash', 0); if (i % 5 === 0) { dropCoins(e.x, e.z - 0.4, 2); sparkBurst(e.x, e.y + 1.4, e.z - 0.3, 4, 0xffd23f, 4, 0.3); } }
    },
    cam(c, t, S) {
      const e = S.k;
      if (t < 0.8 - 1e-4) { const k = t / 0.8; c.fov = 42; boden(c.position, mix(1.0, 0.5, k), mix(4.3, 3.7, k), mix(0.8, 1.0, k)); S.ziel.set(0.1, e.y + 1.28, 0); S.roll = mix(-0.1, 0.1, k); } else {
        const k = (t - 0.8) / 0.8; c.fov = 50; c.position.set(mix(1.3, 0.3, ease(k)), groundHeight(e.x, e.z) + mix(0.8, 1.5, k), e.z + mix(3.6, 4.1, k)); S.ziel.set(e.x * 0.5 - 0.35, e.y + 1.2, e.z - 0.6); S.roll = Math.sin(t * 13) * 0.05;
      }
    },
  },
  // Erwischt! Der Sack platzt, es regnet Gold
  s20: {
    frames: 50, hero: 'knight', karte: 'hills', pre: 0.6, seed: 82, nah: 1.5, kegel: 0, beute: 1, nahKram: 1.0, speed: (t) => (t < 0.06 ? 1 : 0.55),
    setup(S) { ort(-1.7, -0.7, 0.6); S.w = waffe('sword', 8); const e = S.k = setze('treasure', 0, 0, {}); e.keep = 1; e.scale = 1.3; e.healT = 999; e.mode = TR_LAUGH; e.modeT = 999; e.cdx = 1; e.cdz = 300; e.trailT = -1; G.loot = e; S.y = e.y; Treasure.steer = function () { this.mx = this.mz = this.sp = 0; this.face = 0.2; return true; }; },
    tick(S, t, i) {
      if (i === -7) geste('chop', 0.9);
      if (i === 22) G.player.model.userData.kay.anim.cheer(1);
      if (i === 0) {
        const e = S.k; killEnemy(e, null, 0.35, 0.8); e.dyingT = 2.4; e.vy = 10; e.kvx = 3.6; e.kvz = 1.2;
        G.shake = 0.8; slashFx(0, 0, 0, 3.2, 0xfff1b0); ringFx(0, 0, 8, 0xffd23f, 0.6, 0.1); spawnSpark(0, S.y + 1, 0, 0, 0, 0, 0.14, 6, 0xffd23f, 0); sparkBurst(0, S.y + 1, 0, 60, 0xffd23f, 11, 0.5);
      }
      for (const c of Pickups.coins) { c.att = false; if (!c.neu) { c.neu = 1; const a = Math.random() * TAU, v = Math.sqrt(Math.random()) * 5.5; c.vx = Math.sin(a) * v; c.vz = Math.cos(a) * v; c.vy = rand(7, 16); } }
      if (i >= 0 && i < 36) for (let n = 0; n < 3; n++) dropCoins(rand(-0.4, 0.4), rand(-0.4, 0.4), 3);
    },
    cam(c, t, S) { const k = easeOut(t / 0.8); c.fov = mix(48, 56, k); boden(c.position, mix(1.7, 0.9, k), mix(4.4, 5.4, k), mix(0.9, 0.6, k)); S.ziel.set(-0.3, S.y + mix(1.2, 2.1, k), 0); S.roll = mix(0.08, -0.03, k); },
  },
  // Legendäre Belohnung: das echte Kartenbild des Spiels
  s21: {
    frames: 26, hero: 'knight', karte: 'autumn', pre: 0.62, seed: 90, hud: 'voll',
    setup(S) { ort(0, 0, 0); G.gold = 1240; G.level = 24; G.kills = 3127; for (const id of ['sword', 'hammers', 'lance']) waffe(id, 8); heer(viele(160), -16, 16, 6, 34, {}); },
    tick(S, t, i) { if (i === -34) openChoice('chest', 4); },
  },
  // ---------- Drop 2: die Bosse ----------
  // Der Schleimkönig fällt vom Himmel
  s22: {
    frames: 74, hero: 'knight', karte: 'hills', pre: 0.9, seed: 101, flug: 1.3, kegel: 0, nah: 2.2,
    setup(S) { S.a = 0; ort(0, 0, 0); S.w = waffe('sword', 8); heer({ slime: 90, bigSlime: 16, skeleton: 60 }, -15, 15, 5, 26, { speed: 0.12 }); },
    tick(S, t, i) {
      if (i === -14) warnFx(0, 10.5, 6, 0.65);
      if (i === -9) { S.b = boss('slimeKing', 0, 10.5, Math.PI); G.shake = 0; }
      if (i < 24) G.shake = Math.max(0, i) / 24 * 0.25;
      if (i === 24) { wucht(0, 10.5, 10, { flug: 1.35, shake: 1, color: 0x9dff7a, wolke: 1.5, brocken: 30, stein: 0x5ad04a }); ringFx(0, 10.5, 18, 0xd8ffb0, 0.6, 0.1); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; spawnBurst(Math.sin(a) * 3, S.b.y + 0.6, 10.5 + Math.cos(a) * 3, 5, 0x6be04a, 11, 0.7); } }
      if (i > 24 && i < 60) G.shake = Math.max(G.shake, 0.3);
    },
    cam(c, t, S) { const k = easeOut((t - 0.4) / 0.8), v = t < 0.4 ? t / 0.4 : 1; c.fov = mix(60, 48, k); rel(c.position, 0, mix(-3.4, -1.6, k), mix(1.5, 2.1, k), mix(0.55, 0.9, k)); S.ziel.set(0, groundHeight(0, 10) + mix(mix(7.5, 3.4, easeIn(v)), 2.9, k), 10.5); S.roll = mix(0.06, -0.03, k); },
  },
  // Der Golemfürst bricht aus dem Eis
  s23: {
    frames: 74, hero: 'dwarf', karte: 'frost', pre: 0.9, seed: 102, flug: 1.3, kegel: 0, nah: 2.2,
    setup(S) { S.a = 0.5; ort(0, 0, S.a); S.v = vorn(S, 9, 0); S.w = waffe('quake', 8); heer(viele(150), -16, 16, 5, 30, { speed: 0.1, yaw: S.a }); },
    tick(S, t, i) {
      const { x, z } = S.v;
      if (i === -12) { S.b = boss('golemLord', x, z, S.a + Math.PI); G.shake = 0; }
      if (i >= -12 && i < 48) { G.shake = Math.max(G.shake, 0.42); if (i % 3 === 0) { spawnBurst(x + rand(-2, 2), groundHeight(x, z) + 0.4, z + rand(-2, 2), 7, i % 2 ? 0x8a8e97 : 0xe8f2ff, 9, 0.7); smokeBurst(x + rand(-2, 2), groundHeight(x, z) + 0.5, z + rand(-2, 2), 2, 0xdfe9f5, 1.6, 4); } }
      if (i === 0) wucht(x, z, 6, { color: 0xcfe9ff, flug: 1.2, shake: 0.9, brocken: 30, stein: 0x8a8e97 });
      if (i === 48) { wucht(x, z, 13, { color: 0xcfe9ff, flug: 1.35, shake: 1, wolke: 1.6, brocken: 40, stein: 0xa8b4c4 }); ringFx(x, z, 20, 0xffffff, 0.6, 0.1); if (S.b) { S.b.state = 'slam'; S.b.stateT = 0.35; S.b.sx = S.b.tx = x; S.b.sz = S.b.tz = z; } }
    },
    cam(c, t, S) { const k = ease(t / 1.2), h = easeOut((t - 0.8) / 0.4); c.fov = mix(52, 46, k); rel(c.position, S.a, mix(2.2, 3.4, k), mix(3.6, 1.6, k), mix(0.6, 0.45, k)); S.ziel.set(S.v.x, groundHeight(S.v.x, S.v.z) + mix(1.6, 3.4, k), S.v.z); S.roll = mix(-0.08, 0.05, k) + h * 0.02; },
  },
  // Hexe Morla erscheint vor dem Mond
  s24: {
    frames: 50, hero: 'ninja', karte: 'moor', pre: 0.9, seed: 103, kegel: 0, nah: 1.6,
    setup(S) { S.a = 2.83; ort(0, 0, S.a); S.v = vorn(S, 7, 0); S.w = waffe('shuriken', 8); heer({ skeleton: 80, ghost: 26, wisp: 26 }, -18, 18, 11, 34, { speed: 0.2, yaw: S.a }); },
    tick(S, t, i) {
      const { x, z } = S.v, y = groundHeight(x, z);
      if (i === -3) { S.b = boss('witch', x, z, S.a + Math.PI); S.b.speed = 0; }
      if (i === 0) { G.shake = 0.7; smokeBurst(x, y + 1.5, z, 20, 0x7a3ad0, 2.4, 6); spawnSpark(x, y + 2.4, z, 0, 0, 0, 0.16, 7, 0xb06aff, 0); sparkBurst(x, y + 2, z, 50, 0xc58bff, 10, 0.5); ringFx(x, z, 12, 0xc58bff, 0.6, 0.1); }
      if (i === 20) { startBossAttack(S.b); G.shake = 0.5; }
      if (i >= 14 && i % 3 === 0) for (let k = 0; k < 3; k++) { const a = k * 2.1 + i * 0.12, r = 3.2; spawnSpark(x + Math.sin(a) * r, y + 1 + k, z + Math.cos(a) * r, -Math.sin(a) * 5, 2.5, -Math.cos(a) * 5, 0.5, 0.9, k % 2 ? 0x9dff5a : 0xc58bff, -1); }
    },
    cam(c, t, S) { const k = easeOut(t / 0.8); c.fov = mix(54, 44, k); rel(c.position, S.a, mix(0.8, 2.3, k), mix(1.6, 0.9, k), mix(0.5, 0.8, k)); S.ziel.set(S.v.x, groundHeight(S.v.x, S.v.z) + mix(2.4, 2.9, k), S.v.z); S.roll = mix(0.1, -0.04, k); },
  },
  // Echtes Spielbild mit allen Anzeigen: Arschtritt-Serie x1000
  s25: {
    frames: 98, hero: 'knight', karte: 'autumn', pre: 2.2, seed: 104, hud: 'voll', flug: 0,
    setup(S) {
      ort(0, 0, 0.5); G.time = 612; G.gold = 2380; G.goldEarned = 2380; G.kills = 6207; G.comboKills = 6207; G.level = 31;
      for (const id of ['sword', 'hammers', 'lance', 'shieldThrow']) { const w = waffe(id, 8, { damage: 6, amount: 1 }); w.timer = 0; }
      horde(viele(330), 4, 26, { speed: 1.0, hp: 0.5 }); G.combo = 940; G.comboT = G.time;
    },
    tick(S, t, i) {
      lauf(0.5 + Math.sin(t * 1.6) * 0.5); G.camYawT = G.camYaw = 0.5 + Math.PI;
      for (const w of G.weapons) if (w.timer > 100) w.timer = 0.2;
      const n = G.kills - G.comboKills;
      if (i < 48 && G.combo + n > 996) { G.comboKills = G.kills; G.combo = 996; G.comboT = G.time; }
      if (i === 48) { G.combo = 990; G.comboT = G.time; const p = G.player; wucht(p.x, p.z, 7.5, { shake: 0.8, flug: 1.1 }); }
      if (i > -100 && i % 6 === 0 && G.enemies.length < 330) horde(viele(26), 15, 24, { speed: 1.2, hp: 0.5 });
    },
  },
  // Der Große Rummser stürzt vom Himmel
  s34: {
    frames: 98, hero: 'knight', karte: 'moor', pre: 0.9, seed: 134, flug: 1.45, kegel: 0, nah: 2.0,
    setup(S) { S.a = 2.83; ort(0, 0, S.a); S.v = vorn(S, 12, 0); S.w = waffe('sword', 8); heer(viele(330), -22, 22, 4.5, 34, { speed: 0.12, yaw: S.a }); },
    tick(S, t, i) {
      const { x, z } = S.v, y = groundHeight(x, z), p = G.player;
      if (i === 0) warnFx(x, z, 9, 0.8);
      if (i >= 0 && i < 48) { G.shake = 0.12 + i / 48 * 0.4; if (i % 2 === 0) { const h = Math.max(1, 34 * (1 - (i - 6) / 42)); spawnSpark(x + rand(-1, 1), y + h, z + rand(-1, 1), 0, 6, 0, 0.5, rand(2.2, 3.6), i % 4 ? 0xff4a10 : 0xffa040, 0); spawnSpark(x, y + h + 2, z, rand(-1, 1), 9, rand(-1, 1), 0.7, 2.4, 0xff2a08, 0); } }
      if (i === 15) { S.b = boss('finalBoss', x, z, S.a + Math.PI); }
      if (i === 48) {
        wucht(x, z, 16, { feuer: true, flug: 1.3, shake: 1, wolke: 1.9, brocken: 60 });
        for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; feuerball(x + Math.sin(a) * 6, z + Math.cos(a) * 6, 4.2); }
        for (let k = 1; k < 4; k++) ringFx(x, z, 9 * k, k % 2 ? 0xffb050 : 0xffffff, 0.45 + k * 0.1, 0.1);
      }
      if (i > 48) { G.shake = Math.max(G.shake, 0.5); if (i < 66) { p.x -= Math.sin(S.a) * 0.055; p.z -= Math.cos(S.a) * 0.055; } if (i % 5 === 0) { const a = Math.random() * TAU, r = rand(3, 8); spawnSpark(x + Math.sin(a) * r, y + 0.3, z + Math.cos(a) * r, 0, 7, 0, 0.7, 1.2, 0xff6a1a, 2); } }
      if (i === 60 && S.b) { S.b.state = 'burst'; S.b.stateT = 0; S.b.waves = 0; S.b.emitT = 0; }
    },
    cam(c, t, S) {
      const v = easeIn(t / 0.8), k = easeOut((t - 0.8) / 0.8); c.fov = mix(56, 50, k); rel(c.position, S.a, mix(-3.6, -3.0, k), mix(-1.7, -1.3, k), mix(0.45, 0.75, k), { x: 0, z: 0, y: groundHeight(0, 0) });
      S.ziel.set(S.v.x, groundHeight(S.v.x, S.v.z) + (t < 0.8 ? mix(11, 5.2, v) : mix(5.2, 4.4, k)), S.v.z); S.roll = mix(-0.05, 0.04, k);
    },
  },
  // Alles steht fast still: Bruno springt dem Endboss entgegen, die Kamera kreist
  s35: {
    frames: 98, hero: 'knight', karte: 'moor', pre: 1.3, seed: 135, flug: 1.2, kegel: 0, nah: 1.6, shake: 0.12,
    speed: (t) => (t < -0.01 ? 1 : t < 1.2 ? 0.045 : 0.5),
    setup(S) {
      S.a = 2.83; ort(0, 0, S.a); S.v = vorn(S, 6.2, 0); S.w = waffe('sword', 8); S.b = boss('finalBoss', S.v.x, S.v.z, S.a + Math.PI); S.b.introT = 9;
      heer(viele(230), -18, 18, 3, 30, { speed: 0.1, yaw: S.a });
    },
    tick(S, t, i) {
      const p = G.player, { x, z } = S.v, y = groundHeight(x, z);
      if (i < 0) { const k = clamp((i + 34) / 34, 0, 1); p.x = Math.sin(S.a) * mix(-3.5, 1.7, k); p.z = Math.cos(S.a) * mix(-3.5, 1.7, k); if (i > -34) hoehe(4.6 * Math.sin(k * 1.45)); }
      else if (i < 72) { p.grounded = false; p.vy = 0.3; } else if (i === 72) p.vy = -2;
      if (i === -12) geste('chop', S.a);
      if (i === -30) { S.b.state = 'slam'; S.b.stateT = 0; S.b.sx = S.b.tx = x; S.b.sz = S.b.tz = z; S.b.waves = 0; }
      if (i >= -30 && i < 0) S.b.stateT = Math.min(S.b.stateT, 0.42);
      if (i === -17) wucht(x, z, 13, { flug: 1.35, shake: 0.2, brocken: 40, feuer: true });
      if (i === -4) { for (let k = 0; k < 9; k++) { const a = k / 9 * TAU; feuerball(x + Math.sin(a) * 6.5, z + Math.cos(a) * 6.5, 3.4); } sparkBurst(p.x, p.y + 1.8, p.z, 40, 0xffe27a, 8, 0.4); }
      if (i === 0) S.p0 = { x: p.x, z: p.z };
      if (i >= -10) { const s = Math.sin(S.a), c = Math.cos(S.a); spawnSpark(p.x + s * 0.4 + rand(-0.15, 0.15), p.y + 2.2 + rand(-0.2, 0.3), p.z + c * 0.4 + rand(-0.15, 0.15), 0, 0.2, 0, 0.03, 1.6, 0xffc040, 0); }
    },
    cam(c, t, S) {
      const k = ease((t + 0.05) / 1.35), b = easeIn((t - 1.1) / 0.45), a = S.a + mix(2.0, 0.55, k) + Math.PI * 0, r = mix(6.6, 5.2, k) - b * 1.4, m = vorn(S, 3.0, 0);
      c.fov = mix(56, 50, k); c.position.set(m.x + Math.sin(a) * r, groundHeight(0, 0) + mix(2.2, 5.4, k), m.z + Math.cos(a) * r); S.ziel.set(m.x, groundHeight(0, 0) + mix(4.4, 4.9, k), m.z); S.roll = mix(0.16, -0.08, k);
    },
  },
  // Schlussbild hinter dem Schriftzug: alle fünf Helden
  logo: {
    frames: 146, menu: true, karte: 'autumn', pre: 1.5, seed: 200,
    setup(S) { S.y = groundHeight(0, 0); for (const h of Object.values(Menu.heroes)) h.userData.cheerT = 99; },
    tick(S, t, i) { if (i === 22) Object.values(Menu.heroes).forEach((h) => { h.userData.cheerT = 0; }); },
    cam(c, t, S) { const k = easeOut(t / 2.4); c.fov = mix(44, 40, k); c.position.set(mix(-0.8, 0.2, k), S.y + mix(0.75, 0.95, k), mix(7.2, 8.4, k)); S.ziel.set(0, S.y + mix(2.4, 2.65, k), 0); S.roll = mix(0.03, 0, k); },
  },
};
// ---------- Stakkato: acht Schnitte zu je 0,2 s ----------
const kurz = (o) => Object.assign({ frames: 14, pre: 0.7, flug: 1.25 }, o);
SZENEN.k1 = kurz({ hero: 'knight', karte: 'hills', seed: 111, nah: 1.8,
  setup(S) { ort(0, 0, 0); S.w = waffe('sword', 8); horde(viele(260), 2.0, 18, { speed: 0.5 }); },
  tick(S, t, i) { if (i === -6) geste('spin', 0); if (i === 0) { wucht(0, 0, 7, { color: 0xffd23f, shake: 1 }); for (let k = 0; k < 4; k++) slashFx(0, 0, k * 1.57, 3.4, k % 2 ? 0xffffff : 0xffd23f); } },
  cam(c, t, S) { const k = t / 0.2; c.fov = 60; boden(c.position, mix(-1.2, 0.2, k), 3.3, 0.7); S.ziel.set(0, G.player.y + 1.15, 0); S.roll = mix(-0.2, 0.1, k); } });
SZENEN.k2 = kurz({ hero: 'archer', karte: 'autumn', seed: 112, nah: 1.8,
  setup(S) { S.a = 0.5; ort(0, 0, S.a); S.w = waffe('longbow', 8, { amount: 5 }); heer(viele(200), -16, 16, -30, -3, { yaw: S.a, speed: 1.2 }); },
  tick(S, t, i) { if (i === -24) G.player.model.userData.kay.anim.draw(0.4); if (i === 1) { geste('shoot', S.a); feuer(S.w); const q = (f, r, h) => { const v = rel(new THREE.Vector3(), S.a, f, r, h); return { x: v.x, y: v.y, z: v.z }; }; for (let k = -2; k < 3; k++) beamFx([q(0.7, 0, 1.2), q(6, k * 1.3, 1.5 + Math.abs(k) * 0.2)], k ? 0xffd23f : 0xffffff); G.shake = 0.7; const v = vorn(S, -8, 2); wucht(v.x, v.z, 7, { feuer: true, shake: 0.8 }); } },
  cam(c, t, S) { const k = t / 0.2; c.fov = 44; rel(c.position, S.a, mix(3.2, 2.7, k), 0.7, 0.9); rel(S.ziel, S.a, 0, 0, 1.25); S.roll = mix(0.12, -0.04, k); } });
SZENEN.k3 = kurz({ hero: 'mage', karte: 'moor', seed: 113, nah: 1.8,
  setup(S) { S.a = 5.9; ort(0, 0, S.a); S.w = waffe('fireball', 8, { amount: 3 }); heer(viele(230), -18, 18, -34, -4, { yaw: S.a, speed: 0.6 }); },
  tick(S, t, i) { if (i === -8) geste('cast', S.a); if (i === 0) { for (const [f, r, R] of [[-7, -4, 5], [-9, 4, 5], [-14, 0, 7]]) { const v = vorn(S, f, r); wucht(v.x, v.z, R, { feuer: true, shake: 1, flug: 1.3 }); } } if (i === 6) { const v = vorn(S, -10, -9); wucht(v.x, v.z, 6, { feuer: 0x9a4aff, kern: 0xe0c0ff }); } },
  cam(c, t, S) { const k = t / 0.2; c.fov = 48; rel(c.position, S.a, mix(3.9, 3.2, k), mix(-1.4, -0.6, k), 0.6); rel(S.ziel, S.a, 0, 0.2, 1.5); S.roll = mix(-0.14, 0.05, k); } });
SZENEN.k4 = kurz({ hero: 'ninja', karte: 'frost', seed: 114, nah: 1.6, kegel: 1.2,
  setup(S) { ort(-5, 0, 1.57); S.w = waffe('shuriken', 8, { amount: 5 }); heer(viele(240), -7, 14, -8, 12, { x: 0, z: 0, yaw: 1.57, speed: 0.2 }); },
  tick(S, t, i) { const p = G.player; lauf(1.57); if (i === -1) sprint(); if (i >= -3) { const L = []; Grid.query(p.x + 0.8, p.z, 2.6, (e) => { if (e.alive) L.push(e); }); for (const e of L) { killEnemy(e, null, 0.6, (e.z - p.z) || 0.3); e.dyingT = 1.4; } slashFx(p.x, p.z, i * 0.7, 2.6, i % 2 ? 0xbfe9ff : 0xffffff); G.shake = 0.6; } },
  cam(c, t, S) { c.fov = 56; c.position.set(G.player.x * 0.55 + 1.0, G.player.y + 1.0, 4.4); S.ziel.set(G.player.x + 0.5, G.player.y + 0.95, G.player.z); S.roll = -0.12; } });
SZENEN.k5 = kurz({ hero: 'dwarf', karte: 'autumn', seed: 115, nah: 1.8,
  setup(S) { S.a = 0.4; ort(0, 0, S.a); S.w = waffe('pickaxe', 8, { amount: 4 }); heer(viele(230), -18, 18, -32, -2.5, { yaw: S.a, speed: 0.5 }); },
  tick(S, t, i) { if (i === -9) geste('throw', S.a); if (i === 0) for (const [f, r] of [[-5, 3.6], [-6, -3.6], [-11, 0]]) { const v = vorn(S, f, r); wucht(v.x, v.z, 5.5, { feuer: true, shake: 1, flug: 1.3 }); } },
  cam(c, t, S) { const k = t / 0.2; c.fov = 46; rel(c.position, S.a, mix(3.6, 3.0, k), mix(1.3, 0.4, k), 0.55); rel(S.ziel, S.a, 0, 0, 1.2); S.roll = mix(0.16, -0.02, k); } });
SZENEN.k6 = kurz({ hero: 'knight', karte: 'frost', seed: 116, kegel: 0, nah: 1.8, pre: 1.3,
  setup(S) { S.a = 0.5; ort(0, 0, S.a); S.v = vorn(S, 7, 0); S.b = boss('golemLord', S.v.x, S.v.z, S.a + Math.PI); S.b.introT = 9; heer(viele(150), -14, 14, 3, 26, { yaw: S.a, speed: 0.2 }); },
  tick(S, t, i) { const { x, z } = S.v; if (i === -34) { S.b.state = 'slam'; S.b.stateT = 0.2; S.b.sx = S.b.tx = x; S.b.sz = S.b.tz = z; } if (i === 0) wucht(x, z, 11, { flug: 1.4, shake: 1, brocken: 50, stein: 0xa8b4c4, wolke: 1.4, color: 0xffffff }); },
  cam(c, t, S) { const k = t / 0.2; c.fov = 56; rel(c.position, S.a, mix(1.6, 2.4, k), -1.6, 0.6); S.ziel.set(S.v.x, groundHeight(S.v.x, S.v.z) + 3.0, S.v.z); S.roll = mix(-0.1, 0.08, k); } });
SZENEN.k7 = kurz({ hero: 'mage', karte: 'moor', seed: 117, kegel: 0, nah: 1.6, pre: 1.2,
  setup(S) { S.a = 2.83; ort(0, 0, S.a); S.v = vorn(S, 5.4, 0); S.b = boss('witch', S.v.x, S.v.z, S.a + Math.PI); S.b.introT = 9; },
  tick(S, t, i) { const { x, z } = S.v, y = groundHeight(x, z); if (i === -50) startBossAttack(S.b); if (i === 0) { G.shake = 0.8; spawnSpark(x, y + 3, z, 0, 0, 0, 0.14, 6, 0xb06aff, 0); sparkBurst(x, y + 3, z, 50, 0x9dff5a, 11, 0.5); ringFx(x, z, 11, 0xc58bff, 0.4, 0.1); } },
  cam(c, t, S) { const k = t / 0.2; c.fov = 44; rel(c.position, S.a, mix(1.4, 2.0, k), mix(-1.4, -0.7, k), 1.4); S.ziel.set(S.v.x, groundHeight(S.v.x, S.v.z) + 3.1, S.v.z); S.roll = mix(0.16, -0.05, k); } });
// Letzter Schnitt: von oben, die ganze Horde fliegt in die Luft
SZENEN.k8 = kurz({ hero: 'knight', karte: 'hills', seed: 118, nah: 2.4,
  setup(S) { ort(0, 0, 0); S.w = waffe('sword', 8); horde(viele(390), 1.8, 22, { speed: 0.3 }); },
  tick(S, t, i) { if (i === -9) geste('chop', 0); if (i === 0) { wucht(0, 0, 22, { flug: 1.6, shake: 1, color: 0xffe27a, brocken: 40 }); for (let k = 0; k < 10; k++) feuerball(Math.sin(k / 10 * TAU) * 7, Math.cos(k / 10 * TAU) * 7, 3.6); for (let k = 1; k < 4; k++) ringFx(0, 0, 8 * k, k % 2 ? 0xffd23f : 0xffffff, 0.3 + k * 0.1, 0.1); } },
  cam(c, t, S) { const k = easeOut(t / 0.2); c.fov = 62; c.position.set(2.2, G.player.y + mix(6.5, 9.5, k), mix(6.0, 7.5, k)); S.ziel.set(0, G.player.y + 1.0, 0); S.roll = mix(-0.2, 0.05, k); } });
// ---------- Nahaufnahmen der Helden, jede in einer anderen Welt ----------
function portrait(hero, karte, seed, o) {
  return {
    frames: 30, hero, karte, pre: 0.8, seed, speed: () => 0.6,
    setup(S) { S.a = o.a || 0; ort(o.x || 0, o.z || 0, S.a); heer(viele(230), -26, 26, -42, -5.5, { speed: 1.3, yaw: S.a }); if (o.setup) o.setup(S); },
    tick(S, t, i) { if (o.tick) o.tick(S, t, i); },
    cam(c, t, S) { const k = easeOut(t / 0.45); c.fov = o.fov || 34; rel(c.position, S.a, mix(4.1, 2.8, k), mix(o.s0 ?? 1.5, o.s1 ?? 0.7, k), mix(0.75, 1.1, k)); rel(S.ziel, S.a, 0, o.zs || 0, o.zh || 1.28); S.roll = mix(o.r0 ?? 0.08, 0, k); },
  };
}
SZENEN.s02 = portrait('archer', 'autumn', 71, { a: 0.5, tick(S, t, i) { if (i === -16) G.player.model.userData.kay.anim.draw(0.62); if (i === 21) geste('shoot'); } });
SZENEN.s03 = portrait('mage', 'moor', 72, { a: 5.9, s0: -1.6, s1: -0.7, r0: -0.08, tick(S, t, i) { if (i === -4) geste('raise'); if (i > -20 && i % 3 === 0) { const q = (f, r, h) => { const v = rel(new THREE.Vector3(), S.a, f, r, h); return { x: v.x, y: v.y, z: v.z }; }; beamFx([q(-6, rand(-6, 6), 10), q(-7, rand(-5, 5), 4), q(-8, rand(-7, 7), 0.3)], 0x7fe9ff); } } });
SZENEN.s04 = portrait('ninja', 'frost', 73, { a: 3.4, tick(S, t, i) { if (i === -2) geste('spin'); if (i === -10) { const v = rel(new THREE.Vector3(), S.a, -1.4, 0, 0.6); smokeBurst(v.x, v.y, v.z, 8, 0x8a86a0, 1.6, 2); } } });
SZENEN.s05 = portrait('dwarf', 'hills', 74, { a: 0.6, s0: -1.4, s1: -0.6, r0: -0.08, zh: 1.1, tick(S, t, i) { if (i === -2) geste('chop'); if (i === 0) { const v = vorn(S, -8, 1); wucht(v.x, v.z, 5, { feuer: true, shake: 0.4 }); } } });
