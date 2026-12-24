"use strict";
/* Gear Maker — gear selection for machine gearboxes. Every pair stays in mesh; a dog collar on the output
   shaft slides across and locks one of the free-running gears to that shaft, which is how the speed changes. */
(function(){
const G = () => GW.Gears;

const Sh = GW.Shift = {
  boxes(){
    const map = new Map();
    G().list.forEach(g => {
      if(!g.gearbox) return;
      let b = map.get(g.gearbox);
      if(!b) map.set(g.gearbox, b = { name: g.gearbox, collar: null, speeds: [] });
      if(g.gbRole === 'collar') b.collar = g;
      else if(+g.gbRole > 0) b.speeds.push(g);
    });
    const out = [...map.values()].filter(b => b.collar && b.speeds.length > 1);
    out.forEach(b => b.speeds.sort((x, y) => x.gbRole - y.gbRole));
    return out;
  },

  html(){
    return Sh.boxes().map((b, i) => `<div class="an-group an-shift"><span class="chiph">${GW.U.esc(b.name)}</span><div class="cands">${b.speeds.map((g, k) => {
      const w = Math.abs((g.rt.omega || 0) * 30 / Math.PI), on = b.collar.parentId === g.id;
      return `<button class="cand shift${on ? ' sel' : ''}" aria-pressed="${on}" data-shift="${i}:${k}">Speed ${k + 1}<small>${+w.toFixed(w < 10 ? 1 : 0)} rpm</small></button>`;
    }).join('')}</div></div>`).join('');
  },

  select(i, k){
    const b = Sh.boxes()[i]; if(!b) return;
    const c = b.collar, target = b.speeds[k];
    if(!target || c.parentId === target.id) return;
    GW.History.commit();
    G().dirty = true; GW.Layout.solveAll();
    const from = c.rt.pos.z, to = target.rt.pos.z + target.thick / 2 + c.thick / 2 + 0.6;
    const fixed = G().children(c.id).map(f => ({ f, z: f.rt.pos.z }));
    G().link(c.id, target.id, 'same shaft');
    const place = z => { c.shaftOffset = z - target.rt.pos.z; fixed.forEach(x => { x.f.shaftOffset = x.z - z; x.f.linkKind = 'same shaft'; }); G().dirty = true; };
    place(from);
    GW.Anim.tween(420, (p, e) => { place(from + (to - from) * e); GW.Scene._wake = 3; }, { key: 'shift' + i, done: () => { place(to); GW.Layout.solveAll(); GW.History.touch(); GW.UI.mark({ fb: 1, list: 1, props: 1 }); } });
    GW.UI._sv++;
    GW.UI.mark({ fb: 1 });
    GW.UI.toast(b.name + ': speed ' + (k + 1) + ' engaged.');
  }
};
})();
