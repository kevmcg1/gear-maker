/* node test/step-check.js [type ...]: add each gear type alone, export STEP in the page, read it back with OpenCASCADE (occt-import-js),
   report faces and triangle volume vs the page's mesh volume. Needs: npm i occt-import-js in OCCT_DIR (default scratchpad/occt). */
const L=require('./lib');const fs=require('fs'),path=require('path');
const OC=process.env.OCCT_DIR||'C:/Users/kevin/AppData/Local/Temp/claude/s/620495729499/scratchpad/occt';
(async()=>{const occt=await require(OC+'/node_modules/occt-import-js')();const{b,p,errs}=await L.open();
const types=process.argv.slice(2).length?process.argv.slice(2):['spur','internal','hub','sprocket','pulley','helical','bevel','rack','cycloid'];
for(const t of types){
 const r=await p.evaluate(t=>{try{GW.Gears.clear({silent:true});}catch(e){}GW.Gears.list.slice().forEach(g=>GW.Gears.remove(g));const g=GW.Gears.add(t,{},{delay:0});const G=GW.Gears.list[0];const files=GW.Export.files({format:'step',scope:'all',pose:'local',name:'t'});const f=files[0];let vol=0;const pos=GW.Export.bake(G.mesh,new THREE.Matrix4());for(let i=0;i<pos.length;i+=9){const a=[pos[i],pos[i+1],pos[i+2]],b=[pos[i+3],pos[i+4],pos[i+5]],c=[pos[i+6],pos[i+7],pos[i+8]];vol+=(a[0]*(b[1]*c[2]-b[2]*c[1])-a[1]*(b[0]*c[2]-b[2]*c[0])+a[2]*(b[0]*c[1]-b[1]*c[0]))/6}return{n:G.name,len:f.data.length,b64:(()=>{let s='';const d=f.data;for(let i=0;i<d.length;i+=8192)s+=String.fromCharCode.apply(null,d.subarray(i,i+8192));return btoa(s)})(),vol:Math.abs(vol)}},t).catch(e=>({err:String(e)}));
 if(r.err){console.log(t,'ERR',r.err.slice(0,200));continue}
 const buf=Buffer.from(r.b64,'base64');fs.writeFileSync(path.join(L.OUT,'step-'+t+'.step'),buf);
 const res=occt.ReadStepFile(new Uint8Array(buf),null);let faces=0,tris=0,vol=0;(res.meshes||[]).forEach(m=>{faces+=m.brep_faces.length;const P=m.attributes.position.array,I=m.index.array;tris+=I.length/3;for(let i=0;i<I.length;i+=3){const a=I[i]*3,b2=I[i+1]*3,c=I[i+2]*3;vol+=(P[a]*(P[b2+1]*P[c+2]-P[b2+2]*P[c+1])-P[a+1]*(P[b2]*P[c+2]-P[b2+2]*P[c])+P[a+2]*(P[b2]*P[c+1]-P[b2+1]*P[c]))/6}});
 const txt=buf.toString('latin1');const cnt=k=>(txt.match(new RegExp('=\\s*'+k+'\\(','g'))||[]).length;
 console.log(t.padEnd(9),'bytes',String(r.len).padStart(8),'ok',res.success,'meshes',(res.meshes||[]).length,'faces',faces,'| planes',cnt('PLANE'),'cyl',cnt('CYLINDRICAL_SURFACE'),'extr',cnt('SURFACE_OF_LINEAR_EXTRUSION'),'| vol step',Math.abs(vol).toFixed(1),'mesh',r.vol.toFixed(1))}
console.log(errs.filter(e=>!/font|ERR_FAILED/.test(e)).slice(0,4));await b.close()})();
