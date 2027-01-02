"""Arschhero-Trailer – alle Geräusche, auf den Schnitt gesetzt.

Fast alles ist selbst synthetisiert; dazu kommen einzelne Schläge aus Kenneys CC0-Paketen
(lade('impact/…'), lade('rpg/…')). Jeder Klang wird mit seinem Akzent genau auf den Bildtreffer gelegt.
"""
from klaenge import *

R = zufall('geraeusche')


def _st(name, s, farbe=0.0):
    return np.stack([rausch(s, name + 'L', farbe), rausch(s, name + 'R', farbe)], 1)


def schwung(vor=0.16, nach=0.16, f=(500, 3800, 900), q_=1.6, weg=(-0.7, 0.7), name='sw', tief_=0.35):
    """Whoosh: schwillt bis zum Akzent an und zieht vorbei. Akzent liegt nach vor Sekunden."""
    s = vor + nach
    t = zeit(s)
    n = _st(name, s)
    c = kurve(s, (0, f[0]), (vor, f[1]), (s, f[2]), exp=True)
    x = svf(n, c, q_, 'band') * 1.6 + svf(n, c * 0.4, 1.0, 'band') * tief_ * 2
    h = np.where(t < vor, (t / vor) ** 2.4, np.exp(-(t - vor) / (nach * 0.32)))
    p = np.interp(t, [0, vor, s], [weg[0], 0, weg[1]])
    w = (p + 1) * np.pi / 4
    m = x * h[:, None]
    m = np.stack([m[:, 0] * np.cos(w), m[:, 1] * np.sin(w)], 1) * np.sqrt(2)
    return aus(m, 0.03)


def sturz(s=0.70, name='sturz'):
    """Etwas Riesiges fällt vom Himmel: Comic-Pfiff, der immer tiefer wird, und Fahrtwind, der bis zum Aufprall anschwillt."""
    t = zeit(s)
    f = kurve(s, (0, 2300), (s, 440), exp=True) * (1 + 0.010 * np.sin(TAU * 10 * t))
    ph = TAU * np.cumsum(f) / SR
    pf = np.sin(ph) + 0.40 * np.sin(2 * ph + 0.4) + 0.16 * np.sin(3 * ph + 1.1)
    w = svf(_st(name, s), kurve(s, (0, 700), (s, 2400), exp=True), 0.8, 'band') * 1.5 + svf(_st(name + 't', s), kurve(s, (0, 160), (s, 480), exp=True), 0.9, 'band') * 1.6
    u = t / s
    y = pf[:, None] * (0.30 + 0.70 * u ** 0.8)[:, None] * 0.55 + w * (0.10 + 0.90 * u ** 2.0)[:, None]
    return aus(ein(y, 0.008), 0.012)


def klinge(s=0.8, f=2300, ziehen=0.0, name='kl', hell=1.0, tau=0.22):
    """Stahlklang: unharmonische, leicht schwebende Teiltöne über einem kurzen Schleifgeräusch."""
    t = zeit(s)
    r = zufall('klinge' + name)
    L = np.zeros((len(t), 2))
    for v, g, d in ((1, 0.7, 1.0), (1.51, 0.8, 0.9), (2.08, 1.0, 0.8), (2.74, 0.8, 0.7), (3.47, 0.7, 0.55), (4.3, 0.5, 0.45), (5.4, 0.35, 0.35)):
        for k in (-1, 1):
            fr = f * v * (1 + k * r.uniform(0.0008, 0.003))
            if ziehen:
                fr = fr * (1 + ziehen * (t / s) ** 0.6)
            L += stereo(sinus(np.minimum(fr, 21000) if np.isscalar(fr) else np.minimum(fr, 21000), s, ph=r.uniform()) * np.exp(-t / (tau * d)) * g, k * 0.6)
    L /= 6
    z = svf(_st(name, s), kurve(s, (0, 3500), (0.06, 9500), (s, 6000), exp=True), 1.8, 'band') * np.exp(-t / 0.045)[:, None] * 1.4 * hell
    return aus(ein(L + z, 0.0008), 0.1)


def explosion(s=1.3, wucht_=1.0, hell=1.0, name='ex', f=62):
    """Explosion: Knall, rollender Feuerball mit fallendem Filter, Druckwelle, Trümmer."""
    t = zeit(s)
    n = _st(name, s)
    c = 150 + 9500 * hell * np.exp(-t / 0.05) + 1500 * np.exp(-t / 0.28)
    fl = signal.lfilter([0.004], [1, -0.996], zufall(name + 'f').standard_normal(len(t)))
    fl = 1 + 0.55 * fl / (np.std(fl) + 1e-9) * 0.6
    feuer = svf(n, c, 0.8, 'tief') * (np.exp(-t / 0.035) * 1.2 + 0.75 * np.exp(-t / (0.26 * wucht_)) * np.clip(fl, 0.1, 2))[:, None] * 2.0
    b = saettige(sinus(f * 0.62 + f * 2.2 * np.exp(-t / 0.04)) * np.exp(-t / (0.16 * wucht_)) * 1.2, 2.2, 0.05)
    tr = Spur(s)
    r = zufall('tr' + name)
    for i in range(int(12 * wucht_)):
        a = 0.05 + r.exponential(0.18)
        if a < s - 0.25:
            tr.setze(tonhoehe(lade('impact/impactMining_00%d' % r.integers(5)), r.uniform(-6, 5))[:n_(0.22)], a, r.uniform(0.08, 0.30) * np.exp(-a / 0.4), r.uniform(-0.9, 0.9))
    x = kappe(saettige(feuer, 1.6), 0.95) * 0.85 + stereo(b) * 0.55 + tr.x
    return aus(kappe(x, 1.0), s * 0.35)


def blitz(s=0.7, name='bz'):
    """Blitz: harter Riss, knisternde Entladungen, Netzbrummen, Donnerschwanz."""
    t = zeit(s)
    r = zufall('blitz' + name)
    n = _st(name, s)
    k = np.zeros((len(t), 2))
    for i in range(46):
        a = 0.0 if i == 0 else r.exponential(0.11)
        if a > s - 0.03:
            continue
        l = r.uniform(0.0015, 0.007)
        z = zeit(l)
        g = r.standard_normal(len(z)) * np.exp(-z / (l / 3)) * (1.4 if i == 0 else r.uniform(0.2, 0.9)) * np.exp(-a / 0.25)
        j = n_(a)
        k[j:j + len(g)] += stereo(g, r.uniform(-0.9, 0.9))
    k = hoch(k, 900)
    f = 100 * (1 + 0.5 * np.exp(-t / 0.05))
    b = falte(saege(f) * 0.6 + puls(f * 3.02, breite=0.2) * 0.4, 2.8)
    tor = signal.lfilter([0.05], [1, -0.95], np.repeat((r.uniform(size=len(t) // 700 + 1) > 0.4).astype(float), 700)[:len(t)])
    b = stereo(band(b, 500, 7500, 1) * tor * np.exp(-t / 0.16))
    riss = svf(n, 12000 * np.exp(-t / 0.05) + 500, 0.8, 'tief') * np.exp(-t / 0.05)[:, None] * 2.2
    donner = tief(n, 340) * np.exp(-t / 0.22)[:, None] * 1.8
    return aus(kappe(riss * 0.8 + k * 1.1 + b * 0.42 + donner * 0.8, 1.0), 0.15)


def pfeil(s=0.28, f=(5200, 1900), pan=(0.8, -0.5), name='pf'):
    """Pfeilsirren: schmales Pfeifen mit fallender Tonhöhe und Flattern."""
    t = zeit(s)
    fr = kurve(s, (0, f[0]), (s, f[1]), exp=True) * (1 + 0.02 * np.sin(TAU * 70 * t))
    x = svf(rausch(s, name), fr, 14, 'band') * 3.4 + sinus(fr * 0.5) * 0.06 + svf(rausch(s, name + 'b'), fr * 1.8, 5, 'band') * 0.8
    h = np.sin(np.pi * np.clip(t / s, 0, 1) ** 0.6) ** 1.2 * (0.8 + 0.2 * np.sin(TAU * 46 * t))
    w = (np.interp(t, [0, s], pan) + 1) * np.pi / 4
    return np.stack([x * h * np.cos(w), x * h * np.sin(w)], 1) * 1.6


def stern(s=0.34, name='ws', f=3100):
    """Wurfstern: schwirrendes Metall mit Drehflattern."""
    t = zeit(s)
    d = 0.5 + 0.5 * np.sin(TAU * np.cumsum(kurve(s, (0, 44), (s, 26))) / SR)
    x = klinge(s, f, -0.12, name, 0.7, 0.12) * (0.25 + 0.75 * d)[:, None]
    z = svf(_st('z' + name, s), kurve(s, (0, 9000), (s, 2600), exp=True), 3, 'band') * (d ** 2 * np.exp(-t / 0.12))[:, None] * 1.6
    return aus(x + z, 0.05)


def feuer(s=0.8, name='fe'):
    """Lodern: tieffrequent flatterndes Rauschen, Knistern."""
    t = zeit(s)
    r = zufall('feuer' + name)
    fl = signal.sosfiltfilt(signal.butter(2, 18 / (SR / 2), output='sos'), r.standard_normal(len(t)))
    fl = np.clip(0.55 + 0.45 * fl / (np.std(fl) * 1.6), 0.05, 1.6)
    n = _st(name, s)
    x = svf(n, 420 + 2600 * fl * np.exp(-t / (s * 0.6)), 0.9, 'tief') * fl[:, None] * 1.8
    k = np.zeros((len(t), 2))
    for _ in range(int(38 * s)):
        i = r.integers(0, len(t) - 400)
        g = r.standard_normal(200) * np.exp(-np.arange(200) / 30) * r.uniform(0.2, 0.8)
        k[i:i + 200] += stereo(g, r.uniform(-0.8, 0.8))
    h = np.clip(t / 0.03, 0, 1) * np.exp(-t / (s * 0.55))
    return aus((x + hoch(k, 1500) * 0.5) * h[:, None], s * 0.3)


def grollen(s=1.0, f=(70, 380), name='gr', koerner=26, steine=True):
    """Beben und Stein-Grollen: tiefes Rauschen, das in Schüben reibt, plus Steinschläge."""
    t = zeit(s)
    r = zufall('grollen' + name)
    g = signal.sosfiltfilt(signal.butter(2, 9 / (SR / 2), output='sos'), r.standard_normal(len(t)))
    g = np.clip(0.85 + 0.38 * g / np.std(g), 0.15, 2.0)
    n = _st(name, s, -2)
    x = band(n, f[0], f[1]) * g[:, None] * 2.6 + band(n, 380, 1700) * (g ** 2)[:, None] * 0.8
    x = saettige(x, 2.0)
    sp = Spur(s)
    if steine:
        for _ in range(int(koerner * s)):
            a = r.uniform(0, max(0.01, s - 0.2))
            sp.setze(tonhoehe(lade('impact/impactMining_00%d' % r.integers(5)), r.uniform(-14, -2))[:n_(0.25)], a, r.uniform(0.08, 0.40), r.uniform(-0.9, 0.9))
    return aus(ein(x * 0.8 + sp.x, 0.004), s * 0.25)


def sog(s=1.16, name='so'):
    """Unterdruck des Schwarzen Lochs: kreisendes, enger werdendes Rauschen."""
    t = zeit(s)
    k = t / s
    n = _st(name, s)
    c = 2800 * (0.05 ** (k ** 1.3)) + 60
    x = svf(n, c, 5, 'band') * 1.4 + svf(n, c * 2.7, 8, 'band') * 0.8
    d = np.sin(TAU * np.cumsum(2.5 + 16 * k ** 2) / SR)
    return aus(ein(x * np.stack([1 + 0.8 * d, 1 - 0.8 * d], 1) * (0.25 + 0.75 * k)[:, None], 0.02), 0.012)


def muenze(f=4200, s=0.45, name='mu'):
    t = zeit(s)
    r = zufall('muenze' + name)
    x = sum(np.sin(TAU * f * v * (1 + r.uniform(-0.004, 0.004)) * t + r.uniform(0, 6)) * g * np.exp(-t / d) for v, g, d in ((1, 1, 0.11), (1.34, 0.8, 0.09), (1.92, 0.7, 0.07), (2.63, 0.5, 0.05), (3.3, 0.35, 0.03)) if f * v < 21000)
    return aus(ein(x / 2.6 + hoch(rausch(s, 'm' + name), 6000) * np.exp(-t / 0.002) * 0.5, 0.0004), 0.05)


def muenzregen(s=0.9, dichte=46, name='mr'):
    sp = Spur(s + 0.5)
    r = zufall('regen' + name)
    for i in range(int(dichte * s)):
        a = s * (r.uniform() ** 0.85)
        f = r.choice([2637, 3136, 3520, 3951, 4699, 5274, 6272]) * r.uniform(0.985, 1.015)
        sp.setze(muenze(f, r.uniform(0.15, 0.4), name + str(i)), a, r.uniform(0.10, 0.38), r.uniform(-0.95, 0.95))
    for i, a in enumerate((0.0, 0.16, 0.33, 0.52)):
        sp.setze(tonhoehe(lade('rpg/handle_coins' + ('_2' if i % 2 else '')), r.uniform(0, 5)), a, 0.42 * 0.9 ** i, (-0.5, 0.5, -0.2, 0.3)[i])
    return aus(sp.x, 0.3)


def platsch(s=0.8, name='pl', gross=1.0):
    """Schleim: dumpfer Aufprall, nasses Rauschen und blubbernde, steigende Blasen."""
    t = zeit(s)
    r = zufall('platsch' + name)
    b = saettige(sinus(48 + 190 * np.exp(-t / 0.03)) * np.exp(-t / 0.11) * 1.3, 2.0)
    n = svf(_st(name, s), 600 + 6500 * np.exp(-t / 0.045), 1.6, 'tief') * (np.exp(-t / 0.05) + 0.35 * np.exp(-t / 0.2))[:, None] * 1.9
    sp = Spur(s)
    for i in range(int(20 * gross)):
        a = r.exponential(0.14)
        l = r.uniform(0.025, 0.08)
        if a > s - l - 0.05:
            continue
        z = zeit(l)
        f = r.uniform(180, 900)
        sp.setze(np.sin(TAU * (f * z + f * r.uniform(4, 14) * z ** 2)) * np.sin(np.pi * z / l) ** 0.7, a, r.uniform(0.12, 0.42) * np.exp(-a / 0.3), r.uniform(-0.8, 0.8))
    return aus(kappe(stereo(b) * 0.6 + n * 0.8 + sp.x, 1.0), 0.2)


def puff(s=0.95, name='pu'):
    """Hexen-Puff: weiche Verpuffung mit Funkeln."""
    t = zeit(s)
    n = _st(name, s)
    x = svf(n, 300 + 5200 * np.exp(-t / 0.09), 0.8, 'tief') * (np.exp(-t / 0.10) + 0.3 * np.exp(-t / 0.35))[:, None] * 1.9
    b = sinus(60 + 150 * np.exp(-t / 0.035)) * np.exp(-t / 0.10) * 0.7
    sp = Spur(s)
    r = zufall('puff' + name)
    for i in range(16):
        a = 0.03 + i * 0.035 + r.uniform(0, 0.01)
        sp.setze(glocke_fm(r.choice([91, 94, 97, 98, 103, 106]), 0.35, 0.8, 0.08), a, 0.17 * np.exp(-a / 0.4), r.uniform(-0.9, 0.9))
    return aus(kappe(x * 0.8 + stereo(b) + sp.x, 1.0), 0.25)


def metallschlag(name='impact/impactMetal_heavy_000', ht=0, g2='impact/impactPlate_heavy_001', s=0.7):
    a = laenge(tonhoehe(lade(name), ht), s)
    b = laenge(tonhoehe(lade(g2), ht - 5), s)
    return aus(a * 0.8 + b * 0.6, 0.1)


def fleisch(i=0, ht=-3):
    """Kurzer, trockener Treffer (Knochen/Körper)."""
    a = laenge(tonhoehe(lade('impact/impactPunch_medium_00%d' % (i % 5)), ht), 0.3)
    b = laenge(tonhoehe(lade('impact/impactWood_medium_00%d' % ((i * 2) % 5)), ht + 2), 0.3)
    return kappe(saettige(a * 1.1 + b * 0.5, 1.8), 1.0)


def loeffel():
    """Der Löffel fällt: dünnes Metall, drei immer schnellere Hüpfer, trocken."""
    sp = Spur(0.5)
    r = zufall('loeffel')
    for i, (a, g, ht) in enumerate(((0.0, 1.0, 0), (0.135, 0.55, 0.6), (0.215, 0.34, -0.5), (0.262, 0.22, 0.8), (0.293, 0.14, 0.2), (0.315, 0.09, 0.5))):
        s = 0.17
        t = zeit(s)
        x = np.zeros(len(t))
        for v, d, w in ((1180, 0.050, 0.5), (2460, 0.060, 1.0), (3890, 0.045, 0.85), (5480, 0.032, 0.7), (7350, 0.022, 0.5), (9900, 0.014, 0.35)):
            x += np.sin(TAU * v * 2 ** (ht / 12) * (1 + r.uniform(-0.01, 0.01)) * t + r.uniform(0, 6)) * np.exp(-t / d) * w * r.uniform(0.7, 1.1)
        x += hoch(rausch(s, 'loe%d' % i), 4000) * np.exp(-t / 0.0016) * 1.8
        sp.setze(aus(ein(x / 3.4, 0.0003), 0.05), a, g, 0.12)
    k = laenge(tonhoehe(lade('impact/impactMetal_light_002'), 7), 0.2)
    sp.setze(aus(k, 0.05), 0.0, 0.22, 0.12)
    return sp.x


def serienzaehler(n=16, s=0.75):
    """Zähler der Arschtritt-Serie: schnell steigende, trockene Ticks."""
    sp = Spur(s + 0.2)
    for i in range(n):
        a = s * (i / n) ** 0.9
        f = 900 * 2 ** (i / 12 * 1.0)
        t = zeit(0.05)
        x = puls(f, 0.05, 0.3) * np.exp(-t / 0.012) * 0.6 + sinus(f * 2, 0.05) * np.exp(-t / 0.02) * 0.5
        sp.setze(aus(ein(x, 0.0005), 0.01), a, 0.35 + 0.4 * i / n, 0.4 * (-1) ** i)
    return sp.x


def bauen():
    ge, tr = Spur(), Spur()                                # ge = Geräusche, tr = trockene Pointen (ohne Hall)
    z = ge.setze
    # ---------- Intro ----------
    # rennende Horde in Zeitlupe: dumpfes Getrampel
    h = Spur(3.0)
    r = zufall('horde')
    for i in range(70):
        a = r.uniform(0, 2.75)
        h.setze(tief(tonhoehe(lade('impact/impactSoft_heavy_00%d' % r.integers(3)), r.uniform(-9, -3)), 900), a, r.uniform(0.10, 0.36), r.uniform(-0.95, 0.95))
    hx = h.x + laenge(grollen(2.9, (60, 260), 'horde', 4), 3.0) * 0.22
    z(hx * np.interp(zeit(3.0), [0, 0.4, 2.6, 2.95, 3.0], [0.4, 0.8, 1.2, 0.0, 0.0])[:, None], 0.0, 0.42)
    z(klinge(1.0, 1900, 0.0, 'held', 1.0, 0.34), 0.8, 0.42, -0.1)                       # „1 HELD.“: Schwert blinkt
    z(schwung(0.22, 0.2, (300, 2600, 500), 1.4, (-0.6, 0.6), 'sw08'), 0.8, 0.45, vor=0.22)
    for i, t in enumerate((1.6, 2.0, 2.4, 2.8)):
        z(schwung(0.10, 0.12, (900, 5200, 1500), 1.6, ((-0.8, 0.6), (0.8, -0.6))[i % 2], 'in%d' % i), t, 0.42, vor=0.10)
    z(pfeil(0.26, (6000, 2600), (-0.6, 0.6), 'lyra'), 1.6, 0.38)                        # Lyra
    z(laser(5200, 300, 0.22, 0.05, name='zap'), 2.0, 0.26, 0.2)                          # Zappo
    z(klinge(0.5, 3000, 0.10, 'kenji', 1.2, 0.14), 2.4, 0.42, -0.2)                      # Kenji
    z(metallschlag('impact/impactMetal_heavy_002', -7), 2.8, 0.80)                       # Grumbel
    # ---------- Drop 1 ----------
    z(schwung(0.14, 0.16, (400, 5200, 900), 1.4, (-0.9, 0.9), 'hieb1', 0.5), 3.2, 0.62, vor=0.14)
    z(klinge(0.7, 2100, 0.03, 'hieb', 1.2, 0.2), 3.2, 0.40, 0.25)
    z(laenge(lade('rpg/knife_slice'), 0.4), 3.2, 0.42, -0.2)
    for i in range(7):
        z(fleisch(i, -4 + i % 3), 3.225 + i * 0.047, 0.30 - 0.02 * i, R.uniform(-0.8, 0.8))
    z(schwung(0.12, 0.16, (600, 6000, 1200), 1.6, (0.9, -0.9), 'hieb2'), 3.6, 0.55, vor=0.12)
    z(klinge(0.6, 2600, -0.04, 'hieb2', 1.2, 0.17), 3.6, 0.38, -0.3)
    for i in range(5):
        z(fleisch(i + 2, -2), 3.62 + i * 0.05, 0.28, R.uniform(-0.8, 0.8))
    # Donnerhämmer: vier Umläufe, Metall auf 4,0
    z(metallschlag('impact/impactMetal_heavy_000', -5), 4.0, 0.62)
    z(explosion(0.6, 0.5, 0.7, 'ham'), 4.0, 0.34)
    for i in range(4):
        z(schwung(0.09, 0.09, (250, 1500, 300), 1.4, ((-1, 1), (1, -1))[i % 2], 'ha%d' % i, 0.8), 4.1 + i * 0.2, 0.62, vor=0.09)
        z(metallschlag('impact/impactMetal_medium_00%d' % (i % 4), -4, 'impact/impactPlate_medium_00%d' % (i % 3), 0.35), 4.2 + i * 0.2 if i < 3 else 4.7, 0.36, (-0.7, 0.7, -0.5, 0.5)[i])
    # Lanze
    z(schwung(0.10, 0.20, (700, 7500, 1800), 2.2, (0, 0), 'lanze', 0.3), 4.8, 0.62, vor=0.10)
    z(klinge(0.5, 2500, 0.22, 'lanze', 1.0, 0.13), 4.8, 0.34)
    for i in range(5):
        z(fleisch(i, -1), 4.83 + i * 0.055, 0.34, -0.6 + 0.3 * i)
    # Skelett auf die Kamera: Knochen, Vorbeiflug
    z(schwung(0.02, 0.36, (900, 3800, 260), 1.2, (0, 0), 'skel', 0.9), 5.2, 0.80, vor=0.02)
    z(fleisch(3, -6), 5.2, 0.55)
    for i in range(6):
        z(laenge(tonhoehe(lade('impact/impactWood_light_00%d' % (i % 5)), 3 + 2 * (i % 3)), 0.15), 5.22 + i * 0.045, 0.48, R.uniform(-0.8, 0.8))
    # Pfeilgewitter
    for i in range(22):
        a = 5.6 + (i / 22) ** 1.1 * 0.66
        pa = R.uniform(-0.9, 0.9)
        z(pfeil(R.uniform(0.16, 0.26), (R.uniform(4200, 7200), R.uniform(1500, 2600)), (pa, pa * 0.4), 'pg%d' % i), a, 0.24)
        z(laenge(tonhoehe(lade('impact/impactPlank_medium_00%d' % (i % 5)), R.uniform(-3, 4)), 0.14), a + 0.13, 0.22, pa)
    z(pfeil(0.24, (7000, 2200), (0.7, -0.4), 'pgA'), 5.6, 0.44)
    z(laenge(lade('impact/impactPlank_medium_000'), 0.25), 6.0, 0.50)
    z(explosion(0.5, 0.45, 0.8, 'pf6'), 6.0, 0.36)
    # Meteore (Anflug endet genau auf dem Einschlag)
    for t, g, nm in ((6.4, 0.72, 'm1'), (6.8, 0.66, 'm2')):
        z(schwung(0.26, 0.05, (3200, 700, 200), 1.6, ((-0.8, 0.0), (0.8, 0.0))[t > 6.5], 'an' + nm, 0.9), t, 0.34, vor=0.26)
        z(explosion(1.2, 1.0, 1.0, nm), t, g)
    z(explosion(0.7, 0.6, 0.8, 'm3', 80), 7.0, 0.26, 0.6)
    # Gewitter
    z(blitz(0.8, 'b1'), 7.2, 0.62)
    for i, a in enumerate((7.31, 7.40, 7.47)):
        z(blitz(0.25, 'k%d' % i), a, 0.24, (-0.7, 0.7, -0.3)[i])
    z(blitz(0.8, 'b2'), 7.6, 0.66)
    for i, a in enumerate((7.69, 7.77, 7.86)):
        z(blitz(0.25, 'n%d' % i), a, 0.24, (0.7, -0.7, 0.3)[i])
    # Drachenklinge: Feuer und Sprint
    z(klinge(0.7, 1800, 0.05, 'drache', 1.3, 0.2), 8.0, 0.44)
    z(feuer(0.85, 'dra'), 8.0, 0.55)
    z(schwung(0.12, 0.2, (350, 4200, 700), 1.3, (-1, 1), 'dra1', 0.7), 8.0, 0.55, vor=0.12)
    z(schwung(0.10, 0.2, (500, 6000, 900), 1.5, (1, -1), 'dra2', 0.5), 8.4, 0.58, vor=0.10)
    z(klinge(0.5, 2700, 0.05, 'drache2', 1.2, 0.15), 8.4, 0.40)
    for i in range(5):
        z(fleisch(i, 1), 8.44 + i * 0.05, 0.26, -0.8 + 0.4 * i)
    # Wurfsterne
    for i in range(8):
        z(stern(0.34, 'ws%d' % i, 2700 + 260 * i), 8.8 + i * 0.05, 0.62 if i == 0 else 0.42, (-0.9, 0.9, -0.6, 0.6, -0.3, 0.3, -1, 1)[i])
    # Kettensichel
    for i in range(6):
        z(schwung(0.05, 0.05, (700, 3000, 900), 2.0, ((-1, 1), (1, -1))[i % 2], 'ks%d' % i, 0.4), 9.2 + i * 0.066, 0.60, vor=0.05 if i else 0.0)
    ke = Spur(0.45)
    for i in range(13):
        ke.setze(laenge(tonhoehe(lade('impact/impactMetal_light_00%d' % (i % 4)), R.uniform(4, 10)), 0.12), i * 0.03, R.uniform(0.2, 0.45), np.sin(i * 1.1))
    z(ke.x, 9.2, 0.66)
    z(klinge(0.4, 2300, 0.0, 'kett', 1.2, 0.1), 9.2, 0.40)
    # Fässer
    z(explosion(1.3, 1.1, 0.9, 'f1', 58), 9.6, 0.76)
    z(laenge(lade('impact/impactWood_heavy_000'), 0.3), 9.6, 0.45)
    z(explosion(0.6, 0.5, 1.0, 'f2', 75), 9.83, 0.36, -0.6)
    z(explosion(1.2, 1.0, 1.0, 'f3', 62), 10.0, 0.72)
    z(explosion(0.6, 0.5, 1.0, 'f4', 80), 10.22, 0.34, 0.6)
    # Erdbeben
    z(grollen(0.95, (55, 320), 'eb', 34), 10.4, 0.68)
    z(metallschlag('impact/impactMining_000', -10, 'impact/impactMining_003', 0.5), 10.4, 0.60)
    z(metallschlag('impact/impactMining_002', -12, 'impact/impactMining_004', 0.5), 10.8, 0.62)
    z(explosion(0.6, 0.6, 0.5, 'spalt', 50), 10.8, 0.42)
    # Schwarzes Loch
    z(sog(1.15), 11.2, 0.62)
    z(explosion(0.5, 0.6, 0.4, 'sl', 45), 11.2, 0.55)
    z(explosion(2.0, 1.8, 1.2, 'weiss', 50), 12.4, 0.90)
    # ---------- Pause ----------
    z(laenge(lade('impact/impactSoft_medium_001'), 0.2), 12.8, 0.35)
    for i in range(8):                                      # huschende Trippelschritte, klimpernder Sack
        a = 12.8 + i * 0.2
        z(laenge(tonhoehe(lade('impact/impactSoft_medium_00%d' % (i % 5)), 5 + (i % 2) * 3), 0.1), a, 0.20, -0.6 + i * 0.17)
        z(laenge(tonhoehe(lade('rpg/handle_coins_2'), 3 + i % 3), 0.16), a + 0.1, 0.14, -0.6 + i * 0.17)
    z(schwung(0.02, 0.2, (1200, 3200, 5200), 1.8, (-0.2, 0.7), 'hops', 0.1), 13.6, 0.28, vor=0.02)
    z(muenze(5274, 0.4, 'hops'), 13.6, 0.24, 0.2)
    z(kappe(fleisch(1, 2) * 1.2, 1.0), 14.4, 0.62)                                       # Erwischt!
    z(explosion(0.5, 0.4, 1.0, 'erw', 90), 14.4, 0.30)
    z(muenzregen(0.95), 14.4, 0.62)
    # Karte
    z(laenge(lade('rpg/book_flip_2'), 0.35), 15.17, 0.45)
    z(klinge(0.7, 3300, 0.12, 'karte', 0.5, 0.3), 15.2, 0.24)
    for i in range(12):
        z(glocke_fm(note('D6') + (0, 4, 7, 10, 12, 16, 19, 22, 24, 28, 31, 34)[i], 0.5, 0.7, 0.13), 15.2 + i * 0.026, 0.20, -0.8 + 1.6 * i / 11)
    # 15,6 „0 GNADE.“: ein trockener, tiefer Schlag
    t = zeit(0.30)
    d = saettige(sinus(46 + 170 * np.exp(-t / 0.022) + 900 * np.exp(-t / 0.003)) * np.exp(-t / 0.065) * 1.3, 2.4, 0.06)
    d += band(rausch(0.30, 'gnade'), 180, 1500) * np.exp(-t / 0.020) * 1.5 + hoch(rausch(0.30, 'gnade2'), 2500) * np.exp(-t / 0.003) * 0.6
    tr.setze(aus(kappe(d, 1.0), 0.16), 15.6, 0.95)
    tr.setze(aus(laenge(tonhoehe(lade('impact/impactPlate_heavy_002'), -9), 0.25), 0.18), 15.6, 0.32)
    # ---------- Drop 2 ----------
    z(schwung(0.02, 0.34, (5200, 3000, 260), 1.6, (0, 0), 'schlf', 0.8), 16.0, 0.50, vor=0.02)     # Schleimkönig fällt
    z(platsch(0.9, 'koenig', 1.4), 16.4, 0.90)
    z(explosion(0.7, 0.7, 0.4, 'schl', 48), 16.4, 0.40)
    z(platsch(0.4, 'nach', 0.8), 16.72, 0.36, 0.5)
    z(grollen(0.80, (60, 420), 'golem', 40), 17.2, 0.95)                                  # Golem bricht aus dem Boden
    z(metallschlag('impact/impactMining_001', -9, 'impact/impactMining_004', 0.5), 17.2, 0.60)
    z(metallschlag('impact/impactMining_003', -13, 'impact/impactMetal_heavy_001', 0.7), 18.0, 0.62)
    z(explosion(0.8, 0.9, 0.5, 'gol', 45), 18.0, 0.55)
    z(puff(0.95, 'hexe'), 18.4, 0.80)
    z(schwung(0.14, 0.2, (400, 2600, 900), 1.3, (0.8, -0.8), 'hexsw'), 18.4, 0.40, vor=0.14)
    # Arschtritt-Serie: Tritte im Takt, Zähler
    for i, a in enumerate((19.2, 19.4, 19.6, 19.8, 20.0, 20.2, 20.4, 20.6)):
        z(fleisch(i, -2 + i % 3), a, 1.15 if a in (19.2, 20.0) else 0.85, (-0.4, 0.4)[i % 2])
        z(schwung(0.06, 0.07, (700, 3600, 900), 1.6, ((-0.8, 0.6), (0.8, -0.6))[i % 2], 'tr%d' % i), a, 0.42, vor=0.06)
    z(serienzaehler(18, 0.74), 19.2, 0.26)
    z(serienzaehler(18, 0.74), 20.0, 0.30)
    z(muenze(3136, 0.5, 'k1'), 20.0, 0.24, 0.3)
    # Stakkato: acht verschiedene Schläge
    ak = [explosion(0.4, 0.5, 1.1, 'st0', 70), klinge(0.35, 2400, 0.1, 'st1', 1.4, 0.1) + laenge(fleisch(2, -3), 0.35)[:, None] * 0.6, blitz(0.32, 'st2'), explosion(0.4, 0.5, 0.9, 'st3', 80),
          laenge(metallschlag('impact/impactMetal_heavy_001', -4), 0.35), explosion(0.4, 0.55, 1.2, 'st5', 66), blitz(0.32, 'st6'), explosion(0.45, 0.6, 1.2, 'st7', 60)]
    for i, x in enumerate(ak):
        z(aus(stereo(x), 0.06), 20.8 + 0.2 * i, (0.62, 0.62, 0.62, 0.62, 1.3, 0.62, 0.62, 0.62)[i], (-0.3, 0.3)[i % 2])
        z(schwung(0.05, 0.05, (1200, 6500, 2400), 1.6, ((-0.9, 0.9), (0.9, -0.9))[i % 2], 'stk%d' % i, 0.2), 20.8 + 0.2 * i, 0.34, vor=0.05)
    # Endboss
    z(schwung(0.02, 0.5, (6500, 2600, 240), 1.8, (0, 0), 'endf', 0.8), 22.4, 1.0, vor=0.02)
    z(sturz(0.70), 22.41, 0.42)
    z(explosion(2.2, 2.0, 0.8, 'end', 42), 23.2, 0.95)
    z(metallschlag('impact/impactMetal_heavy_000', -12, 'impact/impactPlate_heavy_004', 1.0), 23.2, 0.55)
    z(grollen(0.85, (50, 360), 'endg', 40), 23.22, 0.50)
    z(fleisch(0, -12), 23.6, 0.60)                                                        # Stampfer
    z(explosion(0.7, 0.8, 0.3, 'stampf', 40), 23.6, 0.45)
    # Zeitlupe
    z(schwung(0.02, 1.0, (1800, 700, 120), 1.4, (-0.6, 0.6), 'zl', 0.9), 24.0, 0.42, vor=0.02)
    # ---------- Logo ----------
    z(metallschlag('impact/impactMetal_heavy_001', -7, 'impact/impactPlate_heavy_000', 0.8), 25.6, 0.50)
    z(explosion(0.7, 0.7, 1.0, 'arsch', 52), 25.6, 0.55)
    z(metallschlag('impact/impactMetal_heavy_002', -9, 'impact/impactPlate_heavy_003', 1.0), 26.0, 0.58)
    z(explosion(1.9, 1.7, 1.1, 'hero', 47), 26.0, 0.78)
    z(klinge(1.6, 1650, 0.0, 'logo', 0.8, 0.5), 26.0, 0.24)
    # ---------- Ankündigung ----------
    an = Spur()
    # Glut und rieselnde Asche
    s = 1.9
    t = zeit(s)
    r = zufall('glut')
    gl = np.zeros((len(t), 2))
    for _ in range(44):
        i = r.integers(0, len(t) - 500)
        an_ = r.standard_normal(260) * np.exp(-np.arange(260) / r.uniform(12, 50)) * r.uniform(0.1, 0.7)
        gl[i:i + 260] += stereo(an_, r.uniform(-0.7, 0.7))
    asche = hoch(_st('asche', s), 5200) * (0.25 + 0.2 * np.sin(TAU * 0.9 * t))[:, None]
    an.setze((hoch(gl, 1800) * 0.7 + asche * 0.18) * np.interp(t, [0, 0.1, 1.5, s], [0, 1, 0.8, 0])[:, None], 28.8, 0.10)
    # Scheine flattern, Zwei-Euro-Münze dreht sich und fällt
    an.setze(laenge(lade('rpg/book_flip_3'), 0.3), 31.35, 0.13, -0.4)
    an.setze(laenge(lade('rpg/book_flip_2'), 0.3), 31.62, 0.11, 0.4)
    k = Spur(0.9)
    for i, (a, g) in enumerate(((0, 1), (0.17, 0.6), (0.29, 0.42), (0.37, 0.30), (0.42, 0.22), (0.455, 0.16), (0.48, 0.12))):
        k.setze(muenze(2900 * (1 + 0.01 * i), 0.4, 'zwei%d' % i), a, g, 0.25)
    an.setze(k.x, 31.95, 0.15)
    # Löffel dreht sich im Licht
    an.setze(klinge(1.5, 2050, 0.0, 'loeffel', 0.25, 0.55), 32.55, 0.085)
    s = 1.3
    t = zeit(s)
    an.setze(stereo(sinus(np.full(len(t), 3130.0)) * (0.5 + 0.5 * np.sin(TAU * 2.4 * t)) ** 3 * np.sin(np.pi * t / s)), 32.75, 0.018, 0.3)
    # Lichteinbruch: Funkeln der goldenen Besen
    for i in range(18):
        an.setze(glocke_fm(note('G6') + (0, 4, 7, 12, 16, 19)[i % 6], 0.6, 0.6, 0.16), 37.12 + i * 0.05, 0.055 * np.exp(-i / 14), 0.9 * (-1) ** i)
    an.setze(schwung(0.02, 0.6, (900, 6500, 2200), 1.2, (0, 0), 'licht', 0.6), 37.1, 0.28, vor=0.0)
    tr.setze(loeffel(), 41.5, 0.26)
    x = weite(ge.x, 1.1, 180)
    x = hall(x, raum('kammer2', 0.8, hoehe=0.6, vorlauf=0.008, unten=250), 0.13)
    y = hall(an.x, raum('dom', 4.6, hoehe=0.35, vorlauf=0.045, unten=170), 0.55)
    merke('geraeusche_nass', x)
    merke('geraeusche_ank', y)
    merke('geraeusche_trocken', tr.x)


if __name__ == '__main__':
    bauen()
