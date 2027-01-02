'use strict';
// ---------- Nachladen im Hintergrund (Asset Streaming) ----------
// Was erst später gebraucht wird – Bosse, ihre Bewegungen, später Skins und die zweite Ebene –, lädt nicht beim Start,
// sondern während gespielt wird: Dateien liest der Browser nebenher, Auspacken und Umrechnen läuft hier in kleinen
// Schritten, höchstens MS Millisekunden je Bild. So wächst die Ladezeit nicht mit, und nichts ruckelt.
//
// Ein Auftrag ist ein Generator (function*): Nach jedem yield darf ein Bild gezeichnet werden; yield <Promise> wartet darauf,
// yield 'bild' macht erst nach dem nächsten Bild weiter (damit die Grafikkarte etwas zu sehen bekommt).
//   Strom.an('bosse:hills', () => bossStrom('hills'));  // einmal je Name, gibt ein Promise zurück
//   Strom.fertig('bosse:hills')                         // schon da?
//   Strom.sofort('bosse:hills')                         // jetzt gebraucht: ohne Pausen zu Ende bringen (was die Datei angeht: warten)
const Strom = {
  MS: 2, MENU_MS: 6, // so viel Rechenzeit je Bild (im Spiel, im Menü)
  reihe: [], stand: {}, // offene Aufträge; Name -> { fertig, versprechen, fehler }
  an(name, bau) {
    if (this.stand[name]) return this.stand[name].versprechen; // auch nach einem Fehler: kein zweiter Versuch, bis weg() ihn vergisst
    const A = { name, bau, gen: null, wartet: false };
    const S = this.stand[name] = { fertig: false, fehler: '', auftrag: A, versprechen: null };
    S.versprechen = new Promise((ok) => { A.ok = ok; });
    this.reihe.push(A);
    return S.versprechen;
  },
  fertig(name) { const S = this.stand[name]; return !!S && S.fertig; },
  // Auftrag und Ergebnis vergessen (Kartenwechsel): Beim nächsten an() wird neu geladen
  weg(name) { const S = this.stand[name]; if (!S) return; this.reihe = this.reihe.filter((A) => A !== S.auftrag); if (!S.fertig) S.auftrag.ok(false); delete this.stand[name]; },
  // Einen Schritt weiter. 1: Der Auftrag ist zu Ende, 2: erst nach dem nächsten Bild weiter, 0: weiter
  schritt(A) {
    const S = this.stand[A.name];
    if (A.wartet) return 2;
    try {
      if (!A.gen) A.gen = A.bau();
      const r = A.gen.next();
      if (!r.done) {
        if (r.value && typeof r.value.then === 'function') { A.wartet = true; const los = () => { A.wartet = false; if (A.eilig) this.eile(A); }; r.value.then(los, los); return 2; }
        return r.value === 'bild' ? 2 : 0;
      }
      if (S) S.fertig = true;
      A.ok(true);
    } catch (e) {
      if (S) S.fehler = String((e && e.message) || e);
      console.warn('Nachladen abgebrochen:', A.name, e);
      A.ok(false);
    }
    return 1;
  },
  eile(A) { while (this.reihe.includes(A) && !A.wartet) if (this.schritt(A) === 1) this.reihe.splice(this.reihe.indexOf(A), 1); },
  sofort(name) { const S = this.stand[name]; if (!S || S.fertig) return; S.auftrag.eilig = true; this.eile(S.auftrag); },
  // Jedes Bild, höchstens ms lang. Wer gerade liest oder auf ein Bild wartet, lässt den nächsten vor
  jeBild(ms) {
    if (!this.reihe.length) return;
    const t0 = performance.now();
    for (let i = 0; i < this.reihe.length;) {
      const r = this.schritt(this.reihe[i]);
      if (r === 1) this.reihe.splice(i, 1); else if (r === 2) i++;
      if (performance.now() - t0 >= ms) return;
    }
  },
};
