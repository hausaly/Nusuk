const {chromium}=require('playwright');(async()=>{const b=await chromium.launch();const p=await b.newPage({viewport:{width:1080,height:1350}});await p.goto('file:///home/user/Nusuk/flyer/flyer_b.html');
const r=await p.evaluate(()=>{const sel=['.tab','.badge','.hl','h1','.sub','.stats','.panel','.price','.cta > div:first-child','.url'];
const o=sel.map(s=>{const b=document.querySelector(s).getBoundingClientRect();return [s,Math.round(b.left),Math.round(b.top),Math.round(b.right),Math.round(b.bottom)]});
const out=[];for(let i=0;i<o.length;i++)for(let j=i+1;j<o.length;j++){const a=o[i],c=o[j];const w=Math.min(a[3],c[3])-Math.max(a[1],c[1]),h=Math.min(a[4],c[4])-Math.max(a[2],c[2]);if(w>0&&h>0)out.push(a[0]+' x '+c[0]+' '+w+'x'+h)}
const pn=document.querySelector('.panel');const over=[...pn.querySelectorAll('.pi')].some(e=>e.getBoundingClientRect().bottom>pn.getBoundingClientRect().bottom-10);
return {o,out,over}});console.log(JSON.stringify(r));await b.close()})()
