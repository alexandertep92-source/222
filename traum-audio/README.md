# Luzides Träumen: Klang mit eigener Stimme

`erzeugen.py` berechnet eine zweistündige Audiodatei zum Wiedereinschlafen in den frühen Morgenstunden. Alle Klänge
entstehen im Programm, es gibt keine Samples. Nur die Stimme ist echt: Es ist die eigene.

## Benutzen

1. Nach 4,5 bis 6 Stunden Schlaf wecken lassen, 20 bis 60 Minuten wach bleiben, wieder hinlegen, Datei starten.
2. Die ersten 12 Minuten wach bleiben. So laut stellen, dass der Dreiklang angenehm zu hören ist. Alles danach ist leiser.
3. Bei jedem Dreiklang still fragen: „Träume ich gerade?“ Umsehen, Hände anschauen. Dann vorstellen, wie du in einem
   schönen Traum merkst, dass du träumst.
4. Die Klangschale nach 12:30 heißt: aufhören, einschlafen.
5. Weckt dich etwas auf, beim nächsten Mal leiser stellen. Nur an Tagen benutzen, an denen du ausschlafen kannst.

Kopfhörer sind ideal, weil nur mit ihnen der binaurale Beat und die Bewegung im Raum entstehen. Über Lautsprecher
bleiben Signal, Stimme und Klang erhalten. Beim Aufwachen aus dem REM-Schlaf kann eine Schlafparalyse auftreten. Sie ist
unangenehm, aber harmlos und geht nach kurzer Zeit vorbei. Wer zu Psychosen neigt, sollte solche Übungen lassen.

## Aufbau

| Minute | Was passiert |
|---|---|
| 0 bis 12:30 | Üben: elfmal der Dreiklang (500, 625, 750 Hz), jedes Mal gefolgt von zwei Sätzen |
| 12:30 | Klangschale: Ende der Übung |
| 12:30 bis 28 | Loslassen: die Umgebung kreist sanft, alles wird leiser und dunkler, die Sätze werden seltener |
| 30 bis 118 | 13 Klanginseln (Meer, Bach, Wind, Regen, Sterne) mit je sechs Signalen und zwölf Sätzen, dazwischen Stille |

Dazu läuft ein binauraler Beat mit 6 Hz: links 247 Hz, rechts 253 Hz, darüber leiser 372 und 378 Hz.

## Was belegt ist

| Baustein | Stand der Forschung |
|---|---|
| Vor dem Schlaf geübtes Signal, im Schlaf wiederholt | Am besten untersucht, aber uneinheitlich. Labor: [50 % mit Signal, 17 % ohne](https://cronfa.swansea.ac.uk/Record/cronfa53997). App zu Hause: [von 0,74 auf 2,11 luzide Träume pro Woche](https://pmc.ncbi.nlm.nih.gov/articles/PMC11542932). Größte Studie: [38 % gegen 28 %, nicht signifikant](https://www.biorxiv.org/content/10.1101/2024.06.21.600133v2) |
| Früh aufwachen, wach bleiben, Vorsatz fassen | [Gut belegt](https://pmc.ncbi.nlm.nih.gov/articles/PMC7379166), zu Hause in etwa 16 bis 18 % der Nächte |
| Stille statt Dauerrauschen in der Traumphase | [Rosa Rauschen kostete rund 19 Minuten REM-Schlaf](https://www.pennmedicine.org/news/pink-noise-reduces-rem-sleep-and-may-harm-sleep-quality) |
| Kurze Geräuschszenen | [Verkehrslärm im REM tauchte in 78 % der Träume auf](https://journals.ub.uni-heidelberg.de/index.php/IJoDR/article/view/24881), kleine Studie |
| Eigene Stimme im Schlaf | Schwach belegt, winzige Studien. [Fremde Stimmen stören den Schlaf eher als vertraute](https://www.jneurosci.org/content/42/9/1791) |
| Binauraler Beat, 6 Hz | Wirkung auf Hirnwellen [umstritten: 5 Studien dafür, 8 dagegen](https://pmc.ncbi.nlm.nih.gov/articles/PMC10198548). Für luzide Träume keine Studie gefunden |
| 432 Hz, 528 Hz, unhörbare Botschaften | Kein brauchbarer Beleg, deshalb nicht enthalten |

Die Angaben stammen aus Kurzfassungen und Suchauszügen, die Volltexte waren nicht zugänglich. Diese Datei selbst wurde in
keiner Studie geprüft. Ob sie bei dir wirkt, zeigt ein Traumtagebuch: zwei Wochen ohne, dann etwa 20 Nächte mit.

## Neu erzeugen

    pip install numpy scipy
    python3 erzeugen.py luzides-traeumen.mp3        # ganze Datei
    python3 erzeugen.py probe.wav 3 6               # nur Minute 3 bis 6

Die Stimme liegt in `stimme/NN_x.wav` (Mono, 44,1 kHz, 16 Bit). `NN` ist die Nummer des Satzes in `ALLE_SAETZE`, `x` die
Fassung. Der Ordner und die fertige Datei sind absichtlich nicht im Repository, weil es öffentlich ist. Ohne sie entsteht
dieselbe Fassung ohne Stimme.

Die Sätze wurden aus einer kurzen Aufnahme erzeugt: Eine freie deutsche Sprecherstimme
([Thorsten-Voice](https://www.thorsten-voice.de), Piper) spricht den Satz vor, danach ersetzt
[kNN-VC](https://github.com/bshall/knn-vc) jeden Klangmoment durch die ähnlichsten Momente aus der eigenen Aufnahme.
