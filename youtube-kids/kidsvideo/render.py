"""Zeitleiste und Ausgabe: Szenen, Sprecher-Einsaetze, Geraeusche -> MP4."""

from __future__ import annotations

import math
import subprocess
import time
import wave
from pathlib import Path
from typing import Callable

import numpy as np
import skia

from . import audio as A
from .draw import WHITE, col, ease_in_out, paint_stroke


class Scene:
    """Eine Szene mit eigener lokaler Zeit (0 = Szenenbeginn)."""

    def __init__(self, video: "Video", draw: Callable, start: float, transition: float,
                 wipe_from=(960, 540)):
        self.video = video
        self.draw_fn = draw
        self.start = start
        self.transition = transition
        self.wipe_from = wipe_from
        self.duration: float | None = None
        self.m: dict = {}   # Zeitmarken fuer die Zeichenfunktion

    def say(self, text: str, at: float, style: str | None = None) -> tuple[float, float]:
        """Sprecher sagt text ab lokaler Zeit at. Gibt (start, ende) zurueck.

        style: Sprechanweisung fuer diesen Satz (z. B. "neugierig fragend"), nur Gemini.
        """
        clip = self.video.narrator.say(text, style)
        self.video.mixer_events.append(("voice", self.start + at, clip, 1.0, 0.0))
        self.video.script.append((self.start + at, text))
        return at, at + len(clip) / A.SR

    def fx(self, sound: np.ndarray, at: float, gain: float = 0.5, pan: float = 0.0):
        self.video.mixer_events.append(("fx", self.start + at, sound, gain, pan))

    def end(self, at: float):
        self.duration = at
        self.video.cursor = self.start + at

    def draw(self, canvas, t_local: float):
        self.draw_fn(canvas, t_local, self)


class Video:
    def __init__(self, narrator: A.Narrator, width=1920, height=1080, fps=30):
        self.narrator = narrator
        self.W, self.H, self.fps = width, height, fps
        self.scenes: list[Scene] = []
        self.mixer_events: list = []
        self.script: list = []
        self.cursor = 0.0

    def scene(self, draw: Callable, transition: float = 0.55, wipe_from=(960, 540)) -> Scene:
        s = Scene(self, draw, self.cursor, transition if self.scenes else 0.0, wipe_from)
        self.scenes.append(s)
        return s

    @property
    def duration(self) -> float:
        return self.cursor

    # ---------------------------------------------------------------- Bild

    def draw_frame(self, canvas: skia.Canvas, t: float):
        idx = 0
        for i, s in enumerate(self.scenes):
            if t >= s.start:
                idx = i
        s = self.scenes[idx]
        lt = t - s.start
        if idx > 0 and lt < s.transition:
            prev = self.scenes[idx - 1]
            prev.draw(canvas, t - prev.start)
            k = ease_in_out(lt / s.transition)
            cx, cy = s.wipe_from
            r = k * math.hypot(max(cx, self.W - cx), max(cy, self.H - cy)) * 1.05
            path = skia.Path()
            path.addCircle(cx, cy, max(r, 0.1))
            canvas.save()
            canvas.clipPath(path, doAntiAlias=True)
            s.draw(canvas, lt)
            canvas.restore()
            canvas.drawCircle(cx, cy, r, paint_stroke(WHITE, 16, 0.9 * (1 - k)))
        else:
            s.draw(canvas, lt)
        # Ausblenden am Ende
        fade = 0.8
        if t > self.duration - fade:
            a = (t - (self.duration - fade)) / fade
            canvas.drawColor(col(WHITE, min(1.0, a)))

    def still(self, t: float, path: Path):
        surface = skia.Surface(self.W, self.H)
        self.draw_frame(surface.getCanvas(), t)
        surface.makeImageSnapshot().save(str(path), skia.kPNG)

    # ---------------------------------------------------------------- Ton

    def render_audio(self, music: np.ndarray, path: Path):
        mixer = A.Mixer(self.duration)
        for kind, t, sound, gain, pan in self.mixer_events:
            if kind == "voice":
                mixer.voice_at(sound, t)
            else:
                mixer.fx_at(sound, t, gain, pan)
        mix = mixer.render(music)
        pcm = (np.clip(mix.T, -1, 1) * 32767).astype("<i2")
        with wave.open(str(path), "wb") as w:
            w.setnchannels(2)
            w.setsampwidth(2)
            w.setframerate(A.SR)
            w.writeframes(pcm.tobytes())

    # ---------------------------------------------------------------- Ausgabe

    def render(self, out: Path, music: np.ndarray, crf: int = 20):
        out.parent.mkdir(parents=True, exist_ok=True)
        wav = out.with_suffix(".wav")
        self.render_audio(music, wav)
        n = int(round(self.duration * self.fps))
        cmd = ["ffmpeg", "-y", "-v", "error",
               "-f", "rawvideo", "-pix_fmt", "rgba", "-s", f"{self.W}x{self.H}", "-r", str(self.fps), "-i", "-",
               "-i", str(wav),
               "-c:v", "libx264", "-preset", "medium", "-crf", str(crf), "-pix_fmt", "yuv420p",
               "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "-shortest", str(out)]
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
        buf = np.zeros((self.H, self.W, 4), np.uint8)
        surface = skia.Surface(buf)
        canvas = surface.getCanvas()
        t0 = time.time()
        for f in range(n):
            canvas.clear(skia.ColorWHITE)
            self.draw_frame(canvas, f / self.fps)
            proc.stdin.write(buf.tobytes())
            if f % (self.fps * 10) == 0:
                print(f"  Bild {f}/{n}  ({time.time() - t0:.0f}s)", flush=True)
        proc.stdin.close()
        if proc.wait() != 0:
            raise RuntimeError("ffmpeg ist fehlgeschlagen")
        wav.unlink()
        print(f"Fertig: {out} ({self.duration:.1f}s, {time.time() - t0:.0f}s Renderzeit)")
