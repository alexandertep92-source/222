#!/usr/bin/env python3
"""Synthetisiert die Tonspur zu "Der Schreiber gegen den Tilger" (30 s, Stereo, 44,1 kHz).

Alles ist aus Sinus, Sägezahn und gefiltertem Rauschen gebaut; die Zeitpunkte folgen kampf.js.
Aufruf: python3 ton.py <ausgabe.wav>
"""
import sys
import wave

import numpy as np
from scipy.signal import butter, sosfilt

SR = 44100
DUR = 30.0
N = int(SR * DUR)
L = np.zeros(N)
Rr = np.zeros(N)
rng = np.random.default_rng(33)


# ------------------------------------------------------------------ Grundbausteine
def tt(d):
    return np.arange(int(d * SR)) / SR


def noise(d):
    return rng.standard_normal(int(d * SR))


def filt(x, kind, f):
    sos = butter(4, f, btype=kind, fs=SR, output="sos")
    return sosfilt(sos, x)


def env(d, a=0.005, decay=None, hold=0.0):
    t = tt(d)
    e = np.clip(t / max(a, 1e-4), 0, 1)
    if decay:
        e *= np.where(t < a + hold, 1.0, np.exp(-(t - a - hold) / decay))
    return e


def sweep(d, f0, f1, curve=1.0, kind="sin"):
    t = tt(d)
    k = (t / d) ** curve
    f = f0 * (f1 / f0) ** k
    ph = 2 * np.pi * np.cumsum(f) / SR
    if kind == "saw":
        return 2 * ((ph / (2 * np.pi)) % 1.0) - 1
    return np.sin(ph)


def saw(d, f, detune=0.0):
    t = tt(d)
    out = np.zeros_like(t)
    for k in (-1, 0, 1):
        out += 2 * ((t * f * (1 + k * detune)) % 1.0) - 1
    return out / 3


def add(t0, x, g=1.0, pan=0.0):
    i0 = int(t0 * SR)
    if i0 >= N:
        return
    x = x[: N - i0]
    l = np.cos((pan + 1) * np.pi / 4)
    r = np.sin((pan + 1) * np.pi / 4)
    L[i0:i0 + len(x)] += x * g * l * 1.414
    Rr[i0:i0 + len(x)] += x * g * r * 1.414


def fade_io(x, a=0.02, b=0.05):
    n = len(x)
    e = np.ones(n)
    na, nb = int(a * SR), int(b * SR)
    if na:
        e[:na] = np.linspace(0, 1, na)
    if nb:
        e[-nb:] = np.minimum(e[-nb:], np.linspace(1, 0, nb))
    return x * e


# ------------------------------------------------------------------ Klänge
def boom(d=1.6, f0=48, g=1.0):
    body = sweep(d, f0 * 3, f0, 0.15) * env(d, 0.002, d / 4)
    crack = filt(noise(d), "lowpass", 1800) * env(d, 0.001, 0.12)
    rumble = filt(noise(d), "lowpass", 160) * env(d, 0.01, d / 3) * 2.5
    return (body * 1.0 + crack * 0.5 + rumble * 0.6) * g


def hit(g=1.0, bright=1.0):
    d = 0.35
    snap = filt(noise(d), "bandpass", [700, 5000 * bright]) * env(d, 0.0005, 0.045)
    thump = sweep(d, 160, 55, 0.3) * env(d, 0.001, 0.09)
    return (snap * 0.8 + thump * 1.0) * g


def whoosh(d=0.45, lo=300, hi=2500, g=1.0):
    x = noise(d)
    a = filt(x, "bandpass", [lo, lo * 3])
    b = filt(x, "bandpass", [hi / 3, hi])
    t = tt(d) / d
    shape = np.sin(np.pi * t) ** 2
    return (a * (1 - t) + b * t) * shape * g


def zing(d=0.25, f0=900, f1=4200, g=0.5):
    return (sweep(d, f0, f1, 0.6) * env(d, 0.002, d / 2) + filt(noise(d), "highpass", 5000) * env(d, 0.001, 0.05) * 0.4) * g


def ting(f=1900, d=1.2, g=0.4):
    t = tt(d)
    x = np.zeros_like(t)
    for m, a in ((1.0, 1.0), (2.76, 0.5), (5.4, 0.3), (8.93, 0.15)):
        x += a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * (2 + m))
    return x * env(d, 0.001) * g


def chime(f, d=1.4, g=0.25):
    t = tt(d)
    x = np.sin(2 * np.pi * f * t) + 0.35 * np.sin(2 * np.pi * f * 2.0 * t) + 0.15 * np.sin(2 * np.pi * f * 3.01 * t)
    return x * np.exp(-t * 3.2) * env(d, 0.003) * g


def click(g=0.35):
    d = 0.05
    return (filt(noise(d), "highpass", 2500) * env(d, 0.0003, 0.006) + np.sin(2 * np.pi * 2300 * tt(d)) * env(d, 0.0005, 0.01) * 0.4) * g


def pop(g=0.5):
    d = 0.4
    return (filt(noise(d), "lowpass", 1400) * env(d, 0.001, 0.07) + sweep(d, 140, 60, 0.4) * env(d, 0.001, 0.08)) * g


def static(d, g=0.4, dens=0.15):
    x = filt(noise(d), "bandpass", [1500, 9000])
    gate = (rng.random(int(d * 140) + 1) < dens + 0.35).astype(float)
    gate = np.repeat(gate, int(SR / 140) + 1)[: len(x)]
    imp = (rng.random(len(x)) < 0.0015) * rng.standard_normal(len(x)) * 6
    return fade_io((x * gate + imp) * g, 0.01, 0.05)


def riser(d, f0, f1, g=0.4, bright=4000):
    tone = sweep(d, f0, f1, 1.6, "saw")
    tone = filt(tone, "lowpass", bright)
    vib = 1 + 0.25 * np.sin(2 * np.pi * 7 * tt(d))
    air = filt(noise(d), "highpass", 1500) * (tt(d) / d) ** 2 * 0.6
    return fade_io((tone * vib * 0.6 + air) * (tt(d) / d) ** 1.5 * g, 0.05, 0.03)


def roar(d, f=55, g=0.5):
    x = saw(d, f, 0.012) + 0.6 * saw(d, f * 1.5, 0.01)
    x = filt(x, "lowpass", 700) * (1 + 0.35 * np.sin(2 * np.pi * 9 * tt(d)))
    x += filt(noise(d), "bandpass", [200, 1200]) * 0.4
    return fade_io(np.tanh(x * 1.6) * g, 0.08, 0.2)


def beam_snd(d, f=110, g=0.5, bright=1.0):
    t = tt(d)
    x = filt(noise(d), "bandpass", [180, 2600 * bright]) * (0.75 + 0.25 * np.sin(2 * np.pi * 31 * t))
    x += saw(d, f, 0.01) * 0.5 + saw(d, f * 2.01, 0.008) * 0.25
    return fade_io(np.tanh(x * 1.2) * g, 0.03, 0.25)


def explosion(d=2.6, g=1.0):
    t = tt(d)
    x = filt(noise(d), "lowpass", 2500) * np.exp(-t / 0.35) * 1.2
    x += filt(noise(d), "lowpass", 300) * np.exp(-t / 1.1) * 3
    x += sweep(d, 90, 30, 0.3) * np.exp(-t / 0.9) * 1.2
    crack = (rng.random(len(t)) < 0.002 * np.exp(-t / 0.8)) * rng.standard_normal(len(t)) * 4
    return (x + filt(crack, "highpass", 1200)) * env(d, 0.003) * g


def pad(d, freqs, g=0.2, cutoff=900, swell=0.5):
    x = np.zeros(int(d * SR))
    for f in freqs:
        x += saw(d, f, 0.004)
    x = filt(x / len(freqs), "lowpass", cutoff)
    return fade_io(x * g, swell, min(0.6, d / 3))


def kick(g=0.9):
    d = 0.35
    return sweep(d, 160, 42, 0.25) * env(d, 0.001, 0.1) * g


def snare(g=0.45):
    d = 0.25
    return (filt(noise(d), "bandpass", [1200, 6000]) * env(d, 0.001, 0.06) + np.sin(2 * np.pi * 190 * tt(d)) * env(d, 0.001, 0.05) * 0.6) * g


def hat(g=0.12):
    d = 0.06
    return filt(noise(d), "highpass", 7000) * env(d, 0.0005, 0.015) * g


def bass_note(f, d=0.19, g=0.35):
    x = filt(saw(d, f, 0.006), "lowpass", 500) * env(d, 0.004, 0.12)
    return x * g


# ------------------------------------------------------------------ Musik
D2, F2, G2, A1, AS1, C2 = 73.42, 87.31, 98.0, 55.0, 58.27, 65.41


def drums(t0, t1, beat=0.4, dense=False, gain=1.0):
    t = t0
    i = 0
    while t < t1 - 0.01:
        if i % 4 in (0, 2) or (dense and i % 8 == 7):
            add(t, kick(0.85 * gain))
        if i % 4 in (1, 3):
            add(t, snare(0.42 * gain), pan=0.1)
        add(t, hat(0.1 * gain), pan=-0.3)
        add(t + beat / 2, hat(0.07 * gain), pan=-0.3)
        if dense:
            add(t + beat / 4, hat(0.05 * gain), pan=0.3)
            add(t + 3 * beat / 4, hat(0.05 * gain), pan=0.3)
        t += beat
        i += 1


def bassline(t0, t1, beat=0.4, gain=1.0):
    pattern = [D2, D2, F2, D2, G2, D2, F2, C2, D2, D2, F2, D2, AS1, C2, D2, A1]
    t = t0
    i = 0
    while t < t1 - 0.01:
        add(t, bass_note(pattern[i % 16], beat / 2 * 0.95, 0.32 * gain))
        t += beat / 2
        i += 1


# Wind über die ganze Länge
wind = filt(noise(DUR), "bandpass", [150, 900]) * (0.5 + 0.5 * np.sin(2 * np.pi * 0.13 * tt(DUR) + 1.0))
wind_env = np.interp(tt(DUR), [0, 1, 7, 14, 14.1, 15.5, 16, 26, 28.2, 30], [0.0, 0.5, 0.25, 0.25, 0.08, 0.08, 0.2, 0.2, 0.45, 0.0])
add(0, wind * wind_env, 0.35)

# 0–5,5: dunkle Fläche, dann Spannung
add(0.0, pad(5.6, [D2, A1 * 2, D2 * 2, F2 * 2], 0.22, 500, 1.5))
t_trem = tt(1.5)
trem = (saw(1.5, 587.3, 0.004) + saw(1.5, 880, 0.004) * 0.6) * (0.6 + 0.4 * np.sin(2 * np.pi * 13 * t_trem)) * (t_trem / 1.5)
add(5.5, fade_io(filt(trem, "lowpass", 3500), 0.05, 0.05), 0.12)

# 0,45–1,0: Sturz, 1,0: Einschlag
add(0.45, fade_io(sweep(0.55, 2200, 300, 0.8) * (tt(0.55) / 0.55) ** 2 * 0.25 + filt(noise(0.55), "highpass", 2000) * (tt(0.55) / 0.55) ** 2 * 0.3, 0.02, 0.01), 0.9, pan=0.3)
add(1.0, boom(2.2, 42, 1.4), pan=0.25)
add(1.0, explosion(1.4, 0.45), pan=0.25)
for k in range(14):
    add(1.05 + k * 0.05 + rng.random() * 0.04, click(0.25), pan=0.2 + rng.random() * 0.3)
add(1.42, whoosh(0.35, 300, 3000, 0.6), pan=-0.5)
add(1.5, zing(0.35, 600, 3200, 0.35), pan=0.3)
add(1.52, hit(0.6, 0.6))

# 2,95–3,4: goldener Punkt, 3,35: Erscheinen
for k, f in enumerate([1568, 1760, 2093, 2349, 2637, 3136]):
    add(2.95 + k * 0.06, chime(f, 1.2, 0.12), pan=-0.4)
add(3.35, boom(1.0, 70, 0.45), pan=-0.4)
for f in (587.3, 740, 880, 1174.7):
    add(3.35, chime(f, 2.2, 0.12), pan=-0.4)
add(3.9, whoosh(0.35, 300, 3000, 0.6), pan=0.5)
add(3.98, hit(0.5, 0.6))

# 5,5–7,0: Nahaufnahmen
add(5.5, hit(0.8, 0.5)); add(5.5, ting(700, 1.0, 0.25), pan=0.3)
add(5.78, zing(0.3, 500, 2600, 0.3), pan=0.3)
add(6.15, hit(0.8, 1.2)); add(6.15, ting(1500, 1.0, 0.3), pan=-0.3)
add(6.42, zing(0.3, 900, 4400, 0.3), pan=-0.3)
add(6.8, hit(1.0, 1.0)); add(6.8, ting(1100, 1.2, 0.3))

# 7,0–14,1: Kampfmusik
drums(7.0, 14.1)
bassline(7.0, 14.1)

# 7,0–8,2: Ansturm, Zeilensprung, Treffer
for k, ts in enumerate((7.08, 7.22, 7.36, 7.5)):
    add(ts, kick(0.5), pan=0.3 - k * 0.15)
add(7.0, whoosh(0.6, 200, 1800, 0.7), pan=0.4)
add(7.42, whoosh(0.25, 400, 3000, 0.6), pan=-0.2)
add(7.6, zing(0.12, 500, 5000, 0.45), pan=-0.5)
add(7.85, zing(0.1, 5000, 900, 0.4), pan=0.1)
add(7.95, hit(1.3, 1.2)); add(7.95, boom(0.9, 60, 0.8))
add(8.0, whoosh(0.3, 300, 2500, 0.5), pan=-0.6)
for k, ct in enumerate((8.35, 8.62, 8.9, 9.15, 9.38)):
    pan = (-0.5, 0.4, -0.2, 0.6, 0.0)[k]
    add(ct - 0.18, whoosh(0.2, 500, 3500, 0.35), pan=pan)
    add(ct, hit(1.1, 1.1), pan=pan)
    add(ct, boom(0.6, 70, 0.35), pan=pan)

# 9,5–12,5: Buchstabenhagel
add(9.5, riser(0.35, 300, 1200, 0.3, 5000), pan=-0.4)
add(9.8, hit(0.5, 1.4), pan=-0.3)
hail_t0 = [9.85 + i * 0.0175 for i in range(96)]
for i, h in enumerate(hail_t0):
    add(h, click(0.32), pan=-0.5 + rng.random() * 0.1)
    arrive = h + 0.36
    if arrive < 11.25:
        add(arrive, pop(0.28), pan=0.45 + rng.random() * 0.2)
add(11.15, static(1.1, 0.25, 0.4), pan=0.5)
add(11.15, roar(1.0, 49, 0.25), pan=0.5)

# 12,5–14,1: Radierwelle
add(12.6, hit(0.6, 0.8), pan=0.3)
add(12.6, roar(0.4, 52, 0.3), pan=0.4)
add(12.85, boom(1.0, 50, 1.0), pan=0.4)
add(12.85, static(0.4, 0.5, 0.6), pan=0.4)
wave_d = 1.0
wv = static(wave_d, 0.6, 0.7) + filt(noise(wave_d), "lowpass", 400) * 0.8
wv *= np.linspace(0.4, 1.0, len(wv))
half = len(wv)
add(13.1, wv[: half // 2], 0.9, pan=0.6)
add(13.1 + wave_d / 2, wv[half // 2:], 0.9, pan=-0.6)
add(13.44, hit(1.2, 0.8), pan=-0.4)
add(13.75, boom(1.3, 45, 1.2), pan=-0.6)
add(13.75, filt(noise(0.6), "bandpass", [2000, 7000]) * env(0.6, 0.002, 0.15) * 0.4, pan=-0.6)

# 14,1–15,5: Stille, Klingeln, Herzschlag, Glanz
add(14.1, np.sin(2 * np.pi * 3150 * tt(1.0)) * np.exp(-tt(1.0) * 2.5) * 0.05)
for hb in (14.5, 14.82, 15.18):
    add(hb, kick(0.55))
add(15.12, chime(2637, 1.6, 0.25), pan=-0.2)
add(15.14, chime(3951, 1.4, 0.12), pan=-0.2)

# 15,5–19,0: Kintsugi
add(15.5, pad(1.75, [D2, F2, A1 * 2, D2 * 2], 0.25, 600, 0.8))
add(15.5, riser(1.7, 60, 340, 0.55, 2500))
rum = filt(noise(1.7), "lowpass", 120) * (tt(1.7) / 1.7) ** 1.3 * 2.2
add(15.5, rum, 0.6)
add(16.6, static(0.6, 0.18, 0.3), pan=-0.3)
add(17.2, boom(2.2, 40, 1.5))
add(17.2, explosion(1.6, 0.5))
add(17.2, zing(0.4, 800, 5000, 0.35))
chord = pad(1.85, [D2 * 2, 92.5 * 2, 110 * 2, 146.8 * 2, 185 * 2, 220 * 2], 0.38, 2600, 0.05)
add(17.2, chord)
for k in range(10):
    add(17.3 + k * 0.17 + rng.random() * 0.05, filt(noise(0.08), "highpass", 3000) * env(0.08, 0.001, 0.02) * 0.4, pan=rng.random() - 0.5)
add(17.25, hit(0.5, 1.4))
add(17.2, roar(1.8, 73.4, 0.18))

# 19,0–21,5: Federstrich
drums(19.0, 19.78)
bassline(19.0, 19.78)
for ts in (19.1, 19.35, 19.6):
    add(ts, kick(0.6), pan=0.2)
add(19.0, whoosh(0.7, 200, 1500, 0.5), pan=0.3)
add(19.76, whoosh(0.12, 800, 7000, 0.7))
add(19.78, ting(2400, 1.6, 0.45))
add(19.8, np.sin(2 * np.pi * 4200 * tt(0.8)) * np.exp(-tt(0.8) * 3) * 0.04)
add(20.6, boom(1.6, 44, 1.4))
add(20.6, hit(1.2, 1.3))
add(20.62, filt(noise(0.7), "bandpass", [1500, 7000]) * env(0.7, 0.002, 0.2) * 0.35)
add(20.75, roar(0.6, 46, 0.55), pan=0.2)
add(21.15, whoosh(0.4, 200, 2500, 0.7), pan=0.2)
for ts in (20.6, 21.0, 21.2):
    add(ts, kick(0.8))

# 21,5–26,2: Strahlenduell
drums(21.5, 26.15, beat=0.3, dense=True, gain=1.0)
bassline(21.5, 26.15, beat=0.3, gain=1.1)
add(21.5, whoosh(0.5, 300, 2500, 0.5), pan=-0.5)
add(21.6, whoosh(0.5, 200, 1800, 0.5), pan=0.5)
add(22.3, riser(1.3, 45, 160, 0.5, 1200), pan=0.5)
add(22.3, static(1.3, 0.12, 0.3), pan=0.5)
add(22.3, hit(0.45, 0.8), pan=0.4)
add(22.9, riser(0.7, 300, 1400, 0.35, 6000), pan=-0.5)
for k, f in enumerate([1174.7, 1396.9, 1760, 2093, 2349]):
    add(22.95 + k * 0.1, chime(f, 1.0, 0.1), pan=-0.5)
add(22.9, hit(0.45, 1.3), pan=-0.4)
add(23.6, boom(1.0, 55, 1.0), pan=-0.5)
add(23.6, boom(1.0, 45, 1.0), pan=0.5)
add(23.6, beam_snd(1.45, 98, 0.35, 1.2), pan=-0.4)
add(23.6, beam_snd(1.45, 73, 0.35, 0.8), pan=0.4)
add(23.78, hit(1.2, 1.0))
clash_d = 26.15 - 23.78
add(23.78, static(clash_d, 0.22, 0.6))
add(23.78, filt(noise(clash_d), "lowpass", 200) * 1.4 * fade_io(np.ones(int(clash_d * SR)), 0.05, 0.1), 0.5)
add(24.45, hit(0.7, 1.4), pan=-0.4)
add(24.45, zing(0.4, 700, 4200, 0.3), pan=-0.4)
add(25.0, boom(1.0, 60, 0.9), pan=-0.3)
add(25.0, beam_snd(1.15, 110, 0.55, 1.4), pan=-0.2)
add(25.0, riser(1.15, 200, 900, 0.35, 5000))
add(25.05, beam_snd(1.1, 73, 0.3, 0.8), pan=0.4)

# 26,15–28,2: Explosion
add(26.15, explosion(3.2, 1.5))
add(26.15, boom(2.6, 34, 1.4))
for k in range(18):
    add(26.6 + k * 0.08 + rng.random() * 0.05, chime(1500 + rng.random() * 2500, 0.9, 0.06), pan=0.2 + rng.random() * 0.5)

# 28,2–30: Fortsetzung folgt
add(28.2, pad(1.85, [D2 * 2, 92.5 * 2, 110 * 2, 146.8 * 2], 0.22, 1400, 0.4))
notes = [587.3, 659.3, 740, 880, 987.8, 1174.7, 1318.5, 1480, 1760]
for k in range(19):
    add(28.6 + k * (0.85 / 19), chime(notes[k % len(notes)], 0.9, 0.06), pan=0.1)
add(29.45, chime(1174.7, 0.6, 0.1))

# ------------------------------------------------------------------ Mischen und schreiben
mix = np.stack([L, Rr], axis=1)
mix = filt(mix.T, "highpass", 28).T
# Kompressor: RMS-Hüllkurve (40 ms), Verhältnis 3:1 oberhalb der Schwelle, dann weiche Begrenzung
level = np.sqrt(np.convolve((mix ** 2).mean(axis=1), np.ones(int(0.04 * SR)) / int(0.04 * SR), mode="same")) + 1e-9
ref = np.percentile(level, 90)
gain = np.where(level > ref, (level / ref) ** (1 / 3 - 1), 1.0)
gain = np.convolve(gain, np.ones(int(0.01 * SR)) / int(0.01 * SR), mode="same")
mix = mix * gain[:, None]
mix = mix / (np.percentile(np.abs(mix), 99.97) + 1e-9) * 1.1
mix = np.tanh(mix)
fade = np.ones(N)
fade[-int(0.5 * SR):] = np.linspace(1, 0, int(0.5 * SR))
mix *= fade[:, None]
mix = mix / np.max(np.abs(mix)) * 0.89
pcm = (mix * 32767).astype(np.int16)
with wave.open(sys.argv[1], "wb") as w:
    w.setnchannels(2)
    w.setsampwidth(2)
    w.setframerate(SR)
    w.writeframes(pcm.tobytes())
print("Ton geschrieben:", sys.argv[1], f"{DUR:.1f} s")
