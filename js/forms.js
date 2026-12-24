/* Gear Maker — more kinds of gear.
   Each one is a "form" of a basic type: the basic type says how it mounts, turns and is checked,
   the form supplies its own shape (and, where the motion differs, its own motion rule).
   A gear stores type = basic type and form = the key below. */
'use strict';
(() => {
const GW = window.GW, T = window.THREE, U = GW.U, B = GW.Build, Prof = GW.Prof, Geo = GW.Geo;
const Types = GW.Types, TYPES = Types.TYPES, PARAMS = Types.PARAMS;
const TAU = Math.PI * 2, rad = d => d * Math.PI / 180, clamp = U.clamp;

PARAMS.pa2    = ['Coast-side pressure angle', 'num', 'Profile', 10, 35, 0.5, '°', 'Pressure angle of the back face of each tooth.'];
PARAMS.crownA = ['Crowning', 'num', 'Profile', 0, 2, 0.05, 'mm', 'How much each tooth flank bulges toward the middle of the face.'];
PARAMS.taper  = ['Taper angle', 'num', 'Profile', -8, 8, 0.25, '°', 'The tooth height shifts along the face, so backlash can be set by sliding.'];
PARAMS.arc    = ['Toothed part', 'num', 'Teeth', 0.2, 0.85, 0.05, 'turn', 'How much of one turn has teeth.'];
PARAMS.cdist  = ['Center distance', 'num', 'Body', 15, 400, 0.5, 'mm', 'Distance between the two shafts. Both parts of the pair need the same value.'];
PARAMS.pitchD = ['Pitch diameter', 'num', 'Belt', 8, 600, 0.5, 'mm', 'The diameter the belt runs at. It sets the speed ratio.'];
Types.GROUP_ORDER && null;

const TOOTH = ['m', 'z', 'pa', 'ha', 'hf', 'x', 'backlash', 'fillet'];
const BODY = ['thick', 'bodyStyle', 'rimW', 'webT', 'webOff', 'spokes', 'spokeW', 'holeN', 'holeD', 'holePCD', 'chamfer', 'bore', 'keyW', 'keyD', 'dFlat', 'hubDia', 'hubUp', 'hubDown'];
const SOLID = ['thick', 'chamfer', 'bore', 'keyW', 'keyD', 'dFlat', 'hubDia', 'hubUp', 'hubDown'];
const BOREK = ['bore', 'keyW', 'keyD', 'dFlat'];

/* ---------------- shape helpers ---------------- */
const pol = (r, a) => ({ x: r * Math.cos(a), y: r * Math.sin(a) });
const info = (g, r, ra, rf, z0, z1, extra) => Object.assign({ notes: [], pitchR: r, tipR: ra, outerR: ra, rootR: rf, baseR: r * Math.cos(rad(g.pa || 20)), z0, z1 }, extra || {});
/* a flat plate with a bore: outline, thickness, extra holes */
const plate = (g, pts, z0, z1, holes, noBore) => {
  const bp = !noBore && B.borePts(g);
  return Geo.extrude(pts, (bp ? [bp] : []).concat(holes || []), z1 - z0, { z0, chamfer: Math.min(g.chamfer || 0, (z1 - z0) / 2.5) });
};
const disc = (r, n) => Prof.circle(r, n || 72);
const pin = (r, x, y, z0, z1) => Geo.extrude(disc(r, 24).map(p => ({ x: p.x + x, y: p.y + y })), [], z1 - z0, { z0 });
/* a toothed disc from an outline, with all the usual body, bore and hub settings */
const wheel = (g, pts, extra) => B.wheel(g, Object.assign({ pts, minR: B.minRadius(pts), z0: -g.thick / 2, z1: g.thick / 2 }, extra || {}));
/* outline from a radius-against-angle rule */
const polar = (n, fn) => { const out = []; for(let i = 0; i < n; i++){ const a = TAU * i / n; out.push(pol(fn(a), a)); } return Prof.dedupe(out); };
/* repeat one tooth, given as [fraction of the pitch angle, radius] points */
const teeth = (z, prof) => { const out = []; for(let i = 0; i < z; i++) prof.forEach(([u, r]) => out.push(pol(r, TAU * (i + u) / z))); return Prof.dedupe(out); };
const spurPts = (g, over) => Prof.involute(Object.assign(B.toothArgs(g), over || {}));
const deform = (parts, fn) => { const m = Geo.merge(parts); Geo.map(m, fn); return m; };

/* a cycloidal disc with n lobes: E = eccentricity, R = pin circle, rp = pin radius */
const cycloidDisc = (n, E, R, rp) => {
  const N = n + 1, out = [], steps = Math.max(360, n * 36);
  for(let i = 0; i < steps; i++){
    const t = TAU * i / steps, k = Math.sin((1 - N) * t), psi = Math.atan2(k, R / (E * N) - Math.cos((1 - N) * t));
    out.push({ x: R * Math.cos(t) - rp * Math.cos(t + psi) - E * Math.cos(N * t), y: -R * Math.sin(t) + rp * Math.sin(t + psi) + E * Math.sin(N * t) });
  }
  const area = out.reduce((s, p, i) => { const q = out[(i + 1) % out.length]; return s + p.x * q.y - q.x * p.y; }, 0);
  if(area < 0) out.reverse();
  return Prof.dedupe(out);
};
const cycDims = (m, N) => { const E = m / 2, R = E * N / 0.65; return { E, R, rp: Math.min(R * Math.sin(Math.PI / N) * 0.45, 2.4 * m) }; };

/* ---------------- the forms ---------------- */
const F = {};
const form = (key, def) => { def.short = def.short || def.label; F[key] = def; TYPES[key] = def; };

/* ---- parallel shafts ---- */
form('crowned', { label: 'Crowned spur', short: 'Crowned', base: 'spur', mate: null, group: 'Parallel shafts', desc: 'Barrel-shaped teeth that forgive shafts that are not quite parallel.', keys: [...TOOTH, 'crownA', ...BODY], defaults: { crownA: 0.4, thick: 14 },
  build(g){
    const pr = spurPts(g), h = g.thick / 2, r = pr.info.r;
    const steps = 14;
    const xf = (x, y, z) => { const rr = Math.hypot(x, y); if(rr < pr.info.rf + 1e-6) return [x, y]; const th = Math.atan2(y, x), c = TAU / g.z, off = th - Math.round(th / c) * c; const k = th - Math.sign(off) * Math.min(Math.abs(off), g.crownA * (z / h) ** 2 / r); return [rr * Math.cos(k), rr * Math.sin(k)]; };
    return { geo: wheel(g, pr.pts, { minR: pr.info.rf, xf, steps }), info: B.wheelInfo(g, pr.info, -h, h) };
  } });
form('beveloid', { label: 'Beveloid (tapered)', short: 'Beveloid', base: 'spur', group: 'Parallel shafts', desc: 'A conical involute gear: slide it along the shaft to take up backlash.', keys: [...TOOTH, 'taper', ...BODY], defaults: { taper: 5, thick: 14 },
  build(g){
    const pr = spurPts(g), h = g.thick / 2, t = Math.tan(rad(g.taper));
    const xf = (x, y, z) => { const rr = Math.hypot(x, y); if(rr < pr.info.rf - 1e-6) return [x, y]; const k = (rr - z * t) / rr; return [x * k, y * k]; };
    return { geo: wheel(g, pr.pts, { minR: pr.info.rf - Math.abs(t) * h, xf, steps: 6, styled: false }), info: info(g, pr.info.r, pr.info.ra + Math.abs(t) * h, pr.info.rf - Math.abs(t) * h, -h, h) };
  } });
form('asym', { label: 'Asymmetric tooth', short: 'Asymmetric', base: 'spur', group: 'Parallel shafts', desc: 'A different pressure angle on each face, for drives loaded in one direction.', keys: [...TOOTH, 'pa2', ...BODY], defaults: { pa: 28, pa2: 16 },
  build(g){
    const a = spurPts(g), b = spurPts(g, { pa: g.pa2 }), z = g.z, step = TAU / z;
    const half = p => p.pts.map(q => ({ r: Math.hypot(q.x, q.y), t: Math.atan2(q.y, q.x) })).filter(q => Math.abs(q.t) <= step / 2 + 1e-6).sort((i, j) => i.t - j.t);
    const one = half(a).filter(q => q.t <= 0).concat(half(b).filter(q => q.t > 0));
    const pts = [];
    for(let i = 0; i < z; i++) one.forEach(q => pts.push(pol(q.r, q.t + i * step)));
    return { geo: wheel(g, Prof.dedupe(pts), { minR: a.info.rf }), info: B.wheelInfo(g, a.info, -g.thick / 2, g.thick / 2) };
  } });
form('novikov', { label: 'Novikov (circular arc)', short: 'Novikov', base: 'spur', plain: true, group: 'Parallel shafts', desc: 'Rounded bulging teeth nesting in rounded hollows. Carries heavy loads.', keys: ['m', 'z', 'backlash', 'helix', ...BODY], defaults: { helix: 20, thick: 14 },
  build(g){
    const r = g.m * g.z / 2, n = g.z * 24, rt = 0.78 * g.m, h = g.thick / 2;
    const pts = polar(n, a => { const u = ((a * g.z / TAU) % 1 + 1) % 1, x = (u < 0.5 ? u : u - 1) * TAU * r / g.z, half = Math.PI * g.m / 4 - g.backlash / 4;
      if(Math.abs(x) < half) return r + rt * Math.sqrt(1 - (x / half) ** 2);
      const y = (Math.PI * g.m / 2 - Math.abs(x)) / (Math.PI * g.m / 2 - half); return r - rt * 1.12 * Math.sqrt(Math.max(1 - y * y, 0)); });
    const k = Math.tan(rad(g.helix)) / r, xf = (x, y, z) => { const a = k * z; return [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]; };
    return { geo: wheel(g, pts, { xf: Math.abs(k) > 1e-9 ? xf : null, steps: B.twistSteps(k * g.thick) }), info: info(g, r, r + rt, r - rt * 1.12, -h, h) };
  } });
form('lantern', { label: 'Lantern pinion', short: 'Lantern', base: 'spur', plain: true, mate: 'pin', group: 'Parallel shafts', desc: 'Round bars held between two discs: the old clock and mill pinion.', keys: ['m', 'z', 'thick', ...BOREK], defaults: { z: 8, m: 4, thick: 14, bore: 6 },
  zr: [5, 24],
  build(g){
    const r = g.m * g.z / 2, rp = g.m * 0.75, h = g.thick / 2, end = Math.max(1.5, g.thick * 0.16), R = r + rp + 1;
    const parts = [plate(g, disc(R), -h - end, -h), plate(g, disc(R), h, h + end), plate(g, disc(Math.max(g.bore / 2 + 2, r * 0.35)), -h, h)];
    for(let i = 0; i < g.z; i++){ const c = pol(r, TAU * i / g.z); parts.push(pin(rp, c.x, c.y, -h - 0.01, h + 0.01)); }
    return { geo: parts, info: info(g, r, R, r - rp, -h - end, h + end, { pins: g.z, pinR: rp }) };
  } });
form('pegwheel', { label: 'Peg-tooth cog wheel', short: 'Peg wheel', base: 'spur', plain: true, mate: 'pin', group: 'Parallel shafts', desc: 'Square wooden cogs set round a wheel, as in windmills.', keys: ['m', 'z', 'backlash', ...BODY], defaults: { m: 4, z: 24, thick: 10, finish: 'bronze' },
  build(g){
    const r = g.m * g.z / 2, ra = r + g.m * 0.8, rf = r - g.m, w = Math.min(0.28, 0.5 - g.backlash / (Math.PI * g.m) / 2);
    const half = w / 2 + 0.07;
    const pts = teeth(g.z, [[-0.5, rf], [-half, rf], [-half, ra - g.m * 0.25], [-half + 0.07, ra], [half - 0.07, ra], [half, ra - g.m * 0.25], [half, rf]]);
    return { geo: wheel(g, pts), info: info(g, r, ra, rf, -g.thick / 2, g.thick / 2) };
  } });
const roots = (key, lobes, label) => form(key, { label, short: lobes + '-lobe rotor', base: 'spur', plain: true, group: 'Pumps and drives', desc: lobes + '-lobe Roots rotor, as used in blowers and pumps. Run two together.', keys: ['m', 'backlash', 'thick', 'chamfer', ...BOREK, 'hubDia', 'hubUp', 'hubDown'], defaults: { z: lobes, m: lobes === 2 ? 20 : 14, thick: 24, bore: 8 },
  zr: [lobes, lobes], mr: [3, 60],
  build(g){
    const r = g.m * lobes / 2, rr = r / (2 * lobes), n = 120 * lobes;
    const per = n / (2 * lobes), out = [];
    // cycloidal rotor: epicycloid over the pitch circle, hypocycloid under it, rolling circle r / (2 lobes)
    for(let k = 0; k < 2 * lobes; k++){
      const up = k % 2 === 0, a0 = k * Math.PI / lobes - Math.PI / (2 * lobes);
      for(let i = 0; i < per; i++){
        const t = i / per * (Math.PI / lobes), s = up ? 1 : -1, c = r + s * rr, th = t * c / rr;
        const x = c * Math.cos(t) - s * rr * Math.cos(th), y = c * Math.sin(t) - s * rr * Math.sin(th);
        const R = Math.hypot(x, y) - g.backlash / 4, A = Math.atan2(y, x) + a0;
        out.push(pol(R, A));
      }
    }
    return { geo: wheel(g, Prof.dedupe(out), { styled: false }), info: info(g, r, r + 2 * rr, r - 2 * rr, -g.thick / 2, g.thick / 2) };
  } });
roots('roots2', 2, 'Roots rotor, 2 lobes');
roots('roots3', 3, 'Roots rotor, 3 lobes');
form('friction', { label: 'Friction wheel', short: 'Friction', base: 'spur', plain: true, group: 'Pumps and drives', desc: 'No teeth: two rubber-tired wheels drive each other by grip, and slip if overloaded.', keys: ['m', 'z', ...BODY], defaults: { z: 20, m: 2, thick: 10, finish: 'black' },
  build(g){
    const r = g.m * g.z / 2;
    return { geo: wheel(g, disc(r, 160)), info: info(g, r, r, r, -g.thick / 2, g.thick / 2) };
  } });
form('magnetic', { label: 'Magnetic gear', short: 'Magnetic', base: 'spur', plain: true, group: 'Pumps and drives', desc: 'Alternating magnets drive across an air gap, with no contact and no wear.', keys: ['m', 'z', 'thick', 'chamfer', ...BOREK, 'hubDia', 'hubUp', 'hubDown'], defaults: { z: 12, m: 4, thick: 8, finish: 'aluminum' },
  zr: [4, 60],
  build(g){
    const gap = 0.5, r = g.m * g.z / 2, ro = r - gap / 2, ri = ro - Math.min(g.m * 1.1, ro * 0.35), h = g.thick / 2;
    const parts = wheel(g, disc(ri, 96), { styled: false });
    for(let i = 0; i < g.z; i++){
      const a = TAU * i / g.z, w = TAU / g.z * 0.82, pts = [];
      for(let k = 0; k <= 6; k++) pts.push(pol(ro, a - w / 2 + w * k / 6));
      for(let k = 6; k >= 0; k--) pts.push(pol(ri - 0.05, a - w / 2 + w * k / 6));
      const t = h * (i % 2 ? 0.82 : 1);
      parts.push(Geo.extrude(pts, [], 2 * t, { z0: -t }));
    }
    return { geo: parts, info: info(g, r, ro, ri, -h, h, { magnets: g.z }) };
  } });
form('cyclodisc', { label: 'Cycloidal drive disc', short: 'Cycloid disc', base: 'spur', plain: true, mate: 'cycdrive', group: 'Pumps and drives', desc: 'The lobed disc of a cycloidal reducer. It has one lobe fewer than the ring has pins.', keys: ['m', 'z', 'thick', 'chamfer', ...BOREK, 'holeN', 'holeD', 'holePCD'], defaults: { z: 11, m: 6, thick: 8, bore: 18, holeN: 6, holeD: 13 },
  zr: [5, 60],
  build(g){
    const d = cycDims(g.m, g.z + 1), pts = cycloidDisc(g.z, d.E, d.R, d.rp);
    const rf = d.R - d.rp - d.E, f = B.fit(g, rf, g.thick, B._notes), L = B.lighten(f, B.boreExtent(f), rf);
    return { geo: plate(f, pts, -g.thick / 2, g.thick / 2, L.holes), info: info(g, g.m * g.z / 2, d.R - d.rp + d.E, rf, -g.thick / 2, g.thick / 2, { ecc: d.E, holes: L.holes.length ? { rc: L.rc, hr: L.hr, n: L.holes.length } : null }) };
  } });
form('pinring', { label: 'Pin ring', short: 'Pin ring', base: 'internal', plain: true, mate: 'cycdrive', group: 'Pumps and drives', desc: 'The ring of round pins that a cycloidal disc rolls inside.', keys: ['m', 'z', 'thick', 'rimW'], defaults: { z: 12, m: 6, thick: 8, rimW: 6, bore: 0, finish: 'steel' },
  zr: [6, 61],
  build(g){
    const d = cycDims(g.m, g.z), h = g.thick / 2, Ro = d.R + d.rp + g.rimW;
    const parts = [Geo.extrude(disc(Ro, 128), [disc(d.R + d.rp * 0.2, 128)], g.thick, { z0: -h })];
    for(let i = 0; i < g.z; i++){ const c = pol(d.R, TAU * i / g.z); parts.push(pin(d.rp, c.x, c.y, -h, h)); }
    return { geo: parts, info: info(g, g.m * g.z / 2, d.R - d.rp, d.R, -h, h, { ring: true, outerR: Ro, pins: g.z, pinR: d.rp, pinCircle: d.R }) };
  } });

/* ---- non-circular ---- */
const lobed = (key, n, label, short, desc) => form(key, { label, short, base: 'elliptical', lobes: n, group: 'Special profiles', desc, keys: TYPES.elliptical.keys.slice(), defaults: Object.assign({}, TYPES.elliptical.defaults, { z: n === 2 ? 40 : n === 3 ? 42 : 48, ecc: n === 2 ? 0.25 : n === 3 ? 0.12 : 0.07, majorA: 30 }),
  build(g){
    const pr = Prof.ellipse({ majorA: g.majorA, ecc: g.ecc, z: g.z, pa: g.pa, ha: g.ha, hf: g.hf, backlash: g.backlash, phase: g.phase, lobes: n });
    const parts = wheel(g, pr.pts);
    return { geo: parts, info: Object.assign(B.wheelInfo(g, pr.info, -g.thick / 2, g.thick / 2), { perim: pr.info.perim, pitch: pr.info.pitch, mEq: pr.info.mEq, lobes: n }) };
  } });
lobed('oval', 2, 'Oval (2-lobe)', 'Oval', 'Turns about its middle: the speed rises and falls twice per turn. Used in flow meters.');
lobed('trilobe', 3, 'Three-lobe', '3-lobe', 'A rounded triangle pair: three speed pulses per turn.');
lobed('squarish', 4, 'Square (4-lobe)', 'Square', 'A rounded square pair: four speed pulses per turn.');

/* ---- start and stop ---- */
form('mutilated', { label: 'Partial-tooth (intermittent)', short: 'Partial', base: 'spur', mate: null, group: 'Start and stop motion', desc: 'Teeth on only part of the rim: the driven gear turns, then waits.', keys: [...TOOTH, 'arc', ...BODY], defaults: { arc: 0.5, z: 24 },
  build(g){
    const pr = spurPts(g), step = TAU / g.z, n = Math.max(1, Math.round(g.z * g.arc)), lock = pr.info.rf;
    const pts = pr.pts.map(p => { const a = ((Math.atan2(p.y, p.x) % TAU) + TAU) % TAU, k = Math.round(a / step) % g.z; return k < n ? p : pol(Math.min(Math.hypot(p.x, p.y), lock), Math.atan2(p.y, p.x)); });
    return { geo: wheel(g, Prof.dedupe(pts), { minR: lock }), info: B.wheelInfo(g, pr.info, -g.thick / 2, g.thick / 2) };
  } });
const geneva = g => { const n = Math.round(g.z), C = g.cdist, a = C * Math.sin(Math.PI / n), R = C * Math.cos(Math.PI / n), rp = Math.max(1.5, C * 0.05); return { n, C, a, R, rp }; };
form('genevaW', { label: 'Geneva wheel', short: 'Geneva', base: 'spur', plain: true, mate: 'geneva', group: 'Start and stop motion', desc: 'The slotted star of a Geneva drive: it steps one slot per turn of the driver.', keys: ['z', 'cdist', 'thick', 'chamfer', ...BOREK, 'hubDia', 'hubUp', 'hubDown'], defaults: { z: 4, cdist: 50, thick: 8, bore: 8 },
  zr: [3, 12],
  build(g){
    const d = geneva(g), n = d.n, w = d.rp * 1.06, deep = d.C - d.a - d.rp - 1, h = g.thick / 2, pts = [];
    const rs = d.a * 1.0 - d.rp * 1.4;                    // radius of the locking disc it rests against
    for(let i = 0; i < n; i++){
      const c = TAU * i / n, wa = Math.asin(w / d.R), rot = (x, y) => pts.push({ x: x * Math.cos(c) - y * Math.sin(c), y: x * Math.sin(c) + y * Math.cos(c) });
      rot(d.R * Math.cos(wa), -w); rot(Math.max(deep, 4), -w); rot(Math.max(deep, 4), w); rot(d.R * Math.cos(wa), w);
      // hollow between two slots, matching the locking disc
      const mid = c + Math.PI / n, cx = d.C * Math.cos(mid), cy = d.C * Math.sin(mid), from = c + wa, to = c + TAU / n - wa;
      for(let k = 1; k < 24; k++){
        const t = from + (to - from) * k / 24, ux = Math.cos(t), uy = Math.sin(t), b = ux * cx + uy * cy, disc2 = b * b - (cx * cx + cy * cy - rs * rs);
        const r = disc2 > 0 ? Math.min(d.R, b - Math.sqrt(disc2)) : d.R;
        pts.push(pol(r, t));
      }
    }
    return { geo: wheel(g, Prof.dedupe(pts), { styled: false }), info: info(g, d.R, d.R, Math.max(deep, 4), -h, h, { slots: n, cdist: d.C }) };
  } });
form('genevaD', { label: 'Geneva driver', short: 'Driver pin', base: 'spur', plain: true, mate: 'geneva', group: 'Start and stop motion', desc: 'One pin and a locking disc: each turn moves a Geneva wheel one step, then holds it.', keys: ['z', 'cdist', 'thick', 'chamfer', ...BOREK], defaults: { z: 4, cdist: 50, thick: 8, bore: 8, finish: 'steel' },
  zr: [3, 12],
  build(g){
    const d = geneva(g), h = g.thick / 2, rs = d.a - d.rp * 1.5, cut = Math.PI / 2 - Math.PI / d.n;
    const lockPts = polar(180, t => { const off = Math.atan2(Math.sin(t), Math.cos(t)); return Math.abs(off) < cut ? rs * (0.55 + 0.45 * (off / cut) ** 2) : rs; });
    const arm = [], w = d.rp * 1.4;
    for(let k = 0; k <= 12; k++){ const t = -Math.PI / 2 + Math.PI * k / 12; arm.push({ x: d.a + w * Math.cos(t), y: w * Math.sin(t) }); }
    arm.push({ x: 0, y: w }, { x: 0, y: -w });
    const parts = [plate(g, lockPts, 0, h), plate(g, disc(Math.max(g.bore / 2 + 3, rs * 0.5)), -h, 0), Geo.extrude(arm, B.borePts(g) ? [B.borePts(g)] : [], h * 0.8, { z0: -h * 1.8 }), pin(d.rp, d.a, 0, -h, h)];
    return { geo: parts, info: info(g, d.a, d.a + w, rs, -h * 1.8, h, { cdist: d.C }) };
  } });
form('ratchet', { label: 'Ratchet wheel', short: 'Ratchet', base: 'spur', plain: true, mate: 'none', group: 'Start and stop motion', desc: 'Saw teeth that a pawl catches, so the shaft turns only one way.', keys: ['m', 'z', ...BODY], defaults: { m: 3, z: 20, thick: 8 },
  build(g){
    const ra = g.m * g.z / 2 + g.m * 0.6, rf = ra - g.m * 1.4;
    const pts = teeth(g.z, [[0, rf], [0.02, ra], [0.12, ra], [0.55, rf + (ra - rf) * 0.4]]);
    return { geo: wheel(g, pts), info: info(g, g.m * g.z / 2, ra, rf, -g.thick / 2, g.thick / 2) };
  } });
form('escape', { label: 'Escape wheel', short: 'Escape', base: 'spur', plain: true, mate: 'none', group: 'Start and stop motion', desc: 'The thin pointed-tooth wheel that lets a clock tick one step at a time.', keys: ['m', 'z', 'thick', ...BOREK, 'spokes', 'spokeW'], defaults: { m: 3, z: 30, thick: 2.5, bore: 4, spokes: 5, spokeW: 3 },
  zr: [12, 60],
  build(g){
    const ra = g.m * g.z / 2 + g.m, rf = ra - g.m * 3;
    const pts = teeth(g.z, [[-0.35, rf], [0.12, ra], [0.2, ra], [0.18, ra - g.m * 0.8], [0.0, rf]]);
    const f = Object.assign({}, g, { bodyStyle: 'spoked', rimW: g.m * 1.2, webT: g.thick });
    return { geo: wheel(f, pts), info: info(g, g.m * g.z / 2, ra, rf, -g.thick / 2, g.thick / 2) };
  } });
form('starwheel', { label: 'Star wheel', short: 'Star', base: 'spur', plain: true, mate: 'none', group: 'Start and stop motion', desc: 'Pointed star that a pin or spring flicks round one step: counters and feeders.', keys: ['m', 'z', ...BODY], defaults: { m: 5, z: 8, thick: 6 },
  zr: [4, 40],
  build(g){
    const ra = g.m * g.z / 2 + g.m, rf = g.m * g.z / 2 - g.m * 0.8;
    const pts = teeth(g.z, [[-0.5, rf], [-0.25, (ra + rf) / 2 - g.m * 0.25], [-0.04, ra], [0.04, ra], [0.25, (ra + rf) / 2 - g.m * 0.25]]);
    return { geo: wheel(g, pts), info: info(g, g.m * g.z / 2, ra, rf, -g.thick / 2, g.thick / 2) };
  } });

/* ---- crossing shafts ---- */
form('zerol', { label: 'Zerol bevel', short: 'Zerol', base: 'spiralbevel', group: 'Crossing shafts', desc: 'Curved bevel teeth with zero spiral angle: ground smooth, little end thrust.', keys: TYPES.bevel.keys.slice(), defaults: { thick: 8, z: 20, spiral: 0 },
  build(g){
    const r = B.bevelBase(g, 0), pitch = g.m * g.z / 2, zs = Geo.merge(r.geo);
    zs.computeBoundingBox();
    const z0 = zs.boundingBox.min.z, T2 = zs.boundingBox.max.z - z0;
    Geo.map(zs, v => { const rr = Math.hypot(v.x, v.y); if(rr < pitch * 0.55) return; const u = (v.z - z0) / T2, a = Math.atan2(v.y, v.x) + 1.3 * g.m / pitch * (4 * u * (1 - u)); v.x = rr * Math.cos(a); v.y = rr * Math.sin(a); });
    return { geo: zs, info: r.info };
  } });
form('skewbevel', { label: 'Skew bevel', short: 'Skew bevel', base: 'bevel', group: 'Crossing shafts', desc: 'Straight bevel teeth set at a slant, so more than one tooth shares the load.', keys: TYPES.bevel.keys.slice(), defaults: { thick: 8, z: 20 },
  build(g){ return B.bevelBase(g, 18); } });
form('globoid', { label: 'Globoidal (hourglass) worm', short: 'Hourglass worm', base: 'worm', mate: null, group: 'Crossing shafts', desc: 'The worm is waisted to wrap around the wheel: more teeth in contact, more load.', keys: TYPES.worm.keys.slice(), defaults: Object.assign({}, TYPES.worm.defaults, { thick: 30 }),
  build(g){
    const r = B.b_worm(g), h = g.thick / 2, rp = g.wormDia / 2;
    const geo = deform(Array.isArray(r.geo) ? r.geo : [r.geo], v => { const rr = Math.hypot(v.x, v.y); if(rr < rp * 0.55) return; const k = 1 + 0.32 * (v.z / h) ** 2; v.x *= k; v.y *= k; });
    r.info.outerR *= 1.32; r.info.tipR = r.info.outerR;
    return { geo, info: r.info };
  } });
form('duplex', { label: 'Duplex worm', short: 'Duplex worm', base: 'worm', mate: null, group: 'Crossing shafts', desc: 'The two thread faces have slightly different leads, so backlash is set by sliding the worm.', keys: TYPES.worm.keys.slice(), defaults: Object.assign({}, TYPES.worm.defaults),
  build(g){
    const r = B.b_worm(g), h = g.thick / 2, rp = g.wormDia / 2, lead = Math.PI * g.m * g.starts;
    const geo = deform(Array.isArray(r.geo) ? r.geo : [r.geo], v => { const rr = Math.hypot(v.x, v.y); if(rr < rp * 0.55) return; const a = (v.z / h) ** 2 * h * 0.05 * TAU / lead, x = v.x; v.x = x * Math.cos(a) - v.y * Math.sin(a); v.y = x * Math.sin(a) + v.y * Math.cos(a); });
    return { geo, info: r.info };
  } });
const faceTeeth = (key, label, short, desc, z, shape) => form(key, { label, short, base: 'crown', plain: true, mate: 'none', group: 'Couplings', desc, keys: ['m', 'z', 'faceW', 'thick', ...BOREK], defaults: { z, m: 2, faceW: 8, thick: 6, bore: 10, finish: 'steel' },
  zr: [3, 120],
  build(g){
    const R = g.m * g.z / 2 < g.faceW ? g.faceW + g.bore / 2 : g.m * g.z / 2, Ri = Math.max(R - g.faceW / 2, g.bore / 2 + 1.5), Ro = R + g.faceW / 2, h = g.thick;
    const parts = [plate(g, disc(Ro, 128), -h - g.m, -g.m)], P = [], step = TAU / g.z, V = (r, a, zz) => [r * Math.cos(a), r * Math.sin(a), zz];
    const quad = (a, b, c, d) => P.push(...a, ...b, ...c, ...a, ...c, ...d);
    for(let i = 0; i < g.z; i++){
      const prof = shape(g.m).map(([u, zz]) => [(i + u) * step, zz]);
      for(let k = 0; k < prof.length - 1; k++){
        const [a, za] = prof[k], [b, zb] = prof[k + 1];
        quad(V(Ri, a, za), V(Ro, a, za), V(Ro, b, zb), V(Ri, b, zb));
        quad(V(Ro, a, -g.m), V(Ro, b, -g.m), V(Ro, b, zb), V(Ro, a, za));
        quad(V(Ri, a, za), V(Ri, b, zb), V(Ri, b, -g.m), V(Ri, a, -g.m));
      }
    }
    const t = new T.BufferGeometry(); t.setAttribute('position', new T.BufferAttribute(new Float32Array(P), 3)); parts.push(t);
    return { geo: parts, info: info(g, R, Ro, Ri, -h - g.m, g.m, { crown: true, innerR: Ri, toothTop: g.m }) };
  } });
faceTeeth('hirth', 'Hirth coupling', 'Hirth', 'V-shaped face teeth that lock two shaft ends in an exact position.', 36, m => [[0, -m * 0.9], [0.5, m * 0.9], [1, -m * 0.9]]);
faceTeeth('dogclutch', 'Dog clutch', 'Dog clutch', 'Big square face teeth that engage to join two shafts.', 4, m => [[0, -m], [0.001, m], [0.46, m], [0.461, -m], [1, -m]]);
form('sidespline', { label: 'Straight-sided spline', short: 'Square spline', base: 'spline', plain: true, mate: 'none', group: 'Couplings', desc: 'Parallel-sided keys milled round a shaft, as on tractor power take-offs.', keys: ['m', 'z', 'thick', 'bore', 'chamfer'], defaults: { m: 4, z: 6, thick: 30, bore: 0, finish: 'steel' },
  zr: [4, 24],
  build(g){
    const r = g.m * g.z / 2, ra = r + g.m * 0.5, rf = r - g.m * 0.5, w = Math.PI * g.m / 2;
    const a = Math.asin(w / 2 / ra), b = Math.asin(w / 2 / rf), step = TAU / g.z, pts = [];
    for(let i = 0; i < g.z; i++){
      const c = i * step;
      pts.push(pol(rf, c - b), pol(ra, c - a), pol(ra, c + a), pol(rf, c + b));
      for(let k = 1; k < 8; k++) pts.push(pol(rf, c + b + (step - 2 * b) * k / 8));
    }
    return { geo: wheel(Object.assign({}, g, { holeN: 0, keyW: 0, dFlat: 0, hubUp: 0, hubDown: 0 }), pts, { styled: false }), info: info(g, r, ra, rf, -g.thick / 2, g.thick / 2) };
  } });

/* ---- belts, ropes and chains ---- */
const BELTK = ['pitchD', 'thick', 'chamfer', 'bore', 'keyW', 'keyD', 'dFlat', 'hubDia', 'hubUp', 'hubDown'];
/* a smooth pulley as stacked rings: [z from -0.5 to 0.5, radius change] */
const sheave = (g, r, rings) => {
  const parts = [], W = g.thick, bp = B.borePts(g);
  for(let i = 0; i < rings.length - 1; i++){
    const [za, da] = rings[i], [zb, db] = rings[i + 1];
    if(zb - za < 1e-6) continue;
    const base = disc(r + da, 120), k = (r + db) / (r + da);
    parts.push(Geo.loft([{ pts: base, xf: (x, y, z) => { const t = (z - za * W) / ((zb - za) * W), s = 1 + (k - 1) * t; return [x * s, y * s]; } }].concat(bp ? [{ pts: bp, chamfer: false }] : []), za * W, zb * W, 1, 0));
  }
  return parts;
};
const pulleyForm = (key, label, short, desc, thick, rings) => form(key, { label, short, base: 'pulley', plain: true, group: 'Flexible drives', desc, keys: BELTK, defaults: { pitchD: 40, thick, bore: 8, finish: 'aluminum' },
  build(g){
    const r = g.pitchD / 2, h = g.thick / 2, list = rings(g);
    const ra = r + Math.max(...list.map(p => p[1])), rf = r + Math.min(...list.map(p => p[1]));
    const f = B.fit(g, rf, g.thick, B._notes), parts = sheave(f, r, list), hubR = B.hubRadius(f), bp = B.borePts(f);
    if(f.hubUp > 0) parts.push(Geo.extrude(disc(hubR), bp ? [bp] : [], f.hubUp, { z0: h - 0.05 }));
    if(f.hubDown > 0) parts.push(Geo.extrude(disc(hubR), bp ? [bp] : [], f.hubDown, { z0: -h - f.hubDown + 0.05 }));
    return { geo: parts, info: info(g, r, ra, rf, -h, h, { beltPitch: g.beltPitch }) };
  } });
pulleyForm('vsheave', 'V-belt sheave', 'V sheave', 'A V-shaped groove wedges the belt for grip: fans, compressors, mowers.', 16, g => { const d = Math.min(g.thick * 0.5, g.pitchD * 0.2); return [[-0.5, d * 0.6], [-0.36, d * 0.6], [-0.12, -d * 0.7], [0.12, -d * 0.7], [0.36, d * 0.6], [0.5, d * 0.6]]; });
pulleyForm('flatpulley', 'Crowned flat-belt pulley', 'Flat pulley', 'Slightly barrel-shaped face that keeps a flat belt centered.', 20, g => { const c = Math.max(0.3, g.thick * 0.03); return [[-0.5, -c], [-0.25, -c * 0.25], [0, 0], [0.25, -c * 0.25], [0.5, -c]]; });
pulleyForm('roundpulley', 'Round-belt pulley', 'O-ring pulley', 'A half-round groove for an O-ring belt or cord.', 10, g => { const q = g.thick * 0.28, d = Math.min(q, g.pitchD * 0.15), out = [[-0.5, d * 0.7]]; for(let k = 0; k <= 8; k++){ const t = Math.PI * k / 8; out.push([-Math.cos(t) * q / g.thick, d * 0.7 - Math.sin(t) * d * 1.3]); } out.push([0.5, d * 0.7]); return out; });
pulleyForm('polyv', 'Poly-V (ribbed) pulley', 'Poly-V', 'Several small V grooves side by side, for serpentine belts.', 18, g => { const n = Math.max(3, Math.floor(g.thick / 3.5)), out = [[-0.5, 1.2]], w = 0.9 / n; for(let i = 0; i < n; i++){ const a = -0.45 + i * w; out.push([a, 0.8], [a + w / 2, -1.4], [a + w, 0.8]); } out.push([0.5, 1.2]); return out; });

const CHAINK = ['z', 'chainPreset', 'chainPitch', 'rollerDia', 'chainWidth', ...BODY];
const chainForm = (key, label, short, desc, defaults, outline) => form(key, { label, short, base: 'sprocket', plain: true, group: 'Flexible drives', desc, keys: CHAINK, defaults,
  build(g){
    const r = g.chainPitch / (2 * Math.sin(Math.PI / g.z)), o = outline(g, r);
    return { geo: wheel(g, o.pts), info: info(g, r, o.ra, o.rf, -g.thick / 2, g.thick / 2, { chainPitch: g.chainPitch }) };
  } });
chainForm('silent', 'Silent-chain sprocket', 'Silent', 'Straight-sided teeth for inverted-tooth (silent) chain: quiet at speed.', { z: 25, chainPreset: '#35 (9.525 mm)', chainPitch: 9.525, rollerDia: 5.08, chainWidth: 4.78, thick: 12 }, (g, r) => { const p = g.chainPitch, ra = r + p * 0.2, rf = r - p * 0.45; return { ra, rf, pts: teeth(g.z, [[-0.5, rf], [-0.38, rf], [-0.2, ra], [0.2, ra], [0.38, rf]]) }; });
chainForm('beadchain', 'Bead-chain wheel', 'Bead chain', 'Round cups that catch the balls of a bead chain, as on window blinds.', { z: 12, chainPreset: 'custom', chainPitch: 6, rollerDia: 4.5, chainWidth: 4.5, thick: 7, bore: 5 }, (g, r) => { const br = g.rollerDia / 2, ra = r + br * 0.35, pts = polar(g.z * 24, a => { const c = TAU / g.z, off = (a - Math.round(a / c) * c) * r; return Math.abs(off) < br ? r - Math.sqrt(br * br - off * off) * 0.9 : ra; }); return { ra, rf: r - br * 0.9, pts }; });
chainForm('pocket', 'Pocket wheel (load chain)', 'Pocket wheel', 'Pockets that seat the links of hoist and anchor chain.', { z: 7, chainPreset: 'custom', chainPitch: 18, rollerDia: 6, chainWidth: 8, thick: 20, bore: 10, finish: 'black' }, (g, r) => { const ra = r + g.rollerDia * 0.8, rf = r - g.rollerDia * 0.6; return { ra, rf, pts: teeth(g.z, [[-0.42, rf], [-0.2, rf], [-0.08, ra], [0.08, ra], [0.2, rf], [0.42, rf], [0.47, (ra + rf) / 2], [0.53, (ra + rf) / 2]]) }; });

/* ---------------- hooking the forms into the program ---------------- */
const of = g => TYPES[g.form || g.type];
const mateOf = g => { if(!g.form) return null; const f = F[g.form]; return f.mate === undefined ? g.form : f.mate; };
Types.of = of;
Types.FORMS = F;
Types.plain = g => !!(g.form && F[g.form].plain);

const defaults = Types.defaults;
Types.defaults = function(key){
  const f = F[key];
  if(!f) return defaults.call(Types, key);
  const d = defaults.call(Types, f.base);
  Object.assign(d, f.defaults || {}, { type: f.base, form: key });
  if(d.finish && Types.FINISH[d.finish]){ const fn = Types.FINISH[d.finish]; d.color = fn.color; d.metal = fn.metal; d.rough = fn.rough; }
  if(f.base === 'pulley' && d.pitchD) d.z = Math.PI * d.pitchD / d.beltPitch;
  return d;
};
const range = Types.range;
Types.range = function(type, key){
  const f = F[type];
  if(f){ if(key === 'z' && f.zr) return f.zr; if(key === 'm' && f.mr) return f.mr; return range.call(Types, f.base, key); }
  return range.call(Types, type, key);
};
const has = Types.has;
Types.has = function(type, key){ return has.call(Types, type, key); };
const convert = Types.convert;
Types.convert = function(g, nt){
  const cur = g.form || g.type;
  if(cur === nt) return Object.assign({}, g);
  const f = F[nt];
  if(!f && !g.form) return convert.call(Types, g, nt);
  const d = Types.defaults(nt), out = Object.assign({}, g, { type: f ? f.base : nt, form: f ? nt : '' });
  const old = of(g);
  TYPES[nt].keys.forEach(k => { if(!old || !old.keys.includes(k) || (f && f.defaults && k in f.defaults)) out[k] = d[k]; });
  if(out.type === 'worm') out.z = 1; else if(g.type === 'worm') out.z = d.z;
  if(out.type === 'pulley' && out.form) out.z = d.z;
  return out;
};

const build = B.build;
B.build = function(g){
  if(!g.form) return build.call(B, g);
  const f = F[g.form];
  if(f.base === 'pulley' && g.pitchD) g.z = Math.PI * g.pitchD / g.beltPitch;   // the belt maths counts teeth
  B['b_form'] = f.build;
  return build.call(B, Object.assign({}, g, { type: 'form' }));
};

/* sizes the basic formulas would get wrong */
const Calc = GW.Calc, pitchR = Calc.pitchR, cdist = Calc.centerDistance;
Calc.pitchR = function(g){
  if(g.form === 'genevaW') return g.cdist * Math.cos(Math.PI / g.z);
  if(g.form === 'genevaD') return g.cdist * Math.sin(Math.PI / g.z);
  if(g.form && F[g.form].base === 'sprocket') return g.chainPitch / (2 * Math.sin(Math.PI / Math.max(g.z, 3)));
  return pitchR.call(Calc, g);
};
Calc.centerDistance = function(A, B, internal){
  if(A.form && mateOf(A) === 'geneva') return { a: A.cdist, aw: 0, a0: A.cdist };
  return cdist.call(Calc, A, B, internal);
};

/* which can sit with which */
const C = GW.Compat;
C.mateOf = mateOf;
C.mates = (a, b) => { const x = mateOf(a), y = mateOf(b); return x === y && x !== 'none'; };
C.fits = (a, b) => C.kindOf(a.type, b.type) && C.mates(a, b);
const check = C.check;
C.check = function(A, Bg, link){
  const out = check.call(C, A, Bg, link);
  if(link && link.kind === 'shaft') return out;
  if(A.form || Bg.form){
    // involute checks mean nothing for shapes that are not involute teeth
    if(Types.plain(A) || Types.plain(Bg)){
      out.issues = out.issues.filter(i => !/undercut|contact|point|interf|pa\b|press|fillet|shift|ratio of face|backlash|clearance/i.test(i.id + ' ' + i.text));
      out.info = out.info.filter(r => !/contact|pressure|clearance|backlash/i.test(r[0]));
    }
    if(!C.mates(A, Bg)){
      const mine = mateOf(A), want = mine === 'none' ? null : Object.keys(TYPES).find(k => !TYPES[k].base ? (mine === null && C.kindOf(A.type, k) && k === Bg.type) : (F[k].base && C.kindOf(A.type, F[k].base) && mateOf({ form: k }) === mine));
      out.issues.unshift({ level: 'err', id: 'type', text: mine === 'none' ? `A ${of(A).label.toLowerCase()} does not mesh with another gear. Put it on a shaft instead.` : `${of(A).label} and ${of(Bg).label.toLowerCase()} have different tooth shapes and cannot run together.`, optB: want ? { type: want } : null, optA: null });
    }
    if(mateOf(A) === 'cycdrive' && mateOf(Bg) === 'cycdrive'){
      const ring = A.form === 'pinring' ? A : Bg, d = ring === A ? Bg : A;
      out.issues = out.issues.filter(i => i.id !== 'z' && !/teeth/i.test(i.text));
      if(A.form === Bg.form) out.issues.unshift({ level: 'err', id: 'type', text: 'A cycloidal drive needs one disc and one pin ring.', optB: { type: A.form === 'pinring' ? 'cyclodisc' : 'pinring' }, optA: null });
      if(A === ring && Bg === d){ out.info = out.info.filter(r => r[0] !== 'Ratio' && r[0] !== 'Center distance'); out.info.unshift(['Ratio', d.z + ':1 reduction, output turns opposite to the input'], ['Center distance', U.fmt(ring.m / 2, 3) + ' mm']); }
      if(A.form !== Bg.form && ring.z !== d.z + 1) out.issues.unshift({ level: 'err', id: 'z', text: 'The ring needs exactly one more pin than the disc has lobes (' + (d.z + 1) + ').', optB: { z: Bg === ring ? d.z + 1 : ring.z - 1 }, optA: { z: A === ring ? d.z + 1 : ring.z - 1 } });
    }
    const ca = A.cdist, cb = Bg.cdist;
    if(mateOf(A) === 'geneva' && mateOf(Bg) === 'geneva'){
      if(A.form === Bg.form) out.issues.unshift({ level: 'err', id: 'type', text: 'A Geneva drive needs one driver and one wheel.', optB: { type: A.form === 'genevaW' ? 'genevaD' : 'genevaW' }, optA: null });
      if(Math.abs(ca - cb) > 0.05) out.issues.unshift({ level: 'err', id: 'cdist', text: `Both parts need the same center distance. ${Bg.name} should be ${U.fmt(ca, 2)} mm.`, optB: { cdist: ca }, optA: { cdist: cb } });
      if(A.z !== Bg.z) out.issues.unshift({ level: 'err', id: 'slots', text: `Both parts need the same number of slots (${A.z}).`, optB: { z: A.z }, optA: { z: Bg.z } });
      out.issues = out.issues.filter(i => i.id !== 'module' && i.id !== 'm');
    }
    const set = (k, v) => { const r = out.info.find(x => x[0] === k); if(r) r[1] = v; else out.info.push([k, v]); };
    if(mateOf(A) === 'geneva' && mateOf(Bg) === 'geneva'){
      const n = A.z;
      set('Ratio', 'one step of ' + U.fmt(360 / n, 1) + '° per driver turn');
      set('Moving part of each turn', U.fmt(180 - 360 / n, 1) + '° of 360°');
    }
    if(A.form === 'mutilated') set('Ratio', 'turns ' + U.fmt(A.arc * A.z / Bg.z, 3) + ' rev per driver turn, then waits');
    out.ok = out.supported && !out.issues.some(i => i.level === 'err');
  }
  return out;
};
C.partnersFor = g => {
  const mine = mateOf(g);
  if(mine === 'none') return [];
  const base = C.partnersOf(g.type);
  if(mine === null) return base;
  return Object.keys(F).filter(k => base.includes(F[k].base) && mateOf({ form: k }) === mine && !((mine === 'geneva' || mine === 'cycdrive') && k === g.form));
};

/* where the second part of a pair goes, and how it follows */
const M = GW.Mount, place = M.place, follow = M.follow;
M.place = function(P, Cg){
  const link = place.apply(M, arguments);
  if(!link) return link;
  if(P.form === 'mutilated'){ link.mode = 'part'; link.span = TAU * P.arc; link.from = link.qP0 + TAU * P.arc * 0.5; }
  if(P.form && F[P.form].lobes && link.mode === 'ell') link.n = F[P.form].lobes;
  if(mateOf(P) === 'geneva' && mateOf(Cg) === 'geneva'){
    const e = Cg.rt.pos.clone().sub(P.rt.pos), across = e.clone().projectOnPlane(new T.Vector3(0, 0, 1).applyQuaternion(P.rt.quat)).normalize();
    Cg.rt.pos.addScaledVector(across, (P.cdist + Cg.meshOffset) - e.dot(across));
    const x = new T.Vector3(1, 0, 0).applyQuaternion(P.rt.quat), y = new T.Vector3(0, 1, 0).applyQuaternion(P.rt.quat), a = Math.atan2(across.dot(y), across.dot(x));
    link.mode = 'geneva'; link.n = Math.round((P.form === 'genevaW' ? P : Cg).z); link.dir = a; link.drives = P.form === 'genevaD';
  }
  return link;
};
M.follow = function(link, qP){
  if(link.mode === 'part'){
    const eff = q => { const s = q - link.from + link.span, k = Math.floor(s / TAU); return k * link.span + Math.min(s - k * TAU, link.span); };
    return link.qC0 + link.kappa * (eff(qP) - eff(link.qP0));
  }
  if(link.mode === 'geneva'){
    if(!link.drives) return qP;
    const n = link.n, step = TAU / n, half = Math.PI / 2 - Math.PI / n, lam = Math.sin(Math.PI / n);
    const s = qP - link.dir, k = Math.round(s / TAU), a = s - k * TAU;
    const turn = t => Math.atan2(lam * Math.sin(t), 1 - lam * Math.cos(t));
    const beta = Math.abs(a) < half ? turn(a) : Math.sign(a) * turn(half);
    return link.dir + Math.PI + Math.PI / n - (k * step + beta + step / 2);
  }
  if(link.mode === 'ell' && link.n > 1){
    const n = link.n, a = link.a, e = link.ecc, Phi = n * (link.aP - qP), w = U.wrapPi(Phi);
    let th = -w;
    if(e > 1e-6){
      const rA = a * (1 - e * e) / (1 - e * Math.cos(w)), rB = 2 * a - rA, c = clamp((1 - a * (1 - e * e) / rB) / e, -1, 1);
      th = w >= 0 ? Math.acos(c) - TAU : -Math.acos(c);
    } else th = w >= 0 ? -w - Math.PI : -w - Math.PI;
    return link.aC - (TAU + th - (Phi - w)) / n;                 // external pair: the partner turns the other way
  }
  return follow.call(M, link, qP);
};
})();
