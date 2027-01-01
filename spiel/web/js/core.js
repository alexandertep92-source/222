'use strict';
// Arschhero – Hilfsfunktionen, Gelände, Geometrie und Speicher (Ton: audio.js).

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function angleDiff(a, b) {
  let d = (b - a) % TAU;
  if (d > Math.PI) d -= TAU;
  if (d < -Math.PI) d += TAU;
  return d;
}
function weightedPick(items, weightOf) {
  let total = 0;
  for (const it of items) total += weightOf(it);
  if (total <= 0) return null;
  let r = Math.random() * total;
  for (const it of items) {
    r -= weightOf(it);
    if (r <= 0) return it;
  }
  return items[items.length - 1];
}
function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec));
  const m = Math.floor(sec / 60), s = sec % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}
function fmtNum(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.', ',') + ' Mio.';
  if (n >= 1e4) return Math.round(n / 1e3) + 'k';
  return String(Math.round(n));
}
function fmtPct(v) { return `${Math.round(v * 100)} %`; }

// Deterministischer Zufall, damit die Welt immer gleich aussieht.
function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- Gelände ----------
// Sanfte Hügel, flache Lichtung in der Mitte, Gebirge am Rand.
// Bodenform der Karte; setMap (world.js) setzt sie aus MAP_LOOKS (maps.js). Ohne eigene Wellen (own) sind
// es die Grünen Hügel. own: 19 Zahlen (vier Wellen und eine Grundhöhe, siehe unten), rim: Höhe des
// Randwalls, wave: wie stark seine Höhe schwankt, peak: Gipfel auf dem Randwall, lake: wie tief Teiche werden (Anteil; Frostgipfel fast 0, dort
// läuft man auf dem Eis). Um die Mitte (Podest, Menü, Start) ist der Boden auf jeder Karte genau wie auf den
// Grünen Hügeln.
const GROUND = { own: null, rim: 20, wave: 0, peak: 0, lake: 0.3 };
function groundHeight(x, z) {
  let h = Math.sin(x * 0.045) * Math.cos(z * 0.05) * 2.4
    + Math.sin(x * 0.11 + 1.3) * Math.sin(z * 0.09 + 0.7) * 1.1
    + Math.sin((x + z) * 0.024) * 1.6
    + Math.cos(x * 0.021 - z * 0.033) * 1.4;
  const d = Math.hypot(x, z);
  h *= 0.25 + 0.75 * smoothstep(5, 26, d);
  const w = GROUND.own;
  if (w !== null && d > 8) {
    const o = w[0] * Math.sin(x * w[1] + w[2]) * Math.cos(z * w[3] + w[4])
      + w[5] * Math.sin(x * w[6] + w[7]) * Math.sin(z * w[8] + w[9])
      + w[10] * Math.sin(x * w[11] + z * w[12] + w[13])
      + w[14] * Math.cos(x * w[15] - z * w[16] + w[17]) + w[18];
    h += (o - h) * smoothstep(8, 24, d);
  }
  const e = Math.max(Math.abs(x), Math.abs(z));
  const rim = smoothstep(CONFIG.MAP_HALF - 2, CONFIG.MAP_HALF + 30, e);
  h += rim * GROUND.rim;
  // Kuppen und Sättel, damit der Randwall nicht wie eine Mauer aussieht (in Reichweite der Spielfigur unter 5 cm,
  // darum fehlt das in groundH für die Grafikkarte)
  if (GROUND.wave !== 0 && rim > 0) h += rim * rim * GROUND.wave * (Math.sin(x * 0.043 + Math.sin(z * 0.027) * 1.9) + Math.sin(z * 0.039 + Math.sin(x * 0.031 + 0.8) * 1.7)) * 0.5;
  // Gipfel: scharfe Grate auf dem Randwall (nur Karten mit peak), dazwischen weiche Sättel
  if (GROUND.peak !== 0 && rim > 0) {
    const a = 1 - Math.abs(Math.sin(x * 0.058 + Math.sin(z * 0.05) * 1.3)), b = 1 - Math.abs(Math.sin(z * 0.053 + Math.sin(x * 0.043) * 1.3));
    const k = Math.max(a, b);
    h += rim * rim * GROUND.peak * (0.1 + 0.45 * a * b + 0.6 * k * k);
  }
  // Teiche flach halten, damit man hindurchwaten kann
  const wl = CONFIG.WATER_LEVEL;
  if (h < wl) h = wl - (wl - h) * GROUND.lake;
  return h;
}

// ---------- Geometrie ----------
// Fügt mehrere einfache Formen zu einer Geometrie mit Vertex-Farben zusammen,
// damit ein Gegnertyp als ein einziges InstancedMesh gezeichnet werden kann.
// Teile sind glatt schattiert; flat: true ergibt Facetten (Felsen, Kristalle).
const _up = new THREE.Vector3(0, 1, 0);
function mergeParts(parts) {
  const pos = [], nor = [], col = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const c = new THREE.Color();
  for (const p of parts) {
    let g = p.geo.clone();
    // dir: Teil zeigt mit seiner y-Achse in diese Richtung (Beine, Stacheln), sonst Euler-Winkel
    if (p.dir) q.setFromUnitVectors(_up, new THREE.Vector3(...p.dir).normalize());
    else { e.set(...(p.rot || [0, 0, 0])); q.setFromEuler(e); }
    m.compose(new THREE.Vector3(...(p.pos || [0, 0, 0])), q, new THREE.Vector3(...(p.scale || [1, 1, 1])));
    g.applyMatrix4(m);
    if (g.index) g = g.toNonIndexed();
    if (p.flat) g.computeVertexNormals();
    c.set(p.color);
    const pa = g.attributes.position.array, na = g.attributes.normal.array;
    for (let i = 0; i < pa.length; i += 3) {
      pos.push(pa[i], pa[i + 1], pa[i + 2]);
      nor.push(na[i], na[i + 1], na[i + 2]);
      col.push(c.r, c.g, c.b);
    }
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1),
  rbox: roundedBox(1, 1, 1, 0.18, 2),
  ball1: new THREE.IcosahedronGeometry(0.5, 1),
  ball2: new THREE.IcosahedronGeometry(0.5, 2),
  ball3: new THREE.IcosahedronGeometry(0.5, 3),
  capsule: new THREE.CapsuleGeometry(0.5, 1, 4, 10),
  capsuleLo: new THREE.CapsuleGeometry(0.5, 1, 2, 7), // für Gegner, von denen Hunderte gleichzeitig zu sehen sind
  cyl12: new THREE.CylinderGeometry(0.5, 0.5, 1, 12),
  cone12: new THREE.ConeGeometry(0.5, 1, 12),
  torus: new THREE.TorusGeometry(0.5, 0.15, 8, 20),
  reif: new THREE.TorusGeometry(0.5, 0.05, 6, 28),
  sphere: new THREE.IcosahedronGeometry(0.5, 1),
  ball: new THREE.IcosahedronGeometry(0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 7),
  cyl: new THREE.CylinderGeometry(0.5, 0.5, 1, 8),
  oct: new THREE.OctahedronGeometry(0.5, 0),
  dodeca: new THREE.DodecahedronGeometry(0.5, 0),
  tetra: new THREE.TetrahedronGeometry(0.5, 0),
};

// Würfel mit abgerundeten Kanten (für Spielzeug-Optik)
function roundedBox(w, h, d, r, seg) {
  const g = new THREE.BoxGeometry(w, h, d, seg + 2, seg + 2, seg + 2);
  const p = g.attributes.position, v = new THREE.Vector3(), inner = new THREE.Vector3();
  const hw = w / 2 - r, hh = h / 2 - r, hd = d / 2 - r;
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    inner.set(clamp(v.x, -hw, hw), clamp(v.y, -hh, hh), clamp(v.z, -hd, hd));
    v.sub(inner);
    if (v.lengthSq() > 0) v.setLength(r);
    p.setXYZ(i, inner.x + v.x, inner.y + v.y, inner.z + v.z);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- Speicher ----------
// In der App liegt alles doppelt: im Speicher der Seite (localStorage) und über die Brücke `ArschheroSpeicher`
// (MainActivity.java) in den App-Daten von Android. Der Seitenspeicher kommt erst mit Verzug auf die Platte; beendet
// Android die App vorher, fehlten sonst der letzte Spielstand, Seelen und Diamanten. Im Browser gibt es keine Brücke.
const Store = {
  app: window.ArschheroSpeicher || null,
  roh(key) {
    if (this.app) try { const v = this.app.lies(key); if (v) return v; } catch (_) { /* dann aus dem Seitenspeicher */ }
    return localStorage.getItem(key);
  },
  get(key, fallback) {
    try {
      const v = this.roh(key);
      return v ? Object.assign(Array.isArray(fallback) ? [] : {}, fallback, JSON.parse(v)) : fallback;
    } catch (_) { return fallback; }
  },
  set(key, value) {
    let v;
    try { v = JSON.stringify(value); localStorage.setItem(key, v); } catch (_) { /* privat / blockiert */ }
    if (this.app && v) try { this.app.sichere(key, v); } catch (_) { /* bleibt im Seitenspeicher */ }
  },
  weg(key) {
    try { localStorage.removeItem(key); } catch (_) { /* privat / blockiert */ }
    if (this.app) try { this.app.loesche(key); } catch (_) { /* nichts zu tun */ }
  },
};
const SETTINGS_KEY = 'rumms.settings.v1';
const RECORDS_KEY = 'rumms.records.v1';
const Settings = Store.get(SETTINGS_KEY, {
  quality: 'mid', music: true, sfx: true, vibrate: true, numbers: true,
  sensitivity: 1, autoCam: false, char: 'knight', landscape: 'auto', pixel: false,
});
function saveSettings() { Store.set(SETTINGS_KEY, Settings); }
// Fortschritt über Runden hinweg: Seelen (stars), Erfolge, Kopfbedeckungen; weitere Felder legen meta.js, ausruestung.js, baum.js und aufgaben.js an
const PROFILE_KEY = 'rumms.profile.v1';
const Profile = Store.get(PROFILE_KEY, { stars: 0, starsTotal: 0, ach: {}, hats: {}, totals: {}, nightmare: false });
function saveProfile() { Store.set(PROFILE_KEY, Profile); }
// Beschädigte Stände abfangen: Zahlen müssen Zahlen sein, Listen Listen (fehlende Felder legen die Module an)
for (const k of ['stars', 'starsTotal', 'diamanten']) if (Profile[k] !== undefined && !(Profile[k] >= 0 && isFinite(Profile[k]) && typeof Profile[k] === 'number')) Profile[k] = 0;
for (const k of ['ach', 'hats', 'totals']) if (!Profile[k] || typeof Profile[k] !== 'object') Profile[k] = {};
for (const k of ['ebenen', 'mapWins', 'shop', 'tag', 'login', 'daily']) if (Profile[k] !== undefined && (!Profile[k] || typeof Profile[k] !== 'object')) delete Profile[k];
// minPR: so weit darf die automatische Auflösung höchstens sinken (darunter wird es nur noch matschig)
const QUALITY = {
  low: { pixelRatio: 0.85, minPR: 0.6, particles: 160, numbers: 24, grass: 0, glow: 500 },
  // klein/scharf: mit Hochrechnung (schaerfe.js) zeichnet die Welt mit „klein“ und kommt mit „scharf“ auf den Schirm
  mid: { pixelRatio: 1.5, klein: 1.35, scharf: 2, minPR: 0.9, particles: 300, numbers: 40, grass: 4200, glow: 1200 },
  high: { pixelRatio: 2, klein: 1.65, scharf: 2.5, minPR: 1.1, particles: 480, numbers: 60, grass: 8000, glow: 1800 },
};

// ---------- Grafikstufe beim ersten Start passend zum Gerät ----------
// Nur solange der Spieler selbst keine Stufe gewählt hat (Settings.qualityPicked). Erkannt wird einmal;
// das Ergebnis steht in Settings.qualityAuto. Ältere Spielstände kennen den Merker nicht: Steht dort
// „niedrig“ oder „hoch“, war das eine eigene Wahl und bleibt; „mittel“ war die alte Voreinstellung.
// Software-Grafik (Testumgebungen) bleibt bei der Voreinstellung.
const AutoQuality = {
  gpu: '', tier: -1,
  // 0 = schwach, 1 = mittel, 2 = stark, -1 = unbekannt
  classify(name) {
    const g = name.toLowerCase();
    let m;
    if ((m = g.match(/adreno[^0-9]*(\d{3})/))) {
      const n = +m[1];
      if (n < 530 || (n >= 600 && n <= 613) || (n >= 700 && n < 710)) return 0;
      if (n >= 730 || (n >= 650 && n < 700)) return 2;
      return 1;
    }
    if (/mali-?(4|t)/.test(g)) return 0;
    if ((m = g.match(/mali-?g(\d+)/))) {
      const n = +m[1];
      if (n === 31 || n === 51 || n === 52 || n === 310) return 0;
      if (n >= 710) return 2;
      return 1;
    }
    if (/immortalis/.test(g)) return 2;
    if ((m = g.match(/xclipse[^0-9]*(\d{3})/))) return +m[1] >= 900 ? 2 : 1;
    if (/powervr/.test(g)) return /ge8|g6|sgx/.test(g) ? 0 : 1;
    if (/apple/.test(g)) return 2;
    if (/nvidia|geforce|radeon|\barc\b/.test(g)) return 2;
    if (/intel|uhd|iris/.test(g)) return 1;
    return -1;
  },
  detect() {
    let gl = null, webgl2 = false, halfFloat = false;
    try {
      const c = document.createElement('canvas');
      gl = c.getContext('webgl2');
      webgl2 = !!gl;
      if (!gl) gl = c.getContext('webgl');
      if (!gl) return null;
      let name = String(gl.getParameter(gl.RENDERER) || '');
      if (!/\d/.test(name) || /webkit|mozilla/i.test(name)) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        if (ext) name = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || name);
      }
      this.gpu = name;
      // Bloom (Stufe Hoch) zeichnet in Halbfloat-Puffer: ohne diese Erweiterung nie „hoch“ wählen
      halfFloat = webgl2 && !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    } catch (_) { return null; } finally {
      try { const lose = gl && gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext(); } catch (_) { /* egal */ }
    }
    if (!this.gpu || /swiftshader|llvmpipe|softpipe|software|basic render/i.test(this.gpu)) return null;
    let tier = this.classify(this.gpu);
    const mem = navigator.deviceMemory || 0;
    if (mem && mem <= 2) tier = 0;
    if (tier === 2 && ((mem && mem < 6) || !halfFloat)) tier = 1;
    this.tier = tier;
    return tier === 0 ? 'low' : tier === 2 ? 'high' : tier === 1 ? 'mid' : null;
  },
  apply() {
    if (Settings.qualityPicked) return;
    if (QUALITY[Settings.qualityDown]) { // letzte Runde war zu langsam, siehe tiefer()
      Settings.quality = Settings.qualityAuto = Settings.qualityDown; Settings.qualityDown = ''; saveSettings(); return;
    }
    if (Settings.qualityAuto) return;
    if (Settings.quality !== 'mid') { Settings.qualityPicked = true; saveSettings(); return; }
    const q = this.detect();
    Settings.qualityAuto = q || 'mid';
    if (q && QUALITY[q]) Settings.quality = q;
    saveSettings();
  },
  // Aus trackFps: Alles Sparen ist ausgeschöpft und es ruckelt trotzdem. Dann startet das Spiel beim nächsten Mal eine
  // Stufe tiefer – nur bei automatischer Wahl; in der laufenden Runde ändert sich nichts.
  tiefer(fps) {
    if (Settings.qualityPicked || Settings.qualityDown) return;
    const q = Settings.quality === 'high' ? 'mid' : Settings.quality === 'mid' && fps < 27 ? 'low' : '';
    if (q) { Settings.qualityDown = q; saveSettings(); }
  },
};
AutoQuality.apply();

function vibrate(ms) {
  if (!Settings.vibrate) return;
  try { if (navigator.vibrate) navigator.vibrate(ms); } catch (_) { /* nicht unterstützt */ }
}
