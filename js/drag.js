/* Drag a gear in the 3D view.
   Free gear: it follows the pointer, and whatever is mounted on it comes along. Near a gear it fits, it clicks into place.
   Attached gear: it rolls around its partner; pull it away and it comes off. */
'use strict';
(() => {
const GW = window.GW, T = window.THREE;
const G = () => GW.Gears;
const V = (x, y, z) => new T.Vector3(x, y, z);
const ray = new T.Raycaster(), ndc = new T.Vector2(), plane = new T.Plane();
const axisOf = g => V(0, 0, 1).applyQuaternion(g.rt.quat);
const flat = (v, n) => v.addScaledVector(n, -v.dot(n));          // the part of v that lies in the plane with normal n
const NO_SNAP = ['chain', 'belt'];

function aim(x, y){
  const S = GW.Scene, r = S.renderer.domElement.getBoundingClientRect();
  ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, S.camera);
  return ray;
}

/* where C would sit if meshed to P: the offset from P, with C left exactly as it was */
function seat(P, C){
  const keep = { parentId: C.parentId, linkKind: C.linkKind, meshAngle: C.meshAngle, meshOffset: C.meshOffset, shaftOffset: C.shaftOffset };
  const pos = C.rt.pos.clone(), quat = C.rt.quat.clone();
  Object.assign(C, { parentId: P.id, linkKind: 'mesh', meshAngle: 0, meshOffset: 0, shaftOffset: 0 });
  let out = null;
  try { GW.Mount.place(P, C); out = C.rt.pos.clone().sub(P.rt.pos); } catch(e){}
  Object.assign(C, keep); C.rt.pos.copy(pos); C.rt.quat.copy(quat);
  return out;
}

const D = GW.Drag = {
  armed: null, active: false,

  /* the pointer went down: remember the gear under it, if any. Returns true when a gear was grabbed. */
  arm(x, y){
    D.armed = null;
    const hits = aim(x, y).intersectObjects(GW.Scene.root.children.filter(m => m.visible), false);
    const hit = hits.length ? { g: G().get(hits[0].object.userData.id), point: hits[0].point.clone() } : D.disc(x, y);
    if(!hit || !hit.g) return false;
    D.armed = { id: hit.g.id, point: hit.point, x, y };
    return true;
  },

  /* pressing in a bore, or between spokes, still means that gear: test its whole disc (not ring gears, whose middle is open on purpose) */
  disc(x, y){
    const ray = aim(x, y).ray, inv = new THREE.Matrix4(), r = new THREE.Ray(), p = new THREE.Vector3();
    let best = null;
    G().list.forEach(g => {
      const i = g.info || {}, R = i.outerR;
      if(!g.mesh.visible || i.ring || !(R > 0) || !isFinite(R) || g.type === 'rack') return;
      r.copy(ray).applyMatrix4(inv.copy(g.mesh.matrixWorld).invert());
      if(Math.abs(r.direction.z) < 0.15) return;
      const t = -r.origin.z / r.direction.z; if(t < 0) return;
      r.at(t, p); if(Math.hypot(p.x, p.y) > R) return;
      const point = p.clone().applyMatrix4(g.mesh.matrixWorld), d = point.distanceTo(ray.origin);
      if(!best || d < best.d) best = { g, point, d };
    });
    return best;
  },

  start(){
    const a = D.armed, g = a && G().get(a.id);
    if(!g) return false;
    GW.History.commit();                                    // the state to come back to with Undo
    const P = g.parentId ? G().get(g.parentId) : null;
    const dir = GW.Scene.camera.getWorldDirection(V(0, 0, 0));
    let n = axisOf(P || g);
    if(Math.abs(n.dot(dir)) < 0.35) n = dir.clone();        // seen edge-on: drag flat against the screen instead
    plane.setFromNormalAndCoplanarPoint(n, a.point);
    const first = aim(a.x, a.y).ray.intersectPlane(plane, V(0, 0, 0)) || a.point.clone();
    D.grab = g.rt.pos.clone().sub(first);
    D.want = g.rt.pos.clone(); D.now = g.rt.pos.clone();
    D.g = g; D.snap = null; D.cameOff = null; D.active = true;
    GW.UI.dragging = true;                                  // the costly overlap test waits until the gear is let go
    GW.Scene.auto = null;
    GW.Multi.clear(); GW.UI.select(g.id); GW.UI.mark({ list: 1 });
    GW.Scene.renderer.domElement.style.cursor = 'grabbing';
    D.tick();
    return true;
  },

  move(x, y){
    if(!D.active) return;
    const p = aim(x, y).ray.intersectPlane(plane, V(0, 0, 0));
    if(p) D.want.copy(p).add(D.grab);
  },

  /* once per frame: ease toward the pointer and put the gear there */
  tick(){
    if(!D.active) return;
    D.raf = requestAnimationFrame(D.tick);
    const g = D.g;
    if(!G().get(g.id)){ D.end(); return; }
    if(D.now.distanceToSquared(D.want) < 1e-6 && D.placed) return;
    D.now.lerp(D.want, 0.45); D.placed = true;

    const P = g.parentId ? G().get(g.parentId) : null;
    if(P){
      const n = axisOf(P);
      const here = flat(g.rt.pos.clone().sub(P.rt.pos), n), to = flat(D.now.clone().sub(P.rt.pos), n);
      const R = here.length(), pull = Math.max(8, GW.Gears.reach(g) * 0.6);
      if(Math.abs(to.length() - R) > pull){                 // pulled away: it comes off and is free
        G().unlink(g.id, true); D.cameOff = P;
        if(g.rt.link) g.rt.link = null;
      } else {
        if(g.linkKind === 'mesh' && R > 0.5 && to.length() > 0.5){
          const turn = Math.atan2(here.clone().cross(to).dot(n), here.dot(to)) * 180 / Math.PI;
          if(Math.abs(turn) > 0.05){ g.meshAngle = +((((g.meshAngle + turn) % 360) + 540) % 360 - 180).toFixed(2); G().dirty = true; }
        }
        D.hint('');
        return;
      }
    }

    // free: look for a gear it fits
    const at = D.now.clone();
    D.snap = null;
    if(g.type !== 'rack'){
      const family = new Set([g.id, ...G().descendants(g.id).map(d => d.id)]);
      let best = Math.max(3, GW.Gears.reach(g) * 0.18);
      G().list.forEach(o => {
        if(family.has(o.id)) return;
        const kind = GW.Compat.mates(o, g) && GW.Compat.kindOf(o.type, g.type);
        if(!kind || NO_SNAP.includes(kind)) return;
        const n = axisOf(o);
        if(Math.abs(n.dot(axisOf(g))) < 0.99) return;
        const rel = D.now.clone().sub(o.rt.pos), side = flat(rel.clone(), n);
        if(side.length() > GW.Gears.reach(o) + GW.Gears.reach(g) + 20) return;
        const off = seat(o, g);
        if(!off || Math.abs(off.dot(n)) > 1 || off.length() < 0.5) return;
        const miss = Math.hypot(side.length() - off.length(), rel.dot(n));
        if(miss >= best || GW.Compat.check(o, g).issues.some(i => i.level === 'err')) return;
        const turn = Math.atan2(off.clone().cross(side).dot(n), off.dot(side)) * 180 / Math.PI;
        best = miss;
        D.snap = { to: o, angle: +turn.toFixed(2), pos: o.rt.pos.clone().add(off.clone().applyAxisAngle(n, turn * Math.PI / 180)) };
      });
    }
    if(D.snap) at.copy(D.snap.pos);
    g.px = +at.x.toFixed(3); g.py = +at.y.toFixed(3); g.pz = +at.z.toFixed(3);
    G().dirty = true;
    D.hint(D.snap ? 'Let go to connect it to ' + D.snap.to.name : D.cameOff ? 'Pulled off ' + D.cameOff.name : '');
  },

  hint(text){
    let el = D.el;
    if(!el){ el = D.el = document.createElement('div'); el.className = 'drag-hint'; document.getElementById('stage').appendChild(el); }
    if(text) el.textContent = text;
    el.classList.toggle('on', !!text);
  },

  end(){
    D.armed = null;
    if(!D.active) return;
    cancelAnimationFrame(D.raf);
    D.now.copy(D.want); D.placed = false; D.tick(); cancelAnimationFrame(D.raf);   // land exactly where it was let go
    D.active = false; D.placed = false;
    GW.UI.dragging = false;
    const g = D.g, s = D.snap;
    if(g && G().get(g.id)){
      if(s && G().get(s.to.id) && G().canLink(g.id, s.to.id)){
        Object.assign(g, { parentId: s.to.id, linkKind: 'mesh', meshAngle: s.angle, meshOffset: 0, shaftOffset: 0 });
        g.rt.q = 0;
        G().dirty = true; G().emit('link', g);
        GW.UI.toast(g.name + ' is now connected to ' + s.to.name + '. Undo takes it back.', 3200);
      } else G().emit(D.cameOff ? 'link' : 'edit', g);
    }
    D.snap = null;
    D.hint('');
    GW.Scene.renderer.domElement.style.cursor = '';
    GW.Scene.hoverId = null;
    GW.UI._sv++;
    GW.UI.mark({ list: 1, fb: 1, sync: 1, helpers: 1 });
    GW.History.commit();
    GW.Scene.wake(30);
  }
};
})();
