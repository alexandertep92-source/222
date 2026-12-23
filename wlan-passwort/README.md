# WLAN-Passwort wiederfinden

Liest das WLAN-Passwort aus, das der eigene Rechner beim Verbinden gespeichert
hat. Es wird nichts geknackt oder erraten: War der Rechner nie mit dem Netz
verbunden, gibt es auch nichts zu finden.

## Benutzung am Computer

Voraussetzung: Python 3.8 oder neuer, keine Zusatzpakete.

    python wlan_passwort.py              # Liste anzeigen und auswählen
    python wlan_passwort.py "MeinWLAN"   # direkt anzeigen

| System  | Hinweis |
|---------|---------|
| Windows | Eingabeaufforderung als Administrator starten |
| macOS   | `python3` verwenden, die Schlüsselbund-Abfrage bestätigen |
| Linux   | benötigt NetworkManager (`nmcli`), eventuell `sudo` |

## Android

Android lässt normale Apps ohne Root nicht an gespeicherte WLAN-Passwörter,
deshalb läuft das Python-Skript dort nicht. Ab Android 10 zeigt das System das
Passwort aber selbst als QR-Code an:

1. Einstellungen, WLAN, beim verbundenen Netz auf das Zahnrad tippen.
2. "Teilen" oder "QR-Code" antippen und mit PIN oder Fingerabdruck bestätigen.
3. Oft steht das Passwort schon unter dem Code. Falls nicht: Screenshot machen
   und in der Web-App `android/index.html` auswählen.

Die Web-App liest das Bild direkt im Browser aus und lädt nichts hoch. Den
QR-Code entziffert [jsQR](https://github.com/cozmo/jsQR) 1.4.0 (Apache 2.0).

## Wo das Passwort liegt

| System  | Speicherort | Abfrage |
|---------|-------------|---------|
| Windows | WLAN-Profil, verschlüsselt | `netsh wlan export profile key=clear` |
| macOS   | Schlüsselbund | `security find-generic-password` |
| Linux   | meist `/etc/NetworkManager/system-connections/`, nur für root lesbar | `nmcli -s connection show` |

Unter Windows landen die exportierten Profile kurz in einem temporären Ordner,
der direkt danach gelöscht wird. Das Skript sendet nichts ins Netz.

## Experiment

**Frage:** Wer kommt an ein gespeichertes WLAN-Passwort heran?

1. Skript mit einem normalen Benutzerkonto starten, Ergebnis notieren.
2. Skript mit Administratorrechten starten, Ergebnis notieren.
3. Das eigene WLAN in den Einstellungen "vergessen" und erneut starten.
   Vorher das Passwort aufschreiben!

**Zu erwarten:** Schritt 1 hängt von System und Rechten ab, Schritt 2 zeigt das
Passwort, Schritt 3 findet nichts mehr. Das Passwort in eigenen Unterlagen
und Screenshots unkenntlich machen.

## Kein Gerät hat das Passwort gespeichert?

- Aufkleber am Router prüfen (gilt, solange das Passwort nie geändert wurde).
- Per LAN-Kabel auf die Router-Oberfläche gehen und es dort ansehen oder ändern.
- Router auf Werkseinstellungen setzen. Danach gilt wieder der Aufkleber,
  die Internet-Zugangsdaten müssen eventuell neu eingetragen werden.

## Tests

    python -m unittest
