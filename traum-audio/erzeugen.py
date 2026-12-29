"""Erzeugt "luzides-traeumen.mp3": die Musik ist komplett berechnet, die Stimme ist die eigene.

Aufruf:  python3 erzeugen.py [ausgabe.mp3|.wav] [von_minute bis_minute]
Braucht: numpy, scipy, ffmpeg. Die Sätze liegen als stimme/NN_x.wav im selben Ordner
         (NN = Nummer in ALLE_SAETZE, nicht im Repository). Ohne sie entsteht reiner Klang.

Ablauf
  Einüben     wach: Dreiklang, danach zwei Sätze, Platz für "Träume ich gerade?"
  Loslassen   eine Klangschale beendet das Üben, alles wird leiser, dunkler und weiter
  Traumphase  leise, aber ohne Lücke; alle sieben Minuten kommen die geübten Signale wieder

Die Musik wandert durch 18 Räume. Jeder hat eigene Tonart, Fläche, Instrumente, Rhythmus und
eigenen Beat. Durch alle zieht sich ein Xylophon in sieben Oktaven, dessen Reihenfolge sich nie
wiederholt. Nur der Dreiklang bleibt immer gleich, und seine Töne spielt sonst niemand.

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
SEED = 20261229
TAU = 2 * np.pi
HOP = 1024                      # Raster für langsame Verläufe

# --- Zeitplan ------------------------------------------------------------------------
SIGNAL = (500.0, 625.0, 750.0)                                   # Dur-Dreiklang 4:5:6
UEBEN = (60, 100, 144, 193, 247, 306, 371, 442, 519, 602, 690)   # s, Abstände wachsen
SCHALE = 750                                                     # s, Ende des Übens
INSELN = tuple(60 * m for m in range(30, 115, 7))                # s, Signalgruppen in der Traumphase
INSELSIGNALE = (72, 97, 123, 148, 174, 199)                      # s nach Beginn der Gruppe
KREISEN = ((795, 0), (1020, 0), (2965, -9), (4225, -9), (5905, -9))   # s, dB; je 150 s

PEGEL_UEBEN = .125
PEGEL_SCHLAF = -10.5            # dB, lautestes Schlafsignal gegenüber dem Üben
ANSTIEG = .8                    # dB von Signal zu Signal innerhalb einer Gruppe
STIMME = 8.0                    # dB, Stimme beim Üben gegenüber dem Signal
STIMME_SCHLAF = 9.5             # dB, Stimme im Schlaf gegenüber dem Signal der Gruppe
HAUPTPEGEL = 1.5
TIEF = .52                      # Stärke des tiefen Fundaments
MUSIK = [(0, -60), (.35, 0), (12, 0), (20, -3), (28, -6), (36, -7.5), (116.8, -7.5), (119.7, -70), (120, -90)]  # dB
HELL = [(0, 1), (12, 1), (26, .55), (120, .55)]                  # Härte der Anschläge, Helligkeit

# --- Klangräume ------------------------------------------------------------------------
H, C, CIS, DIS, E, EIS, FIS, GIS, A, AIS = 250, 264.9, 279.5, 313, 333.5, 352, 374.7, 418, 445, 469


def raum(start, skala, traeger, beat, beat2, flaeche, spiel, rhythmus, chor=0.0):
    return dict(start=start * 60.0, skala=skala, traeger=float(traeger), beat=beat, beat2=beat2, flaeche=flaeche,
                spiel=spiel, rhythmus=rhythmus, chor=chor)


RAEUME = [  # Minute, Töne, Trägerton, Beat von/bis, zweiter Beat, Fläche, Instrumente, Rhythmus
    raum(0, (H, CIS, DIS, FIS, GIS), 250, (10, 8), 8, "warm", ("vibra", "gong"), "puls"),
    raum(6.2, (E, FIS, GIS, H, DIS), 250, (8, 6), 6, "glas", ("kalimba", "glas"), "handpan"),
    raum(12.6, (GIS, H, CIS, DIS, FIS), 208.5, (6, 6), 6, "streicher", ("glas", "gong"), "arpeggio", .5),
    raum(18.5, (A, H, CIS, DIS, E, FIS), 222.5, (6, 5), 7, "warm", ("vibra", "spieluhr"), "puls"),
    raum(24.5, (CIS, E, FIS, GIS, H), 279.5, (5, 4.5), 4.5, "orgel", ("gong", "kalimba"), "handpan"),
    raum(30, (H, CIS, DIS, EIS, FIS, AIS), 250, (4.5, 6), 6, "glas", ("glas", "vibra"), None, .7),
    raum(37, (E, FIS, GIS, H, CIS), 250, (6, 6), 6, "streicher", ("kalimba", "gong"), "arpeggio"),
    raum(44, (FIS, GIS, AIS, CIS, DIS), 187.4, (7, 7), 5, "warm", ("spieluhr", "glas"), "puls"),
    raum(51, (GIS, H, CIS, E, FIS), 208.5, (5, 5), 5, "orgel", ("vibra", "gong"), None, .8),
    raum(58, (H, DIS, FIS, GIS, AIS), 250, (6.5, 7.5), 6, "warm", ("kalimba", "spieluhr"), "handpan"),
    raum(65, (A, CIS, E, FIS, GIS), 222.5, (4.5, 4.5), 7, "glas", ("glas", "gong"), None),
    raum(72, (E, GIS, H, CIS, DIS), 250, (8, 8), 8, "streicher", ("vibra", "kalimba"), "arpeggio", .5),
    raum(79, (CIS, DIS, FIS, GIS, H), 279.5, (6, 6), 4.5, "warm", ("gong", "spieluhr"), "puls"),
    raum(86, (H, CIS, E, FIS, A), 250, (5.5, 7), 6, "orgel", ("glas", "kalimba"), "handpan"),
    raum(93, (FIS, AIS, CIS, DIS, EIS), 187.4, (10, 10), 10, "glas", ("vibra", "glas"), None, .8),
    raum(100, (GIS, AIS, H, DIS, FIS), 208.5, (6, 6), 6, "streicher", ("spieluhr", "gong"), "arpeggio"),
    raum(107, (E, FIS, A, H, CIS), 333.5, (7.5, 5), 5, "warm", ("kalimba", "vibra"), "puls", .5),
    raum(114, (H, CIS, DIS, FIS, GIS), 250, (6, 8), 6, "glas", ("glas", "gong"), None, .8),
]
for _r, _n in zip(RAEUME, RAEUME[1:] + [None]):
    _r["ende"] = _n["start"] if _n else MINUTEN * 60.0 + 60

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


def musik(t):
    return db(kurve(np.asarray(t, dtype=float) / 60, MUSIK))


def signalplan():
    r = np.random.default_rng([SEED, 4])                         # kleine Unregelmäßigkeiten
    plan = [(float(t), PEGEL_UEBEN) for t in UEBEN]
    n = len(INSELSIGNALE)
    for start in INSELN:
        plan += [(start + s + r.uniform(-1, 1), PEGEL_UEBEN * float(db(PEGEL_SCHLAF - ANSTIEG * (n - 1 - i))))
                 for i, s in enumerate(INSELSIGNALE)]
    return plan


SIGNALE = signalplan()


def weite(t):
    """0..1: Raum nach jedem Signal, hier öffnet sich der Chor."""
    e = np.zeros_like(t)
    for s, _ in SIGNALE:
        e = np.maximum(e, stufe(t - s, .3, 4) * (1 - stufe(t - s, 15, 26)))
    return e


def platz(t):
    """1..0.5: Die Musik tritt zurück, solange die Stimme da ist."""
    e = np.ones_like(t)
    for s, satz, *_ in STIMMPLAN if STIMMEN else []:
        if t[0] - 6 < s < t[-1] + 2:
            d = len(STIMMEN[satz][0]) / SR
            e = np.minimum(e, 1 - .5 * stufe(t - s, -1.2, 0) * (1 - stufe(t - s, d + .3, d + 3)))
    return e


def raumteil(r, t):
    """Überblendung der Klangräume, gleichbleibende Lautheit."""
    return np.sqrt(stufe(t, r["start"] - 20, r["start"] + 20) * (1 - stufe(t, r["ende"] - 20, r["ende"] + 20)))


def toene(skala, von, bis):
    """Alle Oktavlagen einer Skala, ohne die Töne des Signals."""
    f = sorted({s * 2.0 ** o for s in skala for o in range(-4, 6)})
    return np.array([x for x in f if von <= x <= bis and all(abs(x / s - 1) > .013 for s in SIGNAL)])


# --- Instrumente -------------------------------------------------------------------------
def huelle(t, an, ab, dauer, aus=.05):
    """Weicher Einsatz, exponentielles Ausklingen, sicheres Ende."""
    e = np.sin(np.clip(t / an, 0, 1) * np.pi / 2) ** 2 * np.exp(-np.maximum(t, 0) / ab)
    return e * np.clip((dauer - t) / aus, 0, 1)


TONABSTAND = .3                 # s zwischen den drei Tönen
SIGNALDAUER = 3.4


def dreiklang(t, f, h):
    s = np.zeros_like(t)
    for i, f in enumerate(SIGNAL):
        u = t - TONABSTAND * i
        s += huelle(u, .07, .72, SIGNALDAUER - TONABSTAND * i, .6) * (
            np.sin(TAU * f * u) + .2 * np.sin(TAU * 2 * f * u) + .05 * np.sin(TAU * 3 * f * u))
    return s / 1.75


def moden(t, f, liste, an):
    """Summe ausklingender Eigenschwingungen (Verhältnis, Stärke, Abklingzeit), nichts über 9 kHz."""
    s = np.zeros_like(t)
    for k, a, ab in liste:
        if f * k < 9000:
            s += a * np.exp(-t / ab) * np.sin(TAU * f * k * t)
    return s * np.sin(np.clip(t / an, 0, 1) * np.pi / 2) ** 2


def xylophon(t, f, h):          # Holzstäbe, auf Duodezime gestimmt; tiefe Stäbe wie eine Marimba auf Doppeloktave
    ab = .55 * (300 / f) ** .5
    zweite = 3.0 if f > 480 else 4.0
    return moden(t, f, ((1, 1, ab), (zweite, .32 * h, ab * .38), (9.4, .12 * h, ab * .12), (.5, .05, ab * .3)),
                 .003 + .007 * (1 - h))


def kalimba(t, f, h):
    ab = 1.3 * (250 / f) ** .4
    return moden(t, f, ((1, .7, ab), (1.0025, .3, ab * 1.3), (2, .12, ab * .5), (5.4, .1 * h, ab * .12)), .005)


def handpan(t, f, h):
    ab = 1.7 * (200 / f) ** .35
    return moden(t, f, ((1, .8, ab), (2, .42, ab * .8), (3, .22, ab * .6), (2.004, .15, ab), (5.1, .05 * h, .1)), .009)


def vibra(t, f, h):
    ab = 3.4 * (300 / f) ** .3
    return moden(t, f, ((1, .9, ab), (4, .16 * h, ab * .3), (10, .03 * h, .15)), .012) * (.75 + .25 * np.cos(TAU * 5.5 * t))


def spieluhr(t, f, h):
    ab = 1.1 * (900 / f) ** .4
    return moden(t, f, ((1, .8, ab), (2.76, .2 * h, ab * .4), (5.4, .07 * h, ab * .2)), .004)


def glas(t, f, h):              # mit dem Finger geriebenes Glas: kommt und geht weich
    e = stufe(t, 0, 2.2) * (1 - stufe(t, 3.8, 8.5))
    v = .0025 * np.sin(TAU * 4.6 * t) * stufe(t, 1, 3)
    return e * (np.sin(TAU * f * t + f * v) + .12 * np.sin(TAU * 2 * f * t) + .05 * np.sin(TAU * 3.01 * f * t))


def gong(t, f, h):
    s = 0
    for k, a, ab in ((1, 1, 7), (2.02, .5, 5), (2.71, .3, 4), (3.76, .16, 2.6), (5.15, .06, 1.6)):
        s = s + a * np.exp(-t / ab) * np.cos(TAU * (.13 + .07 * k) * t) * np.sin(TAU * f * k * t)
    return s * stufe(t, 0, .25)


def zupf(t, f, h):              # weicher Synthesizer, das Filter schließt sich beim Ausklingen
    s = np.zeros_like(t)
    for n in range(1, 8):
        if f * n < 7000:
            s += np.sin(TAU * f * n * t) / n * np.exp(-t * (1.6 + n * (2.4 - h)))
    return .8 * s * np.clip(t / .008, 0, 1)


def puls(t, f, h):              # tiefer, runder Schlag, eher gefühlt als gehört
    ph = f * t + 1.1 * (1 - np.exp(-t / .045))
    return (np.sin(TAU * ph) + .25 * np.sin(TAU * 2 * ph)) * np.exp(-t / .2) * stufe(t, 0, .018)


DAUER = {xylophon: lambda f: min(4.5 * (300 / f) ** .5, 5), kalimba: lambda f: 5.5, handpan: lambda f: 7, vibra: lambda f: 10,
         spieluhr: lambda f: 4.5, glas: lambda f: 8.5, gong: lambda f: 22, zupf: lambda f: 2.2, puls: lambda f: 1.1,
         dreiklang: lambda f: SIGNALDAUER}


def hoehe(f):
    """Gleicht aus, dass das Ohr tiefe Töne schwächer und Töne um 3 kHz stärker hört."""
    return np.interp(np.log2(f), np.log2([60, 125, 250, 500, 1000, 2000, 4200]), [2.4, 1.6, 1.15, 1, .72, .42, .24])


# --- Noten --------------------------------------------------------------------------------
def noten():
    """Liste aus (Start, Dauer, Instrument, Frequenz, Härte, Pegel, Richtung -1..1, Hallanteil)."""
    r = np.random.default_rng(SEED)
    liste = [(t, SIGNALDAUER, dreiklang, 500.0, 1.0, a, 0.0, .35) for t, a in SIGNALE]
    liste.append((SCHALE, 24.0, gong, 208.5, 1.0, .10, 0.0, .6))
    sig = np.array([s for s, _ in SIGNALE])

    def frei(t):
        """Rund um das Signal schweigen alle anderen Anschläge."""
        d = t - sig
        return not ((d > -2.5) & (d < 4.2)).any() and abs(t - SCHALE - 1) > 3

    def dazu(t, art, f, a, ri, hall, echo=0.0, echos=0):
        if not 1 < t < MINUTEN * 60 - 25:
            return
        h = float(kurve(t / 60, HELL))
        for k in range(echos + 1):                          # Echos springen zur anderen Seite und werden dumpfer
            tk = t + k * echo
            if frei(tk):
                liste.append((tk, float(DAUER[art](f)), art, float(f), h * .55 ** k,
                              float(a * hoehe(f) * musik(tk) * (1, .36, .16, .07)[k]), float(ri * (-1) ** k), hall))

    for nr, q in enumerate(RAEUME):
        a, b = q["start"], min(q["ende"], MINUTEN * 60)
        echo = r.choice((.42, .5, .56, .63, .75))

        # Xylophon: immer da, alle Lagen, jede Gruppe in neuer Reihenfolge
        alle = toene(q["skala"], 62, 4100)
        t = a + r.uniform(1, 4)
        while t < b:
            wach = t < 1000
            art = r.choice(4, p=(.22, .2, .38, .2) if wach else (.36, .28, .3, .06))
            n = (1, 2, int(r.integers(3, 7)), int(r.integers(7, 12)))[art]
            takt = r.choice((.14, .19, .25, .38) if wach else (.25, .38, .5, .75))
            if r.random() < .35:                            # quer durch alle Oktaven
                wahl = r.choice(alle, n)
            else:                                           # Nachbartöne in einer Lage, gemischt oder als Lauf
                m = int(r.integers(len(alle)))
                nah = alle[max(m - 5, 0):m + 6]
                wahl = r.choice(nah, n)
                if art == 3 and r.random() < .5:
                    wahl = np.sort(wahl)[::int(r.choice((-1, 1)))]
            ri, zug = r.uniform(-.9, .9), r.uniform(-.25, .25)
            for f in wahl:
                dazu(t + r.normal(0, .008), xylophon, f, .042 * r.uniform(.5, 1), np.clip(ri, -.95, .95), .3, echo, 2)
                ri += zug
                t += takt * r.choice((1, 1, 1, 1.5, 2))
            t += np.clip(r.exponential(2.6 if wach else 4.2), .8 if wach else 1.6, 7 if wach else 10)

        # Zwei weitere Instrumente, jedes in seiner Lage und seinem Tempo
        for art in q["spiel"]:
            von, bis, pause, pegel, hall = dict(vibra=(180, 1300, 5.5, .030, .5), gong=(60, 230, 19, .040, .7),
                                                kalimba=(240, 1700, 2.8, .030, .4), glas=(230, 1500, 5.2, .013, .8),
                                                spieluhr=(900, 3800, 3.4, .024, .6))[art]
            f = toene(q["skala"], von, bis)
            m, t = int(r.integers(len(f))), a + r.uniform(3, 12)
            while t < b:
                m = int(np.clip(m + r.integers(-3, 4), 0, len(f) - 1))
                dazu(t, globals()[art], f[m], pegel * r.uniform(.6, 1), r.uniform(-.9, .9), hall, echo * 1.5,
                     1 if art in ("kalimba", "spieluhr") else 0)
                if art == "vibra" and m + 2 < len(f):       # Zweiklang
                    dazu(t + .03, vibra, f[m + 2], pegel * .6, r.uniform(-.9, .9), hall)
                t += pause * r.uniform(.5, 1.6)

        # Rhythmus, der wie eine Welle kommt und geht
        if q["rhythmus"]:
            schritt = {"puls": 1.03, "handpan": .33, "arpeggio": .29}[q["rhythmus"]] * r.uniform(.95, 1.08)
            tief = toene(q["skala"], 104, 420) if q["rhythmus"] == "handpan" else toene(q["skala"], 160, 900)
            welle, t, k = r.uniform(48, 70), a + 8, 0
            muster = r.permutation(len(tief))[:5]
            while t < b - 6:
                e = float(stufe(np.sin(TAU * (t - a) / welle - 1.2), -.5, .7))
                if k % 32 == 0:                             # alle zwei Takte ein neues Muster
                    muster = r.permutation(len(tief))[:int(r.integers(3, 7))]
                    schlaege = set(((np.arange(5) * 16) // 5 + r.integers(3)) % 16)
                if e > .05:
                    if q["rhythmus"] == "puls":
                        dazu(t, puls, 52.0, .055 * e, 0, .05)
                        dazu(t + .27, puls, 47.0, .035 * e, 0, .05)
                    elif q["rhythmus"] == "handpan" and k % 16 in schlaege:
                        dazu(t + r.normal(0, .006), handpan, tief[muster[k % len(muster)]], .034 * e * r.uniform(.6, 1),
                             .6 * np.sin(k), .35)
                    elif q["rhythmus"] == "arpeggio" and k % 8 != 7:
                        dazu(t, zupf, tief[muster[k % len(muster)]], .026 * e * (1 if k % 3 == 0 else .6),
                             .8 * np.sin(k * .7), .4, schritt * 1.5, 1)
                t, k = t + schritt, k + 1
    return sorted(liste, key=lambda x: x[0])


# --- Flächen und Chor (PADsynth-Verfahren: Obertöne als schmale Rauschbänder) --------------
TAB = 2 ** 20
FARBEN = {
    "warm": ([1 / n ** 1.7 * np.exp(-n / 9) for n in range(1, 13)], 13),
    "glas": ([1, .08, .3, 0, .16, 0, 0, .07], 7),
    "streicher": ([1 / n ** 1.15 * np.exp(-n / 12) for n in range(1, 16)], 24),
    "orgel": ([1, .6, .4, .25, 0, .14, 0, .1], 5),
}
CHORNOTEN = (187.5, 312.5, 1250 / 3, 562.5)
SCHIMMERNOTEN = (1500, 1875, 2250, 2500, 3000)


def tabelle(f0, obertoene, cent, seed):
    f = np.fft.rfftfreq(TAB, 1 / SR)
    amp = np.zeros_like(f)
    for n, a in enumerate(obertoene, 1):
        breite = f0 * n * (2 ** (cent / 1200) - 1) / 2
        m = np.abs(f - f0 * n) < 6 * breite
        amp[m] += a / np.sqrt(breite) * np.exp(-.5 * ((f[m] - f0 * n) / breite) ** 2)
    for f1 in SIGNAL:
        amp *= 1 - .75 * np.exp(-((f - f1) / 22) ** 2)      # Platz für das Signal
    s = np.fft.irfft(amp * np.exp(1j * TAU * np.random.default_rng(seed).random(len(f))))
    return (s / s.std()).astype(np.float32)


def akkorde():
    """Je Raum vier Akkorde aus seiner Skala, weit gelegt, benachbarte teilen sich Töne."""
    r = np.random.default_rng([SEED, 11])
    for q in RAEUME:
        f = toene(q["skala"], 88, 1150)
        grund = r.permutation(5)[:4]
        q["akkorde"] = [tuple(f[i] for i in (g, g + 3, g + 5, g + 7, g + 9, g + 12) if i < len(f)) for g in grund]
        q["akkorddauer"] = float(r.uniform(28, 46))


def tabellen_bauen():
    akkorde()
    auftrag = {("f", q["flaeche"], f) for q in RAEUME for a in q["akkorde"] for f in a}
    tab = {}
    for i, k in enumerate(sorted(auftrag)):
        tab[k] = tabelle(k[2], *FARBEN[k[1]], [SEED, 1, i])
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

    def raeume(self):
        """Alle Räume, die hier klingen, mit ihrer Hüllkurve."""
        for nr, q in enumerate(RAEUME):
            if q["start"] - 20 < self.tk[-1] and q["ende"] + 20 > self.tk[0]:
                yield nr, q, raumteil(q, self.tk)


def an(e):
    return e.max() > 1e-3


def s_beat(z):
    """Jedes Ohr bekommt eigene reine Töne. Tempo und Tonhöhe des Beats wechseln von Raum zu Raum."""
    x = np.zeros((z.n, 2))
    for nr, q, e in z.raeume():
        u, d = z.t - q["start"], q["ende"] - q["start"]
        b0, b1 = q["beat"]
        phase = b0 * u + (b1 - b0) * u ** 2 / (2 * d)       # Beat gleitet von b0 nach b1
        e = z.fein(e * musik(z.tk) * db(1.5 * np.sin(TAU * z.tk / 47)))[:, 0] * .026
        for o, vz in ((0, -1), (1, 1)):
            x[:, o] += e * np.sin(TAU * (q["traeger"] * u + vz * phase / 2))
            x[:, o] += .4 * e * np.sin(TAU * (q["traeger"] * 1.5 + vz * q["beat2"] / 2) * u)
    return x, 0


def s_tief(z):
    """Das Fundament: tief, mächtig, vibrierend, ohne Pause. Drei leicht verstimmte Stimmen je Teilton
    schweben langsam gegeneinander, darüber liegt ein Beben im Tempo des Beats."""
    x = np.zeros((z.n, 2))
    m = musik(z.tk)
    for nr, q, e0 in z.raeume():
        g = q["traeger"] / 4                                # 47 bis 83 Hz
        u, d = z.t - q["start"], q["ende"] - q["start"]
        b0, b1 = q["beat"]
        tempo = .5 if b0 > 7 else 1                         # schnelle Beats beben halb so schnell
        phase = tempo * (b0 * u + (b1 - b0) * u ** 2 / (2 * d))
        beben = .5 - .5 * np.cos(TAU * phase)
        tiefe = z.fein(.34 + .2 * np.sin(TAU * z.tk / 37 + nr))[:, 0]       # mal mehr, mal weniger
        atem = db(2.5 * np.sin(TAU * z.tk / 22 + 1.3 * nr))
        offen = 4.2 + 2.8 * np.sin(TAU * z.tk / 53 + 2 * nr)                # Klangfarbe öffnet und schließt sich
        roh = np.zeros((z.n, 2))
        for n in range(1, 13):
            a = (1.0 if n == 1 else 1.15 / n ** .85) / (1 + (n / np.maximum(offen, 1)) ** 3)
            if min(abs(g * n / f - 1) for f in SIGNAL) < .013:
                a = a * .3
            a = z.fein(a)[:, 0]
            for k, (dv, li, re) in enumerate(((0, .7, .7), (.11, .9, .35), (-.17, .35, .9))):
                w = np.sin(TAU * (g * n + dv * n ** .6) * u + 2.4 * n + k)
                roh[:, 0] += a * li * w
                roh[:, 1] += a * re * w
        e = z.fein(e0 * m * atem)[:, 0] * (1 - tiefe * beben) * .30
        x += np.tanh(roh * .33) * e[:, None]                # leichte Sättigung macht es satt
    return x * TIEF, .10 * x * TIEF


def s_flaeche(z):
    """Jeder Raum hat eigene Klangfarbe und Akkorde; jede Note atmet für sich, manche im Takt des Beats."""
    x = np.zeros((z.n, 2))
    m = musik(z.tk)
    for nr, q, e0 in z.raeume():
        pos = (z.tk - q["start"]) / q["akkorddauer"]
        k = len(q["akkorde"])
        for i, f in enumerate(sorted({f for a in q["akkorde"] for f in a})):
            e = np.zeros_like(z.tk)
            for j, a in enumerate(q["akkorde"]):
                if f in a:
                    d = np.abs((pos - j + k / 2) % k - k / 2)
                    e = np.maximum(e, np.cos(np.clip((d - .3) / .4, 0, 1) * np.pi / 2) ** 2)
            e = e * e0 * m
            if an(e):
                if min(abs(f / q["traeger"] - 1), abs(f / q["traeger"] / 1.5 - 1)) < .02:
                    e = e * .3                              # Platz für den Beat
                e = e * db(4 * np.sin(TAU * z.tk / (13 + 3.7 * i) + i)) * (180 / max(f, 180)) ** .7 * .0092
                x += lesen(TABS["f", q["flaeche"], f], z.n0, z.n, 7919 * i, .3 if f < 200 else .9) * z.fein(e)
    return .7 * x, .8 * x


def s_obertoene(z):
    """Obertongesang: ein Lichtpunkt wandert durch die Teiltöne eines tiefen Grundtons."""
    x = np.zeros((z.n, 2))
    m = musik(z.tk)
    for nr, q, e0 in z.raeume():
        g = q["traeger"] / (4 if q["traeger"] > 240 else 3)
        mitte = 7 + 4.5 * np.sin(TAU * z.tk / 31 + nr) + 2.5 * np.sin(TAU * z.tk / 11.3 + 2 * nr)
        da = stufe(np.sin(TAU * z.tk / 83 + 1.7 * nr), -.4, .6)
        for n in range(2, 18):
            if min(abs(g * n / s - 1) for s in SIGNAL) < .013:
                continue
            e = e0 * m * da * np.exp(-.5 * ((n - mitte) / 1.1) ** 2) / n ** .5 * .024
            if an(e * 50):
                s = np.sin(TAU * g * n * z.t + n) * z.fein(e)[:, 0]
                ri = .8 * np.sin(n * 2.4)
                x += np.stack([s * (1 - .6 * ri), s * (1 + .6 * ri)], 1)
    return .6 * x, .8 * x


def s_chor(z):
    """Öffnet sich nach jedem Signal, beim Üben wie im Schlaf: derselbe Zusammenhang."""
    raum_chor = sum(e * q["chor"] for _, q, e in z.raeume()) * stufe(np.sin(TAU * z.tk / 71), -.3, .8)
    e = np.maximum(weite(z.tk), raum_chor) * musik(z.tk)
    if not an(e):
        return None
    x = np.zeros((z.n, 2))
    for i, f in enumerate(CHORNOTEN):
        a = e * (.7 + .3 * np.sin(TAU * z.tk / (23 + 7 * i) + 2.1 * i)) * .0095
        x += lesen(TABS["c", f], z.n0, z.n, 104729 * i, .9) * z.fein(a)
    for i, f in enumerate(SCHIMMERNOTEN):
        a = .6 * e * (.5 + .5 * np.sin(TAU * z.tk / (13 + 4.3 * i) + 1.3 * i)) ** 2 * .0036 * (1500 / f)
        x += lesen(TABS["s", f], z.n0, z.n, 15485863 * i, 1.0) * z.fein(a)
    return .6 * x, .9 * x


def s_kreis(z):
    """Kalimba, Spieluhr und Glas stehen im Dreieck um den Kopf und drehen sich gemeinsam."""
    x, da = np.zeros((z.n, 2)), False
    v = 4096                                                # Vorlauf für Filter und Laufzeiten
    n0, n = z.n0 - v, z.n + 2 * v
    t = (n0 + np.arange(n)) / SR
    pos = np.arange(z.n) + float(v)
    for nr, (start, pegel) in enumerate(KREISEN):
        if not start < z.t[-1] or not z.t[0] < start + 150:
            continue
        da = True
        u = np.clip(z.t - start, 0, 150)
        e = stufe(u, 0, 25) * (1 - stufe(u, 125, 150)) * db(pegel)
        # Integral einer trapezförmigen Drehgeschwindigkeit: bis 45 Grad pro Sekunde, sanft an und aus
        an_, ab = np.clip(u - 15, 0, 40), np.clip(u - 95, 0, 40)
        w = (an_ ** 2 / 80 + np.clip(u - 55, 0, None) - (ab ** 2 / 80 + np.clip(u - 135, 0, None))) * np.pi / 4
        q = next(q for q in RAEUME if q["start"] <= start + 20 < q["ende"])
        r = np.random.default_rng([SEED, 6, nr])
        for i, (art, von, bis, pause, a) in enumerate(((kalimba, 240, 900, .9, .035), (spieluhr, 900, 2600, 1.2, .024),
                                                       (glas, 300, 800, 3.0, .016))):
            quelle, f, s = np.zeros(n), toene(q["skala"], von, bis), start + 2.0
            while s < start + 142:
                fi, ai, d = float(r.choice(f)), a * r.uniform(.6, 1), DAUER[art](0)
                i0, i1 = max(int(s * SR) - n0, 0), min(int((s + d) * SR) - n0, n)
                if i0 < i1:
                    uu = np.maximum(t[i0:i1] - s, 0)
                    quelle[i0:i1] += ai * hoehe(fi) * art(uu, fi, .7) * np.clip((d - uu) / .3, 0, 1)
                s += pause * r.uniform(.5, 1.6)
            dumpf = tiefpass(tiefpass(quelle, 1500), 2500)
            winkel = w + TAU * i / 3
            s = np.sin(winkel)
            lauf = .0875 / 343 * (np.arcsin(np.clip(s, -1, 1)) + s) * SR / 2    # Laufzeitunterschied der Ohren
            hinten = .25 * (1 - np.cos(winkel)) / 2
            for o, vz in ((0, 1), (1, -1)):
                stelle = pos - vz * lauf
                anteil = np.clip(.5 + .5 * vz * s, 0, 1) * .75 + hinten         # Kopfschatten macht dumpfer
                x[:, o] += e * ((1 - anteil) * np.interp(stelle, np.arange(n), quelle)
                                + anteil * np.interp(stelle, np.arange(n), dumpf))
    return (x, .25 * x) if da else None


def s_noten(z):
    """Alle Anschläge, mit Laufzeit- und Pegelunterschied im Raum verteilt."""
    x, h = np.zeros((z.n, 2)), np.zeros((z.n, 2))
    a, b = np.searchsorted(NOTENSTART, [z.t[0] - 25, z.t[-1]])
    for start, dauer, art, f, hart, pegel, richtung, hall in NOTEN[a:b]:
        i0, i1 = max(int(start * SR) - z.n0, 0), min(int((start + dauer) * SR) + 64 - z.n0, z.n)
        if i0 < i1 and (art is not dreiklang) == (z.art == "musik"):
            for o, vz in ((0, 1), (1, -1)):
                u = z.t[i0:i1] - start - .0003 * (1 + vz * richtung)
                da = (u > 0) & (u < dauer)
                s = np.where(da, art(np.clip(u, 0, dauer), f, hart) * np.clip((dauer - u) / (.12 * dauer), 0, 1), 0)
                s = s * pegel * db(-3.5 * vz * richtung)
                x[i0:i1, o] += s * (1 - .4 * hall)
                h[i0:i1, o] += s * hall
    return x, h


def s_instrumente(z):
    z.art = "musik"
    return s_noten(z)


def s_signal(z):
    z.art = "signal"
    return s_noten(z)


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
    signale = [q for q in SIGNALE if q[0] > INSELN[0]]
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


def vorbeiziehen(x, a, von, bis, art=0):
    """Der Satz taucht weich auf, gleitet in Tonhöhe und Richtung, verschwimmt und löst sich im Hall auf."""
    r = np.random.default_rng([SEED, 12, art])
    n = len(x) + int((ECHO * ECHOS + 1.2) * SR)
    vor = int(.35 * SR)                                     # Vorlauf, in dem der verwischte Anfang aufblüht
    roh = np.zeros(n)
    roh[vor:vor + len(x)] = x[:n - vor]
    u = np.clip((np.arange(n) - vor) / len(x), 0, 1)
    # Tonhöhe: beginnt tiefer oder höher, gleitet im Bogen und endet woanders, nie auf derselben Höhe
    anfang, ende = r.choice((-1, 1)) * r.uniform(.5, 1.0), -r.uniform(1.2, 2.0)
    halb = anfang * (1 - stufe(u, 0, .55)) + ende * stufe(u, .45, 1)
    stelle = np.cumsum(2 ** (halb / 12))
    stelle += vor - stelle[vor]
    pos = np.arange(n)
    huell = .35 + .65 * stufe(u, 0, .22)                    # leise herein, zum Ende hinaus
    huell = huell * (1 - .55 * stufe(u, .6, 1))

    def lese(versatz, cent, tempo, phase):                  # leicht verstimmte, langsam wandernde Kopie
        w = versatz * SR + cent / 1200 * np.log(2) * SR / (TAU * tempo) * np.sin(TAU * tempo * pos / SR + phase)
        return np.interp(stelle - w, pos, roh, left=0, right=0) * huell

    klar = lese(0, 0, 1, 0)
    weg = np.linspace(0, 1, n)
    ri = von + (bis - von) * stufe(weg, -.15, 1.05)
    trocken, senden = np.zeros((n, 2)), np.zeros((n, 2))
    fern = stufe(u, .55, 1)
    for o, vz in ((0, 1), (1, -1)):
        kopf = db(-3 * (1 + vz * ri) + 1)
        weich = sum(lese(d, c, f, ph + o) for d, c, f, ph in ((.017 + .006 * o, 9, .31, 0), (.031 - .007 * o, 12, .23, 2),
                                                             (.049 + .009 * o, 14, .17, 4))) / 3
        weich = tiefpass(weich, 5200)
        s = np.interp(pos - 13 * (1 + vz * ri), pos, klar, left=0)
        trocken[:, o] = a * kopf * (s * (1 - .45 * fern) + .38 * weich)
        wolke = .16 * s + .4 * weich * (1 + .8 * fern)      # geht in denselben Hall wie die Musik
        y = weich * stufe(u, .35, .8)                       # das Satzende zieht in dunkler werdenden Schleiern davon
        for k in range(1, ECHOS + 1):
            y = tiefpass(y, 2400)
            i = int(k * ECHO * SR)
            wolke[i:] += .95 * .62 ** k * y[:n - i]
        senden[:, o] = a * db(-2 * (1 + vz * ri) + 1) * wolke
    return trocken, senden


def s_stimme(z):
    x, h, da = np.zeros((z.n, 2)), np.zeros((z.n, 2)), False
    for nr, (start, satz, a, von, bis) in enumerate(STIMMPLAN if STIMMEN else []):
        i0 = int(start * SR) - z.n0
        if i0 >= z.n or i0 < -12 * SR:
            continue
        fassungen = STIMMEN[satz]
        wie_oft = sum(q[1] == satz for q in STIMMPLAN[:nr])
        teil = vorbeiziehen(fassungen[wie_oft % len(fassungen)], a, von, bis, nr)
        p, q = max(i0, 0), min(i0 + len(teil[0]), z.n)
        if p < q:
            da = True
            x[p:q] += teil[0][p - i0:q - i0]
            h[p:q] += teil[1][p - i0:q - i0]
    return (x, h) if da else None


MUSIKSCHICHTEN = (s_beat, s_tief, s_flaeche, s_obertoene, s_chor, s_kreis, s_instrumente)
SCHICHTEN = MUSIKSCHICHTEN + (s_signal, s_stimme)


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


TABS = HALL = NOTEN = NOTENSTART = STIMMEN = STIMMPLAN = None


def vorbereiten():
    global TABS, HALL, NOTEN, NOTENSTART, STIMMEN, STIMMPLAN
    TABS, HALL, NOTEN = tabellen_bauen(), hall_bauen(), noten()
    NOTENSTART = np.array([q[0] for q in NOTEN])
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
            f = leiser if s in MUSIKSCHICHTEN and s not in (s_beat, s_tief) else 1
            trocken += teil[0] * f
            senden += teil[1] * f
    nass = oaconvolve(senden, HALL, axes=0) if senden.any() else np.zeros((z.n + len(HALL) - 1, 2))
    return trocken.astype(np.float32), nass.astype(np.float32)


def begrenzen(x, ab=.6, rest=.3):
    """Fängt seltene Spitzen weich ab, darunter bleibt alles unberührt."""
    b = np.abs(x)
    return np.where(b > ab, np.sign(x) * (ab + rest * np.tanh((b - ab) / rest)), x)


def main():
    ziel = sys.argv[1] if len(sys.argv) > 1 else "luzides-traeumen.mp3"
    von, bis = (float(x) for x in sys.argv[2:4]) if len(sys.argv) > 3 else (0, MINUTEN)
    b0, b1 = int(von * 60 // BLOCK), int(-(-bis * 60 // BLOCK))
    vorbereiten()

    codec = ["-c:a", "pcm_s24le"] if ziel.endswith(".wav") else [
        # Links und rechts getrennt kodieren, sonst leidet der binaurale Unterschied
        "-c:a", "libmp3lame", "-b:a", "160k", "-joint_stereo", "0", "-id3v2_version", "3",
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
            x = begrenzen(x)
            spitze = max(spitze, np.abs(x).max())
            if nr >= b0:
                ff.stdin.write(x.astype("<f4").tobytes())
    ff.stdin.close()
    if ff.wait():
        raise SystemExit("ffmpeg ist fehlgeschlagen")
    print(f"{ziel}: Minute {b0 * BLOCK / 60:g} bis {b1 * BLOCK / 60:g}, Spitze {20 * np.log10(spitze):.1f} dBFS")


if __name__ == "__main__":
    main()
