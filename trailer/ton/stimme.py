"""Arschhero-Trailer – Sprecher und Kobold-Kichern.

Grundlage sind Aufnahmen des Sprachmodells „Thorsten“ (Piper, Datensatz CC0). Weil das Modell beim Sprechen
würfelt, liegen die ausgewählten Rohaufnahmen als kleine FLAC-Dateien in sprecher/ (neue erzeugt sprechen.py).
Hier werden sie zur Trailerstimme: tiefer, langsamer, gesättigt, nah und groß.
"""
import warnings

import numba as nb

from klaenge import *

warnings.filterwarnings('ignore')
ROH = os.path.join(HIER, 'sprecher')
TIEFER = -2.4                                              # Halbtöne durch langsameres Abspielen (Ton und Formanten)


def roh(name):
    x, sr = sf.read(os.path.join(ROH, name + '.flac'), dtype='float64')
    return x, sr


def _f0(x, sr):
    import pyworld as pw
    f, t = pw.harvest(x, sr, f0_floor=50, f0_ceil=330, frame_period=5.0)
    f = pw.stonemask(x, f, t, sr)
    return f, t


@nb.njit(cache=True)
def _ola(x, marken, per, stimmhaft, ziel_t, quelle, per_neu, n):
    y = np.zeros(n)
    g = np.zeros(n)
    for k in range(len(ziel_t)):
        i = quelle[k]
        p = int(per[i])
        c = int(marken[i])
        o = int(ziel_t[k])
        for j in range(-p, p + 1):
            a, b = c + j, o + j
            if 0 <= a < len(x) and 0 <= b < n:
                w = 0.5 + 0.5 * np.cos(np.pi * j / p)
                y[b] += x[a] * w
                g[b] += w
    return y, g


def psola(x, sr, ton=1.0, dehnung=1.0, kontur=None):
    """Tonhöhe und Dauer unabhängig ändern (grundtonsynchron, Formanten bleiben).
    ton: Faktor; dehnung: Faktor; kontur: Funktion f0-Verlauf → neuer Verlauf (statt ton)."""
    f, t = _f0(x, sr)
    n = len(x)
    ff = np.interp(np.arange(n) / sr, t, f)
    st = np.interp(np.arange(n) / sr, t, (f > 0).astype(float)) > 0.5
    med = np.median(f[f > 0]) if (f > 0).any() else 110.0
    # Lücken für die Periodenlänge füllen
    v = f > 0
    fg = np.interp(t, t[v], f[v]) if v.any() else np.full(len(t), med)
    ff = np.interp(np.arange(n) / sr, t, fg)
    neu = kontur(fg, t, v) if kontur else fg * ton
    fn = np.interp(np.arange(n) / sr, t, neu)
    xl = signal.sosfiltfilt(signal.butter(2, 900 / (sr / 2), output='sos'), x)
    vz = 1.0 if xl.max() > -xl.min() else -1.0
    marken, per, sth = [], [], []
    i = 0
    alt_v = False
    while i < n:
        p = max(8, int(sr / ff[i]))
        if st[i]:
            if alt_v:
                a, b = i - int(p * 0.22), i + int(p * 0.22) + 1
            else:
                a, b = i, i + p
            a, b = max(0, a), min(n, b)
            if b <= a:
                break
            i = a + int(np.argmax(vz * xl[a:b]))
            alt_v = True
        else:
            alt_v = False
        marken.append(i)
        per.append(p)
        sth.append(st[min(i, n - 1)])
        i += p if st[min(i, n - 1)] else max(8, int(0.0045 * sr))
        if not sth[-1]:
            per[-1] = int(0.0045 * sr)
    marken, per, sth = np.array(marken), np.array(per), np.array(sth)
    m = int(n * dehnung)
    D = lambda o: o / dehnung                              # Zeit im Original
    zt, qu = [], []
    o = 0.0
    while o < m:
        s = D(o)
        k = int(np.searchsorted(marken, s))
        k = min(max(k, 0), len(marken) - 1)
        if k > 0 and abs(marken[k - 1] - s) < abs(marken[k] - s):
            k -= 1
        zt.append(o)
        qu.append(k)
        o += (sr / fn[min(int(s), n - 1)]) if sth[k] else per[k]
    y, g = _ola(x, marken, per, sth, np.array(zt), np.array(qu), per, m)
    return y / np.maximum(g, 0.35)


def beschneide(x, sr, schwelle=0.012, vor=0.012, nach=0.05):
    h = np.sqrt(signal.fftconvolve(x ** 2, np.ones(int(sr * 0.008)) / int(sr * 0.008), 'same').clip(0))
    i = np.where(h > h.max() * schwelle)[0]
    a, b = max(0, i[0] - int(vor * sr)), min(len(x), i[-1] + int(nach * sr))
    y = x[a:b].copy()
    k = int(0.004 * sr)
    y[:k] *= np.linspace(0, 1, k)
    k = min(len(y), int(nach * sr))
    y[-k:] *= np.linspace(1, 0, k) ** 1.5
    return y


def tiefer(x, sr, ht=TIEFER):
    """Auf 48 kHz und zugleich langsamer/tiefer."""
    r = sr / SR * 2 ** (ht / 12)
    m = int(len(x) / r)
    y = signal.resample(np.concatenate([x, np.zeros(len(x) // 4)]), int((len(x) + len(x) // 4) / r))
    return y[:m]


def kontur_erzaehler(ziel, enge=0.75, fall=0.10):
    """Tiefe, ruhige Sprachmelodie um ziel Hz, die zum Satzende hin fällt."""
    def k(f, t, v):
        med = np.median(f[v]) if v.any() else 110
        u = t / max(t[-1], 1e-3)
        return ziel * (f / med) ** enge * (1 + fall * (0.5 - u))
    return k


def zischdaempfer(x, f=3600, schwelle=-33, steil=0.85, hoechst=15):
    """Zischlaute zähmen: Band über f abhängig vom eigenen Pegel absenken (phasenrein getrennt)."""
    z = signal.sosfiltfilt(signal.butter(2, f / (SR / 2), 'highpass', output='sos'), x)
    g = db(-np.clip((pegel(z, 0.0008, 0.035) - schwelle) * steil, 0, hoechst))
    return (x - z) + z * g


def klang(x, druck_=1.0, rau=1.0, naehe=1.0, praesenz=1.0):
    """Mikrofonkette: Hochpass, Verdichtung, Nahbesprechung, Präsenz, Zischlaute zähmen, Röhre, Glanz."""
    rms = lambda v: np.sqrt(np.mean(v[np.abs(v) > np.abs(v).max() * 0.05] ** 2)) + 1e-9
    x = hoch(x, 48, 2)
    x = x / rms(x) * 0.20
    x = zischdaempfer(x, 3600, -34, 0.8, 14)
    x = presse(x, -20, 3.0, 0.004, 0.09)
    x = glocke(x, 105, 3.5 * naehe, 0.7)
    x = regal_tief(x, 150, -3.0)
    x = glocke(x, 720, 2.5, 0.8)
    x = glocke(x, 2100, 3.5 * praesenz, 0.7)
    x = glocke(x, 3400, 3.0 * praesenz, 0.8)
    x = regal_hoch(x, 6500, 2.5 * praesenz)
    s = saettige(x * 1.8 * druck_, 1.6, 0.07)
    b = band(falte(x * 1.4, 1.9), 250, 3800, 1)              # raue Mitten
    x = s * 0.85 + b * 0.16 * rau
    # Glanz oberhalb der Bandbreite des Modells
    o = signal.sosfiltfilt(signal.butter(2, 8500 / (SR / 2), 'highpass', output='sos'), saettige(hoch(x, 2600) * 3, 2.5))
    x = x + o * 0.10 * praesenz
    x = presse(x, -13, 4.0, 0.002, 0.07)
    x = hoch(x - x.mean(), 45, 2)
    x = x / rms(x) * 0.20
    x = zischdaempfer(x, 3400, -31, 0.75, 12)
    return x / rms(x) * 0.16


def oktav(x, sr_f, g=0.18):
    """Schattenstimme eine Oktave tiefer."""
    y = psola(x, SR, 0.5)
    y = tief(hoch(y, 38), 1500, 2)
    return laenge(y, len(x) / SR) * g


# Satz → (Startzeit, höchste Dauer, Ziel-Grundton, Pegel, Dehnung)
SAETZE = dict(
    asche=(28.85, 1.90, 80, 0.75, 1.12), euro=(31.00, 1.42, 80, 0.75, 1.0), loeffel=(32.65, 1.55, 79, 0.75, 1.08), undein=(34.50, 0.78, 76, 0.72, 1.10),
    loch=(35.435, 1.0, 74, 1.36, 1.10), pifi=(37.30, 1.38, 86, 1.48, 1.0), besen=(38.75, 2.04, 86, 1.45, 1.15))


def erzaehler():
    nah, fern = Spur(), Spur()
    info = {}
    for name, (t0, dmax, f0, g, dehn) in SAETZE.items():
        x, sr = roh(name)
        x = beschneide(x, sr)
        d = len(x) / sr * 2 ** (-TIEFER / 12)
        dehn = min(dehn, dmax / d)
        y = tiefer(x, sr)
        kf = kontur_erzaehler(f0, 0.72, 0.12 if name != 'loch' else 0.45)
        z = psola(y, SR, dehnung=dehn, kontur=kf)
        k = klang(z, 0.8, 0.45, 0.5 if t0 < 37 else 0.2, 0.9)
        if name == 'loch':                                 # dunkles, offenes O; setzt 35 ms nach dem Einschlag ein, sonst schluckt der das L
            k = glocke(glocke(k, 720, -2.5, 0.8), 2100, -2.5, 0.7)
        if t0 > 37:                                        # über dem Orchester schlanker
            k = glocke(k, 130, -3.0, 0.8)
        k = k + laenge(klang(oktav(z, SR, 1.0), 1.3, 0.3, 1.0, 0.0), len(k) / SR) * (0.18 if name != 'loch' else 0.36)
        vor = 0.012 * 2 ** (-TIEFER / 12)
        info[name] = round(len(z) / SR, 3)
        nah.setze(k, t0, g, vor=vor)
        # Doppelung: leicht verstimmt, links und rechts, leise
        for ve, p, dt in ((1.010, -0.8, 0.011), (0.990, 0.8, 0.017)):
            u = klang(psola(y, SR, dehnung=dehn, kontur=kontur_erzaehler(f0 * ve, 0.72, 0.12)), 1.2, 1.0, 0.6)
            nah.setze(hoch(u, 220), t0 + dt, 0.13 * g, p, vor=vor)
        fern.setze(k, t0, g, vor=vor)
    # Raum: frühe Rückwürfe trocken-nah, großer Dom mit Vorlauf, der der Stimme ausweicht
    r1 = hall(hoch(fern.x, 160), raum('sprecher', 0.55, hoehe=0.7, vorlauf=0.004, unten=200), 1.0, 0.0)
    r2 = hall(tief(hoch(fern.x, 190), 5200), raum('stimmdom', 4.2, hoehe=0.35, vorlauf=0.085, unten=220), 1.0, 0.0)
    d = db(-np.clip((pegel(nah.x, 0.01, 0.16) + 34) * 0.32, 0, 7.5))
    y = nah.x + r1 * 0.10 + r2 * 0.30 * d[:, None]
    merke('stimme_erzaehler', y)
    merke('stimme_trocken', nah.x)
    return info


def grenze(y):
    """Übergang vom Vokal zum „sch“: Anteil über 2,2 kHz überwiegt."""
    h = np.sqrt(tief(hoch(y, 2200) ** 2, 40, 1).clip(0))
    t = np.sqrt(tief(tief(y, 1200) ** 2, 40, 1).clip(0))
    i = int(np.argmax(t))
    k = np.where(h[i:] > t[i:])[0]
    return i + (int(k[0]) if len(k) else 0)


def rollen(y, g, dauer=0.075, rate=27, tiefe=0.5):
    """Gerolltes R zwischen Vokal und „sch“: Vokalende dehnen und mit Zungenschlägen versehen."""
    n = n_(dauer)
    v = psola(y[max(0, g - n_(0.09)):g], SR, dehnung=(0.09 + dauer) / 0.09)[-n:]
    t = np.arange(n) / SR
    am = 1 - tiefe * (0.5 - 0.5 * np.cos(2 * np.pi * rate * t)) ** 0.8
    r = v * am + band(rausch(dauer, 'rr')[:n], 900, 2600, 1) * np.sqrt(np.mean(v ** 2)) * 0.96 * (0.35 + 0.65 * (1 - am))
    k = n_(0.004)
    a, b = y[:g].copy(), y[g:].copy()
    a[-k:] *= np.linspace(1, 0, k)
    r[:k] *= np.linspace(0, 1, k)
    z = np.zeros(len(a) + n + len(b) - 2 * k)
    z[:len(a)] += a
    z[len(a) - k:len(a) - k + n] += r
    z[len(a) + n - 2 * k:] += b
    return z


def ruf(doppel=0.20, schatten=0.20, nachhall=0.5, hero_t=26.15):
    """„Arschhero!“ am Logo: „Arsch“ (mit gerolltem R) auf 25,65; das H von „Hero“ haucht ab dem zweiten Schlag
    (26,0), der Vokal folgt nach dem Knall – sonst verschluckt der Schlag das H."""
    sp = Spur()
    xa, sa = roh('arsch')
    xh, sh = roh('hero')
    f = lambda zi, fa: (lambda f_, t, v: zi * (f_ / np.median(f_[v])) ** 0.6 * (1 + fa * (0.5 - t / max(t[-1], 1e-3))))
    for ve, p, g, dt, ht in ((1.0, 0.0, 1.0, 0.0, -1.0), (1.02, -0.75, doppel, 0.011, -0.8), (0.98, 0.75, doppel, 0.017, -1.2), (0.5, 0.0, schatten, 0.0, -1.0)):
        A = tiefer(beschneide(xa, sa), sa, ht)
        A = psola(A, SR, dehnung=min(1.0, 0.285 / (len(A) / SR)), kontur=f(120 * ve, 0.10))
        A = aus(klang(rollen(A, grenze(A)), 1.2, 0.8, 0.7, 0.9), 0.03)
        H = tiefer(xh, sh, ht)
        d = min(1.20, 0.85 / (len(H) / SR))
        H = psola(H, SR, dehnung=d, kontur=f(118 * ve, 0.42))
        H = ein(klang(ein(H, 0.05), 1.2, 0.8, 0.7, 0.9), 0.03)
        lh = 0.12 * 2 ** (-ht / 12) * d                   # Länge des H vor dem Vokal
        if ve == 0.5:                                      # Schattenstimme eine Oktave tiefer: nur Körper, keine Konsonanten
            A, H = tief(A, 900, 2), tief(H, 900, 2)
        sp.setze(hoch(A, 60 if p == 0 else 200), 25.65 + dt, g, p, vor=0.012)
        sp.setze(hoch(aus(H, 0.10), 60 if p == 0 else 200), hero_t + dt, g * 1.05, p, vor=lh)
    y = sp.x + (echo(sp.x, 0.3, 0.35, 0.16, 3, 3800, 300) - sp.x) * nachhall
    y = y + hall(hoch(sp.x, 200), raum('stimmdom', 4.2, hoehe=0.35, vorlauf=0.085, unten=220), 0.20 * nachhall, 0.0)
    y = y + hall(hoch(sp.x, 200), raum('sprecher', 0.55, hoehe=0.7, vorlauf=0.004, unten=200), 0.16 * nachhall, 0.0)
    merke('stimme_ruf', y)
    merke('stimme_ruf_trocken', sp.x)


def gekicher(rate, f0, form, verlauf, n, laut, name='k', hauch=0.5, offen=0.55, schluss=0.0):
    """Kichern aus dem Vokalklang des Sprechers: n Silben „ha“ mit rate Silben/s, Mundraum um form verkleinert.
    verlauf: Tonhöhe je Silbe als Faktor von f0; laut: Pegel je Silbe; schluss: Dehnung der letzten Silbe."""
    import pyworld as pw
    x, sr = roh('vokal')
    x = beschneide(x, sr)
    f, t = _f0(x, sr)
    S, A = pw.cheaptrick(x, f, t, sr), pw.d4c(x, f, t, sr)
    e = S.sum(1)
    v = (f > 0) & (e > np.quantile(e[f > 0], 0.85))
    S, A = np.exp(np.log(S[v]).mean(0)), A[v].mean(0)
    F = len(S)
    ix = np.clip(np.arange(F) / form, 0, F - 1)
    i = ix.astype(int)
    u = ix - i
    env = np.exp(np.log(S[i]) * (1 - u) + np.log(S[np.minimum(i + 1, F - 1)]) * u)
    env *= F * 1e-3 / env.sum()
    fr = np.arange(F) / (F - 1) * sr / 2
    hau = env * (fr / 1500).clip(0.05, 1) ** 1.2
    hau *= F * 1e-3 / hau.sum()
    rg = zufall(name)
    F0, SP, AP = [], [], []
    for k in range(n):
        m = max(8, int(round((1 / rate) * (1 + rg.normal(0, 0.05)) * (1 + (schluss if k == n - 1 else 0)) / 0.005)))
        ton = f0 * np.interp(k / max(1, n - 1), np.linspace(0, 1, len(verlauf)), verlauf) * (1 + rg.normal(0, 0.02))
        a = np.interp(k / max(1, n - 1), np.linspace(0, 1, len(laut)), laut)
        for q in np.arange(m) / m:
            r = (q - 0.30) / offen
            if q < 0.30:
                g, e, th = hauch * np.sin(np.pi * min(1, q / 0.30 * 0.75 + 0.1)), hau, 0
            elif r < 1:
                g, e, th = np.sin(np.pi * min(1, 0.12 + r * 0.88)) ** 0.7, env, ton * (0.95 + 0.10 * np.sin(np.pi * r))
            else:
                g, e, th = 0.03, hau, 0
            F0.append(th)
            SP.append(e * (g * a) ** 2)
            AP.append(np.clip(A * 0.8 + 0.12 * (fr / 6000).clip(0, 1), 0, 1) if th else np.ones(F))
    y = pw.synthesize(np.array(F0, float), np.ascontiguousarray(SP), np.ascontiguousarray(AP), sr, frame_period=5.0)
    y = hoch(signal.resample(y, int(len(y) * SR / sr)), 300, 2)
    y = glocke(glocke(y, 1300, 2, 0.9), 3600, 5, 0.8)
    return norm(saettige(norm(y) * 1.1, 1.8, 0.08))


def kichern():
    """Schatzkobold: drei Kicherer, der Ton wandert mit ihm durchs Bild; zuletzt frech nach oben."""
    sp = Spur()
    sp.setze(gekicher(7.0, 600, 1.40, [1.0, 1.18, 1.0, 0.82], 5, [0.8, 1, 0.85, 0.5], 'k1'), 13.00, 0.50, -0.45)
    sp.setze(gekicher(7.4, 640, 1.42, [0.9, 1.15, 1.0], 3, [0.9, 1, 0.7], 'k2'), 13.72, 0.46, 0.10)
    sp.setze(gekicher(7.8, 660, 1.45, [0.9, 1.0, 1.35], 3, [0.7, 0.8, 1.0], 'k3', schluss=0.5), 14.10, 0.42, 0.55)
    y = echo(sp.x, 0.2, 0.3, 0.14, 2, 6000, 500)
    y = hall(y, raum('kammer', 0.9, vorlauf=0.01, unten=250), 0.14)
    merke('kichern', y)


if __name__ == '__main__':
    print(erzaehler())
    ruf()
    kichern()
