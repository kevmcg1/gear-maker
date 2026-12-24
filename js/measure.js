"use strict";
/* Gear Maker — Measure. Click vertices, edge midpoints, circle / arc centers, any point along an edge, or the
   surface, then read the distance, the angle or a circle's diameter. Every point sticks to its gear, so the
   numbers follow when you move a gear. The same panel lists where every gear sits relative to a gear you pick,
   and that frame is used by the export (positions table, and parts placed relative to that gear). */
(function(){
const T = THREE, U = GW.U, Un = GW.Units;
const G = () => GW.Gears, esc = U.esc;
const byId = id => id == null || id === '' ? null : (G().list.find(g => String(g.id) === String(id)) || null);
const $ = id => document.getElementById(id);
const NS = 'http://www.w3.org/2000/svg';
const V = (x, y, z) => new T.Vector3(x, y, z);
const NO_CIRC = new Set(['rack', 'worm', 'elliptical', 'bevel', 'spiralbevel', 'crown']);
const KIND = { vertex: 'Vertex', mid: 'Midpoint', center: 'Center', edge: 'On edge', circle: 'On circle', face: 'On surface' };
const PRI = { vertex: 0, circle: 1, mid: 1.5, center: 2, edge: 5, face: 99 };
const THR = { vertex: 13, mid: 13, center: 15, circle: 10, edge: 8 };

/* ------------------------------------------------------------------ features of a gear's mesh */
const cache = new WeakMap();

/* circle through three points (3D): { c, n, r } or null */
function circum(p0, p1, p2){
  const a = p1.clone().sub(p0), b = p2.clone().sub(p0), cr = a.clone().cross(b), l2 = cr.lengthSq();
  if(l2 < 1e-12) return null;
  const c = a.clone().multiplyScalar(0).addScaledVector(b, a.lengthSq()).addScaledVector(a, -b.lengthSq()).cross(cr).multiplyScalar(1 / (2 * l2)).add(p0);
  return { c, n: cr.normalize(), r: c.distanceTo(p0) };
}
function fitCircle(L, loop){
  const n = L.length; if(n < (loop ? 6 : 4)) return null;
  const f = loop ? [0, Math.floor(n / 3), Math.floor(2 * n / 3)] : [0, Math.floor(n / 2), n - 1];
  const k = circum(L[f[0]], L[f[1]], L[f[2]]);
  if(!k || k.r > 1e4 || k.r < 1e-3) return null;
  const tol = 0.004 * k.r + 1e-4;
  for(let i = 0; i < n; i++){
    const d = L[i].clone().sub(k.c);
    if(Math.abs(d.length() - k.r) > tol || Math.abs(d.dot(k.n)) > tol) return null;
  }
  return k;
}

function extract(geo, f){
  const eg = new T.EdgesGeometry(geo, 28), a = eg.attributes.position.array; eg.dispose();
  if(a.length / 6 > 90000) return;                                   // far too heavy: leave it to the surface and axis snaps
  const ids = new Map(), pts = [], adj = [], edges = [], seen = new Set();
  const nid = i => {
    const k = Math.round(a[i] * 400) + ',' + Math.round(a[i + 1] * 400) + ',' + Math.round(a[i + 2] * 400);
    let n = ids.get(k); if(n === undefined){ n = pts.length; ids.set(k, n); pts.push(V(a[i], a[i + 1], a[i + 2])); adj.push([]); }
    return n;
  };
  for(let i = 0; i < a.length; i += 6){
    const u = nid(i), v = nid(i + 3); if(u === v) continue;
    const key = u < v ? u + ':' + v : v + ':' + u; if(seen.has(key)) continue; seen.add(key);
    adj[u].push(edges.length); adj[v].push(edges.length); edges.push([u, v]);
  }
  /* walk the edges into chains: from every junction or free end, then whatever is left is a closed loop */
  const used = new Uint8Array(edges.length), chains = [];
  const other = (ei, n) => edges[ei][0] === n ? edges[ei][1] : edges[ei][0];
  const walk = (s, e0) => {
    const ch = [s]; let n = s, ei = e0;
    for(;;){
      used[ei] = 1; n = other(ei, n); ch.push(n);
      if(adj[n].length !== 2 || n === s) break;
      const nx = adj[n][0] === ei ? adj[n][1] : adj[n][0]; if(used[nx]) break; ei = nx;
    }
    return ch;
  };
  for(let n = 0; n < pts.length; n++) if(adj[n].length !== 2) adj[n].forEach(ei => { if(!used[ei]) chains.push(walk(n, ei)); });
  for(let ei = 0; ei < edges.length; ei++) if(!used[ei]) chains.push(walk(edges[ei][0], ei));

  const vk = new Set(), ck = new Set();
  const addVert = p => { const k = Math.round(p.x * 200) + ',' + Math.round(p.y * 200) + ',' + Math.round(p.z * 200); if(vk.has(k)) return; vk.add(k); f.verts.push(p); };
  const addCenter = (p, label) => { const k = Math.round(p.x * 200) + ',' + Math.round(p.y * 200) + ',' + Math.round(p.z * 200); if(ck.has(k)) return; ck.add(k); f.centers.push({ p, label }); };
  const along = (L, t) => {                                          // the point a fraction t of the way along a polyline
    let tot = 0; for(let i = 1; i < L.length; i++) tot += L[i].distanceTo(L[i - 1]);
    let want = tot * t; for(let i = 1; i < L.length; i++){ const s = L[i].distanceTo(L[i - 1]); if(want <= s || i === L.length - 1) return L[i - 1].clone().lerp(L[i], s ? Math.min(want / s, 1) : 0); want -= s; }
    return L[0].clone();
  };
  const COS = Math.cos(32 * Math.PI / 180);

  chains.forEach(ch => {
    if(f.runs.length > 24000) return;
    const closed = ch.length > 3 && ch[0] === ch[ch.length - 1];
    const P = ch.map(i => pts[i]); if(closed) P.pop();
    const n = P.length; if(n < 2) return;
    const corner = [];
    for(let i = 0; i < n; i++){
      if(!closed && (i === 0 || i === n - 1)){ corner.push(i); continue; }
      const d1 = P[i].clone().sub(P[(i - 1 + n) % n]).normalize(), d2 = P[(i + 1) % n].clone().sub(P[i]).normalize();
      if(d1.dot(d2) < COS) corner.push(i);
    }
    const runs = [];
    if(closed && !corner.length) runs.push({ L: P.concat([P[0]]), loop: true });
    else {
      const m = corner.length;
      for(let k = 0; k < (closed ? m : m - 1); k++){
        const s = corner[k], e = corner[(k + 1) % m], L = []; let i = s;
        for(;;){ L.push(P[i]); if(i === e && L.length > 1) break; i = (i + 1) % n; if(!closed && i > e) break; }
        runs.push({ L, loop: false });
      }
    }
    runs.forEach(r => {
      const L = r.L, a0 = L[0], b0 = L[L.length - 1];
      if(!r.loop){
        const dir = b0.clone().sub(a0), dl = dir.length();
        if(dl > 1e-4){
          dir.divideScalar(dl); let dev = 0; for(let i = 1; i < L.length - 1; i++) dev = Math.max(dev, L[i].clone().sub(a0).cross(dir).length());
          if(dev <= 0.002 * dl + 1e-4){
            f.runs.push({ L: [a0, b0] }); addVert(a0); addVert(b0);
            if(dl > 0.3) f.mids.push({ p: a0.clone().lerp(b0, 0.5), label: 'Edge midpoint' });
            return;
          }
        }
      }
      const k = fitCircle(L, r.loop);
      if(k){
        const full = r.loop || a0.distanceTo(b0) < 1e-4;
        f.runs.push({ L, circ: { c: k.c, n: k.n, r: k.r, full, label: full ? 'Circle' : 'Arc', pts: L } });
        addCenter(k.c, full ? 'Circle center' : 'Arc center');
        if(!full){ addVert(a0); addVert(b0); f.mids.push({ p: along(L, 0.5), label: 'Arc midpoint' }); }
        return;
      }
      f.runs.push({ L }); addVert(a0); if(!r.loop) addVert(b0);
    });
  });
}

/* the things that come from the gear's settings, not its triangles: shaft axis, pitch / tip / root / base / bore circles */
function synth(g, f){
  const info = g.info || {}, T0 = g.thick || 0;
  const z0 = info.z0 != null ? info.z0 : -T0 / 2, z1 = info.z1 != null ? info.z1 : T0 / 2, zm = (z0 + z1) / 2;
  const name = g.type === 'rack' ? 'Rack origin' : 'Gear center';
  f.centers.push({ p: V(0, 0, zm), label: name + ' (shaft axis, mid-thickness)', see: true });
  if(g.type !== 'rack'){
    f.centers.push({ p: V(0, 0, z0), label: 'Shaft axis, back face', see: true });
    f.centers.push({ p: V(0, 0, z1), label: 'Shaft axis, front face', see: true });
  }
  if(NO_CIRC.has(g.type)) return;
  const defs = [];
  let pr = NaN; try { pr = GW.Calc.pitchR(g); } catch(e){}
  const pitch = info.pitchR != null ? info.pitchR : pr;
  if(isFinite(pitch) && pitch > 0) defs.push(['Pitch circle', pitch, zm]);
  if(info.tipR > 0) defs.push(['Tip circle', info.tipR, zm]);
  if(info.rootR > 0) defs.push(['Root circle', info.rootR, zm]);
  if(info.baseR > 0) defs.push(['Base circle', info.baseR, zm]);
  if(g.bore > 0) defs.push(['Bore', g.bore / 2, z1]);
  defs.forEach(([label, r, z]) => {
    const L = []; for(let i = 0; i <= 120; i++){ const t = i / 120 * Math.PI * 2; L.push(V(r * Math.cos(t), r * Math.sin(t), z)); }
    f.runs.push({ L, circ: { c: V(0, 0, z), n: V(0, 0, 1), r, full: true, label, pts: L }, synth: true });
  });
  if(g.bore > 0){                                                     // a fitted circle of the same size would only double it up
    f.runs = f.runs.filter(r => !(r.circ && !r.synth && Math.abs(r.circ.r - g.bore / 2) < 0.06 * g.bore + 0.05 && r.circ.c.x * r.circ.c.x + r.circ.c.y * r.circ.c.y < 0.01));
  }
}

function features(g){
  const geo = g.mesh.geometry; let f = cache.get(geo);
  if(f) return f;
  f = { runs: [], verts: [], mids: [], centers: [] }; cache.set(geo, f);
  try { extract(geo, f); } catch(e){ console.warn('measure: edges', e); }
  try { synth(g, f); } catch(e){ console.warn('measure: axes', e); }
  return f;
}

/* ------------------------------------------------------------------ frames and positions */
const rigid = g => new T.Matrix4().compose(g.mesh.position, g.rt && g.rt.quat ? g.rt.quat : g.mesh.quaternion, V(1, 1, 1));
const frameInv = ref => ref ? rigid(ref).invert() : new T.Matrix4();

/* gears in assembly order: each driver, then everything it drives */
function order(list){
  const Gs = G(), out = [], seen = new Set();
  const visit = g => { if(seen.has(g.id)) return; seen.add(g.id); out.push(g); Gs.children(g.id).forEach(visit); };
  Gs.list.filter(g => !g.parentId).forEach(visit); Gs.list.forEach(visit);
  return list ? out.filter(g => list.includes(g)) : out;
}
const nz = v => Math.abs(v) < 5e-7 ? 0 : v;

function positions(refId, subset){
  const ref = byId(refId), inv = frameInv(ref), rd = 180 / Math.PI;
  const gears = order(subset), rows = [];
  gears.forEach((g, i) => {
    const m = inv.clone().multiply(rigid(g)), p = V(0, 0, 0).applyMatrix4(m);
    const ax = V(0, 0, 1).transformDirection(m), e = new T.Euler().setFromRotationMatrix(m, 'XYZ');
    const row = {
      order: i + 1, id: g.id, name: g.name || g.type, type: g.type, teeth: g.type === 'worm' ? g.starts : g.z,
      pos: [nz(p.x), nz(p.y), nz(p.z)], axis: [nz(ax.x), nz(ax.y), nz(ax.z)], euler: [nz(e.x * rd), nz(e.y * rd), nz(e.z * rd)],
      matrix: m.clone().transpose().toArray().map(nz), isRef: !!ref && ref.id === g.id
    };
    if(ref && ref.id !== g.id){
      row.dist = p.length();
      row.angle = Math.acos(Math.min(1, Math.abs(ax.z))) * rd;        // angle between this shaft and the reference shaft
    }
    rows.push(row);
  });
  return { frame: ref ? (ref.name || ref.type) : 'World', frameId: ref ? ref.id : null, rows };
}
const f4 = v => String(+(+v).toFixed(4));
function csv(P){
  const q = s => '"' + String(s).replace(/"/g, '""') + '"';
  const head = ['order', 'name', 'type', 'teeth', 'x_mm', 'y_mm', 'z_mm', 'x_in', 'y_in', 'z_in', 'axis_x', 'axis_y', 'axis_z', 'rot_x_deg', 'rot_y_deg', 'rot_z_deg', 'center_dist_mm', 'center_dist_in', 'shaft_angle_deg', 'file'];
  const lines = [head.join(',')];
  P.rows.forEach(r => lines.push([r.order, q(r.name), r.type, r.teeth, ...r.pos.map(f4), ...r.pos.map(v => f4(v / 25.4)), ...r.axis.map(f4), ...r.euler.map(f4),
    r.dist != null ? f4(r.dist) : '', r.dist != null ? f4(r.dist / 25.4) : '', r.angle != null ? f4(r.angle) : '', q(r.file || '')].join(',')));
  return '# Frame: ' + P.frame + ' (X, Y, Z of each shaft origin at mid-thickness; Z up; millimeters and inches)\n' + lines.join('\n') + '\n';
}
function json(P){
  return JSON.stringify({
    app: 'Gear Maker', units: 'mm', frame: P.frame, note: 'pos = shaft origin at mid-thickness; axis = direction of the shaft (+Z of the gear); matrix = 4x4 row-major, gear frame -> this frame.',
    parts: P.rows.map(r => ({ order: r.order, name: r.name, type: r.type, teeth: r.teeth, file: r.file || null, position_mm: r.pos.map(f4).map(Number), axis: r.axis.map(f4).map(Number),
      rotation_xyz_deg: r.euler.map(f4).map(Number), center_distance_mm: r.dist != null ? +f4(r.dist) : null, shaft_angle_deg: r.angle != null ? +f4(r.angle) : null, matrix: r.matrix.map(v => +(+v).toFixed(6)) }))
  }, null, 2);
}

/* ------------------------------------------------------------------ the tool */
const M = GW.Measure = {
  on: false, mode: 'dist', items: [], pending: [], hov: null, ref: null, _id: 0, _ver: -1,
  positions, csv, json, frameInv, order, byId,

  init(stage){
    M.stage = stage;
    M.layer = document.createElement('div'); M.layer.className = 'mlayer'; M.layer.setAttribute('aria-hidden', 'true');
    M.svg = document.createElementNS(NS, 'svg'); M.layer.appendChild(M.svg);
    stage.appendChild(M.layer);
    const P = M.panel = document.createElement('div'); P.className = 'mpanel'; P.id = 'mpanel'; P.setAttribute('role', 'dialog'); P.setAttribute('aria-label', 'Measure');
    P.innerHTML = `
      <div class="mp-head"><b>Measure &amp; position</b><span class="mp-hb"><button type="button" class="mp-x" id="mpMin" aria-label="Collapse the measure panel" aria-expanded="true"><svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg></button><button type="button" class="mp-x" id="mpClose" aria-label="Close measure"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></span></div>
      <div class="mp-hint" id="mpHint"></div>
      <div class="mp-live" id="mpLive"></div>
      <div class="mp-tabs" id="mpTabs" role="tablist"><button type="button" data-t="m" aria-pressed="true">Measure</button><button type="button" data-t="p" aria-pressed="false">Positions</button></div>
      <div class="mp-pane" data-p="m">
      <div class="mp-seg" id="mpMode" role="group" aria-label="What to measure">
        <button type="button" data-m="dist" aria-pressed="true" data-tip="Distance&#10;Click two points.">
          <svg viewBox="0 0 24 24"><path d="M4 12h16M4 8v8M20 8v8"/></svg><span>Distance</span></button>
        <button type="button" data-m="angle" aria-pressed="false" data-tip="Angle&#10;Click three points. The middle one is the corner.">
          <svg viewBox="0 0 24 24"><path d="M5 19 19 19M5 19 16 6M10 19a5 5 0 0 0-1.5-3.5"/></svg><span>Angle</span></button>
        <button type="button" data-m="dia" aria-pressed="false" data-tip="Circle&#10;Click a circle or arc for its diameter and radius.">
          <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><path d="M7 17 17 7"/></svg><span>Circle</span></button>
      </div>
      <div class="mp-snaps" aria-hidden="true">
        <span><svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12"/></svg>Vertex</span>
        <span><svg viewBox="0 0 24 24"><path d="M12 5 20 19H4z"/></svg>Midpoint</span>
        <span><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><path d="M12 8v8M8 12h8"/></svg>Center</span>
        <span><svg viewBox="0 0 24 24"><path d="M12 4 20 12 12 20 4 12z"/></svg>On edge</span>
      </div>
      <div class="mp-sec">
        <div class="mp-title"><span>Measurements</span><span class="mp-acts"><button type="button" id="mpCopy" data-tip="Copy all&#10;Copies every measurement as text.">Copy</button><button type="button" id="mpClear">Clear</button></span></div>
        <div class="mp-list" id="mpList"></div>
      </div>
      </div>
      <div class="mp-pane" data-p="p">
      <div class="mp-sec first">
        <div class="mp-title"><span>Positions relative to</span></div>
        <select id="mpRef" aria-label="Reference gear"></select>
        <div class="mp-tbl" id="mpTbl"></div>
        <div class="mp-btns"><button type="button" id="mpTCopy">Copy table</button><button type="button" id="mpTCsv">Save CSV</button><button type="button" class="go" id="mpTExp">Export STEP in this frame</button></div>
      </div>
      </div>`;
    P.dataset.tab = 'm';
    stage.appendChild(P);

    const S = GW.Scene, D = GW.Drag, canvas = S.renderer.domElement;
    /* while measuring, a click picks a point instead of a gear, and dragging a gear turns the view instead of moving it */
    const arm0 = D.arm; D.arm = function(){ if(M.on){ D.armed = null; return false; } return arm0.apply(this, arguments); };
    const pick0 = S.pick; S.pick = function(x, y){ if(M.on) return M.click(x, y); return pick0.apply(this, arguments); };
    const hov0 = S.hover; S.hover = function(x, y){ if(M.on) return M.move(x, y); return hov0.apply(this, arguments); };
    const set0 = S.setHover; S.setHover = function(id){ if(M.on){ if(id == null) M.leave(); return; } return set0.apply(this, arguments); };
    canvas.addEventListener('pointerdown', () => { if(M.on){ M.hov = null; M.draw(); } });

    P.querySelectorAll('#mpTabs button').forEach(b => b.onclick = () => { P.dataset.tab = b.dataset.t; P.querySelectorAll('#mpTabs button').forEach(x => x.setAttribute('aria-pressed', x === b)); if(b.dataset.t === 'p') M.renderTable(); });
    $('mpMin').onclick = () => { const c = P.classList.toggle('min'); $('mpMin').setAttribute('aria-expanded', !c); };
    $('mpClose').onclick = () => M.set(false);
    $('measureBtn').onclick = () => M.set(!M.on);
    P.querySelectorAll('#mpMode button').forEach(b => b.onclick = () => M.setMode(b.dataset.m));
    $('mpClear').onclick = () => { M.items = []; M.pending = []; M.renderList(); M.draw(); };
    $('mpCopy').onclick = () => M.copy(M.summary(), 'Measurements copied.');
    $('mpRef').onchange = e => { M.ref = e.target.value || null; M.renderList(); M.renderTable(); M.draw(); };
    $('mpTCopy').onclick = () => { const P2 = positions(M.ref); M.copy(csv(P2), 'Positions copied (CSV).'); };
    $('mpTCsv').onclick = () => { const P2 = positions(M.ref); GW.Export.download([{ name: 'gear-positions.csv', data: new TextEncoder().encode(csv(P2)), mime: 'text/csv' }], 'gear-positions'); };
    $('mpTExp').onclick = () => {
      GW.UI.exportState = Object.assign(GW.UI.exportState || {}, { format: 'step', pose: 'rel', ref: M.ref || (G().list[0] && G().list[0].id), split: true, table: true });
      GW.UI.openExport('all');
    };
    document.addEventListener('keydown', e => {
      if(e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target; if(t && t.matches && t.matches('input,select,textarea')) return;
      if(document.querySelector('.modal-bg.show')) return;
      if(e.key === 'm' || e.key === 'M'){ e.preventDefault(); M.set(!M.on); }
      else if(e.key === 'Escape' && M.on){ if(M.pending.length){ M.pending = []; M.hint(); M.draw(); } else M.set(false); }
    });
    window.addEventListener('resize', () => M.draw());
    M.hint(); M.renderList();
  },

  set(on){
    on = !!on; if(on === M.on) return;
    M.on = on;
    const UI = GW.UI, S = GW.Scene;
    M.panel.classList.toggle('show', on); M.layer.classList.toggle('show', on);
    $('measureBtn').setAttribute('aria-pressed', on);
    S.renderer.domElement.classList.toggle('measuring', on); M.stage.classList.toggle('measuring', on);
    if(on){
      if(window.innerWidth <= 640){ M.panel.classList.add('min'); $('mpMin').setAttribute('aria-expanded', false); }
      M._wasSpin = G().spin; if(G().spin) UI.setPlaying(false);          // a turning gear cannot be pointed at
      if(!M.ref || !byId(M.ref)) M.ref = (G().list.find(g => !g.parentId) || G().list[0] || {}).id || null;
      M.fillRef(); M.renderList(); M.renderTable(); M.hint();
      setTimeout(() => G().list.forEach(g => { try { if(g.mesh.visible) features(g); } catch(e){} }), 60);   // warm the edge cache
    } else {
      M.hov = null; M.pending = [];
      if(M._wasSpin) UI.setPlaying(true);
    }
    S.wake(30); M.draw();
  },
  setMode(m){
    M.mode = m; M.pending = [];
    M.panel.querySelectorAll('#mpMode button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === m));
    M.hint(); M.draw();
  },
  hint(){
    const n = M.pending.length, h = {
      dist: ['Click the first point.', 'Click the second point.'],
      angle: ['Click the first point.', 'Click the corner point.', 'Click the last point.'],
      dia: ['Click on a circle or an arc.']
    }[M.mode];
    $('mpHint').textContent = h[Math.min(n, h.length - 1)] + (n ? '  Esc cancels.' : '');
  },
  leave(){ if(M.hov){ M.hov = null; M.draw(); } },

  /* ---------- finding the point under the pointer ---------- */
  snapAt(x, y){
    const S = GW.Scene, cam = S.camera, canvas = S.renderer.domElement, r = canvas.getBoundingClientRect();
    const W = r.width, H = r.height, mx = x - r.left, my = y - r.top;
    cam.updateMatrixWorld(); cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
    const VP = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    const cands = [], dia = M.mode === 'dia', pt = { x: 0, y: 0 }, pt2 = { x: 0, y: 0 };
    const scr = (e, p, o) => { const w = e[3] * p.x + e[7] * p.y + e[11] * p.z + e[15]; o.x = ((e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) / w * 0.5 + 0.5) * W; o.y = (-(e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) / w * 0.5 + 0.5) * H; };
    G().list.forEach(g => {
      if(!g.mesh.visible || (g.scale != null && g.scale < 0.3)) return;
      g.mesh.updateMatrixWorld(true);
      const f = features(g), e = new T.Matrix4().multiplyMatrices(VP, g.mesh.matrixWorld).elements;
      const push = (kind, d, p, label, extra) => cands.push(Object.assign({ kind, d, score: d + PRI[kind] * 2.5, g, l: p, label }, extra));
      if(!dia){
        f.verts.forEach(p => { scr(e, p, pt); const d = Math.hypot(pt.x - mx, pt.y - my); if(d < THR.vertex) push('vertex', d, p, 'Vertex'); });
        f.mids.forEach(m => { scr(e, m.p, pt); const d = Math.hypot(pt.x - mx, pt.y - my); if(d < THR.mid) push('mid', d, m.p, m.label); });
        f.centers.forEach(c => { scr(e, c.p, pt); const d = Math.hypot(pt.x - mx, pt.y - my); if(d < THR.center) push('center', d, c.p, c.label, { see: c.see }); });
      }
      f.runs.forEach(run => {
        if(dia && !run.circ) return;
        const L = run.L;
        scr(e, L[0], pt);
        for(let i = 1; i < L.length; i++){
          scr(e, L[i], pt2);
          const dx = pt2.x - pt.x, dy = pt2.y - pt.y, l2 = dx * dx + dy * dy;
          if(Math.min(pt.x, pt2.x) - 10 < mx && mx < Math.max(pt.x, pt2.x) + 10 && Math.min(pt.y, pt2.y) - 10 < my && my < Math.max(pt.y, pt2.y) + 10){
            let t = l2 > 1e-9 ? ((mx - pt.x) * dx + (my - pt.y) * dy) / l2 : 0; t = Math.max(0, Math.min(1, t));
            const d = Math.hypot(pt.x + dx * t - mx, pt.y + dy * t - my);
            if(d < THR.edge + (run.circ ? 2 : 0)) push(run.circ ? 'circle' : 'edge', d, L[i - 1].clone().lerp(L[i], t), run.circ ? 'On ' + run.circ.label.toLowerCase() : 'On edge', { circ: run.circ, see: run.synth });
          }
          pt.x = pt2.x; pt.y = pt2.y;
        }
      });
    });
    cands.sort((a, b) => a.score - b.score);
    const ray = new T.Raycaster(), ndc = new T.Vector2(), perPx = 2 * S.orbit.dist * S.HALF / H, eps = perPx * 5 + 0.03;
    const meshes = S.root.children.filter(m => m.visible);
    let tries = 0;
    for(const c of cands){
      if(tries >= 7) break;
      const w = c.l.clone().applyMatrix4(c.g.mesh.matrixWorld);
      if(!c.see){                                                  // something solid in front of it hides it
        tries++;
        const sp = w.clone().project(cam); ndc.set(sp.x, sp.y); ray.setFromCamera(ndc, cam);
        const hit = ray.intersectObjects(meshes, false)[0];
        if(hit && hit.distance < w.clone().sub(ray.ray.origin).dot(ray.ray.direction) - eps) continue;
      }
      c.w = w; return c;
    }
    if(dia) return null;
    ndc.set(mx / W * 2 - 1, -(my / H) * 2 + 1); ray.setFromCamera(ndc, cam);
    const hit = ray.intersectObjects(meshes, false)[0];
    if(!hit) return null;
    const g = G().get(hit.object.userData.id); if(!g) return null;
    return { kind: 'face', d: 0, g, l: g.mesh.worldToLocal(hit.point.clone()), w: hit.point.clone(), label: 'Point on surface' };
  },

  move(x, y){
    const now = performance.now(); if(now - (M._mt || 0) < 33) return; M._mt = now;
    M.hov = M.snapAt(x, y); M.cx = x; M.cy = y;
    M.live(); M.draw();
    GW.Scene.renderer.domElement.style.cursor = '';
  },

  /* ---------- picking ---------- */
  click(x, y){
    const c = M.snapAt(x, y); M.hov = c; M.cx = x; M.cy = y;
    if(!c){ M.draw(); if(M.mode === 'dia') GW.UI.toast('Click right on a circle or an arc.', 1800); return; }
    if(M.mode === 'dia'){
      if(!c.circ){ GW.UI.toast('That is not a circle. Click on a round edge.', 1800); return; }
      const k = c.circ;
      M.add({ t: 'dia', g: c.g, circ: { c: k.c.clone(), n: k.n.clone(), r: k.r, full: k.full, label: k.label, pts: k.pts.slice() } });
      return;
    }
    M.pending.push({ g: c.g, l: c.l.clone(), kind: c.kind, label: c.label });
    const need = M.mode === 'angle' ? 3 : 2;
    if(M.pending.length >= need){
      const p = M.pending; M.pending = [];
      M.add(M.mode === 'angle' ? { t: 'angle', p } : { t: 'dist', p });
    } else { M.hint(); M.draw(); }
  },
  add(it){
    it.id = ++M._id; M.items.push(it); M.pending = []; M.hint(); M.renderList(); M.draw();
    const el = $('mpList').lastElementChild; if(el){ el.classList.add('new'); el.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
  },
  remove(id){ M.items = M.items.filter(i => i.id !== id); M.renderList(); M.draw(); },

  /* ---------- numbers ---------- */
  world(p){ return p.l.clone().applyMatrix4(p.g.mesh.matrixWorld); },
  frameMat(){ return frameInv(byId(M.ref)); },
  fmt(mm){ return Un.pair(mm); },
  /* a signed length: plain minus sign and small gaps kept out of the way */
  sgn(mm){ return (mm < 0 ? '-' : '') + Un.pair(Math.abs(mm)); },
  frameName(){ const g = byId(M.ref); return g ? (g.name || g.type) : 'World'; },

  measure(it){
    const g = it.g;
    if(it.t === 'dia'){
      if(!G().list.includes(g)) return null;
      const sc = g.mesh.matrixWorld.getMaxScaleOnAxis(), r = it.circ.r * sc;
      return { main: (it.circ.full ? 'Ø ' : 'R ') + Un.pair(it.circ.full ? 2 * r : r), rows: [['Diameter', Un.pair(2 * r)], ['Radius', Un.pair(r)], ['Circumference', Un.pair(2 * Math.PI * r)], ['On', it.g.name || it.g.type]], title: it.circ.label };
    }
    if(it.p.some(q => !G().list.includes(q.g))) return null;
    const w = it.p.map(M.world);
    if(it.t === 'angle'){
      const a = w[0].clone().sub(w[1]), b = w[2].clone().sub(w[1]);
      if(a.lengthSq() < 1e-12 || b.lengthSq() < 1e-12) return { main: '—', rows: [], title: 'Angle' };
      const ang = Math.acos(Math.max(-1, Math.min(1, a.normalize().dot(b.normalize())))) * 180 / Math.PI;
      return { main: U.fmt(ang, 2) + '°', rows: [['Supplement', U.fmt(180 - ang, 2) + '°'], ['Corner on', it.p[1].g.name || it.p[1].g.type]], title: 'Angle', ang };
    }
    const m = M.frameMat(), a = w[0].clone().applyMatrix4(m), b = w[1].clone().applyMatrix4(m), d = b.clone().sub(a), dist = w[0].distanceTo(w[1]);
    return { main: Un.pair(dist), dist, title: 'Distance',
      rows: [['ΔX', M.sgn(d.x)], ['ΔY', M.sgn(d.y)], ['ΔZ', M.sgn(d.z)], ['Across (X, Y)', Un.pair(Math.hypot(d.x, d.y))], ['Frame', M.frameName() + (M.ref ? ' (Z = its shaft)' : ' (Z up)')]],
      ends: it.p.map(q => KIND[q.kind] + ' on ' + (q.g.name || q.g.type)) };
  },
  summary(){
    return M.items.map((it, i) => { const m = M.measure(it); if(!m) return ''; return (i + 1) + '. ' + m.title + ': ' + m.main + (m.rows.length ? ' | ' + m.rows.map(r => r[0] + ' ' + r[1]).join(' | ') : ''); }).filter(Boolean).join('\n');
  },
  copy(text, msg){
    const done = () => GW.UI.toast(msg, 1800);
    if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => M.copyOld(text, done));
    else M.copyOld(text, done);
  },
  copyOld(text, done){ const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); done(); } catch(e){} t.remove(); },

  /* ---------- panel ---------- */
  live(){
    const el = $('mpLive'), c = M.hov;
    if(!c){ el.classList.remove('on'); return; }
    const p = c.w.clone().applyMatrix4(M.frameMat());
    el.innerHTML = `<b>${esc(c.label)}</b><span>${esc(c.g.name || c.g.type)}</span><em>X ${Un.fmtD(p.x)}  Y ${Un.fmtD(p.y)}  Z ${Un.fmtD(p.z)} ${Un.unit()}</em>`;
    el.classList.add('on');
  },
  fillRef(){
    const s = $('mpRef'), cur = M.ref;
    s.innerHTML = '<option value="">World (Z up)</option>' + order().map(g => `<option value="${g.id}">${esc(g.name || g.type)}</option>`).join('');
    s.value = byId(cur) ? String(cur) : ''; M.ref = s.value || null;
  },
  renderList(){
    const L = $('mpList');
    if(!M.items.length){ L.innerHTML = '<div class="mp-empty">Nothing measured yet.</div>'; return; }
    L.innerHTML = M.items.map(it => {
      const m = M.measure(it);
      if(!m) return `<div class="mp-it gone" data-id="${it.id}"><div class="mp-main">A gear was removed</div><button type="button" class="mp-del" data-del="${it.id}" aria-label="Delete">${DEL}</button></div>`;
      return `<div class="mp-it" data-id="${it.id}"><div class="mp-top"><span class="mp-ty">${esc(m.title)}</span><div class="mp-main">${esc(m.main)}</div><button type="button" class="mp-del" data-del="${it.id}" aria-label="Delete this measurement">${DEL}</button></div>`
        + (m.rows.length ? `<div class="mp-rows">${m.rows.map(r => `<span>${esc(r[0])}</span><b>${esc(r[1])}</b>`).join('')}</div>` : '')
        + (m.ends ? `<div class="mp-ends">${m.ends.map(esc).join('  →  ')}</div>` : '') + '</div>';
    }).join('');
    L.querySelectorAll('[data-del]').forEach(b => b.onclick = e => { e.stopPropagation(); const id = +b.dataset.del, row = b.closest('.mp-it'); row.classList.add('out'); setTimeout(() => M.remove(id), 180); });
    L.querySelectorAll('.mp-it').forEach(r => { r.onmouseenter = () => { M.focus = +r.dataset.id; M.draw(); }; r.onmouseleave = () => { M.focus = null; M.draw(); }; });
  },
  renderTable(){
    const P = positions(M.ref), el = $('mpTbl');
    if(!P.rows.length){ el.innerHTML = '<div class="mp-empty">No gears on the table.</div>'; return; }
    const c = mm => `${Un.fmtD(mm)}<small>(${Un.inch ? U.fmt(mm, 2) : U.fmt(mm / 25.4, 3)})</small>`;
    el.innerHTML = `<table><thead><tr><th>#</th><th>Gear</th><th>X</th><th>Y</th><th>Z</th><th>Shaft</th><th>Center dist.</th></tr></thead><tbody>`
      + P.rows.map(r => `<tr class="${r.isRef ? 'ref' : ''}"><td>${r.order}</td><td>${esc(r.name)}</td><td>${c(r.pos[0])}</td><td>${c(r.pos[1])}</td><td>${c(r.pos[2])}</td>`
        + `<td>${r.axis.map(v => U.fmt(v, 2)).join(', ')}</td><td>${r.dist != null ? c(r.dist) : '<small>—</small>'}</td></tr>`).join('')
      + `</tbody></table><div class="mp-note">Origin: ${esc(P.frame)}. Each gear is its shaft axis at mid-thickness. Units: ${Un.unit()} (${Un.inch ? 'mm' : 'in'}).</div>`;
  },

  /* ---------- drawing over the 3D view ---------- */
  draw(){
    if(!M.layer) return;
    if(!M.on){ if(M.svg.firstChild) M.svg.innerHTML = ''; M.chips && M.chips.forEach(c => c.remove()); M.chips = null; return; }
    if(M._ver !== G().version){ M._ver = G().version; if(!M._tb){ M._tb = setTimeout(() => { M._tb = 0; if(M.on){ M.fillRef(); M.renderTable(); M.renderList(); } }, 120); } }
    const S = GW.Scene, cam = S.camera, r = S.renderer.domElement.getBoundingClientRect(), W = r.width, H = r.height;
    cam.updateMatrixWorld();
    const sp = w => { const v = w.clone().project(cam); return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H }; };
    let s = ''; const chips = new Map();
    const line = (a, b, cls) => `<line class="${cls || ''}" x1="${a.x.toFixed(1)}" y1="${a.y.toFixed(1)}" x2="${b.x.toFixed(1)}" y2="${b.y.toFixed(1)}"/>`;
    const dot = (a, cls) => `<circle class="dot ${cls || ''}" cx="${a.x.toFixed(1)}" cy="${a.y.toFixed(1)}" r="3.6"/>`;
    const chip = (id, a, text, cls) => chips.set(id, { x: a.x, y: a.y, text, cls: cls || '' });
    M.items.forEach(it => {
      const m = M.measure(it); if(!m) return;
      const cls = 'm' + (M.focus === it.id ? ' focus' : '');
      if(it.t === 'dist'){
        const a = sp(M.world(it.p[0])), b = sp(M.world(it.p[1]));
        s += line(a, b, cls) + dot(a, cls) + dot(b, cls); chip('i' + it.id, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, m.main, cls);
      } else if(it.t === 'angle'){
        const w = it.p.map(M.world), a = sp(w[0]), b = sp(w[1]), c = sp(w[2]);
        s += line(a, b, cls) + line(b, c, cls) + dot(a, cls) + dot(b, cls) + dot(c, cls);
        const ua = V(a.x - b.x, a.y - b.y, 0).normalize(), uc = V(c.x - b.x, c.y - b.y, 0).normalize(), mid = ua.clone().add(uc);
        if(mid.lengthSq() < 1e-6) mid.set(-ua.y, ua.x, 0); mid.normalize();
        chip('i' + it.id, { x: b.x + mid.x * 34, y: b.y + mid.y * 34 }, m.main, cls);
      } else {
        const g = it.g, mat = g.mesh.matrixWorld, P = it.circ.pts.map(q => sp(q.clone().applyMatrix4(mat)));
        s += `<polyline class="${cls} ring" points="${P.map(q => q.x.toFixed(1) + ',' + q.y.toFixed(1)).join(' ')}"/>`;
        const c = sp(it.circ.c.clone().applyMatrix4(mat)), e1 = sp(it.circ.pts[0].clone().applyMatrix4(mat));
        const e2 = it.circ.full ? { x: 2 * c.x - e1.x, y: 2 * c.y - e1.y } : c;
        s += line(e1, e2, cls) + dot(c, cls) + dot(e1, cls) + (it.circ.full ? dot(e2, cls) : '');
        chip('i' + it.id, { x: c.x, y: c.y - 16 }, m.main, cls);
      }
    });
    /* points waiting for their partner, with a rubber band to the pointer */
    const pw = M.pending.map(p => sp(M.world(p)));
    pw.forEach((a, i) => { s += dot(a, 'pend'); if(i) s += line(pw[i - 1], a, 'pend'); });
    const h = M.hov;
    if(h){
      const hp = sp(M.world(h));
      if(pw.length) s += line(pw[pw.length - 1], hp, 'pend rub');
      s += marker(h.kind, hp);
      chip('hov', { x: hp.x + 14, y: hp.y - 14 }, h.label + ' · ' + (h.g.name || h.g.type), 'hov');
    }
    M.svg.innerHTML = s;
    if(!M.chips) M.chips = new Map();
    M.chips.forEach((el, id) => { if(!chips.has(id)){ el.remove(); M.chips.delete(id); } });
    chips.forEach((c, id) => {
      let el = M.chips.get(id);
      if(!el){ el = document.createElement('div'); M.layer.appendChild(el); M.chips.set(id, el); }
      if(el._t !== c.text){ el._t = c.text; el.textContent = c.text; }
      const cl = 'mchip ' + c.cls; if(el._c !== cl){ el._c = cl; el.className = cl; }
      const w = el.offsetWidth || 80, hh = el.offsetHeight || 22;
      const x = Math.max(4, Math.min(W - w - 4, c.x - (c.cls.indexOf('hov') >= 0 ? 0 : w / 2))), y = Math.max(4, Math.min(H - hh - 4, c.y - hh / 2));
      el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    });
  }
};

const DEL = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
function marker(kind, p){
  const x = p.x.toFixed(1), y = p.y.toFixed(1);
  switch(kind){
    case 'vertex': return `<rect class="mk" x="${(p.x - 6).toFixed(1)}" y="${(p.y - 6).toFixed(1)}" width="12" height="12"/>`;
    case 'mid': return `<path class="mk" d="M${x} ${(p.y - 7).toFixed(1)} L${(p.x + 7).toFixed(1)} ${(p.y + 6).toFixed(1)} L${(p.x - 7).toFixed(1)} ${(p.y + 6).toFixed(1)}Z"/>`;
    case 'center': return `<circle class="mk" cx="${x}" cy="${y}" r="7"/><path class="mk" d="M${(p.x - 4).toFixed(1)} ${y}H${(p.x + 4).toFixed(1)}M${x} ${(p.y - 4).toFixed(1)}V${(p.y + 4).toFixed(1)}"/>`;
    case 'circle': return `<circle class="mk" cx="${x}" cy="${y}" r="7"/><circle class="mk fillm" cx="${x}" cy="${y}" r="2"/>`;
    case 'edge': return `<path class="mk" d="M${x} ${(p.y - 7).toFixed(1)} L${(p.x + 7).toFixed(1)} ${y} L${x} ${(p.y + 7).toFixed(1)} L${(p.x - 7).toFixed(1)} ${y}Z"/>`;
    default: return `<circle class="mk" cx="${x}" cy="${y}" r="4"/>`;
  }
}
})();
