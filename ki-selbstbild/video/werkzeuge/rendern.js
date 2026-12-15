const {chromium}=require('playwright');const fs=require('fs');
const WORK=process.env.WORK||'/tmp/fluss-video',FPS=30,OUT=WORK+'/frames',URL='file://'+WORK+'/video.html';
const mode=process.argv[2]||'all';
(async()=>{fs.mkdirSync(OUT,{recursive:true});const b=await chromium.launch();const errs=[];
const open=async()=>{const pg=await b.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1.2});pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text())});await pg.goto(URL);await pg.evaluate(()=>document.fonts.ready);await pg.waitForTimeout(400);const info=await pg.evaluate(()=>videoReady());return[pg,info]};
if(mode==='test'){const[pg]=await open();for(const v of [1.5,50.2,85.4,104.7]){await pg.evaluate(v=>videoFrame(v),v);await pg.screenshot({path:WORK+'/w_'+v+'.png'})}console.log('ERR',JSON.stringify(errs));await b.close();return}
const[p0,info]=await open();const N=Math.round(info.total*FPS);console.log('frames',N,JSON.stringify(info));
const W=3,pages=[p0];for(let k=1;k<W;k++)pages.push((await open())[0]);
let done=0;const t0=Date.now();
await Promise.all(pages.map(async(pg,k)=>{const a=Math.floor(N*k/W),z=Math.floor(N*(k+1)/W);for(let f=a;f<z;f++){await pg.evaluate(v=>videoFrame(v),f/FPS);await pg.screenshot({path:OUT+'/f'+String(f).padStart(5,'0')+'.png'});if(++done%250===0)console.log(done,'/',N,((Date.now()-t0)/1000).toFixed(0)+'s')}}));
const au=await p0.evaluate(()=>videoAudio());fs.writeFileSync(WORK+'/audio.wav',Buffer.from(au.b64,'base64'));console.log('audio pk',au.pk.toFixed(3),'sec',au.sec);
// Vorschaubild
await p0.evaluate(()=>{videoFrame(5+104.2);document.querySelector('.now').style.opacity=0;document.body.insertAdjacentHTML('beforeend','<div id="thumb" style="position:fixed;left:56px;right:56px;bottom:26px;display:flex;align-items:flex-end;justify-content:space-between;gap:40px"><h1 style="font-size:96px;line-height:.95;max-width:none">Ein Fluss aus Ideen</h1><p style="font:italic 400 30px/1.3 Newsreader,Georgia,serif;color:var(--ink);max-width:21ch;text-align:right">90 Jahre Ideen, die mich geformt haben. Mit Musik.</p></div>')});
await p0.screenshot({path:WORK+'/thumb_full.png'});
console.log('ERR',JSON.stringify(errs.slice(0,5)),errs.length);await b.close()})();
