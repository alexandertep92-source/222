'use strict';
// Arschhero – Oberflächen (Grafikstufen Mittel und Hoch): Rauschen, Relief, Rauheit, Durchlicht.
//
// 1) Rausch-Textur: beim Start einmal berechnet, nahtlos kachelbar, neun Lagen (Gras, Erde, Laub, Schnee, Fels,
//    Holz, Stoff, Blech, Wolken) mit je vier Kanälen: R/G Steigung des Reliefs (daraus entsteht das Normal
//    Mapping), B Helligkeit, A Abweichung der Rauheit bzw. Zufallswert je Blatt/Korn. Mit Mipmaps: In der Ferne
//    mittelt sich das Relief zu „flach“ und die Helligkeit zu „neutral“ – nichts flimmert, und die Farben der
//    Welt bleiben im Mittel genau so, wie sie die Karte vorgibt.
// 2) Arten: Jede Ecke eines Modells trägt eine Nummer (aArt), die Tabelle SURF_ARTEN sagt, was das ist: Lage,
//    Größe, Relief, Rauheit, Metall, Farbspiel, Durchlicht. Bestimmt wird die Art auf der CPU aus der Farbe
//    (Requisiten) bzw. aus dem Farbfeld der Palette (Figuren) – im Bild kostet das nichts.
// 3) Relief ohne UVs: Jedes Dreieck projiziert die Textur entlang seiner Hauptrichtung (aus den Ableitungen der
//    Ruhelage). Requisiten rechnen in Weltkoordinaten, Figuren in der Ruhelage ihres Modells – nichts schwimmt.
// 4) Himmel als Umgebung: Glanz spiegelt Himmelsverlauf, Horizont und Boden der Karte. Das ist eine kleine
//    Formel statt einer Umgebungskarte (keine Textur, kein Speicher, beim Kartenwechsel nur neue Werte).
// 5) Durchlicht (Subsurface Scattering): Licht läuft weich um die Schattenkante (je Farbkanal verschieden weit –
//    Haut rötlich, Schnee bläulich) und scheint im Gegenlicht durch Blätter, Gras, Pilze, Kürbisse und Gelee.
//    Der Schatten anderer Dinge dämpft es mit.
// 6) Randlicht (Fresnel): Kanten, an denen der Blick streift, fangen Licht – kräftig auf der Seite zur Sonne und im
//    Gegenlicht, schwach vom Himmel, in der Farbe der Karte, im Schatten gedämpft. Helden und Bosse deutlich,
//    Gegner etwas weniger, Truhen, Beute und Requisiten dezent (ersetzt das feste Randlicht aus gfx.js).
//
// Auf Niedrig (oder ohne WebGL2) ist alles aus: Surf.on = false, die Materialien bleiben unverändert.

const Surf = {
  on: false,      // Mittel/Hoch mit WebGL2
  fine: false,    // Hoch: bei schrägem Blick schärfer gefiltert, Moos bzw. Schnee auf Fels und Mauern
  tex: null, ms: 0, ready: false,
  init() {
    const r = W.renderer;
    this.on = GFX.hq && !!r && r.capabilities.isWebGL2 && r.capabilities.maxVaryings >= 15;
    this.fine = this.on && Settings.quality === 'high';
    if (!this.on) return;
    this.tex = SURF_U.uRausch.value = surfTexture();
    for (const k in GEO) this.kanten(GEO[k]); // Grundformen, aus denen die Bosse gebaut sind
  },
};

// ---------- Rausch-Textur ----------
const SURF_LAGEN = ['gras', 'erde', 'laub', 'schnee', 'fels', 'holz', 'stoff', 'blech', 'wolken'];
const SURF_N = 256; // Kantenlänge einer Lage (Zweierpotenz)

// Die Textur gibt es sofort, zuerst „neutral“ (flach, mittlere Helligkeit). Das Rauschen rechnet ein
// Hintergrund-Thread, während der Hauptthread die Welt baut; geht das nicht, wird gleich hier gerechnet.
function surfTexture() {
  const data = new Uint8Array(SURF_NN * 4 * SURF_LAGEN.length).fill(128);
  const t = new THREE.DataArrayTexture(data, SURF_N, SURF_N, SURF_LAGEN.length);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = Surf.fine ? Math.min(2, W.maxAniso || 1) : 1;
  t.needsUpdate = true;
  const fill = (d, ms) => { if (Surf.ready) return; Surf.ready = true; Surf.ms = Math.round(ms); data.set(d); t.needsUpdate = true; };
  const here = () => { if (Surf.ready) return; const t0 = performance.now(); const d = surfNoise(); fill(d, performance.now() - t0); };
  try {
    const src = `'use strict'; const TAU = Math.PI * 2, SURF_LAGEN = ${JSON.stringify(SURF_LAGEN)}, SURF_N = ${SURF_N}, SURF_M = SURF_N - 1, SURF_NN = SURF_N * SURF_N, _surfSpline = {};\n`
      + [mulberry32, surfSpline, surfOctave, surfFbm, surfAdd, surfCells, surfChannel, surfWrite, surfBlades, surfLeaves, surfPebbles, surfNoise].join('\n')
      + '\nconst t0 = performance.now(), d = surfNoise(); postMessage({ d, ms: performance.now() - t0 }, [d.buffer]);';
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    w.onmessage = (ev) => { w.terminate(); fill(ev.data.d, ev.data.ms); };
    w.onerror = (ev) => { if (ev && ev.preventDefault) ev.preventDefault(); w.terminate(); here(); };
  } catch (_) { here(); }
  return t;
}

// Bausteine der Lagen (N × N Texel, alles läuft am Rand herum): Oktaven aus glattem Zufallsrauschen, Zellen und
// gemalte Formen. Bewusst kleine Funktionen mit festen Feldern: Sie laufen nur einmal beim Start und müssen
// schon beim ersten Durchgang schnell sein (zusammen rund 60–100 ms auf einem mittleren Rechner).
const SURF_M = SURF_N - 1, SURF_NN = SURF_N * SURF_N;
const _surfSpline = {};
// Kubische B-Spline-Gewichte und Gitterstellen für p Zellen auf N Texel
function surfSpline(p) {
  if (_surfSpline[p]) return _surfSpline[p];
  const N = SURF_N, ix = new Uint16Array(N * 4), w = new Float32Array(N * 4);
  for (let x = 0; x < N; x++) {
    const f = (x * p) / N, i = Math.floor(f), t = f - i, t2 = t * t, t3 = t2 * t, o = x * 4;
    w[o] = (1 - 3 * t + 3 * t2 - t3) / 6; w[o + 1] = (4 - 6 * t2 + 3 * t3) / 6; w[o + 2] = (1 + 3 * t + 3 * t2 - 3 * t3) / 6; w[o + 3] = t3 / 6;
    for (let k = 0; k < 4; k++) ix[o + k] = (i - 1 + k + p) % p;
  }
  return (_surfSpline[p] = { ix, w });
}
// addiert eine Oktave (px × py Zufallswerte, dazwischen glatt) mal amp auf out
function surfOctave(out, px, py, amp, rng) {
  const N = SURF_N, X = surfSpline(px), Y = surfSpline(py), xi = X.ix, xw = X.w, yi = Y.ix, yw = Y.w;
  const L = new Float32Array(px * py), row = new Float32Array(px);
  for (let i = 0; i < L.length; i++) L[i] = (rng() * 2 - 1) * amp * 2;
  for (let y = 0; y < N; y++) {
    const o = y * 4, a = yi[o] * px, b = yi[o + 1] * px, c = yi[o + 2] * px, d = yi[o + 3] * px;
    const wa = yw[o], wb = yw[o + 1], wc = yw[o + 2], wd = yw[o + 3], q = y * N;
    for (let i = 0; i < px; i++) row[i] = L[a + i] * wa + L[b + i] * wb + L[c + i] * wc + L[d + i] * wd;
    for (let x = 0, k = 0; x < N; x++, k += 4) out[q + x] += row[xi[k]] * xw[k] + row[xi[k + 1]] * xw[k + 1] + row[xi[k + 2]] * xw[k + 2] + row[xi[k + 3]] * xw[k + 3];
  }
}
function surfFbm(p0, n, gain, rng) {
  const f = new Float32Array(SURF_NN);
  for (let i = 0, p = p0, a = 1; i < n; i++, p *= 2, a *= gain) surfOctave(f, p, p, a, rng);
  return f;
}
// addiert ein fertiges Feld verschoben (und auf Wunsch gestürzt) – so liefern drei Grundfelder viele verschiedene
function surfAdd(out, f, amp, ox, oy, flip) {
  const N = SURF_N, M = SURF_M;
  for (let y = 0; y < N; y++) {
    const r = y * N, v = (y + oy) & M;
    if (flip) for (let x = 0; x < N; x++) out[r + x] += f[((x + ox) & M) * N + v] * amp;
    else { const q = v * N; for (let x = 0; x < N; x++) out[r + x] += f[q + ((x + ox) & M)] * amp; }
  }
}
// c × c Zellen mit je einem Zufallspunkt: f1 Abstand zum nächsten, f2 zum zweitnächsten (in Zellen), id Nummer
function surfCells(c, jitter, rng, f1, f2, id) {
  const N = SURF_N, k = c / N, px = new Float32Array(c * c), py = new Float32Array(c * c), qx = new Float32Array(9), qy = new Float32Array(9), qi = new Uint16Array(9);
  for (let i = 0; i < c * c; i++) { px[i] = 0.5 + (rng() - 0.5) * jitter; py[i] = 0.5 + (rng() - 0.5) * jitter; }
  for (let cy = 0; cy < c; cy++) {
    const y0 = Math.ceil(cy / k), y1 = Math.min(N, Math.ceil((cy + 1) / k));
    for (let cx = 0; cx < c; cx++) {
      const x0 = Math.ceil(cx / k), x1 = Math.min(N, Math.ceil((cx + 1) / k));
      for (let j = 0, n = 0; j < 3; j++) for (let i = 0; i < 3; i++, n++) { const g = ((cy + j - 1 + c) % c) * c + ((cx + i - 1 + c) % c); qx[n] = cx + i - 1 + px[g]; qy[n] = cy + j - 1 + py[g]; qi[n] = g; }
      for (let y = y0; y < y1; y++) {
        const v = y * k;
        for (let x = x0, o = y * N + x0; x < x1; x++, o++) {
          const u = x * k;
          let d1 = 9, d2 = 9, b = 0;
          for (let n = 0; n < 9; n++) { const dx = qx[n] - u, dy = qy[n] - v, d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; b = n; } else if (d < d2) d2 = d; }
          f1[o] = Math.sqrt(d1); f2[o] = Math.sqrt(d2); id[o] = qi[b];
        }
      }
    }
  }
}
// Feld auf Mittelwert m und Streuung s bringen und als Bytes in Kanal ch der Lage schreiben
function surfChannel(data, lage, ch, f, m, s) {
  let a = 0, q = 0;
  for (let i = 0; i < SURF_NN; i++) { const v = f[i]; a += v; q += v * v; }
  a /= SURF_NN;
  const k = (s / Math.max(1e-6, Math.sqrt(Math.max(0, q / SURF_NN - a * a)))) * 255, z = m * 255 + 0.5 - a * k;
  for (let i = 0, o = lage * SURF_NN * 4 + ch; i < SURF_NN; i++, o += 4) { const v = f[i] * k + z; data[o] = v < 0 ? 0 : v > 255 ? 255 : v; }
}
// Lage schreiben: Steigung der Höhe H (mittlere Steilheit 0,2), Helligkeit B, Zusatz A (sA = 0: A steht schon auf 0…1)
function surfWrite(data, lage, H, B, sB, A, sA) {
  const N = SURF_N, M = SURF_M;
  let q = 0;
  for (let y = 0; y < N; y += 2) { const u = ((y - 1) & M) * N, d = ((y + 1) & M) * N, r = y * N; for (let x = 0; x < N; x += 2) { const gx = H[r + ((x + 1) & M)] - H[r + ((x - 1) & M)], gy = H[d + x] - H[u + x]; q += gx * gx + gy * gy; } }
  const k = (0.1 / Math.max(1e-6, Math.sqrt(q / (SURF_NN / 4) / 2))) * 255;
  for (let y = 0, o = lage * SURF_NN * 4; y < N; y++) {
    const u = ((y - 1) & M) * N, d = ((y + 1) & M) * N, r = y * N;
    for (let x = 0; x < N; x++, o += 4) {
      const gx = (H[r + ((x + 1) & M)] - H[r + ((x - 1) & M)]) * k + 128, gy = (H[d + x] - H[u + x]) * k + 128;
      data[o] = gx < 0 ? 0 : gx > 255 ? 255 : gx; data[o + 1] = gy < 0 ? 0 : gy > 255 ? 255 : gy;
    }
  }
  surfChannel(data, lage, 2, B, 0.5, sB);
  if (sA) surfChannel(data, lage, 3, A, 0.5, sA); else for (let i = 0, o = lage * SURF_NN * 4 + 3; i < SURF_NN; i++, o += 4) data[o] = A[i] * 255;
}
// Büschel aus aufgefächerten Halmen: unten dunkel, Spitzen hell; spätere liegen oben
function surfBlades(H, B, tufts, rng) {
  const N = SURF_N, M = SURF_M;
  for (let i = 0; i < tufts; i++) {
    const bx = rng() * N, by = rng() * N, n = 4 + ((rng() * 4) | 0), t = rng() * 0.35;
    for (let k = 0; k < n; k++) {
      const a = (rng() - 0.5) * 2.3, len = 12 + rng() * 14, wd = 1.5 + rng() * 1.1, sx = Math.sin(a), sy = Math.cos(a), bend = (rng() - 0.5) * 0.4 / len;
      const ox = bx + (rng() - 0.5) * 5 + 512, oy = by + (rng() - 0.5) * 4 + 512, lift = 0.3 + rng() * 0.3;
      for (let s = 0; s < len; s += 0.8) {
        const f = s / len, w = wd * (1 - f * 0.85), cx = ox + sx * s + sy * bend * s * s, cy = oy + sy * s - sx * bend * s * s, h = lift * (0.3 + f), b = 0.85 * f + t - 0.3;
        for (let e = -w; e <= w; e += 0.8) {
          const o = (((cy - sx * e) & M) * N) + ((cx + sy * e) & M), r = 1 - (e * e) / (w * w);
          H[o] = h + 0.22 * r; B[o] = b + 0.1 * r;
        }
      }
    }
  }
}
// Blätter mit Mittelrippe: Die Form kommt aus einer kleinen Vorlage (u längs, v quer), jedes Blatt liegt anders,
// ist etwas gekippt und verschieden hell. A: Zufallswert je Blatt
function surfLeaves(H, B, A, count, rng) {
  const N = SURF_N, M = SURF_M, Q = 40, tH = new Float32Array(Q * Q), tB = new Float32Array(Q * Q), tM = new Uint8Array(Q * Q);
  for (let j = 0; j < Q; j++) {
    for (let i = 0; i < Q; i++) {
      const u = ((i + 0.5) / Q) * 2 - 1, v = ((j + 0.5) / Q) * 2 - 1, e = Math.abs(v) / (Math.pow(1 - u * u, 0.62) * (1 - 0.28 * u));
      if (e > 1) continue;
      const rib = Math.exp(-v * v * 160), side = Math.abs(Math.sin((u * 3.2 + Math.abs(v) * 1.6) * Math.PI)) < 0.2 ? 0.04 : 0, o = j * Q + i;
      tM[o] = 1; tH[o] = 0.32 * (1 - e * e) - rib * 0.16 - side; tB[o] = 0.15 - e * e * 0.3 - rib * 0.25 - side * 2;
    }
  }
  for (let i = 0; i < count; i++) {
    const cx = (rng() * N) | 0, cy = (rng() * N) | 0, a = rng() * TAU, L = 10 + rng() * 8, w = L * (0.42 + rng() * 0.16), ca = Math.cos(a), sa = Math.sin(a);
    const tx = (rng() - 0.5) * 0.05, ty = (rng() - 0.5) * 0.05, t = rng(), base = i * 0.0022, r = Math.ceil(L), hq = Q / 2;
    const ux = (ca / L) * hq, uy = (sa / L) * hq, vx = (-sa / w) * hq, vy = (ca / w) * hq;
    for (let y = -r; y <= r; y++) {
      const oy = ((cy + y) & M) * N;
      for (let x = -r; x <= r; x++) {
        const u = x * ux + y * uy + hq, v = x * vx + y * vy + hq;
        if (u < 0 || v < 0 || u >= Q || v >= Q) continue;
        const k = (v | 0) * Q + (u | 0);
        if (!tM[k]) continue;
        const o = oy + ((cx + x) & M);
        H[o] = base + x * tx + y * ty + tH[k]; B[o] = (t - 0.5) * 0.9 + tB[k]; A[o] = t * 0.96 + 0.02;
      }
    }
  }
}
// Kiesel (gewölbte Scheiben mit dunklem Rand); A: glatter als die Erde ringsum
function surfPebbles(H, B, A, count, r0, r1, rng) {
  const N = SURF_N, M = SURF_M;
  for (let i = 0; i < count; i++) {
    const cx = (rng() * N) | 0, cy = (rng() * N) | 0, R = r0 + rng() * rng() * (r1 - r0), sq = 0.75 + rng() * 0.5, t = rng(), r = Math.ceil(R * 1.4) + 1, h = 0.1 * R;
    for (let y = -r; y <= r; y++) {
      const oy = ((cy + y) & M) * N;
      for (let x = -r; x <= r; x++) {
        const q = (x * x * sq + (y * y) / sq) / (R * R);
        if (q > 1.5) continue;
        const o = oy + ((cx + x) & M);
        if (q < 1) { H[o] = 0.1 + h * Math.sqrt(1 - q) + H[o] * 0.25; B[o] = 0.25 + t * 0.55 - q * 0.2; A[o] -= 0.5; } else B[o] -= 0.18;
      }
    }
  }
}

function surfNoise() {
  const N = SURF_N, M = SURF_M, NN = SURF_NN, data = new Uint8Array(NN * 4 * SURF_LAGEN.length), rng = mulberry32(2718);
  const H = new Float32Array(NN), B = new Float32Array(NN), A = new Float32Array(NN), F1 = new Float32Array(NN), F2 = new Float32Array(NN), ID = new Uint16Array(NN);
  const clear = () => { H.fill(0); B.fill(0); A.fill(0); };
  // drei Grundfelder; alle weichen Anteile der Lagen sind verschobene oder gestürzte Kopien davon
  const P = surfFbm(3, 6, 0.58, rng), Q = surfFbm(4, 5, 0.55, rng), R = surfFbm(5, 5, 0.56, rng), K = new Float32Array(NN);
  surfOctave(K, 128, 128, 1, rng); // feines Korn
  const sine = new Float32Array(1025); for (let i = 0; i <= 1024; i++) sine[i] = Math.sin((i / 1024) * TAU);

  // 0 Gras und Nadeln
  surfAdd(H, Q, 0.2, 0, 0); surfAdd(B, Q, 0.2, 90, 31); surfAdd(A, P, 1, 17, 80, true);
  for (let i = 0; i < NN; i++) B[i] -= 0.25;
  surfBlades(H, B, 520, rng);
  surfWrite(data, 0, H, B, 0.16, A, 0.15); clear();

  // 1 Erde: Klumpen, Krümel und einzelne Kiesel
  surfAdd(H, R, 0.6, 0, 0); surfAdd(H, K, 0.12, 0, 0); surfAdd(B, R, 0.33, 0, 0); surfAdd(A, P, 1, 120, 40);
  surfPebbles(H, B, A, 330, 2.2, 5, rng); surfPebbles(H, B, A, 46, 5, 10, rng);
  surfWrite(data, 1, H, B, 0.15, A, 0.17); clear();

  // 2 Laub
  surfAdd(H, Q, 0.15, 60, 0); for (let i = 0; i < NN; i++) { B[i] = -0.6; A[i] = 0.5; }
  surfLeaves(H, B, A, 430, rng);
  surfWrite(data, 2, H, B, 0.17, A, 0); clear();

  // 3 Schnee: weiche Wehen, Windrippel, Körnung; A: Zufallswert je Korn (Glitzern)
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) H[o] = P[o] * 1.5 + sine[((y * 28 + x * 8 + P[o] * 900) & 1023)] * 0.22;
  surfAdd(H, R, 0.3, 70, 20, true); surfAdd(H, K, 0.08, 0, 0);
  for (let i = 0; i < NN; i++) { B[i] = H[i]; A[i] = rng() * 0.998; }
  surfWrite(data, 3, H, B, 0.12, A, 0); clear();

  // 4 Fels: grobe, gekippte Bruchflächen, einzelne Risse, feines Korn
  surfCells(6, 0.95, rng, F1, F2, ID);
  {
    const kx = [], ky = [];
    for (let i = 0; i < 36; i++) { const a = rng() * TAU, g = 0.25 + rng() * 0.55; kx.push(Math.cos(a) * g * 5); ky.push(Math.sin(a) * g * 5); }
    for (let y = 0, o = 0; y < N; y++) {
      for (let x = 0; x < N; x++, o++) {
        const id = ID[o], e = Math.min(1, (F2[o] - F1[o]) * 8) - 1;
        let dx = x / N - ((id % 6) + 0.5) / 6, dy = y / N - (((id / 6) | 0) + 0.5) / 6;
        if (dx > 0.5) dx -= 1; else if (dx < -0.5) dx += 1;
        if (dy > 0.5) dy -= 1; else if (dy < -0.5) dy += 1;
        const c = Math.max(0, 1 - Math.abs(R[o]) * 9) * Math.min(1, Math.max(0, Q[o] * 2)); // Risse, stellenweise
        H[o] = dx * kx[id] + dy * ky[id] + P[o] * 0.35 + e * 0.28 - c * 0.4 + K[o] * 0.07;
        B[o] = P[o] * 0.5 + e * 0.45 + ((id * 7) % 5) * 0.09 - c * 0.5 + K[o] * 0.12;
      }
    }
  }
  surfAdd(A, Q, 1, 33, 99, true);
  surfWrite(data, 4, H, B, 0.15, A, 0.17); clear();

  // 5 Holz und Rinde: Fasern entlang v, breite Furchen, ein paar Astlöcher
  surfOctave(A, 3, 2, 0.8, rng); surfOctave(A, 6, 3, 0.3, rng);
  for (let i = 0; i < 5; i++) { // Astlöcher drücken die Fasern zur Seite
    const cx = (rng() * N) | 0, cy = (rng() * N) | 0, r = 9 + rng() * 8;
    for (let y = -38; y <= 38; y++) for (let x = -20; x <= 20; x++) { const d = (x * x + y * y * 0.25) / (r * r); if (d < 5) A[(((cy + y) & M) * N) + ((cx + x) & M)] += Math.exp(-d * 0.7) * 1.1; }
  }
  surfOctave(B, 64, 5, 0.5, rng); surfOctave(B, 32, 3, 0.4, rng); surfOctave(B, 128, 12, 0.35, rng);
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const w = 0.5 * Math.sqrt(Math.abs(sine[((x * 36 + A[o] * 900) & 1023)])), b = B[o]; H[o] = w + b * 0.5; B[o] = w * 0.9 + b * 0.6; }
  A.fill(0); surfAdd(A, Q, 0.8, 150, 10); surfAdd(A, B, -0.5, 0, 0);
  surfWrite(data, 5, H, B, 0.16, A, 0.15); clear();

  // 6 Stoff: grobes Gewebe (Fäden zu je 16 Texeln, abwechselnd oben und unten) mit weichen Falten
  {
    const W2 = new Float32Array(1024);
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 32; x++) {
        const iu = x >> 4, iv = y >> 4, su = Math.sqrt(Math.sin((((x & 15) + 0.5) / 16) * Math.PI)), sv = Math.sqrt(Math.sin((((y & 15) + 0.5) / 16) * Math.PI));
        const over = (iu + iv) & 1, arc = (t) => Math.sin(((t & 15) + 0.5) / 16 * Math.PI);
        W2[y * 32 + x] = over ? Math.max(su * (0.55 + 0.45 * arc(y)), sv * 0.45) : Math.max(sv * (0.55 + 0.45 * arc(x)), su * 0.45);
      }
    }
    for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++, o++) { const h = W2[((y & 31) << 5) + (x & 31)]; H[o] = h * 0.6 + P[o] * 1.2; B[o] = h * 0.6 + P[o] * 0.22; }
  }
  surfAdd(A, R, 1, 5, 190);
  surfWrite(data, 6, H, B, 0.13, A, 0.13); clear();

  // 7 Blech und Leder: flache Dellen, feine Kratzer
  surfCells(9, 0.85, rng, F1, F2, ID);
  surfAdd(A, P, 1, 200, 60, true);
  for (let i = 0; i < NN; i++) { const e = Math.min(1, (F2[i] - F1[i]) * 2.2), f = F1[i]; H[i] = -(1 - f * f * 1.5) * 0.5 * e + Q[i] * 0.25; B[i] = (1 - e) * 0.5 + Q[i] * 0.25; }
  for (let i = 0; i < 90; i++) {
    const a = (rng() - 0.5) * 1.6 + (rng() < 0.3 ? 1.5 : 0), l = 14 + rng() * 46, ox = rng() * N + 512, oy = rng() * N + 512, d = 0.05 + rng() * 0.08, ca = Math.cos(a) * 0.8, sa = Math.sin(a) * 0.8;
    for (let s = 0; s < l; s++) { const o = (((oy + sa * s) & M) * N) + ((ox + ca * s) & M); H[o] -= d; B[o] += d * 2.5; A[o] += 0.5; }
  }
  surfWrite(data, 7, H, B, 0.13, A, 0.17); clear();

  // 8 Wolken: große Flecken (R, G), Schlieren (B) und ein feineres Feld für zerzauste Ränder und Pfützen (A)
  for (let i = 0; i < NN; i++) B[i] = -Math.abs(Q[i]);
  surfOctave(A, 14, 14, 1, rng); surfOctave(A, 28, 28, 0.62, rng); surfOctave(A, 56, 56, 0.4, rng);
  surfChannel(data, 8, 0, P, 0.5, 0.19); surfChannel(data, 8, 1, R, 0.5, 0.19); surfChannel(data, 8, 2, B, 0.5, 0.19); surfChannel(data, 8, 3, A, 0.5, 0.19);
  return data;
}

// ---------- Arten ----------
// Was ist das für ein Material? [Lage, Kacheln je Meter, Relief, Rauheit, Metall (0…1) oder Durchlicht (< 0)]
// Metall über 1: leuchtet selbst (Wert minus 1 mal Eigenfarbe, geht als totalEmissiveRadiance ins Bild; uGlut
// verstärkt alles Leuchtende gemeinsam).
// Rauheit -1: so lassen, wie es das Material vorgibt. Die Nummer (Reihenfolge) steht je Ecke in aArt; fehlt
// das Attribut, liest der Shader 0 = neutral.
// Durchlicht 0,55–1: Laub (leuchtet in der Laubfarbe der Karte, uDurch), sonst in der eigenen Farbe.
// Dahinter, wie es das eigene Lichtmodell (STIL) behandelt; ohne Angabe [0, 0.3, 0.5, 1]:
// [Tuchglanz: Samtschimmer in der eigenen Farbe, Rand des Glanzlichts (0 weich … 1 gestochen; < 0: Haar, Glanzband quer
//  zur Strähne), helle Kanten (−1: Baumkrone, siehe Surf.krone), Randlicht]
const SURF_ARTEN = {
  neutral:  ['wolken', 1, 0, -1, 0],
  // Requisiten (Kacheln je Meter in der Welt)
  nadeln:   ['gras', 0.55, 1.5, 0.75, -0.6, 0.3, 0, -1, 1],
  blaetter: ['laub', 0.6, 1.3, 0.62, -0.75, 0.3, 0.2, -1, 1],
  halm:     ['holz', 0.5, 0.4, 0.55, -0.8, 0.2, 0, 0, 1],
  fels:     ['fels', 0.36, 1.5, 0.82, 0, 0, 0.1, 0.9, 1],
  mauer:    ['fels', 0.6, 1.2, 0.8, 0, 0, 0.1, 1, 1],
  rinde:    ['holz', 0.75, 1.5, 0.85, 0, 0, 0, 0, 1],
  brett:    ['holz', 1.0, 0.8, 0.7, 0, 0, 0.2, 0.9, 1],
  eisen:    ['blech', 1.6, 0.8, 0.5, 0.5, 0, 0.7, 1, 1],
  gold:     ['blech', 1.2, 0.25, 0.32, 0.7, 0, 0.85, 0.8, 1],
  dach:     ['holz', 1.3, 1.1, 0.75, 0, 0, 0.1, 0.8, 1],
  kuerbis:  ['blech', 0.5, 0.35, 0.42, -0.5],
  pilz:     ['blech', 0.6, 0.3, 0.45, -0.5],
  knochen:  ['blech', 1.2, 0.5, 0.55, -0.3],
  schnee:   ['schnee', 0.5, 1.0, 0.7, -0.35, 0, 0.3, 0, 1],
  // Figuren (Kacheln je Meter in der Ruhelage)
  haut:     ['wolken', 1, 0, 0.58, -0.4, 0.3, 0.05, 0, 0.9],
  haar:     ['wolken', 1, 0, 0.62, -0.12, 0.25, -0.6, 0, 0.8],
  stoff:    ['stoff', 2.4, 0.35, 0.9, -0.15, 0.6, 0, 0.2, 0.55],
  umhang:   ['stoff', 2.4, 0.35, 0.85, -0.35, 0.8, 0, 0, 0.12], // dünn: das Licht scheint durch
  leder:    ['blech', 2.2, 0.3, 0.55, 0, 0, 0.35, 0.4, 0.9],
  stahl:    ['blech', 1.0, 0.16, 0.3, 0.55, 0, 0.85, 1, 1],
  griff:    ['holz', 2.2, 0.35, 0.62, 0, 0, 0.3, 0.5, 1],
  juwel:    ['wolken', 1, 0, 0.15, -0.2, 0, 1, 1, 1],
  auge:     ['wolken', 1, 0, 0.15, 0, 0, 1, 0, 0.6],
  fell:     ['wolken', 1, 0, 0.72, -0.12, 0.7, -0.35, 0, 0.8],
  panzer:   ['wolken', 1, 0, 0.36, -0.12, 0, 0.8, 0.5, 1],
  blatt:    ['wolken', 1, 0, 0.5, -0.7, 0.3, 0.3, 0, 1],
  moos:     ['gras', 1.2, 0.8, 0.9, -0.4, 0.5, 0, 0, 1],
  glut:     ['wolken', 1, 0, 0.6, 1.9],
  leuchtpilz: ['wolken', 1, 0, 0.45, 1.55],
  // Gelee: Durchlicht über 1 heißt, dass Licht im Inneren weiterläuft und die Schattenseite leuchtet
  gelee:    ['wolken', 1, 0, 0.12, -1.9, 0, 1, 0, 1],
  geist:    ['wolken', 1, 0, 0.5, -1.7],
};
const SURF_NR = {}; // Name → Nummer
Object.keys(SURF_ARTEN).forEach((k, i) => { SURF_NR[k] = i; });

// ---------- Gemeinsame Werte ----------
// Ein Satz für alle Materialien; Surf.look stellt sie auf die Karte ein
const SURF_U = {
  uRausch: { value: null },
  // Lage und Kacheln je Meter stecken zusammen in x (ganze Zahl = Lage, Nachkommateil = Kacheln / 8)
  uArten: { value: Object.values(SURF_ARTEN).map((a) => new THREE.Vector4(SURF_LAGEN.indexOf(a[0]) + a[1] / 8, a[2], a[3], a[4])) },
  uGlanz: { value: Object.values(SURF_ARTEN).map((a) => new THREE.Vector4(...(a.length > 5 ? a.slice(5) : [0, 0.3, 0.5, 1]))) },
  uHimmel: { value: [new THREE.Color(0x3f8fe0), new THREE.Color(0xcbe8fb), new THREE.Color(0x3a4a28)] }, // oben, Horizont, Boden
  uDurch: { value: new THREE.Vector4(0.5, 0.6, 0.1, 1) }, // Farbe durchleuchteter Blätter und Halme, w: Verstärkung für Bäume und Büsche
  // Boden: Grundlage (Gras oder Schnee), Erde, Laub bzw. Torf, Fels – je (Lage + Kacheln / 8, Relief, Rauheit, Fleckigkeit)
  uLagen: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uFarben: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color(), new THREE.Color()] }, // Laub/Torf dunkel, hell; Erde dunkel, hell; Fels
  uPfad: { value: new THREE.Vector4() }, uPfadC: { value: new THREE.Vector2() }, // Trampelpfade (PATH) und halbe Kartengröße
  uWiese: { value: [0, 1, 2, 3, 4, 5].map(() => new THREE.Color()) }, uWieseLicht: { value: new THREE.Vector3(1, 1, 1) }, // Wiesenfarben und Licht darauf (Gras)
  uSonne: { value: GFX.sunDir }, // Richtung zur Sonne (Welt)
  uRand: { value: new THREE.Vector4(1, 1, 1, 0.3) }, // Randlicht: Farbe (bezogen auf das Sonnenlicht), w: Anteil vom Himmel
  uMoos: { value: new THREE.Vector4(0.15, 0.32, 0.05, 1) }, // Moos bzw. Schnee auf Fels und Mauern (Hoch): Farbe, Deckung
  uGlut: { value: 1 }, // Verstärkung für alles, was selbst leuchtet (Arten glut, leuchtpilz)
  uNass: { value: new THREE.Vector3() }, // Nässe am Ufer, Pfützen auf den Wegen, Schnee (Glitzern, bläulicher Schatten)
};

// ---------- Bausteine der Shader ----------
// Himmel als Umgebung: Spiegelrichtung r (Bildraum) → Farbe; je rauer, desto weicher der Horizont
const SURF_HIMMEL = `
uniform vec3 uHimmel[3];
vec3 surfHimmel(vec3 r, float rauh) {
  float y = dot(r, viewMatrix[1].xyz), w = 0.05 + rauh * 0.7;
  return mix(uHimmel[2], mix(uHimmel[1], uHimmel[0], smoothstep(0.0, 0.7, y)), smoothstep(-w, w, y));
}`;
// ---------- Eigenes Lichtmodell (Stylized PBR, Custom BRDF) ----------
// Ersetzt das Modell von three auf Boden, Requisiten und Figuren. Rauheit und Metall wirken wie dort, aber gezeichnet
// statt fotografiert – und mit weniger Rechenschritten je Punkt:
// - Streulicht: klare Lichtfläche mit kurzer, satter Schattenkante statt langem Verlauf (surfS.w: wie stark)
// - Glanz: GGX in der sparsamen Form für Handys (Karis 2015, wie in Unity); harte Stoffe wie Stahl, Gold, Juwelen und
//   Gelee bekommen einen gestochenen Rand (surfS.y), Haar und Fell ein Glanzband quer zu den Strähnen (surfS.y < 0)
// - Tuch: Samtschimmer am Rand in der eigenen Farbe (surfS.x)
const SURF_STIL = `
vec4 surfS = vec4(0.0, 0.3, 0.0, 0.0);
void RE_Direct_Stil(const in IncidentLight directLight, const in vec3 pos, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec3 l = directLight.direction, h = normalize(l + v), c = material.diffuseColor;
  // Laub (surfS.z < 0) lässt Licht um die Krone herum: weicher, freundlicher Übergang wie gemalt
  float nl = saturate(surfS.z < 0.0 ? dot(n, l) * 0.74 + 0.26 : dot(n, l)), nh = saturate(dot(n, h)), lh = saturate(dot(l, h));
  float stufe = smoothstep(0.03, 0.62, nl), d = mix(nl, stufe * (0.72 + 0.23 * nl), surfS.w);
  float saum = stufe * (1.0 - stufe) * surfS.w; // satter Saum an der Schattenkante
  c *= 1.0 + saum * (c / (max(c.r, max(c.g, c.b)) + 0.02) * 1.6 - 0.7);
  float tuch = 1.0 - saturate(dot(n, v));
  c *= 1.0 + surfS.x * tuch * tuch * 1.8;
  reflectedLight.directDiffuse += directLight.color * (d * RECIPROCAL_PI) * c;
  float glanz;
  if (surfS.y < 0.0) {
    vec3 t = normalize(viewMatrix[1].xyz - n * (dot(viewMatrix[1].xyz, n) - 0.12));
    float th = dot(t, h), s = 1.0 - th * th; s *= s; s *= s; s *= s; s *= s;
    glanz = s * s * smoothstep(0.0, 0.5, nl) * -surfS.y * 6.0;
  } else {
    // Gezeichnete Glanzlichter haben eine Mindestgröße: Auf Schleim und Helm soll ein klarer Fleck sitzen, kein Pünktchen
    float a = max(material.roughness * material.roughness, surfS.y * 0.19), a2 = a * a, q = a2 / (nh * nh * (a2 - 1.0) + 1.0001);
    q *= q; // Form des Glanzlichts: 1 in der Mitte
    q = mix(q, smoothstep(0.3, 0.62, q), surfS.y);
    glanz = nl * q * (1.0 + surfS.y) * min(1.0 / (a2 * max(0.1, lh * lh) * (a * 4.0 + 2.0)), 60.0);
  }
  reflectedLight.directSpecular += directLight.color * material.specularColor * (glanz * RECIPROCAL_PI);
}
void RE_IndirectSpecular_Stil(const in vec3 radiance, const in vec3 irradiance, const in vec3 ccRadiance, const in vec3 pos, const in vec3 n, const in vec3 v, const in vec3 cn, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  vec4 r = material.roughness * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04);
  float a = min(r.x * r.x, exp2(-9.28 * saturate(dot(n, v)))) * r.x + r.y;
  reflectedLight.indirectSpecular += radiance * (material.specularColor * (-1.04 * a + r.z) + 1.04 * a + r.w);
}
#undef RE_Direct
#undef RE_IndirectSpecular
#define RE_Direct RE_Direct_Stil
#define RE_IndirectSpecular RE_IndirectSpecular_Stil
`;
// Zwischenwerte: Durchlicht (Weite, Farbe, Stärke) und Randlicht (Stärke mal Fresnel)
const SURF_WERTE = '\nuniform vec4 uRand;\nvec3 surfW = vec3(0.0), surfT = vec3(0.0); float surfD = 0.0, surfR = 0.0;\n';
// Licht der Sonne (nach dem Schatten, vor bzw. nach dem normalen Licht): Es läuft um die Schattenkante
// (surfW: wie weit, je Farbkanal) und scheint von hinten durch (surfD: wie stark, surfT: Farbe). surfD > 1: Gelee
const SURF_DURCH = `
    {
      float nl = dot(geometryNormal, directLight.direction);
      vec3 rand = max(nl + surfW, 0.0) / (1.0 + surfW) - max(nl, 0.0);
      float gegen = saturate(dot(geometryViewDir, -normalize(directLight.direction + geometryNormal * 0.45)));
      float hinten = saturate(-dot(geometryViewDir, directLight.direction));
      reflectedLight.directSpecular += directLight.color * uRand.rgb * (surfR * saturate(dot(nonPerturbedNormal, directLight.direction) * 0.65 + 0.35) * (0.6 + 1.6 * hinten * hinten));
      float innen = 0.5 - 0.5 * nl, gel = max(surfD - 1.0, 0.0);
      reflectedLight.directDiffuse += directLight.color * RECIPROCAL_PI * (rand * material.diffuseColor + surfT * (min(surfD, 1.0) * (0.1 * innen + gegen * gegen * gegen * (1.0 - 0.6 * gel)) + gel * innen * innen * 0.7));
    }`;
// Licht-Baustein von three mit dem Durchlicht hinter der (einen) Sonne. Der Text kommt erst beim Übersetzen aus
// THREE.ShaderChunk – Änderungen am Schatten (light.js) bleiben so erhalten.
function surfLicht() {
  const t = THREE.ShaderChunk.lights_fragment_begin, d = t.indexOf('NUM_DIR_LIGHTS > 0'), r = t.indexOf('RE_Direct(', d), e = t.indexOf(';', r) + 1;
  return d < 0 || r < 0 ? t : t.slice(0, e) + SURF_DURCH + t.slice(e);
}
const surfPut = (src, mark, code) => src.replace('#include <' + mark + '>', '#include <' + mark + '>\n' + code);
function surfUse(sh, names) { for (const n of names) sh.uniforms[n] = SURF_U[n]; }
// Neue Shader-Änderung an ein Material hängen (vorhandene bleiben) und den Schlüssel ergänzen
function surfHook(m, key, fn) {
  const prev = m.onBeforeCompile, k0 = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey') ? m.customProgramCacheKey() : '';
  m.onBeforeCompile = (sh, r) => { if (prev) prev.call(m, sh, r); fn(sh, r); };
  m.customProgramCacheKey = () => k0 + '|' + key;
}

// ---------- Boden ----------
// Die Karte liefert je Ecke die Wiesenfarbe (color) und vier Gewichte (aGrund): Erde/Weg, Fels, Laub bzw. Torf,
// Nässe. Das Rauschen macht aus den weichen Verläufen klare, unregelmäßige Ränder; je Punkt gilt dann genau
// eine Lage (ein Zugriff auf die Textur statt vier). Zwei Maßstäbe: große, gedrehte Flecken (M) verschieben und
// färben das feine Muster (D), so kachelt nichts sichtbar.
Surf.terrain = function (m) {
  if (!this.on) return;
  surfHook(m, 'boden', (sh) => {
    surfUse(sh, ['uRausch', 'uHimmel', 'uRand', 'uLagen', 'uFarben', 'uNass', 'uPfad', 'uPfadC']);
    sh.vertexShader = 'attribute vec4 aGrund;\nvarying vec4 vGrund;\n' + surfPut(sh.vertexShader, 'begin_vertex', 'vGrund = aGrund;');
    let f = 'uniform sampler2DArray uRausch;\nuniform vec4 uLagen[4];\nuniform vec3 uFarben[5];\nuniform vec3 uNass;\nuniform vec4 uPfad;\nuniform vec2 uPfadC;\nvarying vec4 vGrund;\n'
      + SURF_HIMMEL + SURF_WERTE + sh.fragmentShader;
    f = surfPut(f, 'normal_fragment_maps', `
      {
        vec2 p = vGPos.xz;
        vec4 M = texture(uRausch, vec3(vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56) * 0.037, 8.0));
        // Wege punktgenau (dieselbe Formel wie in groundColor; über das grobe Gitter gäbe es Zacken)
        vec2 a = vec2(abs(sin(p.x * uPfad.x) * uPfad.y - p.y), abs(cos(p.y * uPfad.z) * uPfad.w + uPfadC.x - p.x));
        float weg = a.x * a.y * inversesqrt(dot(a, a) + 0.01); // der nähere Weg, an Kreuzungen rund
        weg = (1.0 - smoothstep(0.6, 2.9, weg)) * (1.0 - vGrund.w) * step(max(abs(p.x), abs(p.y)), uPfadC.y);
        vec3 w = vec3(max(vGrund.x, weg), vGrund.yz), s = vec3(-1.0);
        // Fels bleibt in großen, ruhigen Flächen beisammen, sonst wirken die Berge gescheckt
        w += ((M.r - 0.5) * vec3(0.7, 0.8, 0.7) + (M.a - 0.5) * vec3(1.3, 0.35, 1.3)) * min(w * 4.0, 1.0);
        vec4 L = uLagen[0];
        if (max(w.x, vGrund.w) > 0.5) { L = uLagen[1]; s.x = 1.0; }
        if (w.z > 0.5) { L = uLagen[2]; s = vec3(-1.0, -1.0, 1.0); }
        if (w.y > 0.5) { L = uLagen[3]; s = vec3(-1.0, 1.0, -1.0); }
        float lage = floor(L.x), k = fract(L.x) * 8.0;
        vec2 q = p + (M.gb - 0.5) * 1.4;
        vec4 D = texture(uRausch, vec3(q * k, lage));
        // Am Übergang entscheidet das Muster selbst: Halme ragen in den Weg, Kiesel und Blätter liegen im Gras
        w += s * (D.b - 0.5) * 0.7;
        // Tiefe an der Grenze: Die Grasnarbe steht etwas über und wirft einen schmalen Schatten auf Weg und Laub
        float naht = max(w.x, w.z), tief = smoothstep(0.47, 0.53, naht) * (1.0 - smoothstep(0.54, 0.86, naht)), hoch = smoothstep(0.3, 0.46, naht) * (1.0 - smoothstep(0.46, 0.52, naht));
        w = smoothstep(0.44, 0.56, w);
        // Farbe: große Flecken (heller/dunkler, wärmer/kühler), dann Erde, Laub, Fels
        vec3 c = diffuseColor.rgb * (0.8 + M.g * 0.4) * mix(vec3(1.1, 1.0, 0.8), vec3(0.9, 1.0, 1.2), M.r);
        c = mix(c, mix(uFarben[2], uFarben[3], M.g), w.x);
        c = mix(c, mix(uFarben[0], uFarben[1], D.a), w.z);
        c = mix(c, uFarben[4] * (0.75 + M.g * 0.5) * (0.88 + 0.24 * smoothstep(0.3, 0.7, abs(fract(vGPos.y * 0.16 + M.r * 0.9) * 2.0 - 1.0))), w.y); // Gesteinsschichten
        c *= 1.0 + (D.b - 0.5) * L.w;
        c *= 1.0 + (hoch * 0.16 - tief * 0.34) * (1.0 - w.y);
        // Nässe: Ufer und Pfützen dunkler, glatt, fast ohne Relief
        float nass = smoothstep(0.55, 0.95, vGrund.w) * uNass.x + w.x * (1.0 - max(w.y, w.z)) * smoothstep(0.6, 0.68, M.a) * uNass.y;
        c *= 1.0 - 0.45 * nass;
        diffuseColor.rgb = c;
        roughnessFactor = mix(clamp(L.z + (D.a - 0.5) * 0.3, 0.1, 1.0), 0.14, nass);
        vec2 g = (D.rg - 0.5) * L.y * (1.0 - nass * 0.9);
        normal = normalize(normal - viewMatrix[0].xyz * g.x - viewMatrix[2].xyz * g.y);
        if (uNass.z > 0.0) {
          // Schnee: weiche, bläuliche Schattenkanten – und je Zelle ein Korn, das aufblitzt, wenn der Blick passt.
          // Das Glitzern nimmt den Weg des Randlichts: stärker gegen die Sonne, im Schatten aus
          surfW = uNass.z * vec3(0.12, 0.25, 0.5);
          vec2 z = p * 3.6, i = floor(z);
          vec3 h = fract(vec3(i.xyx) * 0.1031); h += dot(h, h.yzx + 33.33); h = fract((h.xxy + h.yzz) * h.zyx);
          vec2 o = (z - i - 0.1 - h.xy * 0.8) / 3.6;
          float weit = length(vViewPosition), korn = min(length(inverse(mat2(dFdx(p), dFdy(p))) * o) * 0.8, length(o) * 150.0);
          surfR = (1.0 - smoothstep(0.4, 1.2, korn)) * smoothstep(0.8, 1.0, sin(h.z * 40.0 + dot((cameraPosition - vGPos) / weit, vec3(23.0, 11.0, 17.0)))) * smoothstep(34.0, 10.0, weit) * (1.0 - max(w.x, w.y)) * (0.3 + 3.7 * h.x * h.y) * uNass.z;
        }
      }`);
    f = surfPut(f.replace('#include <lights_fragment_begin>', surfLicht()), 'lights_physical_pars_fragment', SURF_STIL);
    f = surfPut(f, 'lights_fragment_maps', `{ float gl = 1.0 - material.roughness; radiance += surfHimmel(reflect(-geometryViewDir, normal), material.roughness) * gl * gl * 1.4; }`);
    sh.fragmentShader = f;
  });
};

// Wiesenfarbe wie groundColor in world.js, für Gras und für den Fuß von Steinen und Stämmen
const SURF_WIESE = `
  uniform vec3 uWiese[6];
  vec3 wiese(vec2 wp, float gh) {
    float n1 = sin(wp.x * 0.07 + cos(wp.y * 0.05) * 2.2) * 0.5 + 0.5, n2 = sin(wp.y * 0.13 - wp.x * 0.04 + sin(wp.x * 0.09)) * 0.5 + 0.5;
    float n3 = sin(wp.x * 0.29 + sin(wp.y * 0.21) * 1.7) * sin(wp.y * 0.26 + cos(wp.x * 0.17) * 1.4);
    vec3 g = mix(mix(uWiese[0], uWiese[1], n1), uWiese[2], smoothstep(0.5, 4.5, gh) * 0.65 + n2 * 0.15);
    return n3 > 0.0 ? mix(g, uWiese[3], smoothstep(0.25, 0.85, n3) * 0.4) : mix(g, uWiese[4], smoothstep(0.35, 0.9, -n3) * 0.35);
  }
`;

// ---------- Gras ----------
// Halme (instanziert, unbeleuchtet) bekommen am Fuß die Farbe des Bodens unter ihnen – dieselben Wellen und
// Flecken wie dort – und leuchten zur Spitze hin, wenn die Sonne dahinter steht. Alles je Ecke gerechnet.
// Die Zeilen mit mvPosition und tonemapping_fragment bleiben stehen: Daran hängt light.js den Schatten.
Surf.gras = function (m) {
  if (!this.on) return;
  const u = m.uniforms, vs = 'vec4 mvPosition = viewMatrix * vec4(world, 1.0);', fs = 'vec3 base = mix(uBase0, uBase1, vTint);';
  if (!m.vertexShader.includes(vs) || !m.fragmentShader.includes(fs)) return;
  surfUse(m, ['uRausch', 'uDurch', 'uWiese', 'uWieseLicht', 'uSonne']);
  m.vertexShader = SURF_WIESE + `uniform sampler2DArray uRausch; uniform vec4 uDurch; uniform vec3 uWieseLicht; uniform vec3 uSonne;
      varying vec3 vFuss; varying vec4 vGlut;
      ` + m.vertexShader.replace(vs, `{
          vec3 g = wiese(wp, gh);
          vec4 M = textureLod(uRausch, vec3(vec2(wp.x * 0.83 + wp.y * 0.56, wp.y * 0.83 - wp.x * 0.56) * 0.037, 8.0), 0.0);
          vFuss = g * uWieseLicht * (0.8 + M.g * 0.4) * mix(vec3(1.1, 1.0, 0.8), vec3(0.9, 1.0, 1.2), M.r);
          // Gegenlicht: Blick zur Sonne, stärker zur Spitze hin; seitliche Halme fangen verschieden viel Licht
          vec3 v = normalize(world - cameraPosition);
          float gegen = clamp(dot(v, uSonne) * 0.75 + 0.35, 0.0, 1.0), seite = abs(dot(vec2(-s, c), normalize(uSonne.xz)));
          vGlut = vec4(uDurch.rgb * (gegen * gegen), 0.86 + 0.28 * seite);
        }
        ` + vs);
  m.fragmentShader = 'varying vec3 vFuss; varying vec4 vGlut;\n' + m.fragmentShader.replace(fs, `vec3 base = mix(vFuss * 0.8, mix(uBase0, uBase1, vTint), 0.25);`)
    .replace('* uLight * vShade;', `* uLight * vShade * vGlut.w + vGlut.rgb * (vH * vH * 0.55);`);
};

// ---------- Requisiten und Figuren ----------
// Hauptrichtung des Dreiecks (aus den Ableitungen der Ruhelage), ein Zugriff auf die Textur, dann Relief,
// Farbe und Rauheit. welt: Ruhelage = Weltlage (Requisiten), sonst Lage im Modell (Figuren).
const surfArtFrag = (welt, moos) => `
      {
        ${welt ? '#define vRuhe vWPos' : ''}
        float lage = floor(vArt.x), k = fract(vArt.x) * 8.0;
        vec3 fn = abs(cross(dFdx(vRuhe), dFdy(vRuhe)));
        ${welt ? 'vec3 U = viewMatrix[0].xyz, V = viewMatrix[1].xyz;' : ''}
        vec2 q = vRuhe.xy;
        if (fn.y >= max(fn.x, fn.z)) { q = vRuhe.xz; ${welt ? 'V = viewMatrix[2].xyz;' : ''} } else if (fn.x > fn.z) { q = vRuhe.zy; ${welt ? 'U = viewMatrix[2].xyz;' : ''} }
        q *= k;
        vec4 D = texture(uRausch, vec3(q, lage));
        vec2 g = (D.rg - 0.5) * vArt.y;
        ${welt ? 'normal = normalize(normal - U * g.x - V * g.y);' : `{
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition), a = cross(q1, normal), b = cross(normal, q0);
          vec2 s0 = dFdx(q), s1 = dFdy(q);
          vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y;
          float det = max(dot(T, T), dot(B, B));
          if (det > 0.0) normal = normalize(normal - (T * g.x + B * g.y) * (faceDirection * inversesqrt(det)));
        }`}
        diffuseColor.rgb *= 1.0 + (D.b - 0.5) * min(vArt.y, 1.0) * 0.75;
        if (vArt.z >= 0.0) { roughnessFactor = clamp(vArt.z + (D.a - 0.5) * 0.3 * min(vArt.y + 0.2, 1.0), 0.05, 1.0); metalnessFactor = vArt.w > 1.0 ? 0.0 : max(vArt.w, 0.0); }
        ${moos ? `if (lage == 4.0) { // Moos bzw. Schnee auf Fels und Mauern: oben und stellenweise, die Risse bleiben frei
          float m = dot(nonPerturbedNormal, viewMatrix[1].xyz) + (D.b - 0.5) * 1.1 + 0.22 * sin(vRuhe.x * 0.7 + vRuhe.y * 0.9) * sin(vRuhe.z * 0.8 - vRuhe.y * 0.6);
          m = smoothstep(0.7, 0.82, m) * uMoos.w;
          diffuseColor.rgb = mix(diffuseColor.rgb, uMoos.rgb * (0.65 + 0.7 * D.a), m);
          roughnessFactor = mix(roughnessFactor, 0.9, m);
        }` : ''}
        float fuss = 0.0;
        ${welt ? `if (vFuss.w < 0.8 && (lage == 4.0 || lage == 5.0) && vArt.w >= 0.0) {
          // Der Fuß von Steinen, Mauern und Stämmen wächst in den Boden: unten dessen Farbe, dazwischen ein Rand aus dem
          // Rauschen von Gras und Stein – kein harter Schnitt mehr zwischen Ding und Wiese
          vec2 p = vRuhe.xz, a = vec2(abs(sin(p.x * uPfad.x) * uPfad.y - p.y), abs(cos(p.y * uPfad.z) * uPfad.w + uPfadC.x - p.x));
          vec4 M = textureLod(uRausch, vec3(vec2(p.x * 0.83 + p.y * 0.56, p.y * 0.83 - p.x * 0.56) * 0.037, 8.0), 0.0), G = textureLod(uRausch, vec3(q / k * 0.45, 0.0), 0.0);
          float h = vFuss.w - (G.b - 0.5) * 0.42 - (M.b - 0.5) * 0.5, weg = 1.0 - smoothstep(1.4, 2.2, a.x * a.y * inversesqrt(dot(a, a) + 0.01) + (M.a - 0.5) * 1.5);
          fuss = 1.0 - smoothstep(0.08, 0.15, h);
          vec3 grund = mix(vFuss.rgb * (0.8 + M.g * 0.4) * mix(vec3(1.1, 1.0, 0.8), vec3(0.9, 1.0, 1.2), M.r), mix(uFarben[2], uFarben[3], M.g), weg) * (0.5 + 0.5 * G.b);
          diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.0), grund / (max(grund.r, max(grund.g, grund.b)) + 0.01), 0.4 * (1.0 - smoothstep(0.1, 0.8, h))), grund, fuss);
          roughnessFactor = mix(roughnessFactor, 0.85, fuss); metalnessFactor *= 1.0 - fuss;
          normal = normalize(mix(normal, viewMatrix[1].xyz, fuss * 0.6));
        }` : ''}
        if (vGlanz.z < 0.0 && vKante.y > 0.004) { // Baumkrone (Surf.krone): unten und innen kühl und tief, Spitzen warm und hell
          float w = textureLod(uRausch, vec3(vRuhe.xz * 0.16 + vRuhe.y * 0.11, 8.0), 1.0).b - 0.5;
          float frei = step(0.502, vKante.z), hoch = vKante.x * (1.0 - (1.0 - frei) * smoothstep(0.4, 0.9, vKante.x)); // unter der nächsten Etage wird es dunkel
          float h = hoch * 0.62 + vKante.y * 0.28 + w * 0.5 + (D.b - 0.5) * 0.55 + (vKante.z * 2.0 - frei - 0.7) * 0.2;
          // gezackter Saum unten an jeder Etage: Nadeln statt glatter Kegel (in der Ferne nur noch glatt)
          float zack = abs(fract(q.x / k * 3.6 + D.b * 0.8) * 2.0 - 1.0);
          float innen = 0.0, oben = dot(nonPerturbedNormal, viewMatrix[1].xyz);
          float saum = (0.03 + 0.13 * zack) * (1.0 - smoothstep(24.0, 42.0, vViewPosition.z));
          if (vKante.x < saum) {
            // Unten und am Umriss ausgeschnitten; vor der nächsten Etage sieht man in den Lücken deren tiefen Schatten.
            // Von unten gesehen (Baum am Hang, tiefe Kamera) bleibt alles zu: Hinter den Lücken läge der Himmel statt des Baums
            vec3 zurKamera = normalize(vViewPosition);
            if ((dot(nonPerturbedNormal, zurKamera) < 0.42 || (vKante.y < 0.12 && lage == ${SURF_LAGEN.indexOf('gras')}.0))
              && smoothstep(0.0, 0.06, dot(zurKamera, viewMatrix[1].xyz)) > fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))) discard;
            innen = smoothstep(-0.9, -0.5, oben);
          }
          float hk = smoothstep(0.1, 0.92, h);
          vec3 kt = mix(vec3(0.58, 0.70, 0.84), vec3(1.2, 1.12, 0.84), hk);
          float hell = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), bunt = 1.0 - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) / (hell + 0.001);
          kt = diffuseColor.rgb * mix(mix(vec3(0.66, 0.82, 1.0), vec3(1.06), hk), kt, min(bunt * 1.6, 1.0)); // Schnee auf den Zweigen bleibt weiß
          // Büschel: einzelne Nadel- und Blattspitzen fangen das Licht
          diffuseColor.rgb = kt * (1.0 + 0.55 * smoothstep(0.58, 0.8, D.b) * smoothstep(0.35, 0.8, h) * smoothstep(-0.2, 0.5, oben)) * (1.0 - 0.8 * innen);
        } else if (vGlanz.z > 0.0) { // Helle, etwas abgewetzte Kanten: vKante ist an der Kante 1; die Steigung macht daraus den Abstand in Pixeln
          vec3 kl = 1.0 - vKante, kn = kl / max(fwidth(kl), vec3(1e-4));
          float px = min(length(dFdx(vViewPosition)), length(dFdy(vViewPosition))), kb = ${welt ? '0.05' : '0.024'} * (0.35 + 1.3 * D.a) / px;
          float kante = (1.0 - smoothstep(kb - 0.6, kb + 0.8, min(kn.x, min(kn.y, kn.z)))) * min(kb, 1.0) * vGlanz.z * (1.0 - fuss);
          kante *= (0.7 + 0.4 * dot(nonPerturbedNormal, viewMatrix[1].xyz)) * smoothstep(0.18, 0.5, D.b);
          diffuseColor.rgb += (diffuseColor.rgb * 0.9 + 0.09) * max(kante, 0.0);
        }
        totalEmissiveRadiance += diffuseColor.rgb * (max(vArt.w - 1.0, 0.0) * uGlut);
        float fres = 1.0 - saturate(dot(nonPerturbedNormal, normalize(vViewPosition)));
        surfR = fres * fres * fres * ${welt ? '0.22' : 'uFigur.z'} * vGlanz.w;
        surfS = vec4(vGlanz.xyz, 0.75);
        diffuseColor.rgb *= 1.0 + 0.7 * metalnessFactor; // Metall spiegelt mehr, als die Farbpalette hergibt: gleich hell wie vorher
        surfD = max(-vArt.w, 0.0);
        surfW = min(surfD, 1.0) * 0.7 * diffuseColor.rgb / (max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) + 0.05);
        surfT = diffuseColor.rgb;
        if (surfD > 0.55 && surfD <= 1.0) surfT = surfT * 1.1 + uDurch.rgb * uDurch.w * dot(surfT, vec3(0.3, 0.5, 0.2));
      }`;
const SURF_ART_PARS = 'uniform sampler2DArray uRausch;\nuniform vec4 uDurch;\nuniform float uGlut;\nflat varying vec4 vArt;\nflat varying vec4 vGlanz;\nvarying vec3 vKante;\n' + SURF_HIMMEL + SURF_WERTE;
function surfArt(sh, welt, moos) {
  surfUse(sh, ['uRausch', 'uHimmel', 'uRand', 'uArten', 'uGlanz', 'uDurch', 'uGlut']);
  if (welt) { surfUse(sh, ['uWiese', 'uPfad', 'uPfadC', 'uFarben']); Object.assign(sh.uniforms, groundUniforms()); }
  sh.vertexShader = `attribute float aArt;\nattribute vec3 aKante;\nvarying vec3 vKante;\nuniform vec4 uArten[${SURF_U.uArten.value.length}];\nuniform vec4 uGlanz[${SURF_U.uArten.value.length}];\nflat varying vec4 vArt;\nflat varying vec4 vGlanz;\n${welt ? '' : 'uniform vec3 uFigur;\nvarying vec3 vRuhe;\n'}`
    + surfPut(sh.vertexShader, 'project_vertex', welt ? `vKante = aKante; int nr = int(aArt + 0.5); vArt = uArten[nr]; vGlanz = uGlanz[nr];
      vFuss = vec4(0.0, 0.0, 0.0, 9.0);
      if (distance(vWPos, cameraPosition) < 60.0) { float gh = groundH(vWPos.xz); vFuss = vec4(wiese(vWPos.xz, gh), gh < ${(CONFIG.WATER_LEVEL + 0.15).toFixed(2)} ? 9.0 : vWPos.y - gh); }` : `vKante = aKante; int nr = int(aArt + uFigur.x + 0.5); vArt = uArten[nr]; vGlanz = uGlanz[nr];
      vRuhe = position * (uFigur.y > 0.0 ? vec3(uFigur.y) : vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz)));`);
  if (moos) surfUse(sh, ['uMoos']);
  if (welt) sh.vertexShader = 'varying vec4 vFuss;\n' + SURF_WIESE + GLSL_GROUND + sh.vertexShader;
  let f = SURF_ART_PARS + (welt ? 'uniform vec4 uPfad;\nuniform vec2 uPfadC;\nuniform vec3 uFarben[5];\nvarying vec4 vFuss;\n' : 'uniform vec3 uFigur;\nvarying vec3 vRuhe;\n') + (moos ? 'uniform vec4 uMoos;\n' : '') + surfPut(sh.fragmentShader, 'normal_fragment_maps', surfArtFrag(welt, moos));
  f = surfPut(f.replace('#include <lights_fragment_begin>', surfLicht()), 'lights_physical_pars_fragment', SURF_STIL);
  f = surfPut(f, 'lights_fragment_maps', `{ float gl = 1.0 - material.roughness; vec3 h = surfHimmel(reflect(-geometryViewDir, normal), material.roughness);
    // Metall spiegelt die Helligkeit des Himmels, kaum seine Farbe: Unter blauem Himmel würde Gold sonst oliv
    radiance += mix(h, vec3(dot(h, vec3(0.32, 0.56, 0.12))), metalnessFactor) * gl * (0.4 + 1.2 * metalnessFactor);
    reflectedLight.indirectSpecular += uHimmel[1] * (uRand.w * surfR * saturate(dot(nonPerturbedNormal, viewMatrix[1].xyz) * 0.6 + 0.5)); }`);
  sh.fragmentShader = f;
}
// Requisiten: feste Dinge in der Welt. Hängt an addWind (gfx.js); vWPos ist dort die Lage vor dem Wiegen
Surf.props = function (m) {
  const moos = this.fine;
  if (this.on) surfHook(m, 'art' + (moos ? '2' : ''), (sh) => surfArt(sh, true, moos));
  return m;
};
// Figuren und lose Teile (hängt an mat() in gfx.js): Das Muster klebt am Modell, auch wenn es sich bewegt.
// art: Art für das ganze Material (Teile ohne aArt); groesse: Maßstab des Modells, 0 = aus der Skalierung des Teils.
// Randlicht: m.userData.rand (addRim in gfx.js), ohne Angabe dezent. Juwelen und Münzen haben große ebene Flächen;
// dort überzöge es die ganze Fläche und bliche die Beute aus
Surf.figur = function (m, art, groesse) {
  if (!this.on || !m.isMeshStandardMaterial) return m;
  const v = new THREE.Vector3(SURF_NR[art] || 0, groesse || 0, m.userData.rand !== undefined ? m.userData.rand : art === 'juwel' || art === 'gold' ? 0.1 : 0.4);
  surfHook(m, 'figur', (sh) => { surfArt(sh, false); sh.uniforms.uFigur = { value: v }; });
  return m;
};

// ---------- Arten bestimmen ----------
// Requisiten: Grün ist Laub, Braun Holz, Grau Stein – mit Ausnahmen je Requisit (Schlüssel in Props bzw.
// MAP_SHAPES). gruen/braun/grau/gelb: Art für diese Farbe; alles: für das ganze Stück; satt: kräftige Farben
const SURF_KEYS = {
  pine: { gruen: 'nadeln', braun: 'rinde' }, pineRound: { gruen: 'nadeln', braun: 'rinde' },
  pineAutumn: { satt: 'nadeln', gruen: 'nadeln', braun: 'rinde', grau: 'rinde' }, pineAutumnY: { satt: 'nadeln', gruen: 'nadeln', braun: 'rinde', grau: 'rinde' },
  deadTree: { alles: 'rinde' }, deadTreeB: { alles: 'rinde' }, deadTreeS: { alles: 'rinde' }, stump: { alles: 'rinde' }, lumber: { alles: 'rinde' },
  busch: { alles: 'blaetter' }, reed: { alles: 'halm' }, lily: { alles: 'halm' }, blume: { alles: 'halm' }, pilz: { alles: 'pilz' },
  rockA: { grau: 'fels' }, rockB: { grau: 'fels' }, rockC: { grau: 'fels' },
  fence: { alles: 'eisen' }, fenceBroken: { alles: 'eisen' }, fencePost: { alles: 'mauer' }, cross: { alles: 'brett' },
  lantern: { grau: 'eisen', braun: 'brett', satt: 'glut' }, torch: { grau: 'eisen', satt: 'glut', braun: 'brett' }, campfire: { satt: 'glut', grau: 'mauer' }, leuchtpilz: { alles: 'leuchtpilz' },
  pumpkin: { satt: 'kuerbis', braun: 'rinde', grau: 'rinde' }, jack: { satt: 'kuerbis', braun: 'kuerbis', grau: 'neutral' },
  candles: { grau: 'pilz', braun: 'neutral' }, skull: { alles: 'knochen' }, sack: { alles: 'stoff' },
  chest: { satt: 'gold', braun: 'brett', grau: 'eisen' }, chestFar: { satt: 'gold', braun: 'brett', grau: 'eisen' },
  barrel: { satt: 'brett', braun: 'brett', grau: 'eisen' }, crate: { satt: 'brett', braun: 'brett', grau: 'eisen' },
  house: { satt: 'dach', grau: 'mauer' }, windmill: { satt: 'brett', braun: 'dach', grau: 'mauer' }, well: { satt: 'brett', braun: 'dach', grau: 'mauer' },
  crypt: { satt: 'dach', braun: 'dach' }, fenceWood: { satt: 'brett', braun: 'brett' },
};
// Gegner aus Grundformen, Geschosse und Hüte: hex = Art für genau diese Farbe, alles = der Rest
Object.assign(SURF_KEYS, {
  slime: { alles: 'gelee' }, bigSlime: { alles: 'gelee' }, ghost: { alles: 'geist' }, bat: { alles: 'fell', hex: { ff3b3b: 'glut' } }, bomber: { alles: 'pilz' }, spitter: { alles: 'halm' },
  lavaSlime: { alles: 'glut', hex: { '3a2622': 'fels', '2a1a18': 'fels' } },
  boar: { alles: 'fell', hex: { d99a86: 'haut' } }, hedgehog: { alles: 'fell', hex: { c9a07a: 'haut' } }, spider: { alles: 'panzer', hex: { ff3b3b: 'glut', ff6a5a: 'glut' } },
  golem: { alles: 'glut', hex: { '7c7f86': 'fels', '6c6f76': 'fels', '8e9199': 'fels', '9a9da5': 'fels', '5e9c46': 'moos' } },
  shaman: { alles: 'leder', hex: { '6fb44f': 'haut', '7cc35a': 'haut', '8fd46a': 'haut', e9e4d4: 'knochen', '7a5a3a': 'griff' } },
  kobold: { alles: 'haut', hex: { dfe6ee: 'stahl', '6a4428': 'griff', ffd166: 'gold', ffe14a: 'glut' } },
  troll: { alles: 'haut', hex: { '8a8478': 'fels', '7a4f2a': 'griff', f4f0e2: 'knochen', '3a4a2a': 'haar' } },
  mimic: { alles: 'brett', hex: { ffcf4a: 'gold', fff6e0: 'knochen', ff7aa8: 'haut', '5a0a1a': 'haut' } },
  treasure: { alles: 'stoff', hex: { ffcf33: 'gold', '86cc4e': 'haut', '5f9a38': 'haut', '6a3d22': 'leder', '7a4a26': 'leder' } },
  waffe: { waffe: true }, thorn: { alles: 'halm' }, falcon: { alles: 'fell' },
  skeleton: { alles: 'neutral' }, darkKnight: { alles: 'neutral' }, shieldBearer: { alles: 'neutral' }, frost: { alles: 'neutral' },
  crown: { waffe: true }, halo: { alles: 'neutral' }, propeller: { waffe: true }, mushroom: { alles: 'pilz' }, flowers: { alles: 'halm' }, tophat: { alles: 'stoff' }, witch: { alles: 'stoff' }, party: { alles: 'stoff' }, devil: { alles: 'leder' },
});
if (typeof ENEMIES !== 'undefined') for (const k in ENEMIES) if (SURF_KEYS[k]) SURF_KEYS[k].augen = true;
for (const k of ['pillar', 'pillarBroken', 'arch', 'column', 'gravestone', 'grave', 'graveB', 'crypt']) SURF_KEYS[k] = Object.assign({ grau: 'mauer' }, SURF_KEYS[k]);
const _surfC = new THREE.Color(), _surfHsl = { h: 0, s: 0, l: 0 };
// Art einer Farbe nach der Tabelle K (siehe oben)
function surfKind(r, g, b, K) {
  const q = _surfC.setRGB(r, g, b).getHSL(_surfHsl, THREE.SRGBColorSpace), ex = K.hex && K.hex[_surfC.getHexString()];
  if (ex) return ex;
  if (K.augen && (r + g + b > 2.97 || r + g + b < 0.045)) return 'auge'; // reines Weiß und Schwarz
  if (K.alles) return K.alles;
  if (K.waffe) {
    if (q.s < 0.3 || (q.h > 0.5 && q.h < 0.72 && q.s < 0.55)) return 'stahl';
    if (q.h > 0.08 && q.h < 0.17 && q.l > 0.42 && q.s > 0.5) return 'gold';
    return q.h < 0.12 && q.s < 0.6 && q.l < 0.62 ? 'griff' : 'neutral';
  }
  if (q.h > 0.17 && q.h < 0.52 && q.s > 0.18) return K.gruen || 'blaetter';
  if (q.s < 0.2) return K.grau || 'fels';
  if (q.h > 0.15 && q.h < 0.93) return 'neutral';
  return K.satt && q.s > 0.42 ? K.satt : K.braun || (q.s < 0.7 && q.l < 0.62 ? 'rinde' : 'neutral');
}
// Hängt jeder Ecke die Nummer ihrer Art an (einmal je Geometrie; clone() nimmt sie mit)
Surf.tag = function (geo, key) {
  if (!this.on || !geo || geo.attributes.aArt || !geo.attributes.color) return geo;
  const c = geo.attributes.color, art = new Float32Array(c.count), K = SURF_KEYS[key] || {};
  for (let i = 0, lr = -1, lg = -1, lb = -1, n = 0; i < c.count; i++) {
    const r = c.getX(i), g = c.getY(i), b = c.getZ(i);
    if (r !== lr || g !== lg || b !== lb) { n = SURF_NR[surfKind(r, g, b, K)]; lr = r; lg = g; lb = b; } // meist dieselbe wie eben
    art[i] = n;
  }
  geo.setAttribute('aArt', new THREE.BufferAttribute(art, 1));
  return this.kanten(geo, this.krone(geo, art));
};
// Figuren mit Farbpalette (KayKit, 8 × 4 Felder): Jedes Feld ist eine Sache. Ein Buchstabe je Feld, zeilenweise
const SURF_ZEICHEN = { h: 'haut', r: 'haar', a: 'auge', s: 'stoff', l: 'leder', m: 'stahl', g: 'griff', j: 'juwel', k: 'knochen', f: 'fell', o: 'gold' };
const SURF_PALETTE = {
  knight: 'hramlllm' + 'smmmmggl' + '........' + '........',
  archer: 'hramlll.' + 'ssmmgggl' + 's..lllss' + '........',
  mage:   'hrammllm' + 'sssmmggs' + 'jljlllgh' + '........',
  dwarf:  'hramlllf' + 'sssmmggf' + 'mmmllllf' + '.gllllll',
  skel:   'hramms.l' + 'kkkmmkkk' + 'jjssllll' + 'mmmmmmmm',
};
SURF_PALETTE.ninja = SURF_PALETTE.archer;
Surf.tagPalette = function (geo, key) {
  const P = SURF_PALETTE[key];
  if (!this.on || !P || !geo.attributes.uv || geo.attributes.aArt) return geo;
  const uv = geo.attributes.uv, n = uv.count, art = new Float32Array(n), I = geo.index, feld = new Int8Array(n).fill(-1);
  // Feld aus der Mitte des Dreiecks: Ecken liegen oft genau auf der Grenze zum Nachbarfeld
  for (let t = 0, c = I ? I.count : n; t < c; t += 3) {
    const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, d = I ? I.getX(t + 2) : t + 2;
    const u = (uv.getX(a) + uv.getX(b) + uv.getX(d)) / 3, v = (uv.getY(a) + uv.getY(b) + uv.getY(d)) / 3;
    const k = clamp(Math.floor((u - Math.floor(u)) * 8), 0, 7) + clamp(Math.floor((v - Math.floor(v)) * 4), 0, 3) * 8;
    if (feld[a] < 0) feld[a] = k;
    if (feld[b] < 0) feld[b] = k;
    if (feld[d] < 0) feld[d] = k;
  }
  for (let i = 0; i < n; i++) {
    if (feld[i] < 0) feld[i] = clamp(Math.floor(uv.getX(i) * 8), 0, 7) + clamp(Math.floor(uv.getY(i) * 4), 0, 3) * 8;
    art[i] = SURF_NR[SURF_ZEICHEN[P[feld[i]]]] || 0;
  }
  geo.setAttribute('aArt', new THREE.BufferAttribute(art, 1));
  return geo;
};

// ---------- Baumkronen (Stylized Tree Shading) ----------
// Kiefern, Laubbäume und Büsche bestehen aus wenigen groben Kegeln und Kugeln. Damit sie wie gemalte Kronen aussehen
// statt wie Plastik, bekommt jede Ecke des Laubs zwei Dinge: eine Normale, die zur Hälfte weich vom Kern ihrer Etage
// nach außen zeigt (runde Lichtflächen, die Facetten bleiben zu ahnen), und drei Werte für den Shader – Höhe in der
// Etage (Unterseiten 0), Höhe in der ganzen Krone (0: keine Krone, nur Halme und einzelne Blätter), Abstand vom Stamm
// (0…127, bei freien Etagen 128…255). Gibt es kein Laub, kommt null zurück; sonst die Werte und welche Ecken Laub sind.
Surf.krone = function (geo, art) {
  const P = geo.attributes.position, N = geo.attributes.normal, I = geo.index, n = P.count, A = SURF_NR.nadeln, B = SURF_NR.blaetter;
  if (!N) return null;
  let any = false;
  for (let i = 0; i < n && !any; i++) any = art[i] === A || art[i] === B;
  if (!any) return null;
  // zusammenhängende Teile (Etagen, Kugeln) finden: gleiche Orte und Dreiecke verbinden
  const eltern = new Int32Array(n), ort = new Int32Array(n), orte = new Map(), wurzel = (i) => { while (eltern[i] !== i) i = eltern[i] = eltern[eltern[i]]; return i; };
  for (let i = 0; i < n; i++) {
    const k = Math.round(P.getX(i) * 500) + ',' + Math.round(P.getY(i) * 500) + ',' + Math.round(P.getZ(i) * 500) + ',' + art[i], o = orte.get(k);
    if (o === undefined) orte.set(k, i);
    eltern[i] = ort[i] = o === undefined ? i : o;
  }
  const unten = [];
  for (let t = 0, c = I ? I.count : n; t < c; t += 3) {
    const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, d = I ? I.getX(t + 2) : t + 2;
    if (art[a] !== art[b] || art[a] !== art[d]) continue;
    // Unterseiten trennen die Etagen: Das Modell ist oft aus einem Stück
    _kA.fromBufferAttribute(P, a); _kB.fromBufferAttribute(P, b).sub(_kA); _kC.fromBufferAttribute(P, d).sub(_kA);
    if (_kB.cross(_kC).normalize().y < -0.25) { unten.push(a, b, d); continue; }
    const w = wurzel(a); eltern[wurzel(b)] = w; eltern[wurzel(d)] = w;
  }
  const T = new Map(), laub = new Uint8Array(n);
  let y0 = 1e9, y1 = -1e9;
  for (let i = 0; i < n; i++) if (art[i] === A || art[i] === B) {
    laub[i] = 1;
    const w = wurzel(i), x = P.getX(i), y = P.getY(i), z = P.getZ(i);
    let q = T.get(w);
    if (!q) T.set(w, q = { a: [1e9, 1e9, 1e9], b: [-1e9, -1e9, -1e9], tief: 1e9 });
    q.a[0] = Math.min(q.a[0], x); q.a[1] = Math.min(q.a[1], y); q.a[2] = Math.min(q.a[2], z);
    q.b[0] = Math.max(q.b[0], x); q.b[1] = Math.max(q.b[1], y); q.b[2] = Math.max(q.b[2], z);
    y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  // Unterseiten gehören zu der Etage, an deren unterem Rand sie hängen – nicht zu der, auf der sie aufliegen. Vom Rand
  // aus geht es von Dreieck zu Dreieck nach innen
  const breit = (q) => Math.max(q.b[0] - q.a[0], q.b[2] - q.a[2]) / 2, etage = (q) => q.b[1] - q.a[1] >= 0.3 && breit(q) >= 0.3; // sonst Halme, einzelne Blätter
  const hang = new Map(), drunter = new Uint8Array(n);
  for (const i of unten) if (laub[i]) {
    const q = T.get(wurzel(i));
    drunter[i] = 1;
    if (etage(q) && P.getY(i) < q.a[1] + (q.b[1] - q.a[1]) * 0.35) hang.set(ort[i], q);
  }
  for (let neu = true; neu;) {
    neu = false;
    for (let t = 0; t < unten.length; t += 3) {
      const q = hang.get(ort[unten[t]]) || hang.get(ort[unten[t + 1]]) || hang.get(ort[unten[t + 2]]);
      if (q) for (let e = 0; e < 3; e++) if (!hang.has(ort[unten[t + e]])) { hang.set(ort[unten[t + e]], q); neu = true; }
    }
  }
  for (const [i, q] of hang) if (art[i] === A) q.tief = Math.min(q.tief, P.getY(i));
  // Etagen, auf denen die nächste sitzt (Tanne): Ihr oberes Ende liegt im Schatten
  const E = [...T.values()];
  for (const q of E) {
    q.frei = !E.some((o) => o !== q && o.b[1] > q.b[1] + 0.1 && Math.min(o.a[1], o.tief) < q.b[1] + 0.1 && Math.hypot(o.a[0] + o.b[0] - q.a[0] - q.b[0], o.a[2] + o.b[2] - q.a[2] - q.b[2]) < breit(q));
  }
  // Der Stamm endet oft genau unter der Krone; durch die Lücken im Saum sähe man dort Luft. Er wächst ein Stück hinein
  const rock = E.filter(etage).sort((a, b) => a.a[1] - b.a[1])[0];
  if (rock) {
    const ziel = rock.a[1] + 0.25 * (rock.b[1] - rock.a[1]);
    let ende = -1e9;
    for (let i = 0; i < n; i++) if (!laub[i]) ende = Math.max(ende, P.getY(i));
    if (ende < ziel && ende > Math.min(rock.a[1], rock.tief) - 0.15) for (let i = 0; i < n; i++) if (!laub[i] && P.getY(i) > ende - 0.02) P.setY(i, ziel);
  }
  const W = new Uint8Array(n * 3), u8 = (v) => Math.round(clamp(v, 0, 1) * 255);
  for (let i = 0; i < n; i++) if (laub[i]) {
    const q = (drunter[i] && hang.get(ort[i])) || T.get(wurzel(i)), r = breit(q);
    if (!etage(q)) continue;
    const dx = (P.getX(i) - (q.a[0] + q.b[0]) / 2) / r, dz = (P.getZ(i) - (q.a[2] + q.b[2]) / 2) / r, h = (P.getY(i) - q.a[1]) / (q.b[1] - q.a[1]);
    const seite = N.getY(i) >= -0.25; // Unterseiten zählen ganz zum Saum
    W[i * 3] = seite ? u8(h) : 0; W[i * 3 + 1] = Math.max(4, u8((P.getY(i) - y0) / (y1 - y0 || 1))); W[i * 3 + 2] = (u8(Math.hypot(dx, dz)) >> 1) + (q.frei ? 128 : 0);
    if (!seite && art[i] === A) continue; // flache Böden der Nadel-Etagen; Laubkugeln sind auch unten rund
    _kA.set(dx, h * 1.1 - 0.3, dz).normalize();
    _kB.fromBufferAttribute(N, i).multiplyScalar(0.45).addScaledVector(_kA, 0.55).normalize();
    N.setXYZ(i, _kB.x, _kB.y, _kB.z);
  }
  return { W, laub };
};

// ---------- Helle Kanten (Stylized Edge Highlights) ----------
// Sucht die harten, nach außen gewölbten Kanten eines Modells (die Normalen der Nachbardreiecke weichen ab) und hängt
// jeder Dreiecksecke drei Werte an (aKante): Für eine harte Seite sind die beiden Ecken an ihr 1 und die gegenüber 0,
// weiche Seiten stehen auf 0. Der Shader kennt so an jedem Punkt den Abstand zur nächsten harten Kante. Ecken, an
// denen verschiedene Werte zusammentreffen, werden verdoppelt; die Reihenfolge der Dreiecke bleibt.
const _kA = new THREE.Vector3(), _kB = new THREE.Vector3(), _kC = new THREE.Vector3();
// krone: Werte der Baumkronen (Surf.krone); deren Ecken haben keine Kanten, dort stehen diese Werte in aKante
Surf.kanten = function (geo, krone) {
  if (!this.on || !geo.attributes.normal || geo.attributes.aKante) return geo;
  let R = this.kantenRechnen(geo.attributes.position, geo.attributes.normal, geo.index, krone && krone.laub);
  if (!R && !krone) return geo;
  if (!R) R = { kante: new Uint8Array(krone.W.length), quelle: [] };
  if (krone) for (let i = 0; i < krone.W.length; i++) if (krone.laub[(i / 3) | 0]) R.kante[i] = krone.W[i];
  if (R.quelle.length) {
    for (const k in geo.attributes) geo.setAttribute(k, new THREE.BufferAttribute(this.kantenErweitern(geo.attributes[k].array, geo.attributes[k].itemSize, R.quelle), geo.attributes[k].itemSize, geo.attributes[k].normalized));
    geo.setIndex(new THREE.BufferAttribute(R.idx, 1));
  }
  geo.setAttribute('aKante', new THREE.BufferAttribute(R.kante, 3, true));
  return geo;
};
// Werte der verdoppelten Ecken hinten anhängen
Surf.kantenErweitern = function (A, s, quelle) {
  const n = A.length / s, o = new A.constructor((n + quelle.length) * s);
  o.set(A);
  for (let i = 0; i < quelle.length; i++) for (let k = 0; k < s; k++) o[(n + i) * s + k] = A[quelle[i] * s + k];
  return o;
};
Surf.kantenRechnen = function (P, N, I, laub) {
  const n = P.count, nt = (I ? I.count : n) / 3, ort = new Int32Array(n), orte = new Map(), at = (t, c) => (I ? I.getX(t * 3 + c) : t * 3 + c);
  let gr = 1e-6;
  for (let i = 0; i < n; i++) gr = Math.max(gr, Math.abs(P.getX(i)), Math.abs(P.getY(i)), Math.abs(P.getZ(i)));
  const f = 30000 / gr; // gleicher Ort: auf 1/30000 der Größe genau, als eine Zahl (3 × 16 Bit)
  for (let i = 0; i < n; i++) {
    const k = ((Math.round(P.getX(i) * f) + 32768) * 65536 + Math.round(P.getY(i) * f) + 32768) * 65536 + Math.round(P.getZ(i) * f) + 32768;
    let o = orte.get(k);
    if (o === undefined) orte.set(k, o = orte.size);
    ort[i] = o;
  }
  const F = new Float32Array(nt * 3), seiten = new Map(), hart = new Uint8Array(nt), m = orte.size;
  let any = false;
  for (let t = 0; t < nt; t++) {
    if (laub && laub[at(t, 0)]) continue;
    _kA.fromBufferAttribute(P, at(t, 0)); _kB.fromBufferAttribute(P, at(t, 1)).sub(_kA); _kC.fromBufferAttribute(P, at(t, 2)).sub(_kA);
    _kB.cross(_kC).normalize().toArray(F, t * 3);
    for (let e = 0; e < 3; e++) { // Seite e liegt der Ecke e gegenüber
      const a = at(t, (e + 1) % 3), b = at(t, (e + 2) % 3), x = ort[a], y = ort[b];
      if (x === y) continue;
      const k = x < y ? x * m + y : y * m + x, s = seiten.get(k);
      if (s === undefined) { seiten.set(k, t * 3 + e); continue; }
      const t2 = Math.floor(s / 3), e2 = s % 3, cos = F[t * 3] * F[t2 * 3] + F[t * 3 + 1] * F[t2 * 3 + 1] + F[t * 3 + 2] * F[t2 * 3 + 2];
      if (cos > 0.93 || cos < -0.98) continue; // unter 21° bzw. Rückseite
      // nach außen gewölbt? Die dritte Ecke des Nachbarn liegt dann hinter der eigenen Fläche
      _kA.fromBufferAttribute(P, at(t2, e2)).sub(_kB.fromBufferAttribute(P, a));
      if (_kA.x * F[t * 3] + _kA.y * F[t * 3 + 1] + _kA.z * F[t * 3 + 2] > -1e-5) continue;
      // hart? An der gemeinsamen Ecke zeigen die Normalen auseinander
      const a2 = ort[at(t2, (e2 + 1) % 3)] === x ? at(t2, (e2 + 1) % 3) : at(t2, (e2 + 2) % 3);
      if (N.getX(a) * N.getX(a2) + N.getY(a) * N.getY(a2) + N.getZ(a) * N.getZ(a2) > 0.94) continue;
      hart[t] |= 1 << e; hart[t2] |= 1 << e2; any = true;
    }
  }
  if (!any) return null;
  // Muster je Dreiecksecke; eine Ecke mit mehreren Mustern wird verdoppelt
  const muster = new Int16Array(n).fill(-1), neu = new Map(), quelle = [], wert = [], idx = new Uint32Array(nt * 3);
  for (let t = 0; t < nt; t++) for (let c = 0; c < 3; c++) {
    const i = at(t, c), w = hart[t] & ~(1 << c);
    if (muster[i] < 0 || muster[i] === w) { muster[i] = w; idx[t * 3 + c] = i; continue; }
    const k = i * 8 + w;
    let j = neu.get(k);
    if (j === undefined) { neu.set(k, j = n + quelle.length); quelle.push(i); wert.push(w); }
    idx[t * 3 + c] = j;
  }
  const kante = new Uint8Array((n + quelle.length) * 3);
  for (let i = 0; i < n + quelle.length; i++) { const w = i < n ? Math.max(0, muster[i]) : wert[i - n]; for (let e = 0; e < 3; e++) if (w & (1 << e)) kante[i * 3 + e] = 255; }
  return { kante, quelle, idx: n + quelle.length > 65535 ? idx : new Uint16Array(idx) };
};

// ---------- Karte ----------
// Werte der Karte (applyLook): Umgebungshimmel, Farbe des Durchlichts, Lagen und Farben des Bodens
Surf.look = function (L) {
  if (!this.on) return;
  // Bodenfarben stehen in TC (world.js, schon auf die Karte eingestellt): Nicht jede Karte nennt alle
  const U = SURF_U, c = L.colors, H = U.uHimmel.value, F = U.uFarben.value, G = U.uLagen.value, ex = c.extra, s = L.surf || {};
  // Himmel als Umgebung: etwas blasser als am Himmel selbst, unten der beleuchtete Boden
  const grau = (q, k) => { const l = q.r * 0.25 + q.g * 0.6 + q.b * 0.15; q.r += (l - q.r) * k; q.g += (l - q.g) * k; q.b += (l - q.b) * k; };
  H[0].set(L.sky.mid).lerp(_surfC.set(L.sky.top), 0.4); grau(H[0], 0.35); H[1].set(L.sky.bottom); H[2].set(c.grassMid).multiplyScalar(0.7); grau(H[2], 0.4);
  const lage = (name, k) => SURF_LAGEN.indexOf(name) + k / 8;
  if (ex === 'frost') G[0].set(lage('schnee', 0.22), 0.9, 0.72, 0.3); else G[0].set(lage('gras', 0.27), 0.9, 0.92, 0.75);
  G[1].set(lage('erde', 0.3), 1.0, 0.88, 0.8);
  if (ex === 'moor') G[2].set(lage('erde', 0.3), 0.7, 0.5, 0.6); else G[2].set(lage('laub', 0.42), 1.0, 0.72, 1.0);
  G[3].set(lage('fels', 0.2), 1.3, 0.82, 0.8);
  // Torf und Laub etwas gedämpft: Der Boden soll sich nicht vor Held und Gegner drängen
  if (ex === 'moor') { F[0].copy(TC.bog).lerp(TC.grassMid, 0.35); F[1].copy(TC.bog).lerp(TC.dirt, 0.5); }
  else { F[0].copy(TC.leafA).lerp(TC.dirtDark, 0.45); F[1].copy(TC.leafB).lerp(TC.dirt, 0.4).multiplyScalar(0.85); }
  F[2].copy(TC.dirtDark); F[3].copy(TC.dirt); F[4].copy(TC.rock);
  U.uPfad.value.set(PATH[0], PATH[1], PATH[2], PATH[3]); U.uPfadC.value.set(PATH[4], CONFIG.MAP_HALF);
  U.uNass.value.set(ex === 'frost' ? 0 : 1, ex === 'moor' ? 1 : 0, ex === 'frost' ? 1 : 0);
  const wi = U.uWiese.value;
  [c.grassDeep, c.grassMid, c.grassLight, c.grassShade, c.grassSun, c.meadow].forEach((h, i) => wi[i].set(h));
  // Licht auf ebenem Boden (Sonne und Himmel), damit die unbeleuchteten Halme dazu passen
  const sc = _surfC.set(L.sun.color).multiplyScalar(L.sun.power * GFX.sunDir.y), wl = U.uWieseLicht.value.set(sc.r, sc.g, sc.b), hc = _surfC.set(L.hemi.sky);
  wl.set(wl.x + hc.r * L.hemi.power, wl.y + hc.g * L.hemi.power, wl.z + hc.b * L.hemi.power).multiplyScalar(1 / Math.PI);
  const mo = _surfC.set(s.moos ? s.moos[0] : 0x6f9a3c);
  U.uMoos.value.set(mo.r, mo.g, mo.b, s.moos ? s.moos[1] : 0.9);
  // Randlicht: Zielfarbe der Karte geteilt durch das Sonnenlicht (im Shader kommt das Licht samt Schatten wieder dazu)
  const rf = s.rand || [1.0, 0.92, 0.76, 1.5, 0.35], sl = _surfC.set(L.sun.color).multiplyScalar(L.sun.power);
  U.uRand.value.set((rf[0] * rf[3]) / sl.r, (rf[1] * rf[3]) / sl.g, (rf[2] * rf[3]) / sl.b, rf[4]);
  const d = s.durch || [0.55, 0.62, 0.08, 1];
  U.uDurch.value.set(d[0] * d[3], d[1] * d[3], d[2] * d[3], d[4] || 1);
};
