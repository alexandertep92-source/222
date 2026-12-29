# Balancing-Simulator für Arschhero

Spielt Arschhero ohne Bild und Ton im Schnelldurchlauf und zeigt, welche Waffen zu stark oder zu schwach sind.
Geschrieben in [Blood](../blood). Er läuft nur hier und ändert nichts am Spiel in `spiel/`.

## Benutzen

```sh
cd balancing
blood build -o simulator

./simulator waffen                 # jede Waffe einzeln, rund zwei Minuten
./simulator runden                 # 400 ganze Runden je Held, ein paar Minuten
./simulator runden --held Kenji --stufe nightmare
./simulator --help
```

Einen Wert ausprobieren, ohne das Spiel anzufassen (Namen wie in `spiel/web/js/data.js`):

```sh
./simulator waffen --setze knives.damage=12 --setze meteor.cooldown=4
```

Gleiche `--saat`, gleiches Ergebnis: So siehst du nur die Wirkung deiner Änderung, nicht den Zufall.

## Was gemessen wird

**waffen**: Der Held trägt nur diese eine Waffe, kann nicht sterben und kämpft eine Minute gegen die Horde,
in fünf Lagen vom Anfang bis zum Endboss. „Schnitt“ 1,0 ist die mittlere aller 25 Waffen.
Weil nur eine statt vier Waffen arbeitet, haben die Gegner in den späteren Lagen weniger Lebenspunkte (ein Drittel, ein Viertel).

**runden**: Ganze Runden mit Aufstieg, Truhen, Schreinen, Bossen und Meisterwaffen. In jeder Runde fehlt eine der fünf Waffen des Helden.

**vergleich**: Stellt den Waffentest neben dieselbe Messung im echten Spiel (`gegenprobe.txt`).

## Wie genau ist das?

Bewegung, Gegner, Bosse, Waffen und Karten sind aus dem Spielcode nachgebaut. `./simulator vergleich` zeigt, wie gut das trifft:
Beim letzten Stand wich der Schaden je Waffe typisch um 9 % ab, die Rangfolge war fast gleich (0,95 bis 0,99 von 1).
Vereinfacht ist:

- Der Boden ist flach. Bäume und Felsen stehen am richtigen Platz, Hügel und Wasser fehlen.
- Nur die Karte Grüne Hügel. Schatzkobold, Mimik-Truhen auf der Karte und Neuwürfeln fehlen.
- Keine Werkstatt, kein Heldenrang: Es spielt immer ein frischer Spielstand.
- Waffen, die in Blickrichtung fliegen (Wurfmesser), kommen viel zu schlecht weg, weil der Bot von den Gegnern wegläuft.
  Wie gut sie bei perfektem Zielen wären, zeigt `./simulator waffen --setze knives.facing=0`.
- Es spielt der Test-Bot des Spiels, kein Mensch. Siegquoten sagen also, was leichter oder schwerer wird, nicht wie oft du gewinnst.

## Nach Änderungen am Spiel

`werte.txt` stammt vom neuesten Spielstand (Branch `ccr-5af7017f-mjs85j`, Commit `fc2ec70`).
Der Ordner `spiel/` auf diesem Branch ist älter, also erst den neuen Stand holen und dann die Werte ziehen.

Hat sich im Spiel etwas geändert, müssen die Werte neu gezogen werden:

```sh
node werkzeug/werte-holen.mjs ../spiel/web/js/data.js "spiel/web/js/data.js, Stand …" > werte.txt
node werkzeug/echtes-spiel.mjs ../spiel/web gelaende > gelaende.txt   # nur wenn sich die Karte geändert hat
node werkzeug/echtes-spiel.mjs ../spiel/web 16 4 > gegenprobe.txt     # Gegenprobe im echten Spiel, dauert lange
```

Neue Waffenarten oder geänderte Regeln im Code (nicht nur Zahlen) müssen in `waffen.blood` oder `spiel.blood` nachgezogen werden.

## Aufbau

| Datei | Inhalt |
| --- | --- |
| `werte.blood` | liest `werte.txt` und `gelaende.txt` |
| `spiel.blood` | Held, Gegner, Bosse, Beute, Nachschub |
| `waffen.blood` | alle 21 Waffenarten und die Meistereffekte |
| `karten.blood` | Kartenwahl bei Aufstieg, Truhe, Schrein |
| `labor.blood`, `bericht.blood` | Messungen und Tabellen |
| `balancing_tests.blood` | Tests (`blood test`) |
| `ergebnisse/` | die letzten Berichte |
