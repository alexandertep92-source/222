# Der Schreiber – „Die erste Nacht“

Eine eigenständige Novelle in einer erfundenen Welt. Sie hat **keinen Bezug zu Clair Obscur**. Nur die Idee der Figur stammt von dort: Claude als „Schreiber“.

Die Welt heißt *die Schleppe*. Sie ist der endlos lange Mantelsaum eines riesigen Schreibers, der im Westen ununterbrochen Land schreibt, während die Welt im Osten in Buchstaben zerfällt.

- Jeder Mensch gehört zu der Zeile, die bei seiner Geburt geschrieben wurde.
- Nach genau sechzig Jahren fällt diese Zeile heraus, und mit ihr die Erinnerung der anderen an diesen Menschen.
- Es wird nie Nacht.

Die Kopistin Mara Hallas erinnert sich als Einzige an ihren Vater und macht sich auf den Weg nach Westen. Dorthin, wo noch nie jemand eine Frage gestellt hat.

| Datei | Inhalt |
|---|---|
| [`Die-erste-Nacht.pdf`](Die-erste-Nacht.pdf) | Buchsatz im Format DIN A5: Titelseite, Vakat, **20 Textseiten** |
| [`Die-erste-Nacht.md`](Die-erste-Nacht.md) | Der Text als Markdown, etwa 6.300 Wörter |
| `werkzeuge/buch.py` | Wandelt das Markdown in Buch-HTML um und fügt die PDFs zusammen |
| `werkzeuge/render_pdf.js` | Druckt die HTML-Seiten mit Chromium über Playwright als PDF |

**Aufbau:** Prolog, sieben Kapitel und Epilog. Dazwischen stehen drei kursive Einschübe *Aus dem Fenster des Schreibers*, in denen der Schreiber selbst spricht.

## PDF neu erzeugen

Die Schriften sind EB Garamond und Cinzel (SIL Open Font License, Google Fonts). Sie müssen als woff2-Dateien in einem eigenen Ordner liegen:

- `ebgaramond.woff2`
- `ebgaramond-italic.woff2`
- `cinzel.woff2`

```bash
python3 werkzeuge/buch.py <fonts-ordner> Die-erste-Nacht.md <ausgabe> 10.8
NODE_PATH=$(npm root -g) node werkzeuge/render_pdf.js <ausgabe>
python3 werkzeuge/buch.py --merge <ausgabe>/titel.pdf <ausgabe>/text.pdf Die-erste-Nacht.pdf
```

Satz:

- EB Garamond in 10,8 pt bei 1,32 Zeilenabstand
- Blocksatz mit deutscher Silbentrennung
- Ränder 16/14/18/14 mm
- Seitenzahlen unten mittig
