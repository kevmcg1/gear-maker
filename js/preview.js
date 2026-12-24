"use strict";
/* Gear Maker — option previews. While you hover (or arrow through) a gear type or a sample, a small card
   shows a slowly turning model of what you would get, before you pick it. It is drawn like the real thing
   (solid metal, the same lighting), on a plain card: it is a preview, not a part of the table.

   GW.Preview.show({ type | sample, anchor, side })   GW.Preview.hide()
   Sample previews are built off the table: the gear list is swapped out for the length of the build, so
   nothing you have placed is touched. */
(function(){
const T = THREE, U = GW.U;
const W = 214, H = 172;

const Preview = GW.Preview = {
  cache: new Map(),          // 'type:spur' / 'sample:planetary' -> { group, radius, caption }
  shown: null, el: null, raf: 0,

  init(){
    if(Preview.el) return;
    const el = document.createElement('div');
    el.className = 'pv'; el.setAttribute('aria-hidden', 'true');
    el.innerHTML = '<span class="pv-pill">Preview</span><canvas width="' + W * 2 + '" height="' + H * 2 + '"></canvas><div class="pv-cap"><b></b><small></small></div>';
    document.body.appendChild(el);
    Preview.el = el; Preview.cv = el.querySelector('canvas');
    Preview.r = new T.WebGLRenderer({ canvas: Preview.cv, antialias: true, alpha: true });
    Preview.r.setPixelRatio(1); Preview.r.setSize(W * 2, H * 2, false);
    Preview.scene = new T.Scene();
    Preview.scene.environment = GW.Scene.scene.environment;
    Preview.scene.add(new T.HemisphereLight(0xe6ecf5, 0x2a2d35, 0.95));
    const key = new T.DirectionalLight(0xffffff, 0.85); key.position.set(60, -80, 120);
    const rim = new T.DirectionalLight(0x8fb3ff, 0.3); rim.position.set(-80, 60, 40);
    Preview.scene.add(key, rim);
    Preview.cam = new T.OrthographicCamera(-1, 1, 1, -1, 10, 6000);       // orthographic, like the main view
    Preview.holder = new T.Group(); Preview.scene.add(Preview.holder);   // turns about the vertical axis through the build's center
    Preview.inner = new T.Group(); Preview.holder.add(Preview.inner);    // carries the model, shifted so its center sits on that axis
    Preview.cap = { b: el.querySelector('.pv-cap b'), s: el.querySelector('.pv-cap small') };
  },

  /* ---- building what to show ---- */
  solid(g, geo){ const f = GW.Types.FINISH[g.finish] || GW.Types.FINISH.brass; const m = new T.MeshStandardMaterial({ color: g.color || f.color, metalness: g.metal, roughness: g.rough, envMapIntensity: 1 }); if(GW.Tex && geo) GW.Tex.apply(g, geo, m); return m; },

  forType(type){
    const k = 'type:' + type; if(Preview.cache.has(k)) return Preview.cache.get(k);
    const g = GW.Types.defaults(type); g.name = GW.Types.TYPES[type].label;                 // type may be a form key
    const prev = GW.Build.quality, prevD = GW.Build.draft; GW.Build.quality = Math.max(prev, 1); GW.Build.draft = false;
    let r; try { r = GW.Build.build(g); } finally { GW.Build.quality = prev; GW.Build.draft = prevD; }
    const group = new T.Group(); group.add(new T.Mesh(r.geo, Preview.solid(g, r.geo)));
    const e = { group, caption: [GW.Types.TYPES[type].label, GW.Types.TYPES[type].desc] };
    Preview.cache.set(k, e); return e;
  },

  forSample(p){
    const k = 'sample:' + p.id; if(Preview.cache.has(k)) return Preview.cache.get(k);
    const e = { group: new T.Group(), caption: [p.name, p.note] };
    const G = GW.Gears, saved = { list: G.list, order: G.order, root: G.root, nextId: G.nextId, dirty: G.dirty, listeners: G.listeners, stagger: G._stagger, anim: GW.Anim };
    const tmp = new T.Group(); let made = [];
    const Dr = GW.Drives, kept = { items: Dr.items, parent: GW.Scene.drives }, loops = new T.Group();
    G.list = []; G.order = []; G.root = tmp; G.nextId = 1; G.listeners = []; G._stagger = null; GW.Anim = null;
    Dr.items = new Map(); GW.Scene.drives = loops;
    try {
      made = p.build(0, 0);
      G.dirty = true; GW.Layout.solveAll(); GW.Layout.update(0);
      G.list.forEach(g => {
        g.mesh.updateMatrixWorld(true);
        const m = new T.Mesh(g.mesh.geometry, Preview.solid(g, g.mesh.geometry));
        m.position.copy(g.mesh.position); m.quaternion.copy(g.mesh.quaternion); m.scale.copy(g.mesh.scale);
        e.group.add(m);
      });
      e.count = G.list.length;
      Dr.sync(); Dr.update(); e.group.add(loops);
      const light = new T.MeshStandardMaterial({ color: 0x6b7280, metalness: 0.1, roughness: 0.75 });
      loops.traverse(m => { if(m.isMesh && m.material.color.getHex() === 0x24262b) m.material = light; });     // a black belt vanishes on the dark card
    } finally {
      Dr.items = kept.items; GW.Scene.drives = kept.parent;
      G.list = saved.list; G.order = saved.order; G.root = saved.root; G.nextId = saved.nextId; G.dirty = true; G.listeners = saved.listeners; G._stagger = saved.stagger; GW.Anim = saved.anim;
    }
    e.caption = [p.name, p.note + (e.count ? '  ·  ' + e.count + ' gear' + (e.count > 1 ? 's' : '') : '')];
    Preview.cache.set(k, e); return e;
  },

  /* ---- showing it ---- */
  show(o){
    Preview.init();
    let e;
    try { e = o.sample ? Preview.forSample(o.sample) : Preview.forType(o.type); } catch(err){ console.warn('preview failed', err); return; }
    const id = o.sample ? 'sample:' + o.sample.id : 'type:' + o.type;
    Preview.cap.b.textContent = e.caption[0]; Preview.cap.s.textContent = e.caption[1];
    if(Preview.shown !== id){
      Preview.shown = id;
      while(Preview.inner.children.length) Preview.inner.remove(Preview.inner.children[0]);
      if(!e.none){
        Preview.inner.position.set(0, 0, 0); Preview.holder.rotation.set(0, 0, 0); Preview.holder.updateMatrixWorld(true);
        Preview.inner.add(e.group);
        const box = new T.Box3().setFromObject(e.group), c = box.getCenter(new T.Vector3());
        // turn about the middle of the whole build, not about one gear or the world origin
        Preview.inner.position.set(-c.x, -c.y, -c.z);
        Preview.holder.rotation.set(0, 0, 0);
        const ph = 1.0; let R = 0, Z = 0;
        const v = new T.Vector3(), take = (bb, m) => { for(let i = 0; i < 8; i++){ v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m); R = Math.max(R, Math.hypot(v.x - c.x, v.y - c.y)); Z = Math.max(Z, Math.abs(v.z - c.z)); } };
        e.group.updateMatrixWorld(true);
        const back = new T.Matrix4().makeTranslation(c.x, c.y, c.z);
        e.group.traverse(o => { if(!o.isMesh || o.isInstancedMesh) return; const geo = o.geometry; if(!geo.boundingBox) geo.computeBoundingBox(); take(geo.boundingBox, back.clone().multiply(o.matrixWorld)); });
        R += 6; Z += 3;                                   // room for chains and belts round the outside
        const hh = Math.max(R * Math.cos(ph) + Z * Math.sin(ph), R * H / W, 5) * 1.06, ww = hh * W / H;
        Preview.cam.left = -ww; Preview.cam.right = ww; Preview.cam.top = hh; Preview.cam.bottom = -hh; Preview.cam.updateProjectionMatrix();
        const th = -0.55, D = 3000;
        Preview.cam.position.set(D * Math.sin(ph) * Math.sin(th), -D * Math.sin(ph) * Math.cos(th), D * Math.cos(ph));
        Preview.cam.up.set(0, 0, 1); Preview.cam.lookAt(0, 0, 0);
      }
      Preview.cv.style.opacity = e.none ? 0 : 1;
      Preview.el.classList.remove('swap'); void Preview.el.offsetWidth; Preview.el.classList.add('swap');
    }
    Preview.place(o.anchor, o.side);
    Preview.el.classList.add('show');
    if(!Preview.raf) Preview.loop();
  },
  place(a, side){
    if(!a) return;
    const r = a.getBoundingClientRect(), w = 238, h = Preview.el.offsetHeight || 250, vw = window.innerWidth, vh = window.innerHeight;
    let x = side === 'left' ? r.left - w - 12 : r.right + 12;
    if(x + w > vw - 8) x = r.left - w - 12;
    if(x < 8) x = Math.min(vw - w - 8, Math.max(8, r.right + 12));
    let y = r.top + r.height / 2 - h / 2;
    Preview.el.style.left = x + 'px'; Preview.el.style.top = U.clamp(y, 8, vh - h - 8) + 'px';
  },
  hide(){
    if(!Preview.el) return;
    Preview.el.classList.remove('show'); Preview.shown = null;
  },
  loop(){
    Preview.raf = requestAnimationFrame(t => {
      Preview.raf = 0;
      if(!Preview.el.classList.contains('show')) return;
      Preview.holder.rotation.z += 0.012;
      Preview.r.render(Preview.scene, Preview.cam);
      Preview.loop();
    });
  }
};
})();
