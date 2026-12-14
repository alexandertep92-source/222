# YouTube-Kinderkanal: Videos per Code

Kindervideos, die komplett per Code entstehen: Animation, Sprecherstimme, Musik und Geräusche.
Hauptfigur ist **Klecks**, ein Farbklecks, der seine Farbe ändern kann.

## Folgen

| Folge | Thema | Alter | Länge | Dateien |
|---|---|---|---|---|
| 1 | Farben lernen | 2–4 | 1:10 | `output/farben-lernen/` |

Je Folge liegen in `output/<folge>/`:
- das Video (`.mp4`, 1920×1080, 30 fps, Lautheit ca. −14 LUFS wie von YouTube empfohlen)
- `thumbnail.png`: Vorschaubild (1280×720)
- `sprechertext.txt`: der gesprochene Text mit Zeitmarken
- `youtube-metadaten.md`: Titel, Beschreibung, Tags und Einstellungen zum Hochladen

## Aufbau

```
kidsvideo/          wiederverwendbarer Baukasten
  audio.py          Stimme (Piper), Musik, Geräusche, Abmischung
  draw.py           Farben, Bewegungen, Texte, Klecks, Objekte
  render.py         Zeitleiste, Szenenübergänge, Ausgabe als MP4
videos/
  farben_lernen.py  Drehbuch von Folge 1 (Szenen, Text, Timing)
assets/fonts/       Schrift Fredoka (SIL Open Font License)
```

Eine neue Folge ist eine neue Datei in `videos/`, die den Baukasten nutzt.

## Video erzeugen

Voraussetzungen: Python 3.11+, `ffmpeg` und unter Linux die Bibliothek `libegl1`.

```bash
pip install -r requirements.txt
python3 videos/farben_lernen.py            # ganzes Video + Vorschaubild (ca. 1 Minute)
python3 videos/farben_lernen.py --stills   # nur Standbilder zur schnellen Kontrolle
```

Beim ersten Lauf wird die deutsche Stimme (ca. 60 MB) automatisch nach `.cache/` geladen.

## Rechte

- Grafik, Animation, Musik und Geräusche: selbst per Code erzeugt, also keine fremden Rechte.
- Stimme „Thorsten“ (Piper): Datensatz CC0, gemeinfrei.
- Schrift Fredoka: SIL Open Font License, siehe `assets/fonts/OFL.txt`.
