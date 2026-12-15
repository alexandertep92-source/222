// Rendert die Animation aus kampf.html Bild für Bild als PNG (Chromium über Playwright).
// Aufruf:
//   node render_video.js <fonts-ordner> <ausgabe-ordner> [--fps 24] [--workers 4] [--times 1.2,3.4]
// Ohne --times werden alle Frames 0000.png … gerendert; mit --times nur diese Zeitpunkte (Vorschau).
// Schriften (SIL Open Font License, Google Fonts) als woff2 im fonts-ordner:
//   bangers.woff2, cinzel.woff2, cormorant-italic.woff2
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const fontsDir = path.resolve(args[0]), outDir = path.resolve(args[1]);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : def; };
const fps = Number(opt('fps', 24)), workers = Number(opt('workers', 4)), times = opt('times', null);

function fontCss() {
  const b64 = f => fs.readFileSync(path.join(fontsDir, f)).toString('base64');
  return `
@font-face{font-family:'Bangers';src:url(data:font/woff2;base64,${b64('bangers.woff2')}) format('woff2');}
@font-face{font-family:'Cinzel';font-weight:400 900;src:url(data:font/woff2;base64,${b64('cinzel.woff2')}) format('woff2');}
@font-face{font-family:'Cormorant';font-style:italic;font-weight:300 700;src:url(data:font/woff2;base64,${b64('cormorant-italic.woff2')}) format('woff2');}`;
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const css = fontCss();
  const browser = await chromium.launch();
  const jobs = times
    ? times.split(',').map((s, i) => ({ t: Number(s), file: `t_${Number(s).toFixed(2)}.png` }))
    : [...Array(Math.round(30 * fps)).keys()].map(i => ({ t: i / fps, file: String(i).padStart(4, '0') + '.png' }));
  let next = 0, done = 0;
  async function worker() {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    page.on('pageerror', e => { console.error('Seitenfehler:', e.message); process.exitCode = 1; });
    await page.goto('file://' + path.join(__dirname, 'kampf.html'));
    await page.addStyleTag({ content: css });
    await page.evaluate(async () => {
      await Promise.all(["80px Bangers", "700 40px Cinzel", "italic 600 40px Cormorant"].map(f => document.fonts.load(f)));
      KAMPF.init(document.getElementById('c'));
    });
    while (next < jobs.length) {
      const j = jobs[next++];
      await page.evaluate(t => KAMPF.drawFrame(t), j.t);
      await page.screenshot({ path: path.join(outDir, j.file), type: 'png' });
      if (++done % 48 === 0) console.log(`${done}/${jobs.length}`);
    }
    await page.close();
  }
  await Promise.all([...Array(Math.min(workers, jobs.length))].map(worker));
  await browser.close();
  console.log('fertig:', done, 'Bilder in', outDir);
})();
