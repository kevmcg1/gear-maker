"use strict";
/* Gear Maker — drag anything into the 3D view: gear types, samples, gears already on the table, saved setups
   and STL / OBJ models. A see-through ghost shows where it will land, and it snaps into mesh near a partner. */
(function(){
const T = THREE, U = GW.U, G = () => GW.Gears, UI = GW.UI, esc = U.esc;
const $ = id => document.getElementById(id);

const ghostMat = new T.MeshStandardMaterial({ color: 0x5b93ea, transparent: true, opacity: 0.5, depthWrite: false, roughness: 0.6 });
const OK = 0x5b93ea, BAD = 0xf0636f;

const D = GW.Drop = {
  active: null,

  /* the spot on the table under the pointer */
  point(x, y){
    const S = GW.Scene, r = S.renderer.domElement.getBoundingClientRect(), ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2((x - r.left) / r.width * 2 - 1, -(y - r.top) / r.height * 2 + 1), S.camera);
    const dir = ray.ray.direction;
    const n = Math.abs(dir.z) > 0.25 ? new T.Vector3(0, 0, 1) : dir.clone().negate();      // edge-on: use a plane facing the camera
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(n, Math.abs(dir.z) > 0.25 ? new T.Vector3() : S.orbit.target.clone());
    return ray.ray.intersectPlane(plane, new T.Vector3()) || S.orbit.target.clone();
  },
  over(x, y){ const el = document.elementFromPoint(x, y); return !!el && !!el.closest && !!el.closest('#stage'); },

  /* work on a throw-away table, leaving the real one alone */
  offTable(store, fn){
    const gs = G(), saved = { list: gs.list, order: gs.order, root: gs.root, nextId: gs.nextId, listeners: gs.listeners, stagger: gs._stagger, anim: GW.Anim, drives: GW.Drives.items };
    gs.list = store.list; gs.order = []; gs.root = store.root; gs.nextId = store.nextId; gs.listeners = []; gs._stagger = null; GW.Anim = null;
    try { return fn(); }
    finally { store.list = gs.list; store.nextId = gs.nextId; gs.list = saved.list; gs.order = saved.order; gs.root = saved.root; gs.nextId = saved.nextId; gs.listeners = saved.listeners; gs._stagger = saved.stagger; GW.Anim = saved.anim; gs.dirty = true; GW.Layout.solveAll(); }
  },

  /* where a meshed partner of `target` would sit, relative to it */
  rel(a, target, mode, angle, span){
    const key = target.id + ':' + mode;
    let s = a.pairs.get(key);
    if(!s){
      s = { list: [], root: new T.Group(), nextId: 1 };
      D.offTable(s, () => {
        const settings = g => { const o = {}; Object.keys(GW.Types.BASE).forEach(k => { o[k] = g[k]; }); delete o.type; return o; };
        const P = G().add(target.type, Object.assign(settings(target), { parentId: null, px: 0, py: 0, pz: 0, rx: 0, ry: 0, rz: 0 }));
        const C = G().add(a.type, a.settings ? Object.assign(settings(a.settings), { parentId: null, px: 0, py: 0 }) : { px: 0, py: 0 });
        GW.meshAuto(C, P, mode === 'shaft' ? 'same shaft' : 'mesh');
        s.P = P; s.C = C;
      });
      a.pairs.set(key, s);
    }
    return D.offTable(s, () => {
      s.C.meshAngle = angle;
      if(span != null) s.C.meshOffset = span;
      G().dirty = true; GW.Layout.solveAll();
      const inv = s.P.rt.quat.clone().invert();
      return { pos: s.C.rt.pos.clone().sub(s.P.rt.pos).applyQuaternion(inv), quat: inv.clone().multiply(s.C.rt.quat) };
    });
  },

  /* the gear the pointer is close enough to mesh with */
  snap(a, p){
    if(!a.type) return null;
    let best = null;
    G().list.forEach(t => {
      if(a.skip.has(t.id) || t.visible === false) return;
      const f = GW.Types.FORMS[a.type], me = a.settings || (f ? { type: f.base, form: a.type } : { type: a.type });
      const kind = GW.Compat.mates(t, me) && GW.Compat.kindOf(t.type, me.type);
      const local = p.clone().sub(t.rt.pos).applyQuaternion(t.rt.quat.clone().invert());
      const d = Math.hypot(local.x, local.y), R = G().reach(t);
      const shaft = d < Math.max(R * 0.3, 4) && !['rack', 'internal', 'splinehub'].includes(t.type) && !['rack', 'internal', 'splinehub'].includes(a.type);
      if(!kind && !shaft) return;
      const flex = kind === 'chain' || kind === 'belt';
      const limit = flex ? R + a.R + 140 : R + a.R + 8;
      const score = d - R;
      if(d <= limit && (!best || score < best.score)) best = { t, kind, score, d, mode: shaft ? 'shaft' : 'mesh', angle: Math.round(U.deg(Math.atan2(local.y, local.x)) / 5) * 5, span: !shaft && flex ? Math.max(5, Math.round(d - GW.Calc.pitchR(t) - a.R)) : null };
    });
    return best;
  },

  /* ---- starting a drag ---- */
  payload(el){
    if(el.dataset.t){
      const type = el.dataset.t, e = GW.Preview.forType(type), R = GW.Types.TYPES[type] ? GW.Calc.pitchR(GW.Types.defaults(type)) : 20;
      return { kind: 'type', type, label: GW.Types.TYPES[type].label, group: e.group, R: isFinite(R) ? R : 25, skip: new Set() };
    }
    if(el.matches('.sbtn')){
      const p = GW.Presets.find(x => x.id === el.dataset.id); if(!p) return null;
      GW.Preview.init();
      return { kind: 'sample', p, label: p.name, group: GW.Preview.forSample(p).group, skip: new Set() };
    }
    const g = G().get(+el.dataset.id); if(!g) return null;
    const all = [g].concat(G().descendants(g.id)), group = new T.Group(), inv = g.rt.quat.clone().invert();
    all.forEach(x => {
      const m = new T.Mesh(x.mesh.geometry, ghostMat);
      m.position.copy(x.rt.pos).sub(g.rt.pos);
      m.quaternion.copy(x.mesh.quaternion);
      group.add(m);
    });
    return { kind: 'gear', id: g.id, type: all.length === 1 ? g.type : g.type, settings: g, label: g.name, group, own: inv, R: GW.Calc.pitchR(g) || G().reach(g), skip: new Set(all.map(x => x.id)) };
  },

  start(el, x, y){
    const a = D.payload(el); if(!a) return false;
    GW.Preview.hide(); UI.closeModal(); UI.drawer(null);
    a.pairs = new Map();
    // ghost: the same shapes in one see-through material (shared geometry is never disposed here)
    const ghost = new T.Group();
    a.group.updateMatrixWorld(true);
    a.group.traverse(o => {
      if(!o.isMesh || o.isInstancedMesh) return;
      const m = new T.Mesh(o.geometry, ghostMat);
      const w = o.matrixWorld.clone();
      if(a.group.parent) w.premultiply(a.group.parent.matrixWorld.clone().invert());
      w.decompose(m.position, m.quaternion, m.scale);
      ghost.add(m);
    });
    ghost.visible = false;
    GW.Scene.scene.add(ghost);
    const chip = U.make('div', 'dchip'); chip.innerHTML = '<b>' + esc(a.label) + '</b><span></span>'; document.body.appendChild(chip);
    Object.assign(a, { ghost, chip, goal: new T.Vector3(), goalQ: new T.Quaternion(), placed: false, x, y, last: performance.now() });
    D.active = a;
    document.body.classList.add('dragging');
    requestAnimationFrame(() => chip.classList.add('on'));
    D.move(x, y);
    const tick = now => {
      if(D.active !== a) return;
      const k = 1 - Math.exp(-Math.min(now - a.last, 60) / 55); a.last = now;
      ghost.position.lerp(a.goal, k); ghost.quaternion.slerp(a.goalQ, k);
      GW.Scene._wake = Math.max(GW.Scene._wake || 0, 2);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    return true;
  },

  move(x, y){
    const a = D.active; if(!a) return;
    a.x = x; a.y = y;
    a.chip.style.transform = `translate(${x + 14}px, ${y + 16}px)`;
    const inside = D.over(x, y);
    a.ghost.visible = inside;
    $('stage').classList.toggle('droptarget', inside);
    const hint = a.chip.querySelector('span');
    if(!inside){ hint.textContent = 'Drag into the 3D view'; a.snapped = null; return; }
    const p = D.point(x, y), s = a.kind === 'sample' ? null : D.snap(a, p);
    a.snapped = s; a.at = p;
    if(s){
      const r = D.rel(a, s.t, s.mode, s.angle, s.span);
      a.goal.copy(r.pos).applyQuaternion(s.t.rt.quat).add(s.t.rt.pos);
      a.goalQ.copy(s.t.rt.quat).multiply(r.quat);
      if(a.kind === 'gear') a.goalQ.multiply(a.own);
      hint.textContent = (s.mode === 'shaft' ? 'Same shaft as ' : 'Mesh with ') + s.t.name;
    } else {
      a.goal.copy(p); a.goalQ.identity();
      hint.textContent = 'Place here';
    }
    if(!a.placed){ a.ghost.position.copy(a.goal); a.ghost.quaternion.copy(a.goalQ); a.placed = true; }
    // red when it would sit on top of something it does not mesh with
    const mine = a.kind === 'sample' ? 30 : a.R;
    const hit = G().list.some(t => !a.skip.has(t.id) && (!s || t !== s.t) && Math.abs(t.rt.pos.z - a.goal.z) < t.thick && Math.hypot(t.rt.pos.x - a.goal.x, t.rt.pos.y - a.goal.y) < (G().reach(t) + mine) * 0.92);
    ghostMat.color.setHex(hit ? BAD : OK);
    if(hit) hint.textContent += ' · overlaps';
    a.chip.classList.toggle('bad', hit);
  },

  end(commit){
    const a = D.active; if(!a) return;
    D.active = null;
    document.body.classList.remove('dragging');
    $('stage').classList.remove('droptarget');
    GW.Scene.scene.remove(a.ghost);
    a.chip.classList.remove('on'); setTimeout(() => a.chip.remove(), 200);
    GW.Scene._wake = 30;
    a.pairs.forEach(s => s.list.forEach(g => { g.mesh.geometry.dispose(); g.mesh.material.dispose(); }));
    if(commit && D.over(a.x, a.y)) D.drop(a);
  },

  drop(a){
    const gs = G(), s = a.snapped, p = a.at;
    GW.History.commit();
    let made = [];
    if(a.kind === 'sample'){
      gs._stagger = { n: 0, step: 70 };
      try { made = a.p.build(+p.x.toFixed(2), +p.y.toFixed(2)); } finally { gs._stagger = null; }
    } else {
      let g;
      if(a.kind === 'type') g = gs.add(a.type, { px: +p.x.toFixed(2), py: +p.y.toFixed(2) });
      else {
        g = gs.get(a.id); if(!g) return;
        if(g.parentId) gs.unlink(g.id);
        gs.set(g, 'px', +p.x.toFixed(2)); gs.set(g, 'py', +p.y.toFixed(2));
      }
      if(s){
        gs.dirty = true; GW.Layout.solveAll();
        GW.meshAuto(g, s.t, s.mode === 'shaft' ? 'same shaft' : 'mesh');
        gs.set(g, 'meshAngle', s.angle);
        if(s.span != null) gs.set(g, 'meshOffset', s.span);
      }
      made = [g];
    }
    D.settle(made, s ? made[0].name + (s.mode === 'shaft' ? ' put on the shaft of ' : ' meshed with ') + s.t.name + '.' : (a.kind === 'sample' ? a.label + ' added.' : made[0].name + ' placed.'));
  },

  /* after anything lands: solve, select it and run the overlap check */
  settle(made, message){
    const gs = G();
    gs.dirty = true; GW.Layout.solveAll(); GW.Layout.update(0);
    UI.selId = null; UI.select(made[0].id);
    GW.Solve.refresh();
    GW.History.commit();
    const ids = new Set(made.map(g => g.id));
    const hits = GW.Clash.find().filter(c => c.ids.some(id => ids.has(id)));
    const unfit = made.some(g => g.parentId && UI.statusOf(g) && !UI.statusOf(g).ok);
    if(hits.length || unfit){ UI.toggleFeedback(false); UI.toast(message + ' ' + (hits.length ? 'It overlaps another part' : 'It does not fit yet') + ' — use "Fix this" below.', 5000); }
    else UI.toast(message);
    UI.mark({ list: 1, fb: 1, props: 1 });
  },

  /* ---- saved setups from disk: added at the drop point, nothing is thrown away ---- */
  addProject(data, at){
    if(!data || (data.app !== 'gear-maker' && data.app !== 'gearworks') || !Array.isArray(data.gears)) throw new Error('not a Gear Maker setup');
    const gs = G(), list = data.gears.filter(o => GW.Types.TYPES[o.type]);
    if(!list.length) throw new Error('the setup has no gears');
    const roots = list.filter(o => o.parentId == null);
    const cx = roots.reduce((s, o) => s + (o.px || 0), 0) / (roots.length || 1), cy = roots.reduce((s, o) => s + (o.py || 0), 0) / (roots.length || 1);
    GW.History.commit();
    const ids = {}, made = [];
    gs._stagger = { n: 0, step: 70 };
    list.forEach(o => {
      const over = Object.assign({}, o); delete over.id; delete over.parentId;
      const g = gs.add(o.type, Object.assign(over, { px: (o.px || 0) - cx + at.x, py: (o.py || 0) - cy + at.y }));
      ids[o.id] = g.id; made.push(g);
    });
    gs._stagger = null;
    list.forEach(o => {
      if(o.parentId == null || !ids[o.parentId]) return;
      const c = gs.get(ids[o.id]); c.parentId = ids[o.parentId];
      ['linkKind', 'meshAngle', 'shaftAngle', 'meshOffset', 'shaftOffset', 'shaftPhase'].forEach(k => { if(o[k] != null) c[k] = o[k]; });
    });
    D.settle(made, made.length + ' gear' + (made.length > 1 ? 's' : '') + ' added from the file.');
    GW.Scene.fit();
  },

  file(f, at){
    const ext = (f.name.split('.').pop() || '').toLowerCase();
    if(f.size > 40e6){ UI.toast(f.name + ' is over 40 MB, too big to open here.', 5000); return; }
    if(!['json', 'stl', 'obj'].includes(ext)){
      UI.toast(ext === 'step' || ext === 'stp' ? 'STEP files cannot be read here. Save the model as STL or OBJ and drop that.' : 'Cannot open .' + ext + '. Drop a saved setup (.json), or an STL or OBJ model.', 6000);
      return;
    }
    const rd = new FileReader();
    rd.onload = () => {
      try {
        if(ext === 'json') D.addProject(JSON.parse(new TextDecoder().decode(rd.result)), at);
        else GW.Refs.add(f.name, ext === 'stl' ? D.stl(rd.result) : D.obj(new TextDecoder().decode(rd.result)), at);
      } catch(e){ UI.toast('Could not open ' + f.name + ': ' + e.message, 6000); }
    };
    rd.readAsArrayBuffer(f);
  },
  geometry(arr){
    if(!arr.length || arr.length % 9 || arr.some(v => !isFinite(v))) throw new Error('no readable triangles');
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(new Float32Array(arr), 3));
    geo.computeVertexNormals();
    return geo;
  },
  stl(buf){
    const v = new DataView(buf), n = buf.byteLength >= 84 ? v.getUint32(80, true) : 0, out = [];
    if(buf.byteLength === 84 + n * 50) for(let i = 0; i < n; i++) for(let k = 0; k < 9; k++) out.push(v.getFloat32(84 + i * 50 + 12 + k * 4, true));
    else { const re = /vertex\s+(\S+)\s+(\S+)\s+(\S+)/g, s = new TextDecoder().decode(buf); let m; while((m = re.exec(s))) out.push(+m[1], +m[2], +m[3]); }
    return D.geometry(out);
  },
  obj(text){
    const verts = [], out = [];
    text.split('\n').forEach(line => {
      const p = line.trim().split(/\s+/);
      if(p[0] === 'v') verts.push([+p[1], +p[2], +p[3]]);
      else if(p[0] === 'f'){
        const f = p.slice(1).map(t => { const i = parseInt(t, 10); return verts[i < 0 ? verts.length + i : i - 1]; });
        if(f.some(x => !x)) throw new Error('a face points at a missing corner');
        for(let i = 1; i + 1 < f.length; i++) out.push(...f[0], ...f[i], ...f[i + 1]);
      }
    });
    return D.geometry(out);
  },

  init(){
    // gear types in the sidebar: click to add, or drag into the view
    const sec = U.make('section'); sec.id = 'secTypes';
    sec.innerHTML = '<h2>Gear types <i class="count">' + Object.keys(GW.Types.TYPES).length + '</i></h2><p class="note">Drag one into the 3D view, or click it to add.</p><div class="tgrid"></div>';
    const grid = sec.querySelector('.tgrid');
    Object.keys(GW.Types.TYPES).forEach(t => {
      const b = U.make('button', 'tchip'); b.type = 'button'; b.dataset.t = t; b.textContent = GW.Types.TYPES[t].short;
      const show = () => { if(!D.active) GW.Preview.show({ type: t, anchor: b, side: 'right' }); };
      b.addEventListener('pointerenter', show); b.addEventListener('pointerleave', () => GW.Preview.hide());
      b.onclick = () => { GW.Preview.hide(); GW.History.commit(); const g = G().add(t); GW.Scene.fit(false, G().list); UI.drawer(null); D.settle([g], g.name + ' added.'); };
      grid.appendChild(b);
    });
    $('secSamples').before(sec);

    const SOURCES = '.tchip[data-t], #modal .card[data-t], #sampleList .sbtn, #gearList .grow[data-id]';
    let press = null, swallow = false;
    document.addEventListener('pointerdown', e => {
      const el = e.target.closest && e.target.closest(SOURCES);
      if(!el || e.button !== 0 || e.shiftKey || e.target.closest('.eye')) return;
      press = { el, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === 'touch' };
      if(press.touch){ const mine = press; press.timer = setTimeout(() => { if(press === mine && D.start(el, mine.x, mine.y)) swallow = true; }, 320); }   // hold, then drag; a swipe still scrolls
    }, true);
    document.addEventListener('pointermove', e => {
      if(D.active){ D.move(e.clientX, e.clientY); return; }
      if(!press || press.id !== e.pointerId) return;
      if(Math.hypot(e.clientX - press.x, e.clientY - press.y) < 8) return;
      if(press.touch){ clearTimeout(press.timer); press = null; return; }
      if(D.start(press.el, e.clientX, e.clientY)) swallow = true; else press = null;
    }, true);
    const up = commit => e => {
      if(press){ clearTimeout(press.timer); press = null; }
      if(D.active){ if(e.clientX != null && commit) D.move(e.clientX, e.clientY); D.end(commit); setTimeout(() => { swallow = false; }, 60); }
    };
    document.addEventListener('pointerup', up(true), true);
    document.addEventListener('pointercancel', up(false), true);
    document.addEventListener('click', e => { if(swallow){ swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
    document.addEventListener('touchmove', e => { if(D.active){ e.preventDefault(); const t = e.touches[0]; D.move(t.clientX, t.clientY); } }, { passive: false });
    document.addEventListener('touchend', () => { if(D.active){ D.end(true); setTimeout(() => { swallow = false; }, 60); } });
    document.addEventListener('keydown', e => { if(e.key === 'Escape' && D.active){ press = null; D.end(false); } });
    document.addEventListener('dragstart', e => { if(e.target.closest && e.target.closest(SOURCES)) e.preventDefault(); });

    // files from the computer
    const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    let depth = 0;
    const veil = U.make('div', 'dveil', '<b>Drop to add</b><span>Saved setup (.json), STL or OBJ model</span>'); $('stage').appendChild(veil);
    window.addEventListener('dragenter', e => { if(!hasFiles(e)) return; e.preventDefault(); depth++; $('stage').classList.add('filedrag'); });
    window.addEventListener('dragover', e => { if(!hasFiles(e)) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; });
    window.addEventListener('dragleave', e => { if(!hasFiles(e)) return; if(--depth <= 0){ depth = 0; $('stage').classList.remove('filedrag'); } });
    window.addEventListener('drop', e => {
      if(!hasFiles(e)) return;
      e.preventDefault(); depth = 0; $('stage').classList.remove('filedrag');
      const at = D.over(e.clientX, e.clientY) ? D.point(e.clientX, e.clientY) : GW.Scene.orbit.target.clone().setZ(0);
      Array.from(e.dataTransfer.files).slice(0, 8).forEach((f, i) => D.file(f, at.clone().add(new T.Vector3(i * 60, 0, 0))));
    });

    GW.Refs.init();
  }
};

/* ---- dropped STL / OBJ models: fixed reference parts, shown in gray ---- */
const R = GW.Refs = {
  list: [], mat: null, sec: null,
  init(){
    R.mat = new T.MeshStandardMaterial({ color: 0x9aa1ac, roughness: 0.7, metalness: 0.15, side: T.DoubleSide });
    R.sec = U.make('section'); R.sec.id = 'secRefs'; R.sec.hidden = true;
    R.sec.innerHTML = '<h2>Reference models</h2><p class="note">Dropped models, read as millimeters. They are not saved with the setup.</p><div class="glist" id="refList"></div>';
    $('secGears').after(R.sec);
  },
  add(name, geo, at){
    geo.computeBoundingBox();
    const bb = geo.boundingBox, c = bb.getCenter(new T.Vector3());
    geo.translate(-c.x, -c.y, -bb.min.z); geo.computeBoundingBox();
    const mesh = new T.Mesh(geo, R.mat);
    mesh.position.set(at.x, at.y, 0);
    GW.Scene.scene.add(mesh);
    const item = { name, mesh };
    R.list.push(item);
    R.render();
    GW.Scene._wake = 30;
    const mine = new T.Box3().setFromObject(mesh);
    const hit = G().list.find(g => { g.mesh.updateMatrixWorld(true); return mine.intersectsBox(new T.Box3().setFromObject(g.mesh)); });
    UI.toast(name + ' added as a reference model.' + (hit ? ' Its outer box overlaps ' + hit.name + '.' : ''), 5000);
  },
  remove(item){
    GW.Scene.scene.remove(item.mesh); item.mesh.geometry.dispose();
    R.list = R.list.filter(x => x !== item);
    R.render(); GW.Scene._wake = 30;
  },
  render(){
    const box = $('refList'); box.innerHTML = ''; R.sec.hidden = !R.list.length;
    R.list.forEach(item => {
      const s = item.mesh.geometry.boundingBox.getSize(new T.Vector3());
      const row = U.make('div', 'rrow');
      row.innerHTML = `<span><b>${esc(item.name)}</b><small>${esc([s.x, s.y, s.z].map(v => (v / 25.4).toFixed(2)).join(' × '))} in (${esc([s.x, s.y, s.z].map(v => +v.toFixed(1)).join(' × '))} mm)</small></span>`;
      const b = U.make('button', 'mini', 'Remove'); b.type = 'button'; b.onclick = () => R.remove(item);
      row.appendChild(b); box.appendChild(row);
    });
  }
};
})();
