"""Lernt die Gewichte der Hochrechnung (web/js/schaerfe.js) aus Bildpaaren des Spiels.

    node schaerfe-bilder.mjs /tmp/paare
    python3 schaerfe.py /tmp/paare ../web/assets/schaerfe.js        (braucht numpy)

Idee: Der vergrößerte Bildpunkt ist die einfache Mischung der vier nächsten Punkte plus eine Korrektur aus zwölf
Nachbarn. Die Korrektur hängt davon ab, wie stark, wie eindeutig und in welchem Winkel dort eine Kante läuft und wo
der Punkt im Raster liegt. Für jeden dieser Fälle ergibt die Methode der kleinsten Quadrate die besten Gewichte.
Jedes Bildpaar wird gespiegelt und gedreht achtmal benutzt. Vorlage ist das vierfach fein gezeichnete Bild.
"""
import base64, glob, os, re, sys
import numpy as np

HELL = np.array([0.299, 0.587, 0.114], np.float32)
NACHBARN = [(0, -1), (1, -1), (-1, 0), (0, 0), (1, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (2, 1), (0, 2), (1, 2)]
WINKEL, EINDEUTIG, RASTER = 16, 2, 4
STUFEN = np.array([0.10, 0.2, 0.36])          # Stärke der Kante
AB_STAERKE, AB_WECHSEL, KLAR = 0.05, 0.05, 0.8  # darunter reicht einfaches Mischen
FAELLE = (len(STUFEN) + 1) * EINDEUTIG * WINKEL * RASTER * RASTER


def lade(f):
    b, h = map(int, re.search(r'-(\d+)x(\d+)\.rgba$', f).groups())
    return (np.fromfile(f, np.uint8).reshape(h, b, 4)[..., :3].astype(np.float32) / 255) @ HELL


def fall(l, fx, fy):
    xx = yy = xy = 0
    for ox, oy, w in ((0, 0, (1 - fx) * (1 - fy)), (1, 0, fx * (1 - fy)), (0, 1, (1 - fx) * fy), (1, 1, fx * fy)):
        gx = l[(ox + 1, oy)] - l[(ox - 1, oy)]; gy = l[(ox, oy + 1)] - l[(ox, oy - 1)]
        xx = xx + w * gx * gx; yy = yy + w * gy * gy; xy = xy + w * gx * gy
    d = np.sqrt((xx - yy) ** 2 + 4 * xy * xy); s = np.sqrt((xx + yy + d) / 2)
    a = np.floor((np.arctan2(2 * xy, xx - yy) / (2 * np.pi) + 0.5) * WINKEL).astype(int) % WINKEL
    i = (np.digitize(s, STUFEN) * EINDEUTIG + (d / (xx + yy + 1e-6) > KLAR)) * WINKEL + a
    i = (i * RASTER + np.minimum((fy * RASTER).astype(int), RASTER - 1)) * RASTER + np.minimum((fx * RASTER).astype(int), RASTER - 1)
    m = np.stack([l[(0, 0)], l[(1, 0)], l[(0, 1)], l[(1, 1)]])
    return np.where((s > AB_STAERKE) & (m.max(0) - m.min(0) > AB_WECHSEL), i, -1)


def sammeln(klein, fein, A, B):
    for q in range(8):
        k, f = klein, fein
        if q & 1: k, f = k[:, ::-1], f[:, ::-1]
        if q & 2: k, f = k[::-1], f[::-1]
        if q & 4: k, f = k.T, f.T
        (H, W), (h, w) = f.shape, k.shape
        X = (np.arange(W) + 0.5) * w / W - 0.5; Y = (np.arange(H) + 0.5) * h / H - 0.5
        ix, iy = np.floor(X).astype(int), np.floor(Y).astype(int)
        fx = np.broadcast_to((X - ix)[None, :], f.shape); fy = np.broadcast_to((Y - iy)[:, None], f.shape)
        T = np.stack([k[np.clip(iy + dy, 0, h - 1)[:, None], np.clip(ix + dx, 0, w - 1)[None, :]] for dx, dy in NACHBARN], -1)
        e = fall({t: T[..., i] for i, t in enumerate(NACHBARN)}, fx, fy); m = e >= 0
        e, T, a, b = e[m], T[m], fx[m], fy[m]
        y = f[m] - (T[:, 3] * (1 - a) * (1 - b) + T[:, 4] * a * (1 - b) + T[:, 7] * (1 - a) * b + T[:, 8] * a * b)
        T = T - T[:, [3, 4, 7, 8]].mean(1, keepdims=True)
        o = np.argsort(e, kind='stable'); e, T, y = e[o], T[o], y[o]
        st = np.searchsorted(e, np.arange(FAELLE + 1))
        for i in np.unique(e):
            t = T[st[i]:st[i + 1]]; A[i] += t.T @ t; B[i] += t.T @ y[st[i]:st[i + 1]]


def main(ordner, ziel):
    A = np.zeros((FAELLE, 12, 12)); B = np.zeros((FAELLE, 12))
    for v in sorted(glob.glob(os.path.join(ordner, '*-4-*.rgba'))):
        a = lade(v); fein = (a[0::2, 0::2] + a[1::2, 0::2] + a[0::2, 1::2] + a[1::2, 1::2]) / 4
        for f in glob.glob(re.sub(r'-4-\d+x\d+\.rgba$', '-*.rgba', v)):
            if f != v: sammeln(lade(f), fein, A, B)
        print(os.path.basename(v), flush=True)
    F = np.zeros((FAELLE, 12))
    for i in range(FAELLE):
        t = np.trace(A[i]) / 12 + 1e-3
        F[i] = np.linalg.solve(A[i] + t * (0.004 * np.eye(12) + 1e3 * np.ones((12, 12))), B[i]); F[i] -= F[i].mean()
    Q = np.clip(np.round(F * 100) + 128, 0, 255).astype(np.uint8)
    with open(ziel, 'w') as d:
        d.write("'use strict';\n// Gelernte Gewichte für die Hochrechnung (js/schaerfe.js), erzeugt mit tools/schaerfe.py. Je Fall 12 Werte: (Byte - 128) / 100\n"
                "const SCHARF_KERN = '" + base64.b64encode(Q.tobytes()).decode() + "';\n")


if __name__ == '__main__':
    main(*sys.argv[1:3])
