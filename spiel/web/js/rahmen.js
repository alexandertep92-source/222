'use strict';
// Arschhero – Oberflächen der Bedienung: geschmiedete Tafeln, Knöpfe und Felder.
// Jeder Rahmen ist ein kleines SVG mit neun Feldern (border-image): Die Ecken bleiben, die Kanten strecken sich.
// Er steht als CSS-Variable bereit: border-image: var(--r-tafel) 24 fill / 24px. Maße in Bildpunkten wie im Spiel.
// Dazu kommt --korn, eine feine Körnung, damit große Flächen nach Stein und Eisen aussehen.
const Rahmen = (() => {
  const RAND = '#0b080d'; // Kontur um alles
  const bild = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`)}")`;
  // Achteck: i Abstand zum Rand (unten ub), c Länge der abgeschrägten Ecke
  const eck = (s, i, c, ub = i) => `M${i + c} ${i}H${s - i - c}L${s - i} ${i + c}V${s - ub - c}L${s - i - c} ${s - ub}H${i + c}L${i} ${s - ub - c}V${i + c}Z`;
  const lauf = (id, farben, h) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="${h}">${farben.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`).join('')}</linearGradient>`;
  // Viermal gespiegelt in die Ecken
  const ecken = (s, body) => ['', `translate(${s} 0) scale(-1 1)`, `translate(0 ${s}) scale(1 -1)`, `translate(${s} ${s}) scale(-1 -1)`].map((t) => `<g${t ? ` transform="${t}"` : ''}>${body}</g>`).join('');

  // Große Tafel: dunkler Stein in einem Eisenband, Beschläge an den Ecken
  function tafel({ stein, eisen, beschlag, niete = '#ffe2a8', c = 13 }) {
    const s = 64;
    return bild(s, s, `<defs>${lauf('a', eisen, s)}${lauf('b', stein, s)}${lauf('m', beschlag, s)}${lauf('g', [[0, '#fff', 0.5], [0.5, '#fff', 0.06], [1, '#fff', 0]], s)}</defs>`
      + `<path d="${eck(s, 0, c)}" fill="${RAND}"/><path d="${eck(s, 2, c - 0.8)}" fill="url(#a)"/><path d="${eck(s, 2.6, c - 1.1)}" fill="none" stroke="url(#g)" stroke-width="1"/>`
      + `<path d="${eck(s, 5.6, c - 2.3)}" fill="${RAND}"/><path d="${eck(s, 7, c - 2.9)}" fill="url(#b)"/><path d="M${c + 5} 7.6H${s - c - 5}" stroke="#fff" stroke-opacity=".13" stroke-width="1.1"/>`
      + ecken(s, `<path d="M${c + 8} 1H${c - 0.4}L1 ${c - 0.4}V${c + 8}L7.4 ${c + 5.4}V${c + 2.6}L${c + 2.6} 7.4H${c + 5.4}Z" fill="url(#m)" stroke="${RAND}" stroke-width="1.3" stroke-linejoin="round"/>`
        + `<circle cx="${c / 2 + 3.5}" cy="${c / 2 + 3.5}" r="1.9" fill="${niete}" stroke="${RAND}" stroke-width="1"/>`));
  }
  // Knopf: Metallplatte mit dicker Unterkante. flaeche/rand: Farbverläufe, kante: Farbe der Unterkante
  function knopf({ flaeche, rand, kante, glanz = 0.34, c = 9, tief = 5 }) {
    const s = 48;
    return bild(s, s, `<defs>${lauf('a', rand, s)}${lauf('b', flaeche, s - tief)}</defs>`
      + `<path d="${eck(s, 0, c)}" fill="${RAND}"/><path d="${eck(s, 1.8, c - 0.7)}" fill="${kante}"/>`
      + `<path d="${eck(s, 1.8, c - 0.7, 1.8 + tief)}" fill="url(#a)"/><path d="${eck(s, 4.2, c - 1.7, 4.2 + tief)}" fill="${RAND}" fill-opacity=".72"/><path d="${eck(s, 5.2, c - 2.1, 5.2 + tief)}" fill="url(#b)"/>`
      + `<path d="M${c + 2.6} 6.1H${s - c - 2.6}" stroke="#fff" stroke-opacity="${glanz}" stroke-width="1.6"/>`);
  }
  // Feld für Gegenstände: eingelassen, Rand in der Farbe der Seltenheit
  function feld({ rand, mitte, tief = '#131017', c = 8 }) {
    const s = 48;
    return bild(s, s, `<defs>${lauf('a', rand, s)}<radialGradient id="b" cx=".5" cy=".42" r=".72"><stop offset="0" stop-color="${mitte}"/><stop offset="1" stop-color="${tief}"/></radialGradient></defs>`
      + `<path d="${eck(s, 0, c)}" fill="${RAND}"/><path d="${eck(s, 1.6, c - 0.6)}" fill="url(#a)"/><path d="${eck(s, 4, c - 1.6)}" fill="${RAND}"/><path d="${eck(s, 5, c - 2)}" fill="url(#b)"/>`
      + `<path d="M${c + 1.5} ${s - 4.4}H${s - c - 1.5}" stroke="#fff" stroke-opacity=".12" stroke-width="1"/>`);
  }
  // Feine Körnung, kachelbar
  function korn() {
    const n = 96, cv = document.createElement('canvas'), x = cv.getContext('2d');
    cv.width = cv.height = n;
    const im = x.createImageData(n, n), d = im.data;
    let a = 71;
    const zufall = () => { a = (a * 1103515245 + 12345) & 0x7fffffff; return a / 0x7fffffff; }; // eigener Zufall: immer dasselbe Korn
    for (let i = 0; i < d.length; i += 4) {
      const v = zufall(), hell = v > 0.5;
      d[i] = d[i + 1] = d[i + 2] = hell ? 255 : 0;
      d[i + 3] = (hell ? 9 : 26) * Math.abs(v - 0.5) * 2;
    }
    x.putImageData(im, 0, 0);
    // ein paar Kratzer
    x.lineWidth = 0.7;
    for (let i = 0; i < 9; i++) {
      const px = zufall() * n, py = zufall() * n, w = 6 + zufall() * 16;
      x.strokeStyle = `rgba(${i % 2 ? '255,255,255' : '0,0,0'},${i % 2 ? 0.05 : 0.14})`;
      for (const [ox, oy] of [[0, 0], [n, 0], [0, n], [-n, 0], [0, -n]]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.lineTo(px + ox + w, py + oy - w * 0.35); x.stroke(); }
    }
    return `url(${cv.toDataURL()})`;
  }

  const EISEN = [[0, '#a39aa9'], [0.3, '#6f6577'], [0.7, '#453d4a'], [1, '#2c2630']];
  const BRONZE = [[0, '#f0c987'], [0.35, '#b98544'], [0.75, '#7d5426'], [1, '#54371a']];
  const GOLD = [[0, '#fff0b8'], [0.35, '#f2c04e'], [0.75, '#b97c1f'], [1, '#7c4c12']];
  const SETZE = {
    '--r-tafel': () => tafel({ stein: [[0, '#2b2430', 0.97], [1, '#16121a', 0.97]], eisen: EISEN, beschlag: BRONZE }),
    '--r-gold': () => tafel({ stein: [[0, '#4a2c1c', 0.98], [0.55, '#2a1d22', 0.98], [1, '#171219', 0.98]], eisen: GOLD, beschlag: GOLD, niete: '#fff3c8' }),
    '--r-blut': () => tafel({ stein: [[0, '#3c1a1e', 0.98], [1, '#170f14', 0.98]], eisen: [[0, '#c46a5c'], [0.4, '#8c2f2f'], [1, '#3c1219']], beschlag: EISEN, niete: '#e6dfe9' }),
    '--r-flach': () => knopf({ flaeche: [[0, '#2f2835', 0.96], [1, '#1b161f', 0.96]], rand: [[0, '#6d6476'], [1, '#3a333f']], kante: '#1a151d', glanz: 0.12, tief: 0 }),
    '--k-glut': () => knopf({ flaeche: [[0, '#ff9a3c'], [0.35, '#e8501f'], [1, '#9c1c1a']], rand: GOLD, kante: '#4c0f12', glanz: 0.55 }),
    '--k-eisen': () => knopf({ flaeche: [[0, '#5b5164'], [1, '#332c39']], rand: [[0, '#a79eae'], [0.5, '#6a6173'], [1, '#4a4251']], kante: '#1b161e', glanz: 0.26 }),
    '--k-gold': () => knopf({ flaeche: [[0, '#ffe08a'], [0.45, '#efb23c'], [1, '#b5741a']], rand: [[0, '#fff3c4'], [1, '#8a5a18']], kante: '#56340d', glanz: 0.7 }),
    '--k-blut': () => knopf({ flaeche: [[0, '#b8383a'], [1, '#641520']], rand: [[0, '#e88b7c'], [1, '#7a2429']], kante: '#300a10', glanz: 0.3 }),
    '--k-moos': () => knopf({ flaeche: [[0, '#7fbf5a'], [1, '#2f6b35']], rand: [[0, '#d3f0a8'], [1, '#3f7a3c']], kante: '#153218', glanz: 0.4 }),
  };
  // Felder je Seltenheit (Farben wie RARITIES in data.js, etwas satter), leer und gesperrt
  const SELTEN = ['#b9b2c4', '#4fc97a', '#3fa9ee', '#b274f5', '#ffb62e'];
  const misch = (a, b, k) => { const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * k).toString(16).padStart(2, '0')).join(''); };
  SELTEN.forEach((f, i) => { SETZE[`--f-${i}`] = () => feld({ rand: [[0, misch(f, '#ffffff', 0.35)], [0.5, f], [1, misch(f, '#0b080d', 0.5)]], mitte: misch(f, '#1b1620', i ? 0.5 : 0.68), tief: misch(f, '#131017', i ? 0.84 : 0.93) }); });
  SETZE['--f-leer'] = () => feld({ rand: [[0, '#4b4352'], [1, '#2a242f']], mitte: '#1f1a24', tief: '#120f15' });

  return {
    SELTEN, misch, bild, eck,
    bauen() {
      const st = document.documentElement.style;
      for (const k in SETZE) st.setProperty(k, SETZE[k]());
      st.setProperty('--korn', korn());
    },
  };
})();
Rahmen.bauen();
