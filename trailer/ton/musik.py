"""Arschhero-Trailer – die Musik (eigene Komposition), 150 Schläge/min, g-Moll → G-Dur.

Aufbau: Intro (2 Takte) · Drop 1 im Halbtempo (6) · Pause (2) · Drop 2 (6) · Logo · Ankündigung (frei).
Leitgedanke ist das Heldenmotiv des Spiels (Grundton–Quinte–Septime | Sexte–Quinte–Terz | Quarte …),
hier in g-Moll: G D F | Es D B | … Jede Funktion baut eine Spur und legt sie im Zwischenordner ab.
"""
from klaenge import *
from orchester import spiele

S, B, T = 0.1, 0.4, 1.6                                    # Sechzehntel, Schlag, Takt in Sekunden


def P(takt, schritt=0.0):
    return takt * T + schritt * S


def q(*namen):
    return [note(n) for n in namen]


# ------------------------------------------------------------------ Schlagplan (auch für das Ducking)
K1 = [P(2, x) for x in (0, 4, 14)] + [P(3, x) for x in (0, 4, 7, 12)] + [P(4, x) for x in (0, 4, 12, 14)] + \
     [P(5, x) for x in (0, 4, 6, 12)] + [P(6, x) for x in (0, 4, 7, 12)] + [P(7, 0)]
SN1 = [P(t, 8) for t in (2, 3, 4, 5, 6)]
FALL = {0: 'G1', 1: 'G1', 2: 'G1', 3: 'G1', 4: 'Eb1', 5: 'Eb1', 6: 'Eb1', 7: 'Eb1', 8: 'Bb1', 9: 'Bb1', 10: 'F1', 11: 'F1'}
K2 = [(P(10) + i * B, FALL[i]) for i in range(12) if i != 7]           # Atemzug vor der Tritt-Serie
STAK = [(P(13) + i * 0.2, n) for i, n in enumerate(('C2', 'C2', 'D2', 'D2', 'Eb2', 'Eb2', 'F2', 'F2'))]
GROSS = [0.0, 0.8, 1.6, 2.0, 2.4, 2.8, 11.2, 12.4, 22.4, 23.2, 25.6, 26.0]
KICKS = K1 + [t for t, _ in K2] + [t for t, _ in STAK] + GROSS


def g_kick(tiefe, dauer):
    return zupack([(t, tiefe * (0.9 if t in GROSS else 1), dauer) for t in KICKS])


def g_snare(tiefe, dauer):
    return zupack([(t, tiefe, dauer) for t in SN1 + [P(10 + i // 4, 4 * (i % 4)) for i in range(12) if i % 2]])


# ------------------------------------------------------------------ Trommeln
def trommeln():
    sp = Spur()
    bd, sn, kl = bassdrum(), snare(), klatscher()
    hc = [hihat(False, name='hc%d' % i) for i in range(5)]
    ho = [hihat(True, name='ho%d' % i) for i in range(3)]
    r = zufall('trommeln')
    # Drop 1
    for t in K1:
        sp.setze(bd, t, 0.95 if abs((t / S) % 4) < 0.01 or abs((t / S) % 4 - 4) < 0.01 else 0.68)
    for t in SN1:
        sp.setze(sn, t, 0.92)
        sp.setze(kl, t, 0.40)
    for t0 in range(2, 7):
        for st in range(16):
            t = P(t0, st)
            if st in (8,):
                continue
            v = (0.30, 0.13, 0.22, 0.15)[st % 4] * r.uniform(0.85, 1.1)
            sp.setze(hc[r.integers(5)], t, v, r.uniform(-0.3, 0.3))
        for st in (2, 10):
            sp.setze(ho[r.integers(3)], P(t0, st), 0.20, 0.2)
    # Hi-Hat-Wirbel (32stel/Triolen) vor den Schnitten
    for t0, st, n, d in ((2, 14, 4, 0.05), (3, 6, 4, 0.05), (4, 2, 6, 0.0333), (4, 14, 4, 0.05), (5, 2, 8, 0.025), (5, 10, 8, 0.025), (6, 6, 6, 0.0333)):
        for i in range(n):
            sp.setze(hc[i % 5], P(t0, st) + i * d, 0.10 + 0.20 * i / n, -0.5 + i / n)
    # Füllungen am Taktende
    for t, g in ((P(3, 14), 0.42), (P(3, 15), 0.55), (P(3, 15.5), 0.5), (P(5, 14), 0.40), (P(5, 14.5), 0.45), (P(5, 15), 0.55), (P(5, 15.5), 0.62)):
        sp.setze(laenge(aus(sn[:n_(0.11)], 0.05), 0.11), t, g, r.uniform(-0.4, 0.4))
    for i, (st, f) in enumerate(((14, 196), (14.667, 147), (15.333, 110), (13.333, 247))):
        sp.setze(tom(f, name='tm%d' % i), P(6, st), 0.62, (-0.5, 0.0, 0.5, -0.7)[i])
    sp.setze(tom(110, name='t5'), P(2, 14), 0.4, 0.4)
    sp.setze(tom(147, name='t6'), P(2, 15), 0.45, -0.4)
    # Zusatzakzente mit Klatscher auf den Bildtreffern der Zählzeit 4
    for t in (6.0, 7.6, 9.2, 10.8):
        sp.setze(kl, t, 0.34)
    for i, t in enumerate((3.2, 6.4, 9.6, 12.4)):
        sp.setze(becken(name='c%d' % (i % 2)), t, 0.42 if t != 12.4 else 0.6)
    # Drop 2: durchgehende harte Bassdrum
    cache = {}
    for t, n in K2:
        if n not in cache:
            cache[n] = hartbumm(float(midi(note(n))))
        sp.setze(cache[n], t, 0.93)
    for i, (t, n) in enumerate(STAK):
        x = hartbumm(float(midi(note(n))), 0.2, 0.185, 1.3)
        sp.setze(x, t, 0.95)
        sp.setze(aus(sn[:n_(0.17)], 0.06), t, 0.55 + 0.04 * i, -0.25 if i % 2 else 0.25)
        sp.setze(hc[i % 5], t + 0.1, 0.32)
    for i in range(12):
        t = P(10) + i * B
        if i % 2:
            sp.setze(kl, t, 0.62)
            sp.setze(sn, t, 0.42)
        sp.setze(ho[i % 3], t + 0.2, 0.40, 0.12)
        for k, v in ((0.1, 0.17), (0.3, 0.20), (0.2, 0.0)):
            if v:
                sp.setze(hc[(i + int(k * 10)) % 5], t + k, v, -0.35 if k < 0.2 else 0.35)
    for t, g in ((P(11, 14), 0.4), (P(11, 15), 0.5), (P(11, 12), 0.45), (P(11, 13), 0.5), (P(11, 15.5), 0.55), (P(12, 12), 0.34), (P(12, 13), 0.4), (P(12, 14), 0.46), (P(12, 14.5), 0.42), (P(12, 15), 0.52), (P(12, 15.5), 0.55)):
        sp.setze(aus(sn[:n_(0.10)], 0.05), t, g, r.uniform(-0.5, 0.5))
    for i, t in enumerate((16.0, 17.6, 19.2, 20.8, 22.4, 23.2)):
        sp.setze(becken(name='c%d' % (i % 2)), t, (0.5, 0.36, 0.45, 0.42, 0.5, 0.6)[i])
    # Trommelwirbel zur Karte (15,2–15,6), davor ein Anlauf
    k = 0.0
    t = 14.8
    while t < 15.585:
        k = (t - 14.8) / 0.8
        x = laenge(sn, 0.10) * _abkling(0.10)
        sp.setze(x, t, (0.05 + 0.42 * k ** 1.6), 0.5 * np.sin(t * 40))
        t += 0.1 if t < 15.19 else (0.05 if t < 15.39 else 0.025)
    # Anlauf ins Intro-Ende: immer dichtere Schläge
    for i in range(14):
        t = 1.6 + i * 0.1
        if t < 2.99:
            sp.setze(laenge(sn, 0.09) * _abkling(0.09), t, 0.05 + 0.20 * (i / 14) ** 1.5, 0.3 * (-1) ** i)
    for i in range(4):
        sp.setze(laenge(sn, 0.05) * _abkling(0.05), 2.8 + i * 0.05, 0.22 + 0.04 * i)
    return merke('trommeln', sp.x)


def _abkling(s):
    return np.exp(-zeit(s) / (s * 0.45))[:, None] * np.linspace(1, 0, n_(s))[:, None] ** 0.3


# ------------------------------------------------------------------ Bass
def bass():
    mitten, unten, extra = Spur(), Spur(), Spur()

    def k(takt, st, l, ton, weg, w=None, g=1.0, ziel=None, **kw):
        s = l * S
        f = float(midi(note(ton)))
        if ziel:
            f = kurve(s, (0, f), (s * kw.pop('gt', 1.0), float(midi(note(ziel)))), exp=True)
        W = None if w is None else w(s) if callable(w) else w
        kw.setdefault('name', f'k{takt}_{st}')
        mitten.setze(knurr(f, s, [(a * s, v) for a, v in weg], W, **kw), P(takt, st), g)

    def u(takt, st, l, ton, ziel=None, g=1.0, drive=1.5):
        s = l * S
        f = float(midi(note(ton)))
        if ziel:
            f = kurve(s, (0, f), (s, float(midi(note(ziel)))), exp=True)
        unten.setze(unterbass(f, s, drive=drive), P(takt, st), g)

    zug = lambda s: kurve(s, (0, 0.25), (s * 0.28, 1.0), (s, 0.12))                 # ein „Wau“
    auf = lambda s: kurve(s, (0, 0.1), (s * 0.9, 1.0), (s, 0.6))
    zu = lambda s: kurve(s, (0, 1.0), (s, 0.1))
    wob = lambda r, form='sinus', sch=1.0, ph=0.0: (lambda s: 0.06 + 0.94 * wobbel(s, r, form, ph, sch))
    # --- Takt 3: Ritter – Metall ---
    k(2, 0, 3.7, 'G1', [(0, 'o'), (0.25, 'a'), (0.6, 'ä'), (1, 'u')], zug, 1.0, drive=3.4)
    u(2, 0, 3.8, 'G1')
    mitten.setze(metallbass(float(midi(note('G1'))), 0.24), P(2, 4), 1.12)
    mitten.setze(metallbass(float(midi(note('Ab1'))), 0.13), P(2, 6.5), 0.95)
    u(2, 4, 3.3, 'G1')
    k(2, 9.5, 1.3, 'F1', [(0, 'i'), (1, 'a')], zu, 0.95, drive=3.6)
    k(2, 11, 0.9, 'G1', [(0, 'a'), (1, 'o')], zu, 0.95)
    k(2, 12, 3.8, 'Ab1', [(0, 'o'), (0.3, 'ä'), (0.6, 'i'), (1, 'o')], wob(5, 'saege'), 1.0, ziel='G1', gt=0.5, drive=3.6)
    u(2, 9.5, 2.3, 'F1')
    u(2, 12, 3.8, 'Ab1', 'G1')
    # --- Takt 4: Lanze (reißt nach oben), Skelett, dann Jägerin – Zupfer ---
    k(3, 0, 3.6, 'G1', [(0, 'u'), (0.5, 'e'), (1, 'i')], auf, 1.0, ziel='G2', fm=0.6, drive=3.6)
    u(3, 0, 3.6, 'G1')
    k(3, 4, 3.5, 'D2', [(0, 'ä'), (0.4, 'a'), (1, 'u')], zu, 1.0, ziel='G1', falter=0.3)
    u(3, 4, 3.6, 'G1')
    for st, l, n in ((9, 0.8, 'Eb1'), (10, 0.8, 'Eb1'), (11.5, 0.8, 'Eb1'), (12, 1.5, 'F1'), (14, 0.8, 'F1'), (15, 0.8, 'A1')):
        k(3, st, l, n, [(0, 'a'), (1, 'u')], zu, 0.72, fm=0.3, drive=2.4, name='zk' + n)
    u(3, 8, 3.8, 'Eb1')
    u(3, 12, 3.8, 'F1')
    # --- Takt 5: Magier – Laser und Blitz ---
    for st, n, f1 in ((0, 'C2', 3400), (4, 'C2', 5200)):
        extra.setze(laser(f1, 90, 0.36, 0.075), P(4, st), 0.52)
        extra.setze(laser(f1 * 1.5, 160, 0.22, 0.04, name='l2'), P(4, st + 2), 0.30, 0.5)
        extra.setze(laser(f1 * 1.2, 120, 0.2, 0.035, name='l3'), P(4, st + 3), 0.28, -0.5)
        k(4, st, 3.5, n, [(0, 'i'), (0.3, 'a'), (1, 'o')], zu, 0.85, ziel='G1' if st else 'C1', gt=0.9, fm=0.75, index=(1, 9), verh=1.5, name='ma%d' % st)
    u(4, 0, 3.8, 'C2')
    u(4, 4, 3.6, 'C2', 'G1')
    for st, n in ((8, 'Eb1'), (12, 'F1')):
        s = 3.6 * S
        x = knurr(float(midi(note(n))), s, [(0, 'e'), (s, 'i')], 0.25 + 0.75 * wobbel(s, 20, 'eck'), fm=0.8, index=(2, 11), verh=2.5, drive=4.0, name='blitz' + n)
        x = x * 0.6 + grob(x, 5, 7) * 0.5
        x *= (0.25 + 0.75 * _tor(s, zufall('blitz' + n), 0.025))[:, None]
        mitten.setze(aus(x, 0.02), P(4, st), 0.92)
        u(4, st, 3.7, n)
    # --- Takt 6: Ninja – schnelle Schnitte ---
    for st, l, n, a, b in ((0, 1.2, 'G1', 'a', 'o'), (1.5, 1.2, 'G1', 'i', 'a'), (3, 0.9, 'Bb1', 'ä', 'u'), (4, 1.2, 'G1', 'a', 'i'), (5.5, 1.2, 'Db2', 'e', 'a'), (7, 0.9, 'C2', 'a', 'u')):
        k(5, st, l, n, [(0, a), (1, b)], zu, 0.98, drive=3.8, fm=0.55, name='nj%s' % st)
        u(5, st, l, n if n in ('G1', 'Bb1') else 'G1', g=0.9)
    s = 3.4 * S
    x = knurr(kurve(s, (0, 49), (s, 98), exp=True), s, [(0, 'o'), (s * 0.5, 'ä'), (s, 'i')], kurve(s, (0, 0.35), (s, 1.0)), drive=3.8, name='stot')
    x *= (0.03 + 0.97 * signal.lfilter([0.02], [1, -0.98], ((zeit(s) / 0.05) % 1 < 0.55).astype(float)))[:, None]
    mitten.setze(x, P(5, 8.6), 0.95)
    s = 3.8 * S
    x = knurr(kurve(s, (0, 49), (s * 0.85, 73.4), (s, 98), exp=True), s, [(0, 'u'), (s * 0.4, 'o'), (s, 'e')], 0.08 + 0.92 * wobbel(s, kurve(s, (0, 13), (s, 27)), 'sinus'), drive=3.6, name='wirbel')
    mitten.setze(x, P(5, 12), 1.0)
    u(5, 8.6, 3.2, 'G1')
    u(5, 12, 3.8, 'G1', 'D2')
    # --- Takt 7: Zwerg – Wummern ---
    for st, n, r in ((0, 'G1', 2.5), (4, 'F1', 2.5), (8, 'Eb1', 7.5), (12, 'D1', 10)):
        k(6, st, 3.8, n, [(0, 'u'), (0.35, 'o'), (0.7, 'a'), (1, 'u')], wob(r, 'sinus', 0.8, 0.12), 1.08, fm=0.35, index=(0.3, 3.5), oeffnung=(150, 3400), drive=4.2, rau=0.5, name='zw%d' % st)
        u(6, st, 3.8, n, g=1.1, drive=2.0)
    # --- Drop 2: laufender Bass zwischen den Schlägen, jede Zählzeit im Grundton des Akkords ---
    for i in range(12):
        n = FALL[i]
        f = float(midi(note(n)))
        for j in (1, 2, 3):
            x = knurr(f, 0.095, [(0, 'a' if j == 2 else 'o'), (0.095, 'u')], zu(0.095), fm=0.35, drive=3.2, name=f'r{n}{j}')
            mitten.setze(x, P(10) + i * B + j * S, (0, 0.62, 0.86, 0.70)[j])
    for i, (t, n) in enumerate(STAK):
        x = knurr(float(midi(note(n))) / (2 if i % 2 else 1), 0.18, [(0, 'aäieoaäi'[i]), (0.18, 'ouauauia'[i])], zu(0.18), drive=4.0, fm=0.6, name='st%d' % i)
        mitten.setze(x, t, 0.95)
    # Seitenkette: Bass weicht Bassdrum und Snare aus
    m = mitten.x * (g_kick(0.72, 0.11) * g_snare(0.80, 0.17))[:, None] + extra.x * g_kick(0.35, 0.08)[:, None]
    t_ = mitte(unten.x) * g_kick(0.97, 0.19) * g_snare(0.75, 0.16)
    merke('bass_mitten', m)
    merke('bass_tief', np.stack([t_, t_], 1))


def _tor(s, r, takt):
    """Zufälliges schnelles Tor (Blitzflackern)."""
    n = n_(s)
    k = n_(takt)
    g = np.repeat((r.uniform(0, 1, n // k + 1) > 0.32).astype(float), k)[:n]
    return signal.lfilter([0.03], [1, -0.97], g)


# ------------------------------------------------------------------ Akkorde und Zupfer
def flaechen():
    a = Spur()
    # Intro: vier steigende Stöße
    for i, n in enumerate((('G3', 'Bb3', 'D4'), ('Bb3', 'D4', 'F4'), ('C4', 'Eb4', 'G4'), ('D4', 'F#4', 'A4', 'C5'))):
        a.setze(supersaege(q(*n), 0.17, a=0.002, d=0.12, su=0.5, r=0.12, f1=5000 + 1500 * i, f0=900, ftau=0.1, name='in%d' % i), 1.6 + i * B, 0.50 + 0.08 * i)
    # Drop 1: Stöße und kurze Flächen
    def st(t0, schr, l, n, g=0.6, **kw):
        a.setze(supersaege(q(*n), l * S, name=f'f{t0}_{schr}', **kw), P(t0, schr), g)
    Gm, Es, Cm, F, D = ('G3', 'Bb3', 'D4', 'G4'), ('G3', 'Bb3', 'D4', 'Eb4'), ('G3', 'C4', 'Eb4', 'G4'), ('A3', 'C4', 'F4', 'A4'), ('F#3', 'A3', 'C4', 'D4')
    st(2, 0, 2.6, Gm, 0.62)
    st(2, 4, 1.4, Gm, 0.50, f1=6500)
    st(2, 12, 1.0, ('Ab3', 'C4', 'Eb4', 'Ab4'), 0.40)
    st(3, 0, 2.6, Gm, 0.52)
    st(3, 8, 3.8, Es, 0.46, f1=6000, f0=3200)
    st(3, 12, 3.6, F, 0.50, f1=7000, f0=3800)
    st(4, 0, 2.6, Cm, 0.55)
    st(4, 4, 2.4, Cm, 0.46)
    st(4, 8, 2.4, ('G3', 'Bb3', 'Eb4', 'G4'), 0.46)
    st(4, 12, 3.4, F, 0.52)
    for i, (s_, n) in enumerate(((0, Gm), (1.5, Gm), (3, ('Bb3', 'D4', 'F4', 'Bb4')), (4, Gm), (5.5, ('Ab3', 'Db4', 'F4', 'Ab4')), (7, Cm), (12, Gm), (13, Gm), (14, F), (15, F))):
        st(5, s_, 0.75, n, 0.46, r=0.04, f1=8500)
    st(6, 0, 2.4, Gm, 0.60)
    st(6, 4, 2.4, ('A3', 'C4', 'F4'), 0.50)
    st(6, 8, 3.6, ('G3', 'Bb3', 'Eb4'), 0.48, f1=4500, f0=2600)
    st(6, 12, 3.6, D, 0.56, f1=9000, f0=4500)
    # 12,4: Explosion ins Weiße
    a.setze(supersaege(q('G3', 'D4', 'G4', 'Bb4', 'D5', 'G5'), 0.30, r=0.5, f1=13000, f0=2500, ftau=0.3, name='weiss'), 12.4, 0.95)
    # Drop 2: breite, vom Schlag gepumpte Akkorde
    AKK2 = ((10, 0, 16, ('G3', 'Bb3', 'D4', 'G4', 'Bb4')), (11, 0, 16, ('G3', 'Bb3', 'Eb4', 'G4', 'Bb4')), (12, 0, 8, ('F3', 'Bb3', 'D4', 'F4', 'Bb4')), (12, 8, 8, ('F3', 'A3', 'C4', 'F4', 'A4')))
    for t0, s_, l, n in AKK2:
        a.setze(supersaege(q(*n), l * S - 0.03, a=0.006, d=1.2, su=0.9, r=0.06, f1=9500, f0=6500, ftau=0.6, verst=19, name=f'd2{t0}{s_}'), P(t0, s_), 0.92)
    for i, n in enumerate((('G3', 'C4', 'Eb4', 'G4'), ('G3', 'C4', 'Eb4', 'G4'), ('A3', 'D4', 'F#4', 'A4'), ('A3', 'D4', 'F#4', 'A4'), ('Bb3', 'Eb4', 'G4', 'Bb4'), ('Bb3', 'Eb4', 'G4', 'Bb4'), ('C4', 'F4', 'A4', 'C5'), ('C4', 'F4', 'A4', 'C5'))):
        a.setze(supersaege(q(*n), 0.12, a=0.002, d=0.1, su=0.7, r=0.05, f1=11000, f0=4000, name='sk%d' % i), P(13) + i * 0.2, 0.92)
    a.setze(supersaege(q('G3', 'Bb3', 'D4', 'G4', 'Bb4', 'D5'), 0.5, r=0.2, f1=12000, f0=2000, ftau=0.25, name='f22'), 22.4, 0.95)
    a.setze(supersaege(q('G2', 'D3', 'G3', 'Ab3', 'Db4', 'G4'), 0.9, r=0.4, f1=9000, f0=1800, ftau=0.5, name='boss'), 23.2, 0.75)
    # Logo: F – G
    a.setze(supersaege(q('F3', 'C4', 'F4', 'A4', 'C5', 'F5'), 0.33, r=0.05, f1=12000, f0=6000, verst=18, name='lo1'), 25.6, 0.95)
    a.setze(supersaege(q('G2', 'D3', 'G3', 'D4', 'G4', 'Bb4', 'D5', 'G5'), 1.05, a=0.002, d=0.9, su=0.55, r=0.9, f1=14000, f0=1500, ftau=0.8, verst=20, name='lo2'), 26.0, 1.05)
    x = a.x
    x = druck(x, 0.45, 220, 3200, ziel=(-24, -19, -21))
    x = weite(x, 1.25, 260)
    x = hall(x, raum('platte', 1.6, vorlauf=0.012), 0.16)
    g = g_kick(0.80, 0.27) * zupack([(t, 0.6, 0.2) for t in SN1])
    merke('flaechen', x * g[:, None])

    # Zupfer der Jägerin, Arpeggien
    z = Spur()
    regen = q('G6', 'F6', 'D6', 'Bb5', 'G5', 'F5', 'Eb5', 'D5')
    for i in range(16):
        n = regen[i % 8] - (0 if i < 8 else 2 if i % 8 in (0, 3) else 0)
        z.setze(zupfer(n - (12 if i % 4 == 3 else 0), 0.26, 1.1), P(3, 8 + i * 0.5), 0.55 - 0.012 * i, -0.75 + 1.5 * ((i * 5) % 16) / 15)
    z.setze(zupfer(note('D5'), 0.5, 1.0, tau=0.2), 1.6, 0.6, 0.2)                    # Lyra im Intro
    z.setze(zupfer(note('A5'), 0.5, 1.0, tau=0.2), 1.65, 0.45, -0.3)
    arp = {0: q('G4', 'D5', 'G5', 'Bb5'), 1: q('G4', 'Eb5', 'G5', 'Bb5'), 2: q('F4', 'D5', 'F5', 'Bb5'), 3: q('F4', 'C5', 'F5', 'A5')}
    for i in range(48):
        ta = 0 if i < 16 else 1 if i < 32 else 2 if i < 40 else 3
        n = arp[ta][(0, 2, 1, 3, 2, 1, 3, 2)[i % 8]] + (12 if i % 8 == 6 else 0)
        z.setze(zupfer(n, 0.2, 0.8, 'arp', 0.07), P(10) + i * S, 0.24 + 0.08 * (i % 4 == 2), 0.7 * (-1) ** i)
    y = echo(z.x, 0.3, 0.42, 0.36, 5, 6500, 350)
    y = hall(y, raum('platte', 1.6, vorlauf=0.012), 0.20)
    merke('zupfer', y * g_kick(0.5, 0.18)[:, None])


# ------------------------------------------------------------------ Melodie von Drop 2
MEL = [(0, 1.5, 'G4'), (1.5, 1.5, 'D5'), (3, 1, 'F5'), (4, 1, 'Eb5'), (5, 1, 'D5'), (6, 1.5, 'Bb4'), (7.5, 0.5, 'C5'), (8, 2, 'D5'), (10, 1.5, 'F5'), (11.5, 0.5, 'A5'),
       (12, 0.5, 'G5'), (12.5, 0.5, 'G5'), (13, 0.5, 'A5'), (13.5, 0.5, 'A5'), (14, 0.5, 'Bb5'), (14.5, 0.5, 'Bb5'), (15, 0.5, 'C6'), (15.5, 0.5, 'C6'), (16, 1.6, 'D6')]


def melodie():
    m = [(b, d, note(n)) for b, d, n in MEL]
    sp = Spur()
    sp.setze(leitstimme(m, B, 'l1', 0, 12, hell=9000, drive=2.0), 16.0, 0.80)
    sp.setze(leitstimme(m, B, 'l2', 1, 9, hell=12000, drive=1.5, rect=0.15), 16.0, 0.42)
    sp.setze(leitstimme(m, B, 'l3', -1, 7, hell=4200, drive=2.4, rect=0.6), 16.0, 0.40)
    # Fall des Endbosses: letzter Ton stürzt ab
    s = 0.72
    f = kurve(s, (0, midi(note('D6'))), (0.12, midi(note('D6'))), (s, 120), exp=True)
    x = sum(stereo(saege(f * v), p) for v, p in ((0.994, -0.8), (1.0, 0), (1.006, 0.8))) * 0.35
    sp.setze(aus(svf(x, np.minimum(f * 6, 14000), 1.0) * kurve(s, (0, 0.2), (0.2, 1), (s, 0.7))[:, None], 0.05), 22.42, 0.55)
    x = echo(sp.x, 0.3, 0.38, 0.24, 4, 5200, 400)
    x = hall(x, raum('halle', 2.6, vorlauf=0.03), 0.15)
    x = weite(x, 1.15, 300)
    # Koto/Shamisen für den Ninja und Blech-Doppel der Hymne
    nin = [(0, 'G5'), (1.5, 'G5'), (3, 'Bb5'), (4, 'G5'), (5.5, 'Db6'), (7, 'C6'), (8, 'Bb5'), (8.5, 'C6'), (9, 'Bb5'), (9.5, 'G5'), (10, 'F5'), (10.5, 'G5'), (11, 'F5'), (11.5, 'D5'), (12, 'G5'), (13, 'Bb5'), (14, 'C6'), (15, 'D6')]
    no = [(P(0, a), 0.25, note(n), 120) for a, n in nin]
    ko = spiele([('koto', no, {'pan': 44}), ('shamisen', [(a, b, c - 12, v) for a, b, c, v in no], {'pan': 84})], 2.6)
    ko = saettige(ko * 4.0, 1.8)
    ns = Spur().setze(ko, P(5), 0.62)
    x += echo(ns.x, 0.15, 0.35, 0.22, 3, 6000, 400)
    he = [(b * B, d * B * 0.95, n, 118) for b, d, n in m if b < 17]
    ble = spiele([('trompete', he, {'pan': 74}), ('horn', [(a, b, c - 12, v) for a, b, c, v in he], {'pan': 46}), ('posaune', [(a, b, c - 12, v) for a, b, c, v in he], {'pan': 82})], 8.0)
    ble = saettige(ble * 2.6, 1.6)
    bs = Spur().setze(ble, 16.0, 0.50)
    x += hall(bs.x, raum('halle', 2.6, vorlauf=0.03), 0.30)
    merke('melodie', x * g_kick(0.45, 0.2)[:, None])


# ------------------------------------------------------------------ Braams, Einschläge, Riser, Orchesterstöße
def wucht():
    sp = Spur()
    br = Spur()
    # Intro
    br.setze(braam(G1, 1.5, [(0, 'u'), (0.10, 'a'), (1.5, 'u')], name='b0', hell=5200), 0.0, 0.92)
    sp.setze(einschlag(2.0, G1, 1.0, 0.8, 'e0'), 0.0, 0.70)
    br.setze(braam(G1, 0.8, [(0, 'o'), (0.08, 'a'), (0.8, 'o')], name='b08', hell=7000), 0.8, 0.80)
    sp.setze(einschlag(1.4, G1, 0.7, 1.0, 'e08'), 0.8, 0.62)
    for i, (n, t) in enumerate((('G1', 1.6), ('Bb1', 2.0), ('C2', 2.4), ('D2', 2.8))):
        f = float(midi(note(n)))
        br.setze(braam(f, 0.36 if i < 3 else 0.22, [(0, 'o'), (0.05, 'a'), (0.36, 'o')], hell=5500 + 1500 * i, name='s%d' % i, halt=0.5), t, 0.62 + 0.07 * i)
        sp.setze(einschlag(0.7, G1, 0.35, 1.0, 'es%d' % i, sub=0.8), t, 0.50 + 0.05 * i)
    # Drop-Einschläge
    for t, g, w in ((3.2, 0.85, 1.0), (12.4, 0.95, 1.2), (16.0, 0.70, 0.8), (22.4, 0.62, 0.7), (23.2, 1.0, 1.5), (25.6, 0.85, 0.7), (26.0, 1.05, 1.7)):
        sp.setze(einschlag(2.8, G1 if t != 25.6 else float(midi(29)), w, 1.0, 'g%s' % t), t, g * 0.8)
    sp.setze(unterfall(1.4, 150, 32, 0.22, 0.5), 3.2, 0.45)
    sp.setze(unterfall(1.6, 190, 28, 0.30, 0.6), 12.4, 0.55)
    sp.setze(unterfall(1.8, 220, 24, 0.30, 0.65), 23.2, 0.65)
    # Bosse
    br.setze(braam(float(midi(31)), 0.75, [(0, 'u'), (0.12, 'o'), (0.3, 'a'), (0.75, 'u')], name='schleim', hell=4200, biege_=5), 16.4, 0.62)
    br.setze(braam(float(midi(27)), 0.78, [(0, 'o'), (0.1, 'ä'), (0.78, 'o')], name='golem', hell=7000), 18.0, 0.66)
    br.setze(braam(float(midi(34)), 0.5, [(0, 'a'), (0.5, 'o')], name='b192', hell=5000), 19.2, 0.42)
    br.setze(braam(float(midi(29)), 0.5, [(0, 'a'), (0.5, 'o')], name='b200', hell=5000), 20.0, 0.46)
    br.setze(braam(G1, 1.9, [(0, 'u'), (0.10, 'a'), (0.5, 'ä'), (1.0, 'a'), (1.9, 'u')], name='boss', hell=9000, drive=4.2, halt=0.45), 23.2, 1.05)
    br.setze(braam(G1 * 2 ** (1 / 12), 1.2, [(0, 'u'), (0.1, 'o'), (1.2, 'u')], name='boss2', hell=3000, halt=0.3), 23.2, 0.30)
    # Logo
    br.setze(braam(float(midi(29)), 0.42, [(0, 'a'), (0.42, 'a')], name='l1', hell=9000, halt=0.8), 25.6, 0.85)
    br.setze(braam(G1, 2.2, [(0, 'a'), (0.6, 'ä'), (2.2, 'o')], name='l2', hell=9500, drive=3.6, halt=0.25), 26.0, 0.95)
    x = hall(br.x, raum('halle', 2.6, vorlauf=0.03), 0.17)
    y = hall(sp.x, raum('dom', 3.4, hoehe=0.35, vorlauf=0.03, unten=200), 0.12)
    merke('braams', x)
    merke('einschlaege', y)

    # Übergänge
    ue = Spur()
    ue.setze(anstieg(1.40, 260, 9500, (43, 50, 55), (5, 20), name='r1'), 1.6, 0.85)
    ue.setze(rueckwaerts(becken(1.0, 0.5), 0.8, 1.6), 0.0, 0.42)
    ue.setze(rueckwaerts(becken(1.0, 0.4), 0.38, 1.4), P(4) - 0.39, 0.30)
    ue.setze(rueckwaerts(becken(1.0, 0.4), 0.38, 1.4), P(6) - 0.39, 0.32)
    # Schwarzes Loch 11,2–12,36: alles wird eingesogen
    s = 1.16
    k = np.linspace(0, 1, n_(s))
    f = 2 ** (-26 / 12 * k ** 1.7)
    L = np.zeros((n_(s), 2))
    r = zufall('sog')
    for n in q('G2', 'D3', 'G3', 'Bb3', 'D4', 'G4', 'Bb4'):
        for v in (-14, -5, 6, 15):
            L += stereo(saege(float(midi(n)) * 2 ** (v / 1200) * f, ph=r.uniform()), r.uniform(-0.9, 0.9))
    L = saettige(L / 7, 2.2)
    rate = np.cumsum(5 + 26 * k ** 2) / SR
    L *= (0.55 + 0.45 * np.cos(TAU * rate))[:, None]
    L = svf(L, 9000 * (0.016 ** (k ** 1.4)), 2.4, 'tief')
    dreh = np.sin(TAU * rate / 2)
    L = L * np.stack([1 + 0.7 * dreh, 1 - 0.7 * dreh], 1) * (0.55 + 0.45 * k)[:, None]
    ue.setze(aus(ein(L, 0.002), 0.012), 11.2, 0.95)
    ue.setze(rueckwaerts(einschlag(1.3, G1, 1.0, 1.0, 'rueck'), s, 1.2), 11.2, 0.55)
    ue.setze(rueckwaerts(becken(1.6, 0.6), s, 1.8), 11.2, 0.50)
    ue.setze(anstieg(s, 9000, 180, (55, 62), (4, 24), 1.2, 'sogr'), 11.2, 0.55)
    ue.setze(abstieg(1.4, 9000, 200, 'a124'), 12.42, 0.50)
    # Pause → Karte → Schwarz
    ue.setze(anstieg(1.18, 300, 11000, (43, 50, 54, 60), (5, 26), 2.2, 'r2'), 14.4, 1.0)
    ue.setze(abstieg(1.0, 8000, 300, 'a16'), 16.0, 0.35)
    for t in (P(11), P(12), P(13)):
        ue.setze(rueckwaerts(becken(1.0, 0.4), 0.38, 1.4), t - 0.39, 0.26)
    ue.setze(anstieg(1.58, 400, 9000, (55, 62), (5, 10), 1.6, 'r3'), 20.8, 0.40)
    # 22,4–23,1: Sturz des Endbosses
    ue.setze(abstieg(0.75, 12000, 300, 'fall', (74,)), 22.42, 0.55)
    ue.setze(rueckwaerts(einschlag(1.0, G1, 0.8, 1.0, 'rueck2'), 0.6, 1.8), 22.48, 0.45)
    merke('uebergaenge', ue.x)


# ------------------------------------------------------------------ Orchester im elektronischen Teil, Pause, Zeitlupe
def orchester_teile():
    o = Spur()
    # Schläge des Orchesters auf den großen Treffern (kurze, laute Tutti-Akkorde)
    def tutti(t, bass_, mitte_, oben, d, v=120):
        return [('baesse', [(t, d, n, v) for n in bass_]), ('tuba', [(t, d, n, v) for n in bass_]), ('posaune', [(t, d, n, v) for n in mitte_], {'pan': 82}), ('horn', [(t, d, n, v) for n in mitte_], {'pan': 46}),
                ('trompete', [(t, d, n, v) for n in oben], {'pan': 72}), ('violinen', [(t, d, n, v) for n in oben], {'pan': 40}), ('chor', [(t, d, n, v) for n in mitte_ + oben]), ('pauke', [(t, 0.3, bass_[0] + 12, v)])]
    lauf = [(0.0, q('G1'), q('G2', 'D3', 'G3'), q('G3', 'Bb3', 'D4'), 0.9, 112), (0.8, q('G1'), q('G2', 'D3', 'G3'), q('Bb3', 'D4', 'G4'), 0.6, 122),
            (1.6, q('G1'), q('G2', 'D3', 'G3'), q('G4', 'Bb4', 'D5'), 0.18, 112), (2.0, q('Bb1'), q('Bb2', 'F3', 'Bb3'), q('Bb4', 'D5', 'F5'), 0.18, 116), (2.4, q('C2'), q('C3', 'G3', 'C4'), q('C5', 'Eb5', 'G5'), 0.18, 120), (2.8, q('D2'), q('D3', 'A3', 'C4'), q('D5', 'F#5', 'A5'), 0.18, 125),
            (12.4, q('G1'), q('G2', 'D3', 'Bb3'), q('D5', 'G5', 'Bb5'), 0.35, 124), (16.4, q('G1'), q('G2', 'D3', 'Bb3'), q('G4', 'Bb4', 'D5'), 0.25, 112), (18.0, q('Eb1'), q('Eb2', 'Bb2', 'G3'), q('G4', 'Bb4', 'Eb5'), 0.45, 124),
            (22.4, q('G1'), q('G2', 'D3', 'Bb3'), q('Bb4', 'D5', 'G5'), 0.3, 124), (23.2, q('G1'), q('G2', 'Db3', 'Ab3'), q('G4', 'Ab4', 'Db5'), 0.8, 127),
            (25.6, q('F1'), q('F2', 'C3', 'A3'), q('A4', 'C5', 'F5'), 0.30, 125), (26.0, q('G1'), q('G2', 'D3', 'G3', 'Bb3'), q('Bb4', 'D5', 'G5'), 1.5, 127)]
    ges = {}
    for t, b_, m_, ob, d, v in lauf:
        for instr, noten, *opt in tutti(t, b_, m_, ob, d, v):
            ges.setdefault(instr, ([], opt[0] if opt else {}))[0].extend(noten)
    x = spiele([(k, n, op) for k, (n, op) in ges.items()], 30.0)
    x = saettige(x * 3.2, 1.7)
    o.setze(x, 0.0, 0.62)
    # Hexe Morla: Chorcluster, Cembalo-Triller, singende Säge
    hx = spiele([('ooh', [(0, 0.75, n, 118) for n in q('G4', 'Db5', 'E5')]), ('celesta', [(i * 0.05, 0.3, n, 105) for i, n in enumerate(q('G6', 'Db7', 'Bb6', 'E6', 'G6', 'Db6', 'Bb5', 'E5'))])], 1.6)
    o.setze(hx * 3.0, 18.4, 0.75)
    s = 0.8
    t = zeit(s)
    f = float(midi(note('G5'))) * 2 ** (kurve(s, (0, -5), (0.14, 6), (0.5, 7), (s, -3)) / 12 + 0.35 / 12 * np.sin(TAU * 6.5 * t))
    o.setze(stereo(aus(ein(sinus(f) * 0.8 + sinus(2 * f) * 0.12, 0.03), 0.2)), 18.4, 0.34, 0.25)
    y = hall(o.x, raum('halle', 2.6, vorlauf=0.03), 0.34)
    y = weite(y, 1.15, 200)
    merke('orch_treffer', y * zupack([(t, 0.5, 0.15) for t, _ in K2])[:, None])

    # Pause: der Schatzkobold schleicht (12,8–14,4), Goldregen (14,4–15,2), Karte (15,2–15,6)
    p = 0.2
    mel = [(0, 'G4'), (2, 'D5'), (3, 'C#5'), (4, 'D5'), (5, 'F5'), (6, 'Eb5'), (7, 'Bb4')]
    no = [(i * p, 0.12, note(n), 118 if i in (0, 4) else 98) for i, n in mel]
    vor = [(4 * p - 0.045, 0.05, note('C#5'), 80), (6 * p - 0.045, 0.05, note('E5'), 80)]
    ba = [(0, 0.2, note('G2'), 122), (2 * p, 0.14, note('D2'), 100), (4 * p, 0.2, note('G2'), 122), (6 * p, 0.14, note('Bb1'), 100), (7 * p, 0.12, note('D2'), 96)]
    k1 = spiele([('pizz', no + [(a, b, c - 12, v - 12) for a, b, c, v in no], {'pan': 52}), ('fagott', [(a, 0.11, c - 24, v) for a, b, c, v in no] + [(a, b, c, v - 14) for a, b, c, v in ba], {'pan': 84}),
                 ('xylophon', [(a, b, c + 12, v - 10) for a, b, c, v in no] + [(a, b, c + 12, v) for a, b, c, v in vor], {'pan': 74}), ('klarinette', [(a, 0.1, c, v - 12) for a, b, c, v in no + vor], {'pan': 40}),
                 ('baesse_pizz', ba, {}), ('celli_pizz', [(a, b, c + 12, v) for a, b, c, v in ba], {'pan': 90}),
                 ('tempelblock', [(1 * p, 0.1, 70, 84), (3 * p, 0.1, 76, 80), (5 * p, 0.1, 70, 88), (7 * p, 0.1, 78, 92), (7.5 * p, 0.1, 81, 80)], {'pan': 30}),
                 ('stopf', [(4 * p, 0.14, note('D4'), 118), (4 * p, 0.14, note('G4'), 118), (6 * p, 0.22, note('Db4'), 110)], {'pan': 96})], 2.2)
    # Goldregen: Es → F, Sechzehntel nach oben und zurück
    ga = q('Eb5', 'G5', 'Bb5', 'D6', 'Eb6', 'G6', 'Bb6', 'D7') if False else q('Eb5', 'G5', 'Bb5', 'Eb6', 'F5', 'A5', 'C6', 'F6')
    gr = [(1.6 + i * 0.05, 0.12, ga[(i // 1) % 4 + (0 if i < 8 else 4)] + (12 if (i // 4) % 2 else 0), 112) for i in range(16)]
    ka = [(2.4 + i * 0.022, 0.25, n, 90 + i) for i, n in enumerate(q('D5', 'F#5', 'A5', 'C6', 'D6', 'F#6', 'A6', 'C7', 'D7', 'F#7'))]
    tr = [(2.4, 0.36, n, 112) for n in q('D4', 'F#4', 'A4', 'C5')]
    k2 = spiele([('celesta', gr + ka, {'pan': 50}), ('glockenspiel', [(a, b, c - 0, v - 18) for a, b, c, v in gr] + ka, {'pan': 78}), ('harfe', [(a, b, c - 12, v) for a, b, c, v in gr] + [(a, b, c - 12, v) for a, b, c, v in ka], {'pan': 40}),
                 ('horn', [(1.6, 0.36, n, 112) for n in q('Eb3', 'G3', 'Bb3')] + [(2.0, 0.36, n, 116) for n in q('F3', 'A3', 'C4')] + [(2.4, 0.18, n, 120) for n in q('D3', 'A3', 'D4')], {'pan': 46}),
                 ('violinen_trem', tr, {'pan': 44}), ('tremolo', [(2.4, 0.36, n, 112) for n in q('D3', 'A3')], {'pan': 80}), ('pauke', [(2.4 + i * 0.04, 0.05, note('D2'), 60 + 6 * i) for i in range(9)], {}),
                 ('baesse', [(1.6, 0.36, note('Eb2'), 112), (2.0, 0.36, note('F2'), 112), (2.4, 0.16, note('D2'), 118)], {}), ('trompete', [(1.6, 0.14, note('G5'), 112), (1.9, 0.08, note('G5'), 104), (2.0, 0.34, note('A5'), 118), (2.4, 0.18, note('D5'), 118), (2.4, 0.18, note('A5'), 118)], {'pan': 70})], 3.4)
    ps = Spur().setze(k1 * 4.2, 12.8, 1.0).setze(k2 * 3.4, 12.8, 1.0)
    ps.setze(becken(1.2, 0.35, 'c1'), 15.2, 0.34)
    ps.setze(einschlag(0.6, 49, 0.35, 0.9, 'karte'), 15.2, 0.42)
    for i in range(16):                                                               # elektronischer Glanz über dem Goldregen
        n = ga[i % 4 + (0 if i < 8 else 4)] + 12
        ps.setze(glocke_fm(n, 0.4, 0.7, 0.10), 14.4 + i * 0.05, 0.13, 0.8 * (-1) ** i)
        ps.setze(zupfer(n - 24, 0.16, 0.9, 'gold', 0.05), 14.4 + i * 0.05, 0.20, -0.6 * (-1) ** i)
    # leiser Puls unter dem Schleichen, damit der Bruch nicht leer wirkt
    for i, n in enumerate(('G1', 'G1', 'Eb2', 'F2')):
        ps.setze(unterbass(float(midi(note(n))), 0.30, r=0.12), 12.8 + (0, 0.8, 1.6, 2.0)[i], 0.42)
    for i in range(8):
        ps.setze(hihat(False, name='hc%d' % (i % 5)), 12.8 + 0.1 + i * 0.2, 0.10, -0.4 + 0.8 * (i % 2))
        if i in (2, 6):
            ps.setze(klatscher(0.2), 12.8 + i * 0.2, 0.20)
    z = hall(ps.x, raum('kammer', 0.9, vorlauf=0.01, unten=250), 0.22)
    merke('pause', z)


def zeitlupe():
    """24,0–25,33 s: nach dem Bandstopp nur noch Herzschlag, dünner Glaston, fernes Atmen; Schluss auf 25,2 s."""
    sp = Spur()
    h = herz(54)
    h = norm(h + 0.55 * band(saettige(h * 2.5, 2.2), 160, 900, 1))
    # Schlag, mit dem die Zeit stehen bleibt
    sp.setze(einschlag(1.1, 41, 0.8, 0.45, 'zeit', sub=1.0, fall=3.0), 24.0, 0.62)
    sp.setze(rueckwaerts(becken(0.5, 0.2), 0.34, 0.6)[::-1], 24.0, 0.30)
    sp.setze(stereo(glocke_fm(note('G5'), 1.1, 1.2, 0.4)), 24.0, 0.16)
    sp.setze(h, 24.4, 0.75)
    sp.setze(h, 24.8, 0.85)
    t25 = laenge(h, 0.15)
    sp.setze(aus(t25, 0.05), 25.2, 1.0, vor=0.005)
    s = 1.2
    t = zeit(s)
    ton = (sinus(float(midi(note('D7'))), s) * 0.5 + sinus(float(midi(note('D7'))) * 1.002, s) * 0.2 + sinus(float(midi(note('A6'))), s) * 0.35) * np.clip(t / 0.25, 0, 1) ** 1.5
    sp.setze(aus(ton, 0.012), 24.0, 0.085)
    c = chor(q('G3', 'D4', 'G4', 'Bb4'), 1.19, 'o', 0.7, 0.012, 'zl')
    sp.setze(laenge(c, 1.2) * (np.clip(t / 1.1, 0, 1) ** 1.6)[:, None], 24.0, 0.55)
    w = np.stack([rausch(s, 'zla'), rausch(s, 'zlb')], 1)
    sp.setze(aus(svf(w, 300 * 8 ** (t / s), 1.4, 'band') * (t / s)[:, None] ** 2.2, 0.012), 24.0, 0.50)
    x = hall(sp.x, raum('halle', 2.6, vorlauf=0.03), 0.18)
    i = n_(25.2)
    x[i:] = sp.x[i:]
    merke('zeitlupe', x)


# ------------------------------------------------------------------ Ankündigung
def gruppe(x, cent=(-7, 6, 11), ms=(9, 15, 22), g=0.5):
    """Aus einer Aufnahme eine größere Gruppe machen: leicht verstimmte, versetzte, seitenvertauschte Kopien."""
    y = x.copy()
    for i, (c, m) in enumerate(zip(cent, ms)):
        z = laenge(tonhoehe(x, c / 100), len(x) / SR)
        z = np.concatenate([np.zeros((n_(m / 1000), 2)), z])[:len(x)]
        y += (z[:, ::-1] if i % 2 == 0 else z) * g
    return y / np.sqrt(1 + len(cent) * g * g)


def endlosfall(s, okt=2.6, mitte_=430.0, name='fall'):
    """Bodenloser Sturz: Töne im Oktavabstand fallen ununterbrochen, oben kommen immer neue nach (Shepard)."""
    t = zeit(s)
    y = np.zeros((len(t), 2))
    for i in range(9):
        lage = i - okt * (t / s) ** 0.9                    # in Oktaven über 32 Hz
        f = 32.7 * 2.0 ** lage
        g = np.exp(-0.5 * ((lage - np.log2(mitte_ / 32.7)) / 1.25) ** 2) * (f > 20) * (f < 12000)
        x = saege(np.clip(f, 20, 12000), ph=i * 0.37) * 0.5 + sinus(np.clip(f, 20, 12000)) * 0.7
        y += stereo(x * g, 0.75 * (-1) ** i)
    return saettige(y * 0.6, 1.6)


def ankuendigung():
    dunkel = Spur()
    # Bordun G, ganz langsam atmend; Obertöne, damit ein Handy ihn andeutet
    s = 36.75 - 28.2
    t = zeit(s)
    b = np.zeros((len(t), 2))
    r = zufall('bordun')
    for m, g in ((31, 1.0), (31.06, 0.8), (38, 0.40), (43, 0.45), (50, 0.18), (55, 0.10)):
        b += stereo(saege(float(midi(m)) * 2 ** (0.05 / 12 * np.sin(TAU * r.uniform(0.07, 0.2) * t + r.uniform(0, 6))), ph=r.uniform()), r.uniform(-0.6, 0.6)) * g
    b = svf(b, 210 + 170 * np.sin(TAU * t / 5.2 - 1.2) + 60 * (t > 6.2), 1.1)
    h = np.interp(t, [0, 1.2, 6.0, 6.9, 7.2, s], [0, 1, 1.1, 0.45, 0.9, 0])
    dunkel.setze(saettige(b * 0.5, 1.6) * h[:, None], 28.2, 0.30)
    # Wind
    w = np.stack([rausch(s + 0.3, 'wl', -3), rausch(s + 0.3, 'wr', -3)], 1)[:len(t)]
    lfo = signal.sosfiltfilt(_sos_tief(0.7), zufall('wind').standard_normal(len(t)))
    lfo = lfo / np.abs(lfo).max()
    w = svf(w, 480 * 2 ** (1.3 * lfo), 2.2, 'band') + 0.35 * svf(w, 1300 * 2 ** (1.0 * lfo), 4, 'band')
    dunkel.setze(w * (np.interp(t, [0, 0.8, 7.0, s], [0, 1, 1, 0]) * (0.6 + 0.4 * lfo))[:, None], 28.2, 0.22)
    # sehr tiefe Schläge je Zeile
    for tt, f, g in ((28.8, G1, 0.95), (30.9, float(midi(27)), 1.0), (32.5, float(midi(24)) * 1.0, 1.05)):
        x = einschlag(2.6, max(f, 36.7), 1.3, 0.35, 'tief%s' % tt, sub=1.0, fall=1.6)
        dunkel.setze(x, tt, g * 0.62)
    dt = spiele([('grosse_trommel', [(tt - 28.0, 1.5, 36, 127) for tt in (28.8, 30.9, 32.5, 35.4)]), ('pauke', [(tt - 28.0, 1.0, n, 120) for tt, n in ((28.8, 43), (30.9, 39), (32.5, 36), (35.4, 38))]),
                 ('schlagwerk', [(35.4 - 28.0, 2.0, 49, 90)])], 9.0)
    dunkel.setze(dt * 3.0, 28.0, 0.8)
    # Klavier: das Heldenmotiv, zerbröselt zu einzelnen Tönen
    kl = [(28.8, 'G4', 92), (28.8, 'G2', 84), (29.95, 'D5', 70), (30.9, 'F5', 90), (30.9, 'Eb2', 86), (31.95, 'Eb5', 70), (32.5, 'D5', 92), (32.5, 'C2', 88), (33.6, 'Bb4', 68), (34.3, 'C5', 74), (34.3, 'D2', 66), (34.95, 'F#4', 58)]
    k = spiele([('klavier', [(a - 28, 2.6, note(n), v) for a, n, v in kl])], 9.0)
    k = regal_hoch(k, 3500, -3) * 5.0
    dunkel.setze(k, 28.0, 0.55)
    # hohe, kaum hörbare Streicher und Atem vor dem LOCH
    v = spiele([('violinen_lang', [(0.9, 5.4, note('D6'), 58), (6.3, 1.05, note('Eb6'), 74)], {'pan': 46}), ('celli_lang', [(0.8, 2.1, note('G2'), 70), (2.9, 1.6, note('Eb2'), 74), (4.5, 1.8, note('C2'), 78), (6.3, 1.05, note('D2'), 84)], {'pan': 82})], 9.0)
    dunkel.setze(v * 3.0, 28.0, 0.34)
    dunkel.setze(rueckwaerts(becken(1.4, 0.6, hell=0.5), 0.85, 2.2), 34.54, 0.16)
    x = hall(dunkel.x, raum('dom', 4.6, hoehe=0.35, vorlauf=0.045, unten=170), 0.34)

    # LOCH: bodenloser Fall
    lo = Spur()
    lo.setze(einschlag(2.4, 46, 1.6, 0.6, 'loch', sub=1.0, fall=3.2), 35.4, 0.95)
    s = 1.48
    t = zeit(s)
    f = 17 + 118 * np.exp(-t / 0.42)
    fall = saettige(sinus(f) * np.exp(-t / 1.1), 2.4, 0.1)
    ober = np.zeros((len(t), 2))
    for i, (m, p) in enumerate(((2, -0.5), (3.01, 0.5), (4.02, -0.8), (6.05, 0.8), (8.1, 0.0))):
        ober += stereo(saege(f * m, ph=i * 0.2), p) * (0.5 / (1 + i * 0.5))
    ober = svf(ober, 2600 * np.exp(-t / 0.45) + 70, 1.6) * np.exp(-t / 0.7)[:, None]
    lo.setze(ein(stereo(fall) * 0.75 + saettige(ober * 0.8, 2.0) * 0.55, 0.001), 35.4, 0.85)
    n = np.stack([rausch(s, 'lol'), rausch(s, 'lor')], 1)
    lo.setze(svf(n, 5200 * np.exp(-t / 0.36) + 60, 1.8, 'band') * np.exp(-t / 0.55)[:, None], 35.4, 0.75)
    s = 1.34                                                # nach dem Wort: der Sturz, der nicht aufhört
    t = zeit(s)
    e = endlosfall(s) * (np.interp(t, [0, 0.10, 0.45, 1.0, s], [0, 0.35, 1.0, 0.75, 0.0]))[:, None]
    n = np.stack([rausch(s, 'fal'), rausch(s, 'far')], 1)
    e += svf(n, 2600 * 2.0 ** (-2.4 * t / s), 2.4, 'band') * (np.interp(t, [0, 0.35, 0.6, s], [0, 0.8, 1.0, 0.0]))[:, None] * 0.9
    lo.setze(svf(e, 3200 * 2.0 ** (-2.0 * t / s), 0.8), 35.46, 0.62)
    y = hall(lo.x, raum('dom', 4.6, hoehe=0.35, vorlauf=0.045, unten=170), 0.38)
    x = x * np.interp(np.arange(N) / SR, [0, 35.38, 35.5, 36.6, 42], [1, 1, 0.55, 0.1, 0])[:, None]
    merke('dunkel', x + y)

    # 37,1: das Licht. Es – F – D7/Fis – G-Dur; eigenes Thema in Trompeten und Hörnern
    t1, t2, t3, t4 = 0.0, 1.6, 2.7, 3.8                   # relativ zu 37,1 → 37,1 · 38,7 · 39,8 · 40,9
    ende = 0.75
    thema = [(0.0, 0.58, 'G4'), (0.6, 0.18, 'Bb4'), (0.8, 0.78, 'Eb5'), (1.6, 0.52, 'F5'), (2.15, 0.17, 'G5'), (2.35, 0.33, 'A5'), (2.7, 0.52, 'F#5'), (3.25, 0.5, 'A5'), (3.8, ende, 'G5')]
    th = [(a, d, note(n), 122) for a, d, n in thema]
    ak = [(t1, 1.55, ('Eb2', 'Bb2', 'Eb3', 'G3', 'Bb3', 'Eb4', 'G4')), (t2, 1.06, ('F2', 'C3', 'F3', 'A3', 'C4', 'F4', 'A4')), (t3, 1.06, ('F#2', 'C3', 'D3', 'A3', 'C4', 'D4', 'F#4', 'A4')), (t4, ende, ('G2', 'D3', 'G3', 'B3', 'D4', 'G4', 'B4', 'D5'))]
    alle = lambda lo_, hi, v: [(a, d, note(n), v) for a, d, N_ in ak for n in N_ if lo_ <= note(n) <= hi]
    grund = [(a, d, note(N_[0]) - 12, 122) for a, d, N_ in ak]
    lauf = []                                               # Geigenläufe in Sechzehnteln über den Akkorden
    for a, d, sk in ((0.0, 0.8, ('Eb5', 'G5', 'Bb5', 'Eb6')), (0.8, 0.8, ('Bb5', 'G5', 'Bb5', 'Eb6')), (1.6, 1.1, ('F5', 'A5', 'C6', 'F6')), (2.7, 1.1, ('F#5', 'A5', 'C6', 'D6'))):
        k_ = int(round(d / 0.1))
        lauf += [(a + i * 0.1, 0.11, note(sk[(i * 1) % 4 if (i // 4) % 2 == 0 else 3 - i % 4]), 100) for i in range(k_)]
    st = spiele([('violinen', lauf + [(t4, ende, note(n), 122) for n in ('G5', 'B5', 'D6')], {'pan': 38}), ('violinen_lang', [(a, d, n + 12, v) for a, d, n, v in th], {'pan': 46}), ('bratschen', alle(55, 70, 112), {'pan': 74}),
                 ('celli', alle(43, 58, 116), {'pan': 88}), ('baesse', grund, {'pan': 92}), ('streicher', alle(55, 76, 104), {'pan': 64}), ('harfe', [(0.0 + i * 0.03, 0.8, n, 108) for i, n in enumerate(q('Eb3', 'G3', 'Bb3', 'Eb4', 'G4', 'Bb4', 'Eb5', 'G5', 'Bb5', 'Eb6', 'G6', 'Bb6'))] + [(3.42 + i * 0.03, 0.6, n, 104) for i, n in enumerate(q('D4', 'F#4', 'A4', 'C5', 'D5', 'F#5', 'A5', 'C6', 'D6', 'F#6', 'A6', 'C7'))], {'pan': 30})], 5.2)
    bl = spiele([('trompete', th + [(t4, ende, note(n), 124) for n in ('B5', 'D5')], {'pan': 72}), ('horn', [(a, d, n - 12, v) for a, d, n, v in th] + alle(46, 60, 108), {'pan': 44}), ('posaune', alle(43, 58, 120), {'pan': 84}), ('tuba', grund + [(a, d, n + 12, v) for a, d, n, v in grund], {'pan': 64}), ('blech', alle(50, 70, 112), {'pan': 60})], 5.2)
    chn = [(a, d, note(n), 122) for a, d, N_ in (((t1), 1.55, ('Eb3', 'Bb3', 'Eb4', 'G4', 'Bb4', 'Eb5')), ((t2), 1.06, ('F3', 'C4', 'F4', 'A4', 'C5', 'F5')), ((t3), 1.06, ('F#3', 'C4', 'D4', 'A4', 'D5', 'F#5')), ((t4), ende, ('G3', 'D4', 'G4', 'B4', 'D5', 'G5', 'B5'))) for n in N_]
    co = spiele([('chor', chn, {})], 5.2)
    pk = [(t1, 0.8, 39, 125), (t1, 0.8, 51, 110), (t2, 0.6, 41, 125), (t3, 0.5, 38, 122), (t4, 1.0, 43, 127), (t4, 1.0, 38, 125)]
    pk += [(1.12 + i * 0.045, 0.05, 41, 55 + 6 * i) for i in range(8)] + [(3.24 + i * 0.045, 0.05, 38, 50 + 5 * i) for i in range(11)]
    sw = spiele([('pauke', pk, {}), ('grosse_trommel', [(a, 1.0, 36, 127) for a in (t1, t2, t3, t4)], {}), ('schlagwerk', [(t1, 2.0, 49, 118), (t2, 2.0, 57, 110), (t4, 1.5, 49, 124)], {}),
                 ('roehren', [(t1, 2.5, note('G4'), 122), (t1, 2.5, note('Eb4'), 110), (t2, 1.5, note('F4'), 116), (t2, 1.5, note('C5'), 116), (t3, 1.0, note('A4'), 112), (t4, 1.5, note('G4'), 125), (t4, 1.5, note('D5'), 122), (t4, 1.5, note('G5'), 110)], {'pan': 50}),
                 ('kirchenglocke', [(t1, 3.0, note('Eb4'), 100), (t4, 2.0, note('G4'), 118)], {'pan': 80}), ('glockenspiel', [(t1 + i * 0.05, 0.5, n, 96) for i, n in enumerate(q('Eb6', 'G6', 'Bb6', 'Eb7'))] + [(t4 + i * 0.04, 0.6, n, 104) for i, n in enumerate(q('G6', 'B6', 'D7', 'G7'))], {'pan': 90})], 5.2)
    li = Spur()
    li.setze(regal_hoch(gruppe(st) * 3.4, 4000, 4.0), 37.1, 0.62)
    li.setze(regal_hoch(saettige(gruppe(bl, (-4, 4), (7, 12), 0.4) * 2.8, 1.7), 3500, 2.5), 37.1, 0.70)
    li.setze(regal_hoch(glocke(gruppe(co, (-9, 8, 14), (12, 19, 27), 0.6) * 3.6, 2800, 3, 0.8), 5000, 3), 37.1, 0.66)
    # Glanz über dem Orchester: gestrichene Fläche nur aus Obertönen, dazu Beckenschwall in jeden Akkord
    for a, d, N_ in ak:
        g_ = supersaege([note(n) + 12 for n in N_ if 55 <= note(n) <= 74], d + (0.25 if a == t4 else 0.0), 22, 0.05, 0.6, 0.85, 0.12, 1.0, 12000, 9000, 0.4, name='glanz%s' % a)
        li.setze(hoch(g_, 2600, 2), 37.1 + a, 0.16)
    for tt, d in ((38.7, 0.9), (40.9, 0.7)):
        li.setze(rueckwaerts(becken(1.2, 0.6, hell=1.0), d, 1.8), tt - d, 0.20)
    li.setze(sw * 3.4, 37.1, 0.75)
    for a, d, N_ in ak:                                     # künstlicher Chor und Blechstapel darunter: macht es groß
        nn_ = [note(n) for n in N_ if 50 <= note(n) <= 74]
        li.setze(chor(nn_, d - 0.04, 'a', 0.05, 0.5 if a == t4 else 0.12, 'li%s' % a, 5), 37.1 + a, 0.42)
        li.setze(braam(float(midi(note(N_[0]) - 12 if note(N_[0]) - 12 >= 27 else note(N_[0]))), d + (0.35 if a == t4 else 0.05), None, 3400, name='li%s' % a, an=0.02, halt=0.75, drive=2.0), 37.1 + a, 0.34)
    for tt, g, w_ in ((37.1, 0.8, 1.3), (38.7, 0.80, 0.9), (40.9, 0.95, 1.0)):
        li.setze(einschlag(2.0 if tt < 40 else 0.9, {37.1: 38.9, 38.7: 43.65, 40.9: 49.0}[tt], w_, 0.7, 'li%s' % tt), tt, g * 0.62)
        li.setze(becken(1.8 if tt < 40 else 1.0, 0.6, 'c0'), tt, g * 0.30)
    y = hall(li.x, raum('saal', 2.6, hoehe=0.62, vorlauf=0.026, unten=170), 0.40)
    y = weite(y, 1.12, 180)
    t = np.arange(N) / SR
    y *= ((t > 37.09) * db(np.interp(t, [0, 41.08, 41.43, 41.8, 42], [0, 0, -34, -60, -90])))[:, None]      # Ausklang, dann Platz für den Löffel
    merke('licht', y)


def _sos_tief(f):
    return signal.butter(2, f / (SR / 2), 'lowpass', output='sos')


STUFEN = dict(trommeln=trommeln, bass=bass, flaechen=flaechen, melodie=melodie, wucht=wucht, orchester=orchester_teile, zeitlupe=zeitlupe, ankuendigung=ankuendigung)

if __name__ == '__main__':
    import sys
    import time
    for n in sys.argv[1:] or STUFEN:
        t0 = time.time()
        STUFEN[n]()
        print(f'{n}: {time.time() - t0:.1f} s', flush=True)
