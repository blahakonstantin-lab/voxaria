// Playwright: Seite öffnen, warten, Screenshot, Konsolenfehler ausgeben
const { chromium } = require('playwright');
(async () => {
  const url = process.argv[2], out = process.argv[3], wait = +(process.argv[4] || 8000);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, deviceScaleFactor: 1 });
  const logs = [];
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') logs.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => logs.push('pageerror: ' + e.message));
  await page.goto(url);
  await page.waitForTimeout(wait);
  const st = await page.evaluate(() => window.__state);
  await page.screenshot({ path: out });
  console.log(JSON.stringify(st));
  console.log(logs.slice(0, 20).join('\n'));
  await browser.close();
})();
