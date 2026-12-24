/* Gears that share a shaft get a real one: the bores match, each bore has a keyway, and a key on the shaft
   sits in all of them so nothing can slip. Key sizes follow DIN 6885 (parallel keys). */
'use strict';
(() => {
const GW = window.GW, T = window.THREE, U = GW.U, B = GW.Build, Gears = GW.Gears, Layout = GW.Layout;
const NO_BORE = new Set(['rack', 'internal', 'splinehub', 'spline']);
/* [largest shaft, key width, depth in the hub] in mm */
const KEYS = [[8, 2, 1], [10, 3, 1.4], [12, 4, 1.8], [17, 5, 2.3], [22, 6, 2.8], [30, 8, 3.3], [38, 10, 3.3], [44, 12, 3.3], [50, 14, 3.8], [58, 16, 4.3], [65, 18, 4.4], [75, 20, 4.9], [1e9, 22, 5.4]];
const keyFor = d => { if(d < 6) return [Math.max(1, d * 0.3), Math.max(0.5, d * 0.14)]; const k = KEYS.find(r => d <= r[0]); return [k[1], k[2]]; };

/* the bore outline turns so every keyway on one shaft lines up */
const borePts = B.borePts;
B.borePts = function(g){
  const p = borePts.call(B, g);
  if(!p || !g.keyA) return p;
  const c = Math.cos(g.keyA), s = Math.sin(g.keyA);
  return p.map(q => ({ x: q.x * c - q.y * s, y: q.x * s + q.y * c }));
};

/* gears on one shaft: [first, others...] */
const shafts = () => {
  const map = new Map();
  Gears.list.forEach(g => {
    let a = g, turn = 0;
    while(a.parentId && a.linkKind === 'same shaft' && a.rt.link){ turn += GW.Mount.follow(a.rt.link, 0); a = Gears.get(a.parentId); if(!a) return; }
    if(!map.has(a)) map.set(a, []);
    map.get(a).push({ g, turn });
  });
  return [...map.values()].filter(m => m.length > 1).map(m => m.filter(x => !NO_BORE.has(x.g.type))).filter(m => m.length > 1);
};

/* the biggest bore this part can take */
const room = g => { const r = (g.info && g.info.rootR) || 20; return Math.max(2, 2 * (r - 2.6)); };

const solveAll = Layout.solveAll;
let busy = false;
Layout.solveAll = function(){
  solveAll.apply(Layout, arguments);
  if(busy) return;
  busy = true;
  let changed = false;
  shafts().forEach(m => {
    // a bore the user just typed wins; otherwise the first gear's
    const edited = m.find(x => x.g.shaftB != null && Math.abs(x.g.bore - x.g.shaftB) > 1e-6);
    let d = edited ? edited.g.bore : (m[0].g.shaftB != null ? m[0].g.shaftB : m[0].g.bore) || 8;
    d = Math.max(2, Math.min(d, ...m.map(x => room(x.g))));
    d = Math.round(d * 100) / 100;
    const [w, h] = keyFor(d);
    m.forEach(({ g, turn }) => {
      const a = Math.round(-turn * 1e4) / 1e4;
      if(g.bore === d && g.keyW === w && g.keyD === h && (g.keyA || 0) === a && !g.dFlat && g.shaftB === d) return;
      g.bore = d; g.keyW = w; g.keyD = h; g.keyA = a; g.dFlat = 0; g.shaftB = d;
      B.draft = B.draft && !!(GW.UI && GW.UI.dragging);
      Gears.rebuild(g); changed = true;
    });
  });
  if(changed) solveAll.apply(Layout, arguments);
  busy = false;
};

/* ---------------- drawing the shafts ---------------- */
const made = new Map();       // first gear id -> { group }
const Z = new T.Vector3(0, 0, 1), tmp = new T.Vector3();
let unit, box, steel, keySteel;
const make = () => {
  if(!unit){
    unit = new T.CylinderGeometry(1, 1, 1, 32); unit.rotateX(Math.PI / 2);
    box = new T.BoxGeometry(1, 1, 1);
    steel = new T.MeshStandardMaterial({ color: 0xb9c0ca, metalness: 0.75, roughness: 0.3 });
    keySteel = new T.MeshStandardMaterial({ color: 0x6f7884, metalness: 0.7, roughness: 0.4 });
  }
  const g = new T.Group(), rod = new T.Mesh(unit, steel), key = new T.Mesh(box, keySteel);
  g.add(rod, key);
  GW.Scene.root.parent.add(g);
  return { g, rod, key };
};
const update = Layout.update;
Layout.update = function(dt){
  update.apply(Layout, arguments);
  if(!GW.Scene || !GW.Scene.root || Gears.root !== GW.Scene.root) return;
  const seen = new Set();
  shafts().forEach(m => {
    const first = m[0].g;
    if(!first.mesh.parent) return;
    seen.add(first.id);
    let x = made.get(first.id); if(!x) made.set(first.id, x = make());
    const axis = tmp.copy(Z).applyQuaternion(first.rt.quat);
    let lo = Infinity, hi = -Infinity, lo2 = Infinity, hi2 = -Infinity, sc = 1;
    m.forEach(({ g }) => {
      const at = g.mesh.position.clone().sub(first.mesh.position).dot(axis), z0 = g.info.z0, z1 = g.info.z1;
      lo2 = Math.min(lo2, at + z0); hi2 = Math.max(hi2, at + z1);
      lo = Math.min(lo, at + z0 - g.hubDown); hi = Math.max(hi, at + z1 + g.hubUp);
      sc = Math.min(sc, g.scale == null ? 1 : g.scale);
    });
    const r = first.bore / 2, over = Math.max(3, r);
    x.g.position.copy(first.mesh.position);
    x.g.quaternion.copy(first.mesh.quaternion);          // turns with the gears
    x.g.visible = m.some(({ g }) => g.mesh.visible);
    x.rod.scale.set(r - 0.04, r - 0.04, Math.max((hi - lo + 2 * over) * sc, 0.01));
    x.rod.position.set(0, 0, (lo + hi) / 2);
    const a = Math.PI + (first.keyA || 0), kh = first.keyD + Math.min(first.keyD, r * 0.35), mid = r - (kh - first.keyD) + kh / 2 - 0.04;
    x.key.scale.set(kh, Math.max(first.keyW - 0.08, 0.2), Math.max((hi2 - lo2 + 1) * sc, 0.01));
    x.key.position.set(mid * Math.cos(a), mid * Math.sin(a), (lo2 + hi2) / 2);
    x.key.rotation.z = a;
  });
  made.forEach((x, id) => { if(!seen.has(id)){ x.g.parent && x.g.parent.remove(x.g); made.delete(id); } });
};
GW.Shaft = { shafts, keyFor, count: () => made.size };
})();
