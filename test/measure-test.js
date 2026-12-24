/* Measure tool: angle mode with the mouse (desktop) or taps (MOBILE=1). Three gear centers, expected angle from world positions. */
const L=require('./lib');(async()=>{const{b,p,errs}=await L.open();const mob=!!process.env.MOBILE;
await p.evaluate(()=>{const pr=GW.Presets.find(x=>x.id==='train');try{GW.Gears.clear({silent:true})}catch(e){}GW.Gears.list.slice().forEach(g=>GW.Gears.remove(g));pr.build(0,0);GW.Scene.fit(false,GW.Gears.list);GW.Scene.fit(false,GW.Gears.list)});await p.waitForTimeout(2500);
if(mob){await p.evaluate(()=>{document.getElementById('measureBtn')&&document.getElementById('measureBtn').click()})}else await p.keyboard.press('m');
await p.waitForTimeout(600);
console.log('measuring on',await p.evaluate(()=>GW.Measure.on));
await p.evaluate(()=>document.querySelector('#mpMode [data-m="angle"]').click());await p.evaluate(()=>{const P=document.getElementById('mpMin');if(P&&!P.closest('.min'))P.click()});await p.waitForTimeout(500);
const pts=await p.evaluate(()=>{const S=GW.Scene,cam=S.camera,r=S.renderer.domElement.getBoundingClientRect();return GW.Gears.list.map(g=>{g.mesh.updateMatrixWorld(true);const w=new THREE.Vector3().setFromMatrixPosition(g.mesh.matrixWorld);const v=w.clone().project(cam);return{name:g.name,w:w.toArray(),x:r.left+(v.x*.5+.5)*r.width,y:r.top+(-v.y*.5+.5)*r.height}})});
console.log(JSON.stringify(pts.map(q=>[q.name,Math.round(q.x),Math.round(q.y)])));
// order: first gear, middle (corner), last
const A=pts[0],B=pts[1],C=pts[2];
for(const q of [A,B,C]){ if(mob) await p.touchscreen.tap(q.x,q.y); else {await p.mouse.move(q.x,q.y);await p.waitForTimeout(150);await p.mouse.click(q.x,q.y)} await p.waitForTimeout(400)}
const got=await p.evaluate(()=>({items:GW.Measure.items.length,main:GW.Measure.items.length?GW.Measure.measure(GW.Measure.items[0]).main:null,pending:GW.Measure.pending.length,kinds:GW.Measure.items.length?GW.Measure.items[0].p.map(q=>q.kind+':'+q.g.name):null}));
const a=new Array(3).fill(0).map((_,i)=>0);const v=(P,Q)=>[P.w[0]-Q.w[0],P.w[1]-Q.w[1],P.w[2]-Q.w[2]],d=(x,y)=>x[0]*y[0]+x[1]*y[1]+x[2]*y[2],n=x=>Math.hypot(...x);
const u=v(A,B),w=v(C,B);const exp=Math.acos(d(u,w)/n(u)/n(w))*180/Math.PI;
console.log('got',JSON.stringify(got),'expected',exp.toFixed(2)+'°');
await p.screenshot({path:L.OUT+'/measure-'+(mob?'phone':'desk')+'.png'});
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)).slice(0,5));await b.close()})();
