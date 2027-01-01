'use strict';
// Arschhero – Ton: Geräusche, Musik und Mischpult.
//
// Geräusche und Musik liegen als Ogg Opus (Base64) in audio/*.js, erzeugt von tools/audio/packen.py, und
// werden im Hintergrund über <script>-Tags geladen – wie die 3D-Modelle, denn fetch() geht unter
// file:///android_asset/ nicht. Bis ein Paket da ist (oder wenn Laden oder Dekodieren scheitert), springen
// die erzeugten Töne ein: nie Stille, nie ein Fehler, nie ein Hänger.
//
//   Stimmen (höchstens 24) ── sfxGain ───────────────────────────┐
//   Musik-Ebenen ── Filter (Pause) ── Absenken ── musicGain ─────┴─ master ── Begrenzer ── Ausgang
//
// Alle Aufrufe wie Sound.bonk() lassen sich beliebig oft und jederzeit machen; Sound bremst, mischt und
// verwirft selbst. Was gerade passiert (Boss, Horde, Karte gewählt …), liest Sound beim Aufruf aus G ab.

// ---------- Pakete laden ----------
const AudioFiles = {
  list: window.RUMMS_TONLISTE || { pakete: {}, klaenge: {}, musik: {} },
  RATE: 32000,          // Dekodierrate: halbiert den Speicher fast, die Höhen gleicht packen.py vorher aus
  dec: null,            // eigener Kontext zum Dekodieren (geht schon vor der ersten Berührung)
  bytes: {},            // Name -> ArrayBuffer (Opus), für Musikteile, die mehrmals gebraucht werden
  pending: {},

  // Lädt audio/<file> und liefert die Rohdaten unter dem angegebenen Namen
  load(name, file) {
    if (this.bytes[name]) return Promise.resolve(this.bytes[name]);
    if (!this.pending[file]) {
      this.pending[file] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = `audio/${file}`;
        s.async = true;
        s.onload = () => { s.remove(); resolve(); };
        s.onerror = () => { s.remove(); reject(new Error('Datei fehlt: ' + file)); };
        document.head.appendChild(s);
      });
    }
    return this.pending[file].then(() => {
      const store = window.RUMMS_TON || {}, b64 = store[name];
      if (this.bytes[name]) return this.bytes[name];
      if (!b64) throw new Error('leer: ' + name);
      delete store[name]; // Text freigeben
      return (this.bytes[name] = this.fromBase64(b64));
    });
  },
  fromBase64(b64) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(b64).buffer;
    const s = atob(b64), n = s.length, a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = s.charCodeAt(i);
    return a.buffer;
  },
  // Dekodiert neben dem Spiel her; keep: Rohdaten behalten (decodeAudioData verbraucht seinen Puffer)
  decode(name, keep) {
    const raw = this.bytes[name];
    if (!raw) return Promise.reject(new Error('nicht geladen: ' + name));
    if (!this.dec) {
      const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      try { this.dec = new OC(2, 1, this.RATE); } catch (_) { this.dec = new OC(2, 1, 44100); }
    }
    if (!keep) delete this.bytes[name];
    return new Promise((resolve, reject) => {
      const p = this.dec.decodeAudioData(keep ? raw.slice(0) : raw, resolve, reject);
      if (p && p.catch) p.catch(reject);
    });
  },
};

// ---------- Geräusche ----------
const Sound = {
  ctx: null, out: null, master: null, sfxGain: null, musicGain: null, duckGain: null, musicFilter: null, noiseBuf: null,
  last: {}, xpCombo: 0, xpComboT: 0, coinCombo: 0, coinComboT: 0,
  VOICES: 24,
  voices: [],
  buffers: {},          // Paketname -> AudioBuffer
  kinds: {},            // Klangname -> { v: Varianten, Regeln, laufende Werte }
  known: new WeakSet(), // Bosse und Meisterwaffen, deren Auftritt schon zu hören war
  mute: '', muteT: 0,   // allgemeiner Waffenklang, der nach attack() entfällt
  CENTER: { sprung: 1, sprint: 1, schaden: 1, schritt: 1, schrittW: 1, schrittS: 1, landung: 1, herz: 1 }, // kommen von der Spielfigur: Mitte
  loading: false, born: 0,

  // Bei der ersten Berührung (und danach gefahrlos immer wieder)
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { this.ctx = new AC({ latencyHint: 'interactive' }); } catch (_) { try { this.ctx = new AC(); } catch (e) { return; } }
    const ctx = this.ctx;
    this.born = performance.now();
    // Begrenzer am Ausgang: fängt Spitzen ab, wenn viel zugleich passiert. Chrome hebt hinter dem
    // Kompressor von selbst an (hier 1,7 dB) – out nimmt das wieder zurück.
    const lim = ctx.createDynamicsCompressor(), out = this.out = ctx.createGain();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12;
    out.gain.value = 0.82;
    lim.connect(out); out.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.connect(lim);
    this.sfxGain = ctx.createGain(); this.sfxGain.connect(this.master);
    this.musicGain = ctx.createGain(); this.musicGain.connect(this.master);
    this.duckGain = ctx.createGain(); this.duckGain.connect(this.musicGain);
    this.musicFilter = ctx.createBiquadFilter(); this.musicFilter.type = 'lowpass';
    this.musicFilter.frequency.value = 20000; this.musicFilter.Q.value = 0.5; this.musicFilter.connect(this.duckGain);
    for (let i = 0; i < this.VOICES; i++) {
      const g = ctx.createGain(), p = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
      if (p) { g.connect(p); p.connect(this.sfxGain); } else g.connect(this.sfxGain);
      this.voices.push({ g, p, src: null, kind: null, start: 0, end: 0, rank: 0 });
    }
    this.applySettings(true);
    const len = Math.floor(ctx.sampleRate * 0.5);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.preload();
    Music.init();
  },
  // Regler 0..1 -> Verstärkung (80 % = vorgesehene Lautstärke). Alte Spielstände kennen nur Ein/Aus.
  level(key) {
    if (!Settings[key]) return 0;
    const v = Settings[key + 'Vol'];
    return typeof v === 'number' && isFinite(v) ? Math.pow(Math.min(1, Math.max(0, v)) / 0.8, 2) : 1;
  },
  applySettings(now) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, s = this.level('sfx'), m = this.level('music');
    for (const [p, v] of [[this.sfxGain.gain, s], [this.musicGain.gain, m]]) {
      if (now === true) p.value = v; else { p.cancelScheduledValues(t); p.setTargetAtTime(v, t, 0.03); }
    }
    Music.settingsChanged();
  },

  // Pakete der Reihe nach holen: zuerst das Menü, dann der Kampf, dann die großen Einzelklänge
  preload() {
    if (this.loading) return;
    this.loading = true;
    const P = AudioFiles.list.pakete;
    const next = (names) => {
      const n = names.shift();
      if (!n) { Music.preload(); return; }
      if (!P[n]) { next(names); return; }
      AudioFiles.load('g-' + n, P[n].d).then(() => AudioFiles.decode('g-' + n, false)).then((buf) => {
        this.buffers[n] = buf;
        for (const [name, k] of Object.entries(AudioFiles.list.klaenge)) {
          if (k.p === n) this.kinds[name] = { name, p: n, max: k.s, rank: k.r, tone: k.t, spread: k.l, v: k.v, mid: n === 'menue' || !!this.CENTER[name], last: -1, heat: 0, heatT: 0 };
        }
      }).catch((e) => console.warn('Ton nicht geladen:', n, String((e && e.message) || e))).then(() => next(names));
    };
    next(['menue', 'kampf', 'ereignis', 'gross']);
  },

  // Läuft der Ton? Direkt nach der ersten Berührung steht der Kontext noch, dann darf schon eingeplant werden.
  // Sonst (App im Hintergrund, Ton vom Browser gesperrt) sammelt sich nichts an, was später auf einmal losgeht.
  live() { return !!this.ctx && (this.ctx.state === 'running' || performance.now() - this.born < 800); },
  ok(name, gap) {
    if (!Settings.sfx || !this.live()) return false;
    const t = this.ctx.currentTime;
    if (this.last[name] && t - this.last[name] < gap) return false;
    this.last[name] = t;
    return true;
  },

  // Spielt einen Klang aus den Paketen. Liefert false, wenn er (noch) nicht da ist – dann hilft der erzeugte Ton.
  // variant: feste Variante oder -1 (zufällig, nie zweimal dieselbe), vol/rate: Faktoren, delay: Sekunden
  play(name, variant = -1, vol = 1, rate = 1, delay = 0) {
    const k = this.kinds[name];
    if (!k || !this.ctx) return false;
    if (!Settings.sfx || !this.live()) return true;
    const buf = this.buffers[k.p], ctx = this.ctx, now = ctx.currentTime, n = k.v.length;
    let i = variant;
    if (i < 0) { i = Math.floor(Math.random() * n); if (i === k.last && n > 1) i = (i + 1) % n; }
    if (i >= n) i = n - 1;
    k.last = i;
    // Viele gleiche Klänge kurz nacheinander werden leiser – aus 400 Gegnern wird kein Lärmbrei
    k.heat = k.heat * Math.exp((k.heatT - now) / 0.45) + 1; k.heatT = now;
    const crowd = 1 / Math.sqrt(1 + 0.55 * (k.heat - 1));
    // Stimme suchen: frei, sonst die älteste gleiche (Art voll), sonst die unwichtigste
    let free = null, same = null, sameN = 0, weak = null;
    for (let q = 0; q < this.voices.length; q++) {
      const v = this.voices[q];
      if (!v.src || v.end <= now) { free = free || v; continue; }
      if (v.kind === k) { sameN++; if (!same || v.start < same.start) same = v; }
      if (!weak || v.rank < weak.rank || (v.rank === weak.rank && v.start < weak.start)) weak = v;
    }
    const v = sameN >= k.max ? same : free || (weak && weak.rank <= k.rank ? weak : null);
    if (!v) return true;
    const [off, dur, gain] = k.v[i];
    const r = rate * (1 + (Math.random() * 2 - 1) * k.tone);
    const g = gain * vol * crowd * Math.pow(10, (Math.random() * 2 - 1) * k.spread / 20);
    let t = now + delay;
    const G0 = v.g.gain;
    G0.cancelScheduledValues(now);
    if (v.src && v.end > now) { // laufende Stimme weich abwürgen
      G0.setTargetAtTime(0, now, 0.0025);
      try { v.src.stop(now + 0.012); } catch (_) { /* schon zu Ende */ }
      t = Math.max(t, now + 0.012);
    }
    G0.setValueAtTime(g, t);
    if (v.p) v.p.pan.value = buf.numberOfChannels > 1 || k.mid ? 0 : (Math.random() * 2 - 1) * 0.3;
    const s = ctx.createBufferSource();
    s.buffer = buf; s.playbackRate.value = r; s.connect(v.g);
    s.start(t, off, dur);
    v.src = s; v.kind = k; v.start = t; v.end = t + dur / r; v.rank = k.rank;
    return true;
  },
  // Zahl der gerade klingenden Stimmen (für Messungen)
  active() {
    const t = this.ctx ? this.ctx.currentTime : 0;
    let n = 0;
    for (const v of this.voices) if (v.src && v.end > t) n++;
    return n;
  },
  // Musik kurz absenken, damit große Ereignisse Platz haben. db: wie tief, hold: s, back: Zeitkonstante
  duckEnd: 0, duckDb: 0,
  duck(db, hold, back = 0.35) {
    if (!Settings.sfx || !this.live()) return;
    const t = this.ctx.currentTime, p = this.duckGain.gain;
    if (t < this.duckEnd && db <= this.duckDb && t + hold <= this.duckEnd) return; // tiefer und länger läuft schon
    this.duckEnd = t + hold; this.duckDb = db;
    p.cancelScheduledValues(t);
    p.setTargetAtTime(Math.pow(10, -db / 20), t, 0.025);
    p.setTargetAtTime(1, t + hold, back);
  },

  // ---------- Erzeugte Töne (Ersatz, solange ein Paket fehlt) ----------
  tone(type, f0, f1, dur, vol, delay = 0) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    vol *= 0.44; // frühere Gesamtlautstärke der Geräusche (0,55 * 0,8)
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    o.connect(g); g.connect(this.sfxGain);
    o.start(t); o.stop(t + dur + 0.02);
  },
  noise(dur, vol, freq, q = 1, type = 'bandpass', delay = 0, freqEnd) {
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = dur > 0.5;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (freqEnd) f.frequency.exponentialRampToValueAtTime(freqEnd, t + dur);
    const g = ctx.createGain();
    vol *= 0.44;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0004, t + dur);
    s.connect(f); f.connect(g); g.connect(this.sfxGain);
    s.start(t); s.stop(t + dur + 0.02);
  },

  // ---------- Kampf ----------
  bonk() { if (this.ok('bonk', 0.05) && !this.play('bonk')) { this.tone('sine', 420, 90, 0.12, 0.35); this.noise(0.04, 0.25, 2500, 2); } },
  // Treffer klingen je nach Held nach Klinge, stumpfer Waffe oder Magie
  hit() {
    if (!this.ok('hit', 0.045)) return;
    const id = G && G.char && G.char.id;
    if (!this.play(id === 'mage' ? 'trefferM' : id === 'dwarf' ? 'trefferB' : 'trefferS')) this.noise(0.06, 0.2, 1800 + Math.random() * 900, 3);
  },
  shoot() { if (!this.muted('shoot') && this.ok('shoot', 0.06) && !this.play('schuss')) this.tone('triangle', 900, 500, 0.07, 0.12); },
  zap() { if (!this.muted('zap') && this.ok('zap', 0.08) && !this.play('zisch')) { this.tone('sawtooth', 1400, 300, 0.12, 0.1); this.noise(0.1, 0.12, 4000, 1, 'highpass'); } },
  boom() {
    if (!this.ok('boom', 0.07)) return;
    this.duck(2.5, 0.12, 0.2);
    if (!this.play('knall')) { this.noise(0.45, 0.5, 900, 0.7, 'lowpass', 0, 80); this.tone('sine', 120, 40, 0.3, 0.4); }
  },
  swoosh() { if (!this.muted('swoosh') && this.ok('swoosh', 0.08) && !this.play('schwung')) this.noise(0.16, 0.22, 600, 1.5, 'bandpass', 0, 2400); },
  whoom() { if (!this.muted('whoom') && this.ok('whoom', 0.3) && !this.play('sog')) { this.tone('sine', 90, 45, 0.7, 0.3); this.noise(0.6, 0.15, 250, 1, 'lowpass', 0, 90); } },
  hum() { if (!this.muted('hum') && this.ok('hum', 0.3) && !this.play('w_arcaneBeam')) { this.tone('sawtooth', 180, 240, 0.5, 0.07); this.tone('sine', 360, 480, 0.5, 0.08); } },
  puff() { if (!this.muted('puff') && this.ok('puff', 0.2) && !this.play('puff')) this.noise(0.4, 0.3, 700, 0.8, 'lowpass', 0, 200); },
  cannon() { if (this.ok('cannon', 0.08) && !this.play('kanone')) { this.tone('sine', 160, 60, 0.15, 0.25); this.noise(0.12, 0.2, 1200, 1, 'lowpass', 0, 300); } },
  stomp() {
    if (this.muted('stomp')) return;
    if (this.bossFell()) return;
    if (!this.ok('stomp', 0.2)) return;
    this.duck(3, 0.18, 0.25);
    if (!this.play('stampf')) { this.noise(0.5, 0.6, 400, 0.5, 'lowpass', 0, 50); this.tone('sine', 80, 30, 0.5, 0.5); }
  },
  screech() { if (this.ok('screech', 0.5) && !this.play('schrei')) { this.tone('sawtooth', 2400, 1500, 0.18, 0.05); this.tone('sine', 2000, 1200, 0.2, 0.06); } },
  // Warnungen und Können der Gegner
  fuse() { if (this.ok('fuse', 0.15) && !this.play('lunte')) this.noise(0.6, 0.12, 5000, 2, 'highpass', 0, 7000); },
  charge() { if (this.ok('charge', 0.7) && !this.play('ansturm')) { this.tone('sawtooth', 160, 70, 0.28, 0.12); this.noise(0.25, 0.18, 300, 1, 'lowpass'); } },
  heal() { if (this.ok('heal', 0.4) && !this.play('heilung')) this.tone('sine', 520, 880, 0.25, 0.08); },

  // Eigener Klang je Waffe. Aufruf direkt vor dem allgemeinen Waffenklang (swoosh, shoot …); der entfällt dann.
  // Meisterwaffen klingen etwas tiefer und kräftiger.
  attack(w) {
    if (!w || !w.def || !this.ctx) return;
    const name = this.weaponSound[w.id] || (this.weaponSound[w.id] = 'w_' + w.id);
    if (!this.kinds[name]) return;
    this.mute = this.GENERIC[w.def.type] || ''; this.muteT = this.ctx.currentTime;
    if (this.ok(name, 0.07)) this.play(name, -1, w.evo ? 1.25 : 1, w.evo ? 0.89 : 1);
  },
  weaponSound: {},
  GENERIC: {
    swing: 'swoosh', boomerang: 'swoosh', projectile: 'shoot', chain: 'zap', lob: 'swoosh', nova: 'stomp', thrust: 'swoosh', spiral: 'swoosh',
    root: 'stomp', vortex: 'whoom', beam: 'hum', smoke: 'puff', whirl: 'swoosh', toss: 'swoosh', turret: 'stomp',
  },
  muted(name) {
    if (this.mute !== name) return false;
    this.mute = '';
    return !!this.ctx && this.ctx.currentTime - this.muteT < 0.05;
  },

  // ---------- Spielfigur ----------
  jump() { if (this.ok('jump', 0.05) && !this.play('sprung')) this.tone('sine', 300, 620, 0.12, 0.2); },
  dash() { if (this.ok('dash', 0.1) && !this.play('sprint')) this.noise(0.2, 0.3, 300, 1, 'bandpass', 0, 3000); },
  hurt() {
    if (!this.ok('hurt', 0.12)) return;
    this.duck(4, 0.16, 0.3);
    if (!this.play('schaden')) { this.tone('square', 220, 90, 0.2, 0.18); this.noise(0.12, 0.2, 500, 1); }
  },
  // Einmal je Bild (UI.updateHud): Schritte, Landung und Herzschlag liest der Ton an der Spielfigur ab.
  // Nur Zahlenvergleiche, es entsteht kein Objekt, solange nichts klingt.
  foot: 0, stepT: 0, air: false, beatT: 0,
  STEP: { knight: [0.94, 1.1], archer: [1.05, 0.85], mage: [1.03, 0.9], ninja: [1.12, 0.65], dwarf: [0.84, 1.25] }, // Tonhöhe, Lautstärke
  frame() {
    if (App.state !== 'playing' || !Settings.sfx || !this.live()) return;
    const p = G.player, now = this.ctx.currentTime;
    if (!p.grounded) this.air = true;
    else if (this.air) { this.air = false; this.land(p, now); }
    // Fuß setzt auf: in der Laufanimation gemessen bei 8 % (Gehen) bis 17 % (Rennen) des Zyklus und eine halbe
    // Runde später. Etwas früher auslösen, weil der Ton auf dem Handy rund 30 ms braucht.
    const k = p.model.userData.kay, run = Math.min(1.2, Math.hypot(p.vx, p.vz) / (G.stats.speed || 1));
    let foot;
    if (k) { const q = k.anim.t.phase - (0.03 + 0.09 * Math.max(0, Math.min(1, (run - 0.35) / 0.65))); foot = q >= 0 && q < 0.5 ? 1 : 0; }
    else foot = Math.floor(p.animT / Math.PI) & 1;
    if (foot !== this.foot) {
      this.foot = foot;
      if (p.moving && p.grounded && p.dashT <= 0 && run > 0.12 && now - this.stepT > 0.1) this.step(run, p.wet, now);
    }
    // Wenig Leben: leiser Herzschlag im Takt der Musik, je knapper, desto lauter
    const hp = p.hp / G.stats.maxHp;
    if (hp < 0.3 && p.hp > 0 && now > this.beatT) {
      const t = Music.pulse(now + 0.05);
      this.beatT = t + 0.4;
      this.play('herz', -1, 0.75 + (0.3 - hp), 1, t - now);
    }
  },
  step(run, wet, now) {
    const h = this.STEP[G.char.id] || this.STEP.knight, snow = G.map === 'frost' && !wet;
    this.stepT = now;
    this.play(wet ? 'schrittW' : snow ? 'schrittS' : 'schritt', -1, h[1] * (0.55 + 0.45 * run), G.map === 'autumn' && !wet ? h[0] * 1.14 : h[0]);
  },
  land(p, now) {
    this.stepT = now;
    if (p.wet) this.play('schrittW', -1, 1.9, 0.86);
    else this.play('landung', -1, 0.45 + 0.75 * Math.min(1, p.landK), G.char.id === 'dwarf' ? 0.88 : 1);
  },

  // ---------- Sammeln und Belohnung ----------
  // Münzen und Kristalle klettern beim schnellen Einsammeln eine Tonleiter hoch (Töne passend zur Musik)
  coin() {
    if (!this.ok('coin', 0.045)) return;
    const t = this.ctx.currentTime;
    this.coinCombo = t - this.coinComboT < 0.4 ? Math.min(this.coinCombo + 1, 14) : 0;
    this.coinComboT = t;
    if (this.kinds.muenze) { this.play('muenze', this.climb(this.coinCombo, this.kinds.muenze.v.length)); return; }
    const f = 1175 * Math.pow(2, this.coinCombo / 12);
    this.tone('square', f, f, 0.05, 0.07); this.tone('square', f * 1.335, f * 1.335, 0.1, 0.07, 0.045);
  },
  xp() {
    if (!this.ok('xp', 0.035)) return;
    const t = this.ctx.currentTime;
    this.xpCombo = t - this.xpComboT < 0.5 ? Math.min(this.xpCombo + 1, 40) : 0;
    this.xpComboT = t;
    if (this.kinds.kristall) { this.play('kristall', this.climb(this.xpCombo, this.kinds.kristall.v.length)); return; }
    const f = 660 * Math.pow(2, Math.min(18, this.xpCombo) / 12);
    this.tone('sine', f, f, 0.09, 0.14);
  },
  // Leiter hoch; oben angekommen pendelt sie zwischen den obersten Stufen, statt auf einem Ton zu kleben
  climb(n, len) { return n < len ? n : len - 1 - [1, 0, 2, 1, 3, 2][n % 6]; },
  levelUp() {
    if (!this.ok('lvl', 0.2)) return;
    this.duck(6, 0.7, 0.5);
    if (!this.play('stufe')) [523, 659, 784, 1046].forEach((f, i) => this.tone('triangle', f, f, 0.18, 0.2, i * 0.07));
  },
  chest() {
    if (this.bossFell(true) || !this.ok('chest', 0.2)) return;
    this.duck(4, 0.7, 0.5);
    if (!this.play('truhe')) [392, 523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.12, 0.08, i * 0.05));
  },
  // Schatzkobold: freches Kichern beim Auftauchen und Auslachen; gefangen: Goldregen mit Glanz-Akkord
  // (er lacht bis zu sechsmal je Auftritt: ab dem zweiten Mal leiser)
  giggleT: -99,
  giggle() {
    if (!this.ok('giggle', 0.8)) return;
    const t = this.ctx.currentTime, again = t - this.giggleT < 12;
    this.giggleT = t;
    if (!this.play('kichern', -1, again ? 0.6 : 1)) for (let i = 0; i < 5; i++) this.tone('triangle', 620 + 45 * i, 470 + 45 * i, 0.07, again ? 0.07 : 0.12, i * 0.1);
  },
  jackpot() {
    if (!this.ok('jackpot', 0.3)) return;
    this.duck(6, 1.0, 0.5);
    if (this.play('goldregen')) return;
    for (let i = 0; i < 12; i++) { const f = 1175 * Math.pow(2, [0, 2, 5, 7, 9, 12][(i * 5) % 6] / 12); this.tone('square', f, f, 0.06, 0.06, 0.04 + i * 0.07); }
    [587, 880, 1175, 1318].forEach((f, i) => this.tone('triangle', f, f, 0.6, 0.12, 0.1 + i * 0.03));
  },
  // Truhen-Enthüllung und Arschtritt-Serien: je seltener, desto länger und größer. Stufe 4 nach einer neuen
  // Meisterwaffe: eigene Fanfare (Amboss, RUMMS, goldener Akkord).
  reveal(rarity) {
    if (rarity >= 4 && G && G.weapons) {
      for (const w of G.weapons) {
        if (!w.evo || this.known.has(w.evo)) continue;
        this.known.add(w.evo);
        this.last.reveal = this.ctx ? this.ctx.currentTime : 0;
        this.duck(10, 2.2, 0.8);
        if (!Settings.sfx || this.play('meister')) return;
        this.last.reveal = 0;
      }
    }
    if (!this.ok('reveal', 0.3)) return;
    this.duck(4 + rarity, 0.6 + 0.35 * rarity, 0.5);
    if (this.play('auf' + Math.max(0, Math.min(4, Math.round(rarity))), -1, 1, 1, 0.22)) return;
    const notes = [523, 659, 784, 1046, 1318, 1568, 2093];
    for (let i = 0; i < 3 + rarity; i++) this.tone('triangle', notes[i], notes[i], 0.22, 0.13, 0.25 + i * 0.09);
    if (rarity >= 3) this.noise(0.8, 0.08, 6000, 1, 'highpass', 0.25 + (3 + rarity) * 0.09);
  },
  // Etwas genommen. Direkt nach einer Kartenwahl: Karte liegt auf dem Tisch. Neben einer zu teuren Truhe: „geht nicht“.
  pick() {
    if (App.state === 'title' || App.state === 'select') { if (performance.now() - this.uiT > 1000) this.ui('auswahl'); return; } // sonst hat der Knopf schon geklungen
    if (!this.ok('pick', 0.05)) return;
    let name = 'nimm';
    if (performance.now() - this.choiceClosed < 60) name = 'karteWahl';
    else if (App.state === 'playing' && G && G.chests && G.chests.some((c) => !c.opened && c.hintT >= 2.49)) name = 'nein';
    if (!this.play(name)) this.tone('triangle', 700, 1000, 0.08, 0.15);
  },
  choiceClosed: -1e9,   // setzt UI.hideChoice

  // ---------- Bedienung ----------
  // Ein Zuhörer am Dokument (ganz unten) gibt jedem Knopf seinen Klang; der erste passende Eintrag gilt. So klingen
  // auch Knöpfe, die später dazukommen. '' = klingt selbst (Karten, Kauf, Schalter, Knöpfe im Spiel).
  BUTTONS: [
    ['.card, .still, .toggle, #hud button, #btn-aufstehen', ''],
    ['.seg .lock, .hut.zu', 'nein'],
    ['[data-close], .zu, #btn-discard, #btn-menu, #btn-skip, #btn-liegen', 'zurueck'],
    ['#btn-continue, #btn-start, #btn-daily-go, #btn-again, #btn-resume', 'weiter'],
    ['#reiter button, #btn-settings, #btn-help, #btn-daily, #btn-login, #kampf-held, #btn-pause-settings, #btn-over-held, #btn-over-baum', 'fenster'],
    ['#btn-reroll', 'mischen'],
    ['.seg button, .hero-chip, .tabs button, .sorten button, .stueck, .platz, .hut, .knoten, #map-prev, #map-next', 'auswahl'],
    ['button', 'knopf'],
  ],
  uiT: -1e9,
  ui(name) {
    if (!Settings.sfx || !this.live()) return;
    this.uiT = performance.now();
    if (!this.play(name)) this.tone('sine', name === 'zurueck' || name === 'nein' ? 420 : 680, name === 'zurueck' || name === 'nein' ? 300 : 460, 0.06, 0.12);
  },
  click(e) {
    const el = e.target, b = el.closest && el.closest('button, .toggle');
    if (b) {
      for (const [sel, name] of this.BUTTONS) if (b.matches(sel)) { if (name) this.ui(name); return; }
    } else if (el.querySelectorAll) { // gesperrte Knöpfe (zu teuer) lassen den Finger durch: liegt hier einer?
      for (const q of el.querySelectorAll('button:disabled')) {
        const r = q.getBoundingClientRect();
        if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { this.ui('nein'); return; }
      }
    }
  },
  // Ausrüstung angelegt: Leder und Metall
  anlegen() { if (this.ok('anlegen', 0.1) && !this.play('karteWahl', -1, 0.9, 0.8)) this.tone('triangle', 300, 180, 0.12, 0.2); },
  // Drei Schläge auf den Amboss, dann glänzt das neue Stück (r: seine Seltenheit)
  schmieden(r) {
    if (!this.ok('schmieden', 0.3)) return;
    this.duck(4, 0.9, 0.5);
    for (let i = 0; i < 3; i++) if (!this.play('bonk', -1, 0.8 + i * 0.15, 1.5 + i * 0.08, i * 0.16)) this.tone('square', 900 + i * 120, 500, 0.07, 0.1, i * 0.16);
    setTimeout(() => this.reveal(r), 480);
  },
  // Etwas gekauft oder abgeholt
  buy() {
    if (!this.ok('buy', 0.1)) return;
    this.duck(3, 0.5, 0.4);
    if (!this.play('kauf')) this.chest();
  },
  // Karten werden aufgedeckt: eine nach der anderen, wie in der Animation (Zeiten in ms, UI.showChoice)
  deal(n, start, gap) {
    if (this.kinds.karte) for (let i = 0; i < n; i++) this.play('karte', i, 1 + 0.2 * i, 1, (start + i * gap) / 1000 + 0.03);
  },
  // Probeton beim Ziehen des Geräusche-Reglers
  sample() { if (this.ok('sample', 0.14) && !this.play('probeton')) this.tone('sine', 420, 90, 0.12, 0.35); },

  // ---------- Bosse ----------
  // Stimme je Rolle; ein Boss kann eine eigene haben (stimme: [Klang, Tonhöhe] in BOSS_VOLK, data.js)
  BOSS_VOICE: { slimeKing: 'stimmeSchleim', golemLord: 'stimmeGolem', witch: 'stimmeHexe', finalBoss: 'stimmeRummser' },
  bossStimme(b, laut = 1, wann = 0) { const [klang, hoch] = b.def.stimme || [this.BOSS_VOICE[b.id] || 'stimmeGolem', 1]; return this.play(klang, -1, laut, hoch, wann); },
  // Ein Aufruf für alles Bedrohliche: neuer Boss, Boss in Wut, Horde – oder der Boss setzt zum Ansturm an
  boss() {
    let fresh = null, angry = null;
    if (G && G.bosses) {
      for (const b of G.bosses) {
        if (!b.alive) continue;
        if (!this.known.has(b)) fresh = b;
        else if (b.enraged && !this.known.has(b.def)) angry = b;
      }
    }
    if (fresh) {
      this.known.add(fresh); this.known.delete(fresh.def);
      this.last.boss = this.ctx ? this.ctx.currentTime : 0;
      Music.bossSoon(fresh);
      if (!this.ctx || !Settings.sfx) return;
      this.duck(12, 2.0, 0.5);
      if (this.play('bossDa')) { this.bossStimme(fresh, 1, 0.32); return; }
      this.bossTone();
      return;
    }
    if (angry) {
      this.known.add(angry.def);
      if (!this.ok('wut', 1)) return;
      this.duck(7, 1.0, 0.5);
      if (!this.play('bossWut')) this.bossTone();
      this.bossStimme(angry, 0.8, 0.15);
      return;
    }
    if (!this.ok('boss', 1)) return;
    this.duck(5, 1.0, 0.5);
    const horde = G && G.time !== undefined && !(G.bosses && G.bosses.some((b) => b.alive && b.state === 'charge'));
    if (horde) Music.boost(14);
    if (!this.play('horn', horde ? 0 : 1, horde ? 1 : 0.8)) this.bossTone();
  },
  bossTone() {
    this.tone('sawtooth', 70, 50, 1.6, 0.35); this.tone('sawtooth', 105, 75, 1.6, 0.2);
    this.noise(1.2, 0.25, 200, 0.5, 'lowpass');
  },
  // Ansturm (ansturm.js): tiefes Horn aus der Ferne, dann die Stimme dessen, der ihn anführt
  warnung(def) {
    if (!this.ok('warnung', 2)) return;
    this.duck(9, 3, 0.7);
    if (!this.play('horn', 1, 1.25, 0.68)) this.bossTone();
    const [klang, hoch] = def.stimme || [this.BOSS_VOICE[def.rolle] || 'stimmeGolem', 1];
    this.play(klang, -1, 0.42, hoch * 0.88, 1.7);
  },
  ansturmWelle(k) { if (this.ok('welle', 1) && k > 0 && !this.play('ansturm', -1, 1.1, 0.62)) this.noise(0.5, 0.2, 160, 0.7, 'lowpass'); },
  ansturmEnde() { if (!this.ok('ansturmEnde', 1)) return; this.duck(6, 1.2, 0.5); if (!this.play('auf3')) [523, 659, 784].forEach((f, i) => this.tone('triangle', f, f, 0.3, 0.2, i * 0.1)); },
  // Ist gerade in diesem Schritt ein Boss gefallen? Dann ersetzt ein eigener Klang stomp() und chest().
  bossFell(quiet) {
    if (!G || !G.bosses || !this.kinds.bossTot) return false;
    for (const b of G.bosses) {
      if (b.alive || !b.dying || b.deathT > 0) continue;
      if (quiet) return this.known.has(b.mesh);
      if (this.known.has(b.mesh)) continue;
      this.known.add(b.mesh);
      this.duck(12, 2.6, 0.7);
      this.play('bossTot');
      return true;
    }
    return false;
  },

  // ---------- Rundenende ----------
  win() {
    if (Music.jingle('sieg')) return;
    if (this.ok('win', 1)) [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => this.tone('triangle', f, f, 0.25, 0.2, i * 0.12));
  },
  lose() {
    if (Music.jingle('niederlage')) return;
    if (this.ok('lose', 1)) [392, 330, 262, 196].forEach((f, i) => this.tone('triangle', f, f * 0.98, 0.35, 0.2, i * 0.22));
  },
};

// ---------- Musik ----------
// Einfache erzeugte Musik (Bass, Schlagzeug, Melodie): Ersatz, wenn die Musikdateien fehlen.
const SynthMusic = {
  playing: false, step: 0, nextT: 0, timer: 0, bpm: 128,
  bass: [45, 45, 52, 45, 48, 48, 43, 43, 41, 41, 48, 41, 43, 43, 50, 47],
  lead: [69, 0, 72, 0, 76, 74, 72, 0, 67, 0, 69, 72, 71, 0, 67, 0],
  start() {
    if (!Sound.ctx || this.playing) return;
    this.playing = true; this.step = 0; this.nextT = Sound.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 60);
  },
  stop() { this.playing = false; clearInterval(this.timer); },
  midi(n) { return 440 * Math.pow(2, (n - 69) / 12); },
  note(type, freq, t, dur, vol) {
    const ctx = Sound.ctx, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.value = freq;
    vol *= 0.256; // frühere Gesamtlautstärke der Musik (0,32 * 0,8)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(Sound.musicFilter); o.start(t); o.stop(t + dur + 0.05);
  },
  drum(kind, t) {
    const ctx = Sound.ctx;
    if (kind === 'kick') {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
      g.gain.setValueAtTime(0.18, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
      o.connect(g); g.connect(Sound.musicFilter); o.start(t); o.stop(t + 0.2);
    } else {
      const s = ctx.createBufferSource(); s.buffer = Sound.noiseBuf;
      const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = kind === 'hat' ? 7000 : 1500;
      const g = ctx.createGain(), d = kind === 'hat' ? 0.04 : 0.14;
      g.gain.setValueAtTime(kind === 'hat' ? 0.03 : 0.077, t); g.gain.exponentialRampToValueAtTime(0.0005, t + d);
      s.connect(f); f.connect(g); g.connect(Sound.musicFilter); s.start(t); s.stop(t + d + 0.02);
    }
  },
  schedule() {
    if (!this.playing || !Sound.ctx) return;
    const ctx = Sound.ctx, stepDur = 60 / this.bpm / 4, level = Music.intensity;
    if (this.nextT < ctx.currentTime - 0.5) this.nextT = ctx.currentTime + 0.05; // nach Pause
    while (this.nextT < ctx.currentTime + 0.2) {
      const s = this.step % 16, t = this.nextT, bar = Math.floor(this.step / 16) % 4;
      const tr = bar === 2 ? 3 : bar === 3 ? -2 : 0;
      if (s % 2 === 0) this.note('triangle', this.midi(this.bass[s] + tr), t, stepDur * 1.8, 0.22);
      if (s % 4 === 0) this.drum('kick', t);
      if (level >= 1 && (s === 4 || s === 12)) this.drum('snare', t);
      if (level >= 1 && s % 2 === 1) this.drum('hat', t);
      if (level >= 2 && this.lead[s]) this.note('square', this.midi(this.lead[s] + tr), t, stepDur * 1.5, 0.05);
      if (level >= 3 && s % 4 === 2) this.drum('kick', t);
      this.nextT += stepDur; this.step++;
    }
  },
};

// Komponierte Musik (tools/audio/noten.py). Jedes Stück liegt in Teilen zu vier Takten vor, jeder Teil mit allen
// Ebenen (z. B. Grund, Schlagzeug, Melodie, Orchester). Gespielt wird Teil an Teil: Während einer läuft, wird
// der nächste dekodiert und taktgenau eingeplant – so sind nie mehr als zwei Teile dekodiert im Speicher und die
// Schleife hat keine Naht. Welches Stück und welche Ebenen klingen, liest tick() aus App.state und G ab.
const Music = {
  playing: false, intensity: 0,   // intensity 0..3 setzt game.js nach der Spielzeit
  // Pegel der Ebenen in der Runde je Stufe: Grund, Schlagzeug, Melodie, Orchester
  MIX: [[1, 0.64, 0.72, 0], [1, 0.85, 0.86, 0.5], [1, 1, 1, 0.8], [1, 1, 1, 1]],
  GAIN: { titel: 1, runde: 1, boss: 1, sieg: 1, niederlage: 1 },
  bus: null, timer: 0,
  cur: null,            // laufendes Stück
  goal: '', goalT: 0,   // Stück, das gerade laufen soll, und seit wann
  pos: 0, played: 0,    // Runde: nächster Teil und Zahl der schon gespielten (Einsätze am Anfang)
  boostEnd: 0, bossT: 0, quietT: 0, jng: null, opened: false, view: '', first: null, bad: {},

  init() {
    if (this.bus || !Sound.ctx) return;
    this.bus = Sound.ctx.createGain();
    this.bus.connect(Sound.musicFilter);
    this.timer = setInterval(() => this.tick(), 100);
  },

  // ---------- Dateien ----------
  part(name, i) { return `m-${name}-${i < 9 ? '0' : ''}${i + 1}`; },
  load(name, i) {
    const L = AudioFiles.list.musik[name], f = this.part(name, i);
    return Promise.all(L.e.map((e) => AudioFiles.load(`${f}-${e}`, f + '.js')));
  },
  decode(name, i) {
    const L = AudioFiles.list.musik[name], f = this.part(name, i);
    return this.load(name, i).then(() => Promise.all(L.e.map((e) => AudioFiles.decode(`${f}-${e}`, true))));
  },
  // Nach den Geräuschen alles der Reihe nach holen (nur die gepackten Daten, zusammen unter 4 MB)
  preload() {
    const M = AudioFiles.list.musik, files = [];
    if (!M.titel) return;
    for (const n of ['titel', 'runde', 'niederlage', 'boss', 'sieg']) for (let i = 0; M[n] && i < M[n].n; i++) files.push([n, i]);
    this.first = this.decode('titel', 0).catch(() => null); // Titelmusik soll bei der ersten Berührung sofort da sein
    const next = () => {
      const f = files.shift();
      if (!f) return;
      this.load(f[0], f[1]).catch((e) => { this.bad[this.part(f[0], f[1])] = true; console.warn('Musik nicht geladen:', f[0], f[1] + 1, String((e && e.message) || e)); })
        .then(() => setTimeout(next, 15));
    };
    this.first.then(next);
  },

  // ---------- Was soll laufen? ----------
  want(now) {
    if (!Sound.level('music')) return '';
    if (this.jng) {
      if (now < this.jng.end && App.state !== 'title' && App.state !== 'select') return this.jng.name;
      this.jng = null;
    }
    const s = App.state;
    if (s === 'loading') return '';
    if (s !== 'playing' && s !== 'choice' && s !== 'paused' && s !== 'ending' && s !== 'gefallen') return 'titel';
    if (this.fight()) return 'boss';
    if (this.goal === 'boss') this.quietT = now + 3;      // nach dem letzten Boss kurz Stille
    return now < this.quietT ? '' : 'runde';
  },
  fight() {
    if (G && G.bosses) for (const b of G.bosses) if (b.alive) return true;
    return false;
  },

  tick() {
    const ctx = Sound.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime, want = this.want(now);
    if (want !== this.goal) this.change(want, now);
    this.mood(now);
    const c = this.cur, run = want === 'runde' || want === 'boss';
    if (c && c.L) {
      if (c.t0 > 0 && c.src.length) c.src = c.src.filter((q) => q.end > now);
      if (c.L.v) {                                         // Schleife weiterführen
        if (c.t0 > 0 && now >= c.t0 && !c.next && !c.busy) this.fetch(c, this.after(c));
        if (c.next) this.queue(c, now);
        else if (c.bufs && now > c.t1 - 0.3) { c.next = c.bufs; c.ni = c.i; this.queue(c, now); } // nicht rechtzeitig: Teil wiederholen
      } else if (c.next) this.queue(c, now);
      if (c.n) this.mix(c, now, false);
    }
    // Ersatz, wenn die Dateien fehlen oder auf sich warten lassen
    if (run && !(c && c.t0 > 0) && now > Math.max(this.goalT, c ? c.t1 : 0) + (c && c.L ? 1.5 : 0)) SynthMusic.start();
    else if (SynthMusic.playing) SynthMusic.stop();
  },

  // Anderes Stück: altes ausblenden, neues ab dem passenden Teil zur passenden Zeit
  change(name, now) {
    const old = this.cur, from = this.goal;
    this.goal = name; this.goalT = now;
    if (old) {
      const fade = name === 'boss' ? 0.12 : name === 'titel' || from === 'titel' ? 0.22 : from === 'boss' ? 0.3 : 0.1;
      if (old.name === 'runde' && old.L) this.pos = this.even(old); // L fehlt, wenn es die Dateien nicht gibt
      old.gain.gain.cancelScheduledValues(now);
      old.gain.gain.setTargetAtTime(0, now, fade);
      for (const q of old.src) { try { q.s.stop(now + fade * 7); } catch (_) { /* schon zu Ende */ } }
      old.dead = true;
      this.cur = null;
    }
    if (!name) return;
    const L = AudioFiles.list.musik[name], g = Sound.ctx.createGain();
    const c = this.cur = { name, L, gain: g, layers: {}, aim: {}, src: [], i: 0, ni: 0, n: 0, t0: 0, t1: now + 0.05, bufs: null, next: null, busy: false, dead: false, rumms: false };
    if (!L) return;                                        // keine Dateien: tick() startet den Ersatz
    g.gain.value = this.GAIN[name] || 1;
    g.connect(this.bus);
    for (const e of L.e) { const q = c.layers[e] = Sound.ctx.createGain(); q.gain.value = 0; q.connect(g); c.aim[e] = 0; }
    let start = 0;
    if (name === 'titel') {
      if (!this.opened) c.rumms = true;                    // erste Berührung: RUMMS, und auf den Schlag beginnt die Musik
      else if (from) c.t1 = now + (App.state === 'over' ? 0.9 : 0.5);
      this.opened = true;
    } else if (name === 'runde') { start = this.pos; c.t1 = now + (this.played ? 0.05 : 0.3); }
    else if (name === 'boss') c.t1 = Math.max(now + 0.05, this.bossT);
    else c.t1 = this.jng ? this.jng.t : now;
    this.fetch(c, start);
  },
  // Nach einer Unterbrechung geht die Runde am Anfang des nächsten Achttakters weiter
  even(c) { const i = c.t0 > 0 ? c.i + 1 : c.i; return (i + (i & 1)) % c.L.n; },
  after(c) {
    let i = c.i;
    for (let k = 0; k < c.L.n; k++) { i = (i + 1) % c.L.n; if (!this.bad[this.part(c.name, i)]) return i; }
    return c.i;
  },

  fetch(c, i) {
    c.busy = true;
    const early = c.name === 'titel' && i === 0 && this.first;
    if (early) this.first = null;
    (early || Promise.resolve(null)).then((b) => b || this.decode(c.name, i)).then((bufs) => {
      c.busy = false;
      if (c.dead) return;
      c.next = bufs; c.ni = i;
      if (Sound.ctx.state === 'running') this.queue(c, Sound.ctx.currentTime);
    }).catch(() => {
      c.busy = false;
      this.bad[this.part(c.name, i)] = true;
      if (!c.dead && !c.bufs) { if (this.after(c) !== i && c.L.v) { c.i = i; this.fetch(c, this.after(c)); } else c.L = null; } // ganz ohne Dateien: Ersatz
    });
  },

  // Dekodierten Teil taktgenau hinter den laufenden setzen
  queue(c, now) {
    const ctx = Sound.ctx, L = c.L, half = L.v / 2, first = !c.t0;
    let t = c.t1;
    if (t - half < now + 0.01) t = now + half + 0.03;      // verspätet (Hänger): so bald wie möglich
    if (c.rumms) {
      c.rumms = false;
      if (Sound.kinds.rumms && Settings.sfx) { t = Math.max(t, now + 0.13); Sound.play('rumms', -1, 1, 1, t - now - 0.095); }
    }
    c.i = c.ni; c.bufs = c.next; c.next = null;
    c.t0 = t; c.t1 = t + L.t; c.n++;
    if (c.name === 'runde') { this.played++; this.pos = (c.i + 1) % L.n; }
    L.e.forEach((e, k) => {
      const s = ctx.createBufferSource();
      s.buffer = c.bufs[k]; s.connect(c.layers[e]);
      s.start(t - half);
      c.src.push({ s, end: t - half + c.bufs[k].duration });
    });
    if (first && this.view === 'soft') this.fadeIn(c, t, 0.8);
    this.mix(c, now, true);
  },
  fadeIn(c, t, tau) {
    const p = c.gain.gain, v = p.value;
    p.setValueAtTime(0, t - 0.02); p.setTargetAtTime(v, t, tau);
  },

  // ---------- Ebenen ----------
  level(c, e, k, now) {
    if (c.name === 'runde') {
      const n = this.played;                               // Einsätze: erst Grund, nach 4 Takten Schlagzeug, nach 8 die Melodie
      if ((k === 1 && n < 2) || (k === 2 && n < 3)) return 0;
      return this.MIX[Math.max(0, Math.min(3, Math.round(this.intensity) + (now < this.boostEnd ? 1 : 0)))][k];
    }
    if (c.name === 'boss' && e === 'finale') {             // Chor und hohe Geigen: Endboss immer, sonst wenn es ernst wird
      let v = 0;
      if (G && G.bosses) for (const b of G.bosses) if (b.alive) v = Math.max(v, b.def.final ? 1 : b.enraged ? 0.75 : b.id === 'witch' ? 0.45 : 0);
      return v;
    }
    return 1;
  },
  // Neue Ebenen setzen genau auf dem Teilanfang ein (edge), alles andere blendet weich
  mix(c, now, edge) {
    for (let k = 0; k < c.L.e.length; k++) {
      const e = c.L.e[k], v = this.level(c, e, k, now), old = c.aim[e];
      if (v === old) continue;
      c.aim[e] = v;
      const p = c.layers[e].gain;
      if (edge && old === 0) { p.cancelScheduledValues(now); p.setValueAtTime(v, Math.max(now, c.t0 - c.L.v / 2)); }
      else { p.cancelScheduledValues(now); p.setTargetAtTime(v, Math.max(now, c.n < 2 ? c.t0 : now), 0.7); }
    }
  },
  // Pause und Kartenwahl: Musik rückt dumpf und leise in den Hintergrund; Titelmusik auf der Ergebnistafel leiser.
  // In den Einstellungen klingt sie auch während der Pause unverändert, sonst ließe sich der Regler nicht beurteilen.
  mood(now) {
    const s = App.state, v = UI.modalStack.includes('settings') ? 'front' : s === 'paused' || s === 'choice' || s === 'gefallen' ? 'back' : s === 'over' && this.goal === 'titel' ? 'soft' : 'front';
    if (v === this.view) return;
    this.view = v;
    const back = v === 'back', f = Sound.musicFilter.frequency, g = this.bus.gain;
    f.cancelScheduledValues(now); g.cancelScheduledValues(now);
    f.setTargetAtTime(back ? 650 : 20000, now, back ? 0.05 : 0.09);
    g.setTargetAtTime(back ? 0.42 : v === 'soft' ? 0.6 : 1, now, back ? 0.08 : 0.12);
  },

  // ---------- Ereignisse ----------
  // Boss betritt das Feld: Die Musik reißt ab, sein Stück beginnt auf dem zweiten Schlag von „bossDa“
  bossSoon() {
    if (!Sound.ctx) return;
    this.bossT = Sound.ctx.currentTime + 2.02;
    this.tick();
  },
  // Nächster halber Takt ab t (für den Herzschlag); ohne Musik alle 0,9 s
  pulse(t) {
    const c = this.cur;
    if (!c || !c.L || !c.L.v || !(c.t0 > 0)) return Math.max(t, Sound.beatT + 0.5);
    const b = 120 / c.L.bpm;
    return c.t0 + Math.ceil((t - c.t0) / b) * b;
  },
  // Horde: eine Stufe voller für ein paar Sekunden
  boost(sec) { if (Sound.ctx) this.boostEnd = Sound.ctx.currentTime + sec; },
  // Sieg oder Niederlage. false: Stück fehlt, dann spielt Sound die erzeugten Töne
  jingle(name) {
    const L = AudioFiles.list.musik[name], ctx = Sound.ctx;
    if (!ctx || !L || !AudioFiles.bytes[`${this.part(name, 0)}-${L.e[0]}`]) return false;
    if (!Sound.level('music')) return false;
    const now = ctx.currentTime, t = now + (name === 'sieg' ? 0.9 : 0.15);
    this.jng = { name, t, end: t + L.t - 0.3 };
    if (name === 'sieg') Sound.play('rumms', -1, 0.9, 1, t + 0.06 + 16 * 60 / L.bpm - 0.095 - now); // Schlusspunkt
    this.tick();
    return true;
  },
  settingsChanged() { if (this.bus) this.tick(); },
  // Rundenbeginn und -ende (Aufrufe in game.js)
  start() { this.playing = true; this.pos = 0; this.played = 0; this.boostEnd = 0; this.quietT = 0; this.jng = null; if (this.cur && this.cur.name === 'runde') this.goal = '-'; this.init(); this.tick(); },
  stop() { this.playing = false; },
};

// Geräusche schon laden, während der Titel zu sehen ist – aber erst nach dem Ladebildschirm, damit der
// Start nicht länger dauert. Zum Dekodieren braucht es noch keine Berührung.
(function () {
  const t0 = performance.now();
  const timer = setInterval(() => {
    const l = document.getElementById('loading');
    if (l && !l.hidden && performance.now() - t0 < 25000) return;
    clearInterval(timer);
    Sound.preload();
  }, 250);

  // Ton an bei der ersten Berührung irgendwo auf dem Bild – und wieder an, falls das System ihn angehalten hat.
  // Nur Ereignisse, die der Browser als Bedienung gelten lässt (ein Finger zählt erst beim Loslassen).
  const wake = (e) => {
    if (e.type === 'pointerdown' ? e.pointerType !== 'mouse' : e.type === 'keydown' && e.key === 'Escape') return;
    Sound.init();
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click']) document.addEventListener(ev, wake, { capture: true, passive: true });
  // Knöpfe: noch vor ihrer eigentlichen Arbeit (der Rundenstart rechnet einen Moment)
  document.addEventListener('click', (e) => Sound.click(e), true);
  document.addEventListener('change', (e) => { const t = e.target; if (t && t.classList && t.classList.contains('toggle')) Sound.ui(t.checked ? 'schalterAn' : 'schalterAus'); });
})();
