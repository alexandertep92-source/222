"""Erzeugt "luzides-traeumen.mp3": der Klang ist komplett berechnet, die Stimme ist die eigene.

Aufruf:  python3 erzeugen.py [ausgabe.mp3|.wav] [von_minute bis_minute]
Braucht: numpy, scipy, ffmpeg. Die Sätze liegen als stimme/NN_x.wav im selben Ordner
         (NN = Nummer in ALLE_SAETZE, nicht im Repository). Ohne sie entsteht reiner Klang.

Ablauf
  Einüben     wach: Wellen im Atemtempo, 6-Hz-Beat, Dreiklang. Nach jedem Dreiklang zieht
              sich das Meer zurück und ein Chor öffnet sich: Platz für "Träume ich gerade?"
  Loslassen   eine Klangschale beendet das Üben, die Umgebung beginnt sanft zu kreisen,
              alles wird leiser und dunkler
  Traumphase  Stille, denn Dauerrauschen kostet REM-Schlaf. Darin liegen Klanginseln: erst
              eine Minute lang ein Ort (Meer, Bach, Wind, Regen, Sterne), dann das Signal
  Stimme      zieht nach den Signalen leise von einem Ohr zum anderen vorbei und verklingt

Alles hängt nur von der absoluten Zeit ab. Deshalb lassen sich die Blöcke parallel
rechnen und passen trotzdem nahtlos aneinander.
"""
import os
import subprocess
import sys
from multiprocessing import get_context

import numpy as np
from scipy.io import wavfile
from scipy.signal import lfilter, oaconvolve

SR = 44100
MINUTEN = 120
BLOCK = 20                      # Sekunden pro Rechenblock
SEED = 20261228
TAU = 2 * np.pi

# --- Frequenzen, auf die es ankommt ------------------------------------------------
BEAT = 6.0                              # Hz (Theta)
TRAEGER = ((250.0, 1.0), (375.0, .4))   # Hz, Anteil; links 3 Hz tiefer, rechts 3 Hz höher
SIGNAL = (500.0, 625.0, 750.0)          # Dur-Dreiklang 4:5:6, eine Oktave über dem Trägerton

# --- Zeitplan ------------------------------------------------------------------------
UEBEN = (60, 100, 144, 193, 247, 306, 371, 442, 519, 602, 690)   # s, Abstände wachsen
SCHALE = 750                                                     # s, Ende des Übens
KREISEN = (795, 1020)                                            # s, je 150 s
INSELN = tuple((60 * m, w) for m, w in zip(
    range(30, 115, 7), ("meer", "bach", "wind", "regen", "sterne") * 3))
INSELSIGNALE = (72, 97, 123, 148, 174, 199)                      # s nach Beginn der Insel
INSELENDE = (212, 255)

PEGEL_UEBEN = .125
PEGEL_SCHLAF = -10.5            # dB, lautestes Schlafsignal gegenüber dem Üben
ANSTIEG = .8                    # dB von Signal zu Signal innerhalb einer Insel
INSEL_DB = -11.0                # Klangbett der Inseln gegenüber dem Üben
STIMME = 3.0                    # dB, Stimme beim Üben gegenüber dem Signal
STIMME_SCHLAF = 6.0             # dB, Stimme im Schlaf gegenüber dem Signal der Insel
HAUPTPEGEL = 1.5


# --- Die Sätze ---------------------------------------------------------------------------
SAETZE = dict(
    erkennen=("Guck dich um", "Sieh dich um", "Deine Hände", "Das ist nicht echt", "Es ist ein Traum",
              "Ich träume", "Du bist hier"),
    ruhe=("Bleib ruhig", "Habe keine Angst", "Nur du bist hier", "Finde dich", "Sprich zu dir",
          "Hier kannst du du sein"),
    mein=("Das ist mein Traum", "Das ist deine Welt", "Hier ist dein Reich", "Ich kontrolliere meinen Traum",
          "Du entscheidest", "Du hast die Macht", "Ich erschaffe und entscheide hier"),
    frei=("Du bist frei", "Hier gibt es keine Grenzen", "Alles ist grenzenlos", "Alles ist hier möglich",
          "Mache, was du willst", "Du machst, was du willst", "Mache, was du machen willst", "Sieh, was du willst",
          "Sei, was du willst", "Sei, was du sein willst", "Erschaffe, was du willst"))
ALLE_SAETZE = [s for g in SAETZE.values() for s in g]
UEBUNGSSAETZE = (                       # je Übungssignal zwei: erst prüfen, dann erkennen, dann frei werden
    ("Guck dich um", "Deine Hände"), ("Das ist nicht echt", "Es ist ein Traum"), ("Sieh dich um", "Ich träume"),
    ("Bleib ruhig", "Das ist mein Traum"), ("Guck dich um", "Das ist deine Welt"), ("Deine Hände", "Du bist frei"),
    ("Es ist ein Traum", "Ich kontrolliere meinen Traum"), ("Habe keine Angst", "Hier gibt es keine Grenzen"),
    ("Sieh dich um", "Du entscheidest"), ("Das ist nicht echt", "Alles ist hier möglich"),
    ("Ich träume", "Mache, was du willst"))
LOSLASSEN = ("Bleib ruhig", "Du bist hier", "Nur du bist hier", "Das ist deine Welt", "Alles ist grenzenlos",
             "Finde dich", "Du bist frei", "Hier kannst du du sein", "Habe keine Angst", "Sprich zu dir",
             "Hier ist dein Reich", "Sei, was du sein willst", "Alles ist hier möglich", "Es ist ein Traum")
INSELSAETZE = ("erkennen erkennen", "erkennen ruhe", "mein ruhe", "mein frei", "frei mein", "frei frei")


def db(x):
    return 10 ** (np.asarray(x, dtype=float) / 20)


def stufe(x, a, b):
    """Weicher Übergang von 0 nach 1 zwischen a und b."""
    u = np.clip((np.asarray(x, dtype=float) - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def kurve(minute, punkte):
    """Weiche Kurve durch (Minute, Wert)-Punkte."""
    x, y = np.array(punkte, dtype=float).T
    i = np.clip(np.searchsorted(x, minute, side="right") - 1, 0, len(x) - 2)
    return y[i] + (y[i + 1] - y[i]) * stufe((minute - x[i]) / (x[i + 1] - x[i]), 0, 1)


# Grundverläufe bis zur Stille, in dB (-90 = aus)
MEER = [(0, -90), (.6, 0), (12, 0), (20, -6), (25, -16), (28, -90)]
BINAURAL = [(0, -90), (.8, -25), (2.5, 0), (20, -1), (25, -10), (28.5, -90)]
FLAECHE = [(0, -90), (1, -8), (3, 0), (14, 0), (22, -5), (28, -90)]
HELLIGKEIT = [(0, 3200), (12, 2800), (22, 1300), (90, 1300)]     # Hz, Obergrenze der Wellenkämme


def signalplan():
    r = np.random.default_rng([SEED, 4])                         # kleine Unregelmäßigkeiten
    plan = [(float(t), PEGEL_UEBEN) for t in UEBEN]
    for start, _ in INSELN:
        n = len(INSELSIGNALE)
        plan += [(start + s + r.uniform(-1, 1), PEGEL_UEBEN * float(db(PEGEL_SCHLAF - ANSTIEG * (n - 1 - i))))
                 for i, s in enumerate(INSELSIGNALE)]
    return plan


SIGNALE = signalplan()


def insel(t, welt=None):
    """0..1: Klanginseln, alle oder nur die einer bestimmten Welt."""
    e = np.zeros_like(t)
    for start, w in INSELN:
        if welt in (None, w):
            e = np.maximum(e, stufe(t - start, 0, 45) * (1 - stufe(t - start, *INSELENDE)))
    return e


def ort(t, welt):
    """Wie insel(), aber der Ort tritt zurück, sobald das Signal kommt."""
    e = np.zeros_like(t)
    for start, w in INSELN:
        if w == welt:
            u = t - start
            e = np.maximum(e, stufe(u, 0, 45) * (1 - .5 * stufe(u, 58, 76)) * (1 - stufe(u, 200, 245)))
    return e


def weite(t):
    """0..1: Raum nach jedem Signal."""
    e = np.zeros_like(t)
    for s, _ in SIGNALE:
        e = np.maximum(e, stufe(t - s, .3, 4) * (1 - stufe(t - s, 15, 26)))
    return e


def platz(t):
    """1..0.5: Klang und Umgebung treten zurück, solange die Stimme da ist."""
    e = np.ones_like(t)
    for s, satz, *_ in STIMMPLAN if STIMMEN else []:
        if t[0] - 6 < s < t[-1] + 2:
            d = len(STIMMEN[satz][0]) / SR
            e = np.minimum(e, 1 - .5 * stufe(t - s, -1.2, 0) * (1 - stufe(t - s, d + .3, d + 3)))
    return e


def kreis(t):
    """Hüllkurve und Winkel der kreisenden Umgebung. Bis 45 Grad pro Sekunde, sanft an und aus."""
    e, w = np.zeros_like(t), np.zeros_like(t)
    for start in KREISEN:
        u = np.clip(t - start, 0, 150)
        e = np.maximum(e, stufe(u, 0, 25) * (1 - stufe(u, 125, 150)))
        # Integral einer trapezförmigen Drehgeschwindigkeit: 15-55 s schneller, ab 95-135 s langsamer
        an, ab = np.clip(u - 15, 0, 40), np.clip(u - 95, 0, 40)
        weg = an ** 2 / 80 + np.clip(u - 55, 0, None) - (ab ** 2 / 80 + np.clip(u - 135, 0, None))
        w = np.where(t >= start, weg * np.pi / 4, w)
    return e, w


# --- Einzelklänge ----------------------------------------------------------------------
def huelle(t, an, ab, dauer, aus=.05):
    """Weicher Einsatz, exponentielles Ausklingen, sicheres Ende."""
    e = np.sin(np.clip(t / an, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.maximum(t, 0) / ab)
    return e * np.clip((dauer - t) / aus, 0, 1)


TONABSTAND = .3                 # s zwischen den drei Tönen
SIGNALDAUER = 3.4


def dreiklang(t):
    s = np.zeros_like(t)
    for i, f in enumerate(SIGNAL):
        u = t - TONABSTAND * i
        s += huelle(u, .07, .72, SIGNALDAUER - TONABSTAND * i, .6) * (
            np.sin(TAU * f * u) + .2 * np.sin(TAU * 2 * f * u) + .05 * np.sin(TAU * 3 * f * u))
    return s / 1.75


def glocke(f, ab):
    return lambda t: huelle(t, .025, ab, 5 * ab) * (
        np.sin(TAU * f * t) + .12 * np.exp(-t * 3 / ab) * np.sin(TAU * 2.756 * f * t))


def schale(f, ab):
    return lambda t: huelle(t, .35, 1e9, 4 * ab, 3) * sum(
        a * np.exp(-t * k / ab) * (np.sin(TAU * (f * r - .16) * t) + np.sin(TAU * (f * r + .16) * t)) / 2
        for r, a, k in ((1, 1, 1), (2.71, .28, 1.6), (5.15, .05, 3)))


HOCH = 250 * np.array([4, 4.5, 20 / 3, 7.5, 9, 10])      # Töne für Funken und Glocken


def ereignisse():
    """Liste aus (Start in s, Dauer, Klangfunktion, Pegel, Richtung -1..1, Hallanteil)."""
    r = np.random.default_rng(SEED)
    liste = [(t, SIGNALDAUER, dreiklang, a, 0.0, .35) for t, a in SIGNALE]
    liste.append((SCHALE, 40.0, schale(125 * 5 / 3, 10), .075, 0.0, .6))

    def streuen(von, bis, pause, pegel, ab=(1.4, 2.4)):
        t = von + pause * r.uniform(.3, 1)
        while t < bis:
            # nie im Umfeld eines Übungssignals, und immer einzeln: der Dreiklang bleibt unverwechselbar
            if all(not -4 < t - s < 16 for s in UEBEN):
                a = r.uniform(*ab)
                liste.append((t, 5 * a, glocke(HOCH[int(r.integers(len(HOCH)))], a), pegel * r.uniform(.5, 1),
                              r.uniform(-.9, .9), 1.0))
            t += pause * r.uniform(.4, 1.7)

    streuen(300, 1380, 17, .012)                          # Lichtfunken in der Dunkelheit
    for start, w in INSELN:
        if w == "sterne":
            streuen(start + 12, start + 66, 6, .013, (2, 3))
        if w == "wind":
            streuen(start + 12, start + 66, 4, .010, (.8, 1.5))
    return liste


# --- Klangfläche und Chor (PADsynth-Verfahren: Obertöne als schmale Rauschbänder) ----------
TAB = 2 ** 20


def tabelle(f0, obertoene, cent, seed):
    f = np.fft.rfftfreq(TAB, 1 / SR)
    amp = np.zeros_like(f)
    for n, a in enumerate(obertoene, 1):
        breite = f0 * n * (2 ** (cent / 1200) - 1) / 2
        amp += a / np.sqrt(breite) * np.exp(-.5 * ((f - f0 * n) / breite) ** 2)
    for f1, b, tief in ((250, 16, 1), (375, 16, 1), (500, 22, .75), (625, 22, .75), (750, 22, .75)):
        amp *= 1 - tief * np.exp(-((f - f1) / b) ** 2)      # Platz für Trägerton und Signal
    s = np.fft.irfft(amp * np.exp(1j * TAU * np.random.default_rng(seed).random(len(f))))
    return (s / s.std()).astype(np.float32)


AKKORDE = (                                                 # H-Dur/lydisch, rein auf 250 Hz gestimmt
    (125, 187.5, 312.5, 562.5, 937.5),                      # Heimatakkord, liegt auch unter den Inseln
    (125, 625 / 3, 312.5, 1250 / 3, 562.5, 2500 / 3),
    (500 / 3, 625 / 3, 312.5, 1250 / 3, 2500 / 3),
    (125, 625 / 3, 1250 / 3, 562.5, 703.125, 1125),
)
AKKORDDAUER = 80.0
NOTEN = sorted({f for a in AKKORDE for f in a})
CHORNOTEN = (187.5, 312.5, 1250 / 3, 562.5)
SCHIMMERNOTEN = (1500, 1875, 2250, 2500, 3000)


def tabellen_bauen():
    warm = [1 / n ** 1.7 * np.exp(-n / 9) for n in range(1, 13)]
    tab = {("f", f): tabelle(f, warm, 13, [SEED, 1, i]) for i, f in enumerate(NOTEN)}
    for i, f in enumerate(CHORNOTEN):                       # Formanten zwischen "u" und "a"
        n = f * np.arange(1, 13)
        vokal = sum(a * np.exp(-.5 * ((n - m) / b) ** 2) for m, b, a in ((430, 130, 1), (900, 170, .5), (2600, 300, .07)))
        tab["c", f] = tabelle(f, vokal + .02, 26, [SEED, 2, i])
    for i, f in enumerate(SCHIMMERNOTEN):
        tab["s", f] = tabelle(f, [1], 9, [SEED, 3, i])
    return tab


def lesen(tab, n0, n, versatz, breit):
    """Stereo aus zwei unabhängigen Stellen derselben Endlostabelle."""
    i = np.arange(n0 + versatz, n0 + versatz + n)
    a, b = np.take(tab, i, mode="wrap"), np.take(tab, i + TAB // 2, mode="wrap")
    k = 1 / np.sqrt(1 + breit ** 2)
    return np.stack([k * (a + breit * b), k * (a - breit * b)], 1)


# --- Rauschen, frei "gemalt": Pegel für jede Zeit und Frequenz -----------------------------
NF, HOP = 4096, 1024
F = np.fft.rfftfreq(NF, 1 / SR)
FL = np.maximum(F, 1)
FENSTER = .5 - .5 * np.cos(TAU * np.arange(NF) / NF)
GRUPPE = 64


def malen(schicht, n0, n, spektrum):
    """spektrum(t, z) macht aus komplexem Rauschen z (Rahmen, 3, Frequenzen) zwei Ohrspektren."""
    k0, k1 = n0 // HOP - 3, (n0 + n - 1) // HOP + 1
    g0, g1 = k0 // GRUPPE, (k1 - 1) // GRUPPE + 1
    z = np.concatenate([np.random.default_rng([SEED, 9, schicht, g + 1]).standard_normal(
        (GRUPPE, 3, len(F), 2), dtype=np.float32) for g in range(g0, g1)])[k0 - g0 * GRUPPE:k1 - g0 * GRUPPE]
    t = (np.arange(k0, k1) * HOP + NF / 2) / SR
    x = np.fft.irfft(spektrum(t, z[..., 0] + 1j * z[..., 1]), NF, axis=2) * FENSTER * np.sqrt(SR * NF / 6)
    aus = np.zeros((k1 - k0 + 3, 2, HOP))
    for v in range(4):
        aus[v:v + k1 - k0] += x[:, :, v * HOP:(v + 1) * HOP]
    a = n0 - k0 * HOP
    return aus.transpose(0, 2, 1).reshape(-1, 2)[a:a + n]


GLEICH = np.clip(1.15 - F / 700, .35, 1)                    # tiefe Töne mittig, hohe breit


def breit(s, z):
    """Weiträumiges Rauschen; s = Amplitude je Ohr."""
    return np.stack([s[o] * (GLEICH * z[:, 0] + np.sqrt(1 - GLEICH ** 2) * z[:, 1 + o]) for o in (0, 1)], 1)


def wellenplan():
    r = np.random.default_rng([SEED, 5])
    t, plan = 0.0, []
    while t < MINUTEN * 60 + 30:
        wach = t < SCHALE
        d = 10 * r.uniform(.97, 1.03) if wach else 12 * r.uniform(.9, 1.15)     # 10 s = 6 Atemzüge pro Minute
        plan.append((t, d, r.uniform(.85, 1) if wach else r.uniform(.65, 1)))
        t += d
    return np.array(plan)


WELLEN = wellenplan()


def welle(t):
    """0..1: vier Zehntel anschwellen (einatmen), sechs Zehntel zurückziehen (ausatmen)."""
    t = np.maximum(t, 0)
    i = np.searchsorted(WELLEN[:, 0], t, side="right") - 1
    u = (t - WELLEN[i, 0]) / WELLEN[i, 1]
    return WELLEN[i, 2] * np.where(u < .4, np.sin(u / .4 * np.pi / 2) ** 2, np.cos((u - .4) / .6 * np.pi / 2) ** 2)


def m_meer(t, z):
    seite = .5 * np.sin(TAU * t / 97)                       # Wellen rollen mal von links, mal von rechts
    hell = kurve(t / 60, HELLIGKEIT)[:, None]
    ohren = []
    for vz in (1, -1):
        h = welle(t + vz * seite)[:, None]
        s = FL ** -1.15 / (1 + (55 / FL) ** 4) / (1 + (F / (hell * (.3 + .7 * h))) ** 4)
        s = s * (1 - .7 * np.exp(-((F - 250) / 30) ** 2))   # Lücke am Trägerton
        ohren.append(np.sqrt(s) * db(7 * h + 3 * h * np.clip(np.log2(FL / 300), 0, 3)) * .0062)
    return breit(ohren, z)


def m_wind(t, z):
    boe = (.5 + .5 * np.sin(TAU * t / 17 + 1.5 * np.sin(TAU * t / 41))) * (.65 + .35 * np.sin(TAU * t / 29))
    mitte = 330 * 2 ** (1.1 * boe + .25 * np.sin(TAU * t / 7.3))
    band = np.exp(-.5 * (np.log2(FL[None] / mitte[:, None]) / .65) ** 2)
    blaetter = .16 * boe[:, None] ** 2 * np.exp(-.5 * (np.log2(FL[None] / 2600) / .7) ** 2)
    a = (band + blaetter) / np.sqrt(FL[None] / 300) * (.35 + .65 * boe[:, None]) * .00052
    seite = .75 * np.sin(TAU * t / 38)[:, None]             # zieht langsam vor dem Kopf hin und her
    schatten, zeit = 12 * (F / (F + 1800))[None] * seite, .00033 * seite
    return np.stack([a * db(-vz * schatten / 2) * np.exp(-vz * 1j * TAU * F * zeit) * (.9 * z[:, 0] + .43 * z[:, o])
                     for o, vz in ((1, 1), (2, -1))], 1)


def m_regen(t, z):
    s = np.exp(-.5 * (np.log2(FL / 2300) / 1.1) ** 2) / np.sqrt(FL / 1000)
    a = np.sqrt(s) * .00021 * db(2 * np.sin(TAU * t / 23))[:, None]
    return breit([a, a], z)


# --- Wasser aus Luftblasen: jede Blase ist ein kurzer, leicht steigender Ton -----------------
def blasen(schicht, n0, n, rate, tief, hoch, klang, stereo=True):
    aus = np.zeros((n, 2))
    for s in range(max(n0 // SR - 1, 0), (n0 + n) // SR + 1):
        r = np.random.default_rng([SEED, 20, schicht, s])
        k = r.poisson(rate)
        start = ((s + r.random(k)) * SR).astype(int) - n0
        f = tief * (hoch / tief) ** r.beta(1.6, 2.2, k)
        a = r.random(k) ** 2.2 * (tief / f) ** .6
        ri = r.uniform(-1, 1, k) if stereo else np.zeros(k)
        for i in range(k):
            d = klang * (.13 * f[i] + .0072 * f[i] ** 1.5)  # Dämpfung nach Größe der Blase
            m = int(6 / d * SR)
            if start[i] + m + 30 < 0 or start[i] >= n:
                continue
            t = np.arange(m) / SR
            b = a[i] * np.exp(-d * t) * np.sin(TAU * f[i] * t * (1 + .04 * d * t)) * np.minimum(t * 1500, 1)
            for o, vz in ((0, 1), (1, -1)):
                j = start[i] + int(13 * (1 + vz * ri[i]))
                p, q = max(j, 0), min(j + m, n)
                if p < q:
                    aus[p:q, o] += b[p - j:q - j] * (1 - .3 * vz * ri[i])
    return aus


def tiefpass(x, f):
    a = np.exp(-TAU * f / SR)
    return lfilter([1 - a], [1, -a], x, axis=0)


# --- Schichten: jede liefert (trocken, zum Hall) oder None ---------------------------------
class Zeit:
    def __init__(self, n0, n):
        self.n0, self.n = n0, n
        self.t = (n0 + np.arange(n)) / SR
        self.tk = np.arange(n0, n0 + n + HOP, HOP) / SR     # grobes Raster für langsame Verläufe

    def fein(self, werte):
        return np.interp(self.t, self.tk, werte)[:, None]


def an(e):
    return e.max() > 1e-3


def s_beat(z):
    """Jedes Ohr bekommt reine Töne, der Unterschied ist immer genau 6 Hz."""
    e = db(kurve(z.tk / 60, BINAURAL)) + insel(z.tk) * db(INSEL_DB - 6)
    if not an(e):
        return None
    e = z.fein(e * db(1.5 * np.sin(TAU * z.tk / 47)))[:, 0] * .032
    x = np.zeros((z.n, 2))
    for f, a in TRAEGER:
        x[:, 0] += e * a * np.sin(TAU * (f - BEAT / 2) * z.t)
        x[:, 1] += e * a * np.sin(TAU * (f + BEAT / 2) * z.t)
    return x, 0


def s_meer(z):
    """Die Wellenkämme flattern im Takt des Beats; nach jedem Signal zieht sich das Meer zurück."""
    e = db(kurve(z.tk / 60, MEER)) * (1 - .62 * weite(z.tk)) * (1 - .6 * kreis(z.tk)[0]) \
        + ort(z.tk, "meer") * db(INSEL_DB + 1)
    if not an(e):
        return None
    x = malen(0, z.n0, z.n, m_meer) * z.fein(e)
    x *= 1 + .32 * z.fein(welle(z.tk)) ** 2 * np.cos(TAU * BEAT * z.t)[:, None]
    return x, .12 * x


def s_wind(z):
    e = ort(z.tk, "wind") * db(INSEL_DB + 10)
    if not an(e):
        return None
    x = malen(1, z.n0, z.n, m_wind) * z.fein(e)
    return x, .2 * x


def s_regen(z):
    e = ort(z.tk, "regen") * db(INSEL_DB + 1)
    if not an(e):
        return None
    x = malen(2, z.n0, z.n, m_regen) + .012 * blasen(3, z.n0, z.n, 90, 1200, 4500, 1.0) \
        + .035 * blasen(4, z.n0, z.n, 5, 330, 900, .6)
    x *= z.fein(e)
    return x, .25 * x


def s_bach(z):
    e = ort(z.tk, "bach") * db(INSEL_DB + 7)
    if not an(e):
        return None
    x = tiefpass(.05 * blasen(5, z.n0, z.n, 75, 380, 2600, .55), 5000) * z.fein(e)
    return x, .22 * x


def s_kreis(z):
    """Brunnen, Bach und Glockenspiel stehen im Dreieck um den Kopf und drehen sich gemeinsam."""
    e, w = kreis(z.tk)
    if not an(e):
        return None
    v = 4096                                                # Vorlauf für Filter und Laufzeiten
    n0, n = z.n0 - v, z.n + 2 * v
    t = (n0 + np.arange(n)) / SR
    glocken = np.zeros(n)
    r = np.random.default_rng([SEED, 6])
    for start in KREISEN:
        s = start + 6
        while s < start + 140:
            i0, i1 = max(int(s * SR) - n0, 0), min(int((s + 6) * SR) - n0, n)
            f = 250 * (4.5, 5 * 1.5, 6 * 1.25)[int(r.integers(3))]
            a = r.uniform(.5, 1)
            if i0 < i1:
                glocken[i0:i1] += a * glocke(f, 1.2)(np.maximum(t[i0:i1] - s, 0))
            s += r.uniform(1.8, 4.2)
    quellen = (.045 * blasen(6, n0, n, 110, 700, 3200, .8, False)[:, 0],
               .060 * blasen(7, n0, n, 45, 330, 1300, .5, False)[:, 0], .020 * glocken)
    x = np.zeros((z.n, 2))
    pos = np.arange(z.n) + float(v)
    for i, q in enumerate(quellen):
        dumpf = tiefpass(tiefpass(q, 1500), 2500)
        winkel = np.interp(z.t, z.tk, w) + TAU * i / 3
        s = np.sin(winkel)
        lauf = .0875 / 343 * (np.arcsin(np.clip(s, -1, 1)) + s) * SR / 2    # Laufzeitunterschied der Ohren
        hinten = .25 * (1 - np.cos(winkel)) / 2
        for o, vz in ((0, 1), (1, -1)):
            ort_ = pos - vz * lauf
            anteil = np.clip(.5 + .5 * vz * s, 0, 1) * .75 + hinten         # Kopfschatten macht dumpfer
            x[:, o] += (1 - anteil) * np.interp(ort_, np.arange(n), q) + anteil * np.interp(ort_, np.arange(n), dumpf)
    leiser = db(kurve(z.tk / 60, [(12, 0), (20, -5), (25, -10)]))
    x *= z.fein(e * leiser)
    return x, .15 * x


def s_flaeche(z):
    """Akkorde gehen langsam ineinander über, jede Note atmet für sich."""
    e0 = db(kurve(z.tk / 60, FLAECHE))
    ei = insel(z.tk) * db(INSEL_DB - 1)
    if not an(e0 + ei):
        return None
    pos = z.tk / AKKORDDAUER
    x = np.zeros((z.n, 2))
    for i, f in enumerate(NOTEN):
        e = ei * (f in AKKORDE[0])
        for j, a in enumerate(AKKORDE):
            if f in a:
                d = np.abs((pos - j + 2) % 4 - 2)
                e = np.maximum(e, e0 * np.cos(np.clip((d - .32) / .36, 0, 1) * np.pi / 2) ** 2)
        if an(e):
            e = e * db(3 * np.sin(TAU * z.tk / (19 + 3.7 * i) + i)) * (180 / max(f, 180)) ** .8 * .0085
            x += lesen(TABS["f", f], z.n0, z.n, 7919 * i, .3 if f < 200 else .9) * z.fein(e)
    return .7 * x, .8 * x


def s_chor(z):
    """Öffnet sich nach jedem Signal, beim Üben wie im Schlaf: derselbe Zusammenhang."""
    e = weite(z.tk) * np.where(z.tk < SCHALE, 1, db(INSEL_DB)) + ort(z.tk, "sterne") * db(INSEL_DB + 3)
    schimmer = .5 * weite(z.tk) * (z.tk < SCHALE) + ort(z.tk, "sterne") * db(INSEL_DB + 3)
    if not an(e + schimmer):
        return None
    x = np.zeros((z.n, 2))
    for i, f in enumerate(CHORNOTEN):
        a = e * (.7 + .3 * np.sin(TAU * z.tk / (23 + 7 * i) + 2.1 * i)) * .0085
        x += lesen(TABS["c", f], z.n0, z.n, 104729 * i, .9) * z.fein(a)
    for i, f in enumerate(SCHIMMERNOTEN):
        a = schimmer * (.5 + .5 * np.sin(TAU * z.tk / (13 + 4.3 * i) + 1.3 * i)) ** 2 * .0036 * (1500 / f)
        x += lesen(TABS["s", f], z.n0, z.n, 15485863 * i, 1.0) * z.fein(a)
    return .6 * x, .9 * x


def s_klaenge(z):
    """Signale, Schale, Funken und Glocken, mit Laufzeit- und Pegelunterschied im Raum verteilt."""
    x, h, da = np.zeros((z.n, 2)), np.zeros((z.n, 2)), False
    for start, dauer, klang, a, richtung, hall in EREIGNISSE:
        i0, i1 = max(int(start * SR) - z.n0, 0), min(int((start + dauer) * SR) + 64 - z.n0, z.n)
        if i0 < i1:
            da = True
            for o, vz in ((0, 1), (1, -1)):
                u = z.t[i0:i1] - start - .0003 * (1 + vz * richtung)
                s = np.where((u > 0) & (u < dauer), klang(np.clip(u, 0, dauer)), 0) * a * db(-3 * vz * richtung)
                x[i0:i1, o] += s * (1 if hall < .5 else .55)
                h[i0:i1, o] += s * hall
    return (x, h) if da else None


# --- Stimme --------------------------------------------------------------------------------
ORDNER = os.path.join(os.path.dirname(os.path.abspath(__file__)), "stimme")
ECHO, ECHOS = .85, 4                                        # s Abstand, Anzahl


def stimmplan():
    """Liste aus (Start in s, Satznummer, Pegel, Richtung am Anfang, am Ende)."""
    r = np.random.default_rng([SEED, 8])
    plan, seite = [], 1
    stapel = {g: [] for g in SAETZE}

    def dazu(t, satz, a):
        nonlocal seite
        seite = -seite                                      # mal von links nach rechts, mal zurück
        plan.append((float(t), ALLE_SAETZE.index(satz), float(a), seite * r.uniform(.75, .95), -seite * r.uniform(.75, .95)))

    def ziehen(gruppe):                                     # erst wenn alle dran waren, beginnt es von vorn
        if not stapel[gruppe]:
            stapel[gruppe] = [SAETZE[gruppe][i] for i in r.permutation(len(SAETZE[gruppe]))]
        return stapel[gruppe].pop()

    for t, paar in zip(UEBEN, UEBUNGSSAETZE):
        for k, satz in enumerate(paar):
            dazu(t + 6 + 8.5 * k + r.uniform(-.4, .4), satz, PEGEL_UEBEN * db(STIMME))
    t = SCHALE + 45
    for i, satz in enumerate(LOSLASSEN):                    # immer seltener und leiser
        dazu(t, satz, PEGEL_UEBEN * db(STIMME - 1 - .5 * i))
        t += 32 + 2.6 * i + r.uniform(-4, 4)
    signale = [q for q in SIGNALE if q[0] > INSELN[0][0]]
    for k, (t, a) in enumerate(signale):
        for j, gruppe in enumerate(INSELSAETZE[k % len(INSELSIGNALE)].split()):
            dazu(t + 6 + 8.5 * j + r.uniform(-.5, .5), ziehen(gruppe), a * db(STIMME_SCHLAF))
    return plan


def stimmen_laden():
    """Je Satz mehrere Fassungen, damit keine Wiederholung ganz gleich klingt."""
    aus = {}
    for name in sorted(os.listdir(ORDNER)) if os.path.isdir(ORDNER) else []:
        if name.endswith(".wav"):
            sr, x = wavfile.read(os.path.join(ORDNER, name))
            assert sr == SR and x.ndim == 1, name
            aus.setdefault(int(name[:2]), []).append(x.astype(np.float32) / 32768 * 3)  # so laut wie das Signal
    return aus


def vorbeiziehen(x, a, von, bis):
    """Der Satz wandert durch den Raum, entfernt sich und verklingt in immer dunkleren Echos."""
    n = len(x) + int((ECHO * ECHOS + .2) * SR)
    t = np.arange(n) / SR
    mono = np.zeros(n)
    mono[:len(x)] = x
    ende = min(int(.8 * SR), len(x))                        # nur das Satzende hallt nach: "... Traum ... Traum"
    y = x[-ende:] * stufe(np.arange(ende) / SR, 0, .2)
    for k in range(1, ECHOS + 1):
        y = tiefpass(y, 2600)
        i = len(x) - ende + int(k * ECHO * SR)
        mono[i:i + ende] += y * .6 * .6 ** k
    weg = t / t[-1]
    ri = von + (bis - von) * stufe(weg, -.15, 1.05)
    fern = stufe(t, .75 * len(x) / SR, len(x) / SR + 2)     # 0 nah (der Satz selbst), 1 fern (die Echos)
    trocken, senden = np.zeros((n, 2)), np.zeros((n, 2))
    pos = np.arange(n)
    for o, vz in ((0, 1), (1, -1)):
        s = np.interp(pos - 13 * (1 + vz * ri), pos, mono, left=0) * a * db(-3.5 * (1 + vz * ri) + 1)
        trocken[:, o] = s * (1 - .7 * fern) * .8
        senden[:, o] = s * (.1 + .9 * fern)
    return trocken, senden


def s_stimme(z):
    x, h, da = np.zeros((z.n, 2)), np.zeros((z.n, 2)), False
    for nr, (start, satz, a, von, bis) in enumerate(STIMMPLAN if STIMMEN else []):
        i0 = int(start * SR) - z.n0
        if i0 >= z.n or i0 < -12 * SR:
            continue
        fassungen = STIMMEN[satz]
        wie_oft = sum(q[1] == satz for q in STIMMPLAN[:nr])
        teil = vorbeiziehen(fassungen[wie_oft % len(fassungen)], a, von, bis)
        p, q = max(i0, 0), min(i0 + len(teil[0]), z.n)
        if p < q:
            da = True
            x[p:q] += teil[0][p - i0:q - i0]
            h[p:q] += teil[1][p - i0:q - i0]
    return (x, h) if da else None


SCHICHTEN = (s_beat, s_meer, s_wind, s_regen, s_bach, s_kreis, s_flaeche, s_chor, s_klaenge, s_stimme)


# --- Hall ------------------------------------------------------------------------------------
def hall_bauen():
    n = 6 * SR
    t = np.arange(n) / SR
    f = np.fft.rfftfreq(n, 1 / SR)
    r = np.random.default_rng([SEED, 7])
    aus = np.zeros((n, 2))
    ecken = (60, 200, 500, 1000, 2000, 4000, 9000)
    for (a, b), rt in zip(zip(ecken, ecken[1:]), (3, 4.5, 4.5, 4, 2.8, 1.7)):
        band = 1 / (1 + (a / np.maximum(f, 1)) ** 6) / (1 + (f / b) ** 6)
        for o in (0, 1):
            aus[:, o] += np.fft.irfft(np.fft.rfft(r.standard_normal(n)) * band, n) * 10 ** (-3 * t / rt)
    aus *= ((1 - np.exp(-t / .06)) * np.clip((6 - t) / .5, 0, 1))[:, None]
    return (aus / np.sqrt((aus ** 2).sum(0).mean())).astype(np.float32)


TABS = HALL = EREIGNISSE = STIMMEN = STIMMPLAN = None


def vorbereiten():
    global TABS, HALL, EREIGNISSE, STIMMEN, STIMMPLAN
    TABS, HALL, EREIGNISSE = tabellen_bauen(), hall_bauen(), ereignisse()
    STIMMEN, STIMMPLAN = stimmen_laden(), stimmplan()
    if fehlt := [s for i, s in enumerate(ALLE_SAETZE) if i not in STIMMEN]:
        print("Ohne Stimme, es fehlen Aufnahmen:", len(fehlt))
        STIMMEN = {}


def block(nr, schichten=SCHICHTEN):
    z = Zeit(nr * BLOCK * SR, BLOCK * SR)
    trocken, senden = np.zeros((z.n, 2)), np.zeros((z.n, 2))
    leiser = z.fein(platz(z.tk))
    for s in schichten:
        teil = s(z)
        if teil:
            f = 1 if s in (s_beat, s_klaenge, s_stimme) else leiser
            trocken += teil[0] * f
            senden += teil[1] * f
    nass = oaconvolve(senden, HALL, axes=0) if senden.any() else np.zeros((z.n + len(HALL) - 1, 2))
    return trocken.astype(np.float32), nass.astype(np.float32)


def main():
    ziel = sys.argv[1] if len(sys.argv) > 1 else "luzides-traeumen.mp3"
    von, bis = (float(x) for x in sys.argv[2:4]) if len(sys.argv) > 3 else (0, MINUTEN)
    b0, b1 = int(von * 60 // BLOCK), int(-(-bis * 60 // BLOCK))
    vorbereiten()

    codec = ["-c:a", "pcm_s24le"] if ziel.endswith(".wav") else [
        # Links und rechts getrennt kodieren, sonst leidet der binaurale Unterschied
        "-c:a", "libmp3lame", "-q:a", "3", "-joint_stereo", "0", "-id3v2_version", "3",
        "-metadata", "title=Luzides Träumen"]
    ff = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(SR), "-ac", "2",
                           "-i", "-", *codec, ziel], stdin=subprocess.PIPE)
    n, spitze = BLOCK * SR, 0.0
    fahne = np.zeros((len(HALL) - 1, 2))
    vorlauf = max(b0 - 1, 0)                                # ein Block früher, damit der Hall stimmt
    with get_context("fork").Pool() as pool:
        for nr, (trocken, nass) in zip(range(vorlauf, b1), pool.imap(block, range(vorlauf, b1))):
            nass[:len(fahne)] += fahne
            fahne = nass[n:]
            x = (trocken + nass[:n]) * HAUPTPEGEL
            spitze = max(spitze, np.abs(x).max())
            if spitze > .7:
                raise SystemExit(f"Zu laut in Block {nr}: {spitze:.2f}")
            if nr >= b0:
                ff.stdin.write(x.astype("<f4").tobytes())
    ff.stdin.close()
    if ff.wait():
        raise SystemExit("ffmpeg ist fehlgeschlagen")
    print(f"{ziel}: Minute {b0 * BLOCK / 60:g} bis {b1 * BLOCK / 60:g}, Spitze {20 * np.log10(spitze):.1f} dBFS")


if __name__ == "__main__":
    main()
