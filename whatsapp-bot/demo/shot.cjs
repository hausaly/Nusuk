const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 380, height: 800 }, deviceScaleFactor: 2 });
  await p.goto('file://' + __dirname + '/demo.html');
  for (const n of require('./scenes.json')) await p.locator('[id="' + n + '"]').screenshot({ path: `${n}.png` });
  await b.close();
})();
