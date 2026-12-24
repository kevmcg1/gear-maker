"use strict";
/* Gear Maker — view modes (shaded / solid / wireframe), "make this the driver", and shift-click multi-select. */
(function(){
const T = THREE, G = () => GW.Gears, UI = GW.UI;

/* ---------- view modes ---------- */
const edgeMat = new T.LineBasicMaterial({ color: 0x0b0c0e });
const D = GW.Display = {
  mode: 'shaded',
  apply(g){
    const m = g.mesh.material, wire = D.mode === 'wire', solid = D.mode === 'solid';
    if(solid){ m.color.set(g.color).multiplyScalar(0.62); m.metalness = 0; m.roughness = 1; m.map = m.bumpMap = m.roughnessMap = null; }
    m.envMapIntensity = solid ? 0.35 : 1;
    m.polygonOffset = solid; m.polygonOffsetFactor = 1; m.polygonOffsetUnits = 1;
    if(wire){ m.transparent = true; m.opacity = 0.04; m.depthWrite = false; }
    m.needsUpdate = true;
    let e = g.mesh.userData.edges;
    if(!wire && !solid){ if(e) e.visible = false; return; }
    if(!e){ e = g.mesh.userData.edges = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial()); g.mesh.add(e); }
    const geo = g.mesh.geometry;
    if(e.userData.of !== geo.uuid){ e.geometry.dispose(); e.geometry = new T.EdgesGeometry(geo, 28); e.userData.of = geo.uuid; }
    e.visible = true;
    if(wire) e.material.color.set(g.color); else e.material.color.copy(edgeMat.color);
  },
  refresh(){
    G().list.forEach(g => G().restyle(g));
    GW.Drives.style(D.mode);
    GW.Scene.wake(40);
  },
  set(mode, instant){
    if(!['shaded', 'solid', 'wire'].includes(mode)) mode = 'shaded';
    D.mode = mode;
    const sel = document.getElementById('viewSel'); if(sel && sel.value !== mode) sel.value = mode;
    try { localStorage.setItem('gm.view', mode); } catch(e){}
    const c = GW.Scene.renderer.domElement;
    if(instant){ D.refresh(); return; }
    c.style.opacity = 0;                                            // cross-fade rather than snap
    setTimeout(() => { D.refresh(); c.style.opacity = 1; }, 180);
  },
  init(){
    const s = document.getElementById('viewSel');
    let m = 'shaded'; try { m = localStorage.getItem('gm.view') || m; } catch(e){}
    s.value = m; s.onchange = () => D.set(s.value);
    D.set(m, true);
  }
};

/* ---------- make a gear the driver: turn the links round so it becomes the root, keeping every part where it is ---------- */
GW.Driver = {
  /* which way a part turns, seen looking at its front face */
  sense(g){
    const w = (g.rt && g.rt.omega) || 0;
    if(!w) return 'stopped';
    return g.type === 'rack' ? (w > 0 ? 'forward' : 'backward') : (w > 0 ? 'counterclockwise' : 'clockwise');
  },
  /* flip the driver of g's train, or every driver when nothing is picked */
  reverse(g){
    const G = GW.Gears, roots = g ? [G.rootOf(g)] : G.list.filter(x => !x.parentId);
    if(!roots.length) return false;
    GW.History.commit();
    roots.forEach(r => G.set(r, 'rpm', r.rpm ? -r.rpm : -12));
    G.dirty = true; GW.Layout.solveAll();
    GW.Solve.refresh();
    GW.UI.mark({ props: 1, fb: 1, list: 1 }); GW.UI.flush();
    GW.History.commit();
    GW.UI.toast(roots.length > 1 ? 'All drivers reversed.' : roots[0].name + ' now turns ' + GW.Driver.sense(roots[0]) + '.');
    return true;
  },
  set(g){
    if(!g || !g.parentId) return false;
    GW.History.commit();
    const gears = G(), root = gears.rootOf(g);
    const all = [root].concat(gears.descendants(root.id));
    GW.Layout.solveAll();
    const was = new Map(all.map(x => [x.id, { p: x.rt.pos.clone(), k: new T.Vector3(0, 0, 1).applyQuaternion(x.rt.quat), q: x.rt.quat.clone() }]));
    const rpm = root.rpm, LINK = ['linkKind', 'meshAngle', 'meshOffset', 'shaftOffset', 'shaftAngle', 'shaftPhase'];
    // the chain from g up to the old root gets reversed
    const path = []; for(let c = g; c; c = c.parentId ? gears.get(c.parentId) : null) path.push(c);
    const old = path.map(c => { const o = {}; LINK.forEach(k => { o[k] = c[k]; }); return o; });
    const e = new T.Euler().setFromQuaternion(g.rt.quat, 'XYZ'), r = v => +(v * 180 / Math.PI).toFixed(4);
    Object.assign(g, { parentId: null, px: +g.rt.pos.x.toFixed(4), py: +g.rt.pos.y.toFixed(4), pz: +g.rt.pos.z.toFixed(4), rx: r(e.x), ry: r(e.y), rz: r(e.z), rpm, meshOffset: 0, shaftOffset: 0 });
    for(let i = 1; i < path.length; i++){
      const c = path[i], l = old[i - 1];
      c.parentId = path[i - 1].id;
      Object.assign(c, l);
      if(l.linkKind === 'same shaft') c.shaftPhase = -l.shaftPhase;
    }
    gears.list.forEach(x => { x.rt.q = 0; });
    // walk out from the new driver and find, for every link, the angle that puts the gear back where it was
    const queue = [g];
    while(queue.length){
      const P = queue.shift();
      gears.children(P.id).forEach(c => {
        queue.push(c);
        const w = was.get(c.id), offs = [c.shaftOffset, -c.shaftOffset, 0];
        const err = () => { GW.Layout.solveAll(); return c.rt.pos.distanceTo(w.p) + 0.5 * (1 - Math.abs(new T.Vector3(0, 0, 1).applyQuaternion(c.rt.quat).dot(w.k))); };
        let best = Infinity, ba = c.meshAngle, bo = c.shaftOffset;
        offs.forEach(o => { c.shaftOffset = o; for(let a = 0; a < 360; a += 3){ c.meshAngle = a; const v = err(); if(v < best - 1e-6){ best = v; ba = a; bo = o; } } });
        c.shaftOffset = bo;
        for(let step = 1.5; step > 0.002; step /= 2) [ba - step, ba + step].forEach(a => { c.meshAngle = a; const v = err(); if(v < best){ best = v; ba = a; } });
        c.meshAngle = +(((ba % 360) + 360) % 360).toFixed(3);
        GW.Layout.solveAll();
      });
    }
    gears.dirty = true; gears.emit('link', g);
    GW.Solve.refresh(); GW.History.commit();
    UI.toast(g.name + ' is now the driver.');
    return true;
  }
};

/* ---------- multi-select ---------- */
const M = GW.Multi = {
  ids: new Set(),
  list(){ return G().list.filter(g => M.ids.has(g.id)); },
  has(id){ return M.ids.size > 1 && M.ids.has(id); },
  toggle(id){
    if(id == null) return;
    if(!M.ids.size && UI.selId) M.ids.add(UI.selId);
    if(M.ids.has(id)) M.ids.delete(id); else M.ids.add(id);
    const keep = M.ids.has(id) ? id : [...M.ids].pop();
    const ids = new Set(M.ids);
    UI.select(keep == null ? null : keep); M.ids = ids;
    UI.mark({ list: 1, fb: 1, props: 1, helpers: 1 });
  },
  clear(){ M.ids.clear(); },
  remove(){
    GW.History.commit();
    const l = M.list(); M.clear();
    l.forEach(g => G().remove(g.id));
    UI.selId = null; GW.Solve.refresh(); GW.History.commit();
    UI.toast(`Deleted ${l.length} gears.`);
  },
  hide(){
    const l = M.list(), on = l.every(g => g.visible === false);
    l.forEach(g => G().set(g, 'visible', on));
    UI.mark({ list: 1, fb: 1, helpers: 1 });
  }
};
})();
