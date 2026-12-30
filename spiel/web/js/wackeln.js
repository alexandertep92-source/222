'use strict';
// Wucht: Stillstand, Kamerastoß und Kamerawackeln (Camera Shake)
//
// Schwere Treffer halten die Welt ein paar Hundertstel an und stoßen die Kamera in Schlagrichtung. Dazu wackelt das
// Bild, je nach Ursache anders:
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
  halt: 0, seit: 99, tempo: 1, uhr: 0,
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
    this.halt = this.x = this.y = this.z = this.vx = this.vy = this.vz = this.grollen = this.grollT = 0; this.seit = 99; this.tempo = 1;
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
  // Schwerer Treffer: s Sekunden Stillstand (echte Zeit) und Stoß – nur, wenn der letzte `abstand` Sekunden her ist.
  // Die Spielschritte bleiben dieselben, sie kommen nur etwas später; Sprung und Sprint werden im Stillstand
  // gemerkt (Input.jumpPressed/dashPressed).
  schlag(s, abstand, dx, dz, k, hoch = 0) {
    if (this.seit < abstand || G.timeScale !== 1) return false;
    this.seit = 0; this.halt = s;
    this.stoss(dx, dz, k, hoch);
    return true;
  },

  // ---------- je Bild ----------
  // laeuft: false in Pause und Kartenwahl. Dann gleitet das Bild ohne Wackeln in die Ruhelage.
  jeBild(dt, laeuft) {
    this.seit += dt;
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
    const m = this.mass();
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
