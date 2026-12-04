const { chromium } = require('playwright');
const { execSync } = require('child_process');
const fs = require('fs');
(async () => {
  const FPS = 30, DUR = 29;
  const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
  await p.goto('file://' + __dirname + '/index.html');
  fs.rmSync(__dirname + '/frames', { recursive: true, force: true }); fs.mkdirSync(__dirname + '/frames');
  const only = process.argv[2];
  if (only) { for (const t of only.split(',')) { await p.evaluate((x) => seek(x), +t); await p.screenshot({ path: `${__dirname}/frames/t${t}.png` }); } await b.close(); return; }
  for (let i = 0; i < FPS * DUR; i++) { await p.evaluate((x) => seek(x), i / FPS); await p.screenshot({ path: `${__dirname}/frames/f${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 92 }); }
  await b.close();
  execSync(`ffmpeg -y -framerate ${FPS} -i ${__dirname}/frames/f%04d.jpg -c:v libx264 -pix_fmt yuv420p -crf 18 -movflags +faststart ${__dirname}/raudah-bot-walkthrough.mp4`, { stdio: 'inherit' });
})();
