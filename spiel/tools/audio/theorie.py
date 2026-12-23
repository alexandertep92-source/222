"""Arschhero – prüft die Noten rechnerisch: Tonart, Reibungen, Stimmführung, Umfang, Tonsprünge.

    python3 theorie.py            alle Stücke; Rückgabewert 1, wenn etwas auffällt
"""
import sys

import noten as K

NAME = ['C', 'Cis', 'D', 'Es', 'E', 'F', 'Fis', 'G', 'Gis', 'A', 'B', 'H']


def nn(q):
    return f'{NAME[q % 12]}{q // 12 - 1}'


def satz_zu_noten(S, v=70):
    return [(b, d, q, v) for b, d, k in S for q in k]


def pruefe(name, spuren, akk, leiter, ausnahmen, melodien, umfang):
    """spuren: Name -> Noten; leiter: erlaubte Tonklassen; ausnahmen: Akkord -> zusätzliche Tonklassen."""
    fehler, hinweise = [], []
    alle = [(b, d, q, s) for s, n in spuren.items() for b, d, q, _ in n]
    # 1. Tonart
    fremd = 0
    for b, d, q, s in alle:
        a = K.akk_bei(akk, b)
        if q % 12 not in leiter and q % 12 not in K.AKK[a] and q % 12 not in ausnahmen.get(a, ()):
            fremd += 1
            fehler.append(f'{name}: Takt {b // 4 + 1:.0f} Schlag {b % 4 + 1:.2f} {s}: {nn(q)} passt nicht zu {a}')
    # 2. Akkordtöne auf betonten Zählzeiten
    gesamt = treffer = 0
    for b, d, q, s in alle:
        if d >= 0.9 or b % 2 == 0:
            gesamt += 1
            treffer += q % 12 in K.AKK[K.akk_bei(akk, b)]
    # 3. Reibungen: Halbton oder große Septime/kleine None zwischen gleichzeitigen Tönen über eine halbe Zählzeit
    reib = []
    for i, (b, d, q, s) in enumerate(alle):
        for b2, d2, q2, s2 in alle[i + 1:]:
            if s == s2 and s in ('Fläche', 'Chor'):
                continue
            ueber = min(b + d, b2 + d2) - max(b, b2)
            if ueber < 0.45:
                continue
            iv = abs(q - q2)
            if iv in (1, 13) or (iv == 11 and min(q, q2) > 57):
                a = K.akk_bei(akk, max(b, b2))
                reib.append((max(b, b2), s, nn(q), s2, nn(q2), a, ueber))
    for b, s, q, s2, q2, a, u in reib:
        hinweise.append(f'{name}: Takt {b // 4 + 1:.0f} Schlag {b % 4 + 1:.2f}: {s} {q} gegen {s2} {q2} über {a} ({u:.2f} Schläge)')
    # 4. Melodie: Umfang, Sprünge, Auflösung des Leittons
    for s in melodien:
        n = sorted(spuren[s])
        q = [x[2] for x in n]
        sp = [abs(y - x) for x, y in zip(q, q[1:])]
        gross = sum(1 for x, y in zip(n, n[1:]) if abs(x[2] - y[2]) > 12 and y[0] - (x[0] + x[1]) < 1)   # nach einer Pause beginnt eine neue Phrase
        schritte = sum(1 for x in sp if x <= 2) / len(sp)
        print(f'  {s}: {nn(min(q))}–{nn(max(q))}, {len(q)} Töne, Schritte {schritte * 100:.0f} %, größter Sprung {max(sp)} Halbtöne')
        if gross:
            fehler.append(f'{name}: {s} hat {gross} Sprünge über eine Oktave')
    # 5. Bass gegen Melodie: offene Quint-/Oktavparallelen auf den Taktschwerpunkten
    par = 0
    if 'Bass' in spuren:
        def bei(sp, t):
            return next((q for b, d, q, _ in spuren[sp] if b - 1e-6 <= t < b + d - 1e-6), None)
        for s in melodien:
            vorher = None
            for t in range(0, int(akk[-1][0] + akk[-1][1]), 2):
                x, y = bei('Bass', t), bei(s, t)
                if x is None or y is None:
                    vorher = None
                    continue
                if vorher and (y - x) % 12 == (vorher[1] - vorher[0]) % 12 and (y - x) % 12 in (0, 7) and x != vorher[0] and (x - vorher[0]) * (y - vorher[1]) > 0:
                    par += 1
                    hinweise.append(f'{name}: Takt {t // 4 + 1} Schlag {t % 4 + 1}: {"Oktav" if (y - x) % 12 == 0 else "Quint"}parallele Bass/{s}')
                vorher = (x, y)
    # 6. Umfang der Instrumente
    for s, (lo, hi) in umfang.items():
        for b, d, q, _ in spuren.get(s, []):
            if not lo <= q <= hi:
                fehler.append(f'{name}: {s} {nn(q)} außerhalb des Umfangs (Takt {b // 4 + 1:.0f})')
    print(f'  {len(alle)} Noten, leiterfremd {fremd}, Akkordtöne auf schweren/langen Noten {treffer / gesamt * 100:.0f} %, Reibungen {len(reib)}, Parallelen {par}')
    return fehler, hinweise


def alles():
    F, H = [], []
    dor, moll, dur = (2, 4, 5, 7, 9, 11, 0), (2, 4, 5, 7, 9, 10, 0), (2, 4, 6, 7, 9, 11, 1)
    print('Runde (D dorisch, 132/min, 56 Takte)')
    f, h = pruefe('Runde', {
        'Bass': K.r_bass(), 'Marimba': K.r_marimba(), 'Zupfstreicher': K.r_zupf(), 'Melodie': K.r_melodie(), 'Hörner': K.N(K.R_HORN, 1), 'Streicher': K.r_streicher(),
        'Fläche': satz_zu_noten(K.r_flaeche()), 'RUMMS-Akkord': K.r_rumms_akkord()}, K.R_AKK, dor, {'Bb': (10,), 'Gm': (10,), 'A': (1, 11), 'C': (10,), 'F': (10,), 'Dm': (10,)}, ['Melodie', 'Hörner'],
        {'Bass': (28, 50), 'Marimba': (45, 96), 'Hörner': (41, 77), 'Streicher': (48, 88)})
    F += f; H += h
    print('Boss (D-Moll/phrygisch, 144/min, 32 Takte)')
    f, h = pruefe('Boss', {'Bass': K.b_ostinato(), 'Blech': K.N(K.B_BLECH, 1), 'Chor oben': K.N(K.B_CHOR, 1), 'Geigen': K.b_geigen(), 'Fläche': satz_zu_noten(K.b_flaeche())},
                  K.B_AKK, moll + (3,), {'A': (1, 10), 'Eb': (3, 10)}, ['Blech', 'Chor oben'], {'Bass': (28, 52), 'Blech': (40, 72), 'Geigen': (55, 96)})
    F += f; H += h
    print('Titel (D-Dur, 104/min, 32 Takte)')
    f, h = pruefe('Titel', {'Bass': K.t_bass(), 'Melodie': K.t_melodie(), 'zweite Stimme': K.t_zweite(), 'Echo': K.N(K.T_ECHO, 1), 'Zupfgitarre': K.t_picking(), 'Fläche': satz_zu_noten(K.t_flaeche())},
                  K.T_AKK, dur, {}, ['Melodie'], {'Bass': (28, 50), 'Zupfgitarre': (40, 79)})
    F += f; H += h
    print('Sieg (D-Dur)')
    f, h = pruefe('Sieg', {'Bass': K.N(K.S_TIEF, 1), 'Melodie': K.N(K.S_MEL, 1), 'zweite Stimme': K.N(K.S_UNTER, 1)}, K.S_AKK, dur, {}, ['Melodie'], {})
    F += f; H += h
    print('Niederlage (D-Moll)')
    f, h = pruefe('Niederlage', {'Bass': K.N(K.V_BASS, 1), 'Melodie': K.N(K.V_MEL, 1)}, K.V_AKK, moll, {'A': (1,)}, ['Melodie'], {})
    F += f; H += h
    return F, H


if __name__ == '__main__':
    F, H = alles()
    print(f'\nHinweise ({len(H)}):')
    for x in H:
        print(' ', x)
    print(f'\nFehler ({len(F)}):')
    for x in F:
        print(' ', x)
    sys.exit(1 if F else 0)
