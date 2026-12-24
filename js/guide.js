"use strict";
/* Gear Maker — "How do I use it?": a hand-holding tutorial for someone who has never used this kind of
   program. One tiny job per step, a ring and an arrow on the thing to press, a "Do it for me" button, and it
   moves on by itself when you have done the job. Stopping puts back whatever you had on the table. */
(function(){
const U = GW.U, $ = U.el, G = () => GW.Gears;
const q = s => document.querySelector(s);
const touch = () => window.matchMedia('(hover: none)').matches;
const narrow = () => window.innerWidth <= 980;
const CLICK = () => touch() ? 'tap' : 'click';
const Click = () => touch() ? 'Tap' : 'Click';

const Guide = GW.Guide = {
  active: false, i: 0, token: 0,

  start(){
    if(Guide.active) return;
    try { localStorage.setItem('gm.toured', '1'); } catch(e){}
    Guide.uninvite();
    GW.UI.closeModal(); GW.UI.drawer(null);
    Guide.active = true; Guide.i = 0; Guide.list = Guide.steps();
    Guide.saved = { json: JSON.parse(JSON.stringify(G().toJSON())), sel: GW.UI.selId, spin: G().spin };
    const gd = $('gd'); gd.hidden = false;
    gd.innerHTML = '<div class="gd-hole nohole"></div><svg class="gd-arrow" viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4v26M8 20l12 13 12-13"/></svg><div class="gd-card swap" role="dialog" aria-live="polite"></div>';
    Guide.hole = gd.querySelector('.gd-hole'); Guide.card = gd.querySelector('.gd-card'); Guide.arrow = gd.querySelector('.gd-arrow');
    window.addEventListener('resize', Guide.relayout);
    document.addEventListener('click', Guide.watch, true);
    Guide.timer = setInterval(Guide.tick, 200);
    Guide.go(0);
  },

  stop(keep){
    if(!Guide.active) return;
    Guide.active = false; Guide.token++;
    clearInterval(Guide.timer);
    window.removeEventListener('resize', Guide.relayout);
    document.removeEventListener('click', Guide.watch, true);
    const gd = $('gd'); gd.hidden = true; gd.innerHTML = '';
    $('app').classList.remove('show-left', 'show-right', 'no-left', 'no-right');
    if(!keep && Guide.saved){
      GW.UI.selId = null;
      G().clear({ stagger: 25 });
      const s = Guide.saved;
      setTimeout(() => { G()._stagger = { n: 0, step: 80 }; try { G().fromJSON(s.json); } finally { G()._stagger = null; } GW.Scene.fit(); GW.UI.setPlaying(s.spin); if(s.sel != null && G().get(s.sel)) GW.UI.select(s.sel); GW.UI.mark({ list: 1, props: 1, fb: 1 }); }, 380);
    }
  },

  /* ---------------------------------------------------------------- the steps
     do: what to do, in plain words.  done(base): has the person done it?  click: a press on this finishes the step.
     auto: what "Do it for me" does.  base(): what to remember when the step starts. */
  steps(){
    const UI = GW.UI, S = GW.Scene;
    const first = GW.Presets[0];
    const mid = () => G().list[1] || G().list[0];
    const moved = b => !S.auto && b;
    const open = side => { $('app').classList.toggle('show-left', narrow() && side === 'left'); $('app').classList.toggle('show-right', narrow() && side === 'right'); };
    const ensureSample = () => { if(G().list.length < 2) UI.loadSample(first, true); };
    const ensureSel = () => { ensureSample(); if(!UI.sel()) UI.select(mid().id); };
    const press = sel => () => { const e = q(sel); if(e) e.click(); };
    const list = [
      { title: 'Hello! Let\'s learn this together', text: 'This program draws <b>gears</b>: wheels with teeth that turn each other.\n\nI will show you <b>one tiny thing at a time</b>. You cannot break anything, and your work comes back when we finish.', next: 'Start', enter(){ open(null); } },
      { title: 'How to press things', text: touch() ? 'To <b>tap</b>, touch the screen once with one finger and lift it straight away.' : 'Slide your mouse around: the pointer on the screen follows it.\nTo <b>click</b>, press the <b>left</b> mouse button once and let go.',
        do: `Try it: ${CLICK()} the big button below.`, practice: 'Press me' },
      narrow() && { title: 'Open the menu', text: 'The ready-made examples are hidden in a menu, because your screen is small.', do: `${Click()} the <b>three lines</b> button at the top left.`, target: () => $('openLeft'), click: '#openLeft', auto: () => UI.drawer('left'), enter(){ open(null); } },
      { title: 'Load an example', text: 'Examples are on the left. Each one is a finished machine you can play with.', do: `${Click()} <b>${first.name}</b>.`,
        target: () => q(`#sampleList .sbtn[data-id="${first.id}"]`), click: `#sampleList .sbtn[data-id="${first.id}"]`, enter(){ open('left'); }, auto: () => { UI.loadSample(first, true); } },
      { title: 'Those are gears turning', text: 'The big picture is your workbench. Gears that touch push each other round, so neighbors turn in <b>opposite</b> directions.', enter(){ open(null); ensureSample(); S.fit(); }, target: () => Guide.gearRect(mid()) },
      { title: 'Spin the view', text: 'You can walk around your gears.', do: touch() ? 'Put <b>one finger</b> on an <b>empty part</b> of the picture and slide it.' : 'Hover your mouse over an <b>empty part</b> of the picture (not on a gear), then <b>click and drag</b>.',
        target: () => Guide.emptyRect(), enter(){ open(null); ensureSample(); }, base: () => ({ t: S.orbit.theta, p: S.orbit.phi }), done: b => moved(Math.abs(S.orbit.theta - b.t) + Math.abs(S.orbit.phi - b.p) > 0.35), auto: () => { S.auto = null; S.flyTo({ theta: S.orbit.theta + 0.9, phi: 0.8 }, 900); } },
      { title: 'Zoom in and out', text: 'Look closer, or step back.', do: touch() ? 'Put <b>two fingers</b> on the picture and move them apart, or together.' : 'Hover your mouse over the picture and roll the <b>wheel</b>.',
        target: () => Guide.emptyRect(), base: () => ({ d: S.orbit.dist }), done: b => moved(Math.abs(S.orbit.dist / b.d - 1) > 0.08), auto: () => { S.auto = null; S.flyTo({ dist: S.orbit.dist * 0.65 }, 700); } },
      { title: 'Move a gear', text: 'You can pick up any gear and put it somewhere else. Close to a gear it fits, it clicks into place.', do: touch() ? 'Put your finger <b>on a gear</b> and slide it.' : '<b>Hover your mouse over a gear</b>, then <b>click and drag</b> it.',
        target: () => Guide.gearRect(), enter(){ open(null); ensureSample(); S.fit(); }, base: () => ({ at: GW.Gears.list.map(g => g.rt.pos.x + g.rt.pos.y).join() }), done: b => !GW.Drag.active && GW.Gears.list.map(g => g.rt.pos.x + g.rt.pos.y).join() !== b.at, auto: () => { const g = GW.Gears.list[GW.Gears.list.length - 1]; if(g){ if(g.parentId) g.meshAngle += 35; else g.px += 8; GW.Gears.dirty = true; GW.Gears.emit('edit', g); } } },
      { title: 'Lost? Press this', text: 'If the gears ever disappear off the screen, this button brings them all back.', do: `${Click()} the <b>four corners</b> button.`, target: () => q('[data-view="fit"]'), click: '[data-view="fit"]', auto: press('[data-view="fit"]') },
      { title: 'Choose one gear', text: 'To change a gear, you first choose it.', do: `${Click()} any gear in the picture.`, target: () => Guide.gearRect(), enter(){ open(null); ensureSample(); GW.Multi.clear(); UI.select(null); S.fit(); }, done: () => !!UI.sel(), auto: () => UI.select(mid().id) },
      narrow() && { title: 'Open the settings', text: 'The settings for your gear are in a second menu.', do: `${Click()} the <b>sliders</b> button at the top right.`, target: () => $('openRight'), click: '#openRight', auto: () => UI.drawer('right'), enter(){ open(null); ensureSel(); } },
      { title: 'Change how many teeth', text: 'More teeth makes a bigger gear that turns more slowly.', do: touch() ? 'Slide the <b>Teeth</b> dot left or right with your finger.' : 'Hover your mouse over the <b>Teeth</b> dot, then <b>click and drag</b> it left or right.',
        target: () => UI.ctl.z && (UI.ctl.z.row.querySelector('input[type=range]') || UI.ctl.z.row), enter(){ ensureSel(); open('right'); UI.openGroups.Teeth = true; UI.mark({ props: 1 }); }, base: () => ({ g: UI.sel(), z: UI.sel() && UI.sel().z }), done: b => b.g && b.g.z !== b.z, auto: () => { const g = UI.sel(); if(g) Guide.demo('z', [g.z, g.z + 8]); } },
      { title: 'Oops? Undo it', text: 'Anything you change can be taken back. This is the most useful button there is.', do: `${Click()} the <b>Undo</b> button at the top of the picture.`, target: () => $('undoBtn'), click: '#undoBtn', enter(){ open(null); }, auto: press('#undoBtn') },
      { title: 'The panel under the picture', text: 'This panel talks to you. A <b>green dot</b> means the gears fit. It also shows the speed and size. Press any number to see how it was worked out.', target: () => q('#feedback .orb') || $('feedback'), enter(){ open(null); ensureSel(); UI.toggleFeedback(false); } },
      { title: 'Let\'s break something', text: 'Gears only fit if their teeth are the <b>same size</b>. Press the button below and I will make one gear\'s teeth too big.', do: 'Press <b>Break it</b>.', practice: 'Break it',
        enter(){ open(null); ensureSample(); UI.toggleFeedback(false); UI.select(mid().id); }, onPractice(){ const g = UI.sel(); if(g){ GW.History.commit(); UI.queue(g, 'm', g.m * 1.5); UI.flush(); } } },
      { title: 'Now fix it', text: 'See the <b>red</b> dot? Whenever something is wrong, the panel says what, and gives you a button that repairs it.', do: `${Click()} <b>Fix all</b> or <b>Fix this</b>.`,
        target: () => q('#fbInner [data-act="fixall-B"]') || q('#fbInner [data-fix]') || $('feedback'), enter(){ open(null); }, base: () => ({}), done: () => { const g = UI.sel(), s = g && UI.statusOf(g); return !s || s.ok; }, auto: () => { const b = q('#fbInner [data-act="fixall-B"]') || q('#fbInner [data-fix]'); if(b) b.click(); } },
      { title: 'Stop and go', text: 'You can freeze the gears to look at them.', do: `${Click()} the <b>pause</b> button.`, target: () => $('playBtn'), click: '#playBtn', enter(){ open(null); UI.setPlaying(true); }, auto: press('#playBtn') },
      { title: 'And start them again', text: 'The same button starts them moving.', do: `${Click()} it once more.`, target: () => $('playBtn'), click: '#playBtn', auto: press('#playBtn') },
      narrow() && { title: 'Menu again', text: 'New gears come from the left menu.', do: `${Click()} the <b>three lines</b> button.`, target: () => $('openLeft'), click: '#openLeft', auto: () => UI.drawer('left'), enter(){ open(null); } },
      { title: 'Add your own gear', text: touch() ? 'Pick a shape. You can also hold your finger on it and drag it onto the picture.' : 'Pick a shape. You can also drag it onto the picture and drop it next to a gear, and it snaps into place.', do: `${Click()} <b>Spur</b>, the ordinary gear.`,
        target: () => q('.tchip[data-t="spur"]'), enter(){ open('left'); }, base: () => ({ n: G().list.length }), done: b => G().list.length > b.n, auto: press('.tchip[data-t="spur"]') },
      { title: 'Remove a gear', text: 'Do not want it? Throw it away. Undo brings it back.', do: narrow() ? 'Open the <b>settings</b> button, then press the red <b>bin</b>.' : `${Click()} the red <b>bin</b> at the top right.`,
        target: () => { const b = q('#props .danger'); return b && b.getBoundingClientRect().width && (!narrow() || $('app').classList.contains('show-right')) ? b : (narrow() ? $('openRight') : $('right')); }, enter(){ open(null); if(!UI.sel()) UI.select(G().list[G().list.length - 1].id); }, base: () => ({ n: G().list.length }), done: b => G().list.length < b.n, auto: () => UI.deleteSel() },
      { title: 'Take it with you', text: '<b>Export</b> makes a file for a 3D printer or a CAD program. <b>Drawings</b> makes a sheet with all the sizes for a machinist.', target: () => $('exportBtn'), enter(){ open(null); } },
      { title: 'You did it!', text: 'That is everything you need. If you forget, press <b>How do I use it?</b> on the left and we will go again.\n\nKeep what is on the screen, or go back to what you had before?', last: true, enter(){ open(null); } }
    ];
    return list.filter(Boolean);
  },

  /* a ring-sized box around one gear on screen (the first one that is in view and not covered) */
  gearRect(pick){
    const S = GW.Scene, cv = S.renderer.domElement, b = cv.getBoundingClientRect(), V = THREE.Vector3;
    const list = pick ? [pick].concat(G().list) : G().list.slice().reverse();
    let spare = null;
    for(const g of list){
      if(!g || !g.mesh || !g.mesh.visible) continue;
      const c = g.mesh.getWorldPosition(new V()), p = c.clone().project(S.camera);
      const right = new V().setFromMatrixColumn(S.camera.matrixWorld, 0), e = c.clone().addScaledVector(right, G().reach(g)).project(S.camera);
      const x = b.left + (p.x + 1) / 2 * b.width, y = b.top + (1 - p.y) / 2 * b.height;
      const s = U.clamp(Math.abs(e.x - p.x) * b.width, 54, 130);
      const r = { left: x - s / 2, top: y - s / 2, width: s, height: s };
      const hit = document.elementsFromPoint(x, y).find(el => !el.closest('#gd'));
      const inside = r.left >= b.left && r.left + s <= b.right && r.top >= b.top && r.top + s <= b.bottom && document.elementsFromPoint(x, y + s / 2 - 4).find(el => !el.closest('#gd')) === cv;
      if(hit === cv && inside) return r;
      spare = spare || (x > b.left && x < b.right && y > b.top && y < b.bottom ? r : null);
    }
    return spare || Guide.stageRect();
  },
  /* a spot of bare workbench: no gear and no button there */
  emptyRect(){
    const cv = GW.Scene.renderer.domElement, b = cv.getBoundingClientRect(), s = 64;
    for(const [fx, fy] of [[0.16, 0.6], [0.84, 0.6], [0.16, 0.38], [0.8, 0.36], [0.5, 0.8], [0.3, 0.72], [0.7, 0.72], [0.5, 0.28]]){
      const x = b.left + b.width * fx, y = b.top + b.height * fy;
      const free = [[0, 0], [-s / 2, 0], [s / 2, 0], [0, -s / 2], [0, s / 2]].every(([dx, dy]) => document.elementsFromPoint(x + dx, y + dy).find(el => !el.closest('#gd')) === cv && !GW.Drag.disc(x + dx, y + dy));
      if(free) return { left: x - s / 2, top: y - s / 2, width: s, height: s };
    }
    return Guide.stageRect();
  },
  stageRect(){ const r = $('stage').getBoundingClientRect(); return { left: r.left + 8, top: r.top + 8, width: r.width - 16, height: r.height - 16 }; },
  demo(key, seq){
    const g = GW.UI.sel(); if(!g || !Guide.active) return;
    GW.History.commit();
    GW.Anim.tween(750, (p, e) => { GW.UI.queue(g, key, Math.round(seq[0] + (seq[1] - seq[0]) * e)); }, { ease: 'inOut' });
  },

  /* ---------------------------------------------------------------- running a step */
  go(i){
    const steps = Guide.list;
    if(i < 0) i = 0;
    if(i >= steps.length){ Guide.stop(true); return; }
    Guide.i = i; const s = steps[i], my = ++Guide.token;
    s._scrolled = false; s._at0 = performance.now(); s._scrollAt = 0; s._base = null; s._won = false; s._ready = false; s._clicked = false;
    Guide.card.classList.add('swap');
    setTimeout(() => {
      if(my !== Guide.token) return;
      if(s.enter) s.enter();
      Guide.render(s, steps.length);
      setTimeout(() => { if(my === Guide.token) Guide.place(s); }, 60);
      // let drawers and the camera settle before judging what the person did
      setTimeout(() => { if(my !== Guide.token) return; s._base = s.base ? s.base() : {}; s._ready = true; Guide.place(s); }, 800);
    }, 220);
  },

  watch(e){
    const s = Guide.list && Guide.list[Guide.i];
    if(s && s.click && e.isTrusted !== undefined && e.target.closest && e.target.closest(s.click)) s._clicked = true;
  },

  tick(){
    const s = Guide.list && Guide.list[Guide.i]; if(!Guide.active || !s) return;
    Guide.place(s);
    if(s._won || (!s._clicked && !(s._ready && s.done && s.done(s._base)))) return;
    Guide.win(s);
  },

  win(s){
    s._won = true;
    const my = Guide.token, d = Guide.card.querySelector('.gd-do');
    if(d){ d.classList.add('won'); d.innerHTML = 'Well done!'; }
    setTimeout(() => { if(my === Guide.token) Guide.go(Guide.i + 1); }, 1000);
  },

  render(s, n){
    const back = Guide.i > 0 ? '<button data-g="back">Back</button>' : '';
    const job = s.do ? `<div class="gd-do">${s.do}</div>` : '';
    const here = '<svg viewBox="0 0 40 40" aria-hidden="true"><path d="M20 4v26M8 20l12 13 12-13"/></svg>';
    const practice = s.practice ? `<div class="gd-here mid">${here}</div><button class="gd-big" data-g="practice">${s.practice}</button>` : '';
    const point = !s.practice && !s.target ? `<div class="gd-here end">${here}</div>` : '';      // nothing outside to point at: the button to press next
    const forward = s.do ? (s.practice ? '<button data-g="next">Skip</button>' : '<button data-g="auto">Do it for me</button><button data-g="next">Skip</button>') : `<button class="next" data-g="next">${s.next || 'Next'}</button>`;
    const btns = s.last
      ? `<button data-g="exit">Go back to mine</button><span class="sp"></span><button class="next" data-g="keep">Keep this</button>`
      : `${back}<span class="sp"></span>${forward}`;
    Guide.card.innerHTML = `<div class="gd-top"><span class="gd-step">Step ${Guide.i + 1} of ${n}</span>${s.last ? '' : '<button class="gd-x" data-g="exit">Stop tutorial</button>'}</div><div class="gd-bar"><i style="width:${(Guide.i + 1) / n * 100}%"></i></div><h3>${s.title}</h3><p>${s.text}</p>${job}${practice}${point}<div class="gd-btns">${btns}</div>`;
    Guide.card.querySelectorAll('[data-g]').forEach(b => b.onclick = e => {
      e.stopPropagation();
      const a = b.dataset.g;
      if(a === 'next') Guide.go(Guide.i + 1); else if(a === 'back') Guide.go(Guide.i - 1);
      else if(a === 'exit') Guide.stop(false); else if(a === 'keep') Guide.stop(true);
      else if(a === 'auto'){ if(!s._won){ s.auto && s.auto(); Guide.win(s); } }
      else if(a === 'practice'){ if(!s._won){ s.onPractice && s.onPractice(); Guide.win(s); } }
    });
  },

  relayout(){ const s = Guide.list && Guide.list[Guide.i]; if(s){ s._at = ''; Guide.place(s); } },

  /* ring on the target, card where it does not cover it, arrow from the card side */
  place(s){
    if(!Guide.active || !Guide.card.firstChild) return;
    const hole = Guide.hole, card = Guide.card, arrow = Guide.arrow, vw = window.innerWidth, vh = window.innerHeight;
    let rect = null;
    if(s.target){
      const t = s.target();
      const r0 = t && t.closest && t.closest('.side, .fb-body') && t.getBoundingClientRect(), now = performance.now();
      if(r0 && t.scrollIntoView && (s._scrolled !== t || ((r0.bottom > innerHeight || r0.top < 0) && now - s._scrollAt > 700 && now - s._at0 < 3000))){ s._scrolled = t; s._scrollAt = now; t.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
      if(t) rect = t.getBoundingClientRect ? t.getBoundingClientRect() : t;
    }
    if(rect && !(rect.width > 0 && rect.height > 0 && rect.left < vw && rect.left + rect.width > 0 && rect.top < vh && rect.top + rect.height > 0)) rect = null;
    const cw = card.offsetWidth || 330, ch = card.offsetHeight || 240, m = 14, pad = 6;
    const sig = [rect && Math.round(rect.left / 6), rect && Math.round(rect.top / 6), rect && Math.round(rect.width / 6), rect && Math.round(rect.height / 6), cw, Math.round(ch / 4), vw, vh].join();
    if(s._at === sig && !card.classList.contains('swap')) return;
    s._at = sig;
    let x = (vw - cw) / 2, y = (vh - ch) / 2, arrowAt = null;
    if(rect){
      const R = { l: Math.max(2, rect.left - pad), t: Math.max(2, rect.top - pad), r: Math.min(vw - 2, rect.left + rect.width + pad), b: Math.min(vh - 2, rect.top + rect.height + pad) };
      hole.classList.remove('nohole'); hole.classList.add('ping');
      Object.assign(hole.style, { left: R.l + 'px', top: R.t + 'px', width: R.r - R.l + 'px', height: R.b - R.t + 'px' });
      const cx = (R.l + R.r) / 2, cy = (R.t + R.b) / 2, gap = 52;                    // room between for the arrow
      const spots = { right: [R.r + gap, cy - ch / 2], left: [R.l - cw - gap, cy - ch / 2], bottom: [cx - cw / 2, R.b + gap], top: [cx - cw / 2, R.t - ch - gap] };
      const place = k => { const [px, py] = spots[k]; return k === 'bottom' || k === 'top' ? [U.clamp(px, 8, Math.max(8, vw - cw - 8)), py] : [px, U.clamp(py, 8, Math.max(8, vh - ch - 8))]; };
      const fits = ([px, py]) => px >= 8 && py >= 8 && px + cw <= vw - 8 && py + ch <= vh - 8;
      const wide = R.r - R.l >= 280;
      const side = (wide ? ['right', 'left', 'bottom', 'top'] : ['bottom', 'top', 'right', 'left']).find(k => fits(place(k)));
      if(side) [x, y] = place(side);
      else if(vw > vh){ x = cx > vw / 2 ? 8 : vw - cw - 8; y = (vh - ch) / 2; }
      else { x = (vw - cw) / 2; y = cy > vh / 2 ? 8 : vh - ch - 8; }                  // no room beside it: the opposite half of the screen
      x = U.clamp(x, 8, Math.max(8, vw - cw - 8)); y = U.clamp(y, 8, Math.max(8, vh - ch - 8));
      // the arrow touches the ring, from the card's side when it can, otherwise from any side that is on screen and clear of the card
      const at = { bottom: [cx, R.b + 22, 180], top: [cx, R.t - 22, 0], right: [R.r + 22, cy, 90], left: [R.l - 22, cy, -90] };
      const clear = ([ax, ay]) => ax >= 18 && ay >= 18 && ax <= vw - 18 && ay <= vh - 18 && (ax + 18 < x || ax - 18 > x + cw || ay + 18 < y || ay - 18 > y + ch);
      const pick = [side, 'bottom', 'top', 'right', 'left'].find(k => k && clear(at[k]));
      arrowAt = pick ? at[pick] : [U.clamp(cx, 20, vw - 20), U.clamp(cy, 20, vh - 20), 0];
    } else {
      hole.classList.add('nohole'); hole.classList.remove('ping');
      Object.assign(hole.style, { left: vw / 2 + 'px', top: vh / 2 + 'px', width: '0px', height: '0px' });
    }
    card.style.left = U.clamp(x, 8, Math.max(8, vw - cw - 8)) + 'px'; card.style.top = U.clamp(y, 8, Math.max(8, vh - ch - 8)) + 'px';
    arrow.classList.toggle('on', !!arrowAt);
    if(arrowAt) arrow.style.transform = `translate(${Math.round(arrowAt[0] - 20)}px, ${Math.round(arrowAt[1] - 20)}px) rotate(${arrowAt[2]}deg)`;
    card.classList.remove('swap');
  },

  /* a first visit gets an offer that is hard to miss and easy to refuse */
  invite(){
    let seen = false;
    try { seen = !!localStorage.getItem('gm.toured'); } catch(e){}
    if(seen) return;
    const box = U.make('div', 'gd-invite', '<b>Never used this before?</b><span>I can show you, one small step at a time.</span><div><button type="button" data-y>Yes, show me</button><button type="button" data-n>No thanks</button></div>');
    box.querySelector('[data-y]').onclick = () => Guide.start();
    box.querySelector('[data-n]').onclick = () => { try { localStorage.setItem('gm.toured', '1'); } catch(e){} Guide.uninvite(); };
    $('stage').appendChild(box); Guide.box = box;
    requestAnimationFrame(() => requestAnimationFrame(() => box.classList.add('on')));
  },
  uninvite(){ const b = Guide.box; if(!b) return; Guide.box = null; b.classList.remove('on'); setTimeout(() => b.remove(), 300); }
};

$('guideBtn').onclick = () => Guide.active ? Guide.stop(false) : Guide.start();
setTimeout(Guide.invite, 900);
})();
