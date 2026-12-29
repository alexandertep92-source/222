'use strict';
// Rechenhilfen: fester Zufall, Rauschen, Abstandsfelder, Hüllen aus Abstandsfunktionen, Kurven.
const TAU = Math.PI * 2;
const klemm = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const misch = (a, b, k) => a + (b - a) * k;
const lin = (a, b, x) => klemm((x - a) / (b - a));
const stufe = (a, b, x) => { const k = lin(a, b, x); return k * k * (3 - 2 * k); };
const weich = (k) => { k = klemm(k); return k * k * k * (k * (k * 6 - 15) + 10); };
const aus = (k, p = 3) => 1 - Math.pow(1 - klemm(k), p);
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

function Zufall(s) {
  return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };

// Stützstellen [[t, wert | [werte]], …], dazwischen weich (Catmull-Rom über die Zeit)
function kurve(P, t) {
  const n = P.length, feld = Array.isArray(P[0][1]);
  if (t <= P[0][0]) return feld ? P[0][1].slice() : P[0][1];
  if (t >= P[n - 1][0]) return feld ? P[n - 1][1].slice() : P[n - 1][1];
  let i = 0; while (t > P[i + 1][0]) i++;
  const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n - 1, i + 2)], h = c[0] - b[0], k = (t - b[0]) / h;
  const h00 = (1 + 2 * k) * (1 - k) * (1 - k), h10 = k * (1 - k) * (1 - k), h01 = k * k * (3 - 2 * k), h11 = k * k * (k - 1);
  const f = (A, B, C, D) => {
    const m0 = i === 0 ? 0 : (C - A) / (c[0] - a[0]) * h, m1 = i + 2 >= n ? 0 : (D - B) / (d[0] - b[0]) * h;
    return h00 * B + h10 * m0 + h01 * C + h11 * m1;
  };
  return feld ? b[1].map((_, j) => f(a[1][j], b[1][j], c[1][j], d[1][j])) : f(a[1], b[1], c[1], d[1]);
}

// --- Rauschen (kachelbar mit Periode P) ---
const PERM = (() => { const r = Zufall(9173), p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { const j = (r() * (i + 1)) | 0; [p[i], p[j]] = [p[j], p[i]]; } return new Uint8Array([...p, ...p]); })();
const grad3 = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : (h === 12 || h === 14 ? x : z); return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
function perlin(x, y, z, P = 256) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), fx = x - X, fy = y - Y, fz = z - Z;
  const X0 = ((X % P) + P) % P, X1 = (X0 + 1) % P, Y0 = ((Y % P) + P) % P, Y1 = (Y0 + 1) % P, Z0 = ((Z % P) + P) % P, Z1 = (Z0 + 1) % P;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10), w = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const h = (a, b, c) => PERM[PERM[PERM[a] + b] + c];
  const a = misch(misch(grad3(h(X0, Y0, Z0), fx, fy, fz), grad3(h(X1, Y0, Z0), fx - 1, fy, fz), u), misch(grad3(h(X0, Y1, Z0), fx, fy - 1, fz), grad3(h(X1, Y1, Z0), fx - 1, fy - 1, fz), u), v);
  const b = misch(misch(grad3(h(X0, Y0, Z1), fx, fy, fz - 1), grad3(h(X1, Y0, Z1), fx - 1, fy, fz - 1), u), misch(grad3(h(X0, Y1, Z1), fx, fy - 1, fz - 1), grad3(h(X1, Y1, Z1), fx - 1, fy - 1, fz - 1), u), v);
  return misch(a, b, w);
}
function fbm(x, y, z, okt = 4, P = 0) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < okt; i++) { s += a * perlin(x * f + i * 17 * (P ? 0 : 1), y * f, z * f, P ? P * f : 256); f *= 2; a *= 0.5; } return s; }
function grat(x, y, z, okt = 4) { let s = 0, a = 0.5, f = 1; for (let i = 0; i < okt; i++) { const n = 1 - Math.abs(perlin(x * f + i * 31, y * f, z * f)) * 2; s += a * n * n; f *= 2.03; a *= 0.5; } return s; }
function zellen(x, y, z, P, saat) { // Abstand zum nächsten Zellpunkt, kachelbar
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
  for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) {
    const a = (((X + i) % P) + P) % P, b = (((Y + j) % P) + P) % P, c = (((Z + k) % P) + P) % P;
    const h = PERM[PERM[PERM[(a + saat) & 255] + b] + c], h2 = PERM[(h + 71) & 255], h3 = PERM[(h2 + 137) & 255];
    const dx = X + i + h / 255 - x, dy = Y + j + h2 / 255 - y, dz = Z + k + h3 / 255 - z, d = dx * dx + dy * dy + dz * dz;
    if (d < m) m = d;
  }
  return Math.sqrt(m);
}

const Rausch = {
  bauen() {
    // 2D: R grobes, G feineres Rauschen, B Zellen, A Körnung; kachelbar, mit Stufenbildern
    let n = 512, d = new Uint8Array(n * n * 4); const z = Zufall(77);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const i = (y * n + x) * 4, u = x / n, v = y / n;
      d[i] = 255 * klemm(0.5 + 0.85 * fbm(u * 4, v * 4, 0.37, 6, 4)); d[i + 1] = 255 * klemm(0.5 + 0.85 * fbm(u * 12, v * 12, 3.7, 5, 12));
      d[i + 2] = 255 * klemm(1 - zellen(u * 16, v * 16, 0.5, 16, 5)); d[i + 3] = 255 * z();
    }
    const t = this.t2 = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    // Normalen aus R+G: xy = Steigung, z = Höhe
    const N = new Uint8Array(n * n * 4), H = (x, y) => { const i = (((y + n) % n) * n + ((x + n) % n)) * 4; return d[i] * 0.7 + d[i + 1] * 0.3; };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; N[i] = klemm(128 + (H(x + 1, y) - H(x - 1, y)) * 5, 0, 255); N[i + 1] = klemm(128 + (H(x, y + 1) - H(x, y - 1)) * 5, 0, 255); N[i + 2] = H(x, y); N[i + 3] = d[i + 2]; }
    const tn = this.tN = new THREE.DataTexture(N, n, n); tn.wrapS = tn.wrapT = THREE.RepeatWrapping; tn.magFilter = THREE.LinearFilter; tn.minFilter = THREE.LinearMipmapLinearFilter; tn.generateMipmaps = true; tn.needsUpdate = true;
    // 3D: R grobes Rauschen, G Ballen (umgekehrte Zellen), B feine Ballen, A feines Rauschen
    n = 88; const D = new Uint8Array(n * n * n * 4);
    for (let k = 0, i = 0; k < n; k++) for (let j = 0; j < n; j++) for (let l = 0; l < n; l++, i += 4) {
      const x = l / n, y = j / n, w = k / n;
      D[i] = 255 * klemm(0.5 + 0.9 * fbm(x * 4, y * 4, w * 4, 4, 4));
      const a = 1 - zellen(x * 5, y * 5, w * 5, 5, 3), b = 1 - zellen(x * 10, y * 10, w * 10, 10, 9), c = 1 - zellen(x * 20, y * 20, w * 20, 20, 21);
      D[i + 1] = 255 * klemm(a * 0.6 + b * 0.28 + c * 0.12); D[i + 2] = 255 * klemm(b * 0.65 + c * 0.35);
      D[i + 3] = 255 * klemm(0.5 + 0.9 * fbm(x * 11, y * 11, w * 11, 3, 11));
    }
    const t3 = this.t3 = new THREE.Data3DTexture(D, n, n, n); t3.format = THREE.RGBAFormat; t3.minFilter = t3.magFilter = THREE.LinearFilter; t3.wrapS = t3.wrapT = t3.wrapR = THREE.RepeatWrapping; t3.needsUpdate = true;
  },
};

// Genauer Abstand zum nächsten Feld mit Wert 0 (Felzenszwalb/Huttenlocher)
function abstand(maske, w, h) {
  const INF = 1e12, g = new Float64Array(w * h), n = Math.max(w, h), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let i = 0; i < w * h; i++) g[i] = maske[i] ? INF : 0;
  const eins = (m) => {
    let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
    for (let q = 1; q < m; q++) { let s; do { const r = v[k]; s = ((f[q] + q * q) - (f[r] + r * r)) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = INF; }
    k = 0; for (let q = 0; q < m; q++) { while (z[k + 1] < q) k++; const r = v[k]; d[q] = (q - r) * (q - r) + f[r]; }
  };
  for (let x = 0; x < w; x++) { for (let y = 0; y < h; y++) f[y] = g[y * w + x]; eins(h); for (let y = 0; y < h; y++) g[y * w + x] = d[y]; }
  for (let y = 0; y < h; y++) { for (let x = 0; x < w; x++) f[x] = g[y * w + x]; eins(w); for (let x = 0; x < w; x++) g[y * w + x] = Math.sqrt(d[x]); }
  return g;
}

// Oberfläche aus einer Abstandsfunktion (Surface Nets), Normalen aus dem Gefälle
function huelle(f, mn, mx, s, lip = 1.2) {
  const nx = Math.ceil((mx[0] - mn[0]) / s) + 1, ny = Math.ceil((mx[1] - mn[1]) / s) + 1, nz = Math.ceil((mx[2] - mn[2]) / s) + 1, D = new Float32Array(nx * ny * nz), B = 6, rad = B * s * 0.87 * lip;
  for (let c = 0; c < nz; c += B) for (let b = 0; b < ny; b += B) for (let a = 0; a < nx; a += B) {
    const m = f(mn[0] + (a + B / 2) * s, mn[1] + (b + B / 2) * s, mn[2] + (c + B / 2) * s), fern = Math.abs(m) > rad;
    for (let k = c; k < Math.min(nz, c + B); k++) for (let j = b; j < Math.min(ny, b + B); j++) for (let i = a; i < Math.min(nx, a + B); i++) D[(k * ny + j) * nx + i] = fern ? m : f(mn[0] + i * s, mn[1] + j * s, mn[2] + k * s);
  }
  const V = new Int32Array(nx * ny * nz).fill(-1), P = [], I = [], id = (i, j, k) => (k * ny + j) * nx + i;
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = id(i, j, k), e = [D[o], D[o + 1], D[o + nx], D[o + nx + 1], D[o + nx * ny], D[o + nx * ny + 1], D[o + nx * ny + nx], D[o + nx * ny + nx + 1]];
    let neg = 0; for (const x of e) if (x < 0) neg++; if (!neg || neg === 8) continue;
    let X = 0, Y = 0, Z = 0, n = 0;
    const kante = (a, b) => { if ((e[a] < 0) === (e[b] < 0)) return; const t = e[a] / (e[a] - e[b]); X += (a & 1) + ((b & 1) - (a & 1)) * t; Y += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; Z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; n++; };
    kante(0, 1); kante(2, 3); kante(4, 5); kante(6, 7); kante(0, 2); kante(1, 3); kante(4, 6); kante(5, 7); kante(0, 4); kante(1, 5); kante(2, 6); kante(3, 7);
    V[o] = P.length / 3; P.push(mn[0] + (i + X / n) * s, mn[1] + (j + Y / n) * s, mn[2] + (k + Z / n) * s);
  }
  const vier = (a, b, c, d, um) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (um) I.push(a, c, b, a, d, c); else I.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = id(i, j, k), n = D[o] < 0;
    if (n !== (D[o + 1] < 0)) vier(V[id(i, j - 1, k - 1)], V[id(i, j, k - 1)], V[o], V[id(i, j - 1, k)], !n);
    if (n !== (D[o + nx] < 0)) vier(V[id(i - 1, j, k - 1)], V[id(i - 1, j, k)], V[o], V[id(i, j, k - 1)], !n);
    if (n !== (D[o + nx * ny] < 0)) vier(V[id(i - 1, j - 1, k)], V[id(i, j - 1, k)], V[o], V[id(i - 1, j, k)], !n);
  }
  const N = new Float32Array(P.length), h = s * 0.6;
  for (let i = 0; i < P.length; i += 3) {
    const x = P[i], y = P[i + 1], z = P[i + 2]; let a = f(x + h, y, z) - f(x - h, y, z), b = f(x, y + h, z) - f(x, y - h, z), c = f(x, y, z + h) - f(x, y, z - h); const l = Math.hypot(a, b, c) || 1;
    N[i] = a / l; N[i + 1] = b / l; N[i + 2] = c / l;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setIndex(I);
  return g;
}
// Bausteine für Abstandsfunktionen
const rund = (a, b, k) => { const h = klemm(0.5 + 0.5 * (b - a) / k); return misch(b, a, h) - k * h * (1 - h); };
const kugel = (x, y, z, c, r) => Math.hypot(x - c[0], y - c[1], z - c[2]) - r;
const ei = (x, y, z, c, r) => { const a = (x - c[0]) / r[0], b = (y - c[1]) / r[1], d = (z - c[2]) / r[2], k = Math.hypot(a, b, d), l = Math.hypot(a / r[0], b / r[1], d / r[2]); return l < 1e-9 ? -Math.min(...r) : k * (k - 1) / l; };
const stab = (x, y, z, a, b, r0, r1 = r0) => { const p = x - a[0], q = y - a[1], r = z - a[2], u = b[0] - a[0], v = b[1] - a[1], w = b[2] - a[2], h = klemm((p * u + q * v + r * w) / (u * u + v * v + w * w)); return Math.hypot(p - u * h, q - v * h, r - w * h) - misch(r0, r1, h); };

// Geometrien zu einer zusammenlegen (gleiche Merkmale)
function zusammen(L) {
  const g = new THREE.BufferGeometry(), namen = Object.keys(L[0].attributes); let n = 0; const I = [];
  for (const a of L) { const m = a.attributes.position.count; if (a.index) for (const i of a.index.array) I.push(i + n); else for (let i = 0; i < m; i++) I.push(i + n); n += m; }
  for (const k of namen) { const s = L[0].attributes[k].itemSize, F = new Float32Array(n * s); let o = 0; for (const a of L) { F.set(a.attributes[k].array, o); o += a.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(F, s)); }
  g.setIndex(I); return g;
}
