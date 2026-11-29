
/* =====================================================================
   4. PROCEDURAL FURNITURE LIBRARY — design language v2 ("Apple-inspired")
   Local frame: origin = centre of footprint at the item's base,
   width along X, depth along Z, front faces +Z, height along +Y.
   Builders are parametric so resizing rebuilds without distortion.
   One palette (M1–M14), one joinery vocabulary (3 mm shadow gaps, J- and
   vertical finger channels, recessed plinths, floating under-glows) and a
   few shared height datums (0.44 seat · 0.75 table · 0.90 worktop · 2.40).
   ===================================================================== */
/* Size-keyed geometry caches with reference counting: every furniture mesh that uses a cached geometry holds a ref
   (mesh.userData.geoRef); releaseGeo() drops the refs when a node / thumbnail is disposed and unreferenced entries are
   disposed and evicted at the end of the current task (so a rebuild that reuses the same sizes never churns).
   Entries handed out to non-furniture code (avatar) are pinned and never evicted. */
const RB_CACHE = new Map(), CONE_CACHE = new Map(), PROFILE_CACHE = new Map(), GEO_GC = new Set(); let GEO_GC_QUEUED = false;
function geoEntry(map, key, make, pin = false) {
  let e = map.get(key); if (!e) { e = { geo: make(), refs: 0, pinned: false, map, key }; map.set(key, e); }
  if (pin) e.pinned = true; return e;
}
function rbEntry(w, h, d, r) {
  r = Math.max(0.002, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
  const k = [w, h, d, r].map((v) => v.toFixed(4)).join('|');
  return geoEntry(RB_CACHE, k, () => new RoundedBoxGeometry(w, h, d, 2, r));
}
/** Pinned rounded box (for code outside the furniture system, e.g. the avatar). */
function rbGeo(w, h, d, r) { const e = rbEntry(w, h, d, r); e.pinned = true; return e.geo; }
function coneEntry(rt, rb, h) { const k = [rt, rb, h].map((v) => v.toFixed(4)).join('|'); return geoEntry(CONE_CACHE, k, () => new THREE.CylinderGeometry(rt, rb, h, 24, 1, true)); }
function coneGeo(rt, rb, h) { const e = coneEntry(rt, rb, h); e.pinned = true; return e.geo; }
/** Release everything a built furniture group holds: one-off geometries are disposed, cached ones lose a ref. */
function releaseGeo(root) {
  root.traverse((o) => {
    if (o.userData.ownGeo) o.geometry.dispose();
    const e = o.userData.geoRef; if (e) { o.userData.geoRef = null; if (--e.refs <= 0) GEO_GC.add(e); }
  });
  if (GEO_GC.size && !GEO_GC_QUEUED) { GEO_GC_QUEUED = true; queueMicrotask(gcGeo); }
}
function gcGeo() {
  GEO_GC_QUEUED = false;
  for (const e of GEO_GC) if (e.refs <= 0 && !e.pinned && e.map.get(e.key) === e) { e.geo.dispose(); e.map.delete(e.key); }
  GEO_GC.clear();
}
const geoCacheSize = () => RB_CACHE.size + CONE_CACHE.size + PROFILE_CACHE.size;
/** Copy of a geometry with reversed winding + normals (seen from the inside: basins, shade interiors). */
function flippedGeo(g) {
  g = g.clone(); const ix = g.index.array;
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 2]; ix[i + 2] = t; }
  const n = g.attributes.normal.array; for (let i = 0; i < n.length; i++) n[i] = -n[i];
  return g;
}
// shared unit geometries (scaled per mesh, never disposed)
const RING_GEO = new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2);                               // flat ring, faces +Y
const DOME_GEO = new THREE.SphereGeometry(1, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2);                     // upper hemisphere, outward
const DOME_IN_GEO = flippedGeo(DOME_GEO);                                                                  // same, seen from inside
const BOWL_GEO = flippedGeo(new THREE.SphereGeometry(1, 32, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2)); // basin interior
const TUBE_IN_GEO = flippedGeo(new THREE.CylinderGeometry(1, 1, 1, 32, 1, true));                           // inside of a drum shade
const SPOUT_GEO = new THREE.TorusGeometry(0.08, 0.009, 8, 20, Math.PI);                                    // arched kitchen spout
/** Worktop slab with only the front (+Z) edge broken (R0); unit width (scale X), so a run of units reads as one top. */
function edgeProfileEntry(d, t, r) {
  const key = [d, t, r].map((v) => v.toFixed(4)).join('|');
  return geoEntry(PROFILE_CACHE, key, () => {
    const s = new THREE.Shape(), zf = d / 2, zb = -d / 2; r = Math.min(r, t / 2 - 0.0005);
    s.moveTo(zb, 0); s.lineTo(zf - r, 0); s.quadraticCurveTo(zf, 0, zf, r); s.lineTo(zf, t - r); s.quadraticCurveTo(zf, t, zf - r, t); s.lineTo(zb, t); s.lineTo(zb, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments: 3 });
    g.rotateY(-Math.PI / 2); g.translate(0.5, 0, 0); return g;
  });
}

/* ---------- joinery constants (spec §1.2) ---------- */
const G3 = 0.003;     // door / drawer shadow gap
const JCH = 0.020;    // J-channel height (horizontal finger pull)
const VCH = 0.020;    // vertical channel width
const CHD = 0.012;    // channel depth
const R0 = 0.004;     // edge break on visible panels
const TF = 0.018;     // front (door / drawer) thickness
const SHELL_T = 0.018;// carcass wall thickness

class Kit {
  constructor(group, M) { this.g = group; this.M = M; }
  own(geo, mat, x = 0, y = 0, z = 0, parent) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.userData.ownGeo = true; return this._m(m, parent); }
  _m(mesh, parent) { mesh.castShadow = true; mesh.receiveShadow = true; (parent || this.g).add(mesh); return mesh; }
  box(mat, w, h, d, x, y, z, parent) { const m = new THREE.Mesh(UNIT_BOX, mat); m.scale.set(Math.max(w, 0.001), Math.max(h, 0.001), Math.max(d, 0.001)); m.position.set(x, y, z); return this._m(m, parent); }
  rbox(mat, w, h, d, x, y, z, r = 0.03, parent) {
    if (Math.min(w, h, d) < 0.007) return this.box(mat, w, h, d, x, y, z, parent);
    return this.cached(rbEntry(w, h, d, r), mat, x, y, z, 1, 1, 1, parent);
  }
  /** Mesh on a ref-counted cache entry (released by releaseGeo). */
  cached(e, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent) { e.refs++; const m = this.mesh(e.geo, mat, x, y, z, sx, sy, sz, parent); m.userData.geoRef = e; return m; }
  /** R0 edge break: every visible slab, door, carcass and leg. */
  soft(mat, w, h, d, x, y, z, parent) { return this.rbox(mat, w, h, d, x, y, z, R0, parent); }
  cyl(mat, rx, h, x, y, z, rz = rx, parent) { const m = new THREE.Mesh(UNIT_CYL, mat); m.scale.set(rx, Math.max(h, 0.001), rz); m.position.set(x, y, z); return this._m(m, parent); }
  cylZ(mat, r, len, x, y, z, parent) { const m = this.cyl(mat, r, len, x, y, z, r, parent); m.rotation.x = Math.PI / 2; return m; }
  cone(mat, rt, rb, h, x, y, z, parent) { return this.cached(coneEntry(rt, rb, h), mat, x, y, z, 1, 1, 1, parent); }
  /** Shared (cached) geometry with a per-mesh scale. */
  mesh(geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, parent) { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); return this._m(m, parent); }
  /* ---------- palette (spec §1.1). Materials are tagged with their code for the A7 audit. ---------- */
  _p(code, m) { if (!m.userData.pal) m.userData.pal = code; return m; }
  get white() { return this._p('M1', this.M.pal('M1')); }      // M1 matte white lacquer
  get oak() { return this._p('M2', this.M.pal('M2')); }           // M2 light oak
  get wool() { return this._p('M3', this.M.pal('M3')); }        // M3 warm grey wool
  get alu() { return this._p('M4', this.M.pal('M4')); }              // M4 silver aluminium
  get spaceGrey() { return this._p('M5', this.M.pal('M5')); } // M5 space grey aluminium
  get cement() { return this._p('M6', this.M.pal('M6')); }      // M6 microcement
  get quartz() { return this._p('M7', this.M.pal('M7')); }             // M7 white quartz
  get blackGlass() { const m = this.M.std('#0d0f12', 0.18, 0.3); if (!m.userData.envFactor) this.M.envScaled(m, 0.25); return this._p('M8', m); } // M8 black glass (R2.5: softer, lower env)
  get ceramic() { return this._p('M9', this.M.pal('M9')); }    // M9 sanitary ceramic
  get clearGlass() { return this._p('M10', this.M.furniture('glass', '#cfe3ee')); }  // M10 clear glass
  get mirror() { return this._p('M11', this.M.furniture('mirror', '#e9eff3')); }     // M11 mirror
  get groove() { return this._p('M12', this.M.std('#1e1d1b', 0.9)); }               // M12 shadow
  get linen() { return this._p('M13', this.M.pal('M13')); }      // M13 bedding linen
  get sand() { return this._p('M13', this.M.pal('M13s')); }       // M13 sand throw
  get glow() { return this._p('M14', this.M.emissive()); }                          // M14 light emitter
  /** Spec'd tonal variant of a palette family (e.g. duvet, basin steel, hob rings) or 'C' = curated contents. */
  tone(hex, code, rough = 0.9, metal = 0, preset) { return this._p(code, preset ? this.M.furniture(preset, hex) : this.M.std(hex, rough, metal)); }
}
const HIDDEN_MAT = new THREE.MeshBasicMaterial({ visible: false });
/** Rounded rectangle with soft, continuous-looking corners (longer bezier transition than a circular arc). */
function softRect(w, d, r) {
  r = Math.max(0.001, Math.min(r, w / 2 - 0.001, d / 2 - 0.001)); const k = Math.min(r * 1.28, w / 2 - 0.001, d / 2 - 0.001), c = 0.64;
  const x0 = -w / 2, x1 = w / 2, y0 = -d / 2, y1 = d / 2, s = new THREE.Shape();
  s.moveTo(x0 + k, y0); s.lineTo(x1 - k, y0); s.bezierCurveTo(x1 - k + k * c, y0, x1, y0 + k - k * c, x1, y0 + k);
  s.lineTo(x1, y1 - k); s.bezierCurveTo(x1, y1 - k + k * c, x1 - k + k * c, y1, x1 - k, y1);
  s.lineTo(x0 + k, y1); s.bezierCurveTo(x0 + k - k * c, y1, x0, y1 - k + k * c, x0, y1 - k);
  s.lineTo(x0, y0 + k); s.bezierCurveTo(x0, y0 + k - k * c, x0 + k - k * c, y0, x0 + k, y0);
  return s;
}
function arcPts(cz, cy, rad, a0, a1, n = 14) { const out = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); out.push([cz + Math.cos(a) * rad, cy + Math.sin(a) * rad]); } return out; }

/* =====================================================================
   Shared construction helpers
   ===================================================================== */
/** L0 legs: M4 round tube (round=true, s = Ø) or square section with R0; never more than 4. */
function legs4(k, mat, w, d, h, inset = 0.08, s = 0.04, round = false) {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset);
    if (round) k.cyl(mat, s / 2, h, x, h / 2, z); else k.soft(mat, s, h, s, x, h / 2, z);
  }
}
/** P0: recessed Space-Grey plinth (h 0.10, 0.02 in from the sides); zb/zf = its back / front faces. */
function plinth(k, w, zb, zf, h = 0.10, x = 0) {
  const m = k.soft(k.spaceGrey, w - 0.04, h, zf - zb, x, h / 2, (zb + zf) / 2); m.userData.plinth = true; return m;
}
/** F0: hidden LED under-glow under a wall-floating piece (bench strip: 0.82 w × 0.008 × 0.016, 0.06 off the wall). */
function underGlow(k, w, y0, zWall, x = 0) {
  const g = k.box(k.glow, w * 0.82, 0.008, 0.016, x, y0 - 0.004, zWall + 0.06); g.castShadow = false; g.userData.glow = true; return g;
}
/** Underside height of a floating piece: the spec'd datum, unless the item is too short to keep a ≥ 0.12 body. */
const floatY = (h, F, minBody = 0.12) => Math.min(F, Math.max(0.02, h - minBody));
/** Monolithic carcass: one hollow, edge-broken tube (walls SHELL_T) open at the front so the fronts sit in a pocket
    and read as 3 mm shadow lines against the carcass top / sides / bottom. open=true → U-section (top hidden under a slab). */
function shell(k, mat, w, d, y0, y1, { x = 0, z = 0, c = SHELL_T, open = false } = {}) {
  const H = y1 - y0, b = 0.003; let s;
  if (!open) {
    s = softRect(w - 2 * b, H - 2 * b, R0); const hw = w / 2 - c + b, hh = H / 2 - c + b, p = new THREE.Path();
    p.moveTo(-hw, -hh); p.lineTo(-hw, hh); p.lineTo(hw, hh); p.lineTo(hw, -hh); p.lineTo(-hw, -hh); s.holes.push(p);
  } else {
    const X = w / 2 - b, Y = H / 2 - b, ix = w / 2 - c + b, iy = -H / 2 + c - b, q = R0;
    s = new THREE.Shape(); s.moveTo(-X, Y); s.lineTo(-X, -Y + q); s.quadraticCurveTo(-X, -Y, -X + q, -Y); s.lineTo(X - q, -Y); s.quadraticCurveTo(X, -Y, X, -Y + q);
    s.lineTo(X, Y); s.lineTo(ix, Y); s.lineTo(ix, iy); s.lineTo(-ix, iy); s.lineTo(-ix, Y); s.lineTo(-X, Y);
  }
  const geo = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelSize: b, bevelThickness: b, bevelSegments: 1, curveSegments: 2 });
  geo.translate(x, y0 + H / 2, z - d / 2 + b); k.own(geo, mat);
  const bh = open ? H - c : H - 2 * c; k.box(mat, w - 2 * c, bh, c, x, y0 + c + bh / 2, z - d / 2 + c / 2); // back panel
  return { xa: x - w / 2 + c, xb: x + w / 2 - c, ya: y0 + c, yb: y1 - c, zf: z + d / 2 };
}
/** Overlay carcass (kitchen run, full-height joinery): solid body recessed behind TF fronts. */
function body(k, mat, w, d, y0, y1, x = 0) {
  const db = d - TF - 0.002; return k.soft(mat, w, y1 - y0, db, x, (y0 + y1) / 2, -d / 2 + db / 2);
}
/** M7 quartz worktop, top surface at h (D4 = 0.90 by default). */
function worktop(k, w, d, h, t = 0.02, x = 0) { const m = k.cached(edgeProfileEntry(d, t, R0), k.quartz, x, h - t, 0, w, 1, 1); m.userData.quartz = true; return m; }
/** Horizontal slab with continuous plan corners (softRect + extrusion), top surface at yTop. Grain runs along X. */
function slab(k, mat, w, d, t, r, yTop, x = 0, z = 0) {
  const g = new THREE.ExtrudeGeometry(softRect(w, d, r), { depth: t, bevelEnabled: false, curveSegments: 10 });
  g.rotateX(-Math.PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i); uv.setX(i, uv.getY(i)); uv.setY(i, u); }
  return k.own(g, mat, x, yTop - t, z);
}
/** Frameless mirror (softRect r, extruded t, faces +Z, back face at zb) + M14 halo plane `halo` larger each side, `behind` behind it. */
function mirrorPanel(k, mat, w, h, r, yc, zb, halo = 0.012, behind = 0.01, t = 0.006, x = 0) {
  const g = new THREE.ExtrudeGeometry(softRect(w, h, r), { depth: t, bevelEnabled: false, curveSegments: 10 });
  k.own(g, mat, x, yc, zb);
  const hg = new THREE.ShapeGeometry(softRect(w + 2 * halo, h + 2 * halo, r + halo), 10);
  const m = k.own(hg, k.glow, x, yc, zb - behind); m.castShadow = false; m.userData.glow = true;
}
/**
 * Handle-less front bank (H0 + G3). Region [xa, xb] × [ya, yb] on the plane z = zf (dir = +1 faces +Z, -1 faces -Z).
 * `edge` = perimeter shadow gaps [left, right, bottom, top]. Fronts are separated by 3 mm gaps; an M12 backer behind the
 * bank makes every gap read as a shadow line. pull per bank or per row:
 *   'J'   — 0.020 × 0.012 J-channel along the top of each front (finger pull under the top / worktop)
 *   'V'   — 0.020 × 0.012 vertical channel: between the two doors of each pair, or on the leading (right) edge of a single door
 *   'bar' — oven / microwave: recessed J-style slot with a slim M4 bar (0.012 × 0.012)
 *   null  — plain front
 * rows: count, or [{ h (null = share the rest), mat, pull, cols }] listed bottom → top.
 */
function fronts(k, P, o) {
  const { xa, xb, ya, yb, zf, dir = 1, t = TF } = o; const [el, er, eb, et] = o.edge ?? [G3, G3, G3, G3];
  const x0 = xa + el, x1 = xb - er, y0 = ya + eb, y1 = yb - et;
  const rows = Array.isArray(o.rows) ? o.rows : Array.from({ length: o.rows || 1 }, () => ({}));
  const avail = y1 - y0 - G3 * (rows.length - 1), free = rows.filter((r) => r.h == null).length;
  let fixed = rows.reduce((a, r) => a + (r.h ?? 0), 0); const sc = free && fixed > avail * 0.85 ? (avail * 0.85) / fixed : !free && fixed > avail ? avail / fixed : 1; fixed *= sc;
  const rest = free ? (avail - fixed) / free : 0;
  const bk = k.box(k.groove, xb - xa, yb - ya, 0.002, (xa + xb) / 2, (ya + yb) / 2, zf - dir * (t + 0.001)); bk.userData.backer = true;
  const zc = (depth) => zf - dir * depth; // z of a plane `depth` behind the front plane
  let y = y0;
  for (const row of rows) {
    const rh = row.h != null ? row.h * sc : rest, pull = row.pull !== undefined ? row.pull : (o.pull ?? 'J'), mat = row.mat ?? P, n = row.cols ?? o.cols ?? 1;
    // V: channel between the doors of each pair; an odd last door takes its channel on its inner edge (R2.6), so no
    // 20 mm channel ever sits on an exposed outer edge. A lone door gets an integrated channel behind a 10 mm lip.
    const seps = []; for (let i = 0; i < n - 1; i++) seps.push(pull === 'V' && (i % 2 === 0 || (n % 2 === 1 && i === n - 2)) ? VCH : G3);
    const lone = pull === 'V' && n === 1, cw = (x1 - x0 - seps.reduce((a, b) => a + b, 0)) / n;
    const vchan = (cx, w) => { const c = k.box(k.groove, w, rh, t - CHD, cx, y + rh / 2, zc(CHD + (t - CHD) / 2)); c.userData.chan = 'V'; };
    let x = x0;
    for (let i = 0; i < n; i++) {
      const cx = x + cw / 2, slot = pull === 'J' || pull === 'bar' ? Math.min(JCH, rh * 0.4) : 0, ph = rh - slot;
      if (lone) { // door | channel | 10 mm lip — the channel reads as a groove inside the door, not an open edge
        const lip = 0.01, mw = cw - VCH - lip, f = k.soft(mat, mw, rh, t, x + mw / 2, y + rh / 2, zc(t / 2)); f.userData.front = [x, x + cw, y, y + rh];
        vchan(x + mw + VCH / 2, VCH); k.soft(mat, lip, rh, t, x + cw - lip / 2, y + rh / 2, zc(t / 2)); x += cw; continue;
      }
      const f = k.soft(mat, cw, ph, t, cx, y + ph / 2, zc(t / 2)); f.userData.front = [x, x + cw, y, y + rh];
      if (slot) {
        const c = k.box(k.groove, cw, slot, t - CHD, cx, y + rh - slot / 2, zc(CHD + (t - CHD) / 2)); c.userData.chan = pull === 'J' ? 'J' : 'bar';
        if (pull === 'bar') k.box(k.alu, cw * 0.72, 0.012, 0.012, cx, y + rh - slot / 2, zc(0.002 + 0.006));
      }
      if (i < n - 1 && seps[i] === VCH) vchan(x + cw + VCH / 2, VCH);
      x += cw + (seps[i] ?? 0);
    }
    y += rh + G3;
  }
}
/** Doors (vertical channels by default) / drawers (J-channels by default) — both handle-less. */
function doorFronts(k, P, o) { return fronts(k, P, { pull: 'V', ...o }); }
function drawerRows(k, P, o) { return fronts(k, P, { pull: 'J', ...o }); }
/** Elliptical slab (extruded), optional elliptical hole; faces up, top at yTop. */
function ellipseSlab(k, mat, rx, rz, t, yTop, z = 0, hole = 0) {
  const s = new THREE.Shape(); s.absellipse(0, 0, rx, rz, 0, Math.PI * 2, false);
  if (hole) { const p = new THREE.Path(); p.absellipse(0, 0, rx * hole, rz * hole, 0, Math.PI * 2, true); s.holes.push(p); }
  const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 28 }); g.rotateX(-Math.PI / 2);
  return k.own(g, mat, 0, yTop - t, z);
}

/* =====================================================================
   Builders
   ===================================================================== */
const B = {
  /** Monolithic low sofa: recessed plinth → upholstered tub → arms → back → seat & back cushions. No legs. */
  sofa(k, { w, d, h, P }, seats) {
    const s = Math.min(1, h / 0.8), pl = 0.06 * s, tubT = 0.36 * s, armT = 0.56 * s, seatT = 0.44 * s, armW = Math.min(0.16, w * 0.18), backD = Math.min(0.18, d * 0.25);
    plinth(k, w - 0.06, -d / 2 + 0.05, d / 2 - 0.05, pl);
    k.rbox(P, w, tubT - pl, d, 0, pl + (tubT - pl) / 2, 0, 0.05);
    for (const sx of [-1, 1]) k.rbox(P, armW, armT - pl, d, sx * (w / 2 - armW / 2), pl + (armT - pl) / 2, 0, 0.06);
    k.rbox(P, w, h - pl, backD, 0, pl + (h - pl) / 2, -d / 2 + backD / 2, 0.06);
    const iw = w - 2 * armW, cw = (iw - (seats - 1) * G3) / seats, cd = d - backD - 0.01, ch = 0.12 * s, bh = Math.min(0.36 * s, h - seatT);
    for (let i = 0; i < seats; i++) {
      const x = -iw / 2 + cw / 2 + i * (cw + G3);
      k.rbox(P, cw, ch, cd, x, seatT - ch / 2, -d / 2 + backD + cd / 2, 0.04);
      if (bh > 0.06) { const bc = k.rbox(P, cw, bh, 0.14, x, seatT + bh / 2, -d / 2 + backD + 0.07, 0.05); bc.rotation.x = -0.13; }
    }
  },
  /** L-shaped sofa: same detailing, chaise on the right, one (left) arm. */
  sofaL(k, { w, d, h, P }) {
    const s = Math.min(1, h / 0.8), pl = 0.06 * s, tubT = 0.36 * s, armT = 0.56 * s, seatT = 0.44 * s, armW = 0.16, backD = 0.18;
    const md = Math.min(0.95, d * 0.6), cw = Math.min(0.95, w * 0.38), ch = 0.12 * s, bh = Math.min(0.36 * s, h - seatT);
    plinth(k, w - 0.06, -d / 2 + 0.05, -d / 2 + md - 0.05, pl); plinth(k, cw - 0.06, -d / 2 + 0.05, d / 2 - 0.05, pl, w / 2 - cw / 2);
    k.rbox(P, w, tubT - pl, md, 0, pl + (tubT - pl) / 2, -d / 2 + md / 2, 0.05);
    k.rbox(P, cw, tubT - pl, d, w / 2 - cw / 2, pl + (tubT - pl) / 2, 0, 0.05);
    k.rbox(P, armW, armT - pl, md, -w / 2 + armW / 2, pl + (armT - pl) / 2, -d / 2 + md / 2, 0.06);
    k.rbox(P, w, h - pl, backD, 0, pl + (h - pl) / 2, -d / 2 + backD / 2, 0.06);
    const iw = w - armW - cw, n = Math.max(1, Math.round(iw / 0.7)), sw = (iw - n * G3) / n;
    const back = (x, bw) => { if (bh > 0.06) { const bc = k.rbox(P, bw, bh, 0.14, x, seatT + bh / 2, -d / 2 + backD + 0.07, 0.05); bc.rotation.x = -0.13; } };
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + armW + sw / 2 + i * (sw + G3);
      k.rbox(P, sw, ch, md - backD - 0.01, x, seatT - ch / 2, -d / 2 + backD + (md - backD - 0.01) / 2, 0.04); back(x, sw);
    }
    k.rbox(P, cw, ch, d - backD - 0.01, w / 2 - cw / 2, seatT - ch / 2, -d / 2 + backD + (d - backD - 0.01) / 2, 0.04); back(w / 2 - cw / 2, cw);
  },
  /** Oak bridge: softRect top (r 0.05, 30 mm) on two full-depth oak panel legs inset 0.12 from the ends. */
  coffeeTable(k, { w, d, h, P }) {
    const t = 0.03, lt = 0.03, lh = h - t; slab(k, P, w, d, t, 0.05, h);
    for (const sx of [-1, 1]) k.soft(P, lt, lh, Math.max(0.05, d - 0.1), sx * (w / 2 - Math.min(0.12, w * 0.15) - lt / 2), lh / 2, 0);
  },
  /** Wall-floating media unit: body 0.18 → 0.50, drawers with J-channel, under-glow. */
  tvConsole(k, { w, d, h, P }) {
    const y0 = floatY(h, 0.18), r = shell(k, P, w, d, y0, h);
    drawerRows(k, P, { ...r, cols: Math.max(1, Math.round(w / 0.6)) }); underGlow(k, w, y0, -d / 2);
  },
  /** Space-Grey shell, black-glass face inset 6 mm, single bent aluminium foot. */
  tv(k, { w, d, h, P }) {
    const sh = 0.008, nh = 0.07, y0 = sh + nh, ph = Math.max(0.1, h - y0), pt = 0.025, pz = -0.02, b = 0.006, yc = y0 + ph / 2, zf = pz + pt / 2;
    k.soft(P, w, ph, pt - 0.002, 0, yc, pz - 0.001);                                   // shell, front 2 mm behind the bezel face
    for (const sy of [-1, 1]) k.box(P, w - 0.002, b, 0.002, 0, yc + sy * (ph / 2 - b / 2 - 0.001), zf - 0.001); // 6 mm bezel
    for (const sx of [-1, 1]) k.box(P, b, ph - 2 * b - 0.002, 0.002, sx * (w / 2 - b / 2 - 0.001), yc, zf - 0.001);
    const scr = k.box(k.blackGlass, w - 2 * b - 0.002, ph - 2 * b - 0.002, 0.001, 0, yc, zf - 0.0015); scr.castShadow = false; // glass inset 1 mm
    k.soft(k.alu, Math.min(0.32, w * 0.6), sh, Math.min(0.18, d), 0, sh / 2, 0);
    k.soft(k.alu, 0.05, nh, 0.012, 0, sh + nh / 2, pz);                                // neck 0.07, under the panel
  },
  sideTable(k, { w, d, h, P }) {
    const t = 0.025; k.cyl(P, w / 2, t, 0, h - t / 2, 0, d / 2);
    k.cyl(k.alu, 0.015, h - t - 0.008, 0, 0.008 + (h - t - 0.008) / 2, 0); k.cyl(k.alu, w * 0.3, 0.008, 0, 0.004, 0, d * 0.3);
  },
  /** White open shelving, 20 mm panels, shelves every 0.36 from the top; curated tonal books with ≥ 30 % breathing room. */
  bookshelf(k, { w, d, h, P }) {
    const t = 0.02, iw = w - 2 * t;
    for (const sx of [-1, 1]) k.soft(P, t, h, d, sx * (w / 2 - t / 2), h / 2, 0);
    k.soft(P, iw, t, d, 0, h - t / 2, 0); k.box(P, iw, h - 2 * t, 0.008, 0, h / 2, -d / 2 + 0.004);
    const ys = [h - t / 2]; for (let y = h - t / 2 - 0.36; y > 0.12; y -= 0.36) ys.push(y);
    ys.push(t / 2); if (ys[ys.length - 2] - t / 2 < 0.12) ys.splice(ys.length - 2, 1);
    for (const y of ys.slice(1)) k.soft(P, iw, t, d - 0.01, 0, y, 0.005);
    const tones = ['#f2f0ea', '#cfc3ae', '#8e8a84'].map((c) => k.tone(c, 'C', 0.85)), r = mulberry32(11);
    for (let i = 0; i < ys.length - 1; i++) {
      const top = ys[i] - t / 2, bot = ys[i + 1] + t / 2, ch = top - bot; if (ch < 0.12) continue;
      if (i === 1 && iw > 0.4) { // one compartment holds a single low stack — more air
        let sy = bot; for (let j = 0; j < 3; j++) { const bh = 0.03 + r() * 0.015; k.box(tones[(i + j) % 3], iw * 0.34 - j * 0.01, bh, d * 0.62, -iw / 2 + iw * 0.2, sy + bh / 2, 0.01); sy += bh; }
        continue;
      }
      const fill = iw * (0.32 + r() * 0.26), left = r() < 0.5, mat = tones[i % 3];
      let x = left ? -iw / 2 + 0.01 : iw / 2 - 0.01 - fill; const end = x + fill;
      while (x < end - 0.02) {
        const bw = 0.022 + r() * 0.016, bh = Math.min(ch - 0.03, 0.2 + r() * 0.07);
        k.box(mat, bw, bh, d * 0.7, x + bw / 2, bot + bh / 2, 0.0); x += bw + 0.002;
      }
    }
  },
  /** Floor-standing cupboard: P0 plinth, monolithic shell, flush doors with J-channel under the top. */
  storageCabinet(k, { w, d, h, P }) {
    const ph = Math.min(0.10, h * 0.15); plinth(k, w, -d / 2, d / 2 - 0.06, ph);
    const r = shell(k, P, w, d, ph, h); doorFronts(k, P, { ...r, cols: Math.max(1, Math.round(w / 0.45)), pull: 'J' });
  },
  /** softRect oak top (r 0.05, 30 mm) at D3, four 40 mm oak legs inset 0.10, hidden apron set back 0.08. */
  diningTable(k, { w, d, h, P }) {
    const t = 0.03, lh = h - t; slab(k, P, w, d, t, 0.05, h);
    legs4(k, P, w, d, lh, 0.1, 0.04); k.soft(P, w - 0.16, 0.06, d - 0.16, 0, lh - 0.03, 0);
  },
  /** Oak frame (M2) + wool pads (M3). */
  diningChair(k, { w, d, h, P }) {
    const S = k.oak, sh = Math.min(0.44, h * 0.55), pt = 0.05, lw = 0.03, ix = w / 2 - 0.035, iz = d / 2 - 0.035;
    k.rbox(P, w, pt, d - 0.01, 0, sh - pt / 2, 0.005, 0.02);
    k.soft(S, w - 0.07, 0.04, d - 0.07, 0, sh - pt - 0.02, 0);
    for (const sx of [-1, 1]) {
      k.soft(S, lw, sh - pt, lw, sx * ix, (sh - pt) / 2, iz);
      k.soft(S, lw, h - 0.04, lw, sx * ix, (h - 0.04) / 2, -iz); // rear leg rises into the back post
    }
    const bh = Math.min(0.22, h - sh - 0.05), a = 0.06, top = (bh / 2) * Math.cos(a) + 0.025 * Math.sin(a); // rotated pad's highest point
    const bp = k.rbox(P, w - 0.02, bh, 0.05, 0, h - top, -iz + 0.04, 0.03); bp.rotation.x = -a;
  },
  /** Wall-floating sideboard: underside 0.18, doors with J-channel, under-glow. */
  sideboard(k, { w, d, h, P }) {
    const y0 = floatY(h, 0.18), r = shell(k, P, w, d, y0, h);
    doorFronts(k, P, { ...r, cols: Math.max(1, Math.round(w / 0.45)), pull: 'J' }); underGlow(k, w, y0, -d / 2);
  },
  /** Floating platform bed: recessed plinth → upholstered base → headboard → mattress, duvet, sand throw, pillows. */
  bed(k, { w, d, h, P }) {
    const s = Math.min(1, h / 0.9), hb = 0.08, pl = 0.08 * s, bt = 0.30 * s, mt = 0.52 * s, bd = d - hb, bz = -d / 2 + hb + bd / 2;
    plinth(k, w - 0.2, bz - bd / 2 + 0.12, bz + bd / 2 - 0.12, pl);
    k.rbox(P, w, bt - pl, bd, 0, pl + (bt - pl) / 2, bz, 0.03);
    k.rbox(P, w, h - pl, hb, 0, pl + (h - pl) / 2, -d / 2 + hb / 2, 0.05);
    const mw = w - 0.04, md = bd - 0.03, mz = -d / 2 + hb + 0.01 + md / 2, foot = mz + md / 2;
    k.rbox(k.linen, mw, mt - bt, md, 0, (bt + mt) / 2, mz, 0.05);
    const L = md * 0.6, duvet = k.tone('#e4e2dd', 'M13', 0.95, 0, 'fabric');
    k.rbox(duvet, mw, 0.14 * s, L + 0.01, 0, mt + 0.03 - 0.07 * s, foot - L / 2 + 0.005, 0.04);
    const dw = mw, tl = Math.min(0.30, L * 0.5), tz = foot - tl / 2 - 0.1, tt = mt + 0.03 + 0.02; // sand throw drapes over the duvet
    k.rbox(k.sand, dw, 0.02, tl, 0, tt - 0.01, tz, 0.008);
    for (const sx of [-1, 1]) {
      const xe = sx * (dw / 2 + 0.004);                                                            // hugs the duvet edge; fold (r 0.012) stays inside the bed footprint
      k.cyl(k.sand, 0.012, tl, xe, tt - 0.012, tz, 0.012).rotation.x = Math.PI / 2;                // rounded fold along the edge
      k.rbox(k.sand, 0.008, 0.17 * s, tl - 0.01, xe, tt - 0.012 - 0.085 * s, tz, 0.004);         // soft drop
    }
    const n = w > 1.25 ? 2 : 1, pw = (mw - 0.06) / n;
    for (let i = 0; i < n; i++) k.rbox(k.linen, pw - 0.04, 0.12, 0.36, -mw / 2 + 0.03 + pw * (i + 0.5), mt + 0.055, -d / 2 + hb + 0.22, 0.06);
  },
  /** Full-height (D5 2.40) wardrobe: P0 plinth, overlay doors G3, vertical channel at each pair's meeting edge. */
  wardrobe(k, { w, d, h, P }) {
    const ph = Math.min(0.10, h * 0.1); plinth(k, w, -d / 2, d / 2 - 0.06, ph); body(k, P, w, d, ph, h);
    doorFronts(k, P, { xa: -w / 2, xb: w / 2, ya: ph, yb: h, zf: d / 2, cols: Math.max(1, Math.round(w / 0.5)), edge: [G3 / 2, G3 / 2, 0, 0] });
  },
  /** Wall-floating oak box: underside 0.25, top 0.45, one drawer with J-channel, under-glow. */
  bedsideTable(k, { w, d, h, P }) {
    const y0 = floatY(h, 0.25), r = shell(k, P, w, d, y0, h); drawerRows(k, P, r); underGlow(k, w, y0, -d / 2);
  },
  /** Oak top (softRect r 0.03, 25 mm); white 3-drawer pedestal on the left; two aluminium tube legs on the right. */
  studyDesk(k, { w, d, h, P }) {
    const t = 0.025, pw = Math.min(0.40, w * 0.4), px = -w / 2 + pw / 2 + 0.01, pd = d - 0.04, ly = h - t;
    slab(k, P, w, d, t, 0.03, h);
    const r = shell(k, k.white, pw, pd, 0, ly, { x: px }); drawerRows(k, k.white, { ...r, rows: 3 });
    for (const sz of [-1, 1]) k.cyl(k.alu, 0.015, ly, w / 2 - 0.06, ly / 2, sz * (d / 2 - 0.06));
    const mx0 = px + pw / 2 + 0.01, mx1 = w / 2 - 0.08; if (mx1 - mx0 > 0.1) k.soft(k.white, mx1 - mx0, Math.min(0.3, ly * 0.4), 0.012, (mx0 + mx1) / 2, ly - Math.min(0.3, ly * 0.4) / 2, -d / 2 + 0.06);
  },
  /** Wool seat, polished aluminium 5-star base, Space-Grey column and slim arms, dark mesh back. */
  officeChair(k, { w, d, h, P }) {
    const m = Math.min(w, d), st = Math.min(0.44, h * 0.42), sy = st - 0.04, base = new THREE.Group(); k.g.add(base); // seat top at D1
    for (let i = 0; i < 5; i++) {
      const arm = new THREE.Group(); arm.rotation.y = (i * 2 * Math.PI) / 5; base.add(arm);
      k.soft(k.alu, m * 0.44, 0.03, 0.045, m * 0.22, 0.075, 0, arm); k.cyl(k.spaceGrey, 0.022, 0.05, m * 0.42, 0.03, 0, 0.022, arm);
    }
    k.cyl(k.alu, 0.045, 0.04, 0, 0.075, 0); k.cyl(k.spaceGrey, 0.024, sy - 0.135, 0, 0.09 + (sy - 0.135) / 2, 0);
    k.soft(k.spaceGrey, 0.2, 0.03, 0.2, 0, sy - 0.055, 0);
    k.rbox(P, w * 0.8, 0.08, d * 0.78, 0, sy, 0.03, 0.04);
    const mesh = k.tone('#3a3c40', 'MESH', 0.8), bh = Math.max(0.2, h - sy - 0.12);
    k.soft(k.spaceGrey, 0.05, 0.3, 0.02, 0, sy + 0.1, -d * 0.36);
    const bk = k.rbox(mesh, w * 0.74, bh, 0.05, 0, sy + 0.12 + bh / 2, -d * 0.38, 0.04); bk.rotation.x = -0.08;
    for (const s of [-1, 1]) { k.soft(k.spaceGrey, 0.022, 0.2, 0.03, s * w * 0.41, sy + 0.08, 0.0); k.soft(k.spaceGrey, 0.05, 0.02, 0.24, s * w * 0.41, sy + 0.19, 0.02); }
  },
  /** Wall-floating 2 × 3 drawer unit (underside 0.18, top 0.80) + oak top + frameless mirror with halo. */
  dresser(k, { w, d, h, P }) {
    const top = Math.min(0.8, h), ot = 0.02, y0 = floatY(top, 0.18, 0.2);
    const r = shell(k, P, w, d, y0, top - ot); drawerRows(k, P, { ...r, cols: 2, rows: 3 });
    k.soft(k.oak, w, ot, d, 0, top - ot / 2, 0); underGlow(k, w, y0, -d / 2);
    if (h > top + 0.25) { const mh = h - 0.01 - (top + 0.1), mw = Math.min(w - 0.1, w * 0.8); mirrorPanel(k, k.mirror, mw, mh, 0.08, top + 0.1 + mh / 2, -d / 2 + 0.011, 0.01, 0.01); }
  },
  /** Kitchen base (one family): P0 plinth, body to 0.88, 20 mm quartz top at 0.90, J-channel under the quartz, G3 fronts. */
  kitchenBase(k, { w, d, h, P }, opts = {}) {
    const ph = Math.min(0.10, h * 0.12), top = 0.02;
    plinth(k, w, -d / 2, d / 2 - 0.06, ph); if (!opts.noBody) body(k, P, w, d, ph, h - top); worktop(k, w, d, h, top);
    const rows = opts.rows ?? 1;
    fronts(k, P, { xa: -w / 2, xb: w / 2, ya: ph, yb: h - top, zf: d / 2, cols: opts.cols ?? Math.max(1, Math.round(w / 0.45)), rows, pull: 'J', edge: [G3 / 2, G3 / 2, 0, 0] });
    return { ph, top };
  },
  /** Under-mount single bowl (M4 rim + darker steel basin) with a slim Space-Grey pull-down tap. */
  kitchenSink(k, s) {
    const { w, d, h, P } = s, top = 0.02, ph = Math.min(0.10, h * 0.12), y1 = h - top;
    const bw = Math.min(0.56, w - 0.24), bd = Math.min(0.40, d - 0.2), bz = 0.02, bh = Math.min(0.18, (y1 - ph) * 0.5), db = d - TF - 0.002;
    plinth(k, w, -d / 2, d / 2 - 0.06, ph);
    shell(k, P, w, db, ph, y1, { z: -d / 2 + db / 2, open: true }); // one-piece carcass, open at the top for the bowl
    fronts(k, P, { xa: -w / 2, xb: w / 2, ya: ph, yb: y1, zf: d / 2, cols: Math.max(1, Math.round(w / 0.45)), pull: 'J', edge: [G3 / 2, G3 / 2, 0, 0] });
    // one quartz slab with a rectangular cut-out; 2 mm eased edges all round (exact outer size via shrunk outline)
    const e = 0.002, qs = new THREE.Shape(), X = w / 2 - e, Z = d / 2 - e, hx = bw / 2 + e, hz = bd / 2 + e, hole = new THREE.Path();
    qs.moveTo(-X, -Z); qs.lineTo(X, -Z); qs.lineTo(X, Z); qs.lineTo(-X, Z); qs.lineTo(-X, -Z);
    hole.moveTo(-hx, -bz - hz); hole.lineTo(-hx, -bz + hz); hole.lineTo(hx, -bz + hz); hole.lineTo(hx, -bz - hz); hole.lineTo(-hx, -bz - hz); qs.holes.push(hole);
    const qg = new THREE.ExtrudeGeometry(qs, { depth: top - 2 * e, bevelEnabled: true, bevelSize: e, bevelThickness: e, bevelSegments: 1, curveSegments: 1 });
    qg.rotateX(-Math.PI / 2); const q = k.own(qg, k.quartz, 0, y1 + e, 0); q.userData.quartz = true;
    const rim = k.alu, steel = k.tone('#8d9399', 'M4', 0.3, 0.85), wt = 0.004;
    for (const sz of [-1, 1]) k.box(rim, bw, top, 0.003, 0, y1 + top / 2, bz + sz * (bd / 2 - 0.0015));
    for (const sx of [-1, 1]) k.box(rim, 0.003, top, bd - 0.006, sx * (bw / 2 - 0.0015), y1 + top / 2, bz);
    k.box(steel, bw - 0.006, wt, bd - 0.006, 0, y1 - bh + wt / 2, bz);
    for (const sz of [-1, 1]) k.box(steel, bw - 0.006, bh, wt, 0, y1 - bh / 2, bz + sz * (bd / 2 - 0.003 - wt / 2));
    for (const sx of [-1, 1]) k.box(steel, wt, bh, bd - 0.006, sx * (bw / 2 - 0.003 - wt / 2), y1 - bh / 2, bz);
    k.cyl(rim, 0.03, 0.003, 0, y1 - bh + wt + 0.0015, bz);
    const tz = -d / 2 + 0.05, tap = k.spaceGrey;
    k.cyl(tap, 0.011, 0.30, 0, h + 0.15, tz);
    const sp = k.mesh(SPOUT_GEO, tap, 0, h + 0.30, tz + 0.08); sp.rotation.y = Math.PI / 2;
    k.cyl(tap, 0.012, 0.05, 0, h + 0.275, tz + 0.16);
  },
  /** Flush induction (M8, 4 mm proud, faint zone rings) over a built-in oven with a recessed M4 bar. */
  stove(k, s) {
    const { w, d, h, P } = s, top = 0.02, ph = Math.min(0.10, h * 0.12), y1 = h - top;
    plinth(k, w, -d / 2, d / 2 - 0.06, ph); body(k, P, w, d, ph, y1); worktop(k, w, d, h, top);
    const oven = Math.min(0.58, (y1 - ph) * 0.75);
    fronts(k, P, { xa: -w / 2, xb: w / 2, ya: ph, yb: y1, zf: d / 2, rows: [{ pull: 'J' }, { h: oven, mat: k.blackGlass, pull: 'bar' }], edge: [G3 / 2, G3 / 2, 0, 0] });
    const hw = Math.min(w - 0.08, 0.78), hd = d - 0.08; k.box(k.blackGlass, hw, 0.004, hd, 0, h + 0.002, 0);
    const ring = k.tone('#2a2c30', 'M8', 0.3, 0.3);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const r = sz < 0 ? 0.09 : 0.075; const m = k.mesh(RING_GEO, ring, sx * hw * 0.24, h + 0.0045, sz * hd * 0.22, r, 1, r); m.castShadow = false; }
  },
  /** Tall oven housing to 2.40: door / oven (0.85–1.41) / combi-microwave / door, vertical channels, P0 plinth. */
  ovenTower(k, { w, d, h, P }) {
    const ph = Math.min(0.10, h * 0.05); plinth(k, w, -d / 2, d / 2 - 0.06, ph); body(k, P, w, d, ph, h);
    fronts(k, P, {
      xa: -w / 2, xb: w / 2, ya: ph, yb: h, zf: d / 2, edge: [G3 / 2, G3 / 2, 0, 0], pull: 'V',
      rows: [{ h: 0.85 - G3 - ph }, { h: 0.56, mat: k.blackGlass, pull: 'bar' }, { h: 0.36, mat: k.blackGlass, pull: 'bar' }, {}],
    });
  },
  /** Fully integrated fridge column to 2.40: freezer door below 0.80, fridge door above, vertical channels. */
  fridge(k, { w, d, h, P }) {
    const ph = Math.min(0.10, h * 0.05); plinth(k, w, -d / 2, d / 2 - 0.06, ph); body(k, P, w, d, ph, h);
    doorFronts(k, P, { xa: -w / 2, xb: w / 2, ya: ph, yb: h, zf: d / 2, edge: [G3 / 2, G3 / 2, 0, 0], rows: [{ h: Math.min(0.8, h * 0.4) - G3 - ph }, {}] });
  },
  /** Quartz top on white waterfall end panels. */
  countertop(k, { w, d, h, P }) {
    const top = 0.02; worktop(k, w, d, h, top);
    for (const s of [-1, 1]) k.soft(P, 0.03, h - top, d, s * (w / 2 - 0.015), (h - top) / 2, 0);
    k.box(P, w - 0.06, Math.min(0.3, h * 0.35), 0.016, 0, h - top - Math.min(0.3, h * 0.35) / 2, -d / 2 + 0.008);
  },
  /** Island: softRect quartz top (r 0.03) overhanging 0.30 on the seating side; drawers + J-channels on the working side (−Z). */
  kitchenIsland(k, { w, d, h, P }) {
    const ov = Math.min(0.30, d * 0.35), db = d - ov, zc = -d / 2 + db / 2, ph = Math.min(0.10, h * 0.12), top = 0.02, y1 = h - top, bd = db - TF - 0.002;
    const p = k.soft(k.spaceGrey, w - 0.04, ph, db - 0.12, 0, ph / 2, zc); p.userData.plinth = true;
    k.soft(P, w, y1 - ph, bd, 0, (ph + y1) / 2, d / 2 - ov - bd / 2);
    drawerRows(k, P, { xa: -w / 2, xb: w / 2, ya: ph, yb: y1, zf: -d / 2, dir: -1, cols: Math.max(2, Math.round(w / 0.5)), rows: 2, edge: [G3, G3, 0, 0] });
    const q = slab(k, k.quartz, w, d, top, 0.03, h); q.userData.quartz = true;
  },
  /** Wall-hung rimless WC: white concealed-cistern box with aluminium flush plate; cantilevered bowl, seat at 0.42. */
  toilet(k, { w, d, h, P }) {
    const bxD = Math.min(0.20, d * 0.4), bxH = Math.min(0.80, h), st = Math.min(0.42, h * 0.55);
    k.soft(k.white, w, bxH, bxD, 0, bxH / 2, -d / 2 + bxD / 2);
    k.soft(k.alu, Math.min(0.22, w - 0.06), 0.15, 0.006, 0, Math.min(0.65, bxH - 0.1), -d / 2 + bxD + 0.003);
    const L = d - bxD, rx = Math.min(0.18, w * 0.45), rz = L / 2, zc = -d / 2 + bxD + rz;
    ellipseSlab(k, P, rx, rz, 0.12 * (st / 0.42), st - 0.02, zc, 0.7);                       // bowl wall (hollow)
    k.mesh(BOWL_GEO, P, 0, st - 0.02, zc, rx * 0.7 + 0.001, 0.11 * (st / 0.42), rz * 0.7 + 0.001); // bowl interior
    const bb = st - 0.02 - 0.12 * (st / 0.42); k.cyl(P, rx * 0.75, 0.05, 0, bb - 0.02, zc, rz * 0.75); // closed underside
    k.rbox(P, rx * 1.3, 0.12 * (st / 0.42), 0.06, 0, st - 0.09, -d / 2 + bxD + 0.03, 0.03);         // neck to the wall
    ellipseSlab(k, P, rx + 0.004, rz, 0.02, st, zc, 0.68);                          // slim seat
  },
  /** Floating oak vanity (drawer box 0.30 → 0.82, J-channel) with integrated ceramic basin top; wall spout. */
  bathSink(k, { w, d, h, P }) {
    const tt = 0.03, y0 = Math.min(0.30, h * 0.36), y1 = h - tt;
    const r = shell(k, P, w, d, y0, y1, { open: true }); drawerRows(k, P, { ...r, yb: y1 }); underGlow(k, w, y0, -d / 2);
    const bw = Math.min(0.42, w - 0.16), bd = Math.min(0.30, d - 0.14), bz = 0.02;
    const s = softRect(w, d, 0.012), hole = new THREE.Path(); hole.absellipse(0, -bz, bw / 2, bd / 2, 0, Math.PI * 2, true); s.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(s, { depth: tt, bevelEnabled: false, curveSegments: 24 }); g.rotateX(-Math.PI / 2); k.own(g, k.ceramic, 0, y1, 0);
    k.mesh(BOWL_GEO, k.ceramic, 0, h - 0.002, bz, bw / 2 + 0.001, Math.min(0.12, h - y0 - 0.1), bd / 2 + 0.001);
    const sp = k.spaceGrey, sy = h + 0.13;
    k.cylZ(sp, 0.03, 0.008, 0, sy, -d / 2 + 0.004); k.cylZ(sp, 0.01, 0.16, 0, sy, -d / 2 + 0.08);
    k.soft(sp, 0.012, 0.012, 0.05, 0, sy + 0.019, -d / 2 + 0.008 + 0.025); // lever on the plate face, above the spout
  },
  /** Fixed shower parts: flush ceramic floor with linear drain, square rain head on a slim arm, slide rail + thermostat. */
  shower(k, { w, d, h, P }) {
    k.soft(P, w, 0.010, d, 0, 0.005, 0);
    const dl = Math.min(0.70, w - 0.1); k.box(k.alu, dl, 0.004, 0.04, 0, 0.0085, -d / 2 + 0.06); k.box(k.groove, dl - 0.02, 0.001, 0.006, 0, 0.0106, -d / 2 + 0.06);
    const hs = Math.min(0.25, w * 0.5, d * 0.45), hz = -d / 2 + Math.min(0.30, d * 0.45);
    k.soft(k.alu, hs, 0.008, hs, 0, h - 0.05, hz);
    k.soft(k.alu, 0.016, 0.016, hz + d / 2, 0, h - 0.038, (-d / 2 + hz) / 2); k.cylZ(k.alu, 0.025, 0.01, 0, h - 0.038, -d / 2 + 0.005);
    const ry = Math.min(0.95, h * 0.4), rl = Math.min(0.9, h * 0.45), rx = w * 0.28;
    k.cyl(k.alu, 0.006, rl, rx, ry + rl / 2, -d / 2 + 0.035);
    for (const y of [ry + 0.02, ry + rl - 0.02]) k.soft(k.alu, 0.016, 0.016, 0.03, rx, y, -d / 2 + 0.015);
    const hd = k.cyl(k.alu, 0.016, 0.2, rx, ry + rl * 0.72, -d / 2 + 0.06); hd.rotation.x = 0.35;
    k.soft(k.spaceGrey, 0.15, 0.15, 0.01, -w * 0.22, Math.min(1.05, h * 0.5), -d / 2 + 0.005);
    k.cylZ(k.alu, 0.03, 0.02, -w * 0.22, Math.min(1.05, h * 0.5), -d / 2 + 0.02);
  },
  /** Frameless 8 mm glass, single aluminium wall profile, slim floor channel; no top rail. */
  showerScreen(k, { w, d, h, P }) {
    const prof = 0.012, ch = 0.004;
    const g = k.box(P, w - prof, h - ch, 0.008, prof / 2, ch + (h - ch) / 2, 0); g.castShadow = false;
    k.soft(k.alu, prof, h, Math.min(0.025, d), -w / 2 + prof / 2, h / 2, 0); k.box(k.alu, w - prof, ch, Math.min(0.02, d), prof / 2, ch / 2, 0);
  },
  /** White cabinet behind a frameless mirror door (softRect r 0.03) with an M14 halo on the wall. */
  bathCabinet(k, { w, d, h, P }) {
    const mt = 0.006, bd = d - mt; k.soft(P, w - 0.04, h - 0.04, bd, 0, h / 2, -d / 2 + bd / 2);
    mirrorPanel(k, k.mirror, w, h, 0.03, h / 2, d / 2 - mt, 0.01, d - mt - 0.001, mt);
  },
  /** Frameless mirror (softRect r 0.08, 6 mm) floating 20 mm off the wall with an M14 halo behind. */
  mirror(k, { w, d, h, P }) {
    const t = 0.006, zb = -d / 2 + Math.max(0.004, Math.min(0.02, d - t)); mirrorPanel(k, P, w, h, 0.08, h / 2, zb, 0.012, zb + d / 2 - 0.001, t);
  },
  washer(k, { w, d, h, P }, dryer = false) {
    const pr = 0.034, fz = d / 2 - pr; // door ring / glass project 34 mm: body shortened so everything stays inside d
    k.rbox(P, w, h, d - pr, 0, h / 2, -pr / 2, 0.02);
    k.box(k.groove, w - 0.04, G3, 0.004, 0, h - 0.12, fz - 0.0005);
    k.cylZ(k.spaceGrey, 0.028, 0.02, w * 0.28, h - 0.06, fz + 0.01);
    const dr = Math.min(0.19, h * 0.4 - 0.01, w * 0.33) * (dryer ? 0.95 : 1);
    k.cylZ(k.spaceGrey, dr, 0.03, 0, h * 0.42, fz + 0.012);
    k.cylZ(dryer ? k.tone('#565c64', 'M8', 0.18, 0.3) : k.blackGlass, dr * 0.76, 0.034, 0, h * 0.42, fz + 0.017);
  },
  /** Wall-floating shoe cabinet: underside 0.18, doors with vertical channel, entry under-glow. */
  shoeCabinet(k, { w, d, h, P }) {
    const y0 = floatY(h, 0.18), r = shell(k, P, w, d, y0, h);
    doorFronts(k, P, { ...r, cols: Math.max(1, Math.round(w / 0.5)) }); underGlow(k, w, y0, -d / 2);
  },
  /** Space-Grey posts, oak shelves, at most two tonal boxes. */
  storageRack(k, { w, d, h, P }) {
    const ps = 0.02; for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.soft(P, ps, h, ps, sx * (w / 2 - ps / 2), h / 2, sz * (d / 2 - ps / 2));
    const n = Math.max(2, Math.round(h / 0.4)), ys = []; for (let i = 0; i < n; i++) ys.push(0.1 + ((h - 0.12) * i) / (n - 1));
    for (const y of ys) k.soft(k.oak, w - 0.002, 0.018, d - 0.002, 0, y, 0);
    const bw = Math.min(0.36, w * 0.4), bh = Math.min(0.22, (h - 0.12) / (n - 1) - 0.06), box = (c, i, s) => k.rbox(k.tone(c, 'C', 0.9), bw, bh, d * 0.78, s * (w / 2 - bw / 2 - 0.06), ys[i] + 0.009 + bh / 2, 0, 0.01);
    if (bh > 0.05 && n > 2) { box('#cfc3ae', 1, -1); if (n > 4) box('#e4e2dd', 3, 1); }
  },
  /** Low-profile fan: short downrod, flat hub with flush light disc, three slim white blades (spinning group). */
  ceilingFan(k, { w, d, h, P }) {
    const rod = clamp(h - 0.22, 0.01, 0.08); k.cyl(P, 0.06, 0.03, 0, h - 0.015, 0); k.cyl(P, 0.012, rod, 0, h - 0.03 - rod / 2, 0);
    const hy = h - 0.03 - rod - 0.03; k.cyl(P, 0.11, 0.06, 0, hy, 0);
    const disc = k.cyl(k.glow, 0.09, 0.004, 0, hy - 0.03 - 0.0015, 0); disc.castShadow = false;
    const blades = new THREE.Group(); blades.position.y = hy + 0.005; blades.userData.spin = true; k.g.add(blades);
    const bl = Math.max(0.2, Math.min(w, d) / 2 - 0.11);
    for (let i = 0; i < 3; i++) { const a = new THREE.Group(); a.rotation.y = (i * 2 * Math.PI) / 3; blades.add(a); const b = k.soft(P, bl, 0.012, 0.11, 0.1 + bl / 2, 0, 0, a); b.rotation.x = 0.08; b.castShadow = false; }
  },
  airCon(k, { w, d, h, P }) {
    k.rbox(P, w, h, d, 0, h / 2, 0, 0.035);
    k.box(k.groove, w * 0.84, 0.02, 0.012, 0, 0.05, d / 2 - 0.0056); // slot face 0.4 mm proud of the body (no z-fight)
    const led = k._p('M14', k.M.std('#61c2ff', 0.3, 0, { emissive: '#3aa8ff', emissiveIntensity: 0.8 }));
    k.box(led, 0.03, 0.006, 0.004, w / 2 - 0.1, h * 0.62, d / 2 - 0.0016);
  },
  ceilingLight(k, { w, d, h, P }) {
    k.cyl(P, w / 2, h, 0, h / 2, 0, d / 2);
    const g = k.cyl(k.glow, w / 2 - 0.012, 0.004, 0, -0.0015, 0, d / 2 - 0.012); g.castShadow = false;
  },
  pendantLight(k, { w, d, h, P }) {
    const R = Math.min(w, d) / 2, sp = k.spaceGrey, dh = R * Math.min(1, (h - 0.05) / R);
    k.mesh(DOME_GEO, P, 0, 0, 0, R, dh, R); const inn = k.mesh(DOME_IN_GEO, k.glow, 0, 0, 0, R * 0.985, dh * 0.985, R * 0.985); inn.castShadow = false;
    k.cyl(sp, 0.002, Math.max(0.01, h - dh - 0.02), 0, dh + (h - dh - 0.02) / 2, 0); k.cyl(sp, 0.05, 0.02, 0, h - 0.01, 0);
  },
  /** Wall-hung cement bench: no legs; the seat meets the wall through concave coves (radius r) top and bottom. */
  floatingBench(k, { w, d, h, P, r }) {
    const R = clamp(r ?? 0.12, 0.02, Math.min(0.3, d / 3)), t = clamp(h * 0.32, 0.08, 0.2), yT = h, yB = h - t, zb = -d / 2, zf = d / 2, rf = Math.min(R, t / 2 - 0.002);
    const pts = [
      ...arcPts(zb + R, yT + R, R, Math.PI, Math.PI * 1.5),            // top cove: wall → seat
      ...arcPts(zf - rf, yT - rf, rf, Math.PI / 2, 0),                 // front top edge
      ...arcPts(zf - rf, yB + rf, rf, 0, -Math.PI / 2),                // front bottom edge
      ...arcPts(zb + R, yB - R, R, Math.PI / 2, Math.PI),              // bottom cove: seat underside → wall
    ];
    const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(-z, y)));
    const bv = 0.006, geo = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.05, w - 2 * bv), bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelSegments: 2, curveSegments: 4 });
    geo.rotateY(Math.PI / 2); geo.translate(-(w - 2 * bv) / 2, 0, 0);
    k.own(geo, P);
    const glow = k.box(k.M.emissive(), w * 0.82, 0.008, 0.016, 0, yB - 0.006, zb + R + 0.06); glow.castShadow = false; glow.userData.glow = true;
  },
  /** Backlit stretch ceiling: glowing membrane that hangs just below a dark shadow gap so it appears to float.
      Every surface faces down or outward, so it is invisible from the bird's-eye views. */
  stretchCeiling(k, { w, d, h, P }) {
    const r = Math.min(0.22, Math.min(w, d) * 0.12), band = 0.04, inset = 0.07;
    const mem = new THREE.ShapeGeometry(softRect(w, d, r), 24); mem.rotateX(Math.PI / 2);
    const m = k.own(mem, k.M.stretch(), 0, 0.002, 0); m.castShadow = false; m.receiveShadow = false;
    const edge = new THREE.ExtrudeGeometry(softRect(w, d, r), { depth: band, bevelEnabled: false, curveSegments: 24 }); edge.rotateX(-Math.PI / 2);
    const e = k.own(edge, [HIDDEN_MAT, P]); e.castShadow = false; e.userData.walkOnly = true;
    const gap = new THREE.ExtrudeGeometry(softRect(w - 2 * inset, d - 2 * inset, Math.max(0.02, r - inset)), { depth: Math.max(0.02, h - band), bevelEnabled: false, curveSegments: 24 }); gap.rotateX(-Math.PI / 2);
    const g = k.own(gap, [HIDDEN_MAT, k.M.std('#1f2124', 0.97)], 0, band, 0); g.castShadow = false; g.userData.walkOnly = true;
    const L = new THREE.RectAreaLight('#ffffff', 0, w * 0.96, d * 0.96); L.position.y = -0.01; L.rotation.x = -Math.PI / 2; L.userData.areaLight = true; k.g.add(L);
  },
  /** Wool drum shade (cylinder) with glow inside, aluminium stem and disc base. */
  floorLamp(k, { w, d, h, P }) {
    const R = Math.min(w, d) / 2, sh = Math.min(0.3, h * 0.25);
    k.cyl(k.alu, 0.15 * Math.min(1, R / 0.2), 0.012, 0, 0.006, 0); k.cyl(k.alu, 0.008, h - sh / 2 - 0.012, 0, 0.012 + (h - sh / 2 - 0.012) / 2, 0);
    k.mesh(coneGeo(1, 1, 1), P, 0, h - sh / 2, 0, R, sh, R); k.mesh(TUBE_IN_GEO, P, 0, h - sh / 2, 0, R - 0.002, sh, R - 0.002);
    const g = k.cyl(k.glow, R * 0.35, sh * 0.45, 0, h - sh / 2, 0); g.castShadow = false;
  },
};

/** Catalogue. dims = [width, depth, height] in metres; colour / material = the v2 palette default (spec §3). */
const CATEGORIES = { living: 'Living Room', dining: 'Dining Area', bedroom: 'Bedrooms', kitchen: 'Kitchen', bath: 'Bathrooms', other: 'Other' };
const PAL_WHITE = '#f2f1ee', PAL_OAK = '#d9c4a6', PAL_WOOL = '#d8d5cf', PAL_GREY = '#5e6166', PAL_CERAMIC = '#f7f7f5';
const CATALOG = {
  sofa2: { name: '2-seater sofa', cat: 'living', dims: [1.6, 0.95, 0.8], color: PAL_WOOL, mat: 'fabric', build: (k, s) => B.sofa(k, s, 2) },
  sofa3: { name: '3-seater sofa', cat: 'living', dims: [2.2, 0.95, 0.8], color: PAL_WOOL, mat: 'fabric', build: (k, s) => B.sofa(k, s, 3) },
  sofaL: { name: 'L-shaped sofa', cat: 'living', dims: [2.6, 1.6, 0.8], color: PAL_WOOL, mat: 'fabric', build: B.sofaL },
  armchair: { name: 'Armchair', cat: 'living', dims: [0.9, 0.9, 0.8], color: PAL_WOOL, mat: 'fabric', build: (k, s) => B.sofa(k, s, 1) },
  coffeeTable: { name: 'Coffee table', cat: 'living', dims: [1.1, 0.55, 0.4], color: PAL_OAK, mat: 'wood', build: B.coffeeTable },
  tvConsole: { name: 'TV console (floating)', cat: 'living', dims: [1.8, 0.4, 0.5], color: PAL_WHITE, mat: 'lacquer', build: B.tvConsole },
  tv: { name: 'Television 55"', cat: 'living', dims: [1.24, 0.22, 0.78], color: PAL_GREY, mat: 'aluminium', build: B.tv },
  sideTable: { name: 'Side table', cat: 'living', dims: [0.45, 0.45, 0.5], color: PAL_OAK, mat: 'wood', build: B.sideTable },
  bookshelf: { name: 'Bookshelf', cat: 'living', dims: [0.8, 0.32, 1.8], color: PAL_WHITE, mat: 'lacquer', build: B.bookshelf },
  storageCabinet: { name: 'Storage cabinet', cat: 'living', dims: [0.9, 0.45, 0.9], color: PAL_WHITE, mat: 'lacquer', build: B.storageCabinet },
  dining4: { name: '4-seater dining table', cat: 'dining', dims: [1.2, 0.8, 0.75], color: PAL_OAK, mat: 'wood', build: B.diningTable },
  dining6: { name: '6-seater dining table', cat: 'dining', dims: [1.7, 0.9, 0.75], color: PAL_OAK, mat: 'wood', build: B.diningTable },
  diningChair: { name: 'Dining chair', cat: 'dining', dims: [0.46, 0.52, 0.82], color: PAL_WOOL, mat: 'fabric', build: B.diningChair },
  sideboard: { name: 'Sideboard (floating)', cat: 'dining', dims: [1.4, 0.45, 0.75], color: PAL_WHITE, mat: 'lacquer', build: B.sideboard },
  bedSingle: { name: 'Single bed', cat: 'bedroom', dims: [0.97, 2.05, 1.0], color: PAL_WOOL, mat: 'fabric', build: B.bed },
  bedSuperSingle: { name: 'Super single bed', cat: 'bedroom', dims: [1.12, 2.05, 1.0], color: PAL_WOOL, mat: 'fabric', build: B.bed },
  bedQueen: { name: 'Queen bed', cat: 'bedroom', dims: [1.6, 2.1, 1.0], color: PAL_WOOL, mat: 'fabric', build: B.bed },
  bedKing: { name: 'King bed', cat: 'bedroom', dims: [1.9, 2.1, 1.0], color: PAL_WOOL, mat: 'fabric', build: B.bed },
  wardrobe: { name: 'Wardrobe', cat: 'bedroom', dims: [1.8, 0.6, 2.4], color: PAL_WHITE, mat: 'lacquer', build: B.wardrobe },
  bedsideTable: { name: 'Bedside table (floating)', cat: 'bedroom', dims: [0.45, 0.38, 0.45], color: PAL_OAK, mat: 'wood', build: B.bedsideTable },
  studyDesk: { name: 'Study desk', cat: 'bedroom', dims: [1.2, 0.6, 0.75], color: PAL_OAK, mat: 'wood', build: B.studyDesk },
  officeChair: { name: 'Office chair', cat: 'bedroom', dims: [0.62, 0.62, 1.05], color: PAL_WOOL, mat: 'fabric', build: B.officeChair },
  dresser: { name: 'Dresser with mirror', cat: 'bedroom', dims: [1.0, 0.45, 1.6], color: PAL_WHITE, mat: 'lacquer', build: B.dresser },
  kitchenCabinet: { name: 'Kitchen base cabinet', cat: 'kitchen', dims: [0.9, 0.6, 0.9], color: PAL_WHITE, mat: 'lacquer', build: (k, s) => B.kitchenBase(k, s) },
  countertop: { name: 'Countertop / counter', cat: 'kitchen', dims: [1.2, 0.6, 0.9], color: PAL_WHITE, mat: 'lacquer', build: B.countertop },
  kitchenSink: { name: 'Sink unit', cat: 'kitchen', dims: [0.8, 0.6, 0.9], color: PAL_WHITE, mat: 'lacquer', build: B.kitchenSink },
  fridge: { name: 'Refrigerator (integrated)', cat: 'kitchen', dims: [0.75, 0.65, 2.4], color: PAL_WHITE, mat: 'lacquer', build: B.fridge },
  stove: { name: 'Induction hob + oven', cat: 'kitchen', dims: [0.9, 0.6, 0.9], color: PAL_WHITE, mat: 'lacquer', build: B.stove },
  ovenTower: { name: 'Built-in oven tower', cat: 'kitchen', dims: [0.6, 0.65, 2.4], color: PAL_WHITE, mat: 'lacquer', build: B.ovenTower },
  kitchenIsland: { name: 'Kitchen island', cat: 'kitchen', dims: [1.6, 0.9, 0.9], color: PAL_WHITE, mat: 'lacquer', build: B.kitchenIsland },
  toilet: { name: 'Toilet (wall-hung)', cat: 'bath', dims: [0.4, 0.6, 0.8], color: PAL_CERAMIC, mat: 'ceramic', build: B.toilet },
  bathSink: { name: 'Bathroom sink (floating vanity)', cat: 'bath', dims: [0.6, 0.45, 0.85], color: PAL_OAK, mat: 'wood', build: B.bathSink },
  shower: { name: 'Shower', cat: 'bath', dims: [0.9, 0.9, 2.1], color: PAL_CERAMIC, mat: 'ceramic', build: B.shower },
  showerScreen: { name: 'Shower screen', cat: 'bath', dims: [1.0, 0.03, 2.0], color: '#cfe3ee', mat: 'glass', build: B.showerScreen },
  bathCabinet: { name: 'Mirror cabinet', cat: 'bath', dims: [0.6, 0.14, 0.7], color: PAL_WHITE, mat: 'lacquer', mount: 'wall', elev: 1.25, build: B.bathCabinet },
  mirror: { name: 'Mirror', cat: 'bath', dims: [0.6, 0.03, 0.8], color: '#e9eff3', mat: 'mirror', mount: 'wall', elev: 1.15, build: B.mirror },
  washer: { name: 'Washing machine', cat: 'other', dims: [0.6, 0.6, 0.85], color: PAL_WHITE, mat: 'lacquer', build: (k, s) => B.washer(k, s, false) },
  dryer: { name: 'Dryer', cat: 'other', dims: [0.6, 0.6, 0.85], color: PAL_WHITE, mat: 'lacquer', build: (k, s) => B.washer(k, s, true) },
  shoeCabinet: { name: 'Shoe cabinet (floating)', cat: 'other', dims: [1.0, 0.36, 1.0], color: PAL_WHITE, mat: 'lacquer', build: B.shoeCabinet },
  storageRack: { name: 'Storage rack', cat: 'other', dims: [0.9, 0.4, 1.8], color: PAL_GREY, mat: 'aluminium', build: B.storageRack },
  ceilingFan: { name: 'Ceiling fan', cat: 'other', dims: [1.3, 1.3, 0.3], color: PAL_WHITE, mat: 'lacquer', mount: 'ceiling', thumbBelow: true, build: B.ceilingFan },
  airCon: { name: 'Air conditioner (wall)', cat: 'other', dims: [0.9, 0.22, 0.29], color: PAL_WHITE, mat: 'lacquer', mount: 'wall', elev: 2.05, build: B.airCon },
  ceilingLight: { name: 'Ceiling light', cat: 'other', dims: [0.5, 0.5, 0.06], color: PAL_WHITE, mat: 'lacquer', mount: 'ceiling', thumbBelow: true, build: B.ceilingLight },
  pendantLight: { name: 'Pendant light', cat: 'other', dims: [0.4, 0.4, 0.8], color: PAL_WHITE, mat: 'lacquer', mount: 'ceiling', build: B.pendantLight },
  floatingBench: { name: 'Floating cement bench', cat: 'living', dims: [2.2, 0.75, 0.44], color: '#c9c6c0', mat: 'cement', radius: 0.12, build: B.floatingBench },
  stretchCeiling: { name: 'Backlit stretch ceiling', cat: 'other', dims: [2.9, 3.2, 0.18], color: '#f4f4f2', mat: 'plastic', mount: 'ceiling', thumbBelow: true, build: B.stretchCeiling },
  floorLamp: { name: 'Floor lamp', cat: 'other', dims: [0.4, 0.4, 1.6], color: PAL_WOOL, mat: 'fabric', build: B.floorLamp },
};
