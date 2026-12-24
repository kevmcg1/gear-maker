const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();
await p.evaluate(()=>{GW.Eng.open('strength')});await p.waitForTimeout(800);await p.screenshot({path:L.OUT+'/eng-m1.png'});
await p.evaluate(()=>{GW.Eng.open('print')});await p.waitForTimeout(800);await p.screenshot({path:L.OUT+'/eng-m2.png'});
console.log(await p.evaluate(()=>({sw:document.documentElement.scrollWidth,iw:innerWidth,modalW:document.getElementById('modal').getBoundingClientRect().width})));
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)));await b.close()})();
