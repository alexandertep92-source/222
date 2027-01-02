#!/usr/bin/env python3
"""Arschhero – Effekt-Bilder backen: Bilderbogen (Explosion, Staub, Flamme) und Bodenspuren.

Alles hier ist gerechnet, keine Vorlage und kein fremdes Bild:
  - Bilderbogen: Explosion und Staub bestehen aus quellenden, rollenden Rauchballen, die Flamme aus einer kleinen
    3D-Strömungssimulation (Hitze, Auftrieb, Wirbel). Der Würfel wird von der Seite durchleuchtet und Bild für Bild
    abgelegt: Rot = Glut, Grün = Dichte, Blau = Licht auf dem Rauch. Die Farben mischt erst das Spiel
    (web/js/effekte.js), deshalb reicht ein Bogen für Feuer, Eis, Gift und Magie.
  - Bodenspuren: Brandflecken, Risse, Kleckse, Eisblumen, Abdrücke. Rot = Deckung, Grün = Höhe (0,5 = Boden),
    Blau = Glut in den Ritzen.

Aufruf (braucht numpy, scipy, numba, Pillow):
  python3 spiel/tools/effekte.py            -> schreibt web/assets/effekte.js
  python3 spiel/tools/effekte.py --bilder D -> legt die Bögen zusätzlich als PNG in D ab
"""
import argparse
import base64
import io
import os

import numpy as np
import scipy.fft as sf
import scipy.ndimage as nd
from numba import njit, prange
from PIL import Image

ZELLE = 128           # Kantenlänge eines Bildes im Bilderbogen
SPALTEN, ZEILEN = 8, 8  # Bogen: 32 Bilder Explosion, 16 Bilder Staub, 16 Bilder Flamme
WERK = min(4, os.cpu_count() or 1)


# ---------- Strömung ----------
@njit(parallel=True, fastmath=True, cache=True)
def tragen(dst, src, u, v, w, s):
    """Halb-Lagrange: Woher kommt der Stoff in dieser Zelle? s = dt * Gitterzellen je Längeneinheit."""
    n = src.shape[0]
    m = n - 1.001
    for k in prange(n):
        for j in range(n):
            for i in range(n):
                x = min(max(i - s * u[k, j, i], 0.0), m)
                y = min(max(j - s * v[k, j, i], 0.0), m)
                z = min(max(k - s * w[k, j, i], 0.0), m)
                a = int(x); b = int(y); c = int(z)
                x -= a; y -= b; z -= c
                p = (src[c, b, a] * (1 - x) + src[c, b, a + 1] * x) * (1 - y) + (src[c, b + 1, a] * (1 - x) + src[c, b + 1, a + 1] * x) * y
                q = (src[c + 1, b, a] * (1 - x) + src[c + 1, b, a + 1] * x) * (1 - y) + (src[c + 1, b + 1, a] * (1 - x) + src[c + 1, b + 1, a + 1] * x) * y
                dst[k, j, i] = p * (1 - z) + q * z


@njit(parallel=True, fastmath=True, cache=True)
def nachschaerfen(dst, vor, zur, src, u, v, w, s):
    """MacCormack: den Fehler des Tragens zur Hälfte zurücknehmen, begrenzt auf die Werte ringsum (keine Überschwinger)."""
    n = src.shape[0]
    m = n - 1.001
    for k in prange(n):
        for j in range(n):
            for i in range(n):
                a = int(min(max(i - s * u[k, j, i], 0.0), m))
                b = int(min(max(j - s * v[k, j, i], 0.0), m))
                c = int(min(max(k - s * w[k, j, i], 0.0), m))
                lo = 1e9; hi = -1e9
                for cc in (c, c + 1):
                    for bb in (b, b + 1):
                        for aa in (a, a + 1):
                            q = src[cc, bb, aa]
                            if q < lo: lo = q
                            if q > hi: hi = q
                x = vor[k, j, i] + 0.5 * (src[k, j, i] - zur[k, j, i])
                dst[k, j, i] = min(max(x, lo), hi)


@njit(parallel=True, fastmath=True, cache=True)
def wirbel(u, v, w, fu, fv, fw, eps):
    """Wirbel verstärken (vorticity confinement): hält die kleinen Kringel am Leben, die das Gitter sonst verschluckt."""
    n = u.shape[0]
    ox = np.zeros((n, n, n), np.float32); oy = np.zeros((n, n, n), np.float32); oz = np.zeros((n, n, n), np.float32); om = np.zeros((n, n, n), np.float32)
    for k in prange(1, n - 1):
        for j in range(1, n - 1):
            for i in range(1, n - 1):
                a = (w[k, j + 1, i] - w[k, j - 1, i]) - (v[k + 1, j, i] - v[k - 1, j, i])
                b = (u[k + 1, j, i] - u[k - 1, j, i]) - (w[k, j, i + 1] - w[k, j, i - 1])
                c = (v[k, j, i + 1] - v[k, j, i - 1]) - (u[k, j + 1, i] - u[k, j - 1, i])
                ox[k, j, i] = a; oy[k, j, i] = b; oz[k, j, i] = c; om[k, j, i] = np.sqrt(a * a + b * b + c * c)
    for k in prange(2, n - 2):
        for j in range(2, n - 2):
            for i in range(2, n - 2):
                gx = om[k, j, i + 1] - om[k, j, i - 1]; gy = om[k, j + 1, i] - om[k, j - 1, i]; gz = om[k + 1, j, i] - om[k - 1, j, i]
                l = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-6
                gx /= l; gy /= l; gz /= l
                fu[k, j, i] = eps * (gy * oz[k, j, i] - gz * oy[k, j, i])
                fv[k, j, i] = eps * (gz * ox[k, j, i] - gx * oz[k, j, i])
                fw[k, j, i] = eps * (gx * oy[k, j, i] - gy * ox[k, j, i])


class Stroemung:
    """Würfel mit Kantenlänge 1, n Zellen je Kante. Achsen: [z][y][x], y zeigt nach oben."""

    def __init__(self, n, seed):
        self.n = n
        self.rng = np.random.default_rng(seed)
        z = lambda: np.zeros((n, n, n), np.float32)
        self.u, self.v, self.w, self.heiss, self.russ = z(), z(), z(), z(), z()
        self.a, self.b, self.c = z(), z(), z()
        f = sf.fftfreq(n, 1.0 / n) * 2 * np.pi
        r = sf.rfftfreq(n, 1.0 / n) * 2 * np.pi
        self.kz, self.ky, self.kx = f[:, None, None].astype(np.float32), f[None, :, None].astype(np.float32), r[None, None, :].astype(np.float32)
        self.k2 = self.kx ** 2 + self.ky ** 2 + self.kz ** 2
        self.k2[0, 0, 0] = 1
        g = (np.arange(n, dtype=np.float32) + 0.5) / n
        self.z, self.y, self.x = g[:, None, None], g[None, :, None], g[None, None, :]
        # Rand: alles beruhigen, damit nichts oben hinaus und unten wieder hereinläuft
        def rand(t): return np.clip(np.minimum(t, 1 - t) / 0.06, 0, 1)
        self.ruhe = (rand(self.x) * rand(self.y) * rand(self.z)).astype(np.float32)

    def stoff(self, f, s, scharf):
        tragen(self.a, f, self.u, self.v, self.w, s)
        if not scharf:
            return self.a.copy()
        tragen(self.b, self.a, self.u, self.v, self.w, -s)
        nachschaerfen(self.c, self.a, self.b, f, self.u, self.v, self.w, s)
        return self.c.copy()

    def druck(self, quelle=None):
        """Strömung quellenfrei machen (bis auf die gewollte Ausdehnung quelle)."""
        U, V, W = (sf.rfftn(q, workers=WERK) for q in (self.u, self.v, self.w))
        d = 1j * (self.kx * U + self.ky * V + self.kz * W)
        if quelle is not None:
            d -= sf.rfftn(quelle, workers=WERK)
        p = -d / self.k2
        p[0, 0, 0] = 0
        n = (self.n,) * 3
        self.u = sf.irfftn(U - 1j * self.kx * p, s=n, workers=WERK).astype(np.float32)
        self.v = sf.irfftn(V - 1j * self.ky * p, s=n, workers=WERK).astype(np.float32)
        self.w = sf.irfftn(W - 1j * self.kz * p, s=n, workers=WERK).astype(np.float32)

    def schritt(self, dt, auftrieb, last, kringel, quelle=None):
        s = dt * self.n
        fu, fv, fw = np.zeros_like(self.u), np.zeros_like(self.u), np.zeros_like(self.u)
        wirbel(self.u, self.v, self.w, fu, fv, fw, kringel)
        self.u += dt * fu; self.w += dt * fw
        self.v += dt * (fv + auftrieb * self.heiss - last * self.russ)
        self.druck(quelle)
        self.heiss, self.russ = self.stoff(self.heiss, s, True), self.stoff(self.russ, s, True)
        self.u, self.v, self.w = self.stoff(self.u, s, True), self.stoff(self.v, s, True), self.stoff(self.w, s, True)
        for q in (self.u, self.v, self.w, self.heiss, self.russ):
            q *= self.ruhe


def rauschen(n, seed, stufen, grob):
    """Weiches Rauschen im Würfel (Summe geglätteter Zufallsgitter), Mittel 0, etwa -1…1."""
    rng = np.random.default_rng(seed)
    out = np.zeros((n, n, n), np.float32)
    amp = 1.0
    for s in range(stufen):
        m = grob * 2 ** s
        g = rng.standard_normal((m, m, m)).astype(np.float32)
        out += amp * nd.zoom(np.pad(g, 1, mode='wrap'), n / m, order=3, mode='wrap')[:n, :n, :n]
        amp *= 0.55
    return out / (np.abs(out).max() + 1e-6)


# ---------- Durchleuchten ----------
@njit(parallel=True, fastmath=True, cache=True)
def licht(russ, dicht, lx, lz):
    """Wie viel Sonne kommt an? Von oben nach unten, leicht schräg (lx, lz: Versatz je Zelle)."""
    n = russ.shape[0]
    L = np.ones((n, n, n), np.float32)
    for j in range(n - 2, -1, -1):
        for k in prange(n):
            for i in range(n):
                x = min(max(i + lx, 0.0), n - 1.001); z = min(max(k + lz, 0.0), n - 1.001)
                a = int(x); c = int(z); fx = x - a; fz = z - c
                q = (L[c, j + 1, a] * (1 - fx) + L[c, j + 1, a + 1] * fx) * (1 - fz) + (L[c + 1, j + 1, a] * (1 - fx) + L[c + 1, j + 1, a + 1] * fx) * fz
                r = (russ[c, j + 1, a] * (1 - fx) + russ[c, j + 1, a + 1] * fx) * (1 - fz) + (russ[c + 1, j + 1, a] * (1 - fx) + russ[c + 1, j + 1, a + 1] * fx) * fz
                L[k, j, i] = q * np.exp(-dicht * r)
    return L


@njit(parallel=True, fastmath=True, cache=True)
def durchleuchten(heiss, russ, L, px, neig, dicht, glut, mitte, nah):
    """Bild px*px: Strahlen von vorn (+z), Kamera um neig nach unten geneigt, nah < 1 holt heran. Liefert Glut, Dichte, Licht."""
    n = heiss.shape[0]
    aus = np.zeros((px, px, 3), np.float32)
    cn, sn = np.cos(neig), np.sin(neig)
    schritte = int(n * 1.5)
    for py in prange(px):
        for qx in range(px):
            sx = ((qx + 0.5) / px - 0.5) * nah; sy = (0.5 - (py + 0.5) / px) * nah
            durch = 1.0; e = 0.0; h = 0.0; g = 0.0
            for t in range(schritte):
                d = 0.75 - 1.5 * (t + 0.5) / schritte
                y = sy * cn + d * sn + mitte; z = -sy * sn + d * cn + 0.5; x = sx + 0.5
                if x <= 0.01 or x >= 0.985 or y <= 0.01 or y >= 0.985 or z <= 0.01 or z >= 0.985:
                    continue
                fx = x * n - 0.5; fy = y * n - 0.5; fz = z * n - 0.5
                a = int(fx); b = int(fy); c = int(fz)
                fx -= a; fy -= b; fz -= c
                r = 0.0; q = 0.0; l = 0.0
                for dc in (0, 1):
                    wc = fz if dc else 1 - fz
                    for db in (0, 1):
                        wb = wc * (fy if db else 1 - fy)
                        for da in (0, 1):
                            wa = wb * (fx if da else 1 - fx)
                            r += wa * russ[c + dc, b + db, a + da]; q += wa * heiss[c + dc, b + db, a + da]; l += wa * L[c + dc, b + db, a + da]
                if r < 1e-4 and q < 1e-4:
                    continue
                # Glut: heiße Gase leuchten selbst und verdecken nur wenig, Ruß verdeckt
                k = min(max((q - 0.12) / 0.75, 0.0), 1.0)
                ea = 1 - np.exp(-glut * k * k * (1.5 / schritte))
                sa = 1 - np.exp(-dicht * r * (1.5 / schritte))
                e += durch * ea * (0.35 + 0.65 * k)
                g += durch * sa * l
                h += durch * sa
                durch *= (1 - sa) * (1 - 0.35 * ea)
            aus[py, qx, 0] = e
            aus[py, qx, 1] = 1 - durch
            aus[py, qx, 2] = g / h if h > 1e-4 else 0.6
    return aus


def bild(s, dicht=26.0, glut=16.0, neig=0.42, mitte=0.5, nah=1.0):
    L = licht(s.russ, dicht / s.n * 0.62, 0.45, 0.35)
    L = nd.gaussian_filter(L, 0.7)
    return durchleuchten(s.heiss, s.russ, L, ZELLE * 2, neig, dicht, glut, mitte, nah).reshape(ZELLE, 2, ZELLE, 2, 3).mean((1, 3))


# ---------- Rauchballen ----------
@njit(fastmath=True, inline='always')
def _h(a, b, c):
    q = (a * 374761393 + b * 668265263 + c * 1440662683) & 0xffffffff
    q = ((q ^ (q >> 13)) * 1274126177) & 0xffffffff
    return ((q ^ (q >> 16)) & 0xffff) / 65535.0


@njit(fastmath=True)
def korn(x, y, z):
    """Weiches Wertrauschen, 0…1."""
    a = int(np.floor(x)); b = int(np.floor(y)); c = int(np.floor(z))
    x -= a; y -= b; z -= c
    x = x * x * x * (x * (x * 6 - 15) + 10); y = y * y * y * (y * (y * 6 - 15) + 10); z = z * z * z * (z * (z * 6 - 15) + 10)
    p = (_h(a, b, c) * (1 - x) + _h(a + 1, b, c) * x) * (1 - y) + (_h(a, b + 1, c) * (1 - x) + _h(a + 1, b + 1, c) * x) * y
    q = (_h(a, b, c + 1) * (1 - x) + _h(a + 1, b, c + 1) * x) * (1 - y) + (_h(a, b + 1, c + 1) * (1 - x) + _h(a + 1, b + 1, c + 1) * x) * y
    return p * (1 - z) + q * z


@njit(fastmath=True)
def beulen(x, y, z):
    """Runde Beulen mit scharfen Kerben dazwischen (Blumenkohl), 0 = Kerbe, 1 = Kuppe."""
    s = 0.0; a = 0.6; t = 0.0
    for k in range(3):
        q = abs(korn(x, y, z) * 2 - 1)
        s += a * min(q * 1.9, 1.0) ** 0.6
        t += a
        x = x * 2.07 + 17.1; y = y * 2.07 + 5.3; z = z * 2.07 + 9.7
        a *= 0.46
    return s / t


@njit(parallel=True, fastmath=True, cache=True)
def ballen(n, B, zeit, weich, frass):
    """Alle Ballen in den Würfel zeichnen. B: je Ballen Mitte xyz, Radius, Hitze, Dichte, Rollachse xz, Rollwinkel, Versatz.
    frass: So weit hat sich der Rauch schon aufgelöst (0…1)."""
    heiss = np.zeros((n, n, n), np.float32); russ = np.zeros((n, n, n), np.float32)
    for k in prange(n):
        for j in range(n):
            for i in range(n):
                x = (i + 0.5) / n; y = (j + 0.5) / n; z = (k + 0.5) / n
                leer = 1.0; hz = 0.0
                for m in range(B.shape[0]):
                    r = B[m, 3]
                    if r <= 0.002: continue
                    px = (x - B[m, 0]) / r; py = (y - B[m, 1]) / r; pz = (z - B[m, 2]) / r
                    d2 = px * px + py * py + pz * pz
                    if d2 > 1.7: continue
                    d = np.sqrt(d2)
                    # Rollen: um die waagerechte Achse quer zur Flugrichtung
                    ax = B[m, 6]; az = B[m, 7]; c = np.cos(B[m, 8]); s = np.sin(B[m, 8])
                    pu = ax * px + az * pz
                    kx = -az * py; ky = az * px - ax * pz; kz = ax * py
                    qx = px * c + kx * s + ax * pu * (1 - c); qy = py * c + ky * s; qz = pz * c + kz * s + az * pu * (1 - c)
                    o = B[m, 9]
                    b = beulen(qx * 1.25 + o, qy * 1.25 + o * 1.7, qz * 1.25 - o * 0.6 + zeit * 0.25)
                    tief = 0.52 + 0.62 * b - d
                    if frass > 0:
                        f = korn(x * 15 + o * 0.05, y * 15 - zeit * 1.5, z * 15) * 0.65 + korn(x * 31, y * 31 - zeit * 2, z * 31) * 0.35
                        tief -= frass * (0.25 + 1.5 * f)
                    if tief <= 0: continue
                    q = min(tief / weich, 1.0); q = q * q * (3 - 2 * q) * B[m, 5]
                    leer *= 1 - min(q, 0.98)
                    # Glut sitzt innen und in den Kerben, die Kuppen verrußen zuerst
                    g = B[m, 4] * (1.55 - 1.25 * b) + (B[m, 4] - 0.55) * 1.6 * min(tief * 1.6, 1.0)
                    g = min(max(g, 0.0), 1.3) * min(tief / 0.05, 1.0)
                    if g > hz: hz = g
                heiss[k, j, i] = hz; russ[k, j, i] = 1 - leer
    return heiss, russ


def _aus(t, tau):
    return 1 - np.exp(-t / tau)


def _stufe(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


# ---------- Die drei Filme ----------
def film_explosion(n, bilder=32, log=print):
    """Weißer Blitz, Feuerball aus quellenden Ballen, die Kuppen verrußen, die Glut zieht sich in die Kerben zurück,
    die Wolke steigt, wird hell und zerfasert."""
    rng = np.random.default_rng(12)
    m = 26
    R = []
    for i in range(m):
        h = 1 - 2 * (i + 0.5) / m
        a = i * 2.399963 + rng.uniform(-0.35, 0.35)
        q = np.sqrt(1 - h * h)
        R.append((q * np.cos(a), h, q * np.sin(a), rng.uniform(0.62, 1.3), rng.uniform(0.7, 1.22), rng.uniform(0, 40), rng.uniform(-0.14, 0.14)))
    out = []
    for i in range(bilder):
        u = i / (bilder - 1)
        t = 0.012 + 0.98 * u ** 1.45
        B = np.zeros((m + 1, 10), np.float32)
        steig = 0.12 * _stufe(0.08, 1.1, t) + 0.03 * _aus(t, 0.1)
        for k, (dx, dy, dz, weit, dick, o, dt) in enumerate(R):
            tt = max(t * (1 + dt), 0)
            hin = (0.045 + 0.150 * _aus(tt, 0.085)) * weit
            r = (0.05 + 0.098 * _aus(tt, 0.075) + 0.034 * _aus(tt, 0.6)) * dick
            l = np.hypot(dx, dz) + 1e-6
            heiss = 1.25 * np.exp(-(tt / 0.265) ** 1.7) * (0.9 + 0.2 * dick)
            breit = 1 + 0.16 * dy
            B[k] = (0.5 + dx * hin * breit, 0.44 + dy * hin * 0.86 + steig * (0.75 + 0.5 * (dy > 0)), 0.5 + dz * hin * breit, r, heiss, 0.96, -dz / l, dx / l, 1.9 * _aus(tt, 0.4) * (1 if dy > -0.3 else -1), o)
        # Kern hält die Mitte zusammen
        B[m] = (0.5, 0.44 + steig, 0.5, 0.075 + 0.15 * _aus(t, 0.07), 1.35 * np.exp(-(t / 0.3) ** 1.7), 0.96, 1, 0, 0.5 * t, 3.3)
        frass = 0.98 * np.clip((t - 0.3) / 0.86, 0, 1) ** 1.15
        heiss, russ = ballen(n, B, t, 0.20 + 0.25 * _stufe(0.3, 1.1, t), frass)
        dichte = 1.0 - 0.6 * _stufe(0.4, 1.15, t)
        blitz = np.exp(-(t / 0.035) ** 2)
        s = Bild(n, np.clip(heiss + blitz * (russ > 0.02) * 0.8, 0, 1.4), russ * dichte)
        out.append(bild(s, dicht=34.0, glut=34.0))
    log('  Explosion:', len(out), 'Bilder')
    return np.stack(out)


def film_staub(n, bilder=16, log=print):
    """Staub: springt vom Boden flach nach allen Seiten weg, quillt auf und zerfasert."""
    rng = np.random.default_rng(5)
    m = 20
    R = [((k + rng.uniform(-0.3, 0.3)) / m * 2 * np.pi, rng.uniform(0.35, 1.15), rng.uniform(0.75, 1.25), rng.uniform(0, 40), rng.uniform(0, 1)) for k in range(m)]
    out = []
    for i in range(bilder):
        u = i / (bilder - 1)
        t = 0.02 + 0.80 * u ** 1.2
        B = np.zeros((m, 10), np.float32)
        for k, (a, weit, dick, o, hoch) in enumerate(R):
            hin = (0.05 + 0.20 * _aus(t, 0.16)) * weit
            r = (0.055 + 0.085 * _aus(t, 0.13) + 0.03 * _aus(t, 0.7)) * dick
            B[k] = (0.5 + np.cos(a) * hin, 0.40 + hoch * (0.05 + 0.13 * _aus(t, 0.25)) + 0.06 * t, 0.5 + np.sin(a) * hin, r, 0, 0.9, -np.sin(a), np.cos(a), 1.6 * _aus(t, 0.35), o)
        frass = 0.98 * np.clip((t - 0.14) / 0.86, 0, 1) ** 1.1
        heiss, russ = ballen(n, B, t, 0.30 + 0.3 * t, frass)
        out.append(bild(Bild(n, heiss, russ * (0.85 - 0.4 * _stufe(0.4, 1.0, t))), dicht=22.0, glut=1.0))
    log('  Staub:', len(out), 'Bilder')
    return np.stack(out)


class Bild:
    def __init__(self, n, heiss, russ):
        self.n, self.heiss, self.russ = n, heiss.astype(np.float32), russ.astype(np.float32)


def film_flamme(n, bilder=16, log=print):
    """Brennende Stelle: läuft endlos (die letzten Bilder blenden in die ersten über)."""
    s = Stroemung(n, 33)
    rng = s.rng
    dt = 1 / 120
    fps = 24
    vor, blende = 0.9, bilder  # Vorlauf in s; so viele Bilder überlappen
    out = []
    t, nr = 0.0, 0
    orte = [(rng.uniform(-0.08, 0.08), rng.uniform(-0.08, 0.08), rng.uniform(0.035, 0.06), rng.uniform(0, 6.28), rng.uniform(5, 11)) for _ in range(9)]
    while len(out) < bilder + blende:
        if t >= vor + nr / fps:
            out.append(bild(s, dicht=9.0, glut=26.0, neig=0.2, mitte=0.375, nah=0.54)); nr += 1
            continue
        for (ox, oz, r, ph, fq) in orte:
            g = np.exp(-(((s.x - 0.5 - ox) ** 2 + (s.y - 0.17) ** 2 * 2 + (s.z - 0.5 - oz) ** 2) / (r * r))).astype(np.float32)
            k = 0.55 + 0.45 * np.sin(ph + t * fq)
            s.heiss = np.maximum(s.heiss, g * (0.75 + 0.35 * k))
            s.v += g * dt * 9 * k
            s.u += g * dt * 7 * np.sin(ph * 3 + t * fq * 0.7); s.w += g * dt * 7 * np.cos(ph * 2 + t * fq * 0.9)
        s.schritt(dt, 5.4, 0, 20)
        kalt = dt * (1.05 + 0.9 * s.heiss)
        heiss0 = s.heiss
        s.heiss = np.clip(s.heiss - kalt, 0, 2)
        s.russ = (s.russ + (heiss0 - s.heiss) * 0.05) * np.exp(-dt * 2.6)
        t += dt
    a = np.stack(out)
    # Schleife: Bild i = Ende der zweiten Hälfte, weich in den Anfang geblendet
    k = (np.arange(bilder) / bilder)[:, None, None, None]
    log('  Flamme:', bilder, 'Bilder (Schleife)')
    return a[:bilder] * k + a[bilder:bilder * 2] * (1 - k)


def randlos(f, saum=5):
    """Zum Zellrand hin auf null: Sonst blutet beim Verkleinern (Mipmaps) ein Bild ins nächste."""
    g = (np.arange(ZELLE) + 0.5)
    r = np.clip(np.minimum(g, ZELLE - g) / saum - 0.35, 0, 1)
    m = (r[:, None] * r[None, :])[None, :, :, None]
    f[..., :2] *= m
    return f


def bogen(n, fertig=None, log=print):
    fertig = fertig or {}
    filme = [fertig[k] if k in fertig else f(n, log=log) for k, f in (('explosion', film_explosion), ('staub', film_staub), ('flamme', film_flamme))]
    alle = np.concatenate([randlos(f) for f in filme])
    # Glut je Film auf den vollen Bereich ziehen
    i = 0
    for f in filme:
        m = np.quantile(alle[i:i + len(f), ..., 0], 0.9985)
        alle[i:i + len(f), ..., 0] = np.clip(alle[i:i + len(f), ..., 0] / max(m, 1e-3), 0, 1)
        i += len(f)
    alle[..., 2] = np.where(alle[..., 1] > 0.004, alle[..., 2], 0.6)
    out = np.zeros((ZEILEN * ZELLE, SPALTEN * ZELLE, 3), np.float32)
    for i, f in enumerate(alle):
        z, s = divmod(i, SPALTEN)
        out[z * ZELLE:(z + 1) * ZELLE, s * ZELLE:(s + 1) * ZELLE] = f
    return out


# ---------- Bodenspuren ----------
SP = 256  # Kantenlänge einer Spur (gerechnet wird doppelt so fein)
GG = SP * 2


def netz(px=GG):
    g = (np.arange(px) + 0.5) / px * 2 - 1
    x, y = np.meshgrid(g, g)
    return x, y, np.hypot(x, y), np.arctan2(y, x)


def koernung(seed, grob, stufen=5, px=GG, amp=0.55):
    """Fraktales Rauschen als Fläche, 0…1, Mittel etwa 0,5."""
    rng = np.random.default_rng(seed)
    out = np.zeros((px, px)); a = 1.0; t = 0.0
    for k in range(stufen):
        m = min(grob * 2 ** k, px)
        g = rng.random((m, m))
        out += a * nd.zoom(g, px / m, order=3, mode='grid-wrap', grid_mode=True)[:px, :px]
        t += a; a *= amp
    return np.clip(out / t, 0, 1)


def kreis1d(seed, a, knoten):
    """Rauschen rund um den Kreis (Winkel a), 0…1, ohne Naht."""
    rng = np.random.default_rng(seed)
    w = rng.random(knoten)
    f = (a / (2 * np.pi) % 1.0) * knoten
    i = np.floor(f).astype(int); k = f - i; k = k * k * (3 - 2 * k)
    return w[i % knoten] * (1 - k) + w[(i + 1) % knoten] * k


def st(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def spur(deckung, hoehe, glut=None):
    """Zusammensetzen, Rand ausblenden, auf Endgröße bringen."""
    x, y, r, a = netz(deckung.shape[0])
    rand = 1 - st(0.9, 0.985, np.maximum(np.abs(x), np.abs(y)))
    o = np.stack([deckung * rand, 0.5 + (hoehe - 0.5) * rand, (glut if glut is not None else np.zeros_like(r)) * rand], -1)
    n = deckung.shape[0] // 2
    return np.clip(o.reshape(n, 2, n, 2, 3).mean((1, 3)), 0, 1)


def brandfleck(seed):
    """Verkohlte Mitte, ausgefranster Rand, Strahlen aus herausgeschleudertem Ruß, Glut in den Ritzen."""
    x, y, r, a = netz()
    f = koernung(seed, 6); fein = koernung(seed + 1, 40, 4)
    strahl = kreis1d(seed + 2, a, 19) ** 1.6 * 0.6 + kreis1d(seed + 3, a, 47) ** 2.2 * 0.4
    R = 0.46 + 0.40 * strahl
    q = r + (f - 0.5) * 0.36
    kern = 1 - st(0.20, 0.56, q)
    saum = (1 - st(R * 0.5, R, q)) * (0.42 + 0.58 * strahl)
    d = np.clip(np.maximum(kern, saum * 0.8), 0, 1) * (0.72 + 0.42 * fein)
    # Spritzer
    rng = np.random.default_rng(seed + 4)
    for _ in range(46):
        w, l = rng.uniform(0, 2 * np.pi), rng.uniform(0.45, 0.88)
        g = rng.uniform(0.008, 0.022) * (1.25 - l)* 2.0
        u, v = x * np.cos(w) + y * np.sin(w) - l, -x * np.sin(w) + y * np.cos(w)
        d = np.maximum(d, 0.85 * (1 - st(0.5, 1.0, np.hypot(u / 2.6, v) / g)))
    h = 0.5 - 0.26 * np.exp(-(q / 0.24) ** 2) + 0.17 * np.exp(-((q - 0.36) / 0.07) ** 2) * (0.4 + f) + (fein - 0.5) * 0.22 * (1 - st(0.3, 0.7, q))
    ritz = np.abs(koernung(seed + 5, 9, 4) - 0.5) * 2
    g = (1 - st(0.0, 0.13, ritz)) * (1 - st(0.10, 0.52, q + (f - 0.5) * 0.3)) + 0.5 * (1 - st(0.0, 0.05, ritz)) * (1 - st(0.4, 0.66, q))
    return spur(np.clip(d, 0, 1), h, g)


def risse(seed, felder=46):
    """Aufgesprungener Boden: Schollen (Voronoi, innen kleiner), breite Risse in der Mitte, haarfein am Rand."""
    x, y, r, a = netz()
    rng = np.random.default_rng(seed)
    wx = x + (koernung(seed + 1, 8) - 0.5) * 0.16; wy = y + (koernung(seed + 2, 8) - 0.5) * 0.16
    pr = np.sqrt(rng.random(felder)) ** 1.35 * 0.98; pa = np.arange(felder) * 2.399963 + rng.uniform(-0.5, 0.5, felder)
    pts = np.stack([pr * np.cos(pa), pr * np.sin(pa)], 1)
    D = np.sqrt((wx[..., None] - pts[:, 0]) ** 2 + (wy[..., None] - pts[:, 1]) ** 2)
    i = np.argsort(D, -1)[..., :2]
    d1, d2 = np.take_along_axis(D, i[..., :1], -1)[..., 0], np.take_along_axis(D, i[..., 1:2], -1)[..., 0]
    kante = d2 - d1
    breit = 0.075 * (1 - st(0.0, 0.95, r)) + 0.006
    # nach außen reißen nicht mehr alle Kanten auf: Strahlen bleiben, Querrisse verschwinden
    dn = np.take_along_axis(np.broadcast_to(np.arctan2(pts[:, 1], pts[:, 0]), D.shape), i, -1)
    quer = np.abs(np.angle(np.exp(1j * (dn[..., 0] - dn[..., 1]))))
    laenge = 0.62 + 0.36 * kreis1d(seed + 3, a, 13)
    da = (1 - st(laenge * 0.75, laenge, r)) * np.where(quer < 0.14, 1 - st(0.35, 0.6, r), 1)
    riss = (1 - st(breit * 0.35, breit, kante)) * da
    kipp = rng.uniform(-1, 1, (felder, 2)); hub = rng.uniform(-0.5, 1, felder)
    n0 = i[..., 0]
    nah = 1 - st(0.25, 0.62, r)
    scholle = ((wx - pts[n0, 0]) * kipp[n0, 0] + (wy - pts[n0, 1]) * kipp[n0, 1]) * 1.1 + hub[n0] * 0.10
    h = 0.5 + scholle * nah * (1 - riss) - 0.42 * riss + (koernung(seed + 4, 60, 3) - 0.5) * 0.10 * nah
    staub = (1 - st(0.15, 0.7, r + (koernung(seed + 5, 7) - 0.5) * 0.4)) * 0.26
    return spur(np.clip(np.maximum(riss * 0.96, staub), 0, 1), h, riss * (1 - st(0.05, 0.42, r)))


def klecks(seed):
    """Aufgeklatschte Pfütze mit Fingern und Tropfen, gewölbt wie eine dicke Flüssigkeit."""
    x, y, r, a = netz()
    rng = np.random.default_rng(seed)
    F = np.exp(-(r / 0.30) ** 2) * 1.7
    n = 13
    for k in range(n):
        w = k / n * 2 * np.pi + rng.uniform(-0.2, 0.2); l = rng.uniform(0.36, 0.72)
        for t in np.linspace(0.3, 1, 6):
            g = 0.085 * (1.25 - t * 0.75) * rng.uniform(0.8, 1.15) if t < 1 else rng.uniform(0.05, 0.085)
            F += np.exp(-(((x - np.cos(w) * l * t) ** 2 + (y - np.sin(w) * l * t) ** 2) / g ** 2)) * 0.9
    for _ in range(26):
        w, l, g = rng.uniform(0, 2 * np.pi), rng.uniform(0.5, 0.9), rng.uniform(0.012, 0.036)
        F += np.exp(-(((x - np.cos(w) * l) ** 2 + (y - np.sin(w) * l) ** 2) / g ** 2)) * 1.3
    F += (koernung(seed + 1, 9) - 0.5) * 0.25
    d = st(0.44, 0.56, F)
    innen = nd.distance_transform_edt(F > 0.5) / GG
    h = 0.5 + 0.46 * np.sqrt(np.clip(innen / 0.05, 0, 1)) * d - 0.10 * st(0.05, 0.16, innen)
    h = nd.gaussian_filter(h, 2.0)
    return spur(d * 0.94, h, (1 - st(0.0, 0.02, np.abs(innen - 0.022))) * d * 0.5)


def eisblume(seed):
    """Gefrorener Boden: Kristallnadeln mit Seitenästen auf einem dünnen Reif."""
    x, y, r, a = netz()
    rng = np.random.default_rng(seed)
    F = np.zeros_like(r); H = np.zeros_like(r)
    def nadel(x0, y0, w, l, b):
        nonlocal F, H
        u, v = (x - x0) * np.cos(w) + (y - y0) * np.sin(w), -(x - x0) * np.sin(w) + (y - y0) * np.cos(w)
        t = np.clip(u / l, 0, 1)
        dick = b * (1 - t) ** 0.7 + 0.0015
        q = np.abs(v) / dick
        m = (1 - st(0.55, 1.0, q)) * (u > 0) * (u < l)
        F = np.maximum(F, m); H = np.maximum(H, m * (1 - q * 0.8))
    n = 11
    for k in range(n):
        w = k / n * 2 * np.pi + rng.uniform(-0.22, 0.22); l = rng.uniform(0.55, 0.9)
        nadel(0, 0, w, l, 0.034)
        for t in np.arange(0.16, 0.92, 0.095):
            for sg in (-1, 1):
                nadel(np.cos(w) * l * t, np.sin(w) * l * t, w + sg * rng.uniform(0.75, 1.1), l * (1 - t) * rng.uniform(0.28, 0.5), 0.014 * (1.2 - t))
    f = koernung(seed + 1, 8)
    reif = (1 - st(0.2, 0.85, r + (f - 0.5) * 0.5)) * (0.35 + 0.5 * koernung(seed + 2, 50, 3))
    return spur(np.clip(np.maximum(F * 0.95, reif * 0.75), 0, 1), 0.5 + 0.42 * H - 0.05 * reif, F * (1 - st(0.1, 0.8, r)))


def abdruck():
    """Stiefelabdruck (Zehen oben): Sohle und Absatz eingedrückt, Profilrillen, aufgeworfener Rand."""
    x, y, r, a = netz(SP)
    f = koernung(3, 9, 4, SP)
    y = -y  # oben = vorne
    m = 0.05 * np.sin(y * 2.2)  # leicht gebogene Sohle
    sohle = np.hypot((x - m) / (0.30 - 0.05 * np.clip(-y, 0, 1)), (y - 0.25) / 0.50)
    absatz = np.hypot((x - m) / 0.235, (y + 0.60) / 0.225)
    d = np.minimum(sohle, absatz) + (f - 0.5) * 0.14
    innen = 1 - st(0.86, 1.0, d)
    rand = np.exp(-((d - 1.1) / 0.11) ** 2)
    rille = 0.5 + 0.5 * np.sin(y * 34 + np.abs(x) * 9)
    h = 0.5 - innen * (0.30 + 0.12 * rille) + rand * 0.24
    return spur(np.clip(innen * (0.66 + 0.3 * rille), 0, 1), h)


def tritt(seed):
    """Stampfer eines Bosses: tiefe, unrunde Mulde mit aufgeworfenem, gesprungenem Rand."""
    x, y, r, a = netz(SP)
    f = koernung(seed, 7, 4, SP)
    d = r / (0.60 + 0.10 * np.cos(a * 4)) + (f - 0.5) * 0.3
    innen = 1 - st(0.8, 1.02, d)
    rand = np.exp(-((d - 1.16) / 0.15) ** 2)
    s = kreis1d(seed + 1, a, 21)
    spalt = (1 - st(0.0, 0.11, np.abs(s - 0.5))) * (1 - st(1.05, 1.62, d)) * st(0.75, 1.0, d)
    h = 0.5 - innen * 0.38 + rand * 0.30 * (0.5 + f) - spalt * 0.3 + (f - 0.5) * 0.14 * innen
    return spur(np.clip(np.maximum(innen * (0.62 + 0.3 * f), spalt * 0.8), 0, 1), h)


def spurenbogen(log=print):
    """4 x 2 Felder zu 256 Punkten; das letzte ist in vier kleine geteilt (Abdruck, zwei Tritte, frei)."""
    felder = [brandfleck(1), brandfleck(41), risse(7), risse(23, 40), klecks(5), klecks(17), eisblume(9)]
    out = np.zeros((SP * 2, SP * 4, 3)); out[..., 1] = 0.5
    for i, f in enumerate(felder):
        z, s = divmod(i, 4)
        out[z * SP:(z + 1) * SP, s * SP:(s + 1) * SP] = f
    h = SP // 2
    for i, f in enumerate([abdruck(), tritt(3), tritt(8)]):
        z, s = divmod(i, 2)
        out[SP + z * h:SP + (z + 1) * h, 3 * SP + s * h:3 * SP + (s + 1) * h] = f
    log('  Bodenspuren:', len(felder) + 3)
    return out


def spurvorschau(b):
    """Auf Wiese und Schnee gelegt, mit Licht von links oben (nur zum Ansehen)."""
    d, h, g = b[..., 0], b[..., 1], b[..., 2]
    rel = np.clip((h - np.roll(np.roll(h, 2, 0), 2, 1)) * 2.4, -1, 1)
    zeilen = []
    for grund in ((0.33, 0.48, 0.18), (0.86, 0.9, 0.97)):
        c = np.ones(d.shape + (3,)) * np.array(grund)
        farbe = np.zeros_like(c); farbe[:] = (0.05, 0.04, 0.035)
        farbe[SP:, :2 * SP] = (0.30, 0.62, 0.10); farbe[SP:, 2 * SP:3 * SP] = (0.80, 0.93, 1.0)
        farbe[SP:, 3 * SP:] = np.array(grund) * 0.55
        c = c * (1 - d[..., None] * 0.92) + farbe * d[..., None] * 0.92
        c = c * (1 + np.minimum(rel, 0)[..., None] * 0.9) + np.maximum(rel, 0)[..., None] * 0.35
        c[:SP] += (g[..., None] * np.array([1.4, 0.45, 0.08]))[:SP] * (1 if grund[0] < 0.5 else 0.0)
        zeilen.append(c)
    return als_bild(np.concatenate(zeilen))


def als_bild(a):
    return Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))


def vorschau(b, von, zahl, breite=8):
    """Eingefärbt, wie es im Spiel ungefähr aussieht (nur zum Ansehen)."""
    e, a, l = b[..., 0], b[..., 1], b[..., 2]
    feuer = np.stack([np.clip(e * 2.4, 0, 1.4), np.clip(e * 1.9 - 0.35, 0, 1.2), np.clip(e * 1.8 - 1.0, 0, 1)], -1)
    rauch = np.array([0.42, 0.38, 0.36]) * (0.35 + 0.95 * l[..., None])
    grund = np.array([0.33, 0.5, 0.2])
    c = rauch * a[..., None] + grund * (1 - a[..., None]) + feuer
    z = int(np.ceil(zahl / breite))
    out = np.zeros((z * ZELLE, breite * ZELLE, 3))
    for i in range(zahl):
        zz, ss = divmod(von + i, SPALTEN)
        q, r = divmod(i, breite)
        out[q * ZELLE:(q + 1) * ZELLE, r * ZELLE:(r + 1) * ZELLE] = c[zz * ZELLE:(zz + 1) * ZELLE, ss * ZELLE:(ss + 1) * ZELLE]
    return als_bild(np.clip(out, 0, 1) ** (1 / 1.25))


def data_url(bild_, log=print):
    """Verlustfrei als WebP (kann jede Android-WebView), Farben bleiben genau."""
    f = io.BytesIO()
    bild_.save(f, 'WEBP', lossless=True, quality=100, method=6, exact=True)
    log('  ', bild_.size, len(f.getvalue()) // 1024, 'KB')
    return 'data:image/webp;base64,' + base64.b64encode(f.getvalue()).decode()


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--gitter', type=int, default=112, help='Feinheit der Würfel')
    ap.add_argument('--bilder', default='', help='Ordner für PNG-Vorschauen')
    ap.add_argument('--nur', default='', help='nur diesen Teil als Vorschau: explosion, staub, flamme, spuren')
    ap.add_argument('--teil', default='', help='Film rechnen und als .npy in --bilder ablegen (für getrennte Läufe)')
    o = ap.parse_args()
    FILME = {'explosion': film_explosion, 'staub': film_staub, 'flamme': film_flamme}
    if o.nur == 'spuren':
        b = spurenbogen(); spurvorschau(b).save(os.path.join(o.bilder, 'spuren.png'))
    elif o.nur:
        f = randlos(FILME[o.nur](o.gitter)); f[..., 0] /= max(np.quantile(f[..., 0], 0.9985), 1e-3)
        b = np.zeros((ZEILEN * ZELLE, SPALTEN * ZELLE, 3), np.float32)
        for i, q in enumerate(f):
            z, s = divmod(i, SPALTEN)
            b[z * ZELLE:(z + 1) * ZELLE, s * ZELLE:(s + 1) * ZELLE] = q
        vorschau(b, 0, len(f)).save(os.path.join(o.bilder, o.nur + '.png'))
    elif o.teil:
        np.save(os.path.join(o.bilder, o.teil + '.npy'), FILME[o.teil](o.gitter))
    else:
        fertig = {}
        for k in FILME:
            p = os.path.join(o.bilder, k + '.npy') if o.bilder else ''
            if p and os.path.exists(p):
                fertig[k] = np.load(p)
        b, sp = bogen(o.gitter, fertig), spurenbogen()
        # 6 Bit je Kanal reichen (weiche Felder, das Spiel mischt sie weiter) und packen viel kleiner
        grob = lambda a: np.round(np.clip(a, 0, 1) * 63) / 63
        A, B = als_bild(grob(b)), als_bild(grob(sp))
        ziel = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'assets', 'effekte.js')
        with open(ziel, 'w') as f:
            f.write("// Erzeugt von spiel/tools/effekte.py – nicht von Hand ändern. Eigene, gerechnete Bilder.\n")
            f.write("window.RUMMS_BILDER = {\n  bogen: '" + data_url(A) + "',\n  spuren: '" + data_url(B) + "',\n};\n")
        print('  ->', os.path.normpath(ziel), os.path.getsize(ziel) // 1024, 'KB')
        if o.bilder:
            A.save(os.path.join(o.bilder, 'bogen_roh.png')); B.save(os.path.join(o.bilder, 'spuren_roh.png'))
            vorschau(b, 0, 64).save(os.path.join(o.bilder, 'bogen.png')); spurvorschau(sp).save(os.path.join(o.bilder, 'spuren.png'))
