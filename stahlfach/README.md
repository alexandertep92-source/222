# Stahlfach

Offline-Tresor für Android: Fotos, Videos, Dateien, Notizen und Passwörter,
verschlüsselt und nur auf dem eigenen Handy. Kein Konto, keine Cloud, keine
Internet-Berechtigung.

**Installieren:** [`Stahlfach.apk`](https://github.com/alexandertep92-source/222/releases/tag/stahlfach)
auf dem Handy herunterladen und öffnen (Android 10 oder neuer).

> **Vor dem ersten Einsatz wissen:** Ohne PIN kommt niemand mehr an den Inhalt,
> auch du nicht. Deinstallieren, „App-Daten löschen“ oder Handy zurücksetzen
> vernichtet alles. Ein Backup gibt es bewusst nicht; exportiere Wichtiges
> vorher selbst.

## Was die App kann

- **Medien:** Fotos und Videos aus der Galerie holen, Originale danach löschen
  lassen, ansehen (Zoom, Wischen, Video), wieder exportieren.
- **Dateien:** beliebige Dateitypen; PDF, Text und Musik öffnen direkt in der App.
- **Notizen und Passwörter:** mit Passwort-Generator. Kopiertes verschwindet
  nach 45 Sekunden aus der Zwischenablage.
- **Köder-PIN:** öffnet ein zweites, getrenntes Fach.
- **Schutz:** sperrt beim Verlassen und bei Bildschirm aus, blockiert
  Screenshots, erscheint nicht in der App-Übersicht, protokolliert falsche PINs,
  Wartezeit ab dem 5. Fehlversuch (30 s, dann jeweils doppelt, höchstens 1 h).

## Verschlüsselung

```
PIN ──Argon2id (64 MiB, 3 Runden, 4 Lanes)──► HMAC mit Schlüssel im Android Keystore ──► KEK
KEK ──AES-256-GCM──► Tresorschlüssel ──┬─► SQLCipher-Datenbank (Namen, Vorschauen, Notizen, Passwörter)
                                       └─► verpackt je Datei einen eigenen Zufallsschlüssel
Dateischlüssel ──AES-256-GCM in 64-KiB-Blöcken──► Datei
```

- Der Keystore-Schlüssel liegt in der Sicherheitshardware (StrongBox, sonst TEE)
  und lässt sich nicht auslesen. Kopierte Tresordateien kann man deshalb nicht
  auf einem anderen Rechner durchprobieren.
- Nichts wird entschlüsselt auf den Speicher gelegt. Videos, Musik und PDFs
  werden blockweise im Arbeitsspeicher entschlüsselt.
- Nach jedem Import wird die verschlüsselte Datei zurückgelesen und per SHA-256
  mit dem Original verglichen. Erst dann bietet die App das Löschen an.
- Beim Löschen wird zuerst der Dateischlüssel vernichtet, dann die Datei.

## Köder-PIN: was sie leistet und was nicht

Die Schlüsseldatei hat immer acht gleich aussehende Plätze, dazu acht
Datenbanken; unbenutzte sind Zufallsbytes. Im Köder verhält sich jedes Menü wie
in einem normalen Tresor ohne Köder. Der echte Tresor ist von dort weder zu
öffnen noch zu überschreiben.

Grenzen, die man kennen sollte:

- Die Android-App-Info zeigt den **gesamten** Speicherverbrauch. 20 GB Verbrauch
  bei drei Fotos im Köder fallen auf. Leg also auch dort glaubwürdig viel ab.
- Wer das Handy forensisch untersucht (Root, Speicherabbild), sieht Anzahl,
  Größe und Zeitpunkte der verschlüsselten Dateien und kann daraus auf ein
  zweites Fach schließen. Lesen kann er es nicht.
- Kein Schutz gegen ein bereits kompromittiertes Handy: Schadsoftware mit
  Root- oder Bedienungshilfen-Rechten sieht, was du siehst.

## Weitere bewusste Entscheidungen

- **Kein Fingerabdruck:** Einen Finger kann man dir auflegen, und er könnte
  nicht zwischen echtem Fach und Köder unterscheiden.
- **Datei-/Ordnerauswahl des Systems:** Solange sie offen ist, wartet die Sperre
  höchstens zwei Minuten. Bildschirm aus sperrt trotzdem sofort.
- **Protokoll:** Zeitpunkte, aber nicht die eingegebenen PINs (oft ist es die
  eigene mit Tippfehler). „Leeren“ wirkt nur im jeweiligen Fach, im Köder lassen
  sich also keine Spuren verwischen.

## Entwicklung

```bash
cd stahlfach
gradle testDebugUnitTest      # Krypto-Kern, Wartezeiten
gradle connectedDebugAndroidTest   # Gerät/Emulator; LÖSCHT vorhandene Tresordaten der Debug-App
gradle assembleRelease
```

`.github/workflows/stahlfach.yml` testet jeden Push auf Android 10 und 15,
prüft, dass die APK keine Netzwerk-Berechtigung hat, und veröffentlicht sie im
Release `stahlfach`. Signiert wird mit demselben Schlüssel wie der
Browser-Tresor (`android/signing/release.p12`, Secret `ANDROID_SIGNING_PASSWORD`).

| Pfad | Inhalt |
|---|---|
| `crypto/` | AES-GCM, Dateiformat, Schlüsselplätze, Argon2id, Keystore |
| `core/` | Datenbank, Sitzung, Sperre, Köder, Import/Export |
| `ui/` | Oberfläche (Jetpack Compose) |

Schrift: Barlow (OFL), Symbole: Material Symbols (Apache 2.0), siehe `lizenzen/`.
