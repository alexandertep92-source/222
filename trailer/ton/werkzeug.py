"""Arschhero-Trailer – Werkzeugkasten für den Ton.

Alles rechnet mit 48 kHz und Gleitkommazahlen. Mono = Feld (n,), Stereo = Feld (n, 2).
Zufall kommt immer aus festen Startwerten (zufall('name')), damit jeder Bau gleich klingt.
"""
import json
import os
import tempfile
import zlib

import numba as nb
import numpy as np
import soundfile as sf
from scipy import signal

SR = 48000
HIER = os.path.dirname(os.path.abspath(__file__))
PLAN = json.load(open(os.path.join(HIER, '..', 'schnitt.json'), encoding='utf-8'))
LAENGE = float(PLAN['laenge'])
N = int(round(LAENGE * SR))
AUS = os.environ.get('TON_AUS', os.path.join(tempfile.gettempdir(), 'arschhero_ton'))      # Ausgabe, bewusst nicht im Repository
ZWISCHEN = os.path.join(AUS, 'zwischen')
os.makedirs(ZWISCHEN, exist_ok=True)
QUELLEN = os.environ.get('TON_QUELLEN', os.path.join(HIER, 'quellen'))
TAU = 2 * np.pi


def treffer():
    """Alle Bildereignisse, auf die ein Akzent fallen muss."""
    t = [x for s in PLAN['szenen'] for x in s.get('treffer', [])]
    t += [x for s in PLAN['ankuendigung'] for x in s.get('treffer', [])]
    return sorted(set(round(x, 4) for x in t))


def zufall(name):
    return np.random.default_rng(zlib.crc32(str(name).encode()))


# ------------------------------------------------------------------ Zeit, Hüllkurven, Mischen
def n_(s):
    return int(round(s * SR))


def zeit(s):
    return np.arange(n_(s)) / SR


def kurve(s, *p, exp=False):
    """Kurve durch (Zeit, Wert)-Punkte; exp=True rechnet logarithmisch (Tonhöhen, Filter)."""
    t = zeit(s)
    x = [q[0] for q in p]
    y = np.array([q[1] for q in p], float)
    if exp:
        return np.exp(np.interp(t, x, np.log(np.maximum(y, 1e-6))))
    return np.interp(t, x, y)


def adsr(s, a=0.002, d=0.1, su=0.7, r=0.05):
    """Hüllkurve mit exponentiellem Verlauf; s = Tonlänge bis zum Loslassen, danach r."""
    n, na = n_(s), max(1, n_(a))
    t = np.arange(n) / SR
    h = np.where(t < a, np.sin(np.minimum(t / max(a, 1e-5), 1) * np.pi / 2) ** 2, su + (1 - su) * np.exp(-(t - a) / max(d / 3, 1e-4)))
    nr = n_(r)
    if nr > 0:
        k = np.arange(nr) / nr
        h = np.concatenate([h, h[-1] * (np.exp(-5 * k) * (1 - k))])
    return h


def abfall(s, tau, an=0.0006):
    t = zeit(s)
    h = np.exp(-t / tau)
    a = max(2, n_(an))
    h[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2
    return h


def _h(x, r):
    return r[:, None] if x.ndim == 2 else r


def ein(x, s):
    n = min(len(x), n_(s))
    x = x.copy()
    if n > 0:
        x[:n] = x[:n] * _h(x, 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n)))
    return x


def aus(x, s):
    n = min(len(x), n_(s))
    x = x.copy()
    if n > 0:
        x[-n:] = x[-n:] * _h(x, 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n)))
    return x


def laenge(x, s):
    n = n_(s)
    if len(x) >= n:
        return x[:n]
    return np.concatenate([x, np.zeros((n - len(x),) + x.shape[1:])])


def stereo(x, pan=0.0):
    """Mono auf zwei Kanäle, pan −1 … 1 (gleiche Leistung)."""
    if x.ndim == 2:
        if pan == 0:
            return x
        w = (pan + 1) * np.pi / 4
        return x * np.array([np.cos(w), np.sin(w)]) * np.sqrt(2)
    w = (pan + 1) * np.pi / 4
    return np.stack([x * np.cos(w), x * np.sin(w)], 1) * np.sqrt(2)


def db(x):
    return 10 ** (x / 20)


def indb(x):
    return 20 * np.log10(np.maximum(np.abs(x), 1e-12))


def norm(x, spitze=1.0):
    m = np.abs(x).max()
    return x if m < 1e-12 else x * (spitze / m)


def normrms(x, ziel):
    r = np.sqrt((x ** 2).mean())
    return x if r < 1e-12 else x * (ziel / r)


class Spur:
    """Eine Tonspur über die volle Länge; setze() legt einen Klang auf eine Zeit."""

    def __init__(self, s=LAENGE):
        self.x = np.zeros((n_(s), 2))

    def setze(self, y, t, g=1.0, pan=0.0, vor=0.0):
        """vor = Sekunden, die der Klang vor seinem Akzent beginnt (z. B. Anlauf eines Schwungs)."""
        y = stereo(y, pan) * g
        i = n_(t) - n_(vor)
        a = max(0, -i)
        e = min(len(y), len(self.x) - i)
        if e > a:
            self.x[i + a:i + e] += y[a:e]
        return self


def mitte(x):
    return x.mean(1) if x.ndim == 2 else x


# ------------------------------------------------------------------ Filter
def _sos(art, f, o):
    ny = SR / 2
    f = np.clip(np.array(f, float), 5, ny * 0.98) / ny
    return signal.butter(o, f, art, output='sos')


def tief(x, f, o=2):
    return signal.sosfilt(_sos('lowpass', f, o), x, axis=0)


def hoch(x, f, o=2):
    return signal.sosfilt(_sos('highpass', f, o), x, axis=0)


def band(x, a, b, o=2):
    return signal.sosfilt(_sos('bandpass', [a, b], o), x, axis=0)


def _bq(x, b, a):
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


def glocke(x, f, g, q=1.0):
    A, w = 10 ** (g / 40), TAU * f / SR
    al = np.sin(w) / (2 * q)
    return _bq(x, [1 + al * A, -2 * np.cos(w), 1 - al * A], [1 + al / A, -2 * np.cos(w), 1 - al / A])


def _regal(x, f, g, hoch_, s=0.8):
    A, w = 10 ** (g / 40), TAU * f / SR
    c, al = np.cos(w), np.sin(w) / 2 * np.sqrt((A + 1 / A) * (1 / s - 1) + 2)
    r, v = 2 * np.sqrt(A) * al, (1 if hoch_ else -1)
    b = [A * ((A + 1) + v * (A - 1) * c + r), -2 * v * A * ((A - 1) + v * (A + 1) * c), A * ((A + 1) + v * (A - 1) * c - r)]
    a = [(A + 1) - v * (A - 1) * c + r, 2 * v * ((A - 1) - v * (A + 1) * c), (A + 1) - v * (A - 1) * c - r]
    return _bq(x, b, a)


def regal_hoch(x, f, g):
    return _regal(x, f, g, True)


def regal_tief(x, f, g):
    return _regal(x, f, g, False)


@nb.njit(cache=True, fastmath=True)
def _svf(x, f, q, art, sr):
    n = len(x)
    y = np.empty(n)
    s1 = s2 = 0.0
    for i in range(n):
        fc = f[i]
        if fc > sr * 0.47:
            fc = sr * 0.47
        g = np.tan(np.pi * fc / sr)
        k = 1.0 / q[i]
        a1 = 1.0 / (1.0 + g * (g + k))
        a2 = g * a1
        v3 = x[i] - s2
        v1 = a1 * s1 + a2 * v3
        v2 = s2 + a2 * s1 + g * a2 * v3
        s1 = 2 * v1 - s1
        s2 = 2 * v2 - s2
        if art == 0:
            y[i] = v2
        elif art == 1:
            y[i] = k * v1
        elif art == 2:
            y[i] = x[i] - k * v1 - v2
        else:
            y[i] = x[i] - k * v1
    return y


def svf(x, f, q=0.707, art='tief', stufen=1):
    """Filter mit beweglicher Eckfrequenz (f, q: Zahl oder Feld). art: tief, band, hoch, kerbe."""
    a = {'tief': 0, 'band': 1, 'hoch': 2, 'kerbe': 3}[art]
    if x.ndim == 2:
        return np.stack([svf(x[:, 0].copy(), f, q, art, stufen), svf(x[:, 1].copy(), f, q, art, stufen)], 1)
    n = len(x)
    f = np.full(n, float(f)) if np.isscalar(f) else np.ascontiguousarray(laenge_feld(f, n))
    q = np.full(n, float(q)) if np.isscalar(q) else np.ascontiguousarray(laenge_feld(q, n))
    y = np.ascontiguousarray(x, dtype=np.float64)
    for _ in range(stufen):
        y = _svf(y, f, q, a, SR)
    return y


def laenge_feld(a, n):
    a = np.asarray(a, float)
    if len(a) >= n:
        return a[:n].copy()
    return np.concatenate([a, np.full(n - len(a), a[-1])])


VOKAL = {  # Formanten (Hz, dB, Güte) für männlich-monströse Vokale
    'a': ((730, 0, 5), (1150, -3, 7), (2500, -10, 9)), 'o': ((450, 0, 5), (800, -4, 7), (2600, -20, 9)),
    'u': ((320, 0, 5), (650, -8, 7), (2300, -24, 9)), 'e': ((500, 0, 5), (1800, -6, 9), (2500, -9, 10)),
    'i': ((300, 0, 5), (2200, -7, 10), (3000, -9, 10)), 'y': ((280, 0, 5), (1700, -8, 10), (2300, -12, 10)),
    'ä': ((640, 0, 5), (1650, -4, 8), (2500, -9, 9)), 'r': ((420, 0, 5), (1250, -5, 8), (1700, -7, 9))}


def formant(x, weg, trocken=0.12, schub=1.0):
    """Formantfilter: weg = [(Zeit, Vokal), …], dazwischen gleitend."""
    s = len(x) / SR
    y = x * trocken
    for k in range(3):
        f = kurve(s, *[(t, VOKAL[v][k][0] * schub) for t, v in weg], exp=True)
        g = db(kurve(s, *[(t, VOKAL[v][k][1]) for t, v in weg]))
        q = kurve(s, *[(t, VOKAL[v][k][2]) for t, v in weg])
        n = len(x)
        y = y + svf(x, laenge_feld(f, n), laenge_feld(q, n), 'band') * laenge_feld(g, n) * 1.6
    return y


# ------------------------------------------------------------------ Schwingungserzeuger
_TAB = None


def _tabellen():
    """Bandbegrenzte Sägezähne, eine Tabelle je halbe Oktave."""
    global _TAB
    if _TAB is None:
        m = 4096
        T = []
        ph = np.arange(m) / m
        for i in range(24):
            f = 20 * 2 ** (i / 2)
            h = max(1, int(21500 / (f * 2 ** 0.5)))
            sp = np.zeros(m // 2 + 1, complex)
            k = np.arange(1, min(h, m // 2 - 1) + 1)
            sp[k] = -1j / k * m / np.pi * 1.0
            fen = np.ones(len(k))
            c = int(len(k) * 0.9)
            if len(k) > 20:
                fen[c:] = 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, len(k) - c))
            sp[k] *= fen
            w = np.fft.irfft(sp, m)
            T.append(np.append(w, w[0]))
        _TAB = np.array(T)
        del ph
    return _TAB


@nb.njit(cache=True, fastmath=True)
def _saege(f, ph0, T, sr):
    n = len(f)
    y = np.empty(n)
    p = ph0 % 1.0
    m = T.shape[1] - 1
    for i in range(n):
        o = 2.0 * np.log2(max(f[i], 20.0) / 20.0)
        j = int(o)
        fr = o - j
        if j > 22:
            j, fr = 22, 1.0
        a = p * m
        k = int(a)
        u = a - k
        y1 = T[j, k] + u * (T[j, k + 1] - T[j, k])
        y2 = T[j + 1, k] + u * (T[j + 1, k + 1] - T[j + 1, k])
        y[i] = y1 + (y2 - y1) * fr
        p += f[i] / sr
        p -= np.floor(p)
    return y


def saege(f, s=None, ph=0.0):
    """Sägezahn ohne Rückfaltung. f: Zahl oder Verlauf."""
    f = np.full(n_(s), float(f)) if np.isscalar(f) else np.ascontiguousarray(f, float)
    return _saege(f, float(ph), _tabellen(), SR)


def puls(f, s=None, breite=0.5, ph=0.0):
    """Rechteck/Puls als Differenz zweier Sägezähne; breite darf ein Verlauf sein (dann feste Mitte)."""
    f = np.full(n_(s), float(f)) if np.isscalar(f) else np.ascontiguousarray(f, float)
    if np.isscalar(breite):
        return (saege(f, ph=ph) - saege(f, ph=ph + breite)) * 0.8
    df = np.diff(np.concatenate([[breite[0]], laenge_feld(breite, len(f))])) * SR
    return (saege(f, ph=ph) - _saege(np.ascontiguousarray(f + df), float(ph + breite[0]), _tabellen(), SR)) * 0.8


def sinus(f, s=None, ph=0.0):
    f = np.full(n_(s), float(f)) if np.isscalar(f) else np.asarray(f, float)
    p = np.cumsum(f) / SR
    return np.sin(TAU * (p - p[0] + ph))


def rausch(s, name='r', farbe=0.0):
    """Rauschen; farbe in dB je Oktave (0 weiß, −3 rosa, −6 braun)."""
    n = n_(s)
    x = zufall(name).standard_normal(n)
    if farbe:
        m = int(2 ** np.ceil(np.log2(max(n, 16))))
        X = np.fft.rfft(np.concatenate([x, np.zeros(m - n)]))
        f = np.maximum(np.fft.rfftfreq(m, 1 / SR), 20)
        x = np.fft.irfft(X * (f / 1000) ** (farbe / 6.0206), m)[:n]
    return x / (np.std(x) + 1e-12) * 0.3


def midi(n):
    return 440.0 * 2 ** ((np.asarray(n, float) - 69) / 12)


_T = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def note(name):
    """'Bb4' → 70 (englische Tonnamen, B = H)."""
    v = _T[name[0]]
    i = 1
    while name[i] in '#b':
        v += 1 if name[i] == '#' else -1
        i += 1
    return v + 12 * (int(name[i:]) + 1)


# ------------------------------------------------------------------ Verzerrung, Dynamik
def _ueber(x, fn, k=4):
    y = signal.resample_poly(x, k, 1, axis=0)
    return signal.resample_poly(fn(y), 1, k, axis=0)[:len(x)]


def saettige(x, staerke=2.0, unsym=0.0):
    """Weiche Röhrenverzerrung mit vierfacher Überabtastung; Pegel bleibt ungefähr."""
    v = np.tanh(staerke * unsym)
    y = _ueber(x, lambda z: np.tanh(staerke * (z + unsym)) - v)
    return y / np.tanh(staerke)


def falte(x, staerke=2.0):
    """Wellenfalter: bringt schreiende Obertöne."""
    return _ueber(x, lambda z: np.sin(staerke * z * np.pi / 2))


def kappe(x, schwelle=1.0, weich=0.25):
    """Weicher Begrenzer je Abtastwert (für Trommeln): unter der Schwelle unverändert."""
    def f(z):
        a = np.abs(z)
        k = schwelle * (1 - weich)
        u = np.where(a <= k, a, k + (schwelle - k) * np.tanh((a - k) / (schwelle - k)))
        return np.sign(z) * u
    return _ueber(x, f)


def grob(x, bits=6, halt=6):
    """Bitcrusher: gröbere Stufen und niedrigere Abtastrate."""
    y = x[::halt].repeat(halt, axis=0)[:len(x)]
    q = 2 ** (bits - 1)
    return np.round(y * q) / q


@nb.njit(cache=True, fastmath=True)
def _folge(p, an, ab):
    e = np.empty(len(p))
    v = p[0]
    for i in range(len(p)):
        c = an if p[i] > v else ab
        v = c * v + (1 - c) * p[i]
        e[i] = v
    return e


def pegel(x, an=0.005, ab=0.1):
    """Hüllkurvenverfolger (Effektivwert, dB), für Stereo gemeinsam."""
    p = (x ** 2).mean(1) if x.ndim == 2 else x ** 2
    e = _folge(np.ascontiguousarray(p), np.exp(-1 / (SR * an)), np.exp(-1 / (SR * ab)))
    return 10 * np.log10(e + 1e-12)


def presse(x, schwelle=-18, verh=4.0, an=0.005, ab=0.1, knie=6.0, gewinn=0.0, seite=None, mix=1.0):
    """Kompressor; seite = fremdes Steuersignal (Ducking)."""
    L = pegel(x if seite is None else seite, an, ab)
    u = L - schwelle
    r = np.where(u < -knie / 2, 0, np.where(u > knie / 2, u, (u + knie / 2) ** 2 / (2 * knie)))
    g = db(-r * (1 - 1 / verh) + gewinn)
    y = x * _h(x, g)
    return y * mix + x * (1 - mix)


def baender(x, f1, f2):
    """Drei Bänder, die in der Summe wieder das Original ergeben (Linkwitz-Riley mit Ausgleich)."""
    def lr(z, f, a):
        s = _sos(a, f, 2)
        return signal.sosfilt(s, signal.sosfilt(s, z, axis=0), axis=0)
    t = lr(x, f1, 'lowpass')
    r = lr(x, f1, 'highpass')
    m, h = lr(r, f2, 'lowpass'), lr(r, f2, 'highpass')
    t = lr(t, f2, 'lowpass') + lr(t, f2, 'highpass')
    return t, m, h


def druck(x, menge=0.6, f1=120, f2=2500, ziel=(-16, -18, -22), an=0.003, ab=0.09):
    """Dreiband-Verdichter nach oben und unten – der dichte, moderne Bass- und Flächenklang."""
    out = 0
    for b, z in zip(baender(x, f1, f2), ziel):
        L = pegel(b, an, ab)
        g = np.clip((z - L) * 0.72, -24, 16)
        g = np.where(L < -58, g - (-58 - L) * 1.6, g)
        out = out + b * _h(b, db(np.clip(g, -36, 16)))
    return x * (1 - menge) + out * menge


@nb.njit(cache=True)
def _begrenze(p, dec, n_vor):
    """Vorausschauender Begrenzer: gleitendes Minimum der nötigen Absenkung, sanft geglättet."""
    n = len(p)
    g = np.ones(n)
    dq = np.empty(n, np.int64)
    a = b = 0
    for i in range(n + n_vor):
        if i < n:
            while b > a and p[dq[b - 1]] >= p[i]:
                b -= 1
            dq[b] = i
            b += 1
        j = i - n_vor
        if j >= 0:
            while dq[a] < j - n_vor:
                a += 1
            g[j] = p[dq[a]]
    v = 1.0
    for i in range(n):
        v = min(g[i], v * dec + g[i] * (1 - dec) if g[i] > v else g[i])
        g[i] = v
    return g


def begrenzer(x, decke=-1.0, vor=0.004, ab=0.08):
    """Spitzenbegrenzer mit Vorausschau auf vierfach überabgetasteten Spitzen (True Peak)."""
    c = db(decke)
    u = np.abs(signal.resample_poly(x, 4, 1, axis=0)).max(1)
    s = u[:len(x) * 4].reshape(-1, 4).max(1)
    s = np.maximum(s, np.concatenate([s[1:], [0]]))
    p = np.minimum(1.0, c / np.maximum(s, 1e-9))
    k = n_(vor)
    g = _begrenze(p, np.exp(-1 / (SR * ab)), k)
    fen = np.hanning(2 * (k // 2) + 1)
    g = signal.fftconvolve(np.concatenate([np.full(k, g[0]), g, np.full(k, g[-1])]), fen / fen.sum(), 'same')[k:-k]
    return x * np.minimum(g, 1.0)[:, None], g


# ------------------------------------------------------------------ Raum
_IR = {}


def raum(name, s=2.5, hoehe=0.5, tiefe=1.1, vorlauf=0.02, dichte=0.02, hell=9000, unten=120, breite=1.0):
    """Künstliche Raumantwort: verdichtende Echos, danach Rauschen, das in den Höhen schneller verklingt.
    s = Nachhallzeit (RT60) in den Mitten, hoehe/tiefe = Faktor für Höhen/Tiefen."""
    key = (name, s, hoehe, tiefe, vorlauf, dichte, hell, unten, breite)
    if key in _IR:
        return _IR[key]
    n = n_(s * 1.15)
    t = np.arange(n) / SR
    r = zufall('raum' + name)
    out = np.zeros((n, 2))
    mono = r.standard_normal(n)
    for c in range(2):
        w = r.standard_normal(n) * np.sqrt(breite) + mono * np.sqrt(max(0, 1 - breite))
        spr = 0
        ecken = [40, 250, 1000, 3000, 7000, 20000]
        fak = [tiefe * 1.05, tiefe, 1.0, (1 + hoehe) / 2, hoehe]
        for (a, b), k in zip(zip(ecken, ecken[1:]), fak):
            spr = spr + band(w, a, b, 2) * 10 ** (-3 * t / (s * k))
        an = 1 - np.exp(-t / dichte)
        y = spr * an
        for _ in range(14):                                     # frühe Rückwürfe
            e = r.uniform(0.004, 0.075)
            i = n_(e)
            y[i:i + 3] += r.choice([-1, 1]) * np.array([0.4, 1, 0.4]) * 3.0 * np.exp(-e / 0.04)
        out[:, c] = tief(hoch(y, unten, 2), hell, 1)
    out = aus(out, s * 0.25)
    out /= np.sqrt((out ** 2).sum(0).mean())
    out = np.concatenate([np.zeros((n_(vorlauf), 2)), out])
    _IR[key] = out
    return out


def hall(x, ir, anteil=0.25, trocken=1.0, verlaengern=False):
    """Faltung mit einer Raumantwort. Ergebnis so lang wie x (oder mit Ausklang)."""
    y = stereo(x)
    w = np.stack([signal.oaconvolve(y[:, c], ir[:, c]) for c in range(2)], 1)
    n = len(w) if verlaengern else len(y)
    d = np.zeros((n, 2))
    d[:len(y)] = y
    return d * trocken + w[:n] * anteil


def echo(x, takt, rueck=0.4, anteil=0.3, anzahl=6, hell=5000, unten=250):
    """Wechselseitiges Echo (links/rechts), jede Wiederholung dunkler."""
    y = stereo(x)
    out = y.copy()
    w = y
    for i in range(1, anzahl + 1):
        w = hoch(tief(w, hell), unten) * (rueck if i > 1 else 1.0)
        k = n_(takt * i)
        if k >= len(y):
            break
        s = w[:, ::-1] if i % 2 else w
        p = np.array([1.25, 0.6]) if i % 2 else np.array([0.6, 1.25])
        out[k:] += (s * p)[:len(y) - k] * anteil
    return out


def weite(x, menge=1.0, ab=200):
    """Stereobreite ändern; unterhalb von ab bleibt alles in der Mitte."""
    m, s = (x[:, 0] + x[:, 1]) / 2, (x[:, 0] - x[:, 1]) / 2
    s = hoch(s, ab, 2) * menge
    return np.stack([m + s, m - s], 1)


def haas(x, ms=12, anteil=0.5):
    """Leichte Verbreiterung durch kurze, gefilterte Verzögerung in der Seite (Mono bleibt sauber)."""
    m = mitte(x)
    s = hoch(np.concatenate([np.zeros(n_(ms / 1000)), m])[:len(m)], 400) * anteil
    y = stereo(x)
    return y + np.stack([s, -s], 1)


def zupack(s_schlaege, tiefe=0.8, dauer=0.28, form=2.2, vor=0.006, n=N):
    """Sidechain-Verlauf: vor jedem Schlag schnell absenken, danach geschwungen öffnen.
    s_schlaege = Liste von Zeiten oder (Zeit, Tiefe, Dauer)."""
    g = np.ones(n)
    for s in s_schlaege:
        t, ti, da = s if isinstance(s, tuple) else (s, tiefe, dauer)
        i, v, d = n_(t), n_(vor), n_(da)
        k = np.linspace(0, 1, d)
        h = 1 - ti * (1 - k) ** form
        h = np.concatenate([np.linspace(1, 1 - ti, v), h])
        a, e = max(0, i - v), min(n, i + d)
        if e > a:
            g[a:e] = np.minimum(g[a:e], h[a - (i - v):e - (i - v)])
    return g


def bandstopp(x, dauer, form=1.6):
    """Band hält an: Tempo und Tonhöhe fallen in dauer Sekunden auf null."""
    n = n_(dauer)
    k = np.linspace(0, 1, n)
    v = (1 - k) ** form
    pos = np.cumsum(v)
    y = stereo(x)
    pos = pos[pos < len(y) - 2]
    i = pos.astype(int)
    u = (pos - i)[:, None]
    out = y[i] * (1 - u) + y[i + 1] * u
    # Höhen verschwinden mit der Geschwindigkeit
    f = np.maximum(60, 16000 * v[:len(out)])
    return svf(out, f, 0.6) * (1 - k[:len(out), None] ** 6)


def biege(x, v):
    """Abspielgeschwindigkeit v (Feld, je Ausgabewert) – für Tonhöhenfahrten fertiger Klänge."""
    y = signal.resample_poly(x, 2, 1, axis=0)
    pos = np.cumsum(v) * 2
    pos = pos[pos < len(y) - 2]
    i = pos.astype(int)
    u = (pos - i) if x.ndim == 1 else (pos - i)[:, None]
    return y[i] * (1 - u) + y[i + 1] * u


def tonhoehe(x, ht):
    """Abspielen in anderer Geschwindigkeit (Halbtöne)."""
    r = 2 ** (ht / 12)
    return biege(x, np.full(int(len(x) / r), r))


# ------------------------------------------------------------------ Messen
def lufs(x):
    import warnings
    import pyloudnorm as pyln
    with warnings.catch_warnings():
        warnings.simplefilter('ignore')
        return pyln.Meter(SR).integrated_loudness(x)


def truepeak(x):
    return indb(np.abs(signal.resample_poly(x, 8, 1, axis=0)).max())


# ------------------------------------------------------------------ Dateien
_L = {}


def lade(name, mono=True):
    """Kenney-Geräusch oder Einzelton (CC0), z. B. 'impact/impactMetal_heavy_000'."""
    k = (name, mono)
    if k not in _L:
        x, sr = sf.read(os.path.join(QUELLEN, name + '.ogg'), always_2d=True, dtype='float64')
        x = x.mean(1) if mono else (x if x.shape[1] == 2 else np.repeat(x, 2, 1))
        if sr != SR:
            g = np.gcd(sr, SR)
            x = signal.resample_poly(x, SR // g, sr // g, axis=0)
        m = np.abs(x) if x.ndim == 1 else np.abs(x).max(1)
        i = int(np.argmax(m > m.max() * 0.08))
        x = x[max(0, i - 40):]
        _L[k] = norm(ein(x, 0.0005))
    return _L[k].copy()


def merke(name, x):
    sf.write(os.path.join(ZWISCHEN, name + '.wav'), x.astype(np.float32), SR, subtype='FLOAT')
    return x


def hole(name):
    return sf.read(os.path.join(ZWISCHEN, name + '.wav'), always_2d=True, dtype='float64')[0]


def da(name):
    return os.path.exists(os.path.join(ZWISCHEN, name + '.wav'))
