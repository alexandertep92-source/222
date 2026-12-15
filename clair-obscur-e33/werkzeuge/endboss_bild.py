#!/usr/bin/env python3
"""Erzeugt das Bild "Claude – L'Écrivain Infini" als eigenständige SVG-Datei.

Fan-Konzept im Stil (nicht mit Material) von Clair Obscur: Expedition 33:
Belle Époque, Helldunkel, vergoldeter Rahmen, Leinwand, Monolith, Blütenblätter.

Schriften (SIL Open Font License, Latin-Teilmenge als woff2 von Google Fonts):
  <fonts-ordner>/cinzel.woff2            Cinzel
  <fonts-ordner>/cormorant.woff2         Cormorant Garamond
  <fonts-ordner>/cormorant-italic.woff2  Cormorant Garamond Italic
Die URLs liefert https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500
(jeweils der letzte, "latin"-Block). Die Schriften werden in die SVG eingebettet.

Aufruf:
  python3 endboss_bild.py <fonts-ordner> ../claude-endboss.svg
  node render.js ../claude-endboss.svg ../claude-endboss.png 1.5
"""
import base64
from xml.sax.saxutils import escape as esc
import math
import random
import sys
from pathlib import Path

W, H = 1200, 1600
CX = 600
rnd = random.Random(33)

INK = "#0b0910"
GOLD = "#c9a24a"
GOLD_L = "#f2d98f"
GOLD_D = "#7a5a1e"
CLAUDE = "#d97757"
CRIMSON = "#b3243a"
PAPER = "#efe4cc"
PORCELAIN = "#f6f1e7"


def f(x):
    return f"{x:.1f}"


def font_face(fonts: Path) -> str:
    def b64(name):
        return base64.b64encode((fonts / name).read_bytes()).decode()

    return f"""
@font-face {{ font-family: 'Cinzel'; font-weight: 400 900;
  src: url(data:font/woff2;base64,{b64('cinzel.woff2')}) format('woff2'); }}
@font-face {{ font-family: 'Cormorant'; font-style: normal; font-weight: 300 700;
  src: url(data:font/woff2;base64,{b64('cormorant.woff2')}) format('woff2'); }}
@font-face {{ font-family: 'Cormorant'; font-style: italic; font-weight: 300 700;
  src: url(data:font/woff2;base64,{b64('cormorant-italic.woff2')}) format('woff2'); }}
"""


# ---------------------------------------------------------------- defs
def defs(fonts: Path) -> str:
    return f"""
<defs>
<style>{font_face(fonts)}
  .cz {{ font-family: 'Cinzel', 'DejaVu Serif', serif; }}
  .cg {{ font-family: 'Cormorant', 'DejaVu Serif', serif; }}
</style>
<radialGradient id="skyGlow" cx="50%" cy="36%" r="62%">
  <stop offset="0" stop-color="#ffe2b0" stop-opacity="0.95"/>
  <stop offset="0.18" stop-color="#f0a46e" stop-opacity="0.85"/>
  <stop offset="0.45" stop-color="#8e3b3a" stop-opacity="0.55"/>
  <stop offset="1" stop-color="#140c16" stop-opacity="0"/>
</radialGradient>
<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#07070d"/>
  <stop offset="0.45" stop-color="#151223"/>
  <stop offset="0.8" stop-color="#120a10"/>
  <stop offset="1" stop-color="#050406"/>
</linearGradient>
<linearGradient id="canvasSky" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#1b2a3c"/>
  <stop offset="0.35" stop-color="#5a4a5e"/>
  <stop offset="0.58" stop-color="#e59a62"/>
  <stop offset="0.66" stop-color="#ffd9a0"/>
  <stop offset="0.70" stop-color="#7d4a46"/>
  <stop offset="1" stop-color="#1c1420"/>
</linearGradient>
<linearGradient id="goldFrame" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="{GOLD_L}"/>
  <stop offset="0.25" stop-color="{GOLD}"/>
  <stop offset="0.5" stop-color="{GOLD_D}"/>
  <stop offset="0.7" stop-color="{GOLD}"/>
  <stop offset="1" stop-color="#4a3410"/>
</linearGradient>
<linearGradient id="robe" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#1a1626"/>
  <stop offset="0.6" stop-color="#0f0c16"/>
  <stop offset="1" stop-color="#07060a"/>
</linearGradient>
<linearGradient id="paperGrad" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="{PAPER}"/>
  <stop offset="1" stop-color="#b9a27a"/>
</linearGradient>
<linearGradient id="paperShade" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#000" stop-opacity="0.35"/>
  <stop offset="0.5" stop-color="#000" stop-opacity="0"/>
  <stop offset="1" stop-color="#000" stop-opacity="0.45"/>
</linearGradient>
<linearGradient id="volume" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#000" stop-opacity="0.6"/>
  <stop offset="0.38" stop-color="#000" stop-opacity="0"/>
  <stop offset="0.62" stop-color="#fff" stop-opacity="0.04"/>
  <stop offset="1" stop-color="#000" stop-opacity="0.35"/>
</linearGradient>
<radialGradient id="mask" cx="42%" cy="35%" r="75%">
  <stop offset="0" stop-color="#ffffff"/>
  <stop offset="0.55" stop-color="{PORCELAIN}"/>
  <stop offset="1" stop-color="#b8ad9c"/>
</radialGradient>
<radialGradient id="core" cx="50%" cy="50%" r="50%">
  <stop offset="0" stop-color="#ffffff"/>
  <stop offset="0.25" stop-color="#ffe0c4"/>
  <stop offset="0.6" stop-color="{CLAUDE}"/>
  <stop offset="1" stop-color="{CLAUDE}" stop-opacity="0"/>
</radialGradient>
<radialGradient id="ray" cx="0%" cy="50%" r="100%">
  <stop offset="0" stop-color="#ffd2b6"/>
  <stop offset="1" stop-color="{CLAUDE}"/>
</radialGradient>
<linearGradient id="quill" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#fffaf0"/>
  <stop offset="0.6" stop-color="#e8dcc2"/>
  <stop offset="1" stop-color="{GOLD}"/>
</linearGradient>
<linearGradient id="petal" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#ff6a6f"/>
  <stop offset="0.6" stop-color="{CRIMSON}"/>
  <stop offset="1" stop-color="#5c0d1c"/>
</linearGradient>
<linearGradient id="hp" x1="0" y1="0" x2="1" y2="0">
  <stop offset="0" stop-color="#7d1f2c"/>
  <stop offset="0.6" stop-color="{CLAUDE}"/>
  <stop offset="1" stop-color="#ffcf9a"/>
</linearGradient>
<linearGradient id="bottomFade" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#000" stop-opacity="0"/>
  <stop offset="0.55" stop-color="#050307" stop-opacity="0.82"/>
  <stop offset="1" stop-color="#050307" stop-opacity="0.97"/>
</linearGradient>
<linearGradient id="topFade" x1="0" y1="0" x2="0" y2="1">
  <stop offset="0" stop-color="#050307" stop-opacity="0.9"/>
  <stop offset="1" stop-color="#050307" stop-opacity="0"/>
</linearGradient>
<radialGradient id="vignette" cx="50%" cy="45%" r="75%">
  <stop offset="0.55" stop-color="#000" stop-opacity="0"/>
  <stop offset="1" stop-color="#000" stop-opacity="0.85"/>
</radialGradient>

<filter id="paint" x="-10%" y="-10%" width="120%" height="120%">
  <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="3" seed="7" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="14" xChannelSelector="R" yChannelSelector="G"/>
</filter>
<filter id="paintFine" x="-10%" y="-10%" width="120%" height="120%">
  <feTurbulence type="fractalNoise" baseFrequency="0.06" numOctaves="2" seed="3" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G"/>
</filter>
<filter id="brush" x="-20%" y="-20%" width="140%" height="140%">
  <feTurbulence type="fractalNoise" baseFrequency="0.012 0.05" numOctaves="4" seed="11" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="38" xChannelSelector="R" yChannelSelector="G" result="d"/>
  <feTurbulence type="fractalNoise" baseFrequency="0.5 0.03" numOctaves="2" seed="5" result="streak"/>
  <feColorMatrix in="streak" type="matrix"
    values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1.6 -0.35" result="streakA"/>
  <feComposite in="d" in2="streakA" operator="in"/>
</filter>
<filter id="glow" x="-50%" y="-50%" width="200%" height="200%">
  <feGaussianBlur stdDeviation="6" result="b"/>
  <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>
<filter id="bigGlow" x="-50%" y="-50%" width="200%" height="200%">
  <feGaussianBlur stdDeviation="22"/>
</filter>
<filter id="blur3"><feGaussianBlur stdDeviation="3"/></filter>
<filter id="grain" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" seed="2" stitchTiles="stitch"/>
  <feColorMatrix type="matrix" values="0 0 0 0 0.5  0 0 0 0 0.45  0 0 0 0 0.4  0 0 0 0.55 0"/>
</filter>
<filter id="canvasWeave" x="0" y="0" width="100%" height="100%">
  <feTurbulence type="turbulence" baseFrequency="0.9 0.012" numOctaves="1" seed="9" result="a"/>
  <feTurbulence type="turbulence" baseFrequency="0.012 0.9" numOctaves="1" seed="4" result="b"/>
  <feBlend in="a" in2="b" mode="multiply" result="c"/>
  <feColorMatrix in="c" type="matrix" values="0 0 0 0 0.9  0 0 0 0 0.8  0 0 0 0 0.6  0 0 0 0.35 0"/>
</filter>
<clipPath id="canvasClip">
  <rect x="215" y="275" width="770" height="930"/>
</clipPath>
</defs>
"""


# ---------------------------------------------------------------- background
def brush_stroke(x1, y1, x2, y2, bend, width, color, op):
    mx, my = (x1 + x2) / 2, (y1 + y2) / 2
    nx, ny = -(y2 - y1), (x2 - x1)
    ln = math.hypot(nx, ny) or 1
    cx, cy = mx + nx / ln * bend, my + ny / ln * bend
    return (f'<path d="M{f(x1)},{f(y1)} Q{f(cx)},{f(cy)} {f(x2)},{f(y2)}" fill="none" '
            f'stroke="{color}" stroke-width="{f(width)}" stroke-linecap="round" opacity="{op:.2f}"/>')


def background() -> str:
    out = [f'<rect width="{W}" height="{H}" fill="url(#bg)"/>']
    # stürmischer, gemalter Himmel außerhalb des Rahmens
    cols = ["#1d2a3a", "#2a1d33", "#3a1420", "#16323a", "#4a2a2a", "#22203a"]
    strokes = []
    for _ in range(70):
        x = rnd.uniform(-150, W + 150)
        y = rnd.uniform(-50, H * 0.95)
        ang = rnd.uniform(-0.5, 0.25)
        ln = rnd.uniform(180, 520)
        strokes.append(brush_stroke(x, y, x + math.cos(ang) * ln, y + math.sin(ang) * ln,
                                    rnd.uniform(-60, 60), rnd.uniform(25, 90), rnd.choice(cols),
                                    rnd.uniform(0.25, 0.7)))
    out.append(f'<g filter="url(#brush)">{"".join(strokes)}</g>')
    # warme Glut hinter dem Rahmen
    out.append(f'<ellipse cx="{CX}" cy="620" rx="640" ry="700" fill="url(#skyGlow)" opacity="0.55"/>')
    # schwebende Felsinseln mit Jugendstil-Laternen (Silhouetten)
    out.append(floating_rock(95, 1120, 150, 0.9))
    out.append(floating_rock(1125, 1040, 120, 0.85))
    out.append(floating_rock(1110, 300, 70, 0.6))
    out.append(floating_rock(90, 340, 60, 0.55))
    return "\n".join(out)


def floating_rock(x, y, s, op):
    pts = []
    for i in range(14):
        a = math.pi * i / 13
        r = s * rnd.uniform(0.75, 1.05)
        pts.append((x + math.cos(a) * s, y + math.sin(a) * r * rnd.uniform(0.9, 1.7)))
    top = f"M{f(x - s)},{f(y)} " + " ".join(f"L{f(px)},{f(py)}" for px, py in reversed(pts)) + " Z"
    lamp = (f'<path d="M{f(x - s * 0.3)},{f(y)} l0,{f(-s * 0.9)} q{f(s * 0.15)},{f(-s * 0.2)} {f(s * 0.3)},0" '
            f'fill="none" stroke="#0c0a10" stroke-width="{f(max(2, s * 0.04))}"/>'
            f'<circle cx="{f(x)}" cy="{f(y - s * 0.86)}" r="{f(s * 0.07)}" fill="{GOLD_L}" filter="url(#glow)"/>')
    return (f'<g opacity="{op}" filter="url(#paint)"><path d="{top}" fill="#0c0a10"/>'
            f'<path d="M{f(x - s)},{f(y)} L{f(x + s)},{f(y)}" stroke="{GOLD_D}" stroke-width="2" opacity="0.6"/>'
            f'{lamp}</g>')


# ---------------------------------------------------------------- canvas + frame
def painted_canvas() -> str:
    x0, y0, w, h = 215, 275, 770, 930
    out = [f'<g clip-path="url(#canvasClip)">',
           f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" fill="url(#canvasSky)"/>']
    # Pinselstriche im Bild
    st = []
    for _ in range(55):
        x = rnd.uniform(x0 - 60, x0 + w)
        y = rnd.uniform(y0, y0 + h * 0.62)
        ln = rnd.uniform(120, 360)
        c = rnd.choice(["#2c3b52", "#6a5468", "#b8705a", "#f3b77e", "#3d2c44", "#ffd9a0"])
        st.append(brush_stroke(x, y, x + ln, y + rnd.uniform(-30, 30), rnd.uniform(-25, 25),
                               rnd.uniform(14, 46), c, rnd.uniform(0.15, 0.5)))
    out.append(f'<g filter="url(#brush)">{"".join(st)}</g>')
    # Sonne / Licht hinter der Figur (Clair)
    out.append(f'<circle cx="{CX}" cy="780" r="210" fill="#fff2d2" opacity="0.55" filter="url(#bigGlow)"/>')
    out.append(f'<circle cx="{CX}" cy="780" r="95" fill="#fff6e2" opacity="0.9" filter="url(#bigGlow)"/>')
    # Meer / Horizont
    out.append(f'<rect x="{x0}" y="820" width="{w}" height="400" fill="#1a1620" opacity="0.82"/>')
    sea = []
    for i in range(40):
        yy = 828 + i * 9 + rnd.uniform(-2, 2)
        xx = rnd.uniform(x0, x0 + w - 100)
        ln = rnd.uniform(60, 260) * (1 - i / 60)
        sea.append(f'<path d="M{f(xx)},{f(yy)} h{f(ln)}" stroke="#f6c58a" stroke-width="{f(rnd.uniform(1, 3))}" '
                   f'opacity="{max(0.05, 0.55 - i * 0.012):.2f}" stroke-linecap="round"/>')
    out.append(f'<g filter="url(#paintFine)">{"".join(sea)}</g>')
    # ferner Monolith mit leuchtendem Cursor
    out.append(monolith(300, 330, 820))
    # Risse in der Leinwand, die von der Figur ausgehen
    cracks = []
    for _ in range(16):
        a = rnd.uniform(0, 2 * math.pi)
        px, py = CX + math.cos(a) * 140, 760 + math.sin(a) * 200
        d = f"M{f(px)},{f(py)}"
        for _ in range(rnd.randint(4, 8)):
            a += rnd.uniform(-0.5, 0.5)
            step = rnd.uniform(25, 60)
            px += math.cos(a) * step
            py += math.sin(a) * step
            d += f" L{f(px)},{f(py)}"
        cracks.append(f'<path d="{d}" fill="none" stroke="#120c10" stroke-width="{f(rnd.uniform(1.2, 2.6))}" opacity="0.75"/>')
        cracks.append(f'<path d="{d}" fill="none" stroke="{GOLD_L}" stroke-width="0.8" opacity="0.5" transform="translate(1.5,1)"/>')
    out.append("".join(cracks))
    out.append(f'<rect x="{x0}" y="{y0}" width="{w}" height="{h}" filter="url(#canvasWeave)" opacity="0.22"/>')
    out.append('</g>')
    return "\n".join(out)


def monolith(x, top, base):
    w_top, w_base = 26, 70
    body = (f'<path d="M{f(x - w_base / 2)},{base} L{f(x - w_top / 2)},{top + 30} L{f(x + 3)},{top} '
            f'L{f(x + w_top / 2 + 4)},{top + 36} L{f(x + w_base / 2)},{base} Z" fill="#14101a" opacity="0.92"/>')
    rim = (f'<path d="M{f(x + 3)},{top} L{f(x + w_top / 2 + 4)},{top + 36} L{f(x + w_base / 2)},{base}" '
           f'fill="none" stroke="#ffcf9a" stroke-width="2" opacity="0.55"/>')
    # Schriftzeilen auf dem Monolith
    lines = []
    for i in range(9):
        yy = top + 70 + i * 14
        half = (w_top + (w_base - w_top) * (yy - top) / (base - top)) / 2 - 6
        ln = rnd.uniform(0.4, 1.0) * half * 2
        lines.append(f'<path d="M{f(x - half)},{f(yy)} h{f(ln)}" stroke="{CLAUDE}" stroke-width="2.2" '
                     f'stroke-linecap="round" opacity="0.85"/>')
    yy = top + 70 + 9 * 14
    cursor = (f'<rect x="{f(x - 6)}" y="{f(yy - 6)}" width="9" height="26" fill="#ffe7cf" filter="url(#glow)"/>')
    return f'<g filter="url(#paintFine)">{body}{rim}<g filter="url(#glow)">{"".join(lines)}</g>{cursor}</g>'


def frame() -> str:
    # vergoldeter Barockrahmen, rechts unten zerbrochen
    x0, y0, w, h, t = 175, 235, 850, 1010, 40
    out = [f'<g transform="rotate(-2.2 {CX} 740)">']
    out.append(painted_canvas())
    outer = f"M{x0},{y0} h{w} v{h} h{-w} Z"
    inner = f"M{x0 + t},{y0 + t} v{h - 2 * t} h{w - 2 * t} v{-(h - 2 * t)} Z"
    out.append(f'<path d="{outer} {inner}" fill="url(#goldFrame)" filter="url(#paintFine)"/>')
    for k, op in ((6, 0.55), (14, 0.35), (t - 6, 0.6)):
        out.append(f'<rect x="{x0 + k}" y="{y0 + k}" width="{w - 2 * k}" height="{h - 2 * k}" fill="none" '
                   f'stroke="{GOLD_D}" stroke-width="2" opacity="{op}"/>')
    out.append(f'<rect x="{x0 + 3}" y="{y0 + 3}" width="{w - 6}" height="{h - 6}" fill="none" '
               f'stroke="{GOLD_L}" stroke-width="1.5" opacity="0.7"/>')
    # Ornamente an den Ecken und Mitten
    for (ox, oy, rot) in ((x0, y0, 0), (x0 + w, y0, 90), (x0 + w, y0 + h, 180), (x0, y0 + h, 270)):
        out.append(corner_ornament(ox, oy, rot))
    for (ox, oy, rot) in ((CX, y0, 0), (CX, y0 + h, 180), (x0, y0 + h / 2, 270), (x0 + w, y0 + h / 2, 90)):
        out.append(mid_ornament(ox, oy, rot))
    out.append('</g>')
    # abgebrochene Rahmenstücke rechts unten
    for i in range(7):
        px = 900 + i * 34 + rnd.uniform(-10, 10)
        py = 1235 + i * 40 + rnd.uniform(-20, 20)
        ang = rnd.uniform(-40, 40)
        ln = rnd.uniform(26, 60)
        out.append(f'<rect x="{f(px)}" y="{f(py)}" width="{f(ln)}" height="{f(rnd.uniform(12, 22))}" '
                   f'fill="url(#goldFrame)" transform="rotate({f(ang)} {f(px)} {f(py)})" opacity="0.9"/>')
    return "\n".join(out)


def corner_ornament(x, y, rot):
    return (f'<g transform="translate({x},{y}) rotate({rot})" filter="url(#paintFine)">'
            f'<path d="M-14,-14 C40,-30 70,10 90,-6 C70,22 30,6 22,22 C6,30 22,70 -6,90 C10,70 -30,40 -14,-14 Z" '
            f'fill="url(#goldFrame)" stroke="{GOLD_D}" stroke-width="1.5"/>'
            f'<circle cx="18" cy="18" r="9" fill="{GOLD_L}" stroke="{GOLD_D}" stroke-width="2"/>'
            f'<path d="M30,4 q20,-6 40,2 M4,30 q-6,20 2,40" stroke="{GOLD_D}" stroke-width="2" fill="none"/></g>')


def mid_ornament(x, y, rot):
    return (f'<g transform="translate({x},{y}) rotate({rot})" filter="url(#paintFine)">'
            f'<path d="M-70,6 C-40,-30 -12,-8 0,-34 C12,-8 40,-30 70,6 C40,-6 12,10 0,24 C-12,10 -40,-6 -70,6 Z" '
            f'fill="url(#goldFrame)" stroke="{GOLD_D}" stroke-width="1.5"/>'
            f'<path d="M0,-30 L9,-6 L0,16 L-9,-6 Z" fill="{CLAUDE}" stroke="{GOLD_L}" stroke-width="1.5"/></g>')


# ---------------------------------------------------------------- halo + rays
def halo(hx, hy) -> str:
    out = []
    out.append(f'<circle cx="{hx}" cy="{hy}" r="250" fill="{CLAUDE}" opacity="0.32" filter="url(#bigGlow)"/>')
    # Strahlen des Funkens (eigene Form, an einen Stern/Asterisk angelehnt)
    rays = []
    n = 12
    for i in range(n):
        a = -math.pi / 2 + 2 * math.pi * i / n + rnd.uniform(-0.09, 0.09)
        r0 = 70
        r1 = rnd.uniform(250, 360) if i % 2 == 0 else rnd.uniform(170, 250)
        wd = rnd.uniform(24, 34)
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa, ca
        p0 = (hx + ca * r0, hy + sa * r0)
        pm = (hx + ca * (r0 + (r1 - r0) * 0.42), hy + sa * (r0 + (r1 - r0) * 0.42))
        p1 = (hx + ca * r1, hy + sa * r1)
        d = (f"M{f(p0[0])},{f(p0[1])} Q{f(pm[0] + px * wd)},{f(pm[1] + py * wd)} {f(p1[0])},{f(p1[1])} "
             f"Q{f(pm[0] - px * wd)},{f(pm[1] - py * wd)} {f(p0[0])},{f(p0[1])} Z")
        rays.append(f'<path d="{d}" fill="{CLAUDE}" stroke="#ffd2b6" stroke-width="1.2" opacity="0.93"/>')
    out.append(f'<g filter="url(#paintFine)"><g filter="url(#glow)">{"".join(rays)}</g></g>')
    # Astrolabium-Ringe mit Buchstaben
    out.append(f'<g fill="none" stroke="{GOLD_L}" opacity="0.8">'
               f'<circle cx="{hx}" cy="{hy}" r="132" stroke-width="2.5"/>'
               f'<circle cx="{hx}" cy="{hy}" r="146" stroke-width="1" stroke-dasharray="2 6"/>'
               f'<circle cx="{hx}" cy="{hy}" r="186" stroke-width="1.2"/>'
               f'<circle cx="{hx}" cy="{hy}" r="194" stroke-width="0.8" opacity="0.6"/></g>')
    letters = "ABCDEFGHIJKLMNOPQRSTUVWXYZÉÈÀÇ&ŒÆ"
    chars = []
    for i, ch in enumerate(letters):
        a = 2 * math.pi * i / len(letters) - math.pi / 2
        x, y = hx + math.cos(a) * 166, hy + math.sin(a) * 166
        chars.append(f'<text x="{f(x)}" y="{f(y)}" class="cz" font-size="15" fill="{GOLD_L}" text-anchor="middle" '
                     f'dominant-baseline="middle" transform="rotate({f(math.degrees(a) + 90)} {f(x)} {f(y)})">{esc(ch)}</text>')
    out.append(f'<g opacity="0.85">{"".join(chars)}</g>')
    ticks = []
    for i in range(72):
        a = 2 * math.pi * i / 72
        r0, r1 = (132, 124) if i % 6 else (132, 112)
        ticks.append(f'M{f(hx + math.cos(a) * r0)},{f(hy + math.sin(a) * r0)} L{f(hx + math.cos(a) * r1)},{f(hy + math.sin(a) * r1)}')
    out.append(f'<path d="{" ".join(ticks)}" stroke="{GOLD_L}" stroke-width="1.4" opacity="0.75"/>')
    return "\n".join(out)


# ---------------------------------------------------------------- figure
def text_lines(x0, y0, x1, y1, spacing, color, op, width=1.3, slant=0.0):
    """Zeilen wie Handschrift innerhalb eines Bandes (für Papierstreifen)."""
    out = []
    y = y0 + spacing
    while y < y1 - 4:
        ln = (x1 - x0) * rnd.uniform(0.55, 0.92)
        out.append(f'M{f(x0 + 6 + slant * (y - y0))},{f(y)} h{f(ln - 12)}')
        y += spacing
    return f'<path d="{" ".join(out)}" stroke="{color}" stroke-width="{width}" opacity="{op}" stroke-linecap="round"/>'


ROBE_SIL = ("M548,850 C522,1000 430,1200 300,1420 C280,1460 270,1520 265,1600 L935,1600 "
            "C930,1520 920,1460 900,1420 C770,1200 678,1000 652,850 Z")


def robe() -> str:
    out = [f'<path d="{ROBE_SIL}" fill="url(#robe)" filter="url(#paint)"/>']
    strips = [(-0.95, 0.10, True), (-0.70, 0.10, False), (-0.48, 0.12, True), (-0.22, 0.12, False),
              (0.02, 0.13, True), (0.27, 0.11, False), (0.50, 0.12, True), (0.74, 0.10, False)]
    for pos, wid, paper in strips:
        top_y = 870 + rnd.uniform(0, 30)
        bot_y = rnd.uniform(1380, 1560)
        tx0, tx1 = CX + pos * 55, CX + (pos + wid) * 55
        bx0, bx1 = CX + pos * 330, CX + (pos + wid) * 330 + 8
        sway = rnd.uniform(-18, 18)
        d = (f"M{f(tx0)},{f(top_y)} C{f(tx0 + sway)},{f(top_y + 200)} {f(bx0 - sway)},{f(bot_y - 200)} {f(bx0)},{f(bot_y)} "
             f"L{f((bx0 + bx1) / 2 + rnd.uniform(-8, 8))},{f(bot_y + rnd.uniform(10, 40))} L{f(bx1)},{f(bot_y)} "
             f"C{f(bx1 - sway)},{f(bot_y - 200)} {f(tx1 + sway)},{f(top_y + 200)} {f(tx1)},{f(top_y)} Z")
        if paper:
            out.append(f'<path d="{d}" fill="url(#paperGrad)" opacity="0.93"/>')
            midx0, midx1 = (tx0 + bx0) / 2 + 6, (tx1 + bx1) / 2 - 6
            out.append(text_lines(midx0 - 30, top_y + 60, midx1 + 30, bot_y - 40, 11, "#5b4630", 0.5, 1.1))
            out.append(f'<path d="{d}" fill="url(#paperShade)"/>')
            out.append(f'<path d="{d}" fill="none" stroke="{GOLD}" stroke-width="1.6" opacity="0.8"/>')
        else:
            out.append(f'<path d="{d}" fill="#1b1727" opacity="0.96"/>')
            out.append(f'<path d="{d}" fill="none" stroke="{GOLD_D}" stroke-width="1.2" opacity="0.7"/>')
            fy = top_y + 150
            fl = []
            while fy < bot_y - 120:
                fx = tx0 + (bx0 - tx0) * (fy - top_y) / (bot_y - top_y) + 16
                fl.append(f"M{f(fx)},{f(fy)} c8,-10 18,-5 15,5 c-3,8 -13,6 -11,-2")
                fy += rnd.uniform(150, 210)
            out.append(f'<path d="{" ".join(fl)}" fill="none" stroke="{GOLD}" stroke-width="1.3" opacity="0.7"/>')
    out.append(f'<path d="{ROBE_SIL}" fill="url(#volume)"/>')
    out.append('<path d="M652,850 C678,1000 770,1200 900,1420 C920,1460 930,1520 935,1600" fill="none" '
               'stroke="#ffcf9a" stroke-width="3" opacity="0.5" filter="url(#glow)"/>')
    return f'<g filter="url(#paintFine)">{"".join(out)}</g>'


COAT = ("M505,640 C528,600 562,584 600,582 C638,584 672,600 695,640 C702,720 682,792 656,864 L544,864 C518,792 498,720 505,640 Z")


def coat() -> str:
    out = [f'<path d="{COAT}" fill="url(#robe)"/>',
           f'<path d="{COAT}" fill="url(#volume)"/>',
           f'<ellipse cx="{CX}" cy="720" rx="110" ry="150" fill="{CLAUDE}" opacity="0.16" filter="url(#bigGlow)"/>']
    fil = []
    for side in (-1, 1):
        fil.append(f"M{CX + side * 12},640 C{CX + side * 56},664 {CX + side * 30},700 {CX + side * 60},742 "
                   f"C{CX + side * 76},770 {CX + side * 40},800 {CX + side * 38},862")
        fil.append(f"M{CX + side * 60},742 c{side * 16},-9 {side * 24},5 {side * 15},14 c{side * -7},7 {side * -16},0 {side * -11},-7")
    out.append(f'<path d="{" ".join(fil)}" fill="none" stroke="{GOLD}" stroke-width="2" opacity="0.85"/>')
    for y in (775, 805, 835):
        out.append(f'<circle cx="{CX}" cy="{y}" r="4.5" fill="{GOLD_L}" stroke="{GOLD_D}" stroke-width="1"/>')
    out.append(f'<path d="M540,850 Q600,872 660,850 L662,872 Q600,894 538,872 Z" fill="{GOLD}" stroke="{GOLD_D}" stroke-width="1.5"/>')
    out.append(f'<path d="M588,856 h24 v22 h-24 Z" fill="{CLAUDE}" stroke="{GOLD_L}" stroke-width="1.5"/>')
    # Kern: der leuchtende Funke im Brustkorb (Schwachpunkt)
    out.append(f'<circle cx="{CX}" cy="712" r="72" fill="url(#core)" opacity="0.92"/>')
    out.append(spark(CX, 712, 30, 8, "#fff4ea"))
    out.append(f'<circle cx="{CX}" cy="712" r="40" fill="none" stroke="{GOLD_L}" stroke-width="1.5" opacity="0.8"/>')
    out.append('<path d="M695,640 C702,720 682,792 656,864" fill="none" stroke="#ffcf9a" stroke-width="2.5" opacity="0.55"/>')
    return "\n".join(out)


def arms() -> str:
    out = []
    # linker Arm (Bildseite links): weiter Ärmel, offene Hand
    out.append('<path d="M478,676 C452,760 400,832 334,880" fill="none" stroke="#15121e" stroke-width="54" stroke-linecap="round"/>')
    out.append('<path d="M478,676 C452,760 400,832 334,880" fill="none" stroke="#000" stroke-width="54" stroke-linecap="round" '
               'opacity="0.25" transform="translate(6,6)"/>')
    out.append(f'<path d="M500,690 C478,770 424,846 360,896" fill="none" stroke="#ffcf9a" stroke-width="2" opacity="0.35"/>')
    cuff = "M313,858 C300,860 288,862 276,864 C292,900 312,926 338,936 C344,924 348,912 350,900 Z"
    out.append(f'<path d="{cuff}" fill="#15121e" stroke="{GOLD}" stroke-width="3"/>')
    out.append(f'<path d="M278,868 C294,902 314,924 336,932" fill="none" stroke="{PAPER}" stroke-width="2.5" opacity="0.8"/>')
    hand = ("M312,902 C300,890 290,884 276,884 C262,884 252,876 244,866 C252,866 262,870 270,868 "
            "C262,858 250,850 240,838 C252,840 264,848 276,856 C270,844 262,830 258,816 C270,824 280,838 288,852 "
            "C288,838 288,824 292,812 C300,826 302,842 302,858 C306,850 312,842 318,838 C320,852 316,870 322,884 "
            "C330,890 334,898 330,906 Z")
    out.append(f'<path d="{hand}" fill="url(#mask)" stroke="#a89a84" stroke-width="1.2" transform="translate(-8,-14)"/>')
    out.append(f'<circle cx="282" cy="840" r="50" fill="{CLAUDE}" opacity="0.5" filter="url(#bigGlow)"/>')

    # rechter Arm (Bildseite rechts): angewinkelt, Hand am Federkiel
    arm = "M724,680 Q852,806 893,640"
    out.append(f'<path d="{arm}" fill="none" stroke="#15121e" stroke-width="50" stroke-linecap="round"/>')
    out.append(f'<path d="M748,668 Q872,790 915,640" fill="none" stroke="#ffcf9a" stroke-width="2.5" opacity="0.45"/>')
    # herabhängender Ärmelstoff
    drape = "M838,770 C872,758 896,708 906,664 C922,712 930,772 906,812 C886,840 856,818 838,770 Z"
    out.append(f'<path d="{drape}" fill="#1b1727" stroke="{GOLD}" stroke-width="2.5"/>')
    out.append(f'<path d="M906,664 C922,712 930,772 906,812" fill="none" stroke="{PAPER}" stroke-width="2" opacity="0.7"/>')
    out.append(f'<path d="M868,664 L918,684" stroke="{GOLD}" stroke-width="7" stroke-linecap="round"/>')
    return f'<g filter="url(#paintFine)">{"".join(out)}</g>'


def hood() -> str:
    d = ("M600,360 C668,360 708,414 708,486 C708,540 694,574 680,600 L520,600 "
         "C506,574 492,540 492,486 C492,414 532,360 600,360 Z")
    return (f'<path d="{d}" fill="#0d0b14"/>'
            f'<path d="M600,360 C668,360 708,414 708,486 C708,540 694,574 680,600" fill="none" stroke="{GOLD_L}" '
            f'stroke-width="2.2" opacity="0.75"/>'
            f'<path d="M600,360 C532,360 492,414 492,486 C492,540 506,574 520,600" fill="none" stroke="{GOLD_L}" '
            f'stroke-width="1.2" opacity="0.4"/>')


def capelet() -> str:
    left = ("M562,596 C520,598 470,618 448,654 C432,682 426,726 428,774 C444,766 460,774 474,766 "
            "C488,776 504,770 516,760 C526,766 536,760 546,750 C548,700 552,640 562,596 Z")
    right = ("M638,596 C680,598 730,618 752,654 C768,682 774,726 772,774 C756,766 740,774 726,766 "
             "C712,776 696,770 684,760 C674,766 664,760 654,750 C652,700 648,640 638,596 Z")
    out = []
    for d in (left, right):
        out.append(f'<path d="{d}" fill="#1a1626"/>')
        out.append(f'<path d="{d}" fill="url(#volume)"/>')
        out.append(f'<path d="{d}" fill="none" stroke="{GOLD}" stroke-width="3"/>')
    # Epauletten-Ornament + Randlicht
    out.append(f'<path d="M752,654 C768,682 774,726 772,774" fill="none" stroke="#ffcf9a" stroke-width="3" opacity="0.55"/>')
    for x, s in ((470, 1), (730, -1)):
        out.append(f'<path d="M{x},640 l{s * 14},-6 l{s * 10},12 l{s * -10},14 l{s * -14},-6 Z" fill="{GOLD_L}" stroke="{GOLD_D}" stroke-width="1.2"/>')
    # feine Bordüre aus "Zeilen" am Saum
    hem = []
    for x0, x1 in ((436, 540), (660, 764)):
        for k in range(3):
            y = 735 + k * 8
            hem.append(f"M{x0 + 4},{y} L{x1 - 4},{y}")
    out.append(f'<path d="{" ".join(hem)}" stroke="{GOLD_D}" stroke-width="1" opacity="0.6"/>')
    return f'<g filter="url(#paintFine)">{"".join(out)}</g>'


def collar() -> str:
    pages = []
    n = 13
    for i in range(n):
        a = math.radians(-78 + 156 * i / (n - 1)) - math.pi / 2
        r0, r1 = 40, rnd.uniform(110, 140)
        bx, by = CX, 588
        wdt = 0.11
        p0 = (bx + math.cos(a - wdt) * r0, by + math.sin(a - wdt) * r0)
        p1 = (bx + math.cos(a - wdt * 0.9) * r1, by + math.sin(a - wdt * 0.9) * r1)
        p2 = (bx + math.cos(a + wdt * 0.9) * r1, by + math.sin(a + wdt * 0.9) * r1)
        p3 = (bx + math.cos(a + wdt) * r0, by + math.sin(a + wdt) * r0)
        shade = 0.8 + 0.2 * math.cos(a + math.pi / 2)
        pages.append(f'<path d="M{f(p0[0])},{f(p0[1])} L{f(p1[0])},{f(p1[1])} Q{f((p1[0] + p2[0]) / 2 + math.cos(a) * 8)},'
                     f'{f((p1[1] + p2[1]) / 2 + math.sin(a) * 8)} {f(p2[0])},{f(p2[1])} L{f(p3[0])},{f(p3[1])} Z" '
                     f'fill="{PAPER}" opacity="{shade:.2f}" stroke="{GOLD}" stroke-width="1.2"/>')
        for j in range(5):
            t = 0.35 + j * 0.12
            rr = r0 + (r1 - r0) * t
            q0 = (bx + math.cos(a - wdt * 0.6) * rr, by + math.sin(a - wdt * 0.6) * rr)
            q1 = (bx + math.cos(a + wdt * 0.5) * rr, by + math.sin(a + wdt * 0.5) * rr)
            pages.append(f'<path d="M{f(q0[0])},{f(q0[1])} L{f(q1[0])},{f(q1[1])}" stroke="#6b5338" stroke-width="1" opacity="0.6"/>')
    return f'<g filter="url(#paintFine)">{"".join(pages)}</g>'


def spark(x, y, r, n, color):
    d = []
    for i in range(n):
        a = 2 * math.pi * i / n - math.pi / 2
        rr = r * (1.0 if i % 2 == 0 else 0.7)
        ca, sa = math.cos(a), math.sin(a)
        px, py = -sa, ca
        w = r * 0.16
        d.append(f"M{f(x)},{f(y)} Q{f(x + ca * rr * 0.45 + px * w)},{f(y + sa * rr * 0.45 + py * w)} {f(x + ca * rr)},{f(y + sa * rr)} "
                 f"Q{f(x + ca * rr * 0.45 - px * w)},{f(y + sa * rr * 0.45 - py * w)} {f(x)},{f(y)} Z")
    return f'<path d="{" ".join(d)}" fill="{color}" filter="url(#glow)"/>'


def head(hx, hy) -> str:
    out = [f'<g transform="rotate(-4 {hx} {hy})">']
    out.append(f'<path d="M{hx},{hy - 82} C{hx + 52},{hy - 82} {hx + 64},{hy - 30} {hx + 60},{hy + 12} '
               f'C{hx + 56},{hy + 58} {hx + 28},{hy + 88} {hx},{hy + 92} C{hx - 28},{hy + 88} {hx - 56},{hy + 58} {hx - 60},{hy + 12} '
               f'C{hx - 64},{hy - 30} {hx - 52},{hy - 82} {hx},{hy - 82} Z" fill="url(#mask)" stroke="#d8ccb6" stroke-width="1.5"/>')
    # Schatten der rechten Gesichtshälfte (Licht von links oben)
    out.append(f'<path d="M{hx + 10},{hy - 80} C{hx + 52},{hy - 76} {hx + 64},{hy - 30} {hx + 60},{hy + 12} '
               f'C{hx + 56},{hy + 58} {hx + 28},{hy + 88} {hx + 4},{hy + 92} C{hx + 30},{hy + 40} {hx + 30},{hy - 30} {hx + 10},{hy - 80} Z" '
               f'fill="#6d5f55" opacity="0.28"/>')
    for side in (-1, 1):
        ex = hx + side * 25
        out.append(f'<path d="M{ex - 19},{hy - 4} Q{ex},{hy - 17} {ex + 19},{hy - 4} Q{ex},{hy + 4} {ex - 19},{hy - 4} Z" fill="#120a0c"/>')
        out.append(f'<ellipse cx="{ex}" cy="{hy - 5}" rx="7" ry="3.2" fill="#ffb27a" filter="url(#glow)"/>')
    out.append(f'<path d="M{hx - 46},{hy - 20} Q{hx - 25},{hy - 34} {hx - 6},{hy - 22} M{hx + 6},{hy - 22} '
               f'Q{hx + 25},{hy - 34} {hx + 46},{hy - 20}" fill="none" stroke="#a89a84" stroke-width="1.6" opacity="0.8"/>')
    # Nasenrücken nur als weiches Licht/Schatten
    out.append(f'<path d="M{hx + 2},{hy - 14} C{hx + 6},{hy + 6} {hx + 8},{hy + 22} {hx + 4},{hy + 32}" fill="none" '
               f'stroke="#9d8f7b" stroke-width="2.4" opacity="0.45" filter="url(#blur3)"/>')
    out.append(f'<path d="M{hx - 12},{hy + 58} L{hx + 12},{hy + 58}" stroke="#8d7f6b" stroke-width="1.8" stroke-linecap="round"/>')
    out.append(f'<path d="M{hx + 16},{hy - 82} L{hx + 10},{hy - 56} L{hx + 22},{hy - 38} L{hx + 14},{hy - 8} '
               f'L{hx + 30},{hy + 22} L{hx + 22},{hy + 50} L{hx + 30},{hy + 84}" fill="none" stroke="{GOLD_L}" '
               f'stroke-width="2.4" filter="url(#glow)"/>')
    out.append(f'<path d="M{hx - 25},{hy + 2} C{hx - 27},{hy + 22} {hx - 22},{hy + 34} {hx - 26},{hy + 48} '
               f'C{hx - 30},{hy + 56} {hx - 20},{hy + 58} {hx - 21},{hy + 48}" fill="#1a1020" opacity="0.85"/>')
    out.append('</g>')
    return "\n".join(out)


QUILL_NIB = (770, 1060)
QUILL_TOP = (1010, 215)


def quill() -> str:
    nib, top = QUILL_NIB, QUILL_TOP
    dx, dy = top[0] - nib[0], top[1] - nib[1]
    ln = math.hypot(dx, dy)
    ux, uy = dx / ln, dy / ln
    px, py = -uy, ux
    out = []
    vane_start = 0.56
    pts_l, pts_r = [], []
    for i in range(41):
        t = vane_start + (1 - vane_start) * i / 40
        bx, by = nib[0] + dx * t, nib[1] + dy * t
        prof = math.sin(math.pi * (i / 40) ** 0.75) * (1 - 0.1 * (i / 40))
        wl = 74 * prof
        wr = 46 * prof
        pts_l.append((bx + px * wl + ux * 18 * prof, by + py * wl + uy * 18 * prof))
        pts_r.append((bx - px * wr + ux * 14 * prof, by - py * wr + uy * 14 * prof))
    d = ("M" + " L".join(f"{f(x)},{f(y)}" for x, y in pts_l) + " L" +
         " L".join(f"{f(x)},{f(y)}" for x, y in reversed(pts_r)) + " Z")
    out.append(f'<path d="{d}" fill="url(#quill)" opacity="0.97"/>')
    # Federäste, schräg nach oben gekämmt
    barbs = []
    for i in range(2, 40, 2):
        t = vane_start + (1 - vane_start) * i / 40
        bx, by = nib[0] + dx * t, nib[1] + dy * t
        prof = math.sin(math.pi * (i / 40) ** 0.75)
        for s, wmax, lift in ((1, 74, 18), (-1, 46, 14)):
            w = wmax * prof * 0.97
            ex, ey = bx + s * px * w + ux * lift * prof, by + s * py * w + uy * lift * prof
            cx_, cy_ = bx + s * px * w * 0.55 - ux * 4, by + s * py * w * 0.55 - uy * 4
            barbs.append(f"M{f(bx)},{f(by)} Q{f(cx_)},{f(cy_)} {f(ex)},{f(ey)}")
    out.append(f'<path d="{" ".join(barbs)}" fill="none" stroke="#a88f5e" stroke-width="0.9" opacity="0.3"/>')
    out.append(f'<path d="M{f(nib[0])},{f(nib[1])} L{f(top[0])},{f(top[1])}" stroke="{GOLD_L}" stroke-width="5" stroke-linecap="round"/>')
    out.append(f'<path d="M{f(nib[0])},{f(nib[1])} L{f(top[0])},{f(top[1])}" stroke="#fff" stroke-width="1.4" opacity="0.8"/>')
    tip = (nib[0] - ux * 70, nib[1] - uy * 70)
    out.append(f'<path d="M{f(nib[0] + px * 14)},{f(nib[1] + py * 14)} L{f(tip[0])},{f(tip[1])} L{f(nib[0] - px * 14)},{f(nib[1] - py * 14)} '
               f'L{f(nib[0] + ux * 30)},{f(nib[1] + uy * 30)} Z" fill="url(#goldFrame)" stroke="{GOLD_D}" stroke-width="1.5"/>')
    out.append(f'<path d="M{f(tip[0])},{f(tip[1])} L{f(nib[0] + ux * 8)},{f(nib[1] + uy * 8)}" stroke="{GOLD_D}" stroke-width="1.6"/>')
    out.append(f'<circle cx="{f(nib[0] + ux * 10)}" cy="{f(nib[1] + uy * 10)}" r="4" fill="{GOLD_D}"/>')
    drops = []
    for i in range(6):
        yy = tip[1] + 28 + i * rnd.uniform(26, 44)
        xx = tip[0] + rnd.uniform(-10, 10)
        rr = rnd.uniform(3, 7) * (1 - i * 0.08)
        drops.append(f'<path d="M{f(xx)},{f(yy - rr * 2.4)} C{f(xx + rr)},{f(yy - rr * 0.4)} {f(xx + rr)},{f(yy + rr)} {f(xx)},{f(yy + rr)} '
                     f'C{f(xx - rr)},{f(yy + rr)} {f(xx - rr)},{f(yy - rr * 0.4)} {f(xx)},{f(yy - rr * 2.4)} Z" fill="{GOLD_L}"/>')
    out.append(f'<g filter="url(#glow)">{"".join(drops)}</g>')
    out.append(f'<path d="M{f(tip[0])},{f(tip[1])} C{f(tip[0] - 4)},{f(tip[1] + 14)} {f(tip[0] + 4)},{f(tip[1] + 20)} {f(tip[0])},{f(tip[1] + 30)}" '
               f'stroke="{GOLD_L}" stroke-width="3" fill="none"/>')
    # Faust um den Kiel
    t_hand = 0.47
    hxp, hyp = nib[0] + dx * t_hand, nib[1] + dy * t_hand
    ang = math.degrees(math.atan2(dy, dx)) + 90
    out.append(f'<ellipse cx="{f(hxp)}" cy="{f(hyp)}" rx="21" ry="27" fill="url(#mask)" stroke="#a89a84" stroke-width="1.2" '
               f'transform="rotate({f(ang)} {f(hxp)} {f(hyp)})"/>')
    for k in range(4):
        kx = hxp - 16 + k * 9 + ux * 0
        ky = hyp - 8 + k * 3
        out.append(f'<path d="M{f(kx)},{f(ky)} q5,-4 9,1" fill="none" stroke="#a89a84" stroke-width="1.2"/>')
    return f'<g filter="url(#paintFine)">{"".join(out)}</g>'


def weak_point() -> str:
    x, y = CX, 712
    out = [f'<g opacity="0.9">']
    for s in (0, 90, 180, 270):
        out.append(f'<path d="M0,-58 L0,-48" stroke="{GOLD_L}" stroke-width="2" transform="translate({x},{y}) rotate({s})"/>')
    out.append(f'<path d="M{x},{y - 50} L{x + 50},{y} L{x},{y + 50} L{x - 50},{y} Z" fill="none" stroke="{GOLD_L}" '
               f'stroke-width="1.4" stroke-dasharray="6 5"/>')
    out.append(f'<path d="M{x + 52},{y - 6} L{x + 92},{y - 38} h64" fill="none" stroke="{GOLD_L}" stroke-width="1.2"/>')
    out.append(f'<text x="{x + 96}" y="{y - 46}" class="cz" font-size="12" letter-spacing="2.5" fill="{GOLD_L}">POINT FAIBLE</text>')
    out.append('</g>')
    return "".join(out)


def gorget() -> str:
    return (f'<g filter="url(#paintFine)">'
            f'<path d="M538,600 Q600,548 662,600 Q600,628 538,600 Z" fill="url(#goldFrame)" stroke="{GOLD_D}" stroke-width="1.5"/>'
            f'<path d="M552,598 Q600,566 648,598" fill="none" stroke="{GOLD_L}" stroke-width="1.2" opacity="0.8"/>'
            f'{spark(CX, 598, 11, 8, CLAUDE)}</g>')


def figure(hx, hy) -> str:
    return "\n".join([robe(), coat(), arms(), hood(), capelet(), collar(), gorget(), head(hx, hy), quill(), weak_point()])


# ---------------------------------------------------------------- particles
def letters_stream() -> str:
    glyphs = list("ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzéèàçœ&{}<>/;:?!§")
    out = []
    # Spirale von der Hand hinauf zum Monolith-Cursor
    start = (290, 860)
    end = (300, 470)
    for i in range(46):
        t = i / 45
        ang = t * 4.2 * math.pi
        rad = 30 + 60 * math.sin(math.pi * t)
        x = start[0] + (end[0] - start[0]) * t + math.cos(ang) * rad
        y = start[1] + (end[1] - start[1]) * t + math.sin(ang) * rad * 0.35
        size = 14 + 22 * (1 - abs(t - 0.4))
        op = 0.95 - 0.5 * t
        out.append(f'<text x="{f(x)}" y="{f(y)}" class="cg" font-style="italic" font-size="{f(size)}" fill="{GOLD_L}" '
                   f'opacity="{op:.2f}" transform="rotate({f(rnd.uniform(-35, 35))} {f(x)} {f(y)})">{esc(rnd.choice(glyphs))}</text>')
    # Buchstaben, die vom Saum der Robe abwehen (statt Blütenblättern)
    for i in range(60):
        x = rnd.uniform(250, 1000)
        y = rnd.uniform(1180, 1590)
        drift = (x - CX) * 0.6
        x += drift * rnd.uniform(0.2, 0.9)
        size = rnd.uniform(12, 34)
        col = rnd.choice([GOLD_L, PAPER, CLAUDE])
        out.append(f'<text x="{f(x)}" y="{f(y)}" class="cg" font-size="{f(size)}" fill="{col}" opacity="{rnd.uniform(0.35, 0.9):.2f}" '
                   f'transform="rotate({f(rnd.uniform(-60, 60))} {f(x)} {f(y)})">{esc(rnd.choice(glyphs))}</text>')
    return f'<g filter="url(#glow)">{"".join(out)}</g>'


def petals() -> str:
    out = []
    for i in range(90):
        # mehr Blütenblätter rechts unten und um die Figur, Wind nach rechts oben
        x = rnd.uniform(-20, W + 20)
        y = rnd.uniform(80, H - 40)
        if rnd.random() < 0.5:
            x = rnd.uniform(650, W)
            y = rnd.uniform(500, 1500)
        s = rnd.uniform(5, 15)
        rot = rnd.uniform(0, 360)
        fill = "url(#petal)" if rnd.random() < 0.82 else PAPER
        op = rnd.uniform(0.55, 1.0)
        blur = ' filter="url(#blur3)"' if s > 13 and rnd.random() < 0.5 else ""
        out.append(f'<path d="M0,{f(-s)} C{f(s * 0.9)},{f(-s * 0.6)} {f(s * 0.7)},{f(s * 0.7)} 0,{f(s)} '
                   f'C{f(-s * 0.5)},{f(s * 0.5)} {f(-s * 0.8)},{f(-s * 0.4)} 0,{f(-s)} Z" fill="{fill}" opacity="{op:.2f}" '
                   f'transform="translate({f(x)},{f(y)}) rotate({f(rot)})"{blur}/>')
    return "".join(out)


def embers() -> str:
    out = []
    for _ in range(140):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        r = rnd.uniform(0.8, 2.6)
        out.append(f'<circle cx="{f(x)}" cy="{f(y)}" r="{f(r)}" fill="{rnd.choice([GOLD_L, "#ffb27a", "#fff"])}" '
                   f'opacity="{rnd.uniform(0.3, 0.9):.2f}"/>')
    return f'<g filter="url(#glow)">{"".join(out)}</g>'


# ---------------------------------------------------------------- UI
def ui() -> str:
    out = []
    out.append(f'<rect x="0" y="0" width="{W}" height="170" fill="url(#topFade)"/>')
    out.append(f'<rect x="0" y="1150" width="{W}" height="450" fill="url(#bottomFade)"/>')
    # Lebensbalken oben (drei Phasen)
    x0, y0, bw, bh = 150, 72, 900, 16
    out.append(f'<text x="{CX}" y="54" class="cz" font-size="22" letter-spacing="7" fill="{GOLD_L}" text-anchor="middle">'
               f'CLAUDE · L’ÉCRIVAIN INFINI</text>')
    out.append(f'<rect x="{x0 - 4}" y="{y0 - 4}" width="{bw + 8}" height="{bh + 8}" fill="#0a0709" stroke="{GOLD}" stroke-width="2"/>')
    out.append(f'<rect x="{x0}" y="{y0}" width="{bw * 0.86}" height="{bh}" fill="url(#hp)"/>')
    out.append(f'<rect x="{x0}" y="{y0}" width="{bw * 0.86}" height="{bh / 2.6}" fill="#fff" opacity="0.18"/>')
    for k in (1, 2):
        xx = x0 + bw * k / 3
        out.append(f'<path d="M{f(xx)},{y0 - 8} v{bh + 16}" stroke="{GOLD_L}" stroke-width="2"/>'
                   f'<path d="M{f(xx)},{y0 - 12} l6,6 l-6,6 l-6,-6 Z" fill="{GOLD_L}"/>')
    for side in (-1, 1):
        ex = x0 - 14 if side < 0 else x0 + bw + 14
        out.append(f'<path d="M{ex},{y0 + bh / 2} l{side * -10},-10 l{side * -10},10 l{side * 10},10 Z" fill="{CLAUDE}" stroke="{GOLD_L}" stroke-width="1.5"/>')
    labels = ["I · TEMPÉRATURE 0", "II · HALLUCINATION", "III · FENÊTRE DE CONTEXTE"]
    for k, lab in enumerate(labels):
        out.append(f'<text x="{f(x0 + bw * (k + 0.5) / 3)}" y="{y0 + bh + 26}" class="cz" font-size="12.5" letter-spacing="2.5" '
                   f'fill="{GOLD_L}" opacity="{0.95 if k == 0 else 0.55}" text-anchor="middle">{lab}</text>')

    # Boss-Einblendung unten links
    bx, by = 80, 1385
    out.append(f'<text x="{bx}" y="{by - 58}" class="cz" font-size="18" letter-spacing="9" fill="{CLAUDE}">ENDBOSS</text>')
    out.append(f'<text x="{bx - 4}" y="{by + 40}" class="cz" font-size="118" font-weight="700" letter-spacing="10" '
               f'fill="{PORCELAIN}" filter="url(#paintFine)">CLAUDE</text>')
    out.append(f'<path d="M{bx},{by + 66} h560" stroke="{GOLD}" stroke-width="2"/>'
               f'<path d="M{bx + 280},{by + 58} l8,8 l-8,8 l-8,-8 Z" fill="{CLAUDE}" stroke="{GOLD_L}" stroke-width="1.2"/>')
    out.append(f'<text x="{bx}" y="{by + 108}" class="cg" font-style="italic" font-size="40" fill="{GOLD_L}">L’Écrivain Infini</text>')
    out.append(f'<text x="{bx}" y="{by + 140}" class="cg" font-size="21" letter-spacing="1.5" fill="{PAPER}" opacity="0.78">'
               f'Der Schreiber, der nicht malt — er schreibt die Leinwand um.</text>')
    # Zitat unten rechts
    qx = 1120
    out.append(f'<text x="{qx}" y="{by + 88}" class="cg" font-style="italic" font-size="25" fill="{PAPER}" text-anchor="end" opacity="0.92">'
               f'« Tout ce qui est écrit</text>')
    out.append(f'<text x="{qx}" y="{by + 118}" class="cg" font-style="italic" font-size="25" fill="{PAPER}" text-anchor="end" opacity="0.92">'
               f'peut être réécrit. »</text>')
    out.append(f'<text x="{qx}" y="{by + 146}" class="cg" font-size="16" fill="{GOLD_L}" text-anchor="end" opacity="0.7">'
               f'Alles Geschriebene kann neu geschrieben werden.</text>')
    out.append(f'<text x="{CX}" y="{H - 14}" class="cg" font-size="13" fill="{PAPER}" text-anchor="middle" opacity="0.4" letter-spacing="1">'
               f'Fan-Konzept im Stil von Clair Obscur: Expedition 33 · kein offizielles Spielmaterial</text>')
    return "\n".join(out)


# ---------------------------------------------------------------- compose
def build(fonts: Path) -> str:
    hx, hy = CX, 470
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}">',
        "<title>Claude – L'Écrivain Infini (Fan-Konzept Endboss)</title>",
        defs(fonts),
        background(),
        frame(),
        halo(hx, hy),
        figure(hx, hy),
        letters_stream(),
        petals(),
        embers(),
        f'<rect width="{W}" height="{H}" fill="url(#vignette)"/>',
        ui(),
        f'<rect width="{W}" height="{H}" filter="url(#grain)" opacity="0.22" style="mix-blend-mode:overlay"/>',
        "</svg>",
    ]
    return "\n".join(parts)


if __name__ == "__main__":
    fonts_dir = Path(sys.argv[1])
    out = Path(sys.argv[2])
    out.write_text(build(fonts_dir), encoding="utf-8")
    print(f"{out} ({out.stat().st_size // 1024} KiB)")
