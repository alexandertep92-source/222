"""Eigene Sprachaufnahmen statt Computerstimme.

Eine (oder mehrere) Aufnahmen mit allen Saetzen der Reihe nach werden automatisch
  - gesaeubert (Rumpeln, Rauschen, Lautstaerke),
  - in einzelne Saetze geschnitten und den Saetzen des Drehbuchs zugeordnet.

Weg 1 (Standard): Spracherkennung mit Wort-Zeitstempeln (Parakeet TDT 0.6B v3,
CC-BY-4.0, laeuft lokal ueber sherpa-onnx). Funktioniert auch ohne Pausen zwischen
den Saetzen, verkraftet kleine Abweichungen vom Text und Versprecher.
Weg 2 (Rueckfall): Schnitt an Pausen von 1-2 Sekunden.
"""

from __future__ import annotations

import difflib
import io
import re
import subprocess
import tarfile
import urllib.request
from pathlib import Path

import numpy as np
from scipy import signal

from .audio import SR, trim_silence

ASR_NAME = "sherpa-onnx-nemo-parakeet-tdt-0.6b-v3-int8"
ASR_URL = f"https://github.com/k2-fsa/sherpa-onnx/releases/download/asr-models/{ASR_NAME}.tar.bz2"
CACHE = Path(__file__).resolve().parent.parent / ".cache"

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


# ---------------------------------------------------------------------------
# Schnitt mit Spracherkennung
# ---------------------------------------------------------------------------

class Recognizer:
    """Lokale Spracherkennung (Deutsch u. v. m.) mit Zeitstempeln je Wortteil."""

    def __init__(self, cache: Path = CACHE):
        import sherpa_onnx
        d = cache / "asr" / ASR_NAME
        if not (d / "encoder.int8.onnx").exists():
            print("Lade Spracherkennung herunter (ca. 490 MB) ...")
            data = urllib.request.urlopen(ASR_URL).read()
            with tarfile.open(fileobj=io.BytesIO(data), mode="r:bz2") as tar:
                tar.extractall(cache / "asr", filter="data")
        self.rec = sherpa_onnx.OfflineRecognizer.from_transducer(
            encoder=str(d / "encoder.int8.onnx"), decoder=str(d / "decoder.int8.onnx"),
            joiner=str(d / "joiner.int8.onnx"), tokens=str(d / "tokens.txt"),
            num_threads=4, model_type="nemo_transducer")

    def _decode(self, x: np.ndarray):
        y = signal.resample_poly(x, 160, 441).astype(np.float32)  # 44,1 kHz -> 16 kHz
        st = self.rec.create_stream()
        st.accept_waveform(16000, y)
        self.rec.decode_stream(st)
        return st.result

    def text(self, x: np.ndarray) -> str:
        return self._decode(x).text

    def words(self, x: np.ndarray) -> list[tuple[str, float, float]]:
        """[(Wort, Start, Ende)] in Sekunden. Ende = Beginn des naechsten Wortteils."""
        r = self._decode(x)
        toks, ts = list(r.tokens), list(r.timestamps)
        words: list[list] = []
        for i, (tok, t) in enumerate(zip(toks, ts)):
            nxt = ts[i + 1] if i + 1 < len(ts) else t + 0.3
            if re.fullmatch(r"\W+", tok.strip()) and words:
                words[-1][2] = min(words[-1][2], t + 0.05)
                continue
            if tok.startswith(" ") or not words:
                words.append([tok.strip(), t, nxt])
            else:
                words[-1][0] += tok
                words[-1][2] = nxt
        return [(w, a, b) for w, a, b in words]


def _norm(word: str) -> str:
    w = re.sub(r"[^a-zäöüß]", "", word.lower())
    return {"klex": "klecks", "klecks": "klecks"}.get(w, w)


def _min_energy_point(x: np.ndarray, a: float, b: float) -> float:
    """Leisester Zeitpunkt (10-ms-Raster) zwischen a und b Sekunden."""
    i0, i1 = int(a * SR), int(b * SR)
    if i1 - i0 < int(0.02 * SR):
        return (a + b) / 2
    n = int(0.01 * SR)
    seg = x[i0:i1]
    k = len(seg) // n
    rms = np.sqrt(np.mean(seg[: k * n].reshape(k, n) ** 2, axis=1))
    return (i0 + (int(np.argmin(rms)) + 0.5) * n) / SR


def split_with_asr(paths: list[Path], lines: list[str], recognizer: Recognizer | None = None,
                   verify: bool = True) -> list[np.ndarray]:
    """Schneidet die Aufnahme(n) mithilfe der Spracherkennung in die Saetze von `lines`."""
    rec = recognizer or Recognizer()
    x = np.concatenate([np.concatenate([load_recording(p), np.zeros(int(1 * SR))]) for p in paths])
    words = rec.words(x)
    script = [(_norm(w), li) for li, line in enumerate(lines) for w in line.split()]
    heard = [_norm(w) for w, _, _ in words]
    sm = difflib.SequenceMatcher(a=[w for w, _ in script], b=heard, autojunk=False)
    match: dict[int, int] = {}
    for op, a0, a1, b0, b1 in sm.get_opcodes():
        if op == "equal" or (op == "replace" and a1 - a0 == b1 - b0):
            for k in range(a1 - a0):
                match[a0 + k] = b0 + k
    spans = []
    for li in range(len(lines)):
        idx = [match[si] for si, (_, l) in enumerate(script) if l == li and si in match]
        if not idx:
            raise ValueError(f"Satz {li + 1} wurde in der Aufnahme nicht gefunden: {lines[li]}")
        spans.append((words[min(idx)][1], words[max(idx)][2]))
    # Schnittpunkte: leisester Moment zwischen zwei Saetzen
    cuts = [max(0.0, spans[0][0] - 0.2)]
    for (s0, e0), (s1, e1) in zip(spans, spans[1:]):
        lo, hi = min(e0, s1) - 0.04, max(e0, s1) + 0.04
        cuts.append(_min_energy_point(x, lo, hi))
    cuts.append(min(len(x) / SR, spans[-1][1] + 0.45))
    out = []
    for li in range(len(lines)):
        c = x[int(cuts[li] * SR): int(cuts[li + 1] * SR)]
        c = trim_silence(c, quiet_db=32, pad=0.05)
        active = np.abs(c) > 0.02 * np.abs(c).max()
        rms = np.sqrt(np.mean(c[active] ** 2) + 1e-12)
        out.append((c * 0.16 / rms).astype(np.float32))
    if verify:
        # Kontrolle der Schnittstellen: Ein Schnitt mitten in einem Wort waere deutlich
        # lauter als die Pausen zwischen den Saetzen. (Einzelne kurze Schnipsel erneut
        # erkennen zu lassen taugt nicht: ohne Zusammenhang raet das Modell oft die Sprache falsch.)
        speech = _frame_db(x)
        ref = np.percentile(speech, 99)
        print("Kontrolle der Schnitte (Lautstaerke an der Schnittstelle relativ zur Sprache):")
        for li in range(len(lines)):
            a, b = cuts[li], cuts[li + 1]
            level = max(_level_at(x, a), _level_at(x, b)) - ref
            flag = "ok" if level < -20 else "PRUEFEN"
            print(f"  {li + 1:2d} {flag:7s} {level:6.1f} dB  {a:6.2f}-{b:6.2f}s  {len(out[li]) / SR:4.2f}s  {lines[li]}")
    return out


def _level_at(x: np.ndarray, t: float) -> float:
    i = int(t * SR)
    n = int(0.01 * SR)
    seg = x[max(0, i - n): i + n]
    return 20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-9)


class RecordedNarrator:
    """Liefert fuer jeden Satz des Drehbuchs die eigene Aufnahme (gleiche Schnittstelle wie Narrator)."""

    def __init__(self, paths: list[Path], lines: list[str]):
        self.lines = lines
        try:
            self.clips = split_with_asr(paths, lines)
        except (ImportError, ValueError) as e:
            print(f"Schnitt per Spracherkennung nicht moeglich ({e}); schneide an Pausen.")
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
