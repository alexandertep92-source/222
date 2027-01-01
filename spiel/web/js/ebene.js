'use strict';
// Arschhero – zwei Ebenen je Karte: Ist der Endboss der ersten gefallen, öffnet sich ein Portal in die dämonische Fassung
// derselben Karte. Werte: CONFIG.EBENE2 (data.js).
//  - Ruhe (G.ruhe): Nach dem Sieg fallen alle Gegner, keine neuen kommen, die Uhr steht. Der Held sammelt ein, öffnet Truhen
//    und entscheidet: durchs Portal oder Runde beenden. Der Sieg zählt ab hier, was immer danach passiert (G.gewonnen).
//  - Zweite Ebene (G.ebene 2): dieselbe Landschaft, verbrannt, mit Lavaseen und rotem Himmel. Gegner und Bosse sind verkohlt,
//    in ihren Rissen glüht es. Ein Ansturm zur Halbzeit, am Ende der dämonische Endboss.
// G.time läuft über beide Ebenen durch, weil viele Zeitstempel daran hängen. Alles, was mit dem Rundenplan zu tun hat, fragt
// darum hier: Ebene.zeit() ist die Zeit in dieser Ebene, Ebene.dauer() ihre Länge, Ebene.plan() ihre Zwischenbosse.
const Ebene = {
  wechselt: false,
  welle: null, // nach dem Sieg: Schockwelle { x, z, r }, die alle übrigen Gegner fällt
  zwei() { return !!G && G.ebene === 2; },
  zeit() { return G.time - G.t0; },
  dauer() { return G.ebene === 2 ? CONFIG.EBENE2.dauer : CONFIG.ROUND_SECONDS; },
  plan() { return G.ebene === 2 ? CONFIG.EBENE2.bosse : CONFIG.MINI_BOSSES; },
  reife() {
    if (G.ruhe) return REIFE;
    const t = this.zeit();
    if (G.ebene !== 2) return reife(t);
    const E = CONFIG.EBENE2, x = t / E.dauer;
    return x < 1 ? lerp(E.reife[0], E.reife[1], x) : E.reife[1] + (t - E.dauer) / 60;
  },
  // Welche Horde beim Ansturm: Die zweite Ebene nimmt die stärkste der Karte
  horde(nr) { const p = this.plan()[nr]; return p && p.stufe !== undefined ? p.stufe : nr; },
  // Gegner der zweiten Ebene sind etwas stärker
  regeln() {
    if (G.ebene !== 2 || G.diff.tief) return;
    const E = CONFIG.EBENE2;
    G.diff = Object.assign({}, G.diff, { tief: true, hp: G.diff.hp * E.hp, dmg: G.diff.dmg * E.dmg, bossDmg: G.diff.bossDmg * E.dmg });
  },

  // ---------- Der Endboss der ersten Ebene ist gefallen ----------
  geschafft(b) {
    G.gewonnen = 1; G.siegT = G.time; G.ruhe = true; G.ansturm = null;
    G.diamanten += this.diamanten(1);
    Ansturm.neu();
    const S = EnemyShots;
    for (const w of S.waves) W.scene.remove(w.mesh);
    S.list.length = S.waves.length = S.rocks.length = S.blasts.length = S.pools.length = S.fires.length = 0;
    this.welle = { x: b.x, z: b.z, r: 0 };
    for (const o of G.bosses) if (o.alive && o !== b) killEnemy(o, null, o.x - b.x, o.z - b.z);
    dropXp(b.x, b.z, b.def.xp); dropCoins(b.x, b.z, b.def.gold);
    bossTruhe(b, 0.5, 3);
    for (const q of Pickups.gems) q.att = true; // alles Liegende fliegt zum Helden
    for (const q of Pickups.coins) q.att = true;
    G.player.hp = Math.min(G.stats.maxHp, G.player.hp + G.stats.maxHp * 0.5);
    G.portal = Object.assign(this.portalPlatz(b), { auf: G.time + 2.6, zu: 0 });
    Assets.load(formenPakete(G.map, 2)); // Hörner und Stacheln für drüben
    Sound.win();
    UI.banner('Ebene geschafft!', `${b.def.name} ist gefallen. Etwas reißt den Boden auf …`, 3.4);
    RunSave.save();
  },
  // Diamanten für eine geschaffte Ebene, beim ersten Mal auf dieser Karte mehr. Gutgeschrieben wird sofort.
  diamanten(n) {
    const D = CONFIG.DIAMANTEN, E = Profile.ebenen || (Profile.ebenen = {}), k = E[G.map] || (E[G.map] = [0, 0]);
    const v = Math.round((D.ebene[n - 1] + (k[n - 1] ? 0 : D.erst[n - 1])) * (G.nightmare ? D.albtraum : 1));
    k[n - 1]++;
    Profile.diamanten = (Profile.diamanten || 0) + v;
    saveProfile();
    return v;
  },
  portalPlatz(b) {
    const p = G.player, H = CONFIG.MAP_HALF - 8;
    for (let i = 0; i < 160; i++) {
      const w = Math.random() * TAU, d = 5 + i * 0.16, x = clamp(b.x + Math.sin(w) * d, -H, H), z = clamp(b.z + Math.cos(w) * d, -H, H), rot = Math.atan2(p.x - x, p.z - z);
      if (Math.hypot(x - p.x, z - p.z) > 7 && goodSpot(x, z, 2.6) && obstacleFree(x, z, 4.6 - i * 0.012) && G.chests.every((c) => Math.hypot(c.x - x, c.z - z) > 4) && Portal.gefaelle(x, z, rot) < 0.35 + i * 0.004) return { x, z, rot };
    }
    return { x: clamp(b.x, -H, H), z: clamp(b.z, -H, H), rot: 0 };
  },

  // Läuft in jedem Schritt (updateWorldObjects)
  schritt(dt) {
    const p = G.player;
    if (G.ruhe && !this.welle && G.alive) this.welle = { x: p.x, z: p.z, r: 0 }; // Nachzügler, auch nach dem Fortsetzen
    if (this.welle) this.faellt(dt);
    if (G.ebene === 2 && p.wet && !G.god) hurtPlayer(G.stats.maxHp * CONFIG.EBENE2.lava, 'lava', undefined, undefined, true); // Lava
    const P = G.portal;
    if (!P || this.wechselt || G.time < P.auf) return;
    if (!Portal.fest) Portal.pfeiler(P); // auch nach dem Fortsetzen einer gesicherten Runde
    if (!P.da) {
      P.da = 1;
      Wucht.beben(P.x, P.z, 0.9, 1.6); Sound.boss(); vibrate([80, 40, 160]);
      ringFx(P.x, P.z, 7, 0xff3a1a, 0.9, 0.1);
      smokeBurst(P.x, groundHeight(P.x, P.z) + 0.4, P.z, 12, 0x3a2a2a, 2.6, 2.6);
      UI.banner('Das Portal ist offen', 'Dahinter wartet die dämonische Seite dieser Welt. Tritt hinein – oder beende die Runde als Sieger.', 4.5, 'warnung');
    }
    const nah = Math.hypot(p.x - P.x, p.z - P.z) < 1.9;
    P.zu = clamp(P.zu + (nah ? dt / 1.3 : -dt * 1.5), 0, 1);
    if (P.zu >= 1) this.hinein();
  },
  // Die Schockwelle des fallenden Bosses reißt alle um, von innen nach außen, je Schritt nur ein paar
  faellt(dt) {
    const w = this.welle; let n = 0;
    w.r += dt * 26;
    for (const e of G.enemies) {
      if (!e.alive || (e.x - w.x) ** 2 + (e.z - w.z) ** 2 > w.r * w.r) continue;
      e.elite = false; // keine Flut von Gratistruhen
      killEnemy(e, null, e.x - w.x, e.z - w.z);
      if (++n >= 6) break;
    }
    if (w.r > 90 && !G.enemies.some((e) => e.alive)) this.welle = null;
    for (const q of Pickups.gems) q.att = true;
    for (const q of Pickups.coins) q.att = true;
  },

  // ---------- Hinein ----------
  hinein() {
    this.wechselt = true;
    App.state = 'wechsel'; Input.reset();
    Sound.boss(); vibrate(200);
    const app = document.getElementById('app'), g = G;
    app.classList.add('portal-fade');
    const warte = (ms) => new Promise((ok) => setTimeout(ok, ms));
    Promise.all([warte(480), Promise.race([Assets.load(formenPakete(g.map, 2)), warte(5000)])]).then(() => {
      this.wechselt = false;
      if (G !== g || App.state !== 'wechsel') { app.classList.remove('portal-fade'); return; }
      this.betreten();
      App.state = 'playing'; App.lastT = performance.now(); App.acc = 0;
      requestAnimationFrame(() => requestAnimationFrame(() => app.classList.remove('portal-fade')));
    });
  },
  betreten() {
    const E = CONFIG.EBENE2, p = G.player;
    for (const q of Pickups.gems) gainXp(q.v); // was noch unterwegs war, ist nicht verloren
    for (const q of Pickups.coins) { G.gold += q.v; G.goldEarned += q.v; }
    raeumeFeld();
    this.welle = null; Portal.weg();
    G.ebene = 2; G.t0 = G.time; G.ruhe = false; G.portal = null; G.finalSpawned = false; G.miniIdx = 0; G.ansturm = null; G.tief = [];
    G.spawnAcc = 0; G.loot = null; G.nextHorde = G.time + CONFIG.HORDE_FIRST; G.nextElite = G.time + 25; G.nextLoot = G.time + rand(60, 90);
    this.regeln();
    G.reife = this.reife();
    setMap(G.map, 2);
    p.x = p.px = p.z = p.pz = 0; p.vx = p.vz = 0; p.y = p.py = groundHeight(0, 0);
    p.iframes = Math.max(p.iframes, 3);
    p.hp = Math.min(G.stats.maxHp, p.hp + G.stats.maxHp * E.heilung);
    G.chests.length = 0; G.shrines.length = 0;
    placeChestsAndShrines(null);
    G.camT.set(p.x, p.y + 1.4, p.z);
    for (const w of G.weapons) w.dirty = true;
    Ansturm.neu(); BossPrep.leeren(); BossLager.hole(G.map); Wucht.neu();
    UI.banner(`${G.mapDef.name}: Dämonenwelt`, `Überlebe ${E.dauer / 60} Minuten und besiege ${bossDef('finalBoss').wen}!`, 4, 'warnung');
    RunSave.save();
  },
};

// ---------- Portal ----------
// Zerborstener Steinbogen, darin ein glühender Strudel. Das Material gibt es von Anfang an (Warmup), das Netz einmal.
const Portal = {
  mesh: null, scheibe: null,
  material() {
    if (this.mat) return this.mat;
    return (this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: GFX.timeUniform, uAuf: { value: 0 }, uSog: { value: 0 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // Zwei Spiralen laufen gegeneinander nach innen (UV Scrolling), der Rand flackert
      fragmentShader: `varying vec2 vP; uniform float uTime; uniform float uAuf; uniform float uSog;
        void main(){
          vec2 p = vP / vec2(1.72, 2.27); // 1 am Stein
          float r = length(p), w = atan(p.y, p.x), t = uTime * (1.0 + uSog * 2.0);
          float l = log(r + 0.035);
          float a = sin(w * 3.0 + l * 5.0 + t * 2.6), b = sin(w * 5.0 - l * 7.0 - t * 1.9 + a * 0.8), c = sin(w * 2.0 + l * 11.0 + t * 4.1 + b);
          float glut = pow(clamp(0.5 + 0.28 * a + 0.22 * b, 0.0, 1.0), 2.2) + 0.25 * pow(max(c, 0.0), 6.0);
          float rand = 1.0 + 0.045 * sin(w * 9.0 + uTime * 5.0) + 0.03 * sin(w * 17.0 - uTime * 7.0);
          float innen = smoothstep(rand * uAuf, rand * uAuf - 0.09, r);
          float saum = smoothstep(0.17, 0.0, abs(r - (rand * uAuf - 0.07)));
          vec3 col = mix(vec3(0.05, 0.004, 0.012), vec3(1.0, 0.13, 0.03), glut) + vec3(1.0, 0.55, 0.16) * (pow(glut, 3.0) * 1.1 + saum * 1.2);
          col *= 0.3 + 0.7 * smoothstep(0.0, 0.36, r) + uSog * 1.5 * (1.0 - smoothstep(0.0, 0.7, r));
          gl_FragColor = vec4(col, innen * step(0.01, uAuf));
          #include <colorspace_fragment>
        }`,
    }));
  },
  // Einmal beim Laden (Warmup): gemeißelter Bogen, Runen als eigenes Netz (ihre Glut schwillt an), der Strudel dazwischen
  bauen() {
    if (this.mesh) return this.mesh;
    const g = this.mesh = new THREE.Group();
    this.scheibe = new THREE.Mesh(new THREE.CircleGeometry(1.75, 40), this.material());
    this.scheibe.geometry.scale(1, 1.32, 1); this.scheibe.position.y = 2.45; this.scheibe.renderOrder = 4;
    try {
      const netz = (id, m) => { const B = new SiteBatch(); B.asche = false; B.add(Formen.geo('ding_' + id, 0), 0, 0, 0, 0, 1); return new THREE.Mesh(B.geometry(), m); };
      const bogen = netz('portal', mat({ vertexColors: true, rough: 0.9, rim: 0.2 }));
      bogen.castShadow = bogen.receiveShadow = GFX.shadows;
      this.runen = netz('portalRunen', mat({ vertexColors: true, rough: 0.9 }));
      g.add(bogen, this.runen);
      if (GFX.outline) g.add(new THREE.Mesh(bogen.geometry, outlineMaterial(0.035)));
    } catch (e) { // ohne Modell: Brocken, die sich zum Bogen türmen
      const stein = mat({ color: 0x2a2226, rough: 0.9 }), rng = mulberry32(666);
      for (let i = 0; i < 15; i++) {
        const w = -0.72 * Math.PI + (i / 14) * 1.44 * Math.PI, k = 0.62 + rng() * 0.32;
        part(g, GEO.box, stein, k, k * 1.25, 0.62 + rng() * 0.3, Math.sin(w) * 2.02, 2.45 + Math.cos(w) * 2.66, (rng() - 0.5) * 0.18, 0, (rng() - 0.5) * 0.4, -w + (rng() - 0.5) * 0.35);
      }
    }
    g.add(this.scheibe);
    return g;
  },
  weg() { if (this.mesh) W.scene.remove(this.mesh); this.fest = false; },
  // Boden unter den Füßen des Bogens: tiefste Stelle bzw. Höhenunterschied
  tief(x, z, rot, hoch = false) {
    const c = Math.cos(rot), s = Math.sin(rot); let lo = groundHeight(x, z), hi = lo;
    for (const [a, b] of [[2.7, 0], [-2.7, 0], [1.9, 1], [-1.9, 1], [1.9, -1], [-1.9, -1]]) { const h = groundHeight(x + c * a + s * b, z - s * a + c * b); lo = Math.min(lo, h); hi = Math.max(hi, h); }
    return hoch ? hi - lo : lo;
  },
  gefaelle(x, z, rot) { return this.tief(x, z, rot, true); },
  // Die beiden Pfeiler halten auf, hindurch geht es nur in der Mitte
  pfeiler(P) {
    this.fest = true;
    for (const s of [-1, 1]) addObstacle(P.x + Math.cos(P.rot) * 2.45 * s, P.z - Math.sin(P.rot) * 2.45 * s, 0.7, 5);
    buildObstacleGrid();
  },
  // Je Bild, aus renderGameObjects
  jeBild() {
    const P = G && G.portal;
    if (!P || !P.da) { if (this.mesh && this.mesh.parent === W.scene) W.scene.remove(this.mesh); return; }
    const m = this.bauen(), y = Math.min(groundHeight(P.x, P.z), this.tief(P.x, P.z, P.rot) + 0.2), auf = smoothstep(0, 1.5, G.time - P.auf), u = this.material().uniforms, t = GFX.time;
    if (m.parent !== W.scene) W.scene.add(m);
    m.position.set(P.x, y - (1 - auf) * 6.5, P.z); m.rotation.y = P.rot;
    u.uAuf.value = smoothstep(0.7, 2.2, G.time - P.auf); u.uSog.value = P.zu;
    const k = u.uAuf.value * (0.85 + 0.15 * Math.sin(t * 7) * Math.sin(t * 3.1));
    if (this.runen) { const q = this.runen.material, h = 0.06 + u.uAuf.value * (0.9 + 0.3 * Math.sin(t * 2.1)) + P.zu * 0.9; q.color.setScalar(h); if (!Surf.on) q.emissive.setRGB(1, 0.28, 0.05).multiplyScalar(0.6 * h); }
    FX.glow.add(P.x, y + 2.4, P.z, 7.5 + P.zu * 3, 1, 0.2, 0.05, 0.42 * k);
    if (P.zu > 0) FX.glow.add(P.x, y + 2.4, P.z, 3 + P.zu * 5, 1, 0.6, 0.25, 0.5 * P.zu);
    if (fxRand(0, 1) < 0.35) ohneSpielzufall(() => { // Funken werden hineingezogen
      const w = fxRand(0, TAU), r = fxRand(2.2, 4.2), dx = Math.cos(P.rot) * Math.cos(w) * r, dz = -Math.sin(P.rot) * Math.cos(w) * r, dy = Math.sin(w) * r;
      spawnSpark(P.x + dx, Math.max(y + 0.2, y + 2.4 + dy), P.z + dz, -dx * 1.4, -dy * 1.4, -dz * 1.4, 0.65, 0.22, 0xff6a1e, 0);
    });
  },
};

// ---------- Dämonisches Aussehen der Figuren ----------
// Ein Regler für alle Gegner (x: 0 normal, 1 dämonisch; y: Zeit): verkohlte Haut, glühende Risse, rote Augen. Er steckt in den
// Shadern, die ohnehin laufen – kein Programm mehr als sonst. Der Held hat denselben Shader mit eigenem Regler, der auf 0 bleibt.
const DAEMON = { value: new THREE.Vector2(0, 0) }, DAEMON_AUS = { value: new THREE.Vector2(0, 0) };
const DAEMON_PARS = 'uniform vec2 uDaemon;\n';
// hinter FUSS_FRAG; o: Lage auf der Figur in Ruhe
const daemonFrag = (o) => `
  if (uDaemon.x > 0.0 && vAuge.z <= 0.001) {
    vec3 dp = ${o};
    float dl = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    float d1 = abs(sin(dp.x * 5.2 + 1.9 * sin(dp.y * 4.1 + dp.z * 2.7))), d2 = abs(sin(dp.z * 5.7 + 1.8 * sin(dp.y * 3.7 - dp.x * 2.9)));
    float dm = smoothstep(0.35, 0.75, 0.5 + 0.5 * sin(dp.y * 3.3 + dp.x * 2.1 + 1.3 * sin(dp.z * 2.6)));
    float dr = smoothstep(0.115, 0.02, min(d1, d2)) * dm, ds = smoothstep(0.42, 0.1, min(d1, d2)) * dm;
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(0.5, 0.41, 0.41), diffuseColor.rgb / max(dl, 0.05) * vec3(0.5, 0.35, 0.35), 0.35) * dl / (1.0 + 2.2 * dl) * (1.0 - 0.8 * dr), uDaemon.x);
    augeGlut += uDaemon.x * vec3(1.0, 0.2, 0.025) * (dr * 1.35 + ds * 0.05) * (0.72 + 0.28 * sin(uDaemon.y * 2.4 + dp.y * 3.0 + dp.x * 2.0));
  }`;
// Schollen: Abstand zur nächsten Fuge zwischen Feldern, deren Mitten im Gitter gewürfelt sind (Voronoi, F2 − F1)
// Der Würfel kommt ohne Sinus aus: Den rechnen Handy-Chips bei großen Zahlen ungenau
const SCHOLLEN = `
      vec2 wurf2(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
      float schollen(vec2 p) {
        vec2 n = floor(p), f = p - n; float a = 9.0, b = 9.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j));
          vec2 r = g + wurf2(n + g) * 0.86 - f; float d = dot(r, r);
          if (d < a) { b = a; a = d; } else if (d < b) b = d;
        }
        return sqrt(b) - sqrt(a);
      }`;
// Glut in Bodenrissen, stellenweise (Bodenmaterial in world.js); in der Ferne verblasst sie
const BODEN_GLUT = `if (uDaemon.x > 0.0) {
        float gd = distance(vGPos, cameraPosition), gf = 1.0 - smoothstep(35.0, 90.0, gd);
        float gm = smoothstep(0.62, 0.9, 0.5 + 0.5 * sin(vGPos.x * 0.115 + 2.0 * sin(vGPos.z * 0.071)) * sin(vGPos.z * 0.129 + 1.4 * sin(vGPos.x * 0.053 + 1.0)));
        if (gm * gf > 0.01) {
          vec2 g = vGPos.xz + 0.16 * vec2(sin(vGPos.z * 3.7 + 1.7 * sin(vGPos.x * 2.1)), sin(vGPos.x * 4.1 - 1.3 * sin(vGPos.z * 2.7)));
          float ge = schollen(g * 0.42), gb = 0.016 + 0.034 * gm + gd * 0.0007, gr = smoothstep(gb, gb * 0.35, ge), gs = smoothstep(0.42, 0.0, ge);
          float gp = 0.7 + 0.3 * sin(uDaemon.y * 1.1 + vGPos.x * 0.3 + vGPos.z * 0.2);
          gl_FragColor.rgb = mix(gl_FragColor.rgb * (1.0 - 0.35 * gm * gf), vec3(1.25, 0.3, 0.035), gr * gm * gf * gp) + vec3(0.16, 0.024, 0.005) * gs * gs * gm * gf * gp;
        }
      }`;
const DAEMON_ORT = () => (Surf.on ? 'vRuhe' : 'vDaemonP');

// ---------- Dämonisches Aussehen der Karten ----------
// Aus dem Aussehen der Karte abgeleitet: Boden und Fels werden Asche (Helligkeit bleibt gestuft, ton gibt den Farbstich),
// Laub verkohlt und glimmt, Seen werden Lava, der Himmel brennt.
const TIEF_TON = { hills: [0.98, 0.86, 0.82], autumn: [1.1, 0.8, 0.68], moor: [0.88, 0.8, 1.0], frost: [0.8, 0.86, 1.0] };
const TIEF_LOOKS = {};
function tiefLook(id) {
  if (TIEF_LOOKS[id]) return TIEF_LOOKS[id];
  const B = MAP_LOOKS[id], ton = TIEF_TON[id], c = new THREE.Color();
  const asche = (hex, k = 0.42, tief = 0.014) => { // linear gerechnet
    c.set(hex); const l = tief + k * (c.r * 0.3 + c.g * 0.59 + c.b * 0.11);
    return c.setRGB(l * ton[0], l * ton[1], l * ton[2]).getHex();
  };
  const colors = {};
  for (const k in B.colors) colors[k] = typeof B.colors[k] === 'number' && k !== 'snowY' ? asche(B.colors[k], k === 'dirtDark' ? 0.24 : 0.44) : B.colors[k];
  colors.lakeBed = 0x2a0c06;
  const LAUB = { rinde: 0x120d0e, rindeHell: 0x3b2c2a, bruch: 0xb8431a, tief: 0x150a0a, mittel: 0x2c1614, hell: 0x5e2a1c, akzent: 0xf0581a };
  const pfl = (a) => Object.assign({}, a, { farben: Object.assign({}, a.farben, LAUB), o: Object.assign({}, a.o, { luecken: Math.min(0.55, ((a.o && a.o.luecken) || 0) + 0.3), akzent: 0.06 }) });
  const D = B.deco, bunt = [0xff5a1e, 0xb3261a, 0x5a4a48];
  return (TIEF_LOOKS[id] = Object.assign({}, B, {
    tief: true, colors,
    pflanzen: B.pflanzen && Object.fromEntries(Object.entries(B.pflanzen).map(([k, v]) => [k, Array.isArray(v) && v[0] && v[0].art ? v.map(pfl) : v])),
    grass: { base: [[0.028, 0.014, 0.013], [0.045, 0.02, 0.016]], tip: [[0.045, 0.014, 0.01], [0.46, 0.1, 0.022]], light: 0.95, density: Math.min(0.6, B.grass.density * 0.7) },
    sky: { top: 0x12050c, mid: 0x3c1418, bottom: 0xb04a26, sun: [1.0, 0.42, 0.18], sunGlow: 1.35, moon: null, moonGlow: 0, stars: 0 },
    berge: Object.assign({}, B.berge, { zack: 0.95, schnee: 0, hoch: Math.max(0.26, B.berge.hoch), fern: 0x4a1a1a, nah: 0x1d0b0e }),
    fog: { color: 0x4c2420, near: Math.min(38, B.fog.near), far: Math.min(168, B.fog.far) },
    geist: 0xff6a3a,
    haze: Object.assign({}, B.haze, { density: Math.max(0.03, B.haze.density), sun: [1.0, 0.4, 0.17, 0.8], horizon: 0.24 }),
    rays: Object.assign({}, B.rays, { color: [1.0, 0.4, 0.17], power: 1.7 }),
    bloom: { from: 0.95, knee: 0.45, power: 0.8, cover: 0.25 },
    grade: { contrast: 1.1, sat: 1.04, edge: 0.85, low: [1.02, 0.94, 0.98], high: [1.05, 0.98, 0.93] },
    sun: { dir: B.sun.dir, color: 0xffc4a4, power: 3.5 },
    hemi: { sky: 0x8c8898, ground: 0x4a3a38, power: 1.6 },
    surf: { durch: [1.0, 0.3, 0.06, 0.9], rand: [1.0, 0.5, 0.26, 0.9, 0.3], moos: [0x4a1a12, 0.6], gegner: [1, 1, 1, 1] },
    exposure: 1.32, clear: 0x3c1418,
    water: Object.assign({}, B.water, { shallow: [1.15, 0.2, 0.018], deep: [0.045, 0.011, 0.01], sky: [0.6, 0.14, 0.05], spec: [1.3, 0.78, 0.22], foam: [1.0, 0.5, 0.16], ice: 2, caustics: null }, id === 'frost' && { shallow: [0.8, 0.13, 0.02], deep: [0.016, 0.024, 0.04], sky: [0.1, 0.1, 0.16] }),
    clouds: { color: 0x4a1c1e, emissive: 0x4a100c, glow: 0.75 }, cloudShade: 0.3,
    blob: [0.02, 0.012, 0.012],
    rauch: [0.85, 0.75, 1.3],
    dust: [0.34, 0.24, 0.22], ring: 0xff9a5a,
    tritt: B.tritt && Object.assign({}, B.tritt, { farbe: [0.12, 0.07, 0.06] }),
    weather: { kind: id === 'moor' ? 2 : 3, count: 120, colors: [0xff8a3a, 0xff4a1a, 0x7a6a66], size: id === 'moor' ? 0.42 : 0.12 },
    mist: B.mist && Object.assign({}, B.mist, { color: [0.5, 0.13, 0.06], alpha: 0.13 }),
    pools: B.pools && { color: [1.0, 0.36, 0.1], player: B.pools.player && [0.32, 0.12, 0.06] },
    deco: D && Object.assign({}, D, { flowers: D.flowers && Object.assign({}, D.flowers, { colors: bunt }), litter: D.litter && Object.assign({}, D.litter, { colors: [0x2a1a18, 0x5a2016, 0x1c1214, 0xb3411a] }) }),
  }));
}

// Lava statt Wasser (uWat.z = 2), für beide Wasser-Materialien: dunkle Schollen treiben, dazwischen und am Ufer glüht es
const LAVA_GLSL = SCHOLLEN + `
      vec4 lava(vec2 q, float d, float t) {
        vec2 f = q * 0.3 + vec2(t * 0.045, t * 0.028);
        f += 0.13 * vec2(sin(q.y * 1.1 + t * 0.35), sin(q.x * 1.2 - t * 0.3));
        float e = schollen(f), fein = 0.5 + 0.5 * sin(q.x * 2.3 + sin(q.y * 1.9 + t * 0.2) * 2.0) * sin(q.y * 2.7 - t * 0.14);
        float puls = 0.86 + 0.14 * sin(t * 1.3 + q.x * 0.4 + q.y * 0.3), ufer = smoothstep(0.16, 0.0, d + fein * 0.04);
        float heiss = max(smoothstep(0.3, 0.02, e + fein * 0.05), ufer * 0.92) * puls;
        vec3 c = mix(uDeep * (0.6 + 1.1 * fein) + uShallow * 0.05, uShallow, heiss * heiss) + uSpec * pow(heiss, 6.0) * 0.8;
        return vec4(c, smoothstep(-0.02, 0.03, d));
      }`;
