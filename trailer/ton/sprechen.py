"""Arschhero-Trailer – neue Rohaufnahmen des Sprechers erzeugen (nur nötig, wenn ein Satz anders klingen soll).

    <Python mit sherpa_onnx> sprechen.py ZIELORDNER [Satz …]

Das Sprachmodell „Thorsten“ (Piper, de_DE-thorsten-high, Datensatz CC0) würfelt bei jeder Aufnahme ein wenig, darum
entstehen je Satz mehrere Fassungen. Die beste kommt als 16-Bit-FLAC nach sprecher/<Satz>.flac; stimme.py macht daraus
die Trailerstimme. Gesprochen wird nach Lautschrift, damit Pifi, Stacho und Arschhero richtig klingen.
Ordner des Modells: Umgebungsvariable TON_STIMME.
"""
import os
import sys

import numpy as np
import sherpa_onnx
import soundfile as sf

MODELL = os.environ.get('TON_STIMME', 'vits-piper-de_DE-thorsten-high')
# Satz: (Lautschrift, Sprechtempo, brauchbarer Teil der Aufnahme)
SAETZE = dict(
    asche=('tsˌiːɡarˈɛtənˌaʃə.', 0.62, 'alles'),
    euro=('tsvˈaɪʊndɾˌaɪsɪç ˈɔøroː.', 1.15, 'alles'),
    loeffel=('aɪn bənˈʊtstɜ lˈœfəl.', 0.74, 'alles'),
    undein=('ʊnt ˈaɪn.', 1.05, 'alles'),
    loch=('lˈɔx.', 0.85, 'alles'),
    pifi=('dan kˈɔmən: pˈiːfiː, ʊnt ʃtˈaxˌoː.', 1.05, 'ab „Pifi“ (der Vorsatz sorgt für ein sauberes P)'),
    besen=('diː zˈuːxə nɑːx deːn ɡˈɔldənən bˈeːzən.', 1.12, 'alles'),
    arsch=('aɪn, ˈaɾʃ!', 0.8, 'nur das zweite Wort'),
    vokal=('duː, ˈaɾʃ!', 0.8, 'nur das zweite Wort (Klangquelle für das Kichern)'),
    hero=('maɪn, hˈiːroː!', 0.8, 'nur das zweite Wort, mit 0,12 s Vorlauf für das H'))


def sprecher(streuung=0.667, streuung_dauer=0.8):
    v = sherpa_onnx.OfflineTtsVitsModelConfig(model=os.path.join(MODELL, 'de_DE-thorsten-high.onnx'), lexicon='', data_dir='', tokens=os.path.join(MODELL, 'tokens.txt'),
                                              noise_scale=streuung, noise_scale_w=streuung_dauer, length_scale=1.0)
    return sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(vits=v, num_threads=2, provider='cpu')))


def sag(t, laute, tempo):
    g = sherpa_onnx.GenerationConfig()
    g.phoneme_codepoints = [[ord(c) for c in laute]]
    g.speed = tempo
    g.sid = 0
    a = t.generate('x', g)
    return np.array(a.samples, dtype=np.float32), a.sample_rate


if __name__ == '__main__':
    ziel = sys.argv[1]
    os.makedirs(ziel, exist_ok=True)
    for s1, s2 in ((0.667, 0.8), (0.5, 0.6), (0.8, 0.7)):
        t = sprecher(s1, s2)
        for name in sys.argv[2:] or SAETZE:
            laute, tempo, teil = SAETZE[name]
            for k in range(3):
                x, sr = sag(t, laute, tempo)
                sf.write(os.path.join(ziel, f'{name}_{s1}_{k}.flac'), x / np.abs(x).max() * 0.89, sr, subtype='PCM_16')
            print(name, '–', teil)
