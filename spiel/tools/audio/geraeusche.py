"""Arschhero – Rezepte für alle Geräusche.

Jedes Geräusch besteht aus Schichten: Anschlag (kurz, hell), Körper (Ton und Masse) und
Ausklang. Aufnahmen (Kenney CC0, Oculus Audio Pack CC BY 4.0) liefern das echte Material,
eigene Klangerzeugung den Schub und die Tonhöhe. Klingende Effekte stehen in D wie die Musik
(Töne D E G A H – passen zu Dur, Moll und Dorisch), deshalb reiben sie sich nie mit ihr.

Rezepte melden sich mit @klang(...) an; packen.py rechnet alle Varianten und baut die Pakete.
Pakete: menue (zuerst geladen), kampf, ereignis (beide mono), gross (stereo: Markenzeichen und Höhepunkte).
"""
import numpy as np

from ton import (SR, Spur, abfall, aus, band, begrenze, beginn, biege, db, ein, fallton_kern as fallton, glocke, halbtoene, hall, handybass, hoch, huelle,
                 kurve, lade, moden, n_von, rauschbahn, rauschen, regal_hoch, regal_tief, saettige, saite, schnitt,
                 soundfont, stille, tempo, tief, trimme, verdichte, welle, zeit, zufall)

KLAENGE = {}   # Name -> dict(fn, n, laut, ...)


def klang(name, n=1, laut=-20.0, paket='kampf', stereo=False, stimmen=3, rang=2, ton=0.03, pegel=1.0, abstand=0.0):
    """n: Varianten · laut: Ziel (LUFS-Maßstab, 100-ms-Fenster) · stimmen: höchstens gleichzeitig ·
    rang: Wichtigkeit 0..5 · ton: zufällige Tonhöhe ± (Anteil) · pegel: zufällige Lautstärke ± dB · abstand: s"""
    def deko(fn):
        KLAENGE[name] = dict(fn=fn, n=n, laut=laut, paket=paket, stereo=stereo, stimmen=stimmen, rang=rang, ton=ton, pegel=pegel, abstand=abstand)
        return fn
    return deko


# ---------- Hilfen ----------
NAMEN = {'C': 0, 'Cis': 1, 'D': 2, 'Dis': 3, 'E': 4, 'F': 5, 'Fis': 6, 'G': 7, 'Gis': 8, 'A': 9, 'B': 10, 'H': 11}


def midi(name):
    return NAMEN[name[:-1]] + 12 * (int(name[-1]) + 1)


def hz(name):
    m = midi(name) if isinstance(name, str) else name
    return 440.0 * 2 ** ((m - 69) / 12)


def n1(x):
    """Auf Spitze 1 bringen."""
    return x / (np.max(np.abs(x)) + 1e-12)


def probe(name, von=0.0, bis=None, r=1.0, hp=0, tp=0, weich=0.02, sofort=True):
    """Aufnahme laden, am Anschlag beginnen lassen, zuschneiden, Tonhöhe ändern, filtern; Spitze 1."""
    x = lade(name)
    x = beginn(x) if sofort else trimme(x)
    if r != 1.0:
        x = tempo(x, r)
    if hp:
        x = hoch(x, hp)
    if tp:
        x = tief(x, tp)
    return n1(schnitt(x, von, bis, weich))


def klick(startwert, f1=1500, f2=5000, tau=0.004, sek=0.03):
    """Kurzer heller Anschlag."""
    return n1(band(rauschen(sek, startwert), f1, f2) * abfall(sek, tau, 0.0003))


def truemmer(sek, startwert, anzahl, f1=600, f2=3200, von=0.05, abkling=0.25):
    """Kleine Steine und Splitter, die nach einem Schlag herunterfallen."""
    r, s = zufall(startwert), Spur(sek)
    for _ in range(anzahl):
        t = von + r.exponential(abkling)
        if t > sek - 0.05:
            continue
        f = np.exp(r.uniform(np.log(f1), np.log(f2)))
        g = moden(0.05, [(f, 1, 0.006), (f * 1.73, 0.5, 0.004), (f * 2.6, 0.3, 0.003)], r.integers(1 << 30))
        s.leg(g, t, -6 - 14 * r.random() - 10 * (t / sek))
    return s.x


def stab(f, sek=0.5, tau=0.18, hart=0.4, startwert=0):
    """Klangstab (zwischen Marimba und Glockenspiel): weicher Ton mit hellem Anschlag."""
    y = moden(sek, [(f, 1.0, tau), (f * 2.0, 0.10, tau * 0.5), (f * 3.93, 0.32 * hart, tau * 0.28), (f * 9.4, 0.12 * hart, tau * 0.1)], startwert)
    return y + 0.12 * hart * klick(('stab', startwert), 2500, 7000, 0.002, sek)[:len(y)]


def glas(f, sek=0.9, tau=0.4, startwert=0):
    """Heller, gläserner Glockenton mit leichter Schwebung."""
    return moden(sek, [(f, 1, tau), (f * 1.003, 0.6, tau * 0.9), (f * 2.76, 0.28, tau * 0.4), (f * 5.4, 0.14, tau * 0.18), (f * 8.9, 0.05, tau * 0.08)], startwert)


def glitzer(sek, startwert, anzahl, tief_ton='D6', hoch_ton='A7', verlauf=1.0, tau=0.16):
    """Funkeln: viele kleine Glastöne aus D-E-G-A-H, erst dicht, dann dünner."""
    r, s = zufall(startwert), Spur(sek, True)
    leiter = [m for m in range(midi(tief_ton), midi(hoch_ton) + 1) if m % 12 in (2, 4, 7, 9, 11)]
    for k in range(anzahl):
        t = sek * 0.8 * (k / anzahl) ** (1 / verlauf) + r.uniform(0, 0.03)
        lage = (k / anzahl) * 0.7 + r.uniform(0, 0.3)
        m = leiter[min(len(leiter) - 1, int(lage * len(leiter)))]
        s.leg(glas(hz(m), 0.6, tau * r.uniform(0.7, 1.3), r.integers(1 << 30)), t, -8 - 8 * r.random() - 8 * k / anzahl, r.uniform(-0.8, 0.8))
    return s.x


def sf_ton(noten, bank, prog, sek, **kw):
    """Instrument aus dem SoundFont, Spitze 1, Ende weich ausgeblendet."""
    x = aus(soundfont(noten, bank, prog, sek, **kw), min(0.4, 0.3 * sek))
    return x / (np.max(np.abs(x)) + 1e-12)


# ====================================================================================
#  KAMPF: Treffer und besiegte Gegner
# ====================================================================================
@klang('bonk', 6, -19.5, stimmen=4, rang=2, ton=0.012, pegel=1.5)
def bonk(i, r):
    """Gegner besiegt: hohles, fröhliches „Bonk“. Die sechs Varianten liegen auf D E G A H D –
    viele Treffer hintereinander klingen dadurch wie eine kleine Melodie statt wie Lärm."""
    f0 = hz(['D4', 'G4', 'E4', 'A4', 'H4', 'D5'][i])
    s = Spur(0.24)
    f = f0 * (1 + 0.75 * np.exp(-zeit(0.22) / 0.011)) * (1 - 0.06 * np.clip(zeit(0.22) / 0.12, 0, 1))
    k = welle(f) * abfall(0.22, 0.040) + 0.42 * welle(f * 2.31) * abfall(0.22, 0.018) + 0.22 * welle(f * 3.9) * abfall(0.22, 0.009)
    s.leg(n1(saettige(k, 1.7)), 0, 0)
    s.leg(fallton(0.18, 230, 88, 0.034, 0.018, 1.8), 0, -4)
    s.leg(glocke(probe(f'impact/impactWood_medium_00{i % 5}', 0, 0.14, [1.15, 1.3, 1.0, 1.4, 1.22, 1.08][i], hp=220), 1100, 5, 0.9), 0, -6)
    s.leg(klick(('bonk', i), 1500, 6500, 0.0045), 0, -9)
    return aus(s.x, 0.05)


@klang('trefferS', 5, -23.5, stimmen=4, rang=1, ton=0.06, pegel=2.0)
def treffer_schnitt(i, r):
    """Treffer mit Klinge oder Pfeil: kurzer Schnitt durch die Luft, trockener Einschlag."""
    s = Spur(0.17)
    c = [5200, 4400, 6000, 4800, 5600][i]
    s.leg(n1(rauschbahn(0.11, ('ts', i), [(0, c), (0.1, c * 0.45)], 1.3, [(0, 0.4), (0.008, 1), (0.05, 0.35), (0.11, 0)])), 0, -7)
    s.leg(probe(f'impact/impactPunch_medium_00{i}', 0.008, 0.13, [1.5, 1.35, 1.65, 1.45, 1.55][i], hp=190), 0, -1)
    s.leg(moden(0.08, [(c * 0.62, 1, 0.012), (c * 0.93, 0.7, 0.008)], i), 0, -19)
    s.leg(fallton(0.09, 420, 190, 0.02, 0.012, 1.4), 0, -7)
    return aus(s.x, 0.04)


@klang('trefferB', 5, -23.0, stimmen=4, rang=1, ton=0.06, pegel=2.0)
def treffer_stumpf(i, r):
    """Treffer mit stumpfer Waffe: Fausthieb mit Holz und Stein."""
    s = Spur(0.18)
    s.leg(probe(f'impact/impactPunch_medium_00{i}', 0.006, 0.15, [1.05, 1.15, 0.95, 1.1, 1.0][i], hp=150), 0, -2)
    s.leg(probe(f'impact/impactWood_light_00{i}', 0, 0.07, [1.1, 1.3, 1.0, 1.2, 1.05][i], hp=300), 0, -3)
    s.leg(glocke(probe(f'impact/impactPlate_light_00{i}', 0, 0.12, 1.1, hp=350), 1200, 4, 0.8), 0, -4)
    s.leg(fallton(0.12, 340, 130, 0.026, 0.014, 2.0), 0, -4)
    s.leg(klick(('tb', i), 1100, 4500, 0.004), 0, -9)
    return aus(s.x, 0.05)


@klang('trefferM', 5, -23.5, stimmen=4, rang=1, ton=0.06, pegel=2.0)
def treffer_magie(i, r):
    """Magischer Treffer: glasiges Zischen mit fallendem Ton."""
    s = Spur(0.22)
    f0 = [980, 1100, 880, 1180, 1040][i]
    f = kurve(0.16, (0, f0 * 1.5), (0.03, f0), (0.16, f0 * 0.42), exp=True)
    s.leg(n1(welle(f + 0.9 * f * welle(f * 1.41) * abfall(0.16, 0.03)) * abfall(0.16, 0.035)), 0, -6)
    s.leg(n1(rauschbahn(0.18, ('tm', i), [(0, 5200), (0.17, 2600)], 1.4, [(0, 0.7), (0.01, 1), (0.06, 0.3), (0.18, 0)])), 0, -9)
    s.leg(fallton(0.11, 330, 140, 0.025, 0.014, 1.6), 0, -4)
    return aus(s.x, 0.06)


@klang('knall', 5, -14.0, stimmen=3, rang=3, ton=0.05, pegel=1.5)
def knall(i, r):
    """Explosion: harter Knall, Druckwelle, rollender Rauch, Splitter."""
    L = 1.05
    s = Spur(L)
    s.leg(fallton(0.8, [150, 135, 165, 142, 158][i], [37, 34, 40, 35, 38][i], 0.2, 0.05, 2.6, 0.45), 0, -3)
    s.leg(klick(('knall', i), 500, 10000, 0.011, 0.09), 0, 0)
    s.leg(probe(f'impact/impactPlate_heavy_00{i}', 0, 0.3, 0.85, hp=110, tp=7000), 0, -3)
    # Feuerball: Rauschen, das von hell nach dumpf rollt, mit unruhigem Pegel
    rr = rauschbahn(L, ('kr', i), [(0, 3400), (0.05, 1700), (0.25, 720), (L, 230)], 2.8, [(0, 1), (0.03, 0.95), (0.16, 0.5), (0.45, 0.17), (L, 0)])
    un = 1 + 0.6 * np.clip(tief(rauschen(L, ('ku', i)), 30, 2) * 14, -1, 1)
    s.leg(n1(saettige(n1(rr) * un, 2.0)), 0, 0)
    s.leg(truemmer(L, ('kt', i), 18, 600, 3200, 0.1, 0.24), 0, -6)
    return aus(verdichte(s.x, -12, 2.2, 0.004, 0.08), 0.35)


@klang('zisch', 4, -20.0, stimmen=2, rang=2, ton=0.06, pegel=1.5)
def zisch(i, r):
    """Kleiner Stromschlag (überspringende Funken, Bosskugeln)."""
    return _blitz(i, ('z', i), 0.3, 1.25)


def _blitz(i, sw, L, hoehe):
    r, s = zufall(sw), Spur(L)
    # Knistern: kurze Stromstöße in dichter Folge
    t = 0.0
    while t < L * 0.8:
        d = r.uniform(0.004, 0.016)
        f = np.exp(r.uniform(np.log(900), np.log(3600))) * hoehe
        g = huelle(welle(np.full(n_von(d), f), 'saege') + rauschen(d, r.integers(1 << 30)) * 3, abfall(d, d * 0.45, 0.0003))
        s.leg(g, t, -3 - 15 * t / L - 5 * r.random())
        t += d * r.uniform(0.5, 1.5)
    f = kurve(L, (0, 1500 * hoehe), (0.05, 520 * hoehe), (L, 130 * hoehe), exp=True)
    brumm = welle(f * (1 + 0.35 * welle(np.full(n_von(L), 61.0 + 7 * i))), 'saege') * abfall(L, L * 0.22, 0.0005)
    s.leg(n1(brumm), 0, -5)
    s.leg(klick(sw, 1800, 9000, 0.006, 0.05), 0, -3)
    s.leg(fallton(min(L, 0.2), 260, 90, 0.04, 0.02, 2.0), 0, -5)
    y = hoch(s.x, 110)
    return aus(glocke(y, 2800, -3, 0.7), L * 0.35)


# ====================================================================================
#  WAFFEN: eigene Angriffsklänge je Waffe
# ====================================================================================
def luftzug(sek, sw, bahn, breite, pegel, stereo=False):
    return n1(rauschbahn(sek, sw, bahn, breite, pegel, stereo=stereo))


@klang('schwung', 4, -23.0, stimmen=2, rang=2, ton=0.07, pegel=1.5)
def schwung(i, r):
    """Allgemeiner Hieb durch die Luft."""
    k = [1.0, 1.14, 0.9, 1.06][i]
    s = Spur(0.32)
    s.leg(luftzug(0.3, ('sw', i), [(0, 420 * k), (0.09, 1500 * k), (0.3, 520 * k)], 1.7, [(0, 0), (0.05, 0.5), (0.1, 1), (0.17, 0.4), (0.3, 0)]), 0, 0)
    s.leg(probe(f'oculus/SWSH_Swoosh_OS_0{[1, 4, 5, 3][i]}', 0.0, 0.3, 1.5 * k, hp=200, weich=0.08), 0.01, -5)
    return s.x


@klang('w_sword', 4, -21.0, stimmen=2, rang=3, ton=0.05, pegel=1.5)
def w_schwert(i, r):
    """Bruno, Schwert: breiter Hieb mit singender Klinge."""
    k = [1.0, 1.1, 0.92, 1.05][i]
    s = Spur(0.42)
    s.leg(luftzug(0.34, ('schwert', i), [(0, 320 * k), (0.1, 1300 * k), (0.34, 420 * k)], 1.8, [(0, 0), (0.05, 0.4), (0.1, 1), (0.18, 0.4), (0.34, 0)]), 0, 0)
    s.leg(probe(f'rpg/knife_slice{["", "_2"][i % 2]}', 0.0, 0.22, [0.82, 0.78, 0.7, 0.88][i], hp=1400, tp=9000, weich=0.1), 0.045, -11)
    kl = moden(0.34, [(2140 * k, 1, 0.10), (3380 * k, 0.7, 0.07), (4710 * k, 0.4, 0.05), (6230 * k, 0.25, 0.03)], i)
    s.leg(ein(kl, 0.03), 0.06, -19)
    s.leg(fallton(0.16, 200, 85, 0.04, 0.03, 1.5), 0.05, -9)
    return aus(s.x, 0.1)


@klang('w_shieldThrow', 3, -20.5, stimmen=2, rang=3, ton=0.04, pegel=1.0)
def w_schild(i, r):
    """Bruno, Schildwurf: schweres Metall, das rotierend davonfliegt."""
    L, k = 0.62, [1.0, 1.08, 0.94][i]
    s = Spur(L)
    dreh = 0.55 + 0.45 * np.sin(2 * np.pi * np.cumsum(kurve(L, (0, 11), (L, 17))) / SR - 1.2)
    s.leg(luftzug(L, ('schild', i), [(0, 380 * k), (0.12, 1100 * k), (L, 700 * k)], 1.5, [(0, 0), (0.05, 0.9), (0.14, 1), (0.4, 0.4), (L, 0)]) * dreh, 0, 0)
    s.leg(probe(f'impact/impactPlate_medium_00{i}', 0, 0.35, 1.1 * k, hp=200, weich=0.15), 0, -8)
    s.leg(moden(0.5, [(612 * k, 1, 0.15), (1433 * k, 0.6, 0.12), (2266 * k, 0.45, 0.08), (3350 * k, 0.25, 0.05)], i) * dreh[:n_von(0.5)], 0.01, -13)
    s.leg(fallton(0.15, 230, 95, 0.04, 0.02, 1.6), 0, -6)
    return aus(s.x, 0.2)


@klang('w_lance', 3, -20.5, stimmen=2, rang=3, ton=0.05, pegel=1.0)
def w_lanze(i, r):
    """Bruno, Lanzenstoß: blitzschneller Stich nach vorn mit hellem Zing."""
    k, s = [1.0, 1.12, 0.93][i], Spur(0.42)
    s.leg(luftzug(0.24, ('lanze', i), [(0, 700 * k), (0.07, 2700 * k), (0.24, 1500 * k)], 1.4, [(0, 0.1), (0.045, 1), (0.1, 0.35), (0.24, 0)]), 0, -1)
    s.leg(moden(0.36, [(1870 * k, 1, 0.11), (2805 * k, 0.8, 0.09), (4260 * k, 0.5, 0.06), (5900 * k, 0.3, 0.04)], i), 0.03, -14)
    s.leg(probe(f'impact/impactMetal_medium_00{i}', 0, 0.12, 1.2, hp=400), 0.02, -11)
    s.leg(fallton(0.18, 240, 80, 0.05, 0.02, 1.9), 0.02, -3)
    return aus(s.x, 0.14)


@klang('w_hammers', 2, -20.5, stimmen=1, rang=3, ton=0.03, pegel=1.0)
def w_haemmer(i, r):
    """Bruno, Himmelshämmer: drei wuchtige Umdrehungen und ein heller Glockenton (D und A)."""
    L, s = 0.95, Spur(0.95)
    for j in range(3):
        g = luftzug(0.3, ('hammer', i, j), [(0, 240 + 60 * j), (0.12, 820 + 140 * j), (0.3, 300 + 60 * j)], 1.6, [(0, 0), (0.1, 0.9), (0.13, 1), (0.3, 0)])
        s.leg(g, 0.19 * j, -1 - 3 * j)
    s.leg(probe(f'impact/impactMetal_heavy_00{i}', 0, 0.2, 0.9, hp=120), 0, -5)
    for f, t, p in ((hz('D5'), 0.02, -13), (hz('A5'), 0.05, -16), (hz('D6'), 0.09, -20)):
        s.leg(glas(f, 0.85, 0.3, i), t, p)
    s.leg(fallton(0.2, 190, 70, 0.06, 0.03, 1.8), 0, -4)
    return aus(s.x, 0.3)


@klang('w_longbow', 4, -21.0, stimmen=2, rang=3, ton=0.05, pegel=1.5)
def w_bogen(i, r):
    """Lyra, Langbogen: Sehne schnalzt, Pfeil zischt davon."""
    k, s = [1.0, 1.1, 0.93, 1.05][i], Spur(0.36)
    seh = saite(0.22, 104 * k, ('sehne', i), 0.84, 0.35) + 0.7 * saite(0.22, 208 * k, ('sehne2', i), 0.80, 0.55)
    s.leg(n1(hoch(seh, 95)), 0, -1)
    s.leg(fallton(0.14, 310 * k, 150 * k, 0.03, 0.02, 1.8, 0.5), 0, -5)
    s.leg(probe(f'impact/impactWood_light_00{i}', 0, 0.07, 1.25 * k, hp=300), 0, -7)
    s.leg(luftzug(0.3, ('pfeil', i), [(0, 4400 * k), (0.06, 3400 * k), (0.3, 1500 * k)], 1.1, [(0, 0), (0.012, 1), (0.09, 0.5), (0.3, 0)]), 0.012, -5)
    s.leg(klick(('bo', i), 1200, 4200, 0.004), 0, -11)
    return aus(s.x, 0.12)


@klang('w_arrowRain', 2, -21.0, stimmen=1, rang=3, ton=0.03, pegel=1.0)
def w_pfeilregen(i, r):
    """Lyra, Pfeilregen: ganze Salve steigt auf und prasselt herunter."""
    L, s = 1.35, Spur(1.35)
    for j in range(5):
        s.leg(w_bogen((i + j) % 4, r), 0.028 * j + r.uniform(0, 0.012), -6 - j)
    s.leg(luftzug(0.5, ('regen', i), [(0, 1300), (0.3, 3600), (0.5, 4300)], 1.0, [(0, 0), (0.12, 0.8), (0.3, 0.5), (0.5, 0)]), 0.06, -12)
    for j in range(13):  # Einschläge
        t = 0.42 + j * 0.062 + r.uniform(-0.02, 0.02)
        s.leg(luftzug(0.12, ('fall', i, j), [(0, 4200), (0.12, 2000)], 1.0, [(0, 0), (0.07, 1), (0.12, 0)]), t - 0.08, -15 - 4 * r.random())
        s.leg(probe(f'impact/impactWood_light_00{j % 5}', 0, 0.06, r.uniform(1.0, 1.5), hp=260), t, -10 - 6 * r.random() - j * 0.4)
    return aus(s.x, 0.2)


@klang('w_knives', 4, -22.5, stimmen=2, rang=3, ton=0.06, pegel=1.5)
def w_messer(i, r):
    """Lyra, Wurfmesser: kurzes, scharfes Schnalzen."""
    k, s = [1.0, 1.12, 0.92, 1.06][i], Spur(0.24)
    s.leg(luftzug(0.2, ('messer', i), [(0, 2200 * k), (0.03, 4600 * k), (0.2, 2300 * k)], 1.1, [(0, 0.2), (0.02, 1), (0.07, 0.4), (0.2, 0)]), 0, -3)
    s.leg(moden(0.16, [(3250 * k, 1, 0.03), (4980 * k, 0.6, 0.02), (6720 * k, 0.4, 0.015)], i), 0, -15)
    s.leg(probe(f'impact/impactMetal_light_00{i}', 0, 0.06, 0.8 * k, hp=700), 0, -16)
    s.leg(fallton(0.08, 420, 200, 0.018, 0.012, 1.4), 0, -8)
    return aus(s.x, 0.08)


@klang('w_vines', 2, -20.0, stimmen=1, rang=3, ton=0.05, pegel=1.0)
def w_ranken(i, r):
    """Lyra, Dornenranken: Erde bricht auf, Holz knarzt, Blätter rascheln."""
    L, s = 0.95, Spur(0.95)
    s.leg(fallton(0.4, 130, 48, 0.12, 0.04, 2.0, 0.4), 0, -3)
    s.leg(probe(f'impact/impactMining_00{i}', 0, 0.35, 1.0, hp=70), 0, -4)
    s.leg(probe(f'rpg/creak_{i + 1}', 0.02, 0.55, 0.72, hp=180, tp=5000, weich=0.15), 0.03, -9)
    for j in range(4):
        s.leg(probe(f'impact/impactWood_light_00{(i + j) % 5}', 0, 0.07, 0.7 + 0.12 * j, hp=180), 0.04 + 0.075 * j + r.uniform(0, 0.02), -8 - 2 * j)
    s.leg(luftzug(0.8, ('ranken', i), [(0, 2600), (0.3, 4800), (0.8, 3000)], 1.6, [(0, 0), (0.06, 1), (0.25, 0.5), (0.8, 0)]) * (0.6 + 0.4 * np.clip(tief(rauschen(0.8, ('rk', i)), 40) * 12, -1, 1)), 0.02, -12)
    return aus(handybass(s.x, -6), 0.3)


@klang('w_lightning', 4, -18.5, stimmen=2, rang=3, ton=0.05, pegel=1.5)
def w_blitzstab(i, r):
    """Zappo, Blitzstab: Blitz schlägt ein und knistert nach."""
    s = Spur(0.6)
    s.leg(_blitz(i, ('blitzstab', i), 0.5, [1.0, 1.1, 0.9, 1.05][i]), 0, 0)
    s.leg(luftzug(0.5, ('donner', i), [(0, 900), (0.1, 420), (0.5, 160)], 2.0, [(0, 1), (0.08, 0.6), (0.5, 0)]), 0.01, -8)
    return aus(s.x, 0.25)


@klang('w_fireball', 4, -20.5, stimmen=2, rang=3, ton=0.05, pegel=1.5)
def w_feuerball(i, r):
    """Zappo, Feuerball: Flamme flammt auf und rauscht davon."""
    k, L, s = [1.0, 1.1, 0.92, 1.05][i], 0.55, Spur(0.55)
    un = 1 + 0.5 * np.clip(tief(rauschen(L, ('fu', i)), 34, 2) * 13, -1, 1)
    s.leg(luftzug(L, ('feuer', i), [(0, 260 * k), (0.08, 950 * k), (0.25, 620 * k), (L, 300 * k)], 2.1, [(0, 0.2), (0.05, 1), (0.16, 0.6), (L, 0)]) * un, 0, 0)
    s.leg(fallton(0.26, 210 * k, 62, 0.07, 0.03, 2.0), 0, -4)
    for _ in range(9):
        t = r.uniform(0.02, 0.38)
        s.leg(klick(r.integers(1 << 30), 2200, 7000, 0.0015, 0.012), t, -13 - 10 * r.random())
    f = kurve(0.3, (0, 420 * k), (0.06, 760 * k), (0.3, 330 * k), exp=True)
    s.leg(n1(welle(f + 60 * welle(np.full(n_von(0.3), 31.0))) * abfall(0.3, 0.09, 0.01)), 0, -13)
    return aus(s.x, 0.2)


@klang('w_meteor', 2, -22.0, stimmen=1, rang=3, ton=0.03, pegel=1.0)
def w_meteor(i, r):
    """Zappo, Meteor: fällt 0,6 s lang pfeifend vom Himmel (danach kommt der Knall)."""
    L = 0.72
    s = Spur(L)
    f = kurve(L, (0, [1700, 1900][i]), (L, [430, 480][i]), exp=True)
    p = np.interp(zeit(L), [0, 0.12, 0.55, 0.66, L], [0, 0.35, 1, 0.8, 0])
    s.leg(n1(welle(f + 14 * welle(np.full(len(f), 23.0)))) * p, 0, -11)
    s.leg(luftzug(L, ('meteor', i), [(0, 2400), (L, 420)], 1.7, [(0, 0.1), (0.5, 0.9), (0.66, 1), (L, 0)]), 0, -2)
    s.leg(luftzug(L, ('met2', i), [(0, 130), (L, 180)], 1.6, [(0, 0), (0.6, 1), (L, 0)]), 0, -5)
    return s.x


@klang('w_vortex', 2, -19.5, stimmen=1, rang=3, ton=0.03, pegel=1.0)
def w_strudel(i, r):
    """Zappo, Schwarzes Loch: tiefer Sog, der alles einsaugt."""
    return _sog(i, 1.35, ('vortex', i), 1.0)


def _sog(i, L, sw, k):
    s = Spur(L)
    t = zeit(L)
    schweb = 0.62 + 0.38 * np.sin(2 * np.pi * np.cumsum(kurve(L, (0, 4), (L * 0.7, 11), (L, 13))) / SR)
    for h, p in ((hz('D2'), 0), (hz('D2') * 1.013, -2), (hz('A2') * 0.996, -6), (hz('D3') * 1.006, -7), (hz('Dis3'), -13)):
        f = h * k * (1 + 0.5 * np.exp(-t / 0.08)) * (1 - 0.12 * (t / L) ** 2)
        s.leg(welle(f, 'saege') * 0.5, 0, p - 4)
    y = tief(s.x, 1500, 2) * np.interp(t, [0, 0.06, L * 0.55, L], [0, 1, 0.75, 0])
    s = Spur(L)
    s.leg(regal_tief(n1(saettige(n1(y), 2.4)), 170, -5) * schweb, 0, -3)
    s.leg(luftzug(L, sw, [(0, 260 * k), (0.1, 700 * k), (L * 0.75, 1900 * k), (L, 2600 * k)], 1.3, [(0, 0), (0.08, 0.8), (L * 0.6, 0.55), (L, 0)]) * schweb, 0, -2)
    s.leg(fallton(0.3, 150 * k, 44, 0.09, 0.05, 1.9), 0, -5)
    return aus(s.x, L * 0.35)


@klang('sog', 2, -20.5, stimmen=1, rang=2, ton=0.05, pegel=1.0)
def sog(i, r):
    """Dunkler Zauber der Bosse (Totenköpfe, Teleport)."""
    return _sog(i, 0.8, ('sog', i), 1.25)


@klang('w_arcaneBeam', 2, -21.0, stimmen=1, rang=3, ton=0.02, pegel=1.0)
def w_strahl(i, r):
    """Zappo, Arkanstrahl: summender Lichtstrahl (1,5 s, D und A mit Schwebung)."""
    L, s = 1.65, Spur(1.65)
    t = zeit(L)
    p = np.interp(t, [0, 0.03, 0.2, 1.35, L], [0, 1, 0.72, 0.6, 0])
    for h, g, det in (('D3', 0, 1.0), ('D3', -1, 1.007), ('A3', -4, 0.996), ('D4', -6, 1.004), ('A4', -12, 1.0)):
        s.leg(welle(hz(h) * det * (1 + 0.25 * np.exp(-t / 0.04)), 'saege') * 0.5, 0, g - 4)
    zit = 0.72 + 0.28 * np.sin(2 * np.pi * (13 + i) * t)
    y = band(s.x, 170, 2600, 1) * p * zit
    s = Spur(L)
    s.leg(n1(saettige(n1(y), 1.8)), 0, -2)
    s.leg(luftzug(L, ('strahl', i), [(0, 2200), (0.1, 4800), (L, 4000)], 1.2, [(0, 0), (0.04, 1), (0.25, 0.4), (1.3, 0.3), (L, 0)]) * zit, 0, -13)
    s.leg(glas(hz('A5'), 0.5, 0.12, i), 0, -14)
    return aus(s.x, 0.25)


@klang('w_shuriken', 4, -22.5, stimmen=2, rang=3, ton=0.06, pegel=1.5)
def w_shuriken(i, r):
    """Kenji, Shuriken: schwirrender Wurfstern."""
    k, L, s = [1.0, 1.1, 0.92, 1.05][i], 0.3, Spur(0.3)
    dreh = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(kurve(L, (0, 34), (L, 46))) / SR) ** 1
    s.leg(luftzug(L, ('shur', i), [(0, 3000 * k), (0.05, 5600 * k), (L, 3600 * k)], 1.0, [(0, 0.2), (0.02, 1), (0.12, 0.5), (L, 0)]) * dreh, 0, -3)
    s.leg(moden(0.26, [(2890 * k, 1, 0.05), (4130 * k, 0.8, 0.04), (6070 * k, 0.5, 0.03)], i) * dreh[:n_von(0.26)], 0, -13)
    s.leg(luftzug(0.14, ('shu2', i), [(0, 900 * k), (0.05, 1700 * k), (0.14, 800 * k)], 1.4, [(0, 0), (0.03, 1), (0.14, 0)]), 0, -6)
    s.leg(fallton(0.07, 480, 230, 0.015, 0.01, 1.4), 0, -10)
    return aus(s.x, 0.1)


@klang('w_kunai', 4, -22.0, stimmen=2, rang=3, ton=0.06, pegel=1.5)
def w_kunai(i, r):
    """Kenji, Kunai: dichter, dunkler als das Messer, mit Stoffrascheln."""
    k, s = [1.0, 1.1, 0.92, 1.05][i], Spur(0.26)
    s.leg(luftzug(0.22, ('kunai', i), [(0, 1500 * k), (0.03, 3300 * k), (0.22, 1400 * k)], 1.2, [(0, 0.2), (0.02, 1), (0.08, 0.4), (0.22, 0)]), 0, -2)
    s.leg(probe('rpg/metal_click', 0.0, 0.09, [1.1, 1.3, 1.0, 1.2][i], hp=900), 0, -13)
    s.leg(moden(0.2, [(2240 * k, 1, 0.035), (3710 * k, 0.6, 0.025)], i), 0.004, -16)
    s.leg(fallton(0.1, 360, 150, 0.022, 0.012, 1.6), 0, -6)
    return aus(s.x, 0.08)


@klang('w_dragonBlade', 3, -20.0, stimmen=2, rang=3, ton=0.04, pegel=1.0)
def w_drachenklinge(i, r):
    """Kenji, Drachenklinge: großer Bogen mit fauchendem Drachen."""
    k, L, s = [1.0, 1.08, 0.94][i], 0.8, Spur(0.8)
    dreh = 0.6 + 0.4 * np.sin(2 * np.pi * np.cumsum(kurve(L, (0, 8), (L, 13))) / SR - 1)
    s.leg(luftzug(L, ('drache', i), [(0, 380 * k), (0.12, 1500 * k), (0.4, 900 * k), (L, 500 * k)], 1.7, [(0, 0), (0.08, 1), (0.25, 0.6), (L, 0)]) * dreh, 0, 0)
    f = kurve(0.6, (0, 92 * k), (0.12, 138 * k), (0.6, 74 * k), exp=True)
    knurr = welle(f * (1 + 0.22 * welle(np.full(n_von(0.6), 27.0))), 'saege') * np.interp(zeit(0.6), [0, 0.05, 0.3, 0.6], [0, 1, 0.5, 0])
    s.leg(n1(band(saettige(n1(knurr), 2.5), 160, 1900, 1)), 0.02, -6)
    s.leg(probe(f'rpg/knife_slice{["_2", "", "_2"][i]}', 0, 0.25, 0.68 * k, hp=1500, tp=8000, weich=0.12), 0.04, -14)
    s.leg(fallton(0.2, 220, 78, 0.05, 0.03, 1.8), 0.02, -5)
    return aus(s.x, 0.3)


@klang('w_smokeBomb', 2, -20.0, stimmen=1, rang=3, ton=0.05, pegel=1.0)
def w_rauchbombe(i, r):
    """Kenji, Rauchbombe: kleiner Knall, dann zischender Rauch."""
    s = Spur(1.0)
    s.leg(fallton(0.22, 260, 90, 0.05, 0.02, 2.2), 0, -1)
    s.leg(klick(('rb', i), 900, 6000, 0.008, 0.06), 0, -5)
    s.leg(puff(i, r), 0.02, -1)
    s.leg(luftzug(0.95, ('rauch', i), [(0, 5200), (0.95, 3000)], 1.4, [(0, 0.3), (0.08, 1), (0.3, 0.5), (0.95, 0)]), 0.03, -13)
    return aus(s.x, 0.3)


@klang('w_kusarigama', 3, -20.5, stimmen=2, rang=3, ton=0.05, pegel=1.0)
def w_kettensichel(i, r):
    """Kenji, Kettensichel: Kette rasselt, Klinge kreist einmal herum (0,55 s)."""
    k, L, s = [1.0, 1.08, 0.94][i], 0.72, Spur(0.72)
    s.leg(luftzug(0.62, ('sichel', i), [(0, 500 * k), (0.16, 1700 * k), (0.32, 900 * k), (0.46, 2000 * k), (0.62, 800 * k)], 1.4,
                  [(0, 0), (0.12, 0.8), (0.17, 1), (0.31, 0.35), (0.45, 0.9), (0.62, 0)]), 0, 0)
    ke = probe(f'oculus/CHAINMvmt_ChainsCreepy_OS_0{1 + i % 2}', [0.35, 0.3, 0.9][i], [1.0, 0.95, 1.55][i], 1.15, hp=700, weich=0.2, sofort=False)
    s.leg(ein(ke, 0.02), 0, -10)
    s.leg(moden(0.4, [(2630 * k, 1, 0.09), (3940 * k, 0.6, 0.06)], i), 0.13, -19)
    s.leg(fallton(0.14, 210, 90, 0.035, 0.02, 1.6), 0, -7)
    return aus(s.x, 0.2)


@klang('w_bombs', 3, -23.0, stimmen=2, rang=3, ton=0.05, pegel=1.0)
def w_bombe(i, r):
    """Grumbel, Bomben: schwerer Wurf, die Lunte zischt."""
    k, L, s = [1.0, 1.1, 0.92][i], 0.55, Spur(0.55)
    s.leg(luftzug(0.32, ('bombe', i), [(0, 260 * k), (0.12, 820 * k), (0.32, 420 * k)], 1.7, [(0, 0), (0.08, 0.9), (0.13, 1), (0.32, 0)]), 0, 0)
    s.leg(probe(f'impact/impactWood_heavy_00{i}', 0, 0.12, 1.2 * k, hp=80), 0, -5)
    s.leg(luftzug(0.5, ('lunte', i), [(0, 6200), (0.5, 7200)], 0.9, [(0, 0), (0.05, 0.8), (0.4, 0.7), (0.5, 0)]) * (0.6 + 0.4 * np.clip(tief(rauschen(0.5, ('lz', i)), 70) * 9, -1, 1)), 0.04, -15)
    return aus(s.x, 0.12)


@klang('w_quake', 3, -14.5, stimmen=2, rang=3, ton=0.04, pegel=1.0)
def w_beben(i, r):
    """Grumbel, Erdbeben: Hammer in den Boden, die Erde grollt und bricht."""
    L, s = 1.15, Spur(1.15)
    s.leg(stampf(i, r), 0, 0)
    s.leg(probe(f'impact/impactMetal_heavy_00{i}', 0, 0.2, 0.75, hp=90), 0, -6)
    gr = luftzug(1.1, ('beben', i), [(0, 90), (0.3, 130), (1.1, 80)], 1.6, [(0, 0), (0.08, 1), (0.4, 0.6), (1.1, 0)])
    s.leg(n1(saettige(gr * (1 + 0.6 * np.sin(2 * np.pi * 19 * zeit(1.1))), 2.5)), 0.02, -6)
    s.leg(truemmer(L, ('bebent', i), 24, 450, 2600, 0.05, 0.28), 0, -1)
    s.leg(probe('oculus/METLImpt_MetalHitSurface_OS_05', 0, 0.3, [0.8, 0.88, 0.74][i], hp=160, tp=5000, weich=0.12), 0, -5)
    return aus(verdichte(s.x, -12, 2.2), 0.35)


@klang('w_mines', 3, -25.0, stimmen=1, rang=2, ton=0.04, pegel=1.0)
def w_mine(i, r):
    """Grumbel, Minen: Metall klickt ein, leises Piepsen – scharf."""
    s = Spur(0.34)
    s.leg(probe(f'impact/impactPlate_light_00{i}', 0, 0.12, 1.2, hp=260), 0, -2)
    s.leg(probe('rpg/metal_latch', 0, 0.1, [1.0, 1.1, 0.92][i], hp=500), 0.07, -9)
    f = hz(['A5', 'A5', 'H5'][i])
    s.leg(n1(tief(welle(np.full(n_von(0.05), f), 'rechteck'), 4000)) * np.interp(zeit(0.05), [0, 0.004, 0.04, 0.05], [0, 1, 1, 0]), 0.2, -16)
    return aus(s.x, 0.05)


@klang('w_turret', 2, -20.0, stimmen=1, rang=3, ton=0.03, pegel=1.0)
def w_turm(i, r):
    """Grumbel, Kanonenturm: rastet mit drei Hammerschlägen ein."""
    s = Spur(0.8)
    s.leg(probe(f'impact/impactPlank_medium_00{i}', 0, 0.3, 0.9, hp=70), 0, -1)
    s.leg(fallton(0.2, 170, 65, 0.05, 0.03, 1.9), 0, -3)
    for j, t in enumerate((0.13, 0.25, 0.37)):
        s.leg(probe(f'impact/impactMetal_medium_00{(i + j) % 5}', 0, 0.2, 1.0 + 0.09 * j, hp=220), t, -4 - j * 0.5)
        s.leg(moden(0.25, [(1180 * (1 + 0.12 * j), 1, 0.05), (2710 * (1 + 0.12 * j), 0.6, 0.03)], j), t, -14)
    s.leg(probe('rpg/metal_latch', 0, 0.14, 0.85, hp=300), 0.5, -5)
    return aus(s.x, 0.12)


@klang('w_pickaxe', 3, -21.0, stimmen=2, rang=3, ton=0.05, pegel=1.0)
def w_hacke(i, r):
    """Grumbel, Spitzhacken: hoher Wurf mit Drehung und Metallklang."""
    k, L, s = [1.0, 1.1, 0.92][i], 0.55, Spur(0.55)
    dreh = 0.5 + 0.5 * np.sin(2 * np.pi * np.cumsum(kurve(L, (0, 9), (L, 13))) / SR - 1.3)
    s.leg(luftzug(L, ('hacke', i), [(0, 300 * k), (0.12, 1050 * k), (L, 650 * k)], 1.6, [(0, 0.1), (0.09, 1), (0.25, 0.5), (L, 0)]) * dreh, 0, 0)
    s.leg(probe(f'impact/impactMetal_medium_00{i + 1}', 0, 0.16, 0.95 * k, hp=250), 0, -7)
    s.leg(moden(0.4, [(1560 * k, 1, 0.09), (2930 * k, 0.6, 0.06), (4400 * k, 0.35, 0.04)], i), 0.005, -16)
    s.leg(fallton(0.15, 240, 90, 0.04, 0.02, 1.7), 0, -4)
    return aus(s.x, 0.16)


@klang('schuss', 3, -23.0, stimmen=2, rang=2, ton=0.06, pegel=1.5)
def schuss(i, r):
    """Allgemeines Geschoss."""
    return w_messer(i, r)


@klang('kanone', 4, -21.0, stimmen=3, rang=2, ton=0.06, pegel=1.5)
def kanone(i, r):
    """Kanonenturm feuert: kurzes, knackiges Pomp."""
    k, s = [1.0, 1.1, 0.92, 1.05][i], Spur(0.32)
    s.leg(fallton(0.24, 330 * k, 92 * k, 0.05, 0.018, 2.4, 0.5), 0, 0)
    s.leg(luftzug(0.28, ('kan', i), [(0, 2200 * k), (0.05, 900 * k), (0.28, 380)], 1.9, [(0, 1), (0.04, 0.6), (0.28, 0)]), 0, 0)
    s.leg(probe(f'impact/impactMetal_medium_00{i}', 0, 0.09, 0.9 * k, hp=350), 0, -7)
    s.leg(klick(('ka', i), 1000, 7000, 0.006), 0, -4)
    return aus(handybass(s.x, -8), 0.1)


@klang('schrei', 3, -26.0, stimmen=1, rang=2, ton=0.05, pegel=1.0)
def schrei(i, r):
    """Falke stößt herab: heller, rauer Greifvogelruf."""
    k, L = [1.0, 1.08, 0.94][i], 0.5
    t = zeit(L)
    f = kurve(L, (0, 2050 * k), (0.05, 2900 * k), (0.16, 2650 * k), (0.42, 1900 * k), (L, 1700 * k), exp=True)
    f = f * (1 + 0.012 * np.sin(2 * np.pi * 34 * t) + 0.01 * np.clip(tief(rauschen(L, ('sf', i)), 60) * 9, -1, 1))
    y = welle(f) + 0.5 * welle(2 * f) + 0.22 * welle(3 * f)
    rau = 0.7 + 0.3 * np.clip(tief(rauschen(L, ('sr', i)), 220) * 6, -1, 1)
    y = y * rau * np.interp(t, [0, 0.025, 0.2, 0.42, L], [0, 1, 0.75, 0.25, 0])
    y = n1(y) + 0.35 * luftzug(L, ('sl', i), [(0, 3000), (L, 2400)], 0.8, [(0, 0), (0.03, 1), (0.3, 0.4), (L, 0)])
    return hall(hoch(y, 900), 0.5, 0.12, schwanz=0.25)


@klang('stampf', 3, -15.0, stimmen=2, rang=3, ton=0.05, pegel=1.0)
def stampf(i, r):
    """Schwerer Schlag auf den Boden (Bosslandung, Druckwelle)."""
    L, s = 0.9, Spur(0.9)
    s.leg(fallton(0.7, [118, 108, 126][i], [38, 35, 41][i], 0.17, 0.05, 2.4, 0.5), 0, -2)
    s.leg(probe(f'impact/impactSoft_heavy_00{i}', 0, 0.4, 0.9), 0, -7)
    s.leg(probe(f'impact/impactMining_00{i + 1}', 0, 0.4, 0.95, hp=110), 0, -5)
    s.leg(probe(f'impact/impactPlank_medium_00{i + 2}', 0, 0.2, 0.8, hp=150), 0, -4)
    s.leg(luftzug(0.6, ('stampf', i), [(0, 2200), (0.06, 1000), (0.6, 360)], 2.3, [(0, 1), (0.05, 0.7), (0.22, 0.25), (0.6, 0)]), 0, -1)
    s.leg(klick(('st', i), 500, 5000, 0.009, 0.06), 0, -3)
    s.leg(truemmer(L, ('stt', i), 16, 450, 2400, 0.07, 0.2), 0, -4)
    return aus(verdichte(handybass(s.x, -8), -13, 2.2), 0.3)


@klang('puff', 3, -23.0, stimmen=2, rang=2, ton=0.06, pegel=1.0)
def puff(i, r):
    """Rauch- oder Giftwolke: weiches Verpuffen."""
    k, L, s = [1.0, 1.12, 0.9][i], 0.6, Spur(0.6)
    s.leg(luftzug(L, ('puff', i), [(0, 1500 * k), (0.07, 800 * k), (L, 420 * k)], 2.0, [(0, 0), (0.02, 1), (0.12, 0.6), (L, 0)]), 0, 0)
    s.leg(fallton(0.16, 220 * k, 95, 0.04, 0.03, 1.5), 0, -5)
    return aus(s.x, 0.25)


# ====================================================================================
#  SPIELFIGUR
# ====================================================================================
@klang('sprung', 3, -25.0, paket='kampf', stimmen=2, rang=3, ton=0.04, pegel=1.0)
def sprung(i, r):
    """Absprung: federnder, kurzer Hüpfer nach oben."""
    k, s = [1.0, 1.07, 0.94][i], Spur(0.26)
    f = kurve(0.16, (0, 235 * k), (0.05, 330 * k), (0.16, 590 * k), exp=True)
    s.leg(n1((welle(f) + 0.25 * welle(2 * f)) * np.interp(zeit(0.16), [0, 0.008, 0.06, 0.16], [0, 1, 0.55, 0])), 0, -3)
    s.leg(luftzug(0.22, ('sprung', i), [(0, 700 * k), (0.12, 1900 * k), (0.22, 2400 * k)], 1.4, [(0, 0.3), (0.05, 1), (0.22, 0)]), 0, -7)
    s.leg(probe(f'impact/footstep_grass_00{i}', 0, 0.09, 1.1, hp=140), 0, -6)
    return aus(s.x, 0.06)


@klang('sprint', 3, -21.5, stimmen=1, rang=4, ton=0.05, pegel=1.0)
def sprint(i, r):
    """Ausweich-Spurt: schneller Windstoß."""
    k, s = [1.0, 1.1, 0.92][i], Spur(0.45)
    s.leg(luftzug(0.42, ('sprint', i), [(0, 500 * k), (0.07, 2300 * k), (0.2, 1500 * k), (0.42, 600 * k)], 1.6, [(0, 0.1), (0.05, 1), (0.14, 0.6), (0.42, 0)]), 0, 0)
    s.leg(probe(f'oculus/WHSH_WhooshMedium_OS_0{i + 1}', 0, 0.24, 1.05 * k, hp=140, weich=0.08), 0.0, -4)
    s.leg(fallton(0.16, 190, 85, 0.04, 0.03, 1.5), 0, -8)
    return aus(s.x, 0.15)


@klang('schaden', 4, -16.0, stimmen=2, rang=5, ton=0.04, pegel=1.0)
def schaden(i, r):
    """Der Held wird getroffen: dumpfer Körpertreffer mit fallendem, rauem Ton – fällt sofort auf."""
    k, s = [1.0, 1.07, 0.94, 1.03][i], Spur(0.42)
    pu = lade(f'oculus/FGHTImpt_PunchHarder_OS_0{[2, 3, 2, 3][i]}')
    s.leg(n1(schnitt(hoch(beginn(pu), 75), 0, 0.3, 0.1)), 0, -2)
    s.leg(probe(f'impact/impactPunch_medium_00{i}', 0.005, 0.2, 0.85 * k, hp=150), 0, -3)
    f = kurve(0.3, (0, 470 * k), (0.05, 330 * k), (0.3, 165 * k), exp=True)
    o = (welle(f, 'saege') + 0.7 * welle(f * 1.06, 'saege')) * np.interp(zeit(0.3), [0, 0.006, 0.08, 0.3], [0, 1, 0.5, 0])
    s.leg(n1(tief(saettige(n1(o), 2.2), 1800)), 0, -6)
    s.leg(klick(('sch', i), 900, 4200, 0.007), 0, -8)
    return aus(s.x, 0.14)


def _schritt_gras(i, sw):
    """Tritt ins Gras: weicher Auftritt und Rascheln der Halme."""
    r = zufall((sw, i))
    s = Spur(0.24)
    s.leg(probe(f'impact/footstep_grass_00{i % 5}', 0, 0.12, r.uniform(0.92, 1.15), hp=110), 0, -3)
    for j in range(2):  # Ferse und Ballen: zwei kurze Raschler
        c = r.uniform(3200, 5200)
        g = luftzug(0.1, (sw, i, j), [(0, c), (0.1, c * 0.75)], 1.5, [(0, 0.2), (0.012, 1), (0.04, 0.45), (0.1, 0)])
        s.leg(g, 0.045 * j + r.uniform(0, 0.008), -7 - 3 * j)
    s.leg(fallton(0.08, 150, 80, 0.018, 0.012, 1.2, 0.2), 0, -8)
    return aus(s.x, 0.06)


@klang('schritt', 7, -31.0, stimmen=2, rang=0, ton=0.06, pegel=1.5)
def schritt(i, r):
    return _schritt_gras(i, 'schritt')


@klang('schrittS', 5, -30.5, stimmen=2, rang=0, ton=0.06, pegel=1.5)
def schritt_schnee(i, r):
    """Schritt im Schnee (Frostgipfel): Knirschen, darunter ein weicher Auftritt."""
    s = Spur(0.26)
    s.leg(probe(f'impact/footstep_snow_00{i}', 0, 0.2, r.uniform(0.95, 1.1), hp=250, weich=0.06), 0, -3)
    for j in range(26):  # Schneekristalle brechen: viele winzige Knackser, erst dicht, dann vereinzelt
        t = 0.004 + 0.13 * r.random() ** 1.5
        c = r.uniform(1500, 3800)
        s.leg(klick((i, 'schnee', j), c * 0.75, c * 1.5, r.uniform(0.0015, 0.004), 0.02), t, -8 - 7 * r.random() - 40 * t)
    s.leg(fallton(0.09, 140, 75, 0.02, 0.012, 1.2, 0.2), 0, -8)
    return aus(s.x, 0.06)


@klang('schrittW', 4, -28.5, stimmen=2, rang=0, ton=0.08, pegel=1.5)
def schritt_wasser(i, r):
    """Schritt im Teich: Platschen mit kleinen Tropfen."""
    s = Spur(0.36)
    s.leg(luftzug(0.26, ('platsch', i), [(0, 900), (0.05, 1900), (0.26, 1100)], 1.8, [(0, 0.3), (0.02, 1), (0.08, 0.45), (0.26, 0)]), 0, 0)
    s.leg(fallton(0.1, 240, 120, 0.025, 0.02, 1.3), 0, -6)
    for _ in range(5):  # Blasen: kurze, nach oben schnellende Töne
        f0 = r.uniform(500, 1100)
        d = r.uniform(0.02, 0.045)
        s.leg(welle(kurve(d, (0, f0), (d, f0 * r.uniform(1.5, 2.1)), exp=True)) * abfall(d, d * 0.4, 0.002), r.uniform(0.02, 0.24), -10 - 8 * r.random())
    return aus(s.x, 0.08)


@klang('landung', 3, -24.0, stimmen=1, rang=2, ton=0.05, pegel=1.0)
def landung(i, r):
    """Landen nach dem Sprung: dumpfer Aufsetzer, Gras federt."""
    s = Spur(0.36)
    s.leg(fallton(0.2, 165, 62, 0.045, 0.02, 1.7), 0, -1)
    s.leg(probe(f'impact/impactSoft_medium_00{i}', 0, 0.12, 1.1), 0, -4)
    s.leg(_schritt_gras(i, 'land1'), 0, -2)
    s.leg(_schritt_gras(i + 2, 'land2'), 0.03, -5)
    s.leg(luftzug(0.26, ('land', i), [(0, 2400), (0.26, 1300)], 2.0, [(0, 0.5), (0.02, 1), (0.1, 0.3), (0.26, 0)]), 0.005, -2)
    s.leg(probe(f'impact/impactPunch_medium_00{i}', 0.005, 0.14, 1.0, hp=170), 0, -5)
    return aus(s.x, 0.1)


@klang('herz', 1, -25.5, stimmen=1, rang=3, ton=0.0, pegel=0.0)
def herz(i, r):
    """Wenig Leben: ein leiser Herzschlag (Bu-bumm). Obertöne machen ihn auch auf dem Handy hörbar."""
    s = Spur(0.6)
    for t, f, p in ((0.0, 92, 0), (0.2, 76, 1.5)):
        s.leg(fallton(0.22, f * 1.8, f, 0.05, 0.02, 3.2, 0.8), t, p - 3)
        s.leg(band(fallton(0.16, f * 5.4, f * 4.0, 0.034, 0.015, 3.0, 0.8), 280, 900, 1), t, p + 1)
        s.leg(probe('impact/impactPunch_medium_004', 0.004, 0.12, 0.85, hp=220, tp=1100), t, p - 3)
    y = s.x - np.mean(s.x)
    return aus(hoch(y, 35), 0.1)


# ====================================================================================
#  SAMMELN UND BELOHNUNG (alle Töne aus D-E-G-A-H)
# ====================================================================================
STUFEN = [0, 2, 5, 7, 9, 12, 14, 17, 19, 21, 24]   # Tonleiter für schnelles Sammeln


def pling(q, tau, sw):
    """Einzelne Münze: metallische Teiltöne über dem Grundton q."""
    return moden(0.33, [(q, 1, tau), (q * 1.004, 0.5, tau * 0.8), (q * 1.51, 0.38, tau * 0.45), (q * 2.36, 0.42, tau * 0.4), (q * 3.41, 0.26, tau * 0.25), (q * 4.93, 0.14, tau * 0.14)], sw)


@klang('muenze', 9, -25.0, paket='kampf', stimmen=4, rang=1, ton=0.004, pegel=1.0)
def muenze(i, r):
    """Münze fällt auf Münzen: zwei schnelle, metallische Anschläge; jede Variante eine Stufe höher
    (schnelles Sammeln klettert die Leiter hoch)."""
    f = hz('A5') * 2 ** (STUFEN[i] / 12)
    s = Spur(0.36)
    s.leg(pling(f, 0.022, i), 0, -4)
    s.leg(pling(f * 1.002, 0.075, i + 20), 0.034, 0)
    s.leg(probe('oculus/OBJCoin_CoinDrop_OS_01', 0, 0.09, 0.8, hp=2500, tp=11000), 0.0, -12)
    s.leg(klick(('mu', i), 3000, 8000, 0.0015, 0.01), 0, -13)
    return aus(tief(s.x, 11500, 1), 0.12)


@klang('kristall', 11, -28.0, paket='kampf', stimmen=4, rang=0, ton=0.004, pegel=1.5)
def kristall(i, r):
    """Erfahrungskristall: weicher Kalimba-Tupfer; jede Variante eine Stufe höher."""
    f = hz('D5') * 2 ** (STUFEN[i] / 12)
    s = Spur(0.3)
    tau = 0.075 - 0.003 * i
    s.leg(moden(0.28, [(f, 1, tau), (f * 2.0, 0.16, tau * 0.5), (f * 5.9, 0.13, 0.012), (f * 3.0, 0.06, tau * 0.3)], i), 0, 0)
    s.leg(klick(('kr', i), 2000, 6000, 0.0015, 0.01), 0, -20)
    return aus(s.x, 0.1)


@klang('nimm', 2, -21.5, paket='menue', stimmen=2, rang=3, ton=0.01, pegel=0.5)
def nimm(i, r):
    """Etwas eingesammelt oder gewählt: zwei helle Töne nach oben."""
    s = Spur(0.5)
    a, b = (('G5', 'A5'), ('A5', 'E6'))[i]
    s.leg(stab(hz(a), 0.4, 0.09, 0.5, i), 0, -3)
    s.leg(stab(hz(b), 0.45, 0.16, 0.5, i + 5), 0.07, 0)
    s.leg(fallton(0.1, 320, 160, 0.025, 0.015, 1.4), 0, -9)
    return aus(s.x, 0.15)


@klang('stufe', 2, -15.5, paket='gross', stereo=True, stimmen=1, rang=5, ton=0.0, pegel=0.0)
def stufe(i, r):
    """Stufenaufstieg: Druckwelle, dann drei Töne nach oben (D A D) mit Akkord und Funkeln."""
    L, s = 1.9, Spur(1.9, True)
    s.leg(fallton(0.5, 190, 55, 0.14, 0.05, 2.0, 0.4), 0, -7)
    s.leg(luftzug(0.5, ('stufe', i), [(0, 500), (0.35, 3800), (0.5, 5200)], 1.6, [(0, 0.2), (0.25, 1), (0.5, 0)], True), 0, -13)
    folge = [('D5', 0.0), ('A5', 0.075), ('D6', 0.15)] if i == 0 else [('D5', 0.0), ('G5', 0.06), ('A5', 0.12), ('D6', 0.18)]
    for j, (n, t) in enumerate(folge):
        s.leg(stab(hz(n), 0.9, 0.2, 0.7, j), t, -4, -0.3 + 0.3 * j)
        s.leg(glas(hz(n) * 2, 0.8, 0.2, j), t, -17, 0.3 - 0.3 * j)
    t1 = folge[-1][1]
    # Schlussakkord D-A-D-E (offen, passt zu jeder Tonart der Musik): Harfe, Trompeten, Streicher
    s.leg(sf_ton([(0.0, 0.9, midi(n), 104) for n in ('D4', 'A4', 'D5')], 0, 61, 1.6, regler=((0, 7, 110),)), t1, -10)
    s.leg(sf_ton([(0.01 * j, 1.0, midi(n), 92) for j, n in enumerate(('D4', 'A4', 'D5', 'E5', 'A5', 'D6'))], 0, 46, 1.7), t1, -8)
    s.leg(glitzer(1.3, ('stufe', i), 20, 'D6', 'A7', 0.8), t1, -12)
    return hall(begrenze(s.x, 0.95), 1.1, 0.13, True, 0.4)


@klang('truhe', 2, -18.0, paket='gross', stereo=True, stimmen=1, rang=4, ton=0.0, pegel=0.0)
def truhe(i, r):
    """Truhe geht auf: Riegel, knarrender Deckel, Goldglanz steigt heraus."""
    L, s = 1.75, Spur(1.75, True)
    s.leg(probe('rpg/metal_latch', 0, 0.2, 0.85, hp=200), 0, -4, -0.1)
    s.leg(probe(f'impact/impactWood_heavy_00{i}', 0, 0.2, 1.0, hp=60), 0.015, -3)
    s.leg(probe(f'rpg/creak_{2 + i}', 0, 0.34, 1.05, hp=250, tp=6000, weich=0.1), 0.06, -9, 0.15)
    s.leg(probe(f'impact/impactPlank_medium_00{i + 1}', 0, 0.2, 1.0, hp=70), 0.36, -6)
    leiter = ['D5', 'E5', 'G5', 'A5', 'H5', 'D6', 'E6', 'G6', 'A6', 'D7']
    s.leg(sf_ton([(0.045 * j, 0.8, midi(n), 70 + 4 * j) for j, n in enumerate(leiter)], 0, 46, 1.4), 0.3, -4)
    s.leg(glitzer(1.2, ('truhe', i), 22, 'D6', 'A7', 0.9), 0.42, -8)
    s.leg(probe('rpg/handle_coins', 0, 0.55, 1.0, hp=1500, weich=0.2), 0.48, -14, 0.2)
    return hall(s.x, 0.9, 0.12, True, 0.35)


@klang('goldregen', 2, -14.5, paket='gross', stereo=True, stimmen=1, rang=5, ton=0.0, pegel=0.0)
def goldregen(i, r):
    """Schatzkobold gefangen: Der Sack platzt, Münzen prasseln, darüber ein kleiner Glanz-Akkord."""
    L, s = 1.9, Spur(1.9, True)
    s.leg(probe(f'impact/impactSoft_heavy_00{i + 1}', 0, 0.2, 0.9, hp=70), 0, -6)
    s.leg(fallton(0.2, 260, 90, 0.05, 0.02, 2.0, 0.4), 0, -9)
    s.leg(probe(['rpg/handle_coins', 'rpg/handle_coins_2'][i], 0, 0.7, 1.05, hp=1400, weich=0.25), 0.02, -1, -0.25)
    s.leg(probe(['rpg/handle_coins_2', 'rpg/handle_coins'][i], 0, 0.7, 0.92, hp=1400, weich=0.25), 0.11, -3, 0.3)
    toene = [hz(n) for n in ('D6', 'E6', 'G6', 'A6', 'H6', 'D7', 'E7')]
    for k in range(34):                                   # Münzen: erst dicht, dann einzelne Nachzügler
        t = 0.03 + 1.15 * (k / 34) ** 1.35 + r.uniform(-0.012, 0.02)
        f = toene[int(r.integers(len(toene)))] * r.choice([0.5, 1, 1], p=[0.3, 0.35, 0.35])
        p = r.uniform(-0.85, 0.85)
        s.leg(pling(f, 0.016, r.integers(1 << 30)), max(0, t - 0.03), -9 - 5 * r.random() - 6 * k / 34, p)
        s.leg(pling(f * 1.002, 0.05, r.integers(1 << 30)), t, -4 - 5 * r.random() - 6 * k / 34, p)
        s.leg(klick(('gold', i, k), 3500, 11000, 0.002, 0.012), t, -8 - 5 * r.random() - 6 * k / 34, p)
    akkord = [('D5', 'A5', 'D6', 'E6', 'A6'), ('A4', 'E5', 'A5', 'D6', 'E6')][i]
    s.leg(sf_ton([(0.022 * j, 1.0, midi(n), 92 + 3 * j) for j, n in enumerate(akkord)], 0, 46, 1.7), 0.1, -9)
    for j, n in enumerate(akkord[1:]):
        s.leg(glas(hz(n), 1.3, 0.3, j), 0.1 + 0.03 * j, -14, -0.5 + 0.33 * j)
    s.leg(sf_ton([(0.0, 0.34, midi(n), 108) for n in ('D4', 'A4', 'D5')], 0, 61, 1.0), 0.1, -12)
    s.leg(glitzer(1.2, ('gold', i), 16, 'D6', 'A7', 0.9), 0.25, -12)
    return hall(begrenze(regal_hoch(s.x, 4200, 6.0), 0.95), 0.9, 0.12, True, 0.35)


def _aufdecken(st, r):
    """Seltenheit 0–4: je seltener, desto mehr Töne, Glanz und Gewicht."""
    L = [0.95, 1.15, 1.45, 2.0, 3.0][st]
    s = Spur(L, True)
    folge = ['D5', 'A5', 'D6', 'E6', 'G6', 'A6', 'D7'][:3 + st]
    schritt = 0.085
    for j, n in enumerate(folge):
        ende = j == len(folge) - 1
        s.leg(stab(hz(n), 1.0, 0.3 if ende else 0.14, 0.7, j), schritt * j, -4 + (2 if ende else 0), -0.4 + 0.8 * j / len(folge))
        s.leg(glas(hz(n), 1.0, 0.4 if ende else 0.18, j), schritt * j, -11, 0.4 - 0.8 * j / len(folge))
    t1 = schritt * (len(folge) - 1)
    if st >= 1:
        s.leg(glitzer(L * 0.7, ('auf', st), 8 + 9 * st, 'D6', 'A7', 0.8), t1 * 0.6, -13 + st)
    if st >= 2:
        s.leg(sf_ton([(0.012 * j, 1.2, midi(n), 84) for j, n in enumerate(('D4', 'A4', 'D5', 'E5', 'A5'))], 0, 46, 1.5), t1, -9)
    if st >= 3:
        ak = [(0.0, L - t1 - 0.8, midi(n), 100) for n in ('D3', 'A3', 'D4', 'A4')]
        s.leg(sf_ton(ak, 17, 60, L - t1, regler=tuple((0.02 * q, 2, 60 + 55 * min(1, q / 14)) for q in range(30)) + ((0, 7, 110),)), t1, -9 + 2 * (st - 3))
        s.leg(luftzug(0.7, ('aufb', st), [(0, 2500), (0.7, 7000)], 1.3, [(0, 0), (0.05, 1), (0.7, 0)], True), t1, -18)
        s.leg(fallton(0.5, 150, 48, 0.15, 0.05, 2.0), t1, -10 + 3 * (st - 3))
    if st == 4:
        ch = [(0.0, L - t1 - 0.9, midi(n), 104) for n in ('D4', 'A4', 'D5', 'E5')]
        s.leg(sf_ton(ch, 0, 52, L - t1), t1, -8)
        s.leg(sf_ton([(0.0, 1.0, midi(n), 112) for n in ('D4', 'A4', 'D5')], 0, 56, L - t1), t1, -11)
        s.leg(sf_ton([(0.0, 1.4, midi('D2'), 118), (0.0, 1.4, midi('A2'), 100)], 0, 47, L - t1), t1, -5)
    return hall(begrenze(s.x, 0.97), 1.0 + 0.25 * st, 0.12, True, 0.4 + 0.15 * st)


for _st, _laut in enumerate((-21.0, -20.0, -18.5, -16.5, -14.0)):
    klang(f'auf{_st}', 1, _laut, paket='gross' if _st >= 3 else 'ereignis', stereo=_st >= 3, stimmen=1, rang=4, ton=0.0, pegel=0.0)(
        lambda i, r, st=_st: _aufdecken(st, r))


@klang('heilung', 2, -25.0, stimmen=1, rang=1, ton=0.02, pegel=1.0)
def heilung(i, r):
    """Schamane heilt Gegner: dunkles, wabernder Zauberklang – klingt nach Gegner, nicht nach Belohnung."""
    L, s = 0.95, Spur(0.95)
    t = zeit(L)
    for j, n in enumerate(('D4', 'F4', 'A4', 'C5') if i == 0 else ('D4', 'G4', 'A4', 'C5')):
        f = hz(n) * (1 + 0.012 * np.sin(2 * np.pi * 6.5 * t + j))
        g = (welle(f) + 0.4 * welle(2.01 * f) + 0.15 * welle(3 * f)) * np.interp(t, [0, 0.05 + 0.07 * j, 0.25 + 0.07 * j, L], [0, 0.2, 1, 0])
        s.leg(g, 0, -8)
    s.leg(luftzug(L, ('heil', i), [(0, 1400), (0.5, 2800), (L, 1800)], 1.1, [(0, 0), (0.25, 1), (L, 0)]) * (0.6 + 0.4 * np.sin(2 * np.pi * 6.5 * t)), 0, -11)
    return aus(s.x, 0.3)


# ====================================================================================
#  WARNUNGEN DER GEGNER
# ====================================================================================
@klang('lunte', 2, -21.5, stimmen=2, rang=3, ton=0.04, pegel=1.0)
def lunte(i, r):
    """Knallpilz zündet: Zischen und immer schnelleres Ticken bis zur Explosion (0,85 s)."""
    L, s = 0.85, Spur(0.85)
    t = zeit(L)
    s.leg(luftzug(L, ('lunte', i), [(0, 4200), (L, 6800)], 1.2, [(0, 0.4), (0.05, 0.8), (0.8, 1), (L, 0)]) * (0.6 + 0.4 * np.clip(tief(rauschen(L, ('lu', i)), 80) * 8, -1, 1)), 0, -7)
    tt, d = 0.0, 0.135
    while tt < L - 0.05:
        f = 880 * 2 ** (tt / L * 0.75) * [1, 1.06][i]
        g = (welle(np.full(n_von(0.05), f)) + 0.3 * welle(np.full(n_von(0.05), 3 * f))) * abfall(0.05, 0.014, 0.001)
        s.leg(g, tt, -3 + 3 * tt / L)
        tt += d
        d = max(0.04, d * 0.84)
    return s.x


@klang('ansturm', 2, -19.5, stimmen=2, rang=3, ton=0.05, pegel=1.0)
def ansturm(i, r):
    """Keiler stürmt los: Grunzen und donnernde Hufe."""
    s = Spur(0.85)
    g = halbtoene(lade(f'oculus/ANMLFarm_PigSqueal_OS_0{i + 1}'), [-9, -8][i])
    s.leg(n1(tief(hoch(schnitt(trimme(g), 0, 0.62, 0.15), 130), 4200)), 0, -3)
    for j in range(5):
        s.leg(probe(f'impact/impactSoft_medium_00{j % 5}', 0, 0.12, 1.2), 0.08 + 0.115 * j, -4 - 1.2 * j)
        s.leg(probe(f'impact/footstep_grass_00{j % 5}', 0, 0.1, 0.9, hp=150), 0.08 + 0.115 * j, -8 - j)
    return aus(s.x, 0.2)


@klang('horn', 2, -16.5, paket='ereignis', stimmen=1, rang=4, ton=0.0, pegel=0.0)
def horn(i, r):
    """Kriegshorn (Horde, Ansturm eines Bosses): Quinte D–A, dazu tiefe Trommeln."""
    L, s = 1.9, Spur(1.9, True)
    n = [('D3', 0.0, 0.34), ('A3', 0.32, 1.0)] if i == 0 else [('A2', 0.0, 0.3), ('D3', 0.28, 1.05)]
    reg = tuple((0.025 * q, 2, 70 + 52 * min(1, q / 10) - max(0, q - 40) * 1.5) for q in range(60)) + ((0, 7, 115),)
    noten = [(t, d, midi(x), 112) for x, t, d in n]
    s.leg(sf_ton(noten, 17, 60, L, regler=reg), 0, -3, -0.2)
    s.leg(sf_ton([(t + 0.012, d, h, v) for t, d, h, v in noten], 17, 57, L, regler=reg), 0, -5, 0.25)
    s.leg(sf_ton([(t + 0.02, d, h - 12, v) for t, d, h, v in noten], 17, 57, L, regler=reg), 0, -9, 0)
    for t, p in ((0.0, -4), (0.3, -1), (0.43, -8)):
        s.leg(fallton(0.45, 125, 52, 0.12, 0.03, 2.2), t, p - 3)
        s.leg(sf_ton([(0, 0.6, 38, 118)], 0, 116, 0.8), t, p - 5)
    y = s.x + 0.35 * saettige(s.x * 1.5, 2.0)
    return hall(begrenze(y / np.max(np.abs(y)), 0.95), 1.4, 0.16, True, 0.5)


# ====================================================================================
#  MARKENZEICHEN „RUMMS“ und große Ereignisse
# ====================================================================================
def _rumms(L, sw, gewicht=1.0):
    """Das Markenzeichen: ein kurzer Vorschlag (Ta-) und der große Schlag (RUMMS) auf D.
    Der Vorschlag liegt 95 ms davor und eine Quinte höher – daran erkennt man ihn wieder."""
    v = 0.095
    s = Spur(L + v, True)
    # Ta-
    s.leg(fallton(0.16, 330, 165, 0.035, 0.015, 2.2, 0.6), 0, -7, -0.2)
    s.leg(probe('impact/impactPlank_medium_003', 0, 0.12, 1.35, hp=150), 0, -7, -0.25)
    s.leg(klick((sw, 'ta'), 900, 5000, 0.006, 0.05), 0, -11, -0.2)
    # RUMMS: Schub
    s.leg(fallton(L * 0.9, 175, 36.7, 0.36 * gewicht, 0.06, 2.8, 0.5), v, -3)
    s.leg(fallton(0.6, 360, 73.4, 0.15, 0.035, 3.2, 0.8), v, -4)
    # Masse, Metalltor und Splittern
    s.leg(probe('oculus/FGHTImpt_PunchHardest_OS_01', 0, 0.6, 0.9, hp=90, weich=0.2), v, -3, 0.1)
    s.leg(probe('impact/impactPlate_heavy_002', 0, 0.45, 0.8, hp=100, weich=0.2), v, -2, -0.35)
    s.leg(probe('impact/impactPlate_heavy_000', 0, 0.45, 0.72, hp=100, weich=0.2), v + 0.004, -2, 0.35)
    s.leg(probe('oculus/DOORMetl_HatchClose_OS_01', 0, 0.9, 0.8, hp=170, tp=7000, weich=0.5), v, -4, -0.1)
    s.leg(klick((sw, 'k'), 500, 10000, 0.014, 0.1), v, 0)
    s.leg(luftzug(L * 0.8, (sw, 'r'), [(0, 4200), (0.07, 1800), (0.35, 760), (L * 0.8, 260)], 2.8, [(0, 1), (0.05, 0.8), (0.28, 0.3), (L * 0.8, 0)], True), v, 1)
    # Klang: tiefe Pauken, Tuba und Posaunen auf D – so gehört er zur Musik
    s.leg(sf_ton([(0, 1.6, midi('D2'), 122), (0.006, 1.6, midi('D3'), 90)], 0, 47, L), v, -4)
    s.leg(sf_ton([(0, 0.42, midi(n), 124) for n in ('D2', 'A2', 'D3', 'A3')], 0, 57, L), v, -3, 0.15)
    s.leg(sf_ton([(0, 0.5, midi(n), 118) for n in ('D1', 'D2')], 0, 58, L), v, -7, -0.15)
    for c, se in ((0, -0.6), (1, 0.6)):
        s.leg(truemmer(L, (sw, 't', c), int(22 * gewicht), 450, 3200, 0.08, 0.32), v, -3, se)
    return s.x


@klang('rumms', 1, -9.0, paket='gross', stereo=True, stimmen=1, rang=5, ton=0.0, pegel=0.0)
def rumms(i, r):
    x = _rumms(2.0, 'rumms')
    x = verdichte(x, -10, 2.0, 0.006, 0.12)
    return hall(begrenze(x / np.max(np.abs(x)) * 1.1, 0.95), 2.0, 0.17, True, 0.9)


@klang('bossDa', 1, -10.5, paket='gross', stereo=True, stimmen=1, rang=5, ton=0.0, pegel=0.0)
def boss_da(i, r):
    """Boss-Auftritt: RUMMS, darunter schwillt ein dunkler Bläserakkord an (D mit reibendem Es)."""
    L, s = 3.0, Spur(3.0, True)
    s.leg(_rumms(1.8, 'bossDa'), 0, 0)
    reg = tuple((0.03 * q, 2, 38 + 86 * min(1, (q / 38)) ** 1.6) for q in range(48)) + ((0, 7, 118),)
    s.leg(sf_ton([(0.1, 1.9, midi(n), 116) for n in ('D2', 'A2', 'D3')], 17, 57, L, regler=reg), 0, -7, 0.25)
    s.leg(sf_ton([(0.1, 1.9, midi(n), 116) for n in ('D3', 'Dis3', 'A3')], 17, 60, L, regler=reg), 0, -9, -0.25)
    s.leg(sf_ton([(0.1, 1.9, midi(n), 112) for n in ('D2', 'D3', 'Dis3')], 41, 44, L, regler=reg), 0, -13)
    s.leg(luftzug(1.9, 'bossDa', [(0, 300), (1.6, 1500), (1.9, 2200)], 1.8, [(0, 0), (1.5, 1), (1.9, 0)], True), 0.15, -15)
    for t, p in ((1.55, -6), (1.7, -5), (1.85, -4)):  # drei Trommelschläge führen in die Bossmusik
        s.leg(fallton(0.4, 130, 50, 0.1, 0.03, 2.2), t, p - 2)
        s.leg(sf_ton([(0, 0.6, 38, 118)], 0, 116, 0.8), t, p - 4)
    s.leg(_rumms(0.9, 'bossDa2')[n_von(0.095):], 2.02, -3)
    return hall(begrenze(verdichte(s.x, -9, 1.8) / np.max(np.abs(s.x)) * 1.1, 0.95), 1.8, 0.14, True, 0.6)


@klang('bossTot', 1, -10.0, paket='gross', stereo=True, stimmen=1, rang=5, ton=0.0, pegel=0.0)
def boss_tot(i, r):
    """Boss fällt: RUMMS, der Riese bricht in schweren Schlägen zusammen, dann ein befreiter Bläserruf (D–A)."""
    L, s = 3.4, Spur(3.4, True)
    s.leg(_rumms(2.0, 'bossTot', 1.1), 0, 0)
    ro = halbtoene(lade('oculus/CREAHmn_GiantDeath_OS_03'), 2)
    s.leg(n1(schnitt(hoch(trimme(ro), 70), 0, 1.7, 0.5)), 0.12, -9)
    for j, t in enumerate((0.42, 0.74, 1.0, 1.2)):
        s.leg(stampf(j % 3, r), t, -7 - 2 * j, [-0.4, 0.35, -0.2, 0.25][j])
    reg = tuple((0.03 * q, 2, 62 + 55 * min(1, q / 12)) for q in range(40)) + ((0, 7, 115),)
    ruf = [(0.0, 0.26, midi('D4'), 112), (0.27, 1.05, midi('A4'), 118)]
    s.leg(sf_ton(ruf, 17, 60, 2.0, regler=reg), 1.42, -9, -0.2)
    s.leg(sf_ton([(t, d, h - 12, v) for t, d, h, v in ruf], 17, 57, 2.0, regler=reg), 1.42, -11, 0.2)
    s.leg(sf_ton([(0.27, 1.2, midi(n), 105) for n in ('D3', 'A3', 'D4')], 0, 61, 2.0), 1.42, -13)
    s.leg(glitzer(1.4, 'bossTot', 22, 'D6', 'A7', 0.8), 1.7, -16)
    return hall(begrenze(verdichte(s.x, -9, 1.8) / np.max(np.abs(s.x)) * 1.1, 0.95), 1.8, 0.14, True, 0.7)


def _stimme(name, ht, von, bis, sek, hp=80, tp=6000, hallt=1.4, nass=0.16):
    x = trimme(lade(name))
    x = halbtoene(x, ht)
    x = n1(tief(hoch(schnitt(x, von, bis, 0.25), hp), tp))
    s = Spur(sek, True)
    s.leg(x, 0, 0)
    return s, hallt, nass


@klang('stimmeSchleim', 1, -16.5, paket='ereignis', stimmen=1, rang=4, ton=0.0, pegel=0.0)
def stimme_schleim(i, r):
    """Schleimkönig: blubberndes Lachen."""
    s, h, n = _stimme('oculus/CREAHmn_OgreLaugh_OS_02', -5, 0, 1.6, 1.8, 90, 3200)
    for j in range(16):
        t = r.uniform(0, 1.4)
        f0, d = r.uniform(110, 260), r.uniform(0.05, 0.12)
        s.leg(welle(kurve(d, (0, f0), (d, f0 * r.uniform(1.6, 2.6)), exp=True)) * abfall(d, d * 0.45, 0.004), t, -5 - 7 * r.random(), r.uniform(-0.6, 0.6))
    return hall(s.x, 0.8, 0.12, True, 0.3)


@klang('stimmeGolem', 1, -15.5, paket='ereignis', stimmen=1, rang=4, ton=0.0, pegel=0.0)
def stimme_golem(i, r):
    """Golemfürst: Steine mahlen, tiefes Grollen."""
    s, h, n = _stimme('oculus/CREAHmn_GiantEffort_OS_01', 3, 0, 1.7, 2.0, 80, 4500)
    s.leg(probe('oculus/WOODFric_LargeWoodMetalDrag_OS_01', 0.6, 2.0, 0.8, hp=120, tp=3000, weich=0.4, sofort=False), 0, -8)
    for j in range(7):
        s.leg(probe(f'impact/impactMining_00{j % 5}', 0, 0.35, 0.9 + 0.1 * r.random(), hp=70), 0.05 + 0.2 * j + r.uniform(-0.05, 0.05), -6 - 0.8 * j, r.uniform(-0.6, 0.6))
    s.leg(truemmer(1.9, 'golem', 26, 300, 1500, 0.05, 0.6), 0, -9)
    y = s.x + 0.4 * saettige(s.x, 2.5)
    return hall(y, 1.3, 0.14, True, 0.4)


@klang('stimmeHexe', 1, -17.5, paket='ereignis', stimmen=1, rang=4, ton=0.0, pegel=0.0)
def stimme_hexe(i, r):
    """Hexe Morla: gackerndes Lachen mit Geisterhall."""
    s, h, n = _stimme('oculus/VOXLaff_Female02Laugh_OS_03', 2, 0, 1.6, 1.8, 250, 9000)
    x = halbtoene(trimme(lade('oculus/CREAHmn_TrollLaugh_OS_02')), 3)
    s.leg(n1(hoch(schnitt(x, 0, 1.2, 0.3), 300)), 0.02, -11, 0.3)
    return hall(s.x, 1.8, 0.24, True, 0.8)


@klang('kichern', 3, -19.5, paket='ereignis', stimmen=1, rang=4, ton=0.03, pegel=0.5)
def kichern(i, r):
    """Schatzkobold: kurzes, freches Kichern. Kehlige Lacher, weit nach oben gedreht (kleiner Körper), die
    Tonhöhe läuft zum Schluss davon; darunter ein zweiter Lacher als Reibeisen."""
    haupt, von, bis, ht, hin, neben, ht2 = [
        ('oculus/CREAHmn_TrollLaugh_OS_02', 0.0, 1.22, 8.0, 3.0, 'oculus/VOXLaff_Male02Laugh_OS_01', 9.0),
        ('oculus/VOXLaff_EvilLaugh_OS_02', 0.0, 1.10, 9.0, 4.0, 'oculus/CREAHmn_TrollLaugh_OS_01', 9.0),
        ('oculus/VOXLaff_EvilLaugh_OS_01', 0.0, 1.00, 12.0, -3.0, 'oculus/CREAHmn_TrollLaugh_OS_02', 10.0)][i]
    def hoeher(name, a, b, h, lauf):
        x = schnitt(trimme(lade(name)), a, b, 0.02)
        n = int(len(x) / 2 ** ((h + lauf / 2) / 12))
        return n1(biege(x, 2 ** ((h + lauf * np.linspace(0, 1, n) ** 1.5) / 12)))
    a = hoeher(haupt, von, bis, ht, hin)
    b = hoeher(neben, 0.0, 1.3, ht2, hin)[:len(a)]
    s = Spur(min(0.86, len(a) / SR + 0.02))
    # jede Silbe etwas gleichmäßiger laut: Kichern lebt vom Rhythmus
    s.leg(n1(begrenze(n1(verdichte(a, -26, 5.0, 0.003, 0.05)), 0.6)), 0, 0)
    s.leg(n1(hoch(verdichte(b, -20, 3.0, 0.004, 0.05), 900)), 0, -8)
    y = glocke(hoch(tief(regal_hoch(s.x, 2200, 3.0), 9500, 1), 330), 2700, 3.0, 0.9)
    return hall(aus(y, 0.05), 0.45, 0.10, False, 0.12)


@klang('stimmeRummser', 1, -13.5, paket='ereignis', stimmen=1, rang=5, ton=0.0, pegel=0.0)
def stimme_rummser(i, r):
    """Der Große Rummser: dröhnendes Riesenlachen."""
    s, h, n = _stimme('oculus/CREAHmn_GiantLaugh_OS_02', 1, 0, 2.6, 2.7, 70, 6000)
    x = halbtoene(trimme(lade('oculus/VOXLaff_EvilLaugh_OS_01')), -7)
    s.leg(n1(tief(hoch(schnitt(x, 0, 2.4, 0.4), 90), 4000)), 0.03, -6)
    y = s.x + 0.45 * saettige(s.x, 2.2)
    return hall(y, 1.8, 0.18, True, 0.8)


@klang('bossWut', 1, -13.0, paket='ereignis', stimmen=1, rang=5, ton=0.0, pegel=0.0)
def boss_wut(i, r):
    """Boss gerät in Wut: Brüllen, Schlag und kreischende Bläser."""
    L, s = 2.0, Spur(2.0, True)
    s.leg(_rumms(1.2, 'wut')[n_von(0.095):], 0, -3)
    x = halbtoene(trimme(lade('oculus/CREAHmn_OgreDeathScream_OS_01')), -7)
    s.leg(n1(hoch(schnitt(x, 0, 1.7, 0.5), 90)), 0.02, -4)
    reg = tuple((0.03 * q, 2, 118 - q) for q in range(40)) + ((0, 7, 115),)
    s.leg(sf_ton([(0.0, 1.0, midi(n), 122) for n in ('D3', 'Dis3', 'A3')], 17, 57, L, regler=reg), 0, -8)
    return hall(begrenze(s.x / np.max(np.abs(s.x)) * 1.1, 0.95), 1.4, 0.14, True, 0.5)


@klang('meister', 1, -12.0, paket='gross', stereo=True, stimmen=1, rang=5, ton=0.0, pegel=0.0)
def meister(i, r):
    """Meisterwaffe: drei Ambossschläge im Rhythmus des Leitmotivs (3+3+2), dann RUMMS mit goldenem Akkord."""
    L, s = 3.6, Spur(3.6, True)
    am = lade('oculus/METLImpt_HammerAnvil_OS_01')
    for t, ht, p, se in ((0.0, 0, -6, -0.25), (0.34, 5, -5, 0.25), (0.68, 7, -4, 0.0)):  # D, G, A
        s.leg(n1(schnitt(halbtoene(hoch(beginn(am), 250), ht - 1), 0, 0.5, 0.2)), t, p, se)
        s.leg(glas(hz('D5') * 2 ** (ht / 12), 0.7, 0.16, int(ht)), t, p - 6, se)
        s.leg(fallton(0.25, 210, 80, 0.06, 0.02, 2.0), t, p - 2)
        s.leg(truemmer(0.4, ('funken', ht), 8, 2500, 7000, 0.02, 0.08), t, p - 8, -se)
    t1 = 0.91
    s.leg(_rumms(1.6, 'meister')[n_von(0.095):], t1, -2)
    la = L - t1
    s.leg(sf_ton([(0, 1.5, midi(n), 112) for n in ('D4', 'Fis4', 'A4', 'D5')], 0, 61, la), t1, -8)
    s.leg(sf_ton([(0, 1.5, midi(n), 108) for n in ('D4', 'A4', 'D5', 'Fis5')], 0, 52, la), t1, -8)
    s.leg(sf_ton([(0.03 * j, 1.5, midi(n), 96) for j, n in enumerate(('D4', 'Fis4', 'A4', 'D5', 'Fis5', 'A5', 'D6', 'Fis6', 'A6', 'D7'))], 0, 46, la), t1, -9)
    s.leg(probe('oculus/UIMisc_BelltreeUp_OS_01', 0, 2.2, 1.0, hp=1500, weich=1.2), t1 + 0.05, -17)
    s.leg(glitzer(1.9, 'meister', 40, 'D6', 'A7', 0.8), t1 + 0.1, -10)
    return hall(begrenze(verdichte(s.x, -9, 1.8) / np.max(np.abs(s.x)) * 1.1, 0.95), 1.8, 0.15, True, 0.8)


# ====================================================================================
#  MENÜ
# ====================================================================================
@klang('knopf', 3, -26.5, paket='menue', stimmen=2, rang=3, ton=0.015, pegel=0.5)
def knopf(i, r):
    """Knopf: weiches, hölzernes „Plopp“."""
    k, s = [1.0, 1.06, 0.95][i], Spur(0.14)
    f = kurve(0.09, (0, 780 * k), (0.02, 590 * k), (0.09, 440 * k), exp=True)
    s.leg(n1((welle(f) + 0.2 * welle(2.7 * f)) * abfall(0.09, 0.018, 0.0008)), 0, 0)
    s.leg(probe(f'impact/impactWood_light_00{i}', 0, 0.05, 1.7 * k, hp=500), 0, -8)
    s.leg(klick(('kn', i), 2500, 7000, 0.0015, 0.01), 0, -14)
    return aus(s.x, 0.04)


@klang('zurueck', 2, -27.0, paket='menue', stimmen=2, rang=3, ton=0.015, pegel=0.5)
def zurueck(i, r):
    """Zurück oder schließen: gleiches Holz, zwei Töne nach unten."""
    s = Spur(0.24)
    for t, f, p in ((0.0, 620, -2), (0.06, 440, 0)):
        k = [1.0, 0.95][i]
        s.leg(n1((welle(kurve(0.09, (0, f * 1.25 * k), (0.02, f * k), (0.09, f * 0.85 * k), exp=True))) * abfall(0.09, 0.02, 0.0008)), t, p)
        s.leg(probe(f'impact/impactWood_light_00{i + 2}', 0, 0.05, 1.4, hp=400), t, p - 9)
    return aus(s.x, 0.05)


@klang('weiter', 1, -23.0, paket='menue', stimmen=1, rang=4, ton=0.0, pegel=0.0)
def weiter(i, r):
    """Wichtiger Knopf (Spielen, Weiter): Plopp mit zwei fröhlichen Tönen."""
    s = Spur(0.55)
    s.leg(knopf(0, r), 0, 1)
    s.leg(stab(hz('D5'), 0.4, 0.09, 0.5, 1), 0.0, -4)
    s.leg(stab(hz('A5'), 0.5, 0.15, 0.5, 2), 0.075, -1)
    s.leg(fallton(0.14, 230, 100, 0.04, 0.02, 1.5), 0, -6)
    return aus(s.x, 0.2)


@klang('schalterAn', 1, -26.0, paket='menue', stimmen=1, rang=3, ton=0.01, pegel=0.0)
def schalter_an(i, r):
    s = Spur(0.24)
    s.leg(stab(hz('A5'), 0.2, 0.03, 0.8, 1), 0, -4)
    s.leg(stab(hz('D6'), 0.22, 0.05, 0.8, 2), 0.05, 0)
    s.leg(probe('interface/switch_002', 0, 0.05, 1.0, hp=400), 0, -10)
    return aus(s.x, 0.06)


@klang('schalterAus', 1, -26.5, paket='menue', stimmen=1, rang=3, ton=0.01, pegel=0.0)
def schalter_aus(i, r):
    s = Spur(0.24)
    s.leg(stab(hz('D6'), 0.2, 0.03, 0.8, 1), 0, -4)
    s.leg(stab(hz('A5'), 0.22, 0.05, 0.6, 2), 0.05, 0)
    s.leg(probe('interface/switch_002', 0, 0.05, 0.85, hp=400), 0, -10)
    return aus(s.x, 0.06)


@klang('auswahl', 3, -25.0, paket='menue', stimmen=2, rang=3, ton=0.0, pegel=0.5)
def auswahl(i, r):
    """Umschalten (Held, Reiter, Hut): Tupfer auf D, E oder G."""
    s = Spur(0.32)
    s.leg(stab(hz(['D5', 'E5', 'G5'][i]), 0.3, 0.07, 0.6, i), 0, 0)
    s.leg(luftzug(0.12, ('ausw', i), [(0, 1500), (0.12, 3200)], 1.2, [(0, 0), (0.04, 1), (0.12, 0)]), 0, -13)
    return aus(s.x, 0.1)


@klang('fenster', 1, -26.5, paket='menue', stimmen=1, rang=2, ton=0.02, pegel=0.0)
def fenster(i, r):
    """Fenster geht auf: leichter Luftzug nach oben."""
    s = Spur(0.32)
    s.leg(luftzug(0.28, 'fenster', [(0, 600), (0.22, 2400), (0.28, 2700)], 1.5, [(0, 0), (0.12, 1), (0.28, 0)]), 0, -4)
    s.leg(stab(hz('D5'), 0.25, 0.06, 0.4, 1), 0.06, -4)
    return aus(s.x, 0.1)


@klang('nein', 1, -24.0, paket='menue', stimmen=1, rang=3, ton=0.0, pegel=0.0)
def nein(i, r):
    """Geht nicht (zu wenig Gold oder Sterne): zwei stumpfe Töne nach unten."""
    s = Spur(0.32)
    for t, f in ((0.0, hz('E4')), (0.105, hz('D4'))):
        g = tief(welle(np.full(n_von(0.11), f), 'rechteck'), 2300) * np.interp(zeit(0.11), [0, 0.004, 0.06, 0.11], [0, 1, 0.7, 0])
        s.leg(n1(g), t, 0)
        s.leg(probe('impact/impactWood_medium_002', 0, 0.07, 0.9, hp=100), t, -4)
    return aus(s.x, 0.05)


@klang('kauf', 2, -18.5, paket='menue', stimmen=1, rang=4, ton=0.0, pegel=0.0)
def kauf(i, r):
    """Kauf in der Werkstatt: Hammer auf Amboss, Sterne klimpern in die Kasse."""
    s = Spur(1.15)
    am = lade('oculus/METLImpt_HammerAnvil_OS_01')
    s.leg(n1(schnitt(halbtoene(hoch(beginn(am), 300), [-1, 1][i]), 0, 0.5, 0.25)), 0, -6)
    s.leg(probe('impact/impactWood_heavy_003', 0, 0.12, 1.1, hp=80), 0, -5)
    for j, n in enumerate((('A5', 'D6', 'E6', 'A6'), ('A5', 'D6', 'G6', 'A6'))[i]):
        s.leg(glas(hz(n), 0.8, 0.22, j), 0.09 + 0.055 * j, -7 + j)
    s.leg(probe('rpg/handle_coins', 0, 0.5, 1.05, hp=1800, weich=0.2), 0.1, -11)
    return aus(s.x, 0.4)


@klang('karte', 4, -25.0, paket='menue', stimmen=5, rang=3, ton=0.02, pegel=0.5)
def karte(i, r):
    """Karte wird aufgedeckt: Papier schnalzt, Tonhöhe steigt von Karte zu Karte."""
    s = Spur(0.3)
    q = ['rpg/book_flip_3', 'rpg/book_flip_2', 'rpg/book_flip_3', 'rpg/book_flip_2'][i]
    s.leg(probe(q, 0, 0.18, 1.1 + 0.07 * i, hp=500, weich=0.08), 0, -1)
    s.leg(luftzug(0.16, ('karte', i), [(0, 900), (0.1, 2300), (0.16, 1600)], 1.4, [(0, 0), (0.05, 1), (0.16, 0)]), 0, -6)
    s.leg(probe('rpg/book_place_1', 0, 0.09, 1.5, hp=250), 0.075, -6)
    s.leg(stab(hz(['D5', 'E5', 'G5', 'A5'][i]), 0.22, 0.05, 0.5, i), 0.075, -9)
    return aus(s.x, 0.1)


@klang('karteWahl', 2, -19.0, paket='menue', stimmen=1, rang=4, ton=0.0, pegel=0.0)
def karte_wahl(i, r):
    """Karte genommen: satter Schlag auf den Tisch und ein heller Dreiklang nach oben."""
    s = Spur(0.85)
    s.leg(probe('rpg/book_place_3', 0, 0.2, 0.95, hp=100), 0, -4)
    s.leg(fallton(0.22, 230, 85, 0.06, 0.02, 1.9), 0, -3)
    for j, n in enumerate((('D5', 'A5', 'D6'), ('D5', 'G5', 'D6'))[i]):
        s.leg(stab(hz(n), 0.7, 0.13 + 0.05 * j, 0.6, j), 0.02 + 0.05 * j, -4 + j)
        s.leg(glas(hz(n) * 2, 0.6, 0.16, j), 0.02 + 0.05 * j, -18)
    return aus(s.x, 0.3)


@klang('mischen', 2, -22.5, paket='menue', stimmen=1, rang=4, ton=0.02, pegel=0.0)
def mischen(i, r):
    """Neu würfeln: Karten werden durchgemischt."""
    s = Spur(0.62)
    for j in range(8):
        s.leg(probe(['rpg/book_flip_3', 'rpg/book_flip_2'][j % 2], 0, 0.07, 1.25 + 0.05 * j, hp=700, weich=0.03), 0.045 * j + r.uniform(0, 0.008), -5 - 3 * abs(j - 5) / 5)
    s.leg(luftzug(0.45, ('misch', i), [(0, 700), (0.3, 2400), (0.45, 1200)], 1.5, [(0, 0), (0.28, 1), (0.45, 0)]), 0, -6)
    s.leg(probe('rpg/book_place_2', 0, 0.12, 1.3, hp=180), 0.42, -3)
    return aus(s.x, 0.1)


@klang('probeton', 1, -20.0, paket='menue', stimmen=1, rang=3, ton=0.0, pegel=0.0)
def probeton(i, r):
    """Regler in den Einstellungen: kurzer Probeton (hört man beim Ziehen des Geräusche-Reglers)."""
    return bonk(1, r)
