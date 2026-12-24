/* A changed setting glides in: parts slide and turn to their new places, the old shape fades into the new one,
   and colors ease. Only the look is animated; the real numbers change at once. */
'use strict';
(() => {
const GW = window.GW, T = window.THREE, Gears = GW.Gears;
const LOOK = new Set(['finish', 'surface', 'color', 'metal', 'rough', 'opacity', 'wire', 'visible']);
const live = () => GW.Anim && GW.Scene && GW.Scene.root && !Gears._instant && !(GW.Drag && GW.Drag.active);

const S = GW.Smooth = {
  hold: false,          // true while something measures the parts: show them where they really are

  size(g){
    const b = g.mesh.geometry.boundingBox || (g.mesh.geometry.computeBoundingBox(), g.mesh.geometry.boundingBox);
    return new T.Vector3(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z);
  },

  /* what every part looks like right now, including a glide already under way */
  take(){
    const map = new Map();
    Gears.list.forEach(g => {
      if(!g.mesh.parent || g.scale !== 1) return;
      const m = g.rt.morph, k = m ? m.k : 0;
      const pos = g.rt.pos.clone(), quat = g.rt.quat.clone();
      if(m){ pos.addScaledVector(m.d, k); quat.premultiply(new T.Quaternion().slerp(m.q, k)); }
      const mat = g.mesh.material;
      map.set(g.id, { pos, quat, geo: g.mesh.geometry, size: S.size(g), color: mat.color.clone(), metal: mat.metalness, rough: mat.roughness, opacity: mat.opacity, shown: g.mesh.visible });
    });
    return map;
  },

  /* glide from what was captured to how things are now */
  run(was, ms){
    if(Gears.dirty) GW.Layout.solveAll();
    Gears.list.forEach(g => {
      const a = was.get(g.id); if(!a) return;
      const d = a.pos.clone().sub(g.rt.pos), q = a.quat.clone().multiply(g.rt.quat.clone().invert()), s = new T.Vector3(1, 1, 1);
      const reshaped = a.geo !== g.mesh.geometry;
      if(reshaped){
        const n = S.size(g), r = (x, y) => y > 1e-6 && x > 1e-6 ? Math.min(2.5, Math.max(0.4, x / y)) : 1;
        s.set(r(a.size.x, n.x), r(a.size.y, n.y), r(a.size.z, n.z));
      } else if(g.rt.morph) s.copy(g.rt.morph.s).subScalar(1).multiplyScalar(g.rt.morph.k).addScalar(1);
      const moved = d.lengthSq() > 1e-4 || Math.abs(q.w) < 0.99999 || s.distanceToSquared(new T.Vector3(1, 1, 1)) > 1e-6;
      if(moved){
        const m = g.rt.morph = { d, q, s, k: 1 };
        GW.Anim.tween(ms, (p, e) => { m.k = 1 - e; }, { ease: 'out', key: 'morph' + g.id, done: () => { if(g.rt.morph === m) g.rt.morph = null; } });
      }
      if(reshaped && !GW.UI.dragging) S.ghost(g, a, s, ms);
      S.look(g, a, ms);
    });
  },

  /* the old shape stays for a moment and fades into the new one */
  ghost(g, a, s, ms){
    if(g.rt.ghost || !a.shown) return;
    const mat = g.mesh.material.clone();
    mat.color.copy(a.color); mat.transparent = true; mat.depthWrite = false; mat.opacity = a.opacity;
    const gh = g.rt.ghost = new T.Mesh(a.geo, mat);
    gh.renderOrder = 2;
    g.mesh.parent.parent.add(gh);          // beside the gear list, so nothing mistakes it for a gear
    GW.Anim.tween(ms, (p, e) => {
      gh.position.copy(g.mesh.position); gh.quaternion.copy(g.mesh.quaternion);
      gh.scale.set(1 + (1 / s.x - 1) * e, 1 + (1 / s.y - 1) * e, 1 + (1 / s.z - 1) * e);
      mat.opacity = a.opacity * (1 - e);
    }, { ease: 'out', done: () => { gh.parent && gh.parent.remove(gh); mat.dispose(); if(a.geo !== g.mesh.geometry) a.geo.dispose(); g.rt.ghost = null; } });
  },

  /* color, shine and see-through ease over */
  look(g, a, ms){
    const mat = g.mesh.material, show = g.visible !== false;
    const to = { color: mat.color.clone(), metal: mat.metalness, rough: mat.roughness, opacity: mat.opacity, see: mat.transparent, depth: mat.depthWrite };
    const fade = a.shown !== show;
    if(!fade && to.color.equals(a.color) && to.metal === a.metal && to.rough === a.rough && to.opacity === a.opacity) return;
    g.mesh.visible = a.shown || show;
    mat.transparent = true; mat.opacity = a.shown ? a.opacity : 0;          // from the first frame, not one frame late
    GW.Anim.tween(ms, (p, e) => {
      mat.color.copy(a.color).lerp(to.color, e);
      mat.metalness = a.metal + (to.metal - a.metal) * e; mat.roughness = a.rough + (to.rough - a.rough) * e;
      const o0 = a.shown ? a.opacity : 0, o1 = show ? to.opacity : 0;
      mat.transparent = true; mat.opacity = o0 + (o1 - o0) * e;
    }, { ease: 'out', key: 'look' + g.id, done: () => { mat.color.copy(to.color); mat.opacity = to.opacity; mat.transparent = to.see; mat.depthWrite = to.depth; mat.needsUpdate = true; g.mesh.visible = show; } });
    mat.needsUpdate = true;
  },

  /* after undo / redo: kept parts glide, returning parts fade in, removed parts fade out */
  restore(was, ms){
    if(!GW.Anim || !GW.Scene.root) return;
    S.run(was, ms);
    const kept = new Set(Gears.list.map(g => g.id));
    Gears.list.forEach(g => {
      if(was.has(g.id)) return;
      const mat = g.mesh.material;
      S.look(g, { shown: false, color: mat.color.clone(), metal: mat.metalness, rough: mat.roughness, opacity: mat.opacity }, ms);
    });
    was.forEach((a, id) => {
      if(kept.has(id) || !a.shown) return;
      const mat = new T.MeshStandardMaterial({ color: a.color, metalness: a.metal, roughness: a.rough, transparent: true, opacity: a.opacity, depthWrite: false });
      const gone = new T.Mesh(a.geo, mat); gone.position.copy(a.pos); gone.quaternion.copy(a.quat);
      GW.Scene.root.parent.add(gone);
      GW.Anim.tween(ms, (p, e) => { mat.opacity = a.opacity * (1 - e); }, { ease: 'out', done: () => { gone.parent && gone.parent.remove(gone); mat.dispose(); } });
    });
  },

  /* run an edit, then glide to the result */
  around(fn, look){
    if(S._in || !live()) return fn();
    const was = S.take();
    S._in = true;
    let r; try { r = fn(); } finally { S._in = false; }
    S.run(was, GW.UI.dragging ? 120 : look ? 260 : 340);
    return r;
  }
};

const set = Gears.set, plan = Gears.applyPlan;
Gears.set = function(g, key, val){ return key === 'name' ? set.call(Gears, g, key, val) : S.around(() => set.call(Gears, g, key, val), LOOK.has(key)); };
Gears.applyPlan = function(a, b, p){ return S.around(() => plan.call(Gears, a, b, p)); };

/* connecting and disconnecting slides parts into place too */
['link', 'unlink'].forEach(k => { const f = Gears[k]; Gears[k] = function(...args){ return S.around(() => f.apply(Gears, args)); }; });

/* checks for parts running into each other must see the real positions */
const C = GW.Collide, over = C && C.overlap;
if(over) C.overlap = function(...args){ const was = S.hold; S.hold = true; try { return over.apply(this, args); } finally { S.hold = was; if(!was) GW.Layout.update(0); } };
})();
