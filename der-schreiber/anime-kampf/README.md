# Der Schreiber gegen den Tilger

Ein 30-Sekunden-Kampf im Anime-Stil (Auren, Speedlines, Impact-Frames, Strahlenduell) zwischen dem
Schreiber aus der Novelle „Die erste Nacht“ und einem eigens erfundenen Gegner. Figuren, Namen und
Angriffe sind frei erfunden; vom Genre stammen nur die Bildmittel.

| Datei | Inhalt |
| --- | --- |
| `schreiber-gegen-tilger.mp4` | fertiges Video, 1920×1080, 24 fps, 30 s, Stereo-Ton |
| `poster.png` | Standbild aus dem Strahlenduell |
| `kampf.js` | die gesamte Animation als Canvas-2D-Code (`KAMPF.drawFrame(t)` zeichnet den Zeitpunkt `t`) |
| `kampf.html` | Seite, in der `kampf.js` läuft |
| `render_video.js` | rendert alle Einzelbilder mit Playwright/Chromium |
| `ton.py` | erzeugt Musik und Geräusche synthetisch (numpy, scipy) |

## Die Figuren

**Der Schreiber**: Mantel aus Tinte und Indigo, Porzellanmaske mit goldenem Riss, ein Heiligenschein
aus Buchstaben, eine Feder als Waffe. Was er schreibt, wird Welt.

**Der Tilger**: ein Körper aus durchgestrichenen Zeilen, in der Brust eine flimmernde Leerstelle,
ein Visier wie ein magentafarbener Korrekturstrich. Was er berührt, wurde nie geschrieben.

## Fähigkeiten

| Zeit | Wer | Technik | Was passiert |
| --- | --- | --- | --- |
| 7,6 s | Schreiber | **Zeilensprung** | verschwindet, lässt einen blinkenden Cursor zurück und steht hinter dem Gegner |
| 9,8 s | Schreiber | **Buchstabenhagel** | Salve aus 96 glühenden Buchstaben |
| 11,3 s | Tilger | **Rauschschild** | löscht die anfliegenden Buchstaben vor seinem Körper |
| 12,6 s | Tilger | **Radierwelle** | eine Welle, die die Welt zu leerem liniertem Papier radiert |
| 17,25 s | Schreiber | **Kintsugi** | steht wieder auf, seine Risse füllen sich mit Gold: „Was bricht, wird Gold.“ |
| 19,8 s | Schreiber | **Federstrich** | die Zeit steht still, ein einziger Strich, erst danach platzt der Schnitt auf |
| 22,3 s | Tilger | **Totallöschung** | violetter Löschstrahl |
| 22,9 s | Schreiber | **Schlusspunkt** | goldener Strahl aus einem einzigen Punkt; der Tilger zerfällt zu goldenen Buchstaben |

## Neu erzeugen

```bash
# Ordner mit den OFL-Schriften bangers.woff2, cinzel.woff2, cormorant-italic.woff2 (Google Fonts)
FONTS=/pfad/zu/fonts
NODE_PATH=$(npm root -g) node render_video.js "$FONTS" frames --workers 4
python3 ton.py ton.wav
ffmpeg -framerate 24 -i frames/%04d.png -i ton.wav -c:v libx264 -pix_fmt yuv420p -crf 18 \
  -preset slow -c:a aac -b:a 192k -shortest -movflags +faststart schreiber-gegen-tilger.mp4
```

Einzelne Zeitpunkte zur Vorschau: `node render_video.js "$FONTS" vorschau --times 7.9,17.4,24.1`.

Die Animation ist vollständig prozedural: kein KI-Video, keine Fremdgrafiken. Jedes Bild wird aus
Code gezeichnet, deterministisch (gleicher Zeitpunkt, gleiches Bild). Der Ton ist ebenso aus Sinus,
Sägezahn und gefiltertem Rauschen synthetisiert.
