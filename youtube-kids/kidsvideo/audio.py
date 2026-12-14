"""Ton fuer Kindervideos: Sprecherstimme, selbst erzeugte Musik und Geraeusche.

Musik und Geraeusche werden per Code erzeugt, es gibt also keine fremden Rechte.
Stimmen: siehe VOICES (alle frei nutzbar) und optional Google Cloud Text-to-Speech.
"""

from __future__ import annotations

import base64
import hashlib
import io
import json
import os
import re
import subprocess
import tarfile
import urllib.error
import urllib.request
import wave
from pathlib import Path

import numpy as np
from scipy import signal

SR = 44100

PIPER_URL = "https://github.com/rhasspy/piper/releases/download/v0.0.2/voice-{}.tar.gz"
SHERPA_URL = "https://github.com/k2-fsa/sherpa-onnx/releases/download/tts-models/{}.tar.bz2"

# Sprechanweisungen, bei denen die freie Stimme etwas begeisterter klingen soll
EXCITED = re.compile(r"begeistert|stolz|strahlend|vorfreude|fröhlich", re.IGNORECASE)

KOKORO_VICTORIA = "https://github.com/Benjamin-Wegener/kokoro-german-victoria-onnx-int8"

# Freie deutsche Stimmen. "speed" < 1 spricht langsamer.
# "lively": Satzmelodie lebendiger machen (Spannweite, Anhebung in Halbtoenen), siehe make_lively.
VOICES = {
    # Weiblich, 24 kHz, modernes Kokoro/StyleTTS2-Modell. Apache 2.0 (kikiri-tts, Kokoro-82M)
    "victoria": dict(engine="kokoro", name="kokoro-de-victoria", speed=0.9, lively=(1.45, 0.5)),
    "victoria-natur": dict(engine="kokoro", name="kokoro-de-victoria", speed=0.9),
    # Weibliche Hoerbuch-Stimme, 22 kHz. Datensatz CSS10 (Apache 2.0, Aufnahmen von LibriVox, gemeinfrei)
    "css10": dict(engine="vits", name="vits-coqui-de-css10", speed=0.78),
    # Weiblich, 16 kHz. Datensatz CC0
    "kerstin": dict(engine="piper", name="de-kerstin-low", speed=0.75),
    # Weiblich, 16 kHz. Datensatz M-AILABS
    "ramona": dict(engine="piper", name="de-ramona-low", speed=0.8),
    "eva": dict(engine="piper", name="de-eva_k-x-low", speed=0.9),
    # Maennlich, 16 kHz. Datensatz CC0
    "thorsten": dict(engine="piper", name="de-thorsten-low", speed=0.65),
}

# Google Cloud Text-to-Speech (sehr natuerlich, braucht einen API-Schluessel).
#   voice="google:de-DE-Chirp3-HD-Aoede"  -> Chirp 3 HD, natuerlich, Betonung fest
#   voice="gemini:Sulafat"                -> Gemini-TTS, Betonung per Anweisung steuerbar
# Weibliche Gemini-Stimmen u. a.: Sulafat (warm), Laomedeia (froehlich), Leda (jugendlich),
# Achernar (sanft), Aoede (leicht), Vindemiatrix (sanft), Zephyr (hell)
GOOGLE_TTS_URL = "https://texttospeech.googleapis.com/v1/text:synthesize"
GEMINI_TTS_MODELS = [m for m in [os.environ.get("GEMINI_TTS_MODEL"),
                                 "gemini-2.5-pro-tts", "gemini-2.5-flash-tts"] if m]

# Grundton fuer Kindervideos; einzelne Saetze koennen eine eigene Anweisung bekommen.
KIDS_STYLE = ("Du bist eine liebevolle, fröhliche Erzieherin und sprichst mit Kleinkindern "
              "von zwei bis vier Jahren. Sprich warm, herzlich und begeistert, mit einem "
              "Lächeln in der Stimme, lebendiger Betonung und deutlicher Aussprache. "
              "Sprich ruhig und etwas langsamer als normal.")


# ---------------------------------------------------------------------------
# Sprecher
# ---------------------------------------------------------------------------

def _download(url: str, dest: Path):
    print(f"Lade Stimme herunter: {url}")
    data = urllib.request.urlopen(url).read()
    mode = "r:bz2" if url.endswith(".bz2") else "r:gz"
    with tarfile.open(fileobj=io.BytesIO(data), mode=mode) as tar:
        tar.extractall(dest, filter="data")


class Narrator:
    """Spricht Saetze und liefert sie als Mono-Float-Array mit SR Hz."""

    def __init__(self, cache_dir: Path, voice: str = "css10", speed: float | None = None):
        self.cache = cache_dir / "tts"
        self.cache.mkdir(parents=True, exist_ok=True)
        self.voice_id = voice
        voices = cache_dir / "voices"
        voices.mkdir(parents=True, exist_ok=True)

        if voice.startswith("google:"):
            self.engine = "google"
            self.google_voice = voice.split(":", 1)[1]
            self.speed = 0.92 if speed is None else speed
        elif voice.startswith("gemini:"):
            self.engine = "gemini"
            self.google_voice = voice.split(":", 1)[1]
            self.speed = 1.0 if speed is None else speed
        else:
            spec = VOICES[voice]
            self.engine = spec["engine"]
            self.speed = spec["speed"] if speed is None else speed
            self.lively = spec.get("lively")
            if self.engine == "kokoro":
                import sherpa_onnx
                d = ensure_kokoro(voices, spec["name"])
                cfg = sherpa_onnx.OfflineTtsConfig(
                    model=sherpa_onnx.OfflineTtsModelConfig(
                        kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(
                            model=str(d / "model.int8.onnx"), voices=str(d / "voices.bin"),
                            tokens=str(d / "tokens.txt"), data_dir=str(voices / "espeak-ng-data"),
                            lang="de"),
                        num_threads=4),
                    max_num_sentences=1)
                self.kokoro = sherpa_onnx.OfflineTts(cfg)
            elif self.engine == "piper":
                from piper_tts import PiperVoice, SynthesisConfig
                model = voices / spec["name"] / f"{spec['name']}.onnx"
                if not model.exists():
                    _download(PIPER_URL.format(spec["name"]), voices / spec["name"])
                self.piper = PiperVoice.load(str(model))
                self.piper_config = SynthesisConfig(length_scale=1 / self.speed, noise_scale=0.6,
                                                    noise_w_scale=0.7, sentence_silence=0.3)
            else:
                import sherpa_onnx
                d = voices / spec["name"]
                if not d.exists():
                    _download(SHERPA_URL.format(spec["name"]), voices)
                cfg = sherpa_onnx.OfflineTtsConfig(
                    model=sherpa_onnx.OfflineTtsModelConfig(
                        vits=sherpa_onnx.OfflineTtsVitsModelConfig(
                            model=str(d / "model.onnx"), tokens=str(d / "tokens.txt"),
                            length_scale=1 / self.speed),
                        num_threads=4),
                    max_num_sentences=1)
                self.vits = sherpa_onnx.OfflineTts(cfg)
        self.lively = getattr(self, "lively", None)
        self.settings = f"{voice}|{self.speed}|{self.lively}"

    def _synthesize(self, text: str, path: Path, style: str | None = None):
        if self.engine == "gemini":
            prompt = KIDS_STYLE + (" " + style if style else "")
            path.write_bytes(google_tts(text, self.google_voice, self.speed, prompt=prompt,
                                        language="de-DE"))
        elif self.engine == "kokoro":
            a = self.kokoro.generate(text, sid=0, speed=self.speed)
            x = np.array(a.samples, dtype=np.float64)
            if self.lively:
                spread, shift = self.lively
                if style and EXCITED.search(style):
                    # Begeisterte Saetze noch etwas froehlicher und heller
                    spread, shift = spread + 0.15, shift + 0.7
                x = make_lively(x, a.sample_rate, spread, shift)
            _write_wav(path, x, a.sample_rate)
        elif self.engine == "piper":
            with wave.open(str(path), "wb") as wav:
                self.piper.synthesize_wav(text, wav, syn_config=self.piper_config)
        elif self.engine == "vits":
            # Dieses Modell kennt nur Kleinbuchstaben. Es haengt manchmal Gemurmel
            # an das Satzende. Darum mehrere Versuche (auch mit abgesetzten
            # Satzzeichen) und die kuerzeste, also sauberste Version nehmen.
            plain = text.lower()
            spaced = re.sub(r"\s*([!?.,])", r" \1", plain)
            best = None
            for variant in (plain, spaced) * 3:
                a = self.vits.generate(variant, sid=0, speed=1.0)
                if best is None or len(a.samples) < len(best.samples):
                    best = a
            pcm = (np.clip(np.array(best.samples), -1, 1) * 32767).astype("<i2")
            with wave.open(str(path), "wb") as w:
                w.setnchannels(1)
                w.setsampwidth(2)
                w.setframerate(best.sample_rate)
                w.writeframes(pcm.tobytes())
        else:
            path.write_bytes(google_tts(text, self.google_voice, self.speed))

    def say(self, text: str, style: str | None = None) -> np.ndarray:
        """style: zusaetzliche Sprechanweisung fuer diesen Satz (nur Gemini-Stimmen)."""
        if self.engine == "gemini":
            extra = f"|{style}|{KIDS_STYLE}"
        elif self.engine == "kokoro" and self.lively:
            extra = f"|{bool(style and EXCITED.search(style))}"
        else:
            extra = ""
        key = hashlib.sha1(f"{text}|{self.settings}{extra}".encode()).hexdigest()[:16]
        raw = self.cache / f"{key}.wav"
        if not raw.exists():
            self._synthesize(text, raw, style)
        # Auf 44,1 kHz bringen, Rumpeln entfernen, etwas Waerme und Praesenz
        out = subprocess.run(
            ["ffmpeg", "-v", "error", "-i", str(raw), "-af",
             "highpass=f=90,equalizer=f=250:t=q:w=1:g=1.5,equalizer=f=3500:t=q:w=1.2:g=2.5,"
             "aresample=44100", "-f", "f32le", "-ac", "1", "-"],
            check=True, capture_output=True,
        ).stdout
        audio = np.frombuffer(out, dtype=np.float32).copy()
        audio = trim_silence(audio)
        rms = np.sqrt(np.mean(audio[np.abs(audio) > 0.02] ** 2) + 1e-9)
        audio *= 0.16 / rms
        return audio


def _write_wav(path: Path, x: np.ndarray, sr: int):
    pcm = (np.clip(x, -1, 1) * 32767).astype("<i2")
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(sr)
        w.writeframes(pcm.tobytes())


def ensure_kokoro(voices: Path, name: str) -> Path:
    """Laedt die Kokoro-Stimme Victoria und die Aussprache-Daten von GitHub."""
    d = voices / name
    if not (d / "model.int8.onnx").exists():
        d.mkdir(parents=True, exist_ok=True)
        print("Lade Stimme Victoria herunter ...")
        for f in ("model.int8.onnx", "voices.bin"):
            (d / f).write_bytes(urllib.request.urlopen(f"{KOKORO_VICTORIA}/releases/latest/download/{f}").read())
        raw = KOKORO_VICTORIA.replace("github.com", "raw.githubusercontent.com") + "/main/"
        for f in ("tokens.txt", "LICENSE", "NOTICE"):
            (d / f).write_bytes(urllib.request.urlopen(raw + f).read())
    tokens = (d / "tokens.txt").read_text(encoding="utf-8")
    if "\nʏ " not in tokens:
        # Das kurze ue (wie in "Tschuess") fehlt im Vokabular: wie langes ue behandeln
        y = next(line.split()[1] for line in tokens.splitlines() if line.startswith("y "))
        (d / "tokens.txt").write_text(tokens.rstrip("\n") + f"\nʏ {y}\n", encoding="utf-8")
    if not (voices / "espeak-ng-data").exists():
        _download(SHERPA_URL.format("espeak-ng-data"), voices)
    return d


def make_lively(x: np.ndarray, sr: int, spread: float = 1.45, shift_semitones: float = 0.5) -> np.ndarray:
    """Macht die Satzmelodie lebendiger, wie Erwachsene mit Kleinkindern sprechen.

    Die Tonhoehenkurve wird um ihren Mittelwert gespreizt (spread) und leicht
    angehoben. Umsetzung mit Praat (PSOLA), damit die Stimmfarbe erhalten bleibt.
    """
    import parselmouth
    from parselmouth.praat import call

    snd = parselmouth.Sound(x, sampling_frequency=sr)
    pitch = snd.to_pitch(time_step=0.01, pitch_floor=110, pitch_ceiling=550)
    f0 = pitch.selected_array["frequency"]
    f0 = f0[f0 > 0]
    if len(f0) < 5:
        return x
    med = float(np.median(f0))
    target = med * 2 ** (shift_semitones / 12)
    lo, hi = med * 0.62, med * 1.85
    manip = call(snd, "To Manipulation", 0.01, 110, 550)
    tier = call(manip, "Extract pitch tier")
    call(tier, "Formula", f"min(max({target} * (self / {med}) ^ {spread}, {lo}), {hi})")
    call([tier, manip], "Replace pitch tier")
    out = call(manip, "Get resynthesis (overlap-add)")
    return np.asarray(out.values[0], dtype=np.float64)


def pitch_stats(x: np.ndarray, sr: int) -> tuple[float, float]:
    """Median-Tonhoehe (Hz) und Spannweite 10-90 % in Halbtoenen (Praat)."""
    import parselmouth
    p = parselmouth.Sound(np.asarray(x, dtype=np.float64), sampling_frequency=sr).to_pitch(
        time_step=0.01, pitch_floor=110, pitch_ceiling=550)
    f0 = p.selected_array["frequency"]
    f0 = f0[f0 > 0]
    st = 12 * np.log2(f0 / np.median(f0))
    return float(np.median(f0)), float(np.percentile(st, 90) - np.percentile(st, 10))


def google_tts(text: str, voice: str, speed: float = 1.0, prompt: str | None = None,
               language: str | None = None) -> bytes:
    """Google Cloud Text-to-Speech, liefert eine WAV-Datei.

    Mit prompt wird ein Gemini-TTS-Modell genutzt (Betonung per Anweisung).
    Der Schluessel kommt aus GOOGLE_TTS_API_KEY. In der Claude-Cloud-Umgebung setzt
    ihn der Netzwerk-Proxy selbst ein, dann reicht ein Platzhalter.
    """
    lang = language or "-".join(voice.split("-")[:2])
    audio = {"audioEncoding": "LINEAR16", "sampleRateHertz": 24000}
    if speed != 1.0:
        audio["speakingRate"] = speed
    models = GEMINI_TTS_MODELS if prompt else [None]
    last_error = None
    for model in models:
        body = {"input": {"text": text}, "voice": {"languageCode": lang, "name": voice},
                "audioConfig": audio}
        if prompt:
            body["input"]["prompt"] = prompt
            body["voice"]["modelName"] = model
        req = urllib.request.Request(
            GOOGLE_TTS_URL, data=json.dumps(body).encode(), method="POST",
            headers={"Content-Type": "application/json",
                     "X-Goog-Api-Key": os.environ.get("GOOGLE_TTS_API_KEY", "proxy-setzt-den-schluessel")})
        try:
            with urllib.request.urlopen(req, timeout=120) as resp:
                return base64.b64decode(json.load(resp)["audioContent"])
        except urllib.error.HTTPError as e:
            last_error = f"{e.code}: {e.read().decode(errors='replace')[:400]}"
            if e.code not in (400, 404) or "API key" in last_error:
                break
    raise RuntimeError(f"Google Text-to-Speech fehlgeschlagen ({last_error})")


def trim_silence(x: np.ndarray, quiet_db: float = 24.0, pad: float = 0.06) -> np.ndarray:
    """Schneidet Stille, Rauschen und Nachgemurmel am Anfang und Ende ab.

    1. Kommt nach einer echten Pause (>= 0,2 s) am Ende nur noch etwas deutlich
       Leiseres (Atmen, Gemurmel des Sprachmodells), wird es entfernt.
    2. Danach werden leise Abschnitte (quiet_db unter dem lautesten) an den
       Raendern abgeschnitten.
    """
    frame = int(0.02 * SR)
    n = len(x) // frame
    if n == 0:
        return x
    db = 20 * np.log10(np.sqrt(np.mean(x[: n * frame].reshape(n, frame) ** 2, axis=1)) + 1e-9)
    peak = db.max()
    end = n
    silent = db < peak - 45
    i = end - 1
    while i > 0:
        if silent[i]:
            j = i
            while j > 0 and silent[j - 1]:
                j -= 1
            if i - j + 1 >= 10 and j > 0 and db[i + 1:end].size and db[i + 1:end].max() < peak - 12:
                end = j
            i = j - 1
        else:
            i -= 1
    loud = np.where(db[:end] > peak - quiet_db)[0]
    if len(loud) == 0:
        return x
    a = max(0, loud[0] * frame - int(pad * SR))
    b = min(len(x), (loud[-1] + 1) * frame + int(pad * SR))
    y = x[a:b].copy()
    fade = int(0.015 * SR)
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
