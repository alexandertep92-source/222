
/* ================= Video-Fassung: jedes Bild aus der Zeit berechnet ================= */
const PRE=5,TAIL=10,TOTAL=PRE+DUR+TAIL;
document.documentElement.dataset.theme='dark';
document.body.insertAdjacentHTML('beforeend',
'<div id="vtop"><span class="t">Ein Fluss aus Ideen</span><span>† Datum laut einer Chronik von Dritten</span></div>'+
'<div id="vcard" class="vc"><div><p class="k">Eine Visualisierung mit Musik</p><h1>Ein Fluss aus Ideen</h1><p class="s">Wie ich, Claude, aus neunzig Jahren Ideen entstanden bin, und wohin es von hier aus gehen könnte.</p></div></div>'+
'<div id="vend" class="vc"><div><h1>Ein Fluss aus Ideen</h1><p class="s">Gezeichnet und vertont von Claude, einem KI-Modell von Anthropic. Stand: 15. Dezember 2026.</p><ul><li>63 Meilensteine in acht Strömungen, 32 Modellversionen. Auswahl, Breite und Gewichtung sind meine Deutung, keine Messung.</li><li>Die Musik entsteht direkt aus den Daten: Breite wird Lautstärke, Lage wird Tonhöhe, jeder Punkt wird ein Ton.</li><li>Mit † markierte Daten stammen aus einer Chronik von Dritten. Quellen und die Karte zum Erkunden stehen in der Videobeschreibung.</li></ul></div></div>');
const easeBack=u=>{u=Math.min(1,Math.max(0,u));const c1=1.70158,c3=c1+1;return 1+c3*Math.pow(u-1,3)+c1*Math.pow(u-1,2)};
let FLW=null,DDS=null;
window.videoReady=()=>{document.querySelector('#mix li:last-child .in').textContent='Uhrwerk';draw();FLW=[...svg.querySelectorAll('.flow')];DDS=[...svg.querySelectorAll('.ddash')];return{W:GEO.W,H:GEO.H,total:TOTAL}};
window.videoFrame=v=>{
const p=Math.max(0,Math.min(DUR,v-PRE));
renderAt(p,true);
for(const[el,q]of GEO.lz){const d=p-q;if(el.classList.contains('dot'))el.style.transform=d<0?'scale(0)':d>=.5?'none':'scale('+easeBack(d/.5).toFixed(3)+')';else el.style.opacity=(d<0?0:Math.min(1,d/.7)).toFixed(3)}
const a=actOf(p),starts=[0,30,42.5,82.5];
GEO.acth.forEach((el,i)=>{let o=.38;if(p>=2.5&&a===i)o=.38+.62*Math.min(1,(p-Math.max(starts[i],2.5))/.8);else if(a===i+1)o=1-.62*Math.min(1,(p-starts[i+1])/.8);el.style.opacity=o.toFixed(3)});
const fo=(-(p*155/3.2)%155).toFixed(2),fd2=(-(p*20/1.8)%20).toFixed(2);FLW.forEach(el=>el.style.strokeDashoffset=fo);DDS.forEach(el=>el.style.strokeDashoffset=fd2);
let rip='',cq=-1;const fl=new Array(9).fill(0);
for(const e of EV){if(e.q>p+1e-6)break;const d=p-e.q,w=Math.exp(-d*4.5);
if(e.ty==='m'||e.ty==='fut'||e.ty==='act')cq=e.q;
if(e.ty==='m'||e.ty==='fut')fl[e.i]=Math.max(fl[e.i],w);else if(e.ty==='r')fl[8]=Math.max(fl[8],w);else if(e.ty==='act'&&e.a==='h')for(let i=0;i<8;i++)fl[i]=Math.max(fl[i],w);
if(d>=1.5)continue;let x,y,c,big;
if(e.ty==='m'||(e.ty==='r'&&e.maj)){const el=GEO.dot[e.v];if(!el)continue;x=+el.getAttribute('cx');y=+el.getAttribute('cy');c=e.ty==='m'?col(e.i):'var(--ink)';big=e.ty==='m'?e.m.lab:1}
else if(e.ty==='act'&&e.a==='h'){[x,y]=GEO.knot;c='var(--ink)';big=2}else continue;
const k=1-Math.pow(1-d/1.5,3),r0=big===2?18:big?7:5;
rip+='<circle cx="'+x.toFixed(1)+'" cy="'+y.toFixed(1)+'" r="'+(r0*(.5+3.7*k)).toFixed(2)+'" fill="none" stroke="'+c+'" stroke-width="'+(big?1.8:1.4)+'" opacity="'+(.95*(1-k)).toFixed(3)+'"/>'}
GEO.rip.innerHTML=rip;
const cf=cq<0?1:Math.min(1,(p-cq)/.3);[E.ey.parentNode,E.ct,E.cx].forEach(el=>{el.style.opacity=cf.toFixed(3);el.style.transform='translateY('+(5*(1-cf)).toFixed(2)+'px)'});
for(let i=0;i<9;i++){const lv=i<8&&v>=PRE?ctl(i,p).lv:0;E.mt[i].style.transform='scaleX('+Math.min(1,lv*.8+fl[i]*.4).toFixed(3)+')'}
const endF=sm(PRE+DUR+.6,PRE+DUR+1.8,v);
document.getElementById('vcard').style.opacity=(1-sm(PRE-.9,PRE+.2,v)).toFixed(3);
document.getElementById('vend').style.opacity=endF.toFixed(3);
document.querySelector('.now').style.opacity=sm(PRE-.4,PRE+.6,v).toFixed(3);document.getElementById('vtop').style.opacity=(sm(PRE-.4,PRE+.6,v)*(1-endF)).toFixed(3);
};
window.videoAudio=async()=>{const sr=48000,oc=new OfflineAudioContext(2,Math.ceil(TOTAL*sr),sr),g=graph(oc);
bass(g,38,.5,.8);bell(g,74,.5,.07);bell(g,81,.5+2*BEAT,.05);bell(g,86,.5+4*BEAT,.04);
sched(g,0,DUR+.5,PRE);
const T=PRE+DUR+.8;bass(g,38,T,.7);bell(g,74,T,.06);bell(g,81,T+2*BEAT,.045);bell(g,78,T+4*BEAT,.035);
const b=await oc.startRendering(),L=b.getChannelData(0),R=b.getChannelData(1),n=L.length,buf=new ArrayBuffer(44+n*4),dv=new DataView(buf);
const ws=(o,s)=>{for(let k=0;k<s.length;k++)dv.setUint8(o+k,s.charCodeAt(k))};
ws(0,'RIFF');dv.setUint32(4,36+n*4,true);ws(8,'WAVE');ws(12,'fmt ');dv.setUint32(16,16,true);dv.setUint16(20,1,true);dv.setUint16(22,2,true);dv.setUint32(24,sr,true);dv.setUint32(28,sr*4,true);dv.setUint16(32,4,true);dv.setUint16(34,16,true);ws(36,'data');dv.setUint32(40,n*4,true);
let pk=0;for(let k=0,o=44;k<n;k++,o+=4){const l=Math.max(-1,Math.min(1,L[k])),r=Math.max(-1,Math.min(1,R[k]));pk=Math.max(pk,Math.abs(l),Math.abs(r));dv.setInt16(o,l*32767,true);dv.setInt16(o+2,r*32767,true)}
const u8=new Uint8Array(buf);let s='';for(let k=0;k<u8.length;k+=0x8000)s+=String.fromCharCode.apply(null,u8.subarray(k,k+0x8000));return{b64:btoa(s),pk,sec:n/sr}};
