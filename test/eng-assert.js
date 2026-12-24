/* numbers a textbook gives: z20 m2 20deg, no shift, no backlash */
const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();
const r=await p.evaluate(()=>{try{GW.Gears.clear({silent:true})}catch(e){}GW.Gears.list.slice().forEach(g=>GW.Gears.remove(g));const g=GW.Gears.add('spur',{z:20,m:2,pa:20,x:0,backlash:0,thick:10,bore:8},{delay:0});const G=GW.Gears.list[0];const o=GW.Sheet.inspect(G);
 const dxf=GW.Sheet.dxf(G),svg=GW.Sheet.svg(G);const verts=(dxf.match(/\nVERTEX/g)||[]).length;
 return{d:o.d,db:o.db,da:o.da,pb:o.pb,span:o.span,pin:o.pin,sChord:o.sChord,hChord:o.hChord,verts,circles:(dxf.match(/\nCIRCLE/g)||[]).length,svgOk:/^<svg/.test(svg)&&svg.includes('viewBox')}});
console.log(JSON.stringify(r,null,1));
const exp={W3:15.3213,pb:5.9043,db:37.5877};console.log('expected span k=3 W≈',exp.W3,'pb≈',exp.pb,'db≈',exp.db);
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)));await b.close()})();
