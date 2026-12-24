"use strict";
/* Gear Maker — machining tolerances and a dimension sheet per gear.
   Limits follow the usual published forms of ISO 286 (fits), ISO 1328-1 (flank classes), ISO/TR 10064-2 (backlash)
   and ISO 2768-m (general). They are design guidance: confirm against the standard before cutting parts. */
(function(){
const T = THREE, U = GW.U, C = GW.Calc, G = () => GW.Gears, UI = GW.UI;
const esc = U.esc, deg = d => d * Math.PI / 180;
const STEPS = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500, 1e9];
const IT = {
  6: [6, 8, 9, 11, 13, 16, 19, 22, 25, 29, 32, 36, 40, 44], 7: [10, 12, 15, 18, 21, 25, 30, 35, 40, 46, 52, 57, 63, 70],
  9: [25, 30, 36, 43, 52, 62, 74, 87, 100, 115, 130, 140, 155, 175], 11: [60, 75, 90, 110, 130, 160, 190, 220, 250, 290, 320, 360, 400, 440]
};
const G6 = [2, 4, 5, 6, 7, 9, 10, 12, 14, 15, 17, 18, 20, 22];
const band = d => STEPS.findIndex(s => d <= s);
const it = (n, d) => IT[n][band(d)] / 1000;
const general = d => d <= 6 ? 0.1 : d <= 30 ? 0.2 : d <= 120 ? 0.3 : d <= 400 ? 0.5 : 0.8;

const Un = () => GW.Units;
const L = (mm, p) => Un().inch ? `${(mm / 25.4).toFixed(p || 4)} in (${(+mm.toFixed(3))} mm)` : `${+mm.toFixed(3)} mm (${(mm / 25.4).toFixed(p || 4)} in)`;
const tiny = mm => Un().inch ? `${(mm / 25.4).toFixed(5)} in (${mm.toFixed(3)} mm)` : `${mm.toFixed(3)} mm (${(mm / 25.4).toFixed(5)} in)`;
const dev = (up, lo) => { const f = v => (v >= 0 ? '+' : '−') + (Un().inch ? (Math.abs(v) / 25.4).toFixed(5) : Math.abs(v).toFixed(3)); return f(up) + ' / ' + f(lo) + (Un().inch ? ' in' : ' mm'); };

const TOOTHED = g => !['sprocket', 'pulley'].includes(g.type) && !GW.Types.plain(g);

const M = GW.Machining = {
  cls: 8,
  it, general, g6: d => G6[band(d)] / 1000,

  /* every size on one gear, as [label, size, tolerance].
     BASIC = exact by definition (checked through the tooth limits). REF = belongs to the chain or belt, not machined here. */
  dims(g){
    const i = g.info || {}, out = [], add = (k, v, t) => out.push([k, v, t]);
    const inch = Un().inch;
    const n = (mm, p) => inch ? `${(mm / 25.4).toFixed(p || 4)} (${+mm.toFixed(3)})` : `${+mm.toFixed(3)} (${(mm / 25.4).toFixed(p || 4)})`;
    const one = (v, s) => { const a = Math.abs(v), p = a && a < 0.1 ? 5 : 4; return (a ? s : '') + (inch ? (a / 25.4).toFixed(p) : a.toFixed(3)); };
    const two = (v, s) => { const a = Math.abs(v); return (a ? s : '') + (inch ? a.toFixed(3) : (a / 25.4).toFixed(a && a < 0.1 ? 5 : 4)); };
    const tol = (up, lo) => up === -lo ? `±${one(up, '')} (${two(up, '')})` : `${one(up, '+')}/${one(lo, '−')} (${two(up, '+')}/${two(lo, '−')})`;
    const gen = mm => { const t = general(Math.abs(mm)); return tol(t, -t); };
    const h11 = mm => tol(0, -it(11, Math.max(mm, 1)));
    const od = 2 * (i.outerR || 10), pd = g.type === 'rack' ? g.z * g.m : 2 * (i.pitchR || i.outerR || 10), b = g.thick;
    const L_ = M.limits(g);
    const deg2 = v => '±' + Math.max(v, 0.01).toFixed(2) + '°';

    if(g.type !== 'worm') add(g.type === 'rack' ? 'Teeth in bar' : 'Number of teeth', String(g.z), 'exact count');
    if(TOOTHED(g)){
      add('Module (mm), DP', `${+g.m.toFixed(4)}, DP ${(25.4 / g.m).toFixed(2)}`, 'BASIC');
      add('Pressure angle', g.pa + '°', 'BASIC');
      add('Circular pitch', n(Math.PI * g.m), tol(L_.fp, -L_.fp));
      add('Addendum', n(g.ha * g.m), tol(0, -it(11, od) / 2));
      add('Dedendum', n(g.hf * g.m), tol(it(11, od) / 2, 0));
      add('Whole depth', n((g.ha + g.hf) * g.m), gen((g.ha + g.hf) * g.m));
      add('Tooth thickness at pitch', n(g.m * (Math.PI / 2 + 2 * (g.x || 0) * Math.tan(deg(g.pa))) - g.backlash / 2), tol(0, -L_.Tsn));
      add('Profile shift (× module)', String(g.x || 0), 'BASIC');
      add('Backlash allowance', n(g.backlash, 5), tol(L_.Tsn, 0));
    }
    const dia = (k, r, t) => { if(r > 0 && isFinite(r)) add(k, n(2 * r), t); };
    if(g.type !== 'rack'){
      dia('Outside diameter', i.outerR, h11(od));
      dia('Pitch diameter', i.pitchR, 'BASIC');
      dia(g.type === 'pulley' ? 'Groove diameter' : 'Root diameter', i.rootR, TOOTHED(g) ? gen(2 * i.rootR) : h11(2 * i.rootR));
      if(i.ring) dia('Tip (inside) diameter', i.tipR, tol(it(11, 2 * i.tipR || 1), 0));
      if(TOOTHED(g) && g.type !== 'worm' && i.baseR) dia('Base diameter', i.baseR, 'BASIC');
    } else { const s = g.mesh.geometry.boundingBox.getSize(new T.Vector3()); add('Bar length', n(s.x), gen(s.x)); add('Bar height', n(s.y), gen(s.y)); }
    add('Face width', n(b), gen(b));
    const z0 = g.mesh.geometry.boundingBox.min.z, z1 = g.mesh.geometry.boundingBox.max.z;
    if(Math.abs(z1 - z0 - g.thick) > 0.05) add('Overall length', n(z1 - z0), gen(z1 - z0));
    if(['helical', 'herring', 'wormwheel', 'internal', 'rack'].includes(g.type) && g.helix) add('Helix angle', g.helix.toFixed(3) + '° ' + (g.helix < 0 ? 'left' : 'right') + ' hand', deg2(Math.atan(L_.Fb / b) * 180 / Math.PI));
    if(g.type === 'worm'){
      add('Starts', String(g.starts), 'exact count'); add('Hand', g.hand, 'exact');
      add('Axial pitch', n(Math.PI * g.m), tol(L_.fp, -L_.fp)); add('Lead', n(g.starts * Math.PI * g.m), tol(L_.fp * g.starts, -L_.fp * g.starts));
      add('Lead angle', (Math.atan(g.starts * g.m / g.wormDia) * 180 / Math.PI).toFixed(3) + '°', deg2(Math.atan(L_.Fb / (Math.PI * g.wormDia)) * 180 / Math.PI));
    }
    if(g.type === 'wormwheel' && g.throatR > 0) add('Throat radius', n(g.throatR), gen(g.throatR));
    if(g.type === 'bevel' || g.type === 'spiralbevel') add('Pitch cone angle', (+g.cone).toFixed(3) + '°', '±0.05°');
    if(g.type === 'spiralbevel') add('Spiral angle', g.spiral + '°', '±0.50°');
    if(g.type === 'sprocket'){ const c = Math.max(0.025, 0.001 * g.chainPitch); add('Chain pitch', n(g.chainPitch), tol(c, -c)); add('Roller diameter', n(g.rollerDia), 'REF (chain)'); add('Chain inner width', n(g.chainWidth), 'REF (chain)'); }
    if(g.type === 'pulley'){ add('Belt pitch', n(g.beltPitch), 'REF (belt)'); add('Groove depth', n(g.grooveDepth), gen(g.grooveDepth)); add('Groove width', n(g.grooveWidth), gen(g.grooveWidth)); if(g.flange !== 'none') add('Flange thickness', n(g.flangeT), gen(g.flangeT)); }
    if(g.bore > 0 && g.type !== 'rack'){          // a rack is a bar: it has no bore
      add('Bore diameter (H7)', n(g.bore), tol(it(7, g.bore), 0));
      if(g.keyW > 0){ add('Keyway width (JS9)', n(g.keyW), tol(it(9, g.keyW) / 2, -it(9, g.keyW) / 2)); add('Keyway depth', n(g.keyD), tol(0.1, 0)); }
      if(g.dFlat > 0) add('D-flat depth', n(g.dFlat), gen(g.dFlat));
    }
    if(g.hubDia > 0 && (g.hubUp > 0 || g.hubDown > 0)){ add('Hub diameter', n(g.hubDia), gen(g.hubDia)); if(g.hubUp > 0) add('Hub length (front)', n(g.hubUp), gen(g.hubUp)); if(g.hubDown > 0) add('Hub length (back)', n(g.hubDown), gen(g.hubDown)); }
    if(g.bodyStyle && g.bodyStyle !== 'solid'){ add('Rim width', n(g.rimW), gen(g.rimW)); add('Web thickness', n(g.webT), gen(g.webT)); if(g.bodyStyle === 'spoked'){ add('Spokes', String(g.spokes), 'exact count'); add('Spoke width', n(g.spokeW), gen(g.spokeW)); } }
    if(g.holeN > 0){ add('Lightening holes, count', String(g.holeN), 'exact count'); add('Lightening hole diameter', n(g.holeD), gen(g.holeD)); }
    if(i.pins){ add('Pins, count', String(i.pins), 'exact count'); add('Pin diameter', n(2 * i.pinR), tol(0, -it(9, 2 * i.pinR))); }
    if(i.pinCircle) add('Pin circle diameter', n(2 * i.pinCircle), gen(2 * i.pinCircle));
    if(i.ecc) add('Eccentricity', n(i.ecc), tol(0.025, -0.025));
    if(i.cdist) add('Drive center distance', n(i.cdist), tol(0.05, -0.05));
    if(i.slots) add('Slots', String(i.slots), 'exact count');
    if(i.magnets) add('Magnets, count', String(i.magnets), 'exact count');
    if(g.chamfer > 0){ const c = g.chamfer <= 3 ? 0.2 : g.chamfer <= 6 ? 0.5 : 1; add('Edge chamfer', n(g.chamfer), tol(c, -c)); }
    return out;
  },

  /* the tooth limits that both the sheet and the tolerance window use (mm) */
  limits(g){
    const i = g.info || {}, f = Math.pow(Math.SQRT2, M.cls - 5), um = v => v * f / 1000, m = g.m, b = g.thick;
    const d = g.type === 'rack' ? g.z * m : 2 * (i.pitchR || i.outerR || 10);
    const fp = um(0.001 * d + 0.4 * m + 5), Fp = um(0.002 * d + 0.55 * Math.sqrt(d) + 0.7 * m + 12);
    const Fa = um(Math.hypot(0.4 * m + 0.001 * d + 4, 0.55 * m + 5));
    const Fb = um(Math.hypot(0.05 * Math.sqrt(d) + 0.35 * Math.sqrt(b) + 4, 0.07 * Math.sqrt(d) + 0.45 * Math.sqrt(b) + 4));
    const Fr = 0.9 * Fp;
    return { fp, Fp, Fa, Fb, Fr, Tsn: 2 * Math.tan(deg(g.pa || 20)) * Math.hypot(Fr, 1.26 * it(9, d)) };
  },

  /* acceptable machining limits for one gear */
  gear(g){
    const i = g.info || {}, out = [], add = (k, v) => out.push([k, v]);
    const od = 2 * (i.outerR || 10), d = 2 * (i.pitchR || i.outerR || 10), b = g.thick;
    if(g.bore > 0 && g.type !== 'rack'){
      const k = band(g.bore);
      add('Bore (H7)', dev(it(7, g.bore), 0));
      add('Mating shaft (g6)', dev(-G6[k] / 1000, -(G6[k] / 1000 + it(6, g.bore))));
      if(g.keyW > 0){ add('Keyway width (JS9)', dev(it(9, g.keyW) / 2, -it(9, g.keyW) / 2)); add('Keyway depth', dev(0.1, 0)); }
    }
    if(g.type !== 'rack') add(i.ring ? 'Rim outside diameter (h11)' : 'Outside diameter (h11)', dev(0, -it(11, od)));
    add('Face width', dev(general(b), -general(b)));
    if(TOOTHED(g)){
      const { fp, Fp, Fa, Fb, Fr, Tsn } = M.limits(g);
      add('Tooth thickness', dev(0, -Tsn));
      add('Single pitch deviation (max)', '±' + tiny(fp));
      add('Total pitch deviation (max)', tiny(Fp));
      add('Profile deviation (max)', tiny(Fa));
      add('Helix / lead deviation (max)', tiny(Fb));
      if(g.type !== 'rack') add('Tooth runout to bore (max)', tiny(Fr));
      add('Flank surface finish', 'Ra 63 µin (1.6 µm) or better');
      if(g.type === 'bevel' || g.type === 'spiralbevel') add('Cone angle', '±0.05°');
    } else {
      add(g.type === 'pulley' ? 'Groove diameter' : 'Root diameter (h11)', dev(0, -it(11, 2 * (i.rootR || 10))));
      add('Tooth runout to bore (max)', tiny(Math.max(0.1, 0.0008 * od)));
      add('Tooth surface finish', 'Ra 125 µin (3.2 µm) or better');
    }
    return out;
  },

  /* limits for one linked pair */
  mesh(P, c){
    const kind = c.rt.link && c.rt.link.kind;
    if(!kind || kind === 'shaft') return [['Fit', 'Both on one shaft: bores H7, shaft g6, faces square to the bore within 0.002 in (0.05 mm)']];
    const a = P.rt.pos.distanceTo(c.rt.pos), out = [];
    if(kind === 'rack') out.push(['Pitch line to pinion axis', L(C.pitchR(P.type === 'rack' ? c : P)) + ' ' + dev(0.03, 0)]);
    else if(kind === 'chain' || kind === 'belt') out.push(['Center distance', L(a) + ' ' + dev(Math.max(0.25, 0.002 * a), -Math.max(0.25, 0.002 * a))], ['Shaft parallelism', 'within 0.002 in per inch (0.2 mm per 100 mm)'], ['Wheel face alignment', 'within ' + L(Math.max(0.25, 0.002 * a))]);
    else {
      out.push(['Center distance (js7)', L(a) + ' ±' + tiny(it(7, Math.max(a, 3)) / 2)]);
      const jmin = (2 / 3) * (0.06 + 0.0005 * a + 0.03 * P.m);
      out.push(['Backlash, acceptable range', `${tiny(jmin)} to ${tiny(jmin + it(9, Math.max(a, 3)) * 2)}`]);
      const have = P.backlash + c.backlash;
      out.push(['Backlash as designed', tiny(have) + (have < jmin ? ' (below the minimum)' : ' (acceptable)')]);
      out.push(['Shaft alignment', ['bevel', 'crown', 'worm'].includes(kind) ? 'shaft angle ±0.05°, axes intersect or offset within 0.001 in (0.025 mm)' : 'parallel within 0.0005 in per inch (0.05 mm per 100 mm)']);
    }
    return out;
  },

  table: rows => `<table class="mt">${rows.map(r => `<tr><th>${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</table>`,

  open(){
    if(!G().list.length){ UI.toast('Add a gear first.'); return; }
    GW.Layout.update(0);
    const body = () => G().list.map(g => `<section class="anx"><h4>${esc(g.name)} <small>${esc(GW.Types.of(g).label)}</small></h4>${M.table(M.gear(g))}</section>`).join('') +
      G().list.filter(g => g.parentId).map(c => { const P = G().get(c.parentId); return `<section class="anx"><h4>${esc(P.name)} with ${esc(c.name)}</h4>${M.table(M.mesh(P, c))}</section>`; }).join('');
    UI.openModal(`<div class="mhead"><h3>Machining tolerances</h3><button class="iconbtn" id="mClose" aria-label="Close">${X}</button></div><div class="mbody an"><p>What each part and each pair may measure if every gear here is machined. Guidance based on ISO 286, ISO 1328-1 and ISO/TR 10064-2: confirm against the standards for critical parts.</p><div class="clsrow"><span>Gear quality</span><select id="clsSel"><option value="6">ISO class 6 (ground)</option><option value="7">ISO class 7 (fine hobbed or shaved)</option><option value="8">ISO class 8 (hobbed or CNC milled)</option><option value="9">ISO class 9 (economy)</option></select></div><div id="tolBody">${body()}</div></div>`);
    document.getElementById('mClose').onclick = UI.closeModal;
    const s = document.getElementById('clsSel'); s.value = M.cls;
    s.onchange = () => { M.cls = +s.value; document.getElementById('tolBody').innerHTML = body(); UI.mark({ fb: 1 }); };
  },

  /* ---------------- the drawing sheet: front and side views from the real mesh, dimensions, data and limits ---------------- */
  sheet(g, index, total){
    const geo = g.mesh.geometry; geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const size = bb.getSize(new T.Vector3()), mid = bb.getCenter(new T.Vector3());
    const W = 1100, H = 850, out = [];
    // one scale for both views so they line up
    const sc = Math.min(290 / Math.max(size.x, 1e-3), 290 / Math.max(size.y, 1e-3), 150 / Math.max(size.z, 1e-3));
    const fx = 215, fy = 262, sx = 490, big = Math.max(size.x, size.y, size.z);
    const mesh = GW.Hidden.weld(geo);
    // front: looking back down the axis. side: from -X, so the front face of the gear is on the right
    out.push(GW.Hidden.paths(GW.Hidden.view(mesh, (x, y, z) => [fx + (x - mid.x) * sc, fy - (y - mid.y) * sc, z], [0, 0, 1], big)));
    out.push(GW.Hidden.paths(GW.Hidden.view(mesh, (x, y, z) => [sx + (z - mid.z) * sc, fy - (y - mid.y) * sc, -x], [-1, 0, 0], big)));
    const hw = size.x * sc / 2, hh = size.y * sc / 2, hz = size.z * sc / 2, i = g.info || {};
    const text = (x, y, s, cls, anchor) => `<text x="${x}" y="${y}" class="${cls || ''}" text-anchor="${anchor || 'middle'}">${esc(s)}</text>`;
    const arrow = (x, y, dx, dy) => `<path class="ah" d="M${x},${y}l${-9 * dx + 3 * dy},${-9 * dy - 3 * dx}l${-6 * dy},${6 * dx}z"/>`;
    const data = M.dims(g), tolOf = k => (data.find(r => r[0] === k) || [])[2] || '';
    const unit = Un().inch ? 'in (mm)' : 'mm (in)';
    const hdim = (x1, x2, y, from, label, t) => `<path class="dm" d="M${x1},${from}V${y + 6}M${x2},${from}V${y + 6}M${x1},${y}H${x2}"/>${arrow(x1, y, -1, 0)}${arrow(x2, y, 1, 0)}${text((x1 + x2) / 2, y - 5, label)}${text((x1 + x2) / 2, y + 14, t, 'tl')}`;
    const vdim = (y1, y2, x, from, label, t) => `<path class="dm" d="M${from},${y1}H${x + 6}M${from},${y2}H${x + 6}M${x},${y1}V${y2}"/>${arrow(x, y1, 0, -1)}${arrow(x, y2, 0, 1)}<text transform="translate(${x + 8},${(y1 + y2) / 2}) rotate(-90)" y="8" text-anchor="middle">${esc(label)}</text><text class="tl" transform="translate(${x + 8},${(y1 + y2) / 2}) rotate(-90)" y="21" text-anchor="middle">${esc(t)}</text>`;
    const len = mm => L(mm), Hh = Math.max(hh, 78), Hw = Math.max(hw, 92);     // small parts keep their dimensions clear of the view
    out.push(hdim(fx - hw, fx + hw, fy + Hh + 32, fy, (g.type === 'rack' ? '' : '⌀ ') + len(size.x), tolOf(g.type === 'rack' ? 'Bar length' : 'Outside diameter')));
    out.push(vdim(fy - hh, fy + hh, fx + Hw + 18, fx, len(size.y), tolOf(g.type === 'rack' ? 'Bar height' : 'Outside diameter')));
    out.push(hdim(sx - hz, sx + hz, fy + Hh + 32, fy + hh, len(size.z), tolOf('Overall length') || tolOf('Face width')));
    out.push(`<path class="cl" d="M${fx - hw - 18},${fy}H${fx + hw + 10}M${fx},${fy - hh - 18}V${fy + hh + 10}M${sx - hz - 18},${fy}H${sx + hz + 18}"/>`);
    const ox = fx - mid.x * sc, oy = fy + mid.y * sc;
    const callout = (r, ang, label, tx, ty, t) => { const x = ox + r * sc * Math.cos(ang), y = oy - r * sc * Math.sin(ang); return `<path class="dm" d="M${x},${y}L${tx},${ty}h${tx < fx ? -10 : 10}"/>${arrow(x, y, (x - tx) / Math.hypot(x - tx, y - ty), (y - ty) / Math.hypot(x - tx, y - ty))}${text(tx + (tx < fx ? -13 : 13), ty + 4, label, '', tx < fx ? 'end' : 'start')}${text(tx + (tx < fx ? -13 : 13), ty + 17, t, 'tl', tx < fx ? 'end' : 'start')}`; };
    if(g.type !== 'rack' && i.pitchR > 0){ out.push(`<circle class="pc" cx="${ox}" cy="${oy}" r="${i.pitchR * sc}"/>`); out.push(callout(i.pitchR, deg(125), 'PCD ' + L(2 * i.pitchR), 213, 62, 'BASIC')); }
    if(g.bore > 0 && g.type !== 'rack' && tolOf('Bore diameter (H7)')) out.push(callout(g.bore / 2, deg(55), 'BORE ⌀ ' + L(g.bore), 282, 40, 'H7  ' + tolOf('Bore diameter (H7)')));
    out.push(text(fx, fy + Hh + 66, g.type === 'rack' ? 'FRONT VIEW' : 'FRONT VIEW (along the axis)', 'cap'));
    out.push(text(sx, fy + Hh + 66, 'SIDE VIEW', 'cap'));
    out.push(text(36, 510, 'Solid lines are visible edges. Dashed lines are hidden edges. Chain lines are center lines and the pitch circle.', 'k', 'start'));

    const table = (x, y, w, title, rows, rh) => {
      let s = text(x, y, title, 'head', 'start') + `<path class="fr" d="M${x},${y + 7}H${x + w}"/>`, yy = y + 22;
      rows.forEach(r => { s += text(x, yy, r[0], 'k', 'start') + text(x + w, yy, r[1], '', 'end') + `<path class="gr" d="M${x},${yy + 5}H${x + w}"/>`; yy += rh; });
      return s;
    };
    // every size with its tolerance
    const X0 = 606, X1 = 1070, XS = 842, rh = Math.min(19, 612 / Math.max(data.length, 1));
    out.push(text(X0, 44, 'DIMENSIONS ' + unit, 'head', 'start') + text(X1, 44, 'TOLERANCE ' + unit, 'head', 'end') + `<path class="fr" d="M${X0},51H${X1}"/>`);
    data.forEach((r, k) => { const y = 65 + k * rh; out.push(text(X0, y, r[0], 'k', 'start') + text(XS, y, r[1], 'v', 'end') + text(X1, y, r[2], 'v', 'end') + `<path class="gr" d="M${X0},${y + 4.5}H${X1}"/>`); });
    const tol = M.gear(g), P = g.parentId ? G().get(g.parentId) : null;
    out.push(table(36, 540, 316, `MACHINING LIMITS (ISO class ${M.cls})`, tol, Math.min(19, 252 / Math.max(tol.length, 1))));
    const wrap = t => t.split(' ').reduce((a, w) => { if(a.length && (a[a.length - 1] + ' ' + w).length <= 38) a[a.length - 1] += ' ' + w; else a.push(w); return a; }, []);
    if(P){
      const rows = M.mesh(P, g).flatMap(r => (r[0] + r[1]).length > 36 ? [[r[0], '']].concat(wrap(r[1]).map(l => ['', l])) : [r]);
      out.push(table(372, 540, 214, 'MESH WITH ' + P.name.toUpperCase().slice(0, 16), rows, Math.min(17, 252 / Math.max(rows.length, 1))));
    }
    // title block
    out.push(`<path class="fr" d="M730,722H1076M730,758H1076M730,790H1076M900,758V822"/>`);
    out.push(`<rect class="fr" x="730" y="690" width="346" height="132"/>`);
    out.push(text(742, 712, 'GEAR MAKER', 'k', 'start') + text(742, 746, g.name, 'title', 'start'));
    out.push(text(742, 778, GW.Types.of(g).label, '', 'start') + text(912, 778, 'UNITS: ' + (Un().inch ? 'IN (MM)' : 'MM (IN)'), 'k', 'start'));
    out.push(text(742, 810, 'DATE ' + new Date().toISOString().slice(0, 10), 'k', 'start') + text(912, 810, `SHEET ${index} OF ${total}`, 'k', 'start'));
    out.push(text(36, 826, 'Deburr all edges. Unmarked sizes ISO 2768-m. Material and heat treatment: to be specified. Sheet 11 × 8.5 in (279.4 × 215.9 mm), landscape.', 'k', 'start'));
    return `<svg xmlns="http://www.w3.org/2000/svg" width="11in" height="8.5in" viewBox="0 0 ${W} ${H}" class="dsheet"><style>${M.style}</style><rect class="paper" x="0" y="0" width="${W}" height="${H}"/><rect class="fr" x="18" y="18" width="${W - 36}" height="${H - 36}"/>${out.join('')}</svg>`;
  },

  style: `.dsheet{color:#111;font-family:Inter,sans-serif;font-size:11px}.dsheet .paper{fill:#fff}.dsheet text{fill:currentColor;stroke:none}.dsheet .ah{stroke:none}
.dsheet .o{fill:none;stroke:#111;stroke-width:.85;stroke-linecap:round}.dsheet .hl{fill:none;stroke:#6a6f78;stroke-width:.55;stroke-dasharray:4 2.5}.dsheet .dm{fill:none;stroke:#1b4f9c;stroke-width:.7}.dsheet .ah{fill:#1b4f9c}
.dsheet .cl,.dsheet .pc{fill:none;stroke:#555;stroke-width:.6;stroke-dasharray:14 4 3 4}.dsheet .fr{fill:none;stroke:#111;stroke-width:1}.dsheet .gr{stroke:#111;stroke-opacity:.14;fill:none}
.dsheet .k{fill-opacity:.72;font-size:10px}.dsheet .v{font-size:9.6px;font-variant-numeric:tabular-nums}.dsheet .tl{font-size:9.5px;fill:#1b4f9c}.dsheet .head{font-weight:700;letter-spacing:.07em;font-size:10px}.dsheet .cap{font-weight:700;letter-spacing:.12em;font-size:10px}.dsheet .title{font-size:20px;font-weight:800}`,

  /* black on white, with the font inside, for saving and printing */
  paper(svg){
    let font = '';
    for(const s of document.styleSheets){ try { for(const r of s.cssRules) if(r.constructor.name === 'CSSFontFaceRule' && /Inter/i.test(r.cssText)) font += r.cssText; } catch(e){} }
    return svg.replace('<style>', '<style>' + font);
  },

  drawings(){
    const list = G().list;
    if(!list.length){ UI.toast('Add a gear first.'); return; }
    GW.Layout.update(0);
    const first = Math.max(0, list.findIndex(g => g.id === UI.selId));
    const made = [], sheet = i => made[i] || (made[i] = M.sheet(list[i], i + 1, list.length));
    UI.openModal(`<div class="mhead"><h3>Dimension sheets</h3><button class="iconbtn" id="mClose" aria-label="Close">${X}</button></div><div class="mbody an"><div class="clsrow"><span>Gear</span><select id="shSel">${list.map((g, i) => `<option value="${i}">${esc(g.name)}</option>`).join('')}</select><button class="mini go" id="shSave">Save this sheet (SVG)</button><button class="mini go" id="shAll">Save every sheet</button><button class="mini go" id="shPrint">Print / save as PDF</button></div><div class="shwrap" id="shView"></div><div class="shzoom"><button type="button" class="mini" id="zOut" aria-label="Zoom out">−</button><b id="zPct">100%</b><button type="button" class="mini" id="zIn" aria-label="Zoom in">+</button><button type="button" class="mini" id="zFit">Fit sheet</button><span>Wheel or pinch to zoom, drag to move</span></div></div>`);
    document.querySelector('#shView').closest('.modal').classList.add('wide');
    const sel = document.getElementById('shSel'), view = document.getElementById('shView'), zoom = M.panZoom(view);
    // the window eases open first and the sheet is worked out once it is still, then the sheet rises into place
    let asked = 0;
    const show = () => {
      const my = ++asked, i = +sel.value, wait = view.firstElementChild && view.firstElementChild.tagName === 'svg' ? 220 : 320;
      if(view.firstElementChild) view.firstElementChild.classList.add('leaving'); else view.innerHTML = '<div class="shwait"><i></i>Drawing the sheet</div>';
      setTimeout(() => {
        if(my !== asked || !view.isConnected) return;
        view.innerHTML = sheet(i); const svg = view.firstElementChild; zoom.reset(true); svg.classList.add('entering');
        requestAnimationFrame(() => requestAnimationFrame(() => svg.classList.remove('entering')));
      }, wait);
    };
    document.getElementById('zIn').onclick = () => zoom.by(1.5);
    document.getElementById('zOut').onclick = () => zoom.by(1 / 1.5);
    document.getElementById('zFit').onclick = () => zoom.reset();
    sel.value = first; sel.onchange = show; show();
    const save = i => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([M.paper(sheet(i))], { type: 'image/svg+xml' })); a.download = (list[i].name.replace(/[^\w\- ]+/g, '').trim() || 'gear') + ' sheet ' + (i + 1) + '.svg'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
    document.getElementById('mClose').onclick = UI.closeModal;
    document.getElementById('shSave').onclick = () => save(+sel.value);
    document.getElementById('shAll').onclick = () => list.forEach((g, i) => setTimeout(() => save(i), i * 350));
    document.getElementById('shPrint').onclick = () => {
      let box = document.getElementById('printArea'); if(!box){ box = document.createElement('div'); box.id = 'printArea'; document.body.appendChild(box); }
      box.innerHTML = list.map((g, i) => M.paper(sheet(i))).join('');
      window.print();
    };
  },

  /* wheel / pinch zooms toward the pointer, drag moves, everything glides */
  panZoom(view){
    const goal = { s: 1, x: 0, y: 0 }, now = { s: 1, x: 0, y: 0 }, ptrs = new Map();
    let raf = 0, pinch = 0;
    const paint = () => { const svg = view.firstElementChild; if(svg) svg.style.transform = `translate(${now.x}px,${now.y}px) scale(${now.s})`; const p = document.getElementById('zPct'); if(p) p.textContent = Math.round(now.s * 100) + '%'; };
    const step = () => {
      let far = false;
      ['s', 'x', 'y'].forEach(k => { const d = goal[k] - now[k]; if(Math.abs(d) > (k === 's' ? 0.002 : 0.3)){ now[k] += d * 0.28; far = true; } else now[k] = goal[k]; });
      paint();
      raf = far && view.isConnected ? requestAnimationFrame(step) : 0;
    };
    const run = () => { if(!raf) raf = requestAnimationFrame(step); };
    const clamp = () => {
      const w = view.clientWidth, h = view.clientHeight;
      goal.x = Math.min(0, Math.max(w * (1 - goal.s), goal.x)); goal.y = Math.min(0, Math.max(h * (1 - goal.s), goal.y));
    };
    const at = (f, cx, cy) => {
      const s = Math.min(8, Math.max(1, goal.s * f)), k = s / goal.s;
      goal.x = cx - (cx - goal.x) * k; goal.y = cy - (cy - goal.y) * k; goal.s = s;
      clamp(); run();
    };
    const local = e => { const r = view.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    view.addEventListener('wheel', e => { e.preventDefault(); at(Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)), ...local(e)); }, { passive: false });
    view.addEventListener('pointerdown', e => { view.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, local(e)); pinch = 0; view.classList.add('grab'); });
    view.addEventListener('pointermove', e => {
      const prev = ptrs.get(e.pointerId); if(!prev) return;
      const cur = local(e); ptrs.set(e.pointerId, cur);
      if(ptrs.size === 1){ goal.x += cur[0] - prev[0]; goal.y += cur[1] - prev[1]; clamp(); run(); }
      else {
        const [a, b] = [...ptrs.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if(pinch) at(d / pinch, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
        pinch = d;
      }
    });
    const up = e => { ptrs.delete(e.pointerId); pinch = 0; if(!ptrs.size) view.classList.remove('grab'); };
    view.addEventListener('pointerup', up); view.addEventListener('pointercancel', up);
    view.addEventListener('dblclick', e => { if(goal.s > 1.05) api.reset(); else at(2.6, ...local(e)); });
    const api = {
      by: f => at(f, view.clientWidth / 2, view.clientHeight / 2),
      reset: instant => { goal.s = 1; goal.x = goal.y = 0; if(instant){ Object.assign(now, goal); paint(); } else run(); },
      state: () => Object.assign({}, now)
    };
    M.zoomer = api;
    return api;
  },

  init(){
    document.getElementById('tolBtn').onclick = () => M.open();
    document.getElementById('drawBtn').onclick = () => M.drawings();
  }
};
const X = '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>';
})();
