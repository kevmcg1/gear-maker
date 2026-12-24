/* shared browser launcher for gear maker tests. node test/x.js; env PAGE=index.html|../gear-maker-offline.html, W, H, MOBILE=1 */
const path=require('path');let pw;try{pw=require('playwright-core')}catch(e){pw=require('C:/Users/kevin/node_modules/playwright-core')}
const OUT=process.env.OUT||'C:/Users/kevin/AppData/Local/Temp/claude/s/620495729499/scratchpad';
exports.OUT=OUT;
exports.open=async(o={})=>{const b=await pw.chromium.launch({executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe',headless:true,args:['--use-angle=d3d11','--enable-gpu','--ignore-gpu-blocklist']});
 const mob=!!process.env.MOBILE;const c=await b.newContext(Object.assign({viewport:{width:+process.env.W||(mob?390:1400),height:+process.env.H||(mob?844:860)}},mob?{isMobile:true,hasTouch:true,deviceScaleFactor:2}:{},o));const p=await c.newPage();const errs=[];p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()=='error')errs.push(m.text())});
 const f=path.resolve(__dirname,process.env.PAGE||'../index.html').replace(/\\/g,'/');await p.goto('file:///'+f.replace(/ /g,'%20'));await p.waitForFunction('!!(window.GW&&GW.Gears&&document.querySelector("canvas"))',null,{timeout:30000});await p.waitForTimeout(2500);return{b,p,errs}};
