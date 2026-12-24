/* Gear Maker — say what you want (a speed, a ratio, a torque, a center distance, a size) and the engine works out
   which settings could get you there, asks which of them it may touch, and finds values that meet every goal. */
'use strict';
(() => {
const GW = window.GW, U = GW.U, C = GW.Calc, T = GW.Types;
const G = () => GW.Gears, $ = id => document.getElementById(id), esc = U.esc;
const inch = () => GW.Units.inch;
const MODULES = [0.3, 0.4, 0.5, 0.6, 0.8, 1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];
const LBIN = 0.1129848;                                                     // N·m in one lb·in

const len = mm => inch() ? `${+(mm / 25.4).toFixed(4)} in (${+mm.toFixed(2)} mm)` : `${+mm.toFixed(2)} mm (${+(mm / 25.4).toFixed(4)} in)`;
const torque = nm => inch() ? `${+(nm / LBIN).toFixed(2)} lb·in (${+nm.toFixed(3)} N·m)` : `${+nm.toFixed(3)} N·m (${+(nm / LBIN).toFixed(2)} lb·in)`;
const num = v => String(+(+v).toFixed(3));

/* ---------------- what the gears do, worked out from settings alone (no meshes are rebuilt while searching) ---------------- */
const par = g => g.parentId ? G().get(g.parentId) : null;
const kindOf = c => c.linkKind === 'same shaft' ? 'shaft' : (c.rt.link ? c.rt.link.kind : 'ext');
const modeOf = c => c.rt.link && c.rt.link.mode;
const chainTo = g => { const out = []; for(let x = g; x; x = par(x)) out.unshift(x); return out; };
const count = g => g.type === 'worm' ? g.starts : g.z;
const stage = (P, c, a, b) => {                                              // |output per input| for one joint, with settings a (parent) and b (child)
  const k = kindOf(c), md = modeOf(c);
  if(k === 'shaft' || k === 'spline' || md === 'ell') return 1;
  if(md === 'cycdrive' || md === 'geneva') return 1 / b.z;
  if(k === 'rack') return b.type === 'rack' ? C.pitchR(a) : 1 / C.pitchR(b);
  return count(a) / count(b);
};
const omega = (g, v) => {
  const path = chainTo(g), root = v(path[0]);
  let w = Math.abs(root.rpm) * (root.type === 'rack' ? 1 : Math.PI / 30);
  for(let i = 1; i < path.length; i++) w *= stage(path[i - 1], path[i], v(path[i - 1]), v(path[i]));
  return w;
};
const rateTo = (g, v) => { const p = chainTo(g); let r = 1; for(let i = 1; i < p.length; i++) r *= stage(p[i - 1], p[i], v(p[i - 1]), v(p[i])); return r; };
const hasCenter = c => !!par(c) && ['ext', 'ring', 'worm', 'chain', 'belt', 'cyc'].includes(kindOf(c)) && !['cycdrive', 'geneva'].includes(modeOf(c));
const center = (c, v) => {
  const P = par(c), a = v(P), b = v(c), k = kindOf(c), off = b.meshOffset || 0;
  if(k === 'worm'){ const w = a.type === 'worm' ? a : b, wh = w === a ? b : a; return (w.wormDia + wh.m * wh.z) / 2 + off; }
  if(k === 'chain' || k === 'belt'){ const x = C.pitchR(a), y = C.pitchR(b); return Math.max(x + y + off, (x + y) * 0.6); }
  if(k === 'cyc') return a.m * (a.z + b.z) / 2 + off;
  return C.centerDistance(a, b, k === 'ring').a + off;
};
const span = s => s.type === 'worm' ? s.wormDia + 2 * s.ha * s.m : 2 * C.pitchR(s) + 2 * (s.ha || 1) * s.m;
const outside = (g, v) => 2 * ((g.info && g.info.outerR) || span(g) / 2) * span(v(g)) / span(g);

/* ---------------- the goals a person can ask for ---------------- */
const rackish = g => g.type === 'rack';
const KINDS = {
  speed: { label: 'Output speed', ok: g => !!par(g), unit: g => rackish(g) ? (inch() ? 'in/s' : 'mm/s') : 'rpm',
    get: (g, v) => rackish(g) ? omega(g, v) : omega(g, v) * 30 / Math.PI, in: (x, g) => rackish(g) && inch() ? x * 25.4 : x, out: (x, g) => rackish(g) && inch() ? x / 25.4 : x,
    show: (x, g) => rackish(g) ? len(x) + '/s' : num(x) + ' rpm' },
  ratio: { label: 'Slow down by (ratio)', ok: g => !!par(g) && !rackish(g), unit: () => ': 1',
    get: (g, v) => 1 / rateTo(g, v), in: x => x, out: x => x, show: x => num(x) + ' : 1' },
  torque: { label: 'Output torque', ok: g => !!par(g) && !rackish(g), unit: () => inch() ? 'lb·in' : 'N·m', extra: true,
    get: (g, v, goal) => goal.input / rateTo(g, v), in: x => inch() ? x * LBIN : x, out: x => inch() ? x / LBIN : x, show: x => torque(x) },
  center: { label: 'Center distance', ok: g => hasCenter(g), unit: () => inch() ? 'in' : 'mm', get: (g, v) => center(g, v), in: x => inch() ? x * 25.4 : x, out: x => inch() ? x / 25.4 : x, show: x => len(x) },
  size: { label: 'Outside size, no bigger than', ok: g => !rackish(g), unit: () => inch() ? 'in' : 'mm', max: true, get: (g, v) => outside(g, v), in: x => inch() ? x * 25.4 : x, out: x => inch() ? x / 25.4 : x, show: x => len(x) }
};
const miss = (goal, g, v) => {                                               // 0 when the goal is met
  const K = KINDS[goal.kind], got = K.get(g, v, goal);
  const slack = goal.kind === 'center' ? Math.max(0.05, goal.value * 0.0005) : goal.value * 0.005;
  const d = K.max ? got - goal.value : Math.abs(got - goal.value);
  return d <= slack ? 0 : (d - slack) / Math.max(goal.value, 1e-6);
};

/* ---------------- which settings could matter ---------------- */
const meshGroups = () => {                                                   // gears that must share one tooth size
  const lead = new Map();
  const find = g => { let x = g; while(lead.get(x) && lead.get(x) !== x) x = lead.get(x); return x; };
  G().list.forEach(g => lead.set(g, g));
  G().list.forEach(c => { const P = par(c); if(P && !['shaft', 'spline', 'chain', 'belt'].includes(kindOf(c))) lead.set(find(c), find(P)); });
  const out = new Map();
  G().list.forEach(g => { const k = find(g); if(!out.has(k)) out.set(k, []); out.get(k).push(g); });
  return [...out.values()];
};
const names = list => list.length > 3 ? list.slice(0, 2).map(g => g.name).join(', ') + ' and ' + (list.length - 2) + ' more' : list.map(g => g.name).join(' and ');
const zRange = g => {
  const key = g.form || g.type; let [lo, hi] = T.range(key, 'z');
  const k = g.parentId ? kindOf(g) : '';
  if(g.type === 'sprocket') lo = Math.max(lo, 9); else if(g.type === 'pulley') lo = Math.max(lo, 10); else if(k === 'worm') lo = Math.max(lo, 17); else if(g.type !== 'cycloid' && !T.plain(g)) lo = Math.max(lo, 12);
  return [lo, Math.min(hi, 300)];
};
const variables = goals => {
  const vars = [], seen = new Set();
  const add = v => { if(!seen.has(v.id)){ seen.add(v.id); vars.push(v); } };
  const want = k => goals.some(q => q.kind === k);
  const speedy = goals.filter(q => ['speed', 'ratio', 'torque'].includes(q.kind));
  const sizey = want('center') || want('size');
  const involved = new Set();
  goals.forEach(q => { const g = G().get(q.id); if(!g) return; if(q.kind === 'size') involved.add(g); else if(q.kind === 'center'){ involved.add(g); involved.add(par(g)); } else chainTo(g).forEach(x => involved.add(x)); });
  involved.forEach(g => {
    const P = par(g), md = modeOf(g);
    if(g.type === 'worm') add({ id: 'starts' + g.id, label: 'Worm starts on ' + g.name, gears: [g], key: 'starts', int: true, lo: 1, hi: 6, on: speedy.length > 0 });
    else if(g.type === 'elliptical' || g.type === 'worm' || md === 'ell'){ /* both sides of a non-round pair must stay alike */ }
    else if(md === 'cycdrive') add({ id: 'z' + g.id, label: 'Lobes and pins of the cycloidal drive', gears: [g, P], key: 'z', int: true, lo: 5, hi: 80, offset: [0, 1], on: true });
    else if(md === 'geneva') add({ id: 'z' + g.id, label: 'Slots on the Geneva wheel', gears: [g, P], key: 'z', int: true, lo: 3, hi: 12, on: true });
    else if(!G().children(g.id).some(c => ['cycdrive', 'geneva'].includes(modeOf(c)))){ const [lo, hi] = zRange(g); add({ id: 'z' + g.id, label: 'Teeth on ' + g.name, gears: [g], key: 'z', int: true, lo, hi, on: true }); }
  });
  meshGroups().forEach(list => {
    if(!list.some(g => involved.has(g)) || list.some(g => ['pulley', 'sprocket', 'elliptical'].includes(g.type) || (g.form && T.plain(g)))) return;
    add({ id: 'm' + list[0].id, label: 'Tooth size (module) of ' + names(list), gears: list, key: 'm', list: [...new Set(MODULES.concat(list[0].m))].sort((a, b) => a - b), on: sizey });
  });
  goals.forEach(q => {
    const g = G().get(q.id); if(!g) return;
    if(q.kind === 'center' && hasCenter(g)){
      const k = kindOf(g), P = par(g);
      if(k === 'chain' || k === 'belt') add({ id: 'off' + g.id, label: 'Span between ' + P.name + ' and ' + g.name, gears: [g], key: 'meshOffset', lo: 0, hi: 600, step: 8, on: true });
      if(k === 'ext') [P, g].forEach(x => { if(!x.form) add({ id: 'x' + x.id, label: 'Profile shift on ' + x.name + ' (fine tunes the distance)', gears: [x], key: 'x', lo: -0.3, hi: 0.8, step: 0.1, on: true }); });
      if(k === 'worm'){ const w = P.type === 'worm' ? P : g; add({ id: 'wd' + w.id, label: 'Worm diameter of ' + w.name, gears: [w], key: 'wormDia', lo: Math.max(6, w.m * 6), hi: 120, step: 4, on: true }); }
    }
  });
  speedy.forEach(q => { const g = G().get(q.id); if(!g) return; const root = chainTo(g)[0];
    if(q.kind === 'speed') add({ id: 'rpm' + root.id, label: (root.type === 'rack' ? 'Travel speed of ' : 'Motor speed of ') + root.name, gears: [root], key: 'rpm', lo: 0.5, hi: Math.max(3000, Math.abs(root.rpm) * 4), step: 20, sign: root.rpm < 0 ? -1 : 1, on: false });
  });
  vars.forEach(v => { v.now = v.key === 'rpm' ? Math.abs(v.gears[0].rpm) : v.gears[0][v.key] || 0; });
  return vars;
};

/* ---------------- search ---------------- */
const rng = seed => () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
function* search(goals, vars){
  const base = new Map(G().list.map(g => [g.id, Object.assign({}, g, { info: g.info, rt: g.rt })]));
  const work = new Map([...base].map(([k, g]) => [k, Object.assign({}, g)]));
  const v = g => work.get(g.id);
  const put = vals => vars.forEach((x, i) => x.gears.forEach((g, j) => { v(g)[x.key] = (x.sign || 1) * vals[i] + (x.offset ? x.offset[j] : 0); }));
  const cost = vals => {
    put(vals);
    let c = 0;
    for(const q of goals){ const m = miss(q, G().get(q.id), v); if(m) c += 100 + m * m * 1e4 + m * 100; }
    vars.forEach((x, i) => { const d = Math.abs(vals[i] - x.now) / (Math.abs(x.now) || 1); c += (x.key === 'm' ? 0.4 : x.key === 'x' ? 0.05 : x.key === 'rpm' ? 0.3 : 0.1) * Math.min(d, 20) + (d > 1e-9 ? 0.02 : 0); });
    for(const c2 of G().list){
      const P = par(c2); if(!P) continue;
      const k = kindOf(c2), a = v(P), b = v(c2);
      if(k === 'ring' && modeOf(c2) !== 'cycdrive'){ const R = a.type === 'internal' ? a : b, p = R === a ? b : a; if(R.z - p.z < 10) c += 400 + (10 - R.z + p.z) * 20; }
      if(k === 'chain' || k === 'belt'){ const need = C.outerReach(a) + C.outerReach(b) + 1, d = center(c2, v); if(d < need) c += 400 + (need - d); }
    }
    return c;
  };
  const clip = (x, val) => {
    if(x.list){ let best = x.list[0]; for(const m of x.list) if(Math.abs(m - val) < Math.abs(best - val)) best = m; return best; }
    val = Math.max(Math.min(x.lo, x.now), Math.min(Math.max(x.hi, x.now), val));
    return x.int ? Math.round(val) : Math.round(val * 1000) / 1000;
  };
  const move = (x, val, size, dir) => x.list ? x.list[Math.max(0, Math.min(x.list.length - 1, x.list.indexOf(clip(x, val)) + dir * Math.max(1, Math.round(size))))]
    : clip(x, val + dir * (x.int ? Math.max(1, Math.round(size * 8)) : size * x.step));
  const rand = rng(7), start = vars.map(x => x.now);
  let best = start.slice(), bestC = cost(best), n = 0;
  if(!vars.length) return { vals: best, work };
  const restarts = 90;
  for(let r = 0; r < restarts; r++){
    let cur = r === 0 ? start.slice() : vars.map((x, i) => rand() < 0.4 ? (r % 2 ? best[i] : x.now) : x.list ? x.list[Math.floor(rand() * x.list.length)] : clip(x, x.int ? x.lo + Math.pow(rand(), 2) * (x.hi - x.lo) : x.lo + rand() * (x.hi - x.lo)));
    let curC = cost(cur), size = 2;
    for(let it = 0; it < 260; it++){
      const trial = cur.slice(), i = Math.floor(rand() * vars.length);
      if(it % 3 === 0 && vars.length > 1){                                    // two at once: keeps a ratio while the size changes, and the reverse
        const j = (i + 1 + Math.floor(rand() * (vars.length - 1))) % vars.length;
        trial[i] = move(vars[i], cur[i], rand() * size, rand() < 0.5 ? -1 : 1); trial[j] = move(vars[j], cur[j], rand() * size, rand() < 0.5 ? -1 : 1);
      } else trial[i] = move(vars[i], cur[i], rand() * size, rand() < 0.5 ? -1 : 1);
      const c = cost(trial);
      if(c < curC){ cur = trial; curC = c; } else if(it % 40 === 39) size = Math.max(0.02, size * 0.55);
      if(++n % 600 === 0) yield (r + it / 260) / restarts;
    }
    if(curC < bestC){ best = cur; bestC = curC; }
  }
  put(best);
  return { vals: best, work };
}
const finish = gen => { let s; do s = gen.next(); while(!s.done); return s.value; };
const spread = (gen, progress) => new Promise(done => {
  const step = () => { const t = performance.now(); let s; do s = gen.next(); while(!s.done && performance.now() - t < 7); if(s.done) return done(s.value); progress(s.value); requestAnimationFrame(step); };
  requestAnimationFrame(step);
});
const report = (goals, res) => { const v = g => res.work.get(g.id); return goals.map(q => { const g = G().get(q.id); return { q, g, met: !miss(q, g, v), got: KINDS[q.kind].get(g, v, q) }; }); };

/* put the answer on the real gears, then let the usual fixes line up whatever depends on it (cone angles, helix...) */
const apply = (vars, vals) => {
  GW.History.commit();
  vars.forEach((x, i) => { if(Math.abs(vals[i] - x.now) < 1e-9) return; x.gears.forEach((g, j) => G().set(g, x.key, (x.sign || 1) * vals[i] + (x.offset ? x.offset[j] : 0))); });
  for(let pass = 0; pass < 3; pass++){
    G().dirty = true; GW.Layout.solveAll();
    G().list.forEach(c => {
      const P = par(c); if(!P) return;
      const res = GW.Compat.check(P, c, c.rt.link || {});
      const bad = res.issues.find(i => i.level === 'err' && i.id !== 'apart' && i.id !== 'collide');
      if(!bad) return;
      const s = GW.Solve.of(P, c, c.rt.link || {}, bad);
      if(s && s.plan) G().applyPlan(P, c, { A: s.plan.A || {}, B: s.plan.B || {} });
    });
  }
  GW.Solve.refresh(); GW.History.commit();
  setTimeout(() => GW.Scene.fit(false), 60);
};

/* ---------------- the window ---------------- */
let goals = [], vars = [], locked = new Map(), run = 0;
const gearsFor = kind => G().list.filter(g => KINDS[kind].ok(g));
const current = q => { const g = G().get(q.id); return KINDS[q.kind].get(g, x => x, q); };
const suggest = kind => { const list = gearsFor(kind); return list.length ? list[list.length - 1] : null; };
const newGoal = kind => {
  const g = suggest(kind); if(!g) return null;
  const q = { kind, id: g.id, input: 1 };
  q.value = +KINDS[kind].get(g, x => x, q).toPrecision(4);
  return q;
};
const firstKind = () => Object.keys(KINDS).find(k => suggest(k));

const rowHtml = (q, i) => {
  const K = KINDS[q.kind], g = G().get(q.id);
  return `<div class="goal" data-i="${i}">
    <div class="gsel"><label>I want<select data-f="kind">${Object.keys(KINDS).filter(k => suggest(k)).map(k => `<option value="${k}"${k === q.kind ? ' selected' : ''}>${KINDS[k].label}</option>`).join('')}</select></label>
    <label>Of gear<select data-f="id">${gearsFor(q.kind).map(x => `<option value="${x.id}"${x.id === q.id ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label></div>
    <div class="gval"><label>To be<span class="gin"><input type="number" data-f="value" step="any" min="0" value="${+K.out(q.value, g).toFixed(4)}"><em>${K.unit(g)}</em></span></label>
    ${K.extra ? `<label>Motor torque<span class="gin"><input type="number" data-f="input" step="any" min="0" value="${+(inch() ? q.input / LBIN : q.input).toFixed(3)}"><em>${inch() ? 'lb·in' : 'N·m'}</em></span></label>` : ''}
    <button type="button" class="gdel" data-del="${i}" aria-label="Remove this goal" data-tip="Remove this goal"${goals.length < 2 ? ' disabled' : ''}><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <small>Right now: ${K.show(current(q), g)}</small>
  </div>`;
};
const paint = () => {
  vars = variables(goals);
  $('goalRows').innerHTML = goals.map(rowHtml).join('');
  $('goalVars').innerHTML = vars.length ? vars.map((x, i) => `<button type="button" class="gvar" data-v="${i}" aria-pressed="${locked.has(x.id) ? locked.get(x.id) : x.on}"><i></i><span>${esc(x.label)}<small>now ${x.key === 'm' || x.key === 'meshOffset' || x.key === 'wormDia' ? len(x.now) : x.key === 'rpm' ? num(x.now) + (x.gears[0].type === 'rack' ? ' mm/s' : ' rpm') : num(x.now)}</small></span></button>`).join('') : '<p class="gnone">Nothing here can change that.</p>';
  $('goalOut').innerHTML = ''; run++;
};
const allowed = () => vars.map(x => locked.has(x.id) ? locked.get(x.id) : x.on);
const showVal = (x, val) => x.key === 'm' || x.key === 'meshOffset' || x.key === 'wormDia' ? len(val) : x.key === 'rpm' ? num(val) + (x.gears[0].type === 'rack' ? ' mm/s' : ' rpm') : x.offset ? val + ' lobes, ' + (val + 1) + ' pins' : num(val);

const solve = async () => {
  const out = $('goalOut'), mine = ++run;
  if(goals.some(q => !(q.value > 0))){ out.innerHTML = '<div class="gres bad">Type a number bigger than zero for every goal.</div>'; return; }
  const on = allowed(), use = vars.filter((x, i) => on[i]);
  out.innerHTML = '<div class="gbar"><b></b></div>';
  const bar = out.querySelector('b');
  const res = await spread(search(goals, use), p => { bar.style.transform = `scaleX(${p})`; });
  if(mine !== run) return;
  const rep = report(goals, res), met = rep.every(r => r.met);
  const changes = use.map((x, i) => ({ x, val: res.vals[i] })).filter(c => Math.abs(c.val - c.x.now) > 1e-9);
  let html = `<div class="gres ${met ? 'good' : 'bad'}"><h4>${met ? (changes.length ? 'Found it. Every goal can be met.' : 'Already there. Nothing needs to change.') : 'I cannot meet every goal with what I am allowed to change.'}</h4>`;
  html += '<ul class="ggoals">' + rep.map(r => `<li class="${r.met ? 'ok' : 'no'}"><span>${KINDS[r.q.kind].label.replace(/ \(.*\)/, '')}, ${esc(r.g.name)}</span><b>${KINDS[r.q.kind].show(r.got, r.g)}</b><small>${r.met ? 'meets your ' : 'wanted '}${KINDS[r.q.kind].max ? 'limit of ' : ''}${KINDS[r.q.kind].show(r.q.value, r.g)}</small></li>`).join('') + '</ul>';
  if(changes.length) html += `<h5>${met ? 'What changes' : 'Closest I can get'}</h5><ul class="gchg">` + changes.map(c => `<li><span>${esc(c.x.label.replace(/ \(fine.*\)/, ''))}</span><b>${showVal(c.x, c.x.now)} <i>to</i> ${showVal(c.x, c.val)}</b></li>`).join('') + '</ul>';
  if(!met){
    const free = finish(search(goals, vars));
    if(on.some(a => !a) && report(goals, free).every(r => r.met)){
      const need = vars.filter((x, i) => !on[i] && Math.abs(free.vals[i] - x.now) > 1e-9);
      html += `<p>It can be done if you also let me change: <b>${need.map(x => esc(x.label)).join(', ')}</b>.</p><button type="button" class="go" id="goalMore">Allow that and try again</button>`;
      html += '</div>'; out.innerHTML = html;
      $('goalMore').onclick = () => { need.forEach(x => { locked.set(x.id, true); const b = $('goalVars').querySelector(`[data-v="${vars.indexOf(x)}"]`); b && b.setAttribute('aria-pressed', true); }); solve(); };
      return;
    }
    html += '<p>These goals pull against each other, or are outside what whole teeth and standard tooth sizes can make. Try a nearby number, or remove one goal.</p>';
  }
  if(changes.length) html += `<button type="button" class="go" id="goalApply">${met ? 'Apply these changes' : 'Apply the closest version'}</button>`;
  out.innerHTML = html + '</div>';
  const b = $('goalApply');
  if(b) b.onclick = () => { apply(use, res.vals); GW.UI.closeModal(); GW.UI.toast(met ? 'Goals met. Undo brings the old values back.' : 'Applied the closest version.'); };
  out.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
};

const open = () => {
  const kind = firstKind();
  if(!kind){ GW.UI.toast('Add a gear first.'); return; }
  goals = goals.filter(q => G().get(q.id) && KINDS[q.kind].ok(G().get(q.id)));
  if(!goals.length){ const k = suggest('speed') ? 'speed' : kind; goals = [newGoal(k)]; }
  GW.UI.openModal(`<div class="mhead"><h3>Set a goal</h3><button type="button" class="iconbtn" id="mClose" aria-label="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
    <div class="mbody goals"><h4>1. What do you want?</h4><div id="goalRows"></div><button type="button" class="mini" id="goalAdd">+ Add another goal</button>
    <h4>2. What may I change?</h4><p class="ghint">Switched on means I may change it. Switch off anything that must stay as it is.</p><div id="goalVars"></div>
    <button type="button" class="go gsolve" id="goalSolve">3. Work it out</button><div id="goalOut"></div></div>`);
  $('mClose').onclick = GW.UI.closeModal;
  paint();
  $('goalAdd').onclick = () => { const used = new Set(goals.map(q => q.kind)); const k = ['center', 'size', 'speed', 'ratio', 'torque'].find(x => !used.has(x) && suggest(x)) || firstKind(); goals.push(newGoal(k)); paint(); };
  $('goalSolve').onclick = solve;
  $('goalRows').onchange = e => {
    const row = e.target.closest('.goal'), f = e.target.dataset.f; if(!row || !f) return;
    const i = +row.dataset.i, q = goals[i];
    if(f === 'kind') goals[i] = newGoal(e.target.value);
    else if(f === 'id'){ q.id = +e.target.value; q.value = +current(q).toPrecision(4); }
    else if(f === 'value') q.value = KINDS[q.kind].in(+e.target.value, G().get(q.id));
    else q.input = inch() ? e.target.value * LBIN : +e.target.value;
    if(f === 'value'){ $('goalOut').innerHTML = ''; run++; } else paint();
  };
  $('goalRows').onclick = e => { const d = e.target.closest('[data-del]'); if(d && goals.length > 1){ goals.splice(+d.dataset.del, 1); paint(); } };
  $('goalVars').onclick = e => { const b = e.target.closest('[data-v]'); if(!b) return; const x = vars[+b.dataset.v], on = b.getAttribute('aria-pressed') !== 'true'; locked.set(x.id, on); b.setAttribute('aria-pressed', on); $('goalOut').innerHTML = ''; run++; };
};
const btn = $('goalBtn'); if(btn) btn.onclick = open;

GW.Goals = { open, KINDS, variables, search, finish, report, apply, set(list){ goals = list; locked = new Map(); } };
})();
