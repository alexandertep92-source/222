'use strict';
// Wucht: Stillstand (Hit Stop), Kamerastoß und Kamerawackeln (Camera Shake)
//
// Hit Stop, in zwei Stufen:
//   Figur – jeder Hieb lässt die Getroffenen einen Augenblick festhängen: Sie stehen gestaucht da, zittern und fliegen
//           erst dann davon; auch die Klinge des Helden bleibt kurz stecken. Der Rest der Welt läuft weiter.
//   Welt  – schwere Treffer halten alles ein paar Hundertstel an, danach läuft die Zeit weich wieder los. Ein Vorrat
//           sorgt dafür, dass viele Treffer hintereinander nicht zum Ruckeln werden.
// Die Spielschritte bleiben immer dieselben: Die Welt kommt nur etwas später dran, und das Festhängen je Figur ist
// reine Darstellung.
//
// Dazu bekommt die Kamera einen Stoß in Schlagrichtung, und das Bild wackelt, je nach Ursache anders:
//   knall  – Explosion oder Treffer: kurz und schnell nach allen Seiten
//   stampf – Aufprall, Beben-Hieb, Bosstritt: schwer, vor allem auf und ab
//   beben  – Grollen, solange ein Boss aufsteigt, stürmt oder fällt und wenn eine Horde kommt
// - Jede Erschütterung hat einen Ort. Weit weg kommt weniger an.
// - Der Ausschlag wächst mit dem Quadrat der Erschütterung: Er klingt weich aus, und Großes hebt sich von Kleinem ab.
// - Gewöhnung: Zählt, wie viel mehr es ist als eben noch. Dauerfeuer schüttelt darum nicht das ganze Bild durch, und
//   der Aufprall eines Bosses kommt trotzdem voll an.
// - Gewackelt wird mit weichem Rauschen in einer eigenen Uhr, nie mit Zufall je Bild: gleich bei 30, 60 und 120 Hz,
//   langsamer in der Zeitlupe, und die Spiellogik merkt nichts davon.
// Alles ist nur Darstellung. „Bild wackelt“ in den Einstellungen regelt die Stärke; auf „aus“ bleibt auch der Stoß weg.

// Hit Stop je Waffenart (Sekunden)
//   figur  – so lange hängen Getroffene fest, bevor sie davonfliegen
//   klemmt – so lange bleibt die Klinge des Helden im Gegner stecken
//   welt   – trifft ein Hieb eine Elite, einen Boss oder mindestens `ab` Gegner, hält die ganze Welt an; bei Gedränge
//            höchstens alle `takt` Sekunden, sonst fühlt sich jeder zweite Hieb wie ein Ruckler an
const TREFFER_HALT = {
  swing: { figur: 0.06, klemmt: 0.045, welt: 0.034, ab: 5, takt: 2.4 },
  thrust: { figur: 0.07, klemmt: 0.055, welt: 0.034, ab: 4, takt: 2.4 },
  nova: { figur: 0.09, klemmt: 0.08, welt: 0.055, ab: 3, takt: 1.2 },
  whirl: { figur: 0.045 }, boomerang: { figur: 0.045 }, spiral: { figur: 0.05 }, toss: { figur: 0.055 },
  pet: { figur: 0.05 }, projectile: { figur: 0.03 },
};
const KNALL_HALT = 0.07;  // Explosionen, egal woher
const HALT_NACH = 0.1;    // danach holen sie ihren Rückstand in dieser Zeit auf
const HALT_PAUSE = 0.25;  // so lange hängt dieselbe Figur nicht noch einmal fest
// Stillstand der Welt: höchstens `voll` am Stück, `nach` Sekunden kommen je Sekunde dazu; nach einem starken Halt läuft
// die Zeit in `weich` Sekunden von `ab` auf volles Tempo
const HALT_WELT = { voll: 0.12, nach: 0.035, weich: 0.08, ab: 0.35 };

const WACKEL_SANFT = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

// Weiches Auf und Ab zwischen −1 und 1, das nie gleich ausfällt; jede Reihe n ist eine andere Folge
function wackelRauschen(x, n) {
  const i = Math.floor(x), f = x - i, u = f * f * f * (f * (f * 6 - 15) + 10);
  let h = Math.sin(i * 127.1 + n * 311.7) * 43758.5453, g = Math.sin((i + 1) * 127.1 + n * 311.7) * 43758.5453;
  h = 1.1 + 0.9 * (h - Math.floor(h)); g = 1.1 + 0.9 * (g - Math.floor(g));
  const v = h * f * (1 - u) + g * (1 - f) * u; // Steigungen wechseln das Vorzeichen: jede Zelle eine Halbwelle
  return i & 1 ? -v : v;
}

const Wucht = {
  halt: 0, vorrat: HALT_WELT.voll, anlauf: 0, seit: 99, tempo: 1, uhr: 0,
  // Stoß (Feder, Meter in der Welt)
  x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
  // Wackeln dieses Bildes: nicken, drehen, kippen (Bogenmaß), quer, hoch (Meter)
  nick: 0, dreh: 0, kipp: 0, quer: 0, hoch: 0,
  // hz: Halbwellen je Sekunde, weg: Abklingen je Sekunde, dann der größte Ausschlag; k: Erschütterung, s: davon zu
  // sehen (steigt in zwei, drei Bildern an), satt: woran man sich gerade gewöhnt hat
  arten: [
    { hz: 15, weg: 1.35, nick: 0.038, dreh: 0.032, kipp: 0.048, quer: 0.1, hoch: 0.1, k: 0, s: 0, satt: 0 },    // knall
    { hz: 10, weg: 1.2, nick: 0.052, dreh: 0.012, kipp: 0.036, quer: 0.04, hoch: 0.3, k: 0, s: 0, satt: 0 },    // stampf
    { hz: 17, weg: 2, nick: 0.02, dreh: 0.014, kipp: 0.024, quer: 0.06, hoch: 0.08, k: 0, s: 0, satt: 0 },      // beben
  ],
  grollen: 0, grollT: 0,
  neu() {
    this.halt = this.x = this.y = this.z = this.vx = this.vy = this.vz = this.grollen = this.grollT = this.anlauf = 0; this.seit = 99; this.tempo = 1; this.vorrat = HALT_WELT.voll;
    this.nick = this.dreh = this.kipp = this.quer = this.hoch = 0;
    for (const A of this.arten) A.k = A.s = A.satt = 0;
  },
  // Stärke aus den Einstellungen: 0 = aus. Alte Spielstände kennen nur an und aus. Wer am Handy „Animationen
  // entfernen“ gewählt hat, bekommt ohne eigene Wahl nur ein leichtes Wackeln.
  mass() { return Settings.shake === false ? 0 : typeof Settings.shakeVol === 'number' ? Settings.shakeVol : WACKEL_SANFT ? 0.35 : 1; },

  // ---------- Auslöser ----------
  // Wie viel vom Ort (x|z) beim Helden ankommt: 1 ganz nah, die Hälfte in `halb` Metern
  nah(x, z, halb) { const p = G.player, dx = x - p.x, dz = z - p.z; return 1 / (1 + (dx * dx + dz * dz) / (halb * halb)); },
  dazu(A, e) {
    if (!(e > 0.004)) return 0;
    const an = e * e / (e + A.satt * 0.4);
    A.satt += e;
    A.k = Math.min(1, Math.sqrt(A.k * A.k + an));
    return an;
  },
  // k: Stärke am Ort selbst (1 = so stark, wie es geht)
  knall(x, z, k, halb = 9) {
    const an = this.dazu(this.arten[0], k * k * this.nah(x, z, halb));
    if (an > 0.02) this.stoss(G.player.x - x, G.player.z - z, an * 0.7);
  },
  stampf(x, z, k, halb = 12) {
    const an = this.dazu(this.arten[1], k * k * this.nah(x, z, halb));
    if (an > 0.02) this.stoss(0, 0, an, -1);
  },
  beben(x, z, k, dauer = 0.12, halb = 16) {
    this.grollen = Math.max(this.grollen, k * Math.sqrt(this.nah(x, z, halb))); this.grollT = Math.max(this.grollT, dauer);
  },
  // dx/dz: Richtung in der Welt, k: Stärke (1 = kräftig, gut 20 cm), hoch: dazu nach oben (+) oder unten (−)
  stoss(dx, dz, k, hoch = 0) {
    const l = Math.hypot(dx, dz), v = 9 * k;
    if (l > 1e-4) { this.vx += (dx / l) * v; this.vz += (dz / l) * v; }
    this.vy += hoch * v;
    const s = Math.hypot(this.vx, this.vy, this.vz);
    if (s > 16) { const c = 16 / s; this.vx *= c; this.vy *= c; this.vz *= c; }
  },
  // Schwerer Treffer: s Sekunden Stillstand (echte Zeit) und Stoß – nur, wenn der letzte `abstand` Sekunden her ist
  // (0: auf jeden Fall, auch ohne Vorrat). Sprung und Sprint werden im Stillstand gemerkt (Input.jumpPressed/dashPressed).
  // Wer das Wackeln abgestellt hat, bekommt den halben Stillstand.
  schlag(s, abstand, dx, dz, k, hoch = 0) {
    if (this.seit < abstand || G.timeScale !== 1) return false;
    this.seit = 0;
    if (!(this.mass() > 0)) s *= 0.5;
    if (abstand > 0) s = Math.min(s, this.vorrat);
    if (s > this.halt && s > 0.012) {
      this.vorrat = Math.max(0, this.vorrat - (s - this.halt));
      this.halt = s; this.anlauf = s >= 0.03 ? HALT_WELT.weich : 0;
    }
    this.stoss(dx, dz, k, hoch);
    return true;
  },
  // Aufprall am Ort (x|z), etwa ein Boss nach seinem Sprung: voll nur in der Nähe, weit weg gar nicht
  aufprall(x, z, s) { const n = this.nah(x, z, 12); if (n > 0.35) this.schlag(s * n, 0.3, 0, 0, 0); },
  // Ein Hieb des Helden hat n Gegner getroffen; gross: ein Boss oder eine Elite ist dabei
  hieb(w, n, gross, dx, dz) {
    const H = TREFFER_HALT[w.def.type], p = G.player, k = p.model.userData.kay;
    if (w.def.type === 'nova') p.federV -= 4.5; // der Aufschlag geht in die Knie
    if (!n || !H) return;
    if (H.klemmt && k) k.anim.klemmen(H.klemmt);
    if (H.welt && (gross || n >= H.ab)) this.schlag(H.welt, gross ? 0.8 : H.takt, dx, dz, 0.3);
  },
  // Wie viel Zeit der Welt in diesem Bild vergeht (dt: echte Zeit)
  zeit(dt) {
    const h = Math.min(Math.max(0, this.halt), dt);
    this.halt -= h;
    let rest = dt - h;
    if (rest > 0 && this.anlauf > 0) { // wieder anlaufen: Mittelwert der Rampe über dieses Stück
      const W = HALT_WELT, n = Math.min(rest, this.anlauf), mitte = 1 - (this.anlauf - n / 2) / W.weich;
      this.anlauf -= n;
      rest += n * (W.ab + (1 - W.ab) * mitte - 1);
    }
    return rest;
  },
  // Zittern festhängender Figuren in echter Zeit (die Welt steht ja): −1 bis 1, ph: jede Figur anders
  zittern(ph) { return Math.sin(GFX.time * 138 + ph) * this.mass(); },

  // ---------- je Bild ----------
  // laeuft: false in Pause und Kartenwahl. Dann gleitet das Bild ohne Wackeln in die Ruhelage.
  jeBild(dt, laeuft) {
    this.seit += dt; this.vorrat = Math.min(HALT_WELT.voll, this.vorrat + dt * HALT_WELT.nach);
    this.nick = this.dreh = this.kipp = this.quer = this.hoch = 0;
    const zeit = laeuft ? dt * this.tempo : dt * 2.5, B = this.arten[2], auf = 1 - Math.exp(-dt * 42);
    if (laeuft) this.uhr += zeit;
    // Grollen: schwillt an, solange es gemeldet wird, und verebbt danach
    if (this.grollT > 0) { this.grollT -= zeit; B.k += (this.grollen - B.k) * (1 - Math.exp(-zeit * 7)); if (this.grollT <= 0) this.grollen = 0; }
    for (let i = 0; i < 3; i++) {
      const A = this.arten[i];
      A.satt *= Math.exp(-zeit / 1.6);
      if (A.k <= 0 && A.s <= 0) continue;
      A.s = A.k > A.s ? A.s + (A.k - A.s) * auf : A.k;
      const e = A.s * A.s, t = this.uhr * A.hz, n = i * 5;
      this.nick += e * A.nick * wackelRauschen(t, n);
      this.dreh += e * A.dreh * wackelRauschen(t * 0.83 + 17.3, n + 1);
      this.kipp += e * A.kipp * wackelRauschen(t * 0.71 + 41.9, n + 2);
      this.quer += e * A.quer * wackelRauschen(t * 0.93 + 73.1, n + 3);
      this.hoch += e * A.hoch * wackelRauschen(t * 0.89 + 97.7, n + 4);
      if (i < 2 || this.grollT <= 0) A.k = Math.max(0, A.k - A.weg * zeit);
    }
    if (this.x === 0 && this.y === 0 && this.z === 0 && this.vx === 0 && this.vy === 0 && this.vz === 0) return;
    // gedämpfte Feder: schnell hin, einmal leicht nachschwingen, Ruhe nach gut einer Viertelsekunde
    const n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
    for (let i = 0; i < n; i++) {
      this.vx += (-620 * this.x - 24 * this.vx) * h; this.vy += (-620 * this.y - 24 * this.vy) * h; this.vz += (-620 * this.z - 24 * this.vz) * h;
      this.x += this.vx * h; this.y += this.vy * h; this.z += this.vz * h;
    }
    if (Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z) < 0.001 && Math.abs(this.vx) + Math.abs(this.vy) + Math.abs(this.vz) < 0.02) this.x = this.y = this.z = this.vx = this.vy = this.vz = 0;
  },
  // Kamera steht und blickt schon zum Helden; yaw: ihre Richtung. Ein Stoß von der Seite kippt das Bild ein wenig mit.
  anwenden(cam, yaw) {
    const m = this.mass() * Klar.w.wackeln;
    if (!(m > 0)) return;
    cam.position.x += this.x * m; cam.position.y += this.y * m; cam.position.z += this.z * m;
    const s = this.x * Math.cos(yaw) - this.z * Math.sin(yaw), v = this.x * Math.sin(yaw) + this.z * Math.cos(yaw);
    const nick = (this.nick + v * 0.03) * m, dreh = this.dreh * m, kipp = (this.kipp - s * 0.09) * m;
    if (this.quer) cam.translateX(this.quer * m);
    if (this.hoch) cam.translateY(this.hoch * m);
    if (dreh) cam.rotateY(dreh);
    if (nick) cam.rotateX(nick);
    if (kipp) cam.rotateZ(kipp);
  },
};
