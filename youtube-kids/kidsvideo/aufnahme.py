"""Eigene Sprachaufnahmen statt Computerstimme.

Eine (oder mehrere) Aufnahmen mit allen Saetzen der Reihe nach, jeweils mit
2-3 Sekunden Pause dazwischen, werden automatisch
  - gesaeubert (Rumpeln, Rauschen, Lautstaerke),
  - an den Pausen in einzelne Saetze geschnitten,
  - von Versprechern befreit (wird ein Satz direkt wiederholt, zaehlt die letzte Version),
  - den Saetzen des Drehbuchs zugeordnet.
"""

from __future__ import annotations

import subprocess
from pathlib import Path

import numpy as np
from scipy import signal

from .audio import SR, trim_silence

FRAME = 0.02  # Sekunden


def load_recording(path: Path) -> np.ndarray:
    """Beliebiges Audioformat -> Mono, 44,1 kHz, gesaeubert."""
    out = subprocess.run(
        ["ffmpeg", "-v", "error", "-i", str(path), "-ac", "1", "-af",
         "highpass=f=80,afftdn=nf=-30:tn=1,"
         "equalizer=f=250:t=q:w=1:g=-1.5,equalizer=f=3500:t=q:w=1.2:g=2,"
         "acompressor=threshold=-24dB:ratio=2.5:attack=8:release=120:makeup=2,"
         "aresample=44100", "-f", "f32le", "-"],
        check=True, capture_output=True).stdout
    return np.frombuffer(out, dtype=np.float32).astype(np.float64)


def _frame_db(x: np.ndarray) -> np.ndarray:
    n = int(FRAME * SR)
    k = len(x) // n
    rms = np.sqrt(np.mean(x[: k * n].reshape(k, n) ** 2, axis=1))
    return 20 * np.log10(rms + 1e-9)


def find_segments(x: np.ndarray, min_gap: float, min_len: float = 0.25) -> list[tuple[int, int]]:
    """Sprachabschnitte (Start, Ende in Samples), getrennt durch Pausen >= min_gap."""
    db = _frame_db(x)
    floor = np.percentile(db, 10)
    peak = np.percentile(db, 99)
    thr = max(floor + 10, peak - 35)
    speech = db > thr
    idx = np.where(speech)[0]
    if len(idx) == 0:
        return []
    gap = int(min_gap / FRAME)
    segs = []
    start = prev = idx[0]
    for i in idx[1:]:
        if i - prev > gap:
            segs.append((start, prev + 1))
            start = i
        prev = i
    segs.append((start, prev + 1))
    n = int(FRAME * SR)
    return [(a * n, b * n) for a, b in segs if (b - a) * FRAME >= min_len]


def _logmel(x: np.ndarray, fs: int, n_mels: int = 32) -> np.ndarray:
    f, _, z = signal.stft(x, fs=fs, nperseg=512, noverlap=384)
    p = np.abs(z) ** 2
    mel = lambda hz: 2595 * np.log10(1 + hz / 700)
    edges = 700 * (10 ** (np.linspace(mel(80), mel(8000), n_mels + 2) / 2595) - 1)
    fb = np.zeros((n_mels, len(f)))
    for m in range(n_mels):
        lo, c, hi = edges[m], edges[m + 1], edges[m + 2]
        fb[m] = np.clip(np.minimum((f - lo) / (c - lo), (hi - f) / (hi - c)), 0, None)
    feat = np.log(fb @ p + 1e-8).T
    return feat - feat.mean(axis=0)


def _dtw_distance(a: np.ndarray, b: np.ndarray) -> float:
    """Normierte DTW-Distanz zweier Merkmalsfolgen (kleiner = aehnlicher)."""
    cost = np.sqrt(((a[:, None, :] - b[None, :, :]) ** 2).sum(axis=2))
    n, m = cost.shape
    acc = np.full((n + 1, m + 1), np.inf)
    acc[0, 0] = 0
    for i in range(1, n + 1):
        row = cost[i - 1]
        for j in range(1, m + 1):
            acc[i, j] = row[j - 1] + min(acc[i - 1, j], acc[i, j - 1], acc[i - 1, j - 1])
    return float(acc[n, m] / (n + m))


def drop_repeats(clips: list[np.ndarray], expected: int) -> list[np.ndarray]:
    """Entfernt Versprecher: aehnliche direkt aufeinanderfolgende Abschnitte -> letzte Version behalten."""
    clips = list(clips)
    while len(clips) > expected:
        feats = [_logmel(c[::2], SR // 2) for c in clips]  # halbe Abtastrate genuegt fuer den Vergleich
        dists = [_dtw_distance(feats[i], feats[i + 1]) for i in range(len(clips) - 1)]
        i = int(np.argmin(dists))
        del clips[i]
    return clips


def split_into_sentences(paths: list[Path], expected: int) -> list[np.ndarray]:
    """Schneidet die Aufnahme(n) in genau `expected` Saetze."""
    x = np.concatenate([np.concatenate([load_recording(p), np.zeros(int(3 * SR))]) for p in paths])
    best = None
    for gap in (1.2, 1.0, 1.5, 0.8, 2.0, 0.6):
        segs = find_segments(x, gap)
        if len(segs) == expected:
            best = segs
            break
        if len(segs) > expected and (best is None or len(segs) < len(best)):
            best = segs
    if best is None or len(best) < expected:
        raise ValueError(
            f"In der Aufnahme wurden nur {0 if best is None else len(best)} Saetze erkannt, "
            f"erwartet {expected}. Bitte zwischen den Saetzen 2-3 Sekunden Pause machen.")
    clips = [x[a:b] for a, b in best]
    clips = drop_repeats(clips, expected)
    out = []
    for c in clips:
        c = trim_silence(c, quiet_db=30, pad=0.08)
        active = np.abs(c) > 0.02 * np.abs(c).max()
        rms = np.sqrt(np.mean(c[active] ** 2) + 1e-12)
        out.append((c * 0.16 / rms).astype(np.float32))
    return out


class RecordedNarrator:
    """Liefert fuer jeden Satz des Drehbuchs die eigene Aufnahme (gleiche Schnittstelle wie Narrator)."""

    def __init__(self, paths: list[Path], lines: list[str]):
        self.lines = lines
        self.clips = split_into_sentences(paths, len(lines))
        self.used: set[int] = set()

    def say(self, text: str, style: str | None = None) -> np.ndarray:
        for i, line in enumerate(self.lines):
            if line == text and i not in self.used:
                self.used.add(i)
                return self.clips[i]
        raise KeyError(f"Kein aufgenommener Satz fuer: {text}")


class LineCollector:
    """Hilfs-Sprecher fuer einen Probelauf: merkt sich nur die Reihenfolge der Saetze."""

    def __init__(self):
        self.lines: list[str] = []

    def say(self, text: str, style: str | None = None) -> np.ndarray:
        self.lines.append(text)
        return np.zeros(int(1.5 * SR), dtype=np.float32)
