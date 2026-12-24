"use strict";
/* Gear Maker — nothing may touch anything it is not meant to mesh with. Every turning part is treated as the
   space it sweeps (a cylinder; a rack is a box), so a clash is found whatever angle the teeth are at.
   Chains and belts are checked against every part that is not one of their own two wheels. */
(function(){
const T = THREE, U = GW.U, C = GW.Calc, G = () => GW.Gears, UI = GW.UI;
const esc = U.esc;

function body(g){
  const i = g.info || {}, q = g.rt.quat, k = new T.Vector3(0, 0, 1).applyQuaternion(q);
  let z0 = i.z0 != null ? i.z0 : -g.thick / 2, z1 = i.z1 != null ? i.z1 : g.thick / 2;
  if(g.type === 'pulley' && g.flange !== 'none'){ z0 -= g.flange === 'front' ? 0 : g.flangeT; z1 += g.flange === 'back' ? 0 : g.flangeT; }
  const geo = g.mesh.geometry; if(!geo.boundingBox) geo.computeBoundingBox();
  const bb = geo.boundingBox;
  if(g.type === 'rack') return { g, box: bb, inv: q.clone().invert(), p: g.rt.pos, q, k, R: bb.getSize(new T.Vector3()).length() / 2 };
  z0 = Math.min(z0, bb.min.z); z1 = Math.max(z1, bb.max.z);            // hubs included
  const R = G().reach(g), hole = (g.type === 'internal' || g.type === 'splinehub') ? i.tipR || 0 : 0;
  // hubs are narrower than the teeth: keep them as their own slimmer cylinder
  const tz0 = i.z0 != null ? i.z0 : z0, tz1 = i.z1 != null ? i.z1 : z1;
  const cyl = [{ r: R, z0: tz0, z1: tz1, hole }];
  const hubR = g.hubDia > 0 ? g.hubDia / 2 : Math.max(g.bore / 2 + Math.max(3, g.bore * 0.45), 0);
  if(z1 > tz1 + 0.05) cyl.push({ r: Math.min(hubR, R), z0: tz1, z1 });
  if(z0 < tz0 - 0.05) cyl.push({ r: Math.min(hubR, R), z0, z1: tz0 });
  return { g, p: g.rt.pos, q, inv: q.clone().invert(), k, cyl, R: Math.hypot(R, Math.max(-z0, z1)) };
}
const tmp = new T.Vector3();
function inside(b, pt, slack){
  tmp.copy(pt).sub(b.p).applyQuaternion(b.inv);
  if(b.box) return tmp.x > b.box.min.x - slack && tmp.x < b.box.max.x + slack && tmp.y > b.box.min.y - slack && tmp.y < b.box.max.y + slack && tmp.z > b.box.min.z - slack && tmp.z < b.box.max.z + slack;
  const r = Math.hypot(tmp.x, tmp.y);
  return b.cyl.some(c => r < c.r + slack && r > (c.hole || 0) - slack && tmp.z > c.z0 - slack && tmp.z < c.z1 + slack);
}
function samples(b){
  if(b.pts) return b.pts;
  const pts = b.pts = [];
  const add = (x, y, z) => pts.push(new T.Vector3(x, y, z).applyQuaternion(b.q).add(b.p));
  if(b.box){
    const m = b.box.min, M = b.box.max;
    for(let i = 0; i <= 40; i++) for(let j = 0; j <= 4; j++) for(let k = 0; k <= 3; k++) add(m.x + (M.x - m.x) * i / 40, m.y + (M.y - m.y) * j / 4, m.z + (M.z - m.z) * k / 3);
  } else b.cyl.forEach(c => {
    const r0 = c.hole || 0;
    for(let i = 0; i <= 4; i++){ const r = r0 + (c.r - r0) * i / 4; for(let a = 0; a < 72; a++) for(let k = 0; k <= 6; k++) add(r * Math.cos(a * Math.PI / 36), r * Math.sin(a * Math.PI / 36), c.z0 + (c.z1 - c.z0) * k / 6); }
  });
  return pts;
}
const overlaps = (a, b) => a.p.distanceTo(b.p) <= a.R + b.R && (samples(a).some(p => inside(b, p, -0.02)) || samples(b).some(p => inside(a, p, -0.02)));

/* two wheels in one plane at their meshing distance are meant to touch */
function meshing(a, b){
  const A = a.g, B = b.g, kind = GW.Compat.kindOf(A.type, B.type);
  if(!kind || kind === 'chain' || kind === 'belt') return false;
  if(kind === 'ext' || kind === 'ring' || kind === 'cyc'){
    if(Math.abs(a.k.dot(b.k)) < 0.999 || Math.abs(A.m - B.m) > 1e-3) return false;
    const rel = b.p.clone().sub(a.p), axial = Math.abs(rel.dot(a.k)), d = Math.sqrt(Math.max(rel.lengthSq() - axial * axial, 0));
    const want = kind === 'cyc' ? A.m * (A.z + B.z) / 2 : C.centerDistance(A, B, kind === 'ring').a;
    return axial < (A.thick + B.thick) / 2 && Math.abs(d - want) < 0.2 * A.m;
  }
  return false;
}

const X = GW.Clash = {
  _key: '', _list: [],
  find(){
    if(G().dirty) GW.Layout.solveAll();
    const key = G().version + ':' + UI._sv + ':' + G().list.length;
    if(key === X._key) return X._list;
    if(UI.dragging) return X._list.filter(c => c.ids.every(id => G().get(id)));
    X._key = key;
    const out = X._list = [];
    const live = G().list.filter(g => g.visible !== false);
    const bodies = live.map(body);
    // the floor sits under the lowest part, so grid lines never cut through a gear
    const floor = live.reduce((z, g) => { g.mesh.updateMatrixWorld(true); return Math.min(z, new T.Box3().setFromObject(g.mesh).min.z); }, 0) - 0.3, gp = GW.Scene.grid.position;
    if(Math.abs(gp.z - floor) > 0.2){ const z0 = gp.z; GW.Anim.tween(300, (p, e) => { gp.z = z0 + (floor - z0) * e; }, { key: 'floor' }); }
    for(let i = 0; i < bodies.length; i++) for(let j = i + 1; j < bodies.length; j++){
      const a = bodies[i], b = bodies[j], A = a.g, B = b.g;
      const link = B.parentId === A.id ? B : (A.parentId === B.id ? A : null);
      if(link && link.linkKind === 'mesh'){ const k = GW.Compat.kindOf(A.type, B.type); if(k !== 'chain' && k !== 'belt') continue; }   // mesh pairs are checked tooth by tooth elsewhere
      if(!link && meshing(a, b)) continue;
      if(overlaps(a, b)) out.push({ ids: [A.id, B.id], shaft: !!link && link.linkKind !== 'mesh', text: `<b>overlap</b> — ${esc(A.name)} and ${esc(B.name)} run into each other${link && link.linkKind !== 'mesh' ? ' on their shared shaft' : ''}.` });
    }
    // chains and belts against everything else
    if(GW.Drives){ GW.Drives.sync(); GW.Drives.items.forEach(d => {
      const P = d.P, Ch = d.C; if(!Ch.rt.link) return;
      const kP = new T.Vector3(0, 0, 1).applyQuaternion(P.rt.quat);
      const ex = Ch.rt.pos.clone().sub(P.rt.pos); ex.addScaledVector(kP, -ex.dot(kP)).normalize();
      const ey = kP.clone().cross(ex), base = P.rt.pos.clone().addScaledVector(kP, Ch.rt.pos.clone().sub(P.rt.pos).dot(kP) / 2);
      const chain = d.kind === 'chain', halfW = chain ? d.width / 2 + 2 * d.plateT : d.width / 2, halfH = chain ? P.rollerDia / 2 : d.back + 0.1;
      const pts = [];
      for(let s = 0; s < d.path.len; s += 2){ const a = d.path.at(s); for(const w of [-halfW, 0, halfW]) for(const h of [-halfH * 0.5, halfH]) pts.push(base.clone().addScaledVector(ex, a.x + a.nx * h).addScaledVector(ey, a.y + a.ny * h).addScaledVector(kP, w)); }
      bodies.forEach(b => {
        if(b.g === P || b.g === Ch) return;
        if((b.g.parentId === P.id || b.g.parentId === Ch.id || P.parentId === b.g.id) && b.g.linkKind === 'mesh' && b.g.type === P.type) return;
        if(pts.some(p => inside(b, p, 0))) out.push({ ids: [b.g.id, Ch.id], drive: d.kind, text: `<b>overlap</b> — the ${d.kind} from ${esc(P.name)} to ${esc(Ch.name)} runs into ${esc(b.g.name)}.` });
      });
    }); }
    return out;
  },
  has(id){ return X._list.some(c => c.ids.includes(id)); },

  /* which of the two parts to move, and how */
  plan(c){
    const gears = G(), a = gears.get(c.ids[0]), b = gears.get(c.ids[1]);
    if(!a || !b) return null;
    if(c.shaft){ const kid = b.parentId === a.id ? b : a; return { how: 'slide', g: kid, text: `slide ${esc(kid.name)} along the shaft until it clears.` }; }
    const ra = gears.rootOf(a), rb = gears.rootOf(b);
    if(ra !== rb){ const move = gears.descendants(ra.id).length < gears.descendants(rb.id).length ? ra : rb; return { how: 'park', g: move, text: `move ${esc(move.name)}${gears.descendants(move.id).length ? ' and the gears it drives' : ''} to a clear spot.` }; }
    const depth = g => { let n = 0; for(let x = g; x.parentId; x = gears.get(x.parentId)) n++; return n; };
    const move = depth(a) > depth(b) ? a : b;
    return { how: 'turn', g: move, text: `swing ${esc(move.name)} round its partner, or shift it to another plane, until it clears.` };
  },
  fix(c){
    const p = X.plan(c); if(!p) return;
    const gears = G(), g = p.g;
    GW.History.commit();
    const bad = () => { gears.dirty = true; GW.Layout.solveAll(); X._key = ''; UI._sv++; return X.find().length; };
    const start = bad();
    if(p.how === 'park'){ gears.park(g); if(bad() >= start){ g.px += gears.assemblyCircle(g).R * 2 + 20; bad(); } }
    else {
      const a0 = g.meshAngle, o0 = g.shaftOffset, step = Math.max(g.thick, 4) + 2;
      let best = start, ba = a0, bo = o0;
      const tryAt = (a, o) => { if(best === 0) return; g.meshAngle = a; g.shaftOffset = o; const n = bad(); if(n < best){ best = n; ba = a; bo = o; } };
      if(p.how === 'turn') for(let d = 15; d <= 180; d += 15){ tryAt((a0 + d) % 360, o0); tryAt((a0 - d + 360) % 360, o0); }
      for(let k = 1; k <= 8 && best; k++){ tryAt(a0, o0 + k * step); if(p.how === 'turn') tryAt(a0, o0 - k * step); }
      g.meshAngle = ba; g.shaftOffset = bo; bad();
      if(best >= start && g.parentId){ gears.unlink(g.id); gears.park(g); bad(); }
    }
    GW.Solve.refresh(); GW.History.commit();
    GW.Scene.fit();
    UI.toast('Fixed.');
  }
};
})();
