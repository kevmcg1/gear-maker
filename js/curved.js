"use strict";
/* Gear Maker — real curved faces for STEP.
   A gear is mostly an extruded outline. After Brep.build the side wall of that outline is a strip of thin flat
   rectangles. This module finds every smooth strip, then the STEP writer replaces the whole strip with ONE face:
     - a strip that lies on a circle (bore, hub, tip land, root land, fillet) becomes a CYLINDRICAL_SURFACE
     - any other smooth strip (the involute flank) becomes a SURFACE_OF_LINEAR_EXTRUSION over a cubic B-spline
   Caps (the flat top and bottom) keep their planar faces; their boundary edges are the very same curves, so the solid stays closed.
   Shells that are not a plain extrusion (helical, bevel, worm...) are left as flat faces. */
(function(){

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const WALL = 2e-3, CAP = 0.9995, HTOL = 6e-4, CORNER = Math.cos(18 * Math.PI / 180);

/* cubic (or lower) B-spline through the points: chord-length parameters, clamped, averaged knots */
function interpolate(P){
  const n = P.length - 1, p = Math.min(3, n);
  const t = [0];
  for(let i = 1; i <= n; i++) t.push(t[i - 1] + len(sub(P[i], P[i - 1])));
  const T = t[n]; for(let i = 0; i <= n; i++) t[i] /= T;
  const U = []; for(let i = 0; i <= p; i++) U.push(0);
  for(let j = 1; j <= n - p; j++){ let s = 0; for(let i = j; i < j + p; i++) s += t[i]; U.push(s / p); }
  for(let i = 0; i <= p; i++) U.push(1);
  const span = u => { if(u >= U[n + 1]) return n; let lo = p, hi = n + 1, m = (lo + hi) >> 1; while(u < U[m] || u >= U[m + 1]){ if(u < U[m]) hi = m; else lo = m; m = (lo + hi) >> 1; } return m; };
  const basis = (i, u) => { const N = [1], L = [], R = []; for(let j = 1; j <= p; j++){ L[j] = u - U[i + 1 - j]; R[j] = U[i + j] - u; let s = 0; for(let r = 0; r < j; r++){ const tmp = N[r] / (R[r + 1] + L[j - r]); N[r] = s + R[r + 1] * tmp; s = L[j - r] * tmp; } N[j] = s; } return N; };
  const A = []; for(let i = 0; i <= n; i++){ const row = new Array(n + 1).fill(0), s = span(t[i]), N = basis(s, t[i]); for(let j = 0; j <= p; j++) row[s - p + j] = N[j]; A.push(row); }
  const C = P.map(() => [0, 0, 0]);
  for(let d = 0; d < 3; d++){                       // Gauss elimination, one right-hand side per axis
    const M = A.map((r, i) => r.concat([P[i][d]]));
    for(let c = 0; c <= n; c++){
      let piv = c; for(let r = c + 1; r <= n; r++) if(Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
      [M[c], M[piv]] = [M[piv], M[c]];
      for(let r = c + 1; r <= n; r++){ const f = M[r][c] / M[c][c]; if(f) for(let k = c; k <= n + 1; k++) M[r][k] -= f * M[c][k]; }
    }
    for(let r = n; r >= 0; r--){ let s = M[r][n + 1]; for(let k = r + 1; k <= n; k++) s -= M[r][k] * C[k][d]; C[r][d] = s / M[r][r]; }
  }
  const knots = [], mult = [];
  U.forEach(u => { if(knots.length && Math.abs(knots[knots.length - 1] - u) < 1e-12) mult[mult.length - 1]++; else { knots.push(u); mult.push(1); } });
  return { deg: p, cps: C, knots, mult, t, U };
}

/* point on the spline at parameter u (de Boor) */
function evalAt(bs, u){
  const { deg, cps, U } = bs;
  let s = deg; for(let j = deg; j < cps.length; j++){ s = j; if(u < U[j + 1]) break; }
  const d = []; for(let j = 0; j <= deg; j++) d.push(cps[s - deg + j].slice());
  for(let r = 1; r <= deg; r++) for(let j = deg; j >= r; j--){ const a = (u - U[j + s - deg]) / (U[j + 1 + s - r] - U[j + s - deg]); for(let k = 0; k < 3; k++) d[j][k] = (1 - a) * d[j - 1][k] + a * d[j][k]; }
  return d[deg];
}

/* the spline must stay close to the chords between its own data points, else it is overshooting a tight turn */
function faithful(P){
  const bs = interpolate(P);
  for(let i = 0; i < P.length - 1; i++){
    const a = P[i], b = P[i + 1], ab = sub(b, a), l2 = dot(ab, ab), tol = 0.06 * Math.sqrt(l2) + 2e-3;
    for(let k = 1; k <= 3; k++){
      const q = evalAt(bs, bs.t[i] + (bs.t[i + 1] - bs.t[i]) * k / 4), ap = sub(q, a), tt = Math.max(0, Math.min(1, dot(ap, ab) / (l2 || 1)));
      if(len(sub(ap, ab.map(x => x * tt))) > tol) return false;
    }
  }
  return true;
}

/* circle through three points in 3D */
function circle3(p0, p1, p2){
  const a = sub(p1, p0), b = sub(p2, p0), cr = cross(a, b), l2 = dot(cr, cr);
  if(l2 < 1e-14) return null;
  const t1 = cross(cr, a), t2 = cross(b, cr), a2 = dot(a, a), b2 = dot(b, b);
  const c = [0, 1, 2].map(k => p0[k] + (b2 * t1[k] + a2 * t2[k]) / (2 * l2));
  return { c, n: unit(cr), r: len(sub(c, p0)) };
}

const Curved = GW.Curved = {
  on: true,
  interpolate, evalAt,

  /* shell = { V, faces:[{n,p,loops}] }. Returns null when the shell is not a plain extrusion, else
     { up, drop:Set(face index), runs:[{ low:[v], high:[v], zlo, zhi, circle|null, n }] } */
  plan(shell){
    const V = shell.V, F = shell.faces, pt = v => [V[v * 3], V[v * 3 + 1], V[v * 3 + 2]];
    let best = -1, area = 0;
    F.forEach((f, i) => { const l = f.loops[0]; let s = 0; for(let k = 0; k < l.length; k++){ const a = pt(l[k]), b = pt(l[(k + 1) % l.length]); const c = cross(a, b); s += dot(c, f.n); } s = Math.abs(s) / 2; if(s > area){ area = s; best = i; } });
    if(best < 0) return null;
    const up = F[best].n.slice();
    const kind = F.map(f => { const d = Math.abs(dot(f.n, up)); return d > CAP ? 'cap' : d < WALL ? 'wall' : 'other'; });
    if(kind.includes('other')) return null;
    if(!kind.includes('wall')) return null;
    const hOf = v => dot(pt(v), up);

    /* every wall face must be a plain rectangle standing on the caps */
    const segs = [];
    for(let i = 0; i < F.length; i++){
      if(kind[i] !== 'wall') continue;
      const f = F[i];
      if(f.loops.length !== 1 || f.loops[0].length !== 4) return null;
      const l = f.loops[0], h = l.map(hOf), lo = Math.min(...h), hi = Math.max(...h);
      if(hi - lo < 1e-3) return null;
      const isLo = h.map(x => Math.abs(x - lo) < HTOL), isHi = h.map(x => Math.abs(x - hi) < HTOL);
      let k = -1;
      for(let j = 0; j < 4; j++) if(isLo[j] && isLo[(j + 1) % 4] && isHi[(j + 2) % 4] && isHi[(j + 3) % 4]) k = j;
      if(k < 0) return null;
      const A = l[k], B = l[(k + 1) % 4], hB = l[(k + 2) % 4], hA = l[(k + 3) % 4];
      segs.push({ i, A, B, hA, hB, lo, hi, n: f.n });
    }
    const out = new Map();                           // start vertex of the low edge -> segment (only if unique)
    const dup = new Set();
    segs.forEach(s => { const key = s.A + ':' + Math.round(s.lo * 1e3) + ':' + Math.round(s.hi * 1e3); if(out.has(key)) dup.add(key); else out.set(key, s); s.key = key; });
    const nextOf = s => {
      const key = s.B + ':' + Math.round(s.lo * 1e3) + ':' + Math.round(s.hi * 1e3);
      if(dup.has(key)) return null;
      const t = out.get(key);
      return t && t.hA === s.hB && dot(s.n, t.n) > CORNER ? t : null;
    };
    const hasPrev = new Set();
    segs.forEach(s => { const t = nextOf(s); if(t) hasPrev.add(t); });
    const used = new Set(), chains = [];
    const walk = (s, cyc) => { const c = [s]; used.add(s); let t = nextOf(s); while(t && !used.has(t)){ c.push(t); used.add(t); t = nextOf(t); } c.cyclic = cyc && t === c[0]; return c; };
    segs.forEach(s => { if(!hasPrev.has(s) && !used.has(s)) chains.push(walk(s, false)); });
    segs.forEach(s => { if(!used.has(s)) chains.push(walk(s, true)); });

    const runs = [], drop = new Set();
    const make = (sl, whole) => {
      const low = [sl[0].A], high = [sl[0].hA];
      sl.forEach(s => { low.push(s.B); high.push(s.hB); });
      const P = low.map(pt);
      let circle = null;
      if(P.length >= 4){
        const c = circle3(P[0], P[P.length >> 1], P[P.length - 1]);
        if(c && c.r < 1e5){
          const tol = 2e-4 * Math.max(1, c.r);
          if(P.every(q => Math.abs(len(sub(q, c.c)) - c.r) < tol && Math.abs(dot(sub(q, c.c), up)) < tol)) circle = c;
        }
      }
      if(circle){
        // axis so the low edge runs counter-clockwise about it (the STEP edge then keeps its direction)
        const t = cross(sub(P[0], circle.c), sub(P[1], P[0]));
        circle.a = dot(t, up) >= 0 ? up.slice() : up.map(x => -x);
        const mid = sub(P[sl.length >> 1], circle.c), nn = sl[sl.length >> 1].n;
        circle.out = dot(mid, nn) > 0;               // wall faces away from the axis (a boss) or toward it (a bore)
      }
      if(!circle && !faithful(P)){                    // too tight a turn for one spline: halve it, and leave the smallest pieces flat
        if(sl.length >= 4){ const h = sl.length >> 1; make(sl.slice(0, h)); make(sl.slice(h)); }
        return;
      }
      runs.push({ low, high, zlo: sl[0].lo, zhi: sl[0].hi, circle, n: sl[0].n });
      sl.forEach(s => drop.add(s.i));
    };
    for(const ch of chains){
      if(ch.length < 2) continue;                     // a lone rectangle is a true flat face
      if(!ch.cyclic){ make(ch); continue; }
      // a closed strip: split into arcs so no face wraps all the way around
      const pieces = ch.length >= 12 ? 3 : ch.length >= 4 ? 2 : 0;
      if(!pieces) return null;
      for(let k = 0; k < pieces; k++){
        const a = Math.floor(ch.length * k / pieces), b = Math.floor(ch.length * (k + 1) / pieces);
        make(ch.slice(a, b));
      }
    }
    if(!runs.length) return null;
    return { up, drop, runs };
  }
};
})();
