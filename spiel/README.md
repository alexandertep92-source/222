# Arschhero

Ein 3D-Survival-Spiel im Stil von Megabonk fürs Handy. Du läufst mit einem von
fünf Helden über eine Hügellandschaft, deine Waffen feuern von selbst, und die
Gegnerhorden werden jede Minute größer. Eine Runde dauert **10 Minuten**, alle
drei Minuten rollt ein **Ansturm** mit einem Zwischenboss an. Danach erscheint
der Endboss der Karte. Wer ihn besiegt, gewinnt die Runde – und kann durch ein
Portal in die **Dämonenwelt** der Karte weitergehen.

## Spielen

- **Android:** Unter [Releases → rumms](https://github.com/alexandertep92-source/222/releases/tag/rumms) die Datei
  **`Arschhero.apk`** auf dem Handy herunterladen und öffnen (einmalig die
  Installation aus unbekannten Quellen erlauben). Neue Versionen einfach
  darüber installieren, Rekorde und Einstellungen bleiben erhalten.
- **Browser (auch iPhone):** `spiel/web/index.html` über einen beliebigen
  Webserver ausliefern, z. B. `npx serve spiel/web`, und im Handy-Browser
  öffnen. Im Querformat spielt es sich am besten.

## Steuerung

| Touch | Tastatur | Aktion |
|---|---|---|
| Linke Bildschirmhälfte: tippen und ziehen | WASD / Pfeiltasten | Laufen (Joystick erscheint dort, wo du tippst) |
| Rechte Bildschirmhälfte: wischen | Q / E | Kamera drehen |
| Knopf **Sprung** | Leertaste | Springen: kurz tippen = kleiner Hüpfer, halten = hoher Sprung (über kleine Gegner, Felsen und Schockwellen) |
| Knopf **Sprint** | Umschalt | Kurzer, unverwundbarer Spurt |
| Knopf **II** | Esc / P | Pause (Esc / P noch einmal: weiterspielen) |

Die Waffen zielen automatisch. Auf Android pausiert die Zurück-Taste die Runde.
Unter *Einstellungen* gibt es eine gespiegelte Steuerung für **Linkshänder** (laufen
rechts, Kamera und Knöpfe links); dort lässt sich auch das
Bildwackeln schwächer stellen oder abschalten.
Ein leuchtender Ring unter dem Helden bleibt auch im dichtesten Getümmel, hinter
Bäumen und unter Bossen sichtbar. Wird es knapp (unter 30 % LP), blinkt er rot und
der Bildschirmrand pulsiert.

**Querformat überall:** Auf Handys im Hochformat dreht sich das Spiel selbst ins
Querformat – auch in Apps, die selbst nur Hochformat können (z. B. die
Claude-App). Handy einfach quer halten. Über **Drehen** im Menü oder
*Einstellungen → Bildschirm* lässt sich die Richtung umkehren oder Hochkant
wählen.

**Grafikstufen:** *Mittel* (Standard) mit weichen Schatten, Relief auf Boden und
Figuren, spiegelnden Seen mit Lichtnetz auf dem Grund, Bodennebel und Gras im
Wind; *Hoch* zusätzlich mit Umgebungsverdeckung, Lichtstrahlen im Dunst und
kräftigem Leuchten; *Niedrig* für ältere Handys ohne all das. Starke Handys
bekommen beim ersten Start von selbst *Hoch*. Kommt das Handy nicht hinterher,
spart das Spiel zuerst an Spiegelung, Strahlen und Verdeckung und erst danach an
der Auflösung. Auf *Mittel* und *Hoch* haben Helden, Gegner, Bosse und Truhen
dunkle Comic-Umrisse. Der **Retro-Pixel-Look** (aus,
einschaltbar unter *Einstellungen*) zeichnet die Spielwelt in kleiner Auflösung
und skaliert sie kantig hoch.

## Helden und ihre Waffen

Jeder Held hat fünf eigene Waffen. Er startet mit der ersten und schaltet weitere
über Stufenaufstiege oder Truhen frei. Es gibt **vier Waffenplätze**, eine der
fünf Waffen bleibt also immer im Schrank – welche, entscheidest du. Waffen
anderer Helden gibt es nicht.

| Held | Waffen | Passiv |
|---|---|---|
| **Ritter Bruno** (für Einsteiger) | Schwert, Heiliger Kreis, Schildwurf, Lanzenstoß, Himmelshämmer | +35 Max-LP, +8 % Rüstung |
| **Jägerin Lyra** (für Geübte) | Langbogen, Pfeilregen, Wurfmesser, Falke, Dornenranken | +10 % Krit-Chance, +15 % Projektiltempo |
| **Magier Zappo** (für Profis) | Blitzstab, Feuerball, Meteor, Schwarzes Loch, Arkanstrahl | +20 % Erfahrung, +10 % Fläche |
| **Ninja Kenji** (für Geübte) | Shuriken, Kunai, Drachenklinge, Rauchbombe, Kettensichel | Doppelsprung, +15 % Tempo, +8 % Ausweichen |
| **Zwerg Grumbel** (für Einsteiger) | Bomben, Erdbeben, Minen, Kanonenturm, Spitzhacken | +15 % Fläche, +0,6 LP/s Regeneration |

Die neuen Waffen im Überblick:

- **Lanzenstoß:** durchbohrt alle Gegner in einer langen Linie.
- **Himmelshämmer:** goldene Hämmer drehen sich spiralförmig nach außen.
- **Falke:** stößt auf Gegner herab und kehrt zu dir zurück.
- **Dornenranken:** halten Gegner fest und stechen zu.
- **Schwarzes Loch:** saugt Gegner an und schleudert sie am Ende weg.
- **Arkanstrahl:** ein Strahl, der sich einmal um dich dreht.
- **Rauchbombe:** verwirrte Gegner irren umher und greifen nicht an.
- **Kettensichel:** wirbelt in einem weiten Kreis um dich herum.
- **Kanonenturm:** baut einen Turm, der eine Weile selbst feuert.
- **Spitzhacken:** fliegen im hohen Bogen und durchschlagen beim Fallen alles.

## Meisterwaffen

Hat eine Waffe **Stufe 12** erreicht und du besitzt ihr **Schlüsselbuch** (Stufe
egal), wird sie zur goldenen Meisterwaffe: Die Karte dafür steckt fast immer in
der nächsten Truhe, beim Stufenaufstieg nur manchmal, an Schreinen nie. Die
Meisterwaffe bekommt einen neuen Namen, macht 50 % mehr Schaden, greift schneller
an, wird etwas größer, hat ein Geschoss mehr (wo es eine Anzahl gibt) und einen
Spezialeffekt:

- **Glut:** Getroffene Gegner brennen 2 Sekunden lang nach.
- **Frost:** Getroffene Gegner werden 1,5 Sekunden lang viel langsamer (Bosse nur ein bisschen).
- **Funken:** Treffer springen manchmal auf bis zu zwei Gegner nebenan über.
- **Knall:** Besiegte Gegner explodieren und treffen ihre Nachbarn.

| Waffe | Meisterwaffe | Buch | Effekt |
|---|---|---|---|
| Schwert | Sturmklinge | Stärke | Knall |
| Heiliger Kreis | Sonnenkranz | Erholung | Glut |
| Schildwurf | Frostschild | Schutz | Frost |
| Lanzenstoß | Sternenlanze | Präzision | Funken |
| Himmelshämmer | Donnerhämmer | Größe | Funken |
| Langbogen | Adlerbogen | Eile | Funken |
| Pfeilregen | Pfeilgewitter | Größe | Knall |
| Wurfmesser | Eismesser | Schnelligkeit | Frost |
| Falke | Glutfalke | Glück | Glut |
| Dornenranken | Dornenwald | Erholung | Frost |
| Blitzstab | Gewitterstab | Eile | Funken |
| Feuerball | Glutkomet | Stärke | Glut |
| Meteor | Sternenhagel | Größe | Knall |
| Schwarzes Loch | Sternenschlund | Magnetismus | Frost |
| Arkanstrahl | Prismastrahl | Weisheit | Glut |
| Shuriken | Sturmsterne | Schnelligkeit | Funken |
| Kunai | Schattenkunai | Präzision | Frost |
| Drachenklinge | Drachenzorn | Stärke | Glut |
| Rauchbombe | Nebelfalle | Flinkheit | Frost |
| Kettensichel | Sensensturm | Eile | Knall |
| Bomben | Donnerfässer | Stärke | Knall |
| Erdbeben | Glutspalte | Vitalität | Glut |
| Minen | Goldminen | Gier | Knall |
| Kanonenturm | Festungsturm | Schutz | Funken |
| Spitzhacken | Diamanthacken | Glück | Frost |

## Gegner

54 Gegnerarten. **Jede Karte hat ihr eigenes Volk** und vier eigene Bosse, nur die
Mimik gibt es überall. Die Mischung ändert sich im Lauf der Runde gleitend: Neue
Arten kommen dazu, die ersten verschwinden nach und nach. Taucht in einer Runde ein
Gegner mit besonderer Fähigkeit zum ersten Mal auf, stellt ihn eine kleine Karte
mit Bild kurz vor. Jede Art, der du begegnet bist, steht danach im **Gegnerbuch**.

### Grüne Hügel – Goblins, Orks und ihre Bestien

| Gegner | ab | Eigenart |
|---|---|---|
| Ätzschleim | 0:00 | Verdaut alles, was liegen bleibt. Der Anfang jeder Runde. |
| Goblin | 0:10 | Allein ein Feigling, im Dutzend ein Albtraum. |
| Riesenhornisse | 0:50 | Schnell, wütend und kaum aufzuhalten. |
| Sprengkobold | 1:25 | Zündet die Bombe in deiner Nähe. Erwisch ihn vorher, dann sprengt er seine Freunde. |
| Mimik | 1:50 | Sieht aus wie eine Truhe und beißt. Dafür steckt viel Gold drin. |
| Schnappmaul | 2:05 | Eine Pflanze mit Hunger. Hält Abstand und spuckt Säure, lauf quer zur Flugbahn. |
| Fressschleim | 2:40 | Hat schon Ritter verschluckt. Zerplatzt in drei Ätzschleime. |
| Meuchelkobold | 3:20 | Verschwindet in einer Rauchwolke und steht mit zwei Dolchen neben dir. |
| Kampfstier | 3:55 | Scharrt mit den Hufen, dann stürmt er geradeaus. Weich zur Seite aus. |
| Runengolem | 4:40 | Langsam, aber ein echter Brocken. Lass dich nicht einklemmen. |
| Goblin-Schamane | 5:20 | Heilt die ganze Horde um sich herum. Den zuerst! |
| Felsentroll | 6:05 | Wirft Felsbrocken. Der rote Kreis zeigt, wo sie landen. |
| Ork-Schildwache | 6:50 | Sein Schild hält Treffer von vorn ab. Flächenschaden trifft voll. |
| Ork-Schlächter | 7:30 | Zäh, brutal und unter halber Kraft nicht mehr zu bremsen. |

Bosse: Schleimkönig · Golemfürst · Schamane Urgoth · Kriegsherr Brakka

### Herbstwald – Bestien und verfluchtes Holz

| Gegner | ab | Eigenart |
|---|---|---|
| Wurzling | 0:00 | Totes Holz auf zwei Beinen. Wo einer steht, stehen zwanzig. |
| Schattenwolf | 0:10 | Jagt im Rudel und kreist seine Beute ein. |
| Galgenkrähe | 0:50 | Stürzt sich auf alles, was noch zuckt. |
| Lauerspinne | 1:25 | Springt dich aus der Entfernung an. Im letzten Moment ausweichen! |
| Mimik | 1:50 | Sieht aus wie eine Truhe und beißt. Dafür steckt viel Gold drin. |
| Knallpilz | 2:00 | Bläht sich auf und platzt in deiner Nähe. Wer ihn vorher erwischt, sprengt seine Freunde mit. |
| Narbenkeiler | 2:40 | Hat schon Pfeile im Rücken und immer noch schlechte Laune. Weich zur Seite aus. |
| Kürbisspuk | 3:15 | Schwebt auf Abstand und spuckt Feuerbälle. |
| Stachelbiest | 3:55 | Schießt Stacheln in alle Richtungen. Spring drüber. |
| Panzerkäfer | 4:40 | Von vorn prallt fast alles ab. Pack ihn von der Seite. |
| Faulholz-Druide | 5:20 | Lässt verfluchtes Holz wieder zusammenwachsen. Den zuerst! |
| Vogelscheuche | 6:05 | Schleudert brennende Kürbisse. Raus aus dem roten Kreis! |
| Baumschrat | 6:50 | Ein hohler Baum voller Hass. Langsam, aber kaum umzuhauen. |
| Grimmbär | 7:30 | Halb Bär, halb Wald. Stürmt los, sobald er dich riecht. |

Bosse: Faulschlund · Wurzelvater · Hexe Morla · Der Erntefürst

### Geistermoor – Untote, Geister und Gift

| Gegner | ab | Eigenart |
|---|---|---|
| Kriechschädel | 0:00 | Ein Kopf, zu viele Finger. Krabbelt aus jedem Loch. |
| Knochenkrieger | 0:10 | Schon tot, trotzdem bewaffnet. |
| Flammenschädel | 0:45 | Kommt im Schwarm und fliegt Schlangenlinien. Ein Treffer genügt. |
| Blutfledermaus | 1:15 | Riecht dich, lange bevor du sie hörst. |
| Mimik | 1:50 | Sieht aus wie eine Truhe und beißt. Dafür steckt viel Gold drin. |
| Giftkröte | 2:00 | Hält Abstand und spuckt Giftklumpen. |
| Schemen | 2:40 | Löst sich im Nebel auf und greift aus dem Nichts an. |
| Moorleiche | 3:15 | Zäh wie Torf. Fällt sie, bleibt eine Giftlache. |
| Seuchenschleim | 3:55 | Zieht eine Giftspur hinter sich her. |
| Nachtmahr | 4:35 | Ein totes Pferd mit brennenden Hufen. Weich zur Seite aus. |
| Klagegeist | 5:15 | Schwebt durch Bäume und Felsen, als wären sie nicht da. |
| Totenbeschwörer | 6:00 | Holt gefallene Krieger aus dem Boden zurück. Den zuerst! |
| Gruftwächter | 6:45 | Sein Schild hält Treffer von vorn ab. Flächenschaden trifft voll. |
| Schattenritter | 7:30 | Schnell, zäh und schlägt hart zu. Der Stolz der Untoten. |

Bosse: Seelenpfuhl · Knochenkoloss · Banshee · Der Moorkönig

### Frostgipfel – Der Eisclan und seine Bestien

| Gegner | ab | Eigenart |
|---|---|---|
| Eisling | 0:00 | Klein, spitz und in Lawinen unterwegs. |
| Frostwolf | 0:10 | Jagt im Rudel. Sein Atem gefriert zuerst. |
| Eisdrache | 0:50 | Noch jung, aber schon bissig. |
| Frostmagier | 1:25 | Seine Eiskugeln bremsen dich für zwei Sekunden. |
| Mimik | 1:50 | Sieht aus wie eine Truhe und beißt. Dafür steckt viel Gold drin. |
| Eiszünder | 2:00 | Zerspringt in deiner Nähe und friert dir die Beine ein. |
| Eisspinne | 2:40 | Springt dich aus der Entfernung an. Im letzten Moment ausweichen! |
| Sturmbock | 3:15 | Senkt die Hörner und kommt den ganzen Hang herunter. |
| Frostgeist | 3:55 | Erfroren, aber nicht fertig. Schwebt durch Fels und Eis. |
| Gletschergolem | 4:40 | Ein Stück Gletscher, das zuschlägt. |
| Runenseherin | 5:20 | Ihre Runen schließen jede Wunde des Clans. Die zuerst! |
| Yeti | 6:05 | Reißt Eisbrocken aus dem Boden und wirft sie nach dir. |
| Draugr | 6:50 | Ein erfrorener Krieger, der seinen Schild nie losgelassen hat. |
| Eisjarl | 7:30 | Anführer des Clans. Unter halber Kraft wird er erst richtig wütend. |

Bosse: Frostschlund · Gletscherfürst · Winterhexe Skadra · Frostriese Hrungnir

## Karten

Vier Landschaften, gewählt mit den Pfeilen unter *Kampf*. Gesperrte Karten
darf man sich dort schon ansehen.

| Karte | frei ab | Gegner | wer dort lebt | Seelen |
|---|---|---|---|---|
| **Grüne Hügel** | Start | normal | Goblins, Orks und ihre Bestien | × 1 |
| **Herbstwald** | erster Zwischenboss besiegt | 12 % mehr LP, 5 % mehr Schaden | Bestien und verfluchtes Holz | × 1,2 |
| **Geistermoor** | zweiter Zwischenboss besiegt | 25 % mehr LP, 10 % mehr Schaden | Untote, Geister und Gift | × 1,4 |
| **Frostgipfel** | erster Sieg | 40 % mehr LP, 15 % mehr Schaden | der Eisclan und seine Bestien | × 1,6 |

Die Tagesherausforderung wechselt jeden Tag die Karte, auch auf noch gesperrte.

## Schwierigkeit

Unter *Kampf* stehen drei Stufen, die Wahl bleibt gespeichert:

| Stufe | Gegner | Bosse | Seelen |
|---|---|---|---|
| **Leicht** | halbe LP, halber Schaden, etwas kleinere Horden | halbe LP, halber Schaden | × 0,7 |
| **Normal** | so ist das Spiel gedacht | | × 1 |
| **Albtraum** (nach dem ersten Sieg) | zweieinhalbfache LP, die jede Minute weiter wachsen, doppelter Schaden, 10 % schneller, dichtere Horden, mehr Elite-Gegner | doppelte LP, 35 % mehr Schaden | × 2 |

Die Tagesherausforderung läuft immer auf *Normal*.

**Einstieg:** In den ersten Runden erklären kleine Hinweise unter der Uhr die
Steuerung und alles Wichtige – jeder genau einmal und erst dann, wenn er passt
(Laufen, Kristalle, Kamera, Sprint, Sprung, Truhe, Schrein, Elite, Boss).

## Ablauf einer Runde

- Besiegte Gegner lassen Erfahrungskristalle fallen. Bei jedem Stufenaufstieg
  wählst du eine von drei Karten: neue Waffe, Waffen-Verbesserung oder ein Buch
  (gilt für alles). Karten haben Seltenheiten von *Gewöhnlich* bis *Legendär*;
  Glück erhöht die Chance auf seltene Karten. Jede Karte zeigt, was sie bringt,
  z. B. „Schaden 36 → 43“, „1,00 s → 0,92 s“ oder „Platz 3/4“. Drei Mal pro Runde
  darfst du gratis neu würfeln, danach kostet es Gold (erst 40, dann jedes Mal
  40 mehr, später in der Runde etwas teurer). Warten mehrere Stufenaufstiege,
  steht das im Titel („Stufe 23! (noch 2)“).
- **Gold:** Jeder besiegte Gegner zerplatzt in einer kleinen Münzfontäne und gibt
  mindestens 1 Gold, zähe Gegner mehr, Bosse und Mimiks besonders viel. Gold
  öffnet Truhen (jede weitere wird teurer, geöffnete Truhen tauchen an anderer
  Stelle neu auf). Lila Truhen von Elite-Gegnern und Bossen sind gratis.
- **Elite-Gegner** kommen nach gut einer Minute einzeln in festen Abständen: größer, zäher
  und mit einer Gratistruhe als Belohnung.
- **Essen** lassen Gegner selten fallen – öfter, wenn es dir schlecht geht.
- **Truhen** zeigen beim Öffnen Lichtstrahlen in der Farbe der seltensten Karte.
- **Physik:** Besiegte Gegner fliegen im hohen Bogen davon und kegeln andere um,
  eingequetschte Gegner klettern übereinander.
- **Schatzräuber:** Etwa alle anderthalb Minuten taucht er mit einem Sack voll Gold auf und
  rennt vor dir weg. Hat er Vorsprung, bleibt er stehen und lacht dich aus – dann holst
  du ihn ein. Jeder kräftige Treffer schüttelt Münzen heraus, gefangen regnet es Gold im
  Wert von anderthalb Truhen. Nach 22 Sekunden verschwindet er durch ein Portal; der
  orange Pfeil am Bildschirmrand zählt mit.
- **Schreine:** drei Sekunden im Kreis stehen bleiben, dann gibt es einen Segen.
- **Wegweiser:** Pfeile am Bildschirmrand zeigen mit Entfernung zur nächsten Truhe,
  die du bezahlen kannst (gelb), zu den drei nächsten Gratis-Truhen (hellila), zum
  nächsten Schrein (lila) und zum Boss (rot). Abschaltbar unter *Einstellungen*.
- **Arschtritt-Serie:** Besiegst du Gegner im Abstand von weniger als zwei Sekunden,
  wächst die Serie (ab ×10 unter der Minikarte). Bei ×50, ×100, ×250, ×500 und
  ×1000 gibt es dort Jubel.
- In großen Schlachten (über 80 Gegner; mit „Effekte: Wenig“ ab 40, mit „Viel“
  ab 220) erscheinen nur noch Krit- und Bosstreffer als Zahlen, damit der Held
  sichtbar bleibt. Eigene Explosionen, Ringe und Funken sind durchscheinend, rote
  Warnkreise und gegnerische Geschosse immer deutlich.
- **Ansturm:** Nach 3, 6 und 9 Minuten rollt eine riesige Horde an, geführt von
  einem Zwischenboss. Zehn Sekunden vorher warnen eine Meldung, ein Horn, dein
  Herzschlag und der bebende Boden. Dann schließt sich ein Ring aus Gegnern, und
  40 Sekunden lang kommt alle fünf Sekunden eine Welle, jede von einer anderen
  Seite – rote Winkel um den Helden zeigen, woher. Nach 17 Sekunden stoßen
  Elite-Gegner als Anführer dazu. Wer durchhält, bekommt Gold, Essen und alle
  Kristalle, die noch liegen. Fällt der Boss noch während des Ansturms, liegt neben
  seiner epischen Truhe eine zweite. Danach bleibt er, bis er besiegt ist.
- Dazwischen kreist dich jede Minute eine kleinere **Horde** ein.
- Nach **10:00** erscheint der **Endboss** der Karte: Kriegsherr Brakka, der
  Erntefürst, der Moorkönig oder Frostriese Hrungnir. Solange er lebt, werden die
  Horden immer dichter.
- **Portal und Dämonenwelt:** Fällt der Endboss, reißt seine Schockwelle die Horde um,
  alles Liegende fliegt zu dir, und ein Portal bricht aus dem Boden. Die Runde ist damit
  gewonnen: *Runde beenden* holt den Sieg ab. Oder du bleibst im Portal stehen und gehst
  hinüber – in dieselbe Landschaft, aber verkohlt, mit Lava statt Wasser und
  gehörnten, glühenden Gegnern. Sie halten anderthalbmal so viel aus und schlagen gut ein
  Drittel härter zu. Dort gilt es noch einmal **10 Minuten** zu überleben: Nach fünf kommt ein Ansturm mit
  Zwischenboss, am Ende der Endboss in seiner dämonischen Gestalt. Wer drüben fällt,
  behält den Sieg der ersten Ebene.
- **Diamanten** gibt es für jede geschaffte Ebene: 20 für die erste, 40 für die
  Dämonenwelt, beim ersten Mal je Karte 30 bzw. 60 dazu, auf *Albtraum* anderthalbmal
  so viele.
- **Bosse** kündigen jeden Angriff an: Sie springen und schicken Schockwellen
  (drüberspringen!), stürmen los (zur Seite!), werfen Felsen (raus aus dem roten
  Kreis!), schießen Spiralen aus niedrigen Kugeln, schicken verfolgende Totenköpfe
  (wegsprinten), legen Giftpfützen oder rufen Verstärkung. Unter halber Kraft werden
  sie wütend und schneller.
- Erscheint oder fällt ein Boss, läuft die Zeit kurz in Zeitlupe.
- **Unterbrochen?** Geht die App mitten in einer Runde zu – Anruf, leerer Akku, Handy
  braucht Speicher –, fragt *Kämpfen* beim nächsten Start, ob du weiterspielen willst.
  Held, Karte, Waffen, Bücher, Gold, Truhen, Schreine und der laufende Boss sind noch
  da, die Horde sammelt sich neu. *Aufgeben* und das Rundenende löschen den Stand.
- **Gefallen?** Wer mindestens 25 Diamanten hat, kann einmal je Runde mit vollem Leben
  wieder aufstehen; eine Druckwelle stößt dabei alles ringsum weg.
- **Rundenende:** Nach Sieg und Niederlage zeigt eine Übersicht Dauer, ausgeteilten und
  erhaltenen Schaden, besiegte Gegner und Bosse, Gold, die längste Serie, den Anteil
  jeder Waffe, die Erfahrung fürs Heldenlevel, erbeutete Ausrüstung und abgeschlossene
  Aufgaben.

## Menü

Fünf Reiter: **Kampf** (Karte, Schwierigkeit, Start), **Held** (Ausrüstung, Werte,
Aussehen), **Fähigkeiten**, **Schmiede** und **Aufgaben** (täglich, Erfolge, Gegnerbuch).
Ein roter Punkt zeigt, wo es etwas abzuholen oder zu kaufen gibt.

### Währungen

- **Seelen** gibt es am Ende jeder Runde: je überlebter Minute, je besiegtem Boss, für
  viele besiegte Gegner und für den Sieg. Damit kaufst du Fähigkeiten.
- **Diamanten** gibt es für geschaffte Ebenen, für alle drei täglichen Aufgaben, für die
  Tagesherausforderung und am siebten Login-Tag.

### Ausrüstung

Jeder Held hat acht Plätze: Kopf, Brust, Umhang, Halskette, zwei Ringe, Schuhe und die
Waffe. Auf jedem Platz gibt es mehrere Stücke mit eigenen Werten, jedes in fünf Stufen
von *Gewöhnlich* bis *Legendär*. Ein legendäres Stück hat zusätzlich eine eigene
**Kraft**, zum Beispiel *Bollwerk* (fängt alle 15 Sekunden einen Treffer ab) oder
*Gewitter* (alle 3 Sekunden schlägt ein Blitz ein).

- **Woher?** Elite-Gegner und Schatzräuber lassen manchmal etwas fallen, Zwischenbosse
  immer ein Stück, Endbosse zwei. In der Dämonenwelt und auf *Albtraum* ist die Beute
  besser. Was du gefunden hast, behältst du auch nach einer Niederlage.
- **Lager:** 80 Plätze für alle Helden zusammen. Ein Stück trägt immer nur ein Held.
  Überzähliges zerlegst du in Seelen; ist das Lager voll, geschieht das von selbst.
- **Schmiede:** Drei Stücke derselben Art (z. B. drei Helme) und derselben Stufe
  verschmelzen zu einem Stück der nächsten Stufe. Das gewählte Stück bleibt erhalten und
  wird besser, die anderen beiden verbrauchen sich.

### Fähigkeiten

15 dauerhafte Boni für alle Helden in drei Ästen: **Krieg** (Schaden, Angriffstempo,
Krit-Chance, Krit-Schaden, Fläche), **Leben** (Max-LP, Rüstung, Regeneration, Ausweichen,
Heilung) und **Beute** (Lauftempo, Gold, Erfahrung, Glück, Truhenpreis). Jeder hat 15
Stufen; jede Stufe bringt etwas mehr als die davor und kostet mehr. Die nächste Fähigkeit
eines Astes öffnet sich, sobald die davor Stufe 3 hat. Alles zusammen kostet rund 14.000
Seelen, eine Runde bringt etwa 20 bis 70, auf *Albtraum* doppelt so viele.

### Aufgaben

- **Täglich:** jeden Tag drei Aufgaben (Gegner besiegen, Truhen öffnen, schmieden …) mit
  Seelen als Lohn, dazu 10 Diamanten, wenn alle drei geschafft sind.
- **Login-Bonus:** sieben Tage mit Seelen und Ausrüstung, am siebten Tag 50 Diamanten.
  Wer einen Tag auslässt, macht dort weiter, wo er war.
- **Tagesherausforderung** (unter *Kampf*): jeden Tag ein fester Held und zwei
  Regeländerungen – für alle Spieler gleich, neu um Mitternacht. Mögliche
  Regeln: *Riesenhorden* (alle 40 Sekunden eine Horde, 50 % größer), *Glaskanone*
  (+50 % Schaden, −40 % Max-LP), *Goldrausch* (doppeltes Gold, Truhen 50 %
  teurer), *Eliteparade* (2,5-mal so viele Elite-Gegner), *Rückenwind* (+25 %
  Tempo, ein Luftsprung mehr), *Bücherwurm* (zwei Bücher zum Start),
  *Schatzkarte* (doppelt so viele Truhen) und *Dauerfeuer* (+30 %
  Angriffstempo, Gegner mit 30 % mehr LP). Wer mindestens 3 Minuten
  durchhält, hat sie geschafft: einmal am Tag +20 Seelen, +40 Seelen und 20 Diamanten
  für den Sieg und ein Serienbonus von +5 Seelen pro Tag in Folge (höchstens +25).
- **Erfolge:** 17 Aufgaben, z. B. jeden Boss besiegen, 1000 Gegner in einer Runde, Stufe
  50 oder mit allen Helden gewinnen. Jeder Erfolg bringt Seelen, die meisten auch eine
  **Kopfbedeckung** (Eiserne Krone, Schleimschlund, Kolosshaupt, Fluchhut,
  Schlächterhelm, Leitwolf, Opfergeweih, Rußschnabel, Schein der Fünf,
  Albtraumhörner), die du unter *Held → Aussehen* aufsetzt. Drei Erfolge schalten Karten
  frei.
- **Gegnerbuch:** Bild, Eigenart und Zahl der Besiegten für alle 54 Gegner und 16 Bosse.
  Wen du noch nicht getroffen hast, siehst du nur als Schatten.

### Heldenlevel

Jeder Held sammelt in seinen Runden Erfahrung – so viel, wie er Seelen verdient – und
steigt bis Level 20. Jedes Level bringt einen dauerhaften Bonus für diesen Helden: mehr
Schaden, Max-LP, Rüstung, Neuwürfeln oder eine stärkere Startwaffe.

Fortschritt, Rekorde und Einstellungen werden im Browser bzw. in der App
gespeichert – in der App doppelt: Der Speicher der WebView kommt erst mit Verzug auf
die Platte, deshalb legt das Spiel denselben Stand zusätzlich in den App-Daten von
Android ab (`Store` in `js/core.js`, `Speicher` in `MainActivity.java`). So bleiben
Runde, Seelen und Diamanten auch dann, wenn Android die App plötzlich beendet.

## Technik

Reines HTML/JavaScript mit [three.js](https://threejs.org) r158 (liegt unter
`web/js/three.min.js`, MIT-Lizenz). Es gibt keinen Build-Schritt. Helden, Gegner, Bosse,
Truhen und Portal sind selbst modelliert (`tools/formen/`), die meisten Bewegungen und
viele Requisiten stammen aus den KayKit-Paketen (CC0); beides liegt fertig verpackt in
`web/assets/`. Bäume, Büsche, Gras und Kleinteile entstehen im Code. Fehlt ein Paket,
springt ein einfacheres Modell aus dem Code ein. Geräusche und Musik liegen in
`web/audio/` (siehe *Ton*).

Die Spiellogik läuft in festen Schritten (60 pro Sekunde); gezeichnet wird mit
Zwischenwerten zwischen zwei Schritten. Dadurch bewegen sich Figuren und Kamera
gleichmäßig, egal ob das Handy 30, 60 oder 120 Bilder pro Sekunde schafft.

| Pfad | Inhalt |
|---|---|
| `web/js/data.js` | Helden, Waffen, Bücher, Gegner, Bosse, Erfolge, Kopfbedeckungen, Heldenlevel und Balancing-Werte |
| `web/js/core.js` | Hilfsfunktionen, Gelände, Speicher |
| `web/js/audio.js` | Geräusche, Musik und Mischpult |
| `web/js/gfx.js` | Renderer, Materialien, Himmel, Leuchtpunkte, Nachbearbeitung |
| `web/js/surface.js` | Oberflächen: Rauschmuster, Relief, Rauheit, durchscheinendes Laub, Randlicht |
| `web/js/light.js` | Licht: weiche Schatten, Verdeckung, Spiegelung und Lichtnetz der Seen, Sparen bei Last |
| `web/js/atmos.js` | Luft und Bild: Bodennebel, Lichtstrahlen, Leuchten, Farbstimmung |
| `web/js/klarheit.js` | Übersicht im Kampf: wie viel Funken, Rauch, Ringe, Explosionen, Zahlen und Wackeln ins Bild dürfen (Einstellung „Effekte“: Wenig, Normal, Viel) |
| `web/js/effekte.js` | Spuren am Boden (Brandflecken, Risse, Kleckse, Fußspuren) und Bildfolgen für Explosion, Staub und Feuer |
| `web/js/schaerfe.js`, `web/assets/schaerfe.js` | Hochrechnung (Super Resolution): kleiner zeichnen, mit gelernter Kantentabelle scharf vergrößern |
| `web/js/aufloesen.js` | Auflösen (Dissolve): besiegte Bosse, Elite-Gegner, Trolle, Mimiks und der Schatzräuber zerfallen mit glühendem Rand |
| `web/js/schwung.js` | Nachschwingen (Secondary Motion): Umhänge, Kopfbedeckungen, Stirnband, Waffen und lose Teile der Bosse hängen an Federn |
| `web/js/blende.js` | Weiche Übergänge (Animation Blending): Haltung und Schwung der alten Bewegung klingen in der neuen aus |
| `web/js/wackeln.js` | Wucht: kurzer Stillstand, Kamerastoß und Kamerawackeln (Camera Shake) mit Ort, Art und Gewöhnung |
| `web/js/farbton.js` | Farbstimmung (Color Grading): Farbtafel je Karte und Stimmungen für Boss, wenig Leben, Sieg und Niederlage |
| `web/js/rampe.js` | Farbrampe (Ramp Shading): eigener Farbverlauf von Schatten zu Licht je Karte |
| `web/js/lichtnetz.js` | Umgebungslicht als Gitter (Light Probes): Feuer, Lava, Pilze und Blitze färben, was in der Nähe steht |
| `web/js/wind.js` | Böen, die als Wellen über Bäume und Gras ziehen, und das Niederdrücken unter Figuren und Explosionen |
| `web/js/pflanzen.js` | Bäume, Tannen, Büsche, Moos und Eiszapfen: wachsen beim Laden aus Stamm, Ästen und Zweigen |
| `web/js/maps.js` | Aussehen der vier Karten: Boden, Farben, Himmel, Licht, Wetter, Bäume und Orte |
| `web/js/world.js` | Landschaft, Teiche, Gras und Deko; baut die Karte um (`setMap`) |
| `web/js/fund.js` | Truhen und Schreine: alle gleichen Teile in einem Zeichenaufruf |
| `web/js/models.js` | Helden, Gegner, Bosse und Porträts |
| `web/js/crowd.js` | Hunderte animierte Gegner in wenigen Zeichenaufrufen: nah mit Skelett auf der Grafikkarte, fern als Vertex-Animation (VAT) |
| `tools/anim-packen.mjs`, `web/assets/anim_*.js` | Gepackte Animationen (Animation Compression): nur sichtbare Knochen und nötige Schlüsselbilder |
| `web/js/entities.js` | Spielfigur, Gegner, Sammelobjekte, Partikel, Effekte |
| `web/js/weapons.js` | Verhalten der 25 Waffen |
| `web/js/bosses.js` | Zwischenbosse und Endboss: Angriffe, Tod, Bewegung |
| `web/js/bosskoerper.js` | Körper der Bosse je Karte: laden, zusammensetzen, animieren |
| `web/js/ansturm.js` | Ansturm alle drei Minuten: Warnung, Ring, Wellen, Anführer, Belohnung |
| `web/js/ebene.js` | Zweite, dämonische Ebene: Portal, Übergang, Aussehen der Karte und der Figuren, Lava, Diamanten |
| `web/js/gegner.js` | Aussehen und Bewegung der Gegner je Karte |
| `web/js/formen.js`, `web/assets/formen_*.js` | Selbst modellierte Figuren (Helden, Gegner, Bosse, Truhen, Portal), gepackt; `…_daemon.js` enthält die Hörner und Stacheln der Dämonenwelt, `formen_kopf.js` die Kopfbedeckungen aus den Erfolgen, `formen_waffen.js` die höheren Stufen der Heldenwaffen; gebaut mit `tools/formen/` |
| `web/js/strom.js` | Nachladen im Hintergrund (Asset Streaming): Bosse und Dämonenteile einer Karte, in kleinen Häppchen je Bild |
| `web/js/game.js` | Rundenablauf, Eingabe, Kamera, Gegnerwellen, Kartenwahl, Hauptschleife |
| `web/js/icons.js` | Eigene Symbole (SVG) für Waffen, Bücher und Knöpfe |
| `web/js/ausruestung.js` | Ausrüstung: Plätze, Stücke, Werte, Lager, Schmiede und Beute |
| `web/js/kraefte.js` | Kräfte der legendären Stücke und ihre Wirkung in der Runde |
| `web/js/baum.js` | Fähigkeiten: Äste, Preise, Boni; zahlt die frühere Werkstatt zurück |
| `web/js/aufgaben.js` | Tägliche Aufgaben und Login-Bonus |
| `web/js/dingbilder.js` | Gezeichnete Bilder aller Ausrüstungsstücke (SVG) |
| `web/js/rahmen.js` | Geschmiedete Rahmen, Knöpfe und Plätze des Menüs (SVG, als CSS-Variablen) |
| `web/js/menue.js`, `web/menue.css` | Hauptmenü mit den fünf Reitern |
| `web/js/ui.js`, `web/style.css` | HUD, Karten, Dialoge, Rundenende |
| `web/js/guide.js` | Hinweise beim Einstieg, Vorstellung neuer Gegner, Gegnerbuch |
| `web/js/save.js` | Unterbrochene Runde sichern und fortsetzen |
| `web/js/meta.js` | Tagesherausforderung (Regeln, Serie, Belohnungen) und Heldenlevel |
| `web/fonts/` | Schriften Piedra und Barlow Condensed (SIL Open Font License) und `LIZENZ.txt` |
| `web/assets/` | Figuren, Animationen und Requisiten (Base64 in `.js`, damit sie auch über `file://` laden) und `LIZENZ.txt` |
| `web/audio/` | Geräusche (`g-*.js`), Musik (`m-*.js`), Verzeichnis (`liste.js`) und `LIZENZ.txt` |
| `tools/` | Werkzeuge, mit denen Modelle, Bilder und Ton gebaut werden |
| `android/` | Android-Hülle (WebView), baut `Arschhero.apk` |

Die Rundenlänge steht in `web/js/data.js` (`CONFIG.ROUND_SECONDS`).

### Grafik

Fast alle Effekte entstehen im Code. Nur die Bildfolgen und Bodenspuren kommen aus `assets/effekte.js`;
`tools/effekte.py` rechnet sie selbst aus (Rauch und Feuer Bild für Bild), ohne fremde Bilder. Auf *Niedrig*
laufen nur Filmkurve, Belichtung, Brandspuren und die neuen Explosionen.

| Effekt | Mittel | Hoch | Wo |
|---|---|---|---|
| Rauschmuster (Erde, Gras, Fels, Holz, Blech …) | ja | ja | `surface.js` |
| Relief (Normal Mapping) und Rauheit je Oberfläche | ja | ja, feiner; dazu Moos und Schnee auf Fels | `surface.js` |
| Durchscheinendes Licht in Laub, Gras und Schleimen | ja | ja | `surface.js` |
| Randlicht (Fresnel) in der Farbe der Karte | ja | ja | `surface.js` |
| Eigenes Lichtmodell (Stylized PBR, Custom BRDF): satte Schattenkante, klare Glanzlichter auf Stahl und Schleim, Glanzband im Haar, Samtschimmer auf Tuch | ja | ja | `surface.js` |
| Helle, abgewetzte Kanten an Stein, Holz und Metall (Stylized Edge Highlights) | ja | ja | `surface.js` |
| Übergänge aus dem Rauschen (Noise Based Texture Blending): Grasnarbe mit Schattenkante am Weg, Steine und Stämme wachsen am Fuß in den Boden | ja | ja | `surface.js` |
| Bäume und Büsche aus Zweigen mit ausgeschnittenen Blättern und Nadeln, auch auf Niedrig; dazu gemalte Kronen (Stylized Tree Shading): runde Lichtflächen, kühle Tiefe, warme Spitzen | ja | ja | `pflanzen.js`, `surface.js` |
| Gras aus gebogenen Halmbüscheln, das sich in Böen wiegt, sich unter Figuren legt und vor Explosionen wegduckt | ja | ja, dichter | `world.js`, `wind.js` |
| Farbrampe von Schatten zu Licht je Karte (Ramp Shading) | ja | ja | `rampe.js` |
| Umgebungslicht als Gitter (Light Probes): Lichter färben Figuren und Boden | ja | ja | `lichtnetz.js` |
| Kurzer Stillstand beim Treffer (Hit Stop), je nach Waffe und Wucht, auch auf Niedrig | ja | ja | `wackeln.js`, `entities.js` |
| Wandernde Muster (UV Scrolling): Lava, Glut in Bodenrissen, Portalstrudel, auch auf Niedrig | ja | ja | `ebene.js` |
| Spuren am Boden (Decals) mit Relief und Glut, dazu verbranntes Gras | ja | ja, mehr davon | `effekte.js` |
| Explosion, Staub und Feuer als Bildfolge (Flipbook) | ja | ja, mehr davon | `effekte.js` |
| Hochrechnung (Super Resolution) auf feine Anzeigen | ja | ja | `schaerfe.js` |
| Auflösen besiegter Bosse und Elite-Gegner (Dissolve), auch auf Niedrig | ja | ja | `aufloesen.js` |
| Nachschwingen von Umhang, Kopfbedeckung, Waffe, Krone (Secondary Motion), auch auf Niedrig | ja | ja | `schwung.js` |
| Weiche Übergänge zwischen Bewegungen (Animation Blending), auch auf Niedrig: Laufen nach Tempo gemischt, Hiebe auf dem Oberkörper, Wechsel mit Trägheit; Skelette mischen drei Bewegungen auf der Grafikkarte (nur Mittel und Hoch) | ja | ja | `blende.js`, `models.js`, `bosses.js`, `crowd.js` |
| Skelette auf der Grafikkarte (GPU Skinning), weit weg als fertige Eckpunkt-Bahnen (Vertex Animation Textures), auch auf Niedrig | ja | ja | `crowd.js` |
| Kamerawackeln (Camera Shake), auch auf Niedrig: Knall, Aufprall und Grollen wackeln verschieden und je nach Entfernung, Bosstritte lassen den Boden zittern, im Dauerfeuer bleibt das Bild ruhig; Stärke einstellbar | ja | ja | `wackeln.js` |
| Farbstimmung über eine Farbtafel (3D-LUT), mit Boss-, Not- und Siegstimmung | ja (mit Hochrechnung) | ja | `farbton.js` |
| Weiche Sonnenschatten, ziehende Wolkenschatten | ja | ja, am Fuß scharf und oben weich | `light.js` |
| Umgebungsverdeckung | je Ecke gerechnet, Kontaktschatten | dazu aus der Tiefe des Bildes | `light.js` |
| Lichtbahnen an Bäumen und durch Wolkenlücken, vorgetäuscht (Fake Volumetric Lighting) | ja | ja, zu den echten Strahlen dazu | `atmos.js` |
| Gleiche Dinge in einem Zeichenaufruf (GPU Instancing), auch auf Niedrig: Gegner, Bäume, Steine, Geschosse, Münzen, Wolken, Truhen, Schreine – im Kampf gegen 200 Gegner rund 100 Aufrufe je Bild | ja | ja | `crowd.js`, `world.js`, `entities.js`, `fund.js` |
| Seen spiegeln die Welt | ja | ja, größer | `light.js` |
| Lichtnetz auf dem Seegrund (Kaustik) | ja | ja, mit Farbsäumen | `light.js` |
| Bodennebel in Senken, zieht und leuchtet zur Sonne | ja | ja | `atmos.js` |
| Lichtstrahlen zwischen Bäumen und Wolken | – | ja | `atmos.js` |
| Leuchten (Bloom) um Kristalle, Augen, Feuer, Magie | – | ja | `atmos.js` |
| ACES-Filmkurve mit Belichtung und Farbstimmung je Karte | ja | ja, über das ganze Bild | `gfx.js`, `atmos.js` |

- **Werte je Karte** (Nebel, Strahlen, Leuchten, Farbstimmung, Spiegelung …) stehen
  in `MAP_LOOKS` in `maps.js`.
- **Keine Ruckler durch neue Shader:** Alle Programme entstehen beim Laden
  (`Warmup`). Schaltbar sind nur Werte oder ganze Durchläufe.
- **Sparen bei Last:** `Licht.weniger()` schaltet nacheinander Spiegelung kleiner,
  Strahlen aus und Verdeckung aus; danach sinkt die Auflösung.

### Ton

Gut 80 Klangarten mit zusammen über 220 Fassungen, dazu eigens komponierte Musik:
Titel, Runde, Boss, Sieg und Niederlage, alle um dasselbe kurze Motiv gebaut. Die
Musik der Runde läuft in vier Ebenen (Grund, Schlagzeug, Melodie, Orchester), die
mit der Spielzeit dazukommen; bei einem Boss übernimmt ein eigenes Stück.

- **Laden:** erst nach dem Ladebildschirm und im Hintergrund, zuerst die Geräusche,
  dann die Musik. Fehlt eine Datei, springen einfache erzeugte Töne ein.
- **Mischung:** höchstens 24 Stimmen, je Klangart begrenzt; viele gleiche Klänge
  auf einmal werden leiser. Große Ereignisse senken die Musik kurz ab, bei Pause und
  Kartenwahl rückt sie dumpf in den Hintergrund. Am Ende sitzt ein Begrenzer.
- **Knöpfe** klingen von selbst: Ein Zuhörer in `audio.js` ordnet jedem Knopf ein
  Geräusch zu, auch solchen, die später dazukommen.
- **Lautstärke:** Regler für Musik und Geräusche in den Einstellungen. 80 % ist die
  vorgesehene Mischung.
- **Quellen und Lizenzen** stehen in `web/audio/LIZENZ.txt`. Ein Teil der Geräusche
  steht unter CC BY 4.0: Die Namensnennung unter *So geht's* muss im Spiel bleiben.

Wie der Ton gebaut wird, steht in `tools/README.md`.

### Android-App

`.github/workflows/spiel.yml` baut bei jeder Änderung unter `spiel/` die APK und
ersetzt das Release `rumms`. Lokal (Android SDK und Gradle 8.14 nötig):

```bash
cd spiel/android
gradle assembleRelease
```

Die APK wird mit einem eigenen Schlüssel `android/rumms.p12` signiert, damit
neue Versionen als Update installiert werden können. Das Passwort steht offen in
`android/app/build.gradle.kts`, weil das Spiel keine privaten Daten enthält.
Der Schlüssel des Browser-Tresors wird dafür nicht verwendet.

Bis Dezember 2026 hieß das Spiel „Rumms!“. In den technischen Kennungen steht der
alte Name weiter: App-ID `com.quickweb.rumms`, Speicherschlüssel `rumms.*`,
Signaturschlüssel und Release-Adresse. Mit einer neuen App-ID wäre es für Android
eine andere App, und Spielstände wären weg.
