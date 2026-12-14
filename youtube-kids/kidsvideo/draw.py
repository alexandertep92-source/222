"""Zeichenhilfen fuer Kindervideos (skia): Farben, Bewegungskurven, Texte,
die Figur "Klecks" und einfache Objekte."""

from __future__ import annotations

import math
from dataclasses import dataclass
from pathlib import Path

import skia

ASSETS = Path(__file__).resolve().parent.parent / "assets"
FONT = skia.Typeface.MakeFromFile(str(ASSETS / "fonts" / "Fredoka-Bold.ttf"))


# ---------------------------------------------------------------------------
# Farben
# ---------------------------------------------------------------------------

def rgb(hexstr: str) -> tuple[int, int, int]:
    h = hexstr.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def mix(a, b, t: float):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def col(c, alpha: float = 1.0) -> int:
    return skia.Color(c[0], c[1], c[2], int(max(0, min(1, alpha)) * 255))


WHITE = (255, 255, 255)
BLACK = (0, 0, 0)
INK = rgb("#3B2A3A")         # Augen, Mund
CREAM = rgb("#FFF7EA")
CHEEK = rgb("#FF8FA3")


@dataclass(frozen=True)
class Farbe:
    name: str         # Anzeige ("Rot")
    fill: tuple
    dark: tuple

    @property
    def light(self):
        return mix(self.fill, WHITE, 0.45)


FARBEN = {
    "rot": Farbe("Rot", rgb("#EF3B36"), rgb("#A81E1A")),
    "gelb": Farbe("Gelb", rgb("#FFD43B"), rgb("#C98A00")),
    "blau": Farbe("Blau", rgb("#2F8CF0"), rgb("#1A57A8")),
    "gruen": Farbe("Grün", rgb("#4CBB4C"), rgb("#2A7F2C")),
    "orange": Farbe("Orange", rgb("#FF8F1F"), rgb("#C25A06")),
    "lila": Farbe("Lila", rgb("#9B4DCA"), rgb("#62258C")),
}
PINK = Farbe("Pink", rgb("#FF7EB6"), rgb("#C2407A"))


def mix_farbe(a: Farbe, b: Farbe, t: float) -> Farbe:
    return Farbe(b.name if t > 0.5 else a.name, mix(a.fill, b.fill, t), mix(a.dark, b.dark, t))


# ---------------------------------------------------------------------------
# Bewegungskurven
# ---------------------------------------------------------------------------

def clamp01(x: float) -> float:
    return 0.0 if x < 0 else 1.0 if x > 1 else x


def lerp(a: float, b: float, t: float) -> float:
    return a + (b - a) * t


def ease_in_out(t: float) -> float:
    t = clamp01(t)
    return t * t * (3 - 2 * t)


def ease_out_cubic(t: float) -> float:
    t = clamp01(t)
    return 1 - (1 - t) ** 3


def ease_out_back(t: float, s: float = 2.2) -> float:
    t = clamp01(t)
    t -= 1
    return t * t * ((s + 1) * t + s) + 1


def pop(t: float, start: float, dur: float = 0.45) -> float:
    """Skalierung 0 -> 1 mit Ueberschwingen, ab Zeitpunkt start."""
    if t <= start:
        return 0.0
    return max(0.0, ease_out_back((t - start) / dur))


def fade(t: float, start: float, dur: float = 0.3) -> float:
    return clamp01((t - start) / dur)


def hop(t: float, start: float, dur: float = 0.55, height: float = 1.0) -> float:
    """Ein Huepfer: 0 -> 1 -> 0 (Parabel)."""
    x = (t - start) / dur
    if x <= 0 or x >= 1:
        return 0.0
    return height * 4 * x * (1 - x)


def squash_for_hop(t: float, start: float, dur: float = 0.55) -> float:
    """Stauchen kurz vor dem Absprung und nach der Landung."""
    x = (t - start) / dur
    if -0.18 < x < 0:
        return 0.12 * math.sin((x + 0.18) / 0.18 * math.pi)
    if 1 < x < 1.3:
        return 0.14 * math.sin((x - 1) / 0.3 * math.pi) * (1 - (x - 1) / 0.3)
    if 0 <= x <= 1:
        return -0.08 * math.sin(x * math.pi)
    return 0.0


# ---------------------------------------------------------------------------
# Grundformen
# ---------------------------------------------------------------------------

def paint_fill(c, alpha: float = 1.0) -> skia.Paint:
    return skia.Paint(Color=col(c, alpha), AntiAlias=True)


def paint_stroke(c, width: float, alpha: float = 1.0) -> skia.Paint:
    return skia.Paint(Color=col(c, alpha), AntiAlias=True, Style=skia.Paint.kStroke_Style,
                      StrokeWidth=width, StrokeCap=skia.Paint.kRound_Cap,
                      StrokeJoin=skia.Paint.kRound_Join)


def paint_radial(cx, cy, r, colors, positions=None, alpha: float = 1.0) -> skia.Paint:
    shader = skia.GradientShader.MakeRadial(
        skia.Point(cx, cy), r, [col(c, alpha) for c in colors], positions)
    return skia.Paint(Shader=shader, AntiAlias=True)


def paint_linear(x0, y0, x1, y1, colors, positions=None) -> skia.Paint:
    shader = skia.GradientShader.MakeLinear(
        [skia.Point(x0, y0), skia.Point(x1, y1)], [col(c) for c in colors], positions)
    return skia.Paint(Shader=shader, AntiAlias=True)


def shaded(path: skia.Path, canvas: skia.Canvas, farbe: Farbe, bounds_r: float,
           cx: float = 0, cy: float = 0, outline: float = 5, alpha: float = 1.0):
    """Fuellt einen Pfad mit Licht von oben links und dunklem Rand."""
    p = paint_radial(cx - bounds_r * 0.35, cy - bounds_r * 0.45, bounds_r * 1.7,
                     [mix(farbe.fill, WHITE, 0.4), farbe.fill, mix(farbe.fill, farbe.dark, 0.45)],
                     [0.0, 0.5, 1.0], alpha)
    canvas.drawPath(path, p)
    if outline:
        canvas.drawPath(path, paint_stroke(farbe.dark, outline, alpha))


def highlight(canvas, x, y, rx, ry, rot=-30, alpha=0.55):
    canvas.save()
    canvas.translate(x, y)
    canvas.rotate(rot)
    canvas.drawOval(skia.Rect(-rx, -ry, rx, ry), paint_fill(WHITE, alpha))
    canvas.restore()


def shadow(canvas, x, y, w, alpha=0.13):
    canvas.drawOval(skia.Rect(x - w, y - w * 0.16, x + w, y + w * 0.16), paint_fill(INK, alpha))


def smooth_closed_path(points) -> skia.Path:
    """Glatter geschlossener Pfad durch Punkte (Mittelpunkte als Anker)."""
    n = len(points)
    path = skia.Path()
    mid = lambda a, b: ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
    m0 = mid(points[-1], points[0])
    path.moveTo(*m0)
    for i in range(n):
        p = points[i]
        m = mid(p, points[(i + 1) % n])
        path.quadTo(p[0], p[1], m[0], m[1])
    path.close()
    return path


# ---------------------------------------------------------------------------
# Text
# ---------------------------------------------------------------------------

def text_width(text: str, size: float) -> float:
    return skia.Font(FONT, size).measureText(text)


def draw_text(canvas, text, x, y, size, fill, dark=None, align="center", alpha=1.0,
              letter_fn=None, stroke_ratio=0.06, tracking=0.04):
    """Kinderfreundlicher Text mit dunkler Kontur und weichem Schatten.

    letter_fn(i) -> (dy, scale, alpha, color oder None) fuer Buchstaben-Animation.
    fill darf eine Farbe oder eine Liste von Farben (je Buchstabe) sein.
    Erst alle Schatten und Konturen, dann alle Fuellungen - so ueberdecken
    sich benachbarte Buchstaben nicht.
    """
    if size <= 1:
        return
    font = skia.Font(FONT, size)
    widths = [font.measureText(ch) + size * tracking for ch in text]
    total = sum(widths) - size * tracking
    x0 = x - total / 2 if align == "center" else x
    sw = size * stroke_ratio
    letters = []
    cx = x0
    for i, ch in enumerate(text):
        w = widths[i]
        dy, sc, a, c_over = (0.0, 1.0, 1.0, None) if letter_fn is None else letter_fn(i)
        a *= alpha
        c = c_over or (fill[i % len(fill)] if isinstance(fill, list) else fill)
        d = dark or mix(c, BLACK, 0.45)
        if a > 0.01 and sc > 0.01 and ch != " ":
            letters.append((ch, cx, w - size * tracking, dy, sc, a, c, d))
        cx += w

    def place(ch, lx, w, dy, sc):
        canvas.save()
        canvas.translate(lx + w / 2, y + dy - size * 0.35)
        canvas.scale(sc, sc)
        canvas.translate(-w / 2, size * 0.35)

    for ch, lx, w, dy, sc, a, c, d in letters:
        place(ch, lx, w, dy, sc)
        canvas.drawString(ch, 4, 9, font, paint_stroke(INK, sw * 2, 0.18 * a))
        canvas.restore()
    for ch, lx, w, dy, sc, a, c, d in letters:
        place(ch, lx, w, dy, sc)
        canvas.drawString(ch, 0, 0, font, paint_stroke(d, sw * 2, a))
        canvas.restore()
    for ch, lx, w, dy, sc, a, c, d in letters:
        place(ch, lx, w, dy, sc)
        canvas.drawString(ch, 0, 0, font, paint_fill(c, a))
        canvas.restore()


# ---------------------------------------------------------------------------
# Klecks - das Maskottchen
# ---------------------------------------------------------------------------

def blink_amount(t: float, seed: float = 0.0) -> float:
    """1 = Augen offen, 0 = zu. Blinzelt etwa alle 3 Sekunden."""
    period = 3.1
    x = (t + seed) % period
    if x < 0.14:
        return abs(math.cos(x / 0.14 * math.pi))
    return 1.0


def draw_klecks(canvas, cx, cy, R, farbe: Farbe, t, *, squash=0.0, grin=0.0,
                look=(0.0, 0.0), alpha=1.0, ground=None):
    """Zeichnet Klecks. (cx, cy) = Mittelpunkt, R = Radius.

    squash > 0 staucht (breiter), < 0 streckt. grin 0..1 oeffnet den Mund.
    ground = y-Wert des Bodens fuer den Schatten.
    """
    if R <= 1:
        return
    if ground is not None:
        height = max(0.0, ground - (cy + R))
        shadow(canvas, cx, ground, R * 0.85 * max(0.4, 1 - height / 500), 0.14 * alpha)

    canvas.save()
    bottom = cy + R
    canvas.translate(cx, bottom)
    canvas.scale(1 + squash, 1 - squash)
    canvas.translate(-cx, -bottom)

    pts = []
    for i in range(48):
        a = i / 48 * 2 * math.pi
        r = R * (1 + 0.018 * math.sin(3 * a + t * 2.1) + 0.012 * math.sin(5 * a - t * 2.9))
        # unten etwas flacher, wie ein Tropfen auf dem Boden
        k = 1.0 if math.sin(a) < 0 else 1 - 0.08 * math.sin(a)
        pts.append((cx + math.cos(a) * r, cy + math.sin(a) * r * k))
    body = smooth_closed_path(pts)
    shaded(body, canvas, farbe, R, cx, cy, outline=R * 0.035, alpha=alpha)
    highlight(canvas, cx - R * 0.42, cy - R * 0.5, R * 0.2, R * 0.11, -35, 0.6 * alpha)
    highlight(canvas, cx - R * 0.17, cy - R * 0.7, R * 0.05, R * 0.04, 0, 0.6 * alpha)

    # Wangen
    for s in (-1, 1):
        canvas.drawOval(skia.Rect(cx + s * R * 0.56 - R * 0.13, cy + R * 0.12 - R * 0.07,
                                  cx + s * R * 0.56 + R * 0.13, cy + R * 0.12 + R * 0.07),
                        paint_fill(CHEEK, 0.45 * alpha))

    # Augen
    bl = blink_amount(t, seed=cx * 0.001)
    for s in (-1, 1):
        ex, ey = cx + s * R * 0.3, cy - R * 0.13
        rx, ry = R * 0.16, R * 0.2 * max(bl, 0.08)
        if bl < 0.25:
            p = skia.Path()
            p.moveTo(ex - rx, ey)
            p.quadTo(ex, ey + R * 0.07, ex + rx, ey)
            canvas.drawPath(p, paint_stroke(INK, R * 0.035, alpha))
            continue
        canvas.drawOval(skia.Rect(ex - rx, ey - ry, ex + rx, ey + ry), paint_fill(WHITE, alpha))
        canvas.drawOval(skia.Rect(ex - rx, ey - ry, ex + rx, ey + ry), paint_stroke(INK, R * 0.02, alpha))
        px, py = ex + look[0] * R * 0.06, ey + look[1] * R * 0.07 + R * 0.02
        pr = R * 0.095
        canvas.save()
        canvas.clipRRect(skia.RRect.MakeOval(skia.Rect(ex - rx, ey - ry, ex + rx, ey + ry)), doAntiAlias=True)
        canvas.drawCircle(px, py, pr, paint_fill(INK, alpha))
        canvas.drawCircle(px - pr * 0.35, py - pr * 0.4, pr * 0.38, paint_fill(WHITE, alpha))
        canvas.restore()

    # Mund
    mx, my = cx, cy + R * 0.22
    mw = R * 0.22
    if grin < 0.05:
        p = skia.Path()
        p.moveTo(mx - mw, my)
        p.quadTo(mx, my + R * 0.16, mx + mw, my)
        canvas.drawPath(p, paint_stroke(INK, R * 0.035, alpha))
    else:
        depth = R * (0.1 + 0.2 * grin)
        w = mw * (1 + 0.25 * grin)
        p = skia.Path()
        p.moveTo(mx - w, my - R * 0.02)
        p.quadTo(mx, my + R * 0.03, mx + w, my - R * 0.02)
        p.quadTo(mx + w * 0.9, my + depth, mx, my + depth)
        p.quadTo(mx - w * 0.9, my + depth, mx - w, my - R * 0.02)
        p.close()
        canvas.drawPath(p, paint_fill(rgb("#6B1F2E"), alpha))
        canvas.save()
        canvas.clipPath(p, doAntiAlias=True)
        canvas.drawOval(skia.Rect(mx - w * 0.5, my + depth * 0.55, mx + w * 0.5, my + depth * 1.4),
                        paint_fill(rgb("#FF6F86"), alpha))
        canvas.restore()
        canvas.drawPath(p, paint_stroke(INK, R * 0.03, alpha))
    canvas.restore()


# ---------------------------------------------------------------------------
# Objekte (in einem Feld von -100..100 entworfen)
# ---------------------------------------------------------------------------

GREEN_LEAF = Farbe("Blatt", rgb("#5DBB4A"), rgb("#2E7D32"))
BROWN = rgb("#7B4A2A")


def _face(canvas, x, y, s, t, alpha=1.0):
    """Kleines Gesicht fuer Objekte."""
    bl = blink_amount(t, seed=x * 0.01 + 1.3)
    for side in (-1, 1):
        ex = x + side * 20 * s
        ry = 9 * s * max(bl, 0.15)
        canvas.drawOval(skia.Rect(ex - 6.5 * s, y - ry, ex + 6.5 * s, y + ry), paint_fill(INK, alpha))
        if bl > 0.5:
            canvas.drawCircle(ex - 2 * s, y - 3.5 * s, 2.4 * s, paint_fill(WHITE, alpha))
        canvas.drawOval(skia.Rect(ex + side * 9 * s - 8 * s, y + 12 * s - 5 * s,
                                  ex + side * 9 * s + 8 * s, y + 12 * s + 5 * s),
                        paint_fill(CHEEK, 0.5 * alpha))
    p = skia.Path()
    p.moveTo(x - 11 * s, y + 15 * s)
    p.quadTo(x, y + 27 * s, x + 11 * s, y + 15 * s)
    canvas.drawPath(p, paint_stroke(INK, 3.5 * s, alpha))


def _apfel(c, t, a):
    rot = FARBEN["rot"]
    body = skia.Path()
    body.moveTo(0, -55)
    body.cubicTo(30, -82, 95, -72, 90, -5)
    body.cubicTo(88, 55, 45, 95, 15, 88)
    body.cubicTo(5, 85, -5, 85, -15, 88)
    body.cubicTo(-45, 95, -88, 55, -90, -5)
    body.cubicTo(-95, -72, -30, -82, 0, -55)
    body.close()
    stem = skia.Path()
    stem.moveTo(0, -52)
    stem.quadTo(3, -80, 12, -98)
    c.drawPath(stem, paint_stroke(BROWN, 9, a))
    shaded(body, c, rot, 95, 0, 5, 5, a)
    leaf = skia.Path()
    leaf.moveTo(8, -74)
    leaf.quadTo(32, -108, 64, -94)
    leaf.quadTo(42, -62, 8, -74)
    leaf.close()
    shaded(leaf, c, GREEN_LEAF, 40, 36, -85, 4, a)
    highlight(c, -48, -22, 13, 26, 20, 0.5 * a)


def _sonne(c, t, a):
    gelb = FARBEN["gelb"]
    rays = rgb("#FFB020")
    c.save()
    c.rotate(t * 18)
    for i in range(12):
        ang = i / 12 * 2 * math.pi
        p = skia.Path()
        for (r, da) in [(64, -0.16), (100, 0.0), (64, 0.16)]:
            x, y = math.cos(ang + da) * r, math.sin(ang + da) * r
            if da == -0.16:
                p.moveTo(x, y)
            else:
                p.lineTo(x, y)
        p.close()
        c.drawPath(p, paint_fill(rays, a))
        c.drawPath(p, paint_stroke(gelb.dark, 4, a))
    c.restore()
    body = skia.Path()
    body.addCircle(0, 0, 64)
    shaded(body, c, gelb, 64, 0, 0, 5, a)
    highlight(c, -30, -30, 9, 15, -40, 0.6 * a)
    _face(c, 0, -2, 1.1, t, a)


def _tropfen(c, t, a):
    blau = FARBEN["blau"]
    p = skia.Path()
    p.moveTo(0, -98)
    p.cubicTo(15, -62, 72, -12, 72, 30)
    p.cubicTo(72, 72, 39, 100, 0, 100)
    p.cubicTo(-39, 100, -72, 72, -72, 30)
    p.cubicTo(-72, -12, -15, -62, 0, -98)
    p.close()
    shaded(p, c, blau, 85, 0, 20, 5, a)
    highlight(c, -36, 18, 10, 24, 20, 0.6 * a)
    _face(c, 0, 40, 1.05, t, a)


def _blatt(c, t, a):
    c.save()
    c.rotate(-28 + 4 * math.sin(t * 2.0))
    stem = skia.Path()
    stem.moveTo(0, 90)
    stem.lineTo(0, 122)
    c.drawPath(stem, paint_stroke(GREEN_LEAF.dark, 8, a))
    p = skia.Path()
    p.moveTo(0, -98)
    p.cubicTo(66, -62, 74, 40, 0, 96)
    p.cubicTo(-74, 40, -66, -62, 0, -98)
    p.close()
    shaded(p, c, FARBEN["gruen"], 90, 0, 0, 5, a)
    vein = paint_stroke(FARBEN["gruen"].dark, 4, 0.8 * a)
    mid = skia.Path()
    mid.moveTo(0, -78)
    mid.lineTo(0, 94)
    c.drawPath(mid, paint_stroke(FARBEN["gruen"].dark, 5, a))
    for y in (-48, -12, 24, 58):
        for s in (-1, 1):
            v = skia.Path()
            v.moveTo(0, y)
            v.quadTo(s * 22, y - 10, s * 40, y - 28)
            c.drawPath(v, vein)
    highlight(c, -28, -30, 8, 22, 15, 0.45 * a)
    c.restore()


def _karotte(c, t, a):
    c.save()
    c.rotate(22)
    for (dx, tip, bend) in [(-20, (-42, -128), -18), (0, (2, -142), 0), (20, (44, -126), 18)]:
        lf = skia.Path()
        lf.moveTo(dx * 0.4, -60)
        lf.quadTo(dx - 26 + bend, -96, tip[0], tip[1])
        lf.quadTo(dx + 14 + bend, -96, dx * 0.4 + 8, -60)
        lf.close()
        shaded(lf, c, GREEN_LEAF, 50, dx, -95, 4, a)
    p = skia.Path()
    p.moveTo(-42, -55)
    p.cubicTo(-40, -76, 40, -76, 42, -55)
    p.cubicTo(36, 0, 12, 70, 3, 98)
    p.quadTo(0, 104, -3, 98)
    p.cubicTo(-12, 70, -36, 0, -42, -55)
    p.close()
    shaded(p, c, FARBEN["orange"], 80, 0, 0, 5, a)
    lines = paint_stroke(FARBEN["orange"].dark, 4, 0.8 * a)
    for (x0, x1, y) in [(-30, -10, -28), (8, 26, 4), (-18, -4, 38), (2, 12, 66)]:
        l = skia.Path()
        l.moveTo(x0, y)
        l.quadTo((x0 + x1) / 2, y + 4, x1, y)
        c.drawPath(l, lines)
    highlight(c, -22, -40, 7, 18, 10, 0.5 * a)
    c.restore()


def _trauben(c, t, a):
    lila = FARBEN["lila"]
    stem = skia.Path()
    stem.moveTo(0, -46)
    stem.quadTo(2, -80, 14, -98)
    c.drawPath(stem, paint_stroke(BROWN, 8, a))
    leaf = skia.Path()
    leaf.moveTo(6, -76)
    leaf.quadTo(40, -112, 76, -88)
    leaf.quadTo(48, -54, 6, -76)
    leaf.close()
    shaded(leaf, c, GREEN_LEAF, 40, 40, -85, 4, a)
    rows = [(-30, [-60, -20, 20, 60]), (6, [-40, 0, 40]), (42, [-20, 20]), (78, [0])]
    for y, xs in reversed(rows):
        for x in xs:
            g = skia.Path()
            g.addCircle(x, y, 25)
            shaded(g, c, lila, 25, x, y, 4, a)
            highlight(c, x - 9, y - 10, 5, 8, -30, 0.55 * a)


OBJEKTE = {
    "apfel": _apfel,
    "sonne": _sonne,
    "tropfen": _tropfen,
    "blatt": _blatt,
    "karotte": _karotte,
    "trauben": _trauben,
}


def draw_object(canvas, kind: str, cx: float, cy: float, size: float, t: float,
                alpha: float = 1.0, rotation: float = 0.0):
    """size = halbe Breite in Pixeln (Objekt ist fuer -100..100 entworfen)."""
    if size <= 0.5 or alpha <= 0.01:
        return
    canvas.save()
    canvas.translate(cx, cy)
    canvas.rotate(rotation)
    canvas.scale(size / 100, size / 100)
    OBJEKTE[kind](canvas, t, alpha)
    canvas.restore()


# ---------------------------------------------------------------------------
# Effekte
# ---------------------------------------------------------------------------

def star_path(cx, cy, r_out, r_in, points=5, rot=-90) -> skia.Path:
    p = skia.Path()
    for i in range(points * 2):
        r = r_out if i % 2 == 0 else r_in
        a = math.radians(rot + i * 180 / points)
        x, y = cx + math.cos(a) * r, cy + math.sin(a) * r
        if i == 0:
            p.moveTo(x, y)
        else:
            p.lineTo(x, y)
    p.close()
    return p


def star_burst(canvas, cx, cy, t_local, colors, n=10, dist=260, size=26):
    """Sterne fliegen von (cx, cy) nach aussen. t_local in Sekunden ab Start."""
    if t_local < 0 or t_local > 1.2:
        return
    k = ease_out_cubic(t_local / 0.9)
    a = 1 - clamp01((t_local - 0.6) / 0.6)
    for i in range(n):
        ang = i / n * 2 * math.pi + 0.3
        d = dist * k
        x, y = cx + math.cos(ang) * d, cy + math.sin(ang) * d
        c = colors[i % len(colors)]
        s = size * (0.6 + 0.4 * math.sin(i * 1.7) ** 2)
        canvas.drawPath(star_path(x, y, s, s * 0.45, rot=-90 + t_local * 200), paint_fill(c, a))


def sparkles(canvas, cx, cy, t_local, radius=220, n=8):
    """Glitzer um Klecks beim Farbwechsel."""
    if t_local < 0 or t_local > 0.9:
        return
    for i in range(n):
        ph = clamp01((t_local - i * 0.04) / 0.5)
        if ph <= 0 or ph >= 1:
            continue
        ang = i / n * 2 * math.pi + i
        d = radius * (0.85 + 0.35 * ph)
        x, y = cx + math.cos(ang) * d, cy + math.sin(ang) * d
        s = 22 * math.sin(ph * math.pi)
        canvas.drawPath(star_path(x, y, s, s * 0.35, points=4, rot=ph * 90), paint_fill(WHITE, 0.95))
        canvas.drawPath(star_path(x, y, s, s * 0.35, points=4, rot=ph * 90),
                        paint_stroke(rgb("#FFC93C"), 2.5, 0.9))
