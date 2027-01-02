"""Zeichnet den Schriftzug „ARSCHHERO“ auf dem Schwert als web/logo.svg.

Die Buchstaben sind Umrisse der Schrift Piedra (OFL), jeder einzeln gedreht und so weit zusammengeschoben,
bis der Abstand zum Nachbarn stimmt: „ARSCH“ aus Stahl, „HERO“ aus Glut, das O mit Hörnern und Augen.
Maße: Versalhöhe = 100 Einheiten.
Aufruf (braucht fonttools und brotli): python logo.py ../web/fonts/piedra-latin-400-normal.woff2 ../web/logo.svg
"""
import math
import random
import sys

from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

schrift = TTFont(sys.argv[1])
GS, CM = schrift.getGlyphSet(), schrift.getBestCmap()
TINTE, TIEFE = '#0b080d', 12  # Umriss, Dicke der Buchstaben nach unten
# Zeichen, Drehung in Grad, Größe, Höhenversatz
WORT = [('A', -4, 1.06, 2), ('R', 2, 1.02, -2), ('S', -3, 1.04, 1), ('C', 3, 1.02, -2), ('H', -2, 1.05, 0),
        ('H', 2, 1.2, 3), ('E', -3, 1.18, -3), ('R', 2, 1.18, 2), ('O', 2, 1.24, -2)]
LUFT, SPALT, LANG = 7.5, 16, 700  # Abstand der Buchstaben, Abstand der beiden Wörter, ungefähre Länge


def rahmen(zeichen):
    stift = BoundsPen(GS)
    GS[CM[ord(zeichen)]].draw(stift)
    return stift.bounds


K = 100 / rahmen('H')[3]


def zahl(v):
    t = '%.1f' % v
    return t.rstrip('0').rstrip('.')


def abbildung(zeichen, x, grad, groesse, hoch):
    """Unten mittig bei x auf die leicht gebogene Grundlinie stellen (SVG: y nach unten)"""
    u = x / LANG * 2 - 1
    y, winkel = 120 + hoch + 2 * u * u, math.radians(grad + u)
    x0, _, x1, _ = rahmen(zeichen)
    ca, sa, m = math.cos(winkel) * K * groesse, math.sin(winkel) * K * groesse, (x0 + x1) / 2
    return ca, sa, sa, -ca, x - m * ca, y - m * sa


class Punkte(BasePen):
    """Umriss als dichte Punktliste, um Abstände zu messen"""
    def __init__(self, gs):
        super().__init__(gs)
        self.p = []

    def _moveTo(self, a):
        self.c = a
        self.p.append(a)

    def _lineTo(self, b):
        a = self.c
        self.p += [(a[0] + (b[0] - a[0]) * i / 8, a[1] + (b[1] - a[1]) * i / 8) for i in range(1, 9)]
        self.c = b

    def _curveToOne(self, a, b, d):
        c = self.c
        for i in range(1, 11):
            t, u = i / 10, 1 - i / 10
            self.p.append(tuple(u*u*u*c[k] + 3*u*u*t*a[k] + 3*u*t*t*b[k] + t*t*t*d[k] for k in (0, 1)))
        self.c = d


def setzen():
    pfade, nachbar, x = [], None, 0
    for i, (z, grad, gr, hoch) in enumerate(WORT):
        x0, _, x1, _ = rahmen(z)
        px = x + (x1 - x0) * K * gr / 2
        for _ in range(12):  # schieben, bis der kleinste Abstand stimmt
            stift = Punkte(GS)
            GS[CM[ord(z)]].draw(TransformPen(stift, abbildung(z, px, grad, gr, hoch)))
            links = min(p[0] for p in stift.p)
            if nachbar is None:
                px -= links
                continue
            m = min(math.hypot(a[0] - b[0], a[1] - b[1]) for a in nachbar for b in stift.p)
            if links <= min(p[0] for p in nachbar) + 25:
                m = -20
            px += (SPALT if i == 5 else LUFT) - m
        nachbar = stift.p
        x = max(p[0] for p in nachbar) + LUFT
        stift = SVGPathPen(GS, ntos=zahl)
        GS[CM[ord(z)]].draw(TransformPen(stift, abbildung(z, px, grad, gr, hoch)))
        pfade.append(stift.getCommands())
    xs, ys = [p[0] for p in nachbar], [p[1] for p in nachbar]  # das O
    return ''.join(pfade[:5]), ''.join(pfade[5:]), max(xs), (min(xs), min(ys), max(xs), max(ys))


def risse(breite):
    zufall, d = random.Random(5), ''
    for _ in range(15):
        x, y = zufall.uniform(0, breite), zufall.choice((zufall.uniform(0, 40), zufall.uniform(85, 125)))
        d += f'M{zahl(x)},{zahl(y)}'
        for _ in range(3):
            d += f'l{zahl(zufall.uniform(3, 9))},{zahl(zufall.uniform(-8, 8))}'
    return f'<path d="{d}"/>'


def stapel(namen, bis, schritt, farbe, strich, von=0):
    """Übereinander versetzte Kopien: ergibt die Dicke der Buchstaben"""
    kopien, y = '', von
    while y <= bis:
        kopien += ''.join(f'<use href="#{n}" y="{zahl(y)}"/>' for n in namen)
        y += schritt
    return f'<g fill="{farbe}" stroke="{farbe}" stroke-width="{strich}" stroke-linejoin="round">{kopien}</g>'


def verlauf(name, y0, y1, *stufen):
    s = ''.join(f'<stop offset="{o}" stop-color="{f}"/>' for o, f in stufen)
    return f'<linearGradient id="{name}" gradientUnits="userSpaceOnUse" x1="0" y1="{y0}" x2="0" y2="{y1}">{s}</linearGradient>'


arsch, hero, breite, ecke = setzen()
e = breite + 20  # hier beginnt die Schwertspitze
klinge = f'M-6,98 L{zahl(e)},96 L{zahl(e + 52)},113 L{zahl(e)},130 L-6,128 Z'
griff = 'M-50,106 H-14 V120 H-50 Z'
parier = 'M-20,113 L-22,80 L-10,86 L-4,100 L-4,126 L-10,140 L-22,146 Z'  # Parierstange mit Zacken
knauf = 'M-50,113 L-58,101 L-68,113 L-58,125 Z'
schwert = ''.join(f'<path d="{p}"/>' for p in (klinge, griff, parier, knauf))
# Hörner und Augen sitzen am O
ox0, oy0, ox1, oy1 = ecke
m, b = (ox0 + ox1) / 2, ox1 - ox0
horn = lambda v: (f'M{zahl(m + v * b * .2)},{zahl(oy0 + 13)} Q{zahl(m + v * b * .5)},{zahl(oy0 + 6)} {zahl(m + v * b * .5)},{zahl(oy0 - 27)} '
                  f'Q{zahl(m + v * b * .8)},{zahl(oy0 + 4)} {zahl(m + v * b * .47)},{zahl(oy0 + 30)} Z')
hoerner = horn(-1) + horn(1)
ay = (oy0 + oy1) / 2
auge = lambda v: f'M{zahl(m + v * 2.5)},{zahl(ay + 5)} L{zahl(m + v * 14)},{zahl(ay - 7)} Q{zahl(m + v * 14)},{zahl(ay + 6)} {zahl(m + v * 7)},{zahl(ay + 8)} Z'
augen = auge(-1) + auge(1)
hoch = 210
teile = [
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-78 -28 {zahl(breite + 160)} {hoch}" width="{zahl(breite + 160)}" height="{hoch}">',
    '<title>Arschhero</title><defs>',
    verlauf('g', 14, 128, (0, '#ffffff'), (.3, '#d5ced9'), (.52, '#9d93a5'), (.54, '#7a7083'), (1, '#4a4251')),
    verlauf('r', -4, 130, (0, '#fff1b0'), (.3, '#ffb63c'), (.56, '#f2641f'), (1, '#a5181c')),
    verlauf('k', 96, 130, (0, '#f4eff6'), (.5, '#a79eae'), (.5, '#6d6476'), (1, '#99909f')),
    verlauf('n', -30, 40, (0, '#fff3d2'), (.5, '#c9a878'), (1, '#5e4028')),
    verlauf('b', 78, 148, (0, '#f0c987'), (.5, '#b98544'), (1, '#6b4620')),
    f'<path id="a" d="{arsch}"/><path id="h" d="{hero}"/><path id="o" d="{hoerner}"/><clipPath id="c"><use href="#a"/><use href="#h"/></clipPath></defs>',
    # Schwert unter den Buchstaben
    f'<g transform="translate(0 27)"><g stroke="{TINTE}" stroke-width="12" stroke-linejoin="round" fill="{TINTE}">{schwert}<g transform="translate(0 5)">{schwert}</g></g>',
    f'<path d="{klinge}" fill="url(#k)"/><path d="M0,113 H{zahl(e + 30)}" stroke="#3a333f" stroke-width="3"/><path d="{griff}" fill="#4a2a1c"/><path d="M-44,106l6,14M-35,106l6,14M-26,106l6,14" stroke="#241310" stroke-width="3"/>',
    f'<path d="{knauf}" fill="#d8333a" stroke="#ff9a7a" stroke-width="1.5"/><path d="{parier}" fill="url(#b)" stroke="#ffe2a8" stroke-width="1.5"/></g>',
    # Buchstaben: dunkler Umriss, Seitenfläche, Vorderseite mit heller Kante; innen im O glüht ein Blick
    stapel('aho', TIEFE + 4, 4, TINTE, 14),
    f'<ellipse cx="{zahl(m)}" cy="{zahl(ay)}" rx="{zahl(b * .3)}" ry="{zahl((oy1 - oy0) * .33)}" fill="#1a0a0c"/>',
    stapel('a', TIEFE, 3, '#2c2630', 2, 1),
    stapel('h', TIEFE, 3, '#5a0d14', 2, 1),
    '<use href="#o" fill="url(#n)" stroke="#fff6dc" stroke-width="1.2"/>',
    '<g stroke-width="2.4" stroke-linejoin="round"><use href="#a" fill="url(#g)" stroke="#fff"/><use href="#h" fill="url(#r)" stroke="#ffe9b0"/></g>',
    '<use href="#a" fill="url(#g)"/><use href="#h" fill="url(#r)"/>',
    f'<path d="{augen}" fill="#ffd94a" stroke="#ff5a1f" stroke-width="2.4" stroke-linejoin="round"/>',
    # Scharten: feine dunkle Risse quer durch die Buchstaben
    f'<g clip-path="url(#c)" fill="none" stroke="{TINTE}" stroke-opacity=".5" stroke-width="2">{risse(breite)}</g></svg>',
]
with open(sys.argv[2], 'w') as f:
    f.write(''.join(teile))
print(sys.argv[2], len(''.join(teile)), 'Zeichen', zahl(breite + 160), hoch)
