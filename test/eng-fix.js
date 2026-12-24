const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();
await p.evaluate(()=>GW.Eng.open('strength'));await p.waitForTimeout(600);
console.log(await p.evaluate(()=>document.querySelectorAll('[data-fix]').length+' fix buttons'));
await p.screenshot({path:L.OUT+'/eng-s1.png'});
const before=await p.evaluate(()=>GW.Gears.list.map(g=>[g.name,g.m,g.thick,g.z]));
await p.evaluate(()=>document.querySelector('[data-fix]').click());await p.waitForTimeout(700);
const after=await p.evaluate(()=>({g:GW.Gears.list.map(g=>[g.name,g.m,g.thick,g.z]),txt:document.getElementById('engBody').innerText.slice(0,400).replace(/\n+/g,' | ')}));
console.log(JSON.stringify(before),'->',JSON.stringify(after.g));console.log(after.txt);await p.screenshot({path:L.OUT+'/eng-s2.png'});
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)).slice(0,6));await b.close()})();
