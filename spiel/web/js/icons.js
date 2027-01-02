'use strict';
// Arschhero – Eigene Symbole (SVG) für Waffen, Bücher und Knöpfe, damit alles einheitlich aussieht.

const Icons = (() => {
  const O = '#0b080d';
  const svg = (body) => `<svg class="ico" viewBox="0 0 48 48" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
  // Linie mit dunkler Kontur
  const ln = (x1, y1, x2, y2, c, w) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${O}" stroke-width="${w + 4}" stroke-linecap="round"/><path d="M${x1} ${y1}L${x2} ${y2}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/>`;
  const st = (d, c, w) => `<path d="${d}" fill="none" stroke="${O}" stroke-width="${w + 4}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const pa = (d, c) => `<path d="${d}" fill="${c}" stroke="${O}" stroke-width="3" stroke-linejoin="round"/>`;
  const ci = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="${O}" stroke-width="3"/>`;
  const hl = (d) => `<path d="${d}" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="2.2" stroke-linecap="round"/>`;
  // fünfzackiger Stern (Meisterwaffen)
  const star5 = (x, y, r, c) => pa('M' + Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5, rr = i % 2 ? r * 0.45 : r;
    return `${(x + Math.sin(a) * rr).toFixed(1)} ${(y - Math.cos(a) * rr).toFixed(1)}`;
  }).join('L') + 'Z', c);
  // Zackenstern (Treffer)
  const burst = (r, r2) => 'M' + Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8, rr = i % 2 ? r2 : r;
    return `${(24 + Math.sin(a) * rr).toFixed(1)} ${(24 - Math.cos(a) * rr).toFixed(1)}`;
  }).join('L') + 'Z';
  const evoStar = star5(37.5, 11, 10, '#ffd84a') + hl('M35.5 9L37.5 4.5');
  const star = (x, y, r, c) => pa(`M${x} ${y - r}L${x + r * 0.28} ${y - r * 0.28}L${x + r} ${y}L${x + r * 0.28} ${y + r * 0.28}L${x} ${y + r}L${x - r * 0.28} ${y + r * 0.28}L${x - r} ${y}L${x - r * 0.28} ${y - r * 0.28}Z`, c);

  const weapons = {
    sword: ln(40, 8, 18, 30, '#eef3f8', 5) + hl('M36 13L22 27') + ln(13, 24, 24, 35, '#f4c542', 4) + ln(18, 30, 10, 38, '#8b5a2b', 4) + ci(9, 39, 3.5, '#e63946'),
    holyCircle: `<ellipse cx="24" cy="30" rx="17" ry="9" fill="none" stroke="${O}" stroke-width="9"/><ellipse cx="24" cy="30" rx="17" ry="9" fill="none" stroke="#ffe27a" stroke-width="5"/>` + star(24, 15, 10, '#fff6c8') + star(38, 9, 5, '#ffe27a') + star(10, 12, 4, '#ffe27a'),
    shieldThrow: pa('M24 5L40 11Q40 32 24 43Q8 32 8 11Z', '#3a6fc4') + pa('M24 11L34 15Q34 29 24 37Q14 29 14 15Z', '#2a55a0') + ln(24, 15, 24, 33, '#f4c542', 3) + ln(17, 21, 31, 21, '#f4c542', 3) + hl('M13 14Q13 24 18 30'),
    longbow: st('M15 5Q40 24 15 43', '#9a6a3a', 4) + `<path d="M15 5L15 43" stroke="#f1e9d2" stroke-width="1.8"/>` + ln(8, 24, 36, 24, '#c9a46a', 3) + pa('M45 24L36 18.5L36 29.5Z', '#dfe6ee') + pa('M5 20L11 24L5 28Z', '#ff5a5a'),
    arrowRain: pa('M10 18Q10 8 20 9Q24 3 31 7Q41 6 40 15Q44 21 36 22H14Q7 22 10 18Z', '#dfe8f5') + [12, 22, 32].map((x, i) => ln(x + 4, 25 + i * 2, x, 38 + i * 2, '#c9a46a', 2.5) + pa(`M${x - 2} ${40 + i * 2}L${x - 1} ${33 + i * 2}L${x + 4} ${37 + i * 2}Z`, '#dfe6ee')).join(''),
    knives: ln(9, 39, 31, 17, '#eef3f8', 5) + ln(9, 39, 15, 33, '#6a4428', 6) + ln(39, 39, 17, 17, '#eef3f8', 5) + ln(39, 39, 33, 33, '#6a4428', 6) + hl('M27 21L20 28'),
    lightning: pa('M29 3L11 27H23L17 45L38 17H26L33 3Z', '#ffe066') + hl('M28 7L18 23'),
    fireball: pa('M24 44Q8 42 9 28Q10 18 19 11Q18 20 24 21Q22 10 32 4Q30 14 37 20Q42 28 37 37Q32 44 24 44Z', '#ff7a1a') + pa('M24 41Q15 40 16 31Q17 25 22 22Q22 28 27 29Q27 24 31 21Q35 29 32 35Q29 41 24 41Z', '#ffd84a'),
    meteor: st('M8 8L26 24', '#ffb13a', 9) + st('M5 18L22 30', '#ff7a1a', 6) + st('M18 5L30 20', '#ff7a1a', 6) + ci(31, 31, 11, '#8a6a5a') + ci(27, 28, 3, '#6a4e42') + ci(35, 35, 2.5, '#6a4e42') + hl('M24 25Q28 22 33 23'),
    shuriken: pa('M24 3L29 19L45 24L29 29L24 45L19 29L3 24L19 19Z', '#e4eaf1') + ci(24, 24, 4.5, '#3b3f52') + hl('M24 8L26.5 18'),
    kunai: pa('M24 3L31 20L24 28L17 20Z', '#5a6078') + hl('M24 7L28 19') + ln(24, 30, 24, 38, '#d94a4a', 4) + `<circle cx="24" cy="42" r="4" fill="none" stroke="${O}" stroke-width="5"/><circle cx="24" cy="42" r="4" fill="none" stroke="#c9d1d9" stroke-width="2.5"/>`,
    dragonBlade: pa('M8 30Q12 8 36 6Q22 14 22 27Q22 38 40 42Q16 46 8 30Z', '#e0303f') + hl('M13 27Q16 14 29 9') + pa('M32 30L36 26L40 30L36 34Z', '#ffc93c'),
    bombs: ci(22, 29, 14, '#2b2b38') + hl('M14 24Q16 19 21 18') + st('M31 18Q34 10 39 9', '#8b5a2b', 3) + star(41, 8, 6, '#ffd84a'),
    quake: pa('M3 34L13 30L22 35L31 29L45 33V45H3Z', '#b07a46') + st('M21 35L24 40L20 45', '#5a3b22', 2) + pa('M10 21L16 18L18 24L12 26Z', '#8f8a7e') + pa('M30 14L37 13L36 20L30 20Z', '#8f8a7e') + pa('M21 8L25 7L25 12L21 12Z', '#8f8a7e'),
    mines: pa('M5 33Q24 20 43 33Q24 41 5 33Z', '#3a3a48') + pa('M17 29Q24 16 31 29Q24 32 17 29Z', '#ff3b3b') + hl('M21 25Q23 22 26 22') + ln(7, 33, 3, 37, '#8a8a9a', 2) + ln(41, 33, 45, 37, '#8a8a9a', 2),
    // neue Waffen
    lance: ln(6, 42, 32, 16, '#d9b47a', 4) + pa('M44 4L30 13L35 18Z', '#e8eef6') + hl('M41 7L33 13') + pa('M11 29L22 25L19 36Z', '#f4c542') + pa('M30 16L21 11L26 21Z', '#e63946'),
    hammers: st('M8 30Q6 12 22 8Q38 6 40 20', '#fff0a8', 2.5) + `<circle cx="40" cy="20" r="2" fill="#fff6c8"/>` + ln(12, 42, 27, 27, '#8b5a2b', 4.5) + pa('M20 16L32 12L38 30L26 34Z', '#ffcf4a') + hl('M23 18L30 15'),
    falcon: pa('M24 22Q15 9 3 13Q11 17 13 24Q18 27 24 32Q30 27 35 24Q37 17 45 13Q33 9 24 22Z', '#8a5a38') + pa('M24 28L20 40L24 37L28 40Z', '#6a4028') + ci(24, 19, 5.5, '#f4f1ea') + pa('M22 22L24 27L26 22Z', '#ffc93c') + `<circle cx="22" cy="18" r="1.3" fill="${O}"/><circle cx="26" cy="18" r="1.3" fill="${O}"/>`,
    vines: st('M12 45Q12 33 22 30Q33 27 30 17Q28 10 20 12', '#3f9e55', 4.5) + pa('M15 36L9 33L14 31Z', '#8fd46a') + pa('M27 27L33 30L31 24Z', '#8fd46a') + pa('M30 18L36 15L32 13Z', '#8fd46a') + pa('M18 13Q12 4 22 3Q26 9 18 13Z', '#7cd36a') + ci(34, 38, 4, '#ff7aa8') + ci(34, 38, 1.6, '#ffe066'),
    vortex: ci(24, 24, 18, '#2a0f45') + st('M24 24m-2 0a2 2 0 1 1 4 0a5 5 0 1 1 -10 0a8.5 8.5 0 1 1 17 0a12 12 0 1 1 -24 0', '#c58bff', 2.6) + ci(24, 24, 3, '#12051f'),
    arcaneBeam: `<path d="M13 35L44 6" stroke="${O}" stroke-width="11" stroke-linecap="round"/><path d="M13 35L44 6" stroke="#a46bff" stroke-width="7" stroke-linecap="round"/><path d="M13 35L44 6" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>` + ci(11, 37, 7.5, '#c58bff') + hl('M8 35Q9 32 12 32') + star(36, 26, 5, '#fff6c8') + star(30, 8, 3.5, '#e8c8ff'),
    smokeBomb: pa('M8 26Q4 18 12 15Q14 7 23 9Q30 4 36 11Q45 11 43 20Q47 28 39 30H13Q6 31 8 26Z', '#b6b0d0') + pa('M15 22Q14 17 19 17Q22 13 27 16', '#d8d4ea') + ci(23, 35, 9, '#2b2d42') + hl('M18 32Q19 29 22 28') + st('M28 28Q31 24 35 25', '#8b5a2b', 2.5) + star(36, 24, 4, '#ffd84a'),
    kusarigama: `<path d="M8 41Q13 30 23 28" fill="none" stroke="${O}" stroke-width="6" stroke-dasharray="3.5 2.5"/><path d="M8 41Q13 30 23 28" fill="none" stroke="#9aa3b5" stroke-width="3" stroke-dasharray="3.5 2.5"/>` + ln(22, 31, 30, 22, '#d94a4a', 4) + pa('M28 24Q28 7 45 5Q35 11 33 26Z', '#e4eaf1') + hl('M31 20Q32 11 40 8') + ci(7, 42, 3.5, '#9aa3b5'),
    turret: pa('M8 42L12 28H36L40 42Z', '#6a4428') + ln(14, 34, 34, 34, '#b3b9c4', 2) + ci(24, 25, 8, '#8a6a4a') + `<path d="M24 24L44 14" stroke="${O}" stroke-width="10" stroke-linecap="round"/><path d="M24 24L44 14" stroke="#2b2b38" stroke-width="6" stroke-linecap="round"/>` + ci(44, 14, 2.6, '#ffcf4a') + hl('M19 22Q21 19 24 19'),
    pickaxe: ln(12, 42, 31, 17, '#8b5a2b', 4.5) + pa('M13 13Q28 1 44 16Q36 13 31 17Q27 13 13 13Z', '#b3b9c4') + hl('M18 12Q27 7 37 11') + ci(30, 16, 3, '#d9a04a'),
  };

  const book = (cover, sym) => pa('M11 6H37Q41 6 41 10V40Q41 43 38 43H12Q7 43 7 38V10Q7 6 11 6Z', cover)
    + pa('M11 35H40V43H12Q7 43 7 39Q7 35 11 35Z', '#fff6e0') + `<path d="M12 39H38" stroke="#c9bfe0" stroke-width="1.5"/>` + hl('M12 10V30') + sym;
  const tomes = {
    might: book('#d9363e', pa('M24 11L33 22H28V31H20V22H15Z', '#fff2d0')),
    haste: book('#1fa4c8', ci(24, 21, 9, '#fff6e0') + `<path d="M24 21V15M24 21L28 24" stroke="${O}" stroke-width="2.6" stroke-linecap="round"/>`),
    size: book('#8a4fd6', ci(24, 21, 4, '#fff6e0') + `<circle cx="24" cy="21" r="9.5" fill="none" stroke="#fff6e0" stroke-width="2.5" stroke-dasharray="4 3"/>`),
    amount: book('#e8822c', ln(24, 13, 24, 29, '#fff6e0', 4) + ln(16, 21, 32, 21, '#fff6e0', 4)),
    swift: book('#19a38a', pa('M14 26Q16 14 30 12Q25 18 34 18Q30 26 14 26Z', '#fff6e0') + `<path d="M14 30H22M12 25H17" stroke="#fff6e0" stroke-width="2.5" stroke-linecap="round"/>`),
    vitality: book('#e8476a', pa('M24 31Q12 23 13 16Q15 10 20 11Q23 12 24 15Q25 12 28 11Q33 10 35 16Q36 23 24 31Z', '#fff2f4')),
    regen: book('#3fae5a', pa('M21 12H27V18H33V24H27V30H21V24H15V18H21Z', '#fff6e0')),
    armor: book('#5d7aa8', pa('M24 11L33 14Q33 25 24 31Q15 25 15 14Z', '#e6edf7')),
    evasion: book('#5cc3e8', st('M14 16H28Q33 16 32 20', '#fff6e0', 2.5) + st('M12 22H31', '#fff6e0', 2.5) + st('M15 28H26Q30 28 30 25', '#fff6e0', 2.5)),
    crit: book('#f0a020', `<circle cx="24" cy="21" r="9" fill="none" stroke="#fff6e0" stroke-width="2.6"/><circle cx="24" cy="21" r="4" fill="#fff6e0"/>`),
    luck: book('#2f9a48', ci(20, 17, 4.5, '#9be86e') + ci(28, 17, 4.5, '#9be86e') + ci(20, 25, 4.5, '#9be86e') + ci(28, 25, 4.5, '#9be86e')),
    wisdom: book('#2a3f8f', star(24, 21, 10, '#ffe066')),
    magnet: book('#7a8094', st('M17 13V21Q17 29 24 29Q31 29 31 21V13', '#e63946', 4.5) + `<path d="M15 13H19M29 13H33" stroke="#fff6e0" stroke-width="4"/>`),
    greed: book('#c9932a', ci(24, 21, 9, '#ffd84a') + `<circle cx="24" cy="21" r="5" fill="none" stroke="#c9932a" stroke-width="2.4"/>`),
    feather: book('#7fb7e8', pa('M31 11Q34 22 20 31Q18 22 31 11Z', '#fff6e0') + `<path d="M16 34L28 16" stroke="${O}" stroke-width="2"/>`),
  };
  const misc = {
    gold: ci(24, 24, 15, '#ffd84a') + `<circle cx="24" cy="24" r="9" fill="none" stroke="#c9932a" stroke-width="3"/>` + hl('M14 19Q17 12 24 11'),
    heal: pa('M30 12Q40 14 38 24Q36 32 27 30L16 41Q12 44 9 41Q6 38 10 35L13 33Q9 30 12 27L21 19Q19 11 30 12Z', '#c9653a') + ci(10, 38, 3, '#fff6e0'),
    jump: pa('M24 7L39 24H30V40H18V24H9Z', '#0b080d'),
    dash: pa('M8 10L22 24L8 38L8 30L14 24L8 18Z', '#0b080d') + pa('M24 10L38 24L24 38L24 30L30 24L24 18Z', '#0b080d'),
    star: pa('M24 4L29.5 17L43.5 18L32.8 27.2L36.2 41L24 33.5L11.8 41L15.2 27.2L4.5 18L18.5 17Z', '#ffd84a') + hl('M20 18L24 9'),
    dice: pa('M10 14L24 7L38 14L38 32L24 40L10 32Z', '#fff6e0') + `<path d="M10 14L24 21L38 14M24 21V40" fill="none" stroke="${O}" stroke-width="2.5"/>` + ci(24, 13.5, 2.2, O) + ci(16, 25, 2.2, O) + ci(19, 31, 2.2, O) + ci(29, 25, 2.2, O) + ci(33, 31, 2.2, O),
    revive: pa('M24 42Q8 31 8 19Q8 10 16 9Q21 9 24 14Q27 9 32 9Q40 10 40 19Q40 31 24 42Z', '#ff5a7a') + pa('M21 15H27V21H33V27H27V33H21V27H15V21H21Z', '#fff6e0') + hl('M12 17Q13 13 17 13'),
    tip: pa('M24 5Q37 6 37 19Q37 26 31 31L30 36H18L17 31Q11 26 11 19Q11 6 24 5Z', '#ffd84a') + pa('M18 38H30L28 44H20Z', '#c9c3dc') + hl('M18 18Q18 12 24 11'),
    lock: pa('M11 22H37V42H11Z', '#9aa3b5') + st('M16 22V15Q16 7 24 7Q32 7 32 15V22', '#9aa3b5', 4) + ci(24, 31, 3, O),
    check: st('M10 25L20 35L39 13', '#5ee08a', 6),
    hat: pa('M6 26Q-1 17 4 4Q9 14 16 15Z', '#efe3cf') + pa('M42 26Q49 17 44 4Q39 14 32 15Z', '#efe3cf') + pa('M8 32Q7 11 24 10Q41 11 40 32V41H31L30 33H18L17 41H8Z', '#6d6478') + pa('M21 10H27V36L24 41L21 36Z', '#a9a3b2') + pa('M8 27Q24 22 40 27V32Q24 27 8 32Z', '#d79a4c'),
    // Werte: Wucht/Schaden, Tempo, Leben, Reichweite, Uhr
    power: pa(burst(21, 13.5), '#ff8a2a') + `<path d="${burst(12.5, 7)}" fill="#ffe99a"/>`,
    speed: st('M4 15H12', '#fff6e0', 2.4) + st('M2 23H11', '#fff6e0', 2.4) + st('M5 31H12', '#fff6e0', 2.4) + pa('M18 7H31V21Q42 24 45 31V35H17Z', '#35b8e0') + pa('M15 34H46V41H15Z', '#fff6e0') + hl('M22 11V20'),
    life: pa('M24 42Q7 31 7 18Q7 9 15.5 8Q21 8 24 14Q27 8 32.5 8Q41 9 41 18Q41 31 24 42Z', '#ff5a6a') + hl('M12 17Q13 12 17 12'),
    range: ci(22, 27, 17, '#fff6e0') + ci(22, 27, 11, '#e8476a') + ci(22, 27, 4.5, '#fff6e0') + ln(23, 26, 40, 9, '#c9a46a', 3) + pa('M36 5L43 3L45 5L43 12L38 10Z', '#5ee08a'),
    clock: pa('M20 3H28V9H20Z', '#ffcf33') + ci(24, 27, 17, '#ffcf33') + ci(24, 27, 11.5, '#fff6e0') + `<path d="M24 27V19.5M24 27L29 30" stroke="${O}" stroke-width="3" stroke-linecap="round"/>`,
    // Schrein mit leuchtendem Kristall, Stufenaufstieg
    shrine: pa('M6 42V36H42V42Z', '#8d97ad') + pa('M12 36V29H36V36Z', '#b6bfd2') + pa('M24 4L34 15L24 29L14 15Z', '#5fe3ff') + `<path d="M14 15H34M24 4L20 15L24 29" fill="none" stroke="${O}" stroke-width="1.8" stroke-opacity=".5"/>` + hl('M22 8L18 13'),
    level: pa('M24 4L42 23H33V31H15V23H6Z', '#5ee08a') + pa('M15 35H33V42H15Z', '#5ee08a') + hl('M22 11L14 19'),
    // Freischaltungen und Ehrungen
    map: pa('M4 11L17 6L31 11L44 6V37L31 42L17 37L4 42Z', '#f6e4b0') + `<path d="M17 6V37M31 11V42" stroke="#c9a46a" stroke-width="2.2"/><path d="M9 33Q14 25 20 28Q26 31 28 23" fill="none" stroke="#3f9e55" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="1 5.5"/>` + st('M33 14L40 21M40 14L33 21', '#ff5a5a', 3),
    nightmare: pa('M12 17Q2 13 5 3Q11 10 20 10Z', '#e0404a') + pa('M36 17Q46 13 43 3Q37 10 28 10Z', '#e0404a') + pa('M24 8Q40 8 40 24Q40 31 34 34V42H14V34Q8 31 8 24Q8 8 24 8Z', '#fff6e0') + `<path d="M12.5 21L22 25Q21 31.5 16 31Q12 29 12.5 21ZM35.5 21L26 25Q27 31.5 32 31Q36 29 35.5 21Z" fill="${O}"/><path d="M20 36V41M24 36V41M28 36V41" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/>` + `<circle cx="17.5" cy="27" r="1.8" fill="#ff5a5a"/><circle cx="30.5" cy="27" r="1.8" fill="#ff5a5a"/>`,
    trophy: st('M12 11H5Q5 24 15 25', '#ffcf33', 3) + st('M36 11H43Q43 24 33 25', '#ffcf33', 3) + pa('M12 6H36Q36 28 24 30Q12 28 12 6Z', '#ffd84a') + pa('M21 29H27V37H21Z', '#d99a00') + pa('M13 36H35V43H13Z', '#8a5a30') + hl('M17 10Q17 19 21 24'),
    medal: pa('M12 3H24L21 20L9 13Z', '#3a8fd4') + pa('M36 3H24L27 20L39 13Z', '#e84a5f') + ci(24, 30, 14, '#ffd84a') + star5(24, 30, 8.5, '#fff6e0'),
    diamant: pa('M13 8H35L43 19L24 42L5 19Z', '#4fd8ff') + pa('M13 8H35L31 19H17Z', '#c9f6ff') + pa('M17 19H31L24 42Z', '#22a7dc') + hl('M10 18L15 11'),
    daemon: pa('M8 6C8 18 13 21 17 21L31 21C35 21 40 18 40 6C45 16 42 25 37 28C37 37 31 43 24 43S11 37 11 28C6 25 3 16 8 6Z', '#c8321e') + pa('M15 28L22 31L16 33Z', '#ffd84a') + pa('M33 28L26 31L32 33Z', '#ffd84a'),
    crown: pa('M5 13L15 22L24 7L33 22L43 13L39 39H9Z', '#ffd84a') + pa('M9 34H39V41H9Z', '#f2a81f') + ci(24, 27, 3.6, '#e84a5f') + hl('M10 19L12 29'),
    skull: pa('M24 6Q41 6 41 23Q41 31 34 34V42H14V34Q7 31 7 23Q7 6 24 6Z', '#fff6e0') + `<circle cx="17" cy="24" r="4.6" fill="${O}"/><circle cx="31" cy="24" r="4.6" fill="${O}"/><path d="M20 36V41M24 36V41M28 36V41" stroke="${O}" stroke-width="2.4" stroke-linecap="round"/>`,
    // Währungen und Menü
    seele: pa('M24 3Q27 11 34 16Q42 23 41 32Q39 45 24 45Q9 45 7 32Q7 24 14 18Q15 23 18 24Q19 12 24 3Z', '#8ff2c4') + `<path d="M24 20Q34 26 34 34Q33 41 24 41Q15 41 14 34Q14 30 17 27Q20 30 21 30Q21 24 24 20Z" fill="#eafff4"/><path d="M17.5 32L22.5 34.5Q20 37.5 17.5 32ZM30.5 32L25.5 34.5Q28 37.5 30.5 32Z" fill="${O}"/>`,
    kampf: ln(9, 7, 33, 33, '#dfe3ec', 5) + ln(39, 7, 15, 33, '#dfe3ec', 5) + ln(8, 30, 19, 41, '#e0a548', 4) + ln(40, 30, 29, 41, '#e0a548', 4) + ln(12, 38, 7, 43, '#8a5a34', 4) + ln(36, 38, 41, 43, '#8a5a34', 4) + hl('M13 9L20 17'),
    helm: pa('M8 31Q5 8 24 6Q43 8 40 31V40L32 44L30 31H18L16 44L8 40Z', '#a9a3b2') + pa('M21 7H27L28 30L24 39L20 30Z', '#5b5263') + pa('M8 26Q24 20 40 26V31Q24 25 8 31Z', '#d79a4c') + hl('M13 20Q14 12 19 10'),
    zweige: st('M24 44V26M24 32Q11 31 11 17M24 32Q37 31 37 17M24 27V12', '#b98a4a', 4) + ci(24, 9, 6, '#ff7a3c') + ci(10, 14, 6, '#58c977') + ci(38, 14, 6, '#ffcf4a') + pa('M16 44H32L30 47H18Z', '#6b4a2c'),
    amboss: pa('M4 15H36Q37 22 45 22Q40 31 30 30L29 35H35V43H13V35H19L18 30Q9 29 4 22Z', '#8d8697') + pa('M4 15H36L36.6 19H4.6Z', '#cfcad6') + st('M28 11L41 4', '#8a5a34', 3) + pa('M19 5L29 2L32 12L22 15Z', '#d79a4c'),
    liste: pa('M10 9Q10 4 16 4H40Q35 5 35 11V37H10Z', '#ead8ac') + pa('M10 37H35Q35 44 41 44H15Q9 44 9 40Q9 37 10 37Z', '#c8ae78') + st('M15 15L18 18L23 12M15 26L18 29L23 23', '#b3262e', 2) + `<path d="M26 16H31M26 27H31" stroke="${O}" stroke-width="2.6" stroke-linecap="round"/>`,
    zahnrad: pa('M20 3H28L29.5 9L34 11L39.5 8L44 15L40 19.5L40.5 24L45 28L41 35L35 33.5L31 37L30 44H21L19 37.5L14.5 35.5L8.5 38L4 31L8.5 26.5L8 22L3 18L7.5 11L13 12.5L18 9.5Z', '#a39cad') + ci(24, 23.5, 7, '#2a2331') + hl('M22 7H26'),
    frage: st('M15 16Q15 7 24 7Q34 7 33 16Q32 22 26 25Q24 27 24 31', '#ffcf6a', 5) + ci(24, 41, 3.6, '#ffcf6a'),
    drehen: st('M9 27Q8 11 24 10Q36 10 39 20', '#f1e6d2', 4) + pa('M31 20H45L39 30Z', '#f1e6d2') + st('M39 30Q36 40 24 40Q16 40 12 34', '#f1e6d2', 4),
    geschenk: pa('M7 21H41V43H7Z', '#9c2a2e') + pa('M4 13H44V23H4Z', '#d8433c') + pa('M20 13H28V43H20Z', '#ffcf4a') + st('M24 13Q12 12 13 6Q17 1 24 13Q31 1 35 6Q36 12 24 13', '#ffcf4a', 3),
    plus: st('M24 10V38M10 24H38', '#8a8192', 4),
  };
  // Fähigkeiten (baum.js) und Aufgaben (aufgaben.js)
  const faehig = {
    raserei: pa('M6 9Q22 11 35 3Q24 16 8 17Z', '#ff8a5a') + pa('M4 24Q24 25 43 13Q29 30 7 32Z', '#ff5a3c') + pa('M10 39Q26 39 42 29Q31 43 14 46Z', '#c8321a') + hl('M12 27Q23 26 33 21'),
    krit: pa('M24 8Q39 8 39 23Q39 30 33 33V41H15V33Q9 30 9 23Q9 8 24 8Z', '#efe3cf') + `<path d="M14 23L22 25Q21 31 16.5 30.5Q14 29 14 23ZM34 23L26 25Q27 31 31.5 30.5Q34 29 34 23Z" fill="${O}"/><path d="M20 35V40M24 35V40M28 35V40" stroke="${O}" stroke-width="2.2"/>` + st('M24 1V9M3 23H11M37 23H45', '#ff5a3c', 3) + pa('M28 8L24 15L28 18L25 22', 'none'),
    gnadenlos: pa('M24 2L31 15L28 31H20L17 15Z', '#dfe3ec') + hl('M24 7L21 17') + pa('M12 29H36V34H12Z', '#d79a4c') + pa('M21 34H27V43H21Z', '#6b4a2c') + pa('M35 11Q41 19 35 23Q29 19 35 11Z', '#d8232f') + pa('M10 15Q14 21 10 24Q6 21 10 15Z', '#d8232f'),
    schwung: pa('M7 39Q2 15 22 6Q39 1 45 15Q34 9 24 15Q12 22 13 41Z', '#ffcf6a') + hl('M10 30Q11 16 25 10') + ln(20, 42, 34, 26, '#8a5a34', 4) + pa('M29 20Q35 14 43 19Q46 28 39 33Q37 27 29 20Z', '#b9b3c4'),
    haut: pa('M24 4L41 9Q42 33 24 45Q6 33 7 9Z', '#8d8697') + pa('M24 10L35 13.5Q35 30 24 38Q13 30 13 13.5Z', '#5b5263') + `<path d="M14 20H34M15 28H33M24 11V37" stroke="${O}" stroke-width="2.4"/>` + hl('M11 13Q11 22 14 29'),
    zaeh: pa('M24 42Q7 31 7 18Q7 9 15.5 8Q21 8 24 14Q27 8 32.5 8Q41 9 41 18Q41 31 24 42Z', '#58c977') + st('M10 24H17L21 16L26 32L30 24H38', '#eafff0', 2.4),
    reflex: pa('M28 6Q36 6 36 14Q36 19 32 21L41 30L36 33L34 43H21L24 31L17 25L9 27L10 21L20 17L23 20Q20 16 20 13Q20 6 28 6Z', '#e4d6bc') + st('M4 12H13M2 34H13M6 42H15', '#7fd6ff', 2.6),
    blut: pa('M24 3Q40 22 39 31Q37 44 24 45Q11 44 9 31Q8 22 24 3Z', '#c8242c') + hl('M15 30Q16 23 21 16') + pa('M17 26H31L28 30L27 38L24.5 31H23.5L21 38L20 30Z', '#f6ead0'),
    wissen: pa('M3 12Q14 7 24 14Q34 7 45 12V40Q34 35 24 41Q14 35 3 40Z', '#ead8ac') + `<path d="M24 14V41" stroke="${O}" stroke-width="2.6"/>` + pa('M12 25Q18 17 24 17Q30 17 36 25Q30 32 24 32Q18 32 12 25Z', '#fff8e4') + ci(24, 24.5, 4.6, '#7d4fd0'),
    dusel: [0, 90, 180, 270].map((d) => `<g transform="rotate(${d} 24 21)">` + pa('M24 21Q13 15 15 7Q19 2 24 8Q29 2 33 7Q35 15 24 21Z', '#4fb85e') + '</g>').join('') + st('M25 24Q28 36 34 44', '#4fb85e', 3),
    feilschen: ci(17, 17, 12, '#ffcf4a') + `<circle cx="17" cy="17" r="7" fill="none" stroke="#a5701d" stroke-width="2.6"/>` + ci(33, 33, 11, '#d79a4c') + st('M28 33L32 37L39 29', '#4a2a10', 2.6) + pa('M34 4H42V13H46L38 22L30 13H34Z', '#58c977'),
    truhe: pa('M5 22Q5 8 17 8H31Q43 8 43 22Z', '#8a5a34') + pa('M5 22H43V42H5Z', '#6b4426') + pa('M4 20H44V26H4Z', '#d79a4c') + pa('M20 18H28V31H20Z', '#ffcf4a') + `<path d="M24 23V27" stroke="${O}" stroke-width="3" stroke-linecap="round"/>` + hl('M10 18Q11 13 16 12'),
    ruestung: pa('M12 7L19 5Q24 10 29 5L36 7L44 13L41 24L36 22L37 42Q24 47 11 42L12 22L7 24L4 13Z', '#a9a3b2') + `<path d="M24 12V34M13 25Q24 33 35 25M12 35Q24 41 36 35" fill="none" stroke="${O}" stroke-width="2.3"/>` + pa('M24 15L28 20L24 27L20 20Z', '#ffcf4a'),
    held: pa('M8 45Q8 33 24 33Q40 33 40 45Z', '#b3262e') + pa('M24 5Q37 6 37 21Q37 35 24 37Q11 35 11 21Q11 6 24 5Z', '#a9a3b2') + pa('M12 20H36V26H27L24 34L21 26H12Z', '#1a151d') + `<path d="M15.5 22.5H20M28 22.5H32.5" stroke="#ffcf4a" stroke-width="2.4" stroke-linecap="round"/>` + hl('M16 14Q18 10 22 9'),
  };
  faehig.amboss = misc.amboss; faehig.baum = misc.zweige;
  return {
    // evo: Meisterwaffe (goldener Stern oben rechts)
    weapon: (id, evo) => svg((weapons[id] || '') + (evo ? evoStar : '')),
    tome: (id) => svg(tomes[id] || ''),
    misc: (id) => svg(misc[id] || ''),
    faehig: (id) => svg(faehig[id] || ''),
    meta: (id) => MetaIcons.get(id), // Gruppe in meta.js
    card: (c) => c.kind === 'evolve' ? svg((weapons[c.id] || '') + evoStar)
      : c.kind === 'newWeapon' || c.kind === 'weaponUp' ? svg(weapons[c.id] || '') : c.kind === 'tome' || c.kind === 'blessing' ? svg(tomes[c.id] || '') : svg(misc[c.kind] || ''),
  };
})();
