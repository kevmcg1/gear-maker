"use strict";
/* Gear Maker — tooth profile files (DXF, SVG) and the inspection numbers a machinist measures with calipers, a micrometer and pins.
   Everything is true size, in millimeters inside the files. The sheet text shows inches first with millimeters in parentheses. */
(function(){
const U = GW.U, rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
const INVOLUTE = new Set(['spur', 'helical', 'herring', 'wormwheel', 'crowned', 'asym', 'novikov']);

const Sheet = GW.Sheet = {
  /* the tooth outline of one gear, true size, closed, as [[x, y], ...]; null if this type has no involute outline */
  outline(g, N){
    if(!INVOLUTE.has(g.type) && g.type !== 'spur') return null;
    const args = Object.assign({}, GW.Build.toothArgs(g), { N: N || 24 });
    const pr = GW.Prof.involute(args);
    return { pts: pr.pts.map(p => [p.x, p.y]), info: pr.info };
  },

  /* the numbers an inspector checks. All lengths in mm. Straight external involute teeth are exact; helical gears use the transverse section. */
  inspect(g){
    const al = rad(g.pa), m = g.m, z = g.z, x = g.x || 0, beta = rad(GW.Calc.helixOf(g) || 0);
    const alt = beta ? Math.atan(Math.tan(al) / Math.cos(beta)) : al;                // transverse pressure angle
    const mt = m, d = mt * z, db = d * Math.cos(alt), ra = d / 2 + mt * (g.ha + x), da = 2 * ra, rf = d / 2 - mt * (g.hf - x);
    const inv = a => Math.tan(a) - a;
    const out = { d, db, da, df: 2 * rf, pb: Math.PI * mt * Math.cos(alt), alt: deg(alt), z, m: mt, x };
    // tooth thickness at the pitch circle (arc), less backlash allowance
    const sArc = mt * (Math.PI / 2 + 2 * x * Math.tan(alt)) - (g.backlash || 0) / 2;
    out.sArc = sArc;
    out.sChord = d * Math.sin(sArc / d);
    out.hChord = mt * g.ha + (d / 2) * (1 - Math.cos(sArc / d));                      // chordal addendum measured to the tip
    // span over k teeth (base tangent length): choose k so the caliper touches the flank between root and tip
    let best = null;
    for(let k = 2; k <= Math.floor(z / 2) + 1; k++){
      const W = mt * Math.cos(alt) * (Math.PI * (k - 0.5) + z * inv(alt)) + 2 * x * mt * Math.sin(alt) - (g.backlash || 0) * Math.cos(alt) / 2;
      const rc = Math.sqrt(db * db / 4 + (W / 2) * (W / 2));
      if(rc > rf + 0.1 * mt && rc < ra - 0.1 * mt){ const dev = Math.abs(rc - d / 2); if(!best || dev < best.dev) best = { k, W, rc, dev }; }
    }
    if(best) out.span = best;
    // measurement over pins (balls) in opposite gaps: pin touches both flanks at the pitch circle
    const dp = 1.728 * mt;                                                              // standard pin for 20 degree teeth
    const ip = inv(alt) + dp / db - (Math.PI / 2 - 2 * x * Math.tan(alt) + (g.backlash || 0) / (2 * mt)) / z;
    const phi = U.invInv(Math.max(ip, 0));
    const dM = db / Math.cos(phi);
    out.pin = { d: dp, over: z % 2 === 0 ? dM + dp : dM * Math.cos(Math.PI / 2 / z) + dp, even: z % 2 === 0 };
    out.outsideD = da;
    out.baseTol = GW.Machining ? GW.Machining.limits(g) : null;
    return out;
  },

  /* ------------------------------------------------------------------ DXF (R12 ASCII, mm). Polyline for the tooth outline, circles for pitch / root / tip / bore */
  dxf(g){
    const o = Sheet.outline(g, 28); if(!o) return null;
    const L = [], add = (...a) => a.forEach(v => L.push(String(v)));
    const i = o.info, fx = v => (+v.toFixed(5)).toString();
    add(0, 'SECTION', 2, 'HEADER', 9, '$ACADVER', 1, 'AC1009', 9, '$INSUNITS', 70, 4, 0, 'ENDSEC');
    add(0, 'SECTION', 2, 'TABLES', 0, 'TABLE', 2, 'LAYER', 70, 5);
    [['PROFILE', 7], ['PITCH', 3], ['ROOT', 1], ['TIP', 5], ['BORE', 2]].forEach(l => add(0, 'LAYER', 2, l[0], 70, 0, 62, l[1], 6, 'CONTINUOUS'));
    add(0, 'ENDTAB', 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
    add(0, 'POLYLINE', 8, 'PROFILE', 66, 1, 70, 1);
    o.pts.forEach(p => add(0, 'VERTEX', 8, 'PROFILE', 10, fx(p[0]), 20, fx(p[1]), 30, 0));
    add(0, 'SEQEND', 8, 'PROFILE');
    const circ = (layer, r) => { if(r > 0) add(0, 'CIRCLE', 8, layer, 10, 0, 20, 0, 30, 0, 40, fx(r)); };
    circ('PITCH', g.m * g.z / 2); circ('ROOT', i.rf); circ('TIP', i.ra); circ('BORE', (g.bore || 0) / 2);
    add(0, 'ENDSEC', 0, 'EOF');
    return L.join('\n') + '\n';
  },

  /* ------------------------------------------------------------------ SVG, true size: 1 user unit = 1 mm, width / height in mm so it prints at 1:1 */
  svg(g){
    const o = Sheet.outline(g, 28); if(!o) return null;
    const i = o.info, R = i.ra * 1.12, pad = 4, W = 2 * R + 2 * pad, fx = v => (+v.toFixed(4)).toString();
    const path = 'M' + o.pts.map(p => fx(p[0]) + ',' + fx(-p[1])).join('L') + 'Z';
    const c = (r, cls) => r > 0 ? `<circle r="${fx(r)}" class="${cls}"/>` : '';
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${fx(W)}mm" height="${fx(W)}mm" viewBox="${fx(-W / 2)} ${fx(-W / 2)} ${fx(W)} ${fx(W)}">
<style>.p{fill:none;stroke:#000;stroke-width:.15}.a{fill:none;stroke:#2a6bd8;stroke-width:.1;stroke-dasharray:2 .8}.r{fill:none;stroke:#c0392b;stroke-width:.1}.t{fill:none;stroke:#1a9a5a;stroke-width:.1}.b{fill:none;stroke:#000;stroke-width:.15}.x{stroke:#000;stroke-width:.08}</style>
<path d="${path}" class="p"/>${c(g.m * g.z / 2, 'a')}${c(i.rf, 'r')}${c(i.ra, 't')}${c((g.bore || 0) / 2, 'b')}
<path d="M${fx(-3)},0H3M0,-3V3" class="x"/></svg>\n`;
  }
};
})();
