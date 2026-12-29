"""Zeichnet den Schriftzug „ARSCHHERO“ auf dem Schwert als web/logo.svg.

Die Buchstaben sind Umrisse der Schrift Lilita One (OFL), jeder einzeln gedreht und so weit
zusammengeschoben, bis der Abstand zum Nachbarn stimmt. Maße: Versalhöhe = 100 Einheiten.
Aufruf (braucht fonttools und brotli): python logo.py ../web/fonts/lilita-one-latin-400-normal.woff2 ../web/logo.svg
"""
import math
import sys

from fontTools.pens.basePen import BasePen
from fontTools.pens.boundsPen import BoundsPen
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

schrift = TTFont(sys.argv[1])
GS, CM = schrift.getGlyphSet(), schrift.getBestCmap()
TINTE, TIEFE = '#1b1530', 13  # Umriss, Dicke der Buchstaben nach unten
# Zeichen, Drehung in Grad, Größe, Höhenversatz
WORT = [('A', -5, 1.04, 2), ('R', 2, 1.0, -3), ('S', -3, 1.0, 1), ('C', 3, 1.0, -3), ('H', -2, 1.02, 0),
        ('H', 3, 1.14, 3), ('E', -3, 1.12, -4), ('R', 2, 1.12, 2), ('O', 5, 1.16, -2)]
LUFT, SPALT, LANG = 9.6, 18, 810  # Abstand der Buchstaben, Abstand der beiden Wörter, ungefähre Länge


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
    return ''.join(pfade[:5]), ''.join(pfade[5:]), max(p[0] for p in nachbar)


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


arsch, hero, breite = setzen()
e = breite + 18  # hier beginnt die Schwertspitze
klinge = f'M-6,98 L{zahl(e)},98 L{zahl(e + 36)},113 L{zahl(e)},128 L-6,128 Z'
griff = 'M-46,105.5 H-14 V120.5 H-46 Z'
schwert = f'<path d="{klinge}"/><path d="{griff}"/><circle cx="-47" cy="113" r="9"/><rect x="-16" y="88" width="12" height="50" rx="6"/>'
teile = [
    f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="-62 -6 {zahl(breite + 126)} 186.9" width="{zahl(breite + 126)}" height="186.9">',
    '<title>Arschhero</title><defs>',
    verlauf('g', 14, 128, (0, '#fff6bf'), (.42, '#ffd23c'), (1, '#ff9d12')),
    verlauf('r', 4, 128, (0, '#ffb3a0'), (.42, '#ff5a5f'), (1, '#e5203f')),
    verlauf('k', 98, 128, (0, '#ffffff'), (.5, '#cfd9e6'), (.5, '#94a3bb'), (1, '#c3cedd')),
    f'<path id="a" d="{arsch}"/><path id="h" d="{hero}"/><clipPath id="c"><use href="#a"/><use href="#h"/></clipPath></defs>',
    # Schwert unter den Buchstaben
    f'<g transform="translate(0 27)"><g stroke="{TINTE}" stroke-width="13" stroke-linejoin="round" fill="{TINTE}">{schwert}<g transform="translate(0 6)">{schwert}</g></g>',
    f'<path d="{klinge}" fill="url(#k)"/><path d="{griff}" fill="#8a4a2a"/><path d="M-40,105.5l6,15M-31,105.5l6,15M-22,105.5l6,15" stroke="#5c2c1c" stroke-width="3"/>',
    '<circle cx="-47" cy="113" r="9" fill="#ffc52e"/><circle cx="-49" cy="110" r="3" fill="#fff3b0"/>',
    '<rect x="-16" y="88" width="12" height="50" rx="6" fill="#ffc52e"/><rect x="-14" y="91" width="4" height="40" rx="2" fill="#fff0a0"/></g>',
    # Buchstaben: dunkler Umriss, Seitenfläche, Vorderseite mit hellem Rand und Glanz
    stapel('ah', TIEFE + 5, 3, TINTE, 15),
    stapel('a', TIEFE, 2, '#a8560a', 3, 1),
    stapel('h', TIEFE, 2, '#8c1236', 3, 1),
    '<g stroke-width="3" stroke-linejoin="round"><use href="#a" fill="url(#g)" stroke="#fff3b8"/><use href="#h" fill="url(#r)" stroke="#ffc9b8"/></g>',
    '<use href="#a" fill="url(#g)"/><use href="#h" fill="url(#r)"/>',
    f'<path clip-path="url(#c)" fill="#fff" fill-opacity=".3" d="M-20,-20 H{zahl(breite + 20)} V62 Q{zahl(breite * .75)},44 {zahl(breite * .5)},60 T-20,66 Z"/></svg>',
]
with open(sys.argv[2], 'w') as f:
    f.write(''.join(teile))
print(sys.argv[2], len(''.join(teile)), 'Zeichen')
