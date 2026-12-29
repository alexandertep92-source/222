"""App-Symbol, Teil 2: setzt den Ritter (ritter.png aus symbol.mjs) vor den roten Strahlenkranz.

Schreibt die Ebenen des Android-Symbols in allen Größen und web/icon.png.
Aufruf im Ordner spiel/tools (braucht pillow): python symbol.py ritter.png
"""
import math
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

S = 1296  # 108 dp in zwölffacher Größe; sichtbar sind davon die mittleren 72 dp
TINTE, MITTE = (27, 21, 48), (S * .53, S * .45)
SPIEL = Path(__file__).resolve().parent.parent


def kranz():
    n, q = 12, 2
    im = Image.new('RGB', (S * q, S * q), (206, 30, 58))
    d, (x, y), r = ImageDraw.Draw(im), (MITTE[0] * q, MITTE[1] * q), S * q * 1.5
    for i in range(n):
        a = .13 + 2 * math.pi * i / n
        b = a + math.pi / n
        d.polygon([(x, y), (x + r * math.cos(a), y + r * math.sin(a)), (x + r * math.cos(b), y + r * math.sin(b))], fill=(236, 58, 72))
    im = im.resize((S, S), Image.LANCZOS)
    weit = int(S * 2.4)
    g = Image.radial_gradient('L').resize((weit, weit), Image.BICUBIC)
    ox, oy = int(weit / 2 - MITTE[0]), int(weit / 2 - MITTE[1])
    g = g.crop((ox, oy, ox + S, oy + S))
    hell = g.point(lambda v: int(max(0, min(1, 1 - v / 255 / .28)) ** 1.3 * 242))
    dunkel = g.point(lambda v: int(max(0, min(1, (v / 255 - .27) / .32)) * 255))
    im = Image.composite(Image.new('RGB', (S, S), (255, 206, 70)), im, hell)
    return Image.composite(Image.new('RGB', (S, S), (96, 10, 56)), im, dunkel)


def ritter(datei, gr=1090, mitte=(676, 706)):
    im = Image.open(datei).convert('RGBA')
    farbe = ImageEnhance.Brightness(ImageEnhance.Color(ImageEnhance.Contrast(im.convert('RGB')).enhance(1.12)).enhance(1.15)).enhance(1.03).convert('RGBA')
    farbe.putalpha(im.getchannel('A'))
    farbe = farbe.resize((gr, gr), Image.LANCZOS)
    ebene = Image.new('RGBA', (S, S))
    ebene.paste(farbe, (int(mitte[0] - gr / 2), int(mitte[1] - gr / 2)), farbe)
    return ebene


def umriss(ebene, breit=20):
    a = ebene.getchannel('A').filter(ImageFilter.GaussianBlur(breit * .5)).point(lambda v: min(255, max(0, (v - 10) * 6)))
    for _ in range(2):
        a = a.filter(ImageFilter.GaussianBlur(breit * .35)).point(lambda v: min(255, max(0, (v - 24) * 5)))
    rand = Image.new('RGBA', (S, S), TINTE + (0,))
    rand.putalpha(a)
    rand.alpha_composite(ebene)
    return rand


def einfarbig(ebene):
    """Für einfarbige Symbole ab Android 13: Flächen deckend, Linien und Augen frei"""
    hell = ebene.convert('L').filter(ImageFilter.GaussianBlur(2)).point(lambda v: max(0, min(255, (v - 52) * 7)))
    im = Image.new('RGBA', (S, S), (255, 255, 255, 0))
    im.putalpha(ImageChops.multiply(hell, ebene.getchannel('A')))
    return im


held = ritter(sys.argv[1])
ebenen = {'background': kranz(), 'foreground': umriss(held), 'monochrome': einfarbig(held)}
for ordner, px in {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}.items():
    ziel = SPIEL / 'android/app/src/main/res' / f'mipmap-{ordner}'
    ziel.mkdir(exist_ok=True)
    for name, im in ebenen.items():
        im.resize((px, px), Image.LANCZOS).save(ziel / f'ic_launcher_{name}.webp', quality=92, method=6)
ganz = ebenen['background'].convert('RGBA')
ganz.alpha_composite(ebenen['foreground'])
rand = S // 6
web = ganz.crop((rand, rand, S - rand, S - rand)).resize((512, 512), Image.LANCZOS).convert('RGB')
web.quantize(255, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.FLOYDSTEINBERG).save(SPIEL / 'web/icon.png', optimize=True)
