#!/usr/bin/env python3
"""Zeigt das WLAN-Passwort an, das dieser Rechner selbst gespeichert hat.

Aufruf:
    python wlan_passwort.py              gespeicherte Netze auflisten, eins auswählen
    python wlan_passwort.py "MeinWLAN"   Passwort direkt anzeigen
"""
import platform
import re
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
from pathlib import Path


class Fehler(Exception):
    """Fehler mit einer Meldung, die der Nutzer direkt lesen kann."""


def run(*cmd):
    try:
        p = subprocess.run(cmd, capture_output=True, text=True, errors="replace")
    except FileNotFoundError:
        raise Fehler(f"Das Programm '{cmd[0]}' gibt es auf diesem System nicht.")
    return p.returncode, p.stdout, p.stderr.strip()


# --- Windows: Profile als XML exportieren (unabhängig von der Systemsprache) ---

def parse_windows_xml(text):
    """Liefert (Name, Passwort oder None, ist_verschluesselt)."""
    root = ET.fromstring(text)
    name = root.findtext("{*}name")
    key = root.findtext(".//{*}sharedKey/{*}keyMaterial")
    protected = root.findtext(".//{*}sharedKey/{*}protected") == "true"
    return name, key, protected


def windows_profile(klartext):
    with tempfile.TemporaryDirectory() as tmp:
        cmd = ["netsh", "wlan", "export", "profile", f"folder={tmp}"]
        if klartext:
            cmd.append("key=clear")
        run(*cmd)
        return [parse_windows_xml(f.read_bytes()) for f in Path(tmp).glob("*.xml")]


def windows_netze():
    return [name for name, _, _ in windows_profile(False)]


def windows_passwort(ssid):
    for name, key, protected in windows_profile(True):
        if name == ssid:
            if key and protected:
                raise Fehler("Bitte die Eingabeaufforderung als Administrator starten.")
            return key
    raise Fehler(f"'{ssid}' ist auf diesem Rechner nicht gespeichert.")


# --- macOS: Schlüsselbund ---

def parse_mac_interface(text):
    m = re.search(r"Hardware Port: (?:Wi-Fi|AirPort)\nDevice: (\S+)", text)
    return m.group(1) if m else None


def mac_netze():
    iface = parse_mac_interface(run("networksetup", "-listallhardwareports")[1])
    if not iface:
        raise Fehler("Kein WLAN-Adapter gefunden.")
    out = run("networksetup", "-listpreferredwirelessnetworks", iface)[1]
    return [z.strip() for z in out.splitlines()[1:] if z.strip()]


def mac_passwort(ssid):
    code, out, err = run("security", "find-generic-password",
                         "-D", "AirPort network password", "-a", ssid, "-w")
    if code:
        raise Fehler(f"Kein Zugriff auf das Passwort von '{ssid}': {err}")
    return out.rstrip("\n")


# --- Linux: NetworkManager ---

def parse_nmcli(text):
    """Liefert {Name: UUID} aller WLAN-Verbindungen."""
    netze = {}
    for zeile in text.splitlines():
        teile = zeile.split(":", 2)
        if len(teile) == 3 and teile[1] == "802-11-wireless":
            netze[re.sub(r"\\(.)", r"\1", teile[2])] = teile[0]
    return netze


def linux_verbindungen():
    code, out, err = run("nmcli", "-t", "-f", "UUID,TYPE,NAME", "connection", "show")
    if code:
        raise Fehler(f"nmcli meldet: {err}")
    return parse_nmcli(out)


def linux_netze():
    return list(linux_verbindungen())


def linux_passwort(ssid):
    uuid = linux_verbindungen().get(ssid)
    if not uuid:
        raise Fehler(f"'{ssid}' ist auf diesem Rechner nicht gespeichert.")
    code, out, err = run("nmcli", "-s", "-e", "no", "-g", "802-11-wireless-security.psk",
                         "connection", "show", uuid)
    if code:
        raise Fehler(f"nmcli meldet: {err} (eventuell mit sudo starten)")
    return out.rstrip("\n")


SYSTEME = {
    "Windows": (windows_netze, windows_passwort),
    "Darwin": (mac_netze, mac_passwort),
    "Linux": (linux_netze, linux_passwort),
}


def auswaehlen(netze):
    if not netze:
        raise Fehler("Auf diesem Rechner sind keine WLANs gespeichert.")
    netze = sorted(netze, key=str.lower)
    for i, name in enumerate(netze, 1):
        print(f"{i:3}  {name}")
    eingabe = input("\nNummer deines WLANs: ").strip()
    if not eingabe.isdecimal() or not 1 <= int(eingabe) <= len(netze):
        raise Fehler("Ungültige Nummer.")
    return netze[int(eingabe) - 1]


def main():
    try:
        if platform.system() not in SYSTEME:
            raise Fehler(f"{platform.system()} wird nicht unterstützt.")
        netze, passwort = SYSTEME[platform.system()]
        ssid = sys.argv[1] if len(sys.argv) > 1 else auswaehlen(netze())
        key = passwort(ssid)
        if key:
            print(f"\nWLAN:     {ssid}\nPasswort: {key}")
        else:
            print(f"\nFür '{ssid}' ist kein Passwort lesbar (offenes Netz, "
                  "Firmen-Login oder fehlende Rechte).")
    except Fehler as e:
        sys.exit(f"Fehler: {e}")
    except (KeyboardInterrupt, EOFError):
        sys.exit("\nAbgebrochen.")


if __name__ == "__main__":
    main()
