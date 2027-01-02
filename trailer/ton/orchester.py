"""Arschhero-Trailer – Orchester: schreibt Noten als MIDI und lässt sie von FluidSynth mit dem
MuseScore-General-SoundFont (MIT-Lizenz) spielen. Ergebnis: Stereo-Feld ohne Hall, 48 kHz."""
import hashlib
import subprocess

from werkzeug import *

SFONT = os.environ.get('TON_SOUNDFONT', '/usr/share/sounds/sf3/MuseScore_General_Full.sf3')
TEILUNG = 9600                                             # Ticks je Viertel bei 0,5 s je Viertel → 0,05 ms

# (Bank, Programm)
INSTR = dict(
    klavier=(0, 0), celesta=(0, 8), glockenspiel=(0, 9), vibraphon=(0, 11), marimba=(0, 12), xylophon=(0, 13), roehren=(0, 14), kirchenglocke=(8, 14),
    orgel=(0, 19), tremolo=(0, 44), pizz=(0, 45), harfe=(0, 46), pauke=(0, 47), streicher=(0, 48), streicher_lang=(0, 49), chor=(0, 52), ooh=(0, 53),
    trompete=(0, 56), posaune=(0, 57), tuba=(0, 58), stopf=(0, 59), horn=(0, 60), blech=(0, 61), oboe=(0, 68), fagott=(0, 70), klarinette=(0, 71), piccolo=(0, 72), floete=(0, 73),
    shamisen=(0, 106), koto=(0, 107), taiko=(0, 116), holzblock=(0, 115), tempelblock=(1, 115), grosse_trommel=(8, 116), becken_rueck=(0, 119),
    violinen=(20, 48), violinen_lang=(20, 49), violinen_trem=(20, 44), violinen_pizz=(20, 45), bratschen=(30, 48), celli=(40, 48), celli_lang=(40, 49), baesse=(50, 48), baesse_lang=(50, 49), baesse_pizz=(50, 45), celli_pizz=(40, 45),
    schlagwerk=(128, 48), marschbecken=(128, 58), marschtrommel=(128, 56), schlagzeug=(128, 16))


def _vlq(n):
    b = [n & 0x7F]
    n >>= 7
    while n:
        b.append((n & 0x7F) | 0x80)
        n >>= 7
    return bytes(reversed(b))


def midi_datei(pfad, spuren, s):
    ev = []
    kan = [c for c in range(16) if c != 9]
    trommel_frei = True
    for k, (instr, noten, *rest) in enumerate(spuren):
        bank, prog = INSTR[instr]
        if bank == 128:
            assert trommel_frei, 'nur ein Schlagzeug je Durchgang'
            c, trommel_frei = 9, False
        else:
            c = kan.pop(0)
            ev.append((0, 0, bytes([0xB0 | c, 0, bank])))
        ev.append((0, 1, bytes([0xC0 | c, prog])))
        o = rest[0] if rest else {}
        ev.append((0, 2, bytes([0xB0 | c, 7, o.get('laut', 100)])))
        ev.append((0, 2, bytes([0xB0 | c, 10, o.get('pan', 64)])))
        for t, w in o.get('ausdruck', []):
            ev.append((t, 2, bytes([0xB0 | c, 11, int(np.clip(w, 0, 127))])))
        for t, d, q, v in noten:
            q = int(q)
            ev.append((max(0, t), 4, bytes([0x90 | c, q, int(np.clip(v, 1, 127))])))
            ev.append((max(0, t) + d, 3, bytes([0x80 | c, q, 0])))
    ev.sort(key=lambda e: (e[0], e[1]))
    tr = b'\x00\xff\x51\x03' + (500000).to_bytes(3, 'big')
    alt = 0
    for t, _, m in ev:
        z = int(round(t * 2 * TEILUNG))
        tr += _vlq(z - alt) + m
        alt = z
    tr += _vlq(max(0, int(s * 2 * TEILUNG) - alt)) + b'\xff\x2f\x00'
    with open(pfad, 'wb') as f:
        f.write(b'MThd' + (6).to_bytes(4, 'big') + (0).to_bytes(2, 'big') + (1).to_bytes(2, 'big') + TEILUNG.to_bytes(2, 'big') + b'MTrk' + len(tr).to_bytes(4, 'big') + tr)


def spiele(spuren, s, laut=0.6):
    """spuren = [(Instrument, [(t, dauer, midi, anschlag)…], {laut, pan, ausdruck})…] → (n, 2)."""
    key = hashlib.md5(repr((spuren, s, laut, TEILUNG)).encode()).hexdigest()[:16]
    pf = os.path.join(ZWISCHEN, 'orch_' + key)
    if not os.path.exists(pf + '.wav'):
        midi_datei(pf + '.mid', spuren, s)
        subprocess.run(['fluidsynth', '-ni', '-q', '-F', pf + '.tmp.wav', '-O', 'float', '-T', 'wav', '-r', str(SR), '-g', str(laut), '-R', '0', '-C', '0',
                        '-o', 'synth.dynamic-sample-loading=1', '-o', 'synth.polyphony=1024', SFONT, pf + '.mid'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        os.replace(pf + '.tmp.wav', pf + '.wav')
    x = sf.read(pf + '.wav', always_2d=True, dtype='float64')[0]
    return laenge(x, s)
