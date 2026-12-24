"use strict";
/* Gear Maker — the Engineer window: strength and life (with Fix this), gear train and planetary solver, motion readout,
   housing and bearings, 3D print check, tooth profile files and an inspection sheet.
   Nothing here changes a gear until a button says so. */
(function(){
const U = GW.U, Un = GW.Units, E = GW.Eng, UI = GW.UI, T = THREE;
const G = () => GW.Gears, esc = U.esc, $ = id => document.getElementById(id);
const IN = 25.4, LBFIN = 112.9848;                     // N·mm per lbf·in
const S = E.ui = {
  tab: 'strength', torque: 10 * LBFIN, ko: 'light', hours: 1000, sf: 1.5, mats: {}, proc: 'fdm', bed: [220, 220, 250],
  plate: 6, margin: 8, sheetGear: null, target: 7.5, stages: 2, tlo: 12, thi: 60, zs: 18, zp: 18, np: 3, timer: 0, housing: null, showHousing: false
};
/* inches first, millimeters in parentheses */
const L = mm => Un.pair(mm);
const stress = mpa => Un.inch ? (mpa * 145.038).toFixed(0) + ' psi (' + mpa.toFixed(0) + ' MPa)' : mpa.toFixed(0) + ' MPa (' + (mpa * 145.038).toFixed(0) + ' psi)';
const force = n => Un.inch ? (n / 4.44822).toFixed(1) + ' lbf (' + n.toFixed(0) + ' N)' : n.toFixed(0) + ' N (' + (n / 4.44822).toFixed(1) + ' lbf)';
const torq = nmm => Un.inch ? (nmm / LBFIN).toFixed(1) + ' lbf·in (' + (nmm / 1000).toFixed(2) + ' N·m)' : (nmm / 1000).toFixed(2) + ' N·m (' + (nmm / LBFIN).toFixed(1) + ' lbf·in)';
const speed = ms => Un.inch ? (ms * 196.85).toFixed(0) + ' ft/min (' + ms.toFixed(2) + ' m/s)' : ms.toFixed(2) + ' m/s (' + (ms * 196.85).toFixed(0) + ' ft/min)';
const hrs = h => !isFinite(h) || h > 1e6 ? 'over 1,000,000 h' : h >= 100 ? Math.round(h).toLocaleString() + ' h' : h >= 1 ? h.toFixed(1) + ' h' : (h * 60).toFixed(1) + ' min';
const ico = {
  check: '<svg class="fa" viewBox="0 0 24 24" width="14" height="14"><path d="M5 12l5 5 9-10"/></svg>',
  warn: '<svg class="fa" viewBox="0 0 24 24" width="14" height="14"><path d="M12 3l10 18H2zM12 10v5M12 18v.5"/></svg>',
  x: '<svg viewBox="0 0 24 24" width="16" height="16"><path d="M6 6l12 12M18 6L6 18"/></svg>'
};
const TOOTHED = new Set(['spur', 'helical', 'herring', 'internal']);

/* ---------------------------------------------------------------------------------------------- loads through the gear tree */
function refresh(){ try{ GW.Layout.update(0); }catch(e){} }
function shaftTorque(g, memo){
  memo = memo || new Map();
  if(memo.has(g.id)) return memo.get(g.id);
  let t;
  const P = g.parentId ? G().get(g.parentId) : null;
  if(!P) t = S.torque;
  else if(g.linkKind === 'same shaft') t = shaftTorque(P, memo);
  else t = shaftTorque(P, memo) * (E.pitchOf(g) / E.pitchOf(P)) * 0.98;
  memo.set(g.id, t); return t;
}
E.pitchOf = g => { const r = GW.Calc.pitchR(g); return isFinite(r) ? r : 1e6; };
const rpmOf = g => Math.abs((g.rt && g.rt.omega) || 0) * 30 / Math.PI;
function spec(g){
  const hasMeshParent = g.parentId && g.linkKind !== 'same shaft';
  const hasMeshChild = G().list.some(c => c.parentId === g.id && c.linkKind !== 'same shaft');
  return { z: g.z, m: g.m, pa: g.pa, beta: GW.Calc.helixOf(g) || 0, face: g.thick, x: g.x || 0, ring: g.type === 'internal', rpm: rpmOf(g), mat: S.mats[g.id] || E.defaultMat(g), idler: !!(hasMeshParent && hasMeshChild) };
}
function pairs(){
  refresh();
  const memo = new Map(), out = [];
  G().list.forEach(c => {
    if(!c.parentId || c.linkKind === 'same shaft') return;
    const P = G().get(c.parentId);
    if(!P) return;
    const item = { P, C: c, ok: TOOTHED.has(P.type) && TOOTHED.has(c.type) };
    if(item.ok){ item.Ft = shaftTorque(P, memo) / E.pitchOf(P); }
    out.push(item);
  });
  return out;
}
function solvePair(it, ch){
  ch = ch || {};
  const A = Object.assign(spec(it.P), ch.m ? { m: ch.m } : {}, ch.face ? { face: ch.face } : {});
  const B = Object.assign(spec(it.C), ch.m ? { m: ch.m } : {}, ch.face ? { face: ch.face } : {});
  if(ch.mat){ const weak = it.weak; if(weak === 'A') A.mat = ch.mat; else B.mat = ch.mat; }
  // module change keeps the pitch radius ratio but the tooth load drops because the pitch diameter grows
  const k = ch.m ? ch.m / it.P.m : 1;
  const r = E.pair(it.Ft / k, A, B, { ko: E.KO[S.ko], hours: S.hours, sf: S.sf });
  return r;
}

/* ---------------------------------------------------------------------------------------------- strength tab */
function matSelect(g){
  const cur = S.mats[g.id] || E.defaultMat(g);
  return `<select class="eng-mat" data-g="${g.id}" aria-label="Material of ${esc(g.name)}">${Object.keys(E.MAT).map(k => `<option value="${k}"${k === cur ? ' selected' : ''}>${esc(E.MAT[k].name)}</option>`).join('')}</select>`;
}
function strengthHTML(){
  const ps = pairs();
  if(!ps.length) return '<p class="eng-note">Mesh two gears first. The check needs a pair that turns together.</p>';
  let html = `<div class="eng-row">
    <label>Torque into the driver <input id="engT" type="number" min="0" step="any" value="${Un.inch ? (S.torque / LBFIN).toFixed(2) : (S.torque / 1000).toFixed(3)}"> <span>${Un.inch ? 'lbf·in' : 'N·m'}</span></label>
    <label>Use <select id="engKo"><option value="smooth">Smooth, no shocks</option><option value="light">Light shocks</option><option value="medium">Medium shocks</option><option value="heavy">Heavy shocks</option></select></label>
    <label>Life wanted <input id="engH" type="number" min="1" step="any" value="${S.hours}"> <span>hours</span></label>
    <label>Safety factor <input id="engSF" type="number" min="1" step="0.05" value="${S.sf}"></label></div>
    <p class="eng-note">Torque at the first gear. It is carried through the train, with 2% lost at every mesh. Speeds come from the spin speed set on the driver.</p>`;
  ps.forEach(it => {
    if(!it.ok){ html += `<section class="anx"><h4>${esc(it.P.name)} with ${esc(it.C.name)}</h4><p class="why">The strength check covers spur, helical, herringbone and ring (internal) pairs. Bevel, worm, rack and the special shapes are not checked.</p></section>`; return; }
    const r = solvePair(it);
    const weakA = r.a.sf <= r.b.sf; it.weak = weakA ? 'A' : 'B';
    const ok = r.a.ok && r.b.ok;
    const row = (g, x) => `<tr><td>${esc(g.name)}<small>${g.z} teeth, ${matSelect(g)}</small></td>
      <td>${stress(x.sigmaF)}<small>allowed ${stress(x.allowF)}</small></td><td class="${x.sfF >= S.sf ? 'okc' : 'badc'}">${x.sfF.toFixed(2)}</td>
      <td>${stress(x.sigmaH)}<small>allowed ${stress(x.allowH)}</small></td><td class="${x.sfH >= x.needH ? 'okc' : 'badc'}">${x.sfH.toFixed(2)}</td>
      <td>${hrs(x.hours)}</td></tr>`;
    html += `<section class="anx ${ok ? '' : 'bad'}"><h4>${esc(it.P.name)} with ${esc(it.C.name)} <small>${ok ? ico.check + ' strong enough' : ico.warn + ' too weak'}</small></h4>
      <p class="why">Tooth push ${force(it.Ft)}, pitch line speed ${speed(r.V)}, tooth width ${L(r.face)}.</p>
      <div class="eng-scroll"><table class="eng-tbl"><thead><tr><th>Gear</th><th>Bending stress</th><th>Safety</th><th>Contact stress</th><th>Safety</th><th>Life</th></tr></thead><tbody>${row(it.P, r.a)}${row(it.C, r.b)}</tbody></table></div>`;
    if(!ok){
      const fx = E.fixes(ch => { const q = solvePair(it, ch); return { ok: q.a.ok && q.b.ok, m: it.P.m, face: r.face, matWeak: spec(weakA ? it.P : it.C).mat }; });
      it.fixes = fx;
      html += fx.length ? fx.map((f, i) => `<div class="need warn"><div class="tx">${f.text}: ${f.kind === 'face' ? 'make the face ' + L(f.face) + ' wide' : f.kind === 'm' ? 'module ' + f.m + ' with a face ' + L(f.face) + ' wide (centers move apart)' : esc((weakA ? it.P : it.C).name) + ' in ' + esc(E.MAT[f.mat].name)}.</div><div class="nbtns"><button class="mini go" data-fix="${it.C.id}:${i}">Fix this</button></div></div>`).join('')
        : '<p class="why">No simple fix reaches the safety factor. Lower the torque, add a second stage, or pick a hardened steel and a bigger module.</p>';
    }
    html += '</section>';
  });
  return html + '<p class="eng-note">Lewis bending and Hertz contact with a straight S-N line. This is design guidance: the allowed stresses are conservative round numbers. Test a part before you rely on it.</p>';
}
function applyFix(cid, idx){
  const it = pairs().find(p => p.C.id == cid); if(!it || !it.ok) return;
  const r = solvePair(it); it.weak = r.a.sf <= r.b.sf ? 'A' : 'B';
  const fx = E.fixes(ch => { const q = solvePair(it, ch); return { ok: q.a.ok && q.b.ok, m: it.P.m, face: r.face, matWeak: spec(it.weak === 'A' ? it.P : it.C).mat }; });
  const f = fx[idx]; if(!f) return;
  if(f.kind === 'mat'){ S.mats[(it.weak === 'A' ? it.P : it.C).id] = f.mat; }
  else if(f.kind === 'face'){ G().set(it.P, 'thick', +f.face.toFixed(2)); G().set(it.C, 'thick', +f.face.toFixed(2)); }
  else if(f.kind === 'm'){ [it.P, it.C].forEach(g => G().set(g, 'm', f.m)); [it.P, it.C].forEach(g => G().set(g, 'thick', +f.face.toFixed(2))); }
  refresh(); UI.mark({ list: 1, fb: 1, props: 1, sync: 1 }); UI.toast('Done. ' + f.text + '.');
}

/* ---------------------------------------------------------------------------------------------- train tab */
function trainHTML(){
  refresh();
  const list = G().list;
  let html = '';
  if(list.length){
    html += `<h4>Your gears</h4><div class="eng-scroll"><table class="eng-tbl"><thead><tr><th>Gear</th><th>Teeth</th><th>Speed</th><th>Turns</th><th>Torque</th></tr></thead><tbody>` + list.map(g => {
      const w = (g.rt && g.rt.omega) || 0, memo = S._memo || (S._memo = new Map());
      return `<tr><td>${esc(g.name)}</td><td>${g.type === 'rack' ? g.z + ' (rack)' : g.z}</td><td>${rpmOf(g).toFixed(1)} rpm</td><td>${w < -1e-6 ? 'one way' : w > 1e-6 ? 'other way' : '-'}</td><td>${torq(shaftTorque(g, new Map()))}</td></tr>`;
    }).join('') + '</tbody></table></div>';
    const root = list.find(g => !g.parentId);
    const leaves = list.filter(g => !list.some(c => c.parentId === g.id));
    if(root && leaves.length) html += '<p class="eng-note">' + leaves.map(l => l === root ? '' : `${esc(root.name)} to ${esc(l.name)}: ${(rpmOf(root) / Math.max(rpmOf(l), 1e-9)).toFixed(3)} : 1`).filter(Boolean).join('. ') + '.</p>';
  }
  html += `<h4>Find tooth counts for a ratio</h4><div class="eng-row">
    <label>Ratio wanted <input id="engR" type="number" step="any" min="1" value="${S.target}"> <span>: 1</span></label>
    <label>Most stages <select id="engSt">${[1, 2, 3].map(n => `<option${n === S.stages ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Teeth from <input id="engLo" type="number" min="6" max="60" value="${S.tlo}"> to <input id="engHi" type="number" min="12" max="200" value="${S.thi}"></label>
    <button class="pill" id="engFind">Find</button></div><div id="engRes"></div>`;
  return html;
}
function findTrain(){
  S.target = +$('engR').value || 1; S.stages = +$('engSt').value; S.tlo = +$('engLo').value || 12; S.thi = +$('engHi').value || 60;
  const res = E.searchTrain(S.target, { lo: S.tlo, hi: S.thi, stages: S.stages, tol: 0.004 });
  $('engRes').innerHTML = res.length ? '<div class="eng-scroll"><table class="eng-tbl"><thead><tr><th>Stages (pinion : gear)</th><th>Ratio</th><th>Off by</th><th></th></tr></thead><tbody>' + res.map((r, i) => `<tr><td>${r.stages.map(s => s.a + ' : ' + s.b).join('  then  ')}</td><td>${r.ratio.toFixed(4)} : 1</td><td>${(r.err * 100).toFixed(2)}%</td><td><button class="mini go" data-build="${i}">Build it</button></td></tr>`).join('') + '</tbody></table></div>' : '<p class="eng-note">Nothing close enough. Allow more stages or a wider tooth range.</p>';
  S._res = res;
  document.querySelectorAll('[data-build]').forEach(b => b.onclick = () => buildTrain(S._res[+b.dataset.build]));
}
function buildTrain(r){
  const mk = {
    name: 'Reduction ' + r.ratio.toFixed(2) + ':1',
    build(x, y){
      const made = [];
      let prev = null;
      r.stages.forEach((st, i) => {
        const a = G().add('spur', i === 0 ? { name: 'Input', z: st.a, px: x, py: y, bore: 6, thick: 10 } : { name: 'Pinion ' + (i + 1), z: st.a, bore: 8, thick: 10 });
        if(i === 0) made.push(a); else { GW.meshAuto(a, prev, 'same shaft'); made.push(a); }
        const b = G().add('spur', { name: i === r.stages.length - 1 ? 'Output' : 'Gear ' + (i + 1), z: st.b, bore: 8, thick: 8 });
        GW.meshAuto(b, a); G().set(b, 'meshAngle', 0); made.push(b); prev = b;
      });
      return made;
    }
  };
  UI.loadSample(mk, false); UI.closeModal();
}

/* ---------------------------------------------------------------------------------------------- planetary tab */
function planetHTML(){
  const zr = S.zs + 2 * S.zp, p = E.planetary(S.zs, S.zp, zr, S.np), counts = E.planetCounts(S.zs, zr);
  const row = (ok, t) => `<li class="${ok ? 'okc' : 'badc'}">${ok ? ico.check : ico.warn} ${t}</li>`;
  return `<div class="eng-row"><label>Sun teeth <input id="engZs" type="number" min="8" max="120" value="${S.zs}"></label>
    <label>Planet teeth <input id="engZp" type="number" min="8" max="120" value="${S.zp}"></label>
    <label>Planets <input id="engNp" type="number" min="2" max="8" value="${S.np}"></label>
    <span class="eng-fact">Ring teeth: <b>${zr}</b> (sun + 2 × planet)</span></div>
    <ul class="eng-list">${row(p.assembly, p.assembly ? `${S.np} planets space evenly: (${S.zs} + ${zr}) ÷ ${S.np} is a whole number.` : `${S.np} planets will not fit evenly. These counts do: ${counts.length ? counts.join(', ') : 'none'}.`)}
      ${row(p.neighbor, p.neighbor ? 'The planets clear each other.' : 'The planets touch each other. Use fewer planets or smaller planets.')}
      ${row(p.hunting, p.hunting ? 'Ring and planet teeth share no factor, so every tooth meets every tooth and wear evens out.' : 'Ring and planet teeth share a factor: the same teeth meet every turn. Not a failure, but wear is uneven.')}</ul>
    <div class="eng-scroll"><table class="eng-tbl"><thead><tr><th>Which part is held</th><th>Ratio</th><th>Output turns</th></tr></thead><tbody>${p.ratios.map(r => `<tr><td>${r.name}</td><td>${r.ratio.toFixed(3)} : 1</td><td>${r.dir}</td></tr>`).join('')}</tbody></table></div>
    <p class="eng-note">A planet spins ${p.planetSpeed.toFixed(2)} turns on its own axis for each sun turn when the carrier is held.</p>
    <button class="pill" id="engBuildP"${p.assembly && p.neighbor ? '' : ' disabled'}>Build this set (ring held)</button>`;
}
function buildPlanetary(){
  const zs = S.zs, zp = S.zp, zr = zs + 2 * zp, n = S.np;
  UI.loadSample({
    name: 'Planetary ' + zs + '/' + zp + '/' + zr,
    build(x, y){
      const sun = G().add('spur', { name: 'Sun', z: zs, px: x, py: y, bore: 8, thick: 10, finish: 'brass' });
      const ps = [];
      for(let i = 0; i < n; i++){ const p = G().add('spur', { name: 'Planet ' + (i + 1), z: zp, bore: 5, thick: 10, finish: 'steel' }); GW.meshAuto(p, sun); G().set(p, 'meshAngle', i * 360 / n); ps.push(p); }
      const ring = G().add('internal', { name: 'Ring', z: zr, thick: 10, rimW: 8, finish: 'aluminum' });
      GW.meshAuto(ring, ps[0]); G().set(ring, 'meshAngle', 0);
      return [sun, ...ps, ring];
    }
  }, false);
  UI.closeModal();
}

/* ---------------------------------------------------------------------------------------------- motion tab */
function motionHTML(){
  return `<div class="eng-row"><button class="pill" id="engPlay">${G().spin ? 'Stop' : 'Run'}</button><button class="pill" id="engRev">Reverse the driver</button>
    <span class="eng-fact">Live numbers, ${G().spin ? 'running' : 'stopped'}</span></div><div class="eng-scroll"><table class="eng-tbl" id="engLive"></table></div>
    <p class="eng-note">Mesh rate is how many teeth meet each second. It sets the whine pitch and tells you how fast a printed tooth is loaded.</p>`;
}
function motionFill(){
  const t = $('engLive'); if(!t) return;
  refresh();
  t.innerHTML = '<thead><tr><th>Gear</th><th>Speed</th><th>Angle</th><th>Pitch line speed</th><th>Mesh rate</th><th>Power</th></tr></thead><tbody>' + G().list.map(g => {
    const rpm = rpmOf(g), r = E.pitchOf(g), v = r > 1e5 ? Math.abs(g.rt.omega) / 1000 : rpm * Math.PI / 30 * r / 1000;
    const hz = g.parentId && g.linkKind !== 'same shaft' ? rpm * g.z / 60 : 0;
    const w = shaftTorque(g, new Map()) / 1000 * rpm * Math.PI / 30;
    const ang = ((((g.rt && g.rt.q) || 0) * 180 / Math.PI) % 360 + 360) % 360;
    return `<tr><td>${esc(g.name)}</td><td>${rpm.toFixed(1)} rpm</td><td>${ang.toFixed(0)}°</td><td>${speed(v)}</td><td>${hz ? hz.toFixed(0) + ' per second' : '-'}</td><td>${w < 1000 ? w.toFixed(1) + ' W' : (w / 1000).toFixed(2) + ' kW'} (${(w / 745.7).toFixed(3)} hp)</td></tr>`;
  }).join('') + '</tbody>';
}

/* ---------------------------------------------------------------------------------------------- housing and bearings */
function shafts(){
  refresh();
  const groups = [];
  G().list.forEach(g => {
    g.mesh.updateMatrixWorld(true);
    const p = new T.Vector3().setFromMatrixPosition(g.mesh.matrixWorld);
    const q = new T.Quaternion().setFromRotationMatrix(g.mesh.matrixWorld);
    const ax = new T.Vector3(0, 0, 1).applyQuaternion(q);
    const bb = new T.Box3().setFromObject(g.mesh);
    const reach = GW.Calc.outerReach(g);
    let s = groups.find(s => Math.hypot(s.x - p.x, s.y - p.y) < 0.05);
    if(!s){ s = { x: p.x, y: p.y, gears: [], bore: 0, reach: 0, z0: Infinity, z1: -Infinity, tilted: false }; groups.push(s); }
    s.gears.push(g); s.bore = Math.max(s.bore, g.bore || 0); s.reach = Math.max(s.reach, isFinite(reach) ? reach : 20);
    s.z0 = Math.min(s.z0, bb.min.z); s.z1 = Math.max(s.z1, bb.max.z);
    if(Math.abs(ax.z) < 0.999) s.tilted = true;
  });
  return groups;
}
function housingPlan(){
  const sh = shafts(); if(!sh.length) return null;
  const tilted = sh.some(s => s.tilted);
  const m = S.margin, minx = Math.min(...sh.map(s => s.x - s.reach)) - m, maxx = Math.max(...sh.map(s => s.x + s.reach)) + m;
  const miny = Math.min(...sh.map(s => s.y - s.reach)) - m, maxy = Math.max(...sh.map(s => s.y + s.reach)) + m;
  const z0 = Math.min(...sh.map(s => s.z0)), z1 = Math.max(...sh.map(s => s.z1));
  const rows = sh.map(s => {
    const shaft = s.bore > 0 ? s.bore : 6, b = E.bearingFor(shaft);
    return { s, shaft, bearing: b, names: s.gears.map(g => g.name).join(', ') };
  });
  const gap = 1.5, span = (z1 - z0) + 2 * gap;
  const hole = Math.max(3.4, Math.min(m * 0.5, 5));
  const standoffs = [[minx + m / 2, miny + m / 2], [maxx - m / 2, miny + m / 2], [maxx - m / 2, maxy - m / 2], [minx + m / 2, maxy - m / 2]];
  return { sh, rows, minx, maxx, miny, maxy, z0, z1, span, gap, hole, standoffs, tilted, w: maxx - minx, h: maxy - miny, t: S.plate };
}
function housingHTML(){
  const p = housingPlan();
  if(!p) return '<p class="eng-note">Add some gears first.</p>';
  let html = `<div class="eng-row"><label>Plate thickness <input id="engPl" type="number" min="1" step="any" value="${(Un.d(S.plate)).toFixed(3)}"> <span>${Un.unit()}</span></label>
    <label>Edge margin <input id="engMg" type="number" min="2" step="any" value="${Un.d(S.margin).toFixed(3)}"> <span>${Un.unit()}</span></label></div>`;
  if(p.tilted) html += '<p class="eng-note badc">Some shafts are not parallel to Z. The plates below only suit parallel shafts along Z; the crossing ones need their own bracket.</p>';
  html += `<p class="why">Two plates ${L(p.w)} by ${L(p.h)}, ${L(p.t)} thick, held ${L(p.span)} apart by four standoffs (hole ${L(p.hole)}).</p>
    <div class="eng-scroll"><table class="eng-tbl"><thead><tr><th>Shaft at</th><th>Carries</th><th>Shaft size</th><th>Bearing</th><th>Seat in plate</th></tr></thead><tbody>${p.rows.map(r => `<tr><td>${Un.fmtD(r.s.x)}, ${Un.fmtD(r.s.y)} ${Un.unit()}</td><td>${esc(r.names)}</td><td>${L(r.shaft)}</td>
      <td>${r.bearing ? `${r.bearing.name} (${L(r.bearing.id)} × ${L(r.bearing.od)} × ${L(r.bearing.w)})${r.bearing.exact ? '' : '<small>shaft needs a step to ' + L(r.bearing.id) + '</small>'}` : 'bigger than the table: use a flanged bearing'}</td>
      <td>${r.bearing ? L(r.bearing.od + 0.05) + ' bore, ' + L(r.bearing.w * 0.9) + ' deep' : '-'}</td></tr>`).join('')}</tbody></table></div>
    <div class="eng-row"><button class="pill" id="engHdxf">Download plate DXF</button><button class="pill" id="engHshow">${S.showHousing ? 'Hide' : 'Show'} the housing in 3D</button></div>
    <p class="eng-note">Seats are the bearing outside diameter plus ${L(0.05)} for a light press fit. Cut two plates: both are the same.</p>`;
  return html;
}
function plateDXF(p){
  const L2 = [], add = (...a) => a.forEach(v => L2.push(String(v))), fx = v => (+v.toFixed(4)).toString();
  add(0, 'SECTION', 2, 'ENTITIES');
  const r = S.margin, cx = [p.minx + r, p.maxx - r, p.maxx - r, p.minx + r], cy = [p.miny + r, p.miny + r, p.maxy - r, p.maxy - r], pts = [];
  [[2, 0], [3, 1], [0, 2], [1, 3]].forEach(([c, k], i) => { for(let a = 0; a <= 90; a += 6){ const t = (-90 + i * 90 + a) * Math.PI / 180; pts.push([cx[i] + r * Math.cos(t), cy[i] + r * Math.sin(t)]); } });
  add(0, 'POLYLINE', 8, 'OUTLINE', 66, 1, 70, 1); pts.forEach(q => add(0, 'VERTEX', 8, 'OUTLINE', 10, fx(q[0]), 20, fx(q[1]), 30, 0)); add(0, 'SEQEND', 8, 'OUTLINE');
  p.rows.forEach(r2 => { const d = r2.bearing ? r2.bearing.od + 0.05 : r2.shaft + 0.2; add(0, 'CIRCLE', 8, 'BEARING', 10, fx(r2.s.x), 20, fx(r2.s.y), 30, 0, 40, fx(d / 2)); });
  p.standoffs.forEach(q => add(0, 'CIRCLE', 8, 'STANDOFF', 10, fx(q[0]), 20, fx(q[1]), 30, 0, 40, fx(p.hole / 2)));
  add(0, 'ENDSEC', 0, 'EOF');
  return 'AC1009\n'.slice(0, 0) + ['0', 'SECTION', '2', 'HEADER', '9', '$ACADVER', '1', 'AC1009', '0', 'ENDSEC'].join('\n') + '\n' + L2.join('\n') + '\n';
}
function toggleHousing(){
  const root = G().root; if(!root) return;
  if(S.housing){ root.remove(S.housing); S.housing.traverse(o => { if(o.geometry) o.geometry.dispose(); }); S.housing = null; }
  if(!S.showHousing) return;
  const p = housingPlan(); if(!p) return;
  const grp = new T.Group(), mat = new T.MeshStandardMaterial({ color: 0x6b7482, transparent: true, opacity: 0.35, roughness: 0.6, metalness: 0.2, depthWrite: false });
  const shape = () => {
    const r = S.margin, sh = new T.Shape(), w = p.w, h = p.h;
    sh.moveTo(p.minx + r, p.miny); sh.lineTo(p.maxx - r, p.miny); sh.absarc(p.maxx - r, p.miny + r, r, -Math.PI / 2, 0, false); sh.lineTo(p.maxx, p.maxy - r); sh.absarc(p.maxx - r, p.maxy - r, r, 0, Math.PI / 2, false);
    sh.lineTo(p.minx + r, p.maxy); sh.absarc(p.minx + r, p.maxy - r, r, Math.PI / 2, Math.PI, false); sh.lineTo(p.minx, p.miny + r); sh.absarc(p.minx + r, p.miny + r, r, Math.PI, Math.PI * 1.5, false);
    p.rows.forEach(r2 => { const d = (r2.bearing ? r2.bearing.od + 0.05 : r2.shaft + 0.2) / 2, h2 = new T.Path(); h2.absarc(r2.s.x, r2.s.y, d, 0, Math.PI * 2, true); sh.holes.push(h2); });
    p.standoffs.forEach(q => { const h2 = new T.Path(); h2.absarc(q[0], q[1], p.hole / 2, 0, Math.PI * 2, true); sh.holes.push(h2); });
    return sh;
  };
  [p.z0 - p.gap - p.t, p.z1 + p.gap].forEach(z => { const m = new T.Mesh(new T.ExtrudeGeometry(shape(), { depth: p.t, bevelEnabled: false, curveSegments: 24 }), mat); m.position.z = z; grp.add(m); });
  p.rows.forEach(r2 => { if(!r2.bearing) return; [p.z0 - p.gap, p.z1 + p.gap - r2.bearing.w].forEach(z => { const ring = new T.Mesh(new T.CylinderGeometry(r2.bearing.od / 2, r2.bearing.od / 2, r2.bearing.w, 40, 1, true), new T.MeshStandardMaterial({ color: 0xc9ced6, metalness: 0.8, roughness: 0.35, side: T.DoubleSide })); ring.rotation.x = Math.PI / 2; ring.position.set(r2.s.x, r2.s.y, z + r2.bearing.w / 2); grp.add(ring); }); });
  const bar = new T.MeshStandardMaterial({ color: 0xb0b6bf, metalness: 0.7, roughness: 0.4 });
  p.standoffs.forEach(q => { const c = new T.Mesh(new T.CylinderGeometry(p.hole * 0.9, p.hole * 0.9, p.span, 20), bar); c.rotation.x = Math.PI / 2; c.position.set(q[0], q[1], (p.z0 + p.z1) / 2); grp.add(c); });
  S.housing = grp; root.add(grp);
}

/* ---------------------------------------------------------------------------------------------- print tab */
function printChecks(g){
  const lim = E.printLimits[S.proc], rows = [], add = (ok, name, text, fix) => rows.push({ ok, name, text, fix });
  if(!TOOTHED.has(g.type) && g.type !== 'rack' && g.type !== 'bevel'){ add('info', 'Shape', 'Only the general checks apply to this shape.'); }
  const i = g.info || {};
  if(TOOTHED.has(g.type) || g.type === 'rack'){
    const mmin = { fdm: 0.8, sla: 0.4, sls: 0.6 }[S.proc];
    let tgtM = mmin; const bigM = { get label(){ return 'Make the module ' + tgtM; }, run: () => { const old = g.m, linked = G().list.filter(q => q === g || ((q.parentId === g.id || g.parentId === q.id) && Math.abs(q.m - old) < 1e-9)); linked.forEach(q => G().set(q, 'm', tgtM)); } };
    add(g.m >= mmin ? true : g.m >= mmin * 0.7 ? 'warn' : false, 'Tooth size', `Module ${+g.m.toFixed(3)}. ${S.proc.toUpperCase()} prints teeth cleanly from module ${mmin} up.`, null);
    const sizeRow = rows[rows.length - 1];
    if(g.type !== 'rack' && g.type !== 'internal'){
      const o = GW.Sheet.inspect(g), inv = a => Math.tan(a) - a, alt = o.alt * Math.PI / 180, aa = Math.acos(Math.min(1, o.db / o.da));
      const tip = o.da * (o.sArc / o.d + inv(alt) - inv(aa));
      add(tip >= lim.tip ? true : tip >= lim.tip * 0.6 ? 'warn' : false, 'Tooth tip thickness', `${L(Math.max(tip, 0))}. Wanted at least ${L(lim.tip)} so the tip is not a single thin line.`, tip >= lim.tip ? null : bigM);
      if(tip < lim.tip) tgtM = Math.max(mmin, Math.ceil(g.m * lim.tip / Math.max(tip, 1e-6) * 1.05 * 10) / 10);
    }
    if(g.m < mmin) sizeRow.fix = bigM;
    add(g.backlash >= lim.backlash * 0.999 ? true : false, 'Backlash', `${L(g.backlash)}. Printed teeth need about ${L(lim.backlash)} so they do not bind.`, g.backlash >= lim.backlash ? null : { label: 'Set backlash to ' + L(lim.backlash), run: () => G().set(g, 'backlash', lim.backlash) });
    const want = { fdm: 'fdm', sla: 'sla', sls: 'fdm' }[S.proc];
    add(g.tolerance === want ? true : 'warn', 'Hole and key clearance', g.tolerance === want ? 'The part is set to the printing process, so bores and keyways come out the right size.' : 'The part is not set to the printing process, so the bore will print tight.', g.tolerance === want ? null : { label: 'Set the process to ' + want.toUpperCase(), run: () => G().set(g, 'tolerance', want) });
    add(g.thick >= lim.wall * 2 ? true : g.thick >= lim.wall ? 'warn' : false, 'Face width', `${L(g.thick)}. At least ${L(lim.wall * 2)} gives a solid tooth.`);
    if(i.rootR && g.bore > 0){ const wall = i.rootR - g.bore / 2 - (g.keyD || 0); add(wall >= lim.wall * 2 ? true : wall >= lim.wall ? 'warn' : false, 'Wall around the bore', `${L(Math.max(wall, 0))} from the bore to the tooth roots. Wanted at least ${L(lim.wall * 2)}.`); }
  }
  if(['bevel', 'spiralbevel', 'crown', 'worm', 'wormwheel', 'globoid', 'skewbevel', 'zerol'].includes(g.type)) add('warn', 'Overhangs', 'Cone and screw shapes overhang. Print big end down, or allow supports on the teeth.');
  if(GW.Calc.helixOf(g) > 30) add('warn', 'Steep helix', 'Helix over 30° leans a lot. Print flat with the axis up and expect some stringing on the flanks.');
  // size against the bed
  try {
    g.mesh.geometry.computeBoundingBox(); const sz = g.mesh.geometry.boundingBox.getSize(new T.Vector3());
    const fit = sz.x <= S.bed[0] && sz.y <= S.bed[1] && sz.z <= S.bed[2];
    add(fit ? true : false, 'Fits the bed', `${L(sz.x)} × ${L(sz.y)} × ${L(sz.z)} against a ${L(S.bed[0])} × ${L(S.bed[1])} × ${L(S.bed[2])} bed.`);
    // closed solid: every edge must be shared by exactly two triangles
    const pos = GW.Export.bake(g.mesh, new T.Matrix4()), w = GW.Brep.weld(pos), cnt = new Map(), nV = w.V.length / 3;
    for(let t = 0; t < w.T.length; t += 3) for(let e = 0; e < 3; e++){ const a = w.T[t + e], b = w.T[t + (e + 1) % 3], k = Math.min(a, b) * nV + Math.max(a, b); cnt.set(k, (cnt.get(k) || 0) + 1); }
    let open = 0, bad = 0; cnt.forEach(c => { if(c === 1) open++; else if(c > 2) bad++; });
    add(open === 0 && bad === 0 ? true : bad > 0 && open === 0 ? 'warn' : false, 'Closed solid', open === 0 && bad === 0 ? 'Every edge is shared by two faces, so a slicer reads it as one solid.' : `${open} open and ${bad} shared edges. Overlapping parts (hub and body) are normal; open edges are a hole in the skin.`);
  } catch(e){ add('warn', 'Closed solid', 'Could not test this shape.'); }
  return rows;
}
function printHTML(){
  if(!G().list.length) return '<p class="eng-note">Add a gear first.</p>';
  let html = `<div class="eng-row"><label>Printer <select id="engProc"><option value="fdm">FDM, nozzle ${L(0.4)}</option><option value="sla">Resin (SLA)</option><option value="sls">Powder (SLS / MJF)</option></select></label>
    <label>Bed <input id="engBx" type="number" step="any" value="${Un.d(S.bed[0]).toFixed(2)}"> × <input id="engBy" type="number" step="any" value="${Un.d(S.bed[1]).toFixed(2)}"> × <input id="engBz" type="number" step="any" value="${Un.d(S.bed[2]).toFixed(2)}"> <span>${Un.unit()}</span></label></div>`;
  G().list.forEach(g => {
    const rows = printChecks(g), worst = rows.some(r => r.ok === false) ? 'bad' : rows.some(r => r.ok === 'warn') ? 'warn' : '';
    html += `<section class="anx ${worst === 'bad' ? 'bad' : ''}"><h4>${esc(g.name)} <small>${worst === 'bad' ? ico.warn + ' fix before printing' : worst === 'warn' ? ico.warn + ' check these' : ico.check + ' ready to print'}</small></h4>
      <ul class="eng-list">${rows.map((r, i) => `<li class="${r.ok === true ? 'okc' : r.ok === false ? 'badc' : r.ok === 'warn' ? 'warnc' : ''}">${r.ok === true ? ico.check : r.ok === 'info' ? '' : ico.warn} <b>${r.name}.</b> ${r.text}${r.fix ? ` <button class="mini go" data-pfix="${g.id}:${i}">Fix this</button>` : ''}</li>`).join('')}</ul></section>`;
    S._pfix = S._pfix || {}; S._pfix[g.id] = rows;
  });
  return html;
}

/* ---------------------------------------------------------------------------------------------- profile and sheet tab */
function fileSave(name, text, mime){
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
function sheetHTML(){
  const gs = G().list.filter(g => GW.Sheet.outline(g));
  if(!gs.length) return '<p class="eng-note">Add a spur, helical or herringbone gear. Profile files are made for straight involute teeth.</p>';
  if(!S.sheetGear || !gs.find(g => g.id === S.sheetGear)) S.sheetGear = (UI.sel() && gs.includes(UI.sel()) ? UI.sel() : gs[0]).id;
  const g = G().get(S.sheetGear), o = GW.Sheet.inspect(g), svg = GW.Sheet.svg(g);
  return `<div class="eng-row"><label>Gear <select id="engSg">${gs.map(x => `<option value="${x.id}"${x.id === g.id ? ' selected' : ''}>${esc(x.name)} (${x.z} teeth)</option>`).join('')}</select></label>
    <button class="pill" id="engDxf">Download DXF</button><button class="pill" id="engSvg">Download SVG</button><button class="pill" id="engIns">Open inspection sheet</button></div>
    <div class="eng-prof">${svg.replace(/width="[^"]*mm" height="[^"]*mm"/, 'width="100%" height="100%"').replace('<style>', '<style>svg{background:#0d0e10}.p{stroke:#ececee!important}.x{stroke:#8a8f97!important}.b{stroke:#ececee!important}')}</div>
    <p class="eng-note">The files are true size in millimeters: the profile in one closed line, with circles on their own layers for pitch, root, tip and bore. The sheet lists what to measure with calipers and pins.</p>`;
}
function inspectionHTML(g){
  const o = GW.Sheet.inspect(g), lim = o.baseTol, svg = GW.Sheet.svg(g);
  const mm = v => Un.pair(v), dm = (v, d) => (+v.toFixed(d || 4));
  const row = (a, b, c) => `<tr><td>${a}</td><td>${b}</td><td>${c || ''}</td></tr>`;
  const t = (v) => v == null ? '' : '±' + (Un.inch ? (v / 25.4).toFixed(5) + ' in (' + v.toFixed(3) + ' mm)' : v.toFixed(3) + ' mm (' + (v / 25.4).toFixed(5) + ' in)');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Inspection sheet - ${esc(g.name)}</title><style>
  body{font-family:Inter,system-ui,sans-serif;margin:24px;color:#111}h1{font-size:18px;margin:0 0 4px}h2{font-size:12px;letter-spacing:.14em;text-transform:uppercase;margin:20px 0 6px}
  table{border-collapse:collapse;width:100%;font-size:12.5px}td,th{border:1px solid #bbb;padding:5px 8px;text-align:left}th{background:#eee}.dr{width:300px;height:300px;float:right;margin:0 0 12px 18px;border:1px solid #bbb}
  .sig{margin-top:28px;display:flex;gap:40px;font-size:12px}.sig div{border-top:1px solid #111;padding-top:4px;min-width:180px}@media print{button{display:none}}</style></head><body>
  <button onclick="print()">Print</button><h1>Inspection sheet: ${esc(g.name)}</h1><div style="font-size:12px;color:#444">${esc(GW.Types.of(g).label)}, ${g.z} teeth, module ${+g.m.toFixed(4)} mm (DP ${(25.4 / g.m).toFixed(2)}), ${g.pa}° pressure angle. Made ${new Date().toISOString().slice(0, 10)}.</div>
  <div class="dr">${svg.replace(/width="[^"]*mm" height="[^"]*mm"/, 'width="100%" height="100%"')}</div>
  <h2>Size</h2><table><tr><th>Feature</th><th>Nominal</th><th>Limit</th></tr>
  ${row('Outside diameter', mm(o.da), lim ? '0 / -' + Math.abs(GW.Machining.it(11, o.da)).toFixed(3) + ' mm' : '')}${row('Pitch diameter', mm(o.d), 'basic')}${row('Root diameter', mm(o.df), 'check with pins')}${row('Base diameter', mm(o.db), 'basic')}
  ${row('Face width', mm(g.thick), '')}${g.bore > 0 ? row('Bore', mm(g.bore), 'H7') : ''}</table>
  <h2>Measure these</h2><table><tr><th>Check</th><th>Value</th><th>How</th></tr>
  ${o.span ? row('Span over ' + o.span.k + ' teeth (W)', mm(o.span.W), 'Caliper or tooth micrometer across ' + o.span.k + ' teeth. ' + (lim ? 'Limit ' + t(lim.Tsn / 2) : '')) : row('Span', 'n/a', 'No tooth count that fits between root and tip.')}
  ${row('Over ' + (o.pin.even ? 'two pins, opposite gaps' : 'two pins, nearly opposite gaps'), mm(o.pin.over), 'Pins ' + mm(o.pin.d) + ' diameter touching both flanks of a gap.')}
  ${row('Tooth thickness at pitch circle (arc)', mm(o.sArc), lim ? t(lim.Tsn) : '')}${row('Chordal tooth thickness', mm(o.sChord), 'Gear tooth caliper')}${row('Chordal addendum', mm(o.hChord), 'Set the caliper depth stop to this')}
  ${row('Base pitch', mm(o.pb), lim ? t(lim.fp) + ' single pitch' : '')}${row('Runout', lim ? t(lim.Fr) : '-', 'Indicator on a pin in a gap, one turn')}</table>
  <p style="font-size:11px;color:#555">Values are for the transverse section with the tooth thinned by half the backlash. Confirm limits against the standard before cutting parts.</p>
  <div class="sig"><div>Inspector</div><div>Date</div><div>Result</div></div></body></html>`;
}

/* ---------------------------------------------------------------------------------------------- the window */
const TABS = [['strength', 'Strength and life'], ['train', 'Gear train'], ['planet', 'Planetary'], ['motion', 'Motion'], ['housing', 'Housing and bearings'], ['print', '3D print check'], ['sheet', 'Profile and sheet']];
function body(){
  if(S.tab === 'strength') return strengthHTML();
  if(S.tab === 'train') return trainHTML();
  if(S.tab === 'planet') return planetHTML();
  if(S.tab === 'motion') return motionHTML();
  if(S.tab === 'housing') return housingHTML();
  if(S.tab === 'print') return printHTML();
  return sheetHTML();
}
function paint(){
  const el = $('engBody'); if(!el) return;
  el.innerHTML = body();
  document.querySelectorAll('.eng-tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.tab === S.tab));
  clearInterval(S.timer);
  if(S.tab === 'motion'){ motionFill(); S.timer = setInterval(() => { if(!$('engLive')) clearInterval(S.timer); else motionFill(); }, 250); }
  bind();
}
function bind(){
  const on = (id, ev, fn) => { const e = $(id); if(e) e[ev] = fn; };
  const num = id => +$(id).value;
  on('engT', 'onchange', () => { S.torque = Math.max(num('engT'), 0) * (Un.inch ? LBFIN : 1000); paint(); });
  on('engKo', 'onchange', () => { S.ko = $('engKo').value; paint(); }); if($('engKo')) $('engKo').value = S.ko;
  on('engH', 'onchange', () => { S.hours = Math.max(num('engH'), 1); paint(); });
  on('engSF', 'onchange', () => { S.sf = Math.max(num('engSF'), 1); paint(); });
  document.querySelectorAll('.eng-mat').forEach(s => s.onchange = () => { S.mats[s.dataset.g] = s.value; paint(); });
  document.querySelectorAll('[data-fix]').forEach(b => b.onclick = () => { const [c, i] = b.dataset.fix.split(':'); applyFix(c, +i); paint(); });
  on('engFind', 'onclick', findTrain);
  document.querySelectorAll('[data-build]').forEach(b => b.onclick = () => buildTrain(S._res[+b.dataset.build]));
  ['engZs', 'engZp', 'engNp'].forEach(id => on(id, 'onchange', () => { S.zs = Math.max(8, Math.round(num('engZs') || 18)); S.zp = Math.max(8, Math.round(num('engZp') || 18)); S.np = U.clamp(Math.round(num('engNp') || 3), 2, 8); paint(); }));
  on('engBuildP', 'onclick', buildPlanetary);
  on('engPlay', 'onclick', () => { UI.setPlaying(!G().spin); paint(); });
  on('engRev', 'onclick', () => { const r = G().list.find(g => !g.parentId); if(r) GW.Driver.reverse(r); });
  on('engPl', 'onchange', () => { S.plate = Math.max(Un.fromD(num('engPl')), 1); if(S.showHousing) toggleHousing(); paint(); });
  on('engMg', 'onchange', () => { S.margin = Math.max(Un.fromD(num('engMg')), 2); if(S.showHousing) toggleHousing(); paint(); });
  on('engHdxf', 'onclick', () => { const p = housingPlan(); if(p) fileSave('housing-plate.dxf', plateDXF(p), 'application/dxf'); });
  on('engHshow', 'onclick', () => { S.showHousing = !S.showHousing; toggleHousing(); paint(); });
  on('engProc', 'onchange', () => { S.proc = $('engProc').value; paint(); }); if($('engProc')) $('engProc').value = S.proc;
  ['engBx', 'engBy', 'engBz'].forEach((id, i) => on(id, 'onchange', () => { S.bed[i] = Math.max(Un.fromD(num(id)), 10); paint(); }));
  document.querySelectorAll('[data-pfix]').forEach(b => b.onclick = () => { const [gid, i] = b.dataset.pfix.split(':'); const f = S._pfix[gid][+i].fix; if(f){ f.run(); UI.mark({ list: 1, fb: 1, props: 1, sync: 1 }); UI.toast('Done.'); paint(); } });
  on('engSg', 'onchange', () => { S.sheetGear = +$('engSg').value; paint(); });
  const sg = () => G().get(S.sheetGear);
  on('engDxf', 'onclick', () => fileSave(GW.Export.safe(sg().name) + '-profile.dxf', GW.Sheet.dxf(sg()), 'application/dxf'));
  on('engSvg', 'onclick', () => fileSave(GW.Export.safe(sg().name) + '-profile.svg', GW.Sheet.svg(sg()), 'image/svg+xml'));
  on('engIns', 'onclick', () => { const html = inspectionHTML(sg()), w = window.open('', '_blank'); if(w){ w.document.open(); w.document.write(html); w.document.close(); } else fileSave(GW.Export.safe(sg().name) + '-inspection.html', html, 'text/html'); });
}
E.open = function(tab){
  if(tab) S.tab = tab;
  if(!G().list.length){ UI.toast('Add a gear first.'); return; }
  UI.openModal(`<div class="mhead"><h3>Engineer</h3><button class="iconbtn" id="engClose" aria-label="Close">${ico.x}</button></div>
    <div class="eng-tabs" role="tablist">${TABS.map(t => `<button role="tab" data-tab="${t[0]}" aria-selected="${t[0] === S.tab}">${t[1]}</button>`).join('')}</div>
    <div class="mbody an eng" id="engBody"></div>`);
  $('engClose').onclick = () => { clearInterval(S.timer); UI.closeModal(); };
  document.querySelectorAll('.eng-tabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; paint(); });
  paint();
};
E.inspectionHTML = inspectionHTML;
E.housingPlan = housingPlan; E.printChecks = printChecks; E.pairs = pairs; E.solvePair = solvePair; E.paint = paint;

document.addEventListener('DOMContentLoaded', () => {
  const b = $('engBtn'); if(b) b.onclick = () => E.open();
});
if(document.readyState !== 'loading'){ const b = $('engBtn'); if(b) b.onclick = () => E.open(); }
})();
