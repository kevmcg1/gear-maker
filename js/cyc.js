/* Cycloidal gearing done properly.
   1) Clock gears: radial flanks inside the pitch circle, and on a wheel an epicycloid tip made by a circle half
      the size of its pinion's pitch radius. Pinion leaves are thinner and round topped.
   2) Cycloidal drive: the pin ring is held, an eccentric on the input carries the lobed disc round, the disc
      creeps backwards one lobe per input turn, and pins through its holes take that slow turn out. */
'use strict';
(() => {
const GW = window.GW, T = window.THREE, U = GW.U, Prof = GW.Prof, Gears = GW.Gears;
const TAU = Math.PI * 2;
const pol = (r, a) => ({ x: r * Math.cos(a), y: r * Math.sin(a) });
const LEAF = 16;                       // this many teeth or fewer is a clock "pinion"

/* ---------------- clock teeth ---------------- */
Prof.cycloid = function(o){
  const m = o.m, z = Math.max(6, Math.round(o.z)), R = m * z / 2, step = TAU / z, N = o.N || 8;
  const leaf = z <= LEAF, bl = o.backlash || 0, k = o.ha || 1;
  const s = Math.max((leaf ? (z <= 10 ? 1.05 : 1.25) : 1.57) * m - bl / 2, 0.6 * m), half = s / (2 * R);
  const rf = Math.max(R - (o.hf || 1) * 1.45 * m, m * 0.6);
  const rr = o.rollR > 0 ? Math.min(o.rollR, R / 2) : o.rrAuto || 2.5 * m;
  const flank = [{ r: R, a: half }];                 // [radius, angle from the tooth's middle], pitch circle upward
  let ra = R;
  if(leaf){                                          // round top
    const h = s / 2 * k;
    for(let i = 1; i <= N; i++){
      const t = i / N * Math.PI / 2, x = R + h * Math.sin(t), y = s / 2 * Math.cos(t);
      flank.push({ r: Math.hypot(x, y), a: Math.atan2(y, x) }); ra = Math.hypot(x, y);
    }
  } else {                                           // ogive: epicycloid until the addendum or the point
    const top = R + 1.38 * m * k, q = (R + rr) / rr;
    for(let i = 1; i <= 400; i++){
      const t = i / 400 * Math.PI * rr / R;
      const x = (R + rr) * Math.cos(t) - rr * Math.cos(q * t), y = (R + rr) * Math.sin(t) - rr * Math.sin(q * t);
      const r = Math.hypot(x, y), a = half - Math.atan2(y, x);
      if(a <= 0.002 || r >= top) { flank.push({ r: Math.min(r, top), a: Math.max(a, 0.002) }); ra = Math.min(r, top); break; }
      if(i % 6 === 0){ flank.push({ r, a }); ra = r; }
    }
  }
  const pts = [];
  for(let i = 0; i < z; i++){
    const c = i * step;
    const a1 = c - step + half, a2 = c - half, nF = 6;
    for(let j = 0; j <= nF; j++) pts.push(pol(rf, a1 + (a2 - a1) * j / nF));       // gap floor
    flank.forEach(p => pts.push(pol(p.r, c - p.a)));                              // up the radial flank and over
    for(let j = flank.length - 1; j >= 0; j--) pts.push(pol(flank[j].r, c + flank[j].a));
  }
  return { pts: Prof.dedupe(pts), info: { r: R, ra, rf, rb: R, z, step, rr: leaf ? R / 2 : rr } };
};
GW.Types.PARAMS.rollR = ['Tip rolling circle', 'num', 'Cycloid', 0, 80, 0.1, 'mm', '0 = automatic: half the pinion\'s pitch radius, so the pair runs true.'];

/* a wheel's tips depend on the pinion it drives: re-cut when the partner changes */
const M = GW.Mount, place = M.place;
const tune = (g, mate) => {
  if(g.form || g.type !== 'cycloid' || g.z <= LEAF) return;
  const want = mate.m * Math.min(mate.z, g.z) / 4;
  if(Math.abs((g.rrAuto || 0) - want) > 1e-6){ g.rrAuto = want; Gears.rebuild(g); }
};
M.place = function(P, C){
  const link = place.apply(M, arguments);
  if(link && P.type === 'cycloid' && C.type === 'cycloid'){ tune(P, C); tune(C, P); }
  if(link && P.form === 'pinring' && C.form === 'cyclodisc'){ link.mode = 'cycdrive'; link.lobes = C.z; link.ecc = P.m / 2; link.from = link.qC0; }
  return link;
};
const follow = M.follow;
M.follow = function(link, qP){ return link.mode === 'cycdrive' ? -qP / link.lobes : follow.apply(M, arguments); };

/* ---------------- the cycloidal drive moving ---------------- */
const Layout = GW.Layout, apply = Layout.apply, update = Layout.update;
const q = new T.Quaternion(), v = new T.Vector3(), Z = new T.Vector3(0, 0, 1);
const driven = g => g.rt.link && g.rt.link.mode === 'cycdrive';
Layout.apply = function(g){
  apply.call(Layout, g);
  if(g.form === 'pinring' && Gears.list.some(c => c.parentId === g.id && driven(c))){
    g.mesh.quaternion.copy(g.rt.quat);                         // the ring is held still; its "speed" is the input shaft
    g.mesh.updateMatrixWorld(true);
  } else if(g.form === 'cyclodisc' && driven(g)){
    const P = Gears.get(g.parentId), L = g.rt.link, a = P.rt.q;
    v.set(L.ecc * Math.cos(a), L.ecc * Math.sin(a), 0).applyQuaternion(P.rt.quat);
    g.mesh.position.copy(P.rt.pos).add(v).addScaledVector(Z.clone().applyQuaternion(P.rt.quat), g.shaftOffset || 0);
    g.mesh.quaternion.copy(P.rt.quat).multiply(q.setFromAxisAngle(Z, -a / L.lobes));
    g.mesh.updateMatrixWorld(true);
  }
};

const extras = new Map();      // disc id -> shafts and pins
const cyl = (r, len, color) => {
  const m = new T.Mesh(new T.CylinderGeometry(r, r, len, 24), new T.MeshStandardMaterial({ color, metalness: 0.7, roughness: 0.35 }));
  m.geometry.rotateX(Math.PI / 2);
  return m;
};
const make = (P, C) => {
  const th = C.thick, i = C.info, holes = i.holes, g = new T.Group();
  const bore = Math.max(C.bore, 6), E = P.m / 2;
  const input = cyl(Math.max(bore / 2 - E - 0.3, 1.5), th * 2.6, 0xd9534f), cam = cyl(Math.max(bore / 2 - 0.25, 2), th * 0.96, 0xd9534f);
  g.add(input, cam);
  const out = new T.Group(); g.add(out);
  if(holes){
    const rp = Math.max(holes.hr - E, 1);
    for(let k = 0; k < holes.n; k++){ const p = cyl(rp, th * 1.9, 0x9aa4b0); const a = TAU * k / holes.n; p.position.set(holes.rc * Math.cos(a), holes.rc * Math.sin(a), th * 0.45); out.add(p); }
    const fl = new T.Mesh(new T.RingGeometry(holes.rc - rp * 1.8, holes.rc + rp * 1.8, 64), new T.MeshStandardMaterial({ color: 0x9aa4b0, metalness: 0.6, roughness: 0.4, side: T.DoubleSide, transparent: true, opacity: 0.55 }));
    fl.position.z = th * 1.42; out.add(fl);
  }
  GW.Scene.root.parent.add(g);
  return { g, input, cam, out, key: C.mesh.geometry.uuid };
};
const drop = id => { const x = extras.get(id); if(!x) return; x.g.parent && x.g.parent.remove(x.g); x.g.traverse(o => { if(o.isMesh){ o.geometry.dispose(); o.material.dispose(); } }); extras.delete(id); };
Layout.update = function(dt){
  update.call(Layout, dt);
  if(!GW.Scene || !GW.Scene.root || Gears.root !== GW.Scene.root) return;       // not while a preview is being built
  const seen = new Set();
  Gears.list.forEach(C => {
    if(C.form !== 'cyclodisc' || !driven(C)) return;
    const P = Gears.get(C.parentId); if(!P) return;
    seen.add(C.id);
    let x = extras.get(C.id);
    if(x && x.key !== C.mesh.geometry.uuid){ drop(C.id); x = null; }
    if(!x) extras.set(C.id, x = make(P, C));
    x.g.position.copy(P.rt.pos); x.g.quaternion.copy(P.rt.quat);
    x.g.visible = C.mesh.visible && P.mesh.visible;
    x.g.scale.setScalar(Math.min(P.scale == null ? 1 : P.scale, C.scale == null ? 1 : C.scale) || 0.001);
    const a = P.rt.q;
    x.input.rotation.z = a;
    x.cam.position.set(C.rt.link.ecc * Math.cos(a), C.rt.link.ecc * Math.sin(a), 0);
    x.out.rotation.z = -a / C.rt.link.lobes;
  });
  extras.forEach((x, id) => { if(!seen.has(id)) drop(id); });
};
})();
