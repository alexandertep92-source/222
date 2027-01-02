'use strict';
// Arschhero – Spielfigur, Gegner, Sammelobjekte, Partikel, Effekte und Schadenszahlen.
// Die Simulation läuft in festen Schritten (60 pro Sekunde); gezeichnet wird mit
// Zwischenwerten (px/py/pz = Position im letzten Schritt), damit alles flüssig wirkt.

// Zeichnet viele gleiche Objekte mit einem einzigen Draw-Call.
class Instancer {
  constructor(geo, material, cap, colored, shadow, outline) {
    this.mesh = new THREE.InstancedMesh(geo, material, cap);
    // Kontur teilt sich die Matrizen mit dem Haupt-Mesh, kostet also nur einen Draw-Call
    this.outline = null;
    if (outline && GFX.outline) {
      this.outline = new THREE.InstancedMesh(geo, outlineMaterial(outline), cap);
      this.outline.instanceMatrix = this.mesh.instanceMatrix;
      this.outline.frustumCulled = false;
      this.outline.count = 0;
      W.scene.add(this.outline);
    }
    this.mesh.frustumCulled = false;
    this.mesh.count = 0;
    this.mesh.castShadow = !!shadow && GFX.shadows;
    this.cap = cap; this.n = 0;
    if (colored) {
      this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    W.scene.add(this.mesh);
    Instancer.all.push(this);
  }
  begin() { this.n = 0; }
  add(x, y, z, rx, ry, rz, sx, sy, sz, r, g, b) {
    if (this.n >= this.cap) return;
    const d = Instancer.dummy;
    d.position.set(x, y, z); d.rotation.set(rx, ry, rz); d.scale.set(sx, sy, sz);
    d.updateMatrix();
    this.mesh.setMatrixAt(this.n, d.matrix);
    if (r !== undefined && this.mesh.instanceColor) {
      const a = this.mesh.instanceColor.array, i = this.n * 3;
      a[i] = r; a[i + 1] = g; a[i + 2] = b;
    }
    this.n++;
  }
  end() {
    this.mesh.count = this.n;
    this.mesh.visible = this.n > 0; // leere Meshes kosten sonst trotzdem einen Draw-Call
    if (this.outline) { this.outline.count = this.n; this.outline.visible = this.n > 0; }
    // Nur den benutzten Teil zur Grafikkarte schicken (sonst jedes Bild die volle Kapazität).
    // Bei n = 0 wird nichts gezeichnet, also auch nichts hochgeladen (count 0 hieße in WebGL2 „alles“).
    if (this.n === 0) return;
    const m = this.mesh.instanceMatrix;
    m.updateRange.offset = 0; m.updateRange.count = this.n * 16;
    m.needsUpdate = true;
    const c = this.mesh.instanceColor;
    if (c) { c.updateRange.offset = 0; c.updateRange.count = this.n * 3; c.needsUpdate = true; }
  }
}
Instancer.all = [];
Instancer.dummy = new THREE.Object3D();
Instancer.dummy.rotation.order = 'YXZ';
const ilerp = (a, b, t) => a + (b - a) * t;
const DYING_TIME = 0.6; // so lange fliegt ein besiegter Gegner, bevor er verschwindet
const alerp = (a, b, t) => a + angleDiff(a, b) * t;

// ---------- Raster für schnelle Nachbarsuche ----------
const Grid = {
  cell: 2.5, n: 0, head: null, next: null,
  init() {
    this.n = Math.ceil((CONFIG.WORLD_HALF * 2) / this.cell);
    this.head = new Int32Array(this.n * this.n).fill(-1);
    this.next = new Int32Array(4096);
  },
  idx(v) { return clamp(Math.floor((v + CONFIG.WORLD_HALF) / this.cell), 0, this.n - 1); },
  rebuild(list) {
    this.head.fill(-1);
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      const c = this.idx(e.z) * this.n + this.idx(e.x);
      this.next[i] = this.head[c]; this.head[c] = i;
    }
  },
  // Ruft fn(e) für jeden lebenden Gegner (und Boss) auf, dessen Körper den Kreis berührt.
  query(x, z, r, fn) {
    const R = r + 1.3;
    const x0 = this.idx(x - R), x1 = this.idx(x + R), z0 = this.idx(z - R), z1 = this.idx(z + R);
    const list = G.enemies;
    for (let gz = z0; gz <= z1; gz++) {
      for (let gx = x0; gx <= x1; gx++) {
        let i = this.head[gz * this.n + gx];
        while (i !== -1) {
          const e = list[i];
          if (e && e.alive) {
            const dx = e.x - x, dz = e.z - z, rr = r + e.r;
            if (dx * dx + dz * dz <= rr * rr) fn(e);
          }
          i = this.next[i];
        }
      }
    }
    for (const b of G.bosses) {
      if (!b.alive) continue;
      const dx = b.x - x, dz = b.z - z, rr = r + b.r;
      if (dx * dx + dz * dz <= rr * rr) fn(b);
    }
  },
};

// preferBoss: Bosse in Reichweite werden bei jedem zweiten Schuss bevorzugt,
// damit Fernkampfwaffen nicht nur die Schwärme um den Boss herum treffen.
function nearestEnemy(x, z, maxR, exclude, preferBoss) {
  if (preferBoss && Math.random() < 0.5) {
    for (const b of G.bosses) {
      if (b.alive && (b.x - x) ** 2 + (b.z - z) ** 2 < (maxR + b.r) ** 2) return b;
    }
  }
  let best = null, bd = maxR * maxR;
  const consider = (e) => {
    if (!e.alive || (exclude && exclude.has(e))) return;
    const d = (e.x - x) ** 2 + (e.z - z) ** 2;
    if (d < bd) { bd = d; best = e; }
  };
  G.enemies.forEach(consider);
  G.bosses.forEach(consider);
  // Schatzkobold in Reichweite: Er zählt als näher, sonst schießt man nur in die Horde um ihn herum
  const L = G.loot;
  if (L && L.alive && !(exclude && exclude.has(L))) {
    const d = (L.x - x) ** 2 + (L.z - z) ** 2;
    if (d < maxR * maxR && d * 0.35 < bd) return L;
  }
  return best;
}
function randomEnemy(x, z, maxR, preferStrong) {
  const c = [];
  const consider = (e) => { if (e.alive && (e.x - x) ** 2 + (e.z - z) ** 2 < maxR * maxR) c.push(e); };
  G.enemies.forEach(consider);
  G.bosses.forEach(consider);
  if (!c.length) return null;
  if (preferStrong && Math.random() < 0.4) {
    const strong = c.filter((e) => e.boss || e.elite);
    if (strong.length) return pick(strong);
  }
  return pick(c);
}

// ---------- Spielfigur ----------
const DASH_TIME = 0.26, DASH_CD = 1.6;
const dashPause = () => DASH_CD * (1 - Math.min(0.6, G.meta.sprint)); // Federstiefel und Schattenschuhe
function createPlayer(charDef) {
  // GPU-Puffer der Figur aus der letzten Runde freigeben (sie ist längst aus der Szene entfernt)
  if (createPlayer.last) { disposeHero(createPlayer.last); createPlayer.last = null; }
  const model = buildHero(charDef.id);
  createPlayer.last = model;
  attachHat(model, charDef.id, Profile.hats[charDef.id]);
  W.scene.add(model);
  if (!createPlayer.shadow) {
    createPlayer.shadow = new THREE.Mesh(new THREE.CircleGeometry(0.55, 20), Effects.flaeche({ color: 0x000000, opacity: 0.28 }));
    createPlayer.shadow.rotation.x = -Math.PI / 2;
  }
  const shadow = createPlayer.shadow; // einmal für alle Runden
  shadow.visible = !GFX.shadows;
  W.scene.add(shadow);
  model.traverse((o) => { if (o.isMesh) o.renderOrder = HERO_ORDER; }); // nach dem Leuchtring zeichnen
  const ring = heroMarker();
  model.add(ring); // hängt am Modell: wird mit ihm aus der Szene entfernt
  const ghost = model.userData.kay ? heroGhost(model.userData.kay) : null;
  ohneSpielzufall(() => Nachbild.bauen(model.userData.kay));
  const y = groundHeight(0, 0);
  return {
    x: 0, z: 0, y, px: 0, pz: 0, py: y, vx: 0, vz: 0, vy: 0,
    facing: 0, pfacing: 0, grounded: true, jumpsLeft: 1, coyote: 0, jumpBuffer: 0,
    hp: 100, iframes: 0, dashT: 0, dashCd: 0, dashX: 0, dashZ: 1,
    moving: false, flash: 0, swingT: 0, landK: 0, wet: false, splashT: 0, slowT: 0, slowAmt: 0,
    animT: 0, blinkT: 2, airArm: 0, lean: 0,
    // Stauchen/Strecken als Feder (feder, federV), Zurückweichen beim Treffer (Richtung in der Welt, 1 → 0), Sprint (0…1)
    feder: 0, federV: 0, stossX: 0, stossZ: 0, stossK: 0, dashK: 0,
    // letzte Treffer: Richtung zur Quelle und bis wann der Bogen zu sehen ist (Overlay.trefferBogen)
    treffer: [{ x: 0, z: 0, bis: 0 }, { x: 0, z: 0, bis: 0 }, { x: 0, z: 0, bis: 0 }], trefferN: 0,
    // Darstellung: Blickrichtung als Winkelfeder (yaw, yawV), Laufrichtung, Neigung, Ziel der Angriffsgeste
    yaw: 0, yawV: 0, moveYaw: 0, bank: 0, spd: 0, acc: 0, aimYaw: 0, aimT: 0, bowLook: 0, ausLook: [], hitN: 0, hitSeen: 0, flipT: 0, lastJumps: 0, realT: 0,
    model, shadow, ring, ghost, cover: 0,
  };
}

// Leuchtring unter dem Helden: wird über der ganzen Welt gezeichnet, damit man ihn auch zwischen
// vielen Gegnern, hinter Bäumen oder unter der schwebenden Hexe sofort wiederfindet – aber vor dem
// Helden selbst, damit er dessen Beine nicht verdeckt. Dazu läuft er in der Liste der undurchsichtigen
// Teile mit (transparent: false, Mischung von Hand), und der Held kommt mit HERO_ORDER direkt danach.
const HERO_RING = { geo: null, edge: null, mats: null }, HERO_ORDER = 32;
// Farbe von Ring und Silhouette: helles Gold trägt überall, nur auf Schnee nicht
const HERO_LICHT = { frost: [0xff8a1e, 0xff7a1a, 0.85] }, HERO_GOLD = [0xffe25a, 0xffe9a8, 0.5];
const heroLicht = () => HERO_LICHT[G && G.map] || HERO_GOLD;
function heroMarker() {
  if (!HERO_RING.geo) {
    // Vier schmale Bögen mit Rauten dazwischen; vorn sitzt eine Spitze in Blickrichtung. p: so viel breiter (dunkler Rand)
    const bauen = (p) => {
      const P = [], fl = (a, b, c) => P.push(a[0], 0, a[1], b[0], 0, b[1], c[0], 0, c[1]), r0 = 0.83 - p, r1 = 0.895 + p, pk = (r, w) => [Math.sin(w) * r, Math.cos(w) * r];
      for (let k = 0; k < 4; k++) {
        const m = k * Math.PI / 2, gross = k ? 0.05 : 0.1;
        for (let i = 0; i < 12; i++) { const a = m + Math.PI / 4 + (i / 12 - 0.5) * (1.28 + p * 2), b = a + (1.28 + p * 2) / 12; fl(pk(r0, a), pk(r1, a), pk(r1, b)); fl(pk(r0, a), pk(r1, b), pk(r0, b)); }
        const u = pk(1, m), v = [u[1], -u[0]], q = (x, y) => [u[0] * x + v[0] * y, u[1] * x + v[1] * y], d = p * 1.4;
        fl(q(0.8 - d, 0), q(0.865, 0.06 + d), q(0.915 + gross + d, 0)); fl(q(0.8 - d, 0), q(0.915 + gross + d, 0), q(0.865, -0.06 - d));
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); return g;
    };
    HERO_RING.geo = bauen(0); HERO_RING.edge = bauen(0.028);
    const rm = (color, opacity) => new THREE.MeshBasicMaterial({ color, opacity, depthTest: false, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    HERO_RING.mats = [rm(0x140f1c, 0.5), rm(0xffd98a, 0.85)];
    for (const m of HERO_RING.mats) m.side = THREE.DoubleSide;
  }
  const g = new THREE.Group();
  [HERO_RING.edge, HERO_RING.geo].forEach((geo, i) => {
    const m = new THREE.Mesh(geo, HERO_RING.mats[i]);
    m.renderOrder = HERO_ORDER - 2 + i; m.frustumCulled = false; g.add(m);
  });
  return g;
}
// Silhouette: Stehen Gegner zwischen Kamera und Held, leuchtet er hell durch sie hindurch. Eine Kopie
// der Figur (gleiche Geometrie, gleiches Skelett), die nur dort zeichnet, wo schon etwas davor ist –
// nach der Welt und vor dem Helden selbst. Unsichtbar, solange ihn nichts verdeckt.
const HERO_GHOST = { mat: null };
function heroGhost(k) {
  if (!HERO_GHOST.mat) {
    HERO_GHOST.mat = new THREE.MeshBasicMaterial({ color: 0xffe9a8, opacity: 0, fog: false, depthFunc: THREE.GreaterDepth, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  }
  const g = new THREE.SkinnedMesh(k.mesh.geometry, HERO_GHOST.mat);
  g.bind(k.mesh.skeleton, k.mesh.bindMatrix);
  g.position.copy(k.mesh.position); g.quaternion.copy(k.mesh.quaternion); g.scale.copy(k.mesh.scale);
  g.frustumCulled = false; g.visible = false; g.renderOrder = HERO_ORDER - 0.5;
  k.mesh.parent.add(g);
  return g;
}
// Nachbilder im Sprint: eingefrorene Kopien der Figur, die hinter ihr verblassen. Gleiche Geometrie, aber ein
// eigenes Skelett, das die Haltung vom Moment der Aufnahme behält. Sie stehen fest in der Welt.
const Nachbild = {
  ZEIT: 0.36, ABSTAND: 0.95, liste: [], mats: [], i: 0, n: 0, x: 0, z: 0,
  material(i) {
    return this.mats[i] || (this.mats[i] = new THREE.MeshBasicMaterial({ color: 0x3fbcff, opacity: 0, fog: false, depthWrite: false, // nie vor dem Helden: er wird danach gezeichnet
      blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor }));
  },
  bauen(k) {
    this.weg();
    if (!k) return;
    for (let i = 0, n = Math.min(Settings.quality === 'low' ? 2 : 4, Klar.w.nachbild[0]); i < n; i++) {
      const sk = new THREE.Skeleton(k.mesh.skeleton.bones, k.mesh.skeleton.boneInverses);
      sk.computeBoneTexture();
      sk.update = () => {}; // läuft nicht mit
      const m = new THREE.SkinnedMesh(k.mesh.geometry, this.material(i));
      m.bind(sk, k.mesh.bindMatrix);
      m.matrixAutoUpdate = false; m.frustumCulled = false; m.visible = false; m.renderOrder = HERO_ORDER - 1.5;
      W.scene.add(m);
      this.liste.push({ m, sk, life: 0 });
    }
    this.n = this.i = 0;
  },
  // Aufnahme: Haltung und Ort des zuletzt gezeichneten Bildes
  neu(k) {
    const b = this.liste[this.i++ % this.liste.length];
    b.sk.boneMatrices.set(k.mesh.skeleton.boneMatrices);
    b.sk.boneTexture.needsUpdate = true;
    b.m.matrix.copy(k.mesh.matrixWorld);
    b.m.matrixWorldNeedsUpdate = true;
    b.life = this.ZEIT; b.m.visible = true;
  },
  jeBild(p, dt, dashing) {
    if (!this.liste.length) return;
    if (!dashing) this.n = 0;
    else if (this.n < this.liste.length && (this.n === 0 || Math.hypot(p.x - this.x, p.z - this.z) > this.ABSTAND * (this.liste.length < 3 ? 1.6 : 1))) {
      this.n++; this.x = p.x; this.z = p.z; this.neu(p.model.userData.kay);
    }
    for (const b of this.liste) {
      if (!b.m.visible) continue;
      b.life -= dt;
      if (b.life <= 0) { b.m.visible = false; continue; }
      const k = b.life / this.ZEIT;
      b.m.material.opacity = Klar.w.nachbild[1] * k * (2 - k);
    }
  },
  weg() {
    for (const b of this.liste) { W.scene.remove(b.m); b.sk.dispose(); }
    this.liste.length = 0;
  },
};
// Wie stark verdecken Gegner den Helden gerade? 0 = gar nicht, ab etwa 1 = ganz
let _covK = 0, _covX = 0, _covZ = 0, _covT = 0, _covP = null;
function _coverBy(e) {
  if (e.boss) return; // Bosse sind selbst durchscheinend
  const p = _covP, dx = e.x - p.x, dz = e.z - p.z, s = dx * _covX + dz * _covZ; // s: Abstand zur Kamera hin
  if (s < 0.15) return;
  const top = (e.y + e.yOff + e.ay + e.h + (e.def.fly || 0) - p.y - 0.5 - s * _covT) / 1.1;
  const side = (e.r * 1.15 + 0.3 - Math.abs(dx * _covZ - dz * _covX)) / 0.4;
  if (top > 0 && side > 0) _covK += Math.min(1, top) * Math.min(1, side);
}
function heroCover(p) {
  _covK = 0; _covP = p; _covX = Math.sin(G.camYaw); _covZ = Math.cos(G.camYaw); _covT = Math.tan(G.camPitch);
  Grid.query(p.x + _covX * 1.7, p.z + _covZ * 1.7, 2.2, _coverBy);
  return _covK;
}

// Ring an die Geländeneigung anlegen (er hängt am Modell, das sich um yaw dreht)
const _ringN = new THREE.Vector3(), _ringUp = new THREE.Vector3(0, 1, 0);
function tiltRing(ring, x, z, yaw) {
  const d = 0.7, sx = (groundHeight(x + d, z) - groundHeight(x - d, z)) / (2 * d), sz = (groundHeight(x, z + d) - groundHeight(x, z - d)) / (2 * d);
  const c = Math.cos(yaw), n = Math.sin(yaw);
  _ringN.set(-(sx * c - sz * n), 1, -(sx * n + sz * c)).normalize();
  ring.quaternion.setFromUnitVectors(_ringUp, _ringN);
}

function updatePlayer(dt) {
  const p = G.player, s = G.stats, inp = Input;
  // Eingabe relativ zur Kamera
  const fx = -Math.sin(G.camYaw), fz = -Math.cos(G.camYaw);
  const rx = -fz, rz = fx;
  let mx = rx * inp.moveX + fx * inp.moveY, mz = rz * inp.moveX + fz * inp.moveY;
  const ml = Math.hypot(mx, mz);
  if (ml > 1) { mx /= ml; mz /= ml; }
  p.moving = ml > 0.05;
  const gh0 = groundHeight(p.x, p.z);
  p.wet = gh0 < CONFIG.WATER_LEVEL - 0.1 && p.y < CONFIG.WATER_LEVEL + 0.2;
  if (p.slowT > 0) p.slowT -= dt;
  const speed = s.speed * (p.wet ? 0.8 : 1) * (p.slowT > 0 ? 1 - p.slowAmt : 1) * Kraft.tempo();
  const tx = mx * speed, tz = mz * speed;
  // Beschleunigen und Bremsen als Vektor: weiche Kurven, schnelles Umdrehen
  let accel;
  if (!p.moving) accel = p.grounded ? 58 : 14;
  else {
    const vl = Math.hypot(p.vx, p.vz), dot = vl > 0.1 ? (p.vx * tx + p.vz * tz) / (vl * speed) : 1;
    accel = p.grounded ? (dot < 0 ? 95 : 62) : 28;
  }
  const dvx = tx - p.vx, dvz = tz - p.vz, dl = Math.hypot(dvx, dvz), step = accel * dt;
  if (dl <= step) { p.vx = tx; p.vz = tz; } else { p.vx += (dvx / dl) * step; p.vz += (dvz / dl) * step; }
  if (p.moving) p.facing += angleDiff(p.facing, Math.atan2(mx, mz)) * Math.min(1, dt * 15);
  // Laufrichtung fürs Modell: Eingaberichtung; bei winzigem Ausschlag (Daumen-Zittern) die Bewegungsrichtung
  if (ml > 0.15) p.moveYaw = Math.atan2(mx, mz);
  else if (p.vx * p.vx + p.vz * p.vz > 0.16) p.moveYaw = Math.atan2(p.vx, p.vz);
  if (p.aimT > 0) p.aimT -= dt;

  // Sprint: kräftiger Start, sanft auslaufend
  p.dashCd -= dt;
  if (inp.dashPressed) {
    inp.dashPressed = false;
    if (p.dashCd <= 0) {
      p.dashT = DASH_TIME; p.dashCd = dashPause();
      let dx = p.moving ? mx : Math.sin(p.facing), dz = p.moving ? mz : Math.cos(p.facing);
      const l = Math.hypot(dx, dz) || 1;
      p.dashX = dx / l; p.dashZ = dz / l;
      p.facing = Math.atan2(p.dashX, p.dashZ);
      Sound.dash();
      smokeBurst(p.x, p.y + 0.3, p.z, 6, 0xf2ead8, 0.9, 2.5);
      G.camKick = 1;
    }
  }
  let vx = p.vx, vz = p.vz;
  if (p.dashT > 0) {
    const k = 1 - p.dashT / DASH_TIME;
    const mult = lerp(3.7, 1.3, 1 - (1 - k) * (1 - k));
    vx = p.dashX * speed * mult; vz = p.dashZ * speed * mult;
    p.dashT -= dt;
    if (p.dashT <= 0) { p.vx = p.dashX * speed * 1.15; p.vz = p.dashZ * speed * 1.15; if (G.kraft.schattenschritt) p.iframes = Math.max(p.iframes, 0.8); }
    if (Math.random() < 0.7) { // Luftschlieren längs der Laufrichtung
      const q = (fxZufall() - 0.5) * 1.5;
      spawnSpark(p.x - p.dashX * 0.8 + p.dashZ * q, p.y + rand(0.3, 1.3), p.z - p.dashZ * 0.8 - p.dashX * q, -p.dashX * 13, 0, -p.dashZ * 13, 0.2, 0.3, 0xbfe9ff, 0);
    }
  }

  // Springen mit Pufferzeit, Koyote-Zeit und variabler Höhe (kurz tippen = kleiner Hüpfer)
  p.jumpBuffer -= dt; p.coyote -= dt;
  if (inp.jumpPressed) { inp.jumpPressed = false; p.jumpBuffer = 0.15; }
  if (p.jumpBuffer > 0) {
    if (p.grounded || p.coyote > 0) {
      p.vy = 10.2; p.grounded = false; p.coyote = 0; p.jumpBuffer = 0; p.jumpsLeft = s.jumps - 1;
      p.federV += 7;
      Sound.jump();
      if (p.wet) splash(p.x, p.z, 8); else smokeBurst(p.x, p.y + 0.1, p.z, 4, 0xe9dcbc, 0.6, 1.5);
    } else if (p.jumpsLeft > 0) {
      p.vy = 9.4; p.jumpsLeft--; p.jumpBuffer = 0; p.federV += 5;
      Sound.jump();
      sparkBurst(p.x, p.y + 0.2, p.z, 10, 0xffffff, 3, 0.35);
    }
  }
  let grav = p.vy > 0 ? (inp.jumpHeld ? 25 : 50) : 40;
  if (!p.grounded && Math.abs(p.vy) < 1.8) grav *= 0.55;
  const vyBefore = p.vy;
  p.vy = Math.max(p.vy - grav * dt, -24);
  p.x += vx * dt; p.z += vz * dt; p.y += p.vy * dt;

  const H = CONFIG.MAP_HALF;
  p.x = clamp(p.x, -H, H); p.z = clamp(p.z, -H, H);
  let gh = groundHeight(p.x, p.z);
  pushOutOfObstacles(p, 0.45, p.y - gh);
  gh = groundHeight(p.x, p.z);
  if (p.y <= gh) {
    if (!p.grounded) {
      p.landK = clamp(-vyBefore / 16, 0.25, 1);
      p.federV -= 3 + 8 * p.landK;
      if (vyBefore < -15) Wucht.stampf(p.x, p.z, (-vyBefore - 9) / 22); // nur aus großer Höhe
      if (vyBefore < -8) { if (p.wet) splash(p.x, p.z, 10); else smokeBurst(p.x, gh + 0.1, p.z, 7, 0xe9dcbc, 1.0, 2.2); }
    }
    p.y = gh; p.vy = 0; p.grounded = true; p.jumpsLeft = s.jumps - 1;
  } else if (p.grounded && p.y - gh < 0.5 && p.vy <= 0) {
    p.y = gh; p.vy = 0; // Hügel hinunterlaufen ohne abzuheben
  } else {
    if (p.grounded) p.coyote = 0.11;
    p.grounded = false;
  }
  if (p.wet && p.moving && p.grounded) {
    p.splashT -= dt;
    if (p.splashT <= 0) { p.splashT = 0.12; splash(p.x, p.z, 2); }
  }

  if (s.regen > 0 && p.hp < s.maxHp) p.hp = Math.min(s.maxHp, p.hp + s.regen * Kraft.heilung() * dt);
  Kraft.schritt(dt); // Kräfte legendärer Ausrüstung
  p.iframes -= dt;
  p.flash -= dt;
  p.swingT -= dt;
}

// Nur Darstellung: Modell an die (interpolierte) Position setzen und animieren.
function renderPlayer(a, dt) {
  const p = G.player, s = G.stats, m = p.model, u = m.userData;
  const x = ilerp(p.px, p.x, a), y = ilerp(p.py, p.y, a), z = ilerp(p.pz, p.z, a);
  m.position.set(x, y, z);
  const dashing = p.dashT > 0;
  const ending = G.state === 'ending' || G.state === 'over' || G.state === 'gefallen';
  // echte Zeit: Tod und Jubel am Rundenende laufen flüssig weiter, auch wenn die Welt in Zeitlupe steht
  const now = performance.now(), rdt = p.realT ? clamp((now - p.realT) / 1000, 0, 0.1) : 0;
  p.realT = now;
  // Blickrichtung: kritisch gedämpfte Winkelfeder statt Sprung – schnell, aber ohne Ruck und ohne
  // Überschwingen; exakt gelöst, darum gleich bei 30, 60 oder 120 Bildern pro Sekunde.
  let target = p.moving ? p.moveYaw : p.facing;
  if (!p.moving && p.aimT > 0) target = p.aimYaw; // im Stand zum Ziel drehen
  if (ending && !G.gefallen) target = G.camYaw; // zum Jubeln in die Kamera schauen
  const ydt = ending ? rdt : dt, om = dashing ? 28 : p.moving ? 22 : 16;
  const x0 = angleDiff(target, p.yaw), ex = Math.exp(-om * ydt), tmp = (p.yawV + om * x0) * ydt;
  p.yawV = (p.yawV - om * tmp) * ex;
  p.yaw = target + (x0 + tmp) * ex;
  // Tempo und Beschleunigung (geglättet) für Neigung und Laufanimation
  const hs = Math.hypot(p.vx, p.vz);
  if (dt > 0) {
    const sp0 = p.spd;
    p.spd += ((dashing ? s.speed * 1.6 : hs) - p.spd) * (1 - Math.exp(-dt * 12));
    p.acc += ((p.spd - sp0) / dt - p.acc) * (1 - Math.exp(-dt * 10));
    // In Kurven nach innen neigen (proportional zur Drehgeschwindigkeit), beim Anlaufen nach vorn
    const runK = clamp(p.spd / s.speed, 0, 1);
    const bankT = p.grounded ? clamp(-p.yawV * 0.028 * runK, -0.28, 0.28) : 0;
    const leanT = clamp(p.acc * 0.0045, -0.07, 0.11) + (dashing ? 0.1 : 0);
    p.bank += (bankT - p.bank) * (1 - Math.exp(-dt * 12));
    p.lean += (leanT - p.lean) * (1 - Math.exp(-dt * 10));
  }
  const t = G.time;
  if (u.kay) renderKayHero(p, u.kay, dt, ending, rdt, dashing);
  else renderToyHero(p, u, dt, hs, dashing);
  // Treffer: kurz rot aufleuchten und ausklingen; solange der Held danach unverwundbar ist, pulsiert
  // er sanft hell. (Früher wurde er im Takt ganz ausgeblendet – das sah aus wie Ruckeln.)
  if (ending) p.flash -= rdt; // am Rundenende rechnet updatePlayer nicht mehr
  const hitK = clamp(p.flash / 0.15, 0, 1);
  const invK = ending || !(p.iframes > 0) ? 0 : (0.5 - 0.5 * Math.cos(p.iframes * TAU * 5)) * Math.min(1, p.iframes / 0.12) * (1 - hitK) * 0.15;
  for (const mt of u.mats) {
    if (!mt.userData.baseEmissive) mt.userData.baseEmissive = mt.emissive.clone();
    const E = mt.emissive.copy(mt.userData.baseEmissive);
    if (p.slowT > 0) E.setRGB(0.06, 0.2, 0.4);
    E.r += invK + hitK * 0.6; E.g += invK * 0.95 + hitK * 0.04; E.b += invK * 0.85 + hitK * 0.05;
  }
  if (p.slowT > 0 && dt > 0 && fxRand(0, 1) < 0.4) spawnSpark(x + fxRand(-0.45, 0.45), y + fxRand(0.2, 1.6), z + fxRand(-0.45, 0.45), 0, -0.6, 0, 0.5, 0.32, 0xbff4ff, 0);
  if (p.ghost) {
    const want = ending ? 0 : smoothstep(0.25, 0.9, heroCover(p));
    p.cover += (want - p.cover) * (1 - Math.exp(-rdt * (want > p.cover ? 14 : 7)));
    p.ghost.visible = p.cover > 0.03;
    p.ghost.material.color.setHex(heroLicht()[1]); p.ghost.material.opacity = 0.74 * p.cover;
  }
  const gh = groundHeight(x, z);
  if (p.ring) {
    // Ring bleibt am Boden, auch beim Springen; bei wenig LP pulsiert er rot
    p.ring.visible = !(ending && G.gefallen);
    p.ring.position.y = gh - y + 0.07;
    tiltRing(p.ring, x, z, m.rotation.y);
    const low = p.hp < s.maxHp * 0.3;
    p.ring.children[1].material.color.setHex(low && Math.sin(t * 9) > 0 ? 0xff5a5a : heroLicht()[0]);
    p.ring.children[0].material.opacity = heroLicht()[2];
  }
  if (p.shadow.visible) {
    p.shadow.position.set(x, gh + 0.06, z);
    p.shadow.scale.setScalar(clamp(1 - (y - gh) / 6, 0.4, 1));
  }
}

// Skelett-Animation (models.js, HeroAnim) + Neigen, Stauchen und Salto
const _heroAnimIn = { speed: 0, grounded: true, vy: 0, dashing: false, dead: false, victory: false };
function renderKayHero(p, k, dt, ending, rdt, dashing) {
  const an = k.anim, inp = _heroAnimIn;
  inp.speed = Math.hypot(p.vx, p.vz); inp.grounded = p.grounded; inp.vy = p.vy; inp.dashing = dashing;
  inp.dead = ending && G.gefallen; inp.victory = ending && !G.gefallen;
  if (p.hitN !== p.hitSeen) { p.hitSeen = p.hitN; an.hurt(); }
  if (!ending) { if (k.cfg.shoot) drawBow(p, an); ausholen(p, an); }
  // Oberkörper zum Ziel der letzten Angriffsgeste drehen, die Beine laufen weiter. Mit dem Bogen steht
  // der Oberkörper schon seitlich, nach rechts bleibt darum weniger Spielraum.
  an.twistT = p.aimT > 0 && !ending ? clamp(angleDiff(p.yaw, p.aimYaw), k.cfg.shoot ? -0.85 : -1.15, 1.15) : 0;
  // Am Rundenende echte Zeit (Tod etwas langsamer, damit er in die Zeitlupe passt)
  an.update(ending ? rdt * (G.gefallen ? 0.75 : 1) : dt, inp);
  p.model.rotation.y = p.yaw + an.spinYaw;
  // Doppelsprung: kleiner Vorwärtssalto um die Körpermitte
  if (!p.grounded && p.jumpsLeft < p.lastJumps && p.flipT <= 0) p.flipT = 1e-4;
  p.lastJumps = p.jumpsLeft;
  if (p.flipT > 0) { p.flipT += dt / 0.48; if (p.flipT >= 1) p.flipT = 0; }
  k.flip.rotation.x = p.flipT > 0 ? (1 - Math.pow(1 - p.flipT, 3)) * TAU : 0;
  // Stauchen und Strecken: Absprung, Landung und Treffer geben der Feder einen Stoß; sie schwingt kurz nach.
  // In der Luft streckt ihn das Tempo, im Sprint wird er lang und flach.
  const fdt = ending ? rdt : dt;
  if (p.feder !== 0 || p.federV !== 0) {
    const n = Math.max(1, Math.ceil(fdt / 0.008)), h = fdt / n;
    for (let i = 0; i < n; i++) { p.federV += (-680 * p.feder - 19 * p.federV) * h; p.feder += p.federV * h; }
    if (Math.abs(p.feder) < 0.0005 && Math.abs(p.federV) < 0.01) p.feder = p.federV = 0;
  }
  const f = clamp(p.feder, -0.3, 0.26) + (p.grounded || ending ? 0 : Math.min(0.08, Math.abs(p.vy) * 0.006));
  p.dashK += ((dashing && !ending ? 1 : 0) - p.dashK) * (1 - Math.exp(-fdt * (dashing ? 34 : 11)));
  k.tilt.scale.set((1 - f * 0.55) * (1 - p.dashK * 0.07), (1 + f) * (1 - p.dashK * 0.08), (1 - f * 0.55) * (1 + p.dashK * 0.17));
  // Treffer: mit dem Stoß zurückweichen
  p.stossK *= Math.exp(-fdt * 8.5);
  const ss = Math.sin(p.yaw), sc = Math.cos(p.yaw), sk = p.stossK * 0.42;
  k.tilt.rotation.set(p.lean + (p.stossX * ss + p.stossZ * sc) * sk, 0, p.bank - (p.stossX * sc - p.stossZ * ss) * sk);
  Schwung.held(k, p.model, fdt);
  Nachbild.jeBild(p, dt, dashing && !ending);
}

// Lyra spannt den Bogen schon vor dem Schuss, damit sie die Sehne genau dann loslässt, wenn der Pfeil
// fliegt (nur Darstellung, der Schuss selbst bleibt in weapons.js).
function drawBow(p, an) {
  if (an.drawing()) return;
  for (const w of G.weapons) {
    if (w.def.visual !== 'arrow' || !w.st || w.timer <= 0 || w.timer > 0.3) continue;
    if (G.time < p.bowLook) return;
    const e = nearestEnemy(p.x, p.z, w.st.range);
    if (!e) { p.bowLook = G.time + 0.12; return; } // kein Ziel: nicht in jedem Bild neu suchen
    if (an.draw(w.timer)) { p.aimYaw = Math.atan2(e.x - p.x, e.z - p.z); p.aimT = Math.max(p.aimT, w.timer + 0.3); }
    return;
  }
}

// Auch zu Hieben, Würfen und Zaubern holt der Held vorher aus. So ist die Klinge genau in dem Augenblick am Gegner, in
// dem er den Schaden bekommt, und der Hammer schlägt auf, wenn der Boden reißt (nur Darstellung, die Waffe selbst löst in
// weapons.js aus). Vorlauf je Geste: Zeit bis zum schnellsten Punkt der Waffenhand, an den Clips gemessen.
const GESTE_VOR = { slash: 0.1, stab: 0.09, chop: 0.28, spin: 0.08, throw: 0.17, cast: 0.06, raise: 0.1 };
// Wie weit ein Ziel weg sein darf, damit die Waffe auslöst; true dahinter: Sie löst auch ohne Ziel aus
const WAFFE_WEIT = {
  swing: [(st) => st.area * 1.7, true], boomerang: [(st) => st.range * 1.2, true], lob: [(st) => st.range, true],
  thrust: [(st) => st.range * (0.7 + 0.3 * st.area) + 0.5], nova: [(st) => st.area + 1], whirl: [(st) => st.area + 1],
  projectile: [(st) => st.range], chain: [(st) => st.range], strike: [(st) => st.range], toss: [(st) => st.range],
  beam: [(st) => st.range * (0.8 + 0.2 * st.area)], spiral: [(st) => st.range + 2], smoke: [(st) => st.area + 4],
  root: [(st) => st.range], vortex: [(st) => st.range],
};
function ausholen(p, an) {
  if (an.gest && (an.gestAge < 0.42 || an.drawing())) return;
  for (const w of G.weapons) {
    const kind = heldGeste(w.def), vor = GESTE_VOR[kind], Q = WAFFE_WEIT[w.def.type];
    if (!vor || !Q || !w.st || w.timer <= 0 || w.timer > vor || (w.state && w.state.active > 0) || G.time < (p.ausLook[w.slot] || 0)) continue;
    const e = w.def.target === 'facing' ? null : nearestEnemy(p.x, p.z, Q[0](w.st));
    if (!e && !Q[1] && w.def.target !== 'facing') { p.ausLook[w.slot] = G.time + 0.12; continue; } // kein Ziel: nicht in jedem Bild neu suchen
    if (an.gesture(kind)) { p.aimYaw = e ? Math.atan2(e.x - p.x, e.z - p.z) : p.facing; p.aimT = Math.max(p.aimT, w.timer + 0.4); }
    return;
  }
}

// Formen-Modell (Ersatz ohne KayKit-Figuren): Glieder schwingen von Hand
function renderToyHero(p, u, dt, hs, dashing) {
  const s = G.stats, t = G.time;
  p.model.rotation.y = p.yaw;
  const run = clamp((dashing ? s.speed * 2 : hs) / s.speed, 0, 1.4);
  p.animT += dt * (2 + (dashing ? s.speed * 2 : hs) * 1.75);
  const sw = Math.sin(p.animT);
  const legSw = p.grounded ? sw * 0.85 * Math.min(run, 1) : 0;
  u.legL.rotation.x = p.grounded ? legSw : -0.5;
  u.legR.rotation.x = p.grounded ? -legSw : 0.3;
  p.airArm += ((p.grounded ? 0 : 1) - p.airArm) * Math.min(1, dt * 10);
  u.armL.rotation.x = -legSw * 0.8;
  u.armL.rotation.z = -p.airArm * 0.9;
  u.armR.rotation.z = p.airArm * 0.9;
  if (p.swingT > 0) {
    const k = p.swingT / 0.2;
    u.armR.rotation.x = -2.6 * Math.sin(k * Math.PI);
  } else u.armR.rotation.x = legSw * 0.8;
  // Körper: Wippen, Vorlehnen, Kurvenlage, Landen (Stauchen), Sprung (Strecken), Atmen
  u.rig.rotation.x = p.lean + (dashing ? 0.35 : 0.16 * Math.min(run, 1));
  u.rig.rotation.z = p.bank;
  p.landK *= Math.exp(-dt * 9);
  let sy = 1 - p.landK * 0.28, sxz = 1 + p.landK * 0.18;
  if (!p.grounded && p.vy > 3) { sy *= 1.08; sxz *= 0.95; }
  if (run < 0.1 && p.grounded) sy *= 1 + Math.sin(t * 2.6) * 0.018;
  u.rig.scale.set(sxz, sy, sxz);
  u.rig.position.y = p.grounded ? Math.abs(sw) * 0.08 * Math.min(run, 1) : 0;
  u.head.position.y = u.head.userData.baseY + Math.sin(p.animT * 2) * 0.02 * Math.min(run, 1);
  // Blinzeln
  p.blinkT -= dt;
  const blink = p.blinkT < 0.12;
  if (p.blinkT < 0) p.blinkT = 2.2 + Math.random() * 3;
  for (const e of u.eyes) e.scale.y = blink ? 0.12 : 1;
  if (u.tails) u.tails.rotation.x = 0.4 * Math.min(run, 1) + Math.sin(t * 13) * 0.15;
}

// Angriffsgeste beim Feuern einer Waffe (Aufruf aus weapons.js). aim: Gegner, Winkel oder leer.
// Gedrosselt in HeroAnim.gesture; der Oberkörper dreht sich kurz zum Ziel.
const HERO_WEAPON_GESTURE = {
  swing: 'slash', thrust: 'stab', boomerang: 'throw', rain: 'shoot', chain: 'cast', strike: 'raise', vortex: 'raise',
  beam: 'cast', lob: 'throw', toss: 'throw', nova: 'chop', whirl: 'spin', smoke: 'throw', root: 'cast', spiral: 'raise',
};
function heldGeste(d) {
  return d.type === 'projectile' ? (d.visual === 'arrow' ? 'shoot' : d.visual === 'fireball' ? 'cast' : 'throw') : HERO_WEAPON_GESTURE[d.type];
}
function heroAttack(w, aim) {
  Sound.attack(w); // eigener Klang je Waffe (audio.js)
  const p = G && G.player, k = p && p.model.userData.kay;
  if (!k || !w || !w.def) return;
  const kind = heldGeste(w.def);
  if (!kind || !k.anim.gesture(kind)) return;
  let yaw = null;
  if (typeof aim === 'number') yaw = aim;
  else if (aim && aim.x !== undefined) yaw = Math.atan2(aim.x - p.x, aim.z - p.z);
  if (yaw !== null && isFinite(yaw)) { p.aimYaw = yaw; p.aimT = 0.5; }
}

// qx/qz: Ort, von dem der Treffer kommt (fehlt bei Feuer und Gift unter den Füßen); boden: Feuer, Gift, Lava
function hurtPlayer(amount, src, qx, qz, boden) {
  const p = G.player;
  if (p.iframes > 0 || p.dashT > 0 || G.god || G.state !== 'playing') return;
  if (Math.random() < Kraft.ausweichen()) {
    p.iframes = 0.3; Kraft.ausgewichen();
    addText(p.x, p.y + 2.3, p.z, 'Ausgewichen!', '#9fe8ff');
    return;
  }
  if (Kraft.faengtAb()) return;
  const dmg = Kraft.abzug(amount * (1 - G.stats.armor), boden);
  p.hp -= dmg; p.iframes = CONFIG.HIT_PAUSE; p.flash = 0.15; p.hitN++;
  G.damageTaken += dmg;
  if (src) G.hurtBy[src] = (G.hurtBy[src] || 0) + dmg;
  Wucht.knall(p.x, p.z, 0.5 + Math.min(0.45, 1.5 * dmg / G.stats.maxHp));
  heldGetroffen(p, dmg / G.stats.maxHp, qx, qz);
  Sound.hurt(); vibrate(35);
  UI.hurtFlash();
  addNumber(p.x, p.y + 2.3, p.z, dmg, false, '#ff5a6a', true);
  sparkBurst(p.x, p.y + 1, p.z, 8, 0xff5a6a, 4, 0.35);
  if (p.hp <= 0) {
    if (Kraft.rettung()) return;
    p.hp = 0; heldFaellt();
    return;
  }
  Kraft.getroffen(qx !== undefined);
}

// Treffer spüren: Der Held wird gestaucht und weicht zurück, die Kamera bekommt einen Stoß, ein Bogen zeigt, woher es
// kam. anteil: Schaden im Verhältnis zum vollen Leben – ab einem Zehntel steht die Welt kurz still.
function heldGetroffen(p, anteil, qx, qz) {
  p.federV -= 4 + Math.min(5, anteil * 25);
  let dx = 0, dz = 0;
  if (qx !== undefined) {
    dx = p.x - qx; dz = p.z - qz;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    p.stossX = dx; p.stossZ = dz; p.stossK = Math.min(1, 0.55 + anteil * 3);
    const t = p.treffer[p.trefferN++ % p.treffer.length];
    t.x = -dx; t.z = -dz; t.bis = performance.now() + 800;
  }
  if (anteil < 0.1 || !Wucht.schlag(0.04 + Math.min(0.035, anteil * 0.1), 1.2, dx, dz, 0.8)) Wucht.stoss(dx, dz, 0.35);
}

// Wiederbelebung (aufstehen in game.js): Gegner wegstoßen, kurz unverwundbar
function revivePlayer() {
  const p = G.player;
  p.hp = G.stats.maxHp; p.iframes = 3;
  Grid.query(p.x, p.z, 9, (e) => {
    if (e.boss) return;
    const dx = e.x - p.x, dz = e.z - p.z, d = Math.hypot(dx, dz) || 1;
    const k = 26 / e.mass;
    e.kvx += (dx / d) * k; e.kvz += (dz / d) * k;
    if (k >= 6.5 && !e.def.fly && e.ay <= 0) { e.avy = Math.min(3.5 + k * 0.5, 11); e.ay = 0.001; e.crowdHop = false; }
  });
  EnemyShots.list.length = 0;
  ringFx(p.x, p.z, 9, 0xffd84a, 0.6, 0.1);
  Effects.add('disc', p.x, p.z, { color: 0xfff2b0, dur: 0.5, r0: 1, r1: 9, op: 0.5, ease: true });
  sparkBurst(p.x, p.y + 1, p.z, 30, 0xffd84a, 6, 0.5);
  UI.banner('Auferstanden!', 'Du stehst wieder auf. Zeig es ihnen!', 2);
  Sound.levelUp(); vibrate(150);
  Wucht.stampf(p.x, p.z, 0.85);
}

function healPlayer(amount) {
  const p = G.player, before = p.hp;
  p.hp = Math.min(G.stats.maxHp, p.hp + amount);
  if (p.hp - before >= 1) {
    addText(p.x, p.y + 2.4, p.z, `+${Math.round(p.hp - before)}`, '#5ee08a');
    sparkBurst(p.x, p.y + 1, p.z, 14, 0x5ee08a, 3, 0.4);
  }
}

// ---------- Gegner ----------
// Aussehen und Bewegung je Typ: ENEMY_LOOK (gegner.js), hier L oder e.look.
// Einmal-Animationen der Skelette (Art -> Vorrang; höherer Vorrang unterbricht niedrigeren)
const EA_SPAWN = 1, EA_HIT = 2, EA_ATK = 3, EA_CAST = 4, EA_BLOCK = 5, EA_DEATH = 6, EA_CHEER = 7;
const ENEMY_ANIM_PRIO = [0, 4, 1, 3, 3, 1, 9, 5];
const GANG = [1.3, 0.08, 0.08]; // Schritt ohne eigene Angabe (ENEMY_LOOK: gang)
// Detailstufen nach Abstand zur Kamera (Vielfache des Kameraabstands, damit es im Hoch- und
// Querformat und beim Boss gleich aussieht): Bis Kameraabstand × Faktor der Grafikstufe zeigt ein
// Gegner sein volles Modell mit Umriss, dahinter ein einfaches ohne. Der Wechsel hat `band` Meter
// Spielraum, damit nichts hin und her springt, und der Umriss wird davor über `fade` Meter dünner –
// beim Wechsel ist er schon weg.
// Bei sehr vielen Gegnern hält ein Dreiecks-Budget je Grafikstufe die Last in Grenzen: Wird es
// überschritten, rückt die Schwelle langsam näher (die Hintersten werden zuerst einfacher).
// Die einfache Stufe eines Typs kostet einen eigenen Draw-Call: Sie kommt erst zum Zug, wenn sie
// mindestens `batch` Dreiecke spart (darunter zeichnen die paar Fernen mit dem vollen Modell).
const ENEMY_LOD = {
  low: 1.8, mid: 1.8, high: 2.0, band: 0.6, fade: 3, batch: 2500,
  budget: { low: 170000, mid: 310000, high: 560000 }, // Regler kommt ein Bild zu spät: Luft bis 200k/350k
};
// Trefferfunken und Todeswolken (hitFx/deathPuffFx) im Takt: Bei Hunderten Gegnern wäre es sonst ein
// Dauerfeuerwerk, und jede Wolke legt einen eigenen Staubring (ein Draw-Call). Marken wachsen je
// Sekunde nach (…Rate), höchstens …Max auf Vorrat; gezeigt wird nur, was im Bild ist.
const EnemyFx = { hitRate: 14, hitMax: 5, puffRate: 5, puffMax: 3, hit: 0, puff: 0, t: 0 };
function enemyFxRefill() {
  const F = EnemyFx, dt = G.time - F.t;
  if (dt === 0) return F;
  F.t = G.time;
  if (dt < 0 || dt > 1) { F.hit = F.hitMax; F.puff = F.puffMax; } // neue Runde oder lange Pause
  else { F.hit = Math.min(F.hitMax, F.hit + dt * F.hitRate); F.puff = Math.min(F.puffMax, F.puff + dt * F.puffRate); }
  return F;
}
// Punkt im Gegner-Modell (lokal ox/oy/oz) in Weltkoordinaten
const _wp = { x: 0, y: 0, z: 0 };
function enemyPoint(x, y, z, rot, s, ox, oy, oz) {
  const c = Math.cos(rot), sn = Math.sin(rot);
  _wp.x = x + (ox * c + oz * sn) * s; _wp.y = y + oy * s; _wp.z = z + (-ox * sn + oz * c) * s;
  return _wp;
}
// Neues Gegner-Objekt mit ALLEN Feldern in einem Zug (auch denen, die erst später gesetzt werden:
// warn, evoBurn, evoChill …). So behält V8 einen festen, schnellen Objektaufbau. Würde man die
// Felder per Object.assign an ein kleines Objekt hängen, kippte es in den langsamen Wörterbuch-Modus –
// dann kostet jede hineingeschriebene Zahl eine Allokation (Müllsammler-Ruckler).
// Neue Felder hier UND in Enemies.spawn eintragen.
function newEnemy() {
  return {
    type: '', def: null, look: null, x: 0, z: 0, y: 0, px: 0, pz: 0, py: 0, prot: 0,
    vx: 0, vz: 0, kvx: 0, kvz: 0, vy: 0, yOff: 0, ay: 0, avy: 0,
    hp: 0, maxHp: 0, r: 0, h: 0, scale: 1, speed: 0, dmg: 0, xp: 0, mass: 1,
    elite: false, boss: false, alive: false, dying: false, dyingT: 0, dead: false,
    rot: 0, flash: 0, slowT: 0, slow: 0, spin: 0, hitAt: -9, landAt: -9, hopCd: 0, crowdHop: false, bumps: 0,
    haltT: -9, haltD: 0, haltX: 0, haltY: 0, haltZ: 0, blitzT: -9,
    spawnT: 0, shootT: 0, phase: 0,
    fuseT: 0, warn: null, mode: 0, modeT: 0, cdx: 0, cdz: 1,
    chargeCd: 0, hop: 0, sx: 0, sz: 0, tx: 0, tz: 0, trailT: 0, awake: true,
    healT: 0, rootT: 0, confT: 0, confA: 0, stau: 0, umT: 0, umS: 1, umAt: -9, wild: false,
    hitT: new Float32Array(4), evoBurn: null, evoChill: null,
    // nur Darstellung (siehe animate/render)
    vrot: 0, pvrot: 0, gait: 0,
    castAt: -9, atkAt: -9, blockAt: -9, hitSeen: -9, castSeen: -9, atkSeen: -9, hitAnimAt: -9,
    vrotV: 0, mv: 0, gaitR: 0, aT: 0, aR: 1, oK: 0, oT: 0, oR: 1, oW: 0, oV: 1, oOut: false, vK: 0, vT: 0, vR: 1, vW: 0, nT: 0, nA: 0, lod: 1, vis: 0, ol: 0,
  };
}
const Enemies = {
  inst: {}, shadows: null, pool: [], queue: [],
  volk: '',    // Karte, deren Gegner gerade aufgestellt sind, und ihre Ebene
  ebene: 0,
  lodK: 1,     // Faktor auf die Detail-Schwellen (Dreiecks-Budget, siehe ENEMY_LOD)
  far: {},     // Typ -> einfache Fassung für entfernte Gegner (ohne Umriss)
  view: null,  // Sichtkegel der Kamera (Hilfsobjekte, einmal angelegt)
  muster: [],  // siehe proben
  kontur: null, // Umriss der Gegner aus Teilen
  skins: {},   // Typ -> gebackene Skelett-Figur (siehe aufstellen)
  init() {
    this.view = { fru: new THREE.Frustum(), pv: new THREE.Matrix4(), sph: new THREE.Sphere() };
    // Schockwelle der Bosse (entsteht erst im Kampf), siehe shockwaveMat
    if (typeof Warmup !== 'undefined') Warmup.add(() => new THREE.Mesh(Effects.wallGeo, shockwaveMat()));
    this.shadows = new Instancer(new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2),
      amBoden(new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false })), CONFIG.MAX_ENEMIES + 80);
    this.kontur = GFX.outline ? Crowd.outlineMaterial(0.022) : null;
    Crowd.init();
    this.proben();
    this.karte(W.look);
    // Sind die Bewegungen noch nicht geladen, die Gegner mit Skelett nachholen (meist noch im Hauptmenü)
    if (Crowd.ok && !Assets.has('anim_skel')) this.nachladen('anim_skel');
  },
  // Unsichtbare Muster, eines je Bauart: Damit sind alle Shader-Programme hinter dem Ladebildschirm fertig und bleiben es,
  // auch wenn beim Kartenwechsel sämtliche Gegner ausgetauscht werden.
  proben() {
    const hi = Settings.quality === 'high', g = new THREE.BufferGeometry(), tief = Crowd.rigDepthMaterial();
    for (const [k, n] of [['position', 3], ['normal', 3], ['color', 3], ['rigP', 4], ['aAuge', 3], ['crowdIdx', 4], ['crowdW', 4], ['crowdV', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * 3), n));
    if (Surf.on) g.setAttribute('aArt', new THREE.BufferAttribute(new Float32Array(3), 1));
    g.setIndex([0, 1, 2]);
    const m = (material, o = {}) => { const c = new CrowdMesh(g, material, 1, o); c.prime(); this.muster.push(c); };
    m(this.formMaterial('slime'), { shadow: hi, depth: tief, outline: this.kontur });
    m(Aufloesen.material(this.formMaterial('slime')));
    m(this.formMaterial('ghost'));
    if (!Crowd.ok) return;
    const T = Crowd.leer(), F = Crowd.vatLeer();
    m(Crowd.skinMaterial(T), { skin: true, shadow: hi, depth: hi ? Crowd.depthMaterial(T) : null, outline: GFX.outline ? Crowd.outlineMaterial(0.02, T) : null });
    m(Crowd.skinMaterial(T, F), { skin: true, shadow: hi, depth: hi ? Crowd.depthMaterial(T, F) : null });
    m(Aufloesen.material(Crowd.skinMaterial(T)), { skin: true });
  },
  // Lädt ein fehlendes Paket nach und stellt das Volk der Karte damit neu auf
  nachladen(name) {
    if (Assets.failed[name]) return;
    Assets.load([name]).then(() => { if (Assets.has(name) && (name === 'anim_skel' || name.startsWith('formen_' + this.volk))) this.besetzen(this.volk, true); }).catch((err) => console.warn('Gegner nicht umgestellt:', err && err.message));
  },
  // Stellt die Gegner einer Karte auf und gibt die der vorigen frei. neu: auch wenn die Karte schon steht
  besetzen(map, neu) {
    if (this.volk === map && this.ebene === W.ebene && !neu) return;
    const t0 = performance.now(), ids = volkVon(map);
    for (const id in this.inst) { this.inst[id].dispose(); Formen.weg(id); }
    for (const id in this.far) if (this.far[id]) this.far[id].dispose();
    this.inst = {}; this.far = {}; this.skins = {};
    Aufloesen.leeren(); Crowd.weg();
    this.volk = map; this.ebene = W.ebene; Crowd.volk = ids;
    for (const id of ids) this.aufstellen(id);
    for (const p of formenPakete(map, W.ebene)) if (!Assets.has(p)) this.nachladen(p);
    this.ms = Math.round(performance.now() - t0);
  },
  formMaterial(id) {
    const L = ENEMY_LOOK[id], K = Formen.da(id) ? Formen.kopf(id) : {};
    return Crowd.rigMaterial(mat({ vertexColors: true, rim: 0.3, rough: L.art === 'huepf' ? 0.32 : 0.7, transparent: !!L.geist, opacity: L.geist || 1 }), ENEMIES[id].fly ? 0 : 0.4, new THREE.Color(K.glut || 0xffa01e));
  },
  // Baut die Netze eines Gegners: nah (mit Umriss) und fern (gleiches Shader-Programm, weniger Ecken, kein Umriss)
  aufstellen(id) {
    const L = ENEMY_LOOK[id], cap = CONFIG.MAX_ENEMIES + 60, schatten = Settings.quality === 'high' && !L.geist, T = L.skelett ? Crowd.build(id) : null;
    if (!T) {
      const m = this.formMaterial(id), o = { shadow: schatten, depth: Crowd.rigDepthMaterial() };
      this.inst[id] = new CrowdMesh(enemyGeometry(id, 0), m, cap, Object.assign({ outline: L.geist ? null : this.kontur }, o));
      this.far[id] = new CrowdMesh(enemyGeometry(id, 1), m, cap, o);
      return;
    }
    // Skelett: die Bewegungen sind für alle mit diesem Körperbau schon gebacken (Crowd.build)
    const C = T.clips, one = [], run = C[L.lauf] || C[L.steh], cm = this.inst[id] = new CrowdMesh(T.geo, Crowd.skinMaterial(T), cap, {
      skin: true, shadow: schatten, depth: schatten ? Crowd.depthMaterial(T) : null, outline: GFX.outline ? Crowd.outlineMaterial(0.02, T) : null,
    });
    one[EA_SPAWN] = C.Spawn_Ground_Skeletons; one[EA_HIT] = C[L.treff]; one[EA_ATK] = C[L.hieb]; one[EA_CAST] = C[L.zauber]; one[EA_BLOCK] = C[L.block];
    one[EA_DEATH] = C[L.tod || 'Death_A']; one[EA_CHEER] = C.Cheer;
    this.skins[id] = { T, run, idle: C[L.steh], one, scale: L.mass, speed: Math.max(0.05, run.stride / run.dur), tip: T.tip };
    // Ferne Fassung als Vertex-Animation: wird nebenbei berechnet, bis dahin zeigen alle das volle Modell
    this.far[id] = null;
    Crowd.later(Crowd.vat(T, T.fern, new Set(gegnerClips(L))), (F) => {
      if (this.inst[id] !== cm) return;
      T.lod = F; T.pose = null;
      this.far[id] = new CrowdMesh(F.geo, Crowd.skinMaterial(T, F), cap, { skin: true, shadow: schatten, depth: schatten ? Crowd.depthMaterial(T, F) : null });
    });
  },
  // Je Karte (aus applyLook): ihre Gegner, die Bodenfarbe an den Füßen und die Farbe des Trefferblitzes. Weiß verschwände
  // auf Schnee – dort glühen Getroffene goldorange auf.
  blitz: 1,
  karte(L) {
    const schnee = !!L && _pc.set(L.colors.grassMid).r > 0.55;
    CROWD_BLITZ.value.setRGB(1, schnee ? 0.5 : 0.97, schnee ? 0.06 : 0.92);
    if (L) CROWD_BODEN.value.set(L.colors.grassMid);
    this.blitz = schnee ? 1.9 : 1;
    if (this.view) this.besetzen(W.map);
  },
  gewicht(e) { return smoothstep(0, e.oV, e.oW) * e.oV; }, // der Einmal-Animation, weich an und aus
  // Einmal-Animation eines Skeletts starten (start: Clipzeit, rate: Tempo)
  play(e, S, k, start, rate) {
    if (!S.one[k]) return;
    if (e.oK && !e.oOut && ENEMY_ANIM_PRIO[e.oK] > ENEMY_ANIM_PRIO[k]) return;
    // Was noch läuft, rückt eine Ebene tiefer (v…) und verschwindet weich unter der neuen Bewegung
    if (e.oK && e.oW > 0.04 && (!e.vK || e.oW > 0.5)) { e.vK = e.oK; e.vT = e.oT; e.vR = e.oR; e.vW = this.gewicht(e); }
    e.oK = k; e.oT = start; e.oR = rate; e.oOut = false; e.oW = k === EA_SPAWN ? 1 : 0;
    e.oV = k === EA_HIT && !e.vK ? 0.6 : 1; // Treffer: der Lauf scheint durch
  },
  spawn(typeId, x, z, opts = {}) {
    const def = ENEMIES[typeId];
    if (!this.inst[typeId]) this.aufstellen(typeId); // gehört nicht zum Volk der Karte
    const m = G.reife;
    const e = this.pool.pop() || newEnemy();
    const elite = !!opts.elite;
    const hpMul = enemyHpScale(m) * (elite ? 5 : 1) * (opts.hpMul || 1) * G.diff.hp * (1 + G.diff.grow * Math.min(m, REIFE));
    const y = groundHeight(x, z) + (def.fly || 0);
    // Felder einzeln setzen (nicht Object.assign), damit das Objekt schnell bleibt – siehe newEnemy
    e.type = typeId; e.def = def; e.look = ENEMY_LOOK[typeId]; e.wild = false; e.x = x; e.z = z; e.y = y; e.px = x; e.pz = z; e.py = y; e.prot = 0;
    e.vx = 0; e.vz = 0; e.kvx = 0; e.kvz = 0; e.vy = 0; e.yOff = 0; e.ay = 0; e.avy = 0;
    e.hp = def.hp * hpMul; e.maxHp = def.hp * hpMul;
    e.r = def.r * (elite ? 1.5 : 1); e.h = def.h * (elite ? 1.5 : 1); e.scale = elite ? 1.5 : 1;
    e.speed = def.speed * (1 + Math.min(m, REIFE) * 0.012) * (elite ? 0.9 : 1) * G.diff.speed * rand(0.92, 1.08);
    e.dmg = def.dmg * enemyDmgScale(m) * (elite ? 1.5 : 1) * G.diff.dmg;
    e.xp = def.xp * (1.25 + m * 0.035) * (elite ? 6 : 1); // zu Beginn mehr, damit die ersten Stufen zügig kommen
    e.mass = def.mass * (elite ? 3 : 1);
    e.elite = elite; e.boss = false; e.alive = true; e.dying = false; e.dyingT = 0; e.dead = false;
    e.rot = 0; e.flash = 0; e.slowT = 0; e.slow = 0; e.spin = 0; e.hitAt = -9; e.landAt = -9; e.hopCd = 0; e.crowdHop = false; e.bumps = 0;
    e.haltT = -9; e.haltD = 0; e.haltX = e.haltY = e.haltZ = 0; e.blitzT = -9;
    e.stau = 0; e.umT = 0; e.umAt = -9;
    e.spawnT = opts.instant ? 0 : 0.5;
    e.shootT = def.ranged ? rand(1, def.ranged.cd) : def.spikes ? rand(1, def.spikes.cd) : def.lob ? rand(1.5, def.lob.cd) : 0;
    e.phase = Math.random() * TAU;
    e.fuseT = 0; e.warn = null; e.mode = 0; e.modeT = 0; e.cdx = 0; e.cdz = 1;
    e.chargeCd = def.charge ? rand(1, def.charge.cd) : def.pounce ? rand(1, def.pounce.cd) : def.blink ? rand(2, def.blink.cd) : 0;
    e.hop = 0; e.sx = 0; e.sz = 0; e.tx = 0; e.tz = 0; e.trailT = 0; e.awake = !def.mimic;
    e.healT = def.heal ? rand(1.5, def.heal.cd) : def.raise ? rand(2.5, def.raise.cd) : 0;
    e.rootT = 0; e.confT = 0; e.confA = 0;
    // nur Darstellung (siehe animate/render)
    e.castAt = -9; e.atkAt = -9; e.blockAt = -9; e.hitSeen = -9; e.castSeen = -9; e.atkSeen = -9; e.hitAnimAt = -9;
    e.vrotV = 0; e.mv = 0; e.gaitR = 0; e.aT = 0; e.aR = 1; e.oK = 0; e.oT = 0; e.oR = 1; e.oW = 0; e.oV = 1; e.oOut = false; e.vK = 0; e.vT = 0; e.vR = 1; e.vW = 0; e.nT = 0; e.nA = 0; e.lod = 1; e.vis = 0; e.ol = 0;
    e.hitT.fill(0);
    // gleich in Richtung Held schauen, statt sich nach dem Auftauchen erst umzudrehen
    e.rot = e.prot = e.vrot = e.pvrot = Math.atan2(G.player.x - x, G.player.z - z);
    e.gait = e.phase * 7.3 % TAU; e.aT = e.phase;
    const S = this.skins[typeId];
    if (S && !opts.instant) this.play(e, S, EA_SPAWN, 0.3, 1.8);
    G.enemies.push(e);
    if (!opts.instant && (x - G.player.x) ** 2 + (z - G.player.z) ** 2 < 45 * 45) smokeBurst(x, y + 0.2, z, 3, 0x9a8f7a, 1.2, 1.2);
    return e;
  },
  update(dt) {
    const p = G.player, list = G.enemies, t = G.time;
    // Große Schleime zerfallen in kleine, der Totenbeschwörer holt Krieger aus dem Boden (gesammelt, damit keine Liste während
    // einer Schleife wächst)
    if (this.queue.length) {
      for (const q of this.queue) {
        if (q.grab) { if (list.length < CONFIG.MAX_ENEMIES) this.spawn(q.type, q.x, q.z); continue; }
        for (let k = 0; k < q.n && list.length < CONFIG.MAX_ENEMIES + 40; k++) {
          const a = (k / q.n) * TAU + Math.random();
          const c = this.spawn(q.type, q.x + Math.sin(a) * 0.4, q.z + Math.cos(a) * 0.4, { instant: true, hpMul: 0.8 });
          c.kvx = Math.sin(a) * 5; c.kvz = Math.cos(a) * 5; c.avy = 6.5; c.ay = 0.001;
        }
      }
      this.queue.length = 0;
    }
    Grid.rebuild(list);
    const H = CONFIG.MAP_HALF + 2, pr = 0.45;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dying) {
        e.dyingT -= dt;
        e.x += e.kvx * dt; e.z += e.kvz * dt;
        e.vy -= 30 * dt; e.yOff += e.vy * dt;
        const zerf = Aufloesen.passt(e), tief = zerf ? -(e.def.fly || 0) : -0.5; // zerf: bleibt nach dem Aufschlag liegen und zerfällt
        if (!zerf) e.spin += dt * 14;
        else if (e.yOff > tief + 0.02) e.spin = Math.min(1.5, e.spin + dt * 5);
        else { e.spin += (1.45 - e.spin) * Math.min(1, dt * 14); e.kvx *= 1 - 6 * dt; e.kvz *= 1 - 6 * dt; }
        if (zerf && e.vis && e.dyingT > 0.15 && e.dyingT < 0.85) Aufloesen.funken(e.x, e.y, e.z, e.r * 0.8, e.h * 0.7, 'elite', 1);
        // einmal auf dem Boden abprallen
        if (e.yOff < 0 && e.vy < -4 && !e.def.fly) { e.yOff = 0; e.vy *= -0.38; e.kvx *= 0.6; e.kvz *= 0.6; }
        if (zerf && e.yOff < tief) { e.yOff = tief; e.vy = 0; }
        e.y = groundHeight(e.x, e.z) + (e.def.fly || 0) + Math.max(e.yOff, tief);
        // fliegende Gegner stoßen lebende an (Kegeln)
        if (e.bumps < 3 && e.yOff < e.h * 1.2 && e.kvx * e.kvx + e.kvz * e.kvz > 16) {
          Grid.query(e.x, e.z, e.r * 0.9, (o) => {
            if (o.boss || o.ay > 0 || e.bumps >= 3) return;
            const k = 0.75 / Math.max(1, o.mass);
            o.kvx += e.kvx * k; o.kvz += e.kvz * k; o.hitAt = t;
            if (k * Math.hypot(e.kvx, e.kvz) > 5.5 && !o.def.fly) { o.avy = 5 + Math.random() * 2; o.ay = 0.001; }
            e.bumps++; e.kvx *= 0.7; e.kvz *= 0.7;
          });
        }
        if (e.dyingT <= 0) {
          e.dead = true;
          // eine Wolke, wo der Körper verschwindet, statt dass er einfach weg ist
          if (e.vis && !Aufloesen.passt(e) && enemyFxRefill().puff >= 1) {
            EnemyFx.puff--;
            deathPuffFx(e.x, e.y + e.h * 0.35, e.z, clamp(e.r * 1.6, 0.7, 1.8));
          }
        }
        continue;
      }
      if (e.spawnT > 0) e.spawnT -= dt;
      if (e.flash > 0) e.flash -= dt;
      if (e.slowT > 0) e.slowT -= dt;
      // Durch die Luft geschleudert (Rumms!): keine Steuerung bis zur Landung
      if (e.ay > 0 || e.avy > 0) {
        if (e.mode === 3) { e.mode = 0; e.hop = 0; }
        e.avy -= 32 * dt; e.ay += e.avy * dt;
        e.x += e.kvx * dt; e.z += e.kvz * dt;
        if (!e.crowdHop) e.spin += dt * 9;
        const d2 = Math.exp(-1.5 * dt); e.kvx *= d2; e.kvz *= d2;
        if (e.ay <= 0) { e.ay = 0; e.avy = 0; e.landAt = t; e.vx = e.vz = 0; e.spin = 0; e.crowdHop = false; }
        // Zündschnur ruht in der Luft: die Warnung wartet mit, damit sie bis zum Rumms sichtbar bleibt
        if (e.fuseT > 0 && e.warn) e.warn.t = Math.max(0, e.warn.t - dt);
        continue;
      }
      const def = e.def;
      const dx = p.x - e.x, dz = p.z - e.z;
      const d = Math.hypot(dx, dz) || 0.001;
      let mx = dx / d, mz = dz / d, face = Math.atan2(dx, dz);
      const slowK = e.slowT > 0 ? 1 - e.slow : 1;
      let sp = e.speed * slowK * (e.spawnT > 0 ? 0.25 : 1);
      // kurz vor dem Spieler abbremsen statt hineinzudrängen (kein Zittern)
      const rr = e.r + pr;
      if (!def.fly) sp *= smoothstep(rr * 0.8, rr * 1.6, d) * 0.85 + 0.15;
      // Unter halber Kraft rasten manche aus: schneller, rot vor Wut
      if (def.wut && !e.wild && e.hp < e.maxHp * 0.5) {
        e.wild = true; e.speed *= def.wut;
        addText(e.x, e.y + e.h + 0.6, e.z, 'Raserei!', '#ff5a3a');
        if (e.vis) ringFx(e.x, e.z, e.r * 2.6, 0xff3a1e, 0.35, 0.3);
      }
      // Sprengkobold, Knallpilz: Zündschnur läuft, dann Rumms
      const fu = def.fuse;
      if (fu) {
        if (e.fuseT > 0) {
          e.fuseT -= dt; sp *= 0.12;
          if (e.fuseT <= 0) { bomberBlast(e); continue; }
        } else if (d < fu.range && e.spawnT <= 0 && e.confT <= 0) {
          e.fuseT = fu.time;
          e.warn = warnFx(e.x, e.z, fu.r * e.scale, fu.time, fu.slow ? 0x4fc8ff : undefined);
          e.warn.follow = e;
          Sound.fuse();
        }
      }
      // Seuchenschleim: hinterlässt giftige (oder brennende) Pfützen
      const tr = def.trail;
      if (tr && e.spawnT <= 0) {
        e.trailT -= dt;
        if (e.trailT <= 0) { e.trailT = tr.every; addFire(e.x, e.z, tr.r * e.scale, tr.life, tr.dmg * enemyDmgScale(G.reife) * G.diff.dmg, e.type, tr.art); }
      }
      // Mimik: schläft als Truhe, bis man ihr zu nahe kommt oder sie trifft
      if (def.mimic && !e.awake) {
        if (d < def.mimic.wake || e.hp < e.maxHp) {
          e.awake = true; e.hitAt = t;
          addText(e.x, e.y + e.h + 0.6, e.z, 'Mimik!', '#ffcf33');
          Sound.chest();
        } else { e.vx = e.vz = 0; continue; }
      }
      if (def.loot) { // Schatzräuber: läuft weg statt anzugreifen
        if (!Treasure.steer(e, dt, d, dx, dz)) continue;
        mx = Treasure.mx; mz = Treasure.mz; face = Treasure.face; sp = Treasure.sp * slowK;
      }
      if (e.rootT > 0) { e.rootT -= dt; sp = 0; }
      if (e.confT > 0) {
        // verwirrt (Rauchbombe): irrt umher, greift nicht an
        e.confT -= dt;
        if (Math.random() < dt * 1.5) e.confA = Math.random() * TAU;
        mx = Math.sin(e.confA); mz = Math.cos(e.confA); face = e.confA;
        sp = e.rootT > 0 ? 0 : e.speed * 0.5 * slowK;
        e.mode = 0; e.hop = 0;
      } else {
        const rg = def.ranged, keep = rg ? rg.keep : def.keep;
        if (keep) {
          if (d < keep) { mx = -mx * 0.5; mz = -mz * 0.5; } else if (d < keep + 2.5) sp *= 0.1;
        }
        if (rg) {
          e.shootT -= dt;
          if (e.shootT <= 0 && d < rg.range && mayShoot(e, 1)) {
            e.shootT = rg.cd * rand(0.85, 1.15);
            const o = fireEnemyOrb(e.x, e.y + 1.1, e.z, dx / d, dz / d, rg.speed, rg.dmg * enemyDmgScale(G.reife) * G.diff.dmg, rg.color, rg.slow, rg.slowT);
            if (o) o.src = e.type;
            e.castAt = t;
          }
        }
        // Flammenschädel fliegen in Schlangenlinien
        if (def.weave) {
          const w = Math.sin(t * 3.2 + e.phase) * def.weave;
          mx += (-dz / d) * w; mz += (dx / d) * w;
        }
        // Schamane heilt die Gegner um sich herum
        const hl = def.heal;
        if (hl && e.spawnT <= 0) {
          e.healT -= dt;
          if (e.healT <= 0) { e.healT = hl.cd * rand(0.9, 1.1); shamanHeal(e, hl); }
        }
        // Totenbeschwörer: Krieger graben sich vor ihm aus dem Boden
        const rs = def.raise;
        if (rs && e.spawnT <= 0) {
          e.healT -= dt;
          if (e.healT <= 0 && d < 30) { e.healT = rs.cd * rand(0.9, 1.15); totenRuf(e, rs); }
        }
        // Keiler: scharren, dann geradeaus losstürmen
        const ch = def.charge;
        if (ch) {
          e.chargeCd -= dt;
          if (e.mode === 1) {
            e.modeT -= dt; sp = 0;
            if (Math.random() < 0.3) smokeBurst(e.x - Math.sin(e.rot) * 0.7, e.y + 0.1, e.z - Math.cos(e.rot) * 0.7, 1, 0xd8c9a8, 0.7, 1.2);
            if (e.modeT <= 0) { e.mode = 2; e.modeT = ch.time; e.cdx = Math.sin(e.rot); e.cdz = Math.cos(e.rot); Sound.charge(); }
          } else if (e.mode === 0 && e.chargeCd <= 0 && d > ch.min && d < ch.max && e.spawnT <= 0 && e.rootT <= 0) {
            e.mode = 1; e.modeT = ch.windup;
            addText(e.x, e.y + e.h + 0.7, e.z, '!', '#ff6a3a');
          }
        }
        // Spinne: Sprungangriff auf die Stelle, wo du gleich sein wirst
        const pc = def.pounce;
        if (pc && e.mode === 0) {
          e.chargeCd -= dt;
          if (e.chargeCd <= 0 && d > pc.min && d < pc.max && e.spawnT <= 0 && e.rootT <= 0) {
            e.mode = 3; e.modeT = 0; e.sx = e.x; e.sz = e.z;
            e.tx = clamp(p.x + p.vx * 0.3, -H, H); e.tz = clamp(p.z + p.vz * 0.3, -H, H);
          }
        }
        // Kobold: taucht plötzlich neben dir auf
        const bl = def.blink;
        if (bl && e.spawnT <= 0) {
          e.chargeCd -= dt;
          if (e.chargeCd <= 0 && d > bl.min && e.rootT <= 0) {
            e.chargeCd = bl.cd * rand(0.8, 1.3);
            const rauch = e.look.rauch || 0x4a4452;
            smokeBurst(e.x, e.y + 0.6, e.z, 6, rauch, 1, 2);
            const a = Math.random() * TAU, r = rand(3, 4.5);
            e.x = clamp(p.x + Math.sin(a) * r, -H, H); e.z = clamp(p.z + Math.cos(a) * r, -H, H);
            e.px = e.x; e.pz = e.z; e.vx = e.vz = 0; e.spawnT = 0.35;
            smokeBurst(e.x, groundHeight(e.x, e.z) + 0.6, e.z, 6, rauch, 1, 2);
            ringFx(e.x, e.z, 1.2, rauch, 0.3, 0.2);
            continue;
          }
        }
        // Stachelbiest: Stachelring
        const sk = def.spikes;
        if (sk) {
          e.shootT -= dt;
          if (e.shootT <= 0 && d < sk.range && e.spawnT <= 0 && mayShoot(e, 2)) {
            e.shootT = sk.cd * rand(0.85, 1.15);
            const off = Math.random() * TAU, dm = sk.dmg * enemyDmgScale(G.reife) * G.diff.dmg;
            for (let k = 0; k < sk.n; k++) {
              const a = off + (k / sk.n) * TAU;
              const o = fireEnemyOrb(e.x + Math.sin(a) * e.r, e.y + 0.5, e.z + Math.cos(a) * e.r, Math.sin(a), Math.cos(a), sk.speed, dm, sk.color);
              if (o) { o.low = true; o.r = 0.28; o.life = sk.range / sk.speed; o.src = e.type; }
            }
            e.castAt = t;
          }
        }
        // Troll, Vogelscheuche, Yeti: werfen Brocken mit Warnkreis
        const lb = def.lob;
        if (lb) {
          e.shootT -= dt;
          if (e.shootT <= 0 && d < lb.range && d > lb.min && e.spawnT <= 0 && mayShoot(e, 1.5)) {
            e.shootT = lb.cd * rand(0.85, 1.2);
            addRock(e.x, e.z, p.x + p.vx * 0.5, p.z + p.vz * 0.5, lb.dmg * enemyDmgScale(G.reife) * G.diff.dmg, 1.8, e.type, lb.art);
            e.castAt = t;
          }
        }
      }
      if (e.mode === 3) {
        const pc = def.pounce;
        e.modeT += dt;
        const k = Math.min(1, e.modeT / pc.time);
        e.x = lerp(e.sx, e.tx, k); e.z = lerp(e.sz, e.tz, k);
        e.hop = Math.sin(k * Math.PI) * pc.height;
        e.rot += angleDiff(e.rot, Math.atan2(e.tx - e.sx, e.tz - e.sz)) * Math.min(1, dt * 14);
        if (k >= 1) {
          e.mode = 0; e.hop = 0; e.chargeCd = pc.cd * rand(0.8, 1.2); e.landAt = t; e.vx = e.vz = 0;
          smokeBurst(e.x, groundHeight(e.x, e.z) + 0.1, e.z, 3, 0xd8c9a8, 0.7, 1.5);
        }
        e.kvx *= Math.exp(-6 * dt); e.kvz *= Math.exp(-6 * dt);
        continue;
      }
      if (e.mode === 2) {
        e.modeT -= dt;
        const cs = e.rootT > 0 ? 0 : def.charge.speed * slowK;
        e.vx = e.cdx * cs; e.vz = e.cdz * cs;
        if (Math.random() < 0.5) smokeBurst(e.x - e.cdx * 0.8, e.y + 0.15, e.z - e.cdz * 0.8, 1, 0xd8c9a8, 0.8, 1.5);
        if (e.modeT <= 0 || e.rootT > 0) { e.mode = 0; e.chargeCd = def.charge.cd * rand(0.8, 1.2); }
      } else {
        const k = Math.min(1, dt * 7);
        if (e.umT > 0) { e.umT -= dt; const s = 0.97 * e.umS, x = mx; mx = x * 0.26 - mz * s; mz = x * s + mz * 0.26; } // um ein Hindernis herum
        e.vx += (mx * sp - e.vx) * k; e.vz += (mz * sp - e.vz) * k;
        e.rot += angleDiff(e.rot, face) * Math.min(1, dt * (e.mode === 1 ? 12 : 7));
      }
      e.x += (e.vx + e.kvx) * dt;
      e.z += (e.vz + e.kvz) * dt;
      const decay = Math.exp(-6 * dt);
      e.kvx *= decay; e.kvz *= decay;
    }
    // Gegner schieben sich gegenseitig weg (weich, damit nichts zittert)
    for (let i = 0; i < list.length; i++) {
      const a = list[i];
      if (!a.alive || a.def.fly || a.ay > 0 || a.mode === 3) continue;
      const gx = Grid.idx(a.x), gz = Grid.idx(a.z);
      for (let oz = -1; oz <= 1; oz++) {
        for (let ox = -1; ox <= 1; ox++) {
          const cx = gx + ox, cz = gz + oz;
          if (cx < 0 || cz < 0 || cx >= Grid.n || cz >= Grid.n) continue;
          let j = Grid.head[cz * Grid.n + cx];
          while (j !== -1) {
            if (j > i) {
              const b = list[j];
              if (b.alive && !b.def.fly && b.ay <= 0) {
                const dx = b.x - a.x, dz = b.z - a.z, rr = a.r + b.r;
                const d2 = dx * dx + dz * dz;
                if (d2 < rr * rr && d2 > 1e-6) {
                  const d = Math.sqrt(d2), ov = (rr - d) / d * 0.35;
                  const wa = b.mass / (a.mass + b.mass), wb = 1 - wa;
                  a.x -= dx * ov * wa; a.z -= dz * ov * wa;
                  b.x += dx * ov * wb; b.z += dz * ov * wb;
                  // weggeschleuderte Gegner schubsen ihre Nachbarn mit (Dominoeffekt)
                  const ka = a.kvx * a.kvx + a.kvz * a.kvz, kb = b.kvx * b.kvx + b.kvz * b.kvz;
                  if (ka > 20 && ka > kb) { b.kvx += a.kvx * 0.3 * wb; b.kvz += a.kvz * 0.3 * wb; a.kvx *= 0.85; a.kvz *= 0.85; }
                  else if (kb > 20) { a.kvx += b.kvx * 0.3 * wa; a.kvz += b.kvz * 0.3 * wa; b.kvx *= 0.85; b.kvz *= 0.85; }
                  // stark eingequetscht: der Leichtere klettert über den anderen hinweg
                  if (d < rr * 0.42 && t > a.hopCd && t > b.hopCd) {
                    const c = a.mass <= b.mass ? a : b;
                    if (!c.def.fly && !c.def.loot && c.mode === 0 && c.spawnT <= 0) {
                      c.crowdHop = true; c.ay = 0.001; c.avy = 5.5 + Math.random() * 1.5;
                      const px = p.x - c.x, pz = p.z - c.z, pd = Math.hypot(px, pz) || 1;
                      c.kvx = (px / pd) * 2.6; c.kvz = (pz / pd) * 2.6;
                      c.hopCd = t + 2.5 + Math.random() * 2;
                    }
                  }
                }
              }
            }
            j = Grid.next[j];
          }
        }
      }
    }
    // Hindernisse, Rand, Höhe und Kontaktschaden
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (!e.alive) continue;
      // Flieger und Springende (blocked) kommen über Zäune und Steine hinweg
      if (!e.def.phase && pushOutOfObstacles(e, e.r * 0.8, e.crowdHop ? Math.max(2.2, e.ay) : e.ay + (e.def.fly || 0))) this.blocked(e, p, dt);
      e.x = clamp(e.x, -H, H); e.z = clamp(e.z, -H, H);
      const gh = groundHeight(e.x, e.z);
      e.y = gh + e.ay + e.hop + (e.def.fly ? e.def.fly + Math.sin(t * 3 + e.phase) * 0.3 : 0);
      if (e.ay > 0 || e.spawnT > 0 || e.confT > 0 || !e.awake || e.def.loot) continue;
      const dx = e.x - p.x, dz = e.z - p.z, rr = e.r + pr;
      const d2 = dx * dx + dz * dz;
      if (d2 < (rr + 0.12) * (rr + 0.12)) {
        if (p.y < e.y + e.h - 0.05 && p.y + 1.7 > e.y) {
          hurtPlayer(e.mode === 2 ? e.dmg * 1.4 : e.dmg, e.type, e.x, e.z);
          if (!e.def.fly && d2 < rr * rr * 0.8) {
            const d = Math.sqrt(d2) || 0.01, push = (rr * 0.9 - d) / d * 0.3;
            e.x += dx * push; e.z += dz * push;
          }
        }
      }
    }
    this.animate(dt);
  },
  // Steckt ein Gegner vor einem Hindernis fest (W.hit), springt er über Zaun oder Stein und läuft um Haus oder Baum herum
  blocked(e, p, dt) {
    const dx = p.x - e.x, dz = p.z - e.z, d = Math.hypot(dx, dz) || 1, o = W.hit, t = G.time;
    if (d < 3 || e.mode !== 0 || e.ay > 0 || e.umT > 0 || e.rootT > 0 || e.confT > 0 || e.spawnT > 0 || e.fuseT > 0 || !e.awake || e.def.loot) return;
    if (((e.x - e.px) * dx + (e.z - e.pz) * dz) / d > 0.3 * e.speed * dt) { e.stau = Math.max(0, e.stau - dt); return; }
    if ((e.stau += dt) < 0.3) return;
    e.stau = 0;
    if (o.h < 2.2 && !e.def.fly) {
      const v = Math.sqrt(64 * (o.h + 0.3)), w = clamp((o.r + e.r) * 3 * (16 / v), 3, 8); // so hoch und weit, dass er drüben landet
      e.crowdHop = true; e.ay = 0.001; e.avy = v; e.kvx = (dx / d) * w; e.kvz = (dz / d) * w;
      return;
    }
    // Seite, auf der es kürzer ist; hilft das nicht gleich, dieselbe Seite länger
    const again = t - e.umAt < 2.5;
    if (!again) e.umS = (o.x - e.x) * dz - (o.z - e.z) * dx > 0 ? 1 : -1;
    e.umT = again ? 1.8 : 0.8; e.umAt = t;
  },
  removeDead() {
    const list = G.enemies;
    let w = 0;
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.dead) this.pool.push(e); else list[w++] = e;
    }
    if (w !== list.length) {
      list.length = w;
      Grid.rebuild(list); // Indizes im Raster passen sonst nicht mehr zur Liste
    }
  },
  // Nur Darstellung: Blickrichtung (Feder), Schrittphase und Animationen. Ändert keine Spielwerte.
  animate(dt) {
    const list = G.enemies, t = G.time, p = G.player;
    const cheer = G.gefallen && (G.state === 'ending' || G.state === 'gefallen');   // Held gefallen: die Skelette jubeln
    for (let i = 0; i < list.length; i++) {
      const e = list[i], L = e.look;
      // Blickrichtung folgt e.rot über eine kritisch gedämpfte Feder: kein Ruck bei Richtungswechseln
      e.pvrot = e.vrot;
      e.vrotV += (angleDiff(e.vrot, e.rot) * 196 - e.vrotV * 28) * dt;
      e.vrot += e.vrotV * dt;
      if (e.vrot > Math.PI) e.vrot -= TAU; else if (e.vrot < -Math.PI) e.vrot += TAU;
      // Tempo (0..1) und Schrittphase
      const air = e.ay > 0 && !e.dying;
      const sp = e.dying ? 0 : Math.hypot(e.vx, e.vz);
      const tgt = air ? 1 : e.mode === 3 ? 0.25 : Math.min(1.3, sp / Math.max(0.1, e.speed * 0.8));
      e.mv += (tgt - e.mv) * Math.min(1, dt * 8);
      if (L.takt) e.gaitR = L.takt[0] + e.mv * L.takt[1]; // Flügel und Schleier: fester Takt
      else if (e.dying) e.gaitR *= 0.92;
      else e.gaitR = air ? 16 : Math.min(26, (sp / ((L.gang || GANG)[0] * e.scale)) * TAU);
      e.gait += e.gaitR * dt;
      if (e.gait > 628.3185) e.gait -= 628.3185; // 100 volle Zyklen: Phase bleibt stetig
      // Nahkampf: in Reichweite des Helden ausholen (Arme, Skelett-Hieb)
      if (!e.dying && !air && e.awake && e.spawnT <= 0 && e.confT <= 0 && t - e.atkAt > 1.1) {
        const dx = p.x - e.x, dz = p.z - e.z, rr = e.r + 1.35;
        if (dx * dx + dz * dz < rr * rr) e.atkAt = t;
      }
      const S = this.skins[e.type];
      if (!S) { // Haltung im Anlauf, im Ansturm und im Sprung: weich nachgeführt
        const m = e.mode, k = Math.min(1, dt * 20);
        const nt = m === 3 ? -0.45 + 0.8 * smoothstep(0.2, 0.8, e.modeT / e.def.pounce.time) : m === 2 ? 0.28 : m === 1 ? -0.12 : 0.07 * Math.min(1, e.mv);
        e.nT += (nt - e.nT) * k; e.nA += ((m === 1 ? 0.7 : m === 2 ? 0.6 : 0) - e.nA) * k;
        continue;
      }
      // Skelett: Lauf-Clip im Tempo der Bewegung (Füße rutschen möglichst wenig)
      const ms = sp / (S.scale * e.scale);
      e.aR = Math.min(2.1, Math.max(0.65, ms / S.speed));
      e.aT += e.aR * dt;
      if (e.aT > S.run.dur * 500) e.aT -= S.run.dur * 500;
      // Ereignisse -> Einmal-Animationen
      const jubel = (cheer && e.awake) || e.mode === TR_LAUGH; // der Schatzräuber lacht einen aus
      if (e.dying) { if (e.oK !== EA_DEATH) this.play(e, S, EA_DEATH, 0, 1.25); }
      else if (jubel) { if (e.oK !== EA_CHEER) this.play(e, S, EA_CHEER, (e.phase % 1) * 0.6, 1); }
      else {
        if (e.hitAt !== e.hitSeen) {
          e.hitSeen = e.hitAt;
          if (t - e.hitAt < 0.1 && t - e.hitAnimAt > 0.5) {
            e.hitAnimAt = t;
            this.play(e, S, e.blockAt === e.hitAt && S.one[EA_BLOCK] ? EA_BLOCK : EA_HIT, e.blockAt === e.hitAt ? 0.25 : 0.05, 1.5);
          }
        }
        if (e.castAt !== e.castSeen) { e.castSeen = e.castAt; if (S.one[EA_CAST]) this.play(e, S, EA_CAST, 0.15, 1.35); }
        if (e.atkAt !== e.atkSeen) { e.atkSeen = e.atkAt; this.play(e, S, EA_ATK, 0.05, 1.3); }
      }
      if (e.oK) {
        const k = e.oK, c = S.one[k];
        e.oT += e.oR * dt;
        if (e.vK) e.vT += e.vR * dt;
        // wann ausblenden: Auftauchen nach dem Landen, Treffer nach dem Zucken, sonst kurz vor Clipende
        const end = k === EA_SPAWN ? 1.45 : k === EA_HIT || k === EA_BLOCK ? 0.5 : k === EA_DEATH ? 1e9 : k === EA_CHEER ? (jubel ? 1e9 : 0) : c.dur * 0.86;
        if (e.oT >= end) e.oOut = true;
        if (e.oOut) { e.oW -= dt * 5; if (e.oW <= 0) { e.oK = 0; e.oW = 0; e.vK = 0; } }
        else e.oW = Math.min(e.oV, e.oW + dt * (k === EA_DEATH ? 14 : k === EA_HIT ? 7 : 9));
        if (e.oW >= 1) e.vK = 0; // ganz verdeckt
      }
    }
  },
  // Leuchtpunkt eines Gegners (ENEMY_LOOK: licht) am Weltpunkt w. zu: 0…1 bei einer Aktion; Feuer flackert
  leuchten(li, w, zu, t, s) {
    const f = li.f, fl = f[0] > 0.9 ? 1 + Math.sin(t * 23) * 0.09 + Math.sin(t * 37) * 0.06 : 1 + Math.sin(t * 5) * 0.06;
    FX.glow.add(w.x, w.y, w.z, (li.g + li.a * zu) * fl * s, f[0], f[1], f[2], Math.min(0.95, li.k + 0.25 * Math.min(1, zu) * (li.a > 0 ? 1 : 0)));
  },
  render(a) {
    const t = G.time, da = a * SIM_DT;
    for (const k in this.inst) this.inst[k].begin();
    for (const k in this.far) { const f = this.far[k]; if (f) f.begin(); }
    for (const k in Aufloesen.weg) { const w = Aufloesen.weg[k], c = AUF_FARBEN.elite, g = Klar.w.rand; w.begin(); w.mesh.material.userData.aufU.uAufFarbe.value.set(c[0] * g, c[1] * g, c[2] * g); }
    for (const m of this.muster) if (m.mesh.count) { m.begin(); m.end(); } // nur im allerersten Bild, siehe CrowdMesh.prime
    const q = Settings.quality, niedrig = q === 'low', sh = this.shadows, blob = !GFX.bloom; // auf Hoch werfen Gegner echte Schatten
    sh.begin();
    // Nur zeichnen, was im Bild ist: Kamera des letzten Bildes (sie wird erst danach nachgeführt),
    // darum mit Rand; auf Hoch größer, weil Gegner knapp außerhalb noch Schatten ins Bild werfen.
    const V = this.view, cam = W.camera, cp = cam.position, sp = V.sph;
    V.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    V.fru.setFromProjectionMatrix(V.pv);
    const margin = q === 'high' ? 3 : 1.2;
    // Detailstufe nach Abstand zur Kamera (siehe ENEMY_LOD)
    const nearD = Math.max(G.camDist || 11, 9) * this.lodK * (ENEMY_LOD[q] || 1.4), band = ENEMY_LOD.band;
    const in2 = (nearD - band) * (nearD - band), out2 = (nearD + band) * (nearD + band);
    const ol = GFX.outline, olEnd = nearD - band, fade = ENEMY_LOD.fade;
    const shadowX = q === 'high' && GFX.shadows ? 1 : 0, Bz = this.blitz, viele = BlitzMenge.jeBild();
    let cost = 0;
    for (const k in this.far) { const f = this.far[k]; if (f) f.want = 0; }
    // Vorlauf: sichtbar? Detailstufe, Umriss-Stärke. Gegner mit Umriss kommen zuerst in die
    // Instancer; der Umriss zeichnet dann nur diesen vorderen Teil (keine leeren Umrisse).
    for (const e of G.enemies) {
      const x = ilerp(e.px, e.x, a), z = ilerp(e.pz, e.z, a), y = ilerp(e.py, e.y, a);
      sp.center.set(x, y + e.h * 0.5, z); sp.radius = e.h * 0.75 + e.r + margin;
      if (!V.fru.intersectsSphere(sp)) { e.vis = 0; continue; }
      const dx = x - cp.x, dy = y - cp.y, dz = z - cp.z, d2 = dx * dx + dy * dy + dz * dz;
      if (e.lod) { if (d2 < in2) e.lod = 0; } else if (d2 > out2) e.lod = 1;
      const F = e.lod ? this.far[e.type] : null;
      if (F) F.want++;
      e.ol = ol && !e.lod ? clamp((olEnd - Math.sqrt(d2)) / fade, 0, 1) : 0;
      e.vis = e.ol > 0 ? 1 : 2;
    }
    // ferne Stufe je Typ nur, wenn sie genug spart (mit Spielraum, damit sie nicht flackert)
    for (const k in this.far) {
      const f = this.far[k];
      if (!f) continue;
      const gain = f.want * (this.inst[k].tri - f.tri) * (1 + shadowX);
      f.use = gain >= (f.use ? ENEMY_LOD.batch * 0.6 : ENEMY_LOD.batch);
    }
    for (let pass = 1; pass <= 2; pass++) {
      if (pass === 2) {
        for (const k in this.inst) this.inst[k].cut();
        for (const k in this.far) { const f = this.far[k]; if (f) f.cut(); }
      }
      for (const e of G.enemies) {
        if (e.vis !== pass) continue;
        let x = ilerp(e.px, e.x, a), y = ilerp(e.py, e.y, a), z = ilerp(e.pz, e.z, a);
        // Hit Stop: Wer getroffen wurde, hängt einen Augenblick fest und zittert; dann holt er den Rückstand auf
        let los = 1; // 0: hängt fest, 1: frei
        const hz = t - e.haltT - e.haltD;
        if (hz < HALT_NACH) {
          if (hz > 0) { const u = hz / HALT_NACH; los = u * u * (3 - 2 * u); } else {
            los = 0;
            const v = Math.hypot(e.kvx, e.kvz), zi = Wucht.zittern(e.phase) * (0.04 + e.r * 0.07) / (v || 1);
            x += e.kvx * zi; z += e.kvz * zi;
          }
          x += (e.haltX - x) * (1 - los); y += (e.haltY - y) * (1 - los); z += (e.haltZ - z) * (1 - los);
        }
        // wenige Ferne lohnen keinen eigenen Draw-Call: dann mit dem vollen Modell
        const F = e.lod ? this.far[e.type] : null, far = F && F.use ? F : null;
        const S = this.skins[e.type], auf = e.dying && Aufloesen.passt(e) ? Aufloesen.stand(e) : 0;
        let inst = far || this.inst[e.type];
        if (auf > 0) { const w = Aufloesen.mesh(e.type); if (w.n < w.cap) inst = w; }
        const zerf = auf > 0 && inst.cap === 6;
        cost += inst.tri * (1 + shadowX + (pass === 1 && inst.outline ? 1 : 0));
        let sx = e.scale, sy = e.scale, sz = e.scale, tilt = 0, roll = 0, act = 0;
        let mv = Math.min(1, e.mv); const L = e.look, art = L.art, li = e.dying ? null : L.licht, rot = alerp(e.pvrot, e.vrot, a);
        let ph = e.gait + e.gaitR * da;
        let r = 1, g = 1, b = 1;
        // Ausholen (Nahkampf) bzw. Zaubern/Schießen: 0 -> 1 -> 0
        const au = (t - Math.max(e.atkAt, e.castAt)) / 0.45;
        if (au >= 0 && au < 1) act = Math.sin(au * Math.PI);
        // in Kurven leicht hineinlegen
        roll = clamp(-e.vrotV * 0.03, -0.2, 0.2) * (e.def.fly ? 1.6 : 1);
        if (S) {
          // Skelett: Gang und Gesten kommen aus den gebackenen Clips, hier nur ein leichtes Wiegen
          tilt = 0.05 * mv;
        } else if (art === 'truhe') {
          if (e.awake) {
            // Hüpft und schnappt: der Deckel geht beim Sprung auf und beim Landen zu
            const hp = Math.abs(Math.sin(t * 9 + e.phase));
            y += hp * 0.4; sy *= 0.9 + hp * 0.2; tilt = -0.12 + hp * 0.1;
            act = 0.3 + hp * 0.7; ph = t * 9 + e.phase; mv = 1; // Zunge und Arme sind draußen
          } else { sy *= 0.97; act = 0.025 + Math.sin(t * 1.6 + e.phase) * 0.025; mv = 0; } // atmet: Wer hinsieht, bemerkt den Spalt
        } else if (art === 'huepf') {
          // Hüpfen: im Sprung gestreckt, bei der Landung platt; im Stand nur wabbeln
          const s1 = Math.sin(ph), k = Math.min(1, e.mv * 1.4);
          y += Math.max(0, s1) * L.gang[1] * k * e.scale;
          const st = s1 * 0.17 * k + Math.sin(t * (e.def.r > 0.7 ? 6 : 9) + e.phase) * 0.12 * (1 - k);
          sy *= 1 + st; sx *= 1 - st * 0.55; sz *= 1 - st * 0.55;
          tilt = Math.cos(ph) * 0.14 * k;
        } else if (art === 'flatter') {
          // Der Flügelschlag hebt den Körper; leicht nach vorn geneigt
          y += L.takt[0] > 25 ? Math.sin(t * 7 + e.phase) * 0.06 : Math.sin(ph + 0.9) * 0.12;
          tilt = 0.12 + 0.14 * mv;
        } else if (art === 'schweb') {
          y += Math.sin(t * 2 + e.phase) * 0.2;
          tilt = 0.1 + 0.14 * mv; roll += Math.sin(t * 1.3 + e.phase) * 0.07;
          act = Math.max(act, 0.25 + Math.sin(t * 2 + e.phase) * 0.12);
        } else if (art === 'schwarm') {
          y += Math.sin(t * 5 + e.phase) * 0.15;
          roll += Math.sin(t * 3.2 + e.phase) * 0.4; tilt = 0.15;
        } else {
          const gt = L.gang || GANG, s2 = Math.sin(ph);
          // Körper am höchsten, wenn das Standbein senkrecht steht; dazu Watscheln
          y += Math.abs(Math.cos(ph)) * gt[1] * mv * e.scale;
          roll += s2 * gt[2] * mv;
          tilt = e.nT; act = Math.max(act, e.nA);
          if (e.mode === 1) { // scharrt vor dem Ansturm
            roll = Math.sin(t * 34) * 0.07 * e.nA / 0.7; act = e.nA * (1 + Math.sin(t * 30) * 0.28);
            const pu = 0.5 + 0.5 * Math.sin(t * 22);
            r = 1.3 + pu * 0.6; g = b = 0.75;
          }
          if (e.def.spikes) { const pf = 1 + act * 0.16; sx *= pf; sy *= pf; sz *= pf; }
        }
        let zu = act; // Leuchten: heller bei einer Aktion und nach einem Zauber
        if (e.fuseT > 0 && !e.dying) { // brennende Zündschnur: schwillt an und blinkt
          const k = 1 - e.fuseT / e.def.fuse.time, s3 = 1 + k * 0.35 + Math.sin(t * 40) * 0.04 * k;
          sx *= s3; sy *= s3; sz *= s3; act = k; zu = 1.4;
          if (Math.sin(t * (14 + k * 34)) > 0) { if (e.def.fuse.slow) { r = 1.1; g = 1.7; b = 2.4; } else { r = 2.3; g = b = 1.1; } }
        }
        if (e.wild && !e.dying) {
          r *= 1.4; g *= 0.72; b *= 0.66;
          FX.glow.add(x, y + e.h * 0.78, z, e.r * 1.9, 1, 0.16, 0.05, 0.16 + 0.05 * Math.sin(t * 11 + e.phase));
        }
        if (e.def.loot && !e.dying) {
          if (e.mode === TR_LAUGH) y += Math.abs(Math.sin(t * 10.5)) * 0.3; // hüpft vor Lachen auf der Stelle
          else if (e.mode === TR_PORTAL) {
            const k = clamp(e.modeT / Treasure.PORTAL, 0, 1), k2 = 1 - (1 - k) * (1 - k);
            y += Math.sin(k * Math.PI) * 0.9; sx *= k2; sy *= k2; sz *= k2; act = 1;
          }
        }
        if (li) {
          zu = Math.max(zu, e.castAt > 0 ? Math.exp(-(t - e.castAt) * 4) : 0);
          if (li.p) this.leuchten(li, enemyPoint(x, y, z, rot, e.scale * (S ? S.scale : 1), li.p[0], li.p[1], li.p[2]), zu, t + e.phase, e.scale);
        }
        if (e.confT > 0 && !e.dying) {
          const ca = t * 6 + e.phase;
          FX.glow.add(x + Math.sin(ca) * 0.4, y + e.h + 0.25, z + Math.cos(ca) * 0.4, 0.4, 1, 0.9, 0.4, 0.9);
          FX.glow.add(x - Math.sin(ca) * 0.4, y + e.h + 0.25, z - Math.cos(ca) * 0.4, 0.4, 1, 0.9, 0.4, 0.9);
        }
        // Treffer: zusammenquetschen und nachfedern; Landung: abfedern; Schuss: Rückstoß
        const th = e.haltT === e.hitAt ? Math.max(0, t - e.hitAt - e.haltD) : t - e.hitAt, hk = th < 0.5 ? Math.exp(-th * 9) * Math.cos(th * 23) : 0;
        const lk = Math.exp(-(t - e.landAt) * 10), ck = Math.exp(-(t - e.castAt) * 12);
        const q = S ? hk * 0.17 + lk * 0.12 + ck * 0.035 : hk * 0.27 + lk * 0.3 + ck * 0.1;
        sy *= 1 - q; sx *= 1 + q * 0.6; sz *= 1 + q * 0.6;
        // Weggestoßene lehnen sich in die Stoßrichtung (Schwere bleiben stehen, sie bekommen kaum Stoß ab)
        if (!e.dying && (e.kvx > 1 || e.kvx < -1 || e.kvz > 1 || e.kvz < -1)) {
          const rs = Math.sin(rot), rc = Math.cos(rot);
          tilt += clamp((e.kvx * rs + e.kvz * rc) * 0.055, -0.5, 0.5); roll -= clamp((e.kvx * rc - e.kvz * rs) * 0.055, -0.5, 0.5);
        }
        // Auftauchen: aus dem Boden ploppen (Skelette graben sich per Animation heraus)
        if (e.spawnT > 0 && !S) {
          const k = 1 - e.spawnT / 0.5, u = k - 1, s = Math.max(0, 1 + 2.7 * u * u * u + 1.7 * u * u);
          y -= (1 - Math.min(1, k * 1.5)) * e.h * 0.6; sx *= s; sy *= s; sz *= s;
        }
        const dreh = e.spin * los;
        if (e.ay > 0 && !e.dying) tilt = S ? dreh * 0.5 : dreh;
        if (e.dying) {
          // erst fliegen (Skelette fallen dabei auseinander), am Ende zusammenschrumpfen
          const T = Aufloesen.zeit(e), k = zerf ? 1 : Math.min(1, Math.max(0, e.dyingT / T) * 2.6);
          tilt = S ? dreh * 0.22 : dreh; sx *= k; sy *= k; sz *= k;
          // breite Tiere kippen beim Zerfallen auf die Seite statt auf die Nase
          if (!S && T > DYING_TIME && e.h < e.r * 2.6) { roll = tilt; tilt = 0; }
          if (!S) { const st = clamp(e.vy * 0.018, -0.14, 0.14); sy *= 1 + st; sx *= 1 - st * 0.5; sz *= 1 - st * 0.5; }
        }
        if (e.elite) { r *= 1.5; g *= 1.2; b *= 0.45; }
        let fl = 0;
        const bz = GFX.time - e.blitzT;
        if (zerf) fl = auf;
        else if (bz < BLITZ_HELL + BLITZ_ROT) {
          if (bz > BLITZ_HELL) { const q = 1 - (bz - BLITZ_HELL) / BLITZ_ROT; r *= 1 + q * 0.7; g *= 1 - q * 0.45; b *= 1 - q * 0.5; }
          fl = 0.92 * viele * clamp(1 - (bz - BLITZ_HELL) / BLITZ_WEG, 0, 1);
          if (fl > 0) { const h = Bz > 1 ? 1 : S ? 1.08 : 1.5; r += (h - r) * fl; g += (h - g) * fl; b += (h - b) * fl; fl *= Bz; }
        }
        if (S) {
          const k = S.scale;
          if (!inst.add(x, y, z, tilt, rot, roll, sx * k, sy * k, sz * k, r, g, b)) continue;
          inst.fade(e.ol);
          const stand = 1 - Math.min(1, mv * 1.8); // im Stand: in die Ruhe-Animation überblenden
          if (far) { // Vertex-Animation: nur der wichtigste Clip
            const o = e.oK && e.oW > 0.5;
            inst.anim(o ? Crowd.frame(S.one[e.oK].fern, e.oT + e.oR * da, e.oK === EA_CHEER)
              : stand > 0.5 ? Crowd.frame(S.idle.fern, t * 0.9 + e.phase, true) : Crowd.frame(S.run.fern, e.aT + e.aR * da, true), 0, 0, 0, 0, fl);
          }
          if (!far || (S.tip && li)) {
            // A: Laufen, B darüber: Stehen – oder die abgelöste Bewegung –, C darüber: Hieb, Treffer, Tod …
            let A = Crowd.frame(S.run, e.aT + e.aR * da, true), B = 0, C = 0, wb = stand > 0.01 ? stand : 0, wc = 0;
            if (wb > 0) B = Crowd.frame(S.idle, t * 0.9 + e.phase, true);
            if (e.vK) {
              if (wb > 0.5) A = B;
              B = Crowd.frame(S.one[e.vK], e.vT + e.vR * da, false); wb = e.vW;
            }
            if (wb > 0.99) { A = B; wb = 0; }
            if (e.oK) { C = Crowd.frame(S.one[e.oK], e.oT + e.oR * da, e.oK === EA_CHEER); wc = this.gewicht(e); }
            if (wc > 0.99) { A = C; wb = wc = 0; }
            if (niedrig) { // dort zeigt der Shader nur A: das Wichtigste
              if (wc > 0.5 && e.oK !== EA_HIT) A = C; else if (wb > 0.5) A = B;
              wb = wc = 0;
            }
            if (!far) inst.anim(A, B, wb, C, wc, fl);
            if (S.tip && li) { // leuchtende Stabspitze, brennende Lunte: folgt der Hand
              const hp = Crowd.handPoint(S.T, A, B, wb, C, wc, S.tip);
              this.leuchten(li, enemyPoint(x, y, z, rot, k * e.scale, hp[0], hp[1], hp[2]), zu, t + e.phase, e.scale);
            }
          }
        } else {
          if (!inst.add(x, y, z, tilt, rot, roll, sx, sy, sz, r, g, b)) continue;
          inst.pose(ph, mv, act, fl);
          inst.fade(e.ol);
        }
        if (Kontakt.an) {
          if (!e.dying) Kontakt.dazu(x, z, e.r, y, e.lod ? 0 : e.h, 0.45);
        } else if (blob && !e.dying) {
          const s = e.r * 2.1;
          sh.add(x, groundHeight(x, z) + 0.05, z, 0, 0, 0, s, 1, s);
        }
        if (e.elite && !e.dying) FX.glow.add(x, y + e.h * 0.6, z, e.r * 3.2, 1, 0.75, 0.2, 0.18);
      }
    }
    for (const k in this.inst) this.inst[k].end();
    for (const k in this.far) { const f = this.far[k]; if (f) f.end(); }
    for (const k in Aufloesen.weg) Aufloesen.weg[k].end();
    sh.end();
    // Budget halten: Schwelle weich nachführen (wirkt ab dem nächsten Bild)
    const budget = ENEMY_LOD.budget[q] || ENEMY_LOD.budget.mid;
    if (cost > budget) this.lodK = Math.max(0.35, this.lodK - 0.03);
    else if (cost < budget * 0.85) this.lodK = Math.min(1, this.lodK + 0.01);
  },
};

// Hit Stop je Figur: s Sekunden bleibt sie im Bild an dieser Stelle hängen (siehe TREFFER_HALT und Enemies.render)
let KNALL = false; // true, solange explode() Schaden verteilt
// Trefferblitz der Gegner in echter Zeit: zwei Bilder hell, dann rot ausklingend. Dauerfeuer lässt ihn nicht stehen bleiben
const BLITZ_HELL = 0.034, BLITZ_WEG = 0.04, BLITZ_ROT = 0.13, BLITZ_PAUSE = 0.15;
// Blitzen viele zugleich, blitzt jeder schwächer: Sonst wird bei Flächenangriffen der ganze Schirm weiß und flackert
const BlitzMenge = {
  n: 0, t: 0,
  neu(e) { this.n++; e.blitzT = GFX.time; },
  jeBild() { const d = clamp(GFX.time - this.t, 0, 1); this.t = GFX.time; this.n *= Math.exp(-d / 0.16); const [b, ab] = Klar.w.blitz; return b * Math.max(0.16, 1 / (1 + Math.max(0, this.n - ab) / (ab + 2))); },
};
function festhalten(e, s) {
  if (G.time < e.haltT + e.haltD + HALT_PAUSE) return;
  e.haltT = G.time; e.haltD = s; e.haltX = e.x; e.haltY = e.y; e.haltZ = e.z;
}

function damageEnemy(e, amount, w, dirX, dirZ, knock) {
  // nach dem Tod (Rundenende) fliegen Geschosse nur noch zur Zierde: kein Schaden, kein Boss-Sieg
  if (!e.alive || G.state !== 'playing') return;
  let dmg = amount * rand(0.9, 1.1);
  const crit = Math.random() < G.stats.crit || (G.kraft.erstschlag && e.hp >= e.maxHp && !!w);
  if (crit) dmg *= G.stats.critDmg;
  dmg *= Kraft.schaden(e, crit); // Ausrüstung: gegen Bosse, in Rage, nach dem Ausweichen …
  // Schildträger blocken alles, was von vorn kommt (Flächenschaden von oben trifft voll)
  let blocked = false;
  if (e.def.shield && !e.boss && e.ay <= 0 && e.confT <= 0 && (dirX || dirZ)) {
    if (dirX * Math.sin(e.rot) + dirZ * Math.cos(e.rot) < -0.3) {
      dmg *= 1 - e.def.shield; knock = (knock || 0) * 0.35; blocked = true; e.blockAt = G.time;
      if (Math.random() < 0.35) sparkBurst(e.x + Math.sin(e.rot) * 0.75 * e.scale, e.y + 1.1 * e.scale, e.z + Math.cos(e.rot) * 0.75 * e.scale, 3, 0xdfe9ff, 4, 0.3);
    }
  }
  const dealt = Math.min(dmg, Math.max(0, e.hp));
  e.hp -= dmg;
  e.flash = 0.08;
  e.hitAt = G.time;
  if (GFX.time - e.blitzT > BLITZ_PAUSE) BlitzMenge.neu(e);
  if (w) w.dmg += dealt;
  G.totalDamage += dealt;
  if (w && e.vis !== 0) { // e.vis: im letzten Bild zu sehen (Bosse kennen es nicht)
    const H = TREFFER_HALT[w.def.type];
    if (KNALL) festhalten(e, KNALL_HALT); else if (H) festhalten(e, e.elite ? H.figur * 1.4 : H.figur);
  }
  if (knock && !e.boss) {
    const k = knock / e.mass;
    e.kvx += dirX * k; e.kvz += dirZ * k;
    if (k >= 6.5 && !e.def.fly && e.ay <= 0) { e.avy = Math.min(3.5 + k * 0.5, 11); e.ay = 0.001; e.crowdHop = false; }
  }
  // Brandschaden (Glut) in Orange
  const tint = blocked ? '#a9bccf' : Evo.tint;
  addNumber(e.x, e.y + e.h + 0.2, e.z, dmg, crit, tint && Settings.numbers ? tint : undefined);
  // Trefferfunken an der getroffenen Seite, weg vom Angreifer (im Takt, siehe EnemyFx); kritisch in Gold
  if (!blocked && (dirX || dirZ) && e.vis && enemyFxRefill().hit >= 1) {
    EnemyFx.hit--;
    const rr = (e.r * 0.8) / Math.hypot(dirX, dirZ);
    hitFx(e.x - dirX * rr, e.y + e.h * 0.55, e.z - dirZ * rr, dirX, dirZ, crit ? 0xffd23f : 0xfff1d0, crit ? 6 : 4);
  } else if (crit) sparkBurst(e.x, e.y + e.h * 0.6, e.z, 4, 0xffd23f, 4, 0.3);
  // Meisterwaffen: Glut, Frost, Funken
  if (w && w.evo) evoOnHit(e, w, amount, dirX, dirZ);
  // schwerer Schlag gegen einen Boss: kleiner Kamerastoß
  if (e.boss && dealt > e.maxHp * 0.02) Wucht.schlag(crit ? 0.035 : 0, 0.4, dirX || 0, dirZ || 0, 0.3);
  if (e.hp <= 0) killEnemy(e, w, dirX, dirZ);
  else if (e.def.loot) Treasure.hit(e);
}

function killEnemy(e, w, dx, dz) {
  e.alive = false;
  if (w) w.kills++;
  Kraft.besiegt(e);
  if (e.boss) { onBossKilled(e); return; }
  if (e.elite) G.eliteKills++;
  // Meisterwaffen: Knall
  if (w && w.evo) evoOnKill(e, w);
  G.kills++;
  G.killsBy[e.type] = (G.killsBy[e.type] || 0) + 1;
  if (e.warn) { e.warn.done = true; e.warn = null; }
  const sd = e.def.split;
  if (sd) Enemies.queue.push({ type: sd.into, n: sd.n + (e.elite ? 3 : 0), x: e.x, z: e.z });
  // Wer mit brennender Lunte fällt, explodiert mitten in seinen Freunden
  if (e.def.fuse) EnemyShots.blasts.push({ x: e.x, z: e.z, r: e.def.fuse.r * e.scale, dmg: e.maxHp * 1.2, eis: !!e.def.fuse.slow });
  // Moorleiche: läuft aus. Im Gemetzel nicht jede, sonst wäre der ganze Boden giftig
  const la = e.def.lache;
  if (la && EnemyShots.pools.length < 12) addPoison(e.x, e.z, la.r * e.scale, la.dmg * enemyDmgScale(G.reife) * G.diff.dmg, e.type);
  // Rumms: besiegte Gegner fliegen im hohen Bogen davon und kegeln andere um
  e.dying = true; e.dyingT = Aufloesen.zeit(e); e.bumps = 0;
  e.flash = 0; // läuft bei Besiegten nicht mehr ab: Sonst flögen sie ganz in Weiß davon
  e.vy = 7.5 + Math.random() * 4.5; e.yOff = e.ay;
  const l = Math.hypot(dx || 0, dz || 0) || 1, fling = 11 / Math.sqrt(Math.max(1, e.mass));
  e.kvx = ((dx || 0) / l) * fling + rand(-2.5, 2.5); e.kvz = ((dz || 0) / l) * fling + rand(-2.5, 2.5);
  Sound.bonk();
  // Elite und schwere Brocken: kurzer Stillstand, Kamerastoß in Schlagrichtung und ein Ring am Boden
  if (e.vis && (e.elite || e.mass >= 2.4)) {
    if (e.elite) Wucht.schlag(0.06, 0.4, dx || 0, dz || 0, 1); else Wucht.schlag(0.035, 2.5, dx || 0, dz || 0, 0.55);
    Effects.zier('ring', e.x, e.z, { color: e.elite ? 0xffd76a : 0xfff1d0, dur: 0.32, r0: e.r * 0.8, r1: e.r * 3.2, op: 0.8, ease: true });
  }
  const col = e.look.farbe;
  const cy = e.y + e.h * 0.5;
  gegnerSpur(e);
  spawnBurst(e.x, cy, e.z, e.elite ? 14 : 5, col, 5, 0.38);
  smokeBurst(e.x, cy, e.z, e.elite ? 6 : 2, 0xf4efe6, 1.2, 2);
  sparkBurst(e.x, cy, e.z, e.elite ? 10 : 3, 0xfff2b0, 5, 0.3);
  sparkBurst(e.x, cy, e.z, e.elite ? 8 : 2, 0xffc93c, 4, 0.35);
  dropXp(e.x, e.z, e.xp);
  const m = G.reife;
  // Gold: jeder Gegner gibt mindestens 1 Gold; dazu Zufallsbeute, zähe Gegner (viel Erfahrung) doppelt so viel
  let gold = 1;
  if (e.def.gold) gold += e.def.gold * (1 + m * 0.12);
  else if (Math.random() < 0.15 || e.elite) gold += e.elite ? 30 + m * 2 : (1 + Math.floor(m / 2)) * (e.def.xp >= 4 ? 2 : 1);
  dropCoins(e.x, e.z, gold);
  // Essen: Wer angeschlagen ist, findet eher etwas – im Massengetümmel aber nicht am laufenden Band
  const F = CONFIG.FOOD, hp = G.player.hp / G.stats.maxHp;
  if (G.time >= G.nextFood && Math.random() < F.base + F.hurt * Math.max(0, F.below - hp)) {
    dropItem(e.x, e.z, 'food');
    G.nextFood = G.time + F.pause + F.pausePerMin * m;
  }
  else if (Math.random() < 0.0035) dropItem(e.x, e.z, 'magnet');
  if (e.elite) { spawnChest(e.x, e.z, true); Beute.faellt('elite', e.x, e.z); }
  if (e.def.loot) { Treasure.caught(e); Beute.faellt('raeuber', e.x, e.z); }
}

// ---------- Schatzräuber ----------
// Taucht alle anderthalb bis zwei Minuten vor dem Helden auf und rennt mit seinem Goldsack davon. Hat er
// Vorsprung, bleibt er stehen und lacht ihn aus. Jeder kräftige Treffer schüttelt Münzen heraus, gefangen
// regnet es Gold. Nach loot.stay Sekunden verschwindet er in einem Portal. G.loot: der Räuber, der gerade
// unterwegs ist (höchstens einer). Felder am Gegner: healT Restzeit, modeT nächster Wechsel, cdx Seite,
// cdz Beute, trailT nächste Schüttel-Schwelle.
const TR_RUN = 0, TR_LAUGH = 4, TR_PORTAL = 5; // e.mode (1 bis 3 gehören Keiler und Spinne)
const Treasure = {
  PORTAL: 1.2, mx: 0, mz: 0, sp: 0, face: 0,
  giggle() { if (Sound.giggle) Sound.giggle(); else Sound.reveal(1); },
  spawn() {
    const p = G.player, H = CONFIG.MAP_HALF - 6;
    for (let i = 0; i < 40; i++) {
      // im Bild vor dem Helden, nicht hinter der Kamera
      const a = G.camYaw + Math.PI + rand(-0.7, 0.7) * (1 + i * 0.1), r = rand(10, 14);
      const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (Math.abs(x) > H || Math.abs(z) > H || !goodSpot(x, z, 0.6)) continue;
      const e = Enemies.spawn('treasure', x, z), L = e.def.loot;
      e.scale = 1.3; e.r *= 1.2; e.h *= 1.3; // auch aus der Ferne gut zu erkennen
      e.healT = L.stay; e.mode = TR_LAUGH; e.modeT = 1.5; e.cdx = Math.random() < 0.5 ? -1 : 1;
      e.cdz = chestPrice() * L.value; e.trailT = e.maxHp * (1 - L.every);
      G.loot = e;
      ringFx(x, z, 2.6, 0xffd23f, 0.6, 0.2);
      sparkBurst(x, e.y + 1, z, 16, 0xffd23f, 5, 0.4);
      Foes.meet('treasure');
      this.giggle();
      return e;
    }
    return null;
  },
  // Richtung und Tempo für diesen Schritt (in mx, mz, sp, face); false, wenn er gerade entwischt ist
  steer(e, dt, d, dx, dz) {
    e.healT -= dt; e.modeT -= dt;
    this.face = Math.atan2(dx, dz); this.mx = this.mz = this.sp = 0;
    if (Math.random() < dt * 10) spawnSpark(e.x + rand(-0.5, 0.5), e.y + rand(0.6, 1.7), e.z + rand(-0.5, 0.5), 0, 0.6, 0, 0.5, 0.2, 0xffe27a, 1.5);
    if (e.mode === TR_PORTAL) {
      this.face = e.rot + 2.6; // dreht sich hinein
      if (e.modeT <= 0) { this.escape(e); return false; }
      return true;
    }
    if (e.healT <= 0 && e.spawnT <= 0) {
      e.mode = TR_PORTAL; e.modeT = this.PORTAL;
      Effects.add('disc', e.x, e.z, { color: 0x8a5ad0, dur: this.PORTAL, r0: 0.3, r1: 1.7, op: 0.75, ease: true, y: 0.08 });
      ringFx(e.x, e.z, 2, 0xc9a6ff, this.PORTAL, 1);
      this.giggle();
      return true;
    }
    if (e.mode === TR_LAUGH) {
      if (e.modeT <= 0 || (d < 4.5 && e.modeT < 1)) { e.mode = TR_RUN; e.modeT = rand(2.4, 4); e.cdx = -e.cdx; }
      return true;
    }
    if (e.modeT <= 0) {
      if (d > 7) { e.mode = TR_LAUGH; e.modeT = rand(0.8, 1.2); this.giggle(); return true; }
      e.modeT = rand(0.8, 1.6); e.cdx = -e.cdx; // eng verfolgt: Haken schlagen
    }
    // weg vom Helden und in Bögen zur Seite; vor dem Rand der Karte rechtzeitig abdrehen
    const side = e.cdx * (0.6 + 0.35 * Math.sin(G.time * 2.3 + e.phase)), lim = CONFIG.MAP_HALF - 9;
    let ax = -dx / d + (dz / d) * side, az = -dz / d - (dx / d) * side;
    if (Math.abs(e.x) > lim) ax -= Math.sign(e.x) * (Math.abs(e.x) - lim) * 0.4;
    if (Math.abs(e.z) > lim) az -= Math.sign(e.z) * (Math.abs(e.z) - lim) * 0.4;
    const l = Math.hypot(ax, az) || 1;
    this.mx = ax / l; this.mz = az / l; this.face = Math.atan2(ax, az);
    // hängt man ihn ab, trödelt er; dicht auf den Fersen legt er zu
    this.sp = e.speed * (e.spawnT > 0 ? 0.25 : d > 16 ? 0.4 : d < 3.5 ? 1.12 : 1);
    return true;
  },
  // Münzen fallen aus dem Sack, sobald er wieder ein Stück Leben verloren hat
  hit(e) {
    const L = e.def.loot;
    while (e.hp < e.trailT && e.trailT > 0) {
      e.trailT -= e.maxHp * L.every;
      dropCoins(e.x, e.z, e.cdz * L.shake);
      sparkBurst(e.x, e.y + 1.3, e.z, 5, 0xffd23f, 4, 0.3);
    }
  },
  caught(e) {
    // was nicht schon herausgeschüttelt wurde, als Fontäne aus dem ganzen Sack
    const L = e.def.loot, shaken = Math.max(0, Math.round((1 - e.trailT / e.maxHp) / L.every) - 1), v = e.cdz * (1 - Math.min(0.7, shaken * L.shake));
    for (let i = 0; i < 5; i++) dropCoins(e.x + rand(-0.6, 0.6), e.z + rand(-0.6, 0.6), v / 5);
    addText(e.x, e.y + 2.4, e.z, `+${Math.round(e.cdz * G.stats.gold).toLocaleString('de-DE')} Gold!`, '#ffd23f');
    ringFx(e.x, e.z, 4.5, 0xffd23f, 0.6, 0.15); ringFx(e.x, e.z, 3, 0xfff1b0, 0.45, 0.1);
    sparkBurst(e.x, e.y + 1, e.z, 34, 0xffd23f, 8, 0.5);
    Wucht.knall(e.x, e.z, 0.5);
    vibrate(60);
    if (Sound.jackpot) Sound.jackpot(); else Sound.chest();
    this.gone();
  },
  escape(e) {
    e.alive = false; e.dead = true;
    addText(e.x, e.y + 1.6, e.z, 'Entwischt!', '#d9b8ff');
    smokeBurst(e.x, e.y + 0.6, e.z, 9, 0x8a5ad0, 1.1, 2.4);
    ringFx(e.x, e.z, 2.4, 0xb08aff, 0.4, 0.2);
    Sound.puff();
    this.gone();
  },
  gone() { G.loot = null; G.nextLoot = G.time + rand(CONFIG.LOOT_GAP[0], CONFIG.LOOT_GAP[1]); },
};

function bomberBlast(e) {
  const fu = e.def.fuse, r = fu.r * e.scale, p = G.player, gy = groundHeight(e.x, e.z), eis = !!fu.slow;
  if ((p.x - e.x) ** 2 + (p.z - e.z) ** 2 < (r + 0.3) ** 2 && p.y - gy < 2.5) {
    hurtPlayer(fu.dmg * enemyDmgScale(G.reife) * G.diff.dmg, e.type, e.x, e.z);
    if (eis && p.dashT <= 0) { p.slowT = Math.max(p.slowT, fu.slowT); p.slowAmt = fu.slow; }
  }
  e.alive = false; e.dead = true;
  if (e.warn) { e.warn.done = true; e.warn = null; }
  ringFx(e.x, e.z, r, eis ? 0x7fdcff : 0xff5a3a, 0.35);
  Effects.add('disc', e.x, e.z, { color: eis ? 0xa8e8ff : 0xff7a3a, dur: 0.25, r0: r * 0.4, r1: r, op: 0.5, ease: true });
  spawnSpark(e.x, gy + 0.8, e.z, 0, 0, 0, 0.18, r * 2.4, eis ? 0xd8f6ff : 0xffe0a0, 0);
  sparkBurst(e.x, gy + 0.6, e.z, 14, eis ? 0x9fe6ff : 0xff7a3a, 7, 0.45);
  if (eis) smokeBurst(e.x, gy + 0.6, e.z, 9, 0xdff2ff, r * 0.8, 2.6);
  else if (!knallBild(e.x, gy, e.z, r)) smokeBurst(e.x, gy + 0.6, e.z, 6, 0x8a7a70, r * 0.9, 2.5);
  spawnBurst(e.x, gy + 0.6, e.z, eis ? 12 : 6, e.look.farbe, 6, 0.35);
  Sound.boom();
  Wucht.knall(e.x, e.z, 0.3 + 0.1 * r);
}

// Totenbeschwörer: Krieger graben sich im Kreis um ihn aus dem Boden, solange noch Platz ist
function totenRuf(e, rs) {
  e.castAt = G.time;
  const off = Math.random() * TAU;
  for (let k = 0; k < rs.n; k++) {
    const a = off + (k / rs.n) * TAU, x = e.x + Math.sin(a) * rs.r, z = e.z + Math.cos(a) * rs.r;
    Enemies.queue.push({ grab: true, type: rs.into, n: 1, x, z });
    ringFx(x, z, 1.3, 0x5dff8a, 0.6, 0.2);
    sparkBurst(x, groundHeight(x, z) + 0.3, z, 5, 0x7dffa0, 3, 0.35);
  }
}

function shamanHeal(e, hl) {
  Grid.query(e.x, e.z, hl.r, (o) => {
    if (o === e || o.boss || o.hp >= o.maxHp) return;
    o.hp = Math.min(o.maxHp, o.hp + o.maxHp * hl.pct);
    spawnSpark(o.x, o.y + o.h + 0.2, o.z, 0, 2.2, 0, 0.6, 0.55, 0x7dff8a, 0);
  });
  ringFx(e.x, e.z, hl.r, 0x7dff8a, 0.6, 0.15);
  if ((e.x - G.player.x) ** 2 + (e.z - G.player.z) ** 2 < 400) Sound.heal();
  const wp = enemyPoint(e.x, e.y, e.z, e.rot, e.scale, -0.55, e.h * 0.9, 0.7); // die Spitze des Stabs
  sparkBurst(wp.x, wp.y, wp.z, 6, 0x9dffa6, 3, 0.35);
  e.castAt = G.time;
}

// ---------- Gegner-Geschosse und Gefahren ----------
// Fernkampf im Takt: Egal wie viele Schützen da sind, es fliegt nur so viel, wie man noch ausweichen
// kann. Schussmarken (G.shotTok) wachsen nach, jeder Schuss kostet welche; ohne Marke wartet der Schütze.
function mayShoot(e, cost) {
  if (G.shotTok >= cost) { G.shotTok -= cost; return true; }
  e.shootT = rand(0.3, 0.9);
  return false;
}
const EnemyShots = { list: [], inst: null, waves: [], rocks: [], blasts: [], pools: [], fires: [] };
// Eine gemeinsame Farbe pro Kugelfarbe (wird nur gelesen) statt einer neuen pro Schuss
const _orbColors = {};
// Geschosse der Gegner: ein dunkler Kern mit glühenden Adern, der einen Flammenschweif nach sich zieht. Der dunkle Kern hebt
// sich von Schnee und Wiese ab, die Glut vom Moor
function kugelGeo() {
  const g = new THREE.LatheGeometry([[0.001, -1.35], [0.09, -1.02], [0.2, -0.66], [0.33, -0.36], [0.45, -0.08], [0.48, 0.12], [0.4, 0.33], [0.22, 0.47], [0.001, 0.51]].map(([r, y]) => new THREE.Vector2(r, y)), 12);
  return g.rotateX(Math.PI / 2); // der Schweif zeigt nach −z
}
function kugelMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = GFX.timeUniform;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;\nvarying float vStirn;\nvarying vec4 vKern;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float ph = 0.0;
        #ifdef USE_INSTANCING
          ph = instanceMatrix[3].x * 0.9 + instanceMatrix[3].z * 0.7;
        #endif
        float schweif = clamp(-position.z / 1.35, 0.0, 1.0);
        vKern = vec4(position, uTime * 2.6 + ph * 0.4);
        transformed.xy += vec2(sin(uTime * 19.0 + position.z * 7.0 + ph), cos(uTime * 16.0 + position.z * 6.0 + ph * 1.3)) * 0.13 * schweif;
        transformed.z *= 1.0 + 0.16 * schweif * sin(uTime * 23.0 + ph * 2.0);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec3 kn = normal;
        #ifdef USE_INSTANCING
          kn = mat3(instanceMatrix) * kn;
        #endif
        vStirn = dot(normalize(mat3(modelViewMatrix) * kn), normalize(-mvPosition.xyz));`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vStirn;\nvarying vec4 vKern;')
      .replace('#include <opaque_fragment>', `vec3 q = vKern.xyz * 9.0;
        float n = sin(q.x * 1.1 + 2.1 * sin(q.y * 0.8 - vKern.w)) + sin(q.y * 1.2 + 2.1 * sin(q.z * 0.7 + vKern.w * 1.3)), ader = pow(max(0.0, 1.0 - abs(n) * 0.9), 4.0);
        float hinten = clamp(-vKern.z * 0.9 + 0.1 * n, 0.0, 1.0), rand = smoothstep(0.6, 0.1, vStirn);
        outgoingLight = outgoingLight * (0.05 + 1.3 * ader + 1.2 * rand * rand + 1.5 * hinten) + 0.35 * ader * ader * ader + 0.4 * hinten * hinten * hinten;
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'kugel';
  return m;
}
function orbColor(hex) { return _orbColors[hex] || (_orbColors[hex] = new THREE.Color(hex)); }
function fireEnemyOrb(x, y, z, dx, dz, speed, dmg, color, slow, slowT) {
  if (EnemyShots.list.length >= 380) return null; // mehr kann nicht gezeichnet werden: lieber gar nicht schießen
  const s = { x, y, z, px: x, py: y, pz: z, vx: dx * speed, vz: dz * speed, life: 5, dmg, r: 0.35, color: orbColor(color || 0xff6ab0), slow: slow || 0, slowT: slowT || 0 };
  EnemyShots.list.push(s);
  return s;
}
// Brennende (oder mit art 'gift' giftige) Pfützen; src: wer sie gelegt hat
function addFire(x, z, r, life, dmg, src, art) {
  const f = EnemyShots.fires;
  if (f.length >= 150) f.shift();
  f.push({ x, z, r, life, dmg, src, gift: art === 'gift', t: 0, tick: 0 });
}
function updateEnemyShots(dt) {
  const p = G.player, list = EnemyShots.list;
  for (let i = list.length - 1; i >= 0; i--) {
    const s = list[i];
    if (!s) continue; // „Zweites Leben“ löscht alle Schüsse mitten in dieser Schleife
    s.px = s.x; s.py = s.y; s.pz = s.z;
    if (s.homing > 0) {
      // Verfolger lenken langsam zum Spieler und sinken auf Brusthöhe
      s.homing -= dt;
      const sp = Math.hypot(s.vx, s.vz) || 1, cur = Math.atan2(s.vx, s.vz);
      const want = Math.atan2(p.x - s.x, p.z - s.z), na = cur + clamp(angleDiff(cur, want), -2.3 * dt, 2.3 * dt);
      s.vx = Math.sin(na) * sp; s.vz = Math.cos(na) * sp;
      s.y += (p.y + 1.0 - s.y) * Math.min(1, dt * 2);
      if (Math.random() < 0.5) spawnSpark(s.x, s.y, s.z, 0, 0.6, 0, 0.4, 0.5, 0x9dff5a, 0);
    }
    s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
    const gh = groundHeight(s.x, s.z);
    if (s.low) s.y = gh + 0.55;
    let hit = false;
    const dx = s.x - p.x, dz = s.z - p.z;
    if (dx * dx + dz * dz < (s.r + 0.45) ** 2 && p.y < s.y + s.r && p.y + 1.7 > s.y - s.r) {
      hurtPlayer(s.dmg, s.src || 'boss', p.x - s.vx, p.z - s.vz); hit = true;
      if (s.slow && p.dashT <= 0) { p.slowT = Math.max(p.slowT, s.slowT); p.slowAmt = s.slow; }
    }
    if (hit || s.life <= 0 || s.y < gh - 0.2) {
      sparkBurst(s.x, s.y, s.z, 5, s.color.getHex(), 3, 0.3);
      list.splice(i, 1);
    }
  }
  // Feuer- und Giftspuren
  const feet = p.y - groundHeight(p.x, p.z);
  for (let i = EnemyShots.fires.length - 1; i >= 0; i--) {
    const f = EnemyShots.fires[i];
    f.t += dt; f.tick -= dt;
    if (f.t >= f.life) { EnemyShots.fires.splice(i, 1); continue; }
    if (f.tick <= 0 && feet < 0.5 && (p.x - f.x) ** 2 + (p.z - f.z) ** 2 < f.r * f.r) { f.tick = 0.5; hurtPlayer(f.dmg, f.src, undefined, undefined, true); }
    if (Math.random() < 0.12) spawnSpark(f.x + rand(-0.6, 0.6) * f.r, groundHeight(f.x, f.z) + 0.1, f.z + rand(-0.6, 0.6) * f.r, 0, rand(1, 2.2), 0, 0.45, 0.3, f.gift ? 0x9dff5a : 0xffa040, 0);
  }
  // Giftpfützen der Hexe und der Moorleichen: erst Warnkreis, dann brodelt es
  for (let i = EnemyShots.pools.length - 1; i >= 0; i--) {
    const pl = EnemyShots.pools[i];
    pl.t += dt;
    if (pl.t >= pl.warn) {
      if (!pl.on) {
        pl.on = true;
        pl.fx = Effects.add('warn', pl.x, pl.z, { color: 0x4fd62f, dur: pl.life - pl.warn, r0: pl.r, r1: pl.r, op: 0.8, halt: true });
        smokeBurst(pl.x, groundHeight(pl.x, pl.z) + 0.3, pl.z, 4, 0x6adf4a, 1.4, 1.5);
        Spuren.setzen('klecks', pl.x, pl.z, pl.r * 1.08, GIFT_SPUR);
      }
      if (Math.random() < 0.25) {
        const a = Math.random() * TAU, d = Math.sqrt(Math.random()) * pl.r;
        spawnSpark(pl.x + Math.sin(a) * d, groundHeight(pl.x, pl.z) + 0.15, pl.z + Math.cos(a) * d, 0, rand(0.6, 1.4), 0, 0.6, 0.35, 0x9dff5a, 0);
      }
      pl.tick -= dt;
      if (pl.tick <= 0 && pl.t < pl.life - 0.3 && (p.x - pl.x) ** 2 + (p.z - pl.z) ** 2 < pl.r * pl.r && p.y - groundHeight(p.x, p.z) < 0.6) {
        pl.tick = 0.5;
        hurtPlayer(pl.dmg, pl.src, undefined, undefined, true);
      }
    }
    if (pl.t >= pl.life) EnemyShots.pools.splice(i, 1);
  }
  // Explosionen abgeschossener Sprenger (Kettenreaktion im nächsten Schritt)
  if (EnemyShots.blasts.length) {
    const bl = EnemyShots.blasts;
    EnemyShots.blasts = [];
    for (const b of bl) explode(b.x, b.z, b.r, b.dmg, null, 6, b.eis ? 0x8fe3ff : 0xff6a3a);
  }
  // Schockwellen (Bosse): überspringen!
  for (let i = EnemyShots.waves.length - 1; i >= 0; i--) {
    const w = EnemyShots.waves[i];
    w.R += w.speed * dt;
    const d = Math.hypot(p.x - w.x, p.z - w.z);
    const feet = p.y - groundHeight(p.x, p.z);
    if (!w.hit && w.R < w.maxR * 0.94 && Math.abs(d - w.R) < 0.9 && feet < 0.9) { w.hit = true; hurtPlayer(w.dmg, 'boss', w.x, w.z); }
    w.mesh.scale.set(w.R, 1, w.R);
    w.mesh.position.set(w.x, bodenHoehe(w.x, w.z) + 0.4, w.z);
    w.mesh.material.opacity = Math.min(1, (1 - w.R / w.maxR) * 4);
    if (w.R >= w.maxR) { W.scene.remove(w.mesh); w.mesh.material.dispose(); EnemyShots.waves.splice(i, 1); }
  }
  // Fallende Felsbrocken
  for (let i = EnemyShots.rocks.length - 1; i >= 0; i--) {
    const r = EnemyShots.rocks[i];
    r.t += dt;
    if (r.t >= r.T) {
      if (Math.hypot(p.x - r.tx, p.z - r.tz) < r.r + 0.4 && p.y - groundHeight(p.x, p.z) < 2) hurtPlayer(r.dmg, r.src);
      const A = r.art;
      ringFx(r.tx, r.tz, r.r, A.ring, 0.35);
      spawnBurst(r.tx, groundHeight(r.tx, r.tz) + 0.3, r.tz, 10, A.stueck, 6, 0.55);
      if (!krachen(r.tx, r.tz, r.r * 0.95, 3)) smokeBurst(r.tx, groundHeight(r.tx, r.tz) + 0.4, r.tz, 6, A.staub, 2, 3);
      if (A === BROCKEN.kuerbis) { addFire(r.tx, r.tz, r.r * 0.8, 2.4, r.dmg * 0.35, r.src); knallBild(r.tx, groundHeight(r.tx, r.tz), r.tz, r.r * 0.8, true); }
      Sound.boom();
      Wucht.stampf(r.tx, r.tz, 0.55, 9);
      r.warn.done = true;
      EnemyShots.rocks.splice(i, 1);
    }
  }
}
// Jede Schockwelle hat ihr eigenes Material (sie verblasst für sich). Dasselbe Material meldet
// Enemies.init bei Warmup an: Das Programm entsteht hinter dem Ladebildschirm und bleibt bestehen,
// auch wenn eine Welle ihr Material am Ende freigibt.
function shockwaveMat() {
  return Effects.flaeche({ color: 0xffffff, vertexColors: true });
}
function addShockwave(x, z, maxR, speed, dmg) {
  const mesh = new THREE.Mesh(Effects.wallGeo, shockwaveMat());
  W.scene.add(mesh);
  EnemyShots.waves.push({ x, z, R: 0.5, maxR, speed, dmg, hit: false, mesh });
}
function addPoison(x, z, r, dmg, src = 'boss') {
  const H = CONFIG.MAP_HALF;
  x = clamp(x, -H, H); z = clamp(z, -H, H);
  EnemyShots.pools.push({ x, z, r, dmg, src, t: 0, warn: 0.9, life: 5.9, tick: 0, on: false, fx: warnFx(x, z, r, 0.9) });
}
// Brocken im hohen Bogen, der Warnkreis zeigt, wo er landet. art: Fels (ohne), 'kuerbis' (brennt nach), 'eis'
const BROCKEN = {
  fels: { ton: [1, 1, 1], ring: 0x9a8a78, stueck: 0x8a8478, staub: 0xc9bfae },
  kuerbis: { ton: [1.9, 0.62, 0.12], ring: 0xff7a2a, stueck: 0xb8561a, staub: 0x8a6a5a, glut: [1, 0.5, 0.12] },
  eis: { ton: [0.95, 1.75, 2.3], ring: 0x8fe3ff, stueck: 0xbfeaff, staub: 0xe8f6ff, glut: [0.4, 0.8, 1] },
  wurzel: { ton: [0.8, 0.5, 0.3], ring: 0xa8743c, stueck: 0x6a4526, staub: 0xa88a66 },
  knochen: { ton: [1.7, 1.6, 1.3], ring: 0xcfd6b0, stueck: 0xd6cfae, staub: 0xb9c2ae },
  lava: { ton: [0.34, 0.17, 0.14], ring: 0xff6a24, stueck: 0x4a2018, staub: 0x6a4a42, glut: [1, 0.4, 0.1] },
};
// Womit Bosse werfen: was ihre Karte hergibt
const WURF = { hills: 'fels', autumn: 'wurzel', moor: 'knochen', frost: 'eis' };
const bossWurf = () => (G.ebene === 2 ? 'lava' : WURF[G.map] || 'fels');
function addRock(sx, sz, tx, tz, dmg, r = 2.2, src = 'boss', art = 'fels') {
  const T = 1.1;
  EnemyShots.rocks.push({ sx, sz, tx, tz, t: 0, T, dmg, r, src, art: BROCKEN[art], warn: warnFx(tx, tz, r, T) });
}
function renderEnemyShots(a) {
  const inst = EnemyShots.inst;
  inst.begin();
  for (const s of EnemyShots.list) {
    const x = ilerp(s.px, s.x, a), y = ilerp(s.py, s.y, a), z = ilerp(s.pz, s.z, a);
    inst.add(x, y, z, 0, Math.atan2(s.vx, s.vz), 0, s.r * 2.2, s.r * 2.2, s.r * 2.2, s.color.r, s.color.g, s.color.b);
    FX.glow.add(x, y, z, s.homing !== undefined ? 3 : 1.6, s.color.r, s.color.g, s.color.b, 0.55);
  }
  inst.end();
  const fi = Effects.fireInst;
  fi.begin();
  for (const f of EnemyShots.fires) {
    const k = f.t / f.life, fade = Math.min(1, f.t * 5) * (1 - k * k), gy = bodenHoehe(f.x, f.z);
    const fl = 0.85 + Math.sin(GFX.time * 9 + f.x) * 0.15, s = f.r * (0.8 + 0.2 * fade);
    if (f.gift) {
      fi.add(f.x, gy + 0.06, f.z, 0, f.x, 0, s, 1, s, 0.16 * fade, 0.62 * fade * fl, 0.03 * fade);
      FX.glow.add(f.x, gy + 0.25, f.z, f.r * 1.4 * fade, 0.35, 1, 0.2, 0.22 * fade);
      continue;
    }
    fi.add(f.x, gy + 0.06, f.z, 0, f.x, 0, s, 1, s, 1.0 * fade * fl, 0.24 * fade * fl, 0.03 * fade);
    FX.glow.add(f.x, gy + 0.25, f.z, f.r * 1.4 * fade, 1, 0.5, 0.12, 0.35 * fade);
    if ((Math.round(f.x * 7 + f.z * 13) & 1) && (f.x - G.player.x) ** 2 + (f.z - G.player.z) ** 2 < 500) Film.flamme(f.x, gy + f.r * 0.62, f.z, f.r * 1.7, f.x, fade); // jede zweite lodert
  }
  fi.end();
  const ri = Effects.rockInst;
  ri.begin();
  for (const r of EnemyShots.rocks) {
    const k = Math.min(1, (r.t + FX.dt * a) / r.T);
    const x = lerp(r.sx, r.tx, k), z = lerp(r.sz, r.tz, k);
    const y = lerp(groundHeight(r.sx, r.sz) + 5, groundHeight(r.tx, r.tz), k) + Math.sin(k * Math.PI) * 9;
    const A = r.art, c = A.ton;
    ri.add(x, y, z, k * 6, k * 4, 0, 1.4, 1.4, 1.4, c[0], c[1], c[2]);
    if (A.glut) FX.glow.add(x, y, z, 3, A.glut[0], A.glut[1], A.glut[2], 0.5);
  }
  ri.end();
}

// ---------- Sammelobjekte ----------
const Pickups = { gems: [], coins: [], items: [], gemInst: null, coinInst: null };
const COIN_CAP = 300; // mehr gleichzeitige Münzen werden direkt gutgeschrieben
const GEM_TIERS = [
  { max: 3, color: new THREE.Color(0x3ee0ff), size: 0.42 },
  { max: 10, color: new THREE.Color(0x5ee08a), size: 0.55 },
  { max: 40, color: new THREE.Color(0xff4d6d), size: 0.7 },
  { max: Infinity, color: new THREE.Color(0xc58bff), size: 0.9 },
];
const KRISTALL_AB = 24, KRISTALL_NAH = 2.2; // ab so vielen liegenden Kristallen, im Umkreis von so vielen Metern
function dropXp(x, z, value) {
  const list = Pickups.gems;
  if (list.length >= 520) {
    const g = list[Math.floor(Math.random() * list.length)];
    g.v += value;
    return;
  }
  const gx = x + rand(-0.3, 0.3), gz = z + rand(-0.3, 0.3);
  // Liegt schon viel herum, wächst ein Kristall in der Nähe mit, statt dass noch einer dazukommt: weniger Gewusel am Boden
  if (list.length >= KRISTALL_AB) {
    let b = null, bd = KRISTALL_NAH * KRISTALL_NAH;
    for (const g of list) { if (g.att) continue; const d = (g.x - gx) ** 2 + (g.z - gz) ** 2; if (d < bd) { bd = d; b = g; } }
    if (b) { b.v += value; b.pop = 0.35; return; }
  }
  list.push({ x: gx, z: gz, px: gx, pz: gz, v: value, att: false, sp: 0, d0: 0, seite: 0, t: Math.random() * 10, pop: 0.35 });
}
const MUENZEN_AB = 20;
// Münzen spritzen als kleine Fontäne aus dem Gegner und hüpfen einmal auf dem Boden
function dropCoins(x, z, value) {
  value = value * G.stats.gold;
  const viele = Pickups.coins.length > MUENZEN_AB; // liegt schon viel Gold herum: eine Münze mit dem ganzen Wert statt einer Fontäne
  const n = viele ? 1 : Math.min(6, Math.max(2, Math.round(value / 3) + 1));
  for (let i = 0; i < n; i++) {
    if (Pickups.coins.length >= COIN_CAP) { G.gold += value / n; G.goldEarned += value / n; continue; }
    const a = Math.random() * TAU, s = rand(1.5, 4.2);
    Pickups.coins.push({ x, z, px: x, pz: z, vx: Math.sin(a) * s, vz: Math.cos(a) * s, v: value / n, att: false, sp: 0, d0: 0, seite: 0, t: Math.random() * 10, vy: rand(6, 9.5), y: 0.9, py: 0.9, bounce: 1 });
  }
}
// kind: food, magnet oder ding (Ausrüstung; was: [Art, Seltenheit]; liegt als kleine Truhe da, gezeichnet in fund.js)
function dropItem(x, z, kind, was) {
  if (kind === 'ding') {
    Pickups.items.push({ x, z, px: x, pz: z, kind, was, att: false, sp: 0, d0: 0, seite: 0, t: 0, mesh: null, life: 600, weg: false });
    ringFx(x, z, 2.2, Rahmen.SELTEN[was[1]], 0.5, 0.2);
    return;
  }
  const mesh = kind === 'food' ? Pickups.foodModel.clone() : Pickups.magnetModel.clone();
  W.scene.add(mesh);
  Pickups.items.push({ x, z, px: x, pz: z, kind, att: false, sp: 0, d0: 0, seite: 0, t: 0, mesh, life: 60 });
}
function initPickups() {
  const gemMat = GFX.hq ? Surf.figur(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x404040, roughness: 0.15, metalness: 0.1, flatShading: true }), 'juwel')
    : new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x404040, flatShading: true });
  Pickups.gemInst = new Instancer(GEO.oct, gemMat, 560, true);
  const coinGeo = mergeParts([
    { geo: GEO.cyl12, color: 0xffd23f, scale: [0.6, 0.08, 0.6], rot: [Math.PI / 2, 0, 0] },
    { geo: GEO.cyl12, color: 0xffe680, pos: [0, 0, 0.045], scale: [0.4, 0.02, 0.4], rot: [Math.PI / 2, 0, 0] },
  ]);
  Pickups.coinInst = new Instancer(coinGeo, mat({ vertexColors: true, metal: 0.5, rough: 0.3, emissive: 0x4a3400, art: 'gold' }), COIN_CAP + 10);
  const food = new THREE.Group();
  shape(food, GEO.ball2, mat({ color: 0xb5562d, rough: 0.6, rim: true, art: 'haut' }), 0.7, 0.55, 0.55, 0.15, 0, 0);
  shape(food, GEO.capsule, mat({ color: 0xf6efd8, art: 'knochen' }), 0.12, 0.3, 0.12, -0.35, 0, 0, 0, 0, Math.PI / 2);
  shape(food, GEO.ball2, mat({ color: 0xf6efd8, art: 'knochen' }), 0.2, 0.2, 0.2, -0.62, 0.07, 0);
  shape(food, GEO.ball2, mat({ color: 0xf6efd8, art: 'knochen' }), 0.2, 0.2, 0.2, -0.62, -0.07, 0);
  Pickups.foodModel = food;
  const mag = new THREE.Group();
  const tor = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 8, 16, Math.PI), mat({ color: 0xe63946, rough: 0.4, rim: true }));
  tor.rotation.z = Math.PI; mag.add(tor);
  box(mag, mat({ color: 0xdfe6ee, metal: 0.6, rough: 0.3, art: 'stahl' }), 0.24, 0.2, 0.24, -0.35, 0.05, 0);
  box(mag, mat({ color: 0xdfe6ee, metal: 0.6, rough: 0.3, art: 'stahl' }), 0.24, 0.2, 0.24, 0.35, 0.05, 0);
  Pickups.magnetModel = mag;
  // Essen und Magnet entstehen erst in der Runde: ihre Shader vorab übersetzen (Warmup gibt es mit Paket P)
  if (typeof Warmup !== 'undefined') { Warmup.add(() => food.clone()); Warmup.add(() => mag.clone()); }
}
function updatePickups(dt) {
  const p = G.player, R = G.stats.pickup, R2 = R * R;
  const move = (o, collectR) => {
    o.px = o.x; o.pz = o.z;
    const dx = p.x - o.x, dz = p.z - o.z, d2 = dx * dx + dz * dz;
    if (!o.att && d2 < R2) o.att = true;
    if (o.att) {
      if (!(o.d0 > 0)) { o.d0 = Math.sqrt(d2) + 0.01; o.seite = fxRand(0.6, 1.1); } // nur fürs Bild (sogKurve)
      o.sp = Math.min(o.sp + dt * 42, 40);
      const d = Math.sqrt(d2) || 0.01;
      const mv = Math.min(d, o.sp * dt);
      o.x += (dx / d) * mv; o.z += (dz / d) * mv;
      return d < collectR;
    }
    return false;
  };
  const gems = Pickups.gems;
  for (let i = gems.length - 1; i >= 0; i--) {
    const g = gems[i];
    g.t += dt; if (g.pop > 0) g.pop -= dt;
    if (move(g, 0.8)) {
      gainXp(g.v);
      Sound.xp();
      const tier = gemTier(g.v);
      sparkBurst(p.x, p.y + 1, p.z, 2, tier.color.getHex(), 2, 0.25);
      gems[i] = gems[gems.length - 1]; gems.pop();
    }
  }
  const coins = Pickups.coins;
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.t += dt; c.py = c.y;
    const ox = c.x, oz = c.z;
    if (c.vy !== 0) {
      c.vy -= 24 * dt; c.y += c.vy * dt;
      c.x = clamp(c.x + c.vx * dt, -CONFIG.MAP_HALF, CONFIG.MAP_HALF); c.z = clamp(c.z + c.vz * dt, -CONFIG.MAP_HALF, CONFIG.MAP_HALF);
      if (c.y <= 0.45) {
        c.y = 0.45;
        if (c.bounce > 0) { c.bounce--; c.vy = -c.vy * 0.4; c.vx *= 0.5; c.vz *= 0.5; } else c.vy = 0;
      }
    }
    const got = move(c, 0.8);
    c.px = ox; c.pz = oz;
    if (got) {
      G.gold += c.v; G.goldEarned += c.v;
      Sound.coin();
      UI.goldBump();
      sparkBurst(p.x, p.y + 1, p.z, 2, 0xffd23f, 2, 0.25);
      coins[i] = coins[coins.length - 1]; coins.pop();
    }
  }
  const items = Pickups.items;
  for (let i = items.length - 1; i >= 0; i--) {
    const it = items[i];
    it.t += dt; it.life -= dt;
    const got = move(it, 0.9);
    if (got) {
      if (it.kind === 'food') { healPlayer(G.stats.maxHp * 0.3); Sound.pick(); }
      else if (it.kind === 'ding') { it.weg = true; Beute.fund(it.was); }
      else { for (const g of gems) g.att = true; for (const c of coins) c.att = true; Sound.pick(); UI.banner('Magnet!', 'Alle Kristalle fliegen zu dir.', 1.2); }
    }
    if (got || it.life <= 0) { if (it.mesh) W.scene.remove(it.mesh); items.splice(i, 1); }
  }
}
function gemTier(v) {
  for (const tt of GEM_TIERS) if (v < tt.max) return tt;
  return GEM_TIERS[GEM_TIERS.length - 1];
}
// Angesaugte Beute läuft in der Rechnung geradeaus zum Helden. Gezeichnet wird ein Bogen: zur Seite hinaus, hinauf zur
// Brust und dort kleiner werdend hinein. Alle drehen in dieselbe Richtung – ein Strudel um den Helden.
// d0: Abstand beim Loslaufen, seite: Stärke des Bogens (beide aus updatePickups).
const _sog = { x: 0, y: 0, z: 0, k: 1, dx: 0, dy: 0, dz: 0 };
function sogKurve(o, x, y, z, a) {
  const p = G.player, tx = ilerp(p.px, p.x, a), tz = ilerp(p.pz, p.z, a), ty = ilerp(p.py, p.y, a) + 1;
  const dx = tx - x, dz = tz - z, d = Math.hypot(dx, dz) || 0.01, weg = Math.max(0.3, o.d0 - 0.7);
  const u = clamp(1 - (d - 0.7) / weg, 0, 1), w = Math.sin(u * Math.PI), e = u * u * u;
  const q = o.seite * Math.min(1.9, weg * 0.34), nx = dz / d, nz = -dx / d;
  _sog.x = x + nx * q * w + dx * e; _sog.z = z + nz * q * w + dz * e;
  _sog.y = y + (ty - y) * u * u + w * 0.6;
  _sog.k = 1 - 0.5 * smoothstep(0.7, 1, u);
  // Flugrichtung im Bogen, für die Schleppe
  const v = Math.hypot(o.x - o.px, o.z - o.pz), s = q * Math.PI * Math.cos(u * Math.PI) * v / weg;
  _sog.dx = (dx / d) * v + nx * s; _sog.dz = (dz / d) * v + nz * s;
  _sog.dy = ((ty - y) * 2 * u + Math.cos(u * Math.PI) * 0.6 * Math.PI) * v / weg;
}
// Schleppe aus drei schwächer werdenden Leuchtpunkten entgegen der Flugrichtung (aus sogKurve)
function pickupTrail(size, r, g, b) {
  const s = _sog;
  if (s.dx * s.dx + s.dz * s.dz < 0.01) return;
  for (let k = 1; k <= 3; k++) {
    const f = k * 0.75;
    FX.glow.add(s.x - s.dx * f, s.y - s.dy * f, s.z - s.dz * f, size * (2.3 - k * 0.5), r, g, b, Klar.w.kristall[1] / k);
  }
}
function renderPickups(a) {
  const gi = Pickups.gemInst, t = G.time, [kg, ks] = Klar.w.kristall;
  gi.begin();
  for (const g of Pickups.gems) {
    const tier = gemTier(g.v), c = tier.color;
    let x = ilerp(g.px, g.x, a), z = ilerp(g.pz, g.z, a), s = tier.size * kg;
    const pop = g.pop > 0 ? Math.sin((1 - g.pop / 0.35) * Math.PI) * 0.8 : 0;
    let y = groundHeight(x, z) + 0.5 + Math.sin(g.t * 3) * 0.12 + pop;
    // angesaugt: im Bogen zum Helden, mit leuchtender Schleppe
    if (g.att && g.d0 > 0) { sogKurve(g, x, y, z, a); x = _sog.x; y = _sog.y; z = _sog.z; s *= _sog.k; pickupTrail(s, c.r, c.g, c.b); }
    gi.add(x, y, z, 0, g.t * 2, 0, s, s * 1.35, s, c.r * 1.3, c.g * 1.3, c.b * 1.3);
    FX.glow.add(x, y, z, s * 2.4, c.r, c.g, c.b, ks);
  }
  gi.end();
  const ci = Pickups.coinInst;
  ci.begin();
  for (const c of Pickups.coins) {
    let x = ilerp(c.px, c.x, a), z = ilerp(c.pz, c.z, a), y = groundHeight(x, z) + ilerp(c.py, c.y, a) + Math.sin(c.t * 4) * 0.08, s = 1;
    if (c.att && c.d0 > 0) { sogKurve(c, x, y, z, a); x = _sog.x; y = _sog.y; z = _sog.z; s = _sog.k; pickupTrail(0.32 * s, 1, 0.78, 0.2); }
    ci.add(x, y, z, 0, c.t * 4, 0, s, s, s);
    if (Math.sin(c.t * 5) > 0.97) FX.glow.add(x + 0.15, y + 0.2, z, 0.6, 1, 0.9, 0.5, 0.8);
  }
  ci.end();
  for (const it of Pickups.items) {
    if (!it.mesh) continue; // Ausrüstung zeichnet fund.js
    let x = ilerp(it.px, it.x, a), z = ilerp(it.pz, it.z, a), y = groundHeight(x, z) + 0.75 + Math.sin(it.t * 3) * 0.15;
    if (it.att && it.d0 > 0) { sogKurve(it, x, y, z, a); x = _sog.x; y = _sog.y; z = _sog.z; it.mesh.scale.setScalar(_sog.k); }
    it.mesh.position.set(x, y, z);
    it.mesh.rotation.y = it.t * 2;
    const c = it.kind === 'food' ? [1, 0.55, 0.4] : [1, 0.3, 0.35];
    FX.glow.add(x, y, z, 2.4, c[0], c[1], c[2], 0.3);
  }
}

// ---------- Partikel: Splitter (3D), Funken (leuchtend) und Rauch (weich) ----------
// Funken sind Leuchtpunkte plus nach Geschwindigkeit gestreckte Striche (ein Draw-Call für alle);
// jeder größere Funkenregen beginnt mit einem kurzen Aufblitzen. Rauch nutzt wolkige Flocken, die
// schnell aufquellen und langsam verblassen. Teilchen-Objekte werden wiederverwendet (kein Müll pro Treffer).
const Particles = { list: [], inst: null, sparks: [], smoke: [], streaks: null, pool: [], dustT: 0, airVy: 0, inAir: false };
const FX = { glow: null, soft: null, dt: 1 / 60 };
// Ein schiefer, scharfkantiger Splitter
function splitterGeo() {
  const P = [[0.06, 0.66, -0.04], [0.36, 0.05, 0.1], [0.02, -0.1, 0.38], [-0.38, 0.08, 0.04], [-0.05, 0.02, -0.32], [-0.08, -0.56, 0.05]], g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 4, 1].flatMap((i) => P[i]), 3));
  g.computeVertexNormals();
  return g;
}
function initParticles() {
  Particles.inst = new Instancer(splitterGeo(), mat({ color: 0xffffff, rough: 0.7, art: false }), 520, true);
  Particles.streaks = new Instancer(GEO.box, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
  }), 600, true);
  Particles.streaks.mesh.renderOrder = 5;
  const q = QUALITY[Settings.quality];
  FX.glow = new PointCloud(q.glow, true);
  FX.soft = new PointCloud(400, false);
  if (GFX.puffTex) FX.soft.uniforms.map.value = GFX.puffTex;
}
const _pc = new THREE.Color();
// Eigener Zufall für Effekte: Math.random gehört der Spiellogik (gleiche Zufallszahlen → gleiche Runde)
const fxZufall = mulberry32(20261229);
function fxRand(a, b) { return a + (b - a) * fxZufall(); }
// three.js zieht für die Kennung jedes neuen Objekts Math.random – was Effekte anlegen, würfelt hier mit dem eigenen Zufall
function ohneSpielzufall(f) {
  const r = Math.random;
  Math.random = fxZufall;
  try { return f(); } finally { Math.random = r; }
}
// Ein Teilchen aus dem Vorrat holen (alle Arten haben dieselben Felder – gleichförmige Objekte)
function _particle() {
  return Particles.pool.pop() || { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, r: 1, g: 1, b: 1, grav: 0, rx: 0, ry: 0, flash: false };
}
function _setParticle(p, x, y, z, vx, vy, vz, life, size, r, g, b, grav) {
  p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
  p.life = life; p.max = life; p.size = size; p.r = r; p.g = g; p.b = b; p.grav = grav; p.flash = false;
  return p;
}
// Entfernt Eintrag i (Tauschen mit dem letzten) und legt das Objekt zurück in den Vorrat
function _retire(arr, i) {
  const p = arr[i];
  arr[i] = arr[arr.length - 1]; arr.pop();
  if (Particles.pool.length < 1500) Particles.pool.push(p);
}
function spawnParticle(x, y, z, vx, vy, vz, life, size, r, g, b, grav = 0) {
  const max = QUALITY[Settings.quality].particles;
  if (Particles.list.length >= max || !Klar.platz(Particles.list.length, Klar.w.splitter)) return;
  const p = _setParticle(_particle(), x, y, z, vx, vy, vz, life, size, r, g, b, grav);
  p.rx = Math.random() * 6; p.ry = Math.random() * 6;
  Particles.list.push(p);
}
function spawnBurst(x, y, z, n, color, speed, size) {
  _pc.set(color);
  const r = _pc.r, g = _pc.g, b = _pc.b;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, u = Math.random();
    spawnParticle(x, y, z, Math.cos(a) * speed * u, rand(0.5, 1.2) * speed, Math.sin(a) * speed * u,
      rand(0.35, 0.65), size * rand(0.5, 1), r, g, b, 18);
  }
}
function spawnSpark(x, y, z, vx, vy, vz, life, size, color, grav = 6) {
  if (!Klar.platz(Particles.sparks.length, Klar.w.funken)) return null;
  _pc.set(color);
  const p = _setParticle(_particle(), x, y, z, vx, vy, vz, life, size, _pc.r, _pc.g, _pc.b, grav);
  Particles.sparks.push(p);
  return p;
}
function sparkBurst(x, y, z, n, color, speed, size) {
  // Aufblitzen am Einschlagpunkt (nur bei richtigen Treffern, nicht beim Einsammeln)
  if (n >= 3) { const f = spawnSpark(x, y, z, 0, 0, 0, 0.09, size * 3.2, color, 0); if (f) f.flash = true; }
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, u = rand(0.3, 1);
    spawnSpark(x, y, z, Math.cos(a) * speed * u, rand(0.2, 1.1) * speed, Math.sin(a) * speed * u, rand(0.25, 0.55), size * rand(0.7, 1.3), color, 9);
  }
}
// Gerichteter Treffer: Aufblitzen und ein Funkenfächer weg vom Angreifer (dx/dz: Schlagrichtung).
// Angebot für Waffen/Gegner-Code; kostet nur ein paar Funken.
function hitFx(x, y, z, dx, dz, color, n = 4) {
  const l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l;
  const f = spawnSpark(x, y, z, 0, 0, 0, 0.08, 1.1, color, 0); if (f) f.flash = true;
  for (let i = 0; i < n; i++) {
    const sp = rand(5, 9), side = rand(-0.7, 0.7);
    spawnSpark(x, y, z, (ux - uz * side) * sp, rand(0.5, 3), (uz + ux * side) * sp, rand(0.15, 0.3), rand(0.25, 0.4), color, 12);
  }
}
// Todeswolke: Puffs im Kreis, die nach außen quellen, plus heller Staubring am Boden
function deathPuffFx(x, y, z, size, color = 0xf4efe6) {
  _pc.set(color);
  const n = 6;
  for (let i = 0; i < n; i++) {
    if (!Klar.platz(Particles.smoke.length, Klar.w.rauch)) continue;
    const a = (i / n) * TAU + Math.random() * 0.5, sp = rand(1.6, 2.4) * size;
    Particles.smoke.push(_setParticle(_particle(), x + Math.cos(a) * 0.2 * size, y, z + Math.sin(a) * 0.2 * size,
      Math.cos(a) * sp, rand(0.4, 1.4), Math.sin(a) * sp, rand(0.45, 0.7), size * rand(0.8, 1.1), _pc.r, _pc.g, _pc.b, 0));
  }
  Effects.add('ring', x, z, { color: 0xf2ead8, dur: 0.3, r0: 0.3 * size, r1: 1.6 * size, op: 0.45, ease: true, y: 0.06 });
}
function smokeBurst(x, y, z, n, color, size, speed) {
  _pc.set(color);
  for (let i = 0; i < n; i++) {
    if (!Klar.platz(Particles.smoke.length, Klar.w.rauch)) continue;
    const a = Math.random() * TAU, u = Math.random(), life = rand(0.5, 0.85);
    Particles.smoke.push(_setParticle(_particle(), x, y, z, Math.cos(a) * speed * u, rand(0.3, 1.2), Math.sin(a) * speed * u,
      life, size * rand(0.7, 1.2), _pc.r, _pc.g, _pc.b, 0));
  }
}
function splash(x, z, n) {
  const y = CONFIG.WATER_LEVEL + 0.05;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, u = rand(0.5, 1.5);
    spawnSpark(x, y, z, Math.cos(a) * u, rand(2, 4.5), Math.sin(a) * u, rand(0.3, 0.5), 0.3, 0xd8f4ff, 14);
  }
  if (n > 3) Effects.add('ring', x, z, { color: 0xe8f8ff, dur: 0.5, r0: 0.3, r1: 1.4, op: 0.6, ease: true, y: 0.04 });
}
// Staub unter den Füßen beim Rennen/Sprinten und ein Staubring nach hartem Aufkommen (Farben der Karte:
// Sand, Laub, Moorerde, Schnee – MAP_LOOKS.*.dust/ring). Liest nur den Zustand der Spielfigur, ändert nichts an ihr.
const _dustDef = [0.77, 0.68, 0.5];
function playerDustFx(dt) {
  const pl = G.player;
  if (!pl || dt <= 0) return;
  if (!pl.grounded) { Particles.inAir = true; Particles.airVy = Math.min(Particles.airVy, pl.vy); return; }
  if (Particles.inAir) {
    if (Particles.airVy < -11 && !pl.wet) Effects.add('ring', pl.x, pl.z, { color: W.look ? W.look.ring : 0xeadfc4, dur: 0.35, r0: 0.4, r1: 1.9, op: 0.5, ease: true, y: 0.06 });
    Particles.inAir = false; Particles.airVy = 0;
  }
  if (pl.wet) return;
  const dx = pl.x - pl.px, dz = pl.z - pl.pz, sp = Math.hypot(dx, dz) / FX.dt;
  if (sp < 4.5) { Particles.dustT = Math.min(Particles.dustT, 0.05); return; }
  Particles.dustT -= dt * Math.min(2.2, sp / 7);
  if (Particles.dustT > 0) return;
  Particles.dustT = 0.14;
  const ux = dx / (sp * FX.dt), uz = dz / (sp * FX.dt), gh = groundHeight(pl.x, pl.z);
  const side = Math.random() < 0.5 ? -0.18 : 0.18, dc = W.look ? W.look.dust : _dustDef;
  const p = _setParticle(_particle(), pl.x - ux * 0.35 + uz * side, gh + 0.12, pl.z - uz * 0.35 - ux * side,
    -ux * 0.8 + rand(-0.3, 0.3), rand(0.4, 0.9), -uz * 0.8 + rand(-0.3, 0.3), rand(0.35, 0.5), rand(0.35, 0.5) * (sp > 11 ? 1.4 : 1), dc[0], dc[1], dc[2], 0);
  if (Klar.platz(Particles.smoke.length, Klar.w.rauch)) Particles.smoke.push(p); else Particles.pool.push(p);
}
function updateParticles(dt) {
  if (typeof G !== 'undefined' && G && G.player) playerDustFx(dt);
  const list = Particles.list, inst = Particles.inst;
  inst.begin();
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i];
    p.life -= dt;
    if (p.life <= 0) { _retire(list, i); continue; }
    p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const gh = groundHeight(p.x, p.z);
    if (p.y < gh + 0.05) { p.y = gh + 0.05; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
    const s = p.size * Math.min(1, (p.life / p.max) * 2);
    p.rx += dt * 8; p.ry += dt * 6;
    inst.add(p.x, p.y, p.z, p.rx, p.ry, 0, s, s, s, p.r, p.g, p.b);
  }
  inst.end();
  const sp = Particles.sparks, st = Particles.streaks, K = Klar.w;
  st.begin();
  const sma = st.mesh.instanceMatrix.array, sca = st.mesh.instanceColor.array;
  for (let i = sp.length - 1; i >= 0; i--) {
    const p = sp[i];
    p.life -= dt;
    if (p.life <= 0) { _retire(sp, i); continue; }
    const k = p.life / p.max;
    if (p.flash) {
      // Aufblitzen: groß und hell, in wenigen Bildern weg
      FX.glow.add(p.x, p.y, p.z, Math.min(K.fleck, p.size * K.gr) * (0.6 + k * 0.6), p.r * 0.6 + 0.4, p.g * 0.6 + 0.4, p.b * 0.6 + 0.4, k * K.schein);
      continue;
    }
    p.vy -= p.grav * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const hs = Math.sqrt(p.vx * p.vx + p.vz * p.vz), v = Math.sqrt(hs * hs + p.vy * p.vy);
    if (v > 1.2 && st.n < st.cap) {
      // Strich entlang der Flugrichtung, Länge nach Tempo; heller Kern, wird zum Ende dünner.
      // Matrix direkt schreiben (Achsen aus der Flugrichtung) statt Euler → Quaternion → Matrix.
      const len = Math.min(1.2, v * 0.06) * (0.5 + 0.5 * k), w = p.size * 0.28 * (0.45 + 0.55 * k), iv = 1 / v;
      const dx = p.vx * iv, dy = p.vy * iv, dz = p.vz * iv;
      let xx = 1, xz = 0;
      if (hs > 1e-4) { xx = p.vz / hs; xz = -p.vx / hs; }
      const o = st.n * 16, q = st.n * 3;
      sma[o] = xx * w; sma[o + 1] = 0; sma[o + 2] = xz * w; sma[o + 3] = 0;
      sma[o + 4] = dy * xz * w; sma[o + 5] = (dz * xx - dx * xz) * w; sma[o + 6] = -dy * xx * w; sma[o + 7] = 0;
      sma[o + 8] = dx * len; sma[o + 9] = dy * len; sma[o + 10] = dz * len; sma[o + 11] = 0;
      sma[o + 12] = p.x - dx * len * 0.5; sma[o + 13] = p.y - dy * len * 0.5; sma[o + 14] = p.z - dz * len * 0.5; sma[o + 15] = 1;
      sca[q] = p.r * 1.3 * k + 0.15; sca[q + 1] = p.g * 1.3 * k + 0.15; sca[q + 2] = p.b * 1.3 * k + 0.15;
      st.n++;
    }
    FX.glow.add(p.x, p.y, p.z, Math.min(K.fleck, p.size * K.gr) * (0.45 + k * 0.6), p.r, p.g, p.b, Math.min(1, k * 1.6) * K.schein);
  }
  st.end();
  const sm = Particles.smoke;
  const drag = Math.exp(-3 * dt);
  for (let i = sm.length - 1; i >= 0; i--) {
    const p = sm[i];
    p.life -= dt;
    if (p.life <= 0) { _retire(sm, i); continue; }
    p.vx *= drag; p.vz *= drag; p.vy = p.vy * drag + 0.5 * dt; // leichter Auftrieb
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const k = p.life / p.max, age = 1 - k;
    // schnell aufquellen (ease-out), sanft ausblenden; erste Bilder kurz einblenden
    const grow = 1 - k * k;
    FX.soft.add(p.x, p.y, p.z, p.size * (0.6 + grow * 1.05), p.r, p.g, p.b, Math.min(0.62, k * 1.1) * Math.min(1, age * 12) * K.dunst);
  }
}

// ---------- Flächeneffekte (Ringe, Hiebe, Warnkreise, Blitze) ----------
function arcGeometry(inner, outer, start, length, segs) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const u = i / segs, a = start + u * length;
    const c = Math.cos(a), s = Math.sin(a);
    pos.push(c * inner, 0, s * inner, c * outer, 0, s * outer);
    uv.push(u, 0, u, 1);
    if (i < segs) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
const Effects = {
  list: [], pools: {}, beams: null, beamList: [], rockInst: null,
  init() {
    this.geos = {
      ring: new THREE.RingGeometry(0.82, 1, 48, 2).rotateX(-Math.PI / 2),
      reif: new THREE.RingGeometry(0.945, 1, 64, 1).rotateX(-Math.PI / 2), // schmaler Ring für große Kreise (klarheit.js)
      disc: new THREE.RingGeometry(0, 1, 48, 5).rotateX(-Math.PI / 2),
      // Bogen nach vorne (+z), 2,6 rad breit
      slash: arcGeometry(0.25, 1, Math.PI / 2 - 1.3, 2.6, 24),
    };
    // Stoßwelle: unten gelb und dicht, nach oben rot auslaufend (Farbe und Deckkraft je Ecke)
    const wall = this.wallGeo = new THREE.CylinderGeometry(1, 1, 0.9, 72, 2, true), wp = wall.attributes.position, wc = [];
    for (let i = 0; i < wp.count; i++) { const k = clamp(0.5 - wp.getY(i) / 0.9, 0, 1); wc.push(1, 0.16 + 0.44 * k * k, 0.03 + 0.09 * k * k, 0.12 + 0.88 * k); }
    wall.setAttribute('color', new THREE.Float32BufferAttribute(wc, 4));
    // Sie folgen dem Gelände (amBoden): Am Hang reichen sie über ihre eigentliche Hülle hinaus
    for (const g of [this.geos.ring, this.geos.reif, this.geos.disc, wall]) { g.computeBoundingSphere(); g.boundingSphere.radius *= 1.35; }
    this.beams = new Instancer(GEO.box, new THREE.MeshBasicMaterial({ color: 0xffffff }), 260, true);
    this.rockInst = new Instancer(GEO.dodeca, mat({ color: 0x8a8478, flat: true, art: 'fels' }), 64, true, true); // Farbe nur fürs gemeinsame Programm (Kristalle)
    // Feuerspur: Glut mit weichem Rand. Deckkraft = Helligkeit, damit sie auch auf Schnee leuchtet
    const glut = new THREE.RingGeometry(0, 1, 14, 3).rotateX(-Math.PI / 2), gp = glut.attributes.position, gc = [];
    for (let i = 0; i < gp.count; i++) { const f = 1 - smoothstep(0.55, 1, Math.hypot(gp.getX(i), gp.getZ(i))); gc.push(f, f, f); }
    glut.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3));
    this.fireInst = new Instancer(glut, amBoden(new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor }), (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a = min(outgoingLight.r, 1.0) * 0.85;\n#include <opaque_fragment>');
    }, 'glut'), 160, true);
  },
  // Material für Flächen am Boden. Alle gleich gebaut, damit sie sich ein Shader-Programm teilen
  // forceSinglePass: durchsichtig + beidseitig zeichnet three.js sonst in zwei Durchgängen und
  // setzt dabei jedes Bild needsUpdate (Müll und Programm-Prüfung pro Bild)
  flaeche(opts, umbau, name) {
    return amBoden(new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }, opts)), umbau, name);
  },
  // Warnkreis und Giftpfütze: Rand und Fläche zeigen sofort die volle Größe, die Füllung (0…1) wächst bis zum Einschlag.
  // Der Rand hat außen eine satte und innen eine helle Linie: Eine davon hebt sich von jedem Boden ab (Wiese, Moor, Schnee)
  warnkreis() {
    const fuell = { value: 0 };
    const m = this.flaeche({}, (s) => {
      s.uniforms.uFuell = fuell;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vKreis;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvKreis = position.xz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vKreis; uniform float uFuell;')
        .replace('#include <opaque_fragment>', `float kr = length(vKreis), rand = smoothstep(0.885, 0.905, kr);
          diffuseColor.a *= max(mix(0.34, 0.66, 1.0 - smoothstep(uFuell - 0.03, uFuell, kr)), rand);
          outgoingLight = mix(outgoingLight, outgoingLight * 0.35 + 0.65, rand * (1.0 - smoothstep(0.925, 0.945, kr)));
          #include <opaque_fragment>`);
    }, 'warnkreis');
    m.userData.fuell = fuell;
    return m;
  },
  get(kind, vorrat = kind) {
    const pool = this.pools[vorrat] || (this.pools[vorrat] = []);
    let m = pool.find((x) => !x.visible);
    if (!m) {
      m = new THREE.Mesh(this.geos[kind === 'warn' ? 'disc' : kind], kind === 'warn' ? this.warnkreis() : kind !== 'slash' ? this.flaeche()
        : new THREE.MeshBasicMaterial({ map: GFX.slashTex, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
      m.userData.boden = kind !== 'slash';
      m.renderOrder = 2;
      W.scene.add(m);
      pool.push(m);
    }
    m.visible = true;
    return m;
  },
  // Zusätzliche Zier-Effekte: eigener Vorrat und eigener Zufall – der Spielzufall bleibt unberührt
  zier(kind, x, z, opts) { return ohneSpielzufall(() => this.add(kind, x, z, opts, 'zier-' + kind)); },
  add(kind, x, z, opts, vorrat) {
    const K = Klar.w;
    if (kind === 'ring' && K.reif && Math.max(opts.r0 || 1, opts.r1 || 1) > 1.8) { kind = 'reif'; if (vorrat) vorrat = 'zier-reif'; }
    const m = this.get(kind, vorrat);
    m.material.color.set(opts.color);
    if (kind === 'slash') m.material.color.multiplyScalar(1.4); // heller als Weiß: strahlt auf Hoch
    const fx = Object.assign({ mesh: m, x, z, t: 0, dur: 0.3, r0: 1, r1: 1, op: 0.7, rot: 0, y: 0.12, follow: null }, opts);
    if (kind !== 'warn') fx.op *= K.flaeche; // Warnkreise und Giftpfützen bleiben, wie sie sind
    m.rotation.set(0, fx.rot, 0);
    this.list.push(fx);
    this.place(fx, 0);
    return fx;
  },
  place(fx, k) {
    const m = fx.mesh;
    let x = fx.x, z = fx.z;
    if (fx.follow) { x = fx.follow.x; z = fx.follow.z; }
    const r = lerp(fx.r0, fx.r1, fx.ease ? 1 - (1 - k) * (1 - k) : k);
    m.scale.set(r, 1, r);
    m.position.set(x, (m.userData.boden ? bodenHoehe(x, z) : groundHeight(x, z)) + fx.y, z);
    // halt: bleibt bis kurz vor Schluss voll sichtbar (was noch trifft, muss man sehen)
    m.material.opacity = fx.op * (fx.fadeIn ? Math.min(1, fx.t * 8 + 0.2) : fx.halt ? Math.min(1, fx.t * 6, (fx.dur - fx.t) * 3) : 1 - k * k);
    if (m.material.userData.fuell) m.material.userData.fuell.value = fx.fadeIn ? k : 2;
  },
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const fx = this.list[i];
      fx.t += dt;
      const k = Math.min(1, fx.t / fx.dur);
      if (fx.done || k >= 1) { fx.mesh.visible = false; this.list.splice(i, 1); continue; }
      this.place(fx, k);
    }
    const b = this.beams;
    b.begin();
    for (let i = this.beamList.length - 1; i >= 0; i--) {
      const s = this.beamList[i];
      s.life -= dt;
      if (s.life <= 0) { this.beamList.splice(i, 1); continue; }
      const k = s.life / s.max;
      b.add(s.x, s.y, s.z, s.pitch, s.yaw, 0, s.w * k, s.w * k, s.len, s.r, s.g, s.b);
      FX.glow.add(s.x, s.y, s.z, 1.2 * k + 0.3, s.r * 0.5, s.g * 0.5, s.b * 0.6, 0.5 * k);
    }
    b.end();
  },
  clear() {
    for (const fx of this.list) fx.mesh.visible = false;
    this.list.length = 0; this.beamList.length = 0;
  },
};
function ringFx(x, z, r, color, dur = 0.3, from = 0.3) {
  return Effects.add('ring', x, z, { color, dur, r0: r * from, r1: r, op: 0.85, ease: true });
}
// Rot warnt vor Gegnern; eigene Einschläge (Meteor) bekommen eine andere Farbe
function warnFx(x, z, r, dur, color = 0xff2f2f, op = 0.85) {
  return Effects.add('warn', x, z, { color, dur, r0: r, r1: r, op, fadeIn: true, y: 0.1 });
}
function slashFx(x, z, angle, r, color, y = 0.9) {
  return Effects.add('slash', x, z, { color, dur: 0.22, r0: r * 0.75, r1: r * 1.05, op: 1, rot: angle, y, ease: true });
}
// Zackiger Blitz zwischen Punkten
function beamFx(points, color) {
  _pc.set(color);
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    let px = a.x, py = a.y, pz = a.z;
    const segs = 3;
    for (let s = 1; s <= segs; s++) {
      const k = s / segs;
      let nx = lerp(a.x, b.x, k), ny = lerp(a.y, b.y, k), nz = lerp(a.z, b.z, k);
      if (s < segs) { nx += rand(-0.5, 0.5); ny += rand(-0.4, 0.4); nz += rand(-0.5, 0.5); }
      const dx = nx - px, dy = ny - py, dz = nz - pz, len = Math.hypot(dx, dy, dz);
      Effects.beamList.push({
        x: (px + nx) / 2, y: (py + ny) / 2, z: (pz + nz) / 2,
        yaw: Math.atan2(dx, dz), pitch: -Math.atan2(dy, Math.hypot(dx, dz)),
        len, w: 0.14, life: 0.18, max: 0.18, r: _pc.r * 2, g: _pc.g * 2, b: _pc.b * 2,
      });
      px = nx; py = ny; pz = nz;
    }
    sparkBurst(b.x, b.y, b.z, 3, color, 3, 0.3);
  }
}

// ---------- Schadenszahlen und Texte ----------
// Treffer, die fast gleichzeitig nah beieinander landen, zählen zu einer Zahl zusammen, im Gedränge großzügiger: lieber wenige
// Zahlen, die man lesen kann, als ein Haufen übereinander. wert: Schaden (0 = Text, siehe addText), mal: so viele Treffer
const Popups = { list: [] };
function addNumber(x, y, z, val, crit, color, force) {
  // force: Schaden am Helden – immer zeigen, auch wenn Schadenszahlen aus sind
  if (!Settings.numbers && !force) return;
  // Große Schlachten: nur Krit- und Bosstreffer zeigen, sonst verschwindet der Held unter den Zahlen
  if (!crit && !force && G && G.alive > Klar.w.menge && !G.bosses.some((b) => b.alive && (b.x - x) ** 2 + (b.z - z) ** 2 < 1)) return;
  const L = Popups.list, K = Klar.w, voll = !!G && G.alive > 110, r = K.weit[voll ? 1 : 0], held = !!force;
  val = Math.max(1, val);
  for (let i = L.length - 1; i >= 0; i--) {
    const n = L[i];
    if (!n.wert || n.held !== held || n.max - n.life > 0.2 || Math.abs(n.ox - x) > r || Math.abs(n.oz - z) > r) continue;
    n.wert += val; n.mal++; n.text = '';
    if (crit && !n.crit) { n.crit = true; n.color = color || '#ffcf33'; }
    return;
  }
  if (L.length >= QUALITY[Settings.quality].numbers * K.zahlen * (voll ? 0.6 : 1)) L.shift();
  L.push({ x: x + fxRand(-0.3, 0.3), y, z, vx: fxRand(-0.8, 0.8), ox: x, oz: z, wert: val, mal: 1, held, text: '', crit: !!crit, color: color || (crit ? '#ffcf33' : '#ffffff'), life: 0.75, max: 0.75 });
}
function addText(x, y, z, text, color) {
  Popups.list.push({ x, y, z, vx: 0, ox: x, oz: z, wert: 0, mal: 0, held: false, text, crit: true, color, life: 1.1, max: 1.1 });
}
function updatePopups(dt) {
  for (let i = Popups.list.length - 1; i >= 0; i--) {
    const p = Popups.list[i];
    p.life -= dt; p.y += dt * (0.6 + 2.2 * (p.life / p.max)); p.x += p.vx * dt;
    if (p.life <= 0) Popups.list.splice(i, 1);
  }
}
