"""Arschhero-Trailer – misst die fertige Mischung: Lautheit, True Peak, Akzente, Spektrum, Mono, Stille, Gleichanteil.

    python pruefen.py [Datei] [bild]
"""
import sys

from werkzeug import *

OKT = [(22, 45), (45, 90), (90, 180), (180, 355), (355, 710), (710, 1400), (1400, 2800), (2800, 5600), (5600, 11200), (11200, 20000)]
TEILE = [('Intro', 0, 3.0), ('Drop 1', 3.2, 12.8), ('Pause', 12.8, 15.6), ('Drop 2', 16.0, 24.0), ('Zeitlupe', 24.0, 25.2), ('Logo', 25.6, 28.0), ('dunkel', 28.5, 35.4), ('LOCH', 35.4, 36.9), ('Licht', 37.1, 41.4), ('0–28 s', 0, 28), ('28–42 s', 28, 42)]
# Zielkurve je Oktave (dB relativ zur Summe), wie sie moderne EDM-/Trailermischungen im Mittel zeigen
ZIEL = [-14, -5, -6, -9, -10.5, -11.5, -13, -15, -18, -24]


def akzente(x, zeiten, fenster=0.045):
    """Sucht um jede Zeit den stärksten Energiesprung (6 ms danach gegen 22 ms davor) – breitbandig mit
    Höhenanhebung und in drei Bändern. Liefert Abweichung in ms und Sprung in dB."""
    m = np.concatenate([np.zeros(n_(0.3)), mitte(x), np.zeros(n_(0.3))])
    r = []
    schritt = 12                                           # 0,25 ms
    for z in zeiten:
        i0 = n_(0.3) + n_(z)
        a = i0 - n_(0.12)
        y = m[a:i0 + n_(0.12)]
        mess = []
        for nr, (lo, hi) in enumerate(((None, None), (35, 220), (220, 1500), (1500, 15000))):
            if lo is None:
                w = signal.lfilter([1, -0.93], [1], y)
            else:
                w = signal.sosfilt(signal.butter(2, [lo / (SR / 2), hi / (SR / 2)], 'bandpass', output='sos'), y)
            c = np.concatenate([[0], np.cumsum(w ** 2)])
            nach, vor = n_(0.006 if nr != 1 else 0.014), n_(0.022)
            d = np.arange(n_(0.12) - n_(fenster), n_(0.12) + n_(fenster) + 1, schritt)
            en = (c[d + nach] - c[d]) / nach
            ev = (c[d] - c[d - vor]) / vor
            q = 10 * np.log10((en + 1e-11) / (ev + 1e-11))
            i = int(np.argmax(q))
            mess.append((q[i], (d[i] - n_(0.12)) / SR * 1000))
        s, d = mess[0] if mess[0][0] >= 5 else max(mess)
        r.append((z, d, s, [(round(float(q), 1), round(float(e), 1)) for q, e in mess]))
    return r


def bericht(pf, bild=False):
    x, sr = sf.read(pf, always_2d=True, dtype='float64')
    assert sr == SR
    print(f'{os.path.basename(pf)}: {len(x) / SR:.4f} s, {x.shape[1]} Kanäle, True Peak {truepeak(x):.2f} dBTP, Gleichanteil {x.mean(0)}')
    for n, a, b in TEILE:
        y = x[n_(a):n_(b)]
        L = lufs(y) if len(y) > 0.45 * SR else float('nan')
        m = mitte(y)
        X = np.abs(np.fft.rfft(m)) ** 2
        f = np.fft.rfftfreq(len(m), 1 / SR)
        o = np.array([X[(f >= p) & (f < q_)].sum() for p, q_ in OKT])
        o = 10 * np.log10(o / o.sum() + 1e-9)
        mono = 10 * np.log10((m ** 2).mean() / ((y ** 2).mean() + 1e-20) + 1e-12)
        k = (y[:, 0] * y[:, 1]).mean() / (np.sqrt((y[:, 0] ** 2).mean() * (y[:, 1] ** 2).mean()) + 1e-20)
        print(f'{n:9s} {L:6.1f} LUFS  Spitze {indb(np.abs(y).max()):5.1f}  Crest {indb(np.abs(y).max()) - 10 * np.log10((y ** 2).mean()):4.1f}  Mono {mono:5.1f} dB  Korr {k:5.2f} | ' + ' '.join(f'{v:5.1f}' for v in o))
    print('Ziel (EDM/Trailer im Mittel)                                          | ' + ' '.join(f'{v:5.1f}' for v in ZIEL))
    return x


if __name__ == '__main__':
    pf = sys.argv[1] if len(sys.argv) > 1 and sys.argv[1] != 'bild' else os.path.join(AUS, 'mix.wav')
    x = bericht(pf)
    A = akzente(x, treffer())
    print('Akzente (ms Abweichung, Stärke dB):')
    print('  ' + '  '.join(f'{z:g}:{d:+.1f}/{s:.0f}' for z, d, s, _ in A))
    sch = [(z, round(float(d), 1), round(float(s), 1), k) for z, d, s, k in A if abs(d) > 5 or s < 5]
    print('  auffällig:', sch)
    for a, b in ((3.03, 3.18), (15.90, 15.99), (25.40, 25.59), (28.05, 28.3), (36.95, 37.09), (41.35, 41.49)):
        y = x[n_(a):n_(b)]
        print(f'  Stille {a}–{b}: RMS {10 * np.log10((y ** 2).mean() + 1e-14):.0f} dBFS, Spitze {indb(np.abs(y).max()):.0f}')
