# Hinweise für Claude

- Alles gehört in dieses Repository (`222`). Geklonte oder übernommene Fremd-Repositories werden als Unterordner hier abgelegt (z. B. `prompts.chat/`), committet und gepusht – nicht außerhalb von `222` liegen lassen.
- `prompts.chat/` ist eine Kopie von https://github.com/f/prompts.chat (Stand `332cba7`) und hat mit der Flutter-App im Wurzelverzeichnis nichts zu tun.
- `clair-obscur-e33/` enthält eine Fan-Analyse zu Clair Obscur: Expedition 33 samt Boss-Bild (SVG/PNG, erzeugt mit `werkzeuge/endboss_bild.py`) und hat ebenfalls nichts mit der Flutter-App zu tun.
- `der-schreiber/` enthält die eigenständige Novelle „Die erste Nacht“ (Markdown und A5-PDF, gesetzt mit `werkzeuge/buch.py` und `werkzeuge/render_pdf.js`). Sie hat weder mit der Flutter-App noch mit Clair Obscur etwas zu tun. In `der-schreiber/anime-kampf/` liegt das 30-Sekunden-Kampfvideo „Der Schreiber gegen den Tilger“ (MP4) samt Quellen: `kampf.js` (Canvas-Animation), `render_video.js` (Einzelbilder per Playwright) und `ton.py` (synthetischer Ton).
