// Arschhero – „Knete“: Figuren aus weichen Körpern statt aus zusammengesteckten Kugeln und Kegeln.
//
// Jede Figur besteht aus Stücken, jedes Stück aus Grundkörpern (Ei, Kapsel, Kasten, Ring, Drehteil, Platte …).
// Die Körper sind als Abstandsfunktionen beschrieben (Signed Distance Functions). So fließen sie weich ineinander:
// Der Arm wächst aus der Schulter, die Schnauze aus dem Kopf – ohne sichtbare Naht. Daraus wird ein Netz:
//   1) Gitter abtasten, Oberfläche finden (Surface Nets), jede Ecke genau auf die Oberfläche schieben,
//   2) Normalen aus der Funktion (vollkommen weich), Farbe und Gelenk aus den nächstgelegenen Körpern gemischt,
//   3) Umgebungsverdeckung einrechnen: Falten, Achseln und Kinn werden dunkler (steht fertig in der Eckenfarbe),
//   4) vereinfachen (meshoptimizer), bis die gewünschte Zahl Dreiecke übrig ist – runde Stellen behalten mehr.
// Gelenke haben Gewichte: Ein Bein bewegt sich unten ganz, oben am Rumpf kaum. Es knickt weich statt zu reißen.
// Figuren mit Skelett (haut: true, helden.mjs) nennen stattdessen je Körper einen Knochen oder eine Funktion, die an
// einem Punkt { Knochen: Anteil } liefert; daraus werden bis zu drei Knochen je Ecke.
import { MeshoptSimplifier, MeshoptEncoder } from 'meshoptimizer';

export const bereit = Promise.all([MeshoptSimplifier.ready, MeshoptEncoder.ready]);
export const TAU = Math.PI * 2;
export const lin = (h) => [16, 8, 0].map((s) => { const c = ((h >> s) & 255) / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); });
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), mix = (a, b, t) => a + (b - a) * t;
export const stufe = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---------- Drehungen (Euler XYZ wie in three.js) ----------
function dreh(rot) {
  const [x, y, z] = rot, a = Math.cos(x), b = Math.sin(x), c = Math.cos(y), d = Math.sin(y), e = Math.cos(z), f = Math.sin(z);
  return [c * e, -c * f, d, a * f + b * e * d, a * e - b * f * d, -b * c, b * f - a * e * d, b * e + a * f * d, a * c]; // Zeilen
}
// Drehung, die +Y in Richtung d legt
export function richtung(d) {
  const l = Math.hypot(...d), y = d.map((v) => v / l), h = Math.abs(y[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0];
  let x = [h[1] * y[2] - h[2] * y[1], h[2] * y[0] - h[0] * y[2], h[0] * y[1] - h[1] * y[0]];
  const m = Math.hypot(...x); x = x.map((v) => v / m);
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
// Drehung, die +Z in Richtung n legt, oben bleibt möglichst oben (Aufnäher auf einer Fläche)
function flach(n) {
  const l = Math.hypot(...n), z = n.map((v) => v / l), h = Math.abs(z[1]) > 0.98 ? [0, 0, -1] : [0, 1, 0];
  let x = [h[1] * z[2] - h[2] * z[1], h[2] * z[0] - h[0] * z[2], h[0] * z[1] - h[1] * z[0]];
  const m = Math.hypot(...x); x = x.map((v) => v / m);
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]];
}
const EINS = [1, 0, 0, 0, 1, 0, 0, 0, 1];
// Körper mit eigener Lage: f rechnet in seinen Koordinaten (Mitte 0, ungedreht), halb = halbe Ausdehnung
function lage(c, o, halb, f) {
  let M = o.M || (o.dir ? richtung(o.dir) : o.nach ? flach(o.nach) : o.rot ? dreh(o.rot) : EINS);
  if (o.dreh) { const a = Math.cos(o.dreh), b = Math.sin(o.dreh), m = M; M = [a * m[0] + b * m[6], a * m[1] + b * m[7], a * m[2] + b * m[8], m[3], m[4], m[5], a * m[6] - b * m[0], a * m[7] - b * m[1], a * m[8] - b * m[2]]; }
  if (o.roll) { const a = Math.cos(o.roll), b = Math.sin(o.roll), m = M; M = [a * m[0] + b * m[2], m[1], a * m[2] - b * m[0], a * m[3] + b * m[5], m[4], a * m[5] - b * m[3], a * m[6] + b * m[8], m[7], a * m[8] - b * m[6]]; } // um die eigene y-Achse
  const [cx, cy, cz] = c, B = o.bieg;
  const g = B ? (x, y, z) => f(x, y - B[0] * x * x - B[1] * z * z, z) : f;
  const ex = B ? halb[1] + Math.abs(B[0]) * halb[0] ** 2 + Math.abs(B[1]) * halb[2] ** 2 : halb[1], H = [halb[0], ex, halb[2]];
  const e = [0, 1, 2].map((i) => Math.abs(M[i * 3]) * H[0] + Math.abs(M[i * 3 + 1]) * H[1] + Math.abs(M[i * 3 + 2]) * H[2]);
  return {
    d: (x, y, z) => { x -= cx; y -= cy; z -= cz; return g(M[0] * x + M[3] * y + M[6] * z, M[1] * x + M[4] * y + M[7] * z, M[2] * x + M[5] * y + M[8] * z); },
    box: [cx - e[0], cy - e[1], cz - e[2], cx + e[0], cy + e[1], cz + e[2]],
  };
}
const spiegelBox = (b) => [-b[3], b[1], b[2], -b[0], b[4], b[5]];

// ---------- Grundkörper ----------
// Alle liefern { d(x, y, z), box }. o: { rot | dir (+y zeigt dorthin) | nach (+z zeigt dorthin) | M (Drehung aus rahmen, bosse-bau.mjs), bieg: [quer, längs] } –
// bieg krümmt den Körper in y
export const K = {
  ei(c, r, o = {}) {
    const [a, b, e] = r, m = Math.min(a, b, e);
    return lage(c, o, r, (x, y, z) => {
      const k0 = Math.hypot(x / a, y / b, z / e), k1 = Math.hypot(x / (a * a), y / (b * b), z / (e * e));
      return k1 < 1e-9 ? -m : (k0 * (k0 - 1)) / k1;
    });
  },
  // Kapsel mit zwei Dicken (Arm, Bein, Horn, Stachel)
  kap(a, b, r1, r2 = r1) {
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], l2 = bx * bx + by * by + bz * bz, rr = r1 - r2, a2 = l2 - rr * rr, il2 = 1 / l2;
    const R = Math.max(r1, r2);
    return {
      d: (x, y, z) => {
        const px = x - a[0], py = y - a[1], pz = z - a[2], yy = px * bx + py * by + pz * bz, zz = yy - l2;
        const qx = px * l2 - bx * yy, qy = py * l2 - by * yy, qz = pz * l2 - bz * yy, x2 = qx * qx + qy * qy + qz * qz, y2 = yy * yy * l2, z2 = zz * zz * l2;
        const k = Math.sign(rr) * rr * rr * x2;
        if (Math.sign(zz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
        if (Math.sign(yy) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
        return (Math.sqrt(x2 * a2 * il2) + yy * rr) * il2 - r1;
      },
      box: [0, 1, 2].map((i) => Math.min(a[i] - r1, b[i] - r2)).concat([0, 1, 2].map((i) => Math.max(a[i] + r1, b[i] + r2))), R,
      t: (x, y, z) => clamp(((x - a[0]) * bx + (y - a[1]) * by + (z - a[2]) * bz) * il2, 0, 1),
    };
  },
  // Kette aus Kapseln entlang einer weichen Kurve (Schwanz, Ranke, gebogenes Horn). t = Lage auf der Kette 0…1
  kette(P, R, o = {}) {
    const n = (o.n || 4) * (P.length - 1), Q = [], S = [];
    const cr = (a, b, c, d, t) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    for (let i = 0; i <= n; i++) {
      const u = (i / n) * (P.length - 1), k = Math.min(P.length - 2, Math.floor(u)), t = u - k, g = (A, j) => A[clamp(j, 0, P.length - 1)];
      Q.push([0, 1, 2].map((c) => cr(g(P, k - 1)[c], g(P, k)[c], g(P, k + 1)[c], g(P, k + 2)[c], t)));
      S.push(Math.max(0.002, cr(g(R, k - 1), g(R, k), g(R, k + 1), g(R, k + 2), t)));
    }
    const G = [], box = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (let i = 0; i < n; i++) { const c = K.kap(Q[i], Q[i + 1], S[i], S[i + 1]); G.push(c.d); for (let j = 0; j < 3; j++) { box[j] = Math.min(box[j], c.box[j]); box[j + 3] = Math.max(box[j + 3], c.box[j + 3]); } }
    return {
      d: (x, y, z) => { let m = 1e9; for (let i = 0; i < n; i++) { const v = G[i](x, y, z); if (v < m) m = v; } return m; }, box,
      t: (x, y, z) => { let m = 1e9, b = 0; for (let i = 0; i < n; i++) { const v = G[i](x, y, z); if (v < m) { m = v; b = i; } } const A = Q[b], B = Q[b + 1]; let s = 0, l = 0; for (let j = 0; j < 3; j++) { const e = B[j] - A[j]; s += ([x, y, z][j] - A[j]) * e; l += e * e; } return (b + clamp(s / l, 0, 1)) / n; },
      ende: Q[n], punkte: Q,
    };
  },
  kasten(c, h, r, o = {}) {
    const [a, b, e] = [h[0] - r, h[1] - r, h[2] - r];
    return lage(c, o, h, (x, y, z) => {
      const qx = Math.abs(x) - a, qy = Math.abs(y) - b, qz = Math.abs(z) - e;
      return Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
    });
  },
  // Ring um die eigene y-Achse; s: Streckung [x, z]
  ring(c, R, r, o = {}) {
    const [sx, sz] = o.s || [1, 1];
    return lage(c, o, [R * sx + r, r * (o.h || 1), R * sz + r], (x, y, z) => { const l = Math.hypot(x / sx, z / sz), m = Math.min(sx, sz); return Math.hypot((l - R) * m, y / (o.h || 1)) - r; });
  },
  // Drehteil: Umriss [Radius, Höhe] von unten nach oben, um die y-Achse gedreht; rund: Kantenradius
  dreh(c, P, rund, o = {}) {
    let R = 0, y0 = 1e9, y1 = -1e9;
    for (const [r, y] of P) { R = Math.max(R, r); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const n = P.length, sx = o.s ? o.s[0] : 1, sz = o.s ? o.s[1] : 1, H = Math.max(Math.abs(y0), Math.abs(y1)) + rund;
    return lage(c, o, [(R + rund) * sx, H, (R + rund) * sz], (x, y, z) => {
      const r = Math.hypot(x / sx, z / sz);
      let d = 1e9, innen = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [ax, ay] = P[j], [bx, by] = P[i];
        if ((ay > y) !== (by > y) && r < ((bx - ax) * (y - ay)) / (by - ay) + ax) innen = !innen;
        if (ax < 1e-6 && bx < 1e-6) continue; // Achse
        const ex = bx - ax, ey = by - ay, t = clamp(((r - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = r - ax - ex * t, dy = y - ay - ey * t, q = dx * dx + dy * dy;
        if (q < d) d = q;
      }
      d = Math.sqrt(d);
      return (innen ? -d : d) - rund;
    });
  },
  // Platte: Umriss [x, y] in der xy-Ebene, dick in z (Flügel, Schild, Ohr, Stoffbahn)
  platte(c, P, dick, rund, o = {}) {
    let X = 0, Y = 0;
    for (const [x, y] of P) { X = Math.max(X, Math.abs(x)); Y = Math.max(Y, Math.abs(y)); }
    const n = P.length, h = Math.max(0.0005, dick / 2 - rund), W = o.woelb || [0, 0]; // woelb: Krümmung in z entlang x und y
    return lage(c, o, [X + rund, Y + rund, dick / 2 + rund + Math.abs(W[0]) * X * X + Math.abs(W[1]) * Y * Y], (x, y, z) => {
      z -= W[0] * x * x + W[1] * y * y;
      let d = 1e9, innen = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const ax = P[j][0], ay = P[j][1], bx = P[i][0], by = P[i][1];
        if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) innen = !innen;
        const ex = bx - ax, ey = by - ay, t = clamp(((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1), 0, 1), dx = x - ax - ex * t, dy = y - ay - ey * t, q = dx * dx + dy * dy;
        if (q < d) d = q;
      }
      d = innen ? -Math.sqrt(d) : Math.sqrt(d);
      const wy = Math.abs(z) - h;
      return Math.min(Math.max(d, wy), 0) + Math.hypot(Math.max(d, 0), Math.max(wy, 0)) - rund;
    });
  },
  // Blatt: Wurzel bei c, Länge L nach oben (y), halbe Breite B, halbe Dicke D. form: Breite von der Wurzel bis zur Spitze
  // (0…1), woelb: [quer, längs] Krümmung nach vorn. Für Ohren, Blätter, Federn
  blatt(c, [L, B, D], o = {}) {
    const f = o.form || [0.55, 0.95, 1, 0.8, 0.42, 0.04], n = f.length - 1, W = o.woelb || [0, 0];
    const br = (t) => { const u = clamp(t, 0, 1) * n, k = Math.min(n - 1, Math.floor(u)), q = u - k, g = (i) => f[clamp(i, 0, n)], a = g(k - 1), b = g(k), e = g(k + 1), h = g(k + 2); return Math.max(0.02, 0.5 * (2 * b + (e - a) * q + (2 * a - 5 * b + 4 * e - h) * q * q + (3 * b - a - 3 * e + h) * q * q * q)); };
    const zz = Math.abs(W[0]) * B * B + Math.abs(W[1]) * L * L + D;
    return lage(c, o, [B * 1.1, L * 1.05, zz], (x, y, z) => {
      const w0 = br(y / L), w = B * w0, th = D * (0.45 + 0.55 * w0), Z = z - W[0] * x * x - W[1] * y * y, k0 = Math.hypot(x / w, Z / th), k1 = Math.hypot(x / (w * w), Z / (th * th)), q = k1 < 1e-9 ? -Math.min(w, th) : (k0 * (k0 - 1)) / k1, dy = y < 0 ? -y : y > L ? y - L : 0;
      return dy > 0 ? Math.hypot(Math.max(q, 0), dy) : q;
    });
  },
  // Stein: Kugel mit ebenen Bruchflächen, die Kanten rund (k)
  stein(c, r, seed, o = {}) {
    let s = seed * 9301 + 49297; const zu = () => ((s = (s * 16807) % 2147483647) & 0xfffff) / 0x100000;
    const E = [], n = o.n || 14, k = o.k || 0.12, [a, b, e] = r, m = Math.min(a, b, e);
    for (let i = 0; i < n; i++) { const y = 1 - (2 * (i + 0.5)) / n, w = i * 2.39996 + zu() * 0.7, q = Math.sqrt(1 - y * y); E.push([Math.cos(w) * q, y, Math.sin(w) * q, 0.8 + zu() * 0.2]); }
    return lage(c, o, r.map((v) => v * 1.05), (x, y, z) => {
      x /= a; y /= b; z /= e;
      let d = -1e9;
      for (const p of E) { const v = p[0] * x + p[1] * y + p[2] * z - p[3], h = Math.max(k - Math.abs(d - v), 0) / k; d = Math.max(d, v) + h * h * k * 0.25; }
      return d * m;
    });
  },
  // Kristall: kantiger Zapfen (Eis, Edelstein). Fuß bei c, m = [Länge, Halbmesser]. dir: Wuchsrichtung, kanten: Zahl der Flächen,
  // spitz: Anteil der Spitze an der Länge, fuss: Halbmesser am Fuß (Anteil), k: Kantenrundung (Anteil), seed: ungleiche Flächen
  kristall(c, [L, R], o = {}) {
    const n = o.kanten || 5, q = o.fuss === undefined ? 0.8 : o.fuss, ys = L * (1 - (o.spitz || 0.64)), b1 = 1 / Math.hypot(1, (R * (1 - q)) / ys), b2 = 1 / Math.hypot(1, R / (L - ys)), k = (o.k === undefined ? 0.05 : o.k) * R;
    const D = o.dir || [0, 1, 0], l = Math.hypot(...D), e = D.map((v) => v / l), h = L / 2, E = []; let s = (o.seed || 1) * 9301 + 49297; const zu = () => ((s = (s * 16807) % 2147483647) & 0xfffff) / 0x100000;
    for (let i = 0; i < n; i++) { const w = ((i + (zu() - 0.5) * 0.45) / n) * Math.PI * 2; E.push([Math.cos(w), Math.sin(w), R * (0.78 + zu() * 0.22), R * (0.85 + zu() * 0.3)]); }
    return Object.assign(lage(c.map((v, i) => v + e[i] * h), { dir: e, roll: o.roll }, [R * 1.25, h, R * 1.25], (x, y, z) => {
      y += h; let d = -y;
      for (const [a, b, r, r2] of E) { const u = x * a + z * b; for (const v of [(u - r * (q + ((1 - q) * y) / ys)) * b1, (u - (r2 * (L - y)) / (L - ys)) * b2]) { const g = Math.max(k - Math.abs(d - v), 0) / (k || 1); d = Math.max(d, v) + g * g * k * 0.25; } }
      return d;
    }), { t: (x, y, z) => clamp(((x - c[0]) * e[0] + (y - c[1]) * e[1] + (z - c[2]) * e[2]) / L, 0, 1) });
  },
};
// dick: wie dünn ein Körper ist. Danach richtet sich das Gitter (Stueck.gitter), damit Platten, Ringe und Federn nicht zerfransen
for (const [n, f] of Object.entries({ ei: (c, r) => 2 * Math.min(...r), kap: (a, b, r, r2 = r) => 2 * Math.max(r, r2), kette: (P, R) => 2 * Math.max(...R), kasten: (c, h) => 2 * Math.min(...h), ring: (c, R, r) => 2 * r, platte: (c, P, d) => d, blatt: (c, m) => 1.7 * m[2], kristall: (c, m) => 0.95 * m[1] })) { const g = K[n]; K[n] = (...a) => Object.assign(g(...a), { dick: f(...a) }); }
const smin = (a, b, k) => { if (k <= 0) return Math.min(a, b); const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// ---------- Versetzter Raum ----------
// { v: Ursprung, s: Maßstab }: So passt ein fertig gebauter Kopf auf einen anderen Körper (Figur.in). Innen gelten die
// Maße, in denen er entworfen ist.
const hinaus = (R, p) => (R ? p.map((x, i) => x * R.s + R.v[i]) : p), hinein = (R, p) => (R ? p.map((x, i) => (x - R.v[i]) / R.s) : p);
function versetzt(k, R) {
  if (!R) return k;
  const [a, b, c] = R.v, s = R.s, f = (g, m) => g && ((x, y, z) => g((x - a) / s, (y - b) / s, (z - c) / s) * m);
  return { d: f(k.d, s), t: f(k.t, 1), dick: k.dick && k.dick * s, box: k.box && [...hinaus(R, k.box.slice(0, 3)), ...hinaus(R, k.box.slice(3, 6))] };
}
const gelenkIn = (g, R) => (g && R ? [...hinaus(R, g.slice(0, 3)), ...g.slice(3)] : g);

// ---------- Stück ----------
// art: Name in SURF_ARTEN (surface.js), k: wie weich die Körper ineinanderfließen (Meter), mischung: Breite der
// Farbübergänge, wichtig: Anteil an der Gesamtzahl (Gewicht), fein: Gitterweite, nah / fern: nur in dieser Stufe
export class Stueck {
  constructor(o = {}) {
    const q = this.o = Object.assign({ art: 'haut', k: 0.08, mischung: 0.05, gelenkWeich: 0.09, wichtig: 1, ao: 1 }, o), R = this.R = o.raum || null; this.T = []; this.minus = []; this.schnitt = [];
    if (!R) return;
    const { malen, gewicht, rauh } = q; q.k *= R.s; q.mischung *= R.s; q.gelenk = gelenkIn(q.gelenk, R); q.knochen = this.knochenIn(q.knochen);
    if (malen) { q.malen = (p, n, c) => malen(hinein(R, p), n, c); if (malen.kanten) q.malen.kanten = malen.kanten.map((k) => ({ wert: (p) => k.wert(hinein(R, p)) * R.s, nurSchnitt: k.nurSchnitt, art: k.art, set seite(v) { k.seite = v; } })); }
    if (gewicht) q.gewicht = (p) => gewicht(hinein(R, p));
    if (rauh) q.rauh = (x, y, z) => rauh(...hinein(R, [x, y, z])) * R.s;
  }
  knochenIn(kn) { const R = this.R; return R && typeof kn === 'function' ? (x, y, z) => kn(...hinein(R, [x, y, z])) : kn; }
  // Körper dazu: farbe, gelenk (siehe gelenk()), k (eigener Übergang), farbe2 (Verlauf auf einer Kette)
  dazu(koerper, o = {}) {
    const R = this.R; koerper = versetzt(koerper, R);
    this.T.push({ d: koerper.d, t: koerper.t, box: koerper.box, dick: koerper.dick || 1, farbe: lin(o.farbe !== undefined ? o.farbe : this.o.farbe), farbe2: o.farbe2 !== undefined ? lin(o.farbe2) : null, g: o.gelenk ? gelenkIn(o.gelenk, R) : this.o.gelenk || null, k: o.k !== undefined ? o.k * (R ? R.s : 1) : this.o.k, vor: o.vor || 0, kn: o.knochen ? this.knochenIn(o.knochen) : this.o.knochen || null });
    return this;
  }
  // links und rechts gleich (gespiegelt an x = 0); gelenk darf eine Funktion der Seite (-1 / 1) sein, der Stern in einem
  // Knochennamen („upperarm*“) wird zu l oder r
  paar(koerper, o = {}) {
    for (const s of [1, -1]) {
      const kk = s > 0 ? koerper : { d: (x, y, z) => koerper.d(-x, y, z), t: koerper.t && ((x, y, z) => koerper.t(-x, y, z)), dick: koerper.dick, box: spiegelBox(koerper.box) };
      const kn = o.knochen || this.o.knochen;
      this.dazu(kk, Object.assign({}, o, { gelenk: typeof o.gelenk === 'function' ? o.gelenk(s) : o.gelenk, knochen: typeof kn === 'string' ? kn.replace('*', s > 0 ? 'l' : 'r') : o.knochen }));
    }
    return this;
  }
  // farbe: so ist die Schnittfläche bemalt; hart: wie weit über den Rand hinaus (0: weicher Übergang)
  weg(koerper, k = 0.04, farbe, hart) { this.minus.push({ d: versetzt(koerper, this.R).d, k: k * (this.R ? this.R.s : 1), farbe: farbe !== undefined ? lin(farbe) : null, hart: (hart === undefined ? k * 0.3 + 0.004 : hart) * (this.R ? this.R.s : 1) }); return this; }
  wegPaar(koerper, k, farbe, hart) { return this.weg(koerper, k, farbe, hart).weg({ d: (x, y, z) => koerper.d(-x, y, z) }, k, farbe, hart); }
  nur(koerper, k = 0.03) { this.schnitt.push({ d: versetzt(koerper, this.R).d, k: k * (this.R ? this.R.s : 1) }); return this; } // Schnittmenge
  wert(x, y, z) {
    let d = 1e9;
    for (const t of this.T) d = d > 1e8 ? t.d(x, y, z) : smin(d, t.d(x, y, z), t.k);
    for (const m of this.minus) d = -smin(-d, m.d(x, y, z), m.k);
    for (const m of this.schnitt) d = -smin(-d, -m.d(x, y, z), m.k);
    if (this.o.rauh) d += this.o.rauh(x, y, z);
    return d;
  }
  // Gitterweite: höchstens h, bei dünnen Körpern feiner
  gitter(h) { return this.o.fein || Math.max(h * 0.42, Math.min(h, ...this.T.map((t) => t.dick * 0.62))); }
  kastenGrenze() {
    const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
    for (const t of this.T) for (let i = 0; i < 3; i++) { b[i] = Math.min(b[i], t.box[i]); b[i + 3] = Math.max(b[i + 3], t.box[i + 3]); }
    return b;
  }
}

// Punkt auf der Oberfläche eines Stücks: von außen (p) in Richtung r gehen, bis man sie trifft. Liefert { p, n }
export function treffer(S, p, r, tief = 0) {
  const R = S.R; p = hinaus(R, p); if (R) tief *= R.s;
  const l = Math.hypot(...r), d = r.map((v) => v / l); let t = 0;
  for (let i = 0; i < 90; i++) { const v = S.wert(p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t); if (v < 0.0005) break; t += v * 0.8; }
  const q = [0, 1, 2].map((i) => p[i] + d[i] * t), g = grad(S, q[0], q[1], q[2], 0.01);
  return { p: hinein(R, q.map((v, i) => v - g[i] * tief)), n: [g[0], g[1], g[2]] };
}

// ---------- Netz ----------
// Surface Nets: eine Ecke je Gitterzelle mit Vorzeichenwechsel, ein Viereck je geschnittener Gitterkante
export function netz(S, h) {
  const b = S.kastenGrenze(), pad = h * 2.5, o = [b[0] - pad, b[1] - pad, b[2] - pad], n = [0, 1, 2].map((i) => Math.ceil((b[i + 3] - b[i] + pad * 2) / h) + 1);
  const [nx, ny, nz] = n, V = new Float32Array(nx * ny * nz).fill(1e3), id = (i, j, k) => i + nx * (j + ny * k);
  // grob vorab: weit weg von der Oberfläche muss nicht fein gerechnet werden
  const B = 4, weit = h * B * 1.35;
  for (let k = 0; k < nz; k += B) for (let j = 0; j < ny; j += B) for (let i = 0; i < nx; i += B) {
    const c = S.wert(o[0] + (i + B / 2 - 0.5) * h, o[1] + (j + B / 2 - 0.5) * h, o[2] + (k + B / 2 - 0.5) * h);
    const leer = Math.abs(c) > weit;
    for (let kk = k; kk < Math.min(nz, k + B); kk++) for (let jj = j; jj < Math.min(ny, j + B); jj++) for (let ii = i; ii < Math.min(nx, i + B); ii++) V[id(ii, jj, kk)] = leer ? c : S.wert(o[0] + ii * h, o[1] + jj * h, o[2] + kk * h);
  }
  const P = [], zelle = new Int32Array(nx * ny * nz).fill(-1), E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const v = [V[id(i, j, k)], V[id(i + 1, j, k)], V[id(i, j + 1, k)], V[id(i + 1, j + 1, k)], V[id(i, j, k + 1)], V[id(i + 1, j, k + 1)], V[id(i, j + 1, k + 1)], V[id(i + 1, j + 1, k + 1)]];
    let m = 0; for (let q = 0; q < 8; q++) if (v[q] < 0) m |= 1 << q;
    if (m === 0 || m === 255) continue;
    let x = 0, y = 0, z = 0, c = 0;
    for (const [a, e] of E) { if ((v[a] < 0) === (v[e] < 0)) continue; const t = v[a] / (v[a] - v[e]); x += (a & 1) + ((e & 1) - (a & 1)) * t; y += ((a >> 1) & 1) + (((e >> 1) & 1) - ((a >> 1) & 1)) * t; z += (a >> 2) + ((e >> 2) - (a >> 2)) * t; c++; }
    zelle[id(i, j, k)] = P.length / 3;
    P.push(o[0] + (i + x / c) * h, o[1] + (j + y / c) * h, o[2] + (k + z / c) * h);
  }
  const I = [];
  const quad = (a, b2, c, d, um) => { if (a < 0 || b2 < 0 || c < 0 || d < 0) return; const q = (u, v) => (P[u * 3] - P[v * 3]) ** 2 + (P[u * 3 + 1] - P[v * 3 + 1]) ** 2 + (P[u * 3 + 2] - P[v * 3 + 2]) ** 2; const T = q(a, c) < q(b2, d) ? [a, b2, c, a, c, d] : [a, b2, d, b2, c, d]; if (um) T.reverse(); for (const t of T) I.push(t); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = V[id(i, j, k)] < 0;
    if (s !== V[id(i + 1, j, k)] < 0) quad(zelle[id(i, j - 1, k - 1)], zelle[id(i, j, k - 1)], zelle[id(i, j, k)], zelle[id(i, j - 1, k)], !s);
    if (s !== V[id(i, j + 1, k)] < 0) quad(zelle[id(i - 1, j, k - 1)], zelle[id(i - 1, j, k)], zelle[id(i, j, k)], zelle[id(i, j, k - 1)], !s);
    if (s !== V[id(i, j, k + 1)] < 0) quad(zelle[id(i - 1, j - 1, k)], zelle[id(i, j - 1, k)], zelle[id(i, j, k)], zelle[id(i - 1, j, k)], !s);
  }
  return { P: Float32Array.from(P), I: Uint32Array.from(I) };
}
const grad = (S, x, y, z, e) => { const a = S.wert(x + e, y, z) - S.wert(x - e, y, z), b = S.wert(x, y + e, z) - S.wert(x, y - e, z), c = S.wert(x, y, z + e) - S.wert(x, y, z - e), l = Math.hypot(a, b, c) || 1; return [a / l, b / l, c / l, l / (2 * e)]; };

// Scharfe Farbkanten: Wo eine Bemalung hart endet (kante und linie in mensch.mjs, ausgeschnittene Farbe), wird das Netz genau
// entlang der Linie wert(p) = 0 aufgetrennt. Beide Seiten bekommen eigene Ecken an derselben Stelle, so bleibt die Kante
// scharf, egal wie grob das Netz am Ende wird. Liefert { P, I, M: je Ecke ein Bit je Kante, 1 = innen (wert < 0) }
function auftrennen({ P, I }, kanten) {
  const Q = Array.from(P), fest = new Set(), wo = (i) => [Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]]; let T = [];
  for (let i = 0; i < I.length; i += 3) T.push([I[i], I[i + 1], I[i + 2], 0]);
  kanten.forEach((kn, nr) => {
    const v = []; for (let i = 0; i < Q.length / 3; i++) { const w = kn.wert(wo(i)); v.push(Math.abs(w) < 1e-6 ? 0 : w); }
    // Ecken dicht an der Linie auf die Linie schieben, damit keine Splitter entstehen
    const linie = new Set();
    for (const t of T) for (let e = 0; e < 3; e++) {
      const a = t[e], b = t[(e + 1) % 3]; if (!(v[a] * v[b] < 0)) continue;
      const u = v[a] / (v[a] - v[b]), i = u < 0.24 && !fest.has(a) ? a : u > 0.76 && !fest.has(b) ? b : -1; if (i < 0) continue;
      for (let c = 0; c < 3; c++) Q[i * 3 + c] = Q[a * 3 + c] + (Q[b * 3 + c] - Q[a * 3 + c]) * u;
      v[i] = 0; linie.add(i);
    }
    const neu = new Map(), schnitt = (a, b) => {
      if (a > b) [a, b] = [b, a]; const s = a * 4194304 + b; let i = neu.get(s);
      if (i === undefined) { const u = v[a] / (v[a] - v[b]); i = Q.length / 3; for (let c = 0; c < 3; c++) Q.push(Q[a * 3 + c] + (Q[b * 3 + c] - Q[a * 3 + c]) * u); v.push(0); linie.add(i); neu.set(s, i); }
      return i;
    }, bit = 1 << nr, N = [], dazu = (a, b, c, m, w) => N.push([a, b, c, w < 0 ? m | bit : m]);
    for (const [a, b, c, m] of T) {
      const s = [a, b, c].map((i) => Math.sign(v[i])), plus = s.includes(1), minus = s.includes(-1), E = [a, b, c];
      if (!(plus && minus)) { dazu(a, b, c, m, plus ? 1 : minus ? -1 : kn.wert([0, 1, 2].map((k) => (Q[a * 3 + k] + Q[b * 3 + k] + Q[c * 3 + k]) / 3))); continue; }
      const z = s.indexOf(0), l = z >= 0 ? z : s.findIndex((q, i) => q !== s[(i + 1) % 3] && q !== s[(i + 2) % 3]), x = E[l], y = E[(l + 1) % 3], w = E[(l + 2) % 3];
      if (z >= 0) { const q = schnitt(y, w); dazu(x, y, q, m, v[y]); dazu(x, q, w, m, v[w]); continue; }
      const q = schnitt(x, y), r = schnitt(x, w); dazu(x, q, r, m, v[x]); dazu(q, y, w, m, v[y]); dazu(q, w, r, m, v[y]);
    }
    T = N; for (const i of linie) fest.add(i);
  });
  let maske = 0; kanten.forEach((k, i) => { if (!k.nurSchnitt) maske |= 1 << i; });
  const ecke = new Map(), P2 = [], M = [], I2 = [];
  for (const [a, b, c, m] of T) for (const i of [a, b, c]) { const s = i + ':' + (m & maske); let j = ecke.get(s); if (j === undefined) { j = M.length; ecke.set(s, j); M.push(m & maske); P2.push(Q[i * 3], Q[i * 3 + 1], Q[i * 3 + 2]); } I2.push(j); }
  return { P: Float32Array.from(P2), I: Uint32Array.from(I2), M };
}

// Stück → Ecken mit Lage, Normale, Farbe, Gelenk, Gewicht. figur: alle Stücke (für die Verdeckung)
export function vernetzen(S, h, figur) {
  let roh = netz(S, h); const kanten = ((S.o.malen && S.o.malen.kanten) || []).concat(S.minus.filter((m) => m.farbe && m.hart).map((m) => (m.kante = { wert: (p) => Math.abs(m.d(...p)) - m.hart, seite: 0 }))), arten = [S.o.art];
  if (kanten.length) {
    const Q = roh.P; for (let i = 0; i < Q.length; i += 3) for (let q = 0; q < 2; q++) { const g = grad(S, Q[i], Q[i + 1], Q[i + 2], h * 0.3), d = clamp(S.wert(Q[i], Q[i + 1], Q[i + 2]) / Math.max(0.3, g[3]), -h * 0.7, h * 0.7); for (let k = 0; k < 3; k++) Q[i + k] -= g[k] * d; }
    roh = auftrennen(roh, kanten);
  }
  const { P, I } = roh, n = P.length / 3, R = new Uint8Array(n), N = new Float32Array(n * 3), C = new Float32Array(n * 3), G = new Int32Array(n), W = new Float32Array(n), eps = S.o.weich || h * 0.8;
  const gelenke = [null], nr = (g) => { if (!g) return 0; const s = g.join(); let i = gelenke.findIndex((q) => q && q.join() === s); if (i < 0) { i = gelenke.length; gelenke.push(g); } return i; };
  for (const t of S.T) t.gi = nr(t.g);
  const mk = S.o.mischung, gk = S.o.gelenkWeich, wj = [], haut = !!(figur && figur.haut), anteil = [], kl = [];
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2];
    for (let q = 0; q < 3; q++) { const g = grad(S, x, y, z, h * 0.3), d = clamp(S.wert(x, y, z) / Math.max(0.3, g[3]), -h * 0.7, h * 0.7); x -= g[0] * d; y -= g[1] * d; z -= g[2] * d; }
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    kanten.forEach((k, b) => { const innen = (roh.M[i] >> b) & 1; k.seite = innen ? -1 : 1; if (innen && k.art) { if (!arten.includes(k.art)) arten.push(k.art); R[i] = arten.indexOf(k.art); } });
    const g = grad(S, x, y, z, eps); N[i * 3] = g[0]; N[i * 3 + 1] = g[1]; N[i * 3 + 2] = g[2];
    let sum = 0, r = 0, gg = 0, b = 0, ws = 0; wj.length = 0;
    for (const t of S.T) {
      const d = Math.max(0, t.d(x, y, z)) , w = Math.exp(-d / mk) * Math.exp(t.vor);
      let c = t.farbe;
      if (t.farbe2) { const u = t.t(x, y, z); c = [0, 1, 2].map((q) => mix(t.farbe[q], t.farbe2[q], u)); }
      sum += w; r += c[0] * w; gg += c[1] * w; b += c[2] * w;
      const v = Math.exp(-d / gk); ws += v; wj[t.gi] = (wj[t.gi] || 0) + v;
      if (haut) { const k = typeof t.kn === 'function' ? t.kn(x, y, z) : typeof t.kn === 'object' ? t.kn : { [t.kn]: 1 }, a = anteil[i] || (anteil[i] = {}); for (const q in k) a[q] = (a[q] || 0) + k[q] * v; }
    }
    let c = [r / sum, gg / sum, b / sum];
    for (const m of S.minus) if (m.farbe) { const q = m.hart ? (m.kante.seite < 0 ? 1 : 0) : 1 - stufe(0.0, m.k * 0.8 + 0.01, Math.abs(m.d(x, y, z))); c = c.map((v, k) => mix(v, m.farbe[k], q)); }
    let best = 0, bw = 0; for (let j = 1; j < wj.length; j++) if ((wj[j] || 0) > bw) { bw = wj[j]; best = j; }
    G[i] = best; W[i] = best ? (S.o.gewicht ? clamp(S.o.gewicht([x, y, z]), 0, 1) : clamp((bw / ws - 0.04) / 0.9, 0, 1)) : 0;
    if (S.o.malen) c = S.o.malen([x, y, z], g, c) || c;
    // Verdeckung: Wie viel Platz ist vor der Oberfläche? (alle Stücke und der Boden)
    let occ = 0;
    if (figur && S.o.ao > 0) {
      const M = figur.mass || 1;
      [0.05, 0.12, 0.24, 0.42].forEach((q, k) => { const s = q * M, X = x + g[0] * s, Y = y + g[1] * s, Z = z + g[2] * s; let d = figur.schwebt ? 1e9 : Y * 0.9 + 0.02; for (const t of figur.stuecke) if (!t.o.ohneSchatten) { const e = t.wert(X, Y, Z); if (e < d) d = e; } occ += clamp((s - d) / s, 0, 1.2) * [0.42, 0.3, 0.2, 0.14][k]; });
    }
    let kr = 0;
    if (S.o.grat !== 0) {
      const e = 0.035 * ((figur && figur.mass) || 1), u = Math.abs(g[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], t = [g[1] * u[2] - g[2] * u[1], g[2] * u[0] - g[0] * u[2], g[0] * u[1] - g[1] * u[0]], l = Math.hypot(...t), a = t.map((v) => (v / l) * e), b = [g[1] * a[2] - g[2] * a[1], g[2] * a[0] - g[0] * a[2], g[0] * a[1] - g[1] * a[0]];
      kr = clamp((S.wert(x + a[0], y + a[1], z + a[2]) + S.wert(x - a[0], y - a[1], z - a[2]) + S.wert(x + b[0], y + b[1], z + b[2]) + S.wert(x - b[0], y - b[1], z - b[2])) / (4 * e), -0.5, 0.5);
      const f = kr > 0 ? 1 + stufe(0.12, 0.42, kr) * 0.22 * (S.o.grat || 1) : 1 + kr * 0.5; c = c.map((v) => v * f + (kr > 0 ? 0.012 * stufe(0.12, 0.42, kr) : 0));
    }
    const ao = 1 - clamp(occ, 0, 1) * 0.62 * S.o.ao;
    // Schatten werden nicht grau, sondern satter und etwas kühler
    const m = Math.max(c[0], c[1], c[2], 1e-4), sat = (1 - ao) * 0.35;
    for (let q = 0; q < 3; q++) C[i * 3 + q] = clamp(c[q] * ao * (1 - sat + sat * (c[q] / m)), 0, 1);
  }
  for (const k of kanten) k.seite = 0;
  const M = { P, N, C, G, W, I, R, arten, gelenke, art: S.o.art, S };
  if (haut) { // eine Spalte je Knochen: So kann das Vereinfachen die Gewichte wie eine Farbe behandeln
    for (const a of anteil) for (const q in a) if (a[q] > 1e-4 && !kl.includes(q)) kl.push(q);
    M.knochen = kl; M.K = new Float32Array(n * kl.length);
    anteil.forEach((a, i) => { let s = 0; for (const q in a) s += a[q]; for (const q in a) if (a[q] > 1e-4) M.K[i * kl.length + kl.indexOf(q)] = a[q] / s; });
  }
  return M;
}

// Auf ein Fehlermaß (Meter) vereinfachen: Lage, Normale, Farbe und Gelenkgewicht zählen mit. So bekommt ein großer runder
// Hut mehr Ecken als ein kleiner Finger, und kein Umriss wirkt eckiger als der andere
const GEW = { normale: 0.022, farbe: 0.05, gewicht: 0.03 };
export function vereinfachen(M, fehler, mindest = 10) {
  const n = M.P.length / 3, nk = M.K && M.knochen.length > 1 ? M.knochen.length : 0, nA = 7 + nk, A = new Float32Array(n * nA), g = M.S ? M.S.o.wichtig : 1; let E = 0;
  if (M.I.length <= mindest * 3) return M;
  for (let k = 0; k < 3; k++) { let a = 1e9, b = -1e9; for (let i = 0; i < n; i++) { const v = M.P[i * 3 + k]; if (v < a) a = v; if (v > b) b = v; } E = Math.max(E, b - a); }
  for (let i = 0; i < n; i++) { A.set(M.N.subarray(i * 3, i * 3 + 3), i * nA); A.set(M.C.subarray(i * 3, i * 3 + 3), i * nA + 3); A[i * nA + 6] = M.W[i]; for (let k = 0; k < nk; k++) A[i * nA + 7 + k] = M.K[i * nk + k]; }
  const fg = GEW.farbe * ((M.S && M.S.o.farbgenau) || 1), w = [GEW.normale, GEW.normale, GEW.normale, fg, fg, fg, GEW.gewicht, ...Array(nk).fill(GEW.gewicht)].map((v) => v / E);
  const [I] = MeshoptSimplifier.simplifyWithAttributes(M.I, M.P, 3, A, nA, w, null, mindest * 3, fehler / g, ['ErrorAbsolute']);
  // nur benutzte Ecken behalten
  const neu = new Int32Array(n).fill(-1), alt = []; const J = Uint32Array.from(I, (v) => { if (neu[v] < 0) { neu[v] = alt.length; alt.push(v); } return neu[v]; });
  const nimm = (F, s) => { const o = new F.constructor(alt.length * s); alt.forEach((v, i) => { for (let c = 0; c < s; c++) o[i * s + c] = F[v * s + c]; }); return o; };
  return Object.assign({}, M, { P: nimm(M.P, 3), N: nimm(M.N, 3), C: nimm(M.C, 3), G: nimm(M.G, 1), W: nimm(M.W, 1), R: M.R ? nimm(M.R, 1) : null, U: M.U ? nimm(M.U, 3) : null, K: M.K ? nimm(M.K, M.knochen.length) : null, I: J });
}
// Mehrere Stücke zusammen auf eine Zahl Dreiecke bringen: gesucht wird der gemeinsame Fehler
export function aufMenge(teile, ziel, mindest) {
  let lo = 2e-4, hi = 0.12, best = null;
  const mitte = teile.map((m) => vereinfachen(m, lo, mindest)), zahl = (L) => L.reduce((s, m) => s + m.I.length / 3, 0);
  if (zahl(mitte) <= ziel) return mitte;
  for (let i = 0; i < 13; i++) { const f = Math.sqrt(lo * hi), L = mitte.map((m) => vereinfachen(m, f, mindest)); if (zahl(L) > ziel) lo = f; else { hi = f; best = L; best.fehler = f; } }
  return best || mitte.map((m) => vereinfachen(m, hi, mindest));
}

// ---------- Augen ----------
// Ein Auge ist nur ein Ei; Augapfel, Iris, Glanzpunkt und Lid zeichnet der Shader (scharf auf jede Entfernung, und
// die Figur kann blinzeln). u, v: Lage auf dem Auge (0…1), t: Sorte. Die Eckenfarbe ist die des Lids.
export class Auge {
  constructor(c, r, o) { this.c = c; this.r = r; this.o = Object.assign({ sorte: 0, lid: 0x444444, blick: [0, 0, 1], tief: 0.6, kipp: 0 }, o); }
  netz(ringe, ecken) {
    const { c, r, o } = this, f = o.blick, l = Math.hypot(...f), z = f.map((v) => v / l), up = [0, 1, 0];
    let x = [up[1] * z[2] - up[2] * z[1], up[2] * z[0] - up[0] * z[2], up[0] * z[1] - up[1] * z[0]]; const m = Math.hypot(...x); x = x.map((v) => v / m);
    let y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
    if (o.kipp) { const a = Math.cos(o.kipp), b = Math.sin(o.kipp), X = x.map((v, i) => v * a + y[i] * b); y = y.map((v, i) => v * a - x[i] * b); x = X; }
    const P = [], N = [], U = [], I = [], C = lin(o.lid), F = [], q0 = o.sorte, code = q0.sorte * 64 + (c[0] < 0 ? 32 : 0) + q0.zorn * 8 + q0.offen;
    const dazu = (a, w) => { // w: 0 Mitte … 1 Rand (90°)
      const q = w * Math.PI * 0.5 * 1.08, s = Math.sin(q), k = Math.cos(q), px = Math.cos(a) * s, py = Math.sin(a) * s;
      const p = [0, 1, 2].map((i) => c[i] + x[i] * px * r[0] + y[i] * py * r[1] + z[i] * k * r[2]), n = [0, 1, 2].map((i) => (x[i] * px) / r[0] + (y[i] * py) / r[1] + (z[i] * k) / r[2]), ln = Math.hypot(...n);
      P.push(...p); N.push(...n.map((v) => v / ln)); U.push(px * 0.5 + 0.5, py * 0.5 + 0.5, code / 255); F.push(...C);
    };
    dazu(0, 0);
    for (let j = 1; j <= ringe; j++) for (let i = 0; i < ecken; i++) dazu((i / ecken) * TAU + (j & 1) * (Math.PI / ecken), j / ringe);
    for (let i = 0; i < ecken; i++) I.push(0, 1 + i, 1 + ((i + 1) % ecken));
    for (let j = 1; j < ringe; j++) for (let i = 0; i < ecken; i++) { const a = 1 + (j - 1) * ecken, b = a + ecken, i2 = (i + 1) % ecken; if (j & 1) I.push(a + i, b + i, a + i2, a + i2, b + i, b + i2); else I.push(a + i, b + i, b + i2, a + i, b + i2, a + i2); }
    const n = P.length / 3, kn = typeof o.knochen === 'object' ? Object.entries(o.knochen).filter((e) => e[1] > 0.02) : [[o.knochen || 'head', 1]]; // ein Knochen oder { Knochen: Gewicht }
    return { P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(F), U: Float32Array.from(U), G: new Int32Array(n).fill(o.gelenk ? 1 : 0), W: new Float32Array(n).fill(o.gelenk ? 1 : 0), I: Uint32Array.from(I), gelenke: [null, o.gelenk], art: 'auge', knochen: kn.map((e) => e[0]), K: Float32Array.from({ length: n * kn.length }, (_, i) => kn[i % kn.length][1]), teil: o.teil };
  }
}

// ---------- Figur ----------
export class Figur {
  constructor(id, o = {}) { this.id = id; this.stuecke = []; this.augen = []; this.fest = []; Object.assign(this, o); }
  stueck(o) { const s = new Stueck(this.raum ? Object.assign({ raum: this.raum }, o) : o); this.stuecke.push(s); return s; }
  auge(c, r, o) { const R = this.raum; this.augen.push(new Auge(hinaus(R, c), R ? r.map((v) => v * R.s) : r, R && o.gelenk ? Object.assign({}, o, { gelenk: gelenkIn(o.gelenk, R) }) : o)); return this; }
  // Was fn baut, liegt im Raum { v, s } (siehe oben)
  in(v, s, fn) { const alt = this.raum; this.raum = { v: hinaus(alt, v), s: s * (alt ? alt.s : 1) }; const e = fn(); this.raum = alt; return e; }
  // Schlauch aus festen Ringen, für alles, was zum Kneten zu dünn ist (Bogensehne). P: [x, y, z, Halbmesser], o.knochen: je Ring einer
  schlauch(P, seiten, o) {
    if (this.raum) P = P.map((p) => [...hinaus(this.raum, p.slice(0, 3)), p[3] * this.raum.s]);
    const n = P.length, Q = [], N = [], I = [], kn = [...new Set(o.knochen)], W = new Float32Array(n * seiten * kn.length), C = lin(o.farbe);
    for (let j = 0; j < n; j++) {
      const a = P[Math.max(0, j - 1)], b = P[Math.min(n - 1, j + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t), h = Math.abs(t[1]) > l * 0.9 ? [1, 0, 0] : [0, 1, 0];
      let u = [t[1] * h[2] - t[2] * h[1], t[2] * h[0] - t[0] * h[2], t[0] * h[1] - t[1] * h[0]]; const m = Math.hypot(...u); u = u.map((v) => v / m);
      const v = [t[1] * u[2] - t[2] * u[1], t[2] * u[0] - t[0] * u[2], t[0] * u[1] - t[1] * u[0]].map((q) => q / l);
      for (let i = 0; i < seiten; i++) { const w = (i / seiten) * TAU, r = [0, 1, 2].map((q) => u[q] * Math.cos(w) + v[q] * Math.sin(w)); Q.push(...r.map((q, c) => P[j][c] + q * P[j][3])); N.push(...r); W[(j * seiten + i) * kn.length + kn.indexOf(o.knochen[j])] = 1; }
      if (j) for (let i = 0; i < seiten; i++) { const c = (j - 1) * seiten + i, d = (j - 1) * seiten + ((i + 1) % seiten); I.push(c, d, d + seiten, c, d + seiten, c + seiten); }
    }
    this.fest.push({ P: Float32Array.from(Q), N: Float32Array.from(N), C: Float32Array.from({ length: Q.length }, (_, i) => C[i % 3]), G: new Int32Array(n * seiten), W: new Float32Array(n * seiten), I: Uint32Array.from(I), gelenke: [null], art: o.art, knochen: kn, K: W, teil: o.teil });
  }
  // Blätter, Federn, Fetzen als fertiges Netz: zum Kneten zu dünn, ihr Umriss soll scharf bleiben. L: [{ p Wurzel, d Richtung,
  // n Oberseite, l Länge, b halbe Breite, farbe, spitze: Farbe am Ende, bieg }…]. o.umriss: [Ort 0…1, Breite 0…1]… von der Wurzel zur
  // Spitze · o.knick: Seiten hochgeklappt (Bogenmaß) · o.bieg: hängt zur Spitze durch (Anteil der Länge) · o.rippe: Helligkeit der Mitte.
  // Jedes Blatt folgt als Ganzes den Knochen an seiner Wurzel (o.starr: false – jeder Punkt für sich)
  laub(L, o) {
    const U = o.umriss || [[0, 0.1], [0.2, 0.75], [0.33, 0.5], [0.55, 1], [0.7, 0.5], [1, 0]], P = [], N = [], C = [], I = [], KN = [], R = this.raum, ck = Math.cos(o.knick === undefined ? 0.35 : o.knick), sk = Math.sin(o.knick === undefined ? 0.35 : o.knick);
    const norm = (v) => { const m = Math.hypot(...v) || 1; return v.map((q) => q / m); }, kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], wo = (p) => { const k = typeof o.knochen === 'function' ? o.knochen(...p) : o.knochen; return typeof k === 'string' ? { [k.replace('*', p[0] > 0 ? 'l' : 'r')]: 1 } : k; };
    for (const q of L) {
      const d = norm(q.d); let s = kreuz(d, q.n || [0, 1, 0]); if (Math.hypot(...s) < 0.05) s = kreuz(d, [0, 0, 1]); s = norm(s);
      const n = kreuz(s, d), w0 = wo(q.p), a = lin(q.farbe), e = lin(q.spitze === undefined ? q.farbe : q.spitze), D = o.dick || 0.007, bieg = q.bieg === undefined ? (o.bieg === undefined ? 0.2 : o.bieg) : q.bieg;
      for (const v of [1, -1]) {
        const z = P.length / 3;
        U.forEach(([t, w]) => {
          const m = q.p.map((x, i) => x + d[i] * q.l * t - n[i] * (bieg * t * t * q.l - v * D)), h = norm(n.map((x, i) => x + d[i] * 2 * bieg * t));
          for (const u of [0, 1, -1]) {
            const p = m.map((x, i) => x + (s[i] * u * ck + n[i] * Math.abs(u) * sk) * w * q.b), c = a.map((x, i) => (x + (e[i] - x) * t) * (u ? 1 : o.rippe || 0.72));
            P.push(...hinaus(R, p)); N.push(...norm(h.map((x, i) => v * x * (u ? 0.75 : 1) + s[i] * u * 0.66))); C.push(...c); KN.push(o.starr === false ? wo(p) : w0);
          }
        });
        for (let i = 1; i < U.length; i++) { const x = z + (i - 1) * 3, y = z + i * 3, T = [[x, x + 1, y + 1], [x, y + 2, x + 2]]; if (U[i][1] > 0) T.push([x, y + 1, y], [x, y, y + 2]); for (const [f, g, k] of T) I.push(f, ...(v > 0 ? [g, k] : [k, g])); }
      }
    }
    const kn = [...new Set(KN.flatMap((k) => Object.keys(k).filter((b) => k[b] > 0.02)))], nr = P.length / 3, W = new Float32Array(nr * kn.length); KN.forEach((k, i) => { for (const b in k) if (k[b] > 0.02) W[i * kn.length + kn.indexOf(b)] = k[b]; });
    this.fest.push({ P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), G: new Int32Array(nr), W: new Float32Array(nr), I: Uint32Array.from(I), gelenke: [null], art: o.art || 'blatt', knochen: kn, K: W, teil: o.teil }); return this;
  }
  augenPaar(c, r, o = {}) {
    for (const s of [1, -1]) this.auge([c[0] * s, c[1], c[2]], r, Object.assign({}, o, { blick: [(o.blick || [0, 0, 1])[0] * s, (o.blick || [0, 0, 1])[1], (o.blick || [0, 0, 1])[2]], kipp: (o.kipp || 0) * s }));
    return this;
  }
  // stufen: [{ dreiecke, augen: [Ringe, Ecken], klein: Stücke unter dieser Wichtigkeit weglassen }]
  bauen(stufen, h = 0.02) {
    const roh = this.stuecke.map((S) => vernetzen(S, S.gitter(h), this));
    return stufen.map((st) => {
      const augen = this.augen.map((a) => a.netz(...(st.augen || [3, 14]))).concat(this.fest), rest = st.dreiecke - augen.reduce((s, a) => s + a.I.length / 3, 0);
      const L = aufMenge(roh.filter((m) => m.S.o.wichtig >= (st.klein || 0) && !(st.klein ? m.S.o.nah : m.S.o.fern)), rest, st.klein ? 6 : 10), Z = zusammen(L.concat(augen));
      Z.fehler = L.fehler; return Z;
    });
  }
}
// Stücke zu einem Netz: Lage, Normale, Farbe, Gelenk [Drehpunkt, Art + Versatz], Gewicht, Augenwerte, je Ecke Oberfläche
// (A) und Name des Teils (T); bei Figuren mit Skelett drei Knochen (J) und Gewichte (V)
export function zusammen(L) {
  let nv = 0, ni = 0;
  for (const m of L) { nv += m.P.length / 3; ni += m.I.length; }
  const O = { P: new Float32Array(nv * 3), N: new Float32Array(nv * 3), C: new Float32Array(nv * 3), U: new Float32Array(nv * 3), G: new Uint8Array(nv), W: new Float32Array(nv), A: [], T: [], I: new Uint32Array(ni), gelenke: [[0, 0, 0, 0]], knochen: [], J: new Uint8Array(nv * 3), V: new Float32Array(nv * 3) };
  let v = 0, i = 0;
  for (const m of L) {
    const n = m.P.length / 3, map = m.gelenke.map((g) => { if (!g) return 0; const s = g.join(); let k = O.gelenke.findIndex((q) => q.join() === s); if (k < 0) { k = O.gelenke.length; O.gelenke.push(g); } return k; });
    O.P.set(m.P, v * 3); O.N.set(m.N, v * 3); O.C.set(m.C, v * 3); if (m.U) O.U.set(m.U, v * 3); O.W.set(m.W, v);
    for (let q = 0; q < n; q++) { O.G[v + q] = map[m.G[q]]; O.A.push(m.R ? m.arten[m.R[q]] : m.art); O.T.push(m.teil || (m.S && m.S.o.teil) || ''); }
    if (m.K) { // die drei stärksten Knochen je Ecke
      const nk = m.knochen.length, kn = m.knochen.map((k) => { let j = O.knochen.indexOf(k); if (j < 0) { j = O.knochen.length; O.knochen.push(k); } return j; });
      for (let q = 0; q < n; q++) {
        const L = kn.map((j, k) => [m.K[q * nk + k], j]).sort((a, b) => b[0] - a[0]).slice(0, 3).filter((e, k) => !k || e[0] > 0.04), s = L.reduce((a, e) => a + e[0], 0);
        L.forEach((e, k) => { O.V[(v + q) * 3 + k] = e[0] / s; O.J[(v + q) * 3 + k] = e[1]; });
      }
    }
    for (let q = 0; q < m.I.length; q++) O.I[i++] = v + m.I[q];
    v += n;
  }
  return O;
}
