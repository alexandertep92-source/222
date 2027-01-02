"""Arschhero-Trailer – Mischung und Endbearbeitung: Spuren einpegeln, Ducking, Stille, Lautheit, Ausgabe."""
from musik import S, B, T, P, K2, STAK, g_kick
from werkzeug import *
from scipy import ndimage

t_ = np.arange(N) / SR


def verlauf(*p):
    """Pegelverlauf in dB über die Zeit."""
    return db(np.interp(t_, [a for a, _ in p], [b for _, b in p]))[:, None]


# Stille und Atempausen: (Beginn, Ende, Restpegel dB, Ausblendzeit). Das Ende liegt genau vor dem nächsten Schlag.
PAUSEN = [(2.985, 3.2, -34, 0.030), (12.350, 12.4, -40, 0.010), (15.80, 16.0, -70, 0.10), (23.110, 23.2, -40, 0.020), (25.335, 25.6, -80, 0.045), (36.74, 37.1, -120, 0.15)]
# Luftholen: kurze Absenkung unmittelbar vor einem Schlag, damit er trifft (Schlag, Dauer, dB)
LUFT = [(0.8, 0.055, -11), (1.6, 0.04, -8), (4.8, 0.03, -6), (6.4, 0.035, -8), (8.0, 0.03, -6), (8.4, 0.03, -7), (9.2, 0.035, -9), (9.6, 0.035, -8), (11.2, 0.03, -6), (12.8, 0.03, -7), (14.4, 0.035, -8), (15.2, 0.05, -10), (15.6, 0.025, -12), (18.0, 0.03, -6),
        (19.2, 0.04, -10), (20.8, 0.035, -8), (22.4, 0.05, -10), (24.0, 0.05, -12), (25.2, 0.03, -10), (26.0, 0.022, -9), (38.7, 0.060, -9), (40.9, 0.075, -11)]


def tor():
    g = np.zeros(N)
    r = n_(0.0006)
    for a, e, d, f in PAUSEN + [(t - l, t, d, l * 0.45) for t, l, d in LUFT]:
        i, j, k = n_(a), n_(e), n_(f)
        h = np.zeros(N)
        h[i:j] = d
        h[i:i + k] = np.linspace(0, d, k)
        h[j - r:j] = np.linspace(d, 0, r)
        g = np.minimum(g, h)
    return db(g)[:, None]


def sieb(x):
    """Tiefbass mono, Gleichanteil weg."""
    m = tief(tief(mitte(x), 110, 2), 110, 2)
    lr = x - tief(tief(x, 110, 2), 110, 2)
    return hoch(lr + m[:, None], 24, 2)


def lade_spuren():
    return {k: hole(k) for k in ('trommeln', 'bass_mitten', 'bass_tief', 'flaechen', 'zupfer', 'melodie', 'braams', 'einschlaege', 'uebergaenge', 'orch_treffer', 'pause', 'zeitlupe', 'dunkel', 'licht',
                                'geraeusche_nass', 'geraeusche_ank', 'geraeusche_trocken')}


PEGEL = dict(trommeln=0.0, bass_mitten=1.5, bass_tief=-8.5, flaechen=-3.0, zupfer=-3.5, melodie=-3.5, braams=-3.5, einschlaege=-5.5, uebergaenge=-6.0, orch_treffer=-5.5, pause=-2.5, zeitlupe=0.0,
             dunkel=-8.0, licht=-8.5, geraeusche_nass=0.0, geraeusche_ank=-6.0, geraeusche_trocken=0.0)


# Pegelfahrt je Spur und Teil in dB: Intro, Drop 1, Pause, Drop 2, Logo, Rest
TEILE = [0.0, 3.2, 12.8, 16.0, 25.6, 28.2, 42.0]
FAHRT = dict(trommeln=(0, -1.0, 0, 0.8, 0.5, 0), bass_mitten=(0, 4.5, 0, 3.0, 2, 0), bass_tief=(0, 2.0, 0, 1.0, 1, 0), flaechen=(1, 6.0, 1, 2.0, 2, 0), zupfer=(1, 3.5, 1, 1.0, 0, 0), melodie=(0, 2.0, 0, 2.0, 1, 0),
             braams=(1, 2.0, 0, 1.0, 3, 0), einschlaege=(1, -1.5, -1, -1, 1.5, 0), uebergaenge=(1, 1.5, 0, 1, 0, 0), orch_treffer=(-1, 1.0, 0, 0, 2, 0), geraeusche_nass=(1.0, 2.6, 0, 2.5, 1.0, 0))
# Klangregler je Spur und Teil: (Teil-Nummern, [(Art, Frequenz, dB, Güte)…])
REGLER = dict(trommeln=[((1,), [('g', 56, -3.0, 0.8), ('g', 130, 1.5, 0.9), ('h', 3200, 2.0, 0)]), ((3,), [('g', 34, -3.5, 0.7), ('g', 115, 1.5, 0.9), ('g', 220, 2.0, 1.0), ('h', 3500, 2.0, 0)])],
              bass_mitten=[((1,), [('g', 430, -1.5, 0.8), ('g', 1050, 2.5, 0.7), ('g', 2500, 3.5, 0.8)]), ((3,), [('g', 420, -2.0, 0.8), ('g', 1200, 2.5, 0.7), ('g', 2600, 3.0, 0.8)])],
              melodie=[((3,), [('g', 490, -4.0, 0.9), ('g', 2300, 1.5, 0.8)])],
              braams=[((0, 4), [('t', 95, 5.0, 0), ('g', 480, -3.0, 0.8), ('g', 2300, 3.5, 0.8)])],
              orch_treffer=[((0, 4), [('g', 480, -3.0, 0.8), ('h', 3000, 3.0, 0)]), ((3,), [('g', 480, -2.5, 0.8), ('h', 3000, 2.0, 0)])],
              pause=[((2,), [('g', 480, -2.5, 0.8), ('h', 2600, 2.0, 0)])],
              einschlaege=[((0, 1, 2, 3), [('t', 45, -3.0, 0)])])


def stufen(werte, kante=0.003):
    """Treppenkurve über die Teile, mit kurzen Rampen, die genau am Teilanfang enden."""
    t, w = [0.0], [werte[0]]
    for i in range(1, len(werte)):
        t += [TEILE[i] - kante, TEILE[i]]
        w += [werte[i - 1], werte[i]]
    return np.interp(t_, t, w)


def regle(x, liste):
    for art, f, g, q in liste:
        x = glocke(x, f, g, q) if art == 'g' else regal_hoch(x, f, g) if art == 'h' else regal_tief(x, f, g)
    return x


def begrenzt(x, decke, vor=0.004, ab=0.09):
    return begrenzer(x, decke, vor, ab)


def spuren_geregelt():
    s = {}
    for k, v in lade_spuren().items():
        v = v * db(PEGEL[k])
        if k in FAHRT:
            v = v * db(stufen(FAHRT[k]))[:, None]
        if k in REGLER:
            y = v.copy()
            for teile, liste in REGLER[k]:
                m = stufen([1.0 if i in teile else 0.0 for i in range(6)])[:, None]
                y = y + m * (regle(v, liste) - v)
            v = y
        s[k] = v
    return s


TIEFE_LICHT = float(os.environ.get('TON_LICHT', '15.0'))      # so weit weicht das Orchester der Stimme aus (dB)


def weiche(x, d, unten=0.35, oben=0.6, f1=220, f2=5200):
    """Der Stimme Platz machen: d = Absenkung in dB für die Mitten, Bässe und Höhen anteilig."""
    lo, mi, ho = baender(x, f1, f2)
    return lo * db(d * unten) + mi * db(d) + ho * db(d * oben)


def baue():
    s = spuren_geregelt()
    # Drop 2: Flächen, Bass und Melodie weichen jeder Bassdrum deutlich aus, damit der Tritt auch am Handy durchkommt
    pump = zupack([(t, 0.42, 0.17) for t, _ in K2 + STAK])[:, None]
    for k in ('bass_mitten', 'flaechen', 'zupfer', 'melodie', 'braams', 'orch_treffer'):
        s[k] = s[k] * pump
    M = s['trommeln'] + s['bass_mitten'] + s['bass_tief'] + s['flaechen'] + s['zupfer'] + s['melodie'] + s['braams'] + s['einschlaege'] + s['uebergaenge'] + s['orch_treffer'] + s['pause']
    # Bandstopp in die Zeitlupe (24,0 s)
    i = n_(24.0)
    b = bandstopp(M[i:i + n_(1.6)], 0.62, 1.5)
    V = M.copy()
    j = n_(25.594)
    V[i:j] = 0
    V[i:i + len(b)] = b
    M = V + s['zeitlupe']
    vorn = (t_ < 28.0)[:, None]
    E = s['geraeusche_nass'] + s['geraeusche_trocken'] * vorn
    loeffel = s['geraeusche_trocken'] * ~vorn
    A = s['dunkel'] + s['licht']
    EA = s['geraeusche_ank']
    st_e, st_r, ki = (hole(k) if da(k) else np.zeros((N, 2)) for k in ('stimme_erzaehler', 'stimme_ruf', 'kichern'))
    tr_e, tr_r = (hole(k) if da(k) else np.zeros((N, 2)) for k in ('stimme_trocken', 'stimme_ruf_trocken'))
    # Klang der Summe im elektronischen Teil
    M = sieb(M)
    M = glocke(M, 300, -1.5, 0.8)
    M = hoch(M, 27, 2)
    # Summenklang der beiden Drops: weniger Kasten um 500 Hz, mehr Druck, oben sanfter
    d1, d2 = (stufen([1.0 if i == k else 0.0 for i in range(6)])[:, None] for k in (1, 3))
    M = M + d1 * (regle(M, [('g', 58, -1.5, 0.9), ('g', 135, 3.5, 0.8), ('g', 520, -2.0, 0.8), ('g', 1100, 1.0, 0.7), ('h', 9500, -2.0, 0)]) - M)
    M = M + d2 * (regle(M, [('g', 66, 2.5, 0.8), ('g', 520, -2.5, 0.8), ('g', 1700, 2.0, 0.6), ('h', 9000, -3.0, 0)]) - M)
    A, EA = hoch(A, 22, 2), hoch(EA, 22, 2)
    E = hoch(E, 40, 2)
    # Geräusche weichen Trommeln leicht aus, Musik weicht dem Ruf und dem Kichern aus
    E = E * g_kick(0.25, 0.10)[:, None]
    v = n_(0.045)                                          # etwas vorausschauend, damit der erste Laut frei steht
    frueh = lambda x: np.concatenate([x[v:], np.zeros((v, 2))])
    duck_r = -np.clip((pegel(frueh(tr_r), 0.010, 0.16) + 34) * 0.85, 0, 11.0)
    schlaege = np.interp(t_, [25.590, 25.598, 25.64, 25.68, 25.985, 25.998, 26.065, 26.115], [0, 1, 1, 0, 0, 1, 1, 0])
    duck_r = (duck_r * (1 - schlaege))[:, None]            # der Anschlag der beiden Logoschläge bleibt voll
    duck_k = -np.clip((pegel(ki, 0.008, 0.10) + 36) * 0.35, 0, 4.5)[:, None]
    # Ankündigung: Stimme klar vorn, im Licht noch stärker
    # Haltezeit 0,3 s: Die Musik bleibt während eines Satzes ruhig unten und pumpt nicht zwischen den Silben
    L = pegel(frueh(tr_e), 0.012, 0.10)
    k = n_(0.30)
    L = ndimage.maximum_filter1d(L, k, origin=k // 2 - 1)
    fen = np.hanning(n_(0.05))
    L = np.maximum(-90, signal.fftconvolve(np.maximum(L, -60), fen / fen.sum(), 'same'))
    d = np.where(t_ < 37.0, -np.clip((L + 34) * 0.45, 0, 7.0), -np.clip((L + 34) * 0.95, 0, TIEFE_LICHT))
    lo = np.interp(t_, [35.30, 35.39, 36.10, 36.40], [0, 1, 1, 0])         # beim LOCH tiefer ausweichen
    d = d + lo * (-np.clip((L + 34) * 0.75, 0, 11.0) - d)
    # die Schläge selbst bleiben frei: LOCH (erste Millisekunden), zweiter Lichtschlag, Schlussschlag ganz
    frei = np.interp(t_, [35.397, 35.399, 35.425, 35.455, 38.697, 38.699, 38.745, 38.80, 40.893, 40.899, 42], [0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1])
    d = (d * (1 - frei))[:, None]
    A = weiche(A, d)
    EA = EA * db(d) + loeffel
    ki = ki * db(-2.0)
    # Geräusche schaffen sich kurz Platz in den Mitten der Musik
    ge = pegel(hoch(E, 400, 2), 0.002, 0.11)
    M = weiche(M, -np.clip((ge + 28) * 0.28, 0, 3.0)[:, None], 0.0, 0.6, 300, 7000)
    M = weiche(M, duck_r, 0.25, 0.7) * db(duck_k)
    E = E * db(duck_r * 0.5)
    return M, E, A, EA, st_e * db(3.5), st_r * db(10.0), ki


def fertig():
    M, E, A, EA, SE, SR_, KI = baue()
    g = tor()
    # Bus des elektronischen Teils (bis 28,4 s): leichter Kleber, dann Zielpegel
    pre = M + E + SR_ * db(-6.0) + KI                      # der Ruf soll den zweiten Logoschlag nicht herunterregeln
    vor = verlauf((0, 4.0), (0.3, 2.5), (0.797, 1.2), (0.8, 2.5), (1.2, 1.5), (3.197, 1.8), (3.2, -0.3), (12.397, -0.3), (12.4, 3.0), (12.797, 2.0), (12.8, 1.2), (15.997, 1.2), (16.0, 0.0), (23.197, 0.0), (23.2, 2.5), (23.997, 1.5), (24.0, 1.5), (25.597, 1.5), (25.6, 2.5), (28.0, 2.5), (28.7, 0), (42, 0))
    aus_ = np.where(t_ < 28.0, 1, np.clip(1 - (t_ - 28.0) / 0.55, 0, 1) ** 1.5)[:, None]
    G1_ = vor * aus_
    kl = pegel(hoch(pre * G1_, 70), 0.02, 0.18)
    kleber = db(-np.clip((kl + 13.5) * 0.33, 0, 2.5))[:, None]
    treib = db(float(os.environ.get('TON_TREIB', '-6.4')))
    F1 = G1_ * kleber * treib * g
    ank = db(float(os.environ.get('TON_ANK', '-1.0')))
    F2 = ank * g
    spuren = dict(musik=M * F1 + A * F2, effekte=(E + KI) * F1 + EA * F2, stimme=SR_ * F1 + SE * F2)
    # weiche Spitzenkappe (nur Trommelspitzen) und Begrenzer auf der Summe; derselbe Verlauf für die Einzelspuren
    summe = sum(spuren.values())
    kap = kappe(summe, db(-0.2), 0.32)
    y, gl = begrenzt(kap, -1.25)
    mix = y
    mix[-n_(0.02):] *= np.linspace(1, 0, n_(0.02))[:, None]
    os.makedirs(AUS, exist_ok=True)
    sf.write(os.path.join(AUS, 'mix.wav'), mix, SR, subtype='PCM_24')
    for k, x in spuren.items():
        z, _ = begrenzt(kappe(x, db(-0.2), 0.32) * gl[:, None], -1.25)
        sf.write(os.path.join(AUS, k + '.wav'), z, SR, subtype='PCM_24')
    print('Begrenzer: stärkste Absenkung %.1f dB, im Mittel (0–28 s) %.2f dB, länger als 3 dB: %.2f s' % (indb(gl.min()), indb(gl[:n_(28)]).mean(), (indb(gl) < -3).sum() / SR))
    return mix


if __name__ == '__main__':
    fertig()
