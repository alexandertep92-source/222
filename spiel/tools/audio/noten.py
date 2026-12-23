"""Arschhero – die Musik als Noten (eigens komponiert).

Leitmotiv, das in jedem Stück wiederkehrt: D A C | H A F | G im Rhythmus 3+3+2, beantwortet vom
„Ta-RUMMS“ (Auftakt auf der Quinte, Schlag auf dem Grundton). Runde: D dorisch, Titel und Sieg: D-Dur,
Boss: D-Moll mit phrygischem Es, Niederlage: D-Moll, langsam.

Schreibweise: 'D5:1.5 A5:1.5 C6:1 | …' = Ton:Dauer in Schlägen, r = Pause, | = Taktstrich (wird geprüft),
[D4 F4 A4]:2 = Akkord, ! betont, ? leise. Tonnamen englisch (B = H, Bb = B).
Jede Stimme ist eine Liste (Schlag, Dauer, MIDI-Tonhöhe, Anschlag).
"""
import re

import numpy as np

_T = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def m(name):
    """'C#5' -> 73"""
    k = re.fullmatch(r'([A-G])([#b]?)(-?\d)', name)
    return _T[k[1]] + {'#': 1, 'b': -1, '': 0}[k[2]] + 12 * (int(k[3]) + 1)


def N(text, takt=1, vel=92, ht=0, schlaege=4):
    """Notentext lesen; takt: Nummer des ersten Takts. Prüft, dass jeder Takt aufgeht."""
    out, t = [], (takt - 1) * schlaege
    for nr, teil in enumerate(text.split('|')):
        t0 = t
        for w in re.findall(r'\[[^\]]+\]\S*|\S+', teil):
            ton, _, d = w.rpartition(':')
            v = vel
            if d[-1] in '!?':
                v, d = v + (16 if d[-1] == '!' else -18), d[:-1]
            d = float(d)
            if ton != 'r':
                for q in ton.strip('[]').split():
                    out.append((t, d, m(q) + ht, v))
            t += d
        assert abs(t - t0 - schlaege) < 1e-6, f'Takt {takt + nr} hat {t - t0} Schläge: {teil}'
    return out


AKK = {'Dm': (2, 5, 9), 'D': (2, 6, 9), 'G': (7, 11, 2), 'C': (0, 4, 7), 'Am': (9, 0, 4), 'F': (5, 9, 0), 'Bb': (10, 2, 5), 'Gm': (7, 10, 2),
       'A': (9, 1, 4), 'Em': (4, 7, 11), 'Bm': (11, 2, 6), 'F#m': (6, 9, 1), 'Eb': (3, 7, 10), 'Cm': (0, 3, 7), 'E': (4, 8, 11)}
GRIFF = {'Bb': 'B', 'Bm': 'Hm', 'F#m': 'Fism', 'Eb': 'Es'}


def akkorde(text):
    """'Dm | G | Am Dm' -> [(Schlag, Dauer, Akkord)]"""
    out = []
    for i, takt in enumerate(text.split('|')):
        w = takt.split()
        for j, a in enumerate(w):
            out.append((i * 4 + j * 4 / len(w), 4 / len(w), a))
    return out


def akk_bei(A, t):
    for b, d, a in A:
        if b - 1e-6 <= t < b + d - 1e-6:
            return a
    return A[-1][2]


def lage(a, unten, oben):
    """Alle Akkordtöne zwischen zwei Tonhöhen, von unten nach oben."""
    return [q for q in range(unten, oben + 1) if q % 12 in AKK[a]]


def naechste(pc, um):
    """Tonhöhe der Klasse pc, die am nächsten an um liegt."""
    return min((q for q in range(um - 11, um + 12) if q % 12 == pc % 12), key=lambda q: abs(q - um))


def satz(A, stimmen, start, unten, oben):
    """Vierstimmiger Satz mit kleinen Schritten: jede Stimme geht zum nächstgelegenen freien Akkordton."""
    akt, out = list(start), []
    for b, d, a in A:
        ziel = lage(a, unten, oben)
        beste, kosten = None, 1e9
        from itertools import combinations
        for k in combinations(ziel, stimmen):
            if len({q % 12 for q in k}) < min(3, stimmen):
                continue
            c = sum(abs(x - y) for x, y in zip(k, akt)) + sum(3 for i in range(stimmen - 1) if k[i + 1] - k[i] > 9)
            # Quint- und Oktavparallelen vermeiden
            for i in range(stimmen):
                for j in range(i + 1, stimmen):
                    if (akt[j] - akt[i]) % 12 in (0, 7) and (k[j] - k[i]) % 12 == (akt[j] - akt[i]) % 12 and k[i] != akt[i]:
                        c += 5
            if c < kosten:
                beste, kosten = k, c
        akt = list(beste)
        out.append((b, d, akt))
    return out


def grundton(a, unten=28, oben=39):
    return next(q for q in range(unten, oben + 1) if q % 12 == AKK[a][0])


def leitton(a, R, ziel, leiter):
    """Letzte Bassnote vor dem Wechsel: Schritt von unten in den nächsten Grundton (aus der Tonart),
    bei gleichem Grundton die Quinte, nach einem A-Dur-Akkord der echte Leitton."""
    if ziel == R:
        return R - 5 if R - 5 >= 28 else R + 7
    if a == 'A' and ziel % 12 == 2:
        return ziel - 1
    x = ziel - 2 if (ziel - 2) % 12 in leiter else ziel - 1
    return x if x >= 28 else ziel + (2 if (ziel + 2) % 12 in leiter else 1)


def meide(S, spuren):
    """Liegender Satz: Stimmen weglassen, die einen Halbton (auch über Oktaven) neben einem längeren
    Melodieton liegen – dort wird es sonst trüb."""
    out = []
    for b, d, k in S:
        weg = set()
        for n in spuren:
            for b2, d2, q, _ in n:
                if min(b + d, b2 + d2) - max(b, b2) >= 0.9:
                    weg |= {x for x in k if abs(x - q) in (1, 13)}
        out.append((b, d, [x for x in k if x not in weg]))
    return out


# =====================================================================================================
#  RUNDE – 132 Schläge/min, D dorisch, 56 Takte = 101,8 s
#  A1 Thema · A2 Thema, zweite Hälfte · B1/B2 weiter Bogen · C Riff · A1' Thema mit Gegenstimme · D Höhepunkt
# =====================================================================================================
R_AKK = akkorde('Dm | G | C | Am Dm | F | G | Dm | Dm |'
                'F | Bb | C | Dm | F | Bb | Gm | A |'
                'Bb | C | Dm | F | Bb | C | F | C |'
                'Bb | C | Dm | F | Gm | Bb | C | A |'
                'Dm | Dm | C | Dm | Dm | Dm | F G | A |'
                'Dm | G | C | Am Dm | F | G | Bb C | Dm |'
                'Dm | C | Bb | A | Dm | C | Bb Gm | A')
R_RUMMS = {4: 'D', 8: 'D', 12: 'D', 16: 'A', 24: 'C', 32: 'A', 36: 'D', 40: 'A', 44: 'D', 48: 'D'}   # Takt -> Grundton des Ta-RUMMS

R_A1 = 'D5:1.5! A5:1.5 C6:1 | B5:1.5! A5:1.5 F5:1 | G5:2.5! A5:0.5 G5:0.5 F5:0.5 | E5:1 r:3 | D5:1.5! A5:1.5 C6:1 | B5:1.5! A5:1.5 E5:1 | D5:2.5! E5:0.5 F5:0.5 E5:0.5 | D5:1 r:3'
R_A2 = 'F5:1.5! C6:1.5 E6:1 | D6:1.5! C6:1.5 A5:1 | G5:1.5! A5:1.5 C6:1 | D6:1! r:3 | F5:1.5! C6:1.5 E6:1 | F6:1.5! D6:1.5 C6:1 | Bb5:1.5! D6:1.5 C6:0.5 Bb5:0.5 | A5:1! r:3'
R_B1 = 'D5:3 F5:1 | E5:3 C5:1 | D5:1 E5:1 F5:1 G5:1 | A5:4! | Bb5:3! A5:1 | G5:3 E5:1 | F5:2 G5:1 A5:1 | G5:4'
R_B2 = 'D5:3 F5:1 | E5:3 G5:1 | F5:1 G5:1 A5:1 Bb5:1 | C6:4! | D6:3! Bb5:1 | D6:2 F6:2! | E6:3! C6:1 | C#6:2! E6:2!'
R_C = 'r:4 | r:1 D6:0.5! C6:0.5 A5:0.5 C6:0.5 D6:1! | r:1 C6:0.5! B5:0.5 G5:0.5 B5:0.5 C6:1! | r:4 | r:1 D6:0.5! E6:0.5 F6:0.5 E6:0.5 D6:1! | r:1 A5:0.5! C6:0.5 D6:0.5 C6:0.5 A5:1! | F5:0.5 A5:0.5 C6:0.5 F6:0.5! G5:0.5 B5:0.5 D6:0.5 G6:0.5! | A6:1! r:3'
R_A1S = 'D5:1.5! A5:1.5 C6:1 | B5:1.5! A5:1.5 F5:1 | G5:2.5! A5:0.5 G5:0.5 F5:0.5 | E5:1 r:3 | D5:1.5! A5:1.5 C6:1 | B5:1.5! G5:1.5 B5:1 | D6:1.5! F6:0.5 E6:1.5! C6:0.5 | D6:1! r:3'
R_D = 'D5:2! A5:2 | C6:3! Bb5:1 | A5:2! F5:2 | E5:3! C#5:1 | D5:2! A5:2 | C6:2! E6:2 | D6:2! Bb5:2 | A5:1.5! B5:1.5! C#6:1!'

# Gegenstimme der Hörner
R_HORN = ('F4:4 | D4:4 | E4:4 | C4:2 D4:1 r:1 | C4:4 | D4:2 B3:2 | A3:2 D4:2 | D4:1 r:3 |'
          'C4:4 | D4:4 | E4:4 | F4:1 r:3 | A4:4 | F4:4 | G4:2 D4:2 | E4:1 r:3 |'
          'F4:4 | G4:4 | F4:4 | C4:2 F4:2 | D4:4 | E4:4 | C4:4 | E4:2 C4:2 |'
          'F4:4 | G4:4 | F4:2 D4:2 | A4:4 | Bb4:4 | F4:2 Bb4:2 | G4:4 | A4:2 G4:2 |'
          'r:4 | r:4 | r:4 | r:4 | A3:4 | D4:4 | F4:2 G4:2 | A4:1 r:3 |'
          'F4:4 | D4:4 | E4:4 | C4:2 D4:1 r:1 | A4:4 | G4:2 D4:2 | F4:2 G4:2 | A4:1 r:3 |'
          'A4:2 F4:2 | E4:2 G4:2 | F4:2 D4:2 | A3:2 E4:2 | F4:2 A4:2 | G4:2 C5:2 | Bb4:2 G4:2 | A4:1.5 G4:1.5 E4:1')

# Riff im C-Teil: Bass, tiefe Streicher und Posaunen gemeinsam
R_RIFF = ('D2:0.5! r:0.5 D2:0.5 F2:0.5! r:0.5 G2:0.5! A2:0.5 F2:0.5 | D2:0.5! r:0.5 D2:0.5 F2:0.5! r:0.5 G2:0.5! F2:0.5 D2:0.5 |'
          'C2:0.5! r:0.5 C2:0.5 E2:0.5! r:0.5 G2:0.5! A2:0.5 G2:0.5 | D2:0.5! r:1 A1:0.5! D2:1.5! C2:0.5 |'
          'D2:0.5! r:0.5 D2:0.5 F2:0.5! r:0.5 G2:0.5! A2:0.5 C3:0.5 | D2:0.5! r:0.5 D2:0.5 A2:0.5! r:0.5 G2:0.5! F2:0.5 E2:0.5 |'
          'F2:0.5! r:0.5 F2:0.5 F2:0.5! G2:0.5! r:0.5 G2:0.5 G2:0.5! | A1:0.5! r:1 E2:0.5! A1:1.5! C#2:0.5')


def r_bass():
    """Treibende Linie im 3+3+2, mit Überleitung zum nächsten Grundton."""
    out = []
    takte = 56
    for t in range(takte):
        b, a = t * 4, akk_bei(R_AKK, t * 4)
        R = grundton(a)
        nr = t + 1
        letzt = akk_bei(R_AKK, b + 3)
        leit = leitton(letzt, grundton(letzt), grundton(akk_bei(R_AKK, ((t + 1) % takte) * 4)), (2, 4, 5, 7, 9, 11, 0))
        q5 = R + 7 if R + 7 <= 43 else R - 5
        if 33 <= nr <= 40:
            continue
        if nr in R_RUMMS:
            z = {'D': 38, 'A': 33, 'C': 36}[R_RUMMS[nr]]
            v = z - 5 if z - 5 >= 28 else z + 7
            out += [(b, 1.2, R, 104), (b + 1.5, 0.42, v, 108), (b + 2, 1.35, z, 122), (b + 3.5, 0.45, leit, 88)]
        elif 17 <= nr <= 32:                                                   # B: ruhiger, singender
            dritte = next(x for x in range(R + 3, R + 5) if x % 12 in AKK[a])
            out += [(b, 1.45, R, 104), (b + 1.5, 0.45, R, 84), (b + 2, 0.95, q5, 92), (b + 3, 0.48, dritte + (12 if dritte + 12 <= 45 else 0), 88), (b + 3.5, 0.45, leit, 86)]
        elif 49 <= nr <= 56:                                                   # D: durchlaufende Achtel
            if nr == 56:
                out += [(b, 1.45, 33, 120), (b + 1.5, 1.45, 35, 120), (b + 3, 0.95, 37, 122)]
                continue
            for j in range(8):
                a2 = grundton(akk_bei(R_AKK, b + j * 0.5))
                x = a2 if j not in (3, 6) else a2 + 12
                out.append((b + j * 0.5, 0.42, leit if j == 7 else x, 112 if j in (0, 3, 6) else 92))
        elif len([1 for x in R_AKK if b <= x[0] < b + 4]) > 1:
            R2 = grundton(akk_bei(R_AKK, b + 2))
            out += [(b, 1.4, R, 108), (b + 1.5, 0.45, R, 90), (b + 2, 1.4, R2, 106), (b + 3.5, 0.45, leit, 90)]
        elif t % 2 == 0:
            out += [(b, 1.4, R, 110), (b + 1.5, 0.9, R, 98), (b + 2.5, 0.42, R + 12, 84), (b + 3, 0.48, q5, 94), (b + 3.5, 0.45, leit, 88)]
        else:
            out += [(b, 0.9, R, 110), (b + 1, 0.4, R, 68), (b + 1.5, 1.35, R, 102), (b + 3, 0.45, R + 12, 88), (b + 3.5, 0.45, leit, 90)]
    return sorted(out + N(R_RIFF, 33, 100))


def r_marimba():
    """Laufende Figur aus Akkordtönen im Rhythmus 3+3+2+3+3+2 (Sechzehntel)."""
    out = []
    for t in range(56):
        nr = t + 1
        if 33 <= nr <= 40 or nr == 56:
            continue
        for j, st in enumerate((0, 3, 6, 8, 11, 14)):
            b = t * 4 + st / 4
            a = akk_bei(R_AKK, b)
            L = lage(a, 62, 77)[:4]
            i = ((0, 2, 3, 1, 2, 3), (1, 2, 3, 0, 3, 2))[t % 2][j]
            if nr in R_RUMMS and st in (8, 11):
                continue
            out.append((b, 0.24, L[i], (100, 82, 90, 86, 80, 84)[j]))
            if 41 <= nr or 9 <= nr <= 16:                                       # später dichter: leise Zwischentöne
                if st in (3, 11):
                    out.append((b + 0.25, 0.22, L[(i + 1) % 4], 58))
    # C-Teil: Marimba spielt das Riff zwei Oktaven höher mit
    out += [(b, 0.3, q + 24, v - 14) for b, d, q, v in N(R_RIFF, 33, 100)]
    return sorted(out)


def r_zupf():
    """Zupfstreicher: Nachschläge auf den Und-Zählzeiten."""
    out = []
    for t in range(56):
        nr = t + 1
        if 33 <= nr <= 40 or nr == 56:
            continue
        for st in ((0.5, 1.5, 2.5, 3.5) if not 17 <= nr <= 32 else (1.0, 3.0)):
            b = t * 4 + st
            if nr in R_RUMMS and st in (1.5, 2.5):
                continue
            L = lage(akk_bei(R_AKK, b), 57, 70)
            out += [(b, 0.3, L[-1], 74), (b, 0.3, L[-2], 68)]
    return out


def r_gitarre():
    """Schlagmuster der Stahlsaitengitarre."""
    out = []
    for t in range(56):
        nr, b = t + 1, t * 4
        g = lambda x: GRIFF.get(akk_bei(R_AKK, b + x), akk_bei(R_AKK, b + x))
        if 17 <= nr <= 32:                                                     # B: offene, breite Anschläge
            out += [(b, g(0), 'ab', 92, 1.4), (b + 1.5, g(1.5), 'auf', 70, 0.5), (b + 2, g(2), 'ab', 80, 0.9), (b + 3, g(3), 'ab', 84, 0.5), (b + 3.5, g(3.5), 'auf', 68, 0.5)]
        elif 33 <= nr <= 40:
            if nr in R_RUMMS:
                out += [(b + 1.5, g(1.5), 'auf', 92, 0.3), (b + 2, g(2), 'ab', 122, 1.6)]
            else:
                out += [(b + 1, g(1), 'ab', 88, 0.12), (b + 3, g(3), 'ab', 92, 0.12)]
        elif nr in R_RUMMS:
            out += [(b, g(0), 'ab', 100, 0.9), (b + 1.5, g(1.5), 'auf', 94, 0.35), (b + 2, g(2), 'ab', 124, 1.3), (b + 3.5, g(3.5), 'auf', 72, 0.4)]
        elif nr == 56:
            out += [(b, 'A', 'ab', 122, 1.4), (b + 1.5, 'A', 'ab', 118, 1.4), (b + 3, 'A', 'ab', 122, 0.9)]
        else:
            k = 6 if nr > 40 else 0
            out += [(b, g(0), 'ab', 98 + k, 0.9), (b + 1, g(1), 'ab', 88 + k, 0.16), (b + 1.5, g(1.5), 'auf', 74 + k, 0.45),
                    (b + 2.5, g(2.5), 'auf', 80 + k, 0.45), (b + 3, g(3), 'ab', 96 + k, 0.16), (b + 3.5, g(3.5), 'auf', 74 + k, 0.45)]
    return out


def r_melodie():
    """Alle Melodieteile hintereinander (Hauptstimme)."""
    return N(R_A1, 1, 90) + N(R_A2, 9, 94) + N(R_B1, 17, 82) + N(R_B2, 25, 88) + N(R_C, 33, 92) + N(R_A1S, 41, 98) + N(R_D, 49, 100)


def r_streicher():
    """Kurze Streicher: Sechzehntel auf Grundton und Quinte, Betonung 3+3+2."""
    out = []
    for t in range(56):
        nr = t + 1
        if 33 <= nr <= 40 or 17 <= nr <= 24:
            continue
        for st in range(16):
            b = t * 4 + st / 4
            a = akk_bei(R_AKK, b)
            if nr in R_RUMMS and 5 <= st:
                continue
            if nr == 56:
                break
            L = lage(a, 50, 65)
            i = (0, 0, 1, 0, 0, 1, 2, 0, 0, 1, 0, 0, 2, 1, 2, 1)[st]
            out.append((b, 0.2, L[min(i, len(L) - 1)], 104 if st in (0, 6, 12) else 72 if st % 2 else 80))
    return out


def r_flaeche(tief_=True):
    """Liegender Satz (Streicher oder Chor) mit ruhiger Stimmführung."""
    S = satz(R_AKK, 4, (50, 57, 62, 65) if tief_ else (57, 62, 65, 69), 48 if tief_ else 55, 69 if tief_ else 74)
    return [x for x in meide(S, [r_melodie(), N(R_HORN, 1)]) if not 128 <= x[0] < 160]   # im Riff-Teil schweigt die Fläche


def r_rumms(okt=0):
    """Ta-RUMMS als Tonfolge: Quinte auf 2+, Grundton auf 3."""
    out = []
    for nr, g in R_RUMMS.items():
        z = {'D': 38, 'A': 33, 'C': 36}[g] + 12 * okt
        out += [((nr - 1) * 4 + 1.5, 0.45, z + 7 if z < 40 + 12 * okt - 4 else z - 5, 112), ((nr - 1) * 4 + 2, 1.4, z, 124)]
    return out


def r_rumms_akkord():
    """Akkord der Hörner auf dem RUMMS (dreistimmig, mit Terz – der Schlag soll nach Moll oder Dur klingen)."""
    G = {'D': (57, 62, 65), 'A': (57, 61, 64), 'C': (55, 60, 64)}
    return [((nr - 1) * 4 + 2, 1.4, q, 116) for nr, g in R_RUMMS.items() for q in G[g]]


# =====================================================================================================
#  BOSS – 144 Schläge/min, D-Moll mit phrygischem Es, 32 Takte = 53,3 s
# =====================================================================================================
B_AKK = akkorde('Dm | Dm | Eb | Dm | Dm | Dm | Eb | A |'
                'Gm | Dm | Eb | Dm | Gm | Bb | Eb | A |'
                'Dm | Bb | Eb | Dm | Dm | Bb | Gm | A |'
                'Dm | Eb | Dm | Cm | Bb | Gm | A | A')
B_RUMMS = {4: 'D', 8: 'A', 12: 'D', 16: 'A', 20: 'D', 24: 'A'}
B_BLECH = ('D3:3! A3:1 | A3:2 C4:2! | Bb3:3! G3:1 | A3:1 r:3 | D3:3! A3:1 | A3:2 D4:2! | Eb4:3! Bb3:1 | C#4:1! r:3 |'
           'r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 |'
           'D3:1.5! A3:1.5 C4:1 | Bb3:1.5! A3:1.5 F3:1 | G3:3! Eb3:1 | D3:1 r:3 | D3:1.5! A3:1.5 C4:1 | D4:1.5! Bb3:1.5 F3:1 | G3:1.5! Bb3:1.5 D4:1 | C#4:1! r:3 |'
           'A3:4! | Bb3:4! | A3:2 F3:2 | G3:4 | F3:2 Bb3:2 | D4:4! | C#4:4! | E4:2! G3:1 A3:1')
B_CHOR = ('r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | r:4 |'
          'D5:3! Eb5:1 | D5:2 A4:2 | G4:3! Bb4:1 | A4:4 | D5:3! Eb5:1 | F5:2! D5:2 | Eb5:2 G5:2! | E5:2 C#5:2 |'
          'D5:1.5! A5:1.5 C6:1 | Bb5:1.5! A5:1.5 F5:1 | G5:3! Eb5:1 | D5:1! r:3 | D5:1.5! A5:1.5 C6:1 | D6:1.5! Bb5:1.5 F5:1 | G5:1.5! Bb5:1.5 D6:1 | C#6:1! r:3 |'
          'A5:4! | Bb5:4! | A5:2 F5:2 | G5:4 | F5:2 Bb5:2 | D6:4! | C#6:4! | E6:4!')


def b_ostinato(unten=28, oben=39):
    """Bohrende Achtelfigur; das Es (kleine Sekunde) macht sie bedrohlich."""
    out = []
    for t in range(32):
        nr, b, a = t + 1, t * 4, akk_bei(B_AKK, t * 4)
        R = grundton(a, unten, oben)
        klein = a in ('Dm', 'A', 'Gm', 'Cm')
        fig = {'Dm': (0, 0, 12, 0, 1, 0, 10, 7), 'A': (0, 0, 12, 0, 1, 0, 10, 7), 'Gm': (0, 0, 12, 0, 8, 7, 3, 2), 'Cm': (0, 0, 12, 0, 3, 2, 7, 3),
               'Eb': (0, 0, 12, 0, 11, 7, 4, 0), 'Bb': (0, 0, 12, 0, 9, 7, 5, 4)}[a]
        for j, h in enumerate(fig):
            if nr in B_RUMMS and j >= 3:
                break
            out.append((b + j / 2, 0.36, R + h, 116 if j in (0, 2, 4) else 96))
        if nr in B_RUMMS:
            z = {'D': 38, 'A': 33}[B_RUMMS[nr]] + unten - 28
            out += [(b + 1.5, 0.42, z + 7 if z < 36 + unten - 28 else z - 5, 116), (b + 2, 1.5, z, 125)]
    return out


def b_geigen():
    """Hohe Sechzehntel im Finale."""
    out = []
    for t in range(32):
        nr = t + 1
        for st in range(16):
            b = t * 4 + st / 4
            if nr in B_RUMMS and st >= 5:
                break
            L = lage(akk_bei(B_AKK, b), 69, 84)
            i = (0, 1, 2, 1, 3, 2, 1, 2, 0, 1, 2, 3, 2, 1, 0, 1)[st]
            out.append((b, 0.2, L[min(i, len(L) - 1)], 100 if st in (0, 6, 12) else 78))
    return out


def b_flaeche():
    return meide(satz(B_AKK, 4, (50, 57, 62, 65), 48, 70), [N(B_BLECH, 1), N(B_CHOR, 1)])


# =====================================================================================================
#  TITEL – 104 Schläge/min, D-Dur, 32 Takte = 73,8 s, leicht geschwungen
# =====================================================================================================
T_AKK = akkorde('D | Bm | G | A | D | G | Em A | D |'
                'D | Bm | G | A | D | G | Em A | D |'
                'G | A | F#m | Bm | G | A | D | A |'
                'D | Bm | G | A | D | G | Em A | D')
T_A = 'D5:1.5! A5:1.5 C#6:1 | B5:1.5! A5:1.5 F#5:1 | G5:2.5! A5:0.5 G5:0.5 F#5:0.5 | E5:2.5 r:1.5 | D5:1.5! A5:1.5 C#6:1 | B5:1.5! G5:1.5 B5:1 | G5:1.5! F#5:0.5 E5:1.5! C#5:0.5 | D5:2.5! r:1.5'
T_A2 = 'D5:1.5! A5:1.5 C#6:1 | B5:1.5! A5:1.5 F#5:1 | G5:2.5! A5:0.5 B5:0.5 G5:0.5 | A5:2.5 r:1.5 | D5:1.5! A5:1.5 C#6:1 | D6:1.5! B5:1.5 G5:1 | G5:1.5! B5:0.5 A5:1.5! C#6:0.5 | D6:2.5! r:1.5'
T_B = 'B4:3! D5:1 | C#5:3! E5:1 | F#5:2! E5:1 C#5:1 | D5:4 | G5:3! F#5:1 | E5:3! F#5:0.5 G5:0.5 | F#5:2! A5:2 | E5:3 r:1'
T_ECHO = ('r:4 | r:4 | r:4 | r:2 E5:0.5 A5:0.5 C#6:1 | r:4 | r:4 | r:4 | r:2 D5:0.5 F#5:0.5 A5:1 |'
          'r:4 | r:4 | r:4 | r:2 E6:0.5 C#6:0.5 A5:1 | r:4 | r:4 | r:4 | r:2 A5:0.5 F#5:0.5 D5:1 |'
          'r:4 | r:4 | r:4 | r:2 F#5:0.5 B5:0.5 D6:1 | r:4 | r:4 | r:4 | r:3 C#6:0.5 E6:0.5 |'
          'D6:1.5 r:2.5 | r:4 | r:4 | r:2 E6:0.5 C#6:0.5 A5:1 | r:4 | r:4 | r:4 | r:2 D6:0.5 A5:0.5 F#5:1')


def t_melodie():
    return N(T_A, 1, 84) + N(T_A2, 9, 88) + N(T_B, 17, 80) + N(T_A2, 25, 94)


def t_zweite():
    """Zweite Stimme im letzten Durchgang: Terz oder Sexte unter der Melodie, immer Akkordton auf den Schlägen."""
    out = []
    for b, d, q, v in N(T_A2, 25, 94):
        a = akk_bei(T_AKK, b)
        k = [x for x in range(q - 9, q - 2) if x % 12 in AKK[a]]
        leiter = [x for x in range(q - 9, q - 2) if x % 12 in (2, 4, 6, 7, 9, 11, 1)]
        ziel = k if d >= 1 and k else leiter
        out.append((b, d, min(ziel, key=lambda x: abs(q - x - 4)), v - 14))
    return out


def t_picking():
    """Zupfmuster der Nylongitarre: Daumen wechselt Grundton und Quinte, Finger füllen die Achtel."""
    from instrumente import GRIFFE
    out = []
    for t in range(32):
        b = t * 4
        for h in range(2):
            a = akk_bei(T_AKK, b + h * 2)
            g = [x for x in GRIFFE[GRIFF.get(a, a)] if x is not None]
            ba, q5 = g[0], g[1]
            if a == 'D':
                ba, q5 = 50, 45
            o = g[-4:]
            out += [(b + h * 2, 1.0, ba, 90), (b + h * 2 + 1, 0.95, q5, 76),
                    (b + h * 2 + 0.5, 0.9, o[1], 66), (b + h * 2 + 1.0, 0.9, o[3], 74), (b + h * 2 + 1.5, 0.6, o[2], 68)]
            if t % 2 and h:
                out.append((b + h * 2 + 1.75, 0.4, o[3], 56))
    return sorted(out)


def t_bass():
    out = []
    for t in range(32):
        b = t * 4
        a, a2 = akk_bei(T_AKK, b), akk_bei(T_AKK, b + 2)
        R, R2 = grundton(a, 28, 40), grundton(a2, 28, 40)
        leit = leitton(a2, R2, grundton(akk_bei(T_AKK, (b + 4) % 128), 28, 40), (2, 4, 6, 7, 9, 11, 1))
        q5 = R2 + 7 if R2 + 7 <= 45 else R2 - 5
        if 17 <= t + 1 <= 24:
            out += [(b, 1.8, R, 92), (b + 2, 1.3, q5, 80), (b + 3.5, 0.45, leit, 76)]
        elif a != a2:
            out += [(b, 1.4, R, 98), (b + 1.5, 0.45, R, 74), (b + 2, 1.4, R2, 94), (b + 3.5, 0.45, leit, 80)]
        else:
            out += [(b, 1.4, R, 98), (b + 1.5, 0.45, R + 12 if R + 12 < 48 else R, 74), (b + 2, 0.95, q5, 86), (b + 3, 0.45, R, 82), (b + 3.5, 0.45, leit, 80)]
    return out


def t_gitarre():
    """Leichte Schrammelgitarre ab dem zweiten Durchgang."""
    out = []
    for t in range(8, 32):
        b = t * 4
        g = lambda x: GRIFF.get(akk_bei(T_AKK, b + x), akk_bei(T_AKK, b + x))
        if 17 <= t + 1 <= 24:
            out += [(b, g(0), 'ab', 66, 1.8), (b + 2, g(2), 'ab', 58, 0.9), (b + 3.5, g(3.5), 'auf', 52, 0.5)]
        else:
            out += [(b, g(0), 'ab', 74, 0.8), (b + 1, g(1), 'ab', 80, 0.14), (b + 1.5, g(1.5), 'auf', 60, 0.4), (b + 2.5, g(2.5), 'auf', 62, 0.4), (b + 3, g(3), 'ab', 82, 0.14), (b + 3.5, g(3.5), 'auf', 60, 0.4)]
    return out


def t_flaeche():
    return meide(satz(T_AKK, 4, (50, 57, 62, 66), 49, 71), [t_melodie()])


# =====================================================================================================
#  SIEG (132/min, D-Dur) und NIEDERLAGE (92/min, D-Moll)
# =====================================================================================================
S_AKK = akkorde('D | G | Em A | D | D')
S_MEL = 'D5:1.5! A5:1.5! C#6:1! | B5:1.5! A5:1.5! F#5:1! | G5:1! A5:1! B5:1! C#6:1! | D6:4! | r:4'
S_UNTER = 'F#4:1.5 D5:1.5 A5:1 | G5:1.5 D5:1.5 D5:1 | E5:1 E5:1 E5:1 E5:1 | F#5:4 | r:4'
S_TIEF = 'D3:1.5! D3:1.5 F#3:1 | G3:1.5! G3:1.5 B3:1 | E3:1 E3:1 A3:1 A2:1 | D3:4! | r:4'
V_AKK = akkorde('Dm | Bb | Gm A | Dm')
V_MEL = 'D4:1.5! A4:1.5 C5:1 | Bb4:1.5! A4:1.5 F4:1 | G4:1 F4:1 E4:1 C#4:1 | D4:3 r:1'
V_BASS = 'D2:2 A1:2 | Bb1:2 F2:2 | G1:2 A1:2 | D2:3 r:1'
