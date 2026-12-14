"""Folge 1: Farben lernen mit Klecks (fuer 2-4 Jahre).

Aufruf (im Ordner youtube-kids):
    python3 videos/farben_lernen.py            # ganzes Video + Vorschaubild (eigene Aufnahme, falls vorhanden)
    python3 videos/farben_lernen.py --stills   # nur Standbilder zur Kontrolle
    python3 videos/farben_lernen.py --stimme victoria   # Computerstimme statt Aufnahme
    python3 videos/farben_lernen.py --stimme google:de-DE-Chirp3-HD-Aoede
    python3 videos/farben_lernen.py --aufnahme meine-aufnahme.m4a   # eigene Stimme
"""

from __future__ import annotations

import math
import random
import sys
from pathlib import Path

import skia

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from kidsvideo import audio as A  # noqa: E402
from kidsvideo.draw import (  # noqa: E402
    CREAM, FARBEN, INK, PINK, WHITE, Farbe, clamp01, col, draw_klecks, draw_object, draw_text,
    ease_out_back, ease_out_cubic, fade, hop, mix, paint_fill, paint_linear, paint_stroke, pop,
    rgb, shadow, sparkles, squash_for_hop, star_burst,
)
from kidsvideo.render import Video  # noqa: E402

OUT = ROOT / "output" / "farben-lernen"
W, H = 1920, 1080
GY = 805                       # Boden
KLECKS = (620, GY - 200, 200)  # x, y, Radius in den Farbszenen
PALETTE = [FARBEN[k] for k in ("rot", "gelb", "blau", "gruen", "orange", "lila")]
TEXT_DARK = rgb("#4A3B5C")

FOLGE = [
    ("rot", "apfel", "Rot wie ein Apfel."),
    ("gelb", "sonne", "Gelb wie die Sonne."),
    ("blau", "tropfen", "Blau wie ein Wassertropfen."),
    ("gruen", "blatt", "Grün wie ein Blatt."),
    ("orange", "karotte", "Orange wie eine Karotte."),
    ("lila", "trauben", "Lila wie Trauben."),
]

QUIZ = [
    ("gelb", ["apfel", "tropfen", "sonne"], 2, "Hier! Die Sonne ist gelb."),
    ("gruen", ["karotte", "blatt", "trauben"], 1, "Hier! Das Blatt ist grün."),
]

# ---------------------------------------------------------------------------
# Hintergrund
# ---------------------------------------------------------------------------

_rng = random.Random(4)
BOKEH = [(_rng.uniform(0, W), _rng.uniform(0, H), _rng.uniform(30, 110), _rng.uniform(12, 30),
          _rng.uniform(0, 6.28), i % 6) for i in range(16)]


def background(c: skia.Canvas, t: float, tint: Farbe | None = None):
    if tint:
        top, bottom = mix(CREAM, tint.fill, 0.26), mix(CREAM, tint.fill, 0.1)
    else:
        top, bottom = rgb("#FFF1F6"), rgb("#EAF6FF")
    c.drawRect(skia.Rect(0, 0, W, H), paint_linear(0, 0, 0, H, [top, bottom]))
    for (x0, y0, r, speed, ph, ci) in BOKEH:
        y = (y0 - t * speed) % (H + 2 * r) - r
        x = x0 + 25 * math.sin(t * 0.4 + ph)
        if tint:
            c.drawCircle(x, y, r, paint_fill(WHITE, 0.33))
        else:
            c.drawCircle(x, y, r, paint_fill(PALETTE[ci].light, 0.35))
    floor = skia.Path()
    floor.moveTo(0, GY + 25)
    floor.quadTo(W / 2, GY - 35, W, GY + 25)
    floor.lineTo(W, H)
    floor.lineTo(0, H)
    floor.close()
    fc = mix(top, tint.fill, 0.22) if tint else rgb("#DFF3D8")
    c.drawPath(floor, paint_fill(fc))
    c.drawPath(floor, paint_stroke(mix(fc, WHITE, 0.5), 6))


def progress_dots(c, index: int, t: float):
    n = len(PALETTE)
    gap = 58
    x0 = W / 2 - gap * (n - 1) / 2
    for i, f in enumerate(PALETTE):
        x = x0 + i * gap
        if i == index:
            r = 22 + 2 * math.sin(t * 5)
            c.drawCircle(x, 70, r + 6, paint_fill(WHITE, 0.95))
            c.drawCircle(x, 70, r, paint_fill(f.fill))
        else:
            c.drawCircle(x, 70, 15, paint_fill(f.fill, 1.0 if i < index else 0.3))


# ---------------------------------------------------------------------------
# Szenen
# ---------------------------------------------------------------------------

def draw_intro(c, t, s):
    background(c, t)
    m = s.m
    title = "Farben lernen!"
    fills, k = [], 0
    for ch in title:
        fills.append(PALETTE[k % 6].fill)
        if ch != " ":
            k += 1

    def letters(i):
        start = m["title"] + i * 0.07
        sc = pop(t, start, 0.45)
        wave = 12 * math.sin(t * 3.2 - i * 0.55) * clamp01(t - start - 0.5)
        return -wave - (1 - ease_out_cubic((t - start) / 0.4)) * 120, sc, 1.0 if sc > 0 else 0, None

    draw_text(c, title, W / 2, 290, 165, fills, letter_fn=letters)

    # Klecks wechselt die Farbe
    farbe = PINK
    c0, c1 = m["cycle"]
    if c0 <= t < c1:
        farbe = PALETTE[int((t - c0) / 0.3) % 6]
    R = 185 * pop(t, m["klecks"], 0.5)
    jump = hop(t, m["klecks"] + 0.6, 0.55, 70) + hop(t, c1 + 0.2, 0.55, 60)
    sq = squash_for_hop(t, m["klecks"] + 0.6) + squash_for_hop(t, c1 + 0.2)
    cx, cy = 960, GY - 185 - jump
    grin = 1.0 if (m["klecks"] < t < m["klecks"] + 1.6) or (c0 <= t < c1 + 1.0) else 0.0
    draw_klecks(c, cx, cy, R, farbe, t, squash=sq, grin=grin, ground=GY)
    if c0 <= t < c1:
        sparkles(c, cx, cy, ((t - c0) % 0.3) * 2.5, radius=R * 1.15, n=6)


def draw_color(c, t, s):
    m = s.m
    farbe: Farbe = m["farbe"]
    background(c, t, farbe)
    progress_dots(c, m["index"], t)

    # Klecks
    kx, ky, R = KLECKS
    jump = hop(t, 0.45, 0.55, 80) + hop(t, m["end_hop"], 0.5, 55)
    sq = squash_for_hop(t, 0.45) + squash_for_hop(t, m["end_hop"], 0.5)
    look = (ease_out_cubic((t - m["obj"]) / 0.4), 0.1) if t > m["obj"] else (0.0, 0.0)
    grin = 1.0 if (0.3 < t < 1.6) or (m["word"] < t < m["word"] + 1.4) or t > m["end_hop"] else 0.0
    draw_klecks(c, kx, ky - jump, R, farbe, t, squash=sq, grin=grin, look=look, ground=GY)
    sparkles(c, kx, ky, t - 0.15, radius=R * 1.2)

    # Objekt
    p = pop(t, m["obj"], 0.5)
    ox, oy = 1330, 515 + 10 * math.sin(t * 2.2) - hop(t, m["end_hop"] + 0.25, 0.5, 45)
    if p > 0:
        shadow(c, ox, GY, 120 * min(p, 1.0), 0.12)
        draw_object(c, m["objekt"], ox, oy, 175 * p, t)

    # Farbwort
    b0 = m["b"][0]
    word = farbe.name

    def letters(i):
        start = m["word"] + i * 0.06
        sc = pop(t, start, 0.45) * (1 + 0.12 * hop(t, b0 + i * 0.05, 0.35))
        return -hop(t, b0 + i * 0.05, 0.35, 30), sc, 1.0 if sc > 0 else 0, None

    draw_text(c, word, W / 2, 1000, 185, farbe.fill, dark=farbe.dark, letter_fn=letters)


def card(c, x, y, size, scale, alpha, border, border_w):
    if scale <= 0.01 or alpha <= 0.01:
        return
    half = size / 2 * scale
    rect = skia.Rect(x - half, y - half, x + half, y + half)
    shadow_rect = skia.Rect(x - half + 8, y - half + 14, x + half + 8, y + half + 14)
    c.drawRRect(skia.RRect.MakeRectXY(shadow_rect, 50 * scale, 50 * scale), paint_fill(INK, 0.12 * alpha))
    c.drawRRect(skia.RRect.MakeRectXY(rect, 50 * scale, 50 * scale), paint_fill(WHITE, alpha))
    c.drawRRect(skia.RRect.MakeRectXY(rect, 50 * scale, 50 * scale), paint_stroke(border, border_w, alpha))


def draw_quiz(c, t, s):
    m = s.m
    background(c, t)
    farbe: Farbe = m["farbe"]
    xs = [520, 960, 1400]
    cy = 545
    reveal = m["reveal"]
    th0, th1 = m["think"]
    for i, (x, kind) in enumerate(zip(xs, m["objekte"])):
        start = m["cards"] + i * 0.15
        k = ease_out_back((t - start) / 0.5) if t > start else 0
        y = cy + (1 - k) * 600
        scale, alpha = 1.0, 1.0 if t > start else 0
        border, bw = rgb("#E7DDEB"), 8
        if th0 <= t < th1 and int((t - th0) / 0.5) % 3 == i:
            scale = 1.06
            border = rgb("#C9B8D6")
        if t >= reveal:
            r = clamp01((t - reveal) / 0.4)
            if i == m["richtig"]:
                scale = 1 + 0.15 * ease_out_back(r)
                border, bw = farbe.fill, 14
            else:
                scale = 1 - 0.1 * r
                alpha = 1 - 0.6 * r
        card(c, x, y, 330, scale, 1.0 if t > start else 0, border, bw)
        draw_object(c, kind, x, y + 6, 118 * scale, t, alpha=alpha)
    rx = xs[m["richtig"]]
    star_burst(c, rx, cy, t - reveal, [farbe.fill, rgb("#FFC93C"), WHITE], n=12, dist=280)

    # Frage oben
    q0 = m["q"][0]
    head = f"Wo ist {farbe.name}?"
    fills = [TEXT_DARK] * len("Wo ist ") + [farbe.fill] * len(farbe.name) + [TEXT_DARK]
    darks = None

    def letters(i):
        start = q0 + i * 0.04
        sc = pop(t, start, 0.4)
        return 0.0, sc, 1.0 if sc > 0 else 0, None

    draw_text(c, head, W / 2, 220, 135, fills, dark=darks, letter_fn=letters)

    # Klecks unten links, schaut zu den Karten
    R = 100
    jump = hop(t, reveal + 0.1, 0.5, 60) + (hop(t, m["raetsel"][0], 0.5, 50) if m.get("raetsel") else 0)
    sq = squash_for_hop(t, reveal + 0.1, 0.5)
    draw_klecks(c, 190, GY + 60 - R - jump, R, farbe if t >= reveal else PINK, t, squash=sq,
                grin=1.0 if t >= reveal else 0.0, look=(1.0, -0.5), ground=GY + 60)
    if m.get("raetsel"):
        r0, r1 = m["raetsel"]
        p = pop(t, r0, 0.5) * (1 - fade(t, m["q"][0], 0.3))
        if p > 0.01:
            draw_text(c, "?", 190 + 10 * math.sin(t * 3), GY - 150, 150 * p, rgb("#FF7EB6"))


CONFETTI = [(_rng.uniform(0, W), _rng.uniform(0, 1.6), _rng.uniform(160, 320), _rng.uniform(-3, 3),
             _rng.uniform(10, 18), i % 6, _rng.random() < 0.5) for i in range(90)]


def draw_outro(c, t, s):
    m = s.m
    background(c, t)
    for (x0, delay, speed, spin, size, ci, rect) in CONFETTI:
        tt = t - 0.4 - delay
        if tt < 0:
            continue
        y = -40 + tt * speed
        if y > H + 40:
            continue
        x = x0 + 40 * math.sin(tt * 2 + delay * 5)
        p = paint_fill(PALETTE[ci].fill, 0.9)
        c.save()
        c.translate(x, y)
        c.rotate(math.degrees(tt * spin))
        if rect:
            c.scale(1, abs(math.cos(tt * 4 + delay)) + 0.2)
            c.drawRect(skia.Rect(-size / 2, -size / 3, size / 2, size / 3), p)
        else:
            c.drawCircle(0, 0, size / 2.5, p)
        c.restore()

    title = "Super gemacht!"
    fills, k = [], 0
    for ch in title:
        fills.append(PALETTE[k % 6].fill)
        if ch != " ":
            k += 1

    def letters(i):
        start = 0.5 + i * 0.05
        sc = pop(t, start, 0.45)
        return 12 * math.sin(t * 3.5 - i * 0.6), sc, 1.0 if sc > 0 else 0, None

    draw_text(c, title, W / 2, 270, 160, fills, letter_fn=letters)

    # Klecks huepft und wechselt bei jeder Landung die Farbe
    period = 0.95
    n = int(max(0.0, t - 0.6) / period)
    start = 0.6 + n * period
    farbe = PALETTE[n % 6] if t > 0.6 else PINK
    R = 175
    jump = hop(t, start, 0.6, 90)
    sq = squash_for_hop(t, start, 0.6) + squash_for_hop(t, start - period, 0.6)
    draw_klecks(c, 960, GY - R - jump, R, farbe, t, squash=sq, grin=1.0, ground=GY)

    p = pop(t, m["tschuess"], 0.5)
    if p > 0:
        draw_text(c, "Tschüss!", W / 2, 1005, 150 * p, rgb("#FF7EB6"), dark=rgb("#C2407A"))


# ---------------------------------------------------------------------------
# Ablauf
# ---------------------------------------------------------------------------

STIMME = "victoria"
AUFNAHME = ROOT / "aufnahmen" / "farben-lernen_2026-12-14.m4a"  # eigene Stimme (Vorrang vor STIMME)


def build(stimme: str = STIMME, narrator=None) -> Video:
    narrator = narrator or A.Narrator(ROOT / ".cache", voice=stimme)
    v = Video(narrator, W, H, 30)
    pop_s, sparkle_s, ding_s, tada_s = A.sfx_pop(), A.sfx_sparkle(), A.sfx_ding(), A.sfx_tada()

    # Begruessung
    s = v.scene(draw_intro)
    s.m["title"] = 0.3
    s.fx(sparkle_s, 0.3, 0.3)
    s.m["klecks"] = 1.3
    s.fx(pop_s, 1.3, 0.45)
    a = s.say("Hallo! Das ist Klecks.", 1.8, style="Begrüße die Kinder strahlend und herzlich.")
    b = s.say("Klecks kann seine Farbe ändern.", a[1] + 0.45, style="Staunend und geheimnisvoll, als würdest du ein kleines Wunder verraten.")
    s.m["cycle"] = (b[0] + 0.4, b[0] + 0.4 + 0.3 * 12)
    for i in range(12):
        s.fx(pop_s, b[0] + 0.4 + 0.3 * i, 0.12, pan=0.3 if i % 2 else -0.3)
    c = s.say("Lass uns zusammen Farben lernen!", s.m["cycle"][1] + 0.3, style="Voller Vorfreude und einladend.")
    s.end(c[1] + 0.9)

    # Die sechs Farben
    for i, (key, objekt, satz) in enumerate(FOLGE):
        farbe = FARBEN[key]
        s = v.scene(draw_color, wipe_from=KLECKS[:2])
        s.m.update(farbe=farbe, objekt=objekt, index=i)
        s.fx(sparkle_s, 0.1, 0.32)
        a = s.say(f"Das ist {farbe.name}!", 0.8, style="Fröhlich und deutlich, betone das Farbwort.")
        s.m["word"] = max(a[0] + 0.35, a[1] - 0.5)
        s.fx(pop_s, s.m["word"], 0.4)
        b = s.say(satz, a[1] + 0.6, style="Freundlich erklärend, mit einem Lächeln.")
        s.m["b"] = b
        s.m["obj"] = max(b[0] + 0.25, b[1] - 0.8)
        s.fx(pop_s, s.m["obj"], 0.4, pan=0.4)
        s.m["end_hop"] = b[1] + 0.25
        s.end(b[1] + 1.25)

    # Raetsel
    for qi, (key, objekte, richtig, antwort) in enumerate(QUIZ):
        farbe = FARBEN[key]
        s = v.scene(draw_quiz)
        s.m.update(farbe=farbe, objekte=objekte, richtig=richtig)
        t0 = 0.7
        if qi == 0:
            r = s.say("Jetzt kommt ein Rätsel!", 0.75, style="Spannend und verschmitzt, mit leiser Vorfreude.")
            s.m["raetsel"] = (0.6, r[1])
            s.fx(pop_s, 0.6, 0.3)
            t0 = r[1] + 0.4
        s.m["cards"] = t0
        for i in range(3):
            s.fx(pop_s, t0 + 0.1 + i * 0.15, 0.25, pan=(i - 1) * 0.5)
        q = s.say(f"Wo ist {farbe.name}?", t0 + 0.8, style="Neugierig fragend, lade die Kinder zum Suchen ein.")
        s.m["q"] = q
        th0, th1 = q[1] + 0.2, q[1] + 3.4
        s.m["think"] = (th0, th1)
        k = 0
        tt = th0
        while tt < th1 - 0.1:
            s.fx(A.sfx_tick(k % 2 == 0), tt, 0.3, pan=(k % 3 - 1) * 0.5)
            tt += 0.5
            k += 1
        s.m["reveal"] = th1
        s.fx(ding_s, th1, 0.5)
        r = s.say(antwort, th1 + 0.5, style="Begeistert und stolz, als hätte das Kind es gerade gefunden.")
        s.end(r[1] + 1.3)

    # Abschied
    s = v.scene(draw_outro)
    s.fx(tada_s, 0.4, 0.5)
    a = s.say("Super gemacht! Jetzt kennst du die Farben.", 0.9, style="Sehr stolz und begeistert lobend.")
    b = s.say("Tschüss, bis bald!", a[1] + 0.5, style="Liebevoll und herzlich zum Abschied winkend.")
    s.m["tschuess"] = b[0] + 0.2
    s.fx(pop_s, s.m["tschuess"], 0.35)
    s.end(b[1] + 2.0)
    return v


# ---------------------------------------------------------------------------
# Vorschaubild 1280x720
# ---------------------------------------------------------------------------

def thumbnail(path: Path):
    TW, TH = 1280, 720
    surface = skia.Surface(TW, TH)
    c = surface.getCanvas()
    c.drawRect(skia.Rect(0, 0, TW, TH), paint_linear(0, 0, TW, TH, [rgb("#FFE9F3"), rgb("#E3F3FF")]))
    # Farbstrahlen von rechts
    for i, f in enumerate(PALETTE):
        p = skia.Path()
        a0 = math.radians(150 + i * 30)
        a1 = math.radians(150 + i * 30 + 15)
        p.moveTo(960, 420)
        p.lineTo(960 + math.cos(a0) * 1600, 420 + math.sin(a0) * 1600)
        p.lineTo(960 + math.cos(a1) * 1600, 420 + math.sin(a1) * 1600)
        p.close()
        c.drawPath(p, paint_fill(f.light, 0.35))
    floor = skia.Path()
    floor.moveTo(0, 640)
    floor.quadTo(TW / 2, 600, TW, 640)
    floor.lineTo(TW, TH)
    floor.lineTo(0, TH)
    floor.close()
    c.drawPath(floor, paint_fill(rgb("#DFF3D8")))

    fills = [f.fill for f in PALETTE]
    draw_text(c, "FARBEN", 345, 250, 150, fills, stroke_ratio=0.075)
    draw_text(c, "LERNEN!", 345, 420, 150, fills[3:] + fills[:3], stroke_ratio=0.075)
    for i, f in enumerate(PALETTE):
        x = 345 + (i - 2.5) * 80
        c.drawCircle(x, 520, 30, paint_fill(WHITE))
        c.drawCircle(x, 520, 24, paint_fill(f.fill))

    draw_klecks(c, 950, 440, 190, FARBEN["blau"], 0.5, grin=1.0, look=(-0.3, 0.2), ground=640)
    draw_object(c, "apfel", 1150, 150, 80, 0.3, rotation=-12)
    draw_object(c, "sonne", 760, 130, 75, 0.3)
    draw_object(c, "trauben", 1185, 560, 70, 0.3, rotation=10)
    draw_object(c, "blatt", 700, 590, 60, 0.3)
    surface.makeImageSnapshot().save(str(path), skia.kPNG)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    paths = []
    if "--aufnahme" in sys.argv:
        paths = [Path(a) for a in sys.argv[sys.argv.index("--aufnahme") + 1:] if not a.startswith("--")]
    elif "--stimme" not in sys.argv and AUFNAHME.exists():
        paths = [AUFNAHME]
    if paths:
        # Eigene Aufnahme(n): alle Saetze der Reihe nach
        from kidsvideo.aufnahme import LineCollector, RecordedNarrator
        probe = LineCollector()
        build(narrator=probe)
        print(f"Eigene Aufnahme: {', '.join(p.name for p in paths)} ({len(probe.lines)} Saetze erwartet)")
        v = build(narrator=RecordedNarrator(paths, probe.lines))
    else:
        stimme = sys.argv[sys.argv.index("--stimme") + 1] if "--stimme" in sys.argv else STIMME
        print(f"Stimme: {stimme}")
        v = build(stimme)
    print(f"Laenge: {v.duration:.1f} Sekunden")
    if "--stills" in sys.argv:
        stills = OUT / "stills"
        stills.mkdir(exist_ok=True)
        times = [3.2, 7.0]
        for sc in v.scenes[1:]:
            times.append(sc.start + sc.duration - 0.3)
        times += [v.scenes[1].start + 0.3]
        times += [v.scenes[-2].start + v.scenes[-2].m["think"][0] + 0.6]
        times += [v.scenes[-1].start + 3.0]
        for i, t in enumerate(times):
            v.still(t, stills / f"still_{i:02d}_{t:05.1f}s.png")
        thumbnail(stills / "thumbnail.png")
        for t, text in v.script:
            print(f"{t:6.2f}s  {text}")
        return
    thumbnail(OUT / "thumbnail.png")
    music = A.make_music(v.duration + 1)
    # Fassung mit eigener Stimme getrennt ablegen (per .gitignore nicht im oeffentlichen Repository)
    v.render(OUT / ("farben-lernen_eigene-stimme.mp4" if paths else "farben-lernen.mp4"), music)
    with open(OUT / "sprechertext.txt", "w") as f:
        for t, text in v.script:
            m, sec = divmod(t, 60)
            f.write(f"{int(m)}:{sec:05.2f}  {text}\n")


if __name__ == "__main__":
    main()
