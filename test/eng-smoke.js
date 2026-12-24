const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();
await p.evaluate(()=>document.getElementById('engBtn').click());await p.waitForTimeout(700);
const tabs=['strength','train','planet','motion','housing','print','sheet'];
for(const t of tabs){await p.evaluate(t=>{GW.Eng.ui.tab=t;GW.Eng.open(t)},t);await p.waitForTimeout(500);const r=await p.evaluate(()=>({h:document.getElementById('engBody').innerText.slice(0,260).replace(/\n+/g,' | ')}));console.log(t,'->',r.h);await p.screenshot({path:L.OUT+'/eng-'+t+'.png'})}
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)).slice(0,6));await b.close()})();
