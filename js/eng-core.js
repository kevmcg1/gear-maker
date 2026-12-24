"use strict";
/* Gear Maker — engineering checks (numbers only, no screen code).
   Strength and life: Lewis bending plus Hertz contact with the usual load factors and a straight S-N line.
   Gear train and planetary solver. Print-readiness limits. Bearings.
   These are design-guidance formulas (Shigley, ISO 6336 / AGMA flavour): prototype and test before you trust a part. */
(function(){
const U = GW.U, MM = 25.4;
const rad = d => d * Math.PI / 180;

const Eng = GW.Eng = {
  /* ------------------------------------------------------------------ materials
     F = bending endurance MPa at 1e7 cycles, H = contact endurance MPa at 1e7 cycles, E = GPa, nu, kF / kH = S-N slopes */
  MAT: {
    c45:     { name: 'Steel C45 / 1045 normalized',      F: 190, H: 520,  E: 206, nu: 0.30, kF: 9,   kH: 6.6, k: 'metal' },
    q4140:   { name: 'Steel 4140 through hardened',      F: 300, H: 780,  E: 206, nu: 0.30, kF: 9,   kH: 6.6, k: 'metal' },
    case:    { name: 'Steel 8620 case hardened',         F: 430, H: 1400, E: 206, nu: 0.30, kF: 9,   kH: 6.6, k: 'metal' },
    ss304:   { name: 'Stainless 304',                    F: 130, H: 380,  E: 193, nu: 0.29, kF: 9,   kH: 6.6, k: 'metal' },
    ci30:    { name: 'Cast iron class 30',               F: 70,  H: 330,  E: 100, nu: 0.26, kF: 9,   kH: 6.6, k: 'metal' },
    bronze:  { name: 'Bronze C93200',                    F: 90,  H: 260,  E: 105, nu: 0.34, kF: 9,   kH: 6.6, k: 'metal' },
    brass:   { name: 'Brass C360',                       F: 50,  H: 150,  E: 100, nu: 0.34, kF: 9,   kH: 6.6, k: 'metal' },
    al6061:  { name: 'Aluminum 6061-T6',                 F: 70,  H: 180,  E: 69,  nu: 0.33, kF: 9,   kH: 6.6, k: 'metal' },
    acetal:  { name: 'Acetal (Delrin)',                  F: 28,  H: 42,   E: 3.1, nu: 0.35, kF: 6,   kH: 5,   k: 'plastic' },
    nylon:   { name: 'Nylon 66',                         F: 25,  H: 38,   E: 2.8, nu: 0.39, kF: 6,   kH: 5,   k: 'plastic' },
    pla:     { name: 'PLA, 3D printed',                  F: 14,  H: 24,   E: 3.5, nu: 0.36, kF: 6,   kH: 5,   k: 'print' },
    petg:    { name: 'PETG, 3D printed',                 F: 12,  H: 21,   E: 2.1, nu: 0.38, kF: 6,   kH: 5,   k: 'print' },
    abs:     { name: 'ABS, 3D printed',                  F: 10,  H: 18,   E: 2.2, nu: 0.35, kF: 6,   kH: 5,   k: 'print' },
    pa12:    { name: 'Nylon PA12, printed (SLS/MJF)',    F: 16,  H: 28,   E: 1.7, nu: 0.40, kF: 6,   kH: 5,   k: 'print' },
    resin:   { name: 'Tough resin, printed',             F: 12,  H: 22,   E: 2.5, nu: 0.38, kF: 6,   kH: 5,   k: 'print' }
  },
  /* a weakest-to-strongest order used by Fix this when it looks for a better material */
  LADDER: ['abs', 'petg', 'pla', 'resin', 'pa12', 'nylon', 'acetal', 'brass', 'al6061', 'ci30', 'bronze', 'ss304', 'c45', 'q4140', 'case'],
  KO: { smooth: 1.0, light: 1.25, medium: 1.5, heavy: 1.75 },

  /* default material from how the gear looks / is made */
  defaultMat(g){
    if(g.tolerance === 'fdm') return 'pla';
    if(g.tolerance === 'sla') return 'resin';
    return { steel: 'c45', brass: 'brass', aluminum: 'al6061', bronze: 'bronze', plastic: 'acetal', nylon: 'nylon', iron: 'ci30' }[g.finish] || 'c45';
  },

  /* Lewis form factor Y (Shigley) for 20 degree full depth teeth */
  LEWIS: [[12, .245], [13, .261], [14, .277], [15, .290], [16, .296], [17, .303], [18, .309], [19, .314], [20, .322], [21, .328], [22, .331], [24, .337], [26, .346], [28, .353], [30, .359], [34, .371], [38, .384], [43, .397], [50, .409], [60, .422], [75, .435], [100, .447], [150, .460], [300, .472], [400, .480], [1e9, .485]],
  lewisY(zv){
    const T = Eng.LEWIS;
    if(zv <= T[0][0]) return T[0][1] * Math.max(0.7, zv / T[0][0]);
    for(let i = 1; i < T.length; i++) if(zv <= T[i][0]){ const a = T[i - 1], b = T[i]; return a[1] + (b[1] - a[1]) * (zv - a[0]) / (b[0] - a[0]); }
    return T[T.length - 1][1];
  },

  /* ------------------------------------------------------------------ strength and life of one meshing pair
     p = { Ft (N), a: tooth spec, b: tooth spec }, a tooth spec = { z, m, pa, beta, face, x, ring, rpm, mat, idler }
     opts = { ko, km, hours } -> { a:{...}, b:{...}, sigmaH, ... } */
  pair(Ft, A, B, opts){
    opts = opts || {};
    const ko = opts.ko || 1.25, km = opts.km || 1.3, target = opts.hours || 1000, sfReq = opts.sf || 1.5;
    const face = Math.min(A.face, B.face);
    const dA = A.m * A.z, dB = B.m * B.z;
    const al = rad(A.pa), alt = Math.atan(Math.tan(al) / Math.max(Math.cos(rad(A.beta || 0)), 0.2));
    const V = Math.abs(A.rpm) * Math.PI / 30 * dA / 2 / 1000;              // pitch line speed m/s
    const plastic = [A, B].some(s => Eng.MAT[s.mat].k !== 'metal');
    const kv = plastic ? 1 + V / 3.05 * 0.5 : (6.1 + V) / 6.1;               // Barth-type speed factor
    const load = Ft * ko * kv * km;
    const one = (S, O) => {
      const M = Eng.MAT[S.mat], beta = rad(S.beta || 0), mn = S.m * Math.cos(beta);
      const zv = S.z / Math.pow(Math.max(Math.cos(beta), 0.2), 3);
      const Y = S.ring ? Math.max(Eng.lewisY(Math.max(zv, 12)) * 1.2, 0.3) : Eng.lewisY(zv);       // a ring tooth is stubbier: a little stronger
      const epsB = face * Math.sin(beta) / (Math.PI * mn), Yb = Math.max(0.75, 1 - epsB * (S.beta || 0) / 120);
      const sF = load / (face * mn * Y) / Yb;                                  // bending MPa (N/mm^2)
      const fF = S.idler ? 0.7 : 1;                                            // an idler tooth is bent both ways
      const lim = M.F * fF;
      const rpm = Math.max(Math.abs(S.rpm), 1e-6);
      const hoursOf = (s, l, k) => s <= l ? Infinity : 1e7 * Math.pow(l / s, k) / (rpm * 60 * (S.idler ? 2 : 1));
      const allowed = (l, k) => l * U.clamp(Math.pow(1e7 / (target * rpm * 60 * (S.idler ? 2 : 1)), 1 / k), 0.7, 2.2);
      return { mat: S.mat, sigmaF: sF, allowF: allowed(lim, M.kF), limF: lim, sfF: allowed(lim, M.kF) / sF, hoursF: hoursOf(sF, lim, M.kF), rpm, kv, Y, zv };
    };
    // Hertz contact at the pitch point (line contact between two cylinders)
    const MA = Eng.MAT[A.mat], MB = Eng.MAT[B.mat];
    const rhoA = dA / 2 * Math.sin(alt), rhoB = dB / 2 * Math.sin(alt);
    const curv = (A.ring ? -1 : 1) / rhoA + (B.ring ? -1 : 1) / rhoB;
    const elastic = (1 - MA.nu * MA.nu) / (MA.E * 1000) + (1 - MB.nu * MB.nu) / (MB.E * 1000);
    const Fn = load / Math.cos(alt);
    const sH = Math.sqrt(Math.max(Fn / (Math.PI * face) * Math.abs(curv) / elastic, 0));
    const ctx = S => {
      const M = Eng.MAT[S.mat], rpm = Math.max(Math.abs(S.rpm), 1e-6), lim = M.H;
      const allowed = lim * U.clamp(Math.pow(1e7 / (target * rpm * 60 * (S.idler ? 2 : 1)), 1 / M.kH), 0.7, 2.2);
      return { sigmaH: sH, allowH: allowed, limH: lim, sfH: allowed / sH, hoursH: sH <= lim ? Infinity : 1e7 * Math.pow(lim / sH, M.kH) / (rpm * 60 * (S.idler ? 2 : 1)) };
    };
    const a = Object.assign(one(A, B), ctx(A)), b = Object.assign(one(B, A), ctx(B));
    const needH = Math.max(1, sfReq * 0.8);
    [a, b].forEach(r => { r.sf = Math.min(r.sfF, r.sfH); r.hours = Math.min(r.hoursF, r.hoursH); r.needH = needH; r.ok = r.sfF >= sfReq && r.sfH >= needH; });
    return { Ft, face, V, kv, load, sigmaH: sH, a, b, sfReq, target };
  },

  /* every way to fix a weak pair, cheapest first. test(mod) must return the pair result for a spec change */
  fixes(solve){
    // solve(ch) -> { ok, worst } with ch = { face, m, matA, matB }
    const out = [], base = solve({});
    if(base.ok) return out;
    const m0 = base.m, f0 = base.face;
    const cap = 14 * m0;
    // 1) widen the teeth
    let f = f0;
    for(let i = 0; i < 40 && f < cap; i++){ f *= 1.12; if(solve({ face: f }).ok){ out.push({ kind: 'face', face: f, text: 'Widen the teeth' }); break; } }
    // 2) bigger module (same tooth counts, same ratio, wider center distance)
    const series = [0.5, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
    for(const m of series){ if(m <= m0 * 1.001) continue; const face = Math.min(Math.max(f0, 8 * m), cap * m / m0); if(solve({ m, face }).ok){ out.push({ kind: 'm', m, face, text: 'Use a bigger module' }); break; } }
    // 3) stronger material for the weak gear
    const cur = Eng.LADDER.indexOf(base.matWeak);
    for(let i = Math.max(cur + 1, 0); i < Eng.LADDER.length; i++){ if(solve({ mat: Eng.LADDER[i] }).ok){ out.push({ kind: 'mat', mat: Eng.LADDER[i], text: 'Use a stronger material' }); break; } }
    return out;
  },

  /* ------------------------------------------------------------------ gear train arithmetic */
  /* compound train search: ratio R from `stages` pairs of (pinion, gear), teeth between lo and hi. Returns the best few. */
  searchTrain(R, o){
    o = o || {};
    const lo = o.lo || 12, hi = o.hi || 80, tol = o.tol == null ? 0.005 : o.tol, maxStages = o.stages || 3, keep = 6;
    const res = [];
    const pairs = [];
    for(let a = lo; a <= hi; a++) for(let b = lo; b <= hi; b++){ const r = b / a; if(r >= 1 && r <= 8) pairs.push({ a, b, r }); }
    const push = (stages, r) => { const err = Math.abs(r - R) / R; if(err <= tol) res.push({ stages, ratio: r, err, size: stages.reduce((s, p) => s + p.a + p.b, 0) }); };
    for(let n = 1; n <= maxStages; n++){
      const rec = (k, acc, r) => {
        if(k === n){ push(acc.slice(), r); return; }
        for(const p of pairs){
          if(k + 1 < n && r * p.r * 1 > R * 1.0001) continue;
          if(r * p.r > R * (1 + tol) * Math.pow(8, n - k - 1)) continue;
          acc.push(p); rec(k + 1, acc, r * p.r); acc.pop();
          if(res.length > 4000) return;
        }
      };
      if(n === 1) pairs.forEach(p => push([p], p.r)); else rec(0, [], 1);
      if(res.length > 4000) break;
    }
    res.sort((x, y) => x.err - y.err || x.stages.length - y.stages.length || x.size - y.size);
    const seen = new Set(), out = [];
    for(const r of res){ const k = r.stages.map(s => s.a + ':' + s.b).join('/'); if(seen.has(k)) continue; seen.add(k); out.push(r); if(out.length >= keep) break; }
    return out.sort((x, y) => (x.err > 1e-9 ? 1 : 0) - (y.err > 1e-9 ? 1 : 0) || x.stages.length - y.stages.length || x.size - y.size);
  },

  /* planetary set: sun zs, planet zp, ring zr, n planets */
  planetary(zs, zp, zr, n){
    const out = { zs, zp, zr, n };
    out.fits = zr === zs + 2 * zp;
    out.assembly = (zs + zr) % n === 0;                                 // planets can be spaced evenly
    out.neighbor = Math.sin(Math.PI / n) > (zp + 2) / (zs + zp);        // planets clear each other (tip to tip)
    out.ratios = [
      { name: 'Ring fixed, sun in, carrier out', ratio: 1 + zr / zs, dir: 'same direction' },
      { name: 'Sun fixed, ring in, carrier out', ratio: 1 + zs / zr, dir: 'same direction' },
      { name: 'Carrier fixed, sun in, ring out', ratio: -zr / zs, dir: 'opposite direction' },
      { name: 'Ring fixed, carrier in, sun out (speed up)', ratio: 1 / (1 + zr / zs), dir: 'same direction' }
    ];
    out.planetSpeed = zs / zp;                                          // planet speed about its own axis vs sun, carrier fixed
    out.hunting = gcd(zr, zp) === 1;
    return out;
  },
  /* planets needed counts that fit evenly for a tooth set */
  planetCounts(zs, zr){ const r = []; for(let n = 2; n <= 8; n++) if((zs + zr) % n === 0) r.push(n); return r; },
  gcd: (a, b) => gcd(a, b),

  /* ------------------------------------------------------------------ 3D print readiness */
  printLimits: { fdm: { nozzle: 0.4, layer: 0.2, backlash: 0.2, wall: 1.2, tip: 0.8 }, sla: { nozzle: 0.1, layer: 0.05, backlash: 0.1, wall: 0.6, tip: 0.35 }, sls: { nozzle: 0.2, layer: 0.1, backlash: 0.15, wall: 0.8, tip: 0.5 } },

  /* ------------------------------------------------------------------ bearings (deep groove ball, metric): [name, bore, outside, width] */
  BEARINGS: [['623', 3, 10, 4], ['624', 4, 13, 5], ['625', 5, 16, 5], ['626', 6, 19, 6], ['607', 7, 19, 6], ['608', 8, 22, 7], ['609', 9, 24, 7], ['6000', 10, 26, 8], ['6001', 12, 28, 8], ['6002', 15, 32, 9], ['6003', 17, 35, 10], ['6004', 20, 42, 12], ['6005', 25, 47, 12], ['6006', 30, 55, 13], ['6007', 35, 62, 14], ['6008', 40, 68, 15]],
  bearingFor(shaft){
    const B = Eng.BEARINGS.find(b => b[1] >= shaft - 1e-6);
    return B ? { name: B[0], id: B[1], od: B[2], w: B[3], exact: Math.abs(B[1] - shaft) < 0.06 } : null;
  }
};

function gcd(a, b){ return b ? gcd(b, a % b) : a; }
})();
