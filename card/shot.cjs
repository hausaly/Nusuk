const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:1.5});
await p.goto('file:///home/user/Nusuk/card/card.html');await p.screenshot({path:'/home/user/Nusuk/card/lesson3-outline.png'});await b.close()})();
