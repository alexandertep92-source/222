"""Ton fuer Kindervideos: Sprecherstimme (Piper), selbst erzeugte Musik und Geraeusche.

Alles wird per Code erzeugt, es gibt also keine fremden Musikrechte.
Die Stimme "Thorsten" ist gemeinfrei (CC0).
"""

from __future__ import annotations

import hashlib
import io
import subprocess
import tarfile
import urllib.request
import wave
from pathlib import Path

import numpy as np
from scipy import signal

SR = 44100

VOICE_URL = "https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-de-thorsten-low.tar.gz"
VOICE_NAME = "de-thorsten-low.onnx"


# ---------------------------------------------------------------------------
# Sprecher
# ---------------------------------------------------------------------------

def ensure_voice(cache_dir: Path) -> Path:
    """Laedt die deutsche Stimme herunter, falls sie noch nicht da ist."""
    voices = cache_dir / "voices"
    model = voices / VOICE_NAME
    if model.exists():
        return model
    voices.mkdir(parents=True, exist_ok=True)
    print("Lade Stimme herunter ...")
    data = urllib.request.urlopen(VOICE_URL).read()
    with tarfile.open(fileobj=io.BytesIO(data)) as tar:
        tar.extractall(voices, filter="data")
    return model


class Narrator:
    """Spricht Saetze und liefert sie als Mono-Float-Array mit SR Hz."""

    def __init__(self, cache_dir: Path, length_scale: float = 1.55, sentence_silence: float = 0.3):
        from piper_tts import PiperVoice, SynthesisConfig

        self.cache = cache_dir / "tts"
        self.cache.mkdir(parents=True, exist_ok=True)
        self.voice = PiperVoice.load(str(ensure_voice(cache_dir)))
        self.config = SynthesisConfig(length_scale=length_scale, noise_scale=0.6, noise_w_scale=0.7,
                                      sentence_silence=sentence_silence)
        self.settings = f"{length_scale}|{sentence_silence}"

    def say(self, text: str) -> np.ndarray:
        key = hashlib.sha1(f"{text}|{self.settings}".encode()).hexdigest()[:16]
        raw = self.cache / f"{key}.wav"
        if not raw.exists():
            with wave.open(str(raw), "wb") as wav:
                self.voice.synthesize_wav(text, wav, syn_config=self.config)
        # Auf 44,1 kHz bringen, Rumpeln entfernen, etwas Waerme und Praesenz
        out = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(raw), "-af",
             "highpass=f=90,equalizer=f=220:t=q:w=1:g=2,equalizer=f=3200:t=q:w=1.2:g=3,"
             "aresample=44100", "-f", "f32le", "-ac", "1", "-"],
            check=True, capture_output=True,
        ).stdout
        audio = np.frombuffer(out, dtype=np.float32).copy()
        audio = trim_silence(audio)
        rms = np.sqrt(np.mean(audio[np.abs(audio) > 0.02] ** 2) + 1e-9)
        audio *= 0.16 / rms
        return audio


def trim_silence(x: np.ndarray, thresh: float = 0.012, pad: float = 0.03) -> np.ndarray:
    idx = np.where(np.abs(x) > thresh)[0]
    if len(idx) == 0:
        return x
    a = max(0, idx[0] - int(pad * SR))
    b = min(len(x), idx[-1] + int(pad * SR))
    y = x[a:b].copy()
    fade = int(0.01 * SR)
    y[:fade] *= np.linspace(0, 1, fade)
    y[-fade:] *= np.linspace(1, 0, fade)
    return y


# ---------------------------------------------------------------------------
# Instrumente
# ---------------------------------------------------------------------------

def hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def _t(dur: float) -> np.ndarray:
    return np.arange(int(dur * SR)) / SR


def _attack(t: np.ndarray, a: float) -> np.ndarray:
    return np.minimum(1.0, t / a)


def mallet(freq: float, dur: float = 0.6) -> np.ndarray:
    """Weiche Marimba."""
    t = _t(dur)
    s = np.sin(2 * np.pi * freq * t) + 0.3 * np.sin(2 * np.pi * 4 * freq * t) * np.exp(-t * 25)
    return s * np.exp(-t * 7) * _attack(t, 0.003)


def bell(freq: float, dur: float = 1.2) -> np.ndarray:
    """Spielzeugklavier / Glockenspiel."""
    t = _t(dur)
    s = (np.sin(2 * np.pi * freq * t)
         + 0.35 * np.sin(2 * np.pi * 2 * freq * t) * np.exp(-t * 4)
         + 0.12 * np.sin(2 * np.pi * 3.01 * freq * t) * np.exp(-t * 8))
    return s * np.exp(-t * 3.2) * _attack(t, 0.002)


def bass(freq: float, dur: float = 0.5) -> np.ndarray:
    t = _t(dur)
    s = np.sin(2 * np.pi * freq * t) + 0.25 * np.sin(2 * np.pi * 2 * freq * t)
    env = np.exp(-t * 4) * _attack(t, 0.01)
    env[-int(0.02 * SR):] *= np.linspace(1, 0, int(0.02 * SR))
    return s * env


def shaker(dur: float = 0.08, seed: int = 0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = _t(dur)
    n = rng.standard_normal(len(t))
    b, a = signal.butter(2, 6000 / (SR / 2), "high")
    return signal.lfilter(b, a, n) * np.exp(-t * 55)


def clap(dur: float = 0.15, seed: int = 1) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = _t(dur)
    n = rng.standard_normal(len(t))
    b, a = signal.butter(2, [900 / (SR / 2), 3500 / (SR / 2)], "band")
    return signal.lfilter(b, a, n) * np.exp(-t * 30)


# ---------------------------------------------------------------------------
# Geraeusche
# ---------------------------------------------------------------------------

def sfx_pop() -> np.ndarray:
    t = _t(0.16)
    f = 260 + 700 * np.exp(-t * 40)
    phase = 2 * np.pi * np.cumsum(f) / SR
    return 0.9 * np.sin(phase) * np.exp(-t * 28) * _attack(t, 0.002)


def sfx_sparkle() -> np.ndarray:
    """Zauber-Glitzern: schnelles Arpeggio nach oben."""
    out = np.zeros(int(0.9 * SR))
    for i, m in enumerate([84, 88, 91, 96, 100]):
        tone = bell(hz(m), 0.6) * 0.35
        s = int(i * 0.055 * SR)
        out[s:s + len(tone)] += tone[: len(out) - s]
    return out


def sfx_ding() -> np.ndarray:
    out = np.zeros(int(1.6 * SR))
    for start, m in [(0.0, 91), (0.14, 96)]:
        tone = bell(hz(m), 1.4) * 0.6
        s = int(start * SR)
        out[s:s + len(tone)] += tone[: len(out) - s]
    return out


def sfx_tick(high: bool = True) -> np.ndarray:
    t = _t(0.08)
    f = 1050 if high else 820
    return 0.45 * np.sin(2 * np.pi * f * t) * np.exp(-t * 70)


def sfx_tada() -> np.ndarray:
    out = np.zeros(int(2.2 * SR))
    for i, m in enumerate([72, 76, 79]):
        tone = mallet(hz(m), 0.4) * 0.5
        s = int(i * 0.09 * SR)
        out[s:s + len(tone)] += tone
    s = int(0.3 * SR)
    for m in [72, 76, 79, 84]:
        tone = bell(hz(m), 1.8) * 0.3
        out[s:s + len(tone)] += tone[: len(out) - s]
    return out


# ---------------------------------------------------------------------------
# Hintergrundmusik
# ---------------------------------------------------------------------------

# Akkordfolge C - G - Am - F, je ein Takt
CHORDS = [
    (36, [72, 76, 79, 84]),  # C
    (43, [71, 74, 79, 83]),  # G
    (45, [72, 76, 81, 84]),  # Am
    (41, [72, 77, 81, 84]),  # F
]

# Melodie ueber 8 Takte: (Schlag, Dauer, Midi)
MELODY = [
    [(0, 1, 79), (1, 1, 76), (2, 1.5, 79), (3.5, 0.5, 81)],
    [(0, 1, 79), (1, 1, 74), (2, 2, 71)],
    [(0, 1, 76), (1, 1, 79), (2, 1, 81), (3, 1, 84)],
    [(0, 1.5, 81), (1.5, 0.5, 79), (2, 2, 77)],
    [(0, 1, 76), (1, 1, 79), (2, 1, 84), (3, 1, 79)],
    [(0, 1, 83), (1, 1, 79), (2, 2, 74)],
    [(0, 1, 72), (1, 1, 76), (2, 1, 81), (3, 1, 79)],
    [(0, 2, 77), (2, 1, 76), (3, 1, 74)],
]

ARP = [0, 1, 2, 3, 2, 1, 2, 3]


def _add(buf: np.ndarray, sound: np.ndarray, start_s: float, gain: float, pan: float = 0.0):
    """Stereo-Mischung; pan -1 = links, +1 = rechts."""
    s = int(start_s * SR)
    if s >= buf.shape[1]:
        return
    n = min(len(sound), buf.shape[1] - s)
    left = gain * np.sqrt((1 - pan) / 2)
    right = gain * np.sqrt((1 + pan) / 2)
    buf[0, s:s + n] += sound[:n] * left
    buf[1, s:s + n] += sound[:n] * right


def make_music(duration: float, bpm: float = 104) -> np.ndarray:
    beat = 60 / bpm
    bar = 4 * beat
    buf = np.zeros((2, int((duration + 3) * SR)))
    n_bars = int(np.ceil(duration / bar))
    for b in range(n_bars):
        t0 = b * bar
        root, tones = CHORDS[b % 4]
        # Bass auf 1 und 3
        _add(buf, bass(hz(root), beat * 1.6), t0, 0.55)
        _add(buf, bass(hz(root + 7 if b % 2 else root), beat * 1.6), t0 + 2 * beat, 0.42)
        # Marimba-Arpeggio in Achteln
        for i, idx in enumerate(ARP):
            _add(buf, mallet(hz(tones[idx] - 12), 0.5), t0 + i * beat / 2, 0.13 if i % 2 == 0 else 0.09, pan=-0.35)
        # Shaker und leises Klatschen
        for i in range(8):
            _add(buf, shaker(seed=b * 8 + i), t0 + i * beat / 2, 0.05 if i % 2 else 0.025, pan=0.3)
        for k in (1, 3):
            _add(buf, clap(seed=b * 2 + k), t0 + k * beat, 0.06)
        # Melodie (ab Takt 3, damit der Anfang ruhig startet)
        if b >= 2:
            for start, dur, m in MELODY[b % 8]:
                _add(buf, bell(hz(m), max(0.6, dur * beat + 0.4)), t0 + start * beat, 0.16, pan=0.25)
    buf = add_reverb(buf, wet=0.16)
    return buf[:, : int(duration * SR)]


def add_reverb(buf: np.ndarray, wet: float = 0.15, length: float = 1.3, seed: int = 7) -> np.ndarray:
    rng = np.random.default_rng(seed)
    t = _t(length)
    out = buf.copy()
    b, a = signal.butter(1, 5000 / (SR / 2), "low")
    for ch in range(2):
        ir = signal.lfilter(b, a, rng.standard_normal(len(t))) * np.exp(-t * 4.5)
        ir /= np.sqrt(np.sum(ir ** 2))
        out[ch] += wet * signal.fftconvolve(buf[ch], ir)[: buf.shape[1]]
    return out


# ---------------------------------------------------------------------------
# Endmischung
# ---------------------------------------------------------------------------

class Mixer:
    def __init__(self, duration: float):
        self.duration = duration
        self.voice = np.zeros((2, int(duration * SR) + SR))
        self.fx = np.zeros_like(self.voice)

    def voice_at(self, audio: np.ndarray, t: float):
        _add(self.voice, audio, t, 1.0)

    def fx_at(self, sound: np.ndarray, t: float, gain: float = 0.5, pan: float = 0.0):
        _add(self.fx, sound, t, gain, pan)

    def render(self, music: np.ndarray, music_gain: float = 0.55) -> np.ndarray:
        n = int(self.duration * SR)
        voice = self.voice[:, :n]
        fx = self.fx[:, :n]
        music = music[:, :n] * music_gain
        # Musik leiser, solange gesprochen wird
        active = (np.abs(voice[0]) > 0.01).astype(float)
        win = signal.windows.hann(int(0.5 * SR))
        env = np.clip(signal.fftconvolve(active, win / win.max(), mode="same"), 0, 1)
        music = music * (1 - 0.5 * env)
        # Ein- und Ausblenden
        fade_in = int(0.6 * SR)
        fade_out = int(1.5 * SR)
        music[:, :fade_in] *= np.linspace(0, 1, fade_in)
        music[:, -fade_out:] *= np.linspace(1, 0, fade_out)
        mix = voice + fx + music
        mix /= np.max(np.abs(mix)) + 1e-9
        mix = np.tanh(mix * 1.4) / np.tanh(1.4) * 0.9
        return mix.astype(np.float32)
