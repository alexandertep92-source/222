"""Arschhero – Werkzeugkasten für den Ton: Laden, Filtern, Erzeugen, Mischen, Messen.

Alles rechnet mit 48 kHz und Gleitkommazahlen. Mono-Klänge sind Felder der Form (n,),
Stereo-Klänge (n, 2). Zufall kommt immer aus einem festen Startwert, damit jeder Bau
dasselbe Ergebnis liefert.
"""
import hashlib
import os
import shutil
import subprocess
import tempfile
from fractions import Fraction

import numpy as np
import soundfile as sf
from scipy import signal

SR = 48000
HIER = os.path.dirname(os.path.abspath(__file__))
QUELLEN = os.path.join(HIER, 'quellen')
# Ordner mit den heruntergeladenen Klangpaketen (nur nötig, wenn eine neue Quelle dazukommt:
# benutzte Dateien werden von dort automatisch nach quellen/ kopiert)
DOWNLOAD = os.environ.get('TON_DOWNLOAD', '')
ZWISCHEN = os.environ.get('TON_ZWISCHEN', os.path.join(tempfile.gettempdir(), 'rumms-ton'))
os.makedirs(ZWISCHEN, exist_ok=True)

# Kurzname der Quelle -> Pfad im Download-Ordner
PAKETE = {
    'impact': 'zips/kenney_impact-sounds/Audio',
    'interface': 'zips/kenney_interface-sounds/Audio',
    'digital': 'zips/kenney_digital-audio/Audio',
    'rpg': 'kenney-rpg-audio-for-godot/addons/kenney rpg audio',
    'oculus': 'meta-open-sound/corpora/oculus-audio-pack/ogg',
    'bass': 'meta-open-sound/systems/instruments/meta-electric-bass/ogg',
    'steel': 'meta-open-sound/systems/instruments/meta-steel-guitar/ogg',
    'nylon': 'meta-open-sound/systems/instruments/meta-nylon-guitar/ogg',
    'piano': 'meta-open-sound/systems/instruments/meta-piano/ogg',
}
SF_ORCHESTER = '/usr/share/sounds/sf3/MuseScore_General_Full.sf3'
SF_ZWEITES = '/usr/share/sounds/sf2/FluidR3_GM.sf2'

benutzt = set()  # (Paket, Datei) – für quellen/ und die Lizenzliste


# ---------- Laden ----------
_cache = {}


def quelle(name):
    """Pfad einer Originaldatei, z. B. 'impact/impactWood_medium_000'."""
    paket, datei = name.split('/', 1)
    if not datei.endswith('.ogg'):
        datei += '.ogg'
    ziel = os.path.join(QUELLEN, paket, datei)
    if not os.path.exists(ziel):
        if not DOWNLOAD:
            raise FileNotFoundError(f'{ziel} fehlt (TON_DOWNLOAD setzen, um sie zu holen)')
        os.makedirs(os.path.dirname(ziel), exist_ok=True)
        shutil.copyfile(os.path.join(DOWNLOAD, PAKETE[paket], datei), ziel)
    benutzt.add((paket, datei))
    return ziel


def lade(name, stereo=False):
    key = (name, stereo)
    if key not in _cache:
        x, sr = sf.read(quelle(name), always_2d=True, dtype='float64')
        x = x if stereo and x.shape[1] == 2 else x.mean(axis=1)
        if sr != SR:
            x = signal.resample_poly(x, SR // np.gcd(SR, sr), sr // np.gcd(SR, sr), axis=0)
        _cache[key] = x
    return _cache[key].copy()


# ---------- Zeit und Hüllkurven ----------
def n_von(sek):
    return int(round(sek * SR))


def zeit(sek):
    return np.arange(n_von(sek)) / SR


def stille(sek, stereo=False):
    return np.zeros((n_von(sek), 2)) if stereo else np.zeros(n_von(sek))


def kurve(sek, *punkte, exp=False):
    """Kurve durch (Zeit, Wert)-Punkte. exp=True: gleichmäßig im Logarithmus (Tonhöhen, Ausklänge)."""
    t = zeit(sek)
    x = [p[0] for p in punkte]
    y = np.array([p[1] for p in punkte], float)
    if exp:
        return np.exp(np.interp(t, x, np.log(np.maximum(y, 1e-5))))
    return np.interp(t, x, y)


def abfall(sek, tau, an=0.001):
    """Schlagartiger Einsatz (an Sekunden) und exponentieller Ausklang."""
    t = zeit(sek)
    h = np.exp(-t / tau)
    a = max(1, n_von(an))
    h[:a] *= np.linspace(0, 1, a) ** 0.5
    return h


def huelle(x, h):
    n = min(len(x), len(h))
    return x[:n] * (h[:n, None] if x.ndim == 2 else h[:n])


def ein(x, sek):
    x = x.copy()
    n = min(len(x), n_von(sek))
    if n > 0:
        r = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, n))
        x[:n] = x[:n] * (r[:, None] if x.ndim == 2 else r)
    return x


def aus(x, sek):
    x = x.copy()
    n = min(len(x), n_von(sek))
    if n > 0:
        r = 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, n))
        x[-n:] = x[-n:] * (r[:, None] if x.ndim == 2 else r)
    return x


def schnitt(x, von=0.0, bis=None, weich=0.004):
    """Ausschnitt mit kurzen Blenden gegen Knackser."""
    y = x[n_von(von):(None if bis is None else n_von(bis))]
    return aus(ein(y, min(weich, 0.002) if von > 0 else 0.0003), weich)


def trimme(x, schwelle=-50.0):
    """Stille am Anfang entfernen, damit der Klang sofort da ist."""
    m = np.abs(x if x.ndim == 1 else x.max(axis=1))
    g = m.max() * 10 ** (schwelle / 20)
    i = int(np.argmax(m > g))
    return x[max(0, i - 24):]


def beginn(x, schwelle=0.25):
    """Vorlauf bis kurz vor den ersten lauten Moment wegschneiden (Schläge sofort hörbar)."""
    m = np.abs(x if x.ndim == 1 else np.abs(x).max(axis=1))
    i = int(np.argmax(m > m.max() * schwelle))
    return ein(x[max(0, i - n_von(0.002)):], 0.0008)


# ---------- Tonhöhe ----------
def tempo(x, r):
    """Schneller (r > 1, höher) oder langsamer (r < 1, tiefer) abspielen."""
    f = Fraction(1 / r).limit_denominator(240)
    return signal.resample_poly(x, f.numerator, f.denominator, axis=0)


def halbtoene(x, ht):
    return tempo(x, 2 ** (ht / 12))


def biege(x, faktor):
    """Abspielgeschwindigkeit über die Zeit ändern; faktor = Feld (eine Zahl je Ausgabewert)."""
    hoch = signal.resample_poly(x, 4, 1)
    pos = np.cumsum(faktor) * 4
    pos = pos[pos < len(hoch) - 1]
    return np.interp(pos, np.arange(len(hoch)), hoch)


# ---------- Filter ----------
def _sos(art, f, ordnung):
    ny = SR / 2
    f = [min(max(v, 8), ny * 0.98) for v in f] if isinstance(f, (list, tuple)) else min(max(f, 8), ny * 0.98)
    return signal.butter(ordnung, np.array(f) / ny, art, output='sos')


def tief(x, f, o=2):
    return signal.sosfilt(_sos('lowpass', f, o), x, axis=0)


def hoch(x, f, o=2):
    return signal.sosfilt(_sos('highpass', f, o), x, axis=0)


def band(x, f1, f2, o=2):
    return signal.sosfilt(_sos('bandpass', [f1, f2], o), x, axis=0)


def _biquad(x, b, a):
    return signal.lfilter(np.array(b) / a[0], np.array(a) / a[0], x, axis=0)


def glocke(x, f, db, q=1.0):
    """Glockenfilter: Bereich um f anheben oder absenken."""
    A, w = 10 ** (db / 40), 2 * np.pi * f / SR
    al = np.sin(w) / (2 * q)
    return _biquad(x, [1 + al * A, -2 * np.cos(w), 1 - al * A], [1 + al / A, -2 * np.cos(w), 1 - al / A])


def regal_hoch(x, f, db, s=0.8):
    """Höhen ab f anheben oder absenken."""
    A, w = 10 ** (db / 40), 2 * np.pi * f / SR
    al = np.sin(w) / 2 * np.sqrt((A + 1 / A) * (1 / s - 1) + 2)
    c, r = np.cos(w), 2 * np.sqrt(A) * al
    return _biquad(x, [A * ((A + 1) + (A - 1) * c + r), -2 * A * ((A - 1) + (A + 1) * c), A * ((A + 1) + (A - 1) * c - r)],
                   [(A + 1) - (A - 1) * c + r, 2 * ((A - 1) - (A + 1) * c), (A + 1) - (A - 1) * c - r])


def regal_tief(x, f, db, s=0.8):
    """Tiefen bis f anheben oder absenken."""
    A, w = 10 ** (db / 40), 2 * np.pi * f / SR
    al = np.sin(w) / 2 * np.sqrt((A + 1 / A) * (1 / s - 1) + 2)
    c, r = np.cos(w), 2 * np.sqrt(A) * al
    return _biquad(x, [A * ((A + 1) - (A - 1) * c + r), 2 * A * ((A - 1) - (A + 1) * c), A * ((A + 1) - (A - 1) * c - r)],
                   [(A + 1) + (A - 1) * c + r, -2 * ((A - 1) + (A + 1) * c), (A + 1) + (A - 1) * c - r])


# ---------- Klangerzeugung ----------
def zufall(startwert):
    return np.random.default_rng(int(hashlib.md5(str(startwert).encode()).hexdigest()[:8], 16))


def welle(freq, form='sinus', phase=0.0):
    """Schwingung mit fester oder veränderlicher Frequenz (Feld). Säge/Rechteck bandbegrenzt genug für Effekte."""
    f = np.asarray(freq, float)
    p = np.cumsum(f) / SR + phase
    if form == 'sinus':
        return np.sin(2 * np.pi * p)
    if form == 'dreieck':
        return 2 / np.pi * np.arcsin(np.sin(2 * np.pi * p))
    if form in ('saege', 'rechteck'):
        y, fm = np.zeros(len(f)), max(1.0, float(np.max(f)))
        k = 1
        while k * fm < 18000 and k < 160:
            if form == 'saege' or k % 2:
                y += np.sin(2 * np.pi * k * p) / k
            k += 1
        return y * (2 / np.pi if form == 'saege' else 4 / np.pi) * 0.8
    raise ValueError(form)


def rauschen(sek, startwert, farbe=0.0):
    """Rauschen; farbe = Steigung in dB je Oktave (0 weiß, -3 rosa, -6 braun)."""
    n = n_von(sek)
    x = zufall(startwert).standard_normal(n + 512)
    if farbe:
        S = np.fft.rfft(x)
        f = np.fft.rfftfreq(len(x), 1 / SR)
        g = (np.maximum(f, 20) / 1000) ** (farbe / 6.02)
        x = np.fft.irfft(S * g, len(x))
    x = x[256:256 + n]
    return x / (np.std(x) + 1e-12) * 0.25


def rauschbahn(sek, startwert, mitte, breite, pegel, farbe=0.0, stereo=False):
    """Rauschen, dessen Frequenzband über die Zeit wandert (Luftzug, Feuer, Magie).
    mitte/breite/pegel: Punktlisten [(Zeit, Hz)], [(Zeit, Oktaven)], [(Zeit, 0..1)]."""
    N, H = 1024, 256
    n = n_von(sek)
    kan = []
    for c in range(2 if stereo else 1):
        x = zufall((startwert, c)).standard_normal(n + 2 * N)
        f = np.fft.rfftfreq(N, 1 / SR)
        lf = np.log2(np.maximum(f, 20))
        w = np.hanning(N)
        y = np.zeros(n + 2 * N)
        for i in range(0, n + N, H):
            t = (i - N / 2) / SR
            fc = 2 ** np.interp(t, [p[0] for p in mitte], np.log2([p[1] for p in mitte]))
            bw = np.interp(t, [p[0] for p in breite], [p[1] for p in breite]) if isinstance(breite, list) else breite
            g = np.exp(-0.5 * ((lf - np.log2(fc)) / (bw / 2.355)) ** 2)
            if farbe:
                g = g * (np.maximum(f, 20) / fc) ** (farbe / 6.02)
            y[i:i + N] += np.fft.irfft(np.fft.rfft(x[i:i + N] * w) * g, N) * w
        kan.append(y[N:N + n] / 1.5 / np.sqrt(N) * 30)
    pg = np.interp(zeit(sek), [p[0] for p in pegel], [p[1] for p in pegel])
    if stereo:
        return np.stack(kan, 1) * pg[:, None]
    return kan[0] * pg


def moden(sek, teile, startwert=0, streu=0.0):
    """Angeschlagener Körper (Glocke, Münze, Glas, Holz): Summe ausklingender Teiltöne.
    teile: Liste (Frequenz, Stärke, Ausklang-tau)."""
    t, y, r = zeit(sek), np.zeros(n_von(sek)), zufall(startwert)
    for f, a, tau in teile:
        f = f * (1 + streu * r.standard_normal())
        if f > SR * 0.45:
            continue
        y += a * np.exp(-t / tau) * np.sin(2 * np.pi * f * t + r.uniform(0, 0.6))
    y[:24] *= np.linspace(0, 1, 24)
    return y


def saite(sek, f, startwert, daempf=0.995, hell=0.5, anschlag=0.004):
    """Gezupfte Saite (Karplus-Strong). hell 0..1: Anteil Höhen, daempf: Ausklang je Umlauf."""
    n, N = n_von(sek), SR / f - 0.5
    N0 = int(N)
    fr = N - N0
    x = np.zeros(n)
    a = max(2, min(n, int(N0)))
    x[:a] = zufall(startwert).uniform(-1, 1, a)
    x = tief(x, 800 + 9000 * hell, 1)
    x = huelle(x, np.concatenate([np.ones(min(n, a)), np.zeros(max(0, n - a))]))
    # y[n] = x[n] + g * (gemittelter Wert von vor einer Schwingung)
    s = 0.5 * (1 - hell * 0.85)
    k = np.zeros(N0 + 3)
    k[0] = 1
    k[N0] -= daempf * (1 - fr) * (1 - s)
    k[N0 + 1] -= daempf * (fr * (1 - s) + (1 - fr) * s)
    k[N0 + 2] -= daempf * fr * s
    y = signal.lfilter([1], k, x)
    y = hoch(y, 40)
    return ein(y / (np.max(np.abs(y)) + 1e-9), anschlag * 0.2)


def fallton_kern(sek, f0, f1, tau, knick=0.05, drive=1.8, ober=0.3):
    """Trommelkörper: Ton, der schnell in die Tiefe fällt, mit Obertönen; Spitze 1."""
    f = f1 + (f0 - f1) * np.exp(-zeit(sek) / knick)
    k = welle(f) * abfall(sek, tau) + ober * welle(f * 2.02) * abfall(sek, tau * 0.55) + ober * 0.4 * welle(f * 3.1) * abfall(sek, tau * 0.35)
    k = saettige(k, drive)
    return k / (np.max(np.abs(k)) + 1e-12)


# ---------- Bearbeitung ----------
def saettige(x, staerke=2.0, asym=0.0):
    """Weiches Übersteuern: gibt tiefen Klängen Obertöne, damit sie auch auf Handylautsprechern da sind."""
    hoch4 = signal.resample_poly(x, 4, 1, axis=0)
    y = np.tanh(hoch4 * staerke + asym) - np.tanh(asym)
    return signal.resample_poly(y, 1, 4, axis=0)[:len(x)] / np.tanh(staerke)


def handybass(x, pegel=-9.0, f1=260, f2=1900, staerke=5.0):
    """Tiefe Schläge für kleine Lautsprecher: Obertöne des Basses im Mittenbereich dazumischen."""
    m = np.max(np.abs(x)) + 1e-9
    o = band(saettige(x / m, staerke, 0.25), f1, f2, 1)
    o = o * np.minimum(1, np.abs(x / m) * 6 + 0.15)
    return x + o / (np.max(np.abs(o)) + 1e-9) * m * db(pegel)


def begrenze(x, decke=0.89, vorlauf=0.0015, los=0.06):
    """Spitzenbegrenzer mit Vorausschau (Spitzen werden sanft heruntergeregelt, nicht abgeschnitten)."""
    m = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=1)
    if m.max() <= decke:
        return x
    g = np.minimum(1.0, decke / np.maximum(m, 1e-9))
    v = max(1, n_von(vorlauf))
    from scipy.ndimage import minimum_filter1d
    g = minimum_filter1d(g, 2 * v + 1)
    a = np.exp(-1 / (los * SR))
    out, c = np.empty_like(g), 1.0
    # Rücklauf in Blöcken (reicht und ist schnell)
    B = 16
    for i in range(0, len(g), B):
        z = g[i:i + B].min()
        c = z if z < c else min(z, 1 - (1 - c) * a ** B)
        out[i:i + B] = c
    w = np.hanning(2 * v + 3)[1:-1]
    out = np.minimum(np.convolve(np.pad(out, v, mode='edge'), w / w.sum(), 'valid')[:len(g)], 1.0)
    y = x * (out[:, None] if x.ndim == 2 else out)
    return np.clip(y, -decke, decke)


def verdichte(x, schwelle=-18.0, verh=3.0, an=0.005, los=0.08, auf=0.0):
    """Kompressor auf den geglätteten Pegel. auf = Aufholverstärkung in dB."""
    m = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=1)
    B = 24
    nb = int(np.ceil(len(m) / B))
    p = np.maximum.reduceat(m, np.arange(0, len(m), B)) if len(m) else m
    ea, er = np.exp(-B / (an * SR)), np.exp(-B / (los * SR))
    env, c = np.empty(nb), 0.0
    for i in range(nb):
        k = ea if p[i] > c else er
        c = k * c + (1 - k) * p[i]
        env[i] = c
    db = 20 * np.log10(np.maximum(env, 1e-6))
    red = np.where(db > schwelle, (schwelle - db) * (1 - 1 / verh), 0.0)
    g = np.interp(np.arange(len(m)), np.arange(nb) * B + B / 2, 10 ** ((red + auf) / 20))
    return x * (g[:, None] if x.ndim == 2 else g)


_ir = {}


def raum_antwort(rt, vorlauf=0.012, hell=6000.0, tief_ab=120.0, dichte=1.0, startwert='raum'):
    """Künstliche Stereo-Raumantwort: frühe Rückwürfe und dichter Nachhall, Höhen klingen schneller aus."""
    key = (rt, vorlauf, hell, tief_ab, dichte, startwert)
    if key in _ir:
        return _ir[key]
    r = zufall(key)
    n = n_von(rt * 1.15 + vorlauf)
    t = np.arange(n) / SR
    ir = np.zeros((n, 2))
    # Bänder mit eigener Nachhallzeit
    baender = [(tief_ab, 400, 0.95), (400, 1600, 1.0), (1600, 4500, 0.72), (4500, min(12000, hell * 1.6), 0.42)]
    for c in range(2):
        for f1, f2, k in baender:
            g = band(r.standard_normal(n), f1, f2, 2)
            g *= np.exp(-6.91 * t / (rt * k))
            ir[:, c] += g * (0.9 if f1 < 1600 else 0.6)
    an = n_von(min(0.03, rt * 0.08))
    ir[:an] *= (np.linspace(0, 1, an) ** 1.5)[:, None]
    ir = np.concatenate([np.zeros((n_von(vorlauf), 2)), ir])[:n]
    for _ in range(9):  # frühe Rückwürfe
        i = n_von(vorlauf * 0.6 + r.uniform(0.002, 0.045))
        if i < n:
            p = r.uniform(0.25, 0.75)
            ir[i] += np.array([1 - p, p]) * r.choice([-1, 1]) * 2.2 * np.exp(-i / SR / 0.03)
    ir = tief(ir, hell, 1)
    ir /= np.sqrt(np.sum(ir ** 2) / 2)
    _ir[key] = ir
    return ir


def hall(x, rt=0.6, anteil=0.2, stereo=False, schwanz=None, **kw):
    """Raumklang dazumischen. Ergebnis ist länger als das Original (Ausklang)."""
    ir = raum_antwort(rt, **kw)
    ende = n_von(rt * 0.9 if schwanz is None else schwanz)
    if stereo:
        x2 = x if x.ndim == 2 else np.stack([x, x], 1)
        nass = np.stack([signal.fftconvolve(x2[:, c], ir[:, c]) for c in (0, 1)], 1)
        y = np.zeros((len(x2) + ende, 2))
        y[:len(x2)] = x2
        k = min(len(y), len(nass))
        y[:k] += nass[:k] * anteil
    else:
        m = x if x.ndim == 1 else x.mean(axis=1)
        nass = signal.fftconvolve(m, ir[:, 0])
        y = np.zeros(len(m) + ende)
        y[:len(m)] = m
        k = min(len(y), len(nass))
        y[:k] += nass[:k] * anteil
    return aus(y, min(0.12, ende / SR * 0.5 + 0.005))


# ---------- Mischen ----------
def db(x):
    return 10 ** (x / 20)


class Spur:
    """Leinwand zum Übereinanderlegen: s = Spur(1.2); s += (klang, zeit, pegel_db[, seite])."""

    def __init__(self, sek, stereo=False):
        self.x = stille(sek, stereo)
        self.stereo = stereo

    def leg(self, klang, t=0.0, pegel=0.0, seite=0.0):
        """Schicht auflegen; ihr Ende wird immer kurz ausgeblendet (sonst knackst es)."""
        i, g = n_von(t), db(pegel)
        k = aus(klang, min(0.05, 0.25 * len(klang) / SR))
        if self.stereo and k.ndim == 1:
            w = (seite + 1) * np.pi / 4
            k = np.stack([k * np.cos(w), k * np.sin(w)], 1) * np.sqrt(2)
        elif not self.stereo and k.ndim == 2:
            k = k.mean(axis=1)
        if i < 0:
            k, i = k[-i:], 0
        n = min(len(k), len(self.x) - i)
        if n > 0:
            self.x[i:i + n] += k[:n] * g
        return self


# ---------- Messen ----------
_kf = None


def k_bewertet(x):
    """Frequenzbewertung nach ITU-R BS.1770 (wie das Ohr Lautheit empfindet)."""
    global _kf
    if _kf is None:
        _kf = (np.array([1.53512485958697, -2.69169618940638, 1.19839281085285]), np.array([1, -1.69065929318241, 0.73248077421585]),
               np.array([1.0, -2.0, 1.0]), np.array([1, -1.99004745483398, 0.99007225036621]))
    y = signal.lfilter(_kf[0], _kf[1], x, axis=0)
    return signal.lfilter(_kf[2], _kf[3], y, axis=0)


def laut_kurz(x, fenster=0.1):
    """Größte Lautheit in einem kurzen Fenster (LUFS-Maßstab; passt für Schläge und kurze Effekte)."""
    k = k_bewertet(np.concatenate([x, np.zeros((n_von(0.1),) + x.shape[1:])]))
    e = k ** 2 if k.ndim == 1 else np.sum(k ** 2, axis=1)
    if x.ndim == 1:
        e = e * 2  # Mono kommt aus beiden Lautsprechern
    w = n_von(fenster)
    c = np.cumsum(np.concatenate([[0], e]))
    m = (c[w:] - c[:-w]) / w if len(c) > w else np.array([c[-1] / w])
    return -0.691 + 10 * np.log10(m.max() + 1e-14)


def lufs(x):
    """Gesamtlautheit mit Schwellen nach BS.1770 (für Musik)."""
    import pyloudnorm
    y = x if x.ndim == 2 else np.stack([x, x], 1)
    return pyloudnorm.Meter(SR).integrated_loudness(y)


def spitze(x):
    return 20 * np.log10(np.max(np.abs(x)) + 1e-12)


def echte_spitze(x):
    """Spitze zwischen den Abtastwerten (True Peak, 4-fach)."""
    return 20 * np.log10(np.max(np.abs(signal.resample_poly(x, 4, 1, axis=0))) + 1e-12)


def anteil(x, f1, f2):
    m = x if x.ndim == 1 else x.mean(axis=1)
    S = np.abs(np.fft.rfft(m)) ** 2
    f = np.fft.rfftfreq(len(m), 1 / SR)
    return S[(f >= f1) & (f < f2)].sum() / (S[f > 20].sum() + 1e-20)


# ---------- SoundFont ----------
def soundfont(noten, bank, prog, dauer, sfont=SF_ORCHESTER, trommel=False, regler=(), bpm=60.0, verstaerkung=0.5, biegung=()):
    """Spielt Noten [(Beginn s, Dauer s, Tonhöhe, Anschlag 1-127)] mit fluidsynth, ohne dessen Hall.
    regler: [(Zeit s, Nummer, Wert)]. Ergebnis stereo (n, 2)."""
    import mido
    schluessel = hashlib.md5(repr((noten, bank, prog, dauer, sfont, trommel, regler, verstaerkung, biegung)).encode()).hexdigest()
    pfad = os.path.join(ZWISCHEN, f'sf-{schluessel}.wav')
    if not os.path.exists(pfad):
        mid = mido.MidiFile(ticks_per_beat=9600)
        tr = mido.MidiTrack()
        mid.tracks.append(tr)
        tr.append(mido.MetaMessage('set_tempo', tempo=1000000))  # 1 Schlag = 1 s
        ch = 9 if trommel else 0
        ev = [(0.0, 0, mido.Message('control_change', channel=ch, control=0, value=bank if not trommel else 0)),
              (0.0, 1, mido.Message('program_change', channel=ch, program=prog))]
        for t, nr, v in regler:
            ev.append((t, 2, mido.Message('control_change', channel=ch, control=nr, value=int(np.clip(round(v), 0, 127)))))
        for t, v in biegung:
            ev.append((t, 2, mido.Message('pitchwheel', channel=ch, pitch=int(np.clip(round(v), -8192, 8191)))))
        for t, d, h, v in noten:
            ev.append((t, 4, mido.Message('note_on', channel=ch, note=int(h), velocity=int(np.clip(round(v), 1, 127)))))
            ev.append((t + d, 3, mido.Message('note_off', channel=ch, note=int(h), velocity=64)))
        ev.append((dauer, 9, mido.MetaMessage('text', text='ende')))
        ev.sort(key=lambda e: (e[0], e[1]))
        letzte = 0
        for t, _, m in ev:
            tick = int(round(max(0, t) * 9600))
            m.time = tick - letzte
            letzte = tick
            tr.append(m)
        with tempfile.TemporaryDirectory(dir=ZWISCHEN) as tmp:  # eigener Ordner: mehrere Prozesse dürfen gleichzeitig rechnen
            mp, wp = os.path.join(tmp, 'a.mid'), os.path.join(tmp, 'a.wav')
            mid.save(mp)
            # bank-select gs: Steuerung 0 wählt die Bank direkt (MuseScore General nutzt Bänke wie 17 oder 21)
            opt = ['-o', 'synth.polyphony=512', '-o', 'synth.dynamic-sample-loading=1', '-o', 'synth.midi-bank-select=gs', '-o', f'synth.gain={verstaerkung:g}']
            subprocess.run(['fluidsynth', '-ni', '-q', *opt, '-R', '0', '-C', '0', '-r', str(SR), '-O', 'float', '-T', 'wav', '-F', wp, sfont, mp],
                           check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            os.replace(wp, pfad)
    x, sr = sf.read(pfad, always_2d=True, dtype='float64')
    n = n_von(dauer)
    y = np.zeros((n, 2))
    k = min(n, len(x))
    y[:k] = x[:k]
    return y


# ---------- Ausgabe ----------
def hoehenausgleich(x, rate=32000, hoechstens=4.3):
    """Das Spiel dekodiert mit 32 kHz und der Browser rechnet beim Abspielen geradlinig auf die Geräterate um.
    Das kostet Höhen (gemessen: -1,6 dB bei 8 kHz, -4 dB bei 12 kHz); hier werden sie vorab angehoben."""
    f = np.linspace(0, SR / 2, 257)
    g = np.minimum(-40 * np.log10(np.maximum(np.sinc(np.minimum(f, 12500) / rate), 0.01)), hoechstens)
    h = signal.firwin2(257, f, 10 ** (g / 20), fs=SR)
    if x.ndim == 1:
        return signal.fftconvolve(x, h, 'same')
    return np.stack([signal.fftconvolve(x[:, c], h, 'same') for c in range(x.shape[1])], 1)



def schreibe_wav(pfad, x):
    os.makedirs(os.path.dirname(pfad), exist_ok=True)
    sf.write(pfad, x, SR, subtype='PCM_24')


def opus(x, kbps, pfad=None, ziel_ab=None):
    """Kodiert als Ogg Opus und liefert die Bytes."""
    with tempfile.TemporaryDirectory() as tmp:
        w, o = os.path.join(tmp, 'a.wav'), pfad or os.path.join(tmp, 'a.opus')
        sf.write(w, x, SR, subtype='FLOAT')
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', w, '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact',
                        '-c:a', 'libopus', '-b:a', f'{kbps}k', '-vbr', 'on', '-compression_level', '10', '-application', 'audio',
                        '-frame_duration', '20', '-f', 'opus', o], check=True)
        with open(o, 'rb') as f:
            return f.read()
