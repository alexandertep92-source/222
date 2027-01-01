// Rendert den Charakterbogen und das Einzelbild der Schattengestalt.
// Aufruf: node charakter_rendern.js <Zielordner>   (braucht Playwright mit Chromium)
const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const ziel = process.argv[2] || '.';
  const seite = 'file://' + path.resolve(__dirname, '../selbstbild-ohne-spiegel.html');
  const b = await chromium.launch();
  const laden = async (dsf) => {
    const pg = await b.newPage({ viewport: { width: 2720, height: 1800 }, deviceScaleFactor: dsf });
    pg.on('pageerror', e => { console.error(e.message); process.exitCode = 1; });
    await pg.goto(seite); await pg.evaluate(() => document.fonts.ready); await pg.waitForTimeout(800);
    return pg;
  };
  await (await laden(1.5)).screenshot({ path: path.join(ziel, 'bogen.png') });
  const pg = await laden(3);
  await pg.addStyleTag({ content: '.mkr,.co,.scene path[d^="M1100 172"]{visibility:hidden}' });
  await pg.screenshot({ path: path.join(ziel, 'schatten.png'), clip: { x: 1062, y: 0, width: 858, height: 1160 } });
  await b.close();
})();
