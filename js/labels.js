"use strict";
/* Gear Maker — a label on every gear in the 3D view: which one is the DRIVER and which is DRIVEN.
   HTML pills laid over the canvas, each with an arrow pointing at its gear. They only move when the picture is redrawn. */
(function(){
const T = THREE, v = new T.Vector3(), up = new T.Vector3(), axis = new T.Vector3(), look = new T.Vector3();
const NS = 'http://www.w3.org/2000/svg';
const Labels = GW.Labels = {
  on: true, els: new Map(), box: null,

  init(stage){
    Labels.box = document.createElement('div'); Labels.box.className = 'glabels'; Labels.box.id = 'glabels'; Labels.box.setAttribute('aria-hidden', 'true');
    Labels.svg = document.createElementNS(NS, 'svg'); Labels.box.appendChild(Labels.svg);
    stage.appendChild(Labels.box);
  },
  set(on){ Labels.on = !!on; if(Labels.box) Labels.box.classList.toggle('off', !Labels.on); const b = document.getElementById('labelBtn'); if(b) b.setAttribute('aria-pressed', Labels.on); if(on) Labels.update(); },

  /* what a gear is doing in the assembly */
  role(g){
    const G = GW.Gears;
    if(!g.parentId) return G.children(g.id).length ? 'driver' : 'free';
    return g.linkKind === 'same shaft' ? 'shaft' : 'driven';
  },
  NAMES: { driver: 'Driver', driven: 'Driven', shaft: 'Same shaft', free: 'Free' },

  /* the spot on the gear the arrow touches: on the face turned to the camera, toward the top of the screen */
  tip(g, cam){
    v.copy(g.mesh.position);
    if(g.type !== 'rack' && g.type !== 'worm'){
      axis.set(0, 0, 1).applyQuaternion(g.mesh.quaternion);
      cam.getWorldDirection(look);
      if(axis.dot(look) > 0) axis.negate();
      up.setFromMatrixColumn(cam.matrixWorld, 1).addScaledVector(axis, -up.dot(axis));
      const k = up.length(), R = (GW.Gears.reach ? GW.Gears.reach(g) : 20) * (g.type === 'internal' || g.type === 'splinehub' ? 0.92 : 0.6);
      if(k > 0.2) v.addScaledVector(up, R / k);
      v.addScaledVector(axis, (g.thick || 0) / 2);
    }
    return v.project(cam);
  },

  update(){
    if(!Labels.box || !Labels.on) return;
    const S = GW.Scene, G = GW.Gears, cam = S.camera, { w, h } = S.size(), seen = new Set(), list = [];
    const top = S.insetTop(), right = S.insetRight();
    cam.updateMatrixWorld();
    G.list.forEach(g => {
      let el = Labels.els.get(g.id);
      seen.add(g.id);
      // a small view only names the driver and the gear you picked, so the picture is not buried
      const crowded = (w < 560 || h < 360) && g.id !== GW.UI.selId && Labels.role(g) !== 'driver';
      if(crowded || !g.mesh.visible || (g.scale != null && g.scale < 0.2)){ if(el) el.style.display = el._arw.style.display = 'none'; return; }
      if(!el){
        el = document.createElement('div'); el.className = 'glabel'; el.innerHTML = '<i></i><b></b><span></span>'; Labels.box.appendChild(el); Labels.els.set(g.id, el); el._k = '';
        const a = el._arw = document.createElementNS(NS, 'g');
        a.appendChild(document.createElementNS(NS, 'line')); a.appendChild(document.createElementNS(NS, 'polygon'));
        Labels.svg.appendChild(a);
      }
      el.style.display = el._arw.style.display = '';
      const role = Labels.role(g), name = g.name || '', nm = name.toLowerCase() === Labels.NAMES[role].toLowerCase() ? '' : name;
      const key = role + '|' + nm + '|' + g.color + '|' + (g.id === GW.UI.selId) + '|' + (w > 640);
      if(el._k !== key){
        el._k = key; el.className = 'glabel ' + role + (g.id === GW.UI.selId ? ' sel' : '');
        el._arw.setAttribute('class', 'arw ' + role);
        el.children[0].style.background = g.color; el.children[1].textContent = Labels.NAMES[role]; el.children[2].textContent = nm;
        el._w = 0;
      }
      if(!el._w){ el._w = el.offsetWidth; el._h = el.offsetHeight; }
      const p = Labels.tip(g, cam);
      list.push({ el, x: (p.x * 0.5 + 0.5) * w, y: (-p.y * 0.5 + 0.5) * h });
    });
    // pills fan out from the middle of the assembly; each takes the first free spot near its gear, and one that
    // has nowhere to go is left out rather than piled on another (selected and driver are placed first)
    const mid = list.reduce((s, i) => s + i.x, 0) / (list.length || 1), placed = [];
    const rank = i => i.el.classList.contains('sel') ? 0 : i.el.classList.contains('driver') ? 1 : 2;
    list.sort((p, q) => rank(p) - rank(q) || p.y - q.y).forEach(i => {
      const el = i.el, half = el._w / 2, lean = Math.abs(i.x - mid) < 12 ? 0 : (i.x < mid ? -30 : 30);
      const minY = top + el._h + 4, maxY = h - 6;
      const clampX = x => Math.min(Math.max(x, half + 6), w - right - half - 6);
      let px = 0, py = 0, free = false;
      for(let k = 0; k < 45 && !free; k++){
        const row = [0, -1, -2, 1, -3, 2, -4, 3, 4][Math.floor(k / 5)], col = [0, -1, 1, -2, 2][k % 5];
        px = clampX(i.x + lean + col * (half + 24));
        py = Math.min(maxY, Math.max(i.y - 46, minY) + row * (el._h + 5));       // py = bottom edge of the pill
        free = py >= minY && !placed.some(o => Math.abs(o.x - px) < o.half + half + 6 && Math.abs(o.y - py) < el._h + 4);
      }
      el.style.opacity = el._arw.style.opacity = free ? '' : '0';
      if(!free) return;
      placed.push({ x: px, y: py, half });
      const x = Math.round(px - el._w / 2) + el._w / 2, y = Math.round(py), tx = Math.round(i.x * 2) / 2, ty = Math.round(i.y * 2) / 2;
      const pos = x + ',' + y + ',' + tx + ',' + ty;
      if(el._pos === pos) return; el._pos = pos;
      el.style.transform = `translate(${x - el._w / 2}px, ${y - el._h}px)`;      // whole pixels keep the text crisp
      const sy = ty < y - el._h ? y - el._h : y, ang = Math.atan2(ty - sy, tx - x), c = Math.cos(ang), s = Math.sin(ang);
      const line = el._arw.firstChild, head = el._arw.lastChild;
      line.setAttribute('x1', x); line.setAttribute('y1', sy); line.setAttribute('x2', tx - 6 * c); line.setAttribute('y2', ty - 6 * s);
      head.setAttribute('points', `${tx},${ty} ${tx - 9 * c + 4.5 * s},${ty - 9 * s - 4.5 * c} ${tx - 9 * c - 4.5 * s},${ty - 9 * s + 4.5 * c}`);
    });
    Labels.els.forEach((el, id) => { if(!seen.has(id)){ el.remove(); el._arw.remove(); Labels.els.delete(id); } });
  }
};
})();
