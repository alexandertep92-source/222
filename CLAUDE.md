# Hinweise für Claude

- Alles gehört in dieses Repository (`222`). Geklonte oder übernommene Fremd-Repositories werden als Unterordner hier abgelegt (z. B. `prompts.chat/`), committet und gepusht – nicht außerhalb von `222` liegen lassen.
- `prompts.chat/` ist eine Kopie von https://github.com/f/prompts.chat (Stand `332cba7`) und hat mit der Flutter-App im Wurzelverzeichnis nichts zu tun.
- `blood/` ist eine Kopie von https://github.com/anomalyco/blood (Stand `0ce702cb3`), der Programmiersprache Blood. Vor Arbeit an `.blood`-Dateien `blood/skills/blood/SKILL.md` lesen.
- Der Blood-Compiler liegt nicht im Repository, sondern in `~/.blood`. Fehlt er (z. B. in einer neuen Cloud-Session), so installieren (braucht Clang 16+): `sh blood/tools/install/install.sh --version 0.0.26 && export PATH="$HOME/.blood/bin:$PATH"`
- `balancing/` ist der Balancing-Simulator für Arschhero, geschrieben in Blood (Anleitung in `balancing/README.md`). Er liest nur Werte aus dem Spiel und ändert nichts an `spiel/`. Seine `werte.txt` stammt vom Branch `ccr-5af7017f-mjs85j`, nicht vom älteren `spiel/` auf diesem Branch.
