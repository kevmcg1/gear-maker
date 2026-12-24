const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();
await p.evaluate(()=>{GW.Gears.list[0].m=0.3;GW.UI.mark({list:1,fb:1,props:1,sync:1})});
await p.evaluate(()=>GW.Eng.open('print'));await p.waitForTimeout(700);
const t=()=>p.evaluate(()=>document.getElementById('engBody').innerText.replace(/\n+/g,' | ').slice(0,900));
console.log(await t());
await p.evaluate(()=>document.querySelector('[data-pfix]').click());await p.waitForTimeout(700);
console.log('---',await p.evaluate(()=>JSON.stringify(GW.Gears.list.map(g=>[g.name,g.m,g.thick,g.z]))));console.log(await t());await b.close()})();
