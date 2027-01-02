'use strict';
// Arschhero – HUD, Dialoge und Rundenende (DOM). Das Menü mit seinen Reitern steht in menue.js.

const $ = (sel, root = document) => root.querySelector(sel);
// Für HTML sicher machen; zwischen Zahl und % bricht die Zeile nie um
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]).replace(/(\d) %/g, '$1\u00a0%');

// Zusammengesetzte Waffennamen an der richtigen Stelle trennen (Ketten-sichel statt Kettensi-chel)
const trenn = (s) => esc(s).replace(/(Ketten|Himmels|Drachen|Rauch|Arkan|Lanzen|Schild|Dornen|Pfeil|Wurf|Kanonen|Spitz|Erd|Feuer|Blitz|Lang)(?=[a-zäöüß]{3})/, '$1\u00ad');
// Balken beim Helden, direkt aus den Spieldaten: Leben (samt Rüstung und Ausweichen), Lauftempo,
// Reichweite und Schaden pro Treffer im Schnitt der fünf Waffen. Der schwächste Held füllt ein Viertel, der stärkste alles.
const HERO_BARS = (() => {
  const avg = (c, f) => c.weapons.reduce((n, id) => n + f(WEAPONS[id]), 0) / c.weapons.length, out = {};
  for (const [icon, name, f] of [
    ['life', 'Leben', (c) => c.stats.maxHp / (1 - (c.stats.armor || 0)) / (1 - (c.stats.evasion || 0))],
    ['speed', 'Tempo', (c) => c.stats.speed],
    ['range', 'Reichweite', (c) => avg(c, (w) => w.range || w.area || 0)],
    ['power', 'Wucht', (c) => avg(c, (w) => w.damage || 0)],
  ]) {
    const all = CHARACTERS.map(f), lo = Math.min(...all), hi = Math.max(...all);
    CHARACTERS.forEach((c, i) => { (out[c.id] = out[c.id] || []).push({ icon, name, v: hi > lo ? 0.25 + (0.75 * (all[i] - lo)) / (hi - lo) : 1 }); });
  }
  return out;
})();

const UI = {
  coarse: false, screen: null, modalStack: [], hud: {}, cache: {}, safe: { l: 0, r: 0 },
  selected: null, bannerT: 0, quitArmed: false,

  init() {
    this.coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    document.body.classList.toggle('coarse', this.coarse);
    this.selected = Settings.char;
    this.startQuality = Settings.quality;
    const h = this.hud;
    h.root = $('#hud');
    h.xpFill = $('#xp-fill'); h.lvl = $('#lvl');
    h.hpFill = $('#hp-fill'); h.hpLag = $('#hp-lag'); h.hpText = $('#hp-text');
    h.gold = $('#gold'); h.kills = $('#kills');
    h.timer = $('#timer'); h.timerSub = $('#timer-sub'); h.sturm = $('#ansturm'); h.sturmFill = $('#ansturm-fill');
    h.weapons = $('#weapons');
    h.boss = $('#bossbar'); h.bossName = $('#boss-name'); h.bossFill = $('#boss-fill');
    h.dash = $('#btn-dash'); h.portrait = $('#hud-portrait'); h.funde = $('#hud-funde');
    h.funde.innerHTML = `${Icons.faehig('ruestung')}<span></span>`;
    $('#btn-jump').innerHTML = Icons.misc('jump') + '<span>Sprung</span>';
    $('#btn-dash').innerHTML = Icons.misc('dash') + '<span>Sprint</span>';

    const press = (el, fn, up) => {
      el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); fn(); });
      if (up) {
        el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up); el.addEventListener('pointerleave', up);
      }
    };
    press($('#btn-jump'), () => { Input.jumpPressed = true; Input.jumpHeld = true; }, () => { Input.jumpHeld = false; });
    press($('#btn-dash'), () => { Input.dashPressed = true; });
    press($('#btn-pause'), () => pauseGame());

    const click = (sel, fn) => $(sel).addEventListener('click', (e) => { Sound.init(); fn(e); });
    click('#btn-continue', () => {
      const s = RunSave.load();
      this.closeModal('resume');
      if (!s) return;
      this.tryFullscreen();
      withMap(s.map, () => BossLager.vor(s).then(() => startRun(s.char, s.daily, s)), s.g.ebene === 2 ? 2 : 1);
    });
    click('#btn-discard', () => {
      this.closeModal('resume');
      if (!this.resumeLater) RunSave.clear(); // „Später“: Der Stand bleibt liegen, „Kämpfen“ fragt noch einmal
    });
    click('#btn-restart', () => this.restart());
    click('#btn-settings', () => this.openModal('settings'));
    click('#btn-help', () => this.openModal('help'));
    click('#btn-daily', () => this.openModal('daily'));
    click('#btn-daily-go', () => { this.closeModal('daily'); this.tryFullscreen(); startDaily(); });
    click('#btn-rotate', () => this.cycleRotation());
    click('#btn-start', () => { if (this.askResume()) return; this.tryFullscreen(); withMap(mapId(), () => startRun(this.selected)); });
    click('#map-prev', () => this.stepMap(-1));
    click('#map-next', () => this.stepMap(1));
    click('#btn-reroll', () => rerollChoice());
    click('#btn-skip', () => skipChoice());
    click('#btn-resume', () => resumeGame());
    click('#btn-pause-settings', () => this.openModal('settings'));
    click('#btn-quit', () => {
      if (!this.quitArmed) { this.quitArmed = true; $('#btn-quit').textContent = G && G.ruhe ? 'Wirklich beenden?' : 'Wirklich aufgeben?'; return; }
      this.hidePause();
      endRun(G.ruhe); // nach dem Endboss heißt Aufhören: gewonnen
    });
    click('#btn-schluss', () => {
      const k = $('#btn-schluss');
      if (App.state !== 'playing' || !G.ruhe) return;
      if (!k.dataset.sicher) { k.dataset.sicher = '1'; k.textContent = 'Wirklich beenden?'; return; }
      endRun(true);
    });
    click('#btn-again', () => {
      const id = G ? G.char.id : this.selected, d = G && G.daily;
      this.closeModal('over');
      if (d) startDaily(d.forced ? d.mutators : undefined, d.forced ? id : undefined); // Tagesherausforderung nochmal
      else withMap(mapId(), () => startRun(id));
    });
    $('#modal-over').addEventListener('pointerdown', () => this.endCount());
    const ins = (ziel) => () => { this.closeModal('over'); quitToMenu(); this.showScreen(ziel); };
    click('#btn-over-held', ins('select'));
    click('#btn-over-baum', ins('baum'));
    click('#btn-menu', ins('title'));
    click('#btn-aufstehen', () => { this.closeModal('gefallen'); aufstehen(); });
    click('#btn-liegen', () => { this.closeModal('gefallen'); endRun(false); });
    document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => this.closeModal(b.dataset.close)));

    this.menueBauen();
    this.buildSettings();
    this.measureSafe();
    const panels = [...document.querySelectorAll('.panel')], hints = () => panels.forEach((p) => { if (p.offsetHeight) this.scrollHint(p); });
    panels.forEach((p) => p.addEventListener('scroll', () => this.scrollHint(p), { passive: true }));
    window.addEventListener('resize', () => { this.measureSafe(); this.updateRotateHint(); requestAnimationFrame(hints); requestAnimationFrame(() => document.querySelectorAll('.fach').forEach((f) => this.rollt(f))); });
    this.updateRotateHint();
    document.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('gesturestart', (e) => e.preventDefault());
    document.addEventListener('dblclick', (e) => e.preventDefault());
  },

  measureSafe() {
    const probe = $('#safe-probe');
    if (!probe) return;
    const cs = getComputedStyle(probe);
    this.safe.l = parseFloat(cs.paddingLeft) || 0;
    this.safe.r = parseFloat(cs.paddingRight) || 0;
  },
  safeLeft() { return this.safe.l; },
  safeRight() { return this.safe.r; },

  // Hochformat-Hinweis bzw. Drehknopf im Menü
  updateRotateHint() {
    const realPortrait = window.innerHeight > window.innerWidth * 1.05;
    $('#btn-rotate').hidden = !(this.coarse && realPortrait);
  },
  cycleRotation() {
    const order = ['auto', 'ccw', 'off'];
    const cur = Settings.landscape === 'auto' || !Settings.landscape ? 'auto' : Settings.landscape;
    Settings.landscape = order[(order.indexOf(cur) + 1) % order.length];
    saveSettings();
    applyResolution();
    this.syncSettings();
    this.updateRotateHint();
    if (View.rot === 0) this.melde('Hochkant', 'Noch einmal drehen: zurück ins Querformat', Icons.misc('drehen'));
  },

  tryFullscreen() {
    if (!this.coarse) return;
    try {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req && !document.fullscreenElement) {
        const pr = req.call(el, { navigationUI: 'hide' });
        if (pr && pr.then) {
          pr.then(() => {
            if (View.rot !== 0) return;
            try { screen.orientation.lock('landscape').catch(() => {}); } catch (_) { /* egal */ }
          }).catch(() => {});
        }
      }
    } catch (_) { /* Vollbild nicht erlaubt */ }
  },

  // Kurzer Übergang (Kreis-Blende) beim Rundenstart
  wipe() {
    const w = $('#wipe');
    this.replay(w, 'go');
    clearTimeout(this.wipeT);
    this.wipeT = setTimeout(() => w.classList.remove('go', 'go2'), 900);
  },
  // Startet eine CSS-Animation von vorn, ohne den Browser zum sofortigen Layout zu zwingen
  // (früher: Klasse weg, offsetWidth lesen, Klasse dran – das kostet mitten im Spiel jedes Mal einen
  // kompletten Layout-Durchlauf). Zu jeder Klasse gibt es eine zweite mit gleichen, aber anders
  // benannten Keyframes („bump“/„bump2“); ein neuer Animationsname startet die Animation neu.
  replay(el, cls) {
    const alt = cls + '2';
    if (el.classList.contains(cls)) { el.classList.remove(cls); el.classList.add(alt); }
    else { el.classList.remove(alt); el.classList.add(cls); }
  },
  // Ladebildschirm ist weg: Auftritte des Titelbilds starten. Nach „Jetzt neu starten“ geht es gleich mit der
  // gesicherten Runde weiter.
  enter() {
    document.getElementById('app').classList.remove('booting');
    if (this.entered) return; // wird zur Sicherheit zweimal gerufen (index.html und startLoop)
    this.entered = true;
    setTimeout(() => Portraet.vorbereiten(), 1500);
    const s = RunSave.load();
    if (s && s.neustart) this.askResume(s.neustart);
  },

  openModal(name) {
    $('#banner').classList.remove('show', 'show2');
    this.bannerT = 0;
    const m = $(`#modal-${name}`);
    m.hidden = false;
    if (!this.modalStack.includes(name)) this.modalStack.push(name);
    m.style.zIndex = 30 + this.modalStack.indexOf(name); // zuletzt geöffnet liegt oben
    if (name === 'settings') this.syncSettings();
    if (name === 'daily') this.showDaily();
    if (name === 'pause' || name === 'gefallen') Sound.ui('fenster'); // alle anderen öffnet ein Knopf, der schon klingt
    const p = m.querySelector('.panel');
    if (p) { p.scrollTop = 0; this.scrollHint(p); }
  },
  // Pfeil über der Knopfleiste, solange weiter unten noch etwas kommt
  scrollHint(p) { p.classList.toggle('mehr', p.scrollHeight - p.clientHeight - p.scrollTop > 14); },
  closeModal(name) {
    $(`#modal-${name}`).hidden = true;
    this.modalStack = this.modalStack.filter((n) => n !== name);
    if (name === 'over') { this.countEnd = null; this.endCount(); Confetti.stop(); }
  },
  back() {
    const top = this.modalStack[this.modalStack.length - 1];
    if (top && top !== 'choice' && top !== 'over' && top !== 'pause' && top !== 'gefallen') { this.closeModal(top); return true; }
    if (this.screen && this.screen !== 'title' && !G) { this.showScreen('title'); return true; }
    return false;
  },

  portraitImg(id, cls = '') {
    if (Portraet.offen(id)) Portraet.neu(id);
    return `<img class="portrait ${cls}" src="${Portraits[id]}" alt="">`;
  },

  // ---------- Unterbrochene Runde (save.js) ----------
  // Liegt eine vor, fragen, ob es weitergehen soll. neustart: gleich nach „Jetzt neu starten“ (true) oder nach
  // einem Grafikverlust ('grafik', siehe boot)
  askResume(neustart) {
    const s = RunSave.load();
    if (!s) return false;
    this.resumeLater = !!neustart;
    $('#resume-text').textContent = neustart === 'grafik' ? 'Dein Handy hat die 3D-Grafik kurz abgeschaltet. Deine Runde wartet auf dich.'
      : neustart ? `Die Grafik steht jetzt auf „${this.qualityName()}“. Deine Runde wartet auf dich.` : 'Deine letzte Runde wurde unterbrochen.';
    $('#btn-discard').textContent = neustart ? 'Später' : 'Neue Runde';
    const c = CHARACTERS.find((x) => x.id === s.char);
    $('#resume-body').innerHTML = `<div class="daily-hero" style="--hero:${c.color}">${this.portraitImg(c.id)}<div><span class="label">${s.daily ? 'Tagesherausforderung' : esc(MAPS[s.map].name)}${s.lvl === 'normal' ? '' : ` · ${esc(DIFFICULTY[s.lvl].name)}`}</span>`
      + `<b>${esc(c.title)} ${esc(c.name)}</b><small>${fmtTime(s.g.time)} überlebt · Stufe ${s.g.level} · ${fmtNum(s.g.kills)} besiegt</small></div></div>`
      + `<div class="resume-weapons">${s.weapons.map((w) => `<span class="wslot${w.evo ? ' evo' : ''}">${Icons.weapon(w.id)}<b class="wlvl">${w.level}</b></span>`).join('')}</div>`;
    this.openModal('resume');
    return true;
  },

  // ---------- Einstellungen ----------
  buildSettings() {
    $('#set-quality').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      Settings.quality = b.dataset.q; Settings.qualityPicked = true; // ab jetzt keine automatische Wahl mehr
      saveSettings(); applyResolution(); this.syncSettings();
    }));
    $('#set-landscape').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => {
      Settings.landscape = b.dataset.l; saveSettings(); applyResolution(); this.syncSettings(); this.updateRotateHint();
    }));
    $('#set-fx').querySelectorAll('button').forEach((b) => b.addEventListener('click', () => { Settings.fx = b.dataset.fx; saveSettings(); Klar.neu(); this.syncSettings(); }));
    for (const key of ['vibrate', 'numbers', 'autoCam']) {
      const el = $(`#set-${key}`);
      el.addEventListener('change', () => { Settings[key] = el.checked; saveSettings(); });
    }
    // Musik, Geräusche, Bildwackeln: Schalter und Regler gehören zusammen. Regler ganz links = aus; nach dem
    // Wiedereinschalten gilt die letzte Stärke.
    for (const key of ['music', 'sfx', 'shake']) {
      const el = $(`#set-${key}`), vol = $(`#vol-${key}`);
      el.addEventListener('change', () => { Settings[key] = el.checked; saveSettings(); Sound.applySettings(); this.syncVolume(key); });
      vol.addEventListener('input', () => {
        const v = Number(vol.value) / 100;
        Settings[key] = v > 0;
        if (v > 0) Settings[key + 'Vol'] = v;
        saveSettings(); Sound.applySettings(); this.syncVolume(key);
        if (key === 'sfx') Sound.sample();
      });
      if (key === 'shake') for (const x of [el, vol]) x.addEventListener('change', () => this.wackelProbe(Wucht.mass()));
    }
    const retro = $('#set-retro');
    retro.addEventListener('change', () => { Settings.pixel = retro.checked; saveSettings(); applyResolution(); });
    const zeiger = $('#set-pointers');
    zeiger.addEventListener('change', () => { Settings.pointers = zeiger.checked; saveSettings(); });
    const lefty = $('#set-lefty');
    lefty.addEventListener('change', () => { Settings.lefty = lefty.checked; saveSettings(); Input.reset(); this.syncSettings(); });
    const sens = $('#set-sens');
    sens.addEventListener('input', () => { Settings.sensitivity = parseFloat(sens.value); saveSettings(); $('#sens-val').textContent = `${Math.round(Settings.sensitivity * 100)}\u00a0%`; });
  },
  // Schatten, Gras, Oberflächen und Leuchten entstehen beim Start. Weicht die Stufe davon ab, steht unter
  // „Grafik“ der Knopf „Jetzt neu starten“ (alles andere in den Einstellungen wirkt sofort).
  startQuality: '',
  qualityName() { return $(`#set-quality [data-q="${Settings.quality}"]`).textContent; },
  syncRestart() {
    const box = $('#q-restart'), on = Settings.quality !== this.startQuality;
    box.hidden = !on;
    if (on) $('#q-restart-text').innerHTML = `<b>„${this.qualityName()}“ gilt nach einem Neustart.</b>${G ? 'Deine Runde wird gesichert und geht danach weiter.' : 'Das dauert nur ein paar Sekunden.'}`;
  },
  restart(grund) {
    saveSettings();
    if (G) {
      RunSave.neustart = grund || true; // gilt auch für das Sichern beim Verlassen der Seite
      RunSave.save();
      const s = RunSave.load();
      if ((!s || !s.neustart) && !grund) { // Gerät voll oder Speicher gesperrt: lieber nicht neu starten als die Runde verlieren
        RunSave.neustart = false;
        $('#q-restart-text').innerHTML = '<b>Deine Runde lässt sich gerade nicht sichern.</b>Spiel sie erst zu Ende und starte dann neu.';
        return;
      }
    }
    // Den Ladebildschirm gleich zeigen, dann neu laden: So blitzt nichts auf
    const l = $('#loading');
    l.classList.remove('done'); l.hidden = false;
    $('#ld-fill').style.transform = 'scaleX(0)'; $('#ld-text').textContent = 'Starte neu …';
    setTimeout(() => location.reload(), 300);
  },
  // Alte Spielstände kennen nur Ein und Aus: dann stehen die Regler auf 80 % (so ist das Spiel abgemischt)
  // Kostprobe: Das Fenster wackelt so stark, wie es eingestellt ist
  wackelProbe(k) {
    const p = $('#set-shake').closest('.panel');
    if (!p || !p.animate || !(k > 0)) return;
    const w = (x, y, d) => ({ transform: `translate(${x * k}px, ${y * k}px) rotate(${d * k}deg)` });
    p.animate([w(0, 0, 0), w(5, -6, 0.9), w(-5, 4, -0.7), w(3, 3, 0.45), w(-2, -2, -0.25), w(0, 0, 0)], { duration: 380, easing: 'ease-in-out' });
  },
  syncVolume(key) {
    const v = key === 'shake' ? Math.round(Wucht.mass() * 100) // alte Spielstände: an
      : Settings[key] ? Math.round((typeof Settings[key + 'Vol'] === 'number' ? Settings[key + 'Vol'] : 0.8) * 100) : 0;
    $(`#set-${key}`).checked = v > 0;
    $(`#vol-${key}`).value = v;
    $(`#vol-${key}`).setAttribute('aria-valuetext', v ? `${v} %` : 'aus');
    $(`#vol-${key}-val`).textContent = v ? `${v}\u00a0%` : 'aus';
  },
  syncSettings() {
    $('#set-quality').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.q === Settings.quality));
    $('#q-auto').hidden = !!Settings.qualityPicked;
    this.syncRestart();
    $('#set-landscape').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.l === (Settings.landscape || 'auto')));
    $('#set-fx').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b.dataset.fx === (KLARHEIT[Settings.fx] ? Settings.fx : 'normal')));
    for (const key of ['vibrate', 'numbers', 'autoCam']) $(`#set-${key}`).checked = !!Settings[key];
    this.syncVolume('music'); this.syncVolume('sfx'); this.syncVolume('shake');
    $('#set-retro').checked = Settings.pixel === true;
    $('#set-pointers').checked = Settings.pointers !== false; // alte Spielstände: an
    $('#set-lefty').checked = Settings.lefty === true;
    document.body.classList.toggle('lefty', Settings.lefty === true);
    $('#set-sens').value = Settings.sensitivity;
    $('#sens-val').textContent = `${Math.round(Settings.sensitivity * 100)}\u00a0%`;
  },

  // ---------- HUD ----------
  showHud(on) {
    this.hud.root.hidden = !on;
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = true; });
    this.screen = null;
    this.cache = {}; this.wlv.length = 0;
    if (on && G) this.hud.portrait.innerHTML = this.portraitImg(G.char.id);
    if (!on) { this.hud.boss.hidden = true; this.hud.root.classList.remove('mit-boss', 'warnung', 'ansturm'); }
    $('#menue').hidden = true; delete $('#app').dataset.reiter; // showScreen holt es zurück
    $('#melde').textContent = '';
    this.updateRotateHint();
  },
  set(key, el, value, fn) {
    if (this.cache[key] === value) return;
    this.cache[key] = value;
    fn(el, value);
  },
  // Wird jedes Bild aufgerufen: Werte werden als Zahlen verglichen, Texte und DOM nur bei Änderungen
  // gebaut bzw. geschrieben (keine Zeichenketten oder Hilfsfunktionen pro Bild).
  wlv: [],
  updateHud(dt) {
    const h = this.hud, p = G.player, s = G.stats, c = this.cache;
    const xp = Math.round((G.xp / G.xpNeed) * 400);
    if (c.xp !== xp) { c.xp = xp; h.xpFill.style.transform = `scaleX(${clamp(xp / 400, 0, 1)})`; }
    if (c.lvl !== G.level) { c.lvl = G.level; h.lvl.textContent = G.level; this.replay(h.lvl, 'up'); }
    const max = Math.round(s.maxHp), hp = Math.min(max, Math.ceil(p.hp));
    if (c.hp !== hp || c.hpMax !== max) {
      c.hp = hp; c.hpMax = max;
      const t = `scaleX(${clamp(hp / max, 0, 1)})`;
      h.hpFill.style.transform = t; h.hpLag.style.transform = t;
      h.hpText.textContent = `${hp} / ${max}`;
      const low = hp / max < 0.3;
      if (c.hpLow !== low) {
        c.hpLow = low;
        h.hpFill.parentElement.classList.toggle('low', low);
        h.root.classList.toggle('low', low); // pulsierender roter Rand
      }
    }
    const gold = Math.floor(G.gold);
    if (c.gold !== gold) { c.gold = gold; h.gold.textContent = gold; }
    const now = performance.now();
    if (this.goldBumpT > 0 && now - this.goldBumpAt > 160) {
      this.goldBumpT = 0; this.goldBumpAt = now;
      this.replay(h.gold.parentElement, 'bump');
    }
    if (c.kills !== G.kills) { c.kills = G.kills; h.kills.textContent = fmtNum(G.kills); }
    if (c.funde !== G.beute.length) { c.funde = G.beute.length; h.funde.hidden = !c.funde; h.funde.lastChild.textContent = c.funde; if (c.funde) this.replay(h.funde, 'bump'); }
    if (c.ruhe !== G.ruhe) {
      c.ruhe = G.ruhe;
      const k = $('#btn-schluss'); k.hidden = !G.ruhe; k.dataset.sicher = ''; k.textContent = 'Runde beenden';
    }
    const left = Ebene.dauer() - (G.ruhe ? G.siegT - G.t0 : Ebene.zeit());
    const final = left <= 0;
    // Schlüssel: angezeigte Sekunde und Farbstufe (gelb unter 60 s, rot in der Verlängerung)
    const tk = final ? -1 - Math.floor(-left) : Math.ceil(left) * 2 + (left < 60 ? 1 : 0);
    if (c.timer !== tk) {
      c.timer = tk;
      h.timer.textContent = final ? `+${fmtTime(-left)}` : fmtTime(Math.ceil(left));
      h.timer.classList.toggle('final', final); h.timer.classList.toggle('soon', !final && left < 60);
    }
    // Unterzeile: ebenfalls über einen Zahlenschlüssel, der Text entsteht nur beim Wechsel
    let sk;
    const rollt = Ansturm.rest(), bis = Ansturm.bis(), warn = bis <= CONFIG.ANSTURM.warnung && !rollt;
    if (G.ruhe) sk = -6;
    else if (rollt) sk = 2000 + Math.ceil(rollt); // Ansturm: so lange noch
    else if (final) {
      let alive = false;
      for (const b of G.bosses) if (b.def.final && b.alive) { alive = true; break; }
      sk = alive ? -2 : -3;
    } else if (bis < 30) sk = (G.miniIdx < Ebene.plan().length ? 1000 : 3000) + Math.ceil(bis); // gleich kommt einer
    else sk = G.ebene === 2 ? -7 : G.nightmare ? -4 : -5;
    if (c.tsub !== sk) {
      c.tsub = sk;
      h.timerSub.textContent = sk > 3000 ? `Endboss in ${sk - 3000} s` : sk > 2000 ? `Ansturm: noch ${sk - 2000} s` : sk > 0 ? `Ansturm in ${sk - 1000} s` : sk === -2 ? 'Endboss!' : sk === -3 ? ''
        : sk === -6 ? 'Ebene geschafft' : sk === -7 ? 'Dämonenwelt · bis zum Endboss' : sk === -4 ? 'Albtraum · bis zum Endboss' : 'bis zum Endboss';
    }
    // Ansturm: roter Rand (in der Warnung pulsierend), Leiste mit der Zeit, die noch bleibt
    const st = rollt ? 2 : warn ? 1 : 0;
    if (c.sturm !== st) {
      c.sturm = st;
      h.root.classList.toggle('warnung', st === 1); h.root.classList.toggle('ansturm', st === 2);
      h.timerSub.classList.toggle('rot', st > 0); h.sturm.hidden = st !== 2;
    }
    if (rollt) {
      const v = Math.round((rollt / CONFIG.ANSTURM.dauer) * 400);
      if (c.sturmV !== v) { c.sturmV = v; h.sturmFill.style.transform = `scaleX(${v / 400})`; }
    }
    const b = G.bossBar, bossOn = !!(b && b.alive);
    if (c.bossOn !== bossOn) { c.bossOn = bossOn; h.boss.hidden = !bossOn; h.root.classList.toggle('mit-boss', bossOn); if (bossOn) h.bossName.textContent = b.def.name; }
    if (bossOn) {
      const v = Math.round((b.hp / b.maxHp) * 1000);
      if (c.bossHp !== v) { c.bossHp = v; h.bossFill.style.transform = `scaleX(${clamp(v / 1000, 0, 1)})`; }
    }
    const cd = Math.round(clamp(p.dashCd / dashPause(), 0, 1) * 40);
    if (c.dash !== cd) { c.dash = cd; h.dash.style.setProperty('--cd', cd / 40); h.dash.classList.toggle('cooling', cd > 0); }
    const wl = this.wlv;
    for (const w of G.weapons) {
      if (wl[w.slot] === w.level) continue;
      wl[w.slot] = w.level;
      const el = $(`#wslot-${w.slot} .wlvl`); if (el) el.textContent = w.level;
    }
    this.updateCombo(now);
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      if (this.bannerT <= 0) $('#banner').classList.remove('show', 'show2');
    }
    if (App.state === 'playing') Guide.update(dt);
    Sound.frame(); // Schritte, Landung, Herzschlag
  },
  // Arschtritt-Serie: Besiegte, die weniger als 2 s Spielzeit auseinanderliegen, zählen zusammen
  updateCombo(now) {
    const h = this.hud;
    if (!h.combo) { h.combo = $('#combo'); h.comboNum = $('#combo-num'); h.comboText = $('#combo-text'); h.comboBar = $('#combo-bar'); }
    G.combo ??= 0; G.comboT ??= -9; G.comboKills ??= G.kills; G.bestCombo ??= 0;
    const n = G.kills - G.comboKills;
    if (n > 0) {
      G.comboKills = G.kills;
      const prev = G.time - G.comboT < COMBO_GAP ? G.combo : 0;
      G.combo = prev + n; G.comboT = G.time;
      if (G.combo > G.bestCombo) G.bestCombo = G.combo;
      COMBO_STEPS.forEach((m, i) => {
        if (prev >= m || G.combo < m) return;
        this.comboText = COMBO_TEXT[i]; this.comboTextT = now + 1900; // der Jubel steht an der Serienanzeige, nicht mitten im Bild
        Sound.reveal(Math.min(4, i + 1)); vibrate(25);
      });
      if (G.combo >= 10 && now - this.comboBumpAt > 150) {
        this.comboBumpAt = now;
        this.replay(h.combo, 'bump');
      }
    } else if (G.combo && G.time - G.comboT >= COMBO_GAP) G.combo = 0;
    const show = G.combo >= 10 ? G.combo : 0, c = this.cache;
    if (c.combo !== show) {
      c.combo = show;
      h.combo.hidden = !show;
      if (show) {
        h.comboNum.textContent = `×${fmtNum(show)}`;
        let tier = 0;
        for (const m of COMBO_STEPS) if (show >= m) tier++;
        h.combo.dataset.tier = tier;
      }
    }
    const jubel = now < this.comboTextT ? this.comboText : 'Arschtritt-Serie';
    if (c.comboText !== jubel) { c.comboText = jubel; h.comboText.textContent = jubel; h.combo.classList.toggle('jubel', jubel !== 'Arschtritt-Serie'); }
    if (show) {
      const v = Math.round(clamp(1 - (G.time - G.comboT) / COMBO_GAP, 0, 1) * 24);
      if (c.comboT !== v) { c.comboT = v; h.comboBar.style.transform = `scaleX(${v / 24})`; }
    }
  },
  comboBumpAt: 0,
  rebuildWeapons() {
    if (!G) return;
    const el = this.hud.weapons;
    el.innerHTML = '';
    for (let i = 0; i < CONFIG.MAX_WEAPONS; i++) {
      const w = G.weapons[i];
      const d = document.createElement('div');
      d.className = 'wslot' + (w ? (w.evo ? ' evo' : '') : ' empty'); // Meisterwaffe: goldener Rahmen
      d.id = `wslot-${i}`;
      d.innerHTML = w ? `${Icons.weapon(w.id)}<b class="wlvl">${w.level}</b>` : '';
      el.appendChild(d);
    }
    this.wlv.length = 0;
  },
  // art: 'warnung' = rot mit Warnstreifen (Ansturm, Endboss)
  banner(title, sub, dur, art = '') {
    const b = $('#banner');
    b.classList.toggle('warnung', art === 'warnung');
    b.innerHTML = `<strong>${esc(title)}</strong>${sub ? `<span>${esc(sub)}</span>` : ''}`;
    this.replay(b, 'show');
    this.bannerT = dur;
  },
  hurtFlash() {
    this.replay($('#vignette'), 'hit');
  },

  // ---------- Kartenwahl ----------
  goldBumpT: 0, goldBumpAt: 0,
  goldBump() { this.goldBumpT = 1; },
  showChoice(choice) {
    const more = G.pendingLevels > 1 ? ` (noch ${G.pendingLevels - 1})` : '';
    const titles = {
      level: [`Stufe ${G.level - G.pendingLevels + 1}!${more}`, 'Wähle eine Verbesserung'],
      chest: ['Truhe geöffnet!', 'Wähle deine Belohnung'],
      shrine: ['Schrein aktiviert!', 'Wähle einen Segen'],
    };
    const [t, s] = titles[choice.source];
    $('#choice-title').textContent = t;
    $('#choice-sub').textContent = s;
    const modal = $('#modal-choice');
    modal.dataset.source = choice.source;
    const box = $('#choice-cards');
    box.innerHTML = '';
    // Truhe: Lichtstrahlen in der Farbe der besten Belohnung, dann klappen die Karten nacheinander auf
    const reveal = choice.source === 'chest' && !choice.shown;
    choice.shown = true;
    modal.classList.remove('reveal');
    let cardDelay = 70, cardStart = 0;
    if (reveal) {
      const best = Math.max(...choice.cards.map((c) => (c.rarity >= 0 ? c.rarity : 2)));
      modal.style.setProperty('--best', RARITIES[best].color);
      void modal.offsetWidth;
      modal.classList.add('reveal');
      if (best >= 3) $('#choice-title').textContent = best >= 4 ? 'Legendär!' : 'Episch!';
      Sound.reveal(best);
      cardDelay = 180; cardStart = 520;
      box.style.pointerEvents = 'none';
      clearTimeout(this.revealTimer);
      this.revealTimer = setTimeout(() => { box.style.pointerEvents = ''; }, cardStart + choice.cards.length * cardDelay);
    } else box.style.pointerEvents = '';
    Sound.deal(choice.cards.length, cardStart, cardDelay);
    box.style.setProperty('--n', choice.cards.length);
    box.classList.toggle('eng', choice.cards.length > 3);
    choice.cards.forEach((c, i) => {
      const r = c.rarity >= 0 ? RARITIES[c.rarity] : null;
      const b = document.createElement('button');
      // unbekannte Kartenarten (z. B. Meisterwaffe) bekommen den goldenen Sonderrahmen
      const known = KNOWN_CARDS.includes(c.kind), shiny = c.rarity >= 3;
      b.className = 'card' + (c.kind === 'newWeapon' ? ' new' : '') + (known ? '' : ' evo');
      b.style.setProperty('--rar', r ? r.color : '#ffcf33');
      const delta = known ? this.cardDelta(c) : '', T = this.cardText(c);
      b.innerHTML = `${shiny ? '<span class="card-glanz"></span>' : ''}
        <span class="card-rar">${c.kind === 'evolve' ? 'Meisterwaffe' : r ? esc(r.name) : 'Neue Waffe'}</span>
        <span class="card-icon">${Icons.card(c)}</span>
        <span class="card-title">${esc(c.title)}</span>
        ${T.sub}
        <span class="card-desc">${esc(c.desc)}</span>
        <span class="card-foot">${delta ? `<span class="card-delta">${esc(delta)}</span>` : ''}${T.tip ? `<span class="card-tip">${Icons.misc('star')}<span>${esc(T.tip)}</span></span>` : ''}</span>`;
      b.style.animationDelay = `${cardStart + i * cardDelay}ms`;
      b.addEventListener('click', () => chooseCard(i));
      box.appendChild(b);
    });
    const rr = $('#btn-reroll');
    if (G.rerolls > 0) { rr.textContent = `Neu würfeln (${G.rerolls})`; rr.disabled = false; } else {
      // Gold-Würfeln: nach den freien Würfen kostet es Gold
      const cost = rerollCost();
      rr.textContent = `Neu würfeln: ${cost} Gold`;
      rr.disabled = G.gold < cost;
    }
    $('#btn-skip').textContent = 'Überspringen (+8 Gold)';
    this.openModal('choice');
  },
  // Zeile unter dem Namen. Hinweise auf Meisterwaffen (hinter „ · “ im Text der Karte) stehen für sich unten.
  cardText(c) {
    let [sub, ...tip] = String(c.sub || '').split(' · ');
    if (c.kind === 'newWeapon') return { sub: this.weaponFacts(c.id) };
    if (c.kind === 'evolve') { const w = G.weapons.find((x) => x.id === c.id); if (w) sub = `Bisher: ${w.def.name}`; }
    if (c.kind === 'blessing') sub = 'gilt für die ganze Runde';
    tip = tip.join(' · ');
    return { sub: `<span class="card-sub">${esc(sub)}</span>`, tip: tip && tip[0].toUpperCase() + tip.slice(1) };
  },
  // Neue Waffe: Schaden je Treffer und wie oft sie zuschlägt – mit den jetzigen Werten des Helden
  weaponFacts(id) {
    const w = newWeapon(id, 0), type = w.def.type;
    computeWeaponStats(w);
    const st = w.st, d = st.duration;
    // Flächen am Boden: so oft trifft es einen Gegner, der bis zum Ende darin steht (Takte wie in weapons.js,
    // das Schwarze Loch knallt am Ende mit dreifachem Schaden)
    const hits = { aura: 1, nova: 1, rain: Math.round(4 * d), root: Math.round(5 * d), vortex: Math.floor((2.6 * d) / 0.3) + 3, smoke: Math.ceil((3.6 * d) / 0.5) }[type] || st.amount;
    const tempo = type === 'orbit' ? 'kreist ständig' : type === 'pet' ? 'jagt ständig'
      : `alle ${numShort(type === 'turret' ? 0.55 / G.stats.attackSpeed : st.cooldown)} s`;
    const dmg = st.damage < 10 && st.damage % 1 ? numDe(st.damage, 1) : fmtNum(st.damage);
    return `<span class="card-facts"><span>${Icons.misc('power')}${hits > 1 ? `${hits}× ` : ''}${dmg} Schaden</span><span>${Icons.misc('clock')}${tempo}</span></span>`;
  },
  hideChoice() { Sound.choiceClosed = performance.now(); this.closeModal('choice'); },
  // Vorher → nachher: zeigt, was eine Karte wirklich bringt
  cardDelta(c) {
    if (c.kind === 'newWeapon') return `Waffe ${G.weapons.length + 1} von ${CONFIG.MAX_WEAPONS}`;
    if (c.kind === 'weaponUp') {
      const w = G.weapons.find((x) => x.id === c.id);
      if (!w || !(c.stat in w.mods)) return '';
      const a = { ...w, mods: { ...w.mods } }, b = { ...w, mods: { ...w.mods, [c.stat]: w.mods[c.stat] + c.value } };
      computeWeaponStats(a); computeWeaponStats(b);
      const d = w.def, st = c.stat;
      if (st === 'cooldown') return `${numDe(a.st.cooldown, 2)} s → ${numDe(b.st.cooldown, 2)} s`;
      if (st === 'area' && !d.area && !d.explode) return `${pctDe(1 + a.mods.area)} → ${pctDe(1 + b.mods.area)}`;
      const key = st === 'area' && !d.area ? 'explode' : st;
      const x = a.st[key], y = b.st[key];
      if (typeof x !== 'number' || typeof y !== 'number') return '';
      const unit = key === 'area' || key === 'explode' ? ' m' : key === 'duration' ? ' s' : '';
      const f = (v) => (key === 'area' || key === 'explode' || key === 'duration' || (v < 10 && v % 1) ? numDe(v, 1) : fmtNum(v));
      return `${f(x)}${unit} → ${f(y)}${unit}`;
    }
    if (c.kind === 'tome' || c.kind === 'blessing') {
      const pair = this.statPair(c.stat, c.value);
      if (!pair) return '';
      const T = TOMES[c.id], lvl = (G.tomes[c.id] || 0) + 1;
      return `${pair[0]} → ${pair[1]}` + (c.kind === 'tome' && T ? ` · Stufe ${lvl}/${T.max || TOME_MAX_LEVEL}` : '');
    }
    return '';
  },
  // Heldenwert vor und nach einem Buch oder Segen
  statPair(stat, v) {
    const s = G.stats, m = G.mods, mb = G.meta || {};
    if (typeof s[stat] !== 'number') return null;
    switch (stat) {
      case 'damage': case 'attackSpeed': case 'area': case 'xpGain': case 'gold': case 'crit': case 'luck': return [pctDe(s[stat]), pctDe(s[stat] + v)];
      case 'armor': return [pctDe(s.armor), pctDe(Math.min(0.7, s.armor + v))];
      case 'evasion': return [pctDe(s.evasion), pctDe(Math.min(0.6, s.evasion + v))];
      case 'speed': { const k = 1 + m.speed + (mb.speed || 0); return [numDe(s.speed, 1), numDe(s.speed * (k + v) / k, 1)]; }
      case 'pickup': { const k = 1 + m.pickup + (mb.pickup || 0); return [`${numDe(s.pickup, 1)} m`, `${numDe(s.pickup * (k + v) / k, 1)} m`]; }
      case 'maxHp': return [Math.round(s.maxHp), Math.round(s.maxHp + v)];
      case 'regen': return [numDe(s.regen, 1), `${numDe(s.regen + v, 1)} LP/s`];
      case 'amount': return [`+${s.amount}`, `+${s.amount + v}`];
      case 'jumps': return [s.jumps, s.jumps + v];
    }
    return null;
  },

  // ---------- Pause ----------
  showPause() {
    this.quitArmed = false;
    $('#btn-quit').textContent = G.ruhe ? 'Runde beenden' : 'Aufgeben';
    $('#pause-info').textContent = `${G.char.title} ${G.char.name} · ${fmtTime(G.time)} · Stufe ${G.level} · ${fmtNum(G.kills)} besiegt`;
    // Tagesherausforderung: die Regeländerungen des Tages anzeigen
    if (G.daily) $('#pause-info').textContent += ` · Tagesherausforderung: ${G.daily.mutators.map((id) => MUTATORS[id].name).join(', ')}`;
    $('#pause-weapons').innerHTML = this.weaponRows();
    const tomes = Object.keys(G.tomes).map((id) => `<span class="tome" title="${esc(TOMES[id].name)}">${Icons.tome(id)}<b>${G.tomes[id]}</b></span>`).join('');
    $('#pause-tomes').innerHTML = tomes || '<span class="muted">Noch keine Bücher</span>';
    const s = G.stats;
    const stats = [
      ['Schaden', `${Math.round(s.damage * 100)} %`], ['Angriffstempo', `${Math.round(s.attackSpeed * 100)} %`],
      ['Fläche', `${Math.round(s.area * 100)} %`], ['Krit', fmtPct(s.crit)], ['Rüstung', fmtPct(s.armor)],
      ['Ausweichen', fmtPct(s.evasion)], ['Tempo', s.speed.toFixed(1).replace('.', ',')], ['Glück', fmtPct(s.luck)],
    ];
    $('#pause-stats').innerHTML = stats.map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    this.openModal('pause');
  },
  hidePause() { this.closeModal('pause'); },
  weaponRows() {
    const L = G.ruest.dmg > 0 ? [...G.weapons, G.ruest] : G.weapons, total = L.reduce((n, w) => n + w.dmg, 0) || 1; // Kräfte der Ausrüstung schlagen mit zu
    return L.map((w) => {
      const share = w.dmg / total;
      return `<tr${w.evo ? ' class="evo"' : ''}><td class="wicon">${w === G.ruest ? Icons.faehig('ruestung') : Icons.weapon(w.id)}</td><td>${w.evo ? '★ ' : ''}${esc(w.def.name)}<small>${w === G.ruest ? 'legendäre Kräfte' : `Stufe ${w.level}`}</small>`
        + `<i class="share" style="--v:${share.toFixed(3)}"></i></td><td class="num">${fmtNum(w.dmg)}<small>${Math.round(share * 100)} %</small></td><td class="num">${fmtNum(w.kills)}</td></tr>`;
    }).join('');
  },

  // ---------- Gefallen: für Diamanten aufstehen ----------
  zeigeGefallen() {
    const last = topEntryKey(G.hurtBy), n = CONFIG.WIEDERBELEBUNG;
    $('#gefallen-body').innerHTML = `<div class="daily-hero" style="--hero:${G.char.color}">${this.portraitImg(G.char.id)}<div><b>${esc(G.char.title)} ${esc(G.char.name)}</b><small>${fmtTime(G.time)} überlebt · Stufe ${G.level} · ${fmtNum(G.kills)} besiegt${last ? `<br>Am meisten zugesetzt hat dir: ${esc(foeName(last))}` : ''}</small></div></div>`
      + `<p>Steh wieder auf, mit vollem Leben und einer Druckwelle, die alles um dich herum wegstößt. Das geht einmal je Runde.</p><p class="muted">Du hast ${diamant(Profile.diamanten || 0)}</p>`;
    $('#btn-aufstehen').innerHTML = `Aufstehen ${diamant(n)}`;
    this.openModal('gefallen');
  },

  // ---------- Rundenende ----------
  showGameOver() {
    const win = G.victory, hero = `${G.char.title} ${G.char.name}`, total = G.starsEarned + G.dailyStars + G.newAch.reduce((n, a) => n + a.stars, 0);
    $('#modal-over').classList.toggle('win', win);
    // Zweite Ebene: bezwungen, oder dort gefallen (die erste zählt trotzdem als Sieg)
    const tief = G.sieg2 ? 2 : win && G.ebene === 2 ? 1 : 0;
    $('#over-title').textContent = tief === 2 ? 'Dämonenwelt bezwungen!' : win ? 'Sieg!' : 'Besiegt!';
    $('#over-hero').innerHTML = this.portraitImg(G.char.id, 'big');
    $('#over-crown').innerHTML = win ? Icons.misc('crown') : '';
    $('#over-sub').textContent = tief === 2 ? `${hero} hat ${bossDef('finalBoss').wen} nach ${fmtTime(G.sieg2)} in der Dämonenwelt bezwungen.`
      : tief ? `${hero} hat ${bossDef('finalBoss', G.map, 1).wen} bezwungen und danach ${fmtTime(Ebene.zeit())} in der Dämonenwelt überlebt.`
      : win ? `${hero} hat ${bossDef('finalBoss').wen} nach ${fmtTime(G.siegT || G.time)} bezwungen.` : this.overCheer();
    $('#over-best').hidden = !G.newBest;
    // Seelen: groß die Summe, klein der Faktor von Schwierigkeit und Karte; woher sie kommen, steht bei den Zahlen
    const from = [['Runde', G.starsEarned], ['Erfolge', total - G.starsEarned - G.dailyStars], ['Tagesherausforderung', G.dailyStars]].filter((x) => x[1] > 0);
    const factor = G.diff.stars !== 1 ? `<small>${esc(G.diff.label)} ×${numShort(G.diff.stars)}</small>` : '';
    let rw = `<div class="reward stars">${Icons.misc('seele')}<b>+${total}</b><span>${total === 1 ? 'Seele' : 'Seelen'}${factor}</span></div>`;
    if (G.diamanten) rw += `<div class="reward stars dia">${Icons.misc('diamant')}<b>+${G.diamanten}</b><span>Diamanten</span></div>`;
    // Freischaltungen zuerst, dann die Erfolge selbst und Zusatzbelohnungen (Tagesherausforderung, Heldenlevel)
    const plate = (icon, kind, name, cls = '') => `<div class="reward ${cls}">${icon}<span><small>${esc(kind)}</small><b>${esc(name)}</b></span></div>`;
    for (const a of G.newAch) for (const g of this.achGifts(a).slice(1)) rw += plate(Icons.misc(g.icon), g.fresh, g.text, 'fresh');
    for (const x of G.extraRewards) rw += plate(x.icon === 'calendar' ? MetaIcons.get('calendar') : Icons.misc(x.icon || 'star'), x.title, x.text || '', 'extra');
    for (const a of G.newAch) rw += plate(Icons.misc('trophy'), `Erfolg · +${a.stars} Seelen`, a.name, 'ach');
    $('#over-rewards').innerHTML = rw;
    $('#over-weg').hidden = win && tief !== 1;
    $('#over-weg').innerHTML = win && tief !== 1 ? '' : this.overPath();
    this.overNext();
    const danger = topEntryKey(G.hurtBy), most = topEntryKey(G.killsBy);
    const stats = [
      ['Dauer', fmtTime(G.time)], ['Ausgeteilter Schaden', fmtNum(G.totalDamage)], ['Erhaltener Schaden', fmtNum(Math.round(G.damageTaken))],
      ['Besiegte Gegner', fmtNum(G.kills)], ['Stufe', G.level], ['Besiegte Bosse', G.bossesKilled],
      ['Gesammeltes Gold', fmtNum(G.goldEarned)], ['Längste Serie', G.bestCombo ? `×${fmtNum(G.bestCombo)}` : '–'],
      ['Größte Gefahr', danger ? foeName(danger) : 'Niemand', 'txt'],
      ['Meistbesiegt', most ? `${foeName(most)} ×${fmtNum(G.killsBy[most])}` : '–', 'txt wide'],
    ];
    if (from.length > 1) stats.push(['Woher die Seelen kommen', from.map(([k, v]) => `${k} ${v}`).join(' · '), 'txt full']);
    $('#over-stats').innerHTML = stats.map(([k, v, c]) => `<div${c ? ` class="${c}"` : ''}><span>${k}</span><b>${esc(v)}</b></div>`).join('');
    $('#over-held').innerHTML = this.overHeld();
    $('#over-funde').innerHTML = this.overFunde();
    $('#over-weapons').innerHTML = this.weaponRows();
    this.openModal('over');
    this.countStars($('#over-rewards .stars b'), total);
    if (win) Confetti.start();
  },
  // Niederlage: ein Satz, der aufbaut
  overCheer() {
    const t = G.time, T = CONFIG.ROUND_SECONDS;
    if (t >= T) return 'So knapp! Nur der Endboss stand noch im Weg.';
    const s = t >= T * 0.8 ? 'Fast geschafft!' : t >= T * 0.6 ? 'Starke Runde!' : t >= T / 3 ? 'Gut gekämpft!' : t >= 120 ? 'Das wird!' : 'Aller Anfang ist schwer.';
    return `${s} Du hast ${fmtTime(t)} von ${fmtTime(T)} durchgehalten.`;
  },
  // Weg durch die Runde: die Bosse auf einem Balken über die ganze Runde, gefüllt bis zu der Stelle, an der Schluss war
  overPath() {
    const T = Ebene.dauer(), weg = G.ebene === 2 ? G.tief : G.bossIds, stops = [...Ebene.plan().map((m) => [m.id, m.t]), ['finalBoss', T]];
    return `<i class="weg-bar" style="--v:${Math.min(1, Ebene.zeit() / T).toFixed(3)}"></i>` + stops.map(([id, t]) => {
      const ok = weg.includes(id), b = !ok && G.bosses.find((q) => q.id === id && q.alive);
      const text = ok ? 'besiegt' : b ? `noch ${Math.max(1, Math.ceil((100 * b.hp) / b.maxHp))}\u00a0%` : fmtTime(t);
      return `<span class="weg-boss${ok ? ' ok' : b ? ' da' : ''}" style="--x:${(t / T).toFixed(3)}" aria-label="${esc(bossDef(id).name)}: ${text}">${Foes.icon(bossDef(id).figur)}${ok ? Icons.misc('check') : ''}<small>${text}</small></span>`;
    }).join('');
  },
  // Erfahrung des Helden: Balken vom alten zum neuen Stand, Levelaufstieg
  overHeld() {
    const id = G.char.id, R = G.ruhm || { vor: 0, plus: 0 }, stand = heroFame(id), rk = rankInfo(id), vor = HERO_RANKS.filter((r) => R.vor >= r.fame).length;
    const von = HERO_RANKS[rk.rank - 1].fame, bis = rk.ziel || stand, alt = vor < rk.rank ? 0 : (R.vor - von) / Math.max(1, bis - von);
    return `<div class="held-zeile">${this.portraitImg(id)}<div><b>${esc(G.char.name)}<span>+${R.plus} Erfahrung</span></b><i class="leiste zwei" style="--v:${rk.progress.toFixed(3)};--w:${clamp(alt, 0, 1).toFixed(3)}"></i>`
      + `<small>${vor < rk.rank ? `<em>Level ${vor} → ${rk.rank}!</em> ` : `Level ${rk.rank} · `}${rk.ziel ? `noch ${rk.ziel - stand} bis Level ${rk.rank + 1}` : 'höchstes Level'}</small></div></div>`;
  },
  // Erbeutete Ausrüstung und heute geschaffte Aufgaben
  overFunde() {
    const F = G.funde || [], A = G.aufgaben || [], weg = F.reduce((n, f) => n + f.seelen, 0);
    return `<div class="fund-reihe"><h3>Erbeutete Ausrüstung</h3>${F.length ? `<div class="stuecke">${F.slice().sort((a, b) => b.r - a.r).map((f) => `<span class="stueck" aria-label="${esc(DINGE[f.a].name)}, ${esc(RARITIES[f.r].name)}">${DingBild.html(f.a, f.r)}<small style="--f:${Rahmen.SELTEN[f.r]}">${esc(DINGE[f.a].name)}</small></span>`).join('')}</div>${weg ? `<p class="muted klein">Dein Lager ist voll: ${F.filter((f) => f.seelen).length === 1 ? 'Ein Stück wurde' : 'Einige Stücke wurden'} zu ${weg} Seelen.</p>` : ''}` : '<p class="muted klein">Diesmal nichts. Elite-Gegner, Schatzräuber und Bosse lassen etwas fallen.</p>'}</div>`
      + `<div class="fund-reihe"><h3>Geschaffte Aufgaben</h3>${A.length ? A.map((a) => `<p class="geschafft">${Icons.misc('check')}<span>${esc(Aufgaben.text(a))}</span>${seele(a.seelen, '+')}</p>`).join('') + '<p class="muted klein">Hol dir die Belohnung unter „Aufgaben“ ab.</p>' : '<p class="muted klein">Diesmal keine.</p>'}</div>`;
  },
  overNext() {
    const goals = this.nextGoals();
    $('#over-next').innerHTML = goals.length ? '<h3>So geht’s weiter</h3>' + goals.slice(0, 3).map((g) => `<div class="ziel${g.go ? ' jetzt' : ''}"><span class="wicon">${g.icon}</span><p>${g.text}${g.v === undefined ? '' : `<i style="--v:${clamp(g.v, 0, 1).toFixed(3)}"></i>`}</p></div>`).join('') : '';
    $('#btn-over-held .punkt').hidden = !PLAETZE.some((p) => Lager.besser(G.char.id, p));
    $('#btn-over-baum .punkt').hidden = !Baum.etwasKaufbar();
  },
  // Konkrete nächste Ziele, das wichtigste zuerst: { icon, text (HTML), v: Fortschritt 0–1, go: lohnt sich sofort }
  nextGoals() {
    const out = [], win = G.victory, b = (t) => `<b>${esc(t)}</b>`, num = (n, one, many) => b(`${n}\u00a0${n === 1 ? one : many}`);
    // Fähigkeiten: was man sich jetzt leisten kann – sonst, was am nächsten liegt
    const S = BAUM.map((s) => ({ s, l: Baum.stufe(s.id) })).filter((x) => x.l < BAUM_MAX && Baum.offen(x.s)).map((x) => ({ ...x, cost: Baum.preis(x.s, x.l) }));
    const label = (x) => `${b(`${x.s.name} Stufe ${x.l + 1}`)}: ${esc(wertText(x.s.stat, Baum.wert(x.s, x.l + 1) - Baum.wert(x.s, x.l)))} für alle Helden`, bild = (x) => Icons[x.s.icon[0]](x.s.icon[1]);
    const can = S.filter((x) => x.cost <= Profile.stars).sort((p, q) => p.l - q.l || q.cost - p.cost)[0], near = S.sort((p, q) => p.cost - q.cost)[0];
    const baum = can ? { icon: bild(can), text: `Deine Seelen reichen für ${label(can)}.`, go: true }
      : near && { icon: bild(near), text: `Noch ${num(near.cost - Profile.stars, 'Seele', 'Seelen')} bis ${label(near)}.`, v: Profile.stars / near.cost };
    const neu = PLAETZE.map((p) => Lager.besser(G.char.id, p)).filter(Boolean).sort((p, q) => q.r - p.r)[0];
    if (neu) out.push({ icon: DingBild.html(neu.a, neu.r), text: `${esc(G.char.name)} hat Besseres zum Anziehen: ${b(DINGE[neu.a].name)} (${esc(RARITIES[neu.r].name.toLowerCase())}).`, go: true });
    // Nächste gesperrte Karte
    const map = Object.values(MAPS).find((M) => M.need && !Profile.ach[M.need]);
    const open = map && { icon: Icons.misc('map'), text: `${esc(map.needText)} – dann öffnet sich die Karte ${b(map.name)}.` };
    if (win) {
      // Nach dem Sieg: die nächste Herausforderung (Karten, Albtraum, alle Helden)
      const A = ['mapAutumn', 'mapMoor', 'mapFrost', 'nightmare', 'allHeroes'].map((id) => ACHIEVEMENTS.find((a) => a.id === id)).filter((a) => a && !Profile.ach[a.id]);
      const a = A.find((x) => x.id !== 'allHeroes' && (x.id === 'nightmare' || mapUnlocked({ mapAutumn: 'autumn', mapMoor: 'moor', mapFrost: 'frost' }[x.id]))) || A[0];
      if (a) out.push({ icon: Icons.misc(a.id === 'nightmare' ? 'nightmare' : a.id === 'allHeroes' ? 'crown' : 'map'), text: `Nächste Herausforderung: ${b(a.desc)} Das bringt ${num(a.stars, 'Seele', 'Seelen')}.` });
    } else if (open) out.push(open);
    if (baum) out[can ? 'unshift' : 'push'](baum);
    // Knapp am Rekord vorbei
    const best = (Store.get(RECORDS_KEY, {})[G.char.id] || {}).best || 0, gap = Math.round(best - Math.min(G.time, CONFIG.ROUND_SECONDS));
    if (!win && !G.newBest && gap > 0 && gap <= 60) out.push({ icon: Icons.misc('trophy'), text: `Nur ${num(gap, 'Sekunde', 'Sekunden')} haben bis zu deinem Rekord von ${b(fmtTime(best))} gefehlt.` });
    if (!win && !G.auferstanden && (Profile.diamanten || 0) < CONFIG.WIEDERBELEBUNG) out.push({ icon: Icons.misc('diamant'), text: `Mit ${num(CONFIG.WIEDERBELEBUNG, 'Diamant', 'Diamanten')} stehst du einmal je Runde wieder auf. Du hast ${Profile.diamanten || 0}.`, v: (Profile.diamanten || 0) / CONFIG.WIEDERBELEBUNG });
    const next = HERO_RANKS[heroRank(G.char.id)];
    if (next) out.push({ icon: Icons.misc('medal'), text: `${esc(G.char.name)} bekommt auf Level\u00a0${heroRank(G.char.id) + 1}: ${b(next.text)}.`, v: rankInfo(G.char.id).progress });
    return out;
  },
  // Seelen hochzählen (mit Münzklang); ein Tipp zeigt gleich das Ergebnis
  countStars(el, to) {
    this.endCount();
    if (to < 2 || calm()) return;
    const steps = Math.min(to, 20);
    let k = 0;
    this.countEnd = () => { el.textContent = `+${to}`; this.replay(el.parentElement, 'pop'); };
    el.textContent = '+0';
    const tick = () => {
      k++;
      if (k >= steps) { Sound.coin(); this.endCount(); vibrate(25); return; }
      el.textContent = `+${Math.round((to * k) / steps)}`; Sound.coin();
      this.countT = setTimeout(tick, 60);
    };
    this.countT = setTimeout(tick, 650);
  },
  endCount() { clearTimeout(this.countT); const f = this.countEnd; this.countEnd = null; if (f) f(); },
};

// Bewegung sparsam: Systemeinstellung „Bewegung reduzieren“
const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

// Konfetti beim Sieg: zwei Kanonen aus den unteren Ecken, nach gut fünf Sekunden ist Schluss
const Confetti = {
  raf: 0, bits: [], COLORS: ['#ffcf6a', '#d8433c', '#ff8a3a', '#b98a4a', '#efe3cf', '#8ff2c4'],
  start() {
    this.stop();
    if (calm()) return;
    const cv = $('#confetti'), low = Settings.quality === 'low', k = Math.min(window.devicePixelRatio || 1, low ? 1 : 1.5);
    cv.hidden = false;
    const w = cv.offsetWidth, h = cv.offsetHeight, ctx = cv.getContext('2d'), s = Math.max(w, h) / 800;
    cv.width = Math.round(w * k); cv.height = Math.round(h * k);
    this.bits = Array.from({ length: low ? 70 : 150 }, (_, i) => {
      const left = i % 2 === 0, a = rand(0.95, 1.4), v = rand(620, 1150) * Math.sqrt(s) * Math.min(1, h / 420 + 0.25);
      return { x: left ? -10 : w + 10, y: h * rand(0.75, 1), vx: Math.cos(a) * v * (left ? 1 : -1) * 1.25, vy: -Math.sin(a) * v, t: -(i % 3) * 0.45 - rand(0, 0.25), r: rand(0, TAU), vr: rand(-9, 9), f: rand(5, 11), b: rand(6, 11) * Math.min(1.3, s + 0.35), c: this.COLORS[i % this.COLORS.length], o: i % 5 === 0 };
    });
    let last = performance.now();
    const step = (now) => {
      const dt = Math.min(0.04, (now - last) / 1000);
      last = now;
      let alive = false;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height);
      for (const q of this.bits) {
        q.t += dt;
        if (q.t < 0) { alive = true; continue; }
        if (q.y > h + 20) continue;
        alive = true;
        // Luftwiderstand bremst den Schuss, danach segelt es flatternd herab
        const d = Math.exp(-dt * 1.9);
        q.vx *= d; q.vy = q.vy * d + 520 * dt;
        q.x += (q.vx + Math.sin(q.t * q.f) * 34) * dt; q.y += q.vy * dt; q.r += q.vr * dt;
        const sy = Math.cos(q.t * q.f * 1.3), c = Math.cos(q.r) * k, n = Math.sin(q.r) * k;
        ctx.setTransform(c, n, -n * sy, c * sy, q.x * k, q.y * k);
        ctx.fillStyle = q.c;
        if (q.o) { ctx.beginPath(); ctx.arc(0, 0, q.b * 0.45, 0, TAU); ctx.fill(); } else ctx.fillRect(-q.b * 0.5, -q.b * 0.3, q.b, q.b * 0.6);
      }
      if (alive) this.raf = requestAnimationFrame(step); else this.stop();
    };
    this.raf = requestAnimationFrame(step);
  },
  stop() { cancelAnimationFrame(this.raf); this.raf = 0; this.bits = []; $('#confetti').hidden = true; },
};

// Arschtritt-Serie: Abstand in Sekunden Spielzeit und Meilensteine mit Jubel
const COMBO_GAP = 2;
const COMBO_STEPS = [50, 100, 250, 500, 1000];
const COMBO_TEXT = ['Das hat gesessen!', 'Tritt auf Tritt!', 'Nicht zu bremsen!', 'Wahnsinn!', 'Du bist der Arschhero!'];
// Kartenarten, die die Vorher-nachher-Zeile kennen; alle anderen gelten als Sonderkarte
const KNOWN_CARDS = ['newWeapon', 'weaponUp', 'tome', 'blessing', 'gold', 'heal'];
const numDe = (v, d) => v.toFixed(d).replace('.', ',');
const numShort = (v) => String(Math.round(v * 100) / 100).replace('.', ','); // höchstens zwei Stellen: 3 · 1,25
const pctDe = (v) => `${Math.round(v * 100)}\u00a0%`;
// Schlüssel mit dem größten Wert (z. B. meistbesiegter Gegner)
function topEntryKey(obj) {
  let best = null;
  for (const k in obj || {}) if (obj[k] > 0 && (best === null || obj[k] > obj[best])) best = k;
  return best;
}
function foeName(k) {
  if (k === 'boss') return 'Bosse';
  if (k === 'lava') return 'Lava';
  return ENEMIES[k] ? ENEMIES[k].name : BOSSES[k] ? bossDef(k).name : k;
}

// Testhilfen für Paket A
Object.assign(window.__rumms, {
  combo: () => (G ? { combo: G.combo, best: G.bestCombo } : null),
  rerollCost: () => (G ? rerollCost() : null),
});
