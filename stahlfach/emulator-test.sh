#!/usr/bin/env bash
# Installiert die Test-APKs auf dem laufenden Emulator, startet alle Tests und
# holt Bildschirmfotos und Protokoll ab. Aufruf: emulator-test.sh <apk-ordner> <ausgabe>
set -uo pipefail
apks=$1 out=$2
app=com.quickweb.stahlfach
mkdir -p "$out"
adb install -r "$(find "$apks" -name 'app-debug.apk')" || exit 1
adb install -r "$(find "$apks" -name 'app-debug-androidTest.apk')" || exit 1
adb logcat -c
adb shell am instrument -w "$app.test/androidx.test.runner.AndroidJUnitRunner" | tee "$out/tests.txt"
adb logcat -d > "$out/logcat.txt"
adb exec-out screencap -p > "$out/ende.png"
adb pull "/sdcard/Android/data/$app/files/shots" "$out/" || true
grep -qE '^OK \(' "$out/tests.txt"
