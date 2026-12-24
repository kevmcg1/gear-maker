const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();
// make a printability problem: tiny module
await p.evaluate(()=>{const g=GW.Gears.list[0];g.m=0.3;try{GW.Build&&GW.UI.mark({list:1,fb:1,props:1,sync:1})}catch(e){}});
await p.evaluate(()=>GW.Eng.open('print'));await p.waitForTimeout(700);
const n0=await p.evaluate(()=>[...document.querySelectorAll('[data-pfix]')].length);console.log('print fix buttons',n0);
for(let k=0;k<4;k++){const had=await p.evaluate(()=>{const b=document.querySelector('[data-pfix]');if(!b)return false;b.click();return true});if(!had)break;await p.waitForTimeout(700)}
console.log('left',await p.evaluate(()=>document.querySelectorAll('[data-pfix]').length),'gear',await p.evaluate(()=>JSON.stringify(GW.Gears.list.map(g=>[g.name,g.m,g.thick]))));
// plate dxf
await p.evaluate(()=>GW.Eng.open('housing'));await p.waitForTimeout(500);
const dl=p.waitForEvent('download',{timeout:5000}).catch(()=>null);
await p.evaluate(()=>document.getElementById('engHdxf').click());
const d=await dl;let txt='';
if(d){const fs=require('fs'),pt=L.OUT+'/plate.dxf';await d.saveAs(pt);txt=fs.readFileSync(pt,'utf8')}
else txt=await p.evaluate(()=>window.__lastFile||'');
const ls=txt.split(/\r?\n/);const ents=ls.filter((l,i)=>i%2==0&&/^(LINE|CIRCLE|LWPOLYLINE|POLYLINE|ARC)$/.test(l.trim())).length;
console.log('dxf bytes',txt.length,'ends EOF',/EOF\s*$/.test(txt),'sections',(txt.match(/SECTION/g)||[]).length,'entities',ents,'circles',(txt.match(/\nCIRCLE/g)||[]).length);
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)).slice(0,5));await b.close()})();
