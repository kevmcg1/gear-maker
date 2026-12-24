"use strict";
/* Gear Maker — click any parameter or readout and see how its number is worked out. */
(function(){
const U = GW.U, C = GW.Calc, G = () => GW.Gears, UI = GW.UI;
const esc = U.esc, rad = U.rad, dg = r => r * 180 / Math.PI;
const inch = () => GW.Units.inch;
const L = mm => inch() ? `${(mm / 25.4).toFixed(4)} in (${+mm.toFixed(3)} mm)` : `${+mm.toFixed(3)} mm (${(mm / 25.4).toFixed(4)} in)`;
const n = (v, d) => String(+(+v).toFixed(d == null ? 4 : d));
const BEVEL = g => g.type === 'bevel' || g.type === 'spiralbevel';
const count = g => g.type === 'worm' ? g.starts : g.z;

/* A step is { h, expr, terms: [[symbol, value, meaning]], res: [symbol, value, meaning] } or { h, text, terms }.
   {0} {1} ... in expr / text stand for the terms, so a term keeps one color from the formula to the numbers. */
const f = (h, expr, terms, res) => ({ h, expr, terms, res });
const note = (h, text, terms) => ({ h, text, terms: terms || [] });
const T = {
  m: g => ['m', L(g.m), 'module (tooth size)'],
  z: (g, s) => [s || 'z', n(g.z), 'teeth on ' + g.name],
  pa: g => ['α', n(g.pa) + '°', 'pressure angle'],
  x: g => ['x', n(g.x), 'profile shift']
};

const E = GW.Explain = {
  pitch(g){
    const res = ['D', L(2 * C.pitchR(g)), 'pitch diameter'];
    if(g.type === 'sprocket') return [f('Chain sprocket pitch diameter', '{0} ÷ sin(180° ÷ {1})', [['p', L(g.chainPitch), 'chain pitch'], T.z(g)], res)];
    if(g.type === 'pulley') return [f('Pulley pitch diameter', '{0} × {1} ÷ π', [T.z(g), ['p', L(g.beltPitch), 'belt pitch']], res)];
    if(g.type === 'worm') return [f('Worm pitch diameter', '{0}', [['d', L(g.wormDia), 'diameter set on the worm']], res)];
    if(g.type === 'elliptical') return [f('Ellipse', '2 × {0}', [['A', L(g.majorA), 'semi-major axis']], res)];
    if(g.form && Math.abs(2 * C.pitchR(g) - g.m * g.z) > 1e-6) return [note('Pitch diameter', 'This gear type is sized from its own settings: {0}', [res])];
    return [f('Pitch diameter', '{0} × {1}', [T.m(g), T.z(g)], res)];
  },
  speed(g){
    const chain = []; for(let x = g; x; x = x.parentId ? G().get(x.parentId) : null) chain.unshift(x);
    const rpm = x => x.type === 'rack' ? L(Math.abs(x.rt.omega || 0)) + '/s' : n(Math.abs((x.rt.omega || 0) * 30 / Math.PI), 2) + ' rpm';
    const root = chain[0], out = [note('Driver speed', root.name + ' is set to {0}, turning {1} (a minus sign reverses it)', [['n', root.type === 'rack' ? L(root.rpm) + '/s' : n(root.rpm) + ' rpm', 'driver speed'], ['dir', GW.Driver.sense(root), 'direction seen from the front face']])];
    for(let i = 1; i < chain.length; i++){
      const P = chain[i - 1], c = chain[i], h = P.name + ' → ' + c.name, input = ['n₁', rpm(P), 'speed of ' + P.name], res = [c.type === 'rack' ? 'v₂' : 'n₂', rpm(c), (c.type === 'rack' ? 'travel of ' : 'speed of ') + c.name];
      const md = c.rt.link && c.rt.link.mode;
      if(md === 'cycdrive') out.push(f(h + ', turns ' + GW.Driver.sense(c), '{0} ÷ {1}', [input, ['n', n(c.rt.link.lobes), 'lobes on the disc']], res));
      else if(md === 'geneva' && c.rt.link.drives) out.push(f(h + ' (average: it steps, then waits)', '{0} ÷ {1}', [input, ['n', n(c.rt.link.n), 'slots on the wheel']], res));
      else if(c.linkKind === 'same shaft') out.push(f(h + ' (same shaft)', '{0}', [input], res));
      else if(c.type === 'rack') out.push(f(h, '{0} × 2π ÷ 60 × {1}', [input, ['r', L(C.pitchR(P)), 'pinion pitch radius']], res));
      else if(P.type === 'rack') out.push(f(h, '{0} ÷ {1} × 60 ÷ 2π', [['v₁', rpm(P), 'rack travel'], ['r', L(C.pitchR(c)), 'pinion pitch radius']], res));
      else out.push(f(h + ', turns ' + GW.Driver.sense(c), '{0} × {1} ÷ {2}', [input, ['z₁', n(count(P)), 'teeth (or starts) on ' + P.name], ['z₂', n(count(c)), 'teeth (or starts) on ' + c.name]], res));
    }
    return out;
  },
  center(P, c){
    const k = c.rt.link && c.rt.link.kind, off = c.meshOffset || 0, out = [];
    const extra = base => { if(off) out.push(f('Extra center distance', '{0} + {1}', [['a', L(base), 'distance before the extra'], ['e', L(off), 'extra center distance you set']], ['a′', L(base + off), 'center distance'])); return out; };
    const l = c.rt.link || {};
    if(l.mode === 'cycdrive'){ const e = P.m / 2; out.push(f('Eccentricity of the input shaft', '{0} ÷ 2', [T.m(P)], ['e', L(e), 'center distance'])); return extra(e); }
    if(l.mode === 'geneva') return [note('Geneva drive', 'Set on the gears: the driver and wheel centers are {0} apart.', [['a', L(P.rt.pos.distanceTo(c.rt.pos)), 'center distance']])];
    if(k === 'ext' || k === 'ring'){
      const ring = k === 'ring', cd = C.centerDistance(P, c, ring), R = P.type === 'internal' ? P : c, pin = R === P ? c : P;
      const zs = ring ? R.z - pin.z : P.z + c.z, xs = ring ? R.x - pin.x : P.x + c.x;
      out.push(f('Standard center distance', '{0} × {1} ÷ 2', [T.m(P), [ring ? 'z₂ − z₁' : 'z₁ + z₂', n(zs), ring ? 'ring teeth minus pinion teeth' : 'teeth of both gears added']], ['a₀', L(cd.a0), 'standard center distance']));
      if(Math.abs(xs) > 1e-9){
        out.push(f('Working pressure angle', 'inv⁻¹( inv {0} + 2 × tan {0} × {1} ÷ {2} )', [T.pa(P), ['Σx', n(xs), 'profile shifts combined'], ['Σz', n(zs), 'teeth combined']], ['αw', n(dg(cd.aw)) + '°', 'working pressure angle']));
        out.push(f('Shifted center distance', '{0} × cos {1} ÷ cos {2}', [['a₀', L(cd.a0), 'standard center distance'], T.pa(P), ['αw', n(dg(cd.aw)) + '°', 'working pressure angle']], ['a', L(cd.a), 'center distance']));
      }
      return extra(cd.a);
    }
    if(k === 'worm'){ const w = P.type === 'worm' ? P : c, wh = w === P ? c : P, base = (w.wormDia + wh.m * wh.z) / 2; out.push(f('Worm center distance', '({0} + {1} × {2}) ÷ 2', [['d', L(w.wormDia), 'worm pitch diameter'], T.m(wh), T.z(wh)], ['a', L(base), 'center distance'])); return extra(base); }
    if(k === 'cyc'){ const base = P.m * (P.z + c.z) / 2; out.push(f('Cycloidal center distance', '{0} × ({1} + {2}) ÷ 2', [T.m(P), T.z(P, 'z₁'), T.z(c, 'z₂')], ['a', L(base), 'center distance'])); return extra(base); }
    if(k === 'ell'){ out.push(f('Elliptical center distance', '2 × {0}', [['A', L(P.majorA), 'semi-major axis']], ['a', L(2 * P.majorA), 'center distance'])); return extra(2 * P.majorA); }
    if(k === 'chain' || k === 'belt'){ const x = C.pitchR(P), y = C.pitchR(c); return [f('Span between wheels', '{0} + {1} + {2}', [['r₁', L(x), 'pitch radius of ' + P.name], ['r₂', L(y), 'pitch radius of ' + c.name], ['s', L(off), 'span you set']], ['a', L(Math.max(x + y + off, (x + y) * 0.6)), 'center distance'])]; }
    return [note('Center distance', 'Measured between the two gear centers as placed: {0}', [['a', L(P.rt.pos.distanceTo(c.rt.pos)), 'center distance']])];
  },
  clearance(P, c){
    const a = C.centerDistance(P, c, false).a + (c.meshOffset || 0), A = C.radii(P), B = C.radii(c);
    const one = (x, X, y, Y, s) => f(x.name + ' tip into ' + y.name + ' root', '{0} − ({1} + {2})', [['a', L(a), 'center distance'], ['ra', L(X.ra), 'tip radius of ' + x.name], ['rf', L(Y.rf), 'root radius of ' + y.name]], [s, L(a - X.ra - Y.rf), 'clearance']);
    const c1 = a - A.ra - B.rf, c2 = a - B.ra - A.rf;
    return [one(P, A, c, B, 'c₁'), one(c, B, P, A, 'c₂'), f('Tip clearance', 'smaller of {0} and {1}', [['c₁', L(c1), 'first clearance'], ['c₂', L(c2), 'second clearance']], ['c', L(Math.min(c1, c2)), 'tip clearance'])];
  },
  contact(P, c){
    const a = C.centerDistance(P, c, false).a + (c.meshOffset || 0), A = C.radii(P), B = C.radii(c);
    const aw = Math.acos(U.clamp((A.rb + B.rb) / a, -1, 1)), g1 = Math.sqrt(Math.max(A.ra ** 2 - A.rb ** 2, 0)), g2 = Math.sqrt(Math.max(B.ra ** 2 - B.rb ** 2, 0));
    const line = g1 + g2 - a * Math.sin(aw), pb = Math.PI * P.m * Math.cos(rad(P.pa)), eps = line / pb;
    const aT = ['a', L(a), 'center distance'], awT = ['αw', n(dg(aw)) + '°', 'working pressure angle'];
    const reach = (g, R, v, s) => f('Contact reach of ' + g.name, '√( {0}² − {1}² )', [['ra', L(R.ra), 'tip radius'], ['rb', L(R.rb), 'base radius']], [s, L(v), 'reach along the contact line']);
    const out = [
      f('Working pressure angle', 'cos⁻¹( ({0} + {1}) ÷ {2} )', [['rb₁', L(A.rb), 'base radius of ' + P.name], ['rb₂', L(B.rb), 'base radius of ' + c.name], aT], awT),
      reach(P, A, g1, 'g₁'), reach(c, B, g2, 'g₂'),
      f('Length of the contact line', '{0} + {1} − {2} × sin {3}', [['g₁', L(g1), 'reach of ' + P.name], ['g₂', L(g2), 'reach of ' + c.name], aT, awT], ['g', L(line), 'contact length']),
      f('Base pitch', 'π × {0} × cos {1}', [T.m(P), T.pa(P)], ['pb', L(pb), 'base pitch']),
      f('Profile contact ratio', '{0} ÷ {1}', [['g', L(line), 'contact length'], ['pb', L(pb), 'base pitch']], ['ε', n(eps, 3), 'teeth in contact on average'])];
    if(P.type === 'helical' || P.type === 'herring'){
      const b = GW.Compat.helixFace(P, c), o = b * Math.tan(Math.abs(rad(P.helix))) / (Math.PI * P.m);
      out.push(f('Helix overlap', '{0} × tan {1} ÷ (π × {2})', [['b', L(b), P.type === 'herring' ? 'shared width of one half' : 'shared face width'], ['β', n(Math.abs(P.helix)) + '°', 'helix angle'], T.m(P)], ['εβ', n(o, 3), 'helix overlap']));
      out.push(f('Total contact ratio', '{0} + {1}', [['ε', n(eps, 3), 'profile ratio'], ['εβ', n(o, 3), 'helix overlap']], ['εγ', n(eps + o, 3), 'total']));
    }
    return out;
  },
  ratio(P, c){
    if(c.linkKind === 'same shaft') return [note('Same shaft', 'Both turn together, so the ratio is {0}', [['i', '1:1', 'ratio']])];
    const l = c.rt.link || {};
    if(l.mode === 'cycdrive') return [f('Cycloidal drive: the disc slips back one lobe per input turn', '1 ÷ {0}', [['n', n(l.lobes), 'lobes on the disc']], ['i', n(1 / l.lobes, 4) + ' ×', 'output speed ÷ input speed, opposite direction'])];
    if(l.mode === 'geneva' && l.drives) return [f('One slot per driver turn', '1 ÷ {0}', [['n', n(l.n), 'slots on the wheel']], ['i', n(1 / l.n, 4) + ' ×', 'average output speed ÷ input speed'])];
    return [f('Output speed per input turn', '{0} ÷ {1}', [['z₁', n(count(P)), 'teeth (or starts) on ' + P.name], ['z₂', n(count(c)), 'teeth (or starts) on ' + c.name]], ['i', n(count(P) / count(c), 4) + ' ×', 'output speed ÷ input speed'])];
  },
  loop(P, c){
    const x = C.pitchR(P), y = C.pitchR(c), d = Math.max(x + y + (c.meshOffset || 0), (x + y) * 0.6), len = C.loopLength(x, y, d), chain = P.type === 'sprocket', p = chain ? P.chainPitch : P.beltPitch;
    return [
      f('Loop length', '2 × √({2}² − ({0} − {1})²) + π × ({0} + {1}) + 2 × ({0} − {1}) × sin⁻¹(({0} − {1}) ÷ {2})', [['r₁', L(x), 'first pitch radius'], ['r₂', L(y), 'second pitch radius'], ['a', L(d), 'center distance']], ['l', L(len), 'loop length']),
      f(chain ? 'Links' : 'Belt teeth', '{0} ÷ {1}', [['l', L(len), 'loop length'], ['p', L(p), chain ? 'chain pitch' : 'belt pitch']], ['N', n(len / p, 2), 'count before rounding']),
      note('Rounded', chain ? 'A chain needs an even count: {0}' : 'Nearest whole belt: {0}', [['N′', String(chain ? 2 * Math.round(len / p / 2) : Math.round(len / p)), chain ? 'links' : 'teeth']])];
  },

  /* a readout from the analysis panel */
  read(key, g, P, c){
    const pair = P && c, w = pair && (P.type === 'worm' ? P : c);
    if(key === 'Speed' || key === 'Travel') return E.speed(g);
    if(key === 'Pitch Ø') return E.pitch(g);
    if(key === 'Torque gain'){ const r = G().rootOf(g), rpm = x => n(Math.abs(x.rt.omega * 30 / Math.PI), 3) + ' rpm'; return [f('Torque gain (friction losses ignored)', '{0} ÷ {1}', [['n₁', rpm(r), 'speed of ' + r.name], ['n₂', rpm(g), 'speed of ' + g.name]], ['T', n(Math.abs(r.rt.omega / g.rt.omega), 3) + ' ×', 'torque out for each unit of torque in'])]; }
    if(!pair) return null;
    if(key === 'Ratio') return E.ratio(P, c);
    if(key === 'Center distance') return E.center(P, c);
    if(key === 'Tip clearance') return E.clearance(P, c);
    if(key === 'Contact ratio') return E.contact(P, c);
    if(key === 'Face contact') return [f('Face contact', 'smaller of {0} and {1}', [['b₁', L(P.thick), 'face width of ' + P.name], ['b₂', L(c.thick), 'face width of ' + c.name]], ['b', L(Math.min(P.thick, c.thick)), 'shared face'])];
    if(key === 'Chain length' || key === 'Belt length') return E.loop(P, c);
    if(key === 'Lead angle') return [f('Lead angle', 'tan⁻¹( {0} × {1} ÷ {2} )', [['s', n(w.starts), 'worm starts'], T.m(w), ['d', L(w.wormDia), 'worm pitch diameter']], ['γ', n(dg(Math.atan(w.starts * w.m / w.wormDia)), 3) + '°', 'lead angle'])];
    if(key === 'Travel per turn'){ const p = P.type === 'rack' ? c : P; return [f('Travel per turn', 'π × {0} × {1}', [T.m(p), T.z(p)], ['t', L(Math.PI * p.m * p.z), 'rack travel per pinion turn'])]; }
    if(key === 'Rack length'){ const r = P.type === 'rack' ? P : c; return [f('Rack length', '{0} × π × {1}', [T.z(r), T.m(r)], ['l', L(r.z * Math.PI * r.m), 'rack length'])]; }
    if(key === 'Cone distance'){
      const sg = c.shaftAngle || 90, s = rad(sg), d = Math.atan2(Math.sin(s), c.z / P.z + Math.cos(s)), R = P.m * P.z / 2 / Math.sin(d);
      return [f('Pitch cone angle', 'tan⁻¹( sin {0} ÷ ({1} ÷ {2} + cos {0}) )', [['Σ', n(sg) + '°', 'shaft angle'], T.z(c, 'z₂'), T.z(P, 'z₁')], ['δ', n(dg(d), 3) + '°', 'pitch cone angle']),
        f('Cone distance', '{0} ÷ sin {1}', [['r', L(P.m * P.z / 2), 'pitch radius'], ['δ', n(dg(d), 3) + '°', 'pitch cone angle']], ['R', L(R), 'cone distance'])];
    }
    if(key === 'Axial thrust') return [f('Axial thrust', 'tan {0}', [['β', n(Math.abs(P.helix)) + '°', 'helix angle']], ['Fa/Ft', n(Math.tan(rad(Math.abs(P.helix)))), 'share of the driving force pushing along the shaft'])];
    if(key === 'Type'){ const sg = c.shaftAngle || 90; return [f('Mitre gears: equal teeth, so each cone is half', '{0} ÷ 2', [['Σ', n(sg) + '°', 'shaft angle']], ['δ', n(sg / 2) + '°', 'pitch cone angle of each gear'])]; }
    if(key === 'Note') return [note('Approximation', 'Non-circular teeth with eccentricity {0} are a layout model, not an exact cutting profile.', [['e', n(P.ecc), 'eccentricity']])];
    if(key === 'Fit') return [note('Sliding fit', 'Shaft teeth {0} and hub teeth {1} turn together and may slide along the axis.', [T.z(P, 'z₁'), T.z(c, 'z₂')])];
    return null;
  },

  /* a machining limit from a table */
  limit(label, value, g, P, c){
    const M = GW.Machining, i = g.info || {}, cls = M.cls, k = Math.pow(Math.SQRT2, cls - 5);
    const d = g.type === 'rack' ? g.z * g.m : 2 * (i.pitchR || i.outerR || 10), m = g.m, b = g.thick, od = 2 * (i.outerR || 10);
    const um = v => n(v, 2) + ' µm', dT = ['d', n(d, 2) + ' mm', 'pitch diameter, in mm'], mT = ['m', n(m) + ' mm', 'module, in mm'], bT = ['b', L(b), 'face width'], bmm = ['b', n(b, 2) + ' mm', 'face width, in mm'];
    const lim = note('Limit', '{0}', [['T', value, label]]);
    const flank = (name, expr, terms, base) => [f(name + ' deviation at class 5', expr, terms, ['T₅', um(base), 'class 5 value']), f('Scale to class ' + cls, '{0} × √2^({1} − 5)', [['T₅', um(base), 'class 5 value'], ['Q', String(cls), 'quality class']], ['T', um(base * k), 'allowed deviation']), lim];
    if(/^Single pitch/.test(label)) return flank('Single pitch', '0.001 × {0} + 0.4 × {1} + 5', [dT, mT], 0.001 * d + 0.4 * m + 5);
    if(/^Total pitch/.test(label)) return flank('Total pitch', '0.002 × {0} + 0.55 × √{0} + 0.7 × {1} + 12', [dT, mT], 0.002 * d + 0.55 * Math.sqrt(d) + 0.7 * m + 12);
    if(/^Profile dev/.test(label)) return flank('Profile', '√( (0.4 × {1} + 0.001 × {0} + 4)² + (0.55 × {1} + 5)² )', [dT, mT], Math.hypot(0.4 * m + 0.001 * d + 4, 0.55 * m + 5));
    if(/^Helix/.test(label)) return flank('Helix', '√( (0.05 × √{0} + 0.35 × √{1} + 4)² + (0.07 × √{0} + 0.45 × √{1} + 4)² )', [dT, bmm], Math.hypot(0.05 * Math.sqrt(d) + 0.35 * Math.sqrt(b) + 4, 0.07 * Math.sqrt(d) + 0.45 * Math.sqrt(b) + 4));
    const Fp = (0.002 * d + 0.55 * Math.sqrt(d) + 0.7 * m + 12) * k / 1000;
    if(/runout/.test(label)){
      if(g.type === 'sprocket' || g.type === 'pulley') return [f('Runout', 'larger of 0.1 mm and 0.0008 × {0}', [['D', L(od), 'outside diameter']], ['Fr', L(Math.max(0.1, 0.0008 * od)), 'allowed runout']), lim];
      return [f('Runout', '0.9 × {0}', [['Fp', L(Fp), 'total pitch deviation']], ['Fr', L(0.9 * Fp), 'allowed runout']), lim];
    }
    if(label === 'Tooth thickness'){
      const s = m * (Math.PI / 2 + 2 * g.x * Math.tan(rad(g.pa))) - g.backlash / 2, it9 = M.it(9, d), Tsn = 2 * Math.tan(rad(g.pa)) * Math.hypot(0.9 * Fp, 1.26 * it9);
      return [f('Design tooth thickness', '{0} × (π ÷ 2 + 2 × {1} × tan {2}) − {3} ÷ 2', [T.m(g), T.x(g), T.pa(g), ['j', L(g.backlash), 'backlash']], ['s', L(s), 'tooth thickness']),
        f('Thickness tolerance', '2 × tan {0} × √( {1}² + (1.26 × {2})² )', [T.pa(g), ['Fr', L(0.9 * Fp), 'runout'], ['IT9', L(it9), 'ISO grade 9 band']], ['Ts', L(Tsn), 'thickness tolerance']), lim];
    }
    const band = (h, text, terms) => [note(h, text, terms), lim];
    if(/H7/.test(label)) return band('Hole fit H7', 'A {0} bore may run from nominal up to {1} oversize.', [['d', L(g.bore), 'bore'], ['IT7', L(M.it(7, g.bore)), 'ISO 286 band for this size']]);
    if(/g6/.test(label)) return band('Shaft fit g6', 'A {0} shaft sits {1} under nominal, with a further band of {2}.', [['d', L(g.bore), 'shaft size'], ['es', L(M.g6(g.bore)), 'g clearance'], ['IT6', L(M.it(6, g.bore)), 'ISO 286 band']]);
    if(/JS9/.test(label)) return [f('Keyway JS9, each way', '{0} ÷ 2', [['IT9', L(M.it(9, g.keyW)), 'ISO 286 band for a ' + L(g.keyW) + ' keyway']], ['±', L(M.it(9, g.keyW) / 2), 'plus or minus']), lim];
    if(/h11/.test(label)){ const dd = /Root|Groove/.test(label) ? 2 * (i.rootR || 10) : od; return band('Diameter h11', 'A {0} diameter may run from nominal down to {1} under.', [['D', L(dd), 'diameter'], ['IT11', L(M.it(11, dd)), 'ISO 286 band']]); }
    if(label === 'Face width') return band('General tolerance ISO 2768-m', 'A {0} face width allows ± {1}.', [bT, ['±', L(M.general(b)), 'general tolerance for this size']]);
    if(P && c){
      const a = P.rt.pos.distanceTo(c.rt.pos);
      if(/^Center distance \(js7\)/.test(label)) return E.center(P, c).concat([f('Tolerance js7, each way', '{0} ÷ 2', [['IT7', L(M.it(7, Math.max(a, 3))), 'ISO 286 band']], ['±', L(M.it(7, Math.max(a, 3)) / 2), 'plus or minus']), lim]);
      if(label === 'Backlash, acceptable range'){
        const j = (2 / 3) * (0.06 + 0.0005 * a + 0.03 * P.m), it9 = M.it(9, Math.max(a, 3));
        return [f('Minimum backlash', '2/3 × (0.06 + 0.0005 × {0} + 0.03 × {1})', [['a', n(a, 2) + ' mm', 'center distance, in mm'], ['m', n(P.m) + ' mm', 'module, in mm']], ['jmin', L(j), 'least backlash']), f('Maximum backlash', '{0} + 2 × {1}', [['jmin', L(j), 'least backlash'], ['IT9', L(it9), 'ISO 286 band']], ['jmax', L(j + 2 * it9), 'most backlash']), lim];
      }
      if(label === 'Backlash as designed') return [f('Backlash as designed', '{0} + {1}', [['j₁', L(P.backlash), 'backlash on ' + P.name], ['j₂', L(c.backlash), 'backlash on ' + c.name]], ['j', L(P.backlash + c.backlash), 'total backlash']), lim];
    }
    return [note(label, 'A fixed shop guideline, not calculated: {0}', [['T', value, label]])];
  },

  /* an input in the sidebar: its value in both units, and what is worked out from it */
  param(key, g){
    const def = GW.Types.PARAMS[key] || GW.Types.LINK_PARAMS[key]; if(!def) return null;
    const [label, , , , , , unit, hint] = def, v = g[key];
    const shown = typeof v === 'number' ? (unit === 'mm' ? L(v) : n(v) + (typeof unit === 'string' ? ' ' + unit : '')) : String(v);
    const out = [note(label, (hint ? hint + ' ' : 'A setting you choose. ') + 'Current value: {0}', [['v', shown, label]])];
    if(unit === 'mm') out.push(f('Unit conversion', '{0} ÷ 25.4', [['v', n(v) + ' mm', label + ' in millimeters']], ['in', (v / 25.4).toFixed(4) + ' in', 'inches']));
    const toothed = !['sprocket', 'pulley', 'worm', 'elliptical', 'rack'].includes(g.type), D0 = g.m * g.z, DT = ['D', L(D0), 'pitch diameter'];
    if(['m', 'z', 'chainPitch', 'beltPitch', 'wormDia', 'majorA'].includes(key) && g.type !== 'rack') out.push(...E.pitch(g));
    if(key === 'm') out.push(f('Diametral pitch', '25.4 ÷ {0}', [['m', n(v) + ' mm', 'module in mm']], ['DP', n(25.4 / v, 3), 'teeth per inch of diameter']), f('Circular pitch', 'π × {0}', [T.m(g)], ['p', L(Math.PI * v), 'tooth to tooth']));
    if((key === 'ha' || key === 'x') && toothed) out.push(f('Tip diameter', '{0} + 2 × {1} × ({2} + {3})', [DT, T.m(g), ['ha', n(g.ha), 'addendum factor'], T.x(g)], ['Da', L(D0 + 2 * g.m * (g.ha + g.x)), 'tip diameter']));
    if((key === 'hf' || key === 'x') && toothed) out.push(f('Root diameter', '{0} − 2 × {1} × ({2} − {3})', [DT, T.m(g), ['hf', n(g.hf), 'dedendum factor'], T.x(g)], ['Df', L(D0 - 2 * g.m * (g.hf - g.x)), 'root diameter']));
    if(key === 'pa' && toothed) out.push(f('Base diameter', '{0} × cos {1}', [DT, T.pa(g)], ['Db', L(D0 * Math.cos(rad(v))), 'base diameter']), f('Fewest teeth without undercut', '2 × ({0} − {1}) ÷ sin² {2}', [['ha', n(g.ha), 'addendum factor'], T.x(g), T.pa(g)], ['zmin', n(C.minTeeth(g), 2), 'fewest teeth']));
    if(key === 'backlash') out.push(f('Tooth thickness at pitch', '{0} × (π ÷ 2 + 2 × {1} × tan {2}) − {3} ÷ 2', [T.m(g), T.x(g), T.pa(g), ['j', L(v), 'backlash']], ['s', L(g.m * (Math.PI / 2 + 2 * g.x * Math.tan(rad(g.pa))) - v / 2), 'tooth thickness']));
    if(key === 'helix' && v) out.push(f('Normal module', '{0} × cos {1}', [T.m(g), ['β', n(v) + '°', 'helix angle']], ['mn', L(g.m * Math.cos(rad(v))), 'module square to the tooth']));
    if(key === 'starts') out.push(f('Lead', '{0} × π × {1}', [['s', n(v), 'starts'], T.m(g)], ['l', L(v * Math.PI * g.m), 'advance per turn']));
    if(BEVEL(g) && key === 'cone') out.push(f('Cone distance', '{0} ÷ sin {1}', [['r', L(D0 / 2), 'pitch radius'], ['δ', n(v) + '°', 'cone angle']], ['R', L(D0 / 2 / Math.sin(rad(v))), 'cone distance']));
    if(key === 'chainWidth') out.push(f('Widest sprocket that fits', '0.95 × {0}', [['w', L(v), 'chain inner width']], ['bmax', L(0.95 * v), 'widest sprocket']));
    if(key === 'rpm') out.push(f('Turns per second', '{0} ÷ 60', [['n', n(v), 'speed']], ['f', n(v / 60, 4), 'turns per second']));
    return out;
  },

  /* ---- drawing the steps: one color per symbol across the whole card, green for results ---- */
  html(steps){
    const colors = new Map();
    const col = sym => { if(!colors.has(sym)) colors.set(sym, colors.size % 8); return 'c' + colors.get(sym); };
    return steps.map(s => {
      const terms = s.terms || [];
      const fill = (str, pick) => esc(str).replace(/\{(\d)\}/g, (m, i) => { const t = terms[+i]; return `<i class="${col(t[0])}">${esc(pick(t))}</i>`; });
      const key = (sym, cls, meaning) => `<li><i class="${cls}">${esc(sym)}</i><span>${esc(meaning)}</span></li>`;
      let rows, legend = '';
      terms.forEach((t, i) => { if(terms.findIndex(o => o[0] === t[0]) === i) legend += key(t[0], col(t[0]), t[2]); });
      if(s.res){
        const r = `<i class="cr">${esc(s.res[0])}</i> = `;
        rows = `<p>${r}${fill(s.expr, t => t[0])}</p><p>${r}${fill(s.expr, t => t[1])}</p><p class="xres">${r}<i class="cr">${esc(s.res[1])}</i></p>`;
        legend += key(s.res[0], 'cr', s.res[2] + ' (result)');
      } else rows = `<p>${fill(s.text, t => t[1])}</p>`;
      return `<div class="xstep"><h5>${esc(s.h)}</h5>${rows}<ul class="xkey">${legend}</ul></div>`;
    }).join('');
  },

  /* ---- the floating card ---- */
  box: null,
  close(){ const b = E.box; if(!b) return; E.box = null; b.classList.remove('on'); setTimeout(() => b.remove(), 220); },
  show(anchor, title, steps){
    E.close();
    if(!steps) steps = [note(title, '{0}', [['v', anchor.textContent.trim(), 'a description, not a calculation']])];
    const b = E.box = U.make('div', 'xcard'); b.setAttribute('role', 'dialog'); b.setAttribute('aria-label', 'Calculation: ' + title);
    b.innerHTML = '<div class="xhead"><b>' + esc(title) + '</b><button type="button" class="iconbtn" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>' + E.html(steps);
    document.body.appendChild(b);
    b.querySelector('button').onclick = E.close;
    const r = anchor.getBoundingClientRect(), w = b.offsetWidth, h = b.offsetHeight;
    let x = r.left - w - 10; if(x < 8) x = Math.min(r.right + 10, innerWidth - w - 8);
    b.style.left = Math.max(8, x) + 'px'; b.style.top = U.clamp(r.top - 20, 8, Math.max(8, innerHeight - h - 8)) + 'px';
    b.offsetHeight; b.classList.add('on');
  }
};

/* one listener for every clickable number in the app */
document.addEventListener('click', e => {
  const t = e.target.closest ? e.target : null; if(!t) return;
  if(E.box && E.box.contains(t)) return;
  const ctx = UI._fbCtx || {}, sel = UI.sel(), P = ctx.P, c = ctx.g && P && ctx.g.parentId === P.id ? ctx.g : null;
  const read = t.closest('.fb-col .rd'), row = t.closest('.mt tr'), lab = t.closest('#props .pr > label');
  if(read){ e.stopPropagation(); const key = read.querySelector('span').textContent; E.show(read, key, E.read(key, sel, c ? P : null, c)); }
  else if(row){
    e.stopPropagation();
    const label = row.cells[0].textContent, value = row.cells[1].textContent, head = row.closest('section') && row.closest('section').querySelector('h4');
    let g = sel, A = c ? P : null, B = c;
    if(head){ const text = head.textContent; const kid = G().list.find(x => x.parentId && text === `${G().get(x.parentId).name} with ${x.name}`); if(kid){ B = kid; A = G().get(kid.parentId); g = kid; } else g = G().list.find(x => text.startsWith(x.name + ' ')) || sel; }
    E.show(row, label, E.limit(label, value, g, A, B));
  }
  else if(lab && sel){ const key = lab.dataset.key; if(key) E.show(lab, lab.textContent, E.param(key, sel)); }
  else E.close();
}, true);
document.addEventListener('keydown', e => { if(e.key === 'Escape') E.close(); });
})();
