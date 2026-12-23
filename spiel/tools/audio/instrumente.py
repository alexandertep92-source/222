"""Arschhero – Instrumente für die Musik.

Drei Arten von Klangquellen:
  Proben      echte Einzelaufnahmen (E-Bass, Stahlsaiten- und Nylongitarre, CC0): nächste Aufnahme suchen,
              Tonhöhe und Lautheit angleichen, Anschlagstärke auf Klangfarbe abbilden
  orchester   Orchesterinstrumente aus dem SoundFont (MIT), mit eigener Dynamik- und Helligkeitskurve
  eigene      Pfeife, Trommelkörper, Klatschen, Shaker – hier gerechnet

Noten sind Listen (Schlag, Dauer in Schlägen, Tonhöhe MIDI, Anschlag 1..127). Zeitversatz und
Anschlagstreuung („Menschlichkeit“) kommen beim Spielen dazu, immer aus festen Startwerten.
"""
import numpy as np
from scipy import signal

from ton import (SR, abfall, aus, band, db, ein, fallton_kern, glocke, hoch, kurve, lade, laut_kurz, moden, n_von, rauschbahn, rauschen,
                 regal_hoch, regal_tief, saettige, soundfont, tempo, tief, verdichte, welle, zeit, zufall)

NAMEN = {'C': 0, 'Cs': 1, 'D': 2, 'Ds': 3, 'E': 4, 'F': 5, 'Fs': 6, 'G': 7, 'Gs': 8, 'A': 9, 'As': 10, 'B': 11}


def nr(name):
    """Tonname der Aufnahmen (Cs = Cis, As = B, B = H) -> MIDI-Nummer."""
    return NAMEN[name[:-1]] + 12 * (int(name[-1]) + 1)


def f_von(m):
    return 440.0 * 2 ** ((m - 69) / 12)


# ---------- Leinwand ----------
class Takt:
    """Zeitraster eines Stücks: rechnet Schläge in Sekunden um und nimmt Klänge auf (stereo).
    Vor dem ersten Schlag liegt ein Vorlauf (vor), dahinter Platz für den Nachklang (nach)."""

    def __init__(self, bpm, schlaege, nach=4.0, vor=0.5):
        self.bpm, self.schlaege = bpm, schlaege
        self.sek = schlaege * 60 / bpm
        self.nach, self.vor = nach, vor
        self.n = n_von(vor + self.sek + nach)

    def s(self, schlag):
        """Dauer in Sekunden"""
        return schlag * 60.0 / self.bpm

    def p(self, schlag):
        """Stelle auf der Leinwand in Sekunden"""
        return self.vor + schlag * 60.0 / self.bpm

    def leer(self, stereo=True):
        return np.zeros((self.n, 2)) if stereo else np.zeros(self.n)


def drauf(ziel, x, t, g=1.0, seite=None):
    """Klang x zur Zeit t (Sekunden) in ziel mischen; seite -1..1 für Mono in Stereo."""
    i = int(round(t * SR))
    if i < 0:
        x, i = x[-i:], 0
    n = min(len(x), len(ziel) - i)
    if n <= 0:
        return
    if ziel.ndim == 2 and x.ndim == 1:
        w = ((seite or 0) + 1) * np.pi / 4
        ziel[i:i + n, 0] += x[:n] * g * np.cos(w) * 1.4142
        ziel[i:i + n, 1] += x[:n] * g * np.sin(w) * 1.4142
    else:
        ziel[i:i + n] += x[:n] * g


def seite(x, p):
    """Stereo-Signal nach links/rechts rücken (gleichbleibende Leistung)."""
    w = (p + 1) * np.pi / 4
    m = x.mean(axis=1) if x.ndim == 2 else x
    br = 1 - 0.75 * abs(p)
    y = np.stack([m * np.cos(w), m * np.sin(w)], 1) * 1.4142
    if x.ndim == 2:
        y += (x - m[:, None]) * br
    return y


def breit(x, k):
    """Stereobreite: 0 = mono, 1 = unverändert, > 1 breiter."""
    m = x.mean(axis=1, keepdims=True)
    return m + (x - m) * k


# ---------- Menschlichkeit ----------
def mensch(noten, startwert, zeit_ms=6.0, vel=5.0, spaet_ms=0.0, bpm=120.0):
    """Zeitversatz und Anschlagstreuung; spaet_ms: Instrument spielt insgesamt etwas hinter dem Schlag."""
    r, out = zufall(startwert), []
    drift = 0.0
    for t, d, m, v in noten:
        drift = 0.82 * drift + r.normal(0, zeit_ms * 0.45)          # langsames Schwanken statt reiner Würfelei
        dt = (drift + r.normal(0, zeit_ms * 0.6) + spaet_ms) / 1000 * bpm / 60
        out.append((t + dt, d, m, float(np.clip(v + r.normal(0, vel), 12, 127))))
    return out


# ---------- Echte Aufnahmen ----------
class Proben:
    """Instrument aus Einzelaufnahmen. toene: {MIDI: Datei} je Anschlagsebene [(bis Anschlag, {…}), …]"""

    def __init__(self, ebenen, ziel=-20.0, laenge=3.0):
        self.ebenen, self.ziel, self.laenge = ebenen, ziel, laenge
        self.fertig = {}

    def _roh(self, datei, m):
        x = lade(datei)
        a = np.abs(x)
        i = int(np.argmax(a > a.max() * 0.12))
        x = ein(x[max(0, i - n_von(0.0025)):][:n_von(self.laenge + 0.3)], 0.0012)
        x = hoch(x, 30)
        # Stimmung prüfen: Autokorrelation im ausgeschwungenen Teil gegen den Sollton
        f, y = f_von(m), x[n_von(0.12):n_von(0.12) + 16384]
        if len(y) == 16384:
            y = y * np.hanning(len(y))
            c = signal.fftconvolve(y, y[::-1])[len(y) - 1:]
            p0 = SR / f
            lag = np.arange(int(p0 * 0.94) - 1, int(p0 * 1.06) + 3)
            k = int(np.argmax(c[lag]))
            if 0 < k < len(lag) - 1:
                a0, b0, c0 = c[lag[k] - 1], c[lag[k]], c[lag[k] + 1]
                p = lag[k] + 0.5 * (a0 - c0) / (a0 - 2 * b0 + c0 - 1e-12)
                ct = 1200 * np.log2((SR / p) / f)
                if abs(ct) < 60:
                    x = tempo_fein(x, 2 ** (-ct / 1200))
        return x * db(self.ziel - laut_kurz(x[:n_von(0.6)], 0.2))

    def ton(self, m, vel):
        for bis, toene in self.ebenen:
            if vel <= bis:
                break
        q = min(toene, key=lambda k: (abs(k - m), -k))
        key = (toene[q], m)
        if key not in self.fertig:
            rk = (toene[q], 'roh')
            if rk not in self.fertig:
                self.fertig[rk] = self._roh(toene[q], q)
            x = self.fertig[rk]
            self.fertig[key] = x if q == m else tempo_fein(x, 2 ** ((m - q) / 12))
        return self.fertig[key]


def tempo_fein(x, r):
    """Beliebige Abspielgeschwindigkeit (kubisch auf 2-fach überabgetastetem Signal)."""
    if abs(r - 1) < 1e-5:
        return x
    y = signal.resample_poly(x, 2, 1)
    pos = np.arange(int((len(y) - 4) / (2 * r))) * 2 * r + 1
    i = pos.astype(int)
    f = pos - i
    a, b, c, d = y[i - 1], y[i], y[i + 1], y[np.minimum(i + 2, len(y) - 1)]
    return b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)))


def _n(paket, muster, toene):
    return {nr(t): f'{paket}/{muster.format(t)}' for t in toene.split()}


BASS_PICK = {**_n('bass', 'INSBassElectric_StringE_Pick_{}_01', 'E1 Fs1 Gs1'), **_n('bass', 'INSBassElectric_StringA_Pick_{}_01', 'As1 C2'),
             **_n('bass', 'INSBassElectric_StringD_Pick_{}_01', 'D2 E2 Fs2'), **_n('bass', 'INSBassElectric_StringG_Pick_{}_01', 'Gs2 As2 C3')}
BASS_FINGER = {**_n('bass', 'INSBassElectric_StringE_Finger_{}_01', 'Fs1'), **_n('bass', 'INSBassElectric_StringA_Finger_{}_01', 'A1 Cs2'),
               **_n('bass', 'INSBassElectric_StringD_Finger_{}_01', 'E2 G2'), **_n('bass', 'INSBassElectric_StringG_Finger_{}_01', 'As2')}
STAHL = {v: {**_n('steel', 'INSGuitarSteel_StringLowE_' + v + '_{}_01', 'E2 G2'), **_n('steel', 'INSGuitarSteel_StringA_' + v + '_{}_01', 'As2 Cs3'),
             **_n('steel', 'INSGuitarSteel_StringD_' + v + '_{}_01', 'Ds3 Fs3'), **_n('steel', 'INSGuitarSteel_StringG_' + v + '_{}_01', 'A3 C4'),
             **_n('steel', 'INSGuitarSteel_StringB_' + v + '_{}_01', 'D4 F4'), **_n('steel', 'INSGuitarSteel_StringHighE_' + v + '_{}_01', 'G4 As4 D5')} for v in ('Vel02', 'Vel03')}
NYLON = {**_n('nylon', 'INSGuitarNylon_StringLowE_Vel01Finger_{}_01', 'Fs2'), **_n('nylon', 'INSGuitarNylon_StringA_Vel01Finger_{}_01', 'A2 Cs3'),
         **_n('nylon', 'INSGuitarNylon_StringD_Vel01Finger_{}_01', 'E3 Fs3'), **_n('nylon', 'INSGuitarNylon_StringG_Vel01Finger_{}_01', 'A3 B3'),
         **_n('nylon', 'INSGuitarNylon_StringB_Vel01Finger_{}_01', 'D4 E4'), **_n('nylon', 'INSGuitarNylon_StringHighE_Vel01Finger_{}_01', 'Fs4 A4 C5 E5')}

_inst = {}


def _hol(name):
    if name not in _inst:
        _inst[name] = {'pick': lambda: Proben([(127, BASS_PICK)], -18, 2.6), 'finger': lambda: Proben([(127, BASS_FINGER)], -18, 2.6),
                       'stahl': lambda: Proben([(96, STAHL['Vel02']), (127, STAHL['Vel03'])], -20, 2.6), 'nylon': lambda: Proben([(127, NYLON)], -20, 3.0)}[name]()
    return _inst[name]


def zupfe(T, noten, art, los=0.05, hell=(1200, 9000), dyn=30.0, stereo=0.0):
    """Einzeltöne auf Bass oder Gitarre. los: Ausblenden beim Loslassen, hell: Grenzfrequenz leise..laut,
    dyn: Lautstärkeumfang in dB über den ganzen Anschlagsbereich."""
    P, y = _hol(art), T.leer(False)
    for t, d, m, v in noten:
        x = P.ton(int(m), v)
        k = v / 127
        n = min(len(x), n_von(T.s(d) + los))
        z = x[:n].copy()
        a = min(n, n_von(los))
        z[-a:] *= (0.5 + 0.5 * np.cos(np.linspace(0, np.pi, a)))
        z = tief(z, hell[0] * (hell[1] / hell[0]) ** k, 1)
        drauf(y, z, T.p(t), db((k - 0.75) * dyn))
    return y


# Griffe der Stahlsaitengitarre (tiefe E-Saite zuerst, None = nicht anschlagen)
GRIFFE = {
    'Dm': (None, 45, 50, 57, 62, 65), 'D': (None, 45, 50, 57, 62, 66), 'G': (43, 47, 50, 55, 59, 67), 'C': (None, 48, 52, 55, 60, 64),
    'Am': (None, 45, 52, 57, 60, 64), 'F': (41, 48, 53, 57, 60, 65), 'B': (None, 46, 53, 58, 62, 65), 'Gm': (43, 50, 55, 58, 62, 67),
    'A': (None, 45, 52, 57, 61, 64), 'Asus': (None, 45, 52, 57, 62, 64), 'Em': (40, 47, 52, 55, 59, 64), 'Hm': (None, 47, 54, 59, 62, 66),
    'Fism': (42, 49, 54, 57, 61, 66), 'Es': (None, 46, 51, 58, 63, 67), 'Cm': (None, 48, 55, 60, 63, 67), 'E': (40, 47, 52, 56, 59, 64),
    'Cadd': (None, 48, 52, 55, 62, 64),
}


def schrammel(T, griffe, startwert, art='stahl', hell=(1500, 11000)):
    """Akkordanschläge: Liste (Schlag, Akkord, Richtung 'ab'/'auf', Anschlag, Dauer in Schlägen).
    Jede Saite einzeln und leicht versetzt, wie eine Hand über die Saiten streicht."""
    P, y, r = _hol(art), T.leer(False), zufall(startwert)
    drift = 0.0
    for t, name, wie, v, d in griffe:
        saiten = [m for m in GRIFFE[name] if m is not None]
        if wie == 'auf':
            saiten = saiten[::-1][:4]
        drift = 0.8 * drift + r.normal(0, 0.0022)
        weg = (0.0065 if wie == 'ab' else 0.0045) * (1.25 - 0.5 * v / 127)
        t0 = T.p(t) + drift + r.normal(0, 0.0035)
        for j, m in enumerate(saiten):
            vs = v * (1 - 0.05 * j) * r.uniform(0.86, 1.05) - (10 if (wie == 'ab' and j == 0) else 0)
            x = P.ton(m, vs)
            los = 0.035 if d < 0.3 else 0.09
            n = min(len(x), n_von(T.s(d) + los))
            z = x[:n].copy()
            a = min(n, n_von(los))
            z[-a:] *= 0.5 + 0.5 * np.cos(np.linspace(0, np.pi, a))
            k = vs / 127
            z = tief(z, hell[0] * (hell[1] / hell[0]) ** k, 1)
            drauf(y, z, t0 + j * weg * r.uniform(0.75, 1.25), db((k - 0.75) * 26))
    return y


# ---------- SoundFont ----------
def orchester(T, noten, bank, prog, startwert, zeit_ms=7.0, vel=5.0, spaet_ms=0.0, ausdruck=False, schwell=0.25, hell=(1400, 12000), trommel=False,
              regler=(), biegung=(), bindung=0.0, vor_ms=0.0, kw=None):
    """Orchesterinstrument. ausdruck=True: Bank mit Dynamik über Steuerung 2; Lautstärke folgt dem Anschlag, jeder
    lange Ton schwillt leicht an und ab (schwell), die Klangfarbe geht mit. bindung: Schläge, um die Töne
    überlappen (legato). vor_ms: so viel früher beginnen – Streicher und Chor brauchen Zeit, bis sie klingen."""
    N = mensch(noten, startwert, zeit_ms, vel, spaet_ms - vor_ms, T.bpm)
    if bindung:
        N = [(t, d + bindung, m, v) for t, d, m, v in N]
    L = [(round(float(max(0, T.p(t))), 5), round(float(max(0.03, T.s(d) + (vor_ms / 1000 if d > 0.4 else 0))), 5), int(m), int(round(v))) for t, d, m, v in N]
    reg = list(regler)
    huell = None
    if ausdruck:
        # Dynamikkurve: Stützpunkte aus den Anschlägen (gleichzeitige Töne: der lauteste)
        t = np.arange(0, T.vor + T.sek + T.nach, 0.02)
        k = np.zeros(len(t))
        for a, d, m, v in L:
            i0, i1 = int(a / 0.02), max(int(a / 0.02) + 2, int((a + d) / 0.02))
            i1 = min(i1, len(t))
            if i0 >= i1:
                continue
            q = np.linspace(0, 1, i1 - i0)
            bogen = 1 - schwell * (1 - np.sin(np.pi * np.clip(q * 0.85 + 0.12, 0, 1))) if d > 0.35 else np.ones(i1 - i0)
            k[i0:i1] = np.maximum(k[i0:i1], v * bogen)
        # Lücken halten den letzten Wert, dann glätten
        for i in range(1, len(k)):
            if k[i] == 0:
                k[i] = k[i - 1] * 0.985
        k = signal.sosfiltfilt(signal.butter(1, 7 / 25, output='sos'), k)
        k = np.clip(k, 1, 127)
        huell = k
        letzt = -1
        for ti, v in zip(t, k):
            w = int(round(v))
            if w != letzt:
                reg.append((round(float(ti), 3), 2, w))
                letzt = w
    y = soundfont(tuple(L), bank, prog, round(T.vor + T.sek + T.nach, 4), trommel=trommel, regler=tuple(reg), biegung=tuple(biegung), **(kw or {}))[:T.n]
    if len(y) < T.n:
        y = np.concatenate([y, np.zeros((T.n - len(y), 2))])
    if huell is not None:
        # Klangfarbe folgt der Dynamik: leise dumpfer, laut heller
        g = np.interp(np.arange(T.n) / SR, np.arange(len(huell)) * 0.02, huell / 127)
        du, he = tief(y, hell[0], 1), tief(y, hell[1], 1)
        y = du * (1 - g[:, None]) + he * g[:, None]
    return y


_strich = {}


def striche(T, noten, bank, prog, startwert, lang=0.16, zeit_ms=5.0, vel=6.0, dyn=24.0, hell=(1300, 9000), biss=0.5):
    """Kurze Bogenstriche (Spiccato): Das SoundFont hat nur gehaltene Streicher, die für Sechzehntel zu langsam
    ansprechen. Darum wird aus dem klingenden Teil eines gehaltenen Tons an wechselnden Stellen ein Stück
    genommen, mit schnellem Einsatz, raschem Abklingen und etwas Bogengeräusch."""
    y, r = T.leer(), zufall(startwert)
    for i, (t, d, m, v) in enumerate(mensch(noten, startwert, zeit_ms, vel, 0, T.bpm)):
        key = (bank, prog, int(m))
        if key not in _strich:
            x = soundfont(((0.02, 2.6, int(m), 100),), bank, prog, 2.7)
            _strich[key] = x * db(-20 - laut_kurz(x[n_von(0.5):n_von(1.5)], 0.4))
        x = _strich[key]
        a = n_von(0.45 + 0.37 * (i % 5) + r.uniform(0, 0.08))
        L = min(0.4, lang * (0.75 + 0.6 * v / 127) + 0.05)
        q = np.arange(n_von(L)) / SR
        h = np.minimum(1, q / 0.007) * np.exp(-np.maximum(0, q - 0.03) / (lang * 0.55)) * np.minimum(1, (L - q) / 0.02)
        z = x[a:a + len(q)] * h[:, None]
        k = v / 127
        z = tief(z, hell[0] * (hell[1] / hell[0]) ** k, 1)
        b = band(rauschen(0.03, r.integers(1 << 30)), 1500, 6500, 1) * abfall(0.03, 0.007, 0.001)
        b *= biss * k * np.max(np.abs(z)) / (np.max(np.abs(b)) + 1e-9)
        z[:len(b)] += b[:, None]
        drauf(y, z, T.p(t) - 0.004, db((k - 0.75) * dyn))
    return y


# ---------- Eigene Instrumente ----------
def pfeife(T, noten, startwert, luft=0.10, vib=0.0075, gleit=0.035, ober=(0.08, 0.05), anblas=0.5, form='pfeife'):
    """Pfeife/Okarina: eine Stimme, Töne gleiten ineinander, Atemgeräusch und spätes Vibrato – klingt nach
    Mensch statt nach Tastatur. noten müssen einstimmig sein."""
    N = sorted(mensch(noten, startwert, 7, 4, 4, T.bpm))
    n, r = T.n, zufall((startwert, 'pf'))
    f, p = np.zeros(n), np.zeros(n)
    vibr, chiff = np.zeros(n), np.zeros(n)
    vorher = None
    for j, (t, d, m, v) in enumerate(N):
        a, e = n_von(T.p(t)), n_von(T.p(t + d))
        naechst = n_von(T.p(N[j + 1][0])) if j + 1 < len(N) else n
        gebunden = vorher is not None and a - vorher[1] < n_von(0.045)
        fz = np.log2(f_von(m)) + r.normal(0, 0.0012)
        if gebunden:
            g = n_von(gleit * r.uniform(0.7, 1.3))
            s0 = max(0, a - g // 2)
            q = 0.5 - 0.5 * np.cos(np.linspace(0, np.pi, g))
            f[s0:s0 + g] = vorher[0] + (fz - vorher[0]) * q[:len(f[s0:s0 + g])]
            f[s0 + g:naechst] = fz
        else:                                              # von knapp unten anblasen
            g = n_von(0.045)
            f[max(0, a - n_von(0.02)):naechst] = fz
            q = np.exp(-np.arange(g) / (g * 0.35)) * 0.045 * anblas
            f[a:a + g] -= q[:len(f[a:a + g])]
        k = (v / 127) ** 1.3
        x = np.arange(max(0, e - a)) / SR
        la = max(1e-3, (e - a) / SR)
        h = k * np.minimum(1, x / 0.028) * (0.86 + 0.14 * np.sin(np.pi * np.clip(x / la, 0, 1)))
        p[a:a + len(h)] = np.maximum(p[a:a + len(h)], h[:len(p[a:a + len(h)])])
        w = np.clip((x - 0.22) / 0.35, 0, 1)
        vibr[a:a + len(w)] = w[:len(vibr[a:a + len(w)])]
        c = np.exp(-x / 0.022) * k
        chiff[a:a + len(c)] = np.maximum(chiff[a:a + len(c)], c[:len(chiff[a:a + len(c)])])
        vorher = (fz, e)
    f[f == 0] = np.log2(440)
    p = signal.sosfiltfilt(signal.butter(2, 28 / (SR / 2), output='sos'), p)
    p = np.maximum(p, 0)
    rate = 5.3 + 0.35 * tief(r.standard_normal(n), 0.7, 1) * 90
    vv = np.sin(2 * np.pi * np.cumsum(rate) / SR)
    zit = tief(r.standard_normal(n), 9, 1) * 0.0045
    freq = 2 ** f * (1 + vib * vibr * vv + zit)
    ph = 2 * np.pi * np.cumsum(freq) / SR
    y = np.sin(ph) + ober[0] * np.sin(2 * ph + 0.4) + ober[1] * np.sin(3 * ph + 1.1)
    y *= p * (1 + 0.09 * vibr * np.sin(2 * np.pi * np.cumsum(rate) / SR + 0.8))
    # Atem: Rauschen, dessen Mitte der Tonhöhe folgt (Ringmodulation mit dem Ton) plus Anblasgeräusch
    ra = r.standard_normal(n)
    schmal = tief(ra, 420, 2) * np.sin(ph) * 6 + tief(r.standard_normal(n), 900, 2) * np.sin(2 * ph) * 2.2
    y += luft * schmal * p
    y += 0.12 * luft / 0.1 * band(r.standard_normal(n), 1800, 6500, 1) * chiff
    return y * 0.32


def klatscher(startwert, hand=5):
    """Mehrere Hände klatschen fast gleichzeitig."""
    r = zufall(startwert)
    y = np.zeros(n_von(0.32))
    for _ in range(hand):
        t = abs(r.normal(0, 0.007))
        f = r.uniform(900, 1700)
        k = band(rauschen(0.2, r.integers(1 << 30)), f * 0.6, f * 2.4, 1) * abfall(0.2, r.uniform(0.012, 0.024), 0.0006)
        drauf(y, k, t, r.uniform(0.6, 1.0))
    y += 0.12 * band(rauschen(0.32, (startwert, 'r')), 700, 3500, 1) * abfall(0.32, 0.07, 0.004)
    return y / np.max(np.abs(y))


def rassel(startwert, stark=1.0):
    """Shaker: weiche Körner, vorwärts und rückwärts leicht verschieden."""
    r = zufall(startwert)
    L = 0.10
    h = np.interp(zeit(L), [0, 0.018 * r.uniform(0.7, 1.4), 0.05, L], [0, 1, 0.28, 0])
    x = band(rauschen(L, r.integers(1 << 30)), 4200 * r.uniform(0.9, 1.1), 11500, 1) * h
    return x / np.max(np.abs(x)) * stark


def schellen(startwert, lang=False):
    """Tamburin: kleine Becken, die gegeneinander klirren."""
    r = zufall(startwert)
    L = 0.3 if lang else 0.17
    y = np.zeros(n_von(L))
    for _ in range(7):
        f = [(r.uniform(5200, 11800), r.uniform(0.4, 1), r.uniform(0.02, 0.07 if lang else 0.035)) for _ in range(6)]
        drauf(y, moden(L * 0.9, f, r.integers(1 << 30)), r.uniform(0, 0.016), 0.4)
    y += band(rauschen(L, r.integers(1 << 30)), 5000, 13000, 1) * abfall(L, 0.022, 0.002) * 1.4
    return y / np.max(np.abs(y))


# ---------- Schlagzeug ----------
_teile = {}
KIT = dict(bd=36, sd=38, rim=37, hh=42, hf=44, ho=46, cr=49, cr2=57, rd=51, rb=53, t1=48, t2=47, t3=45, t4=43, t5=41)


def teil(kit, note, vel, dauer=1.6):
    """Einzelner Trommelschlag aus dem SoundFont (mono), Spitze auf Anschlag bezogen."""
    key = (kit, note, vel, dauer)
    if key not in _teile:
        x = soundfont(((0.02, 0.5, note, vel),), 128, kit, dauer + 0.05, trommel=True)
        m = np.abs(x).max(axis=1)
        i = int(np.argmax(m > m.max() * 0.05))
        x = x[max(0, i - 40):]
        # am Ende ausblenden, wo der Klang unter -60 dB fällt
        h = np.nonzero(m > m.max() * 0.001)[0]
        x = aus(x[:max(n_von(0.08), min(len(x), int(h[-1]) - i + 2000))], 0.03)
        _teile[key] = x
    return _teile[key]


def wirbel(T, schlaege, kit, note, startwert, seite_=0.0, breite=0.5, dyn=24.0, zeit_ms=3.5, vel=6.0, dauer=1.6, tonhoehe=1.0, abschnitt=None):
    """Eine Trommel: Liste (Schlag, Anschlag). Vier Anschlagstufen aus dem SoundFont, dazwischen Lautstärke,
    jede Wiederholung minimal anders (Tonhöhe, Zeit)."""
    r, y = zufall(startwert), T.leer()
    for t, v in schlaege:
        v = float(np.clip(v + r.normal(0, vel), 8, 127))
        st = min((52, 80, 104, 124), key=lambda s: abs(s - v))
        stufe = int(r.integers(-2, 3))
        key = (kit, note, st, dauer, tonhoehe, stufe)
        if key not in _teile:
            x = teil(kit, note, st, dauer)
            q = tonhoehe * (1 + stufe * 0.005)
            _teile[key] = x if abs(q - 1) < 1e-4 else np.stack([tempo_fein(x[:, c], q) for c in (0, 1)], 1)
        x = _teile[key]
        if abschnitt:
            x = aus(x[:n_von(abschnitt)], min(0.04, abschnitt * 0.4))
        x = seite(breit(x, breite), seite_)
        drauf(y, x, T.p(t) + r.normal(0, zeit_ms) / 1000, db((v - st) / 127 * dyn) * (st / 124) ** 0.4)
    return y


def grosse_trommel(startwert, f0=150, f1=48, tau=0.13, sek=0.42, klick=0.5, drive=2.0):
    """Kick: kurzer Klick, fallender Ton, fester Körper."""
    x = fallton_kern(sek, f0, f1, tau, 0.028, drive)
    k = band(rauschen(0.03, startwert), 1800, 6500, 1) * abfall(0.03, 0.0035, 0.0003)
    y = x.copy()
    y[:len(k)] += k / np.max(np.abs(k)) * klick
    return y / np.max(np.abs(y))


def spiele_eins(T, schlaege, klaenge, startwert, seite_=0.0, dyn=26.0, zeit_ms=4.0, vel=5.0):
    """Eigene Einzelklänge (Kick, Klatschen, Shaker …): reihum aus einer Liste, damit sich nichts genau wiederholt."""
    r, y = zufall(startwert), T.leer()
    for i, (t, v) in enumerate(schlaege):
        v = float(np.clip(v + r.normal(0, vel), 5, 127))
        drauf(y, klaenge[i % len(klaenge)], T.p(t) + r.normal(0, zeit_ms) / 1000, db((v / 127 - 1) * dyn), seite_ + r.normal(0, 0.03))
    return y


# ---------- Mischpult ----------
def raum(x, ir, anteil, vor_hp=180.0, vor_tp=9000.0):
    """Hall-Weg: gefiltertes Signal durch die Raumantwort, nur der Hall kommt zurück."""
    z = tief(hoch(x, vor_hp, 1), vor_tp, 1)
    n = len(x)
    y = np.stack([signal.fftconvolve(z[:, c], ir[:, c])[:n] for c in (0, 1)], 1)
    return y * anteil


def ducken(T, zeiten, tiefe_db, los=0.11, an=0.004):
    """Absenkkurve unter den Kick-Schlägen (macht Platz im Bass)."""
    g = np.zeros(T.n)
    n = n_von(los * 4)
    h = np.exp(-np.arange(n) / (los * SR))
    a = n_von(an)
    h[:a] *= np.linspace(0, 1, a)
    for t in zeiten:
        i = n_von(max(0, T.p(t)))
        k = min(n, T.n - i)
        if k > 0:
            g[i:i + k] = np.maximum(g[i:i + k], h[:k])
    return 10 ** (-tiefe_db * g / 20)


def schwung(noten, anteil=0.56):
    """Leicht geschwungene Achtel: Nachschläge kommen etwas später (0.5 = gerade, 0.667 = Triolen)."""
    out = []
    for t, *rest in noten:
        q = t % 1
        q = q * anteil * 2 if q <= 0.5 else anteil + (q - 0.5) * (1 - anteil) * 2
        out.append((np.floor(t) + q, *rest))
    return out


def rms_auf(x, ziel):
    """Spur auf eine mittlere Lautheit bringen (nur dort gemessen, wo sie spielt)."""
    from ton import k_bewertet
    k = k_bewertet(x)
    e = np.sum(k ** 2, axis=1) if k.ndim == 2 else k ** 2 * 2
    w = n_von(0.4)
    b = np.add.reduceat(e, np.arange(0, len(e), w)) / w
    b = b[b > b.max() * 1e-3]
    return x * db(ziel - (-0.691 + 10 * np.log10(b.mean() + 1e-14)))
