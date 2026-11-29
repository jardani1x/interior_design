/* =====================================================================
   4b. SHOWCASE PIECES — soft furnishings, plants, art, feature walls and
   decorative lighting used by the 15 showcase schemes (also available in
   the library). Same local frame as §4: origin = footprint centre at the
   base, width X, depth Z (front = +Z), height Y. Light-emitting pieces tag
   their lights with userData.itemLight so Lighting / the ray tracer drive them.
   ===================================================================== */
const ART_PLANE = new THREE.PlaneGeometry(1, 1);
const hexOf = (m) => '#' + m.color.getHexString();
const shade = (hex, f) => { const c = new THREE.Color(hex); c.offsetHSL(0, 0, f); return '#' + c.getHexString(); };
/** Light helper: `power` is a relative output (1 ≈ a 60 W-equivalent lamp); ptOnly lights are skipped by the live renderer. */
function itemLight(k, light, power, opts = {}) {
  light.intensity = 0; light.castShadow = false; light.userData.itemLight = { power, ...opts }; k.g.add(light);
  if (light.target) { k.g.add(light.target); }
  return light;
}
/** Accumulates leaf / blade quads into one geometry per plant (cheap for both renderers). */
class LeafBuilder {
  constructor() { this.pos = []; this.idx = []; this.uv = []; }
  /** A leaf from `base` along `dir` (unit), opening across `side` (unit), folded along the midrib, drooping by `droop`. */
  leaf(base, dir, side, len, wid, { n = 4, profile = 'ellipse', droop = 0.15, fold = 0.25 } = {}) {
    const up = new THREE.Vector3().crossVectors(side, dir).normalize(), g = new THREE.Vector3(0, -1, 0);
    const start = this.pos.length / 3;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const prof = profile === 'sword' ? (1 - t * 0.85) * 0.5 : profile === 'fiddle' ? Math.sin(Math.PI * Math.pow(t, 0.75)) * (0.75 + 0.25 * Math.sin(Math.PI * t)) * 0.5 : profile === 'heart' ? Math.sin(Math.PI * Math.pow(t, 0.6)) * 0.55 : Math.sin(Math.PI * t) * 0.5;
      const c = base.clone().addScaledVector(dir, len * t).addScaledVector(g, len * droop * t * t);
      const hw = wid * prof;
      for (const s of [-1, 0, 1]) {
        const p = c.clone().addScaledVector(side, s * hw).addScaledVector(up, s === 0 ? hw * fold : 0);
        this.pos.push(p.x, p.y, p.z); this.uv.push((s + 1) / 2, t);
      }
    }
    for (let i = 0; i < n; i++) for (let j = 0; j < 2; j++) {
      const a = start + i * 3 + j, b = a + 1, c = a + 3, d = a + 4;
      this.idx.push(a, c, b, b, c, d);
    }
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.idx); g.computeVertexNormals(); return g;
  }
}
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function lathe(k, mat, pts, x, y, z, seg = 36) { const g = new THREE.LatheGeometry(pts.map(([r, h]) => new THREE.Vector2(r, h)), seg); return k.own(g, mat, x, y, z); }

/* ---------------- procedural artworks (original, abstract) ---------------- */
const ART_DRAW = {
  ink(c, S, r) {
    c.fillStyle = '#efeae0'; c.fillRect(0, 0, S, S); Draw.noise(c, S, r, 8);
    const cx = S * 0.5, cy = S * 0.47, R = S * 0.3;
    for (let k = 0; k < 2600; k++) {
      const a = -1.2 + (k / 2600) * 5.7, w = 26 * (1 - (k / 2600) * 0.55), rr = R + (r() - 0.5) * w;
      c.fillStyle = `rgba(22,20,18,${0.05 + r() * 0.12 * (k / 2600 < 0.9 ? 1 : 0.4)})`; c.beginPath(); c.arc(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, 1 + r() * 2.2, 0, 6.283); c.fill();
    }
    c.fillStyle = '#a3372b'; c.fillRect(S * 0.78, S * 0.8, S * 0.045, S * 0.055);
  },
  gold(c, S, r) {
    c.fillStyle = '#16161a'; c.fillRect(0, 0, S, S); Draw.noise(c, S, r, 10);
    for (let i = 0; i < 5; i++) {
      c.strokeStyle = `rgba(${200 + r() * 30},${165 + r() * 25},${95 + r() * 30},${0.55 + r() * 0.4})`; c.lineWidth = 3 + r() * 16;
      c.beginPath(); const y0 = S * (0.2 + r() * 0.6); c.moveTo(-10, y0); c.bezierCurveTo(S * 0.3, y0 - S * (r() - 0.5) * 0.8, S * 0.7, y0 + S * (r() - 0.5) * 0.8, S + 10, y0 + (r() - 0.5) * S * 0.3); c.stroke();
    }
    for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(220,185,110,${r() * 0.5})`; c.fillRect(r() * S, r() * S, 1 + r() * 3, 1 + r() * 3); }
  },
  mono(c, S, r) {
    c.fillStyle = '#e8e6e1'; c.fillRect(0, 0, S, S);
    const cols = ['#2a2a2b', '#55565a', '#9a9a98', '#c9c7c2'];
    for (let i = 0; i < 4; i++) { c.fillStyle = cols[i]; c.globalAlpha = 0.85; const x = S * (0.08 + r() * 0.5), y = S * (0.08 + r() * 0.5); c.fillRect(x, y, S * (0.25 + r() * 0.4), S * (0.2 + r() * 0.4)); }
    c.globalAlpha = 1; Draw.noise(c, S, r, 14);
  },
  earth(c, S, r) {
    c.fillStyle = '#e9dccb'; c.fillRect(0, 0, S, S);
    const cols = ['#b4643e', '#d39b6a', '#8d5a3b', '#c8b08e', '#6f4a35'];
    for (let i = 0; i < 5; i++) { c.fillStyle = cols[i]; const x = S * (0.15 + (i % 3) * 0.22 + r() * 0.06), y = S * (0.25 + Math.floor(i / 3) * 0.3), w = S * (0.2 + r() * 0.12); c.beginPath(); c.moveTo(x, y + w * 1.3); c.lineTo(x, y + w / 2); c.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w, y + w * 1.3); c.fill(); }
    Draw.noise(c, S, r, 12);
  },
  line(c, S, r) {
    c.fillStyle = '#f7f5f1'; c.fillRect(0, 0, S, S); c.strokeStyle = '#1f1f1f'; c.lineWidth = 2.2; c.beginPath();
    let x = S * 0.3, y = S * 0.3; c.moveTo(x, y);
    for (let i = 0; i < 14; i++) { const nx = S * (0.2 + r() * 0.6), ny = S * (0.2 + r() * 0.6); c.bezierCurveTo(x + (r() - 0.5) * S * 0.5, y + (r() - 0.5) * S * 0.5, nx + (r() - 0.5) * S * 0.5, ny + (r() - 0.5) * S * 0.5, nx, ny); x = nx; y = ny; }
    c.stroke(); c.strokeStyle = 'rgba(0,0,0,.08)'; c.lineWidth = S * 0.12; c.strokeRect(0, 0, S, S);
  },
  botanical(c, S, r) {
    c.fillStyle = '#efe9dc'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < 7; i++) {
      c.fillStyle = ['#6f7d5c', '#9aa585', '#4f5e43', '#b9b48f'][i % 4]; c.globalAlpha = 0.85;
      c.save(); c.translate(S * (0.2 + r() * 0.6), S * (0.25 + r() * 0.55)); c.rotate((r() - 0.5) * 2.4);
      c.beginPath(); c.ellipse(0, 0, S * (0.05 + r() * 0.05), S * (0.13 + r() * 0.08), 0, 0, 6.283); c.fill(); c.restore();
    }
    c.globalAlpha = 1; Draw.noise(c, S, r, 8);
  },
  sea(c, S, r) {
    const bands = [['#dbe4e6', 0.32], ['#9fb6bd', 0.12], ['#6f8f99', 0.1], ['#d9cdb7', 0.18], ['#efe8dc', 0.28]];
    let y = 0; for (const [col, h] of bands) { c.fillStyle = col; c.fillRect(0, y, S, S * h + 2); y += S * h; }
    for (let i = 0; i < 260; i++) { c.fillStyle = `rgba(255,255,255,${r() * 0.12})`; c.fillRect(r() * S, r() * S, 20 + r() * 80, 1.5); }
    Draw.noise(c, S, r, 10);
  },
  soft(c, S, r) {
    c.fillStyle = '#ece5d9'; c.fillRect(0, 0, S, S); Draw.blotches(c, S, r, 30, '205,190,168', 0.2, 90); Draw.blotches(c, S, r, 20, '255,255,255', 0.25, 70);
    c.strokeStyle = 'rgba(190,155,90,.9)'; c.lineWidth = 3; c.beginPath(); c.arc(S * 0.62, S * 0.55, S * 0.2, 2.4, 6.0); c.stroke(); Draw.noise(c, S, r, 8);
  },
  blue(c, S, r) {
    c.fillStyle = '#1d2738'; c.fillRect(0, 0, S, S); Draw.blotches(c, S, r, 26, '60,85,120', 0.4, 110); Draw.blotches(c, S, r, 14, '150,170,190', 0.18, 70);
    c.strokeStyle = 'rgba(200,170,110,.8)'; c.lineWidth = 2; c.beginPath(); c.moveTo(S * 0.15, S * 0.7); c.lineTo(S * 0.85, S * 0.62); c.stroke(); Draw.noise(c, S, r, 10);
  },
};
const ART_VARIANTS = { ink: 'Ink circle', gold: 'Gold on black', mono: 'Monochrome fields', earth: 'Earth arches', line: 'Line drawing', botanical: 'Botanical', sea: 'Sea horizon', soft: 'Soft plaster', blue: 'Midnight blue' };

const BD = {
  /** Area rug: low rounded slab (texture from the chosen material: wool / bouclé / jute). */
  rug(k, { w, d, h, P }) {
    const m = k.rbox(P, w, Math.max(0.006, h), d, 0, Math.max(0.006, h) / 2, 0, 0.005); m.castShadow = false;
  },
  /** Potted plant: pot (primary material) + procedural foliage merged into one mesh. */
  plant(k, { w, d, h, P, variant = 'olive' }) {
    const R = Math.min(w, d) / 2, pr = R * (variant === 'snake' ? 0.85 : 0.62), ph = clamp(h * 0.24, 0.22, 0.48), rnd = mulberry32({ olive: 3, fiddle: 5, palm: 7, monstera: 11, snake: 13 }[variant] || 3);
    lathe(k, P, [[0, 0], [pr * 0.82, 0], [pr * 0.96, ph * 0.18], [pr, ph * 0.8], [pr * 0.98, ph], [pr * 0.9, ph], [pr * 0.9, ph * 0.94], [0, ph * 0.94]], 0, 0, 0);
    k.cyl(k.tone('#3b2f26', 'C', 1), pr * 0.88, 0.01, 0, ph * 0.93, 0);
    const LB = new LeafBuilder(), stem = k.tone(variant === 'olive' ? '#6b6252' : '#5a4a36', 'C', 0.9), y0 = ph * 0.93;
    const green = { olive: '#8c9a73', fiddle: '#3f5a2c', palm: '#4c6a35', monstera: '#2f5128', snake: '#4f6438' }[variant];
    if (variant === 'olive') {
      for (let s = 0; s < 3; s++) { const a = s * 2.1, lean = 0.05 + rnd() * 0.05; const top = V3(Math.cos(a) * lean, h * 0.62, Math.sin(a) * lean); const m = k.cyl(stem, 0.014 - s * 0.003, top.y - y0, top.x / 2, y0 + (top.y - y0) / 2, top.z / 2); m.rotation.z = -top.x / (top.y - y0); m.rotation.x = top.z / (top.y - y0); }
      for (let i = 0; i < 520; i++) {
        const u = rnd() * 6.283, v = Math.acos(2 * rnd() - 1), rr = Math.cbrt(rnd());
        const c = V3(Math.cos(u) * Math.sin(v) * R * 0.95 * rr, h * 0.74 + Math.cos(v) * h * 0.22 * rr, Math.sin(u) * Math.sin(v) * R * 0.95 * rr);
        const dir = V3(rnd() - 0.5, rnd() * 0.6 - 0.2, rnd() - 0.5).normalize(), side = new THREE.Vector3().crossVectors(dir, V3(0, 1, 0.3)).normalize();
        LB.leaf(c, dir, side, 0.055 + rnd() * 0.03, 0.014, { n: 2, droop: 0.1, fold: 0.1 });
      }
    } else if (variant === 'fiddle') {
      k.cyl(stem, 0.016, h * 0.9 - y0, 0, y0 + (h * 0.9 - y0) / 2, 0);
      for (let i = 0; i < 34; i++) {
        const t = i / 33, y = y0 + 0.12 + t * (h - y0 - 0.32), a = i * 2.4, out = V3(Math.cos(a), 0, Math.sin(a));
        const dir = out.clone().multiplyScalar(0.75).add(V3(0, 0.55 + t * 0.25, 0)).normalize(), side = new THREE.Vector3().crossVectors(V3(0, 1, 0), out).normalize();
        LB.leaf(V3(out.x * 0.02, y, out.z * 0.02), dir, side, 0.24 + rnd() * 0.08 - t * 0.06, 0.17, { n: 5, profile: 'fiddle', droop: 0.25, fold: 0.18 });
      }
    } else if (variant === 'palm') {
      for (let f = 0; f < 9; f++) {
        const a = f * 0.698 + rnd() * 0.3, out = V3(Math.cos(a), 0, Math.sin(a)), L = (h - y0) * (0.95 + rnd() * 0.2), rise = 1.05 - (f % 3) * 0.12;
        const pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push(V3(out.x * R * 0.95 * t, y0 + L * rise * t - L * 0.32 * t * t * (0.5 + (f % 3) * 0.25), out.z * R * 0.95 * t)); }
        const side = new THREE.Vector3().crossVectors(out, V3(0, 1, 0)).normalize();
        for (let i = 2; i < 10; i++) for (const s of [-1, 1]) {
          const p = pts[i], tan = pts[i + 1].clone().sub(p).normalize(), dir = side.clone().multiplyScalar(s).multiplyScalar(0.8).addScaledVector(tan, 0.6).normalize();
          LB.leaf(p, dir, new THREE.Vector3().crossVectors(dir, V3(0, 1, 0)).normalize(), 0.22 * Math.sin(Math.PI * (i / 10)) + 0.06, 0.03, { n: 3, droop: 0.5, fold: 0.15 });
        }
        for (let i = 0; i < 10; i++) { const a2 = pts[i], b2 = pts[i + 1], m = k.cyl(stem, 0.005, a2.distanceTo(b2), (a2.x + b2.x) / 2, (a2.y + b2.y) / 2, (a2.z + b2.z) / 2); m.quaternion.setFromUnitVectors(V3(0, 1, 0), b2.clone().sub(a2).normalize()); }
      }
    } else if (variant === 'monstera') {
      for (let f = 0; f < 11; f++) {
        const a = f * 0.571 + rnd() * 0.4, out = V3(Math.cos(a), 0, Math.sin(a)), L = h * (0.45 + rnd() * 0.35);
        const tip = V3(out.x * R * (0.5 + rnd() * 0.5), y0 + L, out.z * R * (0.5 + rnd() * 0.5)), s = k.cyl(stem, 0.007, tip.distanceTo(V3(0, y0, 0)), tip.x / 2, (y0 + tip.y) / 2, tip.z / 2);
        s.quaternion.setFromUnitVectors(V3(0, 1, 0), tip.clone().sub(V3(0, y0, 0)).normalize());
        const dir = out.clone().multiplyScalar(0.9).add(V3(0, 0.15, 0)).normalize();
        LB.leaf(tip, dir, new THREE.Vector3().crossVectors(V3(0, 1, 0), out).normalize(), 0.3 + rnd() * 0.08, 0.34, { n: 6, profile: 'heart', droop: 0.35, fold: 0.08 });
      }
    } else { // snake plant
      for (let f = 0; f < 13; f++) {
        const a = f * 2.4, rr = pr * 0.6 * Math.sqrt(f / 13), out = V3(Math.cos(a), 0, Math.sin(a));
        const dir = V3(out.x * 0.12, 1, out.z * 0.12).normalize();
        LB.leaf(V3(out.x * rr, y0, out.z * rr), dir, new THREE.Vector3().crossVectors(dir, out).normalize().applyAxisAngle(V3(0, 1, 0), rnd()), (h - y0) * (0.55 + rnd() * 0.45), 0.075, { n: 4, profile: 'sword', droop: -0.02, fold: 0.3 });
      }
    }
    const lm = k.own(LB.geometry(), k.M.std(green, variant === 'fiddle' || variant === 'monstera' ? 0.42 : 0.6, 0, { side: THREE.DoubleSide }));
    lm.userData.foliage = true;
  },
  /** Ceiling-to-floor wave curtain: sheer panel (primary colour, partly transparent) + optional heavier side panels, ceiling pocket. */
  curtain(k, { w, d, h, P, variant = 'sheer' }) {
    const wave = (W, H, amp, per, mat, x0) => {
      const segs = Math.max(8, Math.round(W / per * 8)), g = new THREE.PlaneGeometry(W, H, segs, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / per) * Math.PI * 2) * amp);
      g.computeVertexNormals(); const m = k.own(g, mat, x0, H / 2 + 0.01, 0); m.castShadow = false; return m;
    };
    const col = hexOf(P), sheer = k.M.get('sheer|' + col, () => { const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.95, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false }); m.userData.sheer = true; return m; });
    const ph = h - 0.03;
    wave(w - 0.04, ph, Math.min(0.03, d * 0.25), 0.12, sheer, 0).position.z = d * 0.1;
    if (variant === 'panels') {
      const heavy = k.M.get('drape|' + col, () => new THREE.MeshStandardMaterial({ color: shade(col, -0.12), roughness: 0.95, side: THREE.DoubleSide, map: k.M.tex.furniture('f_linen') }));
      for (const s of [-1, 1]) wave(0.5, ph, Math.min(0.05, d * 0.3), 0.16, heavy, s * (w / 2 - 0.27)).position.z = -d * 0.18;
    }
    const track = k.box(k.M.std('#ecebe7', 0.6), w, 0.016, 0.05, 0, h - 0.008, 0); track.castShadow = false;
  },
  /** Framed artwork (original abstract print chosen by variant); frame = primary material. */
  artFrame(k, { w, d, h, P, variant = 'mono' }) {
    const f = 0.022, t = Math.max(0.02, d);
    k.soft(P, w, f, t, 0, h - f / 2, 0); k.soft(P, w, f, t, 0, f / 2, 0); k.soft(P, f, h - 2 * f, t, -w / 2 + f / 2, h / 2, 0); k.soft(P, f, h - 2 * f, t, w / 2 - f / 2, h / 2, 0);
    const mat = k.M.get('art|' + variant, () => new THREE.MeshStandardMaterial({ map: k.M.tex.make('art_' + variant, ART_DRAW[variant] || ART_DRAW.mono, 1, 21), roughness: 0.88 }));
    k.mesh(ART_PLANE, mat, 0, h / 2, t / 2 - 0.006, w - 2 * f, h - 2 * f, 1).castShadow = false;
    k.box(k.tone('#f4f2ee', 'C', 0.9), w - 2 * f, h - 2 * f, 0.004, 0, h / 2, -t / 2 + 0.004);
  },
  /** Full-height feature wall cladding: timber slats on felt / fluted panel / stone slab / backlit shoji / microcement. */
  featureWall(k, { w, d, h, P, variant = 'slats' }) {
    const zb = -d / 2;
    if (variant === 'slats') {
      k.box(k.tone('#262422', 'C', 0.95), w, h, 0.012, 0, h / 2, zb + 0.006);
      const sw = 0.03, gap = 0.018, n = Math.max(1, Math.floor((w + gap) / (sw + gap))), x0 = -((n * sw + (n - 1) * gap) / 2) + sw / 2, sd = Math.max(0.01, d - 0.012), geos = [];
      for (let i = 0; i < n; i++) geos.push(new THREE.BoxGeometry(sw, h, sd).translate(x0 + i * (sw + gap), h / 2, zb + 0.012 + sd / 2));
      k.own(mergeGeometries(geos), P); geos.forEach((g) => g.dispose());
    } else if (variant === 'fluted') {
      const pitch = 0.045, n = Math.max(2, Math.round(w / pitch)), p = w / n, r = p * 0.48, s = new THREE.Shape();
      s.moveTo(-w / 2, 0); for (let i = 0; i < n; i++) { const cx = -w / 2 + p * (i + 0.5); for (let j = 0; j <= 8; j++) { const a = Math.PI - (j / 8) * Math.PI; s.lineTo(cx + Math.cos(a) * r * 1.04, (d - 0.012) * 0.55 + Math.sin(a) * r * 0.7); } }
      s.lineTo(w / 2, 0); s.lineTo(-w / 2, 0);
      const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 4 }); g.rotateX(-Math.PI / 2); g.translate(0, 0, zb + 0.012);
      k.own(g, P); k.box(P, w, h, 0.012, 0, h / 2, zb + 0.006);
    } else if (variant === 'shoji') {
      const paper = k.M.emissive('#fff1dc'); k.box(paper, w - 0.04, h - 0.04, 0.006, 0, h / 2, zb + 0.008).castShadow = false;
      const mb = 0.024, geos = [], nx = Math.max(2, Math.round(w / 0.32)), ny = Math.max(3, Math.round(h / 0.34)), md = d - 0.012;
      for (let i = 0; i <= nx; i++) geos.push(new THREE.BoxGeometry(i === 0 || i === nx ? mb * 1.6 : mb, h, md).translate(-w / 2 + (w * i) / nx, h / 2, zb + 0.012 + md / 2));
      for (let j = 0; j <= ny; j++) geos.push(new THREE.BoxGeometry(w, j === 0 || j === ny ? mb * 1.6 : mb * 0.7, md).translate(0, (h * j) / ny, zb + 0.012 + md / 2));
      k.own(mergeGeometries(geos), P); geos.forEach((g) => g.dispose());
      const L = itemLight(k, new THREE.RectAreaLight('#ffe7c4', 0, w * 0.9, h * 0.9), 0.5, { kind: 'area' }); L.position.set(0, h / 2, zb + 0.03); L.rotation.y = Math.PI; // faces out of the wall
    } else { // marble / stone / microcement slab
      k.rbox(P, w, h, d, 0, h / 2, 0, 0.003);
    }
  },
  /** Decorative pendant: washi lantern / opal globe / globe cluster / linear bar / rattan dome / mini cone. */
  pendantDeco(k, { w, d, h, P, variant = 'paper' }) {
    const cable = k.tone('#1b1b1b', 'C', 0.6), R = Math.min(w, d) / 2, glow = k.M.emissive('#ffe2b8');
    const drop = (x, z, y0) => { k.cyl(cable, 0.0025, h - y0, x, y0 + (h - y0) / 2, z); k.cyl(k.alu, 0.04, 0.012, x, h - 0.006, z); };
    const bulb = (x, y, z, p, closed = false) => { const L = itemLight(k, new THREE.PointLight('#ffd7a8', 0, 7, 2), p, { kind: 'point', ptSkip: closed }); L.position.set(x, y, z); }; // closed shells emit by themselves in the ray tracer
    if (variant === 'paper') {
      const ry = R * 1.08; const shell = k.mesh(new THREE.SphereGeometry(1, 40, 24), k.M.emissive('#fff3e2'), 0, ry, 0, R, ry, R); shell.userData.ownGeo = true; shell.castShadow = false;
      for (let i = 1; i < 9; i++) { const t = -1 + (2 * i) / 9, rr = Math.sqrt(1 - t * t) * R * 1.003; const ring = k.mesh(new THREE.TorusGeometry(1, 0.0016 / Math.max(rr, 0.01), 4, 48), P, 0, ry + t * ry, 0, rr, rr, rr); ring.rotation.x = Math.PI / 2; ring.userData.ownGeo = true; }
      drop(0, 0, ry * 2); bulb(0, ry, 0, 1.0, true);
    } else if (variant === 'globe' || variant === 'cluster') {
      const spots = variant === 'cluster' ? [[-R * 0.45, 0.32, 0], [R * 0.42, 0.12, R * 0.2], [R * 0.05, 0, -R * 0.4]] : [[0, 0, 0]], gr = variant === 'cluster' ? R * 0.42 : R;
      for (const [x, yo, z] of spots) { const y = gr + yo; const g = k.mesh(new THREE.SphereGeometry(1, 36, 20), k.M.emissive('#fff6ea'), x, y, z, gr, gr, gr); g.userData.ownGeo = true; g.castShadow = false; k.cyl(P, gr * 0.28, 0.03, x, y + gr * 0.98, z); drop(x, z, y + gr); bulb(x, y, z, variant === 'cluster' ? 0.5 : 0.9, true); }
    } else if (variant === 'linear') {
      k.soft(P, w, 0.045, Math.max(0.04, d), 0, 0.0225, 0); const st = k.box(glow, w - 0.04, 0.004, Math.max(0.02, d - 0.02), 0, -0.0015, 0); st.castShadow = false;
      for (const s of [-1, 1]) drop(s * (w / 2 - 0.12), 0, 0.045);
      const L = itemLight(k, new THREE.RectAreaLight('#ffd9ae', 0, w * 0.95, Math.max(0.03, d * 0.6)), 1.6, { kind: 'area' }); L.position.y = -0.006; L.rotation.x = -Math.PI / 2;
    } else if (variant === 'rattan') {
      const dh = Math.min(R * 0.9, h * 0.6);
      const sh = k.mesh(DOME_GEO, P, 0, 0, 0, R, dh, R); const inn = k.mesh(DOME_IN_GEO, k.M.emissive('#ffcf96'), 0, 0, 0, R * 0.98, dh * 0.98, R * 0.98); inn.castShadow = false;
      drop(0, 0, dh); bulb(0, dh * 0.35, 0, 1.0);
    } else { // mini cone
      const ch = Math.min(0.2, h * 0.4); k.cone(P, R * 0.25, R, ch, 0, ch / 2, 0); const g2 = k.cyl(glow, R * 0.9, 0.004, 0, 0.004, 0); g2.castShadow = false; drop(0, 0, ch); bulb(0, 0.02, 0, 0.45);
    }
  },
  /** Table lamp: ceramic gourd + linen drum / mushroom opal dome / mini washi orb. Primary = base. */
  tableLamp(k, { w, d, h, P, variant = 'ceramic' }) {
    const R = Math.min(w, d) / 2, bulb = (y, p, closed = false) => { const L = itemLight(k, new THREE.PointLight('#ffd3a0', 0, 5, 2), p, { kind: 'point', ptSkip: closed }); L.position.y = y; };
    if (variant === 'mushroom') {
      k.cyl(P, R * 0.45, 0.012, 0, 0.006, 0); k.cyl(P, 0.008, h * 0.7, 0, h * 0.35, 0);
      k.mesh(DOME_GEO, k.M.emissive('#fff3e4'), 0, h * 0.68, 0, R, h * 0.32, R).castShadow = false; bulb(h * 0.72, 0.35, true);
    } else if (variant === 'paper') {
      k.soft(P, R * 1.1, 0.03, R * 1.1, 0, 0.015, 0); const o = k.mesh(new THREE.SphereGeometry(1, 32, 18), k.M.emissive('#fff1de'), 0, 0.03 + (h - 0.03) / 2, 0, R, (h - 0.03) / 2, R); o.userData.ownGeo = true; o.castShadow = false; bulb(h * 0.5, 0.35, true);
    } else {
      const bh = h * 0.5; lathe(k, P, [[0, 0], [R * 0.45, 0], [R * 0.62, bh * 0.25], [R * 0.55, bh * 0.7], [R * 0.2, bh * 0.95], [0.012, bh]], 0, 0, 0);
      const sh = h - bh - 0.02, linen = k.M.furniture('linen', '#efe8dc');
      k.mesh(coneGeo(1, 1, 1), linen, 0, bh + 0.02 + sh / 2, 0, R * 0.95, sh, R * 0.95); k.mesh(TUBE_IN_GEO, k.M.emissive('#ffe4bf'), 0, bh + 0.02 + sh / 2, 0, R * 0.93, sh, R * 0.93).castShadow = false; bulb(bh + sh * 0.45, 0.4);
    }
  },
  /** Styling on a table top: ceramics / books / ikebana vase. Primary = main ceramic glaze. */
  decorSet(k, { w, d, h, P, variant = 'ceramics' }) {
    const stone = k.tone('#cfc8bc', 'C', 0.7), dark = k.tone('#3b3836', 'C', 0.6);
    if (variant === 'books') {
      const cols = ['#d9d2c4', '#8d8478', '#b7a58a'], bw = Math.min(0.34, w * 0.6), bd = Math.min(0.26, d * 0.85);
      let y = 0; for (let i = 0; i < 3; i++) { const t = 0.028 + i * 0.006; const b = k.soft(k.tone(cols[i], 'C', 0.8), bw - i * 0.03, t, bd - i * 0.02, -w * 0.15, y + t / 2, 0); b.rotation.y = (i - 1) * 0.08; y += t; }
      const s = k.mesh(new THREE.SphereGeometry(1, 24, 16), P, -w * 0.15, y + 0.05, 0, 0.05, 0.05, 0.05); s.userData.ownGeo = true;
      lathe(k, stone, [[0, 0], [0.09, 0], [0.11, 0.02], [0.11, 0.05], [0.1, 0.05], [0.09, 0.015], [0, 0.015]], w * 0.25, 0, 0);
    } else if (variant === 'vase') {
      lathe(k, P, [[0, 0], [0.06, 0], [0.075, 0.08], [0.06, 0.2], [0.028, 0.27], [0.03, 0.3], [0.024, 0.3], [0, 0.28]], 0, 0, 0);
      const twig = k.tone('#5b4a38', 'C', 0.9), rnd = mulberry32(17);
      for (let i = 0; i < 5; i++) { const a = rnd() * 6.28, L = 0.3 + rnd() * 0.35, m = k.cyl(twig, 0.003, L, Math.cos(a) * 0.06, 0.28 + L / 2 * 0.95, Math.sin(a) * 0.06); m.rotation.z = Math.cos(a) * 0.35; m.rotation.x = Math.sin(a) * 0.35; }
      lathe(k, stone, [[0, 0], [0.07, 0], [0.085, 0.03], [0.08, 0.05], [0.07, 0.05], [0.06, 0.012], [0, 0.012]], w * 0.3, 0, d * 0.1);
    } else {
      lathe(k, P, [[0, 0], [0.05, 0], [0.085, 0.07], [0.08, 0.16], [0.04, 0.22], [0.035, 0.25], [0.03, 0.25], [0, 0.23]], -w * 0.25, 0, -d * 0.1);
      lathe(k, dark, [[0, 0], [0.035, 0], [0.05, 0.05], [0.04, 0.12], [0.018, 0.16], [0.02, 0.17], [0.015, 0.17], [0, 0.15]], -w * 0.05, 0, d * 0.12);
      lathe(k, stone, [[0, 0], [0.08, 0], [0.12, 0.035], [0.125, 0.06], [0.115, 0.06], [0.07, 0.015], [0, 0.015]], w * 0.22, 0, 0);
    }
  },
  /** Throw cushions along the width + a folded throw at one end. Primary = cushion fabric; alternate cushions a shade darker. */
  cushions(k, { w, d, h, P }) {
    const n = Math.max(1, Math.round((w - 0.3) / 0.5)), cw = Math.min(0.48, h), alt = k.M.furniture(P.userData.preset || 'linen', shade(hexOf(P), -0.08)), rnd = mulberry32(9);
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.3 + (i + 0.5) * ((w - 0.6) / n), c = k.rbox(i % 2 ? alt : P, cw, cw, 0.15, x, cw / 2, -d / 2 + 0.1, 0.065);
      c.rotation.x = -0.22; c.rotation.z = (rnd() - 0.5) * 0.12;
    }
    k.rbox(alt, 0.38, 0.035, Math.max(0.2, d * 0.6), w / 2 - 0.22, 0.0175, 0.02, 0.012);
  },
  /** Lounge chair: solid-timber side frames (palette wood M2), upholstered seat & back (primary); variant 'cane' = rattan back. */
  loungeChair(k, { w, d, h, P, variant = 'upholstered' }) {
    const wood = k.oak, s = 0.04, seatY = 0.38, ax = w / 2 - s / 2;
    for (const sx of [-1, 1]) {
      const x = sx * ax;
      k.soft(wood, s, 0.42, s, x, 0.21, d / 2 - 0.08); k.soft(wood, s, h - 0.02, s, x, (h - 0.02) / 2, -d / 2 + 0.06).rotation.x = -0.14;
      k.soft(wood, s, s * 0.8, d - 0.08, x, 0.58, 0.01); k.soft(wood, s, s, d - 0.16, x, 0.2, 0);
    }
    k.soft(wood, w - 2 * s, s, s, 0, 0.2, d / 2 - 0.08); k.soft(wood, w - 2 * s, s, s, 0, 0.2, -d / 2 + 0.1);
    k.rbox(P, w - 2 * s - 0.01, 0.14, d - 0.2, 0, seatY - 0.04, 0.05, 0.05);
    const back = variant === 'cane' ? k.soft(k.M.furniture('rattan', '#c9a87a'), w - 2 * s - 0.02, h - 0.5, 0.03, 0, seatY + (h - 0.5) / 2 + 0.05, -d / 2 + 0.11) : k.rbox(P, w - 2 * s - 0.02, h - seatY - 0.06, 0.16, 0, seatY + (h - seatY - 0.06) / 2 + 0.02, -d / 2 + 0.15, 0.06);
    back.rotation.x = -0.16;
  },
  /** Curved modular sofa: one continuous arc (concave front), recessed plinth, deep seat at the D1 datum, rounded back. */
  sofaCurve(k, { w, d, h, P }) {
    const bv = 0.05, depth = Math.min(0.95, d * 0.75), sag = Math.max(0.05, d - depth - bv), half = w / 2 - bv, Rc = (half * half + sag * sag) / (2 * sag), th = Math.asin(Math.min(1, half / Rc)), zc = -d / 2 + bv + Rc;
    const band = (r0, r1, a0 = -th, a1 = th) => { const s = new THREE.Shape(), N = 40; for (let i = 0; i <= N; i++) { const a = a0 + (a1 - a0) * (i / N); s[i ? 'lineTo' : 'moveTo'](Math.sin(a) * r1, -(zc - Math.cos(a) * r1)); } for (let i = N; i >= 0; i--) { const a = a0 + (a1 - a0) * (i / N); s.lineTo(Math.sin(a) * r0, -(zc - Math.cos(a) * r0)); } return s; };
    const ex = (shape, y0, y1, bev, mat) => { const g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.01, y1 - y0 - 2 * bev), bevelEnabled: bev > 0, bevelSize: bev, bevelThickness: bev, bevelSegments: 3, curveSegments: 4 }); g.rotateX(-Math.PI / 2); return k.own(g, mat, 0, y0 + bev, 0); };
    const inset = 0.03, cap = 0.08 / Rc;
    ex(band(Rc - depth + 0.12, Rc - 0.1, -th + cap, th - cap), 0, 0.06, 0, k.spaceGrey);
    ex(band(Rc - depth + inset, Rc - inset), 0.06, 0.36, 0.035, P);
    ex(band(Rc - depth + inset + 0.02, Rc - 0.2, -th + 0.02, th - 0.02), 0.36, 0.44, 0.03, P);
    ex(band(Rc - 0.22, Rc - inset), 0.36, h, 0.05, P);
  },
  /** Round pedestal dining table: top in the primary material, pedestal + foot in the same material (monolithic). */
  diningRound(k, { w, d, h, P }) {
    const R = Math.min(w, d) / 2, t = 0.035;
    const top = k.own(new THREE.CylinderGeometry(R, R, t, 64), P, 0, h - t / 2, 0);
    k.own(new THREE.CylinderGeometry(R * 0.16, R * 0.3, h - t - 0.03, 40), P, 0, (h - t - 0.03) / 2 + 0.03, 0);
    k.own(new THREE.CylinderGeometry(R * 0.42, R * 0.44, 0.03, 48), P, 0, 0.015, 0);
    return top;
  },
  /** Recessed downlight array over the item's area (~1.1 m pitch). Live view: one soft area light; ray tracer: one spot per fitting. */
  downlights(k, { w, d, h, P }) {
    const nx = Math.max(1, Math.round(w / 1.15)), nz = Math.max(1, Math.round(d / 1.15)), glow = k.M.emissive('#fff0dc');
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      const x = -w / 2 + (w * (i + 0.5)) / nx, z = -d / 2 + (d * (j + 0.5)) / nz;
      k.cyl(P, 0.048, 0.006, x, h - 0.003, z).castShadow = false; k.cyl(k.groove, 0.038, 0.004, x, h - 0.0075, z).castShadow = false;
      const g = k.cyl(glow, 0.028, 0.003, x, h - 0.008, z); g.castShadow = false;
      const S = itemLight(k, new THREE.SpotLight('#ffe3c0', 0, 9, 0.62, 0.55, 2), 0.7, { kind: 'spot', ptOnly: true }); S.position.set(x, h - 0.012, z); S.target.position.set(x, h - 2, z);
    }
    const A = itemLight(k, new THREE.RectAreaLight('#ffe3c0', 0, w * 0.8, d * 0.8), 0.6 * nx * nz, { kind: 'area', rasterOnly: true }); A.position.y = h - 0.02; A.rotation.x = -Math.PI / 2;
  },
  /** Perimeter cove: dropped band round the room edge with a hidden LED washing the raised centre of the ceiling. */
  coveLight(k, { w, d, h, P }) {
    const b = 0.3, glow = k.M.emissive('#ffe6c6');
    const hb = Math.max(0.03, h - 0.06);
    k.box(P, w, hb, b, 0, hb / 2, -d / 2 + b / 2); k.box(P, w, hb, b, 0, hb / 2, d / 2 - b / 2);
    k.box(P, b, hb, d - 2 * b, -w / 2 + b / 2, hb / 2, 0); k.box(P, b, hb, d - 2 * b, w / 2 - b / 2, hb / 2, 0);
    const y = h - 0.06 + 0.004;
    for (const [lw, ld, x, z, ry] of [[w - 2 * b, 0.02, 0, -d / 2 + b - 0.03, 0], [w - 2 * b, 0.02, 0, d / 2 - b + 0.03, 0], [0.02, d - 2 * b, -w / 2 + b - 0.03, 0, 0], [0.02, d - 2 * b, w / 2 - b + 0.03, 0, 0]]) {
      k.box(glow, lw, 0.008, ld, x, y, z).castShadow = false;
      const L = itemLight(k, new THREE.RectAreaLight('#ffe2bd', 0, Math.max(lw, ld), 0.22), 0.12 * Math.max(lw, ld), { kind: 'area', ptOnly: true }); L.position.set(x, y + 0.01, z); // broad, soft emitter = low noise
      L.lookAt(L.position.x - x * 0.4, L.position.y + 1, L.position.z - z * 0.4); // up and slightly inward → washes the raised centre
    }
    k.box(P, w - 2 * b + 0.002, 0.004, d - 2 * b + 0.002, 0, h - 0.002, 0).visible = false; // (keeps the bounding box honest; invisible)
  },
  /** Kitchen wall unit: handle-less doors with under-cabinet LED / open timber shelves / slim integrated hood. */
  upperCabinet(k, { w, d, h, P, variant = 'doors' }) {
    const glow = k.M.emissive('#fff0dc');
    if (variant === 'shelf') {
      for (const y of [0.02, h * 0.62]) k.soft(k.oak, w, 0.035, d * 0.8, 0, y + 0.0175, -d * 0.1);
      decorOnShelf(k, w, d, h);
    } else if (variant === 'hood') {
      k.soft(P, w, h, d, 0, h / 2, 0); k.box(k.blackGlass, w - 0.02, 0.006, d - 0.04, 0, -0.002, 0); k.box(k.groove, w - 0.06, 0.004, 0.01, 0, 0.012, d / 2 + 0.001);
    } else {
      k.box(k.white, w, h, d - TF, 0, h / 2, -TF / 2);
      const n = Math.max(1, Math.round(w / 0.45)), dw = (w - G3 * (n - 1)) / n;
      for (let i = 0; i < n; i++) k.soft(P, dw, h - 0.003, TF, -w / 2 + dw / 2 + i * (dw + G3), h / 2 + 0.0015, d / 2 - TF / 2);
    }
    if (variant !== 'shelf') { const s = k.box(glow, w - 0.06, 0.004, 0.012, 0, -0.002, d / 2 - 0.05); s.castShadow = false;
      const L = itemLight(k, new THREE.RectAreaLight('#fff0dc', 0, w * 0.9, 0.04), 0.35 * w, { kind: 'area' }); L.position.set(0, -0.006, d / 2 - 0.05); L.rotation.x = -Math.PI / 2; }
  },
};
function decorOnShelf(k, w, d, h) {
  const stone = k.tone('#d9d3c8', 'C', 0.6), dark = k.tone('#3b3836', 'C', 0.6), rnd = mulberry32(23);
  for (const y of [0.055, h * 0.62 + 0.035]) for (let i = 0; i < 3; i++) {
    const x = -w / 2 + 0.2 + rnd() * (w - 0.4), m = rnd() < 0.5 ? stone : dark, r0 = 0.04 + rnd() * 0.04, hh = 0.06 + rnd() * 0.12;
    lathe(k, m, [[0, 0], [r0, 0], [r0 * 1.1, hh * 0.6], [r0 * 0.7, hh], [0, hh]], x, y, -d * 0.1, 24);
  }
}

/** Library entries for the showcase pieces (merged into CATALOG). `noCollide`: lies under / hangs in front of other things. */
const DECOR_CATALOG = {
  rug: { name: 'Area rug', cat: 'decor', dims: [2.4, 1.7, 0.012], color: '#d8d1c4', mat: 'fabric', noCollide: true, build: BD.rug },
  plant: { name: 'Potted plant', cat: 'decor', dims: [0.7, 0.7, 1.7], color: '#c9c2b6', mat: 'ceramic', variants: { olive: 'Olive tree', fiddle: 'Fiddle-leaf fig', palm: 'Kentia palm', monstera: 'Monstera', snake: 'Snake plant' }, variant: 'olive', build: BD.plant },
  curtain: { name: 'Sheer curtain (wave)', cat: 'decor', dims: [2.8, 0.14, 2.58], color: '#f1ede4', mat: 'linen', noCollide: true, variants: { sheer: 'Sheer only', panels: 'Sheer + side panels' }, variant: 'sheer', build: BD.curtain },
  artFrame: { name: 'Framed artwork', cat: 'decor', dims: [1.0, 0.03, 0.75], color: '#2b2a28', mat: 'wood', mount: 'wall', elev: 1.2, variants: ART_VARIANTS, variant: 'mono', build: BD.artFrame },
  featureWall: { name: 'Feature wall panel', cat: 'decor', dims: [1.8, 0.04, 2.6], color: '#c8ad86', mat: 'wood', variants: { slats: 'Timber slats', fluted: 'Fluted panel', shoji: 'Backlit shoji', slab: 'Stone / plaster slab' }, variant: 'slats', build: BD.featureWall },
  pendantDeco: { name: 'Designer pendant', cat: 'decor', dims: [0.45, 0.45, 0.9], color: '#d8cfbf', mat: 'paper', mount: 'ceiling', variants: { paper: 'Washi lantern', globe: 'Opal globe', cluster: 'Globe cluster', linear: 'Linear bar', rattan: 'Rattan dome', mini: 'Mini cone' }, variant: 'paper', build: BD.pendantDeco },
  tableLamp: { name: 'Table lamp', cat: 'decor', dims: [0.3, 0.3, 0.48], color: '#d8d0c2', mat: 'ceramic', variants: { ceramic: 'Ceramic + linen drum', mushroom: 'Opal mushroom', paper: 'Washi orb' }, variant: 'ceramic', noCollide: true, build: BD.tableLamp },
  decorSet: { name: 'Table styling (decor)', cat: 'decor', dims: [0.5, 0.3, 0.3], color: '#e4ddd1', mat: 'ceramic', variants: { ceramics: 'Ceramics', books: 'Books + sculpture', vase: 'Vase + branches' }, variant: 'ceramics', noCollide: true, build: BD.decorSet },
  cushions: { name: 'Throw cushions', cat: 'decor', dims: [1.8, 0.3, 0.45], color: '#cfc5b3', mat: 'linen', noCollide: true, build: BD.cushions },
  loungeChair: { name: 'Lounge chair', cat: 'living', dims: [0.75, 0.82, 0.78], color: '#d6cdbd', mat: 'linen', variants: { upholstered: 'Upholstered back', cane: 'Rattan cane back' }, variant: 'upholstered', build: BD.loungeChair },
  sofaCurve: { name: 'Curved sofa', cat: 'living', dims: [2.4, 1.3, 0.75], color: '#e7e0d3', mat: 'boucle', build: BD.sofaCurve },
  diningRound: { name: 'Round pedestal table', cat: 'dining', dims: [1.2, 1.2, 0.75], color: '#e9e2d6', mat: 'travertine', build: BD.diningRound },
  downlights: { name: 'Recessed downlights (array)', cat: 'decor', dims: [2.4, 2.4, 0.02], color: '#f3f2ee', mat: 'lacquer', mount: 'ceiling', thumbBelow: true, noCollide: true, build: BD.downlights },
  coveLight: { name: 'Perimeter cove light', cat: 'decor', dims: [3.2, 3.6, 0.14], color: '#f4f3ef', mat: 'lacquer', mount: 'ceiling', thumbBelow: true, noCollide: true, build: BD.coveLight },
  upperCabinet: { name: 'Kitchen wall unit', cat: 'kitchen', dims: [0.8, 0.35, 0.7], color: PAL_WHITE, mat: 'lacquer', mount: 'wall', elev: 1.5, variants: { doors: 'Doors + under-light', shelf: 'Open shelves', hood: 'Integrated hood' }, variant: 'doors', build: BD.upperCabinet },
};
Object.assign(CATALOG, DECOR_CATALOG);
CATEGORIES.decor = 'Decor & lighting';
