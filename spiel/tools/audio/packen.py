"""Arschhero – baut die Klangpakete für das Spiel.

    python3 packen.py geraeusche     alle Geräusche rechnen, einpegeln, als audio/g-*.js ablegen
    python3 packen.py musik          alle Musikstücke rechnen und als audio/m-*.js ablegen
    python3 packen.py                beides, dazu audio/liste.js

Die App lädt Dateien über file://, dort sind fetch und XHR gesperrt. Deshalb steckt der Ton (Ogg Opus)
als Base64-Text in kleinen Skripten; audio/liste.js sagt, was wo liegt und wie laut es gespielt wird.
"""
import base64
import json
import os
import sys
from multiprocessing import Pool

import numpy as np

import geraeusche as G
from ton import QUELLEN, SR, aus, begrenze, benutzt, db, hoch, hoehenausgleich, laut_kurz, n_von, opus, spitze, zufall

ZIEL = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'web', 'audio'))
STAND = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stand.json')   # Messwerte und Quellenliste des letzten Baus
LUECKE = 0.04        # Stille zwischen zwei Klängen eines Pakets
KBPS = {'menue': 34, 'kampf': 33, 'ereignis': 34, 'gross': 52}
PROZESSE = int(os.environ.get('TON_PROZESSE', '3'))


def fertig(auftrag):
    """Ein Klang in Endform: Gleichanteil weg, Ende gekürzt, auf Ziel-Lautheit, Spitzen begrenzt."""
    name, i = auftrag
    k = G.KLAENGE[name]
    x = k['fn'](i, zufall((name, i)))
    if x.ndim == 2 and not k['stereo']:
        x = x.mean(axis=1)
    if x.ndim == 1 and k['stereo']:
        x = np.stack([x, x], 1)
    x = hoch(x, 28, 1)
    # Ausklang: hinter -52 dB kommt nichts mehr, was man im Spiel hört
    m = np.abs(x) if x.ndim == 1 else np.abs(x).max(axis=1)
    h = np.convolve(m, np.ones(480) / 480, 'same')
    laut = np.nonzero(h > h.max() * db(-52))[0]
    ende = min(len(x), int(laut[-1]) + n_von(0.03))
    x = aus(x[:ende], min(0.09, 0.3 * ende / SR))
    # Lautheit einstellen; zu spitze Klänge werden sanft begrenzt statt übersteuert
    for _ in range(3):
        x = x * db(k['laut'] - laut_kurz(x))
        x = begrenze(x, db(min(-1.5, k['laut'] + 13.5)))
    return name, i, x.astype(np.float32), sorted(benutzt)


def js(datei, name, daten):
    os.makedirs(ZIEL, exist_ok=True)
    with open(os.path.join(ZIEL, datei), 'w') as f:
        f.write(f'(window.RUMMS_TON = window.RUMMS_TON || {{}})[{json.dumps(name)}] = "{base64.b64encode(daten).decode()}";\n')


def stand():
    try:
        with open(STAND) as f:
            return json.load(f)
    except FileNotFoundError:
        return {}


def baue_geraeusche():
    auf = [(n, i) for n, k in G.KLAENGE.items() for i in range(k['n'])]
    with Pool(PROZESSE) as p:
        erg = p.map(fertig, auf, chunksize=1)
    quellen = set()
    klaenge, pakete, roh = {}, {}, {}
    for name, i, x, q in erg:
        quellen.update(tuple(z) for z in q)
        k = G.KLAENGE[name]
        roh.setdefault(k['paket'], []).append((name, i, x.astype(float)))
    for paket, teile in roh.items():
        for f in os.listdir(ZIEL) if os.path.isdir(ZIEL) else []:
            if f == f'g-{paket}.js':
                os.remove(os.path.join(ZIEL, f))
        stereo = teile[0][2].ndim == 2
        stueck, t = [], 0
        for name, i, x in teile:
            k = G.KLAENGE[name]
            x = hoehenausgleich(x)
            g = db(-2.5 - spitze(x))          # im Paket alle gleich hoch aussteuern, die Liste merkt sich den Pegel
            pause = n_von(LUECKE)
            laenge = int(np.ceil((len(x) + pause) / 960)) * 960   # Klänge beginnen auf Opus-Rahmen
            y = np.zeros((laenge,) + x.shape[1:])
            y[:len(x)] = x * g
            e = klaenge.setdefault(name, dict(p=paket, s=k['stimmen'], r=k['rang'], t=k['ton'], l=k['pegel'], v=[]))
            e['v'].append([round(t / SR, 4), round(len(x) / SR, 4), round(1 / g, 4)])
            stueck.append(y)
            t += laenge
        # 40 ms Vorlauf: der erste Klang soll nicht am Dateianfang liegen
        vor = n_von(0.04)
        for e in klaenge.values():
            if e['p'] == paket:
                for v in e['v']:
                    v[0] = round(v[0] + 0.04, 4)
        alles = np.concatenate([np.zeros((vor,) + stueck[0].shape[1:])] + stueck)
        daten = opus(alles, KBPS[paket])
        js(f'g-{paket}.js', f'g-{paket}', daten)
        pakete[paket] = dict(d=f'g-{paket}.js', k=2 if stereo else 1, s=round(len(alles) / SR, 2), b=len(daten))
        print(f'{paket:9s} {len(teile):3d} Klänge {len(alles) / SR:6.1f} s {"stereo" if stereo else "mono"} {len(daten) / 1000:6.0f} kB  dekodiert {len(alles) / SR * 0.128 * (2 if stereo else 1):5.1f} MB')
    s = stand()
    s['geraeusche'] = dict(pakete=pakete, klaenge=klaenge)
    s['quellen_g'] = sorted('/'.join(q) for q in quellen)
    with open(STAND, 'w') as f:
        json.dump(s, f, indent=1, sort_keys=True)


def aufraeumen():
    """Originale, die kein Rezept mehr benutzt, aus quellen/ entfernen."""
    s = stand()
    if 'quellen_g' not in s or 'quellen_m' not in s:
        return
    noetig = set(s['quellen_g']) | set(s['quellen_m'])
    for ordner, _, dateien in os.walk(QUELLEN):
        for d in dateien:
            if f'{os.path.basename(ordner)}/{d}' not in noetig:
                os.remove(os.path.join(ordner, d))


def schreibe_liste():
    s = stand()
    reihe = ['menue', 'kampf', 'ereignis', 'gross']
    g = s.get('geraeusche', dict(pakete={}, klaenge={}))
    zeilen = ["'use strict';", '// Erzeugt von tools/audio/packen.py – nicht von Hand ändern.',
              '// Geräusche: p = Paket, s = höchstens gleichzeitig, r = Rang, t = Tonhöhenstreuung, l = Pegelstreuung (dB), v = [Beginn s, Dauer s, Pegel]',
              'window.RUMMS_TONLISTE = {', '  pakete: {']
    for p in reihe:
        if p in g['pakete']:
            zeilen.append(f"    {p}: {json.dumps(g['pakete'][p], sort_keys=True)},")
    zeilen += ['  },', '  klaenge: {']
    for n, e in g['klaenge'].items():
        zeilen.append(f"    {n}: {json.dumps(e, separators=(',', ':'))},")
    zeilen += ['  },', '  musik: {']
    for n, e in s.get('musik', {}).items():
        zeilen.append(f"    {n}: {json.dumps(e, separators=(',', ':'))},")
    zeilen += ['  },', '};', '']
    os.makedirs(ZIEL, exist_ok=True)
    with open(os.path.join(ZIEL, 'liste.js'), 'w') as f:
        f.write('\n'.join(zeilen))


if __name__ == '__main__':
    was = sys.argv[1:] or ['geraeusche', 'musik']
    if 'geraeusche' in was:
        baue_geraeusche()
    if 'musik' in was:
        import musik
        musik.baue()
    aufraeumen()
    schreibe_liste()
