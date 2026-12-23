#!/usr/bin/env python3
"""Schätzt, wie gut ein WPA2/WPA3-Passwort einem Offline-Angriff standhält.

WPA knackt man nicht am Router, sondern offline: Der Angreifer schneidet den
Handshake mit und probiert dann mit voller Rechenpower Passwörter durch. Wie
lange das dauert, hängt fast nur am Passwort. Dieses Skript rechnet das für
mehrere Angreifer-Stufen aus und prüft auf Wörterbuch-Schwächen.

Aufruf:
    python staerke.py                      Passwort verdeckt eingeben
    echo "pw" | python staerke.py          Passwort aus einer Pipe
    python staerke.py --wortliste rockyou.txt   zusätzlich gegen eine Liste prüfen

Das Passwort wird nur im Arbeitsspeicher benutzt, nirgends gespeichert oder
gesendet. Die Eingabe erscheint nicht im Terminal-Verlauf.
"""
import argparse
import getpass
import math
import sys

SEK_PRO_JAHR = 31_556_952          # 365,2425 Tage
UNIVERSUM_JAHRE = 1.38e10          # Alter des Universums, zum Vergleich

# Realistische WPA2-Durchsätze in Passwörtern pro Sekunde (hashcat, Modus 22000).
# WPA2 ist absichtlich langsam (PBKDF2, 4096 Runden), darum die niedrigen Zahlen.
ANGREIFER = [
    ("Laptop-Grafikkarte",        2e5),
    ("Eine High-End-GPU (RTX 4090)", 2e6),
    ("Rig mit 8 GPUs",            1.6e7),
    ("Cloud-Cluster (~100 GPUs)", 2e8),
]

# Die haeufigsten Passwoerter und WLAN-Klassiker. Steht eins davon hier,
# faellt es in Sekunden, egal wie "komplex" es aussieht.
TOP = {
    "12345678", "123456789", "1234567890", "password", "passwort", "qwertz",
    "qwertzuiop", "qwerty", "11111111", "00000000", "87654321", "admin123",
    "internet", "willkommen", "sommer2024", "password1", "passwort1",
    "superman", "iloveyou", "letmein", "dragon123", "fussball", "hallo123",
    "geheim12", "test1234", "changeme", "wlanpass", "123123123", "abcd1234",
}

SYMBOLE = 33   # Leerzeichen + uebliche Satz- und Sonderzeichen


def zeichenraum(pw):
    """Groesse des Zeichenraums, aus dem das Passwort stammen koennte."""
    raum = 0
    if any(c.islower() for c in pw):                       raum += 26
    if any(c.isupper() for c in pw):                       raum += 26
    if any(c.isdigit() for c in pw):                       raum += 10
    if any(not c.isalnum() for c in pw):                   raum += SYMBOLE
    return raum


def entropie_bits(pw):
    raum = zeichenraum(pw)
    return len(pw) * math.log2(raum) if raum else 0.0


def muster(pw):
    """Liste erkannter Schwaechen (einfache Heuristik, keine Garantie)."""
    treffer = []
    low = pw.lower()
    if low in TOP:
        treffer.append("steht in Listen der haeufigsten Passwoerter")
    if pw.isdigit():
        treffer.append("nur Ziffern (PIN-artig, winziger Zeichenraum)")
    if pw.isalpha() and pw.islower():
        treffer.append("nur Kleinbuchstaben")
    if len(set(pw)) <= max(1, len(pw) // 3):
        treffer.append("viele gleiche Zeichen")
    if pw[:-4].isalpha() and pw[-4:].isdigit() and len(pw) >= 6:
        treffer.append("Wort plus Zahl am Ende (haeufiges Muster, Regel-Angriff)")
    for folge in ("1234", "2345", "3456", "abcd", "qwer", "qwert", "asdf", "wert"):
        if folge in low:
            treffer.append(f"Tastatur-/Zahlenfolge '{folge}'")
            break
    return treffer


def zeit_text(log10_sek):
    """Macht aus einer Zeit (als Zehnerlogarithmus der Sekunden) Klartext."""
    log10_jahre = log10_sek - math.log10(SEK_PRO_JAHR)
    if log10_jahre < 0:                      # weniger als ein Jahr: echte Sekunden
        s = 10 ** log10_sek
        for teiler, name in ((1, "Sekunden"), (60, "Minuten"),
                             (3600, "Stunden"), (86400, "Tagen")):
            if s < teiler * 100:
                return f"{s / teiler:,.0f} {name}".replace(",", ".")
        return f"{s / 86400:,.0f} Tagen".replace(",", ".")
    if log10_jahre <= 4:
        return f"{10 ** log10_jahre:,.0f} Jahren".replace(",", ".")
    if log10_jahre <= 15:
        return f"{10 ** log10_jahre:.1e} Jahren".replace("e+0", "e").replace("e+", "e")
    return f"10^{log10_jahre:.0f} Jahren"


def bewertung(log10_jahre_cloud, schwach):
    if schwach:
        return "SEHR SCHWACH", "faellt ueber einen Woerterbuch-Angriff in Minuten"
    if log10_jahre_cloud < -2:   return "SEHR SCHWACH", "selbst bescheidene Hardware knackt es schnell"
    if log10_jahre_cloud < 0:    return "SCHWACH", "ein ernsthafter Angreifer schafft es in unter einem Jahr"
    if log10_jahre_cloud < 2:    return "MITTEL", "haelt Gelegenheitsangriffe auf, aber nicht beliebig lange"
    if log10_jahre_cloud < 9:    return "STARK", "praktisch nicht per Brute-Force zu knacken"
    return "SEHR STARK", "ausserhalb jeder realistischen Rechenleistung"


def analyse(pw, wortliste=None):
    print(f"\nLaenge:        {len(pw)} Zeichen")
    print(f"Zeichenraum:   {zeichenraum(pw)} moegliche Zeichen pro Stelle")
    print(f"Entropie:      ~{entropie_bits(pw):.0f} Bit")

    schwaechen = muster(pw)
    treffer_liste = None
    if wortliste:
        treffer_liste = pw in _lies_wortliste(wortliste)
        if treffer_liste:
            schwaechen.insert(0, f"steht in '{wortliste}'")

    # Brute-Force: im Schnitt die Haelfte des Raums. Alles im Log, damit auch
    # extrem lange Passwoerter nicht ueberlaufen.
    raum = zeichenraum(pw)
    log10_versuche = len(pw) * math.log10(raum) - math.log10(2) if raum else 0

    print("\nBrute-Force (im Schnitt), je nach Angreifer:")
    log10_jahre_cloud = 0
    for name, rate in ANGREIFER:
        log10_sek = log10_versuche - math.log10(rate)
        log10_jahre_cloud = log10_sek - math.log10(SEK_PRO_JAHR)
        print(f"  {name:<28} {zeit_text(log10_sek)}")

    stufe, satz = bewertung(log10_jahre_cloud, bool(schwaechen))
    print(f"\nUrteil: {stufe} - {satz}.")
    if schwaechen:
        print("Schwaechen:")
        for s in schwaechen:
            print(f"  - {s}")
        print("Die Brute-Force-Zeiten oben gelten NICHT: Angreifer probieren erst\n"
              "  Woerterbuecher und Regeln, nicht stur alle Kombinationen durch.")
    if wortliste and treffer_liste is False:
        print(f"Nicht in '{wortliste}' enthalten (exakte Treffer).")

    print("\nFaustregel: 12+ zufaellige Zeichen oder 4-5 zufaellige Woerter, plus\n"
          "WPA3 und abgeschaltetes WPS. Hardware wird schneller - plan Reserve ein.")


def _lies_wortliste(pfad):
    try:
        with open(pfad, encoding="utf-8", errors="ignore") as f:
            return {z.rstrip("\n") for z in f}
    except OSError as e:
        sys.exit(f"Wortliste nicht lesbar: {e}")


def passwort_holen():
    if not sys.stdin.isatty():
        pw = sys.stdin.readline().rstrip("\n")
    else:
        pw = getpass.getpass("WLAN-Passwort (Eingabe bleibt verborgen): ")
    if not pw:
        sys.exit("Kein Passwort eingegeben.")
    return pw


def main():
    p = argparse.ArgumentParser(description="WPA-Passwortstaerke schaetzen.")
    p.add_argument("--wortliste", help="Datei, gegen die exakt geprueft wird (z. B. rockyou.txt)")
    args = p.parse_args()
    try:
        analyse(passwort_holen(), args.wortliste)
    except (KeyboardInterrupt, EOFError):
        sys.exit("\nAbgebrochen.")


if __name__ == "__main__":
    main()
