const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});await p.goto('file:///home/user/Nusuk/flyer/flyer.html');
const r=await p.evaluate(()=>{const sel=['.tab','.badge','.plane','.hl','h1','.sub','.chk','.price','.phone','.card','.cta > div:first-child','.url'];
const o=sel.map(s=>{const e=document.querySelector(s),b=e.getBoundingClientRect();return [s,b.left,b.top,b.right,b.bottom].map(x=>typeof x=='number'?Math.round(x):x)});
// text-tight rects for h1/hl/chk lines
const out=[];for(let i=0;i<o.length;i++)for(let j=i+1;j<o.length;j++){const a=o[i],c=o[j];const w=Math.min(a[3],c[3])-Math.max(a[1],c[1]),h=Math.min(a[4],c[4])-Math.max(a[2],c[2]);if(w>0&&h>0)out.push(a[0]+' x '+c[0]+' '+w+'x'+h)}
return {o,out}});console.log(JSON.stringify(r.o));console.log(r.out);await b.close()})()
