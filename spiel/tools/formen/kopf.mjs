// Arschhero – Kopfbedeckungen, die man mit Erfolgen freischaltet (HATS und ACHIEVEMENTS in js/data.js). Im Spiel heißen sie
// „kopf_<Kennung>“; was leuchtet, ist eine eigene Form „kopf_<Kennung>Glut“, die genau darauf liegt (siehe dinge.mjs, Portal).
//
// Ursprung ist die Mitte des Schädels, vorn +z, links der Figur +x. Die Maße sind die der Heldenköpfe (helden.mjs, dort y − 1,925 und
// z + 0,015): Haare bis x ±0,21 und z −0,24 … 0,21, Scheitel 0,24, Brauen 0, Augen −0,05, Nasenspitze z 0,29, Kinn −0,3. Damit passt
// jede Form mit dem Kopfmaß des Helden als Größe; die Feinheiten je Held stehen im Spiel (js/models.js).
import { TAU, lin, stufe, K, treffer } from './knete.mjs';
import { mische, wie, unten, beide, flecken } from './mensch.mjs';
import { ZEICHEN } from './dinge.mjs';
import { Traeger, plus, punkt, norm, kreuz, drehe, zufall, misch } from './beiwerk.mjs';

const AN = { g: null, w: 0 }, G = Math.PI / 180;
const grau = (c, f) => c.map((v) => v * f);

// ---------- Netze ----------
// Sammelt ebene Flächen. Am Ende werden flache Kanten (unter glatt Grad) weich gerechnet, steile bleiben hart; gleiche Ecken fallen zusammen.
// Flächen mit verschiedenem s (die zwei Seiten einer Platte) rechnen ihre Normalen getrennt
class Netz {
  constructor() { this.F = []; }
  // L: Ecken reihum, C: eine Farbe oder je Ecke eine, aus: wohin die Fläche zeigt (ohne: so, wie die Ecken laufen)
  flaeche(L, C, aus) {
    if (L.length === 4 && Math.hypot(...plus(L[1], L[3], -1)) < Math.hypot(...plus(L[0], L[2], -1)) - 1e-6) { const d = (A) => [A[1], A[2], A[3], A[0]]; C = Array.isArray(C[0]) ? d(C) : C; L = d(L); }
    let n = [0, 0, 0]; for (let i = 1; i < L.length - 1; i++) n = plus(n, kreuz(plus(L[i], L[0], -1), plus(L[i + 1], L[0], -1)));
    const um = aus && punkt(n, aus) < 0, f = Array.isArray(C[0]) ? C : L.map(() => C);
    for (let i = 1; i < L.length - 1; i++) { const t = um ? [0, i + 1, i] : [0, i, i + 1], g = kreuz(plus(L[t[1]], L[t[0]], -1), plus(L[t[2]], L[t[0]], -1)); if (Math.hypot(...g) > 1e-9) this.F.push({ p: t.map((k) => L[k]), c: t.map((k) => f[k]), n: norm(g) }); }
    return this;
  }
  // Ringe aus gleich vielen Punkten zu einem Schlauch verbinden. Ein Ring mit einem einzigen Punkt ist eine Spitze. farbe(i, j): Ring, Ecke
  // offen: der Ring schließt sich nicht, die Flächen zeigen dann so, wie die Ecken laufen (sonst von der Mitte weg)
  schlauch(E, farbe, { offen = false } = {}) {
    const n = Math.max(...E.map((e) => e.length)), at = (i, j) => E[i][E[i].length === 1 ? 0 : j % n], ce = (i, j) => farbe(i, E[i].length === 1 ? 0 : j % n);
    const mitte = E.map((e) => e.reduce((a, p) => plus(a, p, 1 / e.length), [0, 0, 0]));
    for (let i = 0; i < E.length - 1; i++) for (let j = 0; j < (offen ? n - 1 : n); j++) {
      const L = [at(i, j), at(i, j + 1), at(i + 1, j + 1), at(i + 1, j)], C = [ce(i, j), ce(i, j + 1), ce(i + 1, j + 1), ce(i + 1, j)], m = misch(mitte[i], mitte[i + 1], 0.5), aus = offen ? undefined : plus(L.reduce((a, p) => plus(a, p, 0.25), [0, 0, 0]), m, -1);
      this.flaeche(L, C, aus);
    }
    return this;
  }
  // Wo der Strahl von p in Richtung d als Erstes auftrifft
  trifft(p, d) {
    let s = Infinity; for (const { p: [a, b, c], n } of this.F) { const q = punkt(n, d); if (q > -1e-6) continue; const t = punkt(n, plus(a, p, -1)) / q, x = plus(p, d, t); if (t > 0 && t < s && [[a, b], [b, c], [c, a]].every(([u, v]) => punkt(n, kreuz(plus(v, u, -1), plus(x, u, -1))) > -1e-9)) s = t; }
    return plus(p, d, s);
  }
  // Ein Feld der Größe s (Maß einer Rune) von außen aus Richtung d auflegen, so nah es geht, ohne einzusinken: [Mitte, Normale]
  auflegen(m, d, s) {
    const x = norm(kreuz([0, 1, 0], d)), y = kreuz(d, x), T = [[0, 0], [0.45, 0], [-0.45, 0], [0, 0.7], [0, -0.7], [0.4, 0.5], [-0.4, 0.5], [0.4, -0.5], [-0.4, -0.5]].map(([a, b]) => this.trifft(plus(plus(plus(m, x, a * s), y, b * s), d, 0.5), d.map((v) => -v)));
    const n = norm(kreuz(plus(T[1], T[2], -1), plus(T[3], T[4], -1))); return [plus(T[0], n, Math.max(...T.map((p) => punkt(n, plus(p, T[0], -1))))), n];
  }
  fertig(glatt = 42) {
    const c = Math.cos(glatt * G), O = new Map(), key = (p) => p.map((v) => Math.round(v * 2e4)).join(), P = [], N = [], C = [], I = [], E = new Map();
    for (const f of this.F) f.p.forEach((p, k) => { const a = norm(plus(f.p[(k + 1) % 3], p, -1)), b = norm(plus(f.p[(k + 2) % 3], p, -1)), s = key(p) + (f.s || ''); if (!O.has(s)) O.set(s, []); O.get(s).push([f.n, Math.acos(Math.max(-1, Math.min(1, punkt(a, b))))]); });
    for (const f of this.F) f.p.forEach((p, k) => {
      let n = [0, 0, 0]; for (const [m, w] of O.get(key(p) + (f.s || ''))) if (punkt(m, f.n) >= c) n = plus(n, m, w); n = norm(n);
      const s = key(p) + '|' + n.map((v) => Math.round(v * 50)).join() + '|' + f.c[k].map((v) => Math.round(v * 400)).join(); let i = E.get(s);
      if (i === undefined) { i = P.length / 3; E.set(s, i); P.push(...p); N.push(...n); C.push(...f.c[k]); } I.push(i);
    });
    return { P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), I: Uint32Array.from(I) };
  }
}
// Reif um den Kopf: Umriss P [[nach außen, hoch], …] gegen den Uhrzeiger (außen unten beginnend) um die Ellipse m = [rx, rz, Mitte z], Ecken
// bei den Winkeln W (0 vorn, + links). form(w, [a, y], j) verschiebt Punkte · farbe(w, j, oben?): Kante j von P[j] nach P[j + 1]
// offen: der Umriss schließt sich nicht (sein Ende steckt im Haar) · luecke: der Reif schließt sich nicht
const kranz = ([rx, rz, mz = 0]) => { const e = (w) => norm([Math.sin(w) / rx, 0, Math.cos(w) / rz]); return { e, ort: (w, a, y) => { const q = e(w); return [Math.sin(w) * rx + q[0] * a, y, Math.cos(w) * rz + mz + q[2] * a]; } }; };
function reifen(P, W, m, { form = (w, q) => q, farbe, offen, luecke, netz = new Netz() }) {
  const k = P.length, { e, ort } = kranz(m), at = (w, j) => ort(w, ...form(w, P[j % k], j % k));
  for (let j = 0; j < k - (offen ? 1 : 0); j++) for (let i = 0; i < W.length - (luecke ? 1 : 0); i++) {
    const a = W[i], b = W[(i + 1) % W.length], w = (a + b) / 2 + (b < a ? Math.PI : 0), [x0, y0] = form(w, P[j], j), [x1, y1] = form(w, P[(j + 1) % k], (j + 1) % k), r = e(w);
    netz.flaeche([at(a, j), at(b, j), at(b, j + 1), at(a, j + 1)], [farbe(a, j, 0), farbe(b, j, 0), farbe(b, j, 1), farbe(a, j, 1)], plus(r.map((v) => v * (y1 - y0)), [0, x0 - x1, 0]));
  }
  return netz;
}
// Klinge, Splitter: Ringe R [{ p, l, r: Breite nach links und rechts, d: halbe Dicke, g: Farbe am Grat, s: an der Schneide }], u: nach rechts,
// v: nach vorn. Ein Ring ohne Breite ist eine Spitze; endet sie stumpf, ist sie dort abgebrochen
function splitter(R, u, v, netz = new Netz(), fuss = true) {
  const spitz = (q) => q.l + q.r < 1e-5, E = R.map((q) => (spitz(q) ? [q.p] : [plus(q.p, u, -q.l), plus(q.p, v, q.d), plus(q.p, u, q.r), plus(q.p, v, -q.d)]));
  netz.schlauch(E, (i, j) => (j % 2 ? R[i].g : R[i].s));
  for (const [i, k] of [[R.length - 1, R.length - 2], [0, 1]]) if (!spitz(R[i]) && (i || fuss)) netz.flaeche(E[i], grau(R[i].s, 0.5), plus(R[i].p, R[k].p, -1));
  return netz;
}
// Streifen auf einer Fläche: Linie P [[Punkt, Breite], …] mit der Normalen n (oder je Punkt einer), h: Abstand · farbe(i): Farbe am Punkt i
function streifen(P, n, h, farbe, netz = new Netz()) {
  const N = P.map((_, i) => norm(Array.isArray(n[0]) ? n[i] : n)), S = P.map(([p, b], i) => { const t = plus(P[Math.min(P.length - 1, i + 1)][0], P[Math.max(0, i - 1)][0], -1), q = norm(kreuz(N[i], t)), m = plus(p, N[i], h); return b < 1e-5 ? [m, m] : [plus(m, q, b / 2), plus(m, q, -b / 2)]; });
  for (let i = 0; i < P.length - 1; i++) netz.flaeche([S[i][0], S[i][1], S[i + 1][1], S[i + 1][0]], [farbe(i), farbe(i), farbe(i + 1), farbe(i + 1)], N[i]);
  return netz;
}

// Bahn durch die Punkte Q mit mitlaufendem Rahmen: n + 1 Stellen { p, d: Richtung, u, v: quer dazu, t }
function bahn(Q, n, u = [0, 0, 1]) {
  const m = Q.length - 1, at = (t) => { const x = Math.min(m - 1e-6, Math.max(0, t * m)), i = Math.floor(x), f = x - i, [a, b, c, d] = [Q[Math.max(0, i - 1)], Q[i], Q[i + 1], Q[Math.min(m, i + 2)]]; return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f ** 3)); };
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, d = norm(plus(at(t + 1e-3), at(t - 1e-3), -1)); u = norm(plus(u, d, -punkt(u, d))); return { p: at(t), d, u, v: kreuz(d, u), t }; });
}
const stufen = (F, t) => { const x = Math.min(0.9999, Math.max(0, t)) * (F.length - 1), i = Math.floor(x); return misch(F[i], F[i + 1], x - i); }, tafel = (V, x) => { let i = 1; while (i < V.length - 1 && V[i][0] < x) i++; const [a, p] = V[i - 1], [b, q] = V[i]; return p + (q - p) * Math.max(0, Math.min(1, (x - a) / (b - a))); };
// Ast, Stachel, Zahn: Schlauch durch die Punkte Q, r: Halbmesser am Fuß oder r(t), F: Farben vom Fuß zur Spitze, platt: Maß quer (u, v)
function ast(netz, Q, r, F, { ecken = 4, n = 2, platt = [1, 1], roll = 0, quer, voll = 1, stumpf } = {}) {
  const B = bahn(Q, n, quer), R = typeof r === 'function' ? r : (t) => r * Math.pow(1 - t, voll), E = B.map((q) => (q.t > 0.999 && !stumpf ? [q.p] : Array.from({ length: ecken }, (_, j) => { const w = roll + (j / ecken) * TAU, a = R(q.t); return plus(plus(q.p, q.u, Math.cos(w) * a * platt[0]), q.v, Math.sin(w) * a * platt[1]); })));
  netz.schlauch(E, (i) => stufen(F, B[i].t)); if (stumpf) netz.flaeche(E[n], stumpf, B[n].d); return netz;
}
// Halbkugel auf einer Fläche (Auge, Blase): m, Normale n, Halbmesser r, Höhe h
function kuppel(netz, m, n, r, h, ecken, farbe, rand) {
  n = norm(n); const x = norm(kreuz(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), y = kreuz(n, x), ring = (f, k) => Array.from({ length: ecken }, (_, i) => { const w = (i / ecken) * TAU; return plus(plus(plus(m, x, Math.cos(w) * r * f), y, Math.sin(w) * r * f), n, h * k); });
  return netz.schlauch([ring(1, 0), ring(0.66, 0.72), [plus(m, n, h)]], (i) => (i ? farbe : rand));
}
// Behauener Brocken: ein Würfel, von den Ebenen [Normale, Abstand, Art] beschnitten (innen ist n · p ≤ Abstand)
function brocken(netz, E, farbe) {
  const W = (x, y, z) => [x * 2 - 1, y * 2 - 1, z * 2 - 1]; let F = [[[1, 0, 0], [W(1, 0, 0), W(1, 1, 0), W(1, 1, 1), W(1, 0, 1)]], [[-1, 0, 0], [W(0, 0, 0), W(0, 0, 1), W(0, 1, 1), W(0, 1, 0)]], [[0, 1, 0], [W(0, 1, 0), W(0, 1, 1), W(1, 1, 1), W(1, 1, 0)]], [[0, -1, 0], [W(0, 0, 0), W(1, 0, 0), W(1, 0, 1), W(0, 0, 1)]], [[0, 0, 1], [W(0, 0, 1), W(1, 0, 1), W(1, 1, 1), W(0, 1, 1)]], [[0, 0, -1], [W(0, 0, 0), W(0, 1, 0), W(1, 1, 0), W(1, 0, 0)]]].map(([n, L]) => ({ n, L, a: null }));
  for (const [n, d, a] of E) {
    const neu = [], dazu = (p) => { if (!neu.some((q) => Math.hypot(...plus(p, q, -1)) < 2e-4)) neu.push(p); };
    F = F.map((f) => { const L = []; f.L.forEach((p, i) => { const q = f.L[(i + 1) % f.L.length], s = punkt(n, p) - d, t = punkt(n, q) - d; if (s <= 1e-7) { L.push(p); if (s > -1e-7) dazu(p); } if ((s > 1e-7 && t < -1e-7) || (s < -1e-7 && t > 1e-7)) { const x = misch(p, q, s / (s - t)); L.push(x); dazu(x); } }); return { ...f, L }; }).filter((f) => f.L.length > 2);
    if (neu.length < 3) continue; const c = neu.reduce((a, p) => plus(a, p, 1 / neu.length), [0, 0, 0]), x = norm(plus(neu[0], c, -1)), y = kreuz(n, x); F.push({ n, a, L: neu.sort((p, q) => { const w = (r) => { const v = plus(r, c, -1); return Math.atan2(punkt(v, y), punkt(v, x)); }; return w(p) - w(q); }) });
  }
  for (const f of F) if (f.a) netz.flaeche(f.L, f.L.map((p) => farbe(p, f.n, f.a)), f.n);
  return F;
}

// ---------- Nachbearbeitung ----------
// Jede Ecke bekommt eine einzige Normale, auch an harten Kanten: addOutline bläht das Netz entlang der Normalen auf, und wo sie auseinanderlaufen,
// reißt der Umriss. Scharf gezeichnet wird trotzdem, Surf.kanten sucht die Kanten selbst. Was danach gleich ist, fällt zusammen
function naehen(M) {
  const { P, N, C, I, T } = M, O = new Map(), key = (i) => [0, 1, 2].map((k) => Math.round(P[i * 3 + k] * 2e4)).join(), v = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], E = new Map();
  for (let t = 0; t < I.length; t += 3) { const p = [0, 1, 2].map((k) => v(I[t + k])), g = norm(kreuz(plus(p[1], p[0], -1), plus(p[2], p[0], -1))); for (let k = 0; k < 3; k++) { const a = norm(plus(p[(k + 1) % 3], p[k], -1)), b = norm(plus(p[(k + 2) % 3], p[k], -1)), w = Math.acos(Math.max(-1, Math.min(1, punkt(a, b)))), s = key(I[t + k]), q = O.get(s) || [0, 0, 0]; O.set(s, plus(q, g, w)); } }
  for (let i = 0; i < P.length / 3; i++) { const m = O.get(key(i)); if (m && Math.hypot(...m) > 0.05) N.set(norm(m), i * 3); }
  M.I = I.map((i) => { const s = [key(i), T[i], ...[0, 1, 2].flatMap((k) => [Math.round(C[i * 3 + k] * 400), Math.round(N[i * 3 + k] * 50)])].join(); if (!E.has(s)) E.set(s, i); return E.get(s); });
  return M;
}
// Beim Vereinfachen klappt manchmal ein Dreieck um. Zu sehen ist es nie, aber im aufgeblähten Umriss stünde es als schwarzer Fleck vor der Fläche
function glaetten(M) {
  const { P, N, I } = M, v = (A, i) => [A[i * 3], A[i * 3 + 1], A[i * 3 + 2]], J = [];
  for (let t = 0; t < I.length; t += 3) { const k = [I[t], I[t + 1], I[t + 2]], [a, b, c] = k.map((i) => v(P, i)), g = norm(kreuz(plus(b, a, -1), plus(c, a, -1))); if (k.some((i) => punkt(g, v(N, i)) > -0.05)) J.push(...k); }
  M.I = Uint32Array.from(J); return M;
}
// Das Geknetete bringt seine Schatten mit, feste Netze nicht: Von jeder Ecke aus 22 Strahlen, auch gegen den Kopf darunter
const RICHT = Array.from({ length: 22 }, (_, i) => { const y = 1 - (i + 0.5) / 22, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });
function verdecken(M, { kopf = true, kraft = 0.75, weit = 0.2 } = {}) {
  const { P, N, I, C } = M, D = [], n = P.length / 3; for (let t = 0; t < I.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => Array.from(P.slice(I[t + k] * 3, I[t + k] * 3 + 3))); D.push([a, plus(b, a, -1), plus(c, a, -1)]); }
  const trifft = (o, d) => { let s = weit; for (const [a, u, v] of D) { const h = kreuz(d, v), q = punkt(u, h); if (Math.abs(q) < 1e-10) continue; const f = plus(o, a, -1), x = punkt(f, h) / q; if (x < 0 || x > 1) continue; const g = kreuz(f, u), y = punkt(d, g) / q; if (y < 0 || x + y > 1) continue; const t = punkt(v, g) / q; if (t > 0.002 && t < s) s = t; } if (kopf) { const e = [0.205, 0.232, 0.232], O = o.map((w, k) => w / e[k]), R = d.map((w, k) => w / e[k]), A = punkt(R, R), B = punkt(O, R), c = punkt(O, O) - 1, q = B * B - A * c; if (q > 0) { const t = (-B - Math.sqrt(q)) / A; if (t > 0.002 && t < s) s = t; else if (c < 0) s = 0; } } return s; };
  for (let i = 0; i < n; i++) {
    const m = norm(Array.from(N.slice(i * 3, i * 3 + 3))), o = plus(Array.from(P.slice(i * 3, i * 3 + 3)), m, 0.004), x = norm(Math.abs(m[1]) > 0.9 ? kreuz(m, [1, 0, 0]) : kreuz(m, [0, 1, 0])), y = kreuz(m, x); let occ = 0, ges = 0;
    for (const [a, h, b] of RICHT) { const d = plus(plus(m.map((v) => v * h), x, a), y, b), g = 0.3 + h; occ += g * (1 - trifft(o, d) / weit); ges += g; }
    const f = 1 - kraft * (M.T[i] === 'k' ? 0.4 : 1) * Math.pow(occ / ges, 0.8), c = [C[i * 3], C[i * 3 + 1], C[i * 3 + 2]], h = Math.max(...c, 1e-4), s = (1 - f) * 0.35; for (let k = 0; k < 3; k++) C[i * 3 + k] = c[k] * f * (1 - s + s * (c[k] / h));
  }
  return M;
}
class Haube extends Traeger {
  constructor(name, o = {}) { super(name, { schwebt: true, mass: 0.55, gitter: 0.016, stufen: [{ dreiecke: 900 }, { dreiecke: 250, klein: 0.9 }], ...o }); }
  stueck(o) { return super.stueck({ teil: 'k', ...o }); }
  netz(art, netz) { return this.dran(AN, art, (fern) => { const M = netz(fern); return M && M.fertig(180); }); }
  bauen(stufen, h) { return super.bauen(stufen, h).map((M) => verdecken(naehen(glaetten(M)), this.schatten)); }
}
// Was leuchtet. riss: Linie P [[Punkt, Breite], …] auf einer Fläche mit der Normalen n; darunter kommt auf T eine dunkle Kerbe
class Glut extends Traeger {
  constructor(name, T, farben = [0xff6a14, 0xb01802]) { super(name, { schwebt: true, stufen: [{ dreiecke: 120 }, { dreiecke: 120 }] }); this.T = T; this.heiss = lin(farben[0]); this.rand = lin(farben[1]); }
  // kalt(t): wie weit die Glut dort schon erloschen ist · fern: so weit rückt sie in der fernen Stufe heraus, weil dort die Rille fehlt (Zahl oder je Punkt)
  riss(P, n, art, { h = 0.007, breit = 1.9, kerbe = 0.01, kalt = (t) => (t === 0 || t === 1 ? 1 : 0), fern: aus = 0 } = {}) {
    const m = P.length - 1, f = (i) => mische(this.heiss, this.rand, kalt(i / m));
    if (art) this.T.netz(art, (fern) => (fern ? null : streifen(P.map(([p, b], i) => [p, b * breit + (i === 0 || i === m ? kerbe : 0)]), n, h * 0.45, () => lin(0x0a0505))));
    return this.dran(AN, 'glut', (fern) => streifen(fern && aus ? P.map(([p, b], i) => [plus(p, Array.isArray(n[0]) ? n[i] : n, aus[i] || aus), b]) : P, n, h, f).fertig());
  }
  // gewölbtes Auge
  netzKuppel(m, n, r, h, ecken = 6) { return this.dran(AN, 'glut', () => kuppel(new Netz(), m, n, r, h, ecken, this.heiss, this.rand).fertig(80)); }
  // Rune i um den Punkt m auf einer Fläche mit der Normalen n, hoch: wo oben ist, s: Maß; auf T kommt eine dunkle Kerbe darunter
  rune(i, m, n, s, hoch, art, { dick = 0.2, h = 0.006 } = {}) {
    n = norm(n); const r = norm(kreuz(hoch, n)), u = kreuz(n, r), L = ZEICHEN[i].map((P) => P.map(([x, y]) => plus(plus(m, r, x * s), u, y * s))), zug = (N, b, l, farbe) => { for (const P of L) for (let k = 0; k < P.length - 1; k++) { const d = norm(plus(P[k + 1], P[k], -1)); streifen([[plus(P[k], d, -l), b], [plus(P[k + 1], d, l), b]], n, farbe ? h : h * 0.45, (q) => farbe || lin(0x0a0505), N); } return N; };
    if (art) this.T.netz(art, (fern) => (fern ? null : zug(new Netz(), s * dick * 1.9, s * dick * 0.9, null)));
    return this.dran(AN, 'glut', () => zug(new Netz(), s * dick, s * dick * 0.4, this.heiss).fertig());
  }
  // Auge, Glutpunkt: Fächer um m mit n Ecken; l, k: halbe Breite und Höhe, w: schräg
  punkt(m, n, l, k, w = 0, ecken = 6) {
    n = norm(n); const e = norm(kreuz([0, 1, 0], n)), u = kreuz(n, e), L = Array.from({ length: ecken }, (_, i) => { const a = (i / ecken) * TAU, c = Math.cos(a) * l, s = Math.sin(a) * k; return plus(plus(m, e, c * Math.cos(w) - s * Math.sin(w)), u, c * Math.sin(w) + s * Math.cos(w)); });
    return this.dran(AN, 'glut', () => { const N = new Netz(); L.forEach((p, i) => N.flaeche([m, p, L[(i + 1) % ecken]], [this.heiss, this.rand, this.rand], n)); return N.fertig(); });
  }
}

// ---------- Farben ----------
const EISEN = { tief: lin(0x0e0e12), grund: lin(0x1b1b21), hell: lin(0x33333b), kante: lin(0x67666e), rost: lin(0x3c2115) };
// Haar über den Brauen: wie weit es auf der Höhe y gegenüber dem Reif bei 0,05 zurückweicht
const haar = (y) => -0.22 * (1 - tafel([[0.05, 1], [0.1, 0.94], [0.15, 0.84], [0.2, 0.67], [0.23, 0.45], [0.25, 0.1]], y));

export { Netz, splitter, streifen, bahn, stufen, tafel, ast, kuppel, brocken, naehen, glaetten, verdecken, grau }; // auch für die Waffen (waffen.mjs)

// ---------- Eiserne Krone ----------
// Ein schwerer Reif, aus dem sieben ungleiche Klingen wachsen; in den Kerben dazwischen glüht das Eisen noch. Hinten in der Mitte ist eine
// Lücke (dort läuft beim Ninja der Zopf hinaus)
function krone() {
  const T = new Haube('crown'), R = new Glut('crownGlut', T), z = zufall(11), M = [0.216, 0.238, -0.003], { e, ort } = kranz(M);
  // Winkel, halbe Breite (Grad), Höhe, nach außen, zur Seite, Form (1 Blatt, 0 Dolch, −1 abgebrochen)
  const K = [[0, 19, 0.38, 0.16, 0, 1], [49, 16, 0.22, 0.24, 0.1, 0], [97, 18, 0.34, 0.34, -0.1, 1], [144, 17, 0.27, 0.26, -0.1, 0], [-144, 17, 0.3, 0.26, 0.1, 1], [-97, 17, 0.14, 0.3, -0.05, -1], [-49, 16, 0.25, 0.24, -0.1, 0]];
  const W = [], kerbe = new Set(); K.forEach(([w, b], i) => { const [q, d] = K[(i + 1) % K.length], a = w + b, c = q - d + (q - d < a ? 360 : 0), m = ((a + c) / 2) * G; W.push((w - b) * G, a * G, m); kerbe.add(m); });
  const farbe = (w, j, oben) => { const r = 0.5 + 0.5 * Math.sin(w * 5 + 1) * Math.sin(w * 3.1 + 2), c = mische(EISEN.grund, EISEN.rost, 0.6 * r * (j < 3 && !(j === 2 && oben) ? 1 : 0.2)); return j === 0 || j === 2 || j === 4 ? mische(c, EISEN.kante, 0.35) : j === 5 ? EISEN.tief : c; };
  T.netz('eisen', (fern) => fern ? reifen([[0.03, 0.01], [0.05, 0.12], [0.012, 0.122], [-0.04, 0.085]], W.filter((w) => !kerbe.has(w)), M, { farbe: (w, j) => (j === 1 ? EISEN.hell : j > 1 ? EISEN.tief : EISEN.grund) })
    : reifen([[0.022, 0.008], [0.046, 0.018], [0.038, 0.042], [0.042, 0.106], [0.046, 0.124], [0.012, 0.126], [-0.04, 0.08]], W, M, { form: (w, [a, y], j) => (j > 2 && j < 6 && kerbe.has(w) ? [a, y - 0.034] : [a, y]), farbe }));
  for (const [g, b, h, aus, quer, art] of K) {
    const w = g * G, n = e(w), u = [n[2], 0, -n[0]], d = norm(plus(plus([0, 1, 0], n, aus), u, quer)), v = norm(plus(n, d, -punkt(n, d))), br = b * G * 0.25, q = ort(w, 0.022, 0.1), { rost: ro, hell: ho, grund: gr, kante: ka } = EISEN;
    const S = (art > 0 ? [[0, 0.96, 0.96, 0.024, ro, ho], [0.28, 0.66, 0.66, 0.027, gr, ho], [0.5, 1, 0.92, 0.025, gr, ka], [1, 0, 0, 0, ka, ka]] : art < 0 ? [[0, 0.96, 0.96, 0.024, ro, ho], [0.6, 0.8, 0.9, 0.024, gr, ka], [1, 0.2, 0.75, 0.016, gr, ka]] : [[0, 0.98, 0.98, 0.024, ro, ho], [0.45, 0.74, 0.8, 0.024, gr, ka], [1, 0, 0, 0, ka, ka]]).map(([t, l, r, dk, c, s]) => ({ p: plus(plus(q, d, t * h), v, 0.1 * h * t * t), l: l * br, r: r * br, d: dk, g: c, s }));
    T.netz('eisen', (fern) => splitter(fern ? S.filter((_, i) => i === 0 || i === S.length - 1 || (art > 0 && i === 2)) : S, u, v, undefined, false));
  }
  for (const w of kerbe) { const j = (z() - 0.5) * 0.14; R.riss([[ort(w, 0.044, 0.09), 0.046], [ort(w + j, 0.041, 0.066), 0.026], [ort(w - j * 0.5, 0.039, 0.045), 0.019], [ort(w + j * 0.4, 0.042, 0.02), 0]], e(w), 'eisen'); }
  return [T, R];
}

// ---------- Albtraumhörner ----------
// Zwei schwere Hörner, um sich selbst gedreht wie Schrauben; in den Rillen läuft die Glut bis fast zur Spitze. Sie wachsen aus der Stirn eines
// Dämons: schwarze Brauen im Zorn, darunter zwei glühende Schlitze. Hinten hält ein schmaler Riemen
function hoerner() {
  const T = new Haube('devil'), R = new Glut('devilGlut', T, [0xff5a10, 0xa81002]), M = [0.214, 0.236, -0.003], { e, ort } = kranz(M), SCHWARZ = lin(0x0c0a0e), MATT = lin(0x1a161b), GRAT = lin(0x3b3236), BEIN = lin(0xa08c74);
  const W = [-180, -155, -130, -105, -82, -62, -44, -28, -13, 0, 13, 28, 44, 62, 82, 105, 130, 155].map((w) => w * G), grad = (w) => Math.abs(w) / G;
  const unten = [[0, -0.022], [13, 0.016], [28, 0.032], [44, 0.02], [62, 0.012], [82, 0.032], [105, 0.045]], braue = [[0, 0.05], [13, 0.066], [28, 0.092], [44, 0.108], [62, 0.1], [105, 0.08]], oben = [[0, 0.222], [13, 0.18], [28, 0.158], [44, 0.16], [62, 0.168], [82, 0.15], [105, 0.115]], wulst = [[0, 0.082], [13, 0.064], [28, 0.062], [44, 0.056], [62, 0.05], [105, 0.032]];
  const form = (w, q, j) => { const g = grad(w), u = tafel(unten, g), o = tafel(oben, g); return [[-0.02, u + 0.008], [0.028 + 0.016 * stufe(40, 0, g), u], [tafel(wulst, g), tafel(braue, g)], [haar(o) + 0.032, o], [haar(o) - 0.012, o + 0.006]][j]; };
  T.netz('panzer', (fern) => reifen([0, 1, 2, 3, 4], fern ? W.filter((_, i) => i % 2 === 1 || i === 0) : W, M, { form, offen: true, farbe: (w, j, auf) => (j + auf === 2 ? GRAT : j + auf === 3 ? MATT : SCHWARZ) }));
  const auf = (w, j, f) => { const p = (v, k) => ort(v, ...form(v, 0, k)), a = p(w, j), b = p(w, j + 1), q = plus(p(w + 0.03, j), p(w - 0.03, j), -1), n = norm(kreuz(q, plus(b, a, -1))); return [misch(a, b, f), punkt(n, e(w)) < 0 ? n.map((v) => -v) : n]; };
  for (const s of [1, -1]) {
    const L = [[9, 0.5, 0], [20, 0.44, 0.02], [32, 0.5, 0.024], [43, 0.62, 0]].map(([w, f, b]) => [...auf(w * G * s, 1, f), b]); R.riss(L.map(([p, , b]) => [p, b]), L.map((q) => q[1]), 'eisen', { kalt: (t) => 1 - Math.sin(t * Math.PI), breit: 1.7, kerbe: 0.008 });
    T.netz('panzer', (fern) => { const N = new Netz(); for (const [w, y, l, r, h] of [[24, 0.135, 0.15, 0.033, 0.9]]) { const q = ort(w * G * s, haar(y) + 0.008, y), d = norm(plus(e(w * G * s), [0, h * 1.6, 0])); ast(N, [q, plus(q, d, l * 0.55), plus(plus(q, d, l * 0.95), [0, l * 0.28, 0])], r, [MATT, GRAT, BEIN], { n: fern ? 1 : 2, voll: 0.8 }); } return N; });
    const m = ([x, y, z]) => [x * s, y, z], Q = [[0.15, 0.1, 0.07], [0.25, 0.15, 0.065], [0.36, 0.25, 0], [0.425, 0.41, -0.1], [0.405, 0.59, -0.14], [0.325, 0.75, -0.08], [0.245, 0.87, 0.04]], F = [SCHWARZ, MATT, MATT, lin(0x2c2326), lin(0x6a5848), BEIN];
    const dick = (t) => 0.09 * Math.pow(1 - Math.pow(t, 1.5), 0.8) + 0.012 * stufe(0.1, 0, t), rolle = (t) => t * 7.2;
    // Querschnitt: drei Grate und dazwischen drei Rillen mit flachem Boden
    const am = (q, w, r) => m(plus(plus(q.p, q.u, Math.cos(w) * r), q.v, Math.sin(w) * r));
    T.netz('panzer', (fern) => { const B = bahn(Q, fern ? 5 : 12), E = B.map((q) => (q.t >= 1 ? [m(q.p)] : fern ? [0, 1, 2, 3, 4].map((k) => am(q, (k / 5) * TAU, dick(q.t))) : [0, 1, 2].flatMap((k) => { const w = rolle(q.t) + (k / 3) * TAU, r = dick(q.t); return [am(q, w, r * 1.17), am(q, w + 0.6, r * 0.84), am(q, w + TAU / 3 - 0.6, r * 0.84)]; }))); return new Netz().schlauch(E, (i, j) => { const c = stufen(F, B[i].t); return fern ? c : j % 3 ? grau(c, 0.7) : mische(c, BEIN, 0.14); }); });
    for (const k of [0, 1, 2]) { const P = [], N = [], B = bahn(Q, 12); for (let i = 1; i <= 9; i++) { const q = B[i], w = rolle(q.t) + ((k + 0.5) / 3) * TAU, r = dick(q.t), o = m(plus(q.u.map((v) => v * Math.cos(w)), q.v, Math.sin(w))); P.push([plus(m(q.p), o, r * 0.84 * Math.cos(TAU / 6 - 0.6)), i === 9 ? 0 : r * ((i + k) % 3 ? 0.42 : 0.2)]); N.push(o); } R.riss(P, N, null, { h: 0.004, kalt: (t) => t, fern: P.map((_, i) => 0.3 * dick(B[i + 1].t) + 0.006) }); }
  }
  return [T, R];
}

// ---------- Opfergeweih ----------
// Ein Geweih auf einem Kranz aus verflochtenen Dornenzweigen, vorn der Schädel eines Raben, hinten seine Federn. In den Stangen sind Kerben, aus
// denen dasselbe kalte Licht kommt wie aus den Augenhöhlen. Der Kranz ist hinten offen: Dort laufen Zopf und Dutt hinaus
function geweih() {
  const T = new Haube('flowers'), R = new Glut('flowersGlut', T, [0x16c8a2, 0x04503f]), M = [0.214, 0.238, -0.003], { e, ort } = kranz(M), z = zufall(5);
  const HOLZ = [lin(0x1a1210), lin(0x241914), lin(0x1a1210)], STANGE = [lin(0x2a1e18), lin(0x4a3a2c), lin(0x8a7658), lin(0xc4b28e), lin(0xe0d2b0)];
  for (const k of [0, 1]) { // Kranz
    const at = (w) => { const a = w * 3.3 + k * Math.PI; return ort(w, 0.034 + 0.02 * Math.cos(a), 0.078 + 0.034 * Math.sin(a)); }, n = 11, Q = Array.from({ length: n + 1 }, (_, i) => at((-146 + (292 * i) / n + (k ? 4 : -4)) * G));
    T.netz('griff', (fern) => ast(new Netz(), fern ? Q.filter((_, i) => i % 2 === 0 || i === n) : Q, (t) => 0.029 * (0.55 + 0.45 * Math.sin(t * Math.PI)), HOLZ, { n: fern ? 6 : n, ecken: fern ? 3 : 4, quer: [0, 1, 0], stumpf: HOLZ[1] }));
    T.netz('griff', (fern) => { if (fern) return null; const N = new Netz(); for (let i = 1; i < n; i += 2) { const w = (-146 + (292 * i) / n) * G, q = at(w), d = norm(plus(e(w), [(z() - 0.5) * 0.9, (k ? -0.5 : 0.7) + z() * 0.3, (z() - 0.5) * 0.9])); ast(N, [q, plus(q, d, 0.085)], 0.018, [HOLZ[0], lin(0x8a7458)], { ecken: 3, n: 1 }); } return N; });
  }
  T.netz('leder', (fern) => fern ? null : reifen([[0.006, 0.055], [0.016, 0.06], [0.016, 0.092], [0.002, 0.098]], [125, 148, 180, 212, 235].map((w) => w * G), M, { offen: true, luecke: true, farbe: (w, j) => (j === 1 ? lin(0x2a1a12) : lin(0x4a3424)) }));
  for (const s of [1, -1]) {
    const m = ([x, y, z]) => [x * s, y, z], Q = (s > 0 ? [[0.15, 0.1, 0.05], [0.235, 0.21, 0.0], [0.36, 0.34, -0.07], [0.47, 0.5, -0.08], [0.475, 0.69, -0.01], [0.39, 0.84, 0.07]] : [[0.15, 0.1, 0.05], [0.235, 0.21, 0.0], [0.365, 0.33, -0.07], [0.485, 0.48, -0.09], [0.505, 0.65, -0.03], [0.44, 0.77, 0.04]]).map(m);
    const B = bahn(Q, 40), dick = (t) => 0.05 * (1 - 0.72 * t) + 0.014 * stufe(0.1, 0, t), an = (t) => B[Math.round(t * 40)];
    T.netz('knochen', (fern) => ast(new Netz(), Q, (t) => dick(t) * (1 + 0.1 * Math.sin(t * 31)) * (t > 0.999 ? 0 : 1), STANGE, { n: fern ? 4 : 8, ecken: fern ? 3 : 5, platt: [1, 0.85] }));
    // Sprossen: wo an der Stange, Richtung, Länge, Dicke
    for (const [t, d, l, r] of [[0.15, [0.25, 0.45, 0.9], 0.3, 0.036], [0.42, [0.1, 0.75, 0.75], 0.27, 0.033], [0.55, [0.75, 0.55, -0.45], 0.24, 0.03], [0.74, [0.55, 0.9, -0.1], 0.23, 0.026]]) {
      const q = an(t).p, D = norm(m(d)), o = plus(plus(q, D, l * 0.5), [0, -0.02, 0]), ende = plus(plus(q, D, l), [0, l * 0.22, 0]);
      T.netz('knochen', (fern) => ast(new Netz(), [q, o, ende], (x) => r * Math.pow(1 - x, 0.75), [stufen(STANGE, t), STANGE[3], STANGE[4]], { n: fern ? 1 : 2, ecken: fern ? 3 : 4 }));
    }
    for (const [t0, t1] of [[0.2, 0.34], [0.4, 0.5]]) for (const seite of [1, -1]) { // Kerben vorn und hinten
      const L = [0, 0.33, 0.66, 1].map((f, i) => { const q = an(t0 + (t1 - t0) * f), n = norm(plus([0, 0.15, seite], q.d, -punkt([0, 0.15, seite], q.d))); return [plus(q.p, n, dick(q.t) * 0.93), i % 3 ? 0.021 : 0, n]; });
      R.riss(L.map(([p, b]) => [p, b]), L.map((q) => q[2]), 'knochen', { h: 0.008, breit: 1.7 });
    }
    // Rabenfedern: hängen vom Ende des Kranzes über den Nacken
    for (const [w, l, aus, kipp] of [[104, 0.25, 0.5, 0.3], [126, 0.33, 0.42, 0.1], [146, 0.27, 0.35, -0.1]]) {
      const q = ort(w * G * s, 0.03, 0.06), n = e(w * G * s), d = norm(plus(plus([0, -1, 0], n, aus), m([kipp, 0, 0]))), v = norm(plus(n, d, -punkt(n, d))), u = kreuz(d, v), F = lin(0x0b0b12), H = lin(0x2c3042);
      T.netz('panzer', (fern) => splitter([[0, fern ? 0.04 : 0.02, fern ? 0.04 : 0.018], [0.68, 0.047, 0.052], [1, 0, 0]].filter((_, i) => !fern || i !== 1).map(([t, a, b]) => ({ p: plus(plus(q, d, l * t), n, -0.25 * l * t * t), l: a, r: b, d: t < 1 ? 0.011 : 0, g: H, s: F })), u, v));
    }
  }
  // Rabenschädel über der Stirn
  const S = T.stueck({ art: 'knochen', k: 0.018, farbe: 0xcbbb98, wichtig: 1.5, fein: 0.008, ao: 0.6, malen: (q, n, c) => mische(c, lin(0x3a2c22), 0.75 * stufe(0.3, 0.42, q[2] + (0.1 - q[1]) * 0.4)) });
  S.dazu(K.ei([0, 0.135, 0.262], [0.062, 0.058, 0.066])).dazu(K.kette([[0, 0.135, 0.3], [0, 0.118, 0.37], [0, 0.07, 0.435], [0, 0.028, 0.452]], [0.04, 0.029, 0.017, 0.004])).wegPaar(K.ei([0.053, 0.137, 0.298], [0.028, 0.026, 0.03]), 0.006, 0x120c0c);
  for (const s of [1, -1]) R.netzKuppel([0.046 * s, 0.137, 0.298], [0.85 * s, 0.05, 0.5], 0.018, 0.012);
  return [T, R];
}

// ---------- Schein der Fünf ----------
// Ein zerborstener Ring aus fünf schwarzen Splittern, der hinter dem Haupt schwebt. Jeder trägt auf beiden Seiten eine glühende Rune. Unten ist
// der Ring offen: Dort hängen Zopf und Mähne
function schein() {
  const T = new Haube('halo'), R = new Glut('haloGlut', T, [0xff5a10, 0xb81c02]), z = zufall(8), m = [0, 0.12, -0.29], kipp = 0.4, X = [1, 0, 0], U = [0, Math.cos(kipp), Math.sin(kipp)], V = [0, -Math.sin(kipp), Math.cos(kipp)], STEIN = lin(0x0e0c14), SCHNEIDE = lin(0x2c2838), BRUCH = lin(0x1c1826);
  T.schatten = { kopf: false, kraft: 0.5 };
  const strahl = (w) => norm(plus(X.map((v) => v * Math.sin(w * G)), U, Math.cos(w * G)));
  // Mitte in Grad, halbe Spannweite, großer Zacken [wo, wie weit], kleiner Zacken, nach außen gerückt, verkantet, Rune
  for (const [w0, br, Z, k, raus, kant, rune] of [[2, 24, [-3, 0.66], [13, 0.52], 0.012, 0, 0], [55, 21, [-6, 0.6], [11, 0.5], 0.022, 0.17, 7], [-53, 23, [5, 0.62], [-12, 0.52], 0.006, -0.13, 1], [107, 22, [3, 0.56], [-12, 0.48], 0.01, -0.15, 5], [-106, 20, [-4, 0.57], [10, 0.47], 0.026, 0.19, 2]]) {
    const r0 = strahl(w0), dreh = (p) => plus(drehe(p, r0, kant), r0, raus), at = (g, r, h) => plus(m, dreh(plus(plus(plus([0, 0, 0], X, Math.sin((w0 + g) * G) * r), U, Math.cos((w0 + g) * G) * r), V, h)));
    const Q = [[-br, 0.36, 0.405, 0.012], [-br * 0.62, 0.345, 0.45, 0.028], [(Z[0] < k[0] ? Z : k)[0], 0.335, (Z[0] < k[0] ? Z : k)[1], 0.032], [(Z[0] + k[0]) / 2, 0.334, 0.452, 0.032], [(Z[0] < k[0] ? k : Z)[0], 0.337, (Z[0] < k[0] ? k : Z)[1], 0.03], [br * 0.72, 0.346, 0.44, 0.026], [br * 0.95, 0.36, 0.4, 0.012]];
    const E = Q.map(([g, a, b, d], i) => { const x = i === 0 ? 4 : i === 6 ? -5 : 0, h = [0.36, 0.437]; return { nah: [at(g + x, a, 0), at(g + x * 0.5, h[0], d), at(g - x * 0.3, h[1], d), at(g - x * 0.7, b, 0), at(g - x * 0.3, h[1], -d), at(g + x * 0.5, h[0], -d)], fern: [at(g + x, a, 0), at(g, 0.4, d), at(g - x * 0.7, b, 0), at(g, 0.4, -d)] }; });
    T.netz('fels', (fern) => { const I = fern ? [0, 2, 4, 6] : [0, 1, 2, 3, 4, 5, 6], N = new Netz(); const wie = fern ? 'fern' : 'nah'; N.schlauch(I.map((i) => E[i][wie]), (i, j) => (j % (fern ? 2 : 3) ? STEIN : SCHNEIDE)); for (const i of [0, 6]) N.flaeche(E[i][wie], BRUCH, plus(at(Q[i][0] * 2, 0.4, 0), at(0, 0.4, 0), -1)); return N; });
    for (const s of [1, -1]) R.rune(rune, at(0, 0.3985, 0.032 * s), dreh(V.map((v) => v * s)), 0.078, r0, 'eisen', { dick: 0.19, h: 0.007 });
  }
  // kleine Splitter in den Lücken
  for (const [w, r, l] of [[29, 0.47, 0.08], [-27, 0.49, 0.07], [81, 0.45, 0.07], [-80, 0.5, 0.085], [136, 0.42, 0.085], [-134, 0.4, 0.07], [33, 0.57, 0.05], [-76, 0.6, 0.05]]) {
    const p = plus(plus(m, strahl(w), r), V, (z() - 0.5) * 0.06), d = norm(plus(strahl(w), [(z() - 0.5) * 0.9, (z() - 0.5) * 0.9, 0])), u = norm(kreuz(d, V)), v = kreuz(u, d);
    T.netz('fels', () => splitter([[-0.5, 0, 0], [0.12, 0.3, 0.26], [0.6, 0, 0]].map(([t, a, b]) => ({ p: plus(p, d, t * l), l: a * l, r: b * l, d: a * l * 0.7, g: STEIN, s: SCHNEIDE })), u, v));
  }
  return [T, R];
}

// ---------- Kolosshaupt ----------
// Die obere Hälfte eines Steinriesen als Helm: behauene Blöcke um einen glühenden Kern, darauf zerklüftete Basaltsäulen. Das Licht dringt aus den
// Fugen; unter den Brauen steht es als zwei Augen. An den Ecken ist der Stein abgeschlagen
function steinhaupt() {
  const T = new Haube('tophat'), R = new Glut('tophatGlut', T, [0xff8a18, 0xc03c04]), M = [0.212, 0.24, -0.004], { e, ort } = kranz(M), z = zufall(21), FUGE = 0.006;
  const F = { flach: lin(0x3a3738), kante: lin(0x6e6863), bruch: lin(0x554f4b), oben: lin(0x4b4748), unten: lin(0x161417), seite: lin(0x1b1a1c) };
  const seite = (w) => norm([Math.cos(w) * M[1], 0, -Math.sin(w) * M[0]]), gerade = (n, p, a = 'flach') => { n = norm(n); return [n, punkt(n, p), a]; };
  // E: Ebenen des Blocks, kappen: Richtungen [n, Tiefe, Art], in denen etwas abgeschlagen ist (nur in der Nähe)
  const stein = (E, kappen, ton, y0, y1, frei) => {
    const roh = brocken(new Netz(), E, () => [0, 0, 0]).flatMap((x) => (x.a ? x.L : [])), A = kappen.map(([n, d, a]) => { n = norm(n); return [n, Math.max(...roh.map((p) => punkt(n, p))) - d, a]; }), hell = ton * (0.85 + z() * 0.3);
    T.netz('mauer', (fern) => { const N = new Netz(); brocken(N, fern ? E.map(([n, d, a]) => [n, d, !frei && (a === 'seite' || a === 'unten') ? null : a]) : E.concat(A), (p, n, a) => grau(F[a], hell * (0.8 + 0.3 * stufe(y0, y1, p[1])))); return N; });
  };
  // Block von w0 bis w1 (Grad) und y0 bis y1. aus: Außenflächen [Winkel, Abstand vom Reif, auf der Höhe, geneigt] · schlag: abgeschlagene Ecken
  const block = (w0, w1, y0, y1, aus, { ton = 1, schlag = 1, kipp = [0, 0], tief = 0.03, frei = false } = {}) => {
    const mw = ((w0 + w1) / 2) * G, t = seite(mw), q = e(mw);
    const E = aus.map(([w, a, y, neigung]) => gerade(plus(e(w * G), [0, neigung, 0]), ort(w * G, a, y))); E.push([seite(w0 * G).map((v) => -v), -FUGE, 'seite'], [seite(w1 * G), -FUGE, 'seite'], gerade(plus([0, 1, 0], t, kipp[1]), ort(mw, 0.05, y1 - FUGE), 'oben'), gerade(plus([0, -1, 0], t, -kipp[0]), ort(mw, 0.05, y0 + FUGE), 'unten'));
    const A = [[plus(q.map((v) => v * 0.9), [0, 1, 0]), 0.011, 'kante']]; for (let i = 0; i < schlag; i++) { const r = (i + (z() < 0.5 ? 0 : 1)) % 2 ? 1 : -1, o = z() < 0.6 ? 1 : -1; A.push([plus(plus(q, t, r * (0.6 + z() * 0.5)), [0, o * (0.6 + z() * 0.6), 0]), tief * (0.5 + z() * 0.7), 'bruch']); }
    stein(E, A, ton, y0, y1, frei);
  };
  const zwei = (w0, w1, y0, y1, aus, o = {}) => { block(w0, w1, y0, y1, aus, o); block(-w1, -w0, y0, y1, aus.map(([w, ...q]) => [-w, ...q]), { ...o, kipp: (o.kipp || [0, 0]).map((v) => -v) }); };
  block(-8, 8, -0.075, 0.135, [[-4, 0.088, 0.03, -0.1], [4, 0.088, 0.03, -0.1]], { schlag: 1, ton: 1.15, frei: true }); // Nasenblech
  zwei(10, 47, 0.004, 0.088, [[28, 0.07, 0.05, -0.05]], { kipp: [0.1, -0.12] }); // Jochbein
  zwei(2, 49, 0.13, 0.232, [[10, 0.125, 0.16, 0.05], [36, 0.118, 0.16, 0.15]], { kipp: [0.3, 0.25], ton: 1.15, schlag: 1, tief: 0.04 }); // Brauen im Zorn
  zwei(50, 104, -0.175, 0.118, [[62, 0.1, 0, 0], [88, 0.122, 0, 0.05]], { kipp: [-0.3, 0], schlag: 2, frei: true }); // Schläfen: decken Lyras Ohren
  zwei(51, 100, 0.122, 0.25, [[74, 0.09, 0.16, 0.35]], { schlag: 2, ton: 0.9 });
  zwei(106, 142, -0.14, 0.04, [[124, 0.1, 0, 0]], { schlag: 1 }); zwei(144, 179, -0.1, 0.05, [[160, 0.105, 0, 0.05]], { schlag: 1, ton: 1.1 }); // Nacken
  zwei(104, 158, 0.055, 0.16, [[118, 0.1, 0.1, 0.1], [146, 0.1, 0.1, 0.1]], { schlag: 1, ton: 1.05 }); block(160, 200, 0.06, 0.18, [[180, 0.125, 0.1, 0.1]], { schlag: 2 });
  block(102, 178, 0.17, 0.262, [[122, 0.07, 0.2, 0.45], [156, 0.075, 0.2, 0.5]], { schlag: 2, ton: 0.9, tief: 0.05 }); block(-170, -102, 0.17, 0.25, [[-122, 0.07, 0.2, 0.45], [-156, 0.07, 0.2, 0.5]], { schlag: 1 });
  // Säulen: Mitte, Halbmesser, Höhe, wohin die Bruchfläche fällt
  for (const [x, t, r, h, n] of [[0.01, -0.03, 0.088, 0.53, [0.5, 1, 0.3]], [0.125, 0.045, 0.072, 0.4, [0.6, 1, 0.5]], [-0.125, 0.01, 0.08, 0.455, [-0.4, 1, 0.5]], [0.095, -0.15, 0.078, 0.44, [0.3, 1, -0.5]], [-0.075, -0.17, 0.075, 0.375, [-0.5, 1, -0.3]], [-0.02, 0.12, 0.068, 0.36, [0.1, 1, 0.7]]]) {
    const w = z() * 2, E = Array.from({ length: 6 }, (_, i) => { const a = w + (i / 6) * TAU, d = [Math.cos(a), 0, Math.sin(a)]; return gerade(plus(d, [0, 0.06 - 0.2 * (d[0] * x + d[2] * t), 0]), plus([x, 0.3, t], d, r * (0.9 + z() * 0.15))); }); E.push(gerade(n, [x, h, t], 'bruch'), gerade([0, -1, 0], [0, 0.17, 0], 'unten'));
    stein(E, [[[z() - 0.5, 0.8, z() - 0.5], 0.03, 'kante']], 1, 0.2, h);
  }
  // Kern
  const W = Array.from({ length: 10 }, (_, i) => (i * 36 + 18) * G), vorn = (w) => Math.cos(w) > 0.7;
  R.dran(AN, 'glut', () => reifen([[0.05, -0.08], [0.056, 0.11], [0.03, 0.18], [-0.16, 0.235]], W, M, { offen: true, form: (w, [a, y], j) => (j === 0 && vorn(w) ? [a, 0.03] : [a, y]), farbe: (w, j, o) => (j + o === 1 ? R.heiss : R.rand) }).fertig(80));
  for (const [w, i, y, a] of [[160, 1, -0.025, 0.107], [-160, 5, -0.025, 0.107], [88, 7, -0.02, 0.123], [-88, 0, -0.02, 0.123]]) R.rune(i, ort(w * G, a, y), plus(e(w * G), [0, 0.05, 0]), 0.085, [0, 1, 0], 'mauer', { h: 0.008 });
  return [T, R];
}

// ---------- Fluchhut ----------
// Ein Hexenhut, den man aus dem Feuer gezogen hat: schwarz, zerknittert, die Spitze zweimal geknickt, die breite Krempe zerrissen und am Rand
// zu Asche verbrannt. Um den Stumpf liegt eine Kette mit Knochen, vorn starrt ein Schädel mit grünen Augen, ringsum glühen Fluchzeichen
function fluchhut() {
  const T = new Haube('witch'), R = new Glut('witchGlut', T, [0x8cff2a, 0x2c8a08]), z = zufall(14), M = [0.226, 0.298, -0.052], { e, ort } = kranz(M), STOFF = lin(0x15121a), FALTE = lin(0x08070b), SAUM = lin(0x2c2632), ASCHE = lin(0x4a3c38);
  const wirr = (w, t) => Math.sin(w * 3 + t * 5) * 0.5 + Math.sin(w * 5 - t * 9 + 1) * 0.3 + Math.sin(w * 2 + 2) * 0.35;
  // Krempe: links hochgeschlagen, rechts und hinten hängt sie; zwei Risse
  const n = 24, W = Array.from({ length: n }, (_, i) => ((i / n) * 2 - 1) * Math.PI), RISS = [5, 17], weit = W.map((w, i) => 0.25 + 0.03 * Math.cos(w * 2) + (RISS.includes(i) ? -0.13 : (i % 2 ? 0.018 : -0.012) + (z() - 0.5) * 0.03)), hang = (w) => 0.075 * Math.cos(w - 1.35) + 0.03 * Math.cos(w * 2 + 0.6) + 0.018 * Math.sin(w * 5) - 0.02, nr = (w) => W.reduce((a, v, i) => (Math.abs(v - w) < Math.abs(W[a] - w) ? i : a), 0);
  const K0 = 0.062, form = (w, q, j) => { const i = nr(w), a = weit[i], h = hang(w); return [[a, K0 + h - 0.006], [a + 0.006, K0 + h + 0.008], [a * 0.5, K0 + h * 0.3 + 0.022], [0.0, K0 + 0.03], [-0.05 - 0.08 * Math.max(0, -Math.cos(w)), K0 - 0.008], [a * 0.5, K0 + h * 0.3 - 0.004]][j]; };
  T.netz('leder', (fern) => reifen(fern ? [1, 3, 4] : [0, 1, 2, 3, 4, 5], fern ? W.filter((_, i) => i % 3 === 0) : W, M, { form: fern ? (w, q) => form(w, q, q) : form, farbe: (w, j, o) => { const k = fern ? [1, 3, 4][(j + o) % 3] : (j + o) % 6; return k < 2 ? ASCHE : k > 2 ? FALTE : STOFF; } }));
  // Kegel: Ringe entlang der geknickten Spitze [Mitte, Halbmesser quer, längs, Neigung nach hinten, zur Seite]
  const Q = [[[0, 0.075, -0.052], 0.232, 0.304, 0, 0], [[0, 0.13, -0.056], 0.226, 0.3, 0.05, 0], [[0, 0.2, -0.068], 0.205, 0.278, 0.15, 0], [[0.005, 0.285, -0.095], 0.172, 0.236, 0.25, 0.05], [[0.015, 0.36, -0.125], 0.15, 0.18, 0.45, 0.1], [[0.03, 0.415, -0.17], 0.122, 0.128, 0.75, -0.1], [[0.02, 0.47, -0.2], 0.098, 0.1, 0.45, -0.5], [[-0.03, 0.535, -0.235], 0.085, 0.082, 0.35, -0.9], [[-0.1, 0.545, -0.27], 0.062, 0.06, 0.3, -1.6], [[-0.165, 0.5, -0.285], 0.036, 0.036, 0, -2.3], [[-0.19, 0.43, -0.28], 0, 0, 0, 0]];
  const kegel = (fern) => { const I = fern ? [0, 2, 4, 5, 7, 8, 10] : Q.map((_, i) => i), m = fern ? 6 : 12, E = I.map((i) => { const [p, a, b, kh, ks] = Q[i], t = i / 10; return a === 0 ? [p] : Array.from({ length: m }, (_, k) => { const w = (k / m) * TAU, f = (fern ? 1.06 : 1) + (i > 1 ? 0.075 : 0.015) * wirr(w, t) * (i % 2 ? 1 : -0.7); let v = [Math.sin(w) * a * f, 0, Math.cos(w) * b * f]; v = drehe(v, [1, 0, 0], -kh); v = drehe(v, [0, 0, 1], -ks); return plus(p, v); }); }); return new Netz().schlauch(E, (i, k) => mische(i % 2 ? SAUM : FALTE, STOFF, 0.35 + 0.4 * stufe(-0.6, 0.6, wirr((k / m) * TAU, I[i] / 10)))); }; T.netz('leder', kegel);
  // Kette mit Knochen
  const EI = lin(0x242228), DU = lin(0x0c0b0e), kette = (w) => ort(w, 0.022 + 0.004 * Math.sin(w * 9), 0.118 + 0.016 * Math.sin(w * 3 + 0.5));
  T.netz('eisen', (fern) => { const N = new Netz(), k = fern ? 6 : 12, L = Array.from({ length: k + 1 }, (_, i) => kette((i / k) * TAU)); return ast(N, L, 0.017, [EI, DU, EI], { n: k, ecken: 3, voll: 0, stumpf: EI, quer: [0, 1, 0] }); });
  const krempe = (w, a) => { const [, x, y, z] = [0, 1, 2, 3].map((j) => form(w, 0, j)), [p, q] = a < y[0] ? [z, y] : [y, x]; return p[1] + ((q[1] - p[1]) * (a - p[0])) / (q[0] - p[0]); };
  for (const [w, l, k] of [[58, 0.15, 14], [86, 0.12, -12], [-64, 0.16, -14], [-98, 0.12, 12], [140, 0.15, 12], [176, 0.17, -8], [-146, 0.14, -13]]) {
    const v = (w + k) * G, q = kette(w * G), ende = ort(v, 0.03 + l, krempe(v, 0.03 + l) + 0.012), B = [lin(0xb8a67e), lin(0x8a7654), lin(0xc8b890)];
    T.netz('knochen', (fern) => (fern && l < 0.145 ? null : ast(new Netz(), [plus(q, e(w * G), 0.004), plus(misch(q, ende, 0.5), [0, 0.012, 0]), ende], (t) => (fern ? 0.02 : t < 0.1 || t > 0.9 ? 0.022 : 0.013), B, { n: fern ? 1 : 3, ecken: fern ? 3 : 4, stumpf: B[2] })));
  }
  // Schädel vorn auf dem Band
  const p = [0, 0.165, 0.262], S = T.stueck({ art: 'knochen', k: 0.016, farbe: 0xb0a07c, wichtig: 1.5, fein: 0.0085, ao: 0.7, malen: (q, n, c) => grau(c, 0.5 + 0.5 * stufe(0.07, 0.17, q[1])) });
  S.dazu(K.ei(plus(p, [0, 0.018, 0]), [0.078, 0.072, 0.07])).dazu(K.ei(plus(p, [0, -0.058, 0.018]), [0.046, 0.034, 0.044])).wegPaar(K.ei(plus(p, [0.034, 0.002, 0.066]), [0.026, 0.023, 0.034]), 0.005, 0x080606).weg(K.ei(plus(p, [0, -0.034, 0.068]), [0.01, 0.014, 0.022]), 0.003, 0x080606); for (const x of [-0.022, 0, 0.022]) S.weg(K.kasten(plus(p, [x, -0.084, 0.055]), [0.0035, 0.016, 0.024], 0.001), 0.002, 0x080606);
  for (const s of [1, -1]) R.netzKuppel(plus(p, [0.034 * s, 0.001, 0.044]), [0.25 * s, 0, 1], 0.018, 0.013);
  // Fluchzeichen auf dem Stumpf
  for (const [w, i, y] of [[180, 1, 0.2], [90, 0, 0.21], [-90, 5, 0.21]]) { const [m, n] = kegel().auflegen([0, y, -0.074], e(w * G), 0.1); R.rune(i, plus(m, n, 0.001), n, 0.1, [0, 1, 0], 'leder', { dick: 0.17 }); }
  return [T, R];
}

// ---------- Schlächterhelm ----------
// Ein Topf aus schwarzem Eisen mit schrägen Sehschlitzen, hinter denen es rot glüht. Mund und Bart bleiben frei. Ein Kamm aus dicken Stacheln läuft
// von der Stirn bis in den Nacken, an den Schläfen stehen zwei Hauer ab, im Nacken glühen Schlitze; Rost und altes Blut am unteren Rand
function schlaechter() {
  const T = new Haube('party'), R = new Glut('partyGlut', T, [0xff3a14, 0xa80c02]), SP = [EISEN.tief, lin(0x3a3a42), lin(0x9a98a0)];
  const H = T.stueck({ art: 'eisen', k: 0.035, farbe: 0x19191e, wichtig: 1.5, fein: 0.011, ao: 0.7, malen: beide(wie(0x34343c, 0.3, 1, 0.6), flecken(0x46200f, 0.45, 0.6, 1.5), ([x, y, t], n, c) => mische(c, lin(0x4a0804), 0.75 * stufe(-0.07, -0.16, y + 0.03 * Math.sin(x * 60) + 0.02 * Math.sin(x * 23 + 1)) * stufe(0, 0.15, t))) });
  H.dazu(K.dreh([0, 0, -0.012], [[0, -0.2], [0.234, -0.2], [0.247, -0.06], [0.243, 0.06], [0.213, 0.17], [0.15, 0.255], [0.07, 0.298], [0, 0.306]], 0.012, { s: [1, 1.12] })).dazu(K.ei([0, 0.05, -0.15], [0.205, 0.2, 0.21]), { k: 0.06 }).dazu(K.ei([0, -0.03, 0.085], [0.2, 0.17, 0.245]), { k: 0.05 }).dazu(K.kap([-0.09, -0.13, -0.245], [0.09, -0.13, -0.245], 0.125), { k: 0.07 }).paar(K.kette([[0.1, -0.13, -0.24], [0.185, -0.13, -0.15], [0.205, -0.13, -0.03]], [0.118, 0.112, 0.1]), { k: 0.05 }).paar(K.ei([0.235, 0.0, -0.015], [0.088, 0.115, 0.11]), { k: 0.02 });
  H.weg(K.platte([0, 0, 0.35], [[-0.16, -0.6], [0.16, -0.6], [0.155, -0.18], [0.1, -0.112], [-0.1, -0.112], [-0.155, -0.18]], 0.56, 0.012), 0.012, 0x0c0b0e).weg(K.kasten([0, -0.62, 0], [1, 0.42, 1], 0.01), 0.012, 0x0c0b0e).dazu(K.kette([[0, 0.17, 0.235], [0, 0.03, 0.315], [0, -0.07, 0.345], [0, -0.165, 0.352]], [0.026, 0.03, 0.03, 0.012]), { k: 0.02 });
  H.dazu(K.kette([[0, 0.2, 0.225], [0, 0.285, 0.1], [0, 0.318, -0.03], [0, 0.285, -0.2], [0, 0.15, -0.335], [0, -0.03, -0.365], [0, -0.17, -0.335]], [0.03, 0.03, 0.03, 0.032, 0.034, 0.034, 0.03]), { k: 0.012 }); // Kamm
  const band = [0, 30, 62, 90, 118, 146].map((w) => treffer(H, [Math.sin(w * G), 0.088, Math.cos(w * G) - 0.04], [-Math.sin(w * G), 0, -Math.cos(w * G)]).p); H.paar(K.kette(band, [0.018, 0.016, 0.016, 0.016, 0.016, 0.016]), { k: 0.008 }); // Stirnreif
  for (const s of [1, -1]) for (const [w, y0, y1] of [[128, -0.13, 0.01], [146, -0.12, 0.025], [163, -0.11, 0.035]]) { // Schlitze im Nacken
    const L = [y0, (y0 + y1) / 2, y1].map((y) => treffer(H, [Math.sin(w * G) * s, y, Math.cos(w * G) - 0.04], [-Math.sin(w * G) * s, 0, -Math.cos(w * G)])); H.weg(K.kette(L.map((l) => l.p), [0.012, 0.014, 0.012]), 0.004, 0x030203); R.riss(L.map((l, i) => [plus(l.p, l.n, -0.0115), i === 1 ? 0.02 : 0.006]), L.map((l) => l.n), null, { h: 0.004, fern: 0.022 });
  }
  for (const s of [1, -1]) {
    const q = treffer(H, [0.085 * s, -0.026, 1], [0, 0, -1]), d = norm([1 * s, 0.34, -0.5 * s * q.n[0]]), L = [-0.052, -0.02, 0.022, 0.056].map((t) => plus(q.p, d, t)).map((p) => treffer(H, [p[0], p[1], 1], [0, 0, -1]));
    H.weg(K.kette(L.map((l) => l.p), [0.011, 0.017, 0.015, 0.008]), 0.004, 0x030203); R.riss(L.map((l, i) => [plus(l.p, l.n, -0.0135), [0.002, 0.021, 0.019, 0][i]]), L.map((l) => l.n), null, { h: 0.004, fern: 0.024, kalt: (t) => (t > 0.1 && t < 0.9 ? 0 : 1) });
    for (const [x, y] of [[0.1, -0.082], [0.128, -0.078], [0.156, -0.07]]) { const a = treffer(H, [x * s, y, 1], [0, 0, -1]).p, c = treffer(H, [x * 1.06 * s, y - 0.028, 1], [0, 0, -1]).p; if (a[2] > 0.1 && c[2] > 0.1) H.weg(K.kap(a, c, 0.006), 0.003, 0x030203); } // Atemlöcher
  }
  // Stacheln: [Winkel von vorn über den Scheitel, zur Seite, Länge, Dicke]
  for (const [a, seit, l, r] of [[38, 0, 0.13, 0.036], [64, 0, 0.19, 0.042], [91, 0, 0.23, 0.046], [119, 0, 0.21, 0.044], [147, 0, 0.17, 0.04], [173, 0, 0.12, 0.034], [62, 42, 0.1, 0.03], [62, -42, 0.1, 0.03], [100, 45, 0.13, 0.033], [100, -45, 0.13, 0.033], [140, 42, 0.11, 0.03], [140, -42, 0.11, 0.03], [92, 84, 0.22, 0.05], [92, -84, 0.22, 0.05]]) {
    const w = a * G, v = seit * G, d = [Math.sin(w) * Math.sin(v), Math.sin(w) * Math.cos(v), Math.cos(w)], q = treffer(H, plus([0, 0.02, -0.03], d, 0.9), d.map((x) => -x)), gross = Math.abs(seit) > 80, n = norm(plus(q.n, gross ? [0, 0.35, 0.1] : [0, 0.1, -0.3])), e = plus(plus(q.p, n, l), gross ? [0, l * 0.45, 0] : [0, 0, -l * 0.18]);
    T.netz('eisen', (fern) => (fern && !gross && seit ? null : ast(new Netz(), [plus(q.p, n, -0.014), plus(q.p, n, l * 0.5), e], r, SP, { n: fern ? 1 : 2, voll: 0.85, quer: Math.abs(n[2]) > 0.9 ? [1, 0, 0] : undefined })));
  }
  return [T, R];
}

// ---------- Leitwolf ----------
// Balg und Schädel eines Wolfs: Der Oberkiefer ragt über die Stirn, die Reißzähne hängen vor den Brauen, in den Höhlen steht kaltes Licht. Das Fell
// fällt als Mähne in den Nacken und deckt Dutt und Zopfansatz
function leitwolf() {
  const T = new Haube('propeller'), R = new Glut('propellerGlut', T, [0x3cb0ff, 0x0c3ea0]), z = zufall(17), DU = lin(0x0f0e11), MI = lin(0x1f1d22), HE = lin(0x4b4750);
  const H = T.stueck({ art: 'fell', k: 0.05, farbe: 0x171519, wichtig: 1.1, fein: 0.014, malen: wie(0x2b282f, 0.2, 1, 0.6) });
  H.dazu(K.ei([0, 0.02, -0.035], [0.243, 0.268, 0.285])).paar(K.ei([0.215, 0.0, -0.02], [0.105, 0.14, 0.14])).dazu(K.ei([0, 0.02, -0.17], [0.2, 0.215, 0.205])).weg(K.ei([0, -0.17, 0.29], [0.19, 0.24, 0.25]), 0.02, 0x0a090b).weg(K.kasten([0, -0.62, 0], [1, 0.42, 1], 0.01), 0.02);
  // Zotteln: [Winkel, Höhe, Länge, Dicke], je Seite; in der Mitte hinten einzelne
  const Z = [[78, 0.17, 0.15, 0.05], [112, 0.19, 0.17, 0.055], [148, 0.2, 0.18, 0.055], [66, 0.05, 0.15, 0.05], [96, 0.04, 0.18, 0.06], [128, 0.06, 0.2, 0.06], [162, 0.07, 0.21, 0.06], [62, -0.07, 0.15, 0.046], [84, -0.1, 0.19, 0.056], [112, -0.1, 0.22, 0.06], [144, -0.1, 0.24, 0.06]], zottel = (w, y, l, r) => {
    const a = w * G, q = treffer(H, [Math.sin(a), y, Math.cos(a) - 0.04], [-Math.sin(a), 0, -Math.cos(a)]), d = norm(plus(plus(plus(q.n, [0, -1, 0], 1.25), [0, 0, -1], 0.35), [z() - 0.5, 0, z() - 0.5], 0.5)), l2 = l * (0.9 + z() * 0.25);
    T.netz('fell', (fern) => (fern && y > 0.15 ? null : ast(new Netz(), [plus(q.p, q.n, -0.035), plus(plus(q.p, d, l2 * 0.45), q.n, 0.025), plus(q.p, d, l2)], r, [DU, MI, HE], { n: fern ? 1 : 2, ecken: fern ? 3 : 4, platt: [1.15, 0.6], voll: 0.75, quer: norm(kreuz(q.n, [0, 1, 0])) })));
  };
  for (const s of [1, -1]) for (const [w, y, l, r] of Z) zottel(w * s, y, l, r); zottel(180, 0.16, 0.2, 0.058); zottel(180, -0.03, 0.22, 0.06); zottel(178, -0.13, 0.25, 0.06);
  // Ohren, das rechte ist abgerissen
  for (const s of [1, -1]) { const d = norm([0.42 * s, 1, -0.2]), v = norm([0.5 * s, -0.05, 0.85]), u = norm(kreuz(d, v)), w = norm(kreuz(u, d)), p = [0.125 * s, 0.2, -0.085], l = 0.2; T.netz('fell', () => splitter((s > 0 ? [[0, 0.066, 0.066, 0.035], [0.45, 0.056, 0.05, 0.026], [1, 0, 0, 0]] : [[0, 0.066, 0.066, 0.035], [0.45, 0.05, 0.056, 0.026], [0.72, 0.012, 0.036, 0.014]]).map(([t, a, b, k]) => ({ p: plus(p, d, t * l), l: a, r: b, d: k, g: MI, s: DU })), u, w, undefined, false)); }
  // Schädel
  const S = T.stueck({ art: 'knochen', k: 0.03, farbe: 0xa8977a, wichtig: 1.6, fein: 0.009, ao: 0.8, malen: beide(([x, y, t], n, c) => grau(c, 0.5 + 0.5 * stufe(-0.6, 0.5, n[1])), wie(0xd0c09c, 0.35, 1, 0.55), flecken(0x3c2f24, 0.4, 0.55, 2)) });
  S.dazu(K.ei([0, 0.262, 0.015], [0.112, 0.08, 0.15])).dazu(K.kap([-0.07, 0.265, 0.115], [0.07, 0.265, 0.115], 0.045)).dazu(K.kette([[0, 0.25, 0.13], [0, 0.205, 0.27], [0, 0.155, 0.405]], [0.064, 0.05, 0.043])).paar(K.kap([0.06, 0.2, 0.12], [0.034, 0.137, 0.395], 0.034, 0.028)).paar(K.kap([0.085, 0.225, 0.13], [0.145, 0.235, -0.02], 0.026, 0.022));
  S.wegPaar(K.ei([0.088, 0.262, 0.158], [0.042, 0.036, 0.05]), 0.008, 0x0b0808).weg(K.ei([0, 0.17, 0.455], [0.03, 0.028, 0.045]), 0.006, 0x0b0808);
  for (const s of [1, -1]) {
    R.netzKuppel([0.084 * s, 0.262, 0.137], [0.62 * s, 0.05, 0.8], 0.023, 0.014);
    const ZA = [lin(0x8a7654), lin(0xd6c8a4), lin(0xeee2c4)];
    T.netz('knochen', (fern) => { const N = new Netz(); ast(N, [[0.038 * s, 0.14, 0.388], [0.044 * s, 0.075, 0.395], [0.036 * s, 0.01, 0.362]], 0.021, ZA, { n: fern ? 1 : 3, ecken: fern ? 3 : 4, voll: 0.7 }); if (!fern) { for (const [x, y, t, l] of [[0.012, 0.125, 0.425, 0.035], [0.05, 0.135, 0.33, 0.045], [0.06, 0.155, 0.27, 0.05], [0.072, 0.17, 0.205, 0.042]]) ast(N, [[x * s, y, t], [x * s, y - l, t - 0.006]], 0.015, ZA, { n: 1 }); } return N; });
  }
  // Rückgrat über dem Fell, zwischen den Wirbeln dasselbe Licht
  const WI = [[112, 0.15], [128, 0.145], [144, 0.13], [160, 0.115], [176, 0.1]], KN = [lin(0x6a5a42), lin(0xb6a684), lin(0xd8caa6)], am = (a) => treffer(H, plus([0, 0.02, -0.05], [0, Math.sin(a * G), Math.cos(a * G)], 0.9), [0, -Math.sin(a * G), -Math.cos(a * G)]);
  WI.forEach(([a, b], i) => {
    const q = am(a), t = norm(kreuz([1, 0, 0], q.n)), m = plus(q.p, q.n, 0.02);
    T.netz('knochen', (fern) => { const N = new Netz(); splitter((fern ? [[-0.5, 0, 0], [0, 0.03, 0.026], [0.5, 0, 0]] : [[-0.5, 0, 0], [-0.16, 0.021, 0.014], [0.16, 0.021, 0.014], [0.5, 0, 0]]).map(([x, l, d]) => ({ p: plus(plus(m, [1, 0, 0], x * b), q.n, -0.3 * b * Math.abs(x)), l: l * 1.15, r: l, d: d * 1.3, g: KN[2], s: KN[0] })), t, q.n, N); if (!fern) ast(N, [plus(m, q.n, -0.01), plus(plus(m, q.n, 0.055), t, t[1] > 0 ? -0.03 : 0.03)], 0.019, KN, { n: 1 }); return N; });
    if (i) { const k = am(a - 8); R.punkt(plus(k.p, k.n, 0.012), k.n, 0.026, 0.02, 0, 4); }
  });
  return [T, R];
}

// ---------- Rußschnabel ----------
// Schnabelmaske aus geschwärztem Leder mit runden Gläsern, hinter denen es schwefelgelb brennt, darüber ein breiter Hut. Zu viele
// Sprengungen aus der Nähe: Aus der Krempe hat die Glut Stücke gefressen und frisst noch weiter
function schnabel() {
  const T = new Haube('mushroom'), R = new Glut('mushroomGlut', T, [0xffc020, 0xc04c04]), M = [0.226, 0.298, -0.054], { ort } = kranz(M), FILZ = lin(0x0f0d10), RAND = lin(0x28242a), TIEF = lin(0x060507);
  const S = T.stueck({ art: 'leder', k: 0.03, farbe: 0x15100d, wichtig: 1.5, fein: 0.011, ao: 0.8, malen: beide(wie(0x33271e, 0.1, 0.95, 0.5), flecken(0x080606, 0.35, 0.5, 1.6)) });
  S.dazu(K.ei([0, -0.065, 0.045], [0.226, 0.25, 0.242])).dazu(K.kette([[0, -0.085, 0.2], [0, -0.1, 0.33], [0, -0.145, 0.46], [0, -0.225, 0.575], [0, -0.262, 0.6]], [0.112, 0.082, 0.054, 0.024, 0.008]), { k: 0.05 }).weg(K.kasten([0, -0.1, -0.5], [1, 1, 0.5], 0.01, { rot: [0.22, 0, 0] }), 0.01).weg(K.kasten([0, 0.62, 0], [1, 0.5, 1], 0.01), 0.01);
  const naht = [0.27, 0.33, 0.4, 0.47, 0.535, 0.585].map((t) => { const q = treffer(S, [0, 0.4, t + 0.09], norm([0, -1, -0.22])); return plus(q.p, q.n, 0.004); });
  T.stueck({ art: 'leder', k: 0.01, farbe: 0x4a3624, wichtig: 1.1, fein: 0.008 }).dazu(K.kette(naht, [0.012, 0.018, 0.017, 0.015, 0.012, 0.007])); // Naht auf dem Rücken des Schnabels
  for (const s of [1, -1]) {
    const q = treffer(S, [0.088 * s, -0.026, 1], [0, 0, -1]), n = norm(plus(q.n, [0, 0, 1], 0.5));
    T.stueck({ art: 'gold', k: 0.01, farbe: 0x3e2c1a, wichtig: 1.2, grat: 0, fein: 0.009 }).dazu(K.ring(plus(q.p, n, 0.002), 0.056, 0.0165, { dir: n })); R.netzKuppel(plus(q.p, n, 0.011), n, 0.046, 0.026, 7);
  }
  // Riemen um den Hinterkopf
  T.netz('leder', (fern) => (fern ? null : reifen([[0.0, 0.016], [0.014, 0.019], [0.014, 0.068], [0.0, 0.072]], [70, 95, 122, 150, 180, 210, 238, 265, 290].map((w) => w * G), [0.212, 0.248, -0.005], { offen: true, luecke: true, farbe: (w, j) => (j === 1 ? lin(0x1c140f) : lin(0x38281c)) })));
  // Hut: breite steife Krempe, aus der die Glut Stücke gefressen hat [Winkel, halbe Breite, wie tief], darauf ein flacher, eingedrückter Kopf
  const LOCH = [[142, 27, 0.66], [-112, 20, 0.5], [-172, 13, 0.34], [58, 15, 0.42]], frass = (w) => Math.max(...LOCH.map(([m, h, t]) => { const d = Math.abs(((w / G - m + 540) % 360) - 180) / h; return d < 1 ? t * Math.sqrt(1 - d * d) * (0.86 + 0.14 * Math.cos(d * 9)) : 0; }));
  const n = 32, W = Array.from({ length: n }, (_, i) => ((i / n) * 2 - 1) * Math.PI), weit = (w) => (0.215 - 0.03 * Math.max(0, Math.cos(w)) + 0.012 * Math.sin(w * 5 + 1)) * (1 - frass(w)), hang = (w) => 0.012 * Math.cos(w) - 0.03 * Math.cos(w) ** 2 + 0.018 * Math.sin(w * 3 + 0.7) + 0.012, Y = 0.1, auf = (w, a, h = 0) => ort(w, a, Y + 0.012 + (hang(w) * a) / 0.2 + h);
  T.netz('leder', (fern) => { const V = fern ? W.filter((_, i) => i % 4 === 0) : W; return reifen([0, 1, 2, 3], V, M, { offen: true, form: (w, q) => { const a = weit(w); return [[-0.045 - 0.08 * Math.max(0, -Math.cos(w)), Y - 0.014], [a, Y - 0.004 + (hang(w) * a) / 0.2], [a + 0.004, Y + 0.012 + (hang(w) * a) / 0.2], [0.0, Y + 0.02]][q]; }, farbe: (w, j, o) => { const k = j + o, f = frass(w); return k === 0 ? TIEF : k === 3 ? FILZ : mische(RAND, TIEF, f > 0 ? 0.9 : 0); } }); });
  const KP = [[0.012, 0.012], [-0.002, 0.04], [-0.006, 0.12], [-0.018, 0.185], [-0.045, 0.205], [-0.085, 0.196]], kopf = (w, j, fern) => [KP[j][0] + (fern ? 0.014 : 0) + 0.008 * Math.sin(w * 3 + j) * (j > 1 ? 1 : 0), Y + KP[j][1] + (j > 1 ? 0.014 * (j - 1) * Math.cos(w + 2.7) * 0.5 : 0)];
  T.netz('leder', (fern) => { const N = new Netz(), V = Array.from({ length: fern ? 8 : 16 }, (_, i, L = fern ? 8 : 16) => ((i / L) * 2 - 1) * Math.PI), I = fern ? [0, 3, 5] : [0, 1, 2, 3, 4, 5]; reifen(I, V, M, { offen: true, netz: N, form: (w, q) => kopf(w, q, fern), farbe: (w, j, o) => [TIEF, TIEF, FILZ, FILZ, RAND, TIEF][I[j + o]] }); const D = V.map((w) => ort(w, ...kopf(w, 5, fern))), c = D.reduce((a, p) => plus(a, p, 1 / D.length), [0, -0.03, 0]); D.forEach((p, i) => N.flaeche([c, p, D[(i + 1) % D.length]], TIEF, [0, 1, 0])); return N; });
  T.netz('leder', (fern) => (fern ? null : reifen([[0.002, Y + 0.042], [0.013, Y + 0.046], [0.01, Y + 0.088], [-0.006, Y + 0.092]], Array.from({ length: 12 }, (_, i) => ((i / 12) * 2 - 1) * Math.PI), M, { offen: true, farbe: (w, j) => (j === 1 ? lin(0x1e140e) : lin(0x4a3220)) })));
  T.netz('gold', (fern) => { // Schnalle
    if (fern) return null; const N = new Netz(), [, y, t] = ort(0, 0.014, Y + 0.067), q = Math.SQRT1_2;
    brocken(N, [[[0, 0, 1], t + 0.01, 'vorn'], [[0, 0, -1], 0.02 - t, null], [[1, 0, 0], 0.04, 'rand'], [[-1, 0, 0], 0.04, 'rand'], [[0, 1, 0], y + 0.036, 'rand'], [[0, -1, 0], 0.036 - y, 'rand'], [[q, q, 0], (y + 0.06) * q, 'rand'], [[-q, q, 0], (y + 0.06) * q, 'rand']], (p, n, a) => lin(a === 'vorn' ? 0x3a2a18 : 0x6a5030)); return N;
  });
  // Glut an den Rändern der Löcher
  for (const [m, h] of LOCH) { const k = h > 18 ? 7 : 5, L = Array.from({ length: k }, (_, i) => { const w = (m + h * 1.08 * ((i / (k - 1)) * 2 - 1)) * G, b = i % (k - 1) ? 0.026 + 0.014 * (i % 2) : 0; return [auf(w, weit(w) - b * 0.42, 0.004), b]; }); R.dran(AN, 'glut', () => streifen(L, [0, 1, 0], 0.002, (i) => (i % (k - 1) ? R.heiss : R.rand)).fertig()); }
  return [T, R];
}

// ---------- Schleimschlund ----------
// Ein Schleim, der den Kopf von oben verschlungen hat: Das Gesicht schaut aus seinem aufgerissenen Maul, ringsum spreizen sich Nadelzähne aus dem
// Zahnfleisch. Zwei böse Augen sitzen darüber, weitere schauen nach hinten. Auf dem Scheitel ein Kamm aus dunklen Stacheln, an den Seiten
// gespreizte Kiemen – daran erkennt man ihn von hinten –, und unten tropft es
function schlund() {
  const T = new Haube('slime'), R = new Glut('slimeGlut', T, [0xffe02a, 0xa06a02]), ZA = [lin(0x4a3a24), lin(0xb8a878), lin(0xe8dcb4)], HO = [lin(0x0a0e08), lin(0x141c0e), lin(0x5a6a34)];
  const lippe = (t) => { const a = (t - 0.5) * 2, w = a * 2.25; return [0.212 * Math.sin(w * 0.72) * (1 + 0.04 * Math.abs(a)), -0.15 + 0.29 * Math.cos(w * 0.72), 0.15 + 0.135 * Math.cos(w * 0.72) ** 0.8 * (Math.abs(a) < 1 ? 1 : 0)]; }, L = Array.from({ length: 11 }, (_, i) => lippe(0.03 + 0.94 * (i / 10)));
  const S = T.stueck({ art: 'haut', k: 0.05, farbe: 0x0d1508, wichtig: 1.4, fein: 0.012, ao: 0.7, malen: beide(wie(0x2a3e10, 0, 1, 0.7), unten(0x060a04, 0.05, -0.2, 0.7), flecken(0x1a0c16, 0.35, 0.6, 1.1)) });
  S.dazu(K.ei([0, 0.03, -0.03], [0.268, 0.285, 0.3])).dazu(K.ei([0, 0.05, -0.185], [0.215, 0.245, 0.215])).paar(K.ei([0.205, -0.04, 0], [0.11, 0.16, 0.18])).dazu(K.kette(L, L.map((_, i) => 0.05 + 0.014 * Math.sin((i / 10) * Math.PI))), { k: 0.04 });
  S.weg(K.ei([0, -0.15, 0.3], [0.17, 0.225, 0.27]), 0.02, 0x3a070c).weg(K.kasten([0, -0.62, 0], [1, 0.44, 1], 0.01), 0.03, 0x070c05);
  for (const [w, y0, y1, r] of [[116, 0.17, -0.06, 0.04], [143, 0.25, 0.02, 0.046], [168, 0.16, -0.12, 0.042], [-160, 0.26, 0.05, 0.046], [-134, 0.19, -0.09, 0.044], [-108, 0.22, 0.0, 0.04]]) { // was über den Rücken läuft
    const a = w * G, P = [0, 0.35, 0.7, 1].map((t) => { const y = y0 + (y1 - y0) * t, q = treffer(S, [Math.sin(a) * 0.9, y, Math.cos(a) * 0.9 - 0.06], [-Math.sin(a), 0, -Math.cos(a)]); return plus(q.p, q.n, 0.002); }); S.dazu(K.kette(P, [r * 0.5, r * 0.7, r * 0.8, r * 1.15]), { k: 0.014 });
  }
  for (const [w, l, r] of [[62, 0.13, 0.034], [88, 0.07, 0.03], [114, 0.16, 0.036], [150, 0.09, 0.032], [180, 0.18, 0.036], [-148, 0.11, 0.03], [-118, 0.07, 0.03], [-92, 0.15, 0.036], [-62, 0.08, 0.03]]) { const a = w * G, t = Math.cos(a) < 0 ? 0.33 : 0.2, p = [Math.sin(a) * 0.25, -0.13, Math.cos(a) * t - 0.03]; S.dazu(K.kap(p, plus(p, [0, -l, 0]), r * 1.25, r * 0.55), { k: 0.04 }).dazu(K.ei(plus(p, [0, -l, 0]), [r * 0.8, r * 1.1, r * 0.8]), { k: 0.02 }); }
  // Augen: [Richtung von der Mitte aus, Halbmesser, Lid]. Die Wölbung des Körpers darunter bleibt kleiner als das Auge
  for (const [d, r, lid] of [[[0.5, 0.66, 0.75], 0.056, 1], [[-0.5, 0.66, 0.75], 0.056, -1], [[0.02, 0.95, 0.5], 0.03, 0], [[0.5, 0.48, -0.9], 0.044, 0], [[-0.34, 0.2, -1], 0.058, 0], [[0.2, -0.06, -1], 0.033, 0], [[-0.8, 0.6, -0.5], 0.036, 0]]) {
    const q = treffer(S, plus([0, 0.02, -0.05], norm(d), 0.9), norm(d).map((v) => -v)), n = lid ? norm(plus(q.n, [0, -0.25, 0.25])) : q.n, x = norm(kreuz([0, 1, 0], n)), y = kreuz(n, x), m = plus(q.p, n, lid ? 0.004 : -0.004);
    if (lid) S.dazu(K.kette([plus(plus(m, x, -lid * r * 1.15), y, -r * 0.1), plus(plus(m, x, -lid * r * 0.5), y, r * 0.62), plus(plus(m, x, lid * r * 0.6), y, r * 1.12), plus(plus(m, x, lid * r * 1.3), y, r * 0.9)].map((p) => plus(p, n, r * 0.16)), [r * 0.36, r * 0.52, r * 0.52, r * 0.3]), { k: 0.03 });
    R.netzKuppel(m, n, r, r * 0.62, lid ? 6 : r > 0.05 ? 7 : 5); T.netz('auge', (fern) => (fern ? null : streifen([[plus(plus(m, y, r * 0.72), n, r * 0.36), 0], [plus(m, n, r * 0.62), r * 0.3], [plus(plus(m, y, -r * 0.72), n, r * 0.36), 0]], n, 0.007, () => lin(0x050603))));
  }
  for (const [a, l, r] of [[54, 0.11, 0.036], [77, 0.17, 0.044], [102, 0.22, 0.052], [130, 0.23, 0.052], [157, 0.2, 0.048], [183, 0.15, 0.04]]) { // Kamm; nach hinten hin richtet er sich auf
    const w = a * G, d = [0, Math.sin(w), Math.cos(w)], q = treffer(S, plus([0, 0.02, -0.05], d, 0.9), d.map((v) => -v)), n = norm(plus(q.n, a > 110 ? [0, 0.75, -0.1] : [0, 0.15, -0.35])); T.netz('panzer', (fern) => ast(new Netz(), [plus(q.p, n, -0.03), plus(q.p, n, l * 0.5), plus(plus(q.p, n, l), [0, 0, -l * 0.3])], r, HO, { n: fern ? 1 : 2, ecken: fern ? 3 : 4, voll: 0.8, quer: [1, 0, 0] }));
  }
  // Kiemen: auf jeder Seite ein Fächer aus Strahlen (Wurzel, Spitze), dazwischen eingerissene Haut; vorn wie hinten eine Fläche, zu den Rändern hin dünn
  const KI = [[[0.2, 0.2, -0.11], [0.4, 0.42, -0.2]], [[0.25, 0.1, -0.13], [0.53, 0.2, -0.25]], [[0.265, -0.01, -0.13], [0.52, -0.04, -0.25]], [[0.25, -0.11, -0.12], [0.4, -0.23, -0.2]]], HAUT = lin(0x4a0d1a), FUSS = lin(0x0d0809), SPITZE = lin(0x2e3018);
  for (const s of [1, -1]) T.netz('haut', (fern) => {
    const N = new Netz(), v = norm([0.3 * s, 0, 1]), at = ([x, y, z], d) => plus([x * s, y, z], v, d), I = fern ? [0, 1, 3] : [0, 1, 2, 3];
    for (let i = 0; i < I.length - 1; i++) { const [[a, p], [b, q]] = [I[i], I[i + 1]].map((j) => [KI[j][0], misch(...KI[j], s > 0 ? 1 : [0.94, 1.06, 0.8, 1.04][j])]), k = misch(misch(a, b, 0.5), misch(p, q, 0.5), 0.53), aus = [s, 0, -0.3];
      for (const [d, n] of [[1, v], [-1, v.map((x) => -x)]]) { const A = at(a, 0.02 * d), B = at(b, 0.02 * d), M = at(k, 0.005 * d); N.flaeche([A, at(p, 0), M], [FUSS, SPITZE, HAUT], n).flaeche([A, M, B], [FUSS, HAUT, FUSS], n).flaeche([B, M, at(q, 0)], [FUSS, HAUT, SPITZE], n); }
      N.flaeche([at(p, 0), at(k, 0.005), at(k, -0.005)], [SPITZE, HAUT, HAUT], aus).flaeche([at(q, 0), at(k, 0.005), at(k, -0.005)], [SPITZE, HAUT, HAUT], aus);
      if (i === 0) N.flaeche([at(a, 0.02), at(a, -0.02), at(p, 0)], [FUSS, FUSS, SPITZE], [0, 1, 0]); if (i === I.length - 2) N.flaeche([at(b, 0.02), at(b, -0.02), at(q, 0)], [FUSS, FUSS, SPITZE], [0, -1, 0]);
    }
    return N;
  });
  // Nadelzähne: wo an der Lippe, Länge, Dicke; sie spreizen sich nach vorn
  for (const [t, l, r] of [[0.04, 0.095, 0.026], [0.15, 0.075, 0.024], [0.26, 0.07, 0.026], [0.365, 0.08, 0.027], [0.46, 0.055, 0.021], [0.55, 0.06, 0.022], [0.645, 0.085, 0.027], [0.75, 0.07, 0.025], [0.855, 0.08, 0.025], [0.96, 0.1, 0.026]]) {
    const p = lippe(t), innen = norm([-p[0], -0.12 - p[1] * 1.1, 0]), n = norm(plus(innen, [0, 0, 1], 0.95)), q = plus(plus(p, innen, 0.022), [0, 0, 0.022]); T.netz('knochen', (fern) => (fern && l < 0.065 ? null : ast(new Netz(), [plus(q, n, -0.02), plus(plus(q, n, l * 0.5), [0, 0, 0.01]), plus(plus(q, n, l), innen, l * 0.28)], r, ZA, { n: fern ? 1 : 2, ecken: fern ? 3 : 4, voll: 0.8 })));
  }
  return [T, R];
}

export const KOPF = {};
for (const [n, bau] of Object.entries({ crown: krone, devil: hoerner, flowers: geweih, halo: schein, tophat: steinhaupt, witch: fluchhut, party: schlaechter, propeller: leitwolf, mushroom: schnabel, slime: schlund })) { KOPF[n] = () => bau()[0]; KOPF[n + 'Glut'] = () => bau()[1]; }
