'use strict';
/* Der Schreiber gegen den Tilger – ein 30-Sekunden-Kampf im Anime-Stil.
   Alles wird mit Canvas 2D gezeichnet. drawFrame(t) zeichnet den Zeitpunkt t (Sekunden)
   und hat keinen Zustand: Jeder Frame lässt sich unabhängig und parallel rendern.
   Logische Bildgröße 1280×720, gerendert wird mit Faktor SC (1,5 → 1920×1080). */

const W = 1280, H = 720, GY = 560, DUR = 30, TAU = Math.PI * 2;
const TY = GY - 146;                 // Höhe des Tilgers, wenn er auf dem Boden steht
const INK = '#120c18';
const LET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
let ctx, SC = 1.5, grain;

// ---------------------------------------------------------------- Zufall, Rauschen, Easing
function hash(n) {
  n = (n | 0) ^ 0x2c1b3c6d;
  n = Math.imul(n ^ (n >>> 15), 0x297a2d39);
  n = Math.imul(n ^ (n >>> 12), 0x5bd1e995);
  n ^= n >>> 15;
  return (n >>> 0) / 4294967296;
}
const R = (a, b = 0) => hash(Math.imul(a | 0, 1000003) + Math.imul(b | 0, 7919) + 12345);
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, k) => a + (b - a) * k;
const seg = (t, a, b) => clamp((t - a) / (b - a));
const eOut = k => 1 - Math.pow(1 - k, 3);
const eIn = k => k * k * k;
const eIO = k => (k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2);
const eBack = k => { const c = 1.70158; return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2); };
function noise(x, seed = 0) { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return lerp(R(i, seed), R(i + 1, seed), u); }
const F12 = t => Math.floor(t * 12);   // "auf Zweien" animiert wie im Anime
const F24 = t => Math.floor(t * 24);

function hexA(c) { return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)]; }
function rgba(c, a) { const v = hexA(c); return `rgba(${v[0]},${v[1]},${v[2]},${a})`; }
function mixA(a, b, k) { return a.map((v, i) => lerp(v, b[i], k)); }
function css(a, al = 1) { return `rgba(${a.map(v => Math.round(v)).join(',')},${al})`; }

// ---------------------------------------------------------------- Zeichenhilfen
function path(pts, closed = true) {
  ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (closed) ctx.closePath();
}
function spath(pts) {               // weich: quadratische Kurven durch die Mittelpunkte
  const n = pts.length; ctx.beginPath();
  let p = pts[n - 1], q = pts[0];
  ctx.moveTo((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  for (let i = 0; i < n; i++) { p = pts[i]; q = pts[(i + 1) % n]; ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); }
  ctx.closePath();
}
function paint(fill, stroke, lw) {
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.lineWidth = lw || 3; ctx.strokeStyle = stroke; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
}
function circle(x, y, r) { ctx.beginPath(); ctx.arc(x, y, Math.max(0.01, r), 0, TAU); }
function line(x0, y0, x1, y1) { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); }
function glowDot(x, y, r, col, a = 1) {
  if (r <= 0) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(0.35, rgba(col, a * 0.45)); g.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = g; circle(x, y, r); ctx.fill();
}
function lighter(fn) { ctx.save(); ctx.globalCompositeOperation = 'lighter'; fn(); ctx.restore(); }
function ik(x0, y0, x2, y2, l1, l2, bend) {     // Zwei-Gelenk-IK, liefert Knie/Ellbogen und Endpunkt
  const dx = x2 - x0, dy = y2 - y0, d = Math.min(Math.hypot(dx, dy), l1 + l2 - 0.01);
  const a = Math.atan2(dy, dx), b = Math.acos(clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1));
  const k = [x0 + Math.cos(a + bend * b) * l1, y0 + Math.sin(a + bend * b) * l1];
  const ea = Math.atan2(y2 - k[1], x2 - k[0]);
  return [k, [k[0] + Math.cos(ea) * l2, k[1] + Math.sin(ea) * l2]];
}

// ---------------------------------------------------------------- Kamera
function applyCam(c) {
  ctx.translate(W / 2 + (c.sx || 0), H / 2 + (c.sy || 0));
  if (c.r) ctx.rotate(c.r);
  ctx.scale(c.z, c.z);
  ctx.translate(-c.x, -c.y);
}
function shakeAt(t, list) {
  let sx = 0, sy = 0; const f = F24(t);
  for (const [t0, amp, dur] of list) {
    if (t < t0 || t > t0 + dur) continue;
    const k = amp * Math.pow(1 - (t - t0) / dur, 2);
    sx += (R(f, 11 + t0 * 10) - 0.5) * 2 * k; sy += (R(f, 12 + t0 * 10) - 0.5) * 2 * k;
  }
  return [sx, sy];
}

// ---------------------------------------------------------------- Welt
const SKY = {
  day: [[44, 107, 208], [160, 212, 245]],
  men: [[36, 26, 78], [190, 146, 205]],
  gold: [[52, 38, 104], [255, 205, 120]],
};
const CLOUDS = [...Array(10)].map((_, i) => ({ x: -2000 + i * 430 + R(i, 1) * 200, y: -40 + R(i, 2) * 250, s: 0.7 + R(i, 3) * 0.9 }));
function mkMesas(n, seed, x0, x1, hmin, hmax, wmin, wmax) {
  const a = [];
  for (let i = 0; i < n; i++) a.push({
    x: lerp(x0, x1, (i + R(i, seed) * 0.6) / n), h: lerp(hmin, hmax, R(i, seed + 1)), w: lerp(wmin, wmax, R(i, seed + 2)),
    sl: 12 + R(i, seed + 3) * 40, sr: 12 + R(i, seed + 4) * 40, j: [...Array(6)].map((_, k) => R(i * 7 + k, seed + 5)),
  });
  return a;
}
const FAR = mkMesas(10, 100, -2800, 2800, 140, 300, 260, 520);
const MID = mkMesas(9, 200, -2400, 2400, 110, 250, 150, 300);
function mesaPts(m) {
  const top = GY - m.h, l = m.x - m.w / 2, r = m.x + m.w / 2;
  const pts = [[l - m.sl, GY + 2], [l, top + 8]];
  for (let k = 0; k < 6; k++) pts.push([lerp(l, r, (k + 0.5) / 6), top + (m.j[k] - 0.5) * 10]);
  pts.push([r, top + 6], [r + m.sr, GY + 2]);
  return pts;
}
function cloud(x, y, s, light, shade) {
  const B = [[-70, 10, 38], [-30, -14, 48], [18, -26, 50], [62, -4, 40], [98, 14, 28], [-100, 20, 24], [10, 16, 46]];
  ctx.fillStyle = shade; for (const b of B) { circle(x + b[0] * s, y + b[1] * s + 7 * s, b[2] * s); ctx.fill(); }
  ctx.fillStyle = light; for (const b of B) { circle(x + b[0] * s - 3 * s, y + b[1] * s - 4 * s, b[2] * s * 0.9); ctx.fill(); }
}
// o: t, men (bedrohliches Violett 0..1), gold (goldene Stimmung 0..1), fx (Radierkante, Welt-x), rc (Wiederherstellungskreis)
function drawWorld(c, o) {
  const men = o.men || 0, gold = o.gold || 0;
  const top = mixA(mixA(SKY.day[0], SKY.men[0], men), SKY.gold[0], gold);
  const bot = mixA(mixA(SKY.day[1], SKY.men[1], men), SKY.gold[1], gold);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, css(top)); g.addColorStop(0.8, css(bot)); g.addColorStop(1, css(mixA(bot, [255, 255, 255], 0.25)));
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  ctx.save(); applyCam(c);
  const cl = css(mixA(mixA([255, 255, 255], [214, 196, 232], men), [255, 236, 200], gold));
  const cs = css(mixA(mixA([196, 214, 240], [140, 116, 172], men), [232, 168, 122], gold));
  ctx.save(); ctx.translate(c.x * 0.88, c.y * 0.6);
  for (const k of CLOUDS) cloud(k.x + o.t * 7, k.y, k.s, cl, cs);
  ctx.restore();

  ctx.save(); ctx.translate(c.x * 0.7, 0);
  const far = css(mixA(mixA([158, 178, 207], [120, 104, 150], men), [214, 150, 140], gold));
  for (const m of FAR) { path(mesaPts(m)); paint(far); }
  ctx.restore();

  ctx.save(); ctx.translate(c.x * 0.4, 0);
  const lit = css(mixA(mixA([201, 143, 92], [150, 110, 130], men * 0.6), [222, 150, 90], gold));
  const sh = css(mixA(mixA([143, 93, 60], [90, 62, 92], men * 0.6), [150, 84, 64], gold));
  for (const m of MID) {
    const pts = mesaPts(m); path(pts); paint(lit);
    ctx.save(); path(pts); ctx.clip();
    path([[m.x + m.w * 0.12, GY - m.h - 30], [m.x + m.w, GY - m.h - 30], [m.x + m.w, GY + 5], [m.x + m.w * 0.04, GY + 5]]); paint(sh);
    ctx.strokeStyle = 'rgba(60,34,22,.4)'; ctx.lineWidth = 2;
    for (let y = GY - m.h + 22; y < GY; y += 17) line(m.x - m.w, y, m.x + m.w, y + (R(y | 0, 3) - 0.5) * 5);
    ctx.restore();
    path(pts); paint(null, '#3b2216', 3);
  }
  ctx.restore();

  const x0 = c.x - W / c.z - 300, x1 = c.x + W / c.z + 300;
  ctx.fillStyle = css(mixA(mixA([218, 182, 125], [170, 140, 150], men * 0.5), [232, 176, 110], gold));
  ctx.fillRect(x0, GY, x1 - x0, 3000);
  const gg = ctx.createLinearGradient(0, GY, 0, GY + 70);
  gg.addColorStop(0, 'rgba(120,80,50,.5)'); gg.addColorStop(1, 'rgba(120,80,50,0)');
  ctx.fillStyle = gg; ctx.fillRect(x0, GY, x1 - x0, 70);
  ctx.strokeStyle = 'rgba(140,96,58,.45)'; ctx.lineWidth = 1.5;
  for (let k = 1; k < 18; k++) { const y = GY + 4 + k * k * 2.4; line(x0, y, x1, y); }   // liniert wie Papier
  ctx.strokeStyle = '#5d3c25'; ctx.lineWidth = 2.5; line(x0, GY, x1, GY);
  for (let i = 0; i < 60; i++) {
    const x = -3000 + i * 100 + R(i, 40) * 80, y = GY + 8 + R(i, 41) * R(i, 41) * 220, r = (3 + R(i, 42) * 6) * (1 + (y - GY) / 90);
    ctx.fillStyle = 'rgba(120,80,48,.55)'; ctx.beginPath(); ctx.ellipse(x, y, r * 1.5, r * 0.6, 0, 0, TAU); ctx.fill();
  }
  if (o.fx !== undefined) paperOverlay(c, o.fx, o.rc, o.t);
  ctx.restore();
}

// Ausradierte Welt: leeres, liniertes Papier mit Bleistift-Skizzen der Felsen
function paperOverlay(c, fx, rc, t) {
  const vx0 = c.x - W / c.z, vx1 = c.x + W / c.z, vy0 = c.y - H / c.z, vy1 = c.y + H / c.z;
  ctx.save();
  ctx.beginPath(); ctx.rect(fx, -1e5, 2e6, 2e5);
  if (rc && rc.r > 0) { ctx.moveTo(rc.x + rc.r, rc.y); ctx.arc(rc.x, rc.y, rc.r, 0, TAU); }
  ctx.clip('evenodd');
  ctx.fillStyle = '#f2ede1'; ctx.fillRect(vx0 - 100, vy0 - 100, vx1 - vx0 + 200, vy1 - vy0 + 200);
  ctx.strokeStyle = 'rgba(110,145,205,.38)'; ctx.lineWidth = 1.4;
  for (let y = Math.floor(vy0 / 34) * 34; y < vy1; y += 34) line(vx0 - 100, y, vx1 + 100, y);
  ctx.strokeStyle = 'rgba(210,90,90,.45)'; ctx.lineWidth = 1.6; line(-900, vy0 - 100, -900, vy1 + 100);
  ctx.save(); ctx.translate(c.x * 0.4, 0); ctx.setLineDash([8, 5]); ctx.strokeStyle = 'rgba(100,92,82,.55)'; ctx.lineWidth = 1.5;
  for (const m of MID) { path(mesaPts(m)); ctx.stroke(); }
  ctx.restore();
  ctx.setLineDash([]); ctx.strokeStyle = 'rgba(100,92,82,.6)'; ctx.lineWidth = 1.5; line(vx0 - 100, GY, vx1 + 100, GY);
  ctx.restore();
  if (fx > vx0 - 200 && fx < vx1 + 200) {
    const f = F24(t);
    const g = ctx.createLinearGradient(fx - 190, 0, fx + 20, 0);
    g.addColorStop(0, 'rgba(130,40,220,0)'); g.addColorStop(0.75, 'rgba(160,70,240,.55)'); g.addColorStop(1, 'rgba(255,255,255,.95)');
    ctx.fillStyle = g; ctx.fillRect(fx - 190, vy0 - 100, 210, vy1 - vy0 + 200);
    const cols = ['#000000', '#ffffff', '#ff3fd6', '#7a4fff'];
    for (let i = 0; i < 220; i++) {
      ctx.fillStyle = cols[i % 4];
      ctx.fillRect(fx - 50 + R(i, f) * 80, lerp(vy0, vy1, R(i, f + 1)), 2 + R(i, f + 2) * 16, 2 + R(i, f + 3) * 5);
    }
  }
  if (rc && rc.r > 0 && rc.r < 4000) {
    lighter(() => {
      ctx.strokeStyle = 'rgba(255,190,70,.35)'; ctx.lineWidth = 26; circle(rc.x, rc.y, rc.r); ctx.stroke();
      ctx.strokeStyle = 'rgba(255,236,160,.95)'; ctx.lineWidth = 4; ctx.stroke();
    });
    ctx.font = '700 20px Cinzel'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#ffdf8a';
    const n = Math.min(220, Math.floor(rc.r / 11));
    for (let i = 0; i < n; i++) {
      const a = i / n * TAU + t * 0.4;
      ctx.save(); ctx.translate(rc.x + Math.cos(a) * (rc.r - 18), rc.y + Math.sin(a) * (rc.r - 18)); ctx.rotate(a + Math.PI / 2);
      ctx.fillText(LET[(i * 7) % 26], 0, 0); ctx.restore();
    }
  }
}

// ---------------------------------------------------------------- Der Schreiber
/* o: x,y,s,f (Blickrichtung ±1),lean,t, armR/foreR (vorderer Arm, 0 = nach unten, π/2 = nach vorn),
      armL/foreL, qa (Richtung der Federspitze), flare (Wehen des Gewands), kin (Kintsugi 0..1),
      hb (Heiligenschein zerbrochen 0..1), spin, eye (Augenglühen), nib (Spitze glüht), dmg, alpha */
function schreiber(o) {
  const t = o.t, fl = o.flare ?? 1, kin = o.kin || 0, hb = o.hb || 0, f = o.f || 1;
  ctx.save(); ctx.translate(o.x, o.y); ctx.scale(o.s * f, o.s); ctx.rotate(o.lean || 0);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;

  lighter(() => glowDot(0, -98, 120, kin > 0 ? '#ffc24a' : '#ffa94a', 0.22 + 0.35 * kin));
  halo(o.spin ?? t * 0.6, hb, kin, f, t);

  // Umhang hinten
  const w1 = Math.sin(t * 7) * 7 * fl, w2 = Math.sin(t * 7 + 1.3) * 9 * fl;
  spath([[-30, -56], [-60 - 14 * fl, 20 + w1 * 0.5], [-82 - 28 * fl, 128 + w2], [-46 - 12 * fl, 152 + w1], [-6, 140], [0, -40]]);
  paint('#10142f', INK, 3);

  armS(-30, -48, o.armL ?? 0.22, o.foreL, false, o);

  // Gewand
  const hem = [];
  for (let k = 0; k <= 7; k++) hem.push([lerp(58 + 10 * fl, -58 - 10 * fl, k / 7), 128 + Math.sin(k * 1.4 + t * 9) * 5 * fl + (k % 2) * 4]);
  const robe = [[-36, -46], [36, -46], [48, 48], ...hem, [-48, 48]];
  spath(robe); paint('#25306a');
  ctx.save(); spath(robe); ctx.clip();
  path([[8, -70], [90, -70], [100, 170], [16, 170]]); paint('#161d48');
  ctx.strokeStyle = '#e3b24f'; ctx.lineWidth = 2.6; line(0, -22, 0, 140);
  ctx.font = '600 8px Cinzel'; ctx.textAlign = 'center'; ctx.fillStyle = '#e8c070';
  for (let i = 0; i < 9; i++) ctx.fillText(LET[(i * 5 + 3) % 26], 6, -6 + i * 15);
  ctx.beginPath(); hem.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1] - 8) : ctx.moveTo(p[0], p[1] - 8))); ctx.strokeStyle = '#e3b24f'; ctx.lineWidth = 3; ctx.stroke();
  if (kin > 0) kinCracks(KIN_ROBE, kin);
  ctx.restore();
  spath(robe); paint(null, INK, 3.2);

  // Schulterkragen
  const cape = [[-46, -40], [-40, -60], [0, -68], [40, -60], [46, -40], [30, -24], [0, -19], [-30, -24]];
  spath(cape); paint('#303d82');
  ctx.save(); spath(cape); ctx.clip(); path([[6, -80], [60, -80], [60, 0], [4, 0]]); paint('#202a62'); ctx.restore();
  spath(cape); paint(null, INK, 3);
  ctx.strokeStyle = '#e3b24f'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(-44, -38); ctx.quadraticCurveTo(0, -12, 44, -38); ctx.stroke();

  // Brustfunke
  const pulse = 1 + 0.15 * Math.sin(t * 6);
  lighter(() => { glowDot(0, -34, 30 * pulse * (1 + kin * 0.6), '#ffe7a0', 0.95); });
  circle(0, -34, 3.6); paint('#ffffff');

  // Halskrause aus Seiten
  for (let i = 0; i < 13; i++) {
    const a = lerp(-0.5, Math.PI + 0.5, i / 12);
    ctx.save(); ctx.translate(0, -66); ctx.rotate(a);
    path([[6, -6.5], [27, -7.5], [27, 7.5], [6, 6.5]]); paint(i % 2 ? '#efe6cf' : '#e3d7bb', '#5d5140', 1.3);
    ctx.strokeStyle = 'rgba(93,81,64,.55)'; ctx.lineWidth = 0.8; line(11, -2.5, 23, -2.5); line(11, 1.5, 21, 1.5);
    ctx.restore();
  }

  // Kapuze und Maske
  spath([[-25, -78], [-28, -102], [-19, -124], [0, -134], [17, -125], [27, -103], [24, -78], [0, -70]]); paint('#141a3a', INK, 3);
  ctx.beginPath(); ctx.ellipse(0, -95, 16.5, 21.5, 0, 0, TAU); paint('#d6cbb6');
  ctx.save(); ctx.beginPath(); ctx.ellipse(0, -95, 16.5, 21.5, 0, 0, TAU); ctx.clip();
  ctx.beginPath(); ctx.ellipse(-3.5, -97, 14, 20.5, 0, 0, TAU); paint('#f5f0e5'); ctx.restore();
  ctx.beginPath(); ctx.ellipse(0, -95, 16.5, 21.5, 0, 0, TAU); paint(null, INK, 2.4);
  // Augen
  const eye = o.eye ?? 1;
  for (const sgn of [-1, 1]) {
    ctx.save(); ctx.translate(sgn * 6.6, -97.5); ctx.scale(sgn, 1);
    path([[-4.6, -1.6], [0, -2.3], [4.4, 1.3], [0, 1.5]]); paint('#22100a');
    if (eye > 0) { path([[-3.6, -1.0], [0, -1.6], [3.4, 0.9], [0, 0.9]]); paint(rgba('#ffb43a', clamp(eye))); }
    ctx.restore();
  }
  if (eye > 0) lighter(() => { glowDot(-6.6, -97.5, 12 * eye, '#ffb43a', 0.9); glowDot(6.6, -97.5, 12 * eye, '#ffb43a', 0.9); });
  // Riss und Tintenträne
  const crack = [[1.5, -116.5], [-1.5, -110], [2.5, -104], [-0.5, -97], [2, -90], [-1.5, -83], [0.5, -73.5]];
  if (kin > 0) lighter(() => { path(crack, false); paint(null, rgba('#ffc84a', 0.55 * kin), 7); });
  path(crack, false); paint(null, kin > 0 ? '#ffd25a' : '#d9a23a', 1.8);
  if ((o.dmg || 0) > 0 || kin > 0) {
    for (const br of MASK_BR) {
      if (kin > 0) lighter(() => { path(br, false); paint(null, rgba('#ffc84a', 0.5 * kin), 6); });
      path(br, false); paint(null, kin > 0 ? '#ffd25a' : '#3a2a22', 1.4);
    }
  }
  ctx.strokeStyle = '#0b0a14'; ctx.lineWidth = 2.1; line(6.8, -94.6, 7.6, -84.5); circle(7.7, -83.6, 1.9); paint('#0b0a14');

  armS(32, -48, o.armR ?? 0.3, o.foreR, true, o);
  ctx.restore();
}
const MASK_BR = [[[2.5, -104], [9, -108], [13, -113]], [[-1.5, -83], [-8, -80], [-12.5, -85]], [[2, -90], [10, -86], [14, -88]], [[-0.5, -97], [-8, -103]]];
const KIN_ROBE = [
  [[-30, -30], [-18, -6], [-26, 18], [-12, 46], [-22, 80], [-8, 120]],
  [[30, -36], [20, -4], [32, 30], [18, 70], [34, 110]],
  [[-48, 60], [-30, 72], [-40, 100], [-24, 126]],
  [[0, 40], [10, 66], [-4, 92], [8, 118]],
];
function kinCracks(list, kin) {
  for (const c of list) {
    lighter(() => { path(c, false); paint(null, rgba('#ffbf3a', 0.55 * kin), 7); });
    path(c, false); paint(null, rgba('#ffe08a', kin), 2);
  }
}
function halo(spin, hb, kin, f, t) {
  const cy = -98;
  ctx.save();
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * TAU + spin * 0.25, L = (i % 2 ? 40 : 58) * (1 - hb * 0.7) * (1 + kin * 0.25), r0 = 44;
    path([[Math.cos(a - 0.06) * r0, cy + Math.sin(a - 0.06) * r0], [Math.cos(a) * (r0 + L), cy + Math.sin(a) * (r0 + L)], [Math.cos(a + 0.06) * r0, cy + Math.sin(a + 0.06) * r0]]);
    paint(i % 2 ? '#d68a3c' : (kin > 0 ? '#ffc760' : '#eaa955'), '#4a2410', 1.5);
  }
  ctx.save(); ctx.globalAlpha *= clamp(1 - hb * 1.3);
  circle(0, cy, 64); paint(null, '#4a2410', 5.5); circle(0, cy, 64); paint(null, kin > 0 ? '#ffd86e' : '#e8b062', 3);
  ctx.restore();
  ctx.font = '700 13px Cinzel'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (let i = 0; i < 26; i++) {
    const a = i / 26 * TAU + spin, d = 64 + hb * (60 + R(i, 77) * 300), da = hb * (R(i, 78) - 0.5) * 1.6;
    const x = Math.cos(a + da) * d, y = cy + Math.sin(a + da) * d + hb * hb * 140 * R(i, 79);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a + Math.PI / 2 + hb * R(i, 80) * 6); ctx.scale(f, 1);
    ctx.globalAlpha *= clamp(1 - hb * 1.05);
    ctx.lineWidth = 3; ctx.strokeStyle = '#3a1c0c'; ctx.strokeText(LET[i], 0, 0);
    ctx.fillStyle = kin > 0 ? '#fff2bd' : '#ffe3a0'; ctx.fillText(LET[i], 0, 0);
    ctx.restore();
  }
  ctx.restore();
}
function armS(x0, y0, a1, a2, front, o) {
  if (a2 == null) a2 = a1;
  const l1 = 34, l2 = 32;
  const x1 = x0 + Math.sin(a1) * l1, y1 = y0 + Math.cos(a1) * l1, x2 = x1 + Math.sin(a2) * l2, y2 = y1 + Math.cos(a2) * l2;
  const col = front ? '#28347c' : '#1b2352';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 24; line(x0, y0, x1, y1); ctx.lineWidth = 21; line(x1, y1, x2, y2);
  ctx.strokeStyle = col; ctx.lineWidth = 19; line(x0, y0, x1, y1); ctx.lineWidth = 16; line(x1, y1, x2, y2);
  const dx = Math.sin(a2), dy = Math.cos(a2), nx = Math.cos(a2), ny = -Math.sin(a2);
  path([[x2 - dx * 6 + nx * 9, y2 - dy * 6 + ny * 9], [x2 + dx * 7 + nx * 15, y2 + dy * 7 + ny * 15], [x2 + dx * 7 - nx * 15, y2 + dy * 7 - ny * 15], [x2 - dx * 6 - nx * 9, y2 - dy * 6 - ny * 9]]);
  paint(col, INK, 2.5);
  ctx.strokeStyle = '#e3b24f'; ctx.lineWidth = 2.5; line(x2 + dx * 5 + nx * 13.5, y2 + dy * 5 + ny * 13.5, x2 + dx * 5 - nx * 13.5, y2 + dy * 5 - ny * 13.5);
  const hx = x2 + dx * 13, hy = y2 + dy * 13;
  if (front && o.qa != null) quill(hx, hy, o.qa, o);
  circle(hx, hy, 7); paint('#efe8da', INK, 2);
  return [hx, hy];
}
function quill(hx, hy, qa, o) {
  const ux = Math.sin(qa), uy = Math.cos(qa), nx = Math.cos(qa), ny = -Math.sin(qa);
  const P = (s, w) => [hx + ux * s + nx * w, hy + uy * s + ny * w];
  const A = [], B = [], X = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16, s = lerp(-178, -18, k), w = Math.pow(Math.sin(Math.PI * clamp(k * 1.04)), 0.7);
    A.push(P(s, w * 21 + Math.sin(k * 9 + o.t * 6) * 1.2)); B.push(P(s, -w * 13)); X.push(P(s, 0));
  }
  path([...A, ...B.slice().reverse()]); paint('#f7f2e8');
  path([...X, ...B.slice().reverse()]); paint('#d9cfbd');
  ctx.strokeStyle = 'rgba(160,148,128,.8)'; ctx.lineWidth = 1;
  for (let i = 2; i < 15; i += 2) { const p = X[i], q = A[Math.min(16, i + 2)]; line(p[0], p[1], q[0], q[1]); }
  path([...A, ...B.slice().reverse()]); paint(null, INK, 2.4);
  const s0 = P(-184, 0), s1 = P(42, 0);
  ctx.lineCap = 'round'; ctx.strokeStyle = INK; ctx.lineWidth = 6; line(s0[0], s0[1], s1[0], s1[1]);
  ctx.strokeStyle = '#d8c08a'; ctx.lineWidth = 3.4; line(s0[0], s0[1], s1[0], s1[1]);
  path([P(38, -5), P(70, 0), P(38, 5)]); paint('#ffcd45', INK, 2);
  ctx.strokeStyle = '#7a4a10'; ctx.lineWidth = 1; const a = P(46, 0), b = P(64, 0); line(a[0], a[1], b[0], b[1]);
  if (o.nib) lighter(() => { const p = P(70, 0); glowDot(p[0], p[1], 36 * o.nib, '#ffd85a', 1); });
}

// ---------------------------------------------------------------- Der Tilger
/* o: x,y,s,f,lean,t, crouch, feet: {b:[x,y], f:[x,y]}, armF/armB: [Schulterwinkel, Unterarmwinkel],
      visor (Glühen), flare (Linsenblitz), cut (Schnitt 0..1), alpha */
function tilger(o) {
  const t = o.t, c = o.crouch || 0, f12 = F12(t), f = o.f || 1;
  ctx.save(); ctx.translate(o.x, o.y); ctx.scale(o.s * f, o.s); ctx.rotate(o.lean || 0);
  if (o.alpha != null) ctx.globalAlpha = o.alpha;
  const dy = 34 * c, hipY = 42 + dy;
  const feet = o.feet || { b: [-50 - 24 * c, 146], f: [52 + 24 * c, 146] };

  legT(-32, hipY, feet.b, false);
  const aB = o.armB || [-0.25, -0.15];
  armT(-90, -80 + dy, aB[0], aB[1], false, t);
  legT(32, hipY, feet.f, true);

  ctx.save(); ctx.translate(0, dy);
  const torso = [[-100, -92], [-42, -106], [42, -106], [100, -92], [80, -26], [52, 48], [-52, 48], [-80, -26]];
  spath(torso); paint('#1c1628');
  ctx.save(); spath(torso); ctx.clip();
  path([[18, -130], [140, -130], [140, 70], [6, 70]]); paint('#0f0b17');
  ctx.lineWidth = 2;
  for (let r = 0; r < 11; r++) {
    const y = -94 + r * 13.5; ctx.strokeStyle = r % 3 ? '#3b2b52' : '#4f3a6c';
    ctx.beginPath(); let x = -104; ctx.moveTo(x, y);
    while (x < 104) { x += 5 + R(r * 97 + (x | 0), f12) * 7; ctx.lineTo(x, y + (R((x | 0) + r * 13, f12 + 3) - 0.5) * 9); }
    ctx.stroke();
  }
  ctx.strokeStyle = '#9a5ce0'; ctx.lineWidth = 3;
  for (let k = 0; k < 4; k++) { const y = -82 + k * 30 + (R(k, f12) - 0.5) * 6; line(-92, y, 92, y + (R(k, 9) - 0.5) * 14); }
  // Leerstelle in der Brust
  ctx.fillStyle = '#000'; ctx.fillRect(-15, -66, 30, 36);
  for (let i = 0; i < 70; i++) { ctx.fillStyle = R(i, f12 + 50) > 0.5 ? '#f4f0ff' : '#ff3fd6'; ctx.fillRect(-15 + R(i, f12 + 51) * 28, -66 + R(i, f12 + 52) * 34, 2.2, 2.2); }
  ctx.restore();
  spath(torso); paint(null, INK, 4.5);
  ctx.strokeStyle = 'rgba(170,110,255,.55)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-98, -88); ctx.lineTo(-78, -26); ctx.lineTo(-50, 44); ctx.stroke();
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const bx = sx * (80 + k * 13), by = -104 + k * 4;
      path([[bx - 9, by + 8], [bx + sx * (6 + k * 6), by - 34 + k * 8], [bx + 9, by + 8]]); paint('#150f1f', INK, 3);
    }
    circle(sx * 92, -84, 34); paint('#211a2e', INK, 4);
  }
  circle(92 - 8, -90, 20); paint('rgba(255,255,255,.06)');

  // Kopf mit Kritzel-Haar und Streichvisier
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {           // Stachelhaar aus schwarzer Tinte
    const a = lerp(-2.75, -0.3, i / 8) + (R(i, f12 + 7) - 0.5) * 0.08, L = 46 + R(i, 7) * 30 + (i > 2 && i < 6 ? 18 : 0) + (R(i, f12 + 8) - 0.5) * 6;
    const hx = 0, hy = -124, r0 = 22;
    const pts = [[hx + Math.cos(a - 0.22) * r0, hy + Math.sin(a - 0.22) * r0], [hx + Math.cos(a) * (r0 + L), hy + Math.sin(a) * (r0 + L) - 6], [hx + Math.cos(a + 0.22) * r0, hy + Math.sin(a + 0.22) * r0]];
    path(pts); paint('#150f1f', INK, 3.5);
    ctx.strokeStyle = 'rgba(150,90,220,.7)'; ctx.lineWidth = 2; line(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
  }
  path([[-28, -104], [-31, -124], [-22, -142], [0, -147], [22, -142], [31, -124], [27, -104], [13, -93], [-13, -93]]); paint('#1c1628', INK, 4);
  const teeth = []; for (let i = 0; i <= 8; i++) teeth.push([lerp(-15, 15, i / 8), i % 2 ? -98 : -105]);
  path(teeth, false); paint(null, INK, 5); path(teeth, false); paint(null, '#e8d6ff', 2);
  const vis = o.visor ?? 1;
  lighter(() => { ctx.strokeStyle = rgba('#ff3fd6', 0.5 * clamp(vis)); ctx.lineWidth = 16; line(-24, -121, 26, -119); });
  ctx.strokeStyle = '#ff5ee0'; ctx.lineWidth = 5; line(-24, -121, 26, -119);
  ctx.strokeStyle = '#ffe2fa'; ctx.lineWidth = 2; line(-22, -121, 24, -119);
  if (o.flare) lighter(() => {
    const k = o.flare; ctx.strokeStyle = rgba('#ffb0f2', 0.7 * k); ctx.lineWidth = 3 * k; line(-260 * k, -120, 260 * k, -120);
    glowDot(2, -120, 60 * k, '#ff6ae6', 0.8);
  });
  const aF = o.armF || [0.25, 0.15];
  armT(90, -80, aF[0], aF[1], true, t);
  if (o.cut) {
    const k = o.cut;
    lighter(() => { ctx.strokeStyle = rgba('#ffc84a', 0.6 * k); ctx.lineWidth = 22 * k; line(-130, -150, 130, 70); });
    ctx.strokeStyle = rgba('#fff6d0', k); ctx.lineWidth = 4; line(-130, -150, 130, 70);
  }
  ctx.restore();
  for (let i = 0; i < 26; i++) {           // statisches Flimmern an den Rändern
    const a = R(i, f12 + 30) * TAU, d = 90 + R(i, f12 + 31) * 70;
    ctx.fillStyle = i % 3 ? '#000' : (i % 2 ? '#ff3fd6' : '#fff');
    ctx.fillRect(Math.cos(a) * d * 1.1, -30 + Math.sin(a) * d * 1.3, 3 + R(i, f12) * 7, 2 + R(i, f12 + 1) * 3);
  }
  ctx.restore();
}
function legT(hx, hy, foot, front) {
  const [k, e] = ik(hx, hy, foot[0], foot[1] - 12, 56, 58, -1);
  const col = front ? '#1f1829' : '#150f1e';
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 50; line(hx, hy, k[0], k[1]); ctx.lineWidth = 44; line(k[0], k[1], e[0], e[1]);
  ctx.strokeStyle = col; ctx.lineWidth = 43; line(hx, hy, k[0], k[1]); ctx.lineWidth = 37; line(k[0], k[1], e[0], e[1]);
  ctx.beginPath(); ctx.roundRect(e[0] - 22, e[1] - 6, 58, 24, 8); paint(front ? '#261d33' : '#1a1324', INK, 4);
}
function armT(x0, y0, a1, a2, front, t) {
  const l1 = 62, l2 = 56;
  const x1 = x0 + Math.sin(a1) * l1, y1 = y0 + Math.cos(a1) * l1, x2 = x1 + Math.sin(a2) * l2, y2 = y1 + Math.cos(a2) * l2;
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK; ctx.lineWidth = 52; line(x0, y0, x1, y1); ctx.lineWidth = 47; line(x1, y1, x2, y2);
  const col = front ? '#231b31' : '#171021';
  ctx.strokeStyle = col; ctx.lineWidth = 45; line(x0, y0, x1, y1); ctx.lineWidth = 40; line(x1, y1, x2, y2);
  ctx.strokeStyle = '#3b2b52'; ctx.lineWidth = 2; const f12 = F12(t);
  for (let i = 0; i < 4; i++) { const k = 0.2 + i * 0.2, px = lerp(x0, x2, k), py = lerp(y0, y2, k); line(px - 10, py + (R(i, f12) - 0.5) * 8, px + 10, py + (R(i + 9, f12) - 0.5) * 8); }
  ctx.save(); ctx.translate(x2 + Math.sin(a2) * 20, y2 + Math.cos(a2) * 20); ctx.rotate(-a2);
  ctx.beginPath(); ctx.roundRect(-28, -22, 56, 48, 13); paint(front ? '#2b2139' : '#1b1328', INK, 4.5);
  ctx.strokeStyle = INK; ctx.lineWidth = 2.5; for (const x of [-12, 2, 15]) line(x, 10, x, 25);
  ctx.restore();
  return [x2 + Math.sin(a2) * 32, y2 + Math.cos(a2) * 32];
}

// ---------------------------------------------------------------- Effekte
function aura(x, y, rx, ry, col, colIn, t, k, seed = 0) {
  if (k <= 0.01) return;
  const f = F12(t), al = clamp(k * 1.3);
  k = 0.8 + 0.35 * k;
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = al;
  for (const L of [1, 0.74]) {
    const pts = [], N = 30;
    for (let i = 0; i < N; i++) {
      const a = i / N * TAU, ca = Math.cos(a), sa = Math.sin(a);
      const spike = i % 2 ? 0.86 : 1.05 + 0.3 * R(f * 31 + i, seed + L * 10);
      let px = x + ca * rx * L * spike * k, py = y + sa * ry * L * spike * (sa < 0 ? 1 : 0.8) * k;
      if (sa < 0) py -= (-sa) * ry * L * k * (0.55 + 0.75 * R(f * 17 + i, seed + 3)) * (i % 2 ? 0.4 : 1);
      pts.push([px, py]);
    }
    const g = ctx.createRadialGradient(x, y, 0, x, y - ry * 0.3, Math.max(rx, ry) * 1.9 * k);
    g.addColorStop(0, rgba(col, 0.04)); g.addColorStop(0.5, rgba(col, 0.2)); g.addColorStop(0.8, rgba(col, 0.55)); g.addColorStop(1, rgba(colIn, 0.7));
    path(pts); ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = rgba(colIn, 0.85); ctx.lineWidth = 3; ctx.lineJoin = 'round'; ctx.stroke();
  }
  ctx.strokeStyle = rgba(colIn, 0.9); ctx.lineWidth = 2.5;
  for (let i = 0; i < 22; i++) {
    const life = (t * 1.6 + R(i, seed + 5)) % 1, px = x + (R(i, seed + 6) - 0.5) * rx * 2.2 * k, py = y + ry * 0.7 - life * ry * 2.6 * k;
    ctx.globalAlpha = al * (1 - life); line(px, py, px, py + 22);
  }
  ctx.restore();
}
function sparks(x, y, r, col, t, n, seed) {        // Blitze wie bei einer Verwandlung
  const f = F12(t);
  ctx.save(); ctx.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    if (R(i, f + seed) < 0.45) continue;
    const a = R(i, f + seed + 1) * TAU, d0 = r * (0.3 + R(i, f + seed + 2) * 0.6);
    const pts = [[x + Math.cos(a) * d0, y + Math.sin(a) * d0]];
    for (let k = 1; k < 6; k++) {
      const dd = d0 + k * r * 0.12, aa = a + (R(i * 9 + k, f + seed + 3) - 0.5) * 0.7;
      pts.push([x + Math.cos(aa) * dd, y + Math.sin(aa) * dd]);
    }
    lighter(() => { path(pts, false); paint(null, rgba(col, 0.5), 7); });
    path(pts, false); paint(null, '#ffffff', 2);
  }
  ctx.restore();
}
function radialLines(cx, cy, n, r0, col, t, seed) {
  const f = F12(t); ctx.fillStyle = col;
  for (let i = 0; i < n; i++) {
    const a = R(i, f + seed) * TAU, w = 0.003 + R(i, f + seed + 1) * 0.012, rin = r0 * (0.75 + R(i, f + seed + 2) * 0.7), ro = 1700;
    ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * rin, cy + Math.sin(a) * rin);
    ctx.lineTo(cx + Math.cos(a - w) * ro, cy + Math.sin(a - w) * ro); ctx.lineTo(cx + Math.cos(a + w) * ro, cy + Math.sin(a + w) * ro); ctx.fill();
  }
}
function streaks(t, n, col, dir = -1, seed = 0) {      // waagerechte Geschwindigkeitslinien (Bildschirm)
  ctx.fillStyle = col; const f = F12(t);
  for (let i = 0; i < n; i++) {
    const y = R(i, seed) * H, len = 120 + R(i, seed + 1) * 420, h = 1 + R(i, seed + 2) * 3;
    const x = ((R(i, seed + 3) * W * 2 + dir * f * 180 * (0.6 + R(i, seed + 4))) % (W * 2) + W * 2) % (W * 2) - W * 0.5;
    ctx.fillRect(x, y, len, h);
  }
}
function burst(x, y, r, t0, t, col = '#ffd23a', life = 0.2) {
  const a = seg(t, t0, t0 + life); if (t < t0 || a >= 1) return;
  const rr = r * (0.55 + 0.9 * eOut(a)), n = 14, pts = [], pin = [];
  for (let i = 0; i < n * 2; i++) {
    const ang = i / (n * 2) * TAU + R(i, t0 * 100) * 0.2, d = (i % 2 ? 0.34 : 1) * rr * (0.75 + R(i, t0 * 100 + 1) * 0.5);
    pts.push([x + Math.cos(ang) * d, y + Math.sin(ang) * d]); pin.push([x + Math.cos(ang) * d * 0.55, y + Math.sin(ang) * d * 0.55]);
  }
  ctx.save(); ctx.globalAlpha = 1 - a * a;
  path(pts); paint('#ffffff', INK, 4); path(pin); paint(col);
  ctx.restore();
}
function ring(x, y, t0, t, rmax, dur, col = '#ffffff', flat = 1, lw = 6) {
  const a = seg(t, t0, t0 + dur); if (t < t0 || a >= 1) return;
  ctx.save(); ctx.globalAlpha = 1 - a; ctx.strokeStyle = col; ctx.lineWidth = lw * (1 - a) + 1;
  ctx.beginPath(); ctx.ellipse(x, y, rmax * eOut(a), rmax * eOut(a) * flat, 0, 0, TAU); ctx.stroke(); ctx.restore();
}
function orb(x, y, r, col, core, t, seed) {
  if (r <= 0) return;
  lighter(() => {
    glowDot(x, y, r * 3.2, col, 0.55);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, '#ffffff'); g.addColorStop(0.45, core); g.addColorStop(1, rgba(col, 0.9));
    circle(x, y, r); ctx.fillStyle = g; ctx.fill();
  });
  sparks(x, y, r * 1.8, col, t, 7, seed);
}
function beam(x0, y0, x1, y1, w, col, core, t, seed) {
  const L = Math.hypot(x1 - x0, y1 - y0); if (L < 2) return;
  ctx.save(); ctx.translate(x0, y0); ctx.rotate(Math.atan2(y1 - y0, x1 - x0));
  const wave = (s, k) => 1 + 0.12 * Math.sin(s * 0.045 - t * 45 + k) + 0.06 * Math.sin(s * 0.13 + t * 30);
  for (const [ww, c, a] of [[1.8, col, 0.3], [1.0, col, 1], [0.42, core, 1]]) {
    ctx.globalCompositeOperation = ww > 1 ? 'lighter' : 'source-over';
    ctx.beginPath(); ctx.moveTo(0, -w * ww * 0.6);
    for (let s = 0; s <= L; s += 18) ctx.lineTo(s, -w * ww * wave(s, ww * 3));
    for (let s = L; s >= 0; s -= 18) ctx.lineTo(s, w * ww * wave(s, ww * 5 + 1));
    ctx.closePath(); ctx.fillStyle = rgba(c, a); ctx.fill();
    if (ww === 1) { ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.stroke(); }
  }
  ctx.strokeStyle = rgba(core, 0.7); ctx.lineWidth = 3;
  for (let k = 0; k < 6; k++) { const s = (t * 1100 + k * 170) % L; ctx.beginPath(); ctx.ellipse(s, 0, 9, w * 1.25, 0, 0, TAU); ctx.stroke(); }
  ctx.restore();
}
function fireball(x, y, age, R0, seed) {
  if (age < 0 || age > 1) return;
  for (let j = 0; j < 9; j++) {
    const a = R(j, seed) * TAU, d = R0 * 0.6 * eOut(age) * R(j, seed + 1);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * 0.75 - age * R0 * 0.4;
    const r = R0 * (0.32 + 0.35 * R(j, seed + 2)) * (0.45 + eOut(age) * 0.8);
    let col, hi;
    if (age < 0.12) { col = '#ffffff'; hi = '#ffffff'; }
    else if (age < 0.38) { col = '#ffb52e'; hi = '#fff1a0'; }
    else if (age < 0.66) { col = '#e2552a'; hi = '#ffa042'; }
    else { col = '#4d3f4a'; hi = '#6d5d66'; }
    ctx.save(); ctx.globalAlpha = age > 0.66 ? 1 - (age - 0.66) / 0.34 : 1;
    circle(px, py, r); paint(col, INK, 3); circle(px - r * 0.2, py - r * 0.25, r * 0.6); paint(hi);
    ctx.restore();
  }
}
function dust(x, y, t0, t, R0, seed, col = '#e9d4a8', sh = '#c4a275', life = 1.3) {
  const age = seg(t, t0, t0 + life); if (t < t0 || age >= 1) return;
  ctx.save(); ctx.globalAlpha = 1 - age * age;
  for (let j = 0; j < 14; j++) {
    const side = j % 2 ? 1 : -1, d = R0 * (0.3 + 1.4 * R(j, seed)) * eOut(age);
    const px = x + side * d, py = y - R(j, seed + 1) * 40 - age * 30, r = R0 * (0.22 + 0.3 * R(j, seed + 2)) * (0.6 + age);
    circle(px, py + 6, r); paint(sh); circle(px - 3, py - 3, r * 0.86); paint(col);
  }
  ctx.restore();
}
function debris(x, y, t0, t, n, seed, spd, kind) {
  const dt = t - t0; if (dt < 0 || dt > 1.8) return;
  for (let i = 0; i < n; i++) {
    const a = -Math.PI * (0.08 + 0.84 * R(i, seed)), v = spd * (0.35 + R(i, seed + 1) * 0.9);
    const px = x + Math.cos(a) * v * dt, py = y + Math.sin(a) * v * dt + 0.5 * 1100 * dt * dt;
    if (py > GY + 30 && kind !== 'float') continue;
    const s = 4 + R(i, seed + 2) * 11;
    ctx.save(); ctx.translate(px, py); ctx.rotate(dt * 10 * (R(i, seed + 3) - 0.5));
    path([[-s, -s * 0.6], [s * 0.8, -s * 0.8], [s, s * 0.5], [-s * 0.6, s * 0.8]]);
    if (kind === 'paper') paint('#f6f2e8', '#8a8478', 1.5); else paint('#a5714a', INK, 2.5);
    ctx.restore();
  }
}
function glyph(x, y, ch, size, rot, alpha, col = '#ffd45a') {
  ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.globalAlpha = alpha;
  ctx.font = `700 ${size}px Cinzel`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  lighter(() => glowDot(0, 0, size * 1.1, col, 0.55));
  ctx.lineWidth = size * 0.16; ctx.strokeStyle = '#5a2a00'; ctx.strokeText(ch, 0, 0);
  ctx.fillStyle = '#fff4c4'; ctx.fillText(ch, 0, 0);
  ctx.restore();
}
function flash(t, t0, dur, a0, col = '#ffffff') {
  const a = seg(t, t0, t0 + dur); if (t < t0 || a >= 1) return;
  ctx.save(); ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.globalAlpha = a0 * (1 - a); ctx.fillStyle = col; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function invert() {
  ctx.save(); ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.globalCompositeOperation = 'difference'; ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function desaturate(k) {
  ctx.save(); ctx.setTransform(SC, 0, 0, SC, 0, 0); ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = k; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'multiply'; ctx.globalAlpha = 0.35 * k; ctx.fillStyle = '#5a6a9a'; ctx.fillRect(0, 0, W, H); ctx.restore();
}
function groundCracks(x, y, k, glowCol, seed = 1) {
  if (k <= 0) return;
  ctx.save(); ctx.lineJoin = 'round';
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1, len = (60 + R(i, seed) * 200) * k, pts = [[x + side * 10, y + 2]];
    for (let j = 1; j <= 4; j++) pts.push([x + side * (10 + len * j / 4), y + 2 + (R(i * 5 + j, seed + 1) - 0.3) * 18 * j / 4 + R(i, seed + 2) * 22 * j / 4]);
    if (glowCol) lighter(() => { path(pts, false); paint(null, rgba(glowCol, 0.6), 8); });
    path(pts, false); paint(null, '#2a1810', 3);
  }
  ctx.beginPath(); ctx.ellipse(x, y + 4, 120 * k, 16 * k, 0, 0, TAU); paint('rgba(60,36,20,.35)');
  ctx.restore();
}

// ---------------------------------------------------------------- Texte
function callout(t, c) {
  const a = t - c.t0; if (a < 0 || a > c.dur) return;
  const k = a < 0.12 ? eOut(a / 0.12) : 1, sc = lerp(2.1, 1, k), fade = a > c.dur - 0.18 ? (c.dur - a) / 0.18 : 1;
  const jit = a < 0.3 ? (1 - a / 0.3) * 6 : 0, f = F24(t);
  ctx.save(); ctx.translate(c.x * W + (R(f, 1) - 0.5) * jit, c.y * H + (R(f, 2) - 0.5) * jit); ctx.rotate(c.rot ?? -0.05);
  ctx.scale(sc, sc); ctx.transform(1, 0, -0.16, 1, 0, 0); ctx.globalAlpha = clamp(fade) * clamp(k * 1.5);
  ctx.font = `${c.size}px Bangers`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.letterSpacing = '3px';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#0b0710'; ctx.lineWidth = c.size * 0.24; ctx.strokeText(c.text, 0, 0);
  ctx.strokeStyle = c.col; ctx.lineWidth = c.size * 0.13; ctx.strokeText(c.text, 0, 0);
  const g = ctx.createLinearGradient(0, -c.size * 0.45, 0, c.size * 0.45);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.55, c.fill); g.addColorStop(1, c.fill2 || c.fill);
  ctx.fillStyle = g; ctx.fillText(c.text, 0, 0);
  ctx.restore();
}
function nameCard(t, t0, title, sub, side, col) {
  const a = t - t0, dur = 1.35; if (a < 0 || a > dur) return;
  const k = eOut(seg(a, 0, 0.25)), fade = a > dur - 0.2 ? (dur - a) / 0.2 : 1;
  ctx.save(); ctx.globalAlpha = fade;
  const off = (1 - k) * W * side;
  ctx.save(); ctx.translate(off, 0);
  path([[-20, 470], [W + 20, 430], [W + 20, 540], [-20, 580]]); paint(rgba(col, 0.82));
  path([[-20, 462], [W + 20, 422], [W + 20, 428], [-20, 468]]); paint('#ffffff');
  path([[-20, 584], [W + 20, 544], [W + 20, 549], [-20, 589]]); paint('#ffffff');
  ctx.restore();
  ctx.translate(-off * 0.6, 0);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '700 62px Cinzel'; ctx.letterSpacing = '8px'; ctx.lineJoin = 'round';
  ctx.save(); ctx.translate(W / 2, 498); ctx.rotate(-0.031);
  ctx.strokeStyle = INK; ctx.lineWidth = 10; ctx.strokeText(title, 0, 0); ctx.fillStyle = '#ffffff'; ctx.fillText(title, 0, 0);
  ctx.font = 'italic 500 27px Cormorant'; ctx.letterSpacing = '1px';
  ctx.strokeStyle = 'rgba(10,6,16,.85)'; ctx.lineWidth = 5; ctx.strokeText(sub, 0, 50); ctx.fillStyle = '#fff4dc'; ctx.fillText(sub, 0, 50);
  ctx.restore();
  ctx.restore();
}
const CALLOUTS = [
  { t0: 7.6, dur: 0.85, text: 'ZEILENSPRUNG!', x: 0.3, y: 0.15, size: 86, col: '#e0a52e', fill: '#ffe08a', fill2: '#f0a020' },
  { t0: 9.8, dur: 1.25, text: 'BUCHSTABENHAGEL!', x: 0.36, y: 0.17, size: 88, col: '#e0a52e', fill: '#ffe08a', fill2: '#f0a020' },
  { t0: 12.6, dur: 1.0, text: 'RADIERWELLE!', x: 0.34, y: 0.2, size: 100, col: '#a33cff', fill: '#f2cdff', fill2: '#c070ff', rot: 0.05 },
  { t0: 17.25, dur: 1.55, text: 'KINTSUGI!', x: 0.5, y: 0.19, size: 134, col: '#e8a22a', fill: '#ffe48a', fill2: '#ff9a1a', rot: -0.03 },
  { t0: 22.3, dur: 0.62, text: 'TOTALLÖSCHUNG!', x: 0.6, y: 0.17, size: 86, col: '#a33cff', fill: '#f2cdff', fill2: '#c070ff', rot: 0.04 },
  { t0: 22.9, dur: 0.75, text: 'SCHLUSSPUNKT!', x: 0.42, y: 0.17, size: 92, col: '#e0a52e', fill: '#ffe08a', fill2: '#f0a020' },
];

// ---------------------------------------------------------------- Einstellungen (Shots)
// 1 · 0,00–2,75  Der Tilger schlägt ein
function shot1(t) {
  const k = seg(t, 0, 2.75), [sx, sy] = shakeAt(t, [[1.0, 24, 0.8], [1.5, 5, 0.3]]);
  const c = { x: lerp(-60, 60, k), y: 330, z: lerp(1.0, 1.1, eIO(k)), sx, sy };
  drawWorld(c, { t, men: seg(t, 0.35, 1.4) * 0.85 });
  ctx.save(); applyCam(c);
  const tx = 230;
  groundCracks(tx, GY, eOut(seg(t, 1.0, 1.25)), '#c060ff', 1);
  if (t < 1.0) {
    const fk = seg(t, 0.45, 1.0), ty = lerp(-520, TY, eIn(fk));
    if (t > 0.45) {
      lighter(() => { ctx.fillStyle = 'rgba(170,80,255,.35)'; ctx.fillRect(tx - 70, ty - 900, 140, 900); });
      ctx.fillStyle = 'rgba(255,255,255,.6)'; for (let i = 0; i < 14; i++) ctx.fillRect(tx - 120 + R(i, 3) * 240, ty - 700 + R(i, F24(t)) * 500, 2, 120 + R(i, 4) * 200);
      tilger({ x: tx, y: ty, s: 1, f: -1, t, crouch: 0.3, armF: [2.6, 2.9], armB: [2.4, 2.9], feet: { b: [-40, 130], f: [50, 120] }, visor: 0.8 });
    }
  } else {
    const cr = 1 - eOut(seg(t, 1.1, 1.8));
    aura(tx, TY + 10, 120, 170, '#7a2cff', '#d9a0ff', t, seg(t, 1.3, 1.8) * 0.7, 7);
    const fl = t > 1.5 ? Math.max(0, 1 - (t - 1.5) / 0.35) : 0;
    tilger({ x: tx, y: TY, s: 1, f: -1, t, crouch: cr, armF: [lerp(0.35, 0.1, cr), lerp(0.2, -0.1, cr)], armB: [lerp(-0.35, 0.2, cr), lerp(-0.2, 0.3, cr)], visor: 1, flare: fl * 1.2 });
    ring(tx, GY, 1.0, t, 700, 0.7, '#ffffff', 0.14, 10);
    dust(tx, GY, 1.0, t, 150, 9, '#e6cfa4', '#b8946a', 1.6);
    debris(tx, GY, 1.0, t, 26, 5, 760, 'rock');
  }
  ctx.restore();
  flash(t, 1.0, 0.2, 0.9);
  nameCard(t, 1.42, 'DER TILGER', 'Was er berührt, wurde nie geschrieben.', 1, '#7a2cd8');
}

// 2 · 2,75–5,50  Ein goldener Punkt wird zum Schreiber
function shot2(t) {
  const c = { x: -160, y: lerp(40, 330, eIO(seg(t, 3.0, 5.1))), z: 1.0 };
  drawWorld(c, { t, men: 0.85 });
  ctx.save(); applyCam(c);
  aura(230, TY + 10, 120, 170, '#7a2cff', '#d9a0ff', t, 0.6, 7);
  tilger({ x: 230, y: TY, s: 1, f: -1, t, lean: -0.07, armF: [0.35, 0.2], armB: [-0.35, -0.2], visor: 1 });
  const px = -280, p0 = -60, ap = seg(t, 2.9, 3.35);
  const fallingLetters = n => {
    for (let i = 0; i < n; i++) {
      const life = ((t - 3.3) * 0.35 + R(i, 60)) % 1; if (t < 3.3) continue;
      glyph(px + (R(i, 61) - 0.5) * 520 + Math.sin(t * 2 + i) * 14, lerp(-250, 560, life), LET[i % 26], 10 + R(i, 62) * 12, t + i, (1 - life) * 0.8);
    }
  };
  if (t < 3.35) {
    lighter(() => {
      const r = 5 + 22 * ap; glowDot(px, p0, r * 4, '#ffcf5a', 1); circle(px, p0, r * 0.4); paint('#ffffff');
      ctx.strokeStyle = 'rgba(255,240,190,.9)'; ctx.lineWidth = 2; line(px - r * 6, p0, px + r * 6, p0); line(px, p0 - r * 6, px, p0 + r * 6);
    });
  } else {
    fallingLetters(46);
    const dk = eOut(seg(t, 3.35, 5.25)), y = lerp(p0, 330, dk);
    aura(px, y - 20, 90, 150, '#ffb02e', '#fff0b0', t, 0.45 * (1 - dk * 0.5), 2);
    schreiber({ x: px, y, s: 1, f: 1, t, armR: 0.28, foreR: 0.05, qa: 0.12, armL: -0.35, foreL: -0.6, flare: lerp(2.2, 1.1, dk), spin: t * 0.9, eye: 0.6 + 0.4 * dk });
    burst(px, p0, 150, 3.35, t, '#ffd23a', 0.25);
    ring(px, p0, 3.35, t, 260, 0.5, '#fff2c0', 1, 6);
  }
  ctx.restore();
  flash(t, 3.35, 0.16, 0.55, '#fff3c8');
  nameCard(t, 3.9, 'DER SCHREIBER', 'Was er schreibt, wird Welt.', -1, '#c9861c');
}

// 3 · 5,50–7,00  Nahaufnahmen, Blicke treffen sich
function tilgerFace(t, z, fl) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, 800);
  g.addColorStop(0, '#5b2a8a'); g.addColorStop(1, '#120820'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  radialLines(W / 2, H / 2, 120, 220, 'rgba(230,200,255,.55)', t, 3);
  tilger({ x: W / 2 + 10, y: H / 2 + 122 * z, s: z, f: -1, t, armF: [0.2, 0.1], armB: [-0.2, -0.1], visor: 1.3, flare: fl });
}
function schreiberFace(t, z, eye) {
  const g = ctx.createRadialGradient(W / 2, H / 2, 50, W / 2, H / 2, 800);
  g.addColorStop(0, '#f3b44a'); g.addColorStop(1, '#3a1d0c'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  radialLines(W / 2, H / 2, 120, 220, 'rgba(255,248,220,.7)', t, 4);
  schreiber({ x: W / 2, y: H / 2 + 96 * z, s: z, f: 1, t, armR: 0.3, armL: -0.3, spin: t * 1.2, eye, flare: 1 });
}
function shot3(t) {
  if (t < 6.15) {
    const k = seg(t, 5.5, 6.15);
    tilgerFace(t, lerp(3.9, 4.4, k), t > 5.78 ? Math.max(0, 1.6 - (t - 5.78) * 4) : 0);
  } else if (t < 6.8) {
    const k = seg(t, 6.15, 6.8);
    schreiberFace(t, lerp(4.0, 4.5, k), 1 + (t > 6.42 ? Math.max(0, 1.4 - (t - 6.42) * 3) : 0));
  } else {
    ctx.save(); path([[0, 0], [W * 0.56, 0], [W * 0.44, H], [0, H]]); ctx.clip();
    ctx.translate(-W * 0.24, 0); schreiberFace(t, 3.6, 1.6); ctx.restore();
    ctx.save(); path([[W * 0.56, 0], [W, 0], [W, H], [W * 0.44, H]]); ctx.clip();
    ctx.translate(W * 0.24, 0); tilgerFace(t, 3.4, 0.8); ctx.restore();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 10; line(W * 0.565, -10, W * 0.435, H + 10);
    ctx.strokeStyle = INK; ctx.lineWidth = 3; line(W * 0.565, -10, W * 0.435, H + 10);
  }
}

// 4 · 7,00–9,50  Angriff, Zeilensprung, Schlagabtausch am Himmel
const CLASH = [[8.35, -320, -40], [8.62, 260, -190], [8.9, -90, 130], [9.15, 390, 30], [9.38, 20, -130]];
function clashPos(t, who) {
  let prev = who ? [700, -380] : [-720, 280], pt = 8.15;
  for (let i = 0; i < CLASH.length; i++) {
    const [ct, cx, cy] = CLASH[i];
    if (t <= ct) {
      const k = eIO(seg(t, pt, ct)), mx = (prev[0] + cx) / 2, my = (prev[1] + cy) / 2;
      const dx = cx - prev[0], dy = cy - prev[1], L = Math.hypot(dx, dy) || 1, off = (who ? 1 : -1) * 150;
      const qx = mx - dy / L * off, qy = my + dx / L * off;
      return [(1 - k) * (1 - k) * prev[0] + 2 * (1 - k) * k * qx + k * k * cx, (1 - k) * (1 - k) * prev[1] + 2 * (1 - k) * k * qy + k * k * cy];
    }
    prev = [cx, cy]; pt = ct;
  }
  return prev;
}
function shot4(t) {
  if (t < 8.15) {
    const [sx, sy] = shakeAt(t, [[7.95, 26, 0.4], [7.58, 6, 0.2]]);
    const c = { x: lerp(40, -150, eIO(seg(t, 7.0, 7.7))), y: 320, z: 1.18, sx, sy };
    drawWorld(c, { t, men: 0.85 });
    ctx.save(); ctx.setTransform(SC, 0, 0, SC, 0, 0); streaks(t, 40, 'rgba(255,255,255,.55)', 1, 21); ctx.restore();
    ctx.save(); applyCam(c);
    // Tilger rennt an und schlägt ins Leere
    let tx, ty = TY, lean = 0.32, armF = [-0.7, -1.2], feet;
    const run = seg(t, 7.0, 7.58);
    if (t < 7.58) {
      tx = lerp(260, -150, eIn(run) * 0.6 + run * 0.4); ty = TY - Math.sin(Math.PI * run) * 40;
      const ph = t * 16; feet = { b: [-40 - 55 * Math.sin(ph), 146 - Math.max(0, Math.cos(ph)) * 34], f: [45 + 55 * Math.sin(ph), 146 - Math.max(0, -Math.cos(ph)) * 34] };
      if (t > 7.42) armF = [1.57, 1.57];
    } else {
      tx = lerp(-150, -200, eOut(seg(t, 7.58, 7.9))); armF = [1.6, 1.55]; feet = { b: [-70, 146], f: [70, 140] };
    }
    if (t < 7.95) {
      aura(tx, ty + 10, 120, 160, '#7a2cff', '#d9a0ff', t, 0.5, 7);
      tilger({ x: tx, y: ty, s: 1, f: -1, t, lean, armF, armB: [-0.6, -0.9], feet, visor: 1.2 });
    } else {
      const k = eOut(seg(t, 7.95, 8.15));
      tilger({ x: lerp(-200, -900, k), y: lerp(TY, TY - 360, k), s: 1, f: -1, t, lean: -0.9 * k, armF: [2.5, 2.8], armB: [2.4, 2.8], feet: { b: [-60, 120], f: [60, 110] }, visor: 1.4 });
    }
    // Schreiber: verschwindet (Zeilensprung) und erscheint hinter dem Tilger
    const sxp = -280, syp = 300;
    if (t < 7.58) {
      schreiber({ x: sxp, y: syp, s: 1, f: 1, t, armR: 0.5, foreR: 0.3, qa: 0.9, armL: -0.2, flare: 1.2 });
    } else if (t < 7.85) {
      const k = seg(t, 7.58, 7.8);
      for (let j = 0; j < 3; j++) schreiber({ x: sxp - j * 18 * k + (R(F24(t), j) - 0.5) * 10, y: syp, s: 1, f: 1, t, armR: 0.5, foreR: 0.3, qa: 0.9, flare: 1.2, alpha: (1 - k) * (0.6 - j * 0.18) });
      if (F12(t) % 2 === 0) { ctx.fillStyle = '#ffd24a'; ctx.fillRect(sxp - 4, syp - 150, 8, 280); lighter(() => glowDot(sxp, syp - 10, 90, '#ffcf4a', 0.6)); }
    } else {
      const k = seg(t, 7.85, 7.95), bx = lerp(-10, -60, eOut(k));
      lighter(() => glowDot(bx, 280, 120 * (1 - seg(t, 7.85, 8.0)), '#ffcf4a', 0.8));
      schreiber({ x: bx, y: 285, s: 1, f: -1, t, lean: 0.25, armR: 1.65, foreR: 1.6, qa: 1.6, armL: -0.6, flare: 1.8, nib: 1, eye: 1.4 });
      burst(-150, 290, 170, 7.95, t, '#ffd23a', 0.22);
      ring(-150, 290, 7.95, t, 300, 0.35);
    }
    ctx.restore();
    if (t >= 7.95 && t < 8.04) invert();
  } else {
    const [sx, sy] = shakeAt(t, CLASH.map(([ct]) => [ct, 10, 0.18]));
    const c = { x: 20, y: 110, z: 0.55, sx, sy };
    drawWorld(c, { t, men: 0.85 });
    ctx.save(); applyCam(c);
    for (const who of [0, 1]) {
      const p = clashPos(t, who), q = clashPos(t - 0.06, who), q2 = clashPos(t - 0.12, who);
      ctx.strokeStyle = who ? 'rgba(190,110,255,.75)' : 'rgba(255,214,110,.85)'; ctx.lineCap = 'round';
      ctx.lineWidth = 26; line(q2[0], q2[1], q[0], q[1]); ctx.lineWidth = 40; line(q[0], q[1], p[0], p[1]);
      lighter(() => glowDot(p[0], p[1], 120, who ? '#a04cff' : '#ffc23a', 0.7));
      const fdir = (p[0] - q[0]) >= 0 ? 1 : -1;
      if (who) tilger({ x: p[0], y: p[1] + 10, s: 0.34, f: fdir, t, lean: 0.4, armF: [1.6, 1.6], armB: [0.8, 0.4], feet: { b: [-60, 120], f: [60, 110] } });
      else schreiber({ x: p[0], y: p[1], s: 0.38, f: fdir, t, lean: 0.4, armR: 1.6, foreR: 1.6, qa: 1.6, flare: 2, nib: 1 });
    }
    for (const [ct, cx, cy] of CLASH) {
      burst(cx, cy, 210, ct, t, '#ffd23a', 0.2);
      ring(cx, cy, ct, t, 420, 0.35, '#ffffff', 1, 10);
      if (t > ct && t < ct + 0.25) sparks(cx, cy, 160, '#ffd86a', t, 10, ct * 10);
    }
    ctx.restore();
    for (const [ct] of CLASH) flash(t, ct, 0.08, 0.5);
  }
}

// 5 · 9,50–12,50  Buchstabenhagel
const HAIL = [...Array(96)].map((_, i) => ({ t0: 9.85 + i * 0.0175 + R(i, 90) * 0.01, ch: LET[(i * 11) % 26], s: 20 + R(i, 91) * 16, ox: (R(i, 92) - 0.5) * 90, oy: (R(i, 93) - 0.5) * 90, tx: (R(i, 94) - 0.5) * 120, ty: (R(i, 95) - 0.5) * 170, arc: (R(i, 96) - 0.5) * 220 }));
function shot5(t) {
  const hits = HAIL.filter(h => h.t0 + 0.36 < 11.25).map(h => [h.t0 + 0.36, 3, 0.1]);
  const [sx, sy] = shakeAt(t, hits.filter(([ht]) => Math.abs(ht - t) < 0.15));
  const c = { x: 0, y: 320, z: 1.0, r: -0.03, sx, sy };
  drawWorld(c, { t, men: 0.85 });
  ctx.save(); applyCam(c);
  const S = [-370, 300], T = [330, TY];
  const raise = eOut(seg(t, 9.5, 9.85));
  aura(S[0], S[1] - 20, 90, 150, '#ffb02e', '#fff0b0', t, 0.6, 2);
  schreiber({ x: S[0], y: S[1], s: 1, f: 1, t, armR: lerp(0.3, 1.85, raise), foreR: lerp(0.1, 1.7, raise), qa: lerp(0.2, 1.7, raise), armL: lerp(-0.2, 1.3, raise), foreL: lerp(-0.3, 1.5, raise), flare: 1.5, spin: t * (1 + 5 * raise), nib: raise, eye: 1.2 });
  // Der Tilger blockt, dann breitet er die Arme aus und radiert
  const spread = eOut(seg(t, 11.15, 11.4));
  const shield = seg(t, 11.15, 11.4) * (1 - seg(t, 12.2, 12.5));
  if (shield > 0) {
    lighter(() => { glowDot(T[0], T[1] - 20, 240 * shield, '#8a3cff', 0.5); });
    ctx.save(); ctx.globalAlpha = shield; ctx.strokeStyle = 'rgba(220,170,255,.9)'; ctx.lineWidth = 3; circle(T[0], T[1] - 20, 185); ctx.stroke();
    const f = F24(t); for (let i = 0; i < 120; i++) { const a = R(i, f) * TAU, d = 170 + R(i, f + 1) * 30; ctx.fillStyle = ['#000', '#fff', '#ff3fd6'][i % 3]; ctx.fillRect(T[0] + Math.cos(a) * d, T[1] - 20 + Math.sin(a) * d, 3 + R(i, f + 2) * 8, 2 + R(i, f + 3) * 3); }
    ctx.restore();
  }
  aura(T[0], T[1] + 10, 120, 165, '#7a2cff', '#d9a0ff', t, 0.5 + 0.4 * spread, 7);
  tilger({ x: T[0], y: T[1], s: 1, f: -1, t, crouch: 0.35 * (1 - spread), armF: [lerp(1.9, 2.4, spread), lerp(3.5, 2.0, spread)], armB: [lerp(1.3, -2.2, spread), lerp(2.6, -2.0, spread)], visor: 1 + spread, flare: spread * (1 - seg(t, 11.6, 12.2)) });
  // Buchstaben
  const sx0 = S[0] + 70, sy0 = S[1] - 110;
  for (const h of HAIL) {
    const a = (t - h.t0) / 0.36; if (a < 0) continue;
    const ex = T[0] + h.tx, ey = T[1] - 30 + h.ty, arrive = h.t0 + 0.36;
    if (a <= 1) {
      const x = lerp(sx0 + h.ox, ex, a), y = lerp(sy0 + h.oy, ey, a) - Math.sin(Math.PI * a) * h.arc * 0.5;
      const dShield = Math.hypot(x - T[0], y - (T[1] - 20));
      if (t > 11.15 && dShield < 190) {        // vom Tilger ausradiert
        const f = F24(t); for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#000'; ctx.fillRect(x + (R(i, f + h.t0 * 99) - 0.5) * 26, y + (R(i + 7, f) - 0.5) * 20, 4, 3); }
        continue;
      }
      const px = lerp(sx0 + h.ox, ex, a - 0.08), py = lerp(sy0 + h.oy, ey, a - 0.08) - Math.sin(Math.PI * Math.max(0, a - 0.08)) * h.arc * 0.5;
      ctx.strokeStyle = 'rgba(255,215,110,.55)'; ctx.lineWidth = h.s * 0.35; ctx.lineCap = 'round'; line(px, py, x, y);
      glyph(x, y, h.ch, h.s, a * 3, 1);
    } else if (arrive < 11.25) {
      fireball(ex, ey, (t - arrive) / 0.55, 34 + h.s * 0.6, h.t0 * 1000);
      burst(ex, ey, 46, arrive, t, '#ffd23a', 0.1);
    }
  }
  const smoke = seg(t, 10.9, 11.3) * (1 - seg(t, 11.5, 12.3));
  if (smoke > 0) {
    ctx.save(); ctx.globalAlpha = smoke * 0.92;
    const spread = 1 + 0.8 * seg(t, 11.3, 12.3);
    for (let j = 0; j < 16; j++) {
      const a = R(j, 71) * TAU, d = Math.sqrt(R(j, 72)) * 110 * spread, r = (50 + R(j, 70) * 45) * (0.8 + 0.3 * spread);
      const x = T[0] + Math.cos(a) * d, y = T[1] - 40 + Math.sin(a) * d * 1.2 - seg(t, 11.0, 12.3) * 40;
      circle(x, y + 8, r); paint('#6d5d66'); circle(x - 6, y - 5, r * 0.8); paint('#8d7c84');
    }
    ctx.restore();
  }
  ctx.restore();
}

// 6 · 12,50–15,50  Radierwelle – die Welt wird zu leerem Papier
function eraseFront(t) { return 330 - 3300 * Math.pow(seg(t, 13.1, 14.0), 1.6); }
function shot6(t) {
  if (t < 13.1) {
    const [sx, sy] = shakeAt(t, [[12.85, 22, 0.4]]);
    const c = { x: 290, y: 320, z: 1.55, sx, sy };
    drawWorld(c, { t, men: 0.95 });
    ctx.save(); applyCam(c);
    const clap = eIn(seg(t, 12.7, 12.85));
    aura(330, TY + 10, 120, 170, '#7a2cff', '#d9a0ff', t, 0.9, 7);
    tilger({ x: 330, y: TY, s: 1, f: -1, t, crouch: 0.2, armF: [lerp(2.3, 1.55, clap), lerp(2.0, 1.6, clap)], armB: [lerp(-2.2, 1.45, clap), lerp(-2.0, 1.6, clap)], visor: 1.6, flare: clap });
    if (t > 12.85) {
      const f = F24(t); ctx.save(); ctx.globalAlpha = 1 - seg(t, 12.85, 13.1);
      for (let i = 0; i < 160; i++) { const a = R(i, f) * TAU, d = R(i, f + 1) * 260 * seg(t, 12.85, 13.0); ctx.fillStyle = ['#000', '#fff', '#ff3fd6'][i % 3]; ctx.fillRect(210 + Math.cos(a) * d, 300 + Math.sin(a) * d, 3 + R(i, f + 2) * 12, 3); }
      ctx.restore();
      ring(210, 300, 12.85, t, 400, 0.3, '#e9c2ff', 1, 10);
    }
    ctx.restore();
    flash(t, 12.85, 0.12, 0.6, '#e4b8ff');
  } else if (t < 14.1) {
    const fx = eraseFront(t);
    const [sx, sy] = shakeAt(t, [[13.1, 8, 1.0], [13.44, 18, 0.3], [13.75, 30, 0.45]]);
    const c = { x: lerp(60, -400, eIO(seg(t, 13.1, 13.95))), y: 330, z: 0.95, sx, sy };
    drawWorld(c, { t, men: 0.95, fx });
    ctx.save(); applyCam(c);
    aura(330, TY + 10, 120, 170, '#7a2cff', '#d9a0ff', t, 0.8, 7);
    tilger({ x: 330, y: TY, s: 1, f: -1, t, crouch: 0.2, armF: [1.55, 1.6], armB: [1.45, 1.6], visor: 1.4 });
    const hit = 13.44, k = seg(t, hit, 13.75);
    let x = -370, y = 300, lean = 0, hb = 0;
    if (t > hit) { x = lerp(-370, -680, eOut(k)); y = lerp(300, GY - 40, eIn(k)); lean = -1.4 * eOut(k); hb = seg(t, hit, 13.9); }
    if (t < 13.75) schreiber({ x, y, s: 1, f: 1, t, lean, armR: t < hit ? 1.6 : 2.5, foreR: t < hit ? 3.0 : 2.8, qa: t < hit ? 3.1 : 2.6, armL: t < hit ? 1.4 : -2.4, foreL: t < hit ? 2.6 : -2.6, flare: 2, hb, dmg: t > hit ? 1 : 0, eye: 1 });
    else {
      schreiber({ x: -700, y: GY - 34, s: 1, f: 1, t, lean: -1.45, armR: 2.6, foreR: 2.4, armL: -2.0, foreL: -1.6, flare: 0.4, hb: 1, dmg: 1, eye: 0.7 });
      dust(-690, GY, 13.75, t, 140, 31, '#f4efe2', '#c9c0ae', 1.0);
      debris(-690, GY, 13.75, t, 30, 33, 650, 'paper');
    }
    burst(-370, 300, 150, hit, t, '#c98cff', 0.18);
    ctx.restore();
    if (t >= 13.75 && t < 13.83) invert();
  } else {
    // Stille: Nahaufnahme der gesprungenen Maske im leeren Papier
    const k = seg(t, 14.1, 15.5), z = lerp(2.9, 3.4, eIO(k));
    const hx = -700 + 95 * Math.sin(1.45) * -1, hy = GY - 34 - 95 * Math.cos(1.45);
    const c = { x: hx + 20, y: hy + 10, z };
    drawWorld(c, { t, men: 0.95, fx: -1e5 });
    ctx.save(); applyCam(c);
    for (let i = 0; i < 14; i++) {
      const life = ((t - 14.1) * 0.25 + R(i, 120)) % 1;
      ctx.save(); ctx.translate(hx - 200 + R(i, 121) * 400, hy - 160 + life * 330); ctx.rotate(life * 6 + i);
      path([[-7, -4], [6, -6], [8, 4], [-5, 6]]); paint('#f7f3ea', '#8a8478', 1); ctx.restore();
    }
    let eye = 0.7;
    if (t > 14.35) eye = (F24(t) % 3 === 0 ? 0.5 : 0.2) * (1 - seg(t, 14.4, 14.8));
    if (t > 15.25) eye = seg(t, 15.25, 15.5) * 0.9;
    schreiber({ x: -700, y: GY - 34, s: 1, f: 1, t, lean: -1.45, armR: 2.6, foreR: 2.4, armL: -2.0, foreL: -1.6, flare: 0.2, hb: 1, dmg: 1, eye, kin: seg(t, 15.15, 15.5) * 0.4 });
    if (t > 15.12) {
      const gk = seg(t, 15.12, 15.3), gx = hx + 2, gy = hy + 4;
      lighter(() => { glowDot(gx, gy, 18 * gk, '#ffd04a', 1); ctx.strokeStyle = rgba('#fff2c0', gk); ctx.lineWidth = 1.2; line(gx - 16 * gk, gy, gx + 16 * gk, gy); line(gx, gy - 16 * gk, gx, gy + 16 * gk); });
    }
    ctx.restore();
  }
}

// 7 · 15,50–19,00  Kintsugi – was bricht, wird Gold
const FLOATERS = [...Array(26)].map((_, i) => ({ x: (R(i, 140) - 0.5) * 520, y0: GY - R(i, 141) * 20, sp: 40 + R(i, 142) * 90, s: 5 + R(i, 143) * 11, paper: i % 3 !== 0 }));
function shot7(t) {
  const burstT = 17.2;
  const rumble = [];
  for (let i = 0; i < 14; i++) rumble.push([15.8 + i * 0.1, 3 + i * 0.9, 0.15]);
  const [sx, sy] = shakeAt(t, [...rumble, [burstT, 34, 0.9]]);
  const c = { x: -660, y: lerp(400, 300, eIO(seg(t, 15.5, 17.4))), z: lerp(1.4, 1.02, eIO(seg(t, 15.5, 18.6))), sx, sy };
  const rr = t < burstT ? 0 : 1800 * Math.pow(seg(t, burstT + 0.05, 18.3), 1.2);
  drawWorld(c, { t, men: 0.95 * (1 - seg(t, burstT, 18.2)), gold: 0.65 * seg(t, burstT, 18.2), fx: -1e5, rc: { x: -660, y: 300, r: rr } });
  ctx.save(); applyCam(c);
  const kin = seg(t, 15.8, burstT);
  groundCracks(-660, GY, eOut(seg(t, 15.9, 16.6)), '#ffc23a', 4);
  // aufstehen, dann Kraft sammeln
  const up = eIO(seg(t, 15.5, 16.15));
  const x = lerp(-700, -660, up), y = lerp(GY - 34, GY - 140, up) - 30 * eOut(seg(t, 16.2, 17.2)) - 12 * seg(t, burstT, 19);
  const spread = eOut(seg(t, 16.15, 16.6));
  const auraK = t < burstT ? kin * 0.7 : 1.35 + 0.08 * Math.sin(t * 20);
  aura(x, y - 20, 95, 155, '#ffb02e', '#fff3b8', t, auraK, 2);
  for (const fl of FLOATERS) {
    const dt = t - 16.0; if (dt < 0) continue;
    const fy = fl.y0 - dt * fl.sp * (t > burstT ? 2.2 : 1) - Math.sin(dt * 3 + fl.x) * 6;
    ctx.save(); ctx.translate(x + fl.x, fy); ctx.rotate(dt * (R(fl.x | 0, 3) - 0.5) * 3);
    path([[-fl.s, -fl.s * 0.6], [fl.s * 0.8, -fl.s * 0.8], [fl.s, fl.s * 0.5], [-fl.s * 0.6, fl.s * 0.8]]);
    paint(fl.paper ? '#f6f2e8' : '#a5714a', fl.paper ? '#8a8478' : INK, 1.6); ctx.restore();
  }
  const hb = t < 16.4 ? 1 : 1 - eIO(seg(t, 16.4, burstT));
  const eye = lerp(0.9, 1.0, kin) + (t > burstT ? 0.9 : 0);
  schreiber({ x, y, s: 1, f: 1, t, lean: lerp(-1.4, 0, up) - 0.1 * spread, armR: lerp(2.4, 0.95, up) + 0.0 * spread, foreR: lerp(2.2, 0.75, up), armL: lerp(-2.0, -0.95, up), foreL: lerp(-1.6, -0.75, up), qa: lerp(2.6, 0.5, up), flare: 1 + 1.6 * kin + (t > burstT ? 0.8 : 0), hb, kin, spin: t * (1 + 6 * kin), eye, dmg: 1, nib: kin });
  if (t > 16.6) sparks(x, y - 20, 150 + 40 * (t > burstT ? 1 : 0), '#ffd04a', t, t > burstT ? 12 : 5, 300);
  ring(x, y, burstT, t, 900, 0.7, '#fff4c4', 0.55, 14);
  ring(x, y, burstT + 0.12, t, 600, 0.6, '#ffd060', 0.55, 8);
  ctx.restore();
  flash(t, burstT, 0.3, 1, '#fff8e0');
}

// 8 · 19,00–21,50  Federstrich
function shot8(t) {
  const cutT = 19.78, popT = 20.6;
  const [sx, sy] = shakeAt(t, [[19.1, 4, 0.15], [19.35, 4, 0.15], [19.6, 4, 0.15], [popT, 30, 0.6]]);
  const c = { x: -90, y: 330, z: 1.0, sx, sy };
  const stop = t > 19.8 && t < popT;
  drawWorld(c, { t: stop ? 19.8 : t, gold: 0.65 });
  if (stop) desaturate(1);
  ctx.save(); applyCam(c);
  // Tilger rennt an, erstarrt, dann bricht der Schnitt auf
  const run = seg(t, 19.0, cutT);
  let tx = lerp(300, -40, run), lean = 0.32, armF = [-0.6, -1.1], armB = [-0.6, -0.9];
  const tt = Math.min(t, 19.8);
  let feet = { b: [-40 - 55 * Math.sin(tt * 14), 146 - Math.max(0, Math.cos(tt * 14)) * 34], f: [45 + 55 * Math.sin(tt * 14), 146 - Math.max(0, -Math.cos(tt * 14)) * 34] };
  let cut = 0, vis = 1.3, fl = 0, auraK = 0.6;
  if (t > cutT) cut = t < popT ? 0.35 : Math.max(0, 1.4 - (t - popT) * 1.5);
  if (t > popT) {
    const k = eOut(seg(t, popT, 21.0)); tx = lerp(-40, 40, k); lean = lerp(0.3, -0.35, k); feet = { b: [-70, 146], f: [60, 146] };
    armF = [lerp(-0.6, 2.6, k), lerp(-1.1, 3.0, k)]; armB = [lerp(-0.6, -2.6, k), lerp(-0.9, -3.0, k)];
    vis = 2; fl = 1.3 * seg(t, 20.8, 21.0); auraK = 0.6 + 0.7 * seg(t, 20.7, 21.0);
  }
  let ty = TY;
  if (t > 21.15) ty = TY - 900 * eIn(seg(t, 21.15, 21.5));
  if (!stop) aura(tx, ty + 10, 125, 170, '#7a2cff', '#d9a0ff', t, auraK, 7);
  tilger({ x: tx, y: ty, s: 1, f: -1, t: stop ? 19.8 : t, lean, armF, armB, feet, visor: vis, flare: fl, cut });
  if (t > popT) {
    debris(tx, TY - 40, popT, t, 34, 77, 800, 'paper');
    for (let i = 0; i < 26; i++) { const dt = t - popT, a = R(i, 80) * TAU; glyph(tx + Math.cos(a) * dt * 420, TY - 40 + Math.sin(a) * dt * 300 + dt * dt * 200, LET[i], 18, dt * 5, clamp(1 - dt * 1.2), '#ffcf4a'); }
    burst(tx, TY - 50, 260, popT, t, '#ffd23a', 0.25);
  }
  // Schreiber
  if (t < 19.74) {
    aura(-450, 300, 90, 150, '#ffb02e', '#fff3b8', t, 0.55, 2);
    schreiber({ x: -450, y: 320, s: 1, f: 1, t, armR: 0.5, foreR: 0.4, qa: 0.6, armL: -0.3, flare: 1.3, kin: 0.7, eye: 1.4 });
  } else if (t < 19.84) {
    schreiber({ x: -450, y: 320, s: 1, f: 1, t, armR: 0.5, foreR: 0.4, qa: 0.6, kin: 0.7, flare: 1.3, alpha: 1 - seg(t, 19.74, 19.84) });
  }
  if (t > cutT) {
    const a = 1 - seg(t, 19.82, 20.2) * 0.85;
    lighter(() => { ctx.strokeStyle = rgba('#ffd04a', 0.6 * a); ctx.lineWidth = 26 * a + 4; line(-1100, 250, 1100, 380); });
    ctx.strokeStyle = rgba('#fffbe8', Math.max(0.35, a)); ctx.lineWidth = 4 * a + 1.5; line(-1100, 250, 1100, 380);
    const f = t > 20.9 ? -1 : 1;
    schreiber({ x: 360, y: 320, s: 1, f, t: stop ? 19.85 : t, lean: f > 0 ? 0.12 : 0, armR: f > 0 ? 1.5 : 0.5, foreR: f > 0 ? 1.5 : 0.4, qa: f > 0 ? 1.6 : 0.6, armL: -0.4, flare: stop ? 2.4 : 1.4, kin: 0.7, eye: 1.4, nib: stop ? 1 : 0.3 });
  }
  ctx.restore();
  if (t > cutT && t < cutT + 0.07) flash(t, cutT, 0.07, 0.85);
  if (t >= popT && t < popT + 0.08) invert();
  if (stop) {
    const a = t - 19.95;
    if (a > 0 && a < 0.9) {
      ctx.save(); ctx.globalAlpha = clamp(a / 0.15) * clamp((0.9 - a) / 0.15);
      ctx.font = '700 70px Cinzel'; ctx.letterSpacing = '18px'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.strokeStyle = INK; ctx.lineWidth = 9; ctx.strokeText('FEDERSTRICH.', W / 2, H * 0.18); ctx.fillStyle = '#fffaf0'; ctx.fillText('FEDERSTRICH.', W / 2, H * 0.18);
      ctx.restore();
    }
  }
}

// 9 · 21,50–26,20  Strahlenduell: Schlusspunkt gegen Totallöschung
const S9 = [-430, 260], T9 = [430, 230];
function clashX(t) {
  if (t < 23.78) return 0;
  if (t < 25.0) return lerp(0, -190, eIO(seg(t, 23.78, 24.9))) + Math.sin(t * 31) * 9;
  return lerp(-190, T9[0] - 70, eIn(seg(t, 25.0, 26.12)));
}
function shot9(t) {
  let cx = 0, cy = 260, z = 0.85;
  if (t > 22.25 && t < 22.88) { const k = eIO(seg(t, 22.25, 22.45)); cx = lerp(0, 290, k); cy = lerp(260, 230, k); z = lerp(0.85, 1.3, k); }
  else if (t >= 22.88 && t < 23.5) { const k = eIO(seg(t, 22.88, 23.05)); cx = lerp(290, -290, k); cy = 250; z = 1.3; }
  else if (t >= 23.5 && t < 23.8) { const k = eIO(seg(t, 23.5, 23.7)); cx = lerp(-290, 0, k); z = lerp(1.3, 0.85, k); }
  else if (t >= 23.8 && t < 24.45) { cx = clashX(t); cy = 245; z = 1.55; }
  else if (t >= 24.45) { cx = lerp(0, 120, seg(t, 25.0, 26.2)); z = lerp(0.85, 0.95, seg(t, 25.0, 26.2)); }
  const quake = [];
  if (t > 23.75) for (let i = 0; i < 26; i++) quake.push([23.75 + i * 0.1, t > 25 ? 12 : 7, 0.14]);
  const [sx, sy] = shakeAt(t, [...quake, [23.6, 14, 0.3]]);
  const c = { x: cx, y: cy, z, sx, sy };
  drawWorld(c, { t, gold: 0.65, men: 0.3 });
  ctx.save(); applyCam(c);
  // Positionen
  const sy0 = lerp(330, S9[1], eOut(seg(t, 21.5, 22.0)));
  const ty0 = t < 22.1 ? lerp(-420, T9[1], eOut(seg(t, 21.5, 22.1))) : T9[1];
  const tCharge = seg(t, 22.3, 23.55), sCharge = seg(t, 22.95, 23.55);
  const B = [T9[0] - 132, ty0 - 40], D = [S9[0] + 120, sy0 - 52];
  const surge = seg(t, 25.0, 25.25);
  const fireT = 23.6, head = eIn(seg(t, fireT, 23.78));
  // Tilger
  aura(T9[0], ty0 + 10, 125, 170, '#7a2cff', '#d9a0ff', t, 0.7 + 0.5 * tCharge, 7);
  tilger({ x: T9[0], y: ty0, s: 1, f: -1, t, lean: t > fireT ? -0.08 - 0.15 * surge : 0.05, armF: [1.45, 1.5], armB: [1.35, 1.65], feet: { b: [-55, 128], f: [62, 116] }, visor: 1.4 + tCharge, flare: t > 25.6 ? 0.8 : 0 });
  // Schreiber
  const auraS = t < 25.0 ? 0.6 + 0.4 * sCharge : 1.6 + 0.1 * Math.sin(t * 25);
  aura(S9[0], sy0 - 20, 95, 155, '#ffb02e', '#fff3b8', t, auraS, 2);
  const lift = eOut(seg(t, 22.95, 23.15));
  schreiber({ x: S9[0], y: sy0, s: 1, f: 1, t, lean: t > fireT ? 0.1 + 0.1 * surge : 0, armR: lerp(0.5, 1.75, lift), foreR: lerp(0.4, 1.95, lift), qa: lerp(0.6, 1.95, lift), armL: lerp(-0.3, 1.2, lift), foreL: lerp(-0.4, 1.5, lift), flare: 1.4 + surge, kin: 0.7 + 0.3 * surge, eye: 1.3 + surge, spin: t * (2 + 4 * surge), nib: lift });
  if (t > 25.0) sparks(S9[0], sy0 - 20, 170, '#ffd04a', t, 10, 500);
  // Ladungen
  if (t > 22.3 && t < 26.2) orb(B[0], B[1], 55 * eOut(tCharge) * (t > fireT ? 0.9 : 1), '#9a3cff', '#e0b0ff', t, 41);
  if (t > 22.95 && t < 26.2) {
    orb(D[0], D[1], 50 * eOut(sCharge) * (1 + 0.4 * surge), '#ffb52e', '#fff0a0', t, 42);
    for (let i = 0; i < 16 && t < fireT; i++) { const a = i / 16 * TAU + t * 4, d = 150 * (1 - ((t * 2 + i / 16) % 1)); glyph(D[0] + Math.cos(a) * d, D[1] + Math.sin(a) * d, LET[i], 16, a, 0.9); }
  }
  // Strahlen
  if (t > fireT && t < 26.4) {
    const fade = 1 - seg(t, 26.15, 26.4);
    const xc = t < 23.78 ? lerp(B[0], 0, head) : clashX(t);
    const xs = t < 23.78 ? lerp(D[0], 0, head) : clashX(t);
    const yAt = x => lerp(D[1], B[1], (x - D[0]) / (B[0] - D[0]));
    ctx.save(); ctx.globalAlpha = fade;
    if (t < 26.12) beam(B[0], B[1], xc, yAt(xc), 44, '#8a2cff', '#f0d0ff', t, 1);
    beam(D[0], D[1], xs, yAt(xs), 36 + 34 * surge, '#ffb02e', '#fff6d0', t, 2);
    if (t > 25.0) for (let i = 0; i < 14; i++) { const k = ((t * 2.2 + i / 14) % 1), x = lerp(D[0], xs, k); glyph(x, yAt(x) + Math.sin(k * 20 + i) * 18, LET[(i * 3) % 26], 18, k * 8, 0.9); }
    if (t >= 23.78 && t < 26.12) {
      const px = clashX(t), py = yAt(px);
      orb(px, py, 70 + 10 * Math.sin(t * 40), '#ffd8ff', '#ffffff', t, 43);
      sparks(px, py, 200, t > 25 ? '#ffd04a' : '#d6a0ff', t, 12, 44);
      for (let i = 0; i < 12; i++) ring(px, py, 23.78 + i * 0.2, t, 260, 0.35, i % 2 ? '#ffe9a0' : '#e8c0ff', 1, 6);
      const f = F24(t);
      for (let i = 0; i < 30; i++) { const a = R(i, f) * TAU, d = 60 + R(i, f + 1) * 190; ctx.fillStyle = i % 2 ? '#fff4c0' : '#e8c8ff'; ctx.fillRect(px + Math.cos(a) * d, py + Math.sin(a) * d, 4, 4); }
    }
    ctx.restore();
  }
  ctx.restore();
  flash(t, fireT, 0.1, 0.45);
  flash(t, 25.0, 0.12, 0.5, '#fff3c0');
  // Zwischenschnitt: Maske im Kampf
  if (t > 24.45 && t < 24.95) {
    const k = seg(t, 24.45, 24.95);
    const P = [[W * 0.06, H * 0.1], [W * 0.5, H * 0.04], [W * 0.46, H * 0.62], [W * 0.02, H * 0.68]];
    ctx.save(); const off = (1 - eOut(seg(t, 24.45, 24.55))) * -700; ctx.translate(off, 0);
    path(P); ctx.save(); ctx.clip();
    const g = ctx.createRadialGradient(W * 0.26, H * 0.36, 20, W * 0.26, H * 0.36, 500); g.addColorStop(0, '#ffd36a'); g.addColorStop(1, '#5a2a08');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    radialLines(W * 0.26, H * 0.36, 90, 130, 'rgba(255,250,225,.75)', t, 9);
    schreiber({ x: W * 0.26 + (R(F24(t), 3) - 0.5) * 8, y: H * 0.36 + 96 * 3.1, s: 3.1, f: 1, t, kin: 1, eye: 2 + k, spin: t * 4, flare: 2, dmg: 1 });
    ctx.restore(); path(P); paint(null, '#ffffff', 10); path(P); paint(null, INK, 3);
    ctx.restore();
  }
}

// 10 · 26,20–28,20  Die Explosion
function shot10(t) {
  const [sx, sy] = shakeAt(t, [[26.15, 40, 1.3]]);
  const c = { x: 120, y: 250, z: 0.78, sx, sy };
  drawWorld(c, { t, gold: 0.8 });
  ctx.save(); applyCam(c);
  const E = [T9[0], T9[1] - 30], ek = eOut(seg(t, 26.15, 27.0)), fade = 1 - eIn(seg(t, 26.9, 27.55));
  if (fade > 0) {
    lighter(() => {
      glowDot(E[0], E[1], 1200 * ek, '#ffb54a', 0.75 * fade);
      const g = ctx.createRadialGradient(E[0], E[1], 0, E[0], E[1], 760 * ek);
      g.addColorStop(0, rgba('#ffffff', fade)); g.addColorStop(0.6, rgba('#fff3c0', fade)); g.addColorStop(0.92, rgba('#ffc040', fade * 0.9)); g.addColorStop(1, rgba('#ff8a20', 0));
      circle(E[0], E[1], 760 * ek); ctx.fillStyle = g; ctx.fill();
    });
    ctx.save(); ctx.globalAlpha = fade; circle(E[0], E[1], 700 * ek); paint(null, '#ffffff', 8); ctx.restore();
  }
  ring(E[0], E[1], 26.2, t, 1500, 1.0, '#fff8e0', 1, 18);
  ring(E[0], GY, 26.3, t, 2200, 1.2, '#ffe6b0', 0.08, 14);
  // Der Tilger zerfällt zu Buchstaben, die golden aufsteigen
  for (let i = 0; i < 90; i++) {
    const dt = t - 26.5; if (dt < 0) break;
    const a = R(i, 300) * TAU, sp = 120 + R(i, 301) * 380;
    const x = E[0] + Math.cos(a) * sp * eOut(clamp(dt / 1.5)), y = E[1] + Math.sin(a) * sp * 0.7 * eOut(clamp(dt / 1.5)) - dt * dt * 60;
    const k = clamp(dt / 0.9), al = clamp(1 - (dt - 0.6) / 1.1);
    if (al <= 0) continue;
    ctx.save(); ctx.globalAlpha = al; ctx.font = '700 30px Cinzel'; ctx.textAlign = 'center';
    ctx.translate(x, y); ctx.rotate(dt * 3 * (R(i, 302) - 0.5));
    if (k < 1) { ctx.fillStyle = css(mixA([20, 12, 30], [255, 214, 100], k)); ctx.fillText(LET[i % 26], 0, 0); }
    else glyph(0, 0, LET[i % 26], 30, 0, 1);
    ctx.restore();
  }
  // Schreiber steht im Druckwind
  const calm = seg(t, 26.6, 27.8);
  aura(S9[0], S9[1] - 20, 95, 155, '#ffb02e', '#fff3b8', t, lerp(1.4, 0.3, calm), 2);
  schreiber({ x: S9[0], y: S9[1], s: 1, f: 1, t, lean: lerp(-0.15, 0, calm), armR: lerp(1.75, 0.4, calm), foreR: lerp(1.95, 0.3, calm), qa: lerp(1.95, 0.4, calm), armL: lerp(1.2, -0.3, calm), foreL: lerp(1.5, -0.4, calm), flare: lerp(2.6, 1.2, calm), kin: 0.85, eye: lerp(2.0, 1.0, calm), spin: t * 1.5 });
  ctx.restore();
  flash(t, 26.12, 0.55, 1);
}

// 11 · 28,20–30,00  Fortsetzung folgt
function shot11(t) {
  const c = { x: -260, y: 300, z: lerp(1.0, 1.16, eIO(seg(t, 28.2, 30))) };
  drawWorld(c, { t, gold: 1 });
  ctx.save(); applyCam(c);
  for (let i = 0; i < 40; i++) {
    const life = ((t - 28.2) * 0.22 + R(i, 400)) % 1;
    glyph(-700 + R(i, 401) * 1100, lerp(560, -120, life), LET[(i * 5) % 26], 9 + R(i, 402) * 8, t + i, Math.sin(Math.PI * life) * 0.7);
  }
  const wr = seg(t, 28.6, 29.45), raise = eOut(seg(t, 28.45, 28.7));
  const text = 'Fortsetzung folgt …';
  ctx.font = 'italic 600 54px Cormorant'; ctx.textBaseline = 'middle';
  const n = Math.floor(text.length * wr), shown = text.slice(0, n), tw = ctx.measureText(shown).width;
  const tx = -150, ty = 175;
  const nibX = tx + tw, nibY = ty + 10;
  schreiber({ x: -330, y: 300, s: 1, f: 1, t, armR: lerp(0.3, 2.0, raise) + (wr > 0 && wr < 1 ? Math.sin(t * 30) * 0.05 : 0), foreR: lerp(0.2, 2.35, raise), qa: lerp(0.3, 2.3, raise), armL: -0.3, flare: 1.1, kin: 0.6, eye: 1, spin: t * 0.5, nib: wr > 0 && wr < 1 ? 1 : 0 });
  lighter(() => { ctx.save(); ctx.fillStyle = 'rgba(255,190,80,.55)'; ctx.font = ctx.font; ctx.shadowColor = '#ffb040'; ctx.shadowBlur = 18; ctx.fillText(shown, tx, ty); ctx.restore(); });
  ctx.fillStyle = '#fff3cc'; ctx.fillText(shown, tx, ty);
  if (wr > 0 && wr < 1) lighter(() => glowDot(nibX, nibY, 26, '#ffd85a', 1));
  ctx.restore();
  const fade = seg(t, 29.45, 29.95);
  if (fade > 0) { ctx.save(); ctx.globalAlpha = fade; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H); ctx.restore(); }
}

// ---------------------------------------------------------------- Bildrahmen
function makeGrain() {
  grain = document.createElement('canvas'); grain.width = grain.height = 256;
  const g = grain.getContext('2d'), d = g.createImageData(256, 256);
  for (let i = 0; i < d.data.length; i += 4) { const v = Math.floor(R(i, 999) * 255); d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 22; }
  g.putImageData(d, 0, 0);
}
function overlays(t) {
  for (const c of CALLOUTS) callout(t, c);
  const v = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
  v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.42)');
  ctx.fillStyle = v; ctx.fillRect(0, 0, W, H);
  const f = F24(t);
  ctx.save(); ctx.translate(-(R(f, 1) * 256), -(R(f, 2) * 256)); ctx.fillStyle = ctx.createPattern(grain, 'repeat'); ctx.fillRect(0, 0, W + 256, H + 256); ctx.restore();
}

const SHOTS = [[0, shot1], [2.75, shot2], [5.5, shot3], [7.0, shot4], [9.5, shot5], [12.5, shot6], [15.5, shot7], [19.0, shot8], [21.5, shot9], [26.2, shot10], [28.2, shot11]];
function drawFrame(t) {
  ctx.setTransform(SC, 0, 0, SC, 0, 0);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over'; ctx.letterSpacing = '0px';
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  let fn = shot1;
  for (const [t0, s] of SHOTS) if (t >= t0) fn = s;
  ctx.save(); fn(t); ctx.restore();
  ctx.save(); ctx.letterSpacing = '0px'; overlays(t); ctx.restore();
}
function init(canvas) { ctx = canvas.getContext('2d'); SC = canvas.width / W; makeGrain(); }
window.KAMPF = { init, drawFrame, DUR };
