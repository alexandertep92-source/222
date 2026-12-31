'use strict';
// Arschhero – Hinweise und Gegnerbuch:
//  - Toast: kleine Einblendung unter der Uhr, eine nach der anderen; große Banner haben Vorrang.
//  - Guide: Einstieg in den ersten Runden. Jeder Hinweis kommt genau einmal, dann nie wieder.
//  - Foes: welche Gegner man schon getroffen und wie oft man sie besiegt hat.

const Toast = {
  queue: [], cur: null, t: 0, age: 0, el: null,
  reset() {
    this.queue.length = 0;
    if (this.cur) this.hide();
  },
  // o: { id, prio (klein = zuerst), icon (HTML), title, text, dur, done: () => true, sobald erledigt, touch: 'left' | 'right', pulse: Selektor }
  show(o) {
    if (this.cur && this.cur.id === o.id) return;
    if (this.queue.some((q) => q.id === o.id)) return;
    this.queue.push(o);
    this.queue.sort((a, b) => a.prio - b.prio); // Einstieg der Reihe nach, neue Gegner danach
  },
  hide() {
    const o = this.cur;
    this.cur = null;
    if (this.el) this.el.classList.remove('on');
    $('#ghost-touch').classList.remove('on'); // die Seite bleibt stehen, sonst springt er beim Ausblenden in die Ecke
    if (o && o.pulse) $(o.pulse).classList.remove('pulse');
    if (o && o.onEnd && this.age > 1.5) o.onEnd(); // kaum gesehen (Runde vorbei)? Dann kommt er wieder
  },
  update(dt) {
    if (!this.el) this.el = $('#toast');
    if (UI.bannerT > 0) { // großes Banner (Boss, Horde …): Hinweis wartet so lange
      if (this.cur && !this.held) { this.held = true; this.el.classList.remove('on'); }
      return;
    }
    if (this.held) { this.held = false; if (this.cur) this.el.classList.add('on'); }
    if (this.cur) {
      this.t -= dt; this.age += dt;
      if (this.t <= 0 || (this.cur.done && this.age > 1.6 && this.cur.done())) { this.hide(); this.gap = 0.35; }
      return;
    }
    if (this.gap > 0) { this.gap -= dt; return; }
    const o = this.queue.shift();
    if (!o || (o.done && o.done())) return;
    this.cur = o; this.t = o.dur || 4; this.age = 0;
    this.el.innerHTML = `${o.icon ? `<span class="toast-icon">${o.icon}</span>` : ''}<span class="toast-text">${o.title ? `<b>${esc(o.title)}</b>` : ''}<span>${esc(o.text)}</span></span>`;
    this.el.classList.toggle('foe', !!o.foe);
    this.el.classList.add('on');
    if (o.touch) $('#ghost-touch').className = `on ${o.touch}`; // für Linkshänder per CSS gespiegelt
    if (o.pulse) $(o.pulse).classList.add('pulse');
  },
  held: false, gap: 0,
};

// ---------- Einstieg ----------
// when: ab wann der Hinweis passt · done: erledigt (blendet früher aus) · text: [Handy, Tastatur, Handy für Linkshänder]
const near = (list, r, ok) => list.some((o) => ok(o) && (o.x - G.player.x) ** 2 + (o.z - G.player.z) ** 2 < r * r);
const GUIDE = [
  { id: 'move', title: 'Laufen', text: ['Links auf den Bildschirm tippen und ziehen', 'WASD oder Pfeiltasten', 'Rechts auf den Bildschirm tippen und ziehen'], touch: 'left', dur: 25,
    when: () => G.time > 1, done: () => Guide.moved > 1 },
  { id: 'auto', title: 'Angriff läuft von allein', text: ['Lauf, weich aus und halte die Horde in Reichweite', 'Lauf, weich aus und halte die Horde in Reichweite'], dur: 4.5,
    when: () => Guide.moved > 1.5 && G.time > 4 },
  { id: 'gems', title: 'Kristalle sammeln', text: ['Sie bringen dich auf die nächste Stufe', 'Sie bringen dich auf die nächste Stufe'], dur: 6,
    when: () => G.level === 1 && Pickups.gems.length > 1, done: () => G.level > 1 },
  { id: 'cam', title: 'Kamera drehen', text: ['Rechts auf dem Bildschirm wischen', 'Mit Q und E', 'Links auf dem Bildschirm wischen'], touch: 'right', dur: 7,
    when: () => G.time > 20, done: () => G.camTouched > 0.2 },
  { id: 'dash', title: 'Sprint', text: ['Ein kurzer Spurt, bei dem dich nichts trifft', 'Umschalt: ein kurzer Spurt, bei dem dich nichts trifft'], pulse: '#btn-dash', dur: 7,
    when: () => G.time > 38, done: () => G.player.dashT > 0 },
  { id: 'jump', title: 'Hoch springen', text: ['Sprung gedrückt halten – so kommst du über Felsen und Gegner', 'Leertaste gedrückt halten – so kommst du über Felsen und Gegner'], pulse: '#btn-jump', dur: 7,
    when: () => G.time > 62, done: () => Input.jumpHeld && G.player.vy > 0 && G.time > 63 },
  { id: 'chest', title: 'Genug Gold für eine Truhe', text: ['Folge dem gelben Pfeil und lauf hinein', 'Folge dem gelben Pfeil und lauf hinein'], dur: 7,
    when: () => G.time > 25 && G.gold >= chestPrice() && G.chests.some((c) => !c.opened && !c.free), done: () => G.chestsOpened > 0 },
  { id: 'shrine', title: 'Schrein', text: ['Bleib im Kreis stehen, bis er leuchtet: Das gibt einen Segen', 'Bleib im Kreis stehen, bis er leuchtet: Das gibt einen Segen'], dur: 7,
    when: () => near(G.shrines, 13, (s) => !s.used), done: () => G.shrines.some((s) => s.used) },
  { id: 'elite', title: 'Elite-Gegner', text: ['Größer und zäher – dafür lässt er eine Gratistruhe fallen', 'Größer und zäher – dafür lässt er eine Gratistruhe fallen'], dur: 5,
    when: () => near(G.enemies, 22, (e) => e.alive && e.elite) },
  { id: 'boss', title: 'Bosskampf', text: ['Raus aus roten Kreisen, und spring über die Schockwellen', 'Raus aus roten Kreisen, und spring über die Schockwellen'], dur: 6,
    when: () => G.bosses.some((b) => b.alive) },
];
const Guide = {
  moved: 0, checkT: 0,
  start() {
    this.moved = 0; this.checkT = 0;
    Toast.reset();
    if (!Profile.tips || typeof Profile.tips !== 'object') Profile.tips = {};
    this.open = GUIDE.filter((g) => !Profile.tips[g.id]);
  },
  open: [],
  // Läuft jedes Bild; die Bedingungen werden nur viermal pro Sekunde geprüft
  update(dt) {
    if (G.player.moving) this.moved += dt;
    this.checkT -= dt;
    if (this.checkT <= 0 && this.open.length) {
      this.checkT = 0.25;
      for (let i = 0; i < this.open.length; i++) {
        const g = this.open[i];
        if (!g.when()) continue;
        this.open.splice(i, 1);
        Toast.show({
          id: `tip-${g.id}`, prio: GUIDE.indexOf(g), title: g.title, text: g.text[!UI.coarse ? 1 : Settings.lefty && g.text[2] ? 2 : 0], dur: g.dur, done: g.done,
          icon: Icons.misc('tip'), touch: UI.coarse ? g.touch : null, pulse: UI.coarse ? g.pulse : null,
          onEnd: () => { Profile.tips[g.id] = 1; saveProfile(); },
        });
        break;
      }
    }
    Toast.update(dt);
  },
};

// ---------- Gegnerbuch ----------
// Kapitel: jede Karte mit ihren Gegnern und ihren vier Bossen, zuletzt, wer überall vorkommt. FOE_LIST ist zugleich die
// Reihenfolge der Bilder in assets/foes.webp (FOE_COLS Felder je Zeile, siehe tools/render-foes.mjs).
const FOE_BUCH = [
  ...Object.keys(MAPS).map((id) => ({ name: MAPS[id].name, ids: [...volkVon(id).filter((e) => !ENEMY_UEBERALL.includes(e)), ...Object.keys(BOSSES).map((r) => bossDef(r, id).figur)] })),
  { name: 'Auf jeder Karte', ids: ENEMY_UEBERALL },
];
const FOE_LIST = FOE_BUCH.flatMap((k) => k.ids), FOE_COLS = 8;
const Foes = {
  book() {
    if (!Profile.foes || typeof Profile.foes !== 'object') Profile.foes = {};
    const b = Profile.foes;
    // Früher gab es auf allen Karten dieselben vier Bosse: Ihre Einträge gehören jetzt den Grünen Hügeln
    for (const r in BOSSES) if (b[r] !== undefined) { const id = bossDef(r, 'hills').figur; b[id] = (b[id] || 0) + b[r]; delete b[r]; }
    return b;
  },
  def(id) { return ENEMIES[id] || bossFigur(id); },
  known(id) { return this.book()[id] !== undefined; },
  count() { return FOE_LIST.filter((id) => this.known(id)).length; },
  // Bild aus dem Bogen assets/foes.webp
  icon(id, cls = '') {
    const i = FOE_LIST.indexOf(id), c = i % FOE_COLS, r = Math.floor(i / FOE_COLS), rows = Math.ceil(FOE_LIST.length / FOE_COLS);
    return `<i class="foe-pic ${cls}" style="background-size:${FOE_COLS}00% ${rows}00%;background-position:${(c * 100) / (FOE_COLS - 1)}% ${(r * 100) / (rows - 1)}%"></i>`;
  },
  // Zum ersten Mal in dieser Runde aufgetaucht: neue Arten ins Buch eintragen, besondere kurz vorstellen
  meet(id) {
    const d = this.def(id), fresh = !this.known(id);
    if (fresh) { this.book()[id] = 0; saveProfile(); }
    if (d.hint) Toast.show({ id: `foe-${id}`, prio: 99, foe: true, icon: this.icon(id), title: `${fresh ? 'Neu: ' : ''}${d.name}`, text: d.hint, dur: fresh ? 4.5 : 2.6 });
  },
  // Bosse kündigt das große Banner an, sie kommen nur ins Buch (rolle: slimeKing, golemLord …)
  meetBoss(rolle) { const id = bossDef(rolle).figur; if (!this.known(id)) { this.book()[id] = 0; saveProfile(); } },
  // Rundenende: Besiegte dazuzählen
  add(kills, bosses) {
    const b = this.book();
    for (const id in kills) b[id] = (b[id] || 0) + kills[id];
    for (const r of bosses) { const id = bossDef(r).figur; b[id] = (b[id] || 0) + 1; }
  },
  render() {
    const b = this.book();
    $('#foe-count').textContent = `${this.count()} / ${FOE_LIST.length}`;
    const karte = (id) => {
      const d = this.def(id), ok = this.known(id), boss = !!BOSS_FIGUREN[id];
      return `<div class="foe-card${ok ? '' : ' unknown'}${boss ? ' boss' : ''}">${this.icon(id)}<div><b>${ok ? esc(d.name) : '???'}</b>`
        + `<small>${ok ? esc(d.info || d.hint) : boss ? 'Diesem Boss bist du noch nicht begegnet.' : 'Noch nicht begegnet.'}</small>`
        + `${ok ? `<em>${b[id].toLocaleString('de-DE')}× besiegt</em>` : ''}</div></div>`;
    };
    $('#foe-list').innerHTML = FOE_BUCH.map((k) => `<h3>${esc(k.name)} <span>${k.ids.filter((id) => this.known(id)).length} / ${k.ids.length}</span></h3>${k.ids.map(karte).join('')}`).join('');
  },
};
