'use strict';
// Arschhero – Pflanzen: Bäume, Büsche und Farne aus eigenen Formen (kein Paket nötig).
//
// Alles ist aus wenigen Bausteinen gewachsen: knorrige Rohre (Stamm, Äste, Wurzeln), Zweigkarten (ein Viereck zeigt
// einen ganzen Zweig voller Blätter), Wedel (Nadelzweige aus überlappenden Dächern), Strähnen (Moos, Eiszapfen).
// Die gemalten Verläufe – innen und unten dunkel, außen und oben hell – stecken in den Eckenfarben, darum sehen die
// Pflanzen auf jeder Stufe gleich aus. Jede Art gibt es in drei Feinheiten: 2 nah, 1 mittel, 0 fern.
//
// Zusätzliche Werte je Ecke:
//   aWind   x: wie stark der Ast mitschwingt, y: Takt des Asts, z: wie stark das Blatt flattert, w: Takt des Blatts
//   aKante  x: Lage im Blatt (0 Ansatz, 1 Spitze), y: Höhe in der Krone (0: kein Laub), z: quer im Blatt (Mitte ½)
//           w: Zweigkarte (unter 1). Welche Punkte zu einem Blatt oder Nadeltrieb gehören, rechnet der Shader (LAUB_SCHNITT
//           in surface.js) – so sind Kronen dicht und fein, ohne dass jedes Blatt eigene Dreiecke braucht. Codiert (0…255):
//           bis 239 Laub: Blattpaare (3–6) minus 3, plus 4 × Würfelzahl; 240–245 Nadeln: Triebe je Seite (4–9); 255 kein Schnitt
//
// Pflanzen.geo(art, farben, fein, wuerfel) baut eine Form. Der Würfel (Zahl) gibt eine andere Gestalt derselben Art.

const Pflanzen = (() => {
  const TAU2 = Math.PI * 2, C0 = new THREE.Color();
  const lin = (hex) => { C0.set(hex); return [C0.r, C0.g, C0.b]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const mal = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
  const ab = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const len = (a) => Math.hypot(a[0], a[1], a[2]);
  const nrm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const pkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const zw = (v, a, b) => Math.min(b, Math.max(a, v));
  const OBEN = [0, 1, 0];

  // Zwölf Ecken einer groben Kugel und ihre Dreiecke (dunkler Kern in jedem Büschel)
  const KUGEL = (() => { const g = new THREE.IcosahedronGeometry(1, 0), P = g.attributes.position, V = [], I = [], M = new Map();
    for (let i = 0; i < P.count; i++) { const v = [P.getX(i), P.getY(i), P.getZ(i)], k = v.map((x) => x.toFixed(3)).join(); if (!M.has(k)) { M.set(k, V.length); V.push(v); } I.push(M.get(k)); }
    g.dispose(); return { V, I }; })();
  const ACHT = { V: [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]], I: [0, 2, 4, 4, 2, 1, 1, 2, 5, 5, 2, 0, 0, 4, 3, 4, 1, 3, 1, 5, 3, 5, 0, 3] };

  class Bau {
    constructor(fein, wuerfel) {
      this.fein = fein;
      // Zwei Würfel: z und w() für die Gestalt (für alle Feinheiten gleich), y und v() für Einzelheiten
      this.z = mulberry32(wuerfel * 7919 + 17); this.y = mulberry32(wuerfel * 104729 + 5);
      this.P = []; this.N = []; this.C = []; this.A = []; this.K = []; this.W = []; this.I = [];
      this.h0 = 0; this.h1 = 5; // von wo bis wo die Krone reicht
    }
    w(a, b) { return a + (b - a) * this.z(); }
    v(a, b) { return a + (b - a) * this.y(); }
    ecke(p, n, c, art, k, w) { this.P.push(p[0], p[1], p[2]); this.N.push(n[0], n[1], n[2]); this.C.push(c[0], c[1], c[2]); this.A.push(SURF_NR[art]); this.K.push(k[0], k[1], k[2], k[3] === undefined ? 1 : k[3]); this.W.push(w[0], w[1], w[2], w[3]); return this.P.length / 3 - 1; }
    dreieck(a, b, c) { this.I.push(a, b, c); }
    beide(a, b, c) { this.I.push(a, b, c, a, c, b); }
    hoch(y) { return zw((y - this.h0) / (this.h1 - this.h0), 0.02, 1); }

    // Rohr entlang der Punkte P mit den Radien R. o: { dunkel, hell, kanten, rauh, schwung: [Anfang, Ende], takt, art, schatten: Höhe, ab der es dunkler wird }
    rohr(P, R, o) {
      const m = P.length, s = o.kanten, takt = o.takt || 0, sw = o.schwung || [0, 0], art = o.art || 'rinde', dreh = this.v(0, 6);
      let q = Math.abs(P[1][1] - P[0][1]) > 0.8 * len(ab(P[1], P[0])) ? [1, 0, 0] : OBEN, vor = -1;
      for (let i = 0; i < m; i++) {
        const t = nrm(ab(P[Math.min(m - 1, i + 1)], P[Math.max(0, i - 1)]));
        q = nrm(ab(q, mal(t, pkt(q, t))));
        const b = kreuz(t, q), f = i / (m - 1), spitz = R[i] < 0.012;
        const reihe = this.P.length / 3, n = spitz ? 1 : s;
        for (let k = 0; k < n; k++) {
          const a = k / s * TAU2 + dreh + i * 0.35, ca = Math.cos(a), sa = Math.sin(a), d = add(mal(q, ca), b, sa);
          const grat = k % 2 ? 1 : 0, r = R[i] * (1 + (grat ? 0.5 : -0.5) * (o.rauh || 0) + this.v(-0.5, 0.5) * (o.rauh || 0));
          const p = spitz ? P[i] : add(P[i], d, r);
          let hell = (grat ? 0.75 : 0.15) + this.v(-0.15, 0.15) + Math.max(0, d[1]) * 0.35;
          let c = mix(o.dunkel, o.hell, zw(hell, 0, 1));
          if (o.schatten !== undefined) c = mal(c, 1 - 0.45 * smoothstep(o.schatten - 0.5, o.schatten + 0.3, p[1]));
          if (o.auf && d[1] > 0.35) c = mix(c, o.auf, smoothstep(0.35, 0.7, d[1])); // Schnee, Moos auf der Oberseite
          this.ecke(p, spitz ? t : d, c, art, [0, 0, 0], [sw[0] + (sw[1] - sw[0]) * f, takt, 0, 0]);
        }
        if (vor >= 0) for (let k = 0; k < s; k++) {
          const k1 = (k + 1) % s;
          if (n === 1) this.dreieck(vor + k, vor + k1, reihe);
          else { this.dreieck(vor + k, vor + k1, reihe + k); this.dreieck(vor + k1, reihe + k1, reihe + k); }
        }
        vor = reihe;
      }
      // offener Bruch am Ende: helles Holz
      if (R[m - 1] >= 0.012 && o.bruch) {
        const t = nrm(ab(P[m - 1], P[m - 2])), c = this.ecke(add(P[m - 1], t, R[m - 1] * 0.35), t, o.bruch, art, [0, 0, 0], [sw[1], takt, 0, 0]);
        for (let k = 0; k < s; k++) this.dreieck(vor + k, vor + (k + 1) % s, c);
      }
    }
    // Kern eines Büschels: unregelmäßige grobe Kugel in denselben Farben wie die Blätter davor, nur eine Stufe tiefer
    kern(p, r, h, F, w, grob) {
      const Q = grob ? ACHT : KUGEL, a = this.P.length / 3;
      for (const v of Q.V) {
        const x = this.v(0.86, 1.1), e = [p[0] + v[0] * r * x, p[1] + v[1] * h * x, p[2] + v[2] * r * x], y = this.hoch(e[1]);
        this.ecke(e, nrm(add(v, OBEN, 0.25)), mal(this.laubton(F, zw(0.34 * (v[1] * 0.5 + 0.5) + 0.26 * y, 0, 1)), 0.58 - 0.12 * v[1]), 'blaetter', [0.3, y, 0.25], [w[0], w[1], 0, 0]);
      }
      for (let i = 0; i < Q.I.length; i += 3) this.dreieck(a + Q.I[i], a + Q.I[i + 1], a + Q.I[i + 2]);
    }
    // Blatt: Raute von b in Richtung a (Länge L, Breite B), s: quer, n: Normale; f: Farbe, haengt: Spitze sinkt
    blatt(b, a, s, L, B, n, f, art, w, o = {}) {
      const m = o.bauch || 0.42, y = this.hoch(b[1] + a[1] * L * 0.5), flat = o.flattern === undefined ? 1 : o.flattern, sp = o.spitze || 1.14, an = o.ansatz || 0.55, sch = o.schwung || 0;
      const q = add(b, a, L * m), t = add(b, a, L); t[1] -= (o.haengt || 0) * L;
      const k = o.falte ? add(q, n, -o.falte * B) : q;
      const e0 = this.ecke(b, n, mal(f, an), art, [0, y, 0.5], [w[0], w[1], 0, w[2]]);
      const e1 = this.ecke(add(k, s, -B / 2), nrm(add(n, s, -0.3)), mal(f, 0.94), art, [m, y, 0], [w[0] + sch * m, w[1], 0.4 * flat, w[2]]);
      const e2 = this.ecke(add(k, s, B / 2), nrm(add(n, s, 0.3)), mal(f, 1.0), art, [m, y, 1], [w[0] + sch * m, w[1], 0.4 * flat, w[2]]);
      const e3 = this.ecke(t, n, mal(f, sp), art, [1, y, 0.5], [w[0] + sch, w[1], flat, w[2]]);
      this.beide(e0, e2, e1); this.beide(e1, e2, e3);
    }
    // Zweigkarte: Ansatz b, Richtung a (Länge L), quer s (Breite B), Normale n. paare: Blattpaare. Nah zu einem Dach gefaltet
    zweig(b, a, s, L, B, n, f, w, paare, o = {}) {
      const y = this.hoch(b[1] + a[1] * L * 0.5), code = ((paare - 3) + 4 * Math.floor(this.y() * 60)) / 255, hg = o.haengt || 0, fl = this.y();
      const e = (u, q, c) => { const p = add(add(add(b, a, L * u), s, B * 0.5 * q), n, -(o.falte || 0) * B * Math.abs(q)); p[1] -= hg * L * u * u; return this.ecke(p, nrm(add(n, s, q * 0.55)), mal(f, c), 'blaetter', [u, y, q * 0.5 + 0.5, code], [Math.min(1, w[0] * (0.75 + 0.35 * u)), w[1], 0.55 * u, fl]); };
      const c0 = e(0, 0, 0.72), c1 = e(1, 0, 1.12);
      if (this.fein === 2) {
        const l0 = e(0.3, -1, 0.86), l1 = e(0.9, -0.86, 1.02), r0 = e(0.3, 1, 0.92), r1 = e(0.9, 0.86, 1.08);
        this.beide(c0, l1, l0); this.beide(c0, c1, l1); this.beide(c0, r0, r1); this.beide(c0, r1, c1);
      } else {
        const l = e(0.56, -1.25, 0.95), r = e(0.56, 1.25, 1.02);
        this.beide(c0, c1, l); this.beide(c0, r, c1);
      }
    }
    fertig() {
      const g = new THREE.BufferGeometry(), n = this.P.length / 3;
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
      const N = new Int8Array(n * 3); for (let i = 0; i < n * 3; i++) N[i] = Math.round(zw(this.N[i], -1, 1) * 127);
      g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
      const u8 = (A, k) => { const a = new Uint8Array(A.length); for (let i = 0; i < A.length; i++) a[i] = Math.round(zw(A[i], 0, 1) * 255); return new THREE.BufferAttribute(a, k, true); };
      g.setAttribute('aWind', u8(this.W, 4));
      g.setAttribute('aKante', u8(this.K, 4)); if (Surf.on) g.setAttribute('aArt', new THREE.Float32BufferAttribute(this.A, 1));
      g.setIndex(this.I);
      g.computeBoundingBox(); g.computeBoundingSphere();
      g.userData.ecken = true; // die Verdeckung steckt schon in den Farben (eckenAO in light.js lässt sie aus)
      return g;
    }

    // ---------- Laub ----------
    // Farbe eines Blatts: t 0 (tief, innen) … 1 (Spitze der Krone im Licht)
    laubton(F, t) { return t < 0.5 ? mix(F.tief, F.mittel, t * 2) : mix(F.mittel, F.hell, t * 2 - 1); }
    // Krone aus Büscheln K: [{ p, r, h, takt, w }] voller Zweigkarten. o: { dichte, laenge, breite, haengt, wirr, luecken, akzent, streu }
    // Weiter weg weniger, dafür größere Karten
    krone(K, F, o) {
      const f = this.fein, gr = [3.1, 2.7, 1.9][f], vi = [0.17, 0.34, 0.7][f];
      let m = [0, 0, 0], g = 0;
      for (const q of K) { m = add(m, q.p, q.r); g += q.r; }
      m = mal(m, 1 / g);
      K.forEach((q, j) => {
        const w = [q.w === undefined ? 0.6 : q.w, q.takt === undefined ? (j * 0.37) % 1 : q.takt];
        this.kern([q.p[0], q.p[1] - q.h * 0.14, q.p[2]], q.r * 0.72, q.h * 0.62, F, w, f === 0);
        const n = Math.max(5, Math.round(q.r * (q.r + q.h) * 0.5 * 58 * (o.dichte || 1) * vi)), start = this.v(0, 6.28);
        for (let i = 0; i < n; i++) {
          // über die Kugel verteilt, oben dichter: Dorthin schaut die Kamera
          const y = 1 - Math.pow((i + 0.5) / n, 1.4) * 1.62 + this.v(-0.08, 0.08), a = start + i * 2.399963 + this.v(-0.25, 0.25), r = Math.sqrt(Math.max(0, 1 - y * y));
          const d = [Math.cos(a) * r, zw(y, -1, 1), Math.sin(a) * r];
          if (o.luecken && this.y() < o.luecken) continue;
          const tief = this.v(0.62, 0.88) + Math.max(0, d[1]) * 0.1, p = [q.p[0] + d[0] * q.r * tief, q.p[1] + d[1] * q.h * tief, q.p[2] + d[2] * q.r * tief];
          // Tiefe: Wie weit steckt die Stelle in einem anderen Büschel, wie weit ist sie von oben verdeckt?
          let licht = 1, innen = 9;
          for (const e of K) if (e !== q) {
            const v = ab(add(p, d, 0.2), e.p), t = Math.hypot(v[0] / e.r, v[1] / e.h, v[2] / e.r);
            innen = Math.min(innen, t); licht = Math.min(licht, 0.35 + 0.65 * smoothstep(0.7, 1.25, t));
            if (e.p[1] > q.p[1] + 0.2) licht = Math.min(licht, 0.55 + 0.45 * smoothstep(0.5, 1.2, Math.hypot(v[0], v[2]) / e.r));
          }
          if (innen < 0.68) continue; // steckt ganz im Nachbarn
          // Die meisten Zweige liegen wie Schindeln an, einige stehen ab und zerfransen den Umriss. Sie zeigen in alle
          // Richtungen, nur im Mittel nach unten: Lägen alle gleich, sähe jedes Büschel aus wie eine Palme
          const wirr = o.wirr === undefined ? 0.5 : o.wirr, frei = this.y() < 0.3, dreh = this.v(0, 6.28);
          let tal = add([0, -1, 0], d, d[1]); tal = len(tal) < 0.35 ? [Math.cos(dreh), -0.1, Math.sin(dreh)] : nrm(tal);
          { const quer = nrm(kreuz(tal, d)), w2 = this.v(-1, 1) * (o.streu === undefined ? 1.9 : o.streu); tal = add(mal(tal, Math.cos(w2)), quer, Math.sin(w2)); }
          const ri = nrm(add(add(add(mal(d, frei ? 0.9 : 0.42 - 0.3 * Math.max(0, d[1])), tal, frei ? 0.35 : 0.85), OBEN, -(o.haengt || 0) * 0.5), [this.v(-1, 1), this.v(-0.6, 0.6), this.v(-1, 1)], wirr * 0.6));
          let s = kreuz(ri, d); if (len(s) < 0.15) s = kreuz(ri, [d[2], 0.3, -d[0]]); s = nrm(s);
          const rolle = this.v(-0.5, 0.5), c = Math.cos(rolle), si = Math.sin(rolle), quer = kreuz(ri, s); s = nrm(add(mal(s, c), quer, si));
          let nn = kreuz(s, ri); if (pkt(nn, d) < 0) nn = mal(nn, -1);
          const aus = nrm(ab(p, m)), N = nrm(add(add(add(mal(d, 0.62), aus, 0.34), OBEN, 0.22), nn, 0.3));
          const L = (o.laenge || 0.5) * gr * this.v(0.75, 1.25) * (1 + 0.2 * Math.max(0, d[1])), B = (o.breite || 0.3) * gr * this.v(0.85, 1.15);
          const t = zw(0.42 * (d[1] * 0.5 + 0.5) + 0.36 * this.hoch(p[1]) + this.v(-0.05, 0.27), 0, 1) * licht;
          let fa = this.laubton(F, t);
          if (f && o.akzent && F.akzent && this.y() < o.akzent * 1.8 && t > 0.3) fa = mix(fa, F.akzent, this.v(0.2, 0.6));
          fa = mal(fa, (0.62 + 0.38 * licht) * this.v(0.9, 1.1));
          this.zweig(add(p, ri, -L * 0.35), ri, s, L, B * 1.25, N, fa, w, f === 2 ? (this.y() < 0.5 ? 4 : 5) : 3, { haengt: 0.1 + (o.haengt || 0) * 0.3, falte: f === 2 ? 0.16 : 0 });
        }
      });
    }
    // Strähnen (Moos, Ranken) von Punkten nach unten
    straehne(p, L, B, f, takt, art = 'blaetter') {
      const a = this.v(0, 6.28), s = [Math.cos(a), 0, Math.sin(a)];
      this.blatt(p, nrm([this.v(-0.08, 0.08), -1, this.v(-0.08, 0.08)]), s, L, B, nrm([-s[2] * 0.7, 0.45, s[0] * 0.7]), f, art, [0.35, takt, this.y()], { bauch: 0.24, flattern: 0.25, ansatz: 0.62, spitze: 1.3, schwung: 0.65 });
    }

    // ---------- Nadeln ----------
    // Wedel: hängender Zweig aus überlappenden Dächern. b: Ansatz, az: Richtung, L: Länge, B: Breite, fall: Gefälle, F: Farben, auf: Schnee
    wedel(b, az, L, B, fall, F, o) {
      const f = this.fein, a = [Math.cos(az), 0, Math.sin(az)], q = [-a[2], 0, a[0]], takt = this.y(), bl = this.y();
      const ort = (s) => [b[0] + a[0] * L * s, b[1] - L * (fall * s + 0.34 * s * s - 0.2 * s * s * s), b[2] + a[2] * L * s];
      const teile = f === 2 ? [[0.0, 0.62, 0.98], [0.3, 0.88, 1.1], [0.58, 1.12, 0.86]] : f === 1 ? [[0.0, 0.7, 1.05], [0.4, 1.1, 1.12]] : [[0.0, 1.08, 1.25]];
      const code = (240 + [6, 5, 5][f] - 4) / 255; // Triebe je Seite
      const y = this.hoch(b[1]), wr = 0.25 + 0.75 * Math.min(1, L / 1.5);
      teile.forEach(([s0, s1, br], j) => {
        const p0 = ort(s0), p1 = ort(s1), m = ort(s0 + (s1 - s0) * 0.6), h = B * br * 0.5;
        p0[1] += 0.05 * (teile.length - j); // innere Dächer liegen über den äußeren
        const links = add(add(m, q, -h * this.v(0.85, 1.15)), a, this.v(0, 0.12) * L), rechts = add(add(m, q, h * this.v(0.85, 1.15)), a, this.v(0, 0.12) * L);
        links[1] -= h * 0.42; rechts[1] -= h * 0.42;
        const nm = nrm([a[0] * 0.55, 0.85, a[2] * 0.55]), hell = 0.25 + 0.4 * y + 0.35 * s1 + this.v(-0.12, 0.12), licht = o.licht === undefined ? 1 : o.licht;
        const fk = mal(this.laubton(F, zw(hell, 0, 1)), licht), fd = mal(this.laubton(F, zw(hell * 0.45, 0, 1)), licht);
        const e = (p, n, c, x, z2, st) => this.ecke(p, n, c, 'nadeln', [x, y, z2, code], [wr * st, takt, 0.35 * x, bl]);
        const c0 = o.auf ? mix(fd, o.auf, 0.35) : mal(fd, 0.8), c1 = o.auf ? mix(fk, o.auf, j === teile.length - 1 ? 0.12 : 0.5) : mal(fk, 1.15);
        const e0 = e(p0, nm, c0, 0, 0.5, s0), e1 = e(p1, nm, c1, 1, 0.5, Math.min(1, s1));
        const el = e(links, nrm(add(nm, q, -0.75)), o.auf ? mix(fk, o.auf, 0.06) : mal(fk, 0.86), 0.6, 0, s0 + (s1 - s0) * 0.6), er = e(rechts, nrm(add(nm, q, 0.75)), o.auf ? mix(fk, o.auf, 0.06) : mal(fk, 0.86), 0.6, 1, s0 + (s1 - s0) * 0.6);
        this.beide(e0, er, e1); this.beide(e0, e1, el);
        if (o.auf && f > 0 && j < 2) { // Schneekissen auf dem Zweig, die Nadelspitzen bleiben frei
          const g = (p, n) => this.ecke(p, n, mal(o.auf, this.v(0.92, 1.05)), 'schnee', [0, 0, 0], [wr * (s0 + s1) / 2, takt, 0, bl]);
          const k0 = g([p0[0], p0[1] + 0.05, p0[2]], nm), k1 = g(add(add(p0, ab(p1, p0), 0.76), OBEN, 0.08), nrm(add(nm, a, 0.5)));
          const kl = g(add(add(p0, ab(links, p0), this.v(0.5, 0.66)), OBEN, 0.06), nrm(add(nm, q, -0.7))), kr = g(add(add(p0, ab(rechts, p0), this.v(0.5, 0.66)), OBEN, 0.06), nrm(add(nm, q, 0.7)));
          const kg = g(add(add(p0, ab(p1, p0), 0.5), OBEN, 0.14), nm);
          this.dreieck(k0, kg, kl); this.dreieck(kl, kg, k1); this.dreieck(k0, kr, kg); this.dreieck(kg, kr, k1);
        }
      });
    }
  }

  // Zufallsweg für knorrige Äste: n Schritte, Richtung d, biegt sich um b und zuckt um z
  function weg(B, p, d, L, n, bieg, zuck, einzel) {
    const w = (a, b) => (einzel ? B.v(a, b) : B.w(a, b));
    const P = [p]; let r = nrm(d);
    for (let i = 0; i < n; i++) {
      r = nrm(add(add(r, bieg, 1 / n), [w(-1, 1), w(-0.6, 0.6), w(-1, 1)], zuck));
      p = add(p, r, L / n); P.push(p);
    }
    return P;
  }
  const spitz = (a, n, e = 0.8) => Array.from({ length: n + 1 }, (_, i) => a * Math.pow(1 - i / n, e));

  const farben = (F) => { const o = {}; for (const k in F) o[k] = typeof F[k] === 'number' ? lin(F[k]) : F[k]; return o; };

  const ARTEN = {
    // Alte Eiche: dicker, verdrehter Stamm mit Wurzelfüßen, wenige große Äste, unregelmäßige Laubbüschel mit Lücken dazwischen
    eiche(B, F, o = {}) {
      const f = B.fein, kn = [4, 5, 7][f], S = { dunkel: F.rinde, hell: F.rindeHell, rauh: 0.24, schatten: 2.3, auf: F.auf };
      const neig = B.w(-0.25, 0.25), h = o.stamm || 1.9;
      const T = [[0, -0.3, 0], [0.03, 0.25, 0.02], [B.w(-0.16, 0.16), h * 0.5, B.w(-0.14, 0.14)], [neig, h * 0.82, B.w(-0.12, 0.12)], [neig * 1.3 + 0.06, h * 1.15, B.w(-0.12, 0.12)]];
      B.rohr(f ? T : [T[0], T[2], T[4]], f ? [0.6, 0.38, 0.3, 0.27, 0.2] : [0.5, 0.3, 0.2], { ...S, kanten: kn });
      if (f === 2) for (let i = 0, a = B.v(0, 6); i < 5; i++, a += TAU2 / 5 + B.v(-0.3, 0.3)) {
        const c = Math.cos(a), s = Math.sin(a), l = B.v(0.75, 1.1);
        B.rohr([[c * 0.16, 0.5, s * 0.16], [c * 0.42, 0.14, s * 0.42], [c * l, -0.12, s * l]], [0.17, 0.13, 0.04], { ...S, kanten: 5 });
      }
      const kopf = T[4], K = [], n = o.aeste || 4;
      for (let i = 0, a = B.w(0, 6.28); i < n; i++, a += TAU2 / n + B.w(-0.35, 0.35)) {
        const r = B.w(1.15, 1.5) * (o.weit || 1), y = h + B.w(0.75, 1.3), e = [kopf[0] + Math.cos(a) * r, y, kopf[2] + Math.sin(a) * r], st = mix(T[3], T[4], B.w(0.1, 0.9)), takt = i / n + 0.1;
        const mi = add(mix(st, e, 0.5), [B.w(-0.15, 0.15), B.w(-0.1, 0.22), B.w(-0.15, 0.15)]);
        if (f) B.rohr([st, mi, e], [0.17, 0.12, 0.06], { ...S, kanten: f + 3, schwung: [0, 0.5], takt });
        K.push({ p: [e[0] * 1.02, e[1] + 0.34, e[2] * 1.02], r: B.w(0.86, 1.1), h: B.w(0.78, 1.0), takt, w: 0.6 });
        const klein = B.z() < 0.55, aa = a + B.w(-0.7, 0.7), tief = B.w(0.1, 0.4), kr = B.w(0.42, 0.58);
        if (f && klein) K.push({ p: [e[0] + Math.cos(aa) * 0.75, e[1] - tief, e[2] + Math.sin(aa) * 0.75], r: kr, h: 0.4, takt: takt + 0.06, w: 0.9 });
      }
      const g = [kopf[0] + B.w(-0.3, 0.3), h + B.w(1.75, 2.05), kopf[2] + B.w(-0.3, 0.3)];
      if (f) B.rohr([kopf, mix(kopf, g, 0.55), g], [0.18, 0.12, 0.05], { ...S, kanten: f + 3, schwung: [0, 0.4], takt: 0.5 });
      K.push({ p: [g[0], g[1] + 0.12, g[2]], r: B.w(1.1, 1.3), h: B.w(1.0, 1.2), takt: 0.5, w: 0.5 });
      // abgebrochener Aststumpf
      if (f === 2) { const a = B.v(0, 6), c = Math.cos(a), s = Math.sin(a), y = h * B.v(0.5, 0.7); B.rohr([[T[2][0] + c * 0.15, y, T[2][2] + s * 0.15], [c * 0.6, y + 0.28, s * 0.6]], [0.12, 0.075], { ...S, kanten: 5, bruch: F.bruch }); }
      B.h0 = h + 0.2; B.h1 = g[1] + 1.2;
      B.krone(K, F, { dichte: o.dichte, laenge: o.laenge || 0.5, breite: o.breite || 0.3, haengt: o.haengt, wirr: o.wirr, luecken: o.luecken, akzent: o.akzent });
      // kahle Zweige ragen aus der Krone
      if (f === 2 && o.kahl) for (let i = 0; i < o.kahl; i++) { const q = K[i % K.length], a = B.v(0, 6.28), P = weg(B, q.p, [Math.cos(a), 0.5, Math.sin(a)], q.r * B.v(1.35, 1.7), 3, [0, 0.4, 0], 0.35, true); B.rohr(P, spitz(0.05, 3), { ...S, schatten: undefined, kanten: 3, schwung: [0.4, 0.9], takt: q.takt }); }
    },

    // Verwitterte Tanne: schiefer Stamm, hängende Wedel in unruhigen Lagen, abgestorbene Zweige unten, oft kahle Spitze
    tanne(B, F, o = {}) {
      const f = B.fein, H = o.hoehe || 5.4, R = o.breit || 1.75, ab0 = o.ab === undefined ? 1.0 : o.ab, S = { dunkel: F.rinde, hell: F.rindeHell, rauh: 0.2 };
      const nx = B.w(-0.22, 0.22), nz = B.w(-0.22, 0.22), mitte = (y) => { const t = y / H; return [nx * t * t * 1.6, y, nz * t * t * 1.6]; };
      const kahl = o.kahl ? 0.13 : 0.02;
      B.rohr([[0, -0.3, 0], mitte(H * 0.09), mitte(H * 0.45), mitte(H)], [0.34, 0.22, 0.15, 0.01].map((r) => r * Math.min(1, H / 4)), { ...S, kanten: [3, 4, 6][f], schwung: [0, 0] });
      B.h0 = ab0 * 0.8; B.h1 = H;
      // dunkler Kern, damit man nicht hindurchsieht
      { const k = [4, 5, 6][f], c = mal(mix(F.tief, F.mittel, 0.15), 0.8), y0 = ab0, y1 = H * (1 - kahl) - 0.2, m0 = mitte(y0), m1 = mitte(y1), a = B.P.length / 3;
        for (let i = 0; i < k; i++) { const w = i / k * TAU2, d = [Math.cos(w), 0.3, Math.sin(w)]; B.ecke([m0[0] + d[0] * R * 0.4, y0 + (i % 2 ? 0.22 : 0), m0[2] + d[2] * R * 0.4], nrm(d), c, 'nadeln', [0, 0.05, 0.5], [0, 0, 0, 0]); }
        const sp = B.ecke(m1, OBEN, mal(c, 1.6), 'nadeln', [0, 0.9, 0.5], [0, 0, 0, 0]);
        for (let i = 0; i < k; i++) B.dreieck(a + (i + 1) % k, a + i, sp); }
      const E = o.etagen || 7; let az = B.w(0, 6);
      for (let j = 0; j < E; j++) {
        const t = j / (E - 1), y = ab0 + (H * (1 - kahl) - 0.35 - ab0) * Math.pow(t, 0.82), L0 = R * Math.pow(1 - t, 0.78) + 0.42 * Math.min(1, H / 4), n = Math.max(3, Math.round(6.4 - 2.6 * t));
        az += B.w(0.4, 0.9);
        for (let i = 0; i < n; i++) {
          const weg = B.z() < (o.luecken || 0) && t < 0.85, a = az + (i + B.w(-0.18, 0.18)) / n * TAU2, L = L0 * B.w(0.74, 1.22) * (1 + 0.16 * Math.cos(a - 0.6)), b = mitte(y + B.w(-0.12, 0.12));
          const br = B.w(0.6, 0.78), fall = 0.2 + 0.24 * (1 - t) + B.w(-0.08, 0.08);
          if (!weg) B.wedel(b, a, L, L * br * 6 / n, fall, F, { auf: F.schnee, licht: 0.72 + 0.28 * t });
        }
      }
      // tote Zweige am Stamm und kahle Spitze
      if (f) for (let i = 0; i < (o.tot === undefined ? 4 : o.tot); i++) { const a = B.v(0, 6.28), y = B.v(0.45, 1.05), P = weg(B, mitte(y), [Math.cos(a), -0.1, Math.sin(a)], B.v(0.5, 0.95), 2, [0, -0.3, 0], 0.25, true); B.rohr(P, [0.045, 0.03, 0.005], { ...S, kanten: 3 }); }
      if (f && o.kahl) for (let i = 0; i < 4; i++) { const a = B.v(0, 6.28), y = H * (1 - kahl) + B.v(-0.15, 0.4), P = weg(B, mitte(y), [Math.cos(a), 0.35, Math.sin(a)], B.v(0.25, 0.5), 2, [0, 0.2, 0], 0.25, true); B.rohr(P, [0.03, 0.02, 0.005], { ...S, kanten: 3 }); }
    },

    // Toter Baum: verdrehter Stamm, der sich in krallenartige Äste teilt; dazu hängendes Moos oder Eiszapfen
    tot(B, F, o = {}) {
      const f = B.fein, S = { dunkel: F.rinde, hell: F.rindeHell, rauh: 0.3, auf: F.auf }, h = o.stamm || B.w(1.5, 2.1), nx = B.w(-0.4, 0.4), nz = B.w(-0.4, 0.4);
      const T = [[0, -0.3, 0], [0.02, 0.3, 0], [nx * 0.7, h * 0.55, nz * 0.2], [nx * 0.4, h * 0.85, nz * 0.8], [nx, h * 1.1, nz]], di = o.dick || 1;
      B.rohr(f ? T : [T[0], T[2], T[4]], (f ? [0.56, 0.34, 0.27, 0.26, 0.19] : [0.48, 0.28, 0.19]).map((r) => r * di), { ...S, kanten: [4, 5, 7][f] });
      if (f === 2) for (let i = 0, a = B.v(0, 6); i < 5; i++, a += TAU2 / 5 + B.v(-0.35, 0.35)) {
        const c = Math.cos(a), s = Math.sin(a), l = B.v(0.8, 1.25);
        B.rohr([[c * 0.14, 0.5, s * 0.14], [c * 0.45 - s * 0.1, 0.16, s * 0.45 + c * 0.1], [c * l, -0.12, s * l]], [0.16, 0.12, 0.03], { ...S, kanten: 5 });
      }
      B.h0 = 0.8; B.h1 = h + 2.6;
      const n = o.aeste || 5, q0 = B.w(0, 6), punkte = [];
      for (let i = 0; i < n; i++) {
        const a = q0 + i / n * TAU2 + B.w(-0.4, 0.4), st = mix(T[2], T[4], i / n * 0.8 + 0.2), L = B.w(1.5, 2.5) * (o.weit || 1), takt = i / n;
        const P = weg(B, st, [Math.cos(a), B.w(0.35, 0.9), Math.sin(a)], L, 4, [-Math.cos(a) * 0.35, 0.75, -Math.sin(a) * 0.35], 0.3);
        B.rohr(P, spitz(0.15 * di, P.length - 1, 0.7).map((r) => Math.max(r, 0.004)), { ...S, kanten: [3, 4, 5][f], schwung: [0.05, 0.75], takt });
        for (let k = 1; k < P.length; k++) punkte.push([P[k], takt, k / (P.length - 1)]);
        if (f) for (let k = 1; k < P.length - 1; k++) {
          const b = a + B.v(0.6, 1.3) * (k % 2 ? 1 : -1), Z = weg(B, P[k], [Math.cos(b), B.v(0.1, 0.8), Math.sin(b)], L * B.v(0.32, 0.5), 2, [0, 0.6, 0], 0.3, true);
          B.rohr(Z, [0.06 * di, 0.035 * di, 0.004], { ...S, kanten: 3, schwung: [0.3, 0.9], takt });
          punkte.push([Z[1], takt, 0.8], [Z[2], takt, 1]);
        }
      }
      if (f === 2) { const a = B.v(0, 6), c = Math.cos(a), s = Math.sin(a), y = h * 0.62; B.rohr([[T[2][0] + c * 0.12, y, T[2][2] + s * 0.12], [T[2][0] + c * 0.55, y + 0.12, T[2][2] + s * 0.55]], [0.12, 0.08], { ...S, kanten: 5, bruch: F.bruch }); }
      // Moos hängt in Strähnen, Eis in Zapfen
      if (o.moos) for (const [p, takt, s] of punkte) {
        const m = f === 2 ? 3 : f + 1;
        for (let i = 0; i < m; i++) if (B.y() < o.moos) B.straehne([p[0] + B.v(-0.14, 0.14), p[1] + 0.02, p[2] + B.v(-0.14, 0.14)], B.v(0.5, 1.25) * (f ? 1 : 1.15), B.v(0.14, 0.26) * [2.2, 1.5, 1][f], mal(B.laubton(F, B.v(0.15, 0.9)), 1), takt);
      }
      if (o.zapfen && f) for (const [p, takt] of punkte) for (let i = 0; i < f; i++) if (B.y() < o.zapfen) {
        const L = B.v(0.22, 0.6), a = B.v(0, 6), s = [Math.cos(a), 0, Math.sin(a)];
        B.blatt([p[0] + B.v(-0.1, 0.1), p[1], p[2] + B.v(-0.1, 0.1)], [0, -1, 0], s, L, 0.09, nrm([-s[2], 0.3, s[0]]), F.eis, 'eis', [0.6, takt, 0], { bauch: 0.12, flattern: 0, ansatz: 0.9, spitze: 1.2 });
      }
      // Leuchtende Baumschwämme am Stamm (nur Moor): ein kleiner Farbtupfer
      if (o.schwamm && f) for (let i = 0; i < o.schwamm; i++) {
        const a = B.v(0, 6.28), y = B.v(0.5, h), d = [Math.cos(a), 0, Math.sin(a)], q = [-d[2], 0, d[0]], m = mix(T[1], T[3], y / h), r = B.v(0.13, 0.24), b = [m[0] + d[0] * 0.24 * di, y, m[2] + d[2] * 0.24 * di];
        const c = B.ecke(add(b, OBEN, 0.05), OBEN, F.leucht, 'leuchtpilz', [0, 0, 0], [0, 0, 0, 0]), R = [];
        for (let k = 0; k <= 4; k++) { const w = -1.7 + k * 0.85; R.push(B.ecke(add(add(b, d, Math.cos(w) * r), q, Math.sin(w) * r), nrm([d[0], 0.6, d[2]]), mal(F.leucht, 0.8), 'leuchtpilz', [0, 0, 0], [0, 0, 0, 0])); }
        for (let k = 0; k < 4; k++) B.beide(c, R[k + 1], R[k]);
      }
      // ein paar letzte Blätter
      if (o.laub) { const K = punkte.filter((q) => q[2] > 0.7 && B.y() < o.laub).map(([p, takt]) => ({ p, r: B.v(0.36, 0.56), h: B.v(0.3, 0.42), takt, w: 0.8 })); if (K.length) B.krone(K, F, { dichte: o.dichte || 1.1, laenge: 0.5, breite: 0.3, haengt: 0.6, wirr: 0.7, akzent: o.akzent }); }
    },

    // ---------- Büsche ----------
    // Laubbusch: mehrere Büschel dicht am Boden, dunkle Lücken dazwischen
    busch(B, F, o = {}) {
      B.h0 = -0.1; B.h1 = 1.35;
      const n = o.teile || 4, K = [{ p: [0, 0.52, 0], r: 0.62, h: 0.52, takt: 0.2, w: 0.7 }];
      for (let i = 1, a = B.w(0, 6); i < n; i++, a += TAU2 / (n - 1) + B.w(-0.4, 0.4)) K.push({ p: [Math.cos(a) * B.w(0.42, 0.62), B.w(0.28, 0.46), Math.sin(a) * B.w(0.42, 0.62)], r: B.w(0.38, 0.52), h: B.w(0.32, 0.44), takt: i / n, w: 0.8 });
      B.krone(K, F, { dichte: (o.dichte || 1) * 2.1, laenge: o.laenge || 0.42, breite: o.breite || 0.24, haengt: o.haengt === undefined ? 0.12 : o.haengt, wirr: 0.55, akzent: o.akzent, luecken: o.luecken });
      if (B.fein === 2 && o.zweige) for (let i = 0; i < o.zweige; i++) { const a = B.v(0, 6.28), P = weg(B, [0, 0.2, 0], [Math.cos(a), 1.3, Math.sin(a)], B.v(1.1, 1.5), 3, [0, 0.2, 0], 0.25, true); B.rohr(P, spitz(0.035, 3).map((r) => Math.max(r, 0.004)), { dunkel: F.rinde, hell: F.rindeHell, kanten: 3, schwung: [0.2, 1], takt: B.y() }); }
    },
    // Farn: Rosette aus gebogenen Wedeln, jeder eine Reihe von Pfeilspitzen (gefiederter Rand)
    farn(B, F, o = {}) {
      B.h0 = 0; B.h1 = 0.8;
      const f = B.fein, n = [6, 8, 10][f], st = [2, 3, 6][f];
      for (let i = 0, a = B.w(0, 6); i < n; i++, a += TAU2 / n) {
        const w = a + B.w(-0.25, 0.25), d = [Math.cos(w), 0, Math.sin(w)], q = [-d[2], 0, d[0]], L = B.w(0.7, 1.05), h = B.w(0.42, 0.72), takt = B.z(), bl = B.z(), ton = B.w(-0.16, 0.16), kipp = B.w(-0.35, 0.35);
        const ort = (s) => [d[0] * L * s, h * Math.sin(Math.min(1.08, s) * 2.5) + 0.03, d[2] * L * s];
        for (let k = 0; k < st; k++) {
          const s0 = 0.06 + 0.84 * k / st, s1 = s0 + 0.98 / st, br = L * (0.05 + 0.27 * Math.sin(Math.PI * Math.min(0.97, 0.22 + 0.72 * k / st))) * (f ? 1 : 1.25), p0 = ort(s0), p1 = ort(s0 + (s1 - s0) * (k === st - 1 ? 1.25 : 0.8)), v = ort(s1);
          const nn = nrm([d[0] * (0.1 + 0.7 * s0) + q[0] * kipp, 0.85, d[2] * (0.1 + 0.7 * s0) + q[2] * kipp]), fa = mal(B.laubton(F, zw(0.12 + 0.72 * s1 + ton, 0, 1)), 0.5 + 0.55 * s1), l = add(v, q, -br), r = add(v, q, br);
          l[1] -= br * 0.45; r[1] -= br * 0.45;
          const e = (p, n2, c, x, z2, s) => B.ecke(p, n2, c, 'blaetter', [x, B.hoch(p[1]), z2], [Math.min(1, s), takt, x * 0.5, bl]);
          const e0 = e(p0, nn, mal(fa, 0.62), 0, 0.5, s0), e1 = e(p1, nn, mal(fa, 0.92), 0.7, 0.5, s1), el = e(l, nrm(add(nn, q, -0.6)), mal(fa, 1.1), 1, 0, s1), er = e(r, nrm(add(nn, q, 0.6)), mal(fa, 1.1), 1, 1, s1);
          B.beide(e0, er, e1); B.beide(e0, e1, el);
        }
      }
    },
    // Dornengestrüpp: gebogene dunkle Ranken mit Stacheln, wenige Blätter
    dorn(B, F, o = {}) {
      B.h0 = 0; B.h1 = 1.2;
      const f = B.fein, n = [6, 8, 12][f], S = { dunkel: F.rinde, hell: F.rindeHell, rauh: 0.1 };
      for (let i = 0; i < n; i++) {
        const a = i / n * TAU2 + B.v(-0.4, 0.4), L = B.v(1.0, 1.7), h = B.v(0.6, 1.15), a2 = a + B.v(-0.9, 0.9), takt = B.y(), sx = Math.cos(a) * 0.2, sz = Math.sin(a) * 0.2, m = f + 2;
        const P = Array.from({ length: m + 1 }, (_, k) => { const s = k / m; return [sx + (Math.cos(a) * (1 - s) + Math.cos(a2) * s) * L * s, h * Math.sin(s * 2.75) + B.v(-0.04, 0.04), sz + (Math.sin(a) * (1 - s) + Math.sin(a2) * s) * L * s]; });
        B.rohr(P, P.map((_, k) => (k === m ? 0.006 : 0.055 * (1 - 0.6 * k / m) * [1.7, 1.25, 1][f])), { ...S, kanten: f === 2 ? 4 : 3, schwung: [0.1, 0.8], takt });
        if (f === 2) for (let k = 1; k < m; k++) for (const v of [1, -1]) { const p = P[k], d = nrm([B.v(-1, 1), B.v(0, 1) * v, B.v(-1, 1)]); B.rohr([p, add(p, d, B.v(0.12, 0.2))], [0.03, 0.004], { ...S, dunkel: F.rindeHell, kanten: 3, schwung: [0.4, 0.4], takt }); }
        if (F.mittel && f && B.y() < (o.laub || 0.5)) for (let k = 0; k < f + 1; k++) { const p = P[1 + Math.floor(B.y() * (m - 1))], d = nrm([B.v(-1, 1), B.v(0.1, 0.9), B.v(-1, 1)]); B.blatt(p, d, nrm(kreuz(d, OBEN)), B.v(0.26, 0.4), 0.18, nrm(add(d, OBEN, 0.9)), B.laubton(F, B.v(0.3, 1)), 'blaetter', [0.6, takt, B.y()]); }
      }
    },
  };

  return {
    ARTEN,
    // F: Farben (Hex) – rinde, rindeHell, tief, mittel, hell, akzent, schnee …; o: Eigenheiten der Gestalt
    geo(art, F, fein, wuerfel, o) { const B = new Bau(fein, wuerfel); ARTEN[art](B, farben(F), o || {}); const g = B.fertig(); g.userData.pflanze = true; return g; },
  };
})();
