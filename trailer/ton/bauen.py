"""Arschhero-Trailer – baut die komplette Tonspur (42,000 s, 48 kHz, 24 Bit, Stereo).

    python bauen.py                 alles neu rechnen, mischen und messen (rund 2 Minuten)
    python bauen.py misch           nur neu mischen (Spuren liegen im Zwischenordner)
    python bauen.py bass melodie    nur diese Musikspuren neu rechnen, dann mischen
    python bauen.py stimme geraeusche   ebenso Sprecher/Kichern bzw. Geräusche

Zeitplan: ../schnitt.json. Ausgabe: mix.wav, musik.wav, effekte.wav, stimme.wav im Ordner TON_AUS
(Umgebungsvariable; Vorgabe siehe werkzeug.py). Zufall ist fest, jeder Bau klingt gleich.
Geräuschquellen (CC0) liegen in quellen/, Rohaufnahmen des Sprechers in sprecher/, Lizenzen in LIZENZ.txt.
Nötig: numpy, scipy, numba, soundfile, pyloudnorm, pyworld, dazu FluidSynth mit MuseScore_General_Full.sf3.
"""
import os
import subprocess
import sys
import time

HIER = os.path.dirname(os.path.abspath(__file__))
MUSIK = ['trommeln', 'bass', 'flaechen', 'melodie', 'wucht', 'orchester', 'zeitlupe', 'ankuendigung']


def reihe(befehle, gleichzeitig=2):
    """Schritte in eigenen Prozessen, höchstens zwei zur selben Zeit."""
    offen, laufend = list(befehle), []
    while offen or laufend:
        while offen and len(laufend) < gleichzeitig:
            b = offen.pop(0)
            laufend.append((b, subprocess.Popen([sys.executable, '-W', 'ignore'] + b, cwd=HIER)))
        for x in laufend[:]:
            if x[1].poll() is not None:
                laufend.remove(x)
                if x[1].returncode:
                    raise SystemExit(f'Fehler in {" ".join(x[0])}')
        time.sleep(0.1)


if __name__ == '__main__':
    os.environ.setdefault('OMP_NUM_THREADS', '1')
    was = sys.argv[1:]
    if not was:
        was = ['stimme', 'geraeusche'] + MUSIK
    t0 = time.time()
    reihe([[f'{w}.py'] if w in ('stimme', 'geraeusche') else ['musik.py', w] for w in was if w != 'misch'])
    reihe([['mischung.py']])
    reihe([['pruefen.py']])
    print(f'fertig nach {time.time() - t0:.0f} s')
