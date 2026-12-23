# Werkzeuge für Rumms!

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
  ```

  Jedes Paket ist eine `.js`-Datei mit eingebettetem GLB (Base64). So lädt die Android-App
  die Modelle über `<script>`-Tags auch von `file:///android_asset/`. Alle KayKit-Figuren
  teilen ein Skelett; die Animationen stehen deshalb nur einmal je Gruppe in `anim_*.js`.
- **`render-foes.mjs`** zeichnet mit dem Spiel selbst die Bilder für das Gegnerbuch
  (`web/assets/foes.webp`). Nach Änderungen an den Gegnermodellen neu aufrufen; braucht
  Playwright mit Chromium.
