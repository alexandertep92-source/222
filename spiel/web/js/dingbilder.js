'use strict';
// Arschhero – Bilder der Ausrüstung: je Art ein kleines gezeichnetes SVG (64 × 64) im Stil der Menüs, dunkel umrandet.
// Steht als CSS-Variable --d-<Art> bereit und als DingBild.html(art, seltenheit) samt Feld in der Farbe der Seltenheit.
const DingBild = (() => {
  const O = '#0b080d';
  // Farbverläufe von oben nach unten, im Bild als url(#x)
  const V = {
    e: ['#e3e2ea', '#98939f', '#4b4552'], // Eisen
    d: ['#7d7586', '#4a4350', '#231e28'], // dunkles Eisen
    g: ['#fff0b0', '#eeb640', '#8e5a18'], // Gold
    b: ['#e8b877', '#a8713a', '#573417'], // Bronze
    l: ['#a8734a', '#74482b', '#3d2416'], // Leder
    m: ['#6b5138', '#46331f', '#241910'], // dunkles Leder
    k: ['#fbf3dd', '#d9c7a0', '#8f7a58'], // Knochen
    r: ['#ff7a66', '#c8242c', '#5d0c18'], // Blut
    f: ['#ffe27a', '#ff8a2a', '#c8321a'], // Feuer
    v: ['#b58cf0', '#6a3fa8', '#2b1850'], // Violett
    n: ['#4d4a86', '#2a2856', '#12112b'], // Nacht
    w: ['#a7e6b0', '#3f9c58', '#174a2c'], // Grün
    c: ['#e4fbff', '#7cd0ee', '#2b6f9e'], // Eis
    p: ['#aaa3ad', '#6d6672', '#37323d'], // Pelz
    t: ['#57635a', '#37453b', '#1a241d'], // Tarnstoff
  };
  const bau = (body) => {
    const defs = Object.keys(V).filter((k) => body.includes(`url(#${k})`)).map((k) => `<linearGradient id="${k}" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="${V[k][0]}"/><stop offset=".45" stop-color="${V[k][1]}"/><stop offset="1" stop-color="${V[k][2]}"/></linearGradient>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><defs>${defs}</defs><g stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
  };
  const F = (c) => (V[c] ? `url(#${c})` : c);
  const pa = (d, c, w = 2.6) => `<path d="${d}" fill="${F(c)}" stroke="${O}" stroke-width="${w}"/>`; // Fläche mit Kontur
  const fl = (d, c, a = 1) => `<path d="${d}" fill="${F(c)}"${a < 1 ? ` fill-opacity="${a}"` : ''}/>`; // ohne Kontur
  const li = (d, c, w = 2, a = 1) => `<path d="${d}" fill="none" stroke="${F(c)}" stroke-width="${w}"${a < 1 ? ` stroke-opacity="${a}"` : ''}/>`;
  const st = (d, c, w = 3) => li(d, O, w + 3.6) + li(d, c, w); // Linie mit Kontur
  const ci = (x, y, r, c, w = 2.4) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${F(c)}" stroke="${O}" stroke-width="${w}"/>`;
  const pt = (x, y, r, c, a = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"${a < 1 ? ` fill-opacity="${a}"` : ''}/>`;
  const hl = (d, w = 1.8, a = 0.7) => li(d, '#fff', w, a); // Lichtkante
  const spiegel = (body) => body + `<g transform="translate(64 0) scale(-1 1)">${body}</g>`;
  const nieten = (L) => L.map(([x, y]) => pt(x, y, 1.5, '#ffe2a8') + pt(x + 0.3, y + 0.5, 0.7, O, 0.5)).join('');

  // ---------- Grundformen ----------
  const kuppel = (c) => pa('M11 42Q7 12 32 8Q57 12 53 42Z', c);
  const rumpf = (c) => pa('M17 12L26 9Q32 15 38 9L47 12L50 27L46 34L48 55Q32 61 16 55L18 34L14 27Z', c);
  const schulter = (c) => spiegel(pa('M19 11Q7 11 4 25Q12 29 19 24Z', c) + hl('M8 20Q10 15 16 14', 1.6, 0.6));
  const kette = (c = 'b', tief = 40) => `<path d="M10 8Q14 ${tief} 32 ${tief}Q50 ${tief} 54 8" fill="none" stroke="${O}" stroke-width="5.6"/><path d="M10 8Q14 ${tief} 32 ${tief}Q50 ${tief} 54 8" fill="none" stroke="${F(c)}" stroke-width="3" stroke-dasharray="3.6 2.2"/>`;
  const reif = (c) => `<ellipse cx="32" cy="41" rx="17" ry="17.5" fill="none" stroke="${O}" stroke-width="11"/><ellipse cx="32" cy="41" rx="17" ry="17.5" fill="none" stroke="${F(c)}" stroke-width="6.4"/>` + li('M17.5 35Q20 27.5 27 25.5', '#fff', 1.8, 0.65) + li('M46.6 48Q43 54 37 56', O, 2, 0.35);
  const stiefel = (c, sohle = 'd') => pa('M17 7L37 6Q39 20 37.5 30Q45 34 53 37Q59 40 58 49L57 51H17Q14 38 17 7Z', c) + pa('M16 49H58L57.5 56H41L38 53.5L34 57H16Z', sohle);
  const mantel = (c, saum = 'M12 56L18 52L24 58L30 53L36 58L42 53L48 57L53 52') => pa(`M22 9Q32 14 42 9Q50 26 53 52L48 57L42 53L36 58L30 53L24 58L18 52L11 56Q14 26 22 9Z`, c) + fl('M27 14Q24 34 24 54L29 53Q28 32 30 15Z', O, 0.32) + fl('M37 14Q40 34 42 52L37 56Q38 34 34 15Z', O, 0.32) + (saum ? '' : '');
  const kragen = (c) => pa('M19 12Q20 5 32 9Q44 5 45 12Q40 19 32 18Q24 19 19 12Z', c);
  const stachel = (x, y, d, n = 9, c = 'k') => `<g transform="translate(${x} ${y}) rotate(${d})">${pa(`M-3.4 1Q-1.6 ${-n * 0.6} 0 ${-n}Q1.6 ${-n * 0.6} 3.4 1Z`, c, 2)}</g>`;
  const fluegel = (x, y, s = 1, d = 0) => `<g transform="translate(${x} ${y}) rotate(${d}) scale(${s})">` + pa('M0 0Q-4 -14 -18 -19Q-15 -12 -19 -11Q-15 -6 -18 -4Q-12 -1 -13 3Q-6 5 0 0Z', '#f4ecd8', 2.2 / s) + li('M-3 -2Q-8 -9 -14 -14M-4 0Q-9 -5 -14 -8', O, 1.4, 0.45) + '</g>';

  const BILD = {
    // ---------- Kopf ----------
    eisenhelm: () => pa('M10 40Q6 11 32 8Q58 11 54 40L54 51L43 57L41 41H23L21 57L10 51Z', 'e') + fl('M21 57L23 41H41L43 57Q32 50 21 57Z', '#1a1520') + pa('M28 9L36 9L37.5 36L32 50L26.5 36Z', 'd', 2.2)
      + pa('M10 34Q32 26 54 34V40Q32 32 10 40Z', 'b', 2.2) + nieten([[15, 36.4], [49, 36.4], [32, 31.6]]) + hl('M16 29Q17 17 26 13'),
    jagdkapuze: () => pa('M32 4Q50 12 54 36Q56 49 49 58H15Q8 49 10 36Q14 12 32 4Z', 't') + pa('M32 15Q45 22 45 38Q45 50 32 55Q19 50 19 38Q19 22 32 15Z', '#120e16', 2.2)
      + pt(26, 38, 3.4, '#ffb02e', 0.35) + pt(38, 38, 3.4, '#ffb02e', 0.35) + fl('M22.5 36L29.5 39.5Q25 41.5 22.5 36Z', '#ffd24a') + fl('M41.5 36L34.5 39.5Q39 41.5 41.5 36Z', '#ffd24a')
      + li('M15 34Q17 18 30 9', '#a9b8a4', 1.8, 0.55) + li('M14 52Q20 56 32 57Q44 56 50 52', O, 1.6, 0.5) + pa('M29 55L32 51L35 55L32 60Z', 'b', 2),
    hoernerhelm: () => spiegel(pa('M14 32Q2 28 3 7Q8 19 20 20Z', 'k') + li('M6.5 17L10 15M9 23L13 20.5', O, 1.4, 0.5)) + kuppel('d') + fl('M15 41Q14 53 22 57H42Q50 53 49 41Z', '#15101a')
      + pa('M10 37Q32 29 54 37V45Q32 37 10 45Z', 'b', 2.2) + pa('M28 9H36L37 40L32 53L27 40Z', 'e', 2.2) + nieten([[16, 40.4], [48, 40.4]]) + fl('M19 46L28 49Q23 52 19 46Z', '#ff5a2a') + fl('M45 46L36 49Q41 52 45 46Z', '#ff5a2a') + hl('M17 31Q18 19 26 14'),
    totenmaske: () => pa('M32 6Q55 7 54 31Q53 41 46 44L45 54Q38 59 32 58Q26 59 19 54L18 44Q11 41 10 31Q9 7 32 6Z', 'k') + fl('M15 27L29 32Q27 42 20 41Q14 38 15 27Z', '#17101a') + fl('M49 27L35 32Q37 42 44 41Q50 38 49 27Z', '#17101a')
      + pt(23, 35.5, 2.6, '#63e6a0') + pt(41, 35.5, 2.6, '#63e6a0') + fl('M32 38L36 46L32 44.5L28 46Z', '#17101a') + li('M24 49V55M29 49.5V57M35 49.5V57M40 49V55', O, 2) + li('M38 7L35 14L40 19L36 24', O, 1.8) + hl('M16 23Q19 13 28 11'),
    dornenkrone: () => `<ellipse cx="32" cy="38" rx="22" ry="12" fill="none" stroke="${O}" stroke-width="10.5"/><ellipse cx="32" cy="38" rx="22" ry="12" fill="none" stroke="${F('m')}" stroke-width="6"/>` + li('M12 34Q20 46 32 44Q46 50 53 40', 'b', 2.4)
      + stachel(13, 31, -38, 15) + stachel(22, 27.5, -14, 17) + stachel(32, 26.5, 4, 20) + stachel(42, 27.5, 16, 17) + stachel(51, 31, 38, 15) + stachel(16, 47, -140, 10) + stachel(32, 51, 176, 10) + stachel(48, 47, 140, 10) + pa('M41 49Q46 55 41 60Q36 55 41 49Z', 'r', 2),
    // ---------- Brust ----------
    kettenhemd: () => {
      let r = '';
      for (let y = 0; y < 9; y++) for (let x = 0; x < 7; x++) { const px = 14 + x * 6 + (y % 2) * 3, py = 17 + y * 4.6; if (px > 15 && px < 49 && !(y < 1 && px > 25 && px < 39)) r += `<path d="M${px - 2.6} ${py}a2.6 2.4 0 0 0 5.2 0" />`; }
      return spiegel(pa('M19 11Q9 13 5 27L14 33L20 25Z', 'e')) + rumpf('e') + `<g fill="none" stroke="${O}" stroke-width="1.3" stroke-opacity=".7">${r}</g>` + pa('M15 40Q32 46 49 40V46Q32 52 15 46Z', 'l', 2.2) + pa('M28 42.5H36V51H28Z', 'b', 2) + li('M26 10.5Q32 17 38 10.5', 'b', 3);
    },
    plattenpanzer: () => rumpf('e') + fl('M32 15V57Q24 58 17 55L19 34L15 27L18 13L26 10Q29 14 32 15Z', '#fff', 0.16) + li('M32 15V40M18 30Q24 38 32 38Q40 38 46 30', O, 2, 0.75) + li('M19 42Q32 48 45 42M18 49Q32 55 46 49', O, 2, 0.75)
      + schulter('e') + pa('M32 19L37 25L32 34L27 25Z', 'g', 2.2) + nieten([[22, 45.6], [42, 45.6], [21, 52.5], [43, 52.5]]),
    lederwams: () => rumpf('l') + fl('M26 10L32 20L38 10L41 11L34 30V58H30V30L23 11Z', '#1d130d', 0.75) + li('M28 24L36 28M36 24L28 28M28 33L36 37M36 33L28 37M28 42L36 46M36 42L28 46', 'k', 1.8) + pa('M15 47Q32 53 49 47V53Q32 59 15 53Z', 'm', 2.2)
      + pa('M40 46.5H46V54.5H40Z', 'b', 2) + li('M19 17L22 30L21 44M45 17L42 30L43 44', '#e2b184', 1.5, 0.55) + hl('M18 15L24 12', 1.6, 0.5),
    stachelpanzer: () => stachel(8, 16, -42, 13, 'e') + stachel(17, 11, -14, 13, 'e') + stachel(56, 16, 42, 13, 'e') + stachel(47, 11, 14, 13, 'e') + rumpf('d') + schulter('d') + li('M32 15V57', O, 2, 0.8) + li('M18 34Q32 40 46 34M18 45Q32 51 46 45', O, 2, 0.7)
      + stachel(25, 29, 20, 9, 'e') + stachel(39, 29, -20, 9, 'e') + stachel(25, 41, 14, 9, 'e') + stachel(39, 41, -14, 9, 'e') + stachel(26, 53, 8, 9, 'e') + stachel(38, 53, -8, 9, 'e'),
    runenrobe: () => pa('M21 9L27 7Q32 13 37 7L43 9Q57 20 60 38L50 42L46 32L54 59H10L18 32L14 42L4 38Q7 20 21 9Z', 'v') + fl('M29 12H35L39 59H25Z', '#170f2c', 0.7) + li('M29 12L25 58M35 12L39 58', 'g', 2)
      + li('M32 24V42M26.5 28L32 24L37.5 28M26.5 38L32 42L37.5 38', '#8ff0ff', 2.6) + li('M5 37L14.5 41M59 37L49.5 41M11 57.5H53', 'g', 2.4) + hl('M16 19Q19 14 24 12', 1.6, 0.5),
    // ---------- Halskette ----------
    blutstein: () => kette('b', 34) + pa('M32 28L43 37L40 52L32 60L24 52L21 37Z', 'g') + pa('M32 33L39 39L37 50L32 55L27 50L25 39Z', 'r', 2) + fl('M32 33L39 39L32 42Z', '#fff', 0.35) + fl('M25 39L32 42V55L27 50Z', O, 0.22) + hl('M27.5 40L31 36.5', 1.5, 0.8),
    wolfszahn: () => `<path d="M10 7Q16 35 32 36Q48 35 54 7" fill="none" stroke="${O}" stroke-width="5"/><path d="M10 7Q16 35 32 36Q48 35 54 7" fill="none" stroke="${F('l')}" stroke-width="2.4"/>`
      + spiegel(pa('M15 22L22 27Q21 38 14 43Q12 32 15 22Z', 'k', 2.2)) + pa('M26 33H38Q40 48 31 61Q23 48 26 33Z', 'k') + pa('M25 31H39V38H25Z', 'b', 2.2) + hl('M30 42Q29 49 30.5 54', 1.6, 0.8) + ci(32, 34.5, 1.8, 'r', 1.2),
    eulenauge: () => kette('g', 32) + pa('M32 24L40 28Q50 32 52 42Q50 53 32 60Q14 53 12 42Q14 32 24 28Z', 'g') + pa('M18 42Q24 32 32 32Q40 32 46 42Q40 52 32 52Q24 52 18 42Z', '#f7eccd', 2.2) + ci(32, 42, 7.6, '#ffae2a', 2) + ci(32, 42, 3.6, O, 0) + pt(29.6, 39.4, 1.7, '#fff') + spiegel(pa('M24 28L18 21L20 31Z', 'g', 2)),
    seelenfaenger: () => kette('d', 28) + pa('M26 24H38L41 30H23Z', 'd', 2.2) + pa('M23 30H41V53H23Z', '#10161c', 2.2) + pt(32, 43, 8, '#5fe3ff', 0.28) + fl('M32 32Q39 40 37 46Q36 51 32 51Q28 51 27 46Q26 41 30 38Q31 42 32 42Q34 38 32 32Z', '#8ff0ff') + fl('M32 41Q35 45 34 48Q32 51 30 48Q29 45 32 41Z', '#fff')
      + st('M27 30V53M37 30V53', 'e', 1.6) + pa('M21 52H43L39 59H25Z', 'd', 2.2) + hl('M25 54.5H33', 1.4, 0.6),
    sturmauge: () => kette('e', 30) + ci(32, 43, 16.5, 'e') + ci(32, 43, 11.5, '#1f2c52', 2) + `<path d="M24 43a8 8 0 0 1 14-5.5M40 43a8 8 0 0 1-14 5.5" fill="none" stroke="#7fa6ff" stroke-width="2" stroke-opacity=".7"/>` + pa('M35 32L26 44H31L28 55L39 41H33.5Z', '#ffe66a', 1.8) + nieten([[32, 29], [18, 43], [46, 43], [32, 57]]),
    // ---------- Ringe ----------
    ringWut: () => reif('d') + pa('M32 3Q44 12 42 22Q41 31 32 32Q23 31 22 22Q21 17 26 13Q27 18 29 18Q33 12 32 3Z', 'r') + fl('M32 14Q38 20 36 25Q34 29 32 29Q28 29 28 24Q28 21 30 20Q31 22 32 21Z', '#ffd24a') + pa('M22 26L27 33H37L42 26L39 36H25Z', 'd', 2),
    ringEile: () => reif('e') + fluegel(26, 22, 0.95, 8) + `<g transform="translate(64 0) scale(-1 1)">${fluegel(26, 22, 0.95, 8)}</g>` + pa('M32 9L39 19L32 31L25 19Z', 'c') + fl('M32 9L39 19H32Z', '#fff', 0.5) + pa('M26 27H38L36 34H28Z', 'e', 2),
    ringLeben: () => reif('g') + pa('M32 33Q17 24 18 13Q20 5 27 7Q31 8 32 12Q33 8 37 7Q44 5 46 13Q47 24 32 33Z', 'w') + li('M23 14Q24 11 27 11', '#fff', 2, 0.8) + li('M32 29V19M32 24L27 20M32 21L36.5 17', '#dcffd8', 1.8, 0.8),
    ringGier: () => reif('b') + ci(32, 18, 13.5, 'g') + li('M24 18a8 8 0 1 1 16 0a8 8 0 1 1-16 0', O, 1.6, 0.55) + fl('M32 10.5L36.5 18L32 25.5L27.5 18Z', '#7c4c12') + hl('M22.5 15Q24 9.5 29 7.5', 1.8, 0.85) + pa('M25 29H39L36.5 35H27.5Z', 'b', 2),
    ringGlueck: () => reif('e') + [0, 90, 180, 270].map((d) => `<g transform="rotate(${d} 32 18)">` + pa('M32 18Q24 14 25.5 8Q28 4.5 32 8Q36 4.5 38.5 8Q40 14 32 18Z', 'w', 2) + '</g>').join('') + ci(32, 18, 2.6, 'g', 1.4) + pa('M27 29H37L36 34.5H28Z', 'e', 2),
    ringAuge: () => reif('d') + pa('M15 19Q23 6 32 6Q41 6 49 19Q41 32 32 32Q23 32 15 19Z', 'e') + pa('M20 19Q26 11 32 11Q38 11 44 19Q38 27 32 27Q26 27 20 19Z', '#20080c', 1.8) + ci(32, 19, 6, 'r', 1.6) + li('M32 8.5V14M32 24V29.5M22 19H27M37 19H42', '#ffd9cc', 1.8) + pt(32, 19, 1.8, '#fff'),
    // ---------- Schuhe ----------
    marschstiefel: () => stiefel('l', 'm') + pa('M15 6L39 5V14L15.5 15Z', 'p', 2.2) + li('M30 20L38 22M29.5 27L38 29M36 33L42 35.5', 'k', 2) + li('M20 20V47', O, 1.6, 0.35) + pa('M16 34Q28 38 40 33V39Q28 44 16 40Z', 'm', 2) + pa('M25 35.5H32V42.5H25Z', 'b', 1.8),
    eisenstiefel: () => stiefel('e') + li('M16.5 19Q28 23 38 19M16 30Q28 34 38 29.5M16.5 41Q32 42 41 32M44 50Q43 41 49 36', O, 2, 0.75) + pa('M14 5L40 4L39 12L16 13Z', 'b', 2.2) + stachel(39, 30, 62, 10, 'e') + nieten([[20, 9], [34, 8.4], [21, 46], [34, 46]]) + hl('M21 17V28', 1.8, 0.7),
    schattenschuhe: () => pt(18, 52, 9, '#8a5cff', 0.25) + pt(50, 50, 9, '#8a5cff', 0.22) + stiefel('n', '#1a1230') + li('M17 16Q27 20 38 15M17 26Q27 30 38 25', '#8f7bff', 2.2, 0.85) + li('M17 36Q28 41 41 33', '#8f7bff', 2.2, 0.85) + `<path d="M7 57Q3 50 10 47Q9 42 14 42M58 56Q63 50 57 47" fill="none" stroke="#a98cff" stroke-width="2.4" stroke-opacity=".75"/>` + hl('M21 10V15', 1.8, 0.45),
    federstiefel: () => stiefel('b', 'm') + li('M17 15L38 14', 'g', 3) + li('M19 21V46', O, 1.6, 0.3) + fluegel(24, 36, 1.12, 20) + pa('M35 29L40 33L36 38L31 33Z', 'c', 1.8),
    magnetstiefel: () => stiefel('d', '#1d1822') + li('M17 15H38', 'b', 3) + `<g transform="rotate(24 30 32)">` + pa('M20 22V34Q20 44 30 44Q40 44 40 34V22H33V34Q33 37 30 37Q27 37 27 34V22Z', 'r', 2.2) + pa('M20 20H27V27H20Z', '#efeaf2', 1.8) + pa('M33 20H40V27H33Z', '#efeaf2', 1.8) + '</g>' + li('M44 14L49 11M46 20L52 20M42 9L44 4', '#9fd8ff', 2.2),
    // ---------- Umhang ----------
    wolfspelz: () => mantel('p') + li('M17 34L20 40M22 24L24 31M44 25L43 32M47 38L45 45M20 46L22 52M34 26L33 33M33 42L35 48', '#e6e0ea', 1.8, 0.6) + pa('M15 15Q12 7 21 6L26 2L30 7H34L38 2L43 6Q52 7 49 15Q45 23 37 20L32 26L27 20Q19 23 15 15Z', 'p') + fl('M24 12L29 14.5Q26 16.5 24 12Z', '#ffcf4a') + fl('M40 12L35 14.5Q38 16.5 40 12Z', '#ffcf4a') + pa('M30 20L32 25L34 20Z', O, 0),
    nachtumhang: () => mantel('n') + [[20, 42, 1.5], [26, 28, 1.2], [31, 46, 1.3], [38, 36, 1.6], [45, 46, 1.3], [41, 24, 1.1]].map(([x, y, r]) => pt(x, y, r * 2.2, '#9fb4ff', 0.25) + pt(x, y, r, '#eef2ff')).join('') + fl('M37 26a7 7 0 1 0 5 11a6 6 0 0 1-5-11Z', '#cfd8ff', 0) + kragen('n') + ci(32, 15, 4, 'e', 2) + li('M30.5 13.5a2.6 2.6 0 1 0 3 3', '#20204a', 1.6),
    kriegsbanner: () => mantel('r') + pa('M32 24L40 30V40L32 48L24 40V30Z', '#2a0c12', 2) + li('M27 31L37 42M37 31L27 42', 'g', 3) + kragen('d') + spiegel(ci(22, 13, 3, 'g', 1.8)) + li('M14 47L17 42M50 46L47 41', O, 2, 0.7),
    frostmantel: () => mantel('c') + li('M24 26V34M20.6 28L27.4 32M27.4 28L20.6 32M40 36V44M36.6 38L43.4 42M43.4 38L36.6 42', '#fff', 1.7, 0.95) + pa('M14 14Q14 5 23 7Q28 3 32 7Q36 3 41 7Q50 5 50 14Q46 21 40 18Q36 22 32 19Q28 22 24 18Q18 21 14 14Z', '#f3f8fb') + pa('M17 53L19 62L22 55ZM29 55L31 63L33 56ZM42 54L44 62L47 55Z', '#dff6ff', 1.8),
    glutmantel: () => mantel('#2b1a1e') + fl('M11 56Q12 48 14 42Q17 46 18 40Q22 46 23 38Q28 46 30 36Q35 46 37 38Q40 46 43 39Q46 46 49 41Q52 47 53 52L48 57L42 53L36 58L30 53L24 58L18 52Z', 'f') + fl('M16 52Q18 48 20 52L24 55Q26 48 29 52L36 55Q38 49 41 52L48 54Q49 49 51 51L48 56L42 52L36 57L30 52L24 57L18 51Z', '#ffe99a', 0.85) + li('M27 20Q25 28 26 34M38 20Q40 27 39 34', '#ff7a2a', 1.8, 0.9) + kragen('m') + ci(32, 14.5, 4, 'f', 2),
  };
  const svg = {};
  const st0 = document.documentElement.style;
  for (const a in BILD) { svg[a] = bau(BILD[a]()); st0.setProperty(`--d-${a}`, `url("data:image/svg+xml,${encodeURIComponent(svg[a])}")`); }
  return {
    svg,
    // Feld mit Bild. art leer: leeres Feld. cls: zusätzliche Klassen
    html: (art, r, cls = '') => `<span class="ding f${art ? r : 'leer'}${cls ? ` ${cls}` : ''}">${art ? `<i style="background-image:var(--d-${art})"></i>` : ''}</span>`,
  };
})();
