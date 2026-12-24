/* Line work for the drawing sheets: sharp edges AND the outlines of round surfaces, split into what you can see
   and what is hidden behind the part. A small depth picture of the mesh decides which is which. */
'use strict';
(() => {
const GW = window.GW;

/* weld the mesh once: shared corners, triangles, and the triangles on each side of every edge */
function weld(geo){
  const pos = geo.attributes.position.array, idx = geo.index && geo.index.array;
  const n = idx ? idx.length : pos.length / 3;
  const verts = [], ids = new Map(), tris = [], edges = new Map();
  const vert = i => {
    const x = pos[i * 3], y = pos[i * 3 + 1], z = pos[i * 3 + 2];
    const k = Math.round(x * 2000) + ',' + Math.round(y * 2000) + ',' + Math.round(z * 2000);
    let v = ids.get(k);
    if(v === undefined){ v = verts.length / 3; verts.push(x, y, z); ids.set(k, v); }
    return v;
  };
  for(let t = 0; t + 2 < n; t += 3){
    const a = vert(idx ? idx[t] : t), b = vert(idx ? idx[t + 1] : t + 1), c = vert(idx ? idx[t + 2] : t + 2);
    if(a === b || b === c || a === c) continue;
    const ux = verts[b * 3] - verts[a * 3], uy = verts[b * 3 + 1] - verts[a * 3 + 1], uz = verts[b * 3 + 2] - verts[a * 3 + 2];
    const vx = verts[c * 3] - verts[a * 3], vy = verts[c * 3 + 1] - verts[a * 3 + 1], vz = verts[c * 3 + 2] - verts[a * 3 + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const l = Math.hypot(nx, ny, nz); if(l < 1e-10) continue;
    const f = tris.length;
    tris.push({ a, b, c, n: [nx / l, ny / l, nz / l] });
    [[a, b], [b, c], [c, a]].forEach(([p, q]) => {
      const k = p < q ? p + '_' + q : q + '_' + p;
      let e = edges.get(k); if(!e) edges.set(k, e = { p, q, f: [] });
      e.f.push(f);
    });
  }
  return { verts, tris, edges };
}

/* project(x, y, z) → [sheetX, sheetY, depth]; toward = direction from the part to the viewer */
function view(mesh, project, toward, size){
  const { verts, tris, edges } = mesh, nv = verts.length / 3, P = new Float64Array(nv * 3);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for(let i = 0; i < nv; i++){
    const q = project(verts[i * 3], verts[i * 3 + 1], verts[i * 3 + 2]);
    P[i * 3] = q[0]; P[i * 3 + 1] = q[1]; P[i * 3 + 2] = q[2];
    x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]);
  }
  const K = 3, W = Math.ceil((x1 - x0) * K) + 3, H = Math.ceil((y1 - y0) * K) + 3;
  const zb = new Float32Array(W * H).fill(-Infinity);
  tris.forEach(t => {
    const ax = (P[t.a * 3] - x0) * K + 1, ay = (P[t.a * 3 + 1] - y0) * K + 1, az = P[t.a * 3 + 2];
    const bx = (P[t.b * 3] - x0) * K + 1, by = (P[t.b * 3 + 1] - y0) * K + 1, bz = P[t.b * 3 + 2];
    const cx = (P[t.c * 3] - x0) * K + 1, cy = (P[t.c * 3 + 1] - y0) * K + 1, cz = P[t.c * 3 + 2];
    const d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if(Math.abs(d) < 1e-9) return;
    const lo = Math.max(0, Math.floor(Math.min(ax, bx, cx))), hi = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const to = Math.max(0, Math.floor(Math.min(ay, by, cy))), bo = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for(let y = to; y <= bo; y++) for(let x = lo; x <= hi; x++){
      const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d, v = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d, w = 1 - u - v;
      if(u < -0.001 || v < -0.001 || w < -0.001) continue;
      const z = u * az + v * bz + w * cz, i = y * W + x;
      if(z > zb[i]) zb[i] = z;
    }
  });
  // seen if nothing right here is nearer: look at the neighbors too, so a line on its own surface is not lost
  const eps = size * 0.006;
  const seen = (sx, sy, z) => {
    const cx = Math.round((sx - x0) * K + 1), cy = Math.round((sy - y0) * K + 1);
    for(let dy = -2; dy <= 2; dy++) for(let dx = -2; dx <= 2; dx++){
      const x = cx + dx, y = cy + dy;
      if(x < 0 || y < 0 || x >= W || y >= H || zb[y * W + x] <= z + eps) return true;
    }
    return false;
  };
  const front = f => { const n = tris[f].n; return n[0] * toward[0] + n[1] * toward[1] + n[2] * toward[2] > 1e-5; };
  const sharp = Math.cos(28 * Math.PI / 180);
  const vis = new Map(), hid = new Map();
  const keep = (map, a, b) => {
    const A = a[0].toFixed(1) + ',' + a[1].toFixed(1), B = b[0].toFixed(1) + ',' + b[1].toFixed(1);
    if(A !== B) map.set(A < B ? A + ' ' + B : B + ' ' + A, [a, b]);
  };
  edges.forEach(e => {
    if(e.f.length === 2){
      const m = tris[e.f[0]].n, n = tris[e.f[1]].n;
      if(m[0] * n[0] + m[1] * n[1] + m[2] * n[2] > sharp && front(e.f[0]) === front(e.f[1])) return;   // smooth and not an outline
    }
    const a = [P[e.p * 3], P[e.p * 3 + 1], P[e.p * 3 + 2]], b = [P[e.q * 3], P[e.q * 3 + 1], P[e.q * 3 + 2]];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = Math.max(1, Math.min(60, Math.ceil(len / 4)));
    let from = a, was = null, last = a;
    for(let i = 0; i < steps; i++){
      const t = (i + 0.5) / steps, u = (i + 1) / steps;
      const now = seen(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
      if(was !== null && now !== was){ keep(was ? vis : hid, from, last); from = last; }
      was = now; last = [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u];
    }
    keep(was ? vis : hid, from, last);
  });
  vis.forEach((v, k) => hid.delete(k));
  return { vis: [...vis.values()], hid: join([...hid.values()]) };
}

/* join short pieces that carry on in a straight line, so the dashes show as dashes */
function join(segs){
  const lines = new Map();
  segs.forEach(([a, b]) => {
    let dx = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dx, dy); if(l < 0.05) return;
    dx /= l; dy /= l;
    if(dx < -1e-6 || (Math.abs(dx) <= 1e-6 && dy < 0)){ dx = -dx; dy = -dy; }
    const off = a[0] * dy - a[1] * dx;
    const k = Math.round(Math.atan2(dy, dx) * 200) + ':' + Math.round(off * 2);
    let g = lines.get(k); if(!g) lines.set(k, g = { dx, dy, off, runs: [] });
    const s = a[0] * g.dx + a[1] * g.dy, t = b[0] * g.dx + b[1] * g.dy;
    g.runs.push([Math.min(s, t), Math.max(s, t)]);
  });
  const out = [];
  lines.forEach(g => {
    g.runs.sort((p, q) => p[0] - q[0]);
    let cur = null;
    const put = () => { if(cur) out.push([[cur[0] * g.dx + g.off * g.dy, cur[0] * g.dy - g.off * g.dx], [cur[1] * g.dx + g.off * g.dy, cur[1] * g.dy - g.off * g.dx]]); };
    g.runs.forEach(r => { if(cur && r[0] <= cur[1] + 0.6) cur[1] = Math.max(cur[1], r[1]); else { put(); cur = r.slice(); } });
    put();
  });
  return out;
}

const d = segs => segs.map(([a, b]) => `M${a[0].toFixed(1)},${a[1].toFixed(1)}L${b[0].toFixed(1)},${b[1].toFixed(1)}`).join('');
GW.Hidden = { weld, view, paths: v => `<path class="hl" d="${d(v.hid)}"/><path class="o" d="${d(v.vis)}"/>` };
})();
