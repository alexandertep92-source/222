"""Arschhero – spielt die Noten aus noten.py, mischt sie und schneidet sie in Teile fürs Spiel.

Runde und Boss bestehen aus gleich langen, taktgenauen Ebenen, die das Spiel weich ein- und ausblendet.
Jede Ebene ist in Teile von vier Takten geschnitten. Die Teile überlappen sich um 12 ms mit gegenläufigen
Blenden; der Nachhall des letzten Takts ist in den ersten gemischt. So läuft die Schleife ohne Naht.

    python3 musik.py [runde boss titel sieg niederlage]     nur rechnen (Zwischenergebnisse in TON_ZWISCHEN)
"""
import json
import os
import sys
from multiprocessing import Pool

import numpy as np

import instrumente as I
import noten as K
from ton import (SR, ZWISCHEN, abfall, aus, band, begrenze, benutzt, db, echte_spitze, ein, glocke, hoch, hoehenausgleich, laut_kurz, lufs, moden, n_von, opus,
                 raum_antwort, rauschen, regal_hoch, regal_tief, saettige, schnitt, tief, verdichte, zufall)

BLENDE = 0.012
raum_klein = lambda: raum_antwort(0.75, 0.008, 6500, 160, startwert='klein')
raum_gross = lambda: raum_antwort(2.1, 0.022, 5200, 150, startwert='saal')

# SoundFont: Bank, Programm, Vorlauf in ms (gemessen: Zeit bis zum halben Pegel).
# Bänke 17, 21, 26, 31, 41, 51: Dynamik stufenlos über Steuerung 2.
SF = {'geigen': (21, 49, 110), 'geigen_schnell': (21, 48, 52), 'geigen2': (26, 49, 120), 'bratschen': (31, 49, 120), 'celli': (41, 49, 110), 'baesse': (51, 49, 130),
      'trem': (21, 44, 75), 'trem_tief': (41, 44, 45), 'zupf': (25, 45, 6), 'zupf_tief': (40, 45, 18), 'trompete': (17, 56, 5), 'posaune': (17, 57, 34), 'tuba': (17, 58, 22),
      'horn': (17, 60, 48), 'chor': (0, 52, 115), 'pauke': (0, 47, 0), 'marimba': (0, 12, 2), 'xylo': (0, 13, 0), 'glocken': (0, 9, 0), 'roehren': (0, 14, 0), 'harfe': (0, 46, 0),
      'taiko': (0, 116, 3), 'floete': (17, 73, 24), 'okarina': (0, 79, 8), 'fagott': (0, 70, 14), 'becken': (0, 119, 0), 'mandoline': (16, 25, 2), 'ukulele': (8, 24, 2),
      'kurz_hoch': (20, 48, 50), 'kurz_mitte': (30, 48, 50), 'kurz_tief': (40, 48, 50)}


def sf(T, noten, wer, start, **kw):
    b, p, vor = SF[wer]
    if 'ausdruck' not in kw:
        kw['ausdruck'] = b in (17, 21, 26, 31, 41, 51)
    return I.orchester(T, noten, b, p, start, vor_ms=vor, **kw)


def strich(T, noten, wer, start, **kw):
    b, p, _ = SF[wer]
    return I.striche(T, noten, b, p, start, **kw)


def akkordnoten(S, v):
    """Liegender Satz -> Noten; v: Anschlag oder Funktion des Schlags."""
    return [(b, d, q, v(b) if callable(v) else v) for b, d, k in S for q in k]


def im(noten, von, bis):
    """Nur die Takte von..bis (einschließlich)."""
    return [x for x in noten if (von - 1) * 4 - 1e-6 <= x[0] < bis * 4 - 1e-6]


def ht(noten, h, v=0):
    return [(b, d, q + h, a + v) for b, d, q, a in noten]


def kuerzer(noten):
    """Etwas Luft zwischen den Tönen, damit die Melodie spricht."""
    return [(b, d * 0.94 if d > 0.6 else d * 0.8, q, v) for b, d, q, v in noten]


class Pult:
    """Mischpult einer Ebene: Spuren mit Zielpegel, Klangregelung, Platz im Stereobild und Hallanteil."""

    def __init__(self, T):
        self.T = T
        self.summe, self.klein, self.gross = T.leer(), T.leer(), T.leer()

    def dazu(self, x, pegel, seite=None, hp=0, tp=0, klein=0.0, gross=0.0, huell=None, breite=None, eq=(), regal=None):
        if x.ndim == 1:
            y = np.zeros((len(x), 2))
            I.drauf(y, x, 0, 1.0, seite or 0)
        else:
            y = x if breite is None else I.breit(x, breite)
            y = I.seite(y, seite) if seite else y
        if hp:
            y = hoch(y, hp)
        if tp:
            y = tief(y, tp)
        for f, g, q in eq:
            y = glocke(y, f, g, q)
        if regal:
            y = regal_hoch(y, *regal)
        y = I.rms_auf(y, pegel)
        if huell is not None:
            y = y * huell[:, None]
        self.summe += y
        self.klein += y * klein
        self.gross += y * gross
        return y

    def fertig(self):
        s = self.summe
        if np.any(self.klein):
            s = s + I.raum(self.klein, raum_klein(), 1.0, 200, 9000)
        if np.any(self.gross):
            s = s + I.raum(self.gross, raum_gross(), 1.0, 220, 8000)
        return s


def runden(x, T):
    """Nachhall des Endes in den Anfang und den Vorlauf ins Ende mischen -> nahtlose Schleife."""
    v, n = n_von(T.vor), n_von(T.sek)
    y = x[v:v + n].copy()
    r = x[v + n:]
    y[:len(r)] += aus(r, 0.5)
    y[-v:] += x[:v]
    return y


def verlauf(T, *punkte):
    """Lautstärkeverlauf: (Takt, dB)-Punkte."""
    t = (np.arange(T.n) / SR - T.vor) / T.s(1) / 4 + 1
    return 10 ** (np.interp(t, [p[0] for p in punkte], [p[1] for p in punkte]) / 20)


# ---------- Schlagzeug ----------
def rumms_schlaege(R, v1=100, v2=124):
    return [((t - 1) * 4 + 1.5, v1) for t in R], [((t - 1) * 4 + 2.0, v2) for t in R]


def spur_kick(T, S, start, kit=16, kit_pegel=0.6, f0=170, f1=54, tau=0.105):
    """Kick: gerechneter Körper plus echte Fußtrommel."""
    a = I.spiele_eins(T, S, [I.grosse_trommel((start, i), f0, f1, tau, 0.34, 0.6, 2.4) for i in range(3)], (start, 'a'), 0, 24, 1.5, 4)
    b = I.wirbel(T, S, kit, 36, (start, 'b'), 0, 0.2, zeit_ms=1.5)
    return a + b / (np.max(np.abs(b)) + 1e-9) * np.max(np.abs(a)) * kit_pegel


def spur_snare(T, S, start, kit=16, klatsch=0.0):
    x = I.wirbel(T, S, kit, 38, (start, 's'), 0.05, 0.7, dyn=34)
    y = I.wirbel(T, [(t, v) for t, v in S if v > 85], 8, 40, (start, 's2'), -0.05, 0.6)
    x = x / (np.max(np.abs(x)) + 1e-9) + 0.45 * y / (np.max(np.abs(y)) + 1e-9)
    if klatsch:
        k = I.spiele_eins(T, [(t, v) for t, v in S if v > 95], [I.klatscher((start, 'kl', i)) for i in range(5)], (start, 'k'), 0.0)
        x += klatsch * k / (np.max(np.abs(k)) + 1e-9)
    return x


def spur_holz(T, S, start):
    """Das „Bonk“ des Spiels als Rhythmusinstrument: gestimmte Holzklänge. S: (Schlag, Anschlag, Tonhöhe)"""
    y, r = T.leer(False), zufall(start)
    for i, (t, v, h) in enumerate(S):
        f = I.f_von(h)
        k = moden(0.18, [(f, 1, 0.026), (f * 2.42, 0.55, 0.013), (f * 4.1, 0.3, 0.007), (f * 6.3, 0.16, 0.004)], i) * (v / 127) ** 1.6
        I.drauf(y, k, T.p(t) + r.normal(0, 0.003))
    return y


# =====================================================================================================
#  RUNDE
# =====================================================================================================
def r_schlagmuster():
    """Trommelstimmen je Abschnitt; Listen (Schlag, Anschlag)."""
    S = {k: [] for k in ('kick', 'snare', 'hut', 'offen', 'ride', 'crash', 'tom_h', 'tom_m', 'tom_t', 'taiko', 'klatsch')}
    R = K.R_RUMMS
    for t in range(56):
        b, nr = t * 4, t + 1
        d = lambda **kw: [S[k].extend((b + x, v) for x, v in L) for k, L in kw.items()]
        if nr in (1, 9, 17, 25, 41, 49, 53):
            d(crash=[(0, 112)])
        if nr in R:                                        # Ta-RUMMS und danach ein kleiner Übergang
            d(kick=[(0, 112), (2, 126)], tom_h=[(1.5, 112)], tom_t=[(2, 124)], taiko=[(1.5, 96), (2, 124)], crash=[(2, 100)], snare=[(1, 104)], hut=[(0, 100), (0.5, 84), (1, 100)])
            if nr % 8 == 0:                                # großer Übergang am Ende eines Abschnitts
                d(snare=[(3, 98), (3.25, 84), (3.5, 108)], tom_h=[(2.75, 92)], tom_m=[(3.25, 100)], tom_t=[(3.75, 116)], kick=[(3.5, 104)])
            else:
                d(snare=[(3, 112), (3.75, 78)], kick=[(3.5, 98)], hut=[(3, 96), (3.5, 86)])
            continue
        if 17 <= nr <= 32:                                 # B: halbes Tempo, offener
            d(kick=[(0, 116), (1.5, 84)] + ([(3.5, 92)] if t % 2 else []), snare=[(2, 116), (3.75, 52)], ride=[(x, 92 if x % 1 == 0 else 66) for x in np.arange(0, 4, 0.5)])
            if nr >= 25:
                d(tom_t=[(3, 78), (3.5, 92)], kick=[(2.75, 72)])
            if nr == 31:
                d(snare=[(2 + x, 60 + 14 * x) for x in np.arange(0.25, 2, 0.25)])
        elif 33 <= nr <= 40:                               # C: Trommelgroove auf Toms und Taiko
            d(kick=[(x, 118 if x % 2 == 0 else 106) for x in (0, 1, 2, 3)], tom_t=[(0, 112), (1.5, 106), (2.5, 104)], tom_m=[(0.75, 74), (2, 88), (3.25, 84)],
              tom_h=[(1.25, 68), (3.5, 94), (3.75, 82)], taiko=[(0, 112), (2.5, 100)], klatsch=[(1, 112), (3, 116)], hut=[(x, 80 if x % 1 else 58) for x in np.arange(0, 4, 0.5)])
        elif nr >= 49:                                     # D: durchlaufend, alles auf
            d(kick=[(x, 122) for x in (0, 1, 2, 3)] + [(2.5, 92)], snare=[(1, 122), (3, 124), (1.75, 58), (2.25, 54), (3.75, 66)],
              hut=[(x, 100 if x % 1 == 0 else 76 if x % 0.5 == 0 else 54) for x in np.arange(0, 4, 0.25)], taiko=[(0, 104), (1.5, 98), (3, 104)])
            if nr == 56:
                d(snare=[(x, 70 + 14 * x) for x in np.arange(0.25, 4, 0.25) if x not in (1, 3)], crash=[(0, 100), (1.5, 104), (3, 110)], tom_t=[(0, 116), (1.5, 118), (3, 120)])
        else:                                              # A: treibend, Betonung 3+3+2
            d(kick=[(0, 120), (1.5, 108)] + ([(2.5, 104)] if t % 2 == 0 else [(2, 98), (3.5, 88)]), snare=[(1, 116), (3, 118), (1.75, 46), (2.75, 50)],
              hut=[(x, 98 if x % 1 == 0 else 78) for x in np.arange(0, 3.5, 0.5)], offen=[(3.5, 86)])
            if nr > 40:
                d(hut=[(x, 48) for x in np.arange(0.25, 4, 0.5)], taiko=[(0, 92), (1.5, 86)])
    return {k: sorted(v) for k, v in S.items()}


R_TAKT = (132, 224, 4.0)


def runde_grund():
    """Bass, zwei Gitarren, Marimba, Zupfstreicher, Handpercussion und das Motiv zart auf dem Glockenspiel."""
    T, S, P = I.Takt(*R_TAKT), r_schlagmuster(), None
    R = K.R_RUMMS
    ta, rumms = rumms_schlaege(R)
    P = Pult(T)
    duck = I.ducken(T, [t for t, v in S['kick'] if v > 95], 3.0, 0.075)
    bass = I.zupfe(T, I.mensch(K.r_bass(), 'bass', 4, 4, 2, T.bpm), 'pick', 0.045, (500, 5200), 22)
    bass = verdichte(bass, -20, 3.2, 0.012, 0.12)
    bass = bass / np.max(np.abs(bass))
    bass = 0.72 * bass + 0.40 * band(saettige(bass, 3.4), 500, 3600, 1)          # Obertöne: auf dem Handy ist nur das zu hören
    P.dazu(bass, -24.6, 0, hp=38, huell=duck, eq=((72, 1.5, 0.9), (230, -4.0, 0.8), (1100, 3.0, 0.8)))
    for s_, p in (('gl', -0.82), ('gr', 0.82)):                                   # zwei echte Durchgänge, hart links und rechts
        g = I.schrammel(T, K.r_gitarre(), s_, hell=(2600, 15000))
        P.dazu(verdichte(g, -24, 2.4, 0.008, 0.09), -29.8, p, hp=200, klein=0.16, gross=0.03, eq=((330, -5.0, 0.8),), regal=(2800, 5.0))
    P.dazu(sf(T, I.mensch(K.r_marimba(), 'marimba', 5, 6, 0, T.bpm), 'marimba', 'ma', zeit_ms=0, vel=0), -29.6, -0.32, hp=200, klein=0.18, gross=0.06, breite=0.8,
           eq=((330, -2.0, 0.9), (1500, 3.0, 0.8)), regal=(3000, 4.0))
    P.dazu(sf(T, K.r_zupf(), 'zupf', 'zu', ausdruck=False, zeit_ms=8), -32.5, 0.42, hp=220, klein=0.15, gross=0.12, regal=(2500, 5.0))
    shaker = [(t * 0.25, (96, 52, 78, 56)[t % 4] - (14 if 64 <= t * 0.25 < 128 else 0)) for t in range(896) if not (128 <= t * 0.25 < 160 and t % 2)]
    P.dazu(I.spiele_eins(T, shaker, [I.rassel(('sh', i)) for i in range(7)], 'sh', 0.5, 26, 3), -37.5, klein=0.1)
    tamb = [(t * 4 + x, 96) for t in range(56) for x in (1, 3) if not 17 <= t + 1 <= 32 and t + 1 not in R]
    P.dazu(I.spiele_eins(T, tamb, [I.schellen(('sc', i)) for i in range(5)], 'tb', -0.45, 26, 5), -37.5, klein=0.16)
    holz = [(t * 4 + x, v, h) for t in range(56) for x, v, h in ((0.75, 84, 74), (1.5, 100, 69), (3.25, 78, 74), (3.5, 96, 81)) if t % 4 in (1, 3) and t + 1 not in R and not 17 <= t + 1 <= 32]
    P.dazu(spur_holz(T, holz, 'hz'), -34.5, 0.25, klein=0.3, gross=0.05)
    # Ta-RUMMS mit großer Trommel, damit die Antwort auch ohne Schlagzeug kommt
    lt = I.spiele_eins(T, ta, [I.grosse_trommel('ta', 230, 120, 0.07, 0.24, 0.5)], 'lt', -0.1) * 0.7 + I.spiele_eins(T, rumms, [I.grosse_trommel('ru', 165, 62, 0.18, 0.6, 0.6, 3.0)], 'lr', 0)
    P.dazu(lt, -27.5, klein=0.25, gross=0.12, eq=((900, 4.0, 0.7),))
    # das Motiv zart auf dem Glockenspiel und gezupft: schon die ersten Minuten haben eine Melodie
    zart = im(K.r_melodie(), 1, 16) + im(K.r_melodie(), 41, 48)
    P.dazu(sf(T, ht(zart, 0, -22), 'glocken', 'gz', zeit_ms=6), -35.0, 0.2, tp=8000, klein=0.1, gross=0.3)
    g = I.zupfe(T, I.mensch(ht(zart, -12, 2), 'zg', 7, 6, 3, T.bpm), 'nylon', 0.09, (2200, 12000), 20)
    P.dazu(g, -31.5, -0.12, hp=200, klein=0.18, gross=0.12, regal=(2500, 4.0))
    lyrisch = im(K.r_melodie(), 17, 32)
    P.dazu(sf(T, ht(lyrisch, -12, -12), 'mandoline', 'zm', zeit_ms=6), -33.5, -0.1, hp=200, klein=0.15, gross=0.18)
    P.dazu(sf(T, akkordnoten(K.r_flaeche(), 62), 'bratschen', 'fl', schwell=0.15), -36.5, hp=230, tp=6000, gross=0.25)
    return P.fertig()


def runde_schlagzeug():
    T, S, P = I.Takt(*R_TAKT), r_schlagmuster(), None
    P = Pult(T)
    P.dazu(spur_kick(T, S['kick'], 'rk'), -25.8, hp=34, eq=((64, 0.5, 1.0), (115, 2.0, 1.1), (320, -4.0, 0.9), (3600, 5.0, 0.8)), klein=0.03)
    P.dazu(spur_snare(T, S['snare'], 'rs', klatsch=0.35), -26.0, hp=140, klein=0.24, gross=0.06, eq=((210, 2.0, 1.0), (5200, 3.0, 0.7)))
    h = I.wirbel(T, S['hut'], 16, 42, 'rh', 0.32, 0.4, 30, zeit_ms=3, abschnitt=0.09) + I.wirbel(T, S['offen'], 16, 46, 'ro', 0.32, 0.4, 30, abschnitt=0.22) * 0.8
    P.dazu(h, -35.0, hp=700, klein=0.08)
    P.dazu(I.wirbel(T, S['ride'], 16, 51, 'ri', -0.3, 0.5, 30, abschnitt=0.9), -36.5, hp=600, klein=0.08)
    P.dazu(I.wirbel(T, S['crash'], 16, 49, 'rc', -0.2, 0.9, 26, dauer=2.4) + I.wirbel(T, [(t, v - 14) for t, v in S['crash'][1::2]], 0, 57, 'rc2', 0.35, 0.9, 26, dauer=2.4) * 0.7,
           -33.5, hp=400, gross=0.05)
    toms = I.wirbel(T, S['tom_h'], 16, 48, 'th', -0.35, 0.4, 28) + I.wirbel(T, S['tom_m'], 16, 45, 'tm', 0.1, 0.4, 28) + I.wirbel(T, S['tom_t'], 16, 41, 'tt', 0.4, 0.4, 28) * 1.1
    toms = toms / np.max(np.abs(toms)) + 0.5 * I.spiele_eins(T, S['tom_t'], [I.grosse_trommel(('tomk', i), 200, 84, 0.11, 0.32, 0.35, 2.4) for i in range(3)], 'ttk', 0.3)
    P.dazu(toms, -28.0, hp=65, klein=0.2, gross=0.08, eq=((400, -2.5, 0.9), (2600, 3.0, 0.7)))
    P.dazu(sf(T, [(t, 0.8, 38 if t % 4 != 1.5 else 45, v) for t, v in S['taiko']], 'taiko', 'tk', zeit_ms=3), -30.0, breite=0.9, hp=45, klein=0.1, gross=0.12, eq=((900, 5.0, 0.6),))
    P.dazu(I.spiele_eins(T, S['klatsch'], [I.klatscher(('gk', i), 9) for i in range(6)], 'gk', 0, 20, 5), -29.5, klein=0.3, gross=0.1)
    x = P.fertig()
    return 0.7 * x + 0.3 * verdichte(x, -26, 4.0, 0.006, 0.12, 6.0)                 # etwas Zusammenhalt, Anschläge bleiben


def runde_melodie():
    T = I.Takt(*R_TAKT)
    P = Pult(T)
    A1, A2, B1, B2, C, AS, D = (K.N(K.R_A1, 1, 92), K.N(K.R_A2, 9, 96), K.N(K.R_B1, 17, 84), K.N(K.R_B2, 25, 90), K.N(K.R_C, 33, 94), K.N(K.R_A1S, 41, 98), K.N(K.R_D, 49, 102))
    # Pfeife führt das Thema, Okarina und zwei gezupfte Gitarren verdoppeln sie
    fuehrt = kuerzer(A1 + A2) + kuerzer(ht(im(B2, 28, 32), 0, -10)) + kuerzer(C) + kuerzer(AS)
    P.dazu(I.pfeife(T, fuehrt, 'rp', ober=(0.24, 0.10), luft=0.12), -26.6, 0.06, hp=420, klein=0.10, gross=0.20, eq=((2600, 2.5, 0.8),))
    P.dazu(sf(T, fuehrt, 'okarina', 'ok', zeit_ms=6), -31.5, 0.0, hp=420, klein=0.1, gross=0.15)
    for s_, p in (('m1', -0.4), ('m2', 0.36)):
        g = I.zupfe(T, I.mensch(ht(A1 + A2, -12, 12) + ht(AS, -12, 14) + ht(C, -12, 8), s_, 7, 6, 3, T.bpm), 'stahl', 0.09, (2600, 14000), 20)
        P.dazu(verdichte(g, -22, 2.5), -30.6, p, hp=220, klein=0.16, gross=0.08, eq=((2800, 3.0, 0.8),), regal=(4000, 3.0))
    # Geigen: weiter Bogen im B-Teil, ab A2 mit im Thema
    P.dazu(sf(T, B1 + B2, 'geigen', 'g1', bindung=0.06, zeit_ms=9), -24.8, -0.28, hp=230, gross=0.24, klein=0.05, regal=(2600, 4.0))
    P.dazu(sf(T, ht(A2, 0, -10) + ht(AS, 0, -4) + D, 'geigen_schnell', 'g3', bindung=0.04, zeit_ms=8), -26.8, -0.28, hp=230, gross=0.22, klein=0.05, regal=(2600, 4.0))
    P.dazu(sf(T, ht(B1 + B2 + D, -12, -6), 'celli', 'c1', bindung=0.06, zeit_ms=10), -28.5, 0.3, hp=150, gross=0.2, klein=0.05, regal=(1800, 4.0))
    P.dazu(sf(T, ht(B1 + B2, 0, -10), 'floete', 'f1', bindung=0.04), -30.0, 0.2, hp=300, gross=0.25)
    # Trompete im letzten Thema und im Höhepunkt
    P.dazu(sf(T, ht(kuerzer(AS + D), 0, 6), 'trompete', 't1', zeit_ms=6, hell=(1500, 11000)), -28.2, 0.14, hp=250, gross=0.2, klein=0.08)
    # Xylofon und Glockenspiel setzen Lichter
    P.dazu(sf(T, ht(C, 0, 6), 'xylo', 'x1', zeit_ms=4), -30.0, -0.25, hp=300, klein=0.15, gross=0.12, regal=(3000, 4.0))
    P.dazu(sf(T, ht([x for x in A2 + AS + D if x[1] >= 1], 12, -22), 'glocken', 'gl', zeit_ms=5), -35.0, 0.3, tp=11000, gross=0.25)
    return P.fertig() * verlauf(T, (1, 1.0), (48, 1.0), (49, 2.5), (57, 2.5), (57.1, 1.0))[:, None]


def runde_orchester():
    T = I.Takt(*R_TAKT)
    P = Pult(T)
    st = K.r_streicher()
    P.dazu(strich(T, st, 'kurz_mitte', 'k1', lang=0.13), -28.6, 0.22, hp=170, klein=0.14, gross=0.12, regal=(2400, 4.0))
    P.dazu(strich(T, [x for x in ht(st, 12, -12) if x[0] % 0.5 == 0], 'kurz_hoch', 'k0', lang=0.12), -32.0, -0.35, hp=250, klein=0.14, gross=0.14, regal=(2600, 3.0))
    P.dazu(strich(T, [(b, d, q - 12, v) for b, d, q, v in st if b % 0.5 == 0], 'kurz_tief', 'k2', lang=0.17), -29.6, 0.4, hp=85, klein=0.12, gross=0.10, eq=((260, -2.0, 0.9),), regal=(1500, 5.0))
    riff = K.N(K.R_RIFF, 33, 108)
    P.dazu(sf(T, ht(riff, 12, 6) + ht(riff, 0, 0), 'posaune', 'p1', zeit_ms=5, hell=(1100, 9000)), -28.0, 0.3, hp=75, klein=0.1, gross=0.12, eq=((280, -2.0, 0.8),), regal=(1800, 4.0))
    P.dazu(strich(T, ht(riff, 12, 4), 'kurz_tief', 'k3', lang=0.2), -29.0, 0.35, hp=80, klein=0.12, gross=0.08, regal=(1500, 5.0))
    P.dazu(sf(T, K.N(K.R_HORN, 1, 92), 'horn', 'h1', bindung=0.05, zeit_ms=10, schwell=0.3), -28.6, -0.3, hp=150, gross=0.26, klein=0.06, regal=(1500, 5.0))
    P.dazu(sf(T, akkordnoten(K.r_flaeche(), lambda b: 60 if b < 64 else 78 if b < 196 else 96), 'geigen2', 'fs', schwell=0.2, zeit_ms=12), -33.0, -0.1, hp=230, gross=0.24, regal=(2400, 5.0))
    chor = [x for x in K.r_flaeche(False) if 32 <= x[0] < 64 or x[0] >= 96]
    P.dazu(sf(T, akkordnoten(chor, lambda b: 72 if b < 192 else 104), 'chor', 'ch', zeit_ms=14), -30.0, hp=230, gross=0.3, breite=1.1, regal=(2000, 5.0))
    P.dazu(sf(T, K.r_rumms_akkord(), 'horn', 'h3', zeit_ms=6), -27.0, -0.15, hp=150, gross=0.24, klein=0.08, regal=(1500, 5.0))
    # tiefes Blech: Ta-RUMMS und lange Grundtöne im Höhepunkt
    tb = K.r_rumms(0)
    lang = [(b, d, K.grundton(a) + (12 if K.grundton(a) < 34 else 0), 108) for b, d, a in K.R_AKK if 192 <= b < 220] + [(220, 1.4, 45, 116), (221.5, 1.4, 47, 116), (223, 0.9, 49, 120)]
    P.dazu(sf(T, tb + ht(tb, 12, -4) + lang, 'posaune', 'p2', zeit_ms=6, hell=(1000, 8500)), -28.4, 0.25, hp=60, gross=0.18, klein=0.1, eq=((260, -2.0, 0.8),), regal=(1600, 5.0))
    P.dazu(sf(T, tb + [(b, d, q - 12 if q >= 40 else q, v) for b, d, q, v in lang], 'tuba', 'tu', zeit_ms=7), -31.5, 0.05, hp=45, gross=0.14)
    pk = [(b, 0.8, q if q >= 40 else q + 12, v) for b, d, q, v in tb] + [(b, 0.8, q, v) for b, d, q, v in lang]
    wi = [(x, 0.2, 45, 40 + 78 * (x - 124) / 4) for x in np.arange(124, 128, 0.125)] + [(x, 0.2, 45, 46 + 78 * (x - 190) / 2) for x in np.arange(190, 192, 0.125)] + [(x, 0.2, 45, 50 + 70 * (x - 220) / 4) for x in np.arange(220, 224, 0.125)]
    P.dazu(sf(T, pk + wi, 'pauke', 'pk', zeit_ms=4), -30.5, -0.12, hp=55, gross=0.2, breite=0.8, eq=((700, 4.0, 0.7),))
    # Fanfaren in den Lücken, Beckenwirbel vor neuen Abschnitten
    fan = (K.N('r:4 | r:4 | r:4 | r:2.5 A4:0.25 A4:0.25 D5:0.5 A4:0.5 | r:4 | r:4 | r:4 | r:2.5 E5:0.25 E5:0.25 A5:0.5 E5:0.5', 9, 104)
           + K.N('r:2.5 A4:0.25 A4:0.25 D5:0.5 F5:0.5', 44, 106) + K.N('r:2.5 A4:0.25 A4:0.25 D5:0.5 F5:0.5', 48, 112))
    P.dazu(sf(T, fan + ht(K.N(K.R_D, 49, 100), -12, 4), 'trompete', 't2', zeit_ms=5, hell=(1500, 11000)), -30.8, 0.2, hp=220, gross=0.22, klein=0.1)
    P.dazu(sf(T, ht(im(K.r_melodie(), 49, 56), -12, 8), 'horn', 'h2', bindung=0.05), -30.0, -0.35, hp=150, gross=0.25, regal=(1500, 5.0))
    P.dazu(sf(T, [(t - 3.4, 3.4, 60, 96) for t in (32, 64, 96, 160, 192, 224)], 'becken', 'bs', zeit_ms=0, vel=0), -37.0, hp=600, gross=0.05)
    P.dazu(sf(T, [((t - 1) * 4, 3, 62 if K.akk_bei(K.R_AKK, (t - 1) * 4) != 'A' else 64, 96) for t in range(49, 57)], 'roehren', 'rg', zeit_ms=4), -35.0, -0.4, gross=0.3)
    return P.fertig() * verlauf(T, (1, 0), (16.8, 0), (17.2, -1.8), (32.5, -1.8), (33, 0), (48, 0), (49.2, -2.4), (57, -2.4), (57.1, 0))[:, None]


# =====================================================================================================
#  BOSS
# =====================================================================================================
B_TAKT = (144, 128, 4.0)


def b_schlagmuster():
    S = {k: [] for k in ('kick', 'snare', 'hut', 'crash', 'tom_h', 'tom_t', 'taiko', 'taiko2', 'amboss')}
    for t in range(32):
        b, nr = t * 4, t + 1
        d = lambda **kw: [S[k].extend((b + x, v) for x, v in L) for k, L in kw.items()]
        if nr in (1, 9, 17, 25, 29):
            d(crash=[(0, 118)])
        if nr in K.B_RUMMS:
            d(kick=[(0, 118), (1.5, 104), (2, 126)], tom_h=[(1.5, 110)], tom_t=[(2, 126)], taiko=[(0, 112), (1.5, 112), (2, 126)], crash=[(2, 108)], snare=[(1, 108)])
            if nr % 8 == 0:
                d(snare=[(3, 96), (3.25, 90), (3.5, 108), (3.75, 116)], tom_t=[(3, 100), (3.5, 112)], tom_h=[(2.75, 90), (3.25, 104)], taiko2=[(3, 104), (3.25, 96), (3.5, 110), (3.75, 116)])
            else:
                d(tom_t=[(3, 100), (3.5, 110)], tom_h=[(3.25, 92), (3.75, 100)], taiko2=[(3, 100), (3.5, 108)])
            continue
        d(taiko=[(0, 120), (1.5, 108), (3, 112)], taiko2=[(0.5, 64), (1, 78), (2, 88), (2.5, 74), (3.5, 82), (3.75, 60)])
        if 9 <= nr <= 16:                                  # Mittelteil: nur Trommeln und Anschleichen
            d(kick=[(0, 118), (3, 96)], hut=[(x, 70 if x % 1 else 50) for x in np.arange(0, 4, 0.5)], amboss=[(2, 96)] if nr % 2 == 0 else [])
            if nr >= 13:
                d(snare=[(x, 44 + (nr - 13) * 12 + (12 if x % 1 == 0 else 0)) for x in np.arange(0, 4, 0.5)])
        else:
            d(kick=[(0, 122), (1, 100), (1.5, 108), (2, 112), (3, 118)], snare=[(1, 116), (3, 120), (2.75, 60), (3.75, 70)], hut=[(x, 94 if x % 1 == 0 else 68) for x in np.arange(0, 4, 0.5)])
            if nr >= 17:
                d(tom_t=[(2.5, 90), (3.5, 96)], amboss=[(2, 100)])
            if nr >= 31:
                d(snare=[(x, 66 + 12 * x + (nr - 31) * 8) for x in np.arange(0, 4, 0.25) if x not in (1, 3)])
    return {k: sorted(v) for k, v in S.items()}


def boss_grund():
    """Bohrende Bassfigur, Trommeln, tiefes Blech mit dem dunklen Motiv."""
    T, S = I.Takt(*B_TAKT), b_schlagmuster()
    P = Pult(T)
    duck = I.ducken(T, [t for t, v in S['kick'] if v > 95], 3.0, 0.07)
    ost = K.b_ostinato()
    bass = I.zupfe(T, I.mensch(ost, 'bb', 4, 4, 1, T.bpm), 'pick', 0.035, (600, 6500), 20)
    bass = verdichte(bass, -20, 3.5, 0.008, 0.1)
    bass /= np.max(np.abs(bass))
    P.dazu(0.6 * bass + 0.55 * band(saettige(bass, 5.0), 450, 4200, 1), -25.2, 0, hp=40, huell=duck, eq=((230, -3.5, 0.8), (1300, 3.0, 0.8)))
    P.dazu(strich(T, ht(ost, 12, 0), 'kurz_tief', 'bk1', lang=0.15, biss=0.8), -27.0, 0.3, hp=90, klein=0.14, gross=0.1, eq=((280, -2.0, 0.8),), regal=(1500, 6.0))
    P.dazu(strich(T, ht(ost, 24, -8), 'kurz_mitte', 'bk2', lang=0.12, biss=0.7), -28.5, -0.3, hp=150, klein=0.14, gross=0.12, regal=(2200, 5.0))
    P.dazu(spur_kick(T, S['kick'], 'bki', f0=160, f1=52), -26.4, hp=36, eq=((115, 2.0, 1.1), (320, -4.0, 0.9), (3400, 5.0, 0.8)), klein=0.04)
    P.dazu(spur_snare(T, S['snare'], 'bsn'), -28.0, hp=150, klein=0.22, gross=0.12, eq=((5000, 3.0, 0.7),))
    P.dazu(sf(T, [(t, 0.8, 36 if t % 4 != 1.5 else 41, v) for t, v in S['taiko']], 'taiko', 'bt', zeit_ms=3), -26.8, breite=1.0, hp=42, klein=0.12, gross=0.16, eq=((160, 2.0, 0.8), (1000, 7.0, 0.6)))
    P.dazu(sf(T, [(t, 0.4, 48, v) for t, v in S['taiko2']], 'taiko', 'bt2', zeit_ms=4), -30.5, -0.35, hp=80, klein=0.14, gross=0.14, eq=((1300, 7.0, 0.6),))
    toms = I.wirbel(T, S['tom_h'], 16, 48, 'bth', -0.35, 0.4, 28) + I.wirbel(T, S['tom_t'], 16, 41, 'btt', 0.35, 0.4, 28)
    P.dazu(toms, -29.0, hp=65, klein=0.2, gross=0.1, eq=((400, -2.5, 0.9), (2600, 4.0, 0.7)))
    P.dazu(I.wirbel(T, S['hut'], 16, 42, 'bh', 0.3, 0.4, 30, zeit_ms=3, abschnitt=0.08), -36.0, hp=800, klein=0.06)
    P.dazu(I.wirbel(T, S['crash'], 48, 49, 'bc', -0.15, 1.0, 26, dauer=2.8) + 0.7 * I.wirbel(T, S['crash'], 16, 57, 'bc2', 0.3, 0.9, 26, dauer=2.4), -33.5, hp=350, gross=0.08)
    blech = K.N(K.B_BLECH, 1, 108)
    P.dazu(sf(T, blech, 'posaune', 'bp', zeit_ms=6, hell=(1100, 9000)), -26.6, 0.2, hp=80, gross=0.18, klein=0.1, eq=((280, -2.0, 0.8),), regal=(1700, 5.0))
    P.dazu(sf(T, ht(blech, 12, -6), 'horn', 'bho', zeit_ms=8), -27.6, -0.3, hp=140, gross=0.24, klein=0.06, regal=(1500, 5.0))
    P.dazu(sf(T, ht(blech, 0, -8), 'celli', 'bce', zeit_ms=8), -29.5, 0.35, hp=100, gross=0.14, regal=(1700, 5.0))
    P.dazu(sf(T, akkordnoten(K.b_flaeche(), lambda b: 78 if b < 64 else 96), 'trem', 'btr', schwell=0.2, zeit_ms=10), -31.5, -0.15, hp=250, gross=0.22, regal=(2400, 4.0))
    tb = [((nr - 1) * 4 + 1.5, 0.45, (45 if g == 'D' else 40), 112) for nr, g in K.B_RUMMS.items()] + [((nr - 1) * 4 + 2, 1.4, {'D': 38, 'A': 33}[g], 126) for nr, g in K.B_RUMMS.items()]
    P.dazu(sf(T, tb + ht(tb, 12, -4), 'posaune', 'bp2', zeit_ms=5, hell=(1000, 9000)), -26.6, -0.1, hp=60, gross=0.2, klein=0.1, regal=(1600, 5.0))
    pauke = [(b, 0.6, q + 12 if q < 40 else q, v) for b, d, q, v in tb] + [(t * 4 + x, 0.4, {2: 38 + 12, 9: 45, 7: 43, 3: 51, 10: 46, 0: 48}.get(K.AKK[K.akk_bei(K.B_AKK, t * 4 + x)][0], 45), v)
                                                                       for t in range(32) if t + 1 not in K.B_RUMMS for x, v in ((0, 112), (1.5, 100), (3, 104))]
    P.dazu(sf(T, pauke, 'pauke', 'bpk', zeit_ms=4), -30.5, -0.12, hp=60, gross=0.18, breite=0.8, eq=((700, 5.0, 0.7),))
    return P.fertig()


def boss_finale():
    """Zusatzebene für den Endboss: Chor mit dem Motiv, hohe Geigen, Glocken, Trompeten, Amboss."""
    T, S = I.Takt(*B_TAKT), b_schlagmuster()
    P = Pult(T)
    chor = K.N(K.B_CHOR, 1, 108)
    P.dazu(sf(T, chor, 'chor', 'bch', zeit_ms=12), -26.4, 0.0, hp=250, gross=0.32, breite=1.2, regal=(2000, 5.0))
    P.dazu(sf(T, ht(chor, -12, -4), 'chor', 'bch2', zeit_ms=12), -29.0, 0.0, hp=180, gross=0.3, breite=1.2, regal=(1800, 5.0))
    P.dazu(strich(T, K.b_geigen(), 'kurz_hoch', 'bg', lang=0.11, biss=0.6), -29.0, -0.3, hp=300, klein=0.14, gross=0.16, regal=(3000, 3.0))
    P.dazu(sf(T, ht(im(chor, 17, 32), 0, -4), 'trompete', 'btp', zeit_ms=6, hell=(1500, 11000)), -29.0, 0.2, hp=250, gross=0.24, klein=0.08)
    P.dazu(sf(T, [((t - 1) * 4, 3.5, 62 + {2: 0, 3: 1, 9: -5, 7: 5, 10: -4, 0: -2}[K.AKK[K.akk_bei(K.B_AKK, (t - 1) * 4)][0]], 104) for t in range(1, 33, 2)], 'roehren', 'br', zeit_ms=5), -32.0, -0.35, gross=0.35)
    am = T.leer(False)
    r = zufall('amboss')
    for i, (t, v) in enumerate(S['amboss'] + [((nr - 1) * 4 + 2, 118) for nr in K.B_RUMMS]):
        k = moden(0.9, [(1130, 1, 0.16), (1840, 0.8, 0.22), (2710, 0.7, 0.14), (3950, 0.6, 0.10), (5480, 0.45, 0.07), (7300, 0.3, 0.04)], ('am', i % 3), 0.01) * (v / 127) ** 1.5
        I.drauf(am, k, T.p(t) + r.normal(0, 0.003))
    P.dazu(am, -33.0, 0.4, hp=600, klein=0.2, gross=0.25)
    P.dazu(sf(T, [(t - 3.0, 3.0, 60, 100) for t in (32, 64, 96, 128)], 'becken', 'bbs', zeit_ms=0, vel=0), -34.0, hp=500, gross=0.08)
    return P.fertig()


# =====================================================================================================
#  TITEL
# =====================================================================================================
T_TAKT = (104, 128, 4.0)


def titel_alles():
    T = I.Takt(*T_TAKT)
    P = Pult(T)
    sw = lambda n: I.schwung(n, 0.565)
    P.dazu(I.zupfe(T, I.mensch(sw(K.t_picking()), 'tp', 6, 6, 0, T.bpm), 'nylon', 0.12, (2400, 13000), 22), -26.4, -0.22, hp=95, klein=0.2, gross=0.08, eq=((220, -3.0, 0.8),), regal=(2600, 4.0))
    bass = verdichte(I.zupfe(T, I.mensch(sw(K.t_bass()), 'tb', 5, 5, 4, T.bpm), 'finger', 0.06, (500, 4200), 20), -20, 3.0, 0.012, 0.12)
    bass /= np.max(np.abs(bass))
    P.dazu(0.75 * bass + 0.35 * band(saettige(bass, 3.0), 450, 3000, 1), -26.0, 0.0, hp=40, eq=((230, -2.5, 0.8), (1000, 2.5, 0.8)))
    for s_, p in (('t1', -0.75), ('t2', 0.75)):
        g = I.schrammel(T, sw(K.t_gitarre()), s_, hell=(2600, 15000))
        P.dazu(verdichte(g, -26, 2.2, 0.008, 0.09), -32.6, p, hp=220, klein=0.18, gross=0.04, eq=((330, -4.0, 0.8),), regal=(2800, 4.0))
    mel = K.t_melodie()
    lied = im(mel, 1, 16) + im(mel, 25, 32)
    P.dazu(I.pfeife(T, kuerzer(sw(lied)), 'tpf', ober=(0.16, 0.06), luft=0.13, vib=0.009), -25.6, 0.08, hp=420, klein=0.08, gross=0.24, eq=((2600, 2.0, 0.8),))
    P.dazu(sf(T, ht(kuerzer(sw(im(mel, 9, 16) + im(mel, 25, 32))), 0, -16), 'floete', 'tfl', zeit_ms=8), -32.0, -0.12, hp=350, gross=0.24)
    P.dazu(sf(T, sw(K.t_zweite()), 'geigen_schnell', 'tz', zeit_ms=9, bindung=0.03), -30.8, -0.3, hp=230, gross=0.26, regal=(2600, 3.0))
    B = im(mel, 17, 24)
    P.dazu(sf(T, ht(B, 0, 6), 'geigen', 'tg', zeit_ms=10, bindung=0.06), -27.2, -0.25, hp=230, gross=0.28, regal=(2600, 4.0))
    P.dazu(sf(T, ht(B, -12, 2), 'celli', 'tc', zeit_ms=10, bindung=0.06), -29.2, 0.28, hp=130, gross=0.24, regal=(1700, 4.0))
    P.dazu(sf(T, ht(kuerzer(B), 12, -20), 'floete', 'tf2', zeit_ms=10), -33.0, 0.15, hp=400, gross=0.3)
    P.dazu(sf(T, sw(ht(K.N(K.T_ECHO, 1, 84), 0, 0)), 'glocken', 'tge', zeit_ms=6), -30.8, 0.34, tp=11000, klein=0.08, gross=0.3)
    # Harfe perlt durch den Mittelteil
    harfe = []
    for t in range(16, 24):
        L = K.lage(K.akk_bei(K.T_AKK, t * 4), 57, 81)
        for j, i in enumerate((0, 1, 2, 3, 4, 5, 6, 5)):
            harfe.append((t * 4 + j * 0.5, 0.9, L[min(i, len(L) - 1)], 70 + (10 if j == 0 else 0)))
    P.dazu(sf(T, sw(harfe), 'harfe', 'tha', zeit_ms=6), -29.6, 0.3, hp=180, gross=0.24, regal=(2600, 4.0))
    P.dazu(sf(T, akkordnoten([x for x in K.t_flaeche() if x[0] >= 32], lambda b: 62 if b < 64 else 74), 'bratschen', 'tfa', zeit_ms=14, schwell=0.2), -34.0, 0.1, hp=230, gross=0.28, regal=(2200, 4.0))
    # Mandoline mit Nachschlägen im letzten Durchgang
    uk = [(t * 4 + x, 0.25, q, 84 - 5 * i) for t in list(range(8, 16)) + list(range(24, 32)) for x in (0.5, 1.5, 2.5, 3.5) for i, q in enumerate(K.lage(K.akk_bei(K.T_AKK, t * 4 + x), 66, 78)[:3])]
    P.dazu(sf(T, sw(uk), 'mandoline', 'tuk', zeit_ms=6), -33.6, 0.5, hp=300, klein=0.2, gross=0.06)
    # Percussion: Besen, Shaker, Schnipsen/Klatschen, große Trommel
    kick, besen, hut, kl, sh, holz = [], [], [], [], [], []
    for t in range(32):
        b, nr = t * 4, t + 1
        mitte = 17 <= nr <= 24
        if nr >= 3:
            sh += [(b + x, 88 if x % 1 == 0.5 else 62) for x in np.arange(0, 4, 0.5)]
        if nr >= 5 and not mitte:
            kick += [(b, 104), (b + 2, 92)] + ([(b + 1.5, 70)] if t % 2 else [])
            kl += [(b + 1, 96), (b + 3, 100)]
        if nr >= 9 and not mitte:
            besen += [(b + 1, 88), (b + 3, 92), (b + 2.5, 52), (b + 3.5, 58)]
            hut += [(b + x, 78 if x % 1 else 60) for x in np.arange(0, 4, 0.5)]
        if nr % 8 == 0 and nr < 32:
            besen += [(b + 3, 84), (b + 3.25, 70), (b + 3.5, 88), (b + 3.75, 94)]
            holz += [(b + 2.5, 90, 74), (b + 3, 100, 69), (b + 3.5, 110, 62)]
        if nr % 4 == 0 and not mitte:
            holz += [(b + 1.5, 92, 69), (b + 2, 116, 62)]
        if mitte:
            kick += [(b, 84)]
    P.dazu(spur_kick(T, sw(kick), 'tki', kit=40, kit_pegel=0.8, f0=140, f1=56, tau=0.09), -29.0, hp=40, eq=((300, -3.0, 0.9), (3000, 3.0, 0.8)), klein=0.06)
    P.dazu(I.wirbel(T, sw(besen), 40, 38, 'tbe', 0.1, 0.6, 28), -31.0, hp=180, klein=0.2, gross=0.05, regal=(4000, 2.0))
    P.dazu(I.wirbel(T, sw(hut), 40, 42, 'thu', 0.35, 0.5, 28, abschnitt=0.12), -37.0, hp=800, klein=0.08)
    P.dazu(I.spiele_eins(T, sw(kl), [I.klatscher(('tk', i), 4) for i in range(6)], 'tkl', -0.15, 24, 7), -32.0, hp=400, klein=0.3, gross=0.1)
    P.dazu(I.spiele_eins(T, sw(sh), [I.rassel(('ts', i)) for i in range(7)], 'tsh', -0.4, 24, 5), -36.5, klein=0.1)
    P.dazu(spur_holz(T, sw(holz), 'tho'), -30.5, 0.2, klein=0.3, gross=0.1)
    ta = [((t * 4 + 1.5), 84) for t in (7, 15, 31)]
    ru = [((t * 4 + 2.0), 104) for t in (7, 15, 31)]
    P.dazu(I.spiele_eins(T, ta, [I.grosse_trommel('tta', 220, 110, 0.07, 0.24, 0.4)], 'tta', -0.1) * 0.7 + I.spiele_eins(T, ru, [I.grosse_trommel('tru', 160, 60, 0.18, 0.6, 0.5, 2.6)], 'tru', 0), -28.0, klein=0.2, gross=0.12)
    return P.fertig()


# =====================================================================================================
#  SIEG und NIEDERLAGE
# =====================================================================================================
def sieg_alles():
    T = I.Takt(132, 20, 3.0)
    P = Pult(T)
    mel, unter, tief_ = K.N(K.S_MEL, 1, 110), K.N(K.S_UNTER, 1, 100), K.N(K.S_TIEF, 1, 108)
    schluss = [(16, 2.6)]                                                          # letzter Schlag: Takt 5
    P.dazu(sf(T, kuerzer(mel) + [(15.5, 0.4, 81, 104), (16, 2.6, 86, 120)], 'trompete', 'st', zeit_ms=5, hell=(1600, 12000)), -24.6, 0.12, hp=220, klein=0.1, gross=0.22)
    P.dazu(sf(T, kuerzer(unter) + [(16, 2.6, 78, 112), (16, 2.6, 69, 108)], 'trompete', 'st2', zeit_ms=6, hell=(1500, 11000)), -27.6, -0.2, hp=220, klein=0.1, gross=0.22)
    P.dazu(sf(T, ht(unter, -12, 0) + [(16, 2.6, 62, 112), (16, 2.6, 66, 108)], 'horn', 'sh', zeit_ms=7), -26.4, -0.35, hp=130, gross=0.26, regal=(1500, 5.0))
    P.dazu(sf(T, tief_ + [(15.5, 0.4, 45, 108), (16, 2.6, 38, 122), (16, 2.6, 50, 116)], 'posaune', 'sp', zeit_ms=5, hell=(1100, 9000)), -26.0, 0.3, hp=70, gross=0.18, klein=0.1, regal=(1700, 4.0))
    P.dazu(sf(T, ht(mel, 0, -4) + [(16, 2.6, 86, 112), (16, 2.6, 81, 108)], 'geigen_schnell', 'sg', zeit_ms=8), -27.0, -0.25, hp=230, gross=0.26, regal=(2600, 4.0))
    lauf = [(12 + i * 0.25, 0.4, q, 92 + i) for i, q in enumerate((74, 78, 81, 86, 78, 81, 86, 90, 81, 86, 90, 93, 86, 90))]
    P.dazu(sf(T, ht(mel, 0, -14) + lauf + [(16, 2, 98, 110), (16, 2, 86, 104)], 'glocken', 'sgl', zeit_ms=4), -30.0, 0.35, tp=12000, gross=0.3)
    P.dazu(sf(T, [(12, 3.4, 62, 104), (12, 3.4, 66, 100), (12, 3.4, 69, 104), (12, 3.4, 74, 108), (16, 2.8, 62, 116), (16, 2.8, 69, 116), (16, 2.8, 74, 118), (16, 2.8, 78, 118)], 'chor', 'sc', zeit_ms=8),
           -26.6, hp=220, gross=0.32, breite=1.2, regal=(2000, 5.0))
    pk = [(0, 0.8, 50, 116), (1.5, 0.6, 50, 104), (4, 0.8, 43, 112), (5.5, 0.6, 43, 104), (8, 0.8, 52, 108), (10, 0.8, 45, 112)] + [(12 + i * 0.125, 0.2, 50, 62 + i * 1.6) for i in range(27)] + [(15.5, 0.4, 45, 112), (16, 2, 38, 126)]
    P.dazu(sf(T, pk, 'pauke', 'spk', zeit_ms=3), -27.0, -0.1, hp=50, gross=0.2, eq=((700, 5.0, 0.7),))
    kick = [(0, 120), (1.5, 110), (3, 104), (4, 118), (5.5, 110), (7, 104), (8, 112), (9, 112), (10, 116), (11, 118), (12, 124), (16, 127)]
    snare = [(1, 110), (3, 112), (5, 110), (7, 114)] + [(8 + i * 0.25, 78 + i * 2.6) for i in range(16)] + [(15.5, 116), (16, 124)]
    P.dazu(spur_kick(T, kick, 'sk'), -26.6, hp=36, eq=((115, 2.0, 1.1), (320, -4.0, 0.9), (3400, 4.0, 0.8)), klein=0.04)
    P.dazu(spur_snare(T, snare, 'ssn'), -28.5, hp=150, klein=0.22, gross=0.12, eq=((5000, 3.0, 0.7),))
    P.dazu(I.wirbel(T, [(0, 112), (12, 122), (16, 126)], 48, 49, 'scr', -0.15, 1.0, 26, dauer=3.2), -27.5, hp=350, gross=0.08)
    P.dazu(I.zupfe(T, I.mensch(ht(tief_, -12, 0) + [(15.5, 0.45, 33, 108), (16, 2.6, 38, 124)], 'sb', 4, 3, 0, 132), 'pick', 0.06, (500, 5200), 20), -27.0, 0, hp=40, eq=((230, -3.0, 0.8), (1100, 3.0, 0.8)))
    for s_, p in (('sg1', -0.8), ('sg2', 0.8)):
        gr = [(0, 'D', 'ab', 112, 1.3), (1.5, 'D', 'auf', 92, 1.3), (3, 'D', 'ab', 104, 0.9), (4, 'G', 'ab', 112, 1.3), (5.5, 'G', 'auf', 92, 1.3), (7, 'G', 'ab', 104, 0.9), (8, 'Em', 'ab', 108, 1.8), (10, 'A', 'ab', 112, 1.8),
              (12, 'D', 'ab', 122, 3.2), (15.5, 'A', 'auf', 100, 0.4), (16, 'D', 'ab', 127, 3.0)]
        P.dazu(I.schrammel(T, gr, s_, hell=(2600, 15000)), -30.0, p, hp=180, klein=0.16, gross=0.06, eq=((330, -4.0, 0.8),), regal=(2800, 4.0))
    x = P.fertig()
    return aus(x[n_von(T.vor) - n_von(0.06):], 1.2)


def niederlage_alles():
    T = I.Takt(92, 16, 2.5)
    P = Pult(T)
    mel, bass = K.N(K.V_MEL, 1, 92), K.N(K.V_BASS, 1, 92)
    P.dazu(sf(T, ht(kuerzer(mel), -12, 4), 'fagott', 'nf', zeit_ms=10), -25.6, 0.12, hp=80, gross=0.2, klein=0.14, regal=(1400, 6.0))
    P.dazu(I.pfeife(T, kuerzer(mel), 'np', ober=(0.16, 0.06), luft=0.16, vib=0.013), -27.6, -0.1, hp=300, gross=0.28, klein=0.08)
    P.dazu(sf(T, bass, 'zupf_tief', 'nz', ausdruck=False, zeit_ms=8), -27.0, 0.25, hp=60, gross=0.14, klein=0.2, regal=(1200, 6.0))
    P.dazu(I.zupfe(T, I.mensch(ht(bass, 0, 0), 'nb', 6, 4, 0, 92), 'finger', 0.08, (600, 4200), 20), -29.0, 0, hp=40, eq=((900, 3.0, 0.8),))
    P.dazu(sf(T, akkordnoten(K.satz(K.V_AKK, 3, (53, 57, 62), 50, 67), 70), 'bratschen', 'nfl', schwell=0.3), -31.0, 0.1, hp=200, gross=0.28, regal=(1800, 5.0))
    nach = [(b + x, 0.3, q, 70) for b, d, a in K.V_AKK for x in np.arange(0.5, d, 1.0) for q in K.lage(a, 57, 69)[:2] if b + x < 13]
    P.dazu(sf(T, nach, 'zupf', 'nn', ausdruck=False, zeit_ms=8), -32.0, -0.3, hp=200, gross=0.14, klein=0.2, regal=(2000, 5.0))
    P.dazu(spur_holz(T, [(12, 100, 62), (13.5, 84, 69), (14, 112, 50)], 'nh'), -29.0, 0.15, klein=0.35, gross=0.1)
    arp = [(b + j * 0.5, 0.9, q, 78 - 4 * j) for b, d, a in K.V_AKK if b < 12 for j, q in enumerate(K.lage(a, 57, 77)[:int(d * 2)])]
    P.dazu(I.zupfe(T, I.mensch(arp, 'na', 9, 6, 6, 92), 'nylon', 0.15, (3500, 15000), 20), -29.5, -0.25, hp=150, klein=0.2, gross=0.18, regal=(2400, 6.0))
    P.dazu(sf(T, ht(kuerzer(mel), 12, -24), 'glocken', 'ngl', zeit_ms=9), -34.0, 0.3, gross=0.35)
    besen = [(b, 62 if b % 2 else 78) for b in np.arange(0, 12, 1.0)] + [(12, 84), (14, 92)]
    P.dazu(I.wirbel(T, besen, 40, 38, 'nbe', 0.1, 0.7, 26), -33.0, hp=250, klein=0.25, gross=0.1, regal=(3500, 3.0))
    P.dazu(I.spiele_eins(T, [(0, 92), (14, 116)], [I.grosse_trommel('nt', 150, 58, 0.2, 0.6, 0.35, 2.4)], 'nt'), -28.0, klein=0.2, gross=0.14, eq=((800, 4.0, 0.7),))
    P.dazu(sf(T, [(12, 1.4, 38, 96), (14, 1.6, 38, 104)], 'pauke', 'npk'), -29.0, -0.1, hp=50, gross=0.2, eq=((700, 5.0, 0.7),))
    x = regal_hoch(P.fertig(), 2200, 4.0)
    return aus(x[n_von(T.vor) - n_von(0.06):], 1.0)


# =====================================================================================================
#  Rechnen, einpegeln, schneiden
# =====================================================================================================
STUECKE = {   # Name -> Takt, Ebenen, Takte je Teil, Schleife, Ziel-Lautheit der Summe
    'titel': dict(takt=T_TAKT, ebenen=('alles',), teil=4, schleife=True, laut=-19.0, kbps=dict(alles=52)),
    'runde': dict(takt=R_TAKT, ebenen=('grund', 'schlagzeug', 'melodie', 'orchester'), teil=4, schleife=True, laut=-18.5, kbps=dict(grund=42, schlagzeug=29, melodie=31, orchester=31)),
    'boss': dict(takt=B_TAKT, ebenen=('grund', 'finale'), teil=4, schleife=True, laut=-17.5, kbps=dict(grund=49, finale=35)),
    'sieg': dict(takt=(132, 20, 3.0), ebenen=('alles',), teil=0, schleife=False, laut=-15.5, kbps=dict(alles=54)),
    'niederlage': dict(takt=(92, 16, 2.5), ebenen=('alles',), teil=0, schleife=False, laut=-19.0, kbps=dict(alles=48)),
}


def ebene(auftrag):
    """Eine Ebene rechnen (eigener Prozess)."""
    stueck, e = auftrag
    x = globals()[f'{stueck}_{e}']()
    if STUECKE[stueck]['schleife']:
        x = runden(x, I.Takt(*STUECKE[stueck]['takt']))
    pfad = os.path.join(ZWISCHEN, f'm-{stueck}-{e}.npy')
    np.save(pfad, x.astype(np.float32))
    return stueck, e, sorted(benutzt)


def rechne(namen, prozesse=3, nur=None):
    auf = [(s, e) for s in namen for e in STUECKE[s]['ebenen'] if nur is None or e in nur]
    with Pool(prozesse, maxtasksperchild=1) as p:
        return p.map(ebene, auf, chunksize=1)


def geladen(stueck):
    """Ebenen eines Stücks, gemeinsam auf die Ziel-Lautheit der Summe gebracht."""
    s = STUECKE[stueck]
    E = {e: np.load(os.path.join(ZWISCHEN, f'm-{stueck}-{e}.npy')).astype(float) for e in s['ebenen']}
    g = db(s['laut'] - lufs(sum(E.values())))
    return {e: x * g for e, x in E.items()}


def _teil(auftrag):
    """Einen Teil einer Ebene kodieren. Er reicht BLENDE/2 über beide Grenzen hinaus; an den Rändern wird
    gegenläufig geblendet, so ergeben zwei Nachbarn zusammen genau das Original."""
    x, kbps = auftrag
    return opus(x, kbps)


def baue(rechnen=True):
    """Alle Stücke rechnen und als web/audio/m-*.js ablegen (eine Datei je Teil, darin alle Ebenen)."""
    import base64
    from packen import PROZESSE, ZIEL, stand, STAND
    quellen = set()
    if rechnen:
        for _, _, q in rechne(list(STUECKE), PROZESSE):
            quellen.update('/'.join(z) for z in q)
    else:
        quellen.update(stand().get('quellen_m', []))
    os.makedirs(ZIEL, exist_ok=True)
    for f in os.listdir(ZIEL):
        if f.startswith('m-'):
            os.remove(os.path.join(ZIEL, f))
    liste, summe = {}, 0
    for name, s in STUECKE.items():
        # Über 14,8 kHz kommt nach dem Dekodieren mit 32 kHz nichts mehr an: weglassen, das spart Daten
        E = {e: tief(hoehenausgleich(x), 14800, 8) for e, x in geladen(name).items()}
        if not s['schleife']:
            for e, x in E.items():                                       # Spitzen begrenzen, stillen Rest abschneiden
                x = begrenze(x, db(-4.0))
                h = np.convolve(np.abs(x).max(1), np.ones(2400) / 2400, 'same')
                E[e] = aus(x[:int(np.nonzero(h > h.max() * db(-50))[0][-1])], 0.5)
        n = len(next(iter(E.values())))
        bpm, schlaege = s['takt'][0], s['takt'][1]
        auf = []
        if s['schleife']:
            teile = schlaege // (4 * s['teil'])
            h = n_von(BLENDE) // 2
            grenzen = [int(round(i * n / teile)) for i in range(teile + 1)]
            for i in range(teile):
                a, b = grenzen[i] - h, grenzen[i + 1] + h
                w = np.ones(b - a)
                w[:2 * h] = (np.arange(2 * h) + 0.5) / (2 * h)
                w[-2 * h:] = w[:2 * h][::-1]
                for e, x in E.items():
                    auf.append((x[np.arange(a, b) % n] * w[:, None], s['kbps'][e]))
        else:
            teile = 1
            auf = [(x, s['kbps'][e]) for e, x in E.items()]
        with Pool(PROZESSE) as p:
            daten = p.map(_teil, auf, chunksize=1)
        k = len(E)
        for i in range(teile):
            datei = f'm-{name}-{i + 1:02d}.js'
            with open(os.path.join(ZIEL, datei), 'w') as f:
                f.write('window.RUMMS_TON = window.RUMMS_TON || {};\n')
                for e, d in zip(E, daten[i * k:i * k + k]):
                    f.write(f'RUMMS_TON[{json.dumps(f"m-{name}-{i + 1:02d}-{e}")}] = "{base64.b64encode(d).decode()}";\n')
        b = sum(len(d) for d in daten)
        summe += b
        S = sum(E.values())
        liste[name] = dict(e=list(E), n=teile, t=round(n / SR / teile, 6), v=BLENDE if s['schleife'] else 0, bpm=bpm, takte=s['teil'], b=b)
        print(f'{name:11s} {n / SR:6.1f} s  {k} Ebenen  {teile:2d} Teile  {b / 1000:6.0f} kB  Summe {lufs(S):5.1f} LUFS, Spitze {echte_spitze(S):5.1f} dB   ' + ', '.join(f'{e} {lufs(x):.1f}' for e, x in E.items()))
    print(f'Musik zusammen {summe / 1e6:.2f} MB')
    z = stand()
    z['musik'], z['quellen_m'] = liste, sorted(quellen)
    with open(STAND, 'w') as f:
        json.dump(z, f, indent=1, sort_keys=True)


if __name__ == '__main__':
    namen = [a for a in sys.argv[1:] if a in STUECKE] or list(STUECKE)
    nur = [a for a in sys.argv[1:] if a not in STUECKE] or None
    rechne(namen, int(os.environ.get('TON_PROZESSE', '3')), nur)
