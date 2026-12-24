"use strict";
/* Gear Maker — every warning and error gets a solution and a "Fix this" button. */
(function(){
const U = GW.Util || GW.U, C = GW.Calc, UI = GW.UI, G = () => GW.Gears;
const up = (v, d) => Math.ceil(v * d - 1e-6) / d;
const copy = g => Object.assign({}, g, { info: null });
const has = o => o && ((o.A && Object.keys(o.A).length) || (o.B && Object.keys(o.B).length));
const WARN = '<svg class="wico" viewBox="0 0 512 512" aria-hidden="true"><path fill="currentColor" d="M256 32c14.2 0 27.3 7.5 34.5 19.8l216 368c7.3 12.4 7.3 27.7.2 40.1S486.3 480 472 480H40c-14.3 0-27.6-7.7-34.7-20.1s-7-27.8.2-40.1l216-368C228.7 39.5 241.8 32 256 32zm0 128c-13.3 0-24 10.7-24 24v112c0 13.3 10.7 24 24 24s24-10.7 24-24V184c0-13.3-10.7-24-24-24zm32 224a32 32 0 1 0-64 0 32 32 0 1 0 64 0z"/></svg>';

const S = GW.Solve = {
  WARN,
  /* the changes {A:{}, B:{}} that clear one issue between parent A and child B, or null */
  plan(A, B, link, i){
    if(i.gearFix){ const who = i.gearFix.id === A.id ? 'A' : 'B'; return { [who]: i.gearFix.set }; }
    if(has(i.optB)) return i.optB;
    if(has(i.optA)) return i.optA;
    const p = { A: {}, B: {} }, a = copy(A), b = copy(B);
    const set = (who, k, v) => { p[who][k] = v; (who === 'A' ? a : b)[k] = v; };
    const gone = id => !GW.Compat.check(a, b, link).issues.some(x => x.id === id || (x.level === 'err' && x.id !== id));
    if(i.id === 'clearance'){
      for(let n = 0; n < 4; n++){
        const off = b.meshOffset || 0, d = C.centerDistance(a, b, false).a + off, rA = C.radii(a), rB = C.radii(b);
        [['A', a, rA, rB], ['B', b, rB, rA]].forEach(([w, g, me, other]) => {
          const short = other.ra + me.rf - d;
          if(short > 0) set(w, 'hf', Math.min(2.5, up(g.hf + short / g.m + 0.05, 20)));
        });
        if(gone('clearance')) return p;
        ['A', 'B'].forEach(w => set(w, 'ha', Math.max(0.3, +((w === 'A' ? a : b).ha - 0.05).toFixed(2))));
        if(gone('clearance')) return p;
      }
    }
    if(i.id === 'contact'){
      const ha0 = [a.ha, b.ha], hf0 = [a.hf, b.hf];
      for(let h = 1.05; h <= 1.401; h += 0.05){
        [['A', 0], ['B', 1]].forEach(([w, k]) => { set(w, 'ha', +Math.max(ha0[k], h).toFixed(2)); set(w, 'hf', +Math.max(hf0[k], h + 0.25).toFixed(2)); });
        if(gone('contact')) return p;
      }
      for(let k = 1; k <= 60; k++){ set('A', 'z', Math.min(300, A.z + k)); set('B', 'z', Math.min(300, B.z + k)); if(gone('contact')) return p; }
    }
    return null;
  },

  /* what to do about an issue, as { sets, text, unmesh } */
  of(A, B, link, i){
    if(i.id === 'collide'){
      return { collide: true, text: `give ${esc(A.name)} and ${esc(B.name)} the same standard tooth shape, then open up the play until the teeth clear.` };
    }
    const p = S.plan(A, B, link, i), parts = [];
    if(p) [['A', A], ['B', B]].forEach(([w, g]) => {
      const set = p[w]; if(!set) return;
      const l = Object.keys(set).map(k => `${UI.label(k).toLowerCase()} to <b class="val">${esc(UI.fmtVal(k, set[k]))}</b>`);
      if(l.length) parts.push(`set ${esc(g.name)} ${l.join(', ')}`);
    });
    if(parts.length) return { plan: p, text: parts.join('; ') + '.' };
    return { unmesh: true, text: `un-mesh ${esc(B.name)}, because no setting on these two gears can make this pair work.` };
  },

  refresh(){
    G().dirty = true; UI._sv++; G().list.forEach(x => { x._st = null; }); UI._conn && (UI._conn.sig = null);
    UI.mark({ list: 1, fb: 1, props: 1, sync: 1, helpers: 1 }); UI.flush();
  },

  apply(A, B, link, i){
    const s = S.of(A, B, link, i);
    GW.History.commit();
    if(s.collide) S.uncollide(A, B);
    else if(s.unmesh){ if(B.parentId) G().unlink(B.id); }
    else G().applyPlan(A, B, { A: s.plan.A || {}, B: s.plan.B || {} });
    S.refresh(); GW.History.commit();
    UI.toast('Fixed.');
  },

  uncollide(P, g){
    const kind = GW.Compat.check(P, g, {}).kind;
    const clear = () => { UI._sv++; P._vol = g._vol = null; GW.Layout.update(0); return GW.Collide.overlap(P, g) <= GW.Collide.limit(kind); };
    const bl = x => up(Math.max(GW.Tol.minBacklash(x), 0.1), 1000);
    const steps = [];
    if(kind !== 'spline') steps.push({ A: { pa: P.pa, ha: 1, hf: 1.25, x: 0, backlash: bl(P) }, B: { pa: P.pa, ha: 1, hf: 1.25, x: 0, backlash: bl(g), meshOffset: 0 } });
    [1, 2, 3, 4].forEach(n => steps.push({ A: { backlash: up(bl(P) + 0.05 * n * P.m, 1000) }, B: { backlash: up(bl(g) + 0.05 * n * g.m, 1000), meshOffset: +(0.08 * n * g.m).toFixed(3) } }));
    for(const st of steps){ G().applyPlan(P, g, st); if(clear()) return; }
    G().unlink(g.id);
  },

  /* geometry the builder had to trim, and pointed tooth tips */
  own(g){
    const out = (g.info && g.info.notes || []).map(n => {
      const m = /^(Bore|Chamfer) limited to ([\d.]+) mm/.exec(n); if(!m) return null;
      const key = m[1].toLowerCase(), allow = key === 'bore' ? GW.Tol.allowance(g).bore : 0;
      const v = Math.max(0, Math.floor((+m[2] - allow - 0.05) * 10) / 10);
      return { key, v, text: 'Adjusted to fit: ' + n, fix: `set ${UI.label(key).toLowerCase()} to <b class="val">${U.fmt(v, 2)} mm</b>.` };
    }).filter(Boolean);
    if(g.info && g.info.pointed) out.push({ pointed: true, text: 'The tooth tips are pointed.', fix: 'shorten the addendum until the tips have a flat.' });
    return out;
  },

  applyOwn(g, n){
    GW.History.commit();
    if(n.pointed){ for(let k = 0; k < 25 && g.info && g.info.pointed && g.ha > 0.3; k++) G().set(g, 'ha', +Math.max(0.3, g.ha - 0.05).toFixed(2)); }
    else G().set(g, n.key, n.v);
    S.refresh(); GW.History.commit();
    UI.toast('Fixed.');
  },

  /* one warning / error box: the problem, the solution, the button */
  card(level, text, solution, attr){
    return `<div class="need ${level === 'err' ? '' : 'warn'}"><div class="tx">${WARN}${text}<div class="sol"><b>Solution:</b> ${solution}</div></div><div class="nbtns"><button class="mini go" ${attr}>Fix this</button></div></div>`;
  }
};
function esc(s){ return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
})();
