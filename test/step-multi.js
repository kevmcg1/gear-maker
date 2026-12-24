/* export a meshed pair as one STEP (scope all) and read it back */
const L=require('./lib');const fs=require('fs'),path=require('path');const OC=process.env.OCCT_DIR||'C:/Users/kevin/AppData/Local/Temp/claude/s/620495729499/scratchpad/occt';
(async()=>{const occt=await require(OC+'/node_modules/occt-import-js')();const{b,p}=await L.open();
const r=await p.evaluate(()=>{const files=GW.Export.files({format:'step',scope:'all',pose:'world',name:'pair'});const d=files[0].data;let s='';for(let i=0;i<d.length;i+=8192)s+=String.fromCharCode.apply(null,d.subarray(i,i+8192));return{n:GW.Gears.list.length,b64:btoa(s)}});
const buf=Buffer.from(r.b64,'base64');fs.writeFileSync(path.join(L.OUT,'step-pair.step'),buf);const res=occt.ReadStepFile(new Uint8Array(buf),null);let f=0;(res.meshes||[]).forEach(m=>f+=m.brep_faces.length);console.log('gears',r.n,'bytes',buf.length,'ok',res.success,'meshes',res.meshes.length,'faces',f);await b.close()})();
