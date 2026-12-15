# Video neu erzeugen

Voraussetzungen: Node mit Playwright (Chromium), Python 3, ffmpeg.

```sh
export WORK=/tmp/fluss-video
python3 bauen.py "$WORK"     # video.html aus der Film-Seite bauen
node rendern.js all          # 3.750 Einzelbilder, Tonspur und Vorschaubild nach $WORK
bash kodieren.sh             # H.264 + AAC, Lautheit auf −16 LUFS, Ergebnis in ../
```

`node rendern.js test` rendert nur vier Prüfbilder.
