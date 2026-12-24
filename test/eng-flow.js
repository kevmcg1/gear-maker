const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();
const out=async(n)=>console.log(n,JSON.stringify(await p.evaluate(()=>GW.Gears.list.map(g=>g.name+':'+g.type+':'+g.z+(g.parentId?'<-'+g.parentId:'')))));
// train
await p.evaluate(()=>GW.Eng.open('train'));await p.waitForTimeout(500);
await p.evaluate(()=>{document.getElementById('engR').value='7.5';document.getElementById('engFind').click()});await p.waitForTimeout(500);
console.log('train rows',await p.evaluate(()=>document.querySelectorAll('[data-build]').length),await p.evaluate(()=>document.getElementById('engRes').innerText.slice(0,200).replace(/\n+/g,' | ')));
await p.evaluate(()=>document.querySelector('[data-build]').click());await p.waitForTimeout(2500);await out('after train build');
await p.screenshot({path:L.OUT+'/eng-train-built.png'});
// strength on the built train
await p.evaluate(()=>GW.Eng.open('strength'));await p.waitForTimeout(600);console.log('strength cards',await p.evaluate(()=>document.querySelectorAll('#engBody section.anx').length));await p.screenshot({path:L.OUT+'/eng-train-strength.png'});
await p.evaluate(()=>GW.UI.closeModal());await p.waitForTimeout(400);
// planetary
await p.evaluate(()=>{GW.Eng.ui.zs=18;GW.Eng.ui.zp=18;GW.Eng.ui.np=3;GW.Eng.open('planet')});await p.waitForTimeout(500);
await p.evaluate(()=>document.getElementById('engBuildP').click());await p.waitForTimeout(3000);await out('after planetary');
await p.evaluate(()=>GW.Eng.open('strength'));await p.waitForTimeout(600);console.log('planetary strength cards',await p.evaluate(()=>[...document.querySelectorAll('#engBody section.anx h4')].map(h=>h.innerText.replace(/\n+/g,' ')).join(' ; ')));
await p.evaluate(()=>GW.UI.closeModal());await p.waitForTimeout(300);
// housing show
await p.evaluate(()=>GW.Eng.open('housing'));await p.waitForTimeout(500);await p.evaluate(()=>document.getElementById('engHshow').click());await p.waitForTimeout(600);await p.evaluate(()=>GW.UI.closeModal());await p.waitForTimeout(600);
console.log('housing group',await p.evaluate(()=>!!GW.Eng.ui.housing&&GW.Eng.ui.housing.children.length));await p.screenshot({path:L.OUT+'/eng-housing3d.png'});
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)).slice(0,6));await b.close()})();
