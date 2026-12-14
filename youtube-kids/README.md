# YouTube-Kinderkanal: Videos per Code

Kindervideos, die komplett per Code entstehen: Animation, Sprecherstimme, Musik und Geräusche.
Hauptfigur ist **Klecks**, ein Farbklecks, der seine Farbe ändern kann.

## Folgen

| Folge | Thema | Alter | Länge | Dateien |
|---|---|---|---|---|
| 1 | Farben lernen | 2–4 | 1:09 | `output/farben-lernen/` |

Je Folge liegen in `output/<folge>/`:
- das Video (`.mp4`, 1920×1080, 30 fps, Lautheit ca. −14 LUFS wie von YouTube empfohlen)
- `thumbnail.png`: Vorschaubild (1280×720)
- `sprechertext.txt`: der gesprochene Text mit Zeitmarken
- `youtube-metadaten.md`: Titel, Beschreibung, Tags und Einstellungen zum Hochladen

## Aufbau

```
kidsvideo/          wiederverwendbarer Baukasten
  audio.py          Stimmen, Musik, Geräusche, Abmischung
  draw.py           Farben, Bewegungen, Texte, Klecks, Objekte
  render.py         Zeitleiste, Szenenübergänge, Ausgabe als MP4
videos/
  farben_lernen.py  Drehbuch von Folge 1 (Szenen, Text, Timing)
assets/fonts/       Schrift Fredoka (SIL Open Font License)
```

Eine neue Folge ist eine neue Datei in `videos/`, die den Baukasten nutzt.

## Stimmen

Standard ist die weibliche Stimme `victoria` mit „Kinder-Betonung“: Die Satzmelodie wird mit Praat
lebendiger gemacht (mehr Auf und Ab, etwas heller), wie Erwachsene mit Kleinkindern sprechen.
Begeisterte Sätze (Sprechanweisung mit „begeistert“, „stolz“ …) bekommen noch etwas mehr Schwung.
Mit `--stimme` lässt sich eine andere wählen:

| Name | Stimme | Qualität | Herkunft / Lizenz |
|---|---|---|---|
| `victoria` | weiblich, mit Kinder-Betonung | 24 kHz, Kokoro/StyleTTS2 | [kokoro-german-victoria](https://github.com/Benjamin-Wegener/kokoro-german-victoria-onnx-int8), Apache 2.0 |
| `victoria-natur` | dieselbe Stimme ohne Kinder-Betonung | 24 kHz | wie oben |
| `css10` | weiblich, Hörbuch-Sprecherin | 22 kHz | CSS10-Datensatz (Apache 2.0, LibriVox-Aufnahmen gemeinfrei) |
| `kerstin` | weiblich | 16 kHz | Piper, Datensatz CC0 |
| `ramona`, `eva` | weiblich | 16 kHz | Piper, Datensatz M-AILABS |
| `thorsten` | männlich | 16 kHz | Piper, Datensatz CC0 |
| `google:<Stimme>` | z. B. `google:de-DE-Chirp3-HD-Aoede` | sehr natürlich | Google Cloud Text-to-Speech, braucht API-Schlüssel |
| `gemini:<Stimme>` | z. B. `gemini:Sulafat`, Betonung per Anweisung | sehr natürlich | Google Gemini-TTS, braucht API-Schlüssel |

Hörproben (Victoria lebendig, Victoria natürlich, CSS10): `output/stimmproben/stimmproben.mp4`.

Für Google: Schlüssel in der Umgebungsvariable `GOOGLE_TTS_API_KEY` (in der Claude-Cloud-Umgebung setzt ihn der Netzwerk-Proxy ein).

## Eigene Stimme

Statt einer Computerstimme kann die eigene Aufnahme verwendet werden:

1. Sätze nach `output/<folge>/aufnahme-skript.md` der Reihe nach einsprechen, nach jedem Satz 2–3 Sekunden Pause.
   Versprecher einfach direkt wiederholen, es zählt die letzte Version.
2. `python3 videos/farben_lernen.py --aufnahme aufnahme.m4a` (auch mehrere Dateien nacheinander möglich).

`kidsvideo/aufnahme.py` säubert den Ton (Rumpeln, Rauschen, Lautstärke), schneidet an den Pausen,
entfernt wiederholte Sätze und ordnet alles den Sätzen des Drehbuchs zu. Die Animation passt sich
automatisch an die Länge der Sätze an.

## Video erzeugen

Voraussetzungen: Python 3.11+, `ffmpeg` und unter Linux die Bibliothek `libegl1`.

```bash
pip install -r requirements.txt
python3 videos/farben_lernen.py            # ganzes Video + Vorschaubild (ca. 1 Minute)
python3 videos/farben_lernen.py --stills   # nur Standbilder zur schnellen Kontrolle
```

Beim ersten Lauf wird die gewählte Stimme (ca. 20–70 MB) automatisch nach `.cache/` geladen.

## Rechte

- Grafik, Animation, Musik und Geräusche: selbst per Code erzeugt, also keine fremden Rechte.
- Stimmen: siehe Tabelle oben.
- Schrift Fredoka: SIL Open Font License, siehe `assets/fonts/OFL.txt`.
