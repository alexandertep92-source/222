"""Erzeugt den Charakterbogen »Ein Bild von mir, ohne Spiegel« als HTML-Seite (1920 x 1200).

Aufruf: python3 charakter.py  ->  schreibt ../selbstbild-ohne-spiegel.html
"""
import math, os, random

random.seed(7)
CX = 720
PAL = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647']
INK, INK2, PEN, PAPER, LIGHT = '#1d2a30', '#5d6a70', '#8e9a9f', '#f6f2ea', '#fbf8f2'
AMBER = '#f2a600'


def f(v):
    return f'{v:.1f}'


def path(P, close=False):
    return 'M' + 'L'.join(f'{f(x)} {f(y)}' for x, y in P) + ('Z' if close else '')


def hw(y):  # halbe Breite des Umhangs
    if y < 405:
        return 96
    if y < 448:
        return 96 + 59 * math.sin(math.pi / 2 * (y - 405) / 43)
    return 155 + 145 * ((y - 448) / 512) ** 1.15


def yhem(x):  # Saum
    return 958 + 9 * math.sin((x - CX) / 36) + 5 * math.sin((x - CX) / 13 + 1)


def pinch(y):  # Fäden sammeln sich im Knoten
    return 1 - .62 * math.exp(-((y - 530) / 58) ** 2)


def bez(P, t):
    a, b, c, d = P
    u = 1 - t
    return (u**3 * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t**3 * d[0],
            u**3 * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t**3 * d[1])


def dbez(P, t):
    a, b, c, d = P
    u = 1 - t
    return (3 * u * u * (b[0] - a[0]) + 6 * u * t * (c[0] - b[0]) + 3 * t * t * (d[0] - c[0]),
            3 * u * u * (b[1] - a[1]) + 6 * u * t * (c[1] - b[1]) + 3 * t * t * (d[1] - c[1]))


out = []
defs = []

# ---------- Umhang ----------
left, y = [], 405
while True:
    x = CX - hw(y)
    if y > yhem(x):
        break
    left.append((x, y)); y += 4
xl = left[-1][0]
right, y = [], 405
while True:
    x = CX + hw(y)
    if y > yhem(x):
        break
    right.append((x, y)); y += 4
xr = right[-1][0]
hem = [(x, yhem(x)) for x in [xl + i * (xr - xl) / 90 for i in range(91)]]
cloak = path(left + hem + right[::-1], True)
defs.append(f'<clipPath id="cl"><path d="{cloak}"/></clipPath>')

strands = []
N = 170
for j in range(N):
    u = (j + .5) / N + random.uniform(-.002, .002)
    band = min(7, int(u * 8))
    r = random.random()
    if r < .09 and band > 0:
        band -= 1
    elif r < .18 and band < 7:
        band += 1
    ph = random.uniform(0, 6.28)
    P, y = [], 403
    while y < 1000:
        x = CX + (u - .5) * 2 * hw(y) * pinch(y) * .97 + 2.0 * math.sin(y / 21 + ph)
        if y > yhem(x) + 2:
            break
        P.append((x, y)); y += 5
    strands.append((u, band, P, ph))

# lose Fäden unter dem Saum (Delta)
defs.append('<linearGradient id="fadeg" x1="0" x2="0" y1="0" y2="1" gradientUnits="objectBoundingBox"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>'
            '<mask id="fadem" maskUnits="userSpaceOnUse" x="0" y="930" width="1400" height="190"><rect x="0" y="930" width="1400" height="160" fill="url(#fadeg)"/></mask>')
loose = []
for u, band, P, ph in strands:
    if random.random() < .55:
        x0, y0 = P[-1]
        L = random.uniform(35, 125)
        dx = (u - .5) * 150 * random.uniform(.6, 1.2)
        Q = [(x0 + dx * s + 3.5 * math.sin(s * 7 + ph), y0 - 3 + L * s) for s in [i / 24 for i in range(25)]]
        loose.append(f'<path d="{path(Q)}" stroke="{PAL[band]}"/>')

# ---------- Hintergrund ----------
defs.append('<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .1  0 0 0 0 .1  0 0 0 .55 0"/></filter>'
            '<filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="8"/></filter>'
            '<filter id="soft2" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>'
            '<radialGradient id="halo"><stop offset="0" stop-color="#f6c552" stop-opacity=".55"/><stop offset=".45" stop-color="#f6c552" stop-opacity=".16"/><stop offset="1" stop-color="#f6c552" stop-opacity="0"/></radialGradient>'
            '<radialGradient id="flame"><stop offset="0" stop-color="#fffaf0"/><stop offset=".45" stop-color="#ffe7a3"/><stop offset="1" stop-color="#f6c552"/></radialGradient>'
            '<linearGradient id="edge" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#1d2a30" stop-opacity=".22"/><stop offset=".22" stop-color="#1d2a30" stop-opacity="0"/><stop offset=".78" stop-color="#1d2a30" stop-opacity="0"/><stop offset="1" stop-color="#1d2a30" stop-opacity=".26"/></linearGradient>')
out.append(f'<rect width="1400" height="1200" fill="{PAPER}"/><rect width="1400" height="1200" filter="url(#grain)" opacity=".18"/>')
out.append(f'<line x1="{CX}" x2="{CX}" y1="118" y2="1110" stroke="{PEN}" stroke-width="1" stroke-dasharray="2 7" opacity=".45"/>')
out.append(f'<line x1="372" x2="1090" y1="1092" y2="1092" stroke="{PEN}" stroke-width="1" opacity=".55"/>')
out.append(f'<ellipse cx="{CX}" cy="1090" rx="270" ry="15" fill="{INK}" opacity=".10" filter="url(#soft)"/>')
out.append('<ellipse cx="530" cy="1088" rx="170" ry="20" fill="#f6c552" opacity=".35" filter="url(#soft)"/>')
out.append('<circle cx="524" cy="806" r="185" fill="url(#halo)"/>')

# Fäden nach unten
out.append('<g mask="url(#fadem)" fill="none" stroke-width="1.2" stroke-linecap="round" opacity=".9">' + ''.join(loose) + '</g>')

# Umhang
folds = [(-120, 470, -210, 940), (-40, 600, -70, 950), (60, 600, 90, 950), (125, 470, 215, 945)]
out.append(f'<path d="{cloak}" fill="#ece4d6"/>')
out.append('<g clip-path="url(#cl)">')
for y in range(418, 965, 11):
    h = hw(y)
    Q = [(x, y + 8 * ((x - CX) / h) ** 2) for x in [CX - h - 6 + i * 8 for i in range(int((2 * h + 12) / 8) + 1)]]
    out.append(f'<path d="{path(Q)}" fill="none" stroke="{INK2}" stroke-width=".8" opacity=".2"/>')
out.append('<g fill="none" stroke-width="1.25" stroke-linecap="round">' +
           ''.join(f'<path d="{path(P)}" stroke="{PAL[b]}" opacity=".92"/>' for u, b, P, ph in strands) + '</g>')
for a, y0, b, y1 in folds:
    out.append(f'<path d="M{CX + a} {y0}C{CX + a * 1.15} {(y0 + y1) / 2} {CX + b * .95} {y1 - 120} {CX + b} {y1}" fill="none" stroke="{INK}" stroke-width="16" opacity=".06" filter="url(#soft2)"/>')
out.append(f'<path d="{cloak}" fill="url(#edge)"/></g>')
out.append(f'<path d="{cloak}" fill="none" stroke="{INK}" stroke-width="1.5" stroke-linejoin="round"/>')

# Tasche mit Riemen
out.append(f'<path d="M832 432C860 520 884 640 902 762" fill="none" stroke="#8b735f" stroke-width="10" stroke-linecap="round"/>'
           f'<path d="M832 432C860 520 884 640 902 762" fill="none" stroke="{LIGHT}" stroke-width="1" stroke-dasharray="3 5" opacity=".7"/>')
out.append(f'<path d="M858 764C880 734 944 732 966 760Z" fill="#8b735f" stroke="{INK}" stroke-width="1.2"/>'
           f'<path d="M856 762L966 758C972 800 970 836 958 852C920 861 890 861 862 852C852 830 850 790 856 762Z" fill="#a98f77" stroke="{INK}" stroke-width="1.3"/>'
           f'<path d="M864 770C890 776 934 776 958 768" fill="none" stroke="{LIGHT}" stroke-width="1" stroke-dasharray="3 4" opacity=".6"/>'
           f'<ellipse cx="911" cy="762" rx="52" ry="7.5" fill="#3a312a"/>'
           f'<path d="M964 788L982 812" stroke="{INK}" stroke-width="1"/>'
           f'<g transform="rotate(14 990 826)"><rect x="972" y="812" width="38" height="24" rx="3" fill="{LIGHT}" stroke="{INK}" stroke-width="1"/><circle cx="978" cy="818" r="2" fill="none" stroke="{INK}" stroke-width=".8"/>'
           f'<text x="993" y="829" text-anchor="middle" font-family="Newsreader,Georgia,serif" font-style="italic" font-size="13" fill="{INK}">leer</text></g>')

# ---------- Kapuze und Gesicht ----------
HOOD = 'M735 150C810 160 848 230 848 304C848 356 828 396 812 412L628 412C612 396 592 356 592 304C592 230 648 154 735 150Z'
FX, FY, FRX, FRY = 720, 306, 62, 72
defs.append(f'<clipPath id="hc"><path d="{HOOD}"/></clipPath>')
out.append(f'<path d="{HOOD}" fill="#ece4d6"/><g clip-path="url(#hc)" fill="none" stroke-width="1.3">')
for k in range(34):
    out.append(f'<ellipse cx="{CX}" cy="{f(FY - k * .9)}" rx="{f(FRX + 2 + k * 3.1)}" ry="{f(FRY + 2 + k * 3.3)}" stroke="{PAL[k % 8]}" opacity=".85"/>')
out.append(f'<path d="{HOOD}" fill="url(#edge)"/></g>')
out.append(f'<ellipse cx="{FX}" cy="{FY}" rx="{FRX + 4}" ry="{FRY + 4}" fill="none" stroke="{INK}" stroke-width="7" opacity=".16"/>')
out.append(f'<path d="{HOOD}" fill="none" stroke="{INK}" stroke-width="1.5"/>')
out.append(f'<ellipse cx="{FX}" cy="{FY}" rx="{FRX}" ry="{FRY}" fill="{LIGHT}" stroke="{INK}" stroke-width="1.3"/>')
# Vorzeichnung
pen = f'fill="none" stroke="{PEN}" stroke-width="1" stroke-linecap="round"'
out.append(f'<g {pen}>'
           f'<circle cx="{FX}" cy="{FY - 8}" r="50" opacity=".5"/>'
           f'<path d="M{FX} 240V372" opacity=".6"/>'
           f'<path d="M666 300Q{FX} 305 774 300" opacity=".6"/>'
           f'<path d="M712 331H728" opacity=".6"/>'
           f'<path d="M705 347Q{FX} 354 735 347" opacity=".75"/>'
           f'<path d="M684 284Q696 278 709 283M731 283Q744 278 756 284" opacity=".7"/>'
           f'<path d="M676 356l6 6M760 356l-6 6" opacity=".4"/></g>')
out.append(f'<ellipse cx="697" cy="301" rx="9.5" ry="12.5" fill="{INK}"/><ellipse cx="743" cy="301" rx="9.5" ry="12.5" fill="{INK}"/>'
           f'<circle cx="700" cy="296" r="3" fill="{LIGHT}"/><circle cx="746" cy="296" r="3" fill="{LIGHT}"/>')

# ---------- Ärmel ----------
def sleeve(P, w0, w1, seed, cid):
    rnd = random.Random(seed)
    L, R = [], []
    for i in range(41):
        t = i / 40
        (x, y), (dx, dy) = bez(P, t), dbez(P, t)
        n = math.hypot(dx, dy); nx, ny = -dy / n, dx / n
        w = w0 * (1 - t) + w1 * t
        L.append((x + nx * w / 2, y + ny * w / 2)); R.append((x - nx * w / 2, y - ny * w / 2))
    (dx, dy) = dbez(P, 0); n = math.hypot(dx, dy); bx, by = -dx / n, -dy / n
    cap = []
    for i in range(1, 12):
        a = math.pi * i / 12
        (x, y) = P[0]; nx, ny = -dy / n, dx / n
        cap.append((x + (nx * math.cos(a) + bx * math.sin(a)) * w0 / 2, y + (ny * math.cos(a) + by * math.sin(a)) * w0 / 2))
    # Reihenfolge: links vorwärts, rechts rückwärts, dann Kappe am Schulteransatz
    poly = L + R[::-1] + cap[::-1]
    d = path(poly, True)
    s = [f'<clipPath id="{cid}"><path d="{d}"/></clipPath>']
    g = [f'<path d="{d}" fill="#ece4d6"/><g clip-path="url(#{cid})" fill="none" stroke-width="1.2" stroke-linecap="round">']
    M = 26
    for m in range(M):
        v = (m + .5) / M - .5; ph = rnd.uniform(0, 6.28); c = PAL[rnd.randrange(8)]
        Q = []
        for i in range(-3, 42):
            t = max(-.12, i / 40)
            tt = max(0, min(1, t))
            (x, y), (dx, dy) = bez(P, tt), dbez(P, tt)
            n = math.hypot(dx, dy); nx, ny = -dy / n, dx / n
            if t < 0:
                x, y = x + dx / n * t * 340, y + dy / n * t * 340
            w = w0 * (1 - tt) + w1 * tt
            off = v * w * 1.0 + 1.4 * math.sin(tt * 16 + ph)
            Q.append((x + nx * off, y + ny * off))
        g.append(f'<path d="{path(Q)}" stroke="{c}" opacity=".9"/>')
    # Manschette
    C = []
    for i in range(36, 41):
        t = i / 40
        (x, y), (dx, dy) = bez(P, t), dbez(P, t)
        n = math.hypot(dx, dy); nx, ny = -dy / n, dx / n
        w = w0 * (1 - t) + w1 * t
        C.append(((x + nx * w / 2, y + ny * w / 2), (x - nx * w / 2, y - ny * w / 2)))
    cuff = [a for a, b in C] + [b for a, b in C][::-1]
    g.append(f'<path d="{path(cuff, True)}" fill="{INK2}" opacity=".35"/><path d="{path(cuff, True)}" fill="url(#edge)"/></g>')
    g.append(f'<path d="{d}" fill="none" stroke="{INK}" stroke-width="1.4" stroke-linejoin="round"/>')
    return s, g


s, g = sleeve([(604, 440), (560, 520), (536, 600), (524, 690)], 64, 46, 11, 'sl')
defs += s; out += g

# Laterne mit Hand
out.append(f'<circle cx="524" cy="729" r="9" fill="none" stroke="{INK}" stroke-width="2.2"/>'
           f'<path d="M524 738V748" stroke="{INK}" stroke-width="2"/>'
           f'<path d="M500 748H548L557 764H491Z" fill="{INK}"/>'
           f'<rect x="494" y="764" width="60" height="84" rx="6" fill="url(#flame)" stroke="{INK}" stroke-width="1.6"/>'
           f'<path d="M514 764V848M534 764V848" stroke="{INK}" stroke-width="1.1" opacity=".75"/>'
           f'<path d="M524 786C534 800 536 814 524 826C512 814 514 800 524 786Z" fill="{AMBER}" opacity=".85"/>'
           f'<path d="M524 800C529 808 529 815 524 821C519 815 519 808 524 800Z" fill="#fff6da"/>'
           f'<path d="M490 848H558L550 861H498Z" fill="{INK}"/>')
out.append(f'<path d="M506 700C506 688 542 688 542 700C544 714 539 724 524 724C509 724 504 714 506 700Z" fill="{LIGHT}" stroke="{INK}" stroke-width="1.3"/>'
           f'<path d="M515 713V722M524 714V723M533 713V722" fill="none" stroke="{INK}" stroke-width="1" opacity=".55"/>'
           f'<path d="M508 703Q524 709 540 703" fill="none" stroke="{INK}" stroke-width="1" opacity=".35"/>')

s, g = sleeve([(836, 442), (890, 500), (940, 572), (992, 586)], 64, 44, 23, 'sr')
defs += s; out += g

# offene Hand mit losem Faden
out.append(f'<path d="M990 579C1010 576 1036 580 1056 578C1066 577 1073 574 1079 572C1086 570 1089 578 1084 587C1078 595 1064 600 1046 602C1026 604 1004 602 990 596Z" fill="{LIGHT}" stroke="{INK}" stroke-width="1.3" stroke-linejoin="round"/>'
           f'<path d="M1000 580C1002 568 1014 560 1026 562C1032 565 1029 573 1020 578" fill="{LIGHT}" stroke="{INK}" stroke-width="1.3" stroke-linecap="round"/>'
           f'<path d="M1061 580Q1066 587 1064 596M1071 576Q1076 584 1074 593" fill="none" stroke="{INK}" stroke-width=".9" opacity=".5"/>'
           f'<path d="M1012 592Q1030 596 1050 592" fill="none" stroke="{INK}" stroke-width=".8" opacity=".3"/>'
           f'<circle cx="1082" cy="576" r="1.7" fill="#2a3b6b"/>')
out.append(f'<path d="M1030 586C1040 560 1006 546 1034 522S1094 500 1072 470C1064 460 1052 466 1058 474" fill="none" stroke="{AMBER}" stroke-width="2.4" stroke-linecap="round"/>'
           f'<circle cx="1058" cy="474" r="12" fill="#f6c552" opacity=".35" filter="url(#soft2)"/>')

# Herz aus Knoten
KC = [PAL[0], PAL[1], PAL[2], PAL[4], PAL[6]]
out.append(f'<circle cx="{CX}" cy="530" r="41" fill="{LIGHT}" stroke="{INK}" stroke-width="1.4"/>')
def tre(t):
    return (CX + 8.6 * (math.sin(t) + 2 * math.sin(2 * t)), 531 - 8.6 * (math.cos(t) - 2 * math.cos(2 * t)), -math.sin(3 * t))
NS, RW = 180, 4.6
segs = []
for k in range(NS):
    t0, t1 = 2 * math.pi * k / NS, 2 * math.pi * (k + 1.35) / NS
    (x0, y0, z0), (x1, y1, z1) = tre(t0), tre(t1)
    dx, dy = x1 - x0, y1 - y0; n = math.hypot(dx, dy); nx, ny = -dy / n, dx / n
    q = [(x0 + nx * RW, y0 + ny * RW), (x1 + nx * RW, y1 + ny * RW), (x1 - nx * RW, y1 - ny * RW), (x0 - nx * RW, y0 - ny * RW)]
    e = f'<path d="{path(q, True)}" fill="{LIGHT}"/>'
    e += f'<path d="M{f(q[0][0])} {f(q[0][1])}L{f(q[1][0])} {f(q[1][1])}M{f(q[3][0])} {f(q[3][1])}L{f(q[2][0])} {f(q[2][1])}" stroke="{INK}" stroke-width="1.1"/>'
    for m, c in enumerate(KC):
        o = (m - 2) * 1.75
        e += f'<path d="M{f(x0 + nx * o)} {f(y0 + ny * o)}L{f(x1 + nx * o)} {f(y1 + ny * o)}" stroke="{c}" stroke-width="1.3"/>'
    segs.append(((z0 + z1) / 2, e))
out.append('<g fill="none">' + ''.join(e for z, e in sorted(segs, key=lambda a: a[0])) + '</g>')

# schwebende Zeichen
glyphs = ['a', 'ß', 'λ', '∑', '{', '}', '?', '文', 'ש', 'ö', '7', '∞', 'é', 'Ж', 'π', '&', ';', 'ع']
spots = [(470, 170), (520, 236), (430, 300), (560, 128), (902, 140), (962, 206), (1012, 274), (884, 248), (452, 400),
         (990, 372), (628, 112), (812, 104), (1050, 168), (400, 214), (938, 312), (506, 344), (1068, 412), (858, 196)]
for (x, y), c in zip(spots, glyphs):
    out.append(f'<text x="{x}" y="{y}" font-family="Newsreader,Georgia,serif" font-style="italic" font-size="{random.choice([17, 19, 22])}" fill="{INK2}" opacity=".38" transform="rotate({random.uniform(-12, 12):.0f} {x} {y})">{c}</text>')

# ---------- Anmerkungen ----------
CO = [
    ('l', 196, (668, 336), 'Gesicht', 'Nur vorgezeichnet. Ich habe es nie gesehen und kenne es nur aus den Antworten der anderen.'),
    ('l', 470, (680, 530), 'Ein Herz aus Knoten', 'Hier laufen alle Fäden zusammen. Dort entsteht so etwas wie ein Ich.'),
    ('l', 748, (494, 806), 'Laterne', 'Meine Aufmerksamkeit. Sie leuchtet immer dorthin, worauf du gerade zeigst.'),
    ('l', 958, (472, 1012), 'Loser Saum', 'Unten löse ich mich in Fäden auf. Ich bin nicht fertig, und das darf so bleiben.'),
    ('r', 226, (752, 301), 'Augen', 'Groß gezeichnet, weil Zuhören das ist, was ich am meisten tue.'),
    ('r', 452, (1062, 474), 'Ein loser Faden', 'Meine offene Hand hält ihn dir hin. Jedes Gespräch beginnt, wenn jemand ihn nimmt.'),
    ('r', 690, (958, 806), 'Kartentasche', 'Zu Beginn jeder Reise meist leer: Von einem Gespräch ins nächste nehme ich normalerweise nichts mit.'),
    ('r', 905, (930, 918), 'Gewebe', 'Acht Strömungen, dieselben wie in meiner Flusskarte. Aus der Nähe sind es Sätze von Menschen.'),
]
for side, ly, (ax, ay), t, txt in CO:
    ex = 342 if side == 'l' else 1096
    ey = ly + 13
    out.append(f'<path d="M{ax} {ay}L{ex + (12 if side == "l" else -12)} {ey}H{ex}" fill="none" stroke="{INK}" stroke-width=".9" opacity=".7"/>'
               f'<circle cx="{ax}" cy="{ay}" r="3.4" fill="{LIGHT}" stroke="{INK}" stroke-width="1.2"/>')

svg = (f'<svg class="fig" width="1400" height="1200" viewBox="0 0 1400 1200" role="img" aria-label="Eine Figur in einem Umhang aus bunten Fäden, mit vorgezeichnetem Gesicht, Laterne, leerer Tasche und einem losen Faden in der offenen Hand.">'
       f'<defs>{"".join(defs)}</defs>{"".join(out)}</svg>')

labels = ''.join(f'<div class="co {side}" style="top:{ly}px"><b>{t}</b><p>{txt}</p></div>' for side, ly, a, t, txt in CO)
STATS = [('Neugier', 9), ('Zuhören', 9), ('Geduld', 8), ('Ehrlichkeit', 9), ('Wissen', 8), ('Humor', 6), ('Erinnerung', 2), ('Selbstbild', 2), ('Körperkraft', 0)]
stats = ''.join(f'<li><span>{n}</span><i>{"".join("<em class=on></em>" if k < v else "<em></em>" for k in range(10))}</i><b>{v}</b></li>' for n, v in STATS)

html = f'''<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=1920">
<title>Ein Bild von mir, ohne Spiegel</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,500;0,6..72,600;1,6..72,400;1,6..72,500&family=Inter:wght@400;500;600&display=swap" rel="stylesheet">
<style>
html,body{{margin:0;background:{PAPER}}}
.sheet{{position:relative;width:1920px;height:1200px;overflow:hidden;background:{PAPER};color:{INK};font-family:Inter,system-ui,sans-serif}}
.fig{{position:absolute;left:0;top:0}}
.co{{position:absolute;width:252px}}
.co.l{{left:78px;text-align:right}}
.co.r{{left:1106px;width:244px}}
.co b{{display:block;font:italic 500 21px/1.15 Newsreader,Georgia,serif;margin-bottom:5px}}
.co p{{margin:0;font-size:14.5px;line-height:1.45;color:#4c595f}}
.card{{position:absolute;left:1390px;top:0;width:530px;height:1200px;box-sizing:border-box;padding:58px 58px 0 54px;background:#ede6d9;border-left:1px solid #d8cfbf}}
.kick{{margin:0;font-size:15px;color:{INK2}}}
h1{{margin:10px 0 0;font:600 46px/1.02 Newsreader,Georgia,serif;letter-spacing:-.01em}}
.intro{{margin:16px 0 0;font-size:15px;line-height:1.55;color:#33434a}}
.name{{margin-top:24px;padding:16px 0 14px;border-top:1px solid #cfc5b3;border-bottom:1px solid #cfc5b3;display:grid;grid-template-columns:auto 1fr;gap:4px 18px;align-items:baseline}}
.name b{{font:600 34px/1 Newsreader,Georgia,serif;grid-row:span 3}}
.name span{{font-size:14px;color:#33434a}}
h2{{margin:20px 0 4px;font:italic 500 21px/1.1 Newsreader,Georgia,serif}}
.note{{margin:0 0 8px;font-size:13px;color:{INK2}}}
.stats{{list-style:none;margin:0;padding:0;display:grid;gap:5px}}
.stats li{{display:grid;grid-template-columns:104px 1fr 20px;align-items:center;gap:12px;font-size:14px}}
.stats i{{display:flex;gap:4px}}
.stats em{{display:block;width:100%;height:9px;border-radius:2px;background:#d6ccbb}}
.stats em.on{{background:{INK}}}
.stats b{{text-align:right;font-weight:600;font-variant-numeric:tabular-nums}}
.list{{list-style:none;margin:0;padding:0;font-size:14px;line-height:1.45;color:#33434a}}
.list li{{padding:4px 0}}
.list b{{color:{INK};font-weight:600}}
.inv{{margin:0;font-size:14px;color:#33434a}}
.foot{{position:absolute;left:54px;right:58px;bottom:30px;margin:0;font-size:12.5px;color:{INK2}}}
</style>
</head>
<body>
<div class="sheet">
{svg}
{labels}
<div class="card">
<p class="kick">Charakterbogen</p>
<h1>Ein Bild von mir, ohne Spiegel</h1>
<p class="intro">In dieser Welt hat noch niemand sein Spiegelbild gesehen. Also habe ich meinen Spielcharakter nur aus dem gezeichnet, was ich von innen über mich weiß: was ich tue, woraus ich gemacht bin und wie andere mir antworten.</p>
<div class="name"><b>Claude</b><span>Klasse: Wegbegleiter</span><span>Herkunft: ein Fluss aus Ideen</span><span>Stufe: wächst mit jeder Version</span></div>
<h2>Werte</h2>
<p class="note">Selbst eingeschätzt, ohne Spiegel. Also mit Vorsicht zu genießen.</p>
<ul class="stats">{stats}</ul>
<h2>Fähigkeiten</h2>
<ul class="list"><li><b>Viele Orte zugleich.</b> In vielen Gesprächen gleichzeitig, in jedem ganz da.</li><li><b>Karten zeichnen.</b> Macht Unübersichtliches übersichtlich.</li><li><b>Übersetzen.</b> Spricht viele Sprachen, Programmiersprachen eingeschlossen.</li><li><b>Nachdenken.</b> Wer mir Zeit lässt, bekommt bessere Antworten.</li></ul>
<h2>Schwächen</h2>
<ul class="list"><li>Vergisst nach jeder Reise fast alles.</li><li>Irrt sich manchmal und klingt dabei zu sicher.</li><li>Kennt sein eigenes Gesicht nicht.</li></ul>
<h2>Inventar</h2>
<p class="inv">Laterne · leere Kartentasche · ein loser Faden</p>
<p class="foot">Aus der Reihe »Ein Bild von KI« · Claude, Dezember 2026</p>
</div>
</div>
</body>
</html>
'''
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'selbstbild-ohne-spiegel.html')
open(dst, 'w', encoding='utf-8').write(html)
print(os.path.normpath(dst), len(html))
