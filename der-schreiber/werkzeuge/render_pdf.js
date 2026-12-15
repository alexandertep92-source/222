// Druckt titel.html und text.html aus einem Ordner als PDF (Chromium über Playwright).
// Aufruf: node render_pdf.js <ordner>
// Der Textteil bekommt zentrierte Seitenzahlen in der Fußzeile, die Titelseite keine.
const { chromium } = require('playwright');
const path = require('path');

(async () => {
  const dir = path.resolve(process.argv[2]);
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const [name, numbered] of [['titel', false], ['text', true]]) {
    await page.goto('file://' + path.join(dir, name + '.html'));
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: path.join(dir, name + '.pdf'),
      width: '148mm',
      height: '210mm',
      printBackground: true,
      preferCSSPageSize: true,
      displayHeaderFooter: numbered,
      headerTemplate: '<span></span>',
      footerTemplate: numbered
        ? '<div style="width:100%;text-align:center;font-family:serif;font-size:8pt;color:#7a6650;">' +
          '<span class="pageNumber"></span></div>'
        : '<span></span>',
    });
  }
  await browser.close();
  console.log('PDFs in', dir);
})();
