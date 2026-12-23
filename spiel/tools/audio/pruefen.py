"""Arschhero – Messen und Ansehen: Lautheit, Spitzen, Klangfarbe, Spektrogramme.

Hören kann ein Skript nicht, aber messen: Es meldet Übersteuerung, Gleichanteil, abgeschnittene
Enden, zu viel Bass oder Schärfe und Ausreißer in der Lautheit.
"""
import numpy as np
from PIL import Image, ImageDraw
from scipy import signal

from ton import SR, anteil, echte_spitze, hoch, laut_kurz, n_von, spitze


def werte(x):
    """Messwerte eines Klangs (mono oder stereo)."""
    m = x if x.ndim == 1 else x.mean(axis=1)
    lk = laut_kurz(x)
    handy = laut_kurz(hoch(x, 420, 4))  # so viel bleibt auf einem kleinen Lautsprecher übrig
    e = np.abs(m)
    p = e.max() + 1e-12
    i10 = int(np.argmax(e > p * 0.1))
    ende = np.sqrt(np.mean(m[-n_von(0.005):] ** 2)) + 1e-9
    f = np.fft.rfftfreq(len(m), 1 / SR)
    S = np.abs(np.fft.rfft(m)) ** 2
    return dict(dauer=len(m) / SR, spitze=spitze(x), tp=echte_spitze(x), laut=lk, handy=handy, tief=anteil(m, 20, 150), hell=anteil(m, 6000, 24000),
                schwer=(f * S).sum() / (S.sum() + 1e-20), beginn=i10 / SR * 1000, ende=20 * np.log10(ende / p), dc=m.mean() / p,
                scheitel=20 * np.log10(p) - lk)


KOPF = f"{'Klang':16s} {'Dauer':>5s} {'Spitze':>6s} {'Laut':>6s} {'Handy':>6s} {'<150':>5s} {'>6k':>5s} {'Zentr':>5s} {'Start':>5s} {'Ende':>5s} {'Gleich':>7s}"


def zeile(name, w):
    return (f"{name:16s} {w['dauer']:5.2f} {w['spitze']:6.1f} {w['laut']:6.1f} {w['handy']:6.1f} {w['tief'] * 100:4.0f}% {w['hell'] * 100:4.0f}% "
            f"{w['schwer']:5.0f} {w['beginn']:4.0f}ms {w['ende']:5.0f} {w['dc']:7.4f}")


def maengel(w):
    m = []
    if w['tp'] > -0.3:
        m.append('zu laute Spitze')
    if abs(w['dc']) > 0.01:
        m.append('Gleichanteil')
    if w['ende'] > -36:
        m.append('Ende abgeschnitten')
    if w['laut'] - w['handy'] > 9:
        m.append('auf dem Handy kaum hörbar')
    if w['hell'] > 0.45:
        m.append('sehr scharf')
    return m


FARBEN = np.array([[8, 6, 20], [40, 16, 80], [120, 30, 110], [205, 70, 70], [250, 150, 40], [255, 235, 140], [255, 255, 240]], float)


def spektrogramm(x, breite=300, hoehe=170, fmin=40, fmax=16000, bereich=75, sek=None):
    """Spektrogramm-Bild (Frequenz logarithmisch) mit Pegelverlauf darunter."""
    m = x if x.ndim == 1 else x.mean(axis=1)
    if sek:
        m = np.concatenate([m, np.zeros(max(0, n_von(sek) - len(m)))])[:n_von(sek)]
    N = 1024 if len(m) < SR * 4 else 4096
    m2 = np.concatenate([np.zeros(N // 2), m, np.zeros(N // 2)])
    H = max(1, int((len(m2) - N) / breite))
    idx = np.arange(breite) * (len(m2) - N) // breite
    W = np.hanning(N)
    S = np.stack([np.abs(np.fft.rfft(m2[i:i + N] * W, 4 * N if N < 2048 else N)) for i in idx], 1)
    nf = S.shape[0]
    f = np.fft.rfftfreq((nf - 1) * 2, 1 / SR)
    ziel = np.geomspace(fmin, fmax, hoehe)
    zi = np.clip(np.searchsorted(f, ziel), 1, nf - 1)
    B = S[zi]
    D = 20 * np.log10(B + 1e-9)
    D = np.clip((D - D.max() + bereich) / bereich, 0, 1)[::-1]
    c = D * (len(FARBEN) - 1)
    a = np.minimum(c.astype(int), len(FARBEN) - 2)
    im = (FARBEN[a] + (FARBEN[a + 1] - FARBEN[a]) * (c - a)[..., None]).astype(np.uint8)
    wf = np.zeros((34, breite, 3), np.uint8) + 16
    for k in range(breite):
        s0, s1 = int(k * len(m) / breite), max(int(k * len(m) / breite) + 1, int((k + 1) * len(m) / breite))
        v = np.max(np.abs(m[s0:s1])) if s1 > s0 else 0
        h = int(min(1, v) * 16)
        wf[16 - h:17 + h, k] = (120, 200, 255)
    return Image.fromarray(np.concatenate([im, wf]))


def bogen(bilder, spalten, pfad):
    """Mehrere beschriftete Spektrogramme auf einem Blatt."""
    b, h = bilder[0][1].size
    zeilen = (len(bilder) + spalten - 1) // spalten
    I = Image.new('RGB', (spalten * (b + 6), zeilen * (h + 18)), (30, 30, 36))
    d = ImageDraw.Draw(I)
    for k, (t, im) in enumerate(bilder):
        x, y = (k % spalten) * (b + 6), (k // spalten) * (h + 18)
        I.paste(im, (x, y + 14))
        d.text((x + 3, y + 1), t, fill=(255, 255, 255))
    I.save(pfad)
