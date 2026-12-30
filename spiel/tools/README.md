# Werkzeuge für Arschhero

Zur Laufzeit braucht das Spiel nichts aus diesem Ordner – hier liegen nur die Skripte,
mit denen die fertigen Dateien in `web/` erzeugt wurden.

```bash
cd spiel/tools
npm install
node build-vendor.mjs                 # -> web/js/vendor/three-addons.js
node build-assets.mjs <Ordner>        # -> web/assets/*.js
```

- **`build-vendor.mjs`** bündelt `GLTFLoader`, `SkeletonUtils` (three.js r158) und den
  `MeshoptDecoder` zu einem gewöhnlichen Skript, das das globale `THREE` nutzt
  (`window.THREE_ADDONS`).
- **`build-assets.mjs`** baut die Modell-Pakete aus den KayKit-Originalen (CC0). Welche Dateien,
  Teile und Animationen genommen werden, steht in `models.config.mjs`. `<Ordner>` enthält die
  Klone der KayKit-Repositories, z. B.

  ```bash
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Halloween-Bits-1.0
  git clone --depth 1 https://github.com/KayKit-Game-Assets/KayKit-Dungeon-Remastered-1.0
  ```

  Einzelne Pakete: `node build-assets.mjs <Ordner> props_world` (Manifest bleibt dann unverändert).
  **Requisiten-Pakete** (Eintrag mit `props: { name: datei }`, z. B. `props_world`) fassen viele
  statische Modelle in einer Datei zusammen: Die Farben der Palettentextur werden in
  Eckpunktfarben umgerechnet (keine Bilder, kein UV), alle Teile teilen ein Material, und jedes
  Modell hängt unter einem Knoten mit seinem Namen (Teile heißen `<name>__<Originalteil>`).

  Jedes Paket ist eine `.js`-Datei mit eingebettetem GLB (Base64). So lädt die Android-App
  die Modelle über `<script>`-Tags auch von `file:///android_asset/`. Alle KayKit-Figuren
  teilen ein Skelett; die Animationen stehen deshalb nur einmal je Gruppe in `anim_*.js`.
- **`render-foes.mjs`** zeichnet mit dem Spiel selbst die Bilder für das Gegnerbuch
  (`web/assets/foes.webp`). Nach Änderungen an den Gegnermodellen neu aufrufen; braucht
  Playwright mit Chromium.
- **`render-helden.mjs`** zeichnet ebenso die Porträts der Helden ohne Hut
  (`web/assets/hero_<id>.webp`). So muss der Start nicht auf sie warten; nur mit Hut zeichnet
  das Spiel sie selbst.

## Ton (`audio/`)

Alle Geräusche und die Musik entstehen aus Skripten und kleinen Originalaufnahmen. Die Ergebnisse
liegen fertig in `web/audio/`; neu bauen muss nur, wer etwas ändert.

```bash
cd spiel/tools/audio
python3 packen.py geraeusche    # -> web/audio/g-*.js und liste.js, etwa 10 Sekunden
python3 packen.py musik         # -> web/audio/m-*.js und liste.js, wenige Minuten
python3 theorie.py              # prüft die Noten: Tonart, Reibungen, Stimmführung, Umfang
```

Nötig sind Python 3 mit numpy, scipy, soundfile und pyloudnorm (für die Spektrogramme auch Pillow),
`ffmpeg` mit Opus und `fluidsynth` mit dem *MuseScore General SoundFont* unter
`/usr/share/sounds/sf3/MuseScore_General_Full.sf3` (Debian/Ubuntu: Paket `musescore-general-soundfont`).
Der SoundFont liegt nicht im Repository.

- **`geraeusche.py`**: ein Rezept je Klangart. Die Zeile `@klang(...)` legt Zahl der Fassungen,
  Ziel-Lautheit, Paket und Stimmenzahl fest.
- **`noten.py`**: die Komposition als Notentext, **`theorie.py`** prüft sie.
- **`instrumente.py`** und **`musik.py`** spielen die Noten, mischen die Ebenen und schneiden sie in
  Teile zu vier Takten, die im Spiel ohne Naht aneinanderpassen.
- **`ton.py`**: Werkzeugkasten (Filter, Hüllkurven, Hall, Begrenzer, Opus).
- **`pruefen.py`**: misst Lautheit, Spitzen und Klangfarbe und zeichnet Spektrogramme.
- **`quellen/`**: genau die Originaldateien, die ein Rezept benutzt; **`lizenzen/`**: ihre Lizenztexte.
  Für eine neue Quelle `TON_DOWNLOAD` auf den Ordner mit den heruntergeladenen Klangpaketen setzen
  (Unterordner siehe `PAKETE` in `ton.py`), die Datei wird dann nach `quellen/` kopiert. Danach
  `web/audio/LIZENZ.txt` ergänzen.
- **`stand.json`**: Messwerte und Quellenliste des letzten Baus (erzeugt).
