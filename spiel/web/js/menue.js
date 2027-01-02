'use strict';
// Arschhero – Menü: Reiter am Rand, dahinter Kampf, Held mit Ausrüstung, Fähigkeiten, Schmiede und Aufgaben.
// Erweitert UI (ui.js). Bildschirme heißen #scr-<id>; App.state ist beim Helden 'select', sonst 'title'.
const REITER = [
  { id: 'title', name: 'Kampf', icon: 'kampf' },
  { id: 'select', name: 'Held', icon: 'helm' },
  { id: 'baum', name: 'Fähigkeiten', icon: 'zweige' },
  { id: 'schmiede', name: 'Schmiede', icon: 'amboss' },
  { id: 'aufgaben', name: 'Aufgaben', icon: 'liste' },
];
const HELD_TABS = [['lager', 'Ausrüstung'], ['werte', 'Werte'], ['aussehen', 'Aussehen']];
// Umriss für leere Plätze und die Auswahl der Sorte
const SORTE_BILD = { kopf: 'eisenhelm', brust: 'kettenhemd', umhang: 'nachtumhang', kette: 'blutstein', ring: 'ringLeben', schuhe: 'marschstiefel' };
const STUFE_NAME = (r) => RARITIES[r].name;
const zahl = (n) => n.toLocaleString('de-DE');
const seele = (n, plus = '') => `<span class="preis">${Icons.misc('seele')}${plus}${zahl(n)}</span>`;
const diamant = (n, plus = '') => `<span class="preis dia">${Icons.misc('diamant')}${plus}${zahl(n)}</span>`;
const punkt = (an) => (an ? '<span class="punkt" aria-label="Hier gibt es etwas"></span>' : '');

Object.assign(UI, {
  heldTab: 'lager', platz: null, sorte: null, wahl: 0, knoten: BAUM[0].id, haupt: 0, mit: [], aufTab: 'tag', sicher: '', hutBilder: {},

  menueBauen() {
    $('#reiter').innerHTML = REITER.map((r) => `<button type="button" role="tab" data-reiter="${r.id}">${Icons.misc(r.icon)}<span>${r.name}</span><i class="punkt" hidden></i></button>`).join('');
    $('#btn-rotate').innerHTML = Icons.misc('drehen'); $('#btn-help').innerHTML = Icons.misc('frage'); $('#btn-settings').innerHTML = Icons.misc('zahnrad');
    $('#held-tabs').innerHTML = HELD_TABS.map(([id, name]) => `<button type="button" role="tab" data-held="${id}">${name}</button>`).join('');
    // Ein Zuhörer fürs ganze Menü: Der Inhalt entsteht immer wieder neu, die Knöpfe sagen selbst, was sie tun
    const an = (sel, fn) => $(sel).addEventListener('click', (e) => { const b = e.target.closest('button'); if (b && !b.disabled) { Sound.init(); fn(b.dataset, b); } });
    an('#reiter', (d) => this.showScreen(d.reiter));
    an('#stand-seelen', () => this.showScreen('baum'));
    an('#stand-dia', () => this.melde('Diamanten', 'Für geschaffte Ebenen, die Tagesherausforderung, tägliche Aufgaben und am siebten Login-Tag', Icons.misc('diamant')));
    an('#schwer', (d) => this.setDifficulty(d.lvl));
    an('#kampf-held', () => this.showScreen('select'));
    an('#btn-login', () => this.showScreen('aufgaben', 'tag'));
    an('#held-tabs', (d) => this.heldTabs(d.held));
    for (const s of ['#plaetze-l', '#plaetze-r']) an(s, (d) => this.platzWaehlen(d.platz));
    an('#held-lager', (d) => this.lagerKnopf(d));
    an('#held-aussehen', (d) => this.hutWaehlen(d.hut));
    an('#baum-aeste', (d) => { this.knoten = d.knoten; this.zeigeBaum(); });
    an('#baum-info', () => this.lernen());
    for (const s of ['#schmiede-amboss', '#schmiede-lager']) an(s, (d, b) => this.schmiedeKnopf(d, b));
    an('#pane-tag', (d) => this.tagKnopf(d));
    for (const t of ['tag', 'ach', 'foes']) an(`#tab-${t}`, () => this.zeigeAufgaben(t));
    // Lange Listen: Kante zeigen, solange unten noch etwas kommt
    document.querySelectorAll('.fach').forEach((f) => f.addEventListener('scroll', () => this.rollt(f), { passive: true }));
  },
  // Inhalt erneuern, ohne dass die Liste darin nach oben springt
  fuellen(F, html) {
    const alt = F.querySelector('.rolle'), oben = alt ? alt.scrollTop : 0;
    F.innerHTML = html;
    const R = F.querySelector('.rolle');
    if (!R) return;
    R.scrollTop = oben;
    R.addEventListener('scroll', () => this.rollt(R), { passive: true });
    this.rollt(R);
  },
  rollt(f) { f.classList.toggle('mehr-oben', f.scrollTop > 4); f.classList.toggle('mehr-unten', f.scrollHeight - f.clientHeight - f.scrollTop > 6); },

  // ---------- Bildschirme ----------
  showScreen(name, teil) {
    if (!REITER.some((r) => r.id === name)) name = 'title';
    document.querySelectorAll('.screen').forEach((s) => { s.hidden = s.id !== `scr-${name}`; });
    this.screen = name; this.sicher = '';
    $('#menue').hidden = false;
    $('#app').dataset.reiter = name;
    document.querySelectorAll('#reiter button').forEach((b) => b.setAttribute('aria-selected', b.dataset.reiter === name));
    App.state = name === 'select' ? 'select' : 'title';
    showPreview();
    withMap(mapId()); // nach der Tagesherausforderung oder dem Ansehen einer gesperrten Karte zurück zur eigenen
    if (name === 'title') { this.showMap(mapId()); if (this.entered) setTimeout(() => Portraet.vorbereiten(), 600); }
    if (name === 'select') { this.buildHeroList(); this.showHero(this.selected); }
    if (name === 'baum') this.zeigeBaum();
    if (name === 'schmiede') this.zeigeSchmiede();
    if (name === 'aufgaben') this.zeigeAufgaben(teil || this.aufTab);
    this.standNeu();
    this.updateRotateHint();
  },
  // Seelen, Diamanten, rote Punkte und die Kacheln unter „Kampf“
  standNeu() {
    $('#stand-seelen').innerHTML = Icons.misc('seele') + `<b>${zahl(Profile.stars)}</b>`;
    $('#stand-dia').innerHTML = Icons.misc('diamant') + `<b>${zahl(Profile.diamanten || 0)}</b>`;
    const id = this.selected, besser = PLAETZE.some((p) => Lager.besser(id, p));
    const an = { select: besser, baum: Baum.etwasKaufbar(), schmiede: Schmiede.moeglich(), aufgaben: Login.bereit() || Aufgaben.offen() > 0 };
    document.querySelectorAll('#reiter button').forEach((b) => { b.querySelector('.punkt').hidden = !an[b.dataset.reiter]; });
    if (this.screen !== 'title') return;
    const c = CHARACTERS.find((x) => x.id === id) || CHARACTERS[0], rk = rankInfo(c.id), key = dailyDone();
    $('#kampf-held').style.setProperty('--hero', c.color);
    $('#kampf-held').innerHTML = `${this.portraitImg(c.id)}<span><small>Dein Held</small><b>${esc(c.name)}</b><small class="lv">Level ${rk.rank}</small></span>${punkt(besser)}`;
    $('#btn-daily').innerHTML = `<i class="bild">${MetaIcons.get('calendar')}</i><span><small>Heute</small><b>Heraus&shy;forderung</b><small class="${key ? 'gut' : 'lv'}">${key ? 'geschafft' : `bis zu ${diamant(DAILY.diamanten)}`}</small></span>`;
    const offen = Login.bereit(), B = LOGIN[Login.tag()];
    $('#btn-login').innerHTML = `<i class="bild">${Icons.misc(B.diamanten ? 'diamant' : 'geschenk')}</i><span><small>Login-Bonus</small><b>Tag ${offen ? Login.tag() + 1 : (Login.tag() || 7)}</b><small class="${offen ? 'lv' : 'gut'}">${offen ? 'abholen!' : 'abgeholt'}</small></span>${punkt(offen)}`;
  },
  // Meldung am unteren Rand: Titel, Text, Bild; verschwindet von selbst
  melde(titel, text, bild, farbe = '#ffcf6a', dauer = 3400) {
    const M = $('#melde'), d = document.createElement('div');
    d.className = 'melde-zeile'; d.style.setProperty('--f', farbe);
    d.innerHTML = `<span class="melde-bild">${bild || ''}</span><span><b>${esc(titel)}</b>${text ? `<small>${esc(text)}</small>` : ''}</span>`;
    M.appendChild(d);
    while (M.children.length > 3) M.firstChild.remove();
    setTimeout(() => { d.classList.add('weg'); setTimeout(() => d.remove(), 300); }, dauer);
  },
  // Ausrüstung aufgesammelt (Beute.fund)
  fund(a, r) { this.melde(DINGE[a].name, STUFE_NAME(r), DingBild.html(a, r), Rahmen.SELTEN[r], r >= 3 ? 4200 : 2600); },

  // ---------- Kampf: Karte und Schwierigkeit ----------
  // mapView ist die gerade gezeigte Karte: Gesperrte darf man sich ansehen, gespielt wird auf mapId()
  mapView: 'hills',
  showMap(id) {
    const M = MAPS[id], ok = mapUnlocked(id);
    this.mapView = id;
    $('#map-pick').classList.toggle('locked', !ok);
    $('#map-name').innerHTML = `${ok ? '' : Icons.misc('lock')}<span>${esc(M.name)}</span>${Profile.mapWins && Profile.mapWins[id] ? Icons.misc('check') : ''}${Profile.ebenen && Profile.ebenen[id] && Profile.ebenen[id][1] ? Icons.misc('daemon') : ''}`;
    $('#map-info').textContent = !ok ? M.needText : M.stars === 1 ? M.info : `${M.info} · Seelen\u00a0×${numDe(M.stars, 1)}`;
    this.setDifficulty(difficultyId(), true);
  },
  stepMap(d) {
    const ids = Object.keys(MAPS), id = ids[(ids.indexOf(this.mapView) + d + ids.length) % ids.length];
    if (mapUnlocked(id)) { Profile.map = id; saveProfile(); }
    this.showMap(id);
    withMap(id);
  },
  // Schwierigkeit wählen (quiet: nur anzeigen, was schon eingestellt ist)
  setDifficulty(id, quiet) {
    const info = $('#lvl-info');
    if (id === 'nightmare' && !nightmareUnlocked()) { info.textContent = 'Albtraum gibt es nach deinem ersten Sieg.'; this.replay(info, 'nudge'); return; }
    if (!quiet) { Profile.level = id; saveProfile(); }
    $('#schwer').innerHTML = Object.keys(DIFFICULTY).map((k) => { const zu = k === 'nightmare' && !nightmareUnlocked(); return `<button type="button" role="radio" data-lvl="${k}" aria-checked="${k === id}"${zu ? ' class="lock"' : ''}>${zu ? Icons.misc('lock') : ''}${DIFFICULTY[k].name}</button>`; }).join('');
    info.className = 'lvl-info'; info.textContent = DIFFICULTY[id].info;
    const b = $('#btn-start'), ok = mapUnlocked(this.mapView);
    b.disabled = !ok;
    b.textContent = ok ? 'Kämpfen' : 'Noch gesperrt';
    b.classList.toggle('blut', ok && id === 'nightmare');
  },

  // ---------- Held ----------
  buildHeroList() {
    const list = $('#hero-list');
    list.innerHTML = '';
    for (const c of CHARACTERS) {
      const b = document.createElement('button');
      b.className = 'hero-chip' + (c.id === this.selected ? ' active' : '');
      b.dataset.id = c.id;
      b.style.setProperty('--hero', c.color);
      b.innerHTML = `${this.portraitImg(c.id)}<span class="hero-chip-name">${esc(c.name)}</span><span class="chip-rank" aria-label="Level ${heroRank(c.id)}">${heroRank(c.id)}</span>`;
      b.addEventListener('click', () => { Sound.init(); this.platz = null; this.wahl = 0; this.showHero(c.id); });
      list.appendChild(b);
    }
  },
  showHero(id) {
    const c = CHARACTERS.find((x) => x.id === id) || CHARACTERS[0];
    this.selected = c.id;
    Settings.char = c.id; saveSettings();
    document.querySelectorAll('.hero-chip').forEach((b) => b.classList.toggle('active', b.dataset.id === c.id));
    $('#scr-select').style.setProperty('--hero', c.color);
    $('#held-schild').innerHTML = `<b>${esc(c.title)} ${esc(c.name)}</b><span>Level ${heroRank(c.id)}</span>`;
    this.zeigePlaetze();
    this.heldTabs(this.heldTab);
  },
  held() { return CHARACTERS.find((c) => c.id === this.selected); },
  heldTabs(t) {
    this.heldTab = t; this.sicher = '';
    document.querySelectorAll('#held-tabs button').forEach((b) => b.setAttribute('aria-selected', b.dataset.held === t));
    $('#held-lager').hidden = t !== 'lager'; $('#hero-detail').hidden = t !== 'werte'; $('#held-aussehen').hidden = t !== 'aussehen';
    if (t === 'lager') this.zeigeLager(); else if (t === 'werte') this.zeigeWerte(); else this.zeigeHuete();
  },
  // Die acht Plätze links und rechts der Figur
  zeigePlaetze() {
    const c = this.held(), bau = (p) => {
      const s = platzSorte(p), d = Lager.getragen(c.id, p), name = p === 'waffe' ? 'Waffe' : SORTEN[s].name;
      const bild = p === 'waffe' ? `<span class="ding f0"><i>${Icons.weapon(c.weapons[0])}</i></span>` : d ? DingBild.html(d.a, d.r)
        : `<span class="ding fleer"><i class="umriss" style="-webkit-mask-image:var(--d-${SORTE_BILD[s]});mask-image:var(--d-${SORTE_BILD[s]})"></i></span>`;
      const text = p === 'waffe' ? WEAPONS[c.weapons[0]].name : d ? `${DINGE[d.a].name}, ${STUFE_NAME(d.r)}` : 'leer';
      return `<button type="button" class="platz${this.heldTab === 'lager' && this.platz === p ? ' an' : ''}" data-platz="${p}" aria-label="${name}: ${esc(text)}">${bild}${Lager.besser(c.id, p) ? '<i class="besser"></i>' : ''}</button>`;
    };
    $('#plaetze-l').innerHTML = PLAETZE.slice(0, 4).map(bau).join('');
    $('#plaetze-r').innerHTML = PLAETZE.slice(4).map(bau).join('');
  },
  platzWaehlen(p) {
    if (p === 'waffe') { this.heldTabs('werte'); return; }
    const gleich = this.platz === p && this.heldTab === 'lager', d = Lager.getragen(this.selected, p);
    this.platz = gleich ? null : p;
    this.sorte = gleich ? null : platzSorte(p);
    this.wahl = gleich ? 0 : d ? d.n : 0;
    this.heldTab = 'lager';
    this.zeigePlaetze(); this.heldTabs('lager');
  },
  // Auswahl der Sorte über der Liste
  sortenZeile(jetzt) {
    return `<div class="sorten" role="group" aria-label="Sorte"><button type="button" data-sorte="" aria-pressed="${!jetzt}">Alle</button>${Object.keys(SORTEN).map((s) => `<button type="button" data-sorte="${s}" aria-pressed="${jetzt === s}" aria-label="${SORTEN[s].viele}"><i style="background-image:var(--d-${SORTE_BILD[s]})"></i></button>`).join('')}</div>`;
  },
  // Ein Stück in der Liste
  stueck(d, cls = '') {
    const wer = Lager.traeger(d.n);
    return `<button type="button" class="stueck${cls}" data-n="${d.n}" aria-label="${esc(DINGE[d.a].name)}, ${STUFE_NAME(d.r)}">${DingBild.html(d.a, d.r)}${wer ? `<img class="traegt" src="${Portraits[wer.held]}" alt="">` : ''}${d.neu ? '<i class="punkt"></i>' : ''}</button>`;
  },
  zeigeLager() {
    const id = this.selected, L = Lager.sortiert(Profile.lager.filter((d) => !this.sorte || DINGE[d.a].sorte === this.sorte)), d = Lager.ding(this.wahl);
    const lose = Lager.lose(0).length, geht = PLAETZE.some((p) => Lager.besser(id, p));
    const liste = L.length ? `<div class="stuecke">${L.map((x) => this.stueck(x, x.n === this.wahl ? ' an' : '')).join('')}</div>`
      : `<p class="leer">${this.sorte ? `Noch keine ${SORTEN[this.sorte].viele}.` : 'Dein Lager ist leer.'} Elite-Gegner, Schatzräuber und Bosse lassen Ausrüstung fallen.</p>`;
    $('#held-lager').classList.toggle('mit-karte', !!d);
    this.fuellen($('#held-lager'), this.sortenZeile(this.sorte) + `<div class="rolle">${liste}</div>` + (d ? this.dingKarte(d, id)
      : `<div class="lager-fuss">${Profile.lager.length > LAGER_MAX * 0.7 ? `<span class="platzzahl">Lager ${Profile.lager.length} von ${LAGER_MAX}</span>` : ''}${lose >= 1 ? `<button type="button" class="btn small" data-tu="aufraeumen">${this.sicher === 'aufraeumen' ? 'Wirklich?' : `Graue zerlegen ${seele(lose * STUFEN.seelen[0], '+')}`}</button>` : ''}<button type="button" class="btn gold small" data-tu="beste"${geht ? '' : ' disabled'}>Beste anlegen</button></div>`));
  },
  // Karte eines Stücks: Bild, Werte im Vergleich zum getragenen, Kraft, Knöpfe
  dingKarte(d, held) {
    const D = DINGE[d.a], wer = Lager.traeger(d.n), selbst = wer && wer.held === held, T = Profile.traegt[held] || {};
    const ziel = D.sorte !== 'ring' ? D.sorte : selbst ? wer.platz : this.platz === 'ring1' || this.platz === 'ring2' ? this.platz : !Lager.ding(T.ring1) ? 'ring1' : !Lager.ding(T.ring2) ? 'ring2' : 'ring1';
    const alt = selbst ? null : Lager.getragen(held, ziel), neu = Lager.werte(d), W = new Map(neu);
    const altW = alt ? new Map(Lager.werte(alt)) : null, zeilen = neu.map(([k, v]) => [k, v, altW ? v - (altW.get(k) || 0) : 0]);
    if (altW) for (const [k, v] of altW) if (!W.has(k)) zeilen.push([k, 0, -v]);
    const diff = (k, x) => (Math.abs(x) < 1e-6 ? '' : `<em class="${x > 0 ? 'auf' : 'ab'}">${wertZahl(k, Math.abs(x)).slice(1)}</em>`);
    const kraft = D.kraft && KRAEFTE[D.kraft];
    return `<div class="karte" style="--f:${Rahmen.SELTEN[d.r]}"><div class="karte-kopf">${DingBild.html(d.a, d.r)}<div><b>${esc(D.name)}</b><small>${STUFE_NAME(d.r)} · ${SORTEN[D.sorte].name}${wer && !selbst ? ` · trägt ${esc(CHARACTERS.find((c) => c.id === wer.held).name)}` : ''}</small></div><button type="button" class="zu" data-tu="zu" aria-label="Schließen"></button></div><div class="karte-text">`
      + `<ul class="werte">${zeilen.map(([k, v, x]) => `<li${v ? '' : ' class="fehlt"'}><span>${WERTE[k].name}</span><b>${v ? wertZahl(k, v) : '–'}</b>${diff(k, x)}</li>`).join('')}</ul>`
      + (kraft ? `<p class="kraft${d.r >= 4 ? '' : ' zu'}"><b>${d.r >= 4 ? '' : 'Legendär: '}${esc(kraft.name)}</b> ${esc(kraft.text)}</p>` : '')
      + `</div><div class="knoepfe">${selbst ? '<button type="button" class="btn small" data-tu="ab">Ablegen</button>' : `<button type="button" class="btn gold small" data-tu="an">${wer ? 'Übernehmen' : alt ? 'Tauschen' : 'Anlegen'}</button>`}`
      + `${d.r < 4 ? `<button type="button" class="btn small" data-tu="schmiede">Schmieden</button>` : ''}${wer ? '' : `<button type="button" class="btn small" data-tu="weg">${this.sicher === 'weg' ? 'Wirklich?' : `Zerlegen ${seele(STUFEN.seelen[d.r], '+')}`}</button>`}</div></div>`;
  },
  lagerKnopf(d) {
    const id = this.selected, war = this.sicher;
    this.sicher = '';
    if (d.sorte !== undefined) { this.sorte = d.sorte || null; this.platz = null; this.wahl = 0; } else if (d.n) {
      const n = +d.n, x = Lager.ding(n);
      this.wahl = this.wahl === n ? 0 : n;
      if (x && x.neu) { delete x.neu; saveProfile(); }
    } else if (d.tu === 'zu') this.wahl = 0;
    else if (d.tu === 'an') { const p = Lager.anlegen(id, this.wahl, this.platz); if (p) { this.platz = null; Sound.anlegen(); vibrate(20); } } else if (d.tu === 'ab') { const w = Lager.traeger(this.wahl); if (w) Lager.ablegen(w.held, w.platz); } else if (d.tu === 'schmiede') { this.haupt = this.wahl; this.mit = []; this.showScreen('schmiede'); return; } else if (d.tu === 'beste') { const n = Lager.besteAnlegen(id); if (n) { Sound.anlegen(); vibrate(20); this.melde('Beste Ausrüstung angelegt', n === 1 ? 'Ein Stück ist neu' : `${n} Stücke sind neu`, Icons.misc('helm')); } } else if (d.tu === 'weg' || d.tu === 'aufraeumen') {
      if (war !== d.tu) { this.sicher = d.tu; this.zeigeLager(); return; }
      let s = 0;
      for (const n of d.tu === 'weg' ? [this.wahl] : Lager.lose(0).map((x) => x.n)) s += Lager.zerlegen(n);
      this.wahl = 0; Sound.buy();
      this.melde(`+${zahl(s)} ${s === 1 ? 'Seele' : 'Seelen'}`, 'aus zerlegter Ausrüstung', Icons.misc('seele'), '#8ff2c4');
    }
    this.zeigePlaetze(); this.zeigeLager(); this.buildHeroList(); this.standNeu();
  },
  zeigeWerte() {
    const c = this.held(), rec = Store.get(RECORDS_KEY, {})[c.id], d = $('#hero-detail'), rk = rankInfo(c.id);
    const recText = rec ? (rec.wins ? `${rec.wins}× gewonnen · Bestzeit ${rec.bestWin >= CONFIG.ROUND_SECONDS ? fmtTime(rec.bestWin) : '–'} · Stufe ${rec.level}` : `Längste Runde ${fmtTime(Math.min(rec.best, CONFIG.ROUND_SECONDS))} · Stufe ${rec.level}`) : 'Noch nicht gespielt';
    const weapons = c.weapons.map((wid, i) => `<li><span class="wicon">${Icons.weapon(wid)}</span><span><b>${trenn(WEAPONS[wid].name)}</b>${i === 0 ? ' <em>Start</em>' : ''}<small>${esc(WEAPONS[wid].desc)}</small></span></li>`).join('');
    // Die Balken gleiten vom vorigen Helden zum neuen, so sieht man den Unterschied
    const was = this.barHero || c.id, bars = HERO_BARS[c.id].map((x, i) => `<div class="bar" role="img" aria-label="${x.name}: ${Math.round(x.v * 100)} von 100">${Icons.misc(x.icon)}<span>${x.name}<i style="--v:${HERO_BARS[was][i].v.toFixed(3)}"></i></span></div>`).join('');
    this.barHero = c.id;
    const M = metaBonus(c.id), boni = Object.keys(WERTE).filter((k) => M[k] > 0).map((k) => `<li><span>${WERTE[k].name}</span><b>${wertZahl(k, M[k])}</b></li>`).join('');
    const kr = Object.keys(Lager.kraefte(c.id)).map((k) => `<p class="kraft"><b>${esc(KRAEFTE[k].name)}</b> ${esc(KRAEFTE[k].text)}</p>`).join('');
    d.innerHTML = `<p class="hd-desc">${esc(c.desc)}</p>
      <div class="bars">${bars}</div>
      <p class="hd-passive">${Icons.misc('check')}<span>${esc(c.passive)}</span></p>
      <div class="hd-rank"><p><b>Level ${rk.rank}</b><span>${esc(rk.text.replace(/^Level \d+: /, ''))}</span></p><i style="--v:${rk.progress.toFixed(3)}"></i></div>
      <h3>Boni aus Ausrüstung, Fähigkeiten und Level</h3>${boni ? `<ul class="werte zwei">${boni}</ul>` : '<p class="muted klein">Noch keine. Lege Ausrüstung an oder lerne Fähigkeiten.</p>'}${kr}
      <h3>Waffen</h3><ul class="hd-weapons">${weapons}</ul>
      <p class="hd-record">${Icons.misc('trophy')}<span>${esc(recText)}</span></p>`;
    d.scrollTop = 0; this.rollt(d);
    requestAnimationFrame(() => d.querySelectorAll('.bar i').forEach((e, i) => e.style.setProperty('--v', HERO_BARS[c.id][i].v.toFixed(3))));
  },
  // Kopfbedeckungen: der Held mit jeder einzelnen. Die Bilder zeichnet Portraet nacheinander, damit nichts hakt
  zeigeHuete() {
    const c = this.held(), jetzt = Profile.hats[c.id] || 'none', F = $('#held-aussehen');
    const zu = (k) => k !== 'none' && !hatUnlocked(k), A = (k) => ACHIEVEMENTS.find((a) => a.hat === k);
    F.innerHTML = `<p class="muted klein">Nur fürs Auge: Kopfbedeckungen ändern keine Werte. Du bekommst sie für Erfolge.</p><div class="huete">${['none', ...Object.keys(HATS)].map((k) => {
      const bild = k === 'none' ? portraetBild(c.id) : this.hutBilder[`${c.id}|${k}`] || '';
      return `<button type="button" class="hut${k === jetzt ? ' an' : ''}${zu(k) ? ' zu' : ''}" data-hut="${k}"><span class="hut-bild">${bild ? `<img src="${bild}" alt="">` : ''}${zu(k) ? Icons.misc('lock') : ''}</span><b>${k === 'none' ? 'Wie geboren' : esc(HATS[k].name)}</b>${zu(k) ? `<small>${esc(A(k) ? A(k).desc : '')}</small>` : ''}</button>`;
    }).join('')}</div>`;
    this.rollt(F);
    const weiter = () => {
      if (this.screen !== 'select' || this.heldTab !== 'aussehen' || this.selected !== c.id || Portraet.stumm) return;
      const k = Object.keys(HATS).find((h) => !this.hutBilder[`${c.id}|${h}`]);
      if (!k || !Formen.da(`kopf_${k}`)) return;
      const b = Portraet.zeichne(c.id, k, 128, 'image/webp');
      if (!b) return;
      this.hutBilder[`${c.id}|${k}`] = b;
      const el = F.querySelector(`[data-hut="${k}"] .hut-bild`);
      if (el) el.insertAdjacentHTML('afterbegin', `<img src="${b}" alt="">`);
      setTimeout(weiter, 60);
    };
    setTimeout(weiter, 120);
  },
  hutWaehlen(k) {
    const id = this.selected;
    if (k !== 'none' && !hatUnlocked(k)) { const a = ACHIEVEMENTS.find((x) => x.hat === k); this.melde(HATS[k].name, a ? `Erfolg „${a.name}“: ${a.desc}` : '', Icons.misc('lock')); return; }
    Profile.hats[id] = k; saveProfile();
    if (Menu.heroes[id]) attachHat(Menu.heroes[id], id, k);
    Portraet.neu(id);
    Menu.lastSel = null; // der Held jubelt kurz
    this.buildHeroList(); this.zeigeHuete();
  },

  // ---------- Fähigkeiten ----------
  zeigeBaum() {
    if (Profile.umzug) { const n = Profile.umzug; delete Profile.umzug; saveProfile(); setTimeout(() => this.melde(`+${zahl(n)} Seelen zurück`, 'Die Werkstatt gibt es nicht mehr. Lerne dafür Fähigkeiten!', Icons.misc('seele'), '#8ff2c4', 7000), 400); }
    $('#baum-aeste').innerHTML = Object.keys(AESTE).map((a) => {
      const A = AESTE[a], S = BAUM.filter((s) => s.ast === a);
      return `<div class="ast" style="--f:${A.farbe}"><h3>${A.name}</h3><div class="knoten-reihe">${S.map((s, i) => {
        const l = Baum.stufe(s.id), zu = !Baum.offen(s);
        return `<button type="button" class="knoten${zu ? ' zu' : ''}${l ? ' gelernt' : ''}${l >= BAUM_MAX ? ' voll' : ''}${s.id === this.knoten ? ' an' : ''}${i && !zu ? ' weg' : ''}" data-knoten="${s.id}" style="--v:${(l / BAUM_MAX).toFixed(3)}" aria-label="${esc(s.name)}, Stufe ${l} von ${BAUM_MAX}">`
          + `<span class="knoten-bild">${Icons[s.icon[0]](s.icon[1])}${zu ? `<i class="schloss">${Icons.misc('lock')}</i>` : ''}</span><b>${l}<small>/${BAUM_MAX}</small></b>${Baum.kaufbar(s) ? '<i class="punkt"></i>' : ''}</button>`;
      }).join('')}</div></div>`;
    }).join('');
    const s = Baum.sk(this.knoten), l = Baum.stufe(s.id), vor = Baum.vor(s), zu = !Baum.offen(s), preis = Baum.preis(s, l), reicht = Profile.stars >= preis;
    const jetzt = l ? wertZahl(s.stat, Baum.wert(s, l)) : '–', dann = l < BAUM_MAX ? wertZahl(s.stat, Baum.wert(s, l + 1)) : '';
    $('#baum-info').style.setProperty('--f', AESTE[s.ast].farbe);
    $('#baum-info').innerHTML = `<div class="info-kopf"><span class="knoten-bild gross">${Icons[s.icon[0]](s.icon[1])}</span><div><h2>${esc(s.name)}</h2><small>${AESTE[s.ast].name} · Stufe ${l}/${BAUM_MAX}</small></div></div>`
      + `<p>${esc(WERTE[s.stat].name)} für alle Helden.${WERTE[s.stat].hilfe ? ` ${esc(WERTE[s.stat].hilfe)}` : ''}</p>`
      + `<div class="vergleich"><span><small>Jetzt</small><b>${jetzt}</b></span>${dann ? `<i class="pfeil"></i><span class="neu"><small>Stufe ${l + 1}</small><b>${dann}</b></span>` : ''}</div>`
      + `<i class="leiste" style="--v:${(l / BAUM_MAX).toFixed(3)}"></i>`
      + (l >= BAUM_MAX ? '<p class="hinweis gut">Voll ausgelernt.</p>' : zu ? `<p class="hinweis">${Icons.misc('lock')}<span>Erst „${esc(vor.name)}“ auf Stufe ${BAUM_OFFEN_AB} bringen.</span></p>`
        : `<button type="button" class="btn gold still"${reicht ? '' : ' disabled'}>Verbessern ${seele(preis)}</button>${reicht ? '' : `<p class="hinweis">Noch ${zahl(preis - Profile.stars)} Seelen. Die gibt es am Ende jeder Runde.</p>`}`);
  },
  lernen() {
    if (!Baum.kaufen(this.knoten)) return;
    Sound.buy(); vibrate(30);
    this.zeigeBaum(); this.standNeu();
    const k = $(`#baum-aeste [data-knoten="${this.knoten}"]`);
    if (k) this.replay(k, 'gekauft');
  },

  // ---------- Schmiede ----------
  zeigeSchmiede() {
    let d = Lager.ding(this.haupt);
    if (d && d.r >= 4) d = null;
    if (!d) { this.haupt = 0; this.mit = []; }
    const P = d ? Schmiede.passend(d) : [];
    this.mit = this.mit.filter((n) => P.some((x) => x.n === n));
    const voll = d && this.mit.length === SCHMIEDE_ZAHL - 1, leer = '<span class="ding fleer"><i class="plus"></i></span>';
    const mitFeld = (i) => { const m = Lager.ding(this.mit[i]); return `<button type="button" class="stueck" data-raus="${m ? m.n : ''}" aria-label="${m ? `${DINGE[m.a].name} herausnehmen` : 'Material'}">${m ? DingBild.html(m.a, m.r) : leer}</button>`; };
    const vor = d ? Lager.werte(d) : [], nach = d ? new Map(Lager.werte({ a: d.a, r: d.r + 1 })) : new Map(), kraft = d && d.r + 1 >= 4 && KRAEFTE[DINGE[d.a].kraft];
    const zeilen = d ? [...nach].map(([k, v]) => { const w = vor.find((x) => x[0] === k); return `<li><span>${WERTE[k].name}</span><b class="alt">${w ? wertZahl(k, w[1]) : '–'}</b><i class="pfeil"></i><b>${wertZahl(k, v)}</b></li>`; }).join('') : '';
    const geht = Schmiede.moeglich(), klein = Profile.lager.some((x) => x.r < 2 && Schmiede.geht(x));
    $('#schmiede-amboss').innerHTML = `<h2>Schmiede</h2><div class="fach"><div class="amboss"><div class="ofen">${d ? `<button type="button" class="stueck gross" data-raus="haupt" aria-label="Hauptstück herausnehmen">${DingBild.html(d.a, d.r)}</button>` : `<span class="stueck gross">${leer}</span>`}<div class="material">${mitFeld(0)}${mitFeld(1)}</div></div><i class="pfeil gross"></i><span class="stueck gross ziel${voll ? ' bereit' : ''}">${d ? DingBild.html(d.a, d.r + 1) : '<span class="ding fleer"></span>'}</span></div>`
      + (d ? `<p class="schmiede-name" style="--f:${Rahmen.SELTEN[d.r + 1]}"><b>${esc(DINGE[d.a].name)}</b> wird ${STUFE_NAME(d.r + 1).toLowerCase()}</p><ul class="werte pfeile">${zeilen}</ul>${kraft ? `<p class="kraft"><b>${esc(kraft.name)}</b> ${esc(kraft.text)}</p>` : ''}${P.length < SCHMIEDE_ZAHL - 1 ? `<p class="hinweis">Es ${SCHMIEDE_ZAHL - 1 - P.length === 1 ? 'fehlt noch ein Stück' : 'fehlen noch zwei Stücke'}: ${SORTEN[DINGE[d.a].sorte].name}, ${STUFE_NAME(d.r).toLowerCase()}, von niemandem getragen.</p>` : ''}`
        : `<p class="muted">Drei Stücke derselben Sorte und Seltenheit werden zu einem besseren. Tippe ein Stück an: Es bleibt, was es ist, und steigt eine Stufe. Die beiden anderen verbrauchst du.</p>`)
      + `</div><div class="knoepfe"><button type="button" class="btn glut still" data-tu="schmelzen"${voll ? '' : ' disabled'}>Verschmelzen</button>${d ? '' : `<button type="button" class="btn still" data-tu="alles"${klein ? '' : ' disabled'}>Alles bis Ungewöhnlich</button>`}</div>`;
    const L = Lager.sortiert(Profile.lager.filter((x) => x.r < 4 && (!this.sorte || DINGE[x.a].sorte === this.sorte)));
    const cls = (x) => (d ? (x.n === d.n ? ' an' : this.mit.includes(x.n) ? ' an material' : P.includes(x) ? '' : ' matt') : Schmiede.geht(x) ? '' : ' matt');
    if (!d) L.sort((x, y) => Schmiede.geht(y) - Schmiede.geht(x));
    this.fuellen($('#schmiede-lager'), `${this.sortenZeile(this.sorte)}<div class="rolle">${L.length ? `<div class="stuecke">${L.map((x) => this.stueck(x, cls(x))).join('')}</div>` : '<p class="leer">Hier liegt noch nichts zum Schmieden.</p>'}${L.length && !geht ? '<p class="leer">Noch passen keine drei Stücke zusammen.</p>' : ''}</div>`);
  },
  schmiedeKnopf(k) {
    const d = Lager.ding(this.haupt);
    if (k.sorte !== undefined) this.sorte = k.sorte || null;
    else if (k.raus !== undefined) { if (k.raus === 'haupt') { this.haupt = 0; this.mit = []; } else this.mit = this.mit.filter((n) => n !== +k.raus); } else if (k.n) {
      const n = +k.n, x = Lager.ding(n);
      if (d && n === d.n) { this.haupt = 0; this.mit = []; } else if (d && this.mit.includes(n)) this.mit = this.mit.filter((m) => m !== n);
      else if (d && Schmiede.passend(d).includes(x) && this.mit.length < SCHMIEDE_ZAHL - 1) this.mit.push(n);
      else { this.haupt = n; this.mit = Schmiede.vorschlag(x).map((m) => m.n); } // passendes Material gleich dazulegen
    } else if (k.tu === 'schmelzen' && d) {
      const neu = Schmiede.verschmelzen(d.n, this.mit);
      if (!neu) return;
      this.mit = [];
      Sound.schmieden(neu.r); vibrate(60);
      this.melde(DINGE[neu.a].name, `jetzt ${STUFE_NAME(neu.r).toLowerCase()}`, DingBild.html(neu.a, neu.r), Rahmen.SELTEN[neu.r]);
      if (neu.r >= 4) this.haupt = 0; else this.mit = Schmiede.vorschlag(neu).map((m) => m.n);
      this.zeigeSchmiede(); this.standNeu();
      this.replay($('#schmiede-amboss .amboss'), 'schlag');
      return;
    } else if (k.tu === 'alles') {
      const neu = Schmiede.alles();
      if (!neu.length) return;
      this.haupt = 0; this.mit = [];
      Sound.schmieden(Math.max(...neu.map((x) => x.r))); vibrate(60);
      for (const x of neu.slice(0, 2)) this.melde(DINGE[x.a].name, `jetzt ${STUFE_NAME(x.r).toLowerCase()}`, DingBild.html(x.a, x.r), Rahmen.SELTEN[x.r]);
      if (neu.length > 2) this.melde(`und ${neu.length - 2} weitere`, 'liegen im Lager', Icons.misc('amboss'));
      this.zeigeSchmiede(); this.standNeu();
      this.replay($('#schmiede-amboss .amboss'), 'schlag');
      return;
    }
    this.zeigeSchmiede();
  },

  // ---------- Aufgaben ----------
  zeigeAufgaben(t = 'tag') {
    this.aufTab = t;
    for (const k of ['tag', 'ach', 'foes']) { $(`#tab-${k}`).setAttribute('aria-selected', k === t); $(`#pane-${k}`).hidden = k !== t; }
    this.showAch();
    if (t === 'tag') this.zeigeTag();
    const F = $(`#pane-${t}`);
    F.scrollTop = 0; this.rollt(F);
  },
  zeigeTag() {
    const T = Aufgaben.heute(), offen = Login.bereit(), dran = Login.tag(), jetzt = new Date(), h = 23 - jetzt.getHours(), rest = h >= 1 ? `${h + 1} Stunden` : `${60 - jetzt.getMinutes()} Minuten`;
    // Felder dieser Woche: abgeholt sind die vor dem heutigen; nach dem siebten beginnt es von vorn
    const weg = !offen && dran === 0 && Profile.login.tag > 0 ? 7 : dran;
    const felder = LOGIN.map((B, i) => {
      const da = offen && i === dran, war = i < weg, was = B.diamanten ? `${Icons.misc('diamant')}<b>${B.diamanten}</b>` : B.beute ? `${DingBild.html(B.beute === 'bonus2' ? 'hoernerhelm' : 'eisenhelm', B.beute === 'bonus2' ? 2 : 1)}<b>Beute</b>` : `${Icons.misc('seele')}<b>${B.seelen}</b>`;
      return `<button type="button" class="tag-feld still${da ? ' da' : ''}${war ? ' war' : ''}${B.diamanten ? ' gross' : ''}" data-tu="login"${da ? '' : ' disabled'} aria-label="Tag ${i + 1}"><small>${da ? 'Abholen' : `Tag ${i + 1}`}</small>${was}${war ? Icons.misc('check') : ''}</button>`;
    }).join('');
    const zeilen = T.liste.map((a, i) => {
      const A = AUFGABEN[a.id], fertig = Aufgaben.fertig(a);
      return `<div class="aufgabe${a.geholt ? ' geholt' : fertig ? ' fertig' : ''}"><span class="wicon">${Icons[A.icon[0]](A.icon[1])}</span><div><b>${esc(Aufgaben.text(a))}</b><span class="prog"><i class="leiste" style="--v:${clamp(a.n / a.ziel, 0, 1).toFixed(3)}"></i><em>${zahl(a.n)} / ${zahl(a.ziel)}</em></span></div>`
        + (a.geholt ? `<span class="erledigt">${Icons.misc('check')}</span>` : fertig ? `<button type="button" class="btn moos small still" data-tu="aufgabe" data-i="${i}">${seele(a.seelen, '+')}</button>` : `<span class="lohn">${seele(a.seelen, '+')}</span>`) + '</div>';
    }).join('');
    const n = T.liste.filter((a) => a.geholt).length, alle = !T.alle && Aufgaben.alleFertig();
    $('#pane-tag').innerHTML = `<div><h3>Login-Bonus</h3><div class="tag-reihe">${felder}</div></div><div><h3>Aufgaben für heute<span>neue in ${rest}</span></h3><div class="aufgaben">${zeilen}</div>`
      + `<div class="aufgabe truhe${T.alle ? ' geholt' : alle ? ' fertig' : ''}"><span class="wicon">${Icons.faehig('truhe')}</span><div><b>Alle drei Aufgaben geschafft</b><span class="prog"><i class="leiste" style="--v:${(n / T.liste.length).toFixed(3)}"></i><em>${n} / ${T.liste.length}</em></span></div>${T.alle ? `<span class="erledigt">${Icons.misc('check')}</span>` : alle ? `<button type="button" class="btn moos small still" data-tu="alle">${diamant(AUFGABEN_ALLE, '+')}</button>` : `<span class="lohn">${diamant(AUFGABEN_ALLE, '+')}</span>`}</div></div>`;
    this.rollt($('#pane-tag'));
  },
  tagKnopf(d) {
    if (d.tu === 'login') {
      const B = Login.holen();
      if (!B) return;
      if (B.ding) this.melde(DINGE[B.ding.a].name, B.seelen ? `Lager voll: +${B.seelen} Seelen` : STUFE_NAME(B.ding.r), DingBild.html(B.ding.a, B.ding.r), Rahmen.SELTEN[B.ding.r], 4200);
      else if (B.diamanten) this.melde(`+${B.diamanten} Diamanten`, 'Sieben Tage dabei!', Icons.misc('diamant'), '#7fe3ff', 4200);
      else this.melde(`+${B.seelen} Seelen`, 'Login-Bonus', Icons.misc('seele'), '#8ff2c4');
      Sound.reveal(B.diamanten ? 4 : B.ding ? 2 : 1);
    } else if (d.tu === 'aufgabe') { const s = Aufgaben.holen(+d.i); if (s) { this.melde(`+${s} Seelen`, 'Aufgabe geschafft', Icons.misc('seele'), '#8ff2c4'); Sound.buy(); } } else if (d.tu === 'alle') { const n = Aufgaben.alleHolen(); if (n) { this.melde(`+${n} Diamanten`, 'Alle Aufgaben für heute geschafft', Icons.misc('diamant'), '#7fe3ff', 4200); Sound.reveal(3); } }
    vibrate(30);
    this.zeigeTag(); this.standNeu();
  },
  // Belohnungen eines Erfolgs: Seelen, Kopfbedeckung, Karte, Albtraum
  achGifts(a) {
    const g = [{ icon: 'seele', text: `+${a.stars}` }];
    for (const M of Object.values(MAPS)) if (M.need === a.id) g.push({ icon: 'map', text: M.name, kind: 'Karte', fresh: 'Neue Karte' });
    if (/Albtraum/.test(a.extra || '')) g.push({ icon: 'nightmare', text: 'Albtraum', kind: 'Stufe', fresh: 'Neue Schwierigkeit' });
    if (a.extra && g.length === 1) g.push({ icon: 'check', text: a.extra, kind: '', fresh: 'Freigeschaltet' });
    if (a.hat) g.push({ icon: 'hat', text: HATS[a.hat].name, kind: 'Kopfbedeckung', fresh: 'Neue Kopfbedeckung' });
    return g;
  },
  showAch() {
    Foes.render();
    const rec = Store.get(RECORDS_KEY, {}), done = ACHIEVEMENTS.filter((a) => Profile.ach[a.id]).length;
    $('#ach-count').textContent = `${done} / ${ACHIEVEMENTS.length}`;
    // Offene zuerst, geschaffte darunter
    $('#ach-list').innerHTML = [...ACHIEVEMENTS].sort((a, b) => !!Profile.ach[a.id] - !!Profile.ach[b.id]).map((a) => {
      const ok = !!Profile.ach[a.id], P = ok ? null : this.achProgress(a, rec);
      const prog = P ? `<span class="prog"><i class="leiste" style="--v:${clamp(P[0] / P[1], 0, 1).toFixed(3)}"></i><em>${P[2] || ''}${zahl(Math.floor(Math.min(P[0], P[1])))} / ${zahl(P[1])}</em></span>` : '';
      const gifts = this.achGifts(a).map((g) => `<span class="plak ${g.icon}"${g.kind ? ` aria-label="${esc(`${g.kind}: ${g.text}`)}"` : ''}>${Icons.misc(g.icon)}${esc(g.text)}</span>`).join('');
      return `<div class="ach${ok ? ' done' : ''}"><span class="ach-icon">${this.achIcon(a)}${ok ? Icons.misc('check') : ''}</span>`
        + `<div class="ach-text"><b>${esc(a.name)}</b><small>${esc(a.desc)}</small>${prog}<div class="plaks">${gifts}</div></div></div>`;
    }).join('');
  },
  // Fortschritt eines offenen Erfolgs: [Stand, Ziel, Vorwort] – bei Zielen für eine Runde zählt die beste Runde
  achProgress(a, rec) {
    if (a.progress) return a.progress(Profile, rec);
    const key = { kills: 'kills', level: 'level' }[a.id], goal = +(a.desc.match(/\d+/) || [0])[0];
    return key && goal ? [Math.max(0, ...Object.values(rec).map((r) => r[key] || 0)), goal, 'Beste Runde: '] : null;
  },
  // Bild zum Erfolg: Gegner aus dem Bilderbogen oder ein Symbol
  achIcon(a) {
    const foe = { bombers: 'sapper', treasure: 'treasure' }[a.id] || a.id;
    if (FOE_LIST.includes(foe)) return Foes.icon(foe);
    if (a.id === 'daily' || a.id === 'streak') return MetaIcons.get('calendar');
    return Icons.misc({ kills: 'power', level: 'level', shrines: 'shrine', allHeroes: 'crown', nightmare: 'nightmare', mapAutumn: 'map', mapMoor: 'map', mapFrost: 'map', rank5: 'medal' }[a.id] || 'trophy');
  },

  // ---------- Tagesherausforderung (Fenster) ----------
  showDaily() {
    const info = dailyInfo(), c = CHARACTERS.find((x) => x.id === info.hero), done = dailyDone(info.key);
    const streak = dailyStreak(), next = Math.min(DAILY.streakMax, DAILY.streakStars * (done ? streak : streak + 1)), sieg = Profile.daily.won === info.key;
    $('#daily-date').textContent = fmtDay(info.date);
    const rules = info.mutators.map((id) => { const M = MUTATORS[id]; return `<li><span class="wicon">${mutatorIcon(id)}</span><span><b>${esc(M.name)}</b><small>${esc(M.desc)}</small></span></li>`; }).join('');
    const lohn = (ok, icon, n, text) => `<span class="${ok ? 'got' : ''}">${Icons.misc(icon)}<b>+${n}</b> ${text}</span>`;
    $('#daily-body').innerHTML = `
      <div class="daily-hero" style="--hero:${c.color}">${this.portraitImg(c.id)}<div><span class="label">Heute spielst du</span><b>${esc(c.title)} ${esc(c.name)}</b><small>Karte: ${esc(MAPS[info.map].name)} · immer auf Normal</small></div></div>
      <h3>Regeln für heute</h3>
      <ul class="daily-rules">${rules}</ul>
      <h3>Belohnung</h3>
      <div class="daily-rewards">${lohn(done, 'seele', DAILY.stars, 'geschafft')}${lohn(done, 'seele', next, `Serie${streak ? ` (${streak} ${streak === 1 ? 'Tag' : 'Tage'})` : ''}`)}${lohn(sieg, 'seele', DAILY.winStars, 'Sieg')}${lohn(sieg, 'diamant', DAILY.diamanten, 'Sieg')}</div>
      ${done ? `<p class="daily-status done">${Icons.misc('check')}<span>Heute schon geschafft! Nochmal spielen geht trotzdem.</span></p>` : '<p class="daily-status">Halte mindestens 3 Minuten durch, dann ist die Herausforderung geschafft.</p>'}`;
  },
});
