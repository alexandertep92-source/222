'use strict';
// Arschhero – Körper und Bewegungen der Bosse.
//
// Jede Karte hat vier eigene (BOSS_VOLK in data.js, Modelle aus tools/formen/bosse*.mjs in assets/formen_<karte>_bosse.js).
// Drei davon haben ein menschliches Skelett und bewegen sich mit KayKit-Animationen (assets/anim_boss.js, umgerechnet auf ihren
// Körperbau); der Schleim-Boss hat eigene Knochen, seine Bewegungen entstehen hier. Beides lädt im Hintergrund, während die
// Runde läuft (strom.js). renderBosses (bosses.js) ruft je Bild bossBild auf; was der Boss tut, steht in updateBosses.

// ---------- Bewegungen je Kampfstil ----------
// Ein Ablauf besteht aus Abschnitten [Beginn, Clip, Stützstellen, Wünsche]. Die Uhr läuft mit dem Angriff: 0 = er beginnt, davor
// holt der Boss aus (BOSS_WIND), danach schwingt er aus. Stützstelle [Uhr, Zeit im Clip]: So trifft die Waffe genau in dem
// Augenblick, in dem das Spiel den Schaden macht. Wünsche: rund – der Clip läuft im Kreis · weich – Halbwertszeit des Übergangs.
// was: Umrechnung einzelner Clips (Formen.bewegungenNach) · gang: Haltung beim Gehen (GEGNERSTIL in laufstil.js) · ruhig: auch
// beim Stehen
const BOSS_STIL = {
  // Große Waffe in zwei Händen: Kriegsherr, Erntefürst, Moorkönig, Frostriese
  waffe: {
    steh: '2H_Melee_Idle', geh: 'Walking_C', lauf: 'Running_A', gang: 'traeger',
    was: {
      '2H_Melee_Idle': { griff: 0.8 }, '2H_Melee_Attack_Chop': { griff: 0.8 }, '2H_Melee_Attack_Slice': { griff: 0.8 }, '2H_Melee_Attack_Spin': { griff: 0.8 }, '2H_Melee_Attack_Spinning': { griff: 0.5 },
      '1H_Melee_Attack_Jump_Chop': { boden: true, vor: 0.25 },
    },
    akt: {
      auftritt: [[-0.55, '1H_Melee_Attack_Jump_Chop', [[-0.55, 0.46], [-0.22, 0.56], [0, 0.8], [0.6, 1.33]]]], // fällt mit der Waffe voran vom Himmel
      bruell: [[0, 'Cheer', [[0, 0], [0.28, 0.24], [1.15, 1.15], [1.6, 1.67]]]],
      slam: [[-0.55, '1H_Melee_Attack_Jump_Chop', [[-0.55, 0], [0, 0.3], [0.68, 0.56], [1, 0.8], [1.55, 1.33]]]],
      charge: [[-0.55, '2H_Melee_Attack_Slice', [[-0.55, 0], [0.2, 0.28], [1.55, 0.35], [1.76, 0.5], [2.4, 1.1]]]],
      burst: [[-0.55, '2H_Melee_Attack_Spin', [[-0.55, 0], [0.1, 0.55]]], [0.1, '2H_Melee_Attack_Spinning', [[0.1, -0.13], [1.65, 1.9375]], { rund: 1 }], [1.65, '2H_Melee_Attack_Spin', [[1.65, 1.3], [2.6, 2.4]]]],
      rocks: [[-0.55, '2H_Melee_Attack_Chop', [[-0.55, 0], [0, 0.5], [0.35, 0.86], [0.6, 1], [1.25, 1.63]]]],
      summon: [[-0.55, 'Cheer', [[-0.55, 0], [-0.2, 0.18], [1, 1.2], [1.45, 1.67]]]],
      tod: [[0, 'Death_B', [[0, 0], [0.5, 0.66], [1.1, 1.72], [2, 2.6]]]],
    },
  },
  // Fäuste und Masse: Golemfürst, Wurzelvater, Knochenkoloss, Gletscherfürst
  faust: {
    steh: 'Idle_B', geh: 'Walking_C', lauf: 'Running_B', gang: 'koloss', ruhig: true,
    was: { '1H_Melee_Attack_Jump_Chop': { boden: true, vor: 0.25 }, '2H_Melee_Attack_Chop': { faeuste: 0.5 }, Taunt: { boden: true } },
    akt: {
      auftritt: [[-1, 'Taunt', [[-1, 0.12], [0, 0.26]]]], // steigt aus dem Boden und richtet sich auf
      bruell: [[0, 'Cheer', [[0, 0], [0.28, 0.24], [1.15, 1.15], [1.6, 1.67]]]],
      slam: [[-0.55, '1H_Melee_Attack_Jump_Chop', [[-0.55, 0], [0, 0.3], [0.68, 0.56], [1, 0.8], [1.55, 1.33]]]],
      charge: [[-0.55, 'Unarmed_Melee_Attack_Punch_B', [[-0.55, 0], [0.2, 0.22], [1.55, 0.3], [1.78, 0.48], [2.6, 1.67]]]],
      burst: [[-0.55, '2H_Melee_Attack_Chop', [[-0.55, 0], [0, 0.5], [0.4, 0.86], [0.65, 1], [1.4, 1.63]]]],
      rocks: [[-0.55, 'Throw', [[-0.55, 0], [0, 0.5], [0.35, 0.73], [1, 1.37]]]],
      summon: [[-0.55, 'Cheer', [[-0.55, 0], [-0.2, 0.18], [1, 1.2], [1.45, 1.67]]]],
      tod: [[0, 'Death_B', [[0, 0], [0.5, 0.66], [1.1, 1.72], [2, 2.6]]]],
    },
  },
  // Zauberstab: Schamane, Hexe, Banshee, Winterhexe
  stab: {
    steh: 'Idle_B', geh: 'Walking_A', lauf: 'Running_B', schweb: 'Jump_Idle', gang: 'zauberin', ruhig: true,
    was: {},
    akt: {
      auftritt: [[-0.6, 'Spellcast_Raise', [[-0.6, 0], [0, 0.35], [0.9, 1.2], [1.6, 2.1]]]],
      bruell: [[0, 'Spellcast_Raise', [[0, 0], [0.3, 0.35], [1.1, 1.2], [1.7, 2.1]]]],
      spiral: [[-0.55, 'Spellcast_Raise', [[-0.55, 0], [0, 0.32], [2.4, 1.5], [2.9, 2.1]]]],
      homing: [[-0.55, 'Spellcast_Shoot', [[-0.55, 0], [0, 0.12], [0.32, 0.22], [0.5, 0.43], [1.1, 0.93]]]],
      blink: [[-0.55, 'Spellcast_Raise', [[-0.55, 0], [0, 0.32], [0.9, 0.9], [1.5, 1.8]]]],
      puddles: [[-0.55, 'Throw', [[-0.55, 0], [0, 0.5], [0.4, 0.73], [1.05, 1.37]]]],
      summon: [[-0.55, 'Spellcast_Raise', [[-0.55, 0], [0.1, 0.32], [1, 1.2], [1.6, 2.1]]]],
      tod: [[0, 'Death_B', [[0, 0], [0.5, 0.66], [1.1, 1.72], [2, 2.6]]]],
    },
  },
};
const BOSS_SCHRITT = { Walking_A: 1.37, Walking_C: 1.4, Running_A: 5.4, Running_B: 3.3 }; // Weg je Doppelschritt in Beinlängen des Ork (gemessen am Standbein)
const BOSS_BRUELL = 1.6; // so lange brüllt ein Boss nach dem Auftritt und wenn er wütend wird (er bleibt dabei stehen)

// Zeit im Clip zur Uhr u: Stützstellen weich verbunden (stückweise kubisch, ohne über das Ziel zu schwingen)
function bossZeit(Z, u) {
  const n = Z.length - 1;
  if (u <= Z[0][0]) return Z[0][1];
  if (u >= Z[n][0]) return Z[n][1];
  let i = 0;
  while (u >= Z[i + 1][0]) i++;
  const s = (k) => (Z[k + 1][1] - Z[k][1]) / (Z[k + 1][0] - Z[k][0]), h = Z[i + 1][0] - Z[i][0], x = (u - Z[i][0]) / h, d = s(i);
  const steig = (k) => { if (k === 0) return d; if (k === n) return 0; const a = s(k - 1), b = s(k); return a * b <= 0 ? 0 : (2 * a * b) / (a + b); };
  const a = steig(i) * h, b = steig(i + 1) * h, x2 = x * x, x3 = x2 * x;
  return Z[i][1] * (2 * x3 - 3 * x2 + 1) + a * (x3 - 2 * x2 + x) + Z[i + 1][1] * (3 * x2 - 2 * x3) + b * (x3 - x2);
}
// Alle Clips eines Stils
function bossClipNamen(stil) {
  const S = BOSS_STIL[stil], L = new Set([S.steh, S.geh, S.lauf, S.schweb].filter(Boolean));
  for (const k in S.akt) for (const a of S.akt[k]) L.add(a[1]);
  return [...L];
}
// Die Bewegungen eines Bosses: aus dem Paket, auf seinen Körper umgerechnet; Gehen (und Stehen) mit seiner eigenen Haltung
const BOSS_BEWEGT = {};
function bossBewegungen(d, bau) {
  const S = BOSS_STIL[d.stil], key = bau + ':' + d.stil;
  if (!BOSS_BEWEGT[key]) {
    const C = Object.assign({ key }, Formen.bewegungen('anim_boss', bau, bossClipNamen(d.stil), bossWas(d.stil)));
    for (const n of S.ruhig ? [S.geh, S.steh] : [S.geh]) C[n] = Laufstil.gegner(S.gang, C[n], bau);
    BOSS_BEWEGT[key] = C;
  }
  return BOSS_BEWEGT[key];
}
const bossWas = (stil) => BOSS_STIL[stil].was.stil ? BOSS_STIL[stil].was : Object.assign(BOSS_STIL[stil].was, { stil });

// ---------- Laden ----------
const bossPaket = (karte) => 'formen_' + karte + '_bosse';
// Ist das Modell da? (Sonst springt die einfache Fassung aus models.js ein)
function bossBereit(d) { return Formen.da(d.figur) && (d.stil === 'schleim' || !!Assets.clips.anim_boss); }
// Die Bosse einer Karte in kleinen Schritten holen, auspacken und ihre Bewegungen umrechnen (Auftrag für Strom)
function * bossStrom(karte) {
  yield Assets.load([bossPaket(karte), 'anim_boss']);
  if (!Assets.has(bossPaket(karte)) || !Assets.has('anim_boss')) throw new Error(bossPaket(karte) + ' fehlt');
  if (Formen.zusatz) yield Assets.load(formenPakete(karte, 2));
  for (const rolle in BOSSES) {
    const d = bossDef(rolle, karte);
    if (!Formen.da(d.figur) || (Formen.zusatz && !BOSS_TIEF[karte][rolle])) continue;
    yield * Formen.geoNach(d.figur);
    if (d.stil === 'schleim') continue;
    yield * Formen.bewegungenNach('anim_boss', Formen.bau(d.figur), bossClipNamen(d.stil), bossWas(d.stil));
    bossBewegungen(d, Formen.bau(d.figur));
    yield;
  }
}
const BossLager = {
  karte: '', tief: false,
  // Aus startRun und Ebene.betreten: die Bosse dieser Karte und Ebene kommen, die alten gehen
  hole(karte) {
    const tief = !!Formen.zusatz;
    if (this.karte && (this.karte !== karte || this.tief !== tief)) this.weg(this.karte, this.karte === karte);
    this.karte = karte; this.tief = tief;
    return Strom.an('bosse:' + karte, () => bossStrom(karte));
  },
  // Eine gesicherte Runde geht weiter: Lebt darin ein Boss oder kommt gleich einer, erst laden (höchstens 6 s warten)
  vor(s) {
    const zwei = s.g.ebene === 2, t = s.g.time - (s.g.t0 || 0), mb = (zwei ? CONFIG.EBENE2.bosse : CONFIG.MINI_BOSSES).find((m) => m.t > t), bald = !s.g.ruhe && ((s.bosses || []).length || (mb && mb.t - t < 40) || (zwei ? CONFIG.EBENE2.dauer : CONFIG.ROUND_SECONDS) - t < 40);
    if (!bald) return Promise.resolve();
    return Promise.race([Assets.load([bossPaket(s.map), 'anim_boss']), new Promise((ok) => setTimeout(ok, 6000))]);
  },
  // bleibt: Das Paket wird gleich wieder gebraucht (gleiche Karte, andere Ebene)
  weg(karte, bleibt) {
    Strom.weg('bosse:' + karte);
    for (const r in BOSSES) Formen.weg(bossDef(r, karte).figur);
    if (!bleibt) delete Formen.pakete[bossPaket(karte)]; // liegt weiter in der App und lädt beim nächsten Mal wieder
    this.karte = '';
  },
};

// ---------- Nachschwingen ----------
// Lose Teile finden ihre Kette selbst: Gelenke entlang der Mitte des Teils, vom befestigten Ende zum freien, an dem Knochen,
// der das befestigte Ende trägt. Umhang, Bart und Haar hängen; eine Fahne, die breiter ist als hoch, steht von ihrer Stange
// ab. n Glieder; die Werte gelten für einen Menschen und werden für die Größe des Bosses umgerechnet: Was dreimal so lang
// ist, pendelt langsamer.
const BOSS_FEDER = [
  [/^Umhang/, { n: 3, k: 58, luft: 1.6, reib: 3.4, fall: 7, flattern: 1.1, enge: 0.05, max: [0.95, 0.6, 0.6] }],
  [/^Banner/, { n: 2, k: 60, luft: 2, reib: 3, fall: 6, flattern: 1.6, max: [0.8, 0.7] }],
  [/^Bart/, { n: 2, vorn: true, k: 110, luft: 0.9, reib: 5, fall: 8, enge: 0.1, max: [0.5, 0.5] }],
  [/^Haar/, { n: 3, k: 60, luft: 1.6, reib: 3.4, fall: 6, flattern: 0.9, enge: 0.04, max: [0.9, 0.6, 0.6] }],
];
const BOSS_WIMPEL = { n: 2, k: 95, luft: 1.8, reib: 4, fall: 3, flattern: 2.2, max: [0.5, 0.6] };
function bossFedern(K, geo, f, gross) {
  const L = [], P = geo.attributes.position.array, J = geo.attributes.skinIndex.array, G = geo.attributes.skinWeight.array;
  const lose = K.t.filter(([name]) => name && BOSS_FEDER.some(([r]) => r.test(name)));
  for (const [name, v0, vn] of lose) {
    let F = BOSS_FEDER.find(([r]) => r.test(name))[1], D = [0, -1, 0];
    const m = [0, 0], q = [0, 0, 0], v1 = v0 + vn, y = [1e9, -1e9];
    for (let i = v0; i < v1; i++) { m[0] += P[i * 3] / vn; m[1] += P[i * 3 + 2] / vn; y[0] = Math.min(y[0], P[i * 3 + 1]); y[1] = Math.max(y[1], P[i * 3 + 1]); }
    for (let i = v0; i < v1; i++) { const x = P[i * 3] - m[0], z = P[i * 3 + 2] - m[1]; q[0] += x * x; q[1] += x * z; q[2] += z * z; }
    const w = 0.5 * Math.atan2(2 * q[1], q[0] - q[2]), quer = [Math.cos(w), 0, Math.sin(w)], lang = (E) => { let a = 1e9, b = -1e9; for (let i = v0; i < v1; i++) { const u = P[i * 3] * E[0] + P[i * 3 + 1] * E[1] + P[i * 3 + 2] * E[2]; if (u < a) a = u; if (u > b) b = u; } return [a, b]; };
    let [s0, s1] = lang(quer);
    if (/^Banner/.test(name) && s1 - s0 > y[1] - y[0]) { // Wimpel: Das Ende, das dem Rest der Figur näher ist, sitzt an der Stange
      const nah = [1e9, 1e9];
      for (const [k, ende] of [[0, s0], [1, s1]]) for (let i = v0; i < v1; i++) {
        if (Math.abs(P[i * 3] * quer[0] + P[i * 3 + 2] * quer[2] - ende) > (s1 - s0) * 0.12) continue;
        for (let j = 0; j < P.length / 3; j++) if (!lose.some(([, a, n]) => j >= a && j < a + n)) nah[k] = Math.min(nah[k], (P[j * 3] - P[i * 3]) ** 2 + (P[j * 3 + 1] - P[i * 3 + 1]) ** 2 + (P[j * 3 + 2] - P[i * 3 + 2]) ** 2);
      }
      F = BOSS_WIMPEL; D = nah[0] <= nah[1] ? quer : quer.map((x) => -x);
    }
    [s0, s1] = lang(D);
    const { n, vorn, ...was } = F, h = s1 - s0, u = (i) => P[i * 3] * D[0] + P[i * 3 + 1] * D[1] + P[i * 3 + 2] * D[2], S = (k) => s0 + h * (0.05 + (0.95 * k) / n), g = (0.95 * h) / n, last = {};
    for (let i = v0; i < v1; i++) if (u(i) < s0 + h * 0.12) for (let k = 0; k < 4; k++) if (G[i * 4 + k]) last[J[i * 4 + k]] = (last[J[i * 4 + k]] || 0) + G[i * 4 + k];
    const an = f.liste[Object.keys(last).sort((a, b) => last[b] - last[a])[0]];
    const p = Array.from({ length: n + 1 }, (_, k) => {
      const c = [0, 0, 0]; let z = 0;
      for (let b = g * 0.35; !z && b < h * 2; b *= 1.6) for (let i = v0; i < v1; i++) if (Math.abs(u(i) - S(k)) < b) { for (let e = 0; e < 3; e++) c[e] += P[i * 3 + e]; z++; }
      const r = S(k) - (c[0] * D[0] + c[1] * D[1] + c[2] * D[2]) / z; // genau auf die Höhe des Gelenks
      return c.map((x, e) => x / z + D[e] * r);
    });
    L.push({ teile: new RegExp('^' + name + '$'), an: an.name, p, vorn, misch: true, achse: D, ab: Array.from({ length: n }, (_, k) => [S(k) - g * (k ? 0.35 : 0.05), S(k) + g * 0.3]), was: Object.assign(was, { k: was.k / gross, reib: was.reib / Math.sqrt(gross) }) });
  }
  return L;
}

// ---------- Leuchtpunkte ----------
// Mitte jedes Auges: zusammenhängende Dreiecke der Augenpunkte. Rückgabe: [Knochen, Lage im Raum des Knochens, Größe]
function bossAugen(K, geo, f) {
  const P = geo.attributes.position.array, N = geo.attributes.normal.array, J = geo.attributes.skinIndex.array, G = geo.attributes.skinWeight.array, I = geo.index.array, von = new Map(), aus = [];
  const wer = (i) => { while (von.get(i) !== i) i = von.get(i); return i; };
  for (const [v0, n] of K.e) for (let i = v0; i < v0 + n; i++) von.set(i, i);
  for (let i = 0; i < I.length; i += 3) if (von.has(I[i]) && von.has(I[i + 1]) && von.has(I[i + 2])) { const a = wer(I[i]); von.set(wer(I[i + 1]), a); von.set(wer(I[i + 2]), a); }
  const gruppe = {};
  for (const i of von.keys()) (gruppe[wer(i)] || (gruppe[wer(i)] = [])).push(i);
  // Scharfe Kanten teilen Ecken: Was dicht beieinander liegt, ist ein Auge
  const L = Object.values(gruppe).map((g) => { const m = [0, 0, 0, 0, 0, 0]; for (const i of g) for (let k = 0; k < 3; k++) { m[k] += P[i * 3 + k] / g.length; m[k + 3] += N[i * 3 + k] / g.length; } let r = 0; for (const i of g) r = Math.max(r, Math.hypot(P[i * 3] - m[0], P[i * 3 + 1] - m[1], P[i * 3 + 2] - m[2])); return { m, r, n: g.length, i: g[0] }; }).sort((a, b) => b.r - a.r);
  for (const q of L) {
    if (q.n < 6 || aus.some((o) => Math.hypot(o.m[0] - q.m[0], o.m[1] - q.m[1], o.m[2] - q.m[2]) < o.r)) continue;
    aus.push(q);
  }
  return aus.map((q) => {
    let k = 0; for (let j = 1; j < 4; j++) if (G[q.i * 4 + j] > G[q.i * 4 + k]) k = j;
    const b = f.liste[J[q.i * 4 + k]], l = Math.hypot(q.m[3], q.m[4], q.m[5]) || 1;
    return [b, b.worldToLocal(new THREE.Vector3(q.m[0] + (q.m[3] / l) * 0.05, q.m[1] + (q.m[4] / l) * 0.05, q.m[2] + (q.m[5] / l) * 0.05)), q.r];
  });
}

// ---------- Modell ----------
// Umriss wie beim Helden, dazu Durchblick (gfx.js), Zerfall (aufloesen.js) und eine Glut, mit der er Angriffe ankündigt. Je
// Boss ein Material, alle teilen ein Programm
function bossUmriss(auf, breite, glimm) {
  const m = heroOutlineMaterial().clone();
  m.uniforms.width.value = breite; m.uniforms.uFocus = GFX.focusUniform; m.uniforms.uAuf = auf.uAuf; m.uniforms.uGlimm = glimm;
  m.vertexShader = 'varying vec3 vWPos;\n' + m.vertexShader.replace('vec4 mvPosition =', 'vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vec4 mvPosition =');
  m.fragmentShader = 'uniform vec3 uFocus; uniform vec3 uGlimm; uniform vec4 uAuf; varying vec3 vWPos;\n' + AUF_GLSL + m.fragmentShader.replace('vec3(0.008, 0.006, 0.014), 1.0);', 'vec3(0.008, 0.006, 0.014) + uGlimm, 1.0);').replace('void main(){', 'void main(){' + SEE_FRAG + AUF_WELT + '\n if (aufG < 0.35) discard;');
  return m;
}
// root (Ort, Blickrichtung) → rig (Kippen, Stauchen, Fallen) → fig (Skelett und Netz, skaliert)
function bossKoerper(d) {
  const K = Formen.kopf(d.figur), geo = Formen.geo(d.figur), A = geo.attributes, bau = K.k || '', schleim = d.stil === 'schleim';
  const f = Object.assign(Formen.skelett(bau, K.s), { bau });
  if (!schleim && !geo.userData.federn) geo.userData.federn = bossFedern(K, geo, f, d.gross);
  f.liste.push(...Schwung.knochen(schleim ? [] : geo.userData.federn, f)); // die Figur steht noch in der Ruhepose
  if (!geo.userData.boss) { // einmal je Geometrie: Punkte an die Federn hängen, Umriss ohne Augen
    Schwung.verteilen(f, K.t, A);
    const I = geo.index.array, um = [], auge = (v) => K.e.some(([a, m]) => v >= a && v < a + m), u = new THREE.BufferGeometry();
    for (let i = 0; i < I.length; i += 3) if (!auge(I[i])) um.push(I[i], I[i + 1], I[i + 2]);
    for (const k in A) u.setAttribute(k, A[k]);
    u.setIndex(new THREE.BufferAttribute(new Uint16Array(um), 1)); u.boundingSphere = geo.boundingSphere;
    geo.userData.boss = u; geo.addEventListener('dispose', () => u.dispose());
  }
  const root = new THREE.Group(), rig = new THREE.Group(), fig = f.root, skel = new THREE.Skeleton(f.liste), hand = f.bones.handslotr;
  // Leuchtpunkte messen, solange die Figur unskaliert in der Ruhepose steht
  const augen = bossAugen(K, geo, f), spitze = K.spitze && hand ? [hand, hand.worldToLocal(new THREE.Vector3(...K.spitze)), 0.2] : null;
  const glut = new THREE.Color(K.glut === undefined ? d.zauber : K.glut), material = heldMaterial(K.glut === undefined ? d.zauber : K.glut, DAEMON), hell = Math.max(glut.r, glut.g, glut.b, 0.01);
  const auf = root.userData.auf = { uAuf: { value: new THREE.Vector4() }, uAufFarbe: { value: new THREE.Vector3(glut.r, glut.g, glut.b).multiplyScalar(2.8 / hell) } };
  const glimm = { value: new THREE.Vector3() }, huelle = new THREE.Sphere(new THREE.Vector3(0, 1.3, 0), 3.2), netz = (g, m) => {
    const q = new THREE.SkinnedMesh(g, m);
    q.castShadow = q.receiveShadow = false; q.boundingSphere = huelle; // großzügig um alle Posen: Außer Sicht wird nichts gezeichnet
    fig.add(q); q.bind(skel, new THREE.Matrix4());
    return q;
  };
  const mesh = netz(geo, material);
  mesh.name = d.figur; mesh.castShadow = GFX.shadows;
  if (GFX.outline) { const o = netz(geo.userData.boss, bossUmriss(auf, 0.017 * d.gross, glimm)); o.userData.outline = true; }
  fig.scale.setScalar(d.gross); rig.rotation.order = 'YXZ';
  root.add(rig); rig.add(fig);
  const k = { d, fig, mesh, skel, schwung: f.schwung, scale: d.gross, anim: schleim ? new SchleimAnim(f, d) : new BossAnim(f, d), augen, spitze, glimm, glut: glut.multiplyScalar(1 / hell), lid: material.userData.lid };
  root.userData = { auf, koerper: k, parts: { rig, schwung: [] }, mats: [material] };
  return seeThrough(root);
}
// Freigeben, was dem Boss allein gehört
function bossKoerperWeg(root) {
  const k = root && root.userData.koerper;
  if (!k) return;
  k.skel.dispose();
  if (k.anim.mixer) { k.anim.mixer.stopAllAction(); k.anim.mixer.uncacheRoot(k.fig); }
  k.fig.traverse((o) => { if (o.isMesh) o.material.dispose(); });
}
// Fürs Übersetzen der Shader (Warmup): Material und Umriss der Bosse an einem kleinen Netz mit denselben Eigenschaften
function bossProbe() {
  const wer = 'hero_' + CHARACTERS[0].id, g = Formen.da(wer) && Formen.geo(wer);
  if (!g) return null;
  const root = new THREE.Group(), f = Formen.skelett(Formen.bau(wer)), skel = new THREE.Skeleton(f.liste);
  root.userData.auf = Aufloesen.regler('elite'); root.add(f.root);
  for (const m of [heldMaterial(0xffffff), GFX.outline ? bossUmriss(root.userData.auf, 0.05, { value: new THREE.Vector3() }) : null]) {
    if (!m) continue;
    const q = new THREE.SkinnedMesh(g, m); q.castShadow = GFX.shadows && !m.isShaderMaterial; q.userData.outline = !!m.isShaderMaterial; q.frustumCulled = false;
    f.root.add(q); q.bind(skel, new THREE.Matrix4());
  }
  return seeThrough(root);
}

// ---------- Bewegung mit Skelett ----------
const _bq = new THREE.Quaternion(), _bx = new THREE.Vector3(1, 0, 0), _by = new THREE.Vector3(0, 1, 0);
class BossAnim {
  constructor(f, d) {
    const S = this.S = BOSS_STIL[d.stil], namen = bossClipNamen(d.stil), { key, ...clips } = bossBewegungen(d, f.bau);
    this.d = d; this.bones = f.bones; this.mixer = new THREE.AnimationMixer(f.root);
    this.C = kayClips('anim_boss:' + key, clips, f.bones);
    this.A = {}; this.L = [];
    const gel = new Map();
    for (const n of namen) {
      const cl = this.C[n];
      if (!cl) throw new Error('Bewegung fehlt: ' + n);
      const act = (c) => { const a = this.mixer.clipAction(c); a.play(); a.weight = 0; this.L.push(a); for (const t of c.tracks) { const p = t.name.lastIndexOf('.'), o = f.bones[t.name.slice(0, p)]; if (!o) continue; const e = gel.get(o) || { o, lage: false }; if (t.name.endsWith('.position')) e.lage = true; gel.set(o, e); } return a; };
      this.A[n] = { cl, lo: act(cl.lo), up: act(cl.up) };
    }
    for (const n of ['spine', 'chest', 'head']) if (!gel.has(f.bones[n])) gel.set(f.bones[n], { o: f.bones[n], lage: false });
    this.blende = new KnochenBlende([...gel.values()]);
    const lang = (Formen.bein(f.bau) / Formen.bein('ork')) * d.gross;
    this.gehW = BOSS_SCHRITT[S.geh] * lang; this.laufW = BOSS_SCHRITT[S.lauf] * lang * 0.8; // im Ansturm etwas schneller, als es die Beine hergeben: wirkt wütender
    this.lauf = 0; this.key = ''; this.uhr = 0; this.t0 = 0; this.blick = 0; this.nick = 0;
  }
  // Weg je Doppelschritt (m)
  weite() { return lerp(this.gehW, this.laufW, this.lauf); }
  // Welcher Ablauf läuft gerade, und wo steht seine Uhr? Rückgabe: Name oder ''
  ablauf(b, t, da, next) {
    let n = '', u = 0;
    if (b.dying) { n = 'tod'; u = b.deathT + da; }
    else if (b.introT < b.introZ) { n = 'auftritt'; u = b.introT + da - b.introZ; }
    else if (b.bruell > 0) { n = 'bruell'; u = BOSS_BRUELL - b.bruell + da; }
    else if (b.state !== 'walk') { n = b.state; u = b.stateT + da; }
    else if (next) { n = next; u = da - b.atkCd; }
    if (n && !this.S.akt[n]) n = this.S.akt.summon && n !== 'charge' ? 'summon' : ''; // ein Angriff, den dieser Stil nicht kennt
    if (n) this.t0 = t - u;
    else if (this.name) { const L = this.S.akt[this.name]; u = t - this.t0; if (u < L[L.length - 1][2][L[L.length - 1][2].length - 1][0]) n = this.name; } // ausschwingen
    this.name = n; this.u = u;
    return n;
  }
  // da: noch nicht gerechneter Rest des Schritts · next: Angriff, zu dem er gerade ausholt · o: weitere Werte dieses Bilds
  jeBild(b, t, da, a, dt, next, o) {
    const S = this.S, A = this.A, B = this.bones;
    for (const x of this.L) x.weight = 0;
    const n = this.ablauf(b, t, da, next), sturm = b.state === 'charge' && b.stateT >= 0.85 && !b.dying;
    if (dt > 0) this.lauf += ((sturm ? 1 : 0) - this.lauf) * (1 - Math.exp(-dt * 10));
    // Beine: Stehen, Gehen, Rennen nach dem Weg, den er wirklich zurücklegt
    const schweb = this.d.hover && S.schweb, m = b.dying || schweb ? 0 : clamp(b.mv * 1.5, 0, 1), x = (b.gait + b.gaitD * a) / TAU, rund = (z) => z - Math.floor(z);
    const base = [[S.steh, 1 - m, t * 0.8 / A[S.steh].cl.dur], [S.geh, m * (1 - this.lauf), x + 0.5], [S.lauf, m * this.lauf, x + 0.65]];
    let g = 0, dreh = 0;
    if (n) {
      const L = S.akt[n];
      let i = L.length - 1;
      while (i > 0 && L[i][0] > this.u) i--;
      const [, clip, Z, W] = L[i], M = A[clip], key = n + i;
      let z = bossZeit(Z, this.u);
      if (W && W.rund) z = rund(z / M.cl.dur) * M.cl.dur;
      if (key !== this.key || this.u < this.uhr - 0.2) { this.blende.weich((W && W.weich) || (n === 'tod' ? 0.05 : i ? 0.05 : 0.08)); this.key = key; }
      this.uhr = this.u;
      g = schweb ? (b.dying ? 1 : 0) : 1 - m; // beim Gehen gehört nur der Oberkörper dem Angriff
      M.up.weight = 1; M.lo.weight = g; M.up.time = M.lo.time = clamp(z, 0, M.cl.dur - 1e-4);
      dreh = kayYawAt(M.cl, z) * (1 - g);
    } else if (this.key) { this.key = ''; this.uhr = -9; this.blende.weich(0.12); }
    for (const [c, w, p] of base) if (w > 0.001) {
      const M = A[c];
      if (!n) M.up.weight += w;
      if (!schweb) M.lo.weight += w * (1 - g);
      if (!n || M.up.weight < 1) M.up.time = M.lo.time = rund(p) * M.cl.dur;
    }
    if (schweb && !b.dying) { const M = A[S.schweb]; M.lo.weight = 1; M.lo.time = rund(t * 0.45) * M.cl.dur; }
    const Z = this.blende;
    Z.vor(); this.mixer.update(0); Z.merken();
    // Blick zum Helden: Der Kopf folgt ihm, und wer unter ihm steht, wird von oben angestarrt
    if (dt > 0) { const k = 1 - Math.exp(-dt * 5); this.blick += ((b.dying ? 0 : o.blick) - this.blick) * k; this.nick += ((b.dying ? 0 : o.nick) - this.nick) * k; }
    const q = b.quer || 0, zuck = o.zuck;
    B.spine.quaternion.multiply(_bq.setFromAxisAngle(_by, (dreh - q) * 0.45));
    B.chest.quaternion.multiply(_bq.setFromAxisAngle(_by, (dreh - q) * 0.55)).multiply(_bq.setFromAxisAngle(_bx, this.nick * 0.25 - zuck));
    B.head.quaternion.multiply(_bq.setFromAxisAngle(_by, this.blick)).multiply(_bq.setFromAxisAngle(_bx, this.nick * 0.5 - zuck * 1.4));
    Z.nach(dt);
  }
}

// ---------- Bewegung der Schleim-Bosse ----------
// Keine Animation, sondern Gallert: Eine Feder macht aus jeder Stauchung ein Wabbeln, Leib und Arme hängen an Ketten
// (schwung.js) und schwingen nach. Knochen: basis → leib → mitte → krone, kiefer am Leib, zwei Arme an der Mitte.
const SCHLEIM_HUPF = 3.1; // Weg je Hüpfer (m)
const _sg = new THREE.Vector3(), _sgM = new THREE.Matrix4(), _sgQ = new THREE.Quaternion();
class SchleimAnim {
  constructor(f, d) {
    const B = this.bones = f.bones, V = () => new THREE.Vector3(), g = d.gross;
    this.d = d;
    this.H = new Float32Array(9); this.blende = new ZahlenBlende(9, 7);
    this.s = 1; this.sv = 0; this.landAt = -9; this.key = ''; this.blick = 0; this.nick = 0; this.akt = '';
    const kette = (an, namen, ende, was) => {
      const K = Schwung.kette(Object.assign({}, was, { k: was.k / g, reib: was.reib / Math.sqrt(g) }), Array.from({ length: namen.length + 1 }, V));
      return { K, an: B[an], L: namen.map((n) => B[n]), ende: new THREE.Vector3(...ende), O: namen.map(() => new THREE.Quaternion()) };
    };
    const arm = { k: 330, luft: 0.8, reib: 13, fall: 2, max: [0.32, 0.36, 0.36] };
    this.ketten = [kette('basis', ['leib', 'mitte', 'krone'], [0, 0.55, 0], { k: 230, luft: 0.7, reib: 5, fall: 0, max: [0.22, 0.22, 0.3] }),
      kette('mitte', ['arml', 'unterarml', 'handl'], [0.2, -0.25, 0.25], arm), kette('mitte', ['armr', 'unterarmr', 'handr'], [-0.2, -0.25, 0.25], arm)];
  }
  weite() { return SCHLEIM_HUPF; }
  // Haltung dieses Bilds: 0 Höhe, 1 Streckung, 2 Arme heben, 3 Arme vor, 4 Unterarm heben, 5 Maul, 6 kippen, 7 drehen, 8 Versatz nach vorn
  jeBild(b, t, da, a, dt, next, o) {
    const H = this.H, st = b.stateT + da, m = b.dying ? 0 : clamp(b.mv * 1.4, 0, 1), x = (b.gait + b.gaitD * a) / TAU + 0.1, p = x - Math.floor(x); // bei p = 0,6 klatscht er auf (bossTritt)
    H.fill(0);
    let akt = 'lauf', hart = 0.07;
    // Ruhe: Er atmet und brodelt
    let y = 1 + Math.sin(t * 2.1) * 0.025, heb = -0.12 + Math.sin(t * 1.3) * 0.08, vor = 0.25 + Math.sin(t * 1.7) * 0.08, beug = 0.1, maul = 0.12 + 0.06 * Math.sin(t * 0.9), h = 0, kipp = 0, spin = 0, vers = 0;
    // Hüpfen: ducken, strecken, fliegen, aufklatschen. Vorwärts geht es vor allem in der Luft
    const flug = clamp((p - 0.2) / 0.4, 0, 1), luft = 4 * flug * (1 - flug), duck = p < 0.2 ? Math.sin((p / 0.2) * Math.PI) : 0, auf = p > 0.6 ? Math.exp(-(p - 0.6) * 9) : 0;
    h += luft * 0.85 * m; y += (luft * 0.16 - duck * 0.2 - auf * 0.24) * m; heb += (luft * 0.38 - duck * 0.3 - auf * 0.16) * m; vor += (duck * -0.25 + auf * 0.3) * m; kipp += (0.1 * flug * (1 - auf) - 0.04) * m;
    vers = (clamp((p - 0.2) / 0.4, 0, 1) - p - 0.11) * SCHLEIM_HUPF * 0.5 * m;
    const w = next ? clamp(1 - (b.atkCd - da) / BOSS_WIND, 0, 1) : 0, e = w * w * (3 - 2 * w), misch = (k, ...z) => { const v = [h, y, heb, vor, beug, maul, kipp]; [h, y, heb, vor, beug, maul, kipp] = v.map((q, i) => q + (z[i] - q) * k); };
    if (b.dying) {
      akt = 'tod';
      const d = b.deathT + da, u = clamp((d - 0.35) / 0.8, 0, 1), z = u * u * (3 - 2 * u);
      y = 1 + Math.sin(d * 26) * 0.12 * (1 - u) - 0.8 * z; heb = 0.45 * Math.sin(d * 13) * (1 - z) - 0.5 * z; vor = 0.3; maul = 0.5 * (1 - z); beug = 0.3 * (1 - z); h = 0;
    } else if (b.introT < b.introZ) { akt = 'auftritt'; hart = 0.04; misch(1, 0, 1.22, 1.15, 0.2, 0.5, 0.45, 0); }
    else if (b.bruell > 0) { akt = 'bruell'; const d = BOSS_BRUELL - b.bruell + da, k = smoothstep(0, 0.25, d) * (1 - smoothstep(1.2, 1.6, d)); misch(k, 0, 1.16 + Math.sin(t * 38) * 0.02, 0.95, 0.05, 0.75, 0.75, -0.2); }
    else if (b.state === 'slam') {
      akt = 'slam'; hart = 0.045;
      const k = Math.min(1, st), oben = smoothstep(0, 0.3, k), schlag = smoothstep(0.78, 1, k);
      misch(1, 0, 1.24 - 0.12 * Math.sin(k * Math.PI) + 0.12 * schlag, 1.25 * oben - 1.5 * schlag, 0.1 + 0.75 * schlag, 0.6 * oben - 0.7 * schlag, 0.25 + 0.35 * oben, 0.1 - 0.25 * Math.sin(k * Math.PI));
    } else if (b.state !== 'walk') {
      akt = 'zauber';
      const k = smoothstep(0, 0.3, st) * (1 - smoothstep(0.75, 1.05, st)), stoss = Math.exp(-Math.abs(st - 0.5) * 9);
      misch(k, 0, 1.12 + stoss * 0.16, 0.95, 0.1, 0.8, 0.5 + stoss * 0.3, -0.16);
    } else if (next === 'slam') misch(e, 0, 0.7, -0.45, -0.35, -0.2, 0.05, 0.12);
    else if (next) misch(e, 0, 0.86, 0.35, 0.3, 0.7, 0.3, 0.1);
    if (akt !== this.akt) { if (this.akt) this.blende.weich(hart); this.akt = akt; }
    H[0] = h; H[1] = y; H[2] = heb; H[3] = vor; H[4] = beug; H[5] = maul; H[6] = kipp; H[7] = spin; H[8] = vers;
    this.blende.nach(H, dt);
    // Gallert: Die Streckung schwingt über ihr Ziel hinaus, eine Landung staucht ihn schlagartig
    if (b.landAt !== this.landAt) { this.landAt = b.landAt; if (b.landAt > 0) this.sv -= 5.5; }
    if (dt > 0) { const n = Math.ceil(dt / 0.008), q = dt / n; for (let i = 0; i < n; i++) { this.sv += ((H[1] - this.s) * 210 - this.sv * 11) * q; this.s += this.sv * q; } }
    const s = clamp(this.s - o.zuck, 0.12, 1.5), breit = Math.min(1.75, 1 / Math.sqrt(Math.max(0.3, s)) + (s < 0.5 ? (0.5 - s) * 0.4 : 0));
    o.hoch += H[0]; o.vor = H[8]; o.kipp += H[6]; o.sy *= s; o.sx *= breit; o.sz *= breit;
    // Knochen
    const B = this.bones;
    if (dt > 0) { const k = 1 - Math.exp(-dt * 4); this.blick += ((b.dying ? 0 : o.blick) - this.blick) * k; this.nick += ((b.dying ? 0 : o.nick) - this.nick) * k; }
    B.leib.rotation.set(Math.sin(t * 1.1) * 0.03, 0, Math.sin(t * 0.83 + 1) * 0.04);
    B.mitte.rotation.set(this.nick * 0.2, this.blick * 0.35, Math.sin(t * 1.27) * 0.035);
    B.krone.rotation.set(this.nick * 0.25, this.blick * 0.5, Math.sin(t * 1.6 + 2) * 0.03);
    B.kiefer.rotation.x = H[5];
    for (const [q, z] of [['l', 1], ['r', -1]]) {
      const wack = Math.sin(t * 1.5 + (z > 0 ? 0 : 1.7)) * 0.06;
      B['arm' + q].rotation.set(0, -z * H[3], z * (H[2] + wack)); B['unterarm' + q].rotation.set(0, -z * H[3] * 0.4, z * (H[4] + wack)); B['hand' + q].rotation.set(0, 0, z * H[4] * 0.5);
    }
  }
  // Nach dem Setzen der Weltlage: Leib und Arme schwingen nach
  schwingen(dt) {
    for (const { K, an, L, ende, O } of this.ketten) {
      an.updateWorldMatrix(true, true);
      _sgM.copy(an.matrixWorld).invert();
      L.forEach((k, j) => { K.p[j].setFromMatrixPosition(k.matrixWorld).applyMatrix4(_sgM); O[j].copy(k.quaternion); if (j) O[j].premultiply(O[j - 1]); });
      K.p[L.length].copy(ende).applyMatrix4(L[L.length - 1].matrixWorld).applyMatrix4(_sgM);
      Schwung.rechnen(K, dt, an.matrixWorld);
      // Drehung jedes Glieds im Raum des Trägers → Drehung gegen das Glied davor
      L.forEach((k, j) => { k.quaternion.copy(O[j]).premultiply(K.Q[j]); if (j) k.quaternion.premultiply(_sgQ.copy(K.Q[j - 1]).multiply(O[j - 1]).invert()); });
      an.updateMatrixWorld(true);
    }
  }
}

// ---------- Leuchten ----------
// Ein Angriff kündigt sich am Umriss an: Er glüht auf, rot bei roher Kraft, in der Farbe seiner Magie beim Zaubern. Der Körper
// selbst färbt sich nur wenig (ohne Umriss, auf Niedrig, mehr). Treffer hellen ihn kurz auf.
const BOSS_KRAFT = new THREE.Color().setRGB(1, 0.13, 0.03), _bg = new THREE.Color();
function bossGlut(b, m, wu, next, blink, t) {
  const k = m.userData.koerper, mt = m.userData.mats[0], sturm = b.state === 'charge' && b.stateT < 0.85 && !b.dying, q = b.dying ? 0 : sturm ? 0.8 + 0.2 * Math.sin(t * 24) : wu * (0.75 + 0.25 * Math.sin(t * 18));
  _bg.copy(sturm || !BOSS_MAGIC[next] ? BOSS_KRAFT : k.glut);
  mt.emissive.copy(_bg).multiplyScalar(q * (GFX.outline ? 0.07 : 0.22));
  if (blink) mt.emissive.setRGB(0.06, 0.05, 0.04);
  k.glimm.value.set(_bg.r, _bg.g, _bg.b).multiplyScalar(q * 0.95);
  if (b.flash > 0) { const h = CROWD_BLITZ.value, s = 0.045 * Enemies.blitz; mt.emissive.r += h.r * s; mt.emissive.g += h.g * s; mt.emissive.b += h.b * s; }
}

// ---------- Bild ----------
const _bo = { hoch: 0, vor: 0, kipp: 0, roll: 0, spin: 0, sx: 1, sy: 1, sz: 1, blick: 0, nick: 0, zuck: 0 }, _bp = new THREE.Vector3();
// Ein Boss mit Körper in diesem Bild (Ort und Blickrichtung hat renderBosses schon gesetzt). wu: wie weit er ausgeholt hat
function bossBild(b, a, dt, t, da, next, wu) {
  const m = b.mesh, k = m.userData.koerper, d = b.def, rig = m.userData.parts.rig, o = _bo, st = b.stateT + da, p = G.player, slime = d.stil === 'schleim';
  o.hoch = o.vor = o.kipp = o.spin = 0; o.sx = o.sy = o.sz = 1;
  // in Kurven und in die Bewegung hineinlegen
  o.roll = clamp(-b.vrotV * 0.045, -0.14, 0.14);
  if (d.hover && !b.dying) { o.kipp += clamp(b.lauf[1] * 0.045, -0.16, 0.2); o.roll -= clamp(b.lauf[0] * 0.045, -0.2, 0.2); }
  if (k.anim.lauf) o.kipp += 0.14 * k.anim.lauf;
  // Treffer: kurz zurückzucken
  o.zuck = Math.exp(-Math.max(0, t - b.hitAt) * 16) * 0.05;
  const dx = p.x - m.position.x, dz = p.z - m.position.z, weit = Math.hypot(dx, dz) || 1;
  o.blick = clamp(angleDiff(m.rotation.y, Math.atan2(dx, dz)), -0.7, 0.7) * (weit > 2 ? 1 : weit / 2);
  o.nick = clamp(Math.atan2(d.h * 0.85 - 1.3 + b.lift, weit), 0, 0.85);
  let mal = 1;
  if (b.state === 'blink' && !b.dying) { // wirbelt davon und woanders wieder herein
    mal = Math.max(0.02, st < 0.45 ? 1 - (st / 0.45) ** 2 : Math.min(1, (st - 0.45) / 0.4));
    o.spin = st < 0.45 ? st * st * 31 : (0.9 - Math.min(0.9, st)) ** 2 * 31;
  }
  if (b.state === 'spiral' && d.hover && !b.dying) o.spin = smoothstep(0.2, 2.4, st) * 2 * TAU * b.circle;
  // Auftritt
  const art = b.intro, IT = b.introZ;
  if (b.introT < IT && !b.dying) {
    const q = clamp((b.introT + da) / IT, 0, 1);
    if (art === 'drop') o.hoch += 15 * (1 - q * q);
    else if (art === 'rise') { o.hoch -= d.h * 1.1 * (1 - q) * (1 - q); o.roll += Math.sin(t * 40) * 0.03 * (1 - q); }
    else { const u = q - 1; mal *= Math.max(0.02, 1 + 2.7 * u * u * u + 1.7 * u * u); o.spin += (1 - q) * (1 - q) * 9; }
  }
  k.anim.jeBild(b, t, da, a, dt, next, o);
  // Landung: federt in den Knien, der Körper staucht nur wenig
  const ld = t - b.landAt;
  if (!slime && ld >= 0 && ld < 0.8) { const lk = Math.exp(-ld * 7) * Math.cos(ld * 15) * Math.min(1, ld * 30); o.sy -= lk * 0.07; o.sx += lk * 0.035; o.sz += lk * 0.035; }
  if (b.dying) {
    const v = bossZerfall(b), A = m.userData.auf;
    A.uAuf.value.set(v, b.y, 1 / Math.max(1, d.h * (slime ? 0.35 : 0.45)), 0);
    if (v > 0.6 && !b.schattenlos) { b.schattenlos = true; k.mesh.castShadow = false; }
  }
  rig.position.set(0, o.hoch, o.vor);
  if (t < b.haltT + b.haltD) { // Hit Stop: Der Treffer lässt auch ihn erzittern
    const z = Wucht.zittern(b.circle) * 0.035 * d.gross;
    rig.position.x += z; rig.position.z -= z * 0.6;
  }
  rig.rotation.set(o.kipp, o.spin, o.roll);
  rig.scale.set(o.sx * mal, o.sy * mal, o.sz * mal);
  k.fig.rotation.y = b.quer; // Beine in Laufrichtung, der Oberkörper bleibt dem Helden zugewandt
  // Glühende Augen blinzeln nicht; im Tod verlöschen sie
  k.lid.value = b.dying ? smoothstep(0.5, 1.1, b.deathT + da) : 0;
  if (slime) { m.updateMatrixWorld(true); k.anim.schwingen(dt); } else Schwung.held(k, m, dt, b.dying);
  // Glut in den Augen und an der Waffe
  if (b.dying && b.deathT > 0.9) return;
  const g = k.glut, gl = 1 + wu * 0.8 + (b.enraged ? 0.35 : 0) + (b.bruell > 0 ? 0.6 : 0), W0 = d.gross * mal;
  for (const [kn, ort, r] of k.augen) { _bp.copy(ort).applyMatrix4(kn.matrixWorld); FX.glow.add(_bp.x, _bp.y, _bp.z, (r * 4.2 + 0.1) * W0 * gl, g.r, g.g, g.b, 0.55); }
  if (k.spitze) {
    const [kn, ort] = k.spitze, z = b.state !== 'walk' && !b.dying ? 1 : wu;
    _bp.copy(ort).applyMatrix4(kn.matrixWorld);
    FX.glow.add(_bp.x, _bp.y, _bp.z, (0.75 + z * 0.75) * W0 * (1 + 0.12 * Math.sin(t * 9)), g.r, g.g, g.b, 0.7);
    if (dt > 0) ohneSpielzufall(() => { if (Math.random() < 0.25 + z * 0.4) spawnSpark(_bp.x + fxRand(-0.4, 0.4), _bp.y + fxRand(-0.3, 0.3), _bp.z + fxRand(-0.4, 0.4), 0, fxRand(0.5, 1.6), 0, 0.6, 0.35 + z * 0.2, d.zauber, 0); });
  }
}
