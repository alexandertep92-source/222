'use strict';

// ---------- Weiche Übergänge (Animation Blending mit Trägheit, „Inertialization“) ----------
// Wechselt die Bewegung, gilt sofort nur noch die neue – und was sie von der alten trennt, Haltung und Schwung, klingt in
// gut einer Zehntelsekunde über eine kritisch gedämpfte Feder aus. Kein Ruck, auch wenn ein Hieb den anderen unterbricht,
// und der alte Schwung läuft natürlich aus, statt in einer Mischpose stehen zu bleiben. Gerechnet wird immer nur eine
// Bewegung statt zweier.
// weich(h) meldet einen Wechsel an (h: Halbwertszeit des Unterschieds in s). In diesem Bild läuft die alte Bewegung noch
// weiter; ab dem nächsten ist auch das Tempo der neuen bekannt, und nur der Unterschied schwingt aus.
const BLENDE_TEMPO = 12; // rad/s: höchstens so viel Schwung nimmt ein Gelenk mit (sonst schlägt es nach einem Hieb durch)
class Blende {
  constructor() { this.neu = 0; this.halb = 0.05; this.rest = 0; this.offen = false; this.n = 0; this.dt1 = 1 / 60; }
  weich(halb) { this.neu = this.neu > 0 ? Math.min(this.neu, halb) : halb; }
  // Was ist in diesem Bild zu tun? 0: nichts, 1: Wechsel, 2: ausklingen lassen, 3: Zeit steht, alte Haltung behalten
  beginn(dt) {
    if (this.neu > 0 && this.n > 1) {
      if (!(dt > 0)) return 3;
      this.halb = this.neu; this.rest = this.neu * 9; this.offen = true; this.neu = 0;
      return 1;
    }
    if (dt > 0) this.neu = 0;
    return this.rest > 0 ? 2 : 0;
  }
  ende(dt, was) {
    if (was === 2 && dt > 0) this.offen = false;
    this.rest -= dt;
    if (dt > 0) { this.dt1 = dt; this.n++; }
  }
}

// Drehvektor (Achse · Winkel, kürzester Weg) einer Drehung und zurück
const _blQ = new THREE.Quaternion(), _blV = new THREE.Vector3();
function drehVektor(q, out) {
  const s = Math.sqrt(q.x * q.x + q.y * q.y + q.z * q.z), z = q.w < 0 ? -1 : 1, k = s < 1e-6 ? 2 * z : (2 * Math.atan2(s, q.w * z) / s) * z;
  return out.set(q.x * k, q.y * k, q.z * k);
}
function vektorDrehung(v, out) {
  const a = v.length(), k = a < 1e-6 ? 0.5 : Math.sin(a / 2) / a;
  return out.set(v.x * k, v.y * k, v.z * k, Math.cos(a / 2));
}
// Drehung von a nach b als Drehvektor (im Raum des Elternknochens)
function drehUnterschied(b, a, out) { return drehVektor(_blQ.copy(a).invert().premultiply(b), out); }

// Knochen einer Figur. gelenke: [{ o: Knochen, lage: auch die Verschiebung }]
class KnochenBlende extends Blende {
  constructor(gelenke) {
    super();
    const Q = (o) => o.quaternion.clone(), P = (o) => o.position.clone(), V = () => new THREE.Vector3();
    // rein: Pose aus dem Mixer · 1, 2: gezeigt im letzten und vorletzten Bild · x, v: Unterschied und sein Tempo · q0, p0: neue Pose beim Wechsel
    this.g = gelenke.map(({ o, lage }) => ({ o, lage: !!lage, rein: Q(o), q1: Q(o), q2: Q(o), q0: Q(o), x: V(), v: V(), reinP: P(o), p1: P(o), p2: P(o), p0: P(o), px: V(), pv: V() }));
  }
  // Vor dem Mixer: die reine Pose zurückgeben (er schreibt nur, was sich geändert hat), danach die neue merken
  vor() { for (const g of this.g) { g.o.quaternion.copy(g.rein); if (g.lage) g.o.position.copy(g.reinP); } }
  merken() { for (const g of this.g) { g.rein.copy(g.o.quaternion); if (g.lage) g.reinP.copy(g.o.position); } }
  nach(dt) {
    const was = this.beginn(dt), y = 1.3863 / this.halb, e = Math.exp(-y * dt), i1 = 1 / this.dt1, i = dt > 0 ? 1 / dt : 0;
    for (const g of this.g) {
      const o = g.o, q = o.quaternion, x = g.x, v = g.v, px = g.px, pv = g.pv;
      if (was === 1) {
        g.q0.copy(q);
        drehUnterschied(g.q1, g.q2, v).multiplyScalar(i1).clampLength(0, BLENDE_TEMPO * 1.6);
        q.copy(vektorDrehung(_blV.copy(v).multiplyScalar(dt), _blQ)).multiply(g.q1);
        drehUnterschied(q, g.q0, x);
        if (g.lage) { g.p0.copy(o.position); pv.subVectors(g.p1, g.p2).multiplyScalar(i1); o.position.copy(g.p1).addScaledVector(pv, dt); px.subVectors(o.position, g.p0); }
      } else if (was === 2) {
        if (this.offen) v.addScaledVector(drehUnterschied(q, g.q0, _blV), -i).clampLength(0, BLENDE_TEMPO);
        _blV.copy(v).addScaledVector(x, y); // kritisch gedämpft, für jede Bildrate genau
        x.addScaledVector(_blV, dt).multiplyScalar(e); v.addScaledVector(_blV, -y * dt).multiplyScalar(e);
        q.premultiply(vektorDrehung(x, _blQ));
        if (g.lage) {
          if (this.offen) pv.addScaledVector(_blV.subVectors(o.position, g.p0), -i).clampLength(0, 3);
          _blV.copy(pv).addScaledVector(px, y);
          px.addScaledVector(_blV, dt).multiplyScalar(e); pv.addScaledVector(_blV, -y * dt).multiplyScalar(e);
          o.position.add(px);
        }
      } else if (was === 3) { q.copy(g.q1); if (g.lage) o.position.copy(g.p1); }
      if (dt > 0) { g.q2.copy(g.q1); g.q1.copy(q); if (g.lage) { g.p2.copy(g.p1); g.p1.copy(o.position); } }
    }
    this.ende(dt, was);
  }
}

// Eine Reihe einfacher Zahlen, z. B. die Haltung eines Bosses. kreis: Stelle, an der ein ganzer Kreis steht (kürzester Weg)
class ZahlenBlende extends Blende {
  constructor(n, kreis) {
    super();
    const F = () => new Float32Array(n);
    this.kreis = kreis; this.x = F(); this.v = F(); this.w0 = F(); this.a1 = F(); this.a2 = F();
  }
  weg(k, a, b) { return k === this.kreis ? angleDiff(a, b) : b - a; } // von a nach b
  // w: Werte dieses Bilds, werden weich weitergeführt
  nach(w, dt) {
    const was = this.beginn(dt), y = 1.3863 / this.halb, e = Math.exp(-y * dt), { x, v, w0, a1, a2 } = this, M = BLENDE_TEMPO;
    for (let k = 0; k < w.length; k++) {
      if (was === 1) {
        w0[k] = w[k]; v[k] = clamp(this.weg(k, a2[k], a1[k]) / this.dt1, -M, M);
        x[k] = this.weg(k, w[k], a1[k] + v[k] * dt); w[k] += x[k];
      } else if (was === 2) {
        if (this.offen && dt > 0) v[k] = clamp(v[k] - this.weg(k, w0[k], w[k]) / dt, -M, M);
        const j = (v[k] + y * x[k]) * dt;
        x[k] = (x[k] + j) * e; v[k] = (v[k] - y * j) * e; w[k] += x[k];
      } else if (was === 3) w[k] = a1[k];
      if (dt > 0) { a2[k] = a1[k]; a1[k] = w[k]; }
    }
    this.ende(dt, was);
    return w;
  }
}
