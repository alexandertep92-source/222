// Rendert eine SVG-Datei mit Chromium zu PNG.
// Aufruf: node render.js <eingabe.svg> <ausgabe.png> [deviceScaleFactor]
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const [svg, png, dsf] = process.argv.slice(2);
  const browser = await chromium.launch();
  const page = await browser.newPage({
    viewport: { width: 1200, height: 1600 },
    deviceScaleFactor: Number(dsf || 1),
  });
  await page.goto('file://' + path.resolve(svg));
  await page.evaluate(() => document.fonts && document.fonts.ready);
  await page.waitForTimeout(300);
  await page.screenshot({ path: png, fullPage: false });
  await browser.close();
  console.log('wrote', png);
})();
