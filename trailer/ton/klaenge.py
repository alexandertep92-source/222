"""Arschhero-Trailer – alle Klangfarben (Trommeln, Bässe, Flächen, Effektklänge der Musik).

Jede Funktion liefert einen fertigen, einzelnen Klang (mono oder stereo, Spitze ungefähr 1).
Grundton der Musik ist G: 49 Hz (G1) trägt den Tiefbass.
"""
import numba as nb

from werkzeug import *

G1 = float(midi(31))


# ------------------------------------------------------------------ Trommeln
def bassdrum(f=G1, tau=0.10, s=0.55, klick=1.0, drive=2.2):
    """Halbtempo-Bassdrum: Klick, Knall in den Mitten, langer runder Bauch."""
    t = zeit(s)
    fr = f * (1 + 2.8 * np.exp(-t / 0.021)) + 1700 * np.exp(-t / 0.0030)
    k = sinus(fr) * np.where(t < 0.045, 1, np.exp(-(t - 0.045) / tau))
    k = saettige(k * 1.3, drive, 0.06)
    m = band(falte(sinus(fr * 1.0) * np.exp(-t / 0.055), 2.6), 190, 2400, 1) * np.exp(-t / 0.06)
    c = (hoch(rausch(s, 'bdklick'), 2600) * 1.7 + band(rausch(s, 'bdklick2'), 900, 2600) * 1.2) * np.exp(-t / 0.0042)
    x = k * 0.95 + m * 0.42 + c * 0.42 * klick
    return aus(kappe(x * 1.12, 1.0, 0.3), 0.06)


def hartbumm(f=G1, s=0.4, ende=0.37, tok=1.0):
    """Verzerrte Hardstyle-Bassdrum: harter Anschlag, singender Schwanz auf dem Grundton des Akkords."""
    t = zeit(s)
    fr = f * (1 + 0.05 * np.exp(-t / 0.12)) + 170 * np.exp(-t / 0.030) + 2600 * np.exp(-t / 0.0026)
    x = sinus(fr)
    y = saettige(x * 1.1, 5.5, 0.10)
    y = glocke(glocke(y, 1250, 7, 0.8), 260, -4, 1.0)
    y = saettige(y * 0.75, 3.2, -0.07)
    y = glocke(y, 3400, -5, 1.0)
    y = svf(y, kurve(s, (0, 12000), (0.03, 7500), (0.09, 4200), (0.2, 2500), (s, 1500), exp=True), 0.75)
    unten = tief(saettige(x, 1.4), 105, 4)
    y = hoch(y, 105, 2) * 0.95 + unten * 0.85
    c = hoch(rausch(s, 'hbk'), 3000) * np.exp(-t / 0.0036) * 0.55 * tok
    h = np.interp(t, [0, 0.085, 0.125, 0.17, ende - 0.05, ende, s], [1, 0.98, 0.72, 0.86, 0.66, 0.0, 0.0])
    return aus(kappe((y * h + c) * 1.12, 1.0, 0.3), 0.004)


def snare(f=196.0, s=0.75, raum_=0.55, hell=1.0):
    """Fette Snare: zwei Fellmoden, Rauschteppich, Klatscher, Anschlag, abgeschnittener Hall."""
    t = zeit(s)
    a = sinus(f * (1 + 1.1 * np.exp(-t / 0.011))) * np.exp(-t / 0.085)
    b = sinus(f * 1.59 * (1 + 0.5 * np.exp(-t / 0.008)), ph=0.2) * np.exp(-t / 0.045)
    r = rausch(s, 'sn1')
    n1 = hoch(r, 1100) * (0.75 * np.exp(-t / 0.045) + 0.30 * np.exp(-t / 0.15))
    n1 = glocke(glocke(n1, 2300, 4, 1.0), 5200, 3 * hell, 0.8)
    kl = np.zeros(len(t))
    for d, g in ((0, 0.8), (0.0095, 0.7), (0.019, 0.8), (0.029, 1.0)):
        i = n_(d)
        kl[i:] += g * np.exp(-t[:len(t) - i] / (0.007 if d < 0.029 else 0.06))
    kl = band(rausch(s, 'sn2'), 850, 4200) * kl
    c = hoch(rausch(s, 'sn3'), 3500) * np.exp(-t / 0.0016) * 1.6
    x = saettige(a * 0.95 + b * 0.38, 1.8) * 0.62 + n1 * 2.5 + kl * 1.35 + c * 0.8
    x = kappe(x * 1.05, 1.0, 0.35)
    ir = raum('snare', 0.85, hoehe=0.7, tiefe=0.6, vorlauf=0.004, dichte=0.006, hell=10500, unten=260)
    w = hall(x, ir, 1.0, 0.0)
    w = w * np.interp(t, [0, 0.02, 0.27, 0.42, s], [0.4, 1, 0.75, 0.0, 0.0])[:, None]
    return stereo(x) * 0.88 + w * raum_ * 0.62


def klatscher(s=0.35, hell=1.0, name='kl'):
    t = zeit(s)
    out = []
    for c in range(2):
        h = np.zeros(len(t))
        for d, g in ((0, 0.6), (0.010, 0.7), (0.0205, 0.8), (0.0315, 1.0)):
            i = n_(d * (1 + 0.06 * c))
            h[i:] += g * np.exp(-t[:len(t) - i] / (0.006 if d < 0.03 else 0.075))
        out.append(band(rausch(s, name + str(c)), 950, 7800, 1) * h)
    x = np.stack(out, 1)
    x = glocke(x, 1500, 4, 1.2) * 1.6
    return kappe(x, 1.0, 0.4)


def hihat(offen=False, s=None, name='hh'):
    """Becken aus sechs verstimmten Rechtecken und Rauschen."""
    s = s or (0.32 if offen else 0.085)
    t = zeit(s)
    m = sum(puls(f * 1.62, s, 0.5, ph=i * 0.17) for i, f in enumerate((205.3, 304.4, 369.6, 522.7, 540.0, 800.0))) / 6
    out = []
    for c in range(2):
        r = rausch(s, name + str(c)) * 1.1
        x = hoch(m * 0.8 + r, 7200, 3)
        out.append(x)
    x = np.stack(out, 1) * (np.exp(-t / (0.11 if offen else 0.018)) * (1 - 0.0 * t))[:, None]
    return aus(x, 0.01) * 1.6


def tom(f=98.0, s=0.45, name='tom'):
    t = zeit(s)
    x = sinus(f * (1 + 0.9 * np.exp(-t / 0.03))) * np.exp(-t / 0.13)
    n = band(rausch(s, name), 300, 3800) * np.exp(-t / 0.018) * 1.3
    return kappe(saettige(x * 1.1, 1.9) + n * 0.6, 1.0)


def becken(s=2.2, tau=0.75, name='cr', hell=1.0):
    """Crash-Becken: dichtes, unharmonisches Teiltongemisch mit Rauschen, stereo."""
    t = zeit(s)
    r = zufall('becken' + name)
    out = np.zeros((len(t), 2))
    f = np.exp(r.uniform(np.log(420), np.log(9500), 70))
    for i, q in enumerate(f):
        a = r.uniform(0.3, 1) * (q / 3000) ** 0.15
        w = sinus(q, s, ph=r.uniform()) * np.exp(-t / (tau * (3200 / (q + 1500)) ** 0.5 * r.uniform(0.6, 1.2))) * a
        p = r.uniform(-0.9, 0.9)
        out += np.stack([w * (1 - p) / 2, w * (1 + p) / 2], 1)
    out /= 7.0
    n = np.stack([rausch(s, name + 'L'), rausch(s, name + 'R')], 1)
    h = 0.75 * np.exp(-t / (tau * 0.55)) + 0.5 * np.exp(-t / 0.035)
    n = hoch(n, 2600, 2) * h[:, None]
    n = svf(n, kurve(s, (0, 17000), (0.4, 12500), (s, 5500), exp=True), 0.7)
    x = hoch(out * 0.55 + n * 1.15 * hell, 380, 2)
    return aus(x, 0.3) * 1.1


# ------------------------------------------------------------------ Bässe
def wobbel(s, rate, form='sinus', phase=0.0, scharf=1.0):
    """Verlauf 0…1. rate: Zahl oder Feld (Hz)."""
    r = np.full(n_(s), float(rate)) if np.isscalar(rate) else np.asarray(rate, float)
    p = np.cumsum(r) / SR + phase
    if form == 'sinus':
        y = 0.5 - 0.5 * np.cos(TAU * p)
    elif form == 'saege':                                # springt auf, fällt zu
        y = 1 - (p % 1.0)
        y = np.minimum(y, (p % 1.0) * 30 + 0.02)
    else:
        y = ((p % 1.0) < 0.5).astype(float)
        y = signal.lfilter([0.012], [1, -0.988], y)
    return np.clip(y, 0, 1) ** scharf


def unterbass(f, s, a=0.004, r=0.03, drive=1.35):
    """Reiner Tiefbass (mono) mit leichter Sättigung."""
    f = np.full(n_(s), float(f)) if np.isscalar(f) else f
    x = saettige(sinus(f) * 0.95, drive, 0.05)
    x = tief(x, 210, 2)
    return aus(ein(x, a), r)


def knurr(f, s, weg, w=None, fm=0.45, index=(0.6, 5.5), verh=1.0, drive=3.0, oeffnung=(170, 5200), q=1.8, rau=0.25, name='k', breit=0.55, schub=1.0, falter=0.0):
    """Knurrender Bass mit wandernden Vokalen: Sägezahn + FM → Filter (w) → Formanten → Verzerrung → Dreiband-Druck.
    f: Tonhöhe (Zahl oder Feld), weg: Vokalweg [(t, 'a'), …], w: Öffnung 0…1."""
    n = n_(s)
    f = np.full(n, float(f)) if np.isscalar(f) else laenge_feld(f, n)
    w = np.full(n, 0.7) if w is None else laenge_feld(w, n)
    kan = []
    t = np.arange(n) / SR
    for c, (ve, ph) in enumerate(((1.0, 0.0), (1.0045, 0.31), (0.9957, 0.62))):
        fr = f * ve
        p = np.cumsum(fr) / SR + ph
        ix = index[0] + (index[1] - index[0]) * w
        mod = np.sin(TAU * p * verh * 2) * ix + 0.4 * np.sin(TAU * p * verh * 3) * ix * w
        c_fm = np.sin(TAU * p * 2 + mod)                                  # Träger eine Oktave höher: hörbar am Handy
        src = (0.62 * saege(fr, ph=ph) + 0.38 * puls(fr * 2, breite=0.36, ph=ph)) * (1 - fm) + c_fm * fm * 0.9
        src = src + rausch(s, name + str(c))[:n] * rau * 0.22 * (0.4 + w)
        x = saettige(src * 1.25, 2.2, 0.05)
        cut = oeffnung[0] * (oeffnung[1] / oeffnung[0]) ** w
        x = svf(x, cut, q, 'tief') * 0.55 + svf(x, cut * 1.0, 0.8, 'tief') * 0.6
        x = formant(x, weg, trocken=0.22, schub=schub * (1 + 0.03 * (c - 1)))
        x = x / (np.sqrt((x ** 2).mean()) + 1e-9) * 0.42
        x = saettige(x, drive, 0.08)
        zisch = hoch(falte(x * 0.85, 2.4), 1500, 2)                       # scharfe Obertöne, bewegt mit der Öffnung
        x = x + zisch * (0.25 + 0.75 * w) * 0.85
        if falter:
            x = x * (1 - falter) + falte(x * 0.8, 1.7) * falter
        kan.append(x)
    m = kan[0]
    se = hoch((kan[1] - kan[2]) * 0.5, 420, 2)
    y = np.stack([m + se * breit, m - se * breit], 1)
    y = hoch(y, 85, 2)
    y = druck(y, 0.72, 190, 2600, ziel=(-17, -14, -19))
    y = tief(regal_hoch(y, 1800, 4.5), 13000, 1)
    y = aus(ein(y, 0.0025), min(0.02, s * 0.2))
    return y / (np.sqrt((y ** 2).mean()) + 1e-9) * 0.30


def metallbass(f, s, name='mb'):
    """Metallischer FM-Schlagbass (Ritter): unharmonische Teiltöne, die schnell verklingen."""
    n = n_(s)
    t = np.arange(n) / SR
    out = []
    for c, ve in enumerate((0.9965, 1.0035)):
        p = np.cumsum(np.full(n, f * ve)) / SR
        ix = 7.5 * np.exp(-t / 0.075) + 1.6
        m = np.sin(TAU * p * 3.52) * ix * 0.7 + np.sin(TAU * p * 5.41 + c) * ix * 0.35
        x = np.sin(TAU * p * 2 + m) * 0.7 + saege(f * ve, s, ph=c * 0.3) * 0.45
        x = saettige(x, 3.4, 0.06)
        ring = sum(np.sin(TAU * f * v * ve * t + v) * np.exp(-t / d) * g for v, d, g in ((11.3, 0.16, 0.30), (17.9, 0.12, 0.24), (27.7, 0.08, 0.16), (41.1, 0.05, 0.10)))
        out.append(x * np.exp(-t / (s * 0.9)) + ring * 0.8)
    y = hoch(np.stack(out, 1), 90, 2)
    y = druck(y, 0.55, 190, 2600, ziel=(-17, -15, -18))
    y = aus(ein(weite(y, 1.0, 350), 0.001), min(0.03, s * 0.3))
    return y / (np.sqrt((y ** 2).mean()) + 1e-9) * 0.30


def laser(f1=2600, f2=70, s=0.30, tau=0.055, drive=2.6, q=3.0, name='la'):
    """Laser-Schuss: fallender Sägezahn/Puls mit mitlaufendem Resonanzfilter."""
    t = zeit(s)
    f = f2 + (f1 - f2) * np.exp(-t / tau)
    out = []
    for ve in (0.993, 1.007):
        x = 0.6 * saege(f * ve) + 0.5 * puls(f * ve * 0.5, breite=0.3)
        x = svf(x, np.clip(f * 3.2, 200, 16000), q, 'tief') * 0.6
        out.append(saettige(x, drive))
    y = np.stack(out, 1) * np.exp(-t / (s * 0.45))[:, None]
    return aus(y, 0.02)


def braam(f=G1, s=1.7, weg=None, hell=6500, biege_=0.0, drive=3.2, name='br', an=0.012, halt=0.35):
    """Kino-„Braam“: geschichtete Sägezähne vom Tiefbass bis zur Quinte, Blech-Flattern, Vokalbewegung."""
    n = n_(s)
    t = np.arange(n) / SR
    r = zufall('braam' + name)
    fall = 2 ** (-(biege_ / 12) * np.clip((t - s * 0.4) / (s * 0.6), 0, 1) ** 1.5)
    ein_ = 2 ** (-0.6 / 12 * np.exp(-t / 0.03))
    L = np.zeros((n, 2))
    for ht, g in ((0, 1.0), (12, 1.0), (12.04, 0.7), (19, 0.55), (24, 0.62), (31, 0.26), (36, 0.18)):
        for k in range(3):
            ve = 2 ** (r.uniform(-9, 9) / 1200)
            fr = f * 2 ** (ht / 12) * ve * fall * ein_
            x = saege(fr, ph=r.uniform()) * g
            p = 0.0 if ht < 12 else r.uniform(-0.85, 0.85)
            L += stereo(x, p)
    L /= 5.2
    flatter = 1 + 0.22 * np.sin(TAU * np.cumsum(27 + 4 * np.exp(-t / 0.2)) / SR) * np.exp(-t / (s * 0.7))
    L = L * flatter[:, None]
    c = hell * (0.10 + 0.90 * (1 - np.exp(-t / 0.022)) * np.exp(-t / (s * 0.42)))
    L = saettige(L * 1.2, 2.0, 0.06)
    L = svf(L, np.maximum(c, 160), 0.9, 'tief')
    if weg:
        L = np.stack([formant(L[:, 0].copy(), weg, 0.55, 0.98), formant(L[:, 1].copy(), weg, 0.55, 1.02)], 1)
    L = L / (np.abs(L).max() + 1e-9)
    L = saettige(L * 0.95, drive, 0.05)
    h = np.where(t < halt * s, 1.0, np.exp(-(t - halt * s) / (s * 0.22)))
    L = L * h[:, None]
    L = weite(L, 1.15, 180)
    y = aus(ein(hoch(L, 32, 2), an), s * 0.15)
    return norm(y, 0.95)


# ------------------------------------------------------------------ Flächen und Melodien
_LAGE = np.array([-1.0, -0.62, -0.24, 0.0, 0.21, 0.59, 0.97])


def supersaege(noten, s, verst=16.0, a=0.003, d=0.4, su=0.8, r=0.09, breite=0.9, f1=9000, f0=2500, ftau=0.25, gleit=None, name='ss', stimmen=7, q=0.7):
    """Supersägen-Akkord. noten: MIDI-Zahlen (oder (MIDI, Pegel)); gleit = (von MIDI-Versatz, Sekunden)."""
    n = n_(s) + n_(r)
    t = np.arange(n) / SR
    rng = zufall('ss' + name + str(noten))
    L = np.zeros((n, 2))
    for q_ in noten:
        m, g = q_ if isinstance(q_, tuple) else (q_, 1.0)
        f = float(midi(m))
        x = np.zeros((n, 2))
        for k in range(stimmen):
            v = _LAGE[k * 6 // max(1, stimmen - 1)] if stimmen > 1 else 0.0
            fr = np.full(n, f * 2 ** (v * verst / 1200))
            if gleit:
                fr *= 2 ** (gleit[0] / 12 * np.exp(-t / (gleit[1] / 3)))
            w = saege(fr, ph=rng.uniform())
            pan = breite * (1 if k % 2 else -1) * abs(v) ** 0.5 if v else 0.0
            x += stereo(w, pan) * (1.0 if v == 0 else 0.72)
        L += hoch(x, f * 0.85, 2) * g
    L *= 0.36 / np.sqrt(len(noten) * stimmen / 7)
    c = f0 + (f1 - f0) * np.exp(-t / ftau)
    L = svf(L, c, q)
    h = adsr(s, a, d, su, r)
    L = L * laenge_feld(h, n)[:, None]
    return L


def leitstimme(noten, schlag, name='lead', oktave=0, verst=11, gleit=0.045, hell=7500, an=0.004, luft=0.94, drive=1.8, vib=0.0, stimmen=7, rect=0.35):
    """Einstimmige Melodie mit Gleiten zwischen den Tönen. noten = [(Beginn in Schlägen, Dauer, MIDI)]."""
    s = (max(b + d for b, d, *_ in noten)) * schlag + 0.12
    n = n_(s)
    f = np.zeros(n)
    h = np.zeros(n)
    noten = sorted(noten)
    vor = None
    for b, d, m, *_ in noten:
        i, e = n_(b * schlag), n_((b + d) * schlag)
        zi = float(midi(m + 12 * oktave))
        k = np.arange(n - i) / SR
        f[i:] = zi * ((vor / zi) ** np.exp(-k / (gleit / 3)) if vor else 1.0)
        vor = zi
        l = e - i
        g = adsr(d * schlag * luft, an, 0.25, 0.82, 0.03)
        g = g[:n - i]
        h[i:i + len(g)] = np.maximum(h[i:i + len(g)] * np.linspace(1, 0, len(g)) ** 8, g)
    f[f == 0] = float(midi(noten[0][2] + 12 * oktave))
    t = np.arange(n) / SR
    if vib:
        f = f * 2 ** (vib / 12 * np.sin(TAU * 5.6 * t) * np.clip(np.sin(np.pi * np.clip(h, 0, 1)), 0, 1))
    r = zufall(name)
    L = np.zeros((n, 2))
    for k in range(stimmen):
        v = _LAGE[k * 6 // max(1, stimmen - 1)] if stimmen > 1 else 0.0
        L += stereo(saege(f * 2 ** (v * verst / 1200), ph=r.uniform()), (0.85 if k % 2 else -0.85) * abs(v) ** 0.6 if v else 0) * (1 if v == 0 else 0.7)
    L *= 0.30
    if rect:
        L += stereo(puls(f, breite=0.5, ph=0.1)) * rect * 0.55
    L = svf(L, np.minimum(hell * (0.35 + 0.65 * h), 17000), 0.75)
    L = L * h[:, None]
    L = saettige(L * 0.9, drive)
    return hoch(L, 170, 2)


@nb.njit(cache=True, fastmath=True)
def _saite(an, verz, daempf, rueck, n):
    y = np.zeros(n)
    k = int(verz)
    u = verz - k
    lp = 0.0
    for i in range(n):
        v = an[i] if i < len(an) else 0.0
        if i > k + 1:
            z = y[i - k] * (1 - u) + y[i - k - 1] * u
            lp = lp * daempf + z * (1 - daempf)
            v += lp * rueck
        y[i] = v
    return y


def saite(f, s=0.6, hell=0.25, ton=0.6, name='sa'):
    """Gezupfte Saite (Karplus-Strong). hell klein = brillant; ton = Ausklang in Sekunden."""
    v = SR / f - hell / (1 - hell)
    r = zufall(name + str(round(f)))
    an = r.standard_normal(int(v) + 1)
    an = signal.lfilter([1, -0.85], [1], an)
    rueck = 10 ** (-3 / (f * ton * 1.7))
    return norm(aus(_saite(an, v, hell, rueck, n_(s)), 0.03))


def zupfer(m, s=0.28, hell=1.0, name='zu', tau=0.10):
    """Heller Synthesizer-Zupfer: Sägen mit schnell schließendem Filter, dazu eine echte Saite."""
    f = float(midi(m))
    t = zeit(s)
    r = zufall(name + str(m))
    L = np.zeros((len(t), 2))
    for v, p in ((-7, -0.7), (0, 0.0), (7, 0.7)):
        L += stereo(saege(f * 2 ** (v / 1200), s, ph=r.uniform()), p) * 0.33
    c = f * 1.5 + 9000 * hell * np.exp(-t / 0.035)
    L = svf(L, c, 1.3) * np.exp(-t / tau)[:, None]
    L += stereo(saite(f, s, 0.18, 0.35, name), r.uniform(-0.5, 0.5)) * 0.45 * np.exp(-t / (tau * 1.4))[:, None]
    return aus(ein(hoch(L, 180), 0.0008), 0.02)


def glocke_fm(m, s=1.2, hell=1.0, tau=0.35):
    """Glöckchen/Münzglanz: zwei FM-Paare mit krummem Verhältnis."""
    f = float(midi(m))
    t = zeit(s)
    a = np.sin(TAU * f * t + 2.2 * hell * np.exp(-t / (tau * 0.35)) * np.sin(TAU * f * 3.01 * t)) * np.exp(-t / tau)
    b = np.sin(TAU * f * 2.756 * t + 1.2 * np.sin(TAU * f * 5.4 * t) * np.exp(-t / 0.03)) * np.exp(-t / (tau * 0.5))
    return aus(ein(a * 0.7 + b * 0.3, 0.0008), 0.05)


def chor(noten, s, vokal='a', an=0.12, r=0.5, name='ch', stimmen=6, hell=1.0):
    """Künstlicher Chor: viele leicht schwankende Stimmen durch gemeinsame Vokalfilter."""
    n = n_(s) + n_(r)
    t = np.arange(n) / SR
    rng = zufall('chor' + name + str(noten))
    L = np.zeros((n, 2))
    for m in noten:
        f = float(midi(m))
        for k in range(stimmen):
            dr = signal.lfilter([0.0006], [1, -0.9994], rng.standard_normal(n)) * 0.6
            vb = np.sin(TAU * rng.uniform(4.6, 5.9) * t + rng.uniform(0, 6)) * rng.uniform(5, 14) * np.clip(t / 0.4, 0, 1)
            fr = f * 2 ** ((rng.uniform(-10, 10) + vb + dr * 10) / 1200)
            verz = n_(rng.uniform(0, 0.03))
            x = saege(fr, ph=rng.uniform())
            x = np.concatenate([np.zeros(verz), x])[:n]
            L += stereo(x, rng.uniform(-0.95, 0.95))
    L /= np.sqrt(len(noten) * stimmen)
    F = {'a': ((760, 0, 6), (1180, -4, 8), (2700, -13, 9), (3500, -17, 9)), 'o': ((480, 0, 6), (850, -6, 8), (2600, -21, 9), (3300, -23, 9)), 'u': ((350, 0, 6), (700, -12, 8), (2500, -28, 9), (3200, -30, 9))}[vokal]
    y = tief(L, 700, 1) * 0.10
    for f, g, q in F:
        y += svf(L, f, q, 'band') * db(g) * (hell if f > 2000 else 1)
    luft = np.stack([rausch(s + r, name + 'l1'), rausch(s + r, name + 'l2')], 1)[:n]
    y += band(luft, 2500, 7000) * 0.02
    h = np.clip(t / an, 0, 1) ** 1.3 * np.where(t < s, 1, np.exp(-(t - s) / (r / 4)))
    return aus(y * h[:, None] * 1.1, 0.1)


# ------------------------------------------------------------------ Übergänge und Einschläge
def anstieg(s, f1=300, f2=9000, noten=(31, 43, 50), tempo=None, form=2.0, name='an'):
    """Riser: steigendes Rauschen plus steigender Sägezahn-Schwarm, optional mit schneller werdendem Zittern."""
    t = zeit(s)
    k = t / s
    n = np.stack([rausch(s, name + 'l'), rausch(s, name + 'r')], 1)
    c = f1 * (f2 / f1) ** (k ** 1.1)
    x = svf(n, c, 2.2, 'band', 1) * 1.5 + svf(n, c * 1.5, 0.8, 'hoch') * 0.25 * (k ** 2)[:, None]
    L = np.zeros((len(t), 2))
    r = zufall(name)
    for m in noten:
        for v in (-12, -4, 5, 13):
            L += stereo(saege(float(midi(m)) * 2 ** (v / 1200 + 24 / 12 * k ** 1.7), ph=r.uniform()), r.uniform(-0.8, 0.8))
    L = svf(L / 4, np.minimum(c * 1.4, 14000), 1.0) * 0.35
    y = x + L
    if tempo:
        rate = tempo[0] * (tempo[1] / tempo[0]) ** k
        p = np.cumsum(rate) / SR
        g = 0.35 + 0.65 * np.abs(np.cos(np.pi * p)) ** 2
        y = y * g[:, None]
    return ein(y * (k ** form)[:, None], 0.02)


def abstieg(s, f1=7000, f2=120, name='ab', noten=()):
    """Downlifter: fallendes Rauschen."""
    t = zeit(s)
    n = np.stack([rausch(s, name + 'l'), rausch(s, name + 'r')], 1)
    c = f1 * (f2 / f1) ** ((t / s) ** 0.7)
    x = svf(n, c, 1.6, 'band') * 1.5 * np.exp(-t / (s * 0.4))[:, None]
    for m in noten:
        x += stereo(svf(saege(float(midi(m)) * 2 ** (-2 * (t / s) ** 0.8)), c, 0.8) * np.exp(-t / (s * 0.35)) * 0.25)
    return aus(x, s * 0.3)


def einschlag(s=2.4, f=G1, wucht=1.0, hell=1.0, name='ei', sub=0.9, fall=2.6):
    """Großer Filmeinschlag: Druckstoß, fallender Tiefbass, Trümmerrauschen, langer Ausklang (stereo)."""
    t = zeit(s)
    fr = f * 0.86 + f * fall * np.exp(-t / 0.045) + 900 * np.exp(-t / 0.004)
    b = saettige(sinus(fr) * np.exp(-t / (0.42 * wucht)) * 1.3, 2.0, 0.05)
    mb = band(falte(sinus(fr * 1.01) * np.exp(-t / 0.16), 3.2), 160, 1800, 1) * np.exp(-t / 0.16)
    n = np.stack([rausch(s, name + 'l'), rausch(s, name + 'r')], 1)
    c = 180 + 12000 * hell * np.exp(-t / 0.055) + 1500 * np.exp(-t / 0.35)
    kn = svf(n, c, 0.7, 'tief') * (1.0 * np.exp(-t / 0.05) + 0.42 * np.exp(-t / (0.42 * wucht)))[:, None] * 2.2
    r = zufall('truemmer' + name)
    tr = np.zeros((len(t), 2))
    for _ in range(int(26 * wucht)):
        a = r.exponential(0.22) + 0.03
        if a > s - 0.1:
            continue
        l = r.uniform(0.006, 0.03)
        q = r.uniform(500, 4200)
        z = zeit(l)
        g = np.exp(-z / (l / 4)) * np.sin(TAU * q * z + r.uniform(0, 6)) * r.uniform(0.1, 0.5) * np.exp(-a / 0.35)
        i = n_(a)
        tr[i:i + len(g)] += stereo(g, r.uniform(-0.9, 0.9))[:len(tr) - i]
    x = stereo(b * sub + mb * 1.1) + kappe(kn, 0.95) * 0.95 + tr * 0.45
    return aus(kappe(x * 0.92, 1.0, 0.35), s * 0.3)


def unterfall(s=1.2, f1=110, f2=26, tau=0.25, laut=0.4, drive=1.7):
    """Fallender Tiefbass (Subdrop) mit Obertönen, damit er auch am Handy ankommt."""
    t = zeit(s)
    f = f2 + (f1 - f2) * np.exp(-t / tau)
    x = sinus(f)
    y = saettige(x, drive, 0.08) + band(falte(x, 3.0), 150, 1200, 1) * 0.8 * np.exp(-t / (s * 0.45))
    return aus(ein(y * np.exp(-t / laut), 0.002), s * 0.25)


def herz(f=52, zweiter=0.16, g2=0.7):
    """Herzschlag: dumpfer Doppelschlag mit hörbarem Körper um 100–300 Hz."""
    def s1(ff, l):
        t = zeit(l)
        x = sinus(ff * (1 + 1.3 * np.exp(-t / 0.018))) * np.exp(-t / 0.07)
        k = band(rausch(l, 'herz' + str(ff)), 90, 420) * np.exp(-t / 0.028) * 1.8
        return aus(ein(saettige(x * 1.2, 2.0, 0.1) + k * 0.6, 0.002), 0.05)
    a, b = s1(f, 0.34), s1(f * 1.12, 0.30) * g2
    i = n_(zweiter)
    y = np.zeros(i + len(b))
    y[:len(a)] += a[:len(y)]
    y[i:] += b
    return norm(tief(y, 1400, 1))


def rueckwaerts(x, s, anstieg_=2.0):
    """Klang rückwärts, endet genau nach s Sekunden mit seinem lautesten Punkt."""
    y = laenge(stereo(x), s)[::-1].copy()
    k = np.linspace(0, 1, len(y))
    return y * (k ** anstieg_)[:, None]
