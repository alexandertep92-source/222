// Arschhero – Beiwerk: Hörner, Dorne, Klingen, Knochen, Ketten, Schädel. Anders als das Geknetete (knete.mjs) sind es feste Netze –
// Rohre aus Ringen, bei denen jedes Dreieck sitzt, wo man es sieht. Die Dämonenteile (daemon.mjs) hängen so an den Gegnern, das
// Portal (dinge.mjs) steht damit voller Hörner.
import { Figur, K, TAU, lin, stufe, vernetzen, aufMenge, zusammen } from './knete.mjs';
import { totenkopf } from './mensch.mjs';

export const plus = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t], punkt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (v) => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
export const kreuz = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const drehe = (v, k, w) => { const c = Math.cos(w), s = Math.sin(w), q = kreuz(k, v), d = punkt(k, v) * (1 - c); return [0, 1, 2].map((i) => v[i] * c + q[i] * s + k[i] * d); };
export const zufall = (seed) => { let s = seed * 7919 + 13; return () => ((s = (s * 16807) % 2147483647) % 10000) / 10000; };
export const misch = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
// Farbe an der Stelle t (0 Wurzel, 1 Spitze) eines Verlaufs [[t, Farbe], …]
export const verlauf = (V, t) => { let i = 1; while (i < V.length - 1 && V[i][0] < t) i++; const [a, x] = V[i - 1], [b, y] = V[i]; return misch(lin(x), lin(y), Math.max(0, Math.min(1, (t - a) / (b - a)))); };
// Richtung an der Stelle t einer Liste von Richtungen
export const lenken = (D, t) => { const u = Math.max(0, Math.min(1, t)) * (D.length - 1), k = Math.min(D.length - 2, Math.floor(u)); return D.length < 2 ? D[0] : misch(norm(D[k]), norm(D[k + 1]), u - k); };

// ---------- Netze ----------
// Rohr aus Ringen R: [{ p Mitte, r [halbe Breite, halbe Dicke], c Farbe }], n Ecken je Ring. quer: wohin die Breite zeigt · hart: ebene
// Seiten mit scharfen Kanten · bruch: am Ende abgebrochen, zackig, innen in dieser Farbe
export function rohr(R, n, { quer, hart, bruch, seed = 1, roll = 0 } = {}) {
  const m = R.length, P = [], N = [], C = [], I = [], z = zufall(seed), T = R.map((q, i) => norm(plus(R[Math.min(m - 1, i + 1)].p, R[Math.max(0, i - 1)].p, -1)));
  let u = quer || (Math.abs(T[0][1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]); if (Math.abs(punkt(norm(u), T[0])) > 0.97) u = [T[0][1], T[0][2], T[0][0]];
  const U = T.map((t) => (u = norm(plus(u, t, -punkt(u, t))))), V = T.map((t, i) => kreuz(t, U[i]));
  const zack = bruch !== undefined ? Array.from({ length: n }, () => (z() - 0.35) * 1.1 * R[m - 1].r[0]) : null;
  const ort = (i, w, j) => { let p = plus(plus(R[i].p, U[i], Math.cos(w) * R[i].r[0]), V[i], Math.sin(w) * R[i].r[1]); return zack && i === m - 1 ? plus(p, T[i], zack[j % n]) : p; };
  const ecke = (p, q, c) => { P.push(...p); N.push(...norm(q)); const f = 0.93 + z() * 0.14; C.push(...c.map((v) => v * f)); return P.length / 3 - 1; };
  const steil = R.map((q, i) => { const a = Math.max(0, i - 1), b = Math.min(m - 1, i + 1); return (R[a].r[0] + R[a].r[1] - R[b].r[0] - R[b].r[1]) / 2 / (Math.hypot(...plus(R[b].p, R[a].p, -1)) || 1); });
  const spitz = R[m - 1].r[0] < 1e-4, w = (j) => ((j + roll) / n) * TAU, seite = (i, a) => plus(plus(U[i], [0, 0, 0]).map((v) => v * Math.cos(a) * R[Math.min(i, m - 2)].r[1]), V[i], Math.sin(a) * R[Math.min(i, m - 2)].r[0]);
  const reihe = []; // je Ring und Seite die beiden Ecken [links, rechts]
  for (let i = 0; i < m; i++) {
    const L = []; if (spitz && i === m - 1 && !hart) { const e = ecke(R[i].p, T[i], R[i].c); for (let j = 0; j < n; j++) L.push([e, e]); reihe.push(L); continue; }
    if (hart) for (let j = 0; j < n; j++) { const q = plus(norm(seite(i, w(j + 0.5))), T[i], steil[i]); L.push(spitz && i === m - 1 ? Array(2).fill(ecke(R[i].p, q, R[i].c)) : [ecke(ort(i, w(j), j), q, R[i].c), ecke(ort(i, w(j + 1), j + 1), q, R[i].c)]); }
    else { const E = []; for (let j = 0; j < n; j++) E.push(ecke(ort(i, w(j), j), plus(norm(seite(i, w(j))), T[i], steil[i]), R[i].c)); for (let j = 0; j < n; j++) L.push([E[j], E[(j + 1) % n]]); }
    reihe.push(L);
  }
  for (let i = 0; i < m - 1; i++) for (let j = 0; j < n; j++) { const [a, b] = reihe[i][j], [c, d] = reihe[i + 1][j]; I.push(a, b, d); if (c !== d) I.push(a, d, c); }
  if (zack) { const c = lin(bruch), M = ecke(plus(R[m - 1].p, T[m - 1], -0.45 * R[m - 1].r[0]), T[m - 1], c), E = Array.from({ length: n }, (_, j) => ecke(ort(m - 1, w(j), j), T[m - 1], c.map((v) => v * 0.6))); for (let j = 0; j < n; j++) I.push(M, E[j], E[(j + 1) % n]); }
  return { P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), I: Uint32Array.from(I) };
}
// Ring (Kettenglied, Schelle): Mitte p, Achse a, Halbmesser r, Querschnitt d [über den Rand, längs der Achse]; lang: in Richtung q gestreckt
export function reif(p, a, r, d, n, k, c, { lang = 1, q = [0, 1, 0], hart = true } = {}) {
  a = norm(a); let u = plus(q, a, -punkt(q, a)); if (Math.hypot(...u) < 0.1) u = plus([1, 0, 0.1], a, -punkt([1, 0, 0.1], a)); u = norm(u); const v = kreuz(a, u), P = [], N = [], C = [], I = [], F = lin(c), z = zufall(Math.round(r * 1000));
  for (let i = 0; i < n; i++) { const w = (i / n) * TAU, f = 0.85 + z() * 0.3, e = norm(plus(u.map((x) => x * Math.cos(w)), v, Math.sin(w))), m = plus(plus(p, u, Math.cos(w) * r * lang), v, Math.sin(w) * r); for (let j = 0; j < k; j++) { const b = ((j + 0.5) / k) * TAU, g = plus(e.map((x) => x * Math.cos(b)), a, Math.sin(b)); P.push(...plus(plus(m, e, Math.cos(b) * d[0]), a, Math.sin(b) * d[1])); N.push(...norm(g)); C.push(...F.map((x) => x * f)); } }
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) { const x = i * k + j, y = i * k + ((j + 1) % k), X = ((i + 1) % n) * k + j, Y = ((i + 1) % n) * k + ((j + 1) % k); I.push(x, X, Y, x, Y, y); }
  return { P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), I: Uint32Array.from(I) };
}

// Behauener Stein aus acht Ecken E (Nummer der Ecke: +1 rechts, +2 oben, +4 vorn), die Kanten gebrochen: Flächen und Fasen haben eigene
// Ecken mit der Normalen der Fläche, so sieht der Stein rund geschlagen aus. f(i): Breite der Fase an der Ecke i · farbe, kante: (Ort, Normale)
// → Farbe · fern: ohne Fasen · unten: false lässt die Unterseite weg
export function quader(E, { f = () => 0.06, farbe, kante, fern, unten = true }) {
  const P = [], N = [], C = [], I = [], F = [], m = [0, 1, 2].map((k) => E.reduce((a, e) => a + e[k], 0) / 8);
  const ecke = (p, n, c) => { P.push(...p); N.push(...n); C.push(...c); return P.length / 3 - 1; }, ort = (i) => P.slice(i * 3, i * 3 + 3);
  const drei = (i, j, k, n) => { const a = ort(i); I.push(...(punkt(kreuz(plus(ort(j), a, -1), plus(ort(k), a, -1)), n) < 0 ? [i, k, j] : [i, j, k])); };
  for (let a = 0; a < 3; a++) for (const s of [0, 1]) {
    const b = (a + 1) % 3, c = (a + 2) % 3, L = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([u, v]) => (s << a) | (u << b) | (v << c)), q = { v: {} };
    let n = norm(kreuz(plus(E[L[2]], E[L[0]], -1), plus(E[L[3]], E[L[1]], -1))); if (punkt(n, plus(E[L[0]].map((v, k) => (v + E[L[1]][k] + E[L[2]][k] + E[L[3]][k]) / 4), m, -1)) < 0) n = n.map((v) => -v);
    q.n = n; if (a === 1 && !s && !unten) { F.push(null); continue; }
    for (const i of L) { let p = E[i]; if (!fern) for (const e of [b, c]) { const w = plus(E[i ^ (1 << e)], E[i], -1); p = plus(p, w, Math.min(0.42, f(i) / Math.hypot(...w))); } q.v[i] = [ecke(p, n, farbe(p, n)), fern ? -1 : ecke(p, n, kante(p, n))]; }
    drei(q.v[L[0]][0], q.v[L[1]][0], q.v[L[2]][0], n); drei(q.v[L[0]][0], q.v[L[2]][0], q.v[L[3]][0], n); F.push(q);
  }
  if (!fern) {
    for (const [a, b, e] of [[0, 1, 2], [0, 2, 1], [1, 2, 0]]) for (const s of [0, 1]) for (const t of [0, 1]) { const A = F[a * 2 + s], B = F[b * 2 + t], i = (s << a) | (t << b), j = i | (1 << e); if (!A || !B) continue; const n = plus(A.n, B.n); drei(A.v[i][1], A.v[j][1], B.v[j][1], n); drei(A.v[i][1], B.v[j][1], B.v[i][1], n); }
    for (let i = 0; i < 8; i++) { const [A, B, D] = [F[i & 1], F[2 + ((i >> 1) & 1)], F[4 + (i >> 2)]]; if (A && B && D) drei(A.v[i][1], B.v[i][1], D.v[i][1], plus(plus(A.n, B.n), D.n)); }
  }
  return { P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), I: Uint32Array.from(I) };
}
// Gemeißelte Striche auf einer Fläche mit der Normalen n: L [[von, bis], …], b Breite, h Abstand zur Fläche, c Farbe (lin), d an den Spitzen
export function striche(L, n, b, h, c, d = c) {
  const P = [], N = [], C = [], I = []; n = norm(n);
  for (const [p, q] of L) { const e = plus(q, p, -1), l = Math.hypot(...e), r = norm(kreuz(n, e)), t = Math.min(0.3, (b * 0.8) / l), i = P.length / 3, w = (o, s) => plus(plus(plus(p, e, o), r, s * b * 0.5), n, h); for (const [o, s] of [[0, 0], [t, 1], [t, -1], [1 - t, 1], [1 - t, -1], [1, 0]]) { P.push(...w(o, s)); N.push(...n); C.push(...(o === 0 || o === 1 ? d : c)); } I.push(i, i + 2, i + 1, i + 1, i + 2, i + 3, i + 2, i + 4, i + 3, i + 3, i + 4, i + 5); }
  return { P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), I: Uint32Array.from(I) };
}

// ---------- Träger ----------
const WEICH = /^(haar|blatt|blaetter|moos|glut|auge)$/; // darauf wächst nichts
// Punkt außen und Blick zur Fläche: von der Mitte c aus gesehen in Richtung v
export const um = (c, v, weit = 1.6) => { const d = norm(v); return [plus(c, d, weit), d.map((x) => -x)]; };
export class Traeger extends Figur {
  // U: die Figur, auf der das Beiwerk wächst; ohne sie ist der Träger selbst das Ding
  constructor(name, o = {}, U = null) {
    super(name, o); this.U = U || this; this.formen = [];
    if (U) this.flaechen = U.stuecke.filter((S) => !WEICH.test(S.o.art) && !/^(Waffe|Schild|Banner)/.test(S.o.teil || ''));
  }
  nur(...L) { this.flaechen = L.map((i) => this.U.stuecke[i]); } // Es wächst nur auf diesen Stücken der Figur
  // Wo ein Strahl die Figur trifft: { p, an: Gelenk und Gewicht oder Knochen dieser Stelle }. L: nur diese Stücke
  sitz([p, r], L = this.flaechen || this.stuecke) {
    const d = norm(r); let t = 0, S = null, q = p;
    for (let i = 0; i < 160; i++) { let m = 1e9; for (const s of L) { const v = s.wert(...q); if (v < m) { m = v; S = s; } } if (m < 0.001) return { p: q, an: this.halt(S, q) }; t += Math.max(m * 0.8, 0.0008); q = plus(p, d, t); if (t > 8) break; }
    throw new Error(this.id + ': Strahl trifft nichts, ' + p.map((v) => v.toFixed(2)) + ' → ' + d.map((v) => v.toFixed(2)));
  }
  // Woran die Stelle q auf dem Stück S hängt (gerechnet wie in vernetzen, knete.mjs)
  halt(S, q) {
    const W = new Map(), kn = {}; let ws = 0;
    for (const t of S.T) { const v = Math.exp(-Math.max(0, t.d(...q)) / S.o.gelenkWeich); ws += v; if (this.haut) { const k = typeof t.kn === 'function' ? t.kn(...q) : typeof t.kn === 'object' ? t.kn : { [t.kn]: 1 }; for (const n in k) kn[n] = (kn[n] || 0) + k[n] * v; } else if (t.g) { const s = t.g.join(); W.set(s, [t.g, ((W.get(s) || [0, 0])[1]) + v]); } }
    if (this.haut) { const L = Object.entries(kn).sort((a, b) => b[1] - a[1]).slice(0, 3).filter((e) => e[1] > 0.08 * ws), s = L.reduce((a, e) => a + e[1], 0); return { kn: Object.fromEntries(L.map(([n, v]) => [n, v / s])) }; }
    let best = null; for (const e of W.values()) if (!best || e[1] > best[1]) best = e;
    return best ? { g: best[0], w: S.o.gewicht ? Math.max(0, Math.min(1, S.o.gewicht(q))) : Math.max(0, Math.min(1, (best[1] / ws - 0.04) / 0.9)) } : { g: null, w: 0 };
  }
  // Netz dazu, an an gehängt. netz(fern) baut es je Stufe
  dran(an, art, netz) {
    this.formen.push((fern) => {
      const M = netz(fern); if (!M) return null; const n = M.P.length / 3;
      Object.assign(M, { art, U: null, G: new Int32Array(n).fill(an.g ? 1 : 0), W: new Float32Array(n).fill(an.g ? an.w : 0), gelenke: [null, an.g || null] });
      if (this.haut) { const k = Object.entries(an.kn); M.knochen = k.map((e) => e[0]); M.K = Float32Array.from({ length: n * k.length }, (_, i) => k[i % k.length][1]); }
      return M;
    }); return this;
  }
  // Beide Seiten: fn(s, m) mit s = 1 (links), −1 (rechts), m spiegelt einen Punkt oder eine Richtung
  beide(fn) { for (const s of [1, -1]) fn(s, ([x, y, z]) => [x * s, y, z]); return this; }
  // Horn, Dorn, Stoßzahn, Ast – alles, was wächst und spitz ausläuft. auf: Strahl (siehe um) oder fertiger Sitz.
  // d Richtungen von der Wurzel zur Spitze · L Länge · r Dicke [breit, flach] an der Wurzel · ringe, n: Auflösung · voll: wie lange es dick bleibt ·
  // farben: Verlauf · kringel: dreht sich um die Achse (Vorgabe: nach außen) · bruch: [wo, Farbe innen] · rillen: Wülste (Anteil) · tief: Wurzel im Körper ·
  // fern: Ringe der fernen Stufe, null: fehlt dort · dornen: [[t, Winkel, Länge], …] · an: hängt woanders als am Treffer ·
  // profil: Dicke als Funktion statt voll · knick: krumm gewachsen (Anteil) · gabeln: [[t, Richtung, Länge, Dorne?], …] Seitenäste
  horn(auf, o) {
    for (const s of o.paar ? [1, -1] : [1]) {
      const m = ([x, y, z]) => [x * s, y, z], S = Array.isArray(auf) ? this.sitz(auf.map(m), o.nur && o.nur.map((i) => this.U.stuecke[i])) : { p: m(auf.p), an: auf.an }, D = o.d.map(m), r = Array.isArray(o.r) ? o.r : [o.r, o.r], k = o.ringe || 6, ende = o.bruch ? o.bruch[0] : 1, an = o.an ? (typeof o.an === 'function' ? o.an(s) : o.an) : S.an;
      const ri = (t) => (o.kringel ? plus(drehe(norm(D[0]), norm(m(o.achse || [1, 0, 0])), s * o.kringel * t), m(o.steig || [0, 0, 0])) : lenken(D, t)), dick = o.profil || ((t) => Math.pow(Math.max(0, 1 - Math.pow(t, o.voll || 1.3)), 0.8));
      const zk = zufall((o.seed || 1) * 3 + (s < 0 ? 7 : 0)), schief = Array.from({ length: k + 1 }, () => [0, 1, 2].map(() => (zk() - 0.5) * 2 * (o.knick || 0)));
      let q = plus(S.p, norm(ri(0)), -(o.tief === undefined ? 0.7 : o.tief) * Math.min(r[0], r[1])); const R = [];
      for (let i = 0; i <= k; i++) { const t = (i / k) * ende, w = i && i < k && o.rillen ? 1 + o.rillen * (i % 2 ? 1 : -1) : 1, f = 0.5 + 0.5 * stufe(0, 0.16 * (this.mass || 1), t * o.L); R.push({ p: q, t, r: t >= 1 && !o.bruch ? [0, 0] : [r[0] * dick(t) * w, r[1] * dick(t) * w], c: verlauf(o.farben, t).map((v) => v * f) }); const h = t + (0.5 / k) * ende; q = plus(q, norm(plus(norm(ri(h)), schief[i])), ((o.L * ende) / k) * (o.kringel ? 1.35 - 0.7 * h : 1)); }
      const quer = o.quer && m(o.quer), eigen = { quer, hart: o.hart, roll: o.roll, seed: (o.seed || 1) + (s < 0 ? 5 : 0), bruch: o.bruch && o.bruch[1] };
      this.dran(an, o.art || 'knochen', (fern) => { if (!fern) return rohr(R, o.n || 6, eigen); if (o.fern === null) return null; const f = o.fern || 2; return rohr(Array.from({ length: f + 1 }, (_, i) => R[Math.round((i / f) * k)]), Math.min(o.n || 6, o.nf || 3), eigen); });
      // Seitendornen: kleine Kegel, die schräg nach vorn aus dem Ast stehen
      (o.dornen || []).forEach(([t, w, l], i) => { const u = (t / ende) * k, a = Math.min(k - 1, Math.floor(u)), p = misch(R[a].p, R[a + 1].p, u - a), e = norm(plus(R[a + 1].p, R[a].p, -1)), h = norm(plus([0.3, 1, 0.2], e, -punkt([0.3, 1, 0.2], e))), v = drehe(h, e, w * s), b = r[0] * dick(t), z = plus(v, e, 0.55), c = verlauf(o.farben, t); this.dran(an, o.art || 'knochen', (fern) => (fern && !(l > 0.2) ? null : rohr([{ p: plus(p, z, -b * 0.3), r: [b * 0.62, b * 0.62], c }, { p: plus(p, norm(z), b + l), r: [0, 0], c: verlauf(o.farben, 1) }], 3, { seed: i + 3 }))); });
      (o.gabeln || []).forEach(([t, d, l, dornen], i) => { const u = (t / ende) * k, a = Math.min(k - 1, Math.floor(u)), b = r[0] * dick(t) * 0.72; this.horn({ p: misch(R[a].p, R[a + 1].p, u - a), an }, { ...o, paar: false, bruch: null, gabeln: null, d: d.map((v) => (Array.isArray(v) ? m(v) : v)), L: l, r: b, ringe: 3, n: Math.min(4, o.n || 4), tief: 0.4, fern: l > 0.35 ? 1 : null, dornen, seed: (o.seed || 1) + i + 3 + s }); });
    } return this;
  }
  // Eisendorn, Klinge: vierkantig, mit scharfen Graten
  dorn(auf, o) { return this.horn(auf, { art: 'eisen', n: 4, ringe: 2, hart: true, voll: 1.6, fern: 1, farben: EISEN, ...o }); }
  // Klinge aus schwarzem Eis: r = [halbe Dicke, halbe Breite], die Breite liegt in der Ebene der Krümmung (quer: Lot darauf)
  klinge(auf, o) { const D = o.d; return this.horn(auf, { art: 'stahl', n: 4, ringe: 4, hart: true, voll: 1.7, fern: 1, farben: SCHWARZEIS, quer: kreuz(norm(D[0]), norm(D[D.length - 1])), ...o }); }
  // Schwert, das bis zur Parierstange im Leib steckt: c Mitte des Leibs, v zum Knauf hin, l freie Klinge, o.quer: Richtung der Parierstange, o.nah: fehlt in der fernen Stufe
  schwert(c, v, l, o = {}) {
    const S = this.sitz(um(c, v), o.nur && o.nur.map((i) => this.U.stuecke[i])), d = norm(v), an = o.an || S.an, g = norm(plus(o.quer || [1, 0, 0], d, -punkt(o.quer || [1, 0, 0], d))), b = o.b || 0.06, q = plus(S.p, d, l), H = lin(0x11192a), E = lin(0x4a4f58), L = lin(0x2c1d15), G = lin(0x7a5a24);
    this.dran(an, 'stahl', (fern) => fern && o.nah ? null : rohr([{ p: plus(S.p, d, -0.06), r: [b, b * 0.3], c: lin(0x3a0810) }, { p: plus(S.p, d, l * 0.35), r: [b, b * 0.3], c: H }, { p: q, r: [b * 1.1, b * 0.3], c: E }].filter((_, i) => !fern || i !== 1), fern ? 3 : 4, { quer: g, hart: true }));
    this.dran(an, 'eisen', (fern) => fern && o.nah ? null : rohr([{ p: plus(q, g, -b * 2.7), r: [0.012, 0.012], c: G }, { p: q, r: [b * 0.5, b * 0.62], c: E }, { p: plus(q, g, b * 2.7), r: [0, 0], c: G }], fern ? 3 : 4, { quer: d, hart: true }));
    return this.dran(an, 'leder', (fern) => fern && o.nah ? null : rohr([{ p: q, r: [0.024, 0.024], c: L }, { p: plus(q, d, b * 3.2), r: [0.022, 0.022], c: L }, { p: plus(q, d, b * 3.5), r: [0.045, 0.045], c: G }, { p: plus(q, d, b * 4.4), r: [0, 0], c: G }].filter((_, i) => !fern || i === 0 || i === 3), fern ? 3 : 4, { hart: true }));
  }
  // Verbrannter Ast: krumm, voller Dornen (Anzahl in dornen), die Spitzen glimmen
  ast(auf, o) { const z = zufall((o.seed || 1) + 40), D = typeof o.dornen === 'number' ? Array.from({ length: o.dornen }, (_, i) => [0.14 + (i / o.dornen) * 0.72, i * 2.4 + z(), (o.dl || 0.13) * (1.15 - 0.6 * (i / o.dornen))]) : o.dornen; return this.horn(auf, { art: 'rinde', n: 5, ringe: 6, knick: 0.22, voll: 1.5, farben: BRAND, ...o, dornen: D }); }
  // Rippe: flach, gebogen, bis kurz vor der Spitze gleich dick · Röhrenknochen: Knäufe an den Enden
  rippe(auf, o) { return this.horn(auf, { n: 4, ringe: 5, voll: 2.6, roll: 0.5, farben: KNOCHEN, ...o, r: Array.isArray(o.r) ? o.r : [o.r, o.r * 0.62] }); }
  gebein(auf, o) { return this.horn(auf, { n: 6, ringe: 6, profil: (t) => (t < 0.1 ? 1.35 : t < 0.2 ? 1.1 : t > 0.93 ? 1.25 : t > 0.8 ? 1.5 : 0.86), bruch: [1, 0xb8a47c], farben: BLEICH, ...o }); }
  // Von etwas durchbohrt: mach(Strahl, Richtung, vorn?) für beide Enden der Achse v durch c
  durch(c, v, mach) { mach(um(c, v), norm(v), false); const w = v.map((x) => -x); mach(um(c, w), norm(w), true); return this; }
  // Rohr entlang der Punkte P (Catmull-Rom), r(t): Dicke
  strang(an, P, o) {
    const m = P.length - 1, ort = (t) => { const u = Math.min(m - 1e-6, t * m), i = Math.floor(u), f = u - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(m, i + 2)]; return [0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f)); };
    const R = Array.from({ length: o.ringe + 1 }, (_, i) => { const t = i / o.ringe, r = o.r(t, i); return { p: ort(t), r: Array.isArray(r) ? r : [r, r], c: verlauf(o.farben, t).map((v) => v * (o.hell ? o.hell(t, i) : 1)) }; });
    this.dran(an, o.art || 'knochen', (fern) => rohr(fern ? R.filter((_, i) => i % 3 === 0 || i === R.length - 1) : R, fern ? 3 : o.n || 6, o)); return { ort, richtung: (t) => norm(plus(ort(Math.min(1, t + 0.01)), ort(Math.max(0, t - 0.01)), -1)) };
  }
  // Rinderschädel: Mitte p, Blick nach v, Maß s
  rinderschaedel(p, v, s, an) {
    const f = norm(v), r = norm(kreuz([0, 1, 0], f)), h = kreuz(f, r), q = (x, y, z) => plus(plus(plus(p, r, x * s), h, y * s), f, z * s), S = this.stueck({ art: 'knochen', k: 0.05 * s, farbe: 0xd8caa4, wichtig: 1.2, malen: ([x, y, z], n, c) => c.map((w) => w * (0.55 + 0.45 * stufe(-0.4, 0.5, n[1]))), ...(an.kn ? { knochen: an.kn } : { gelenk: an.g || undefined, gewicht: () => an.w }) });
    S.dazu(K.ei(q(0, 0, 0), [0.18 * s, 0.14 * s, 0.17 * s])).dazu(K.kap(q(0, -0.02, 0.12), q(0, -0.12, 0.5), 0.125 * s, 0.07 * s)); for (const x of [1, -1]) S.dazu(K.kap(q(x * 0.1, 0.04, 0.05), q(x * 0.19, 0.02, 0.0), 0.06 * s, 0.06 * s)).weg(K.ei(q(x * 0.135, 0.0, 0.17), [0.055 * s, 0.055 * s, 0.07 * s]), 0.012 * s, 0x0c0806).weg(K.ei(q(x * 0.035, -0.09, 0.56), [0.022 * s, 0.03 * s, 0.05 * s]), 0.006 * s, 0x0c0806);
    return q;
  }
  // Totenschädel, aufgespießt oder umgehängt: Mitte p, Größe r, Blick nach n
  schaedel(p, r, n, an, o = {}) { const S = totenkopf(this, p, r, n, { farbe: 0xe0d4b4, wichtig: 1.1, ...(an.kn ? { knochen: an.kn } : { gelenk: an.g || undefined, gewicht: () => an.w }), ...o }); return S; }
  // Kettenglieder entlang der Punkte Q, abwechselnd quer
  kette(an, Q, r, o = {}) { let rest = 0, nr = 0; for (let i = 1; i < Q.length; i++) { const d = plus(Q[i], Q[i - 1], -1), l = Math.hypot(...d), e = norm(d), a = norm(kreuz(e, Math.abs(e[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0])), b = kreuz(e, a); let t = rest; for (; t <= l; t += r * 2.3, nr++) { const p = plus(Q[i - 1], e, t), A = nr % 2 ? a : b; this.dran(an, 'eisen', (fern) => (fern ? null : reif(p, A, r, [r * 0.3, r * 0.3], o.n || 6, 3, o.farbe || 0x5a524c, { lang: 1.55, q: e }))); } rest = t - l; } return this; }
  // Spinnen: auf jedem Knie ein Dorn. Die Knie stehen in den Beinen selbst (Ketten der Gelenkart 6)
  knie(L, r, o = {}) {
    const B = new Map(); for (const S of this.U.stuecke) for (const t of S.T) if (t.g && Math.floor(t.g[3]) === 6) B.set(t.g.join(), [t.g, S]);
    for (const [g, S] of B.values()) { let best = null; for (let i = 0; i <= 40; i++) { const a = Math.atan2(g[0], 0.001); for (let w = -1.4; w <= 1.4; w += 0.1) { const x = g[0] + Math.sin(a) * Math.cos(w) * i * 0.025, z = g[2] + Math.sin(w) * i * 0.025; for (let y = 1.4; y > 0.3; y -= 0.02) if (S.wert(x, y, z) < 0) { const h = this.halt(S, [x, y, z]); if (h.g && h.g.join() === g.join() && (!best || y > best.p[1] + 0.004)) best = { p: [x, y, z], an: h }; break; } } } if (best) { const d = norm([best.p[0] - g[0], 0, best.p[2] - g[2]]); this.horn(best, { d: [[d[0] * 0.35, 1, d[2] * 0.35]], L, r, ringe: 2, n: 4, farben: KOHLE, tief: 0.4, fern: 1, nf: 3, ...o }); } }
    return this;
  }
  schelle(an, p, achse, r, o = {}) { return this.dran(an, 'eisen', (fern) => (fern && !o.fern ? null : reif(p, achse, r, o.d || [r * 0.16, r * 0.34], fern ? 5 : o.n || 8, fern ? 3 : 4, o.farbe || 0x5a524c))); }
  bauen(stufen, h) {
    const alles = { haut: this.haut, mass: this.mass, schwebt: this.schwebt, stuecke: this.U === this ? this.stuecke : this.stuecke.concat(this.U.stuecke) }, roh = this.stuecke.map((S) => vernetzen(S, S.gitter(h), alles));
    return stufen.map((st, fern) => {
      const fest = this.formen.map((f) => f(fern)).filter(Boolean), rest = st.dreiecke - fest.reduce((s, m) => s + m.I.length / 3, 0), M = roh.filter((m) => m.S.o.wichtig >= (st.klein || 0) && !(st.klein ? m.S.o.nah : m.S.o.fern));
      if (rest < M.length * 8) throw new Error(`${this.id}: zu viele Dreiecke in Stufe ${fern} (${st.dreiecke - rest} fest, ${M.length} Stücke)`);
      return zusammen(fest.concat(M.length ? aufMenge(M, rest, fern ? 6 : 10) : []));
    });
  }
}

// ---------- Stoffe ----------
export const GLUT = 0xff3c08; // Glutrot: rein genug, dass der Shader die Spitzen glühen lassen kann (Rot weit über Grün und Blau)
export const KOHLE = [[0, 0x2e211b], [0.3, 0x15100e], [0.7, 0x2c1a14], [0.84, 0x8a2408], [1, GLUT]]; // verkohltes Horn, die Spitze glüht noch
export const BRAND = [[0, 0x2a1d14], [0.3, 0x120c0a], [0.72, 0x241410], [0.86, 0x9c2a08], [1, GLUT]]; // verbranntes Holz, die Spitzen glimmen
export const HORN = [[0, 0x2e211b], [0.35, 0x1a1411], [0.75, 0x5a483a], [1, 0xc0ab8c]]; // verkohltes Horn, zur Spitze blank gescheuert
export const KNOCHENGLUT = [[0, 0x4a3828], [0.25, 0xa08a62], [0.62, 0x6a4a34], [0.82, 0xa03010], [1, GLUT]]; // angekohlter Knochen
export const BALKEN = [[0, 0x35241a], [0.5, 0x1c130e], [1, 0x2c1a10]];
export const KNOCHEN = [[0, 0x5a4632], [0.25, 0xa8946c], [1, 0xe8dcbc]];
export const BLEICH = [[0, 0x8a7452], [0.2, 0xcdbd94], [1, 0xd8c8a0]]; // Röhrenknochen
export const RUSSBEIN = [[0, 0x2a2018], [0.4, 0x3a2a20], [0.75, 0x7a6048], [1, 0xd8c8a0]]; // verrußter Knochen, für Figuren aus hellem Gebein
export const SCHWARZEIS = [[0, 0x060a12], [0.4, 0x0e1727], [0.7, 0x22304a], [0.84, 0x8a0a1a], [1, 0xff1a2c]]; // schwarzes Eis, zur Spitze blutrot
export const EISEN = [[0, 0x3a2a22], [0.3, 0x5c5450], [1, 0xb8b2aa]];
