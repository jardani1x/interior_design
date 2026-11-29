
/* =====================================================================
   7. LIGHTING, MEASUREMENT, HISTORY & PERSISTENCE
   ===================================================================== */
const LIGHT_PRESETS = { warm: { label: 'Warm 2700K', color: '#ffd9b0' }, neutral: { label: 'Neutral 4000K', color: '#fff0de' }, cool: { label: 'Cool 6500K', color: '#e8f0ff' } };

class Lighting {
  constructor(app) {
    this.app = app; this.group = new THREE.Group(); this.group.name = 'lights';
    this.hemi = new THREE.HemisphereLight('#e3ecf6', '#b3a38f', 0.9); this.group.add(this.hemi);
    this.sun = new THREE.DirectionalLight('#fff1dc', 2.6); this.sun.castShadow = true;
    Object.assign(this.sun.shadow.mapSize, { width: 2048, height: 2048 });
    Object.assign(this.sun.shadow, { bias: -0.0004, normalBias: 0.025, radius: 3 });
    const sc = this.sun.shadow.camera; Object.assign(sc, { left: -11, right: 11, top: 11, bottom: -11, near: 0.5, far: 60 }); sc.updateProjectionMatrix();
    this.group.add(this.sun, this.sun.target);
    this.roomLights = new Map();
  }
  build() {
    for (const l of this.roomLights.values()) this.group.remove(l);
    this.roomLights.clear();
    const H = this.app.state.plan.wallHeight;
    for (const r of this.app.state.plan.rooms) {
      if (r.external) continue;
      const b = polyBounds(r.poly); const l = new THREE.PointLight('#ffc98f', 0, 9, 2);
      l.position.set(b.cx, H - 0.3, b.cz); this.group.add(l); this.roomLights.set(r.id, l);
    }
    this.apply();
  }
  apply() {
    const L = this.app.state.design.lighting; const night = L.mode === 'night';
    const b = this.app.camera ? this.app.camera.bounds() : { cx: 6.3, cz: 4.3 };
    const col = LIGHT_PRESETS[L.preset]?.color || LIGHT_PRESETS.warm.color;
    if (night) {
      this.sun.color.set('#9fb4ff'); this.sun.intensity = 0.18 * L.sun;
      this.sun.position.set(b.cx - 6, 14, b.cz + 8); this.hemi.intensity = 0.12; this.hemi.color.set('#6d80a8'); this.hemi.groundColor.set('#2a2622');
      this.app.scene.background = new THREE.Color('#0e1522'); this.app.mats.setEnvIntensity(0.05);
    } else {
      const t = clamp((L.time - 7) / 12, 0, 1), th = t * Math.PI; const elev = Math.sin(th) * 68 * DEG + 12 * DEG; const R = 22;
      this.sun.color.set(t < 0.15 || t > 0.85 ? '#ffd6a8' : '#fff3e2');
      this.sun.position.set(b.cx + Math.cos(th) * R * Math.cos(elev), Math.sin(elev) * R, b.cz + R * 0.35 * Math.cos(elev));
      this.sun.intensity = 2.6 * L.sun; this.hemi.intensity = 0.85; this.hemi.color.set('#e3ecf6'); this.hemi.groundColor.set('#b3a38f');
      this.app.scene.background = new THREE.Color('#dce5ee'); this.app.mats.setEnvIntensity(0.45);
    }
    this.sun.target.position.set(b.cx, 0, b.cz); this.sun.target.updateMatrixWorld();
    const on = L.ceilingLights && (night || L.dayLights);
    // a backlit stretch ceiling replaces that room's ordinary ceiling light
    const stretched = new Set(this.app.state.design.furniture.filter((f) => f.type === 'stretchCeiling').map((f) => this.app.arch?.roomAt(f.x, f.z)?.id).filter(Boolean));
    for (const [id, l] of this.roomLights) { l.color.set(col); l.intensity = on && !stretched.has(id) ? (night ? 7 : 3) * L.indoor : 0; }
    this.app.mats.setStretch(L.ceilingLights, night, col, L.indoor);
    if (this.app.furniture) for (const n of this.app.furniture.nodes.values()) { if (n.area.length) this.applyAreaLights(n.area); if (n.lights?.length) this.applyItemLights(n.lights); }
    this.app.mats.setNight(night, col);
    if (this.app.ground) this.app.ground.material.color.set(night ? '#2a2d33' : '#d9d5cd');
  }
}

Lighting.prototype.applyAreaLights = function (lights) {
  const L = this.app.state.design.lighting, night = L.mode === 'night';
  const col = LIGHT_PRESETS[L.preset]?.color || LIGHT_PRESETS.warm.color;
  for (const a of lights) { a.color.set(col); a.intensity = L.ceilingLights ? (night ? 1.5 : 0.8) * L.indoor : 0; }
};

/** Decorative item lights (pendants, lamps, cove, under-cabinet, downlight arrays) in the live view: on with the ceiling lights,
    full at night, dimmed by day unless 'lights on by day'. ptOnly lights stay hidden here (the ray tracer turns them on). */
Lighting.prototype.applyItemLights = function (lights) {
  const L = this.app.state.design.lighting, night = L.mode === 'night', on = L.ceilingLights && (night || L.dayLights);
  const col = LIGHT_PRESETS[L.preset]?.color || LIGHT_PRESETS.warm.color;
  for (const l of lights) {
    const u = l.userData.itemLight; if (u.ptOnly) { l.intensity = 0; continue; }
    l.color.set(col); const base = u.kind === 'point' ? 2.2 : 0.9;
    l.intensity = on ? base * u.power * (night ? 1 : 0.45) * L.indoor : 0;
  }
};

class MeasureTool {
  constructor(app) {
    this.app = app; this.group = new THREE.Group(); this.group.name = 'measurements';
    this.items = []; this.pending = null; this.pendingDot = null;
    this.lineMat = new THREE.LineBasicMaterial({ color: '#e0702b', depthTest: false });
    this.dotMat = new THREE.MeshBasicMaterial({ color: '#e0702b', depthTest: false });
    this.dotGeo = new THREE.SphereGeometry(0.035, 12, 8);
    this.distGroup = new THREE.Group(); this.distMat = new THREE.LineDashedMaterial({ color: '#2f62d0', dashSize: 0.05, gapSize: 0.035, depthTest: false });
    this.group.add(this.distGroup);
  }
  snapPoint(p) {
    let best = null, bd = 0.15;
    for (const w of this.app.state.plan.walls) for (const q of [w.a, w.b]) { const d = Math.hypot(p.x - q[0], p.z - q[1]); if (d < bd) { bd = d; best = q; } }
    if (best && p.y < 0.3) return new THREE.Vector3(best[0], p.y, best[1]);
    return p;
  }
  dot(p) { const m = new THREE.Mesh(this.dotGeo, this.dotMat); m.position.copy(p); m.renderOrder = 20; m.raycast = noRaycast; return m; }
  label(text, cls) { const el = document.createElement('div'); el.className = 'dim-label ' + cls; el.textContent = text; return new CSS2DObject(el); }
  addPoint(p) {
    p = this.snapPoint(p.clone());
    if (!this.pending) { this.pending = p; this.pendingDot = this.dot(p); this.group.add(this.pendingDot); return null; }
    const a = this.pending, b = p; this.group.remove(this.pendingDot); this.pending = null; this.pendingDot = null;
    const g = new THREE.Group(); const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([a, b]), this.lineMat); line.renderOrder = 20; line.raycast = noRaycast;
    g.add(line, this.dot(a), this.dot(b));
    const d = a.distanceTo(b); const lab = this.label(`${d.toFixed(2)} m`, 'measure'); lab.position.copy(a).add(b).multiplyScalar(0.5); g.add(lab);
    this.group.add(g); const rec = { id: uid('m'), a: a.toArray(), b: b.toArray(), d, g }; this.items.push(rec); return rec;
  }
  cancelPending() { if (this.pendingDot) this.group.remove(this.pendingDot); this.pending = null; this.pendingDot = null; }
  remove(id) { const i = this.items.findIndex((m) => m.id === id); if (i < 0) return; const m = this.items[i]; m.g.traverse((o) => o.element?.remove()); this.group.remove(m.g); m.g.children[0].geometry.dispose(); this.items.splice(i, 1); }
  clear() { [...this.items].forEach((m) => this.remove(m.id)); this.cancelPending(); }
  /** Dashed furniture→wall distance guides for the selected item. */
  showDistances(it) {
    this.distGroup.children.slice().forEach((c) => { this.distGroup.remove(c); c.traverse((o) => { o.element?.remove(); if (o.isLine) o.geometry.dispose(); }); });
    if (!it || !this.app.view.measurements || this.app.camera.mode === 'walk') return;
    for (const d of this.app.furniture.wallDistances(it)) {
      if (d.dist > 6) continue;
      const y = Math.min(d.y, 0.06 + (this.app.camera.mode === 'plan' ? it.h : 0));
      const from = new THREE.Vector3(it.x + d.dir[0] * d.half, y, it.z + d.dir[1] * d.half), to = new THREE.Vector3(d.point.x, y, d.point.z);
      const ln = new THREE.Line(new THREE.BufferGeometry().setFromPoints([from, to]), this.distMat); ln.computeLineDistances(); ln.renderOrder = 19; ln.raycast = noRaycast;
      const lab = this.label(fmtCm(d.dist), ''); lab.position.copy(from).add(to).multiplyScalar(0.5);
      const g = new THREE.Group(); g.add(ln, lab); this.distGroup.add(g);
    }
  }
}

/** Snapshot-based undo/redo of the whole serialisable state. */
class History {
  constructor(app) { this.app = app; this.undoStack = []; this.redoStack = []; this.current = null; this.max = 120; }
  snap() { return JSON.stringify({ plan: this.app.state.plan, design: this.app.state.design }); }
  reset() { this.undoStack = []; this.redoStack = []; this.current = this.snap(); this.app.ui?.updateHistoryButtons(); }
  commit(label = '') {
    const s = this.snap(); if (s === this.current) return false;
    this.undoStack.push(this.current); if (this.undoStack.length > this.max) this.undoStack.shift();
    this.current = s; this.redoStack = []; this.app.ui?.updateHistoryButtons(); this.app.scheduleAutosave(); return true;
  }
  undo() { if (!this.undoStack.length) return; this.redoStack.push(this.current); this.current = this.undoStack.pop(); this.app.restore(JSON.parse(this.current)); this.app.ui?.updateHistoryButtons(); this.app.scheduleAutosave(); }
  redo() { if (!this.redoStack.length) return; this.undoStack.push(this.current); this.current = this.redoStack.pop(); this.app.restore(JSON.parse(this.current)); this.app.ui?.updateHistoryButtons(); this.app.scheduleAutosave(); }
}

const Persistence = {
  wrap(state) { return { app: APP_ID, schemaVersion: SCHEMA_VERSION, savedAt: new Date().toISOString(), plan: state.plan, design: state.design }; },
  /** Upgrade older files. Add a case per future schema version. */
  migrate(data) {
    if (!data || typeof data !== 'object') throw new Error('File is not a JSON object.');
    if (data.app !== APP_ID) throw new Error('This file was not created by HDB 3D Designer.');
    let v = data.schemaVersion | 0;
    if (v > SCHEMA_VERSION) throw new Error(`File uses schema v${v}; this app supports up to v${SCHEMA_VERSION}.`);
    // if (v === 1) { …transform to v2…; v = 2; }
    data.schemaVersion = v; return data;
  },
  validate(data) {
    const p = data.plan, d = data.design; const errs = [];
    if (!p || !Array.isArray(p.walls) || !Array.isArray(p.rooms)) errs.push('Missing plan walls/rooms.');
    if (!d || !Array.isArray(d.furniture)) errs.push('Missing furniture list.');
    if (errs.length) throw new Error(errs.join(' '));
    const bad = d.furniture.filter((f) => !CATALOG[f.type]); d.furniture = d.furniture.filter((f) => CATALOG[f.type]);
    for (const f of d.furniture) {
      const def = CATALOG[f.type], [w0, d0, h0] = def.dims;
      f.id = typeof f.id === 'string' && f.id ? f.id : uid('f'); f.name = typeof f.name === 'string' && f.name ? f.name.slice(0, 60) : def.name;
      f.w ??= w0; f.d ??= d0; f.h ??= h0; f.rot ??= 0; f.elev ??= def.mount === 'ceiling' ? (p.wallHeight || 2.6) - f.h : (def.elev ?? 0);
      if (def.radius) f.r = clamp(+f.r || def.radius, 0.02, 0.3);
      if (def.variants && !def.variants[f.variant]) f.variant = def.variant;
      if (!/^#[0-9a-f]{6}$/i.test(f.color || '')) f.color = def.color; if (!FURN_MATERIALS[f.material]) f.material = def.mat;
      f.origin ??= { x: f.x, z: f.z, rot: f.rot, elev: f.elev, w: f.w, d: f.d, h: f.h };
    }
    const ids = new Set(); for (const f of d.furniture) { if (ids.has(f.id)) f.id = uid('f'); ids.add(f.id); }
    if (!(p.wallHeight > 1.8 && p.wallHeight < 5)) p.wallHeight = 2.6; p.calibration ??= { factor: 1, history: [] }; p.columns ??= [];
    for (const f of d.furniture) for (const k of ['x', 'z', 'rot', 'w', 'd', 'h', 'elev']) if (typeof f[k] !== 'number' || !isFinite(f[k])) throw new Error(`Furniture ${f.id || f.type} has invalid ${k}.`);
    d.floors = d.floors || {}; d.walls = d.walls || {}; d.doors = d.doors || {};
    d.lighting = { ...defaultLighting(), ...(d.lighting || {}) };
    if (d.theme && (typeof d.theme !== 'object' || Array.isArray(d.theme))) delete d.theme;
    if (d.theme) for (const [code, v] of Object.entries(d.theme)) if (!PALETTE_DEFAULT[code] || !Array.isArray(v) || !(v[0] === 'std' || FURN_MATERIALS[v[0]]) || !/^#[0-9a-f]{6}$/i.test(v[1] || '')) delete d.theme[code];
    return { data, skipped: bad.length };
  },
  save(state) { localStorage.setItem(STORAGE_KEY, JSON.stringify(this.wrap(state))); },
  load() { const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return null; return this.validate(this.migrate(JSON.parse(raw))).data; },
  download(name, blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500); },
};
function defaultLighting() { return { mode: 'day', preset: 'warm', indoor: 1, sun: 1, time: 15, ceilingLights: true, dayLights: false }; }
function defaultDesign(plan) {
  return {
    furniture: DEFAULT_FURNITURE_SPEC.map(([t, x, z, r, ov]) => makeItem(t, x, z, r, ov || {}, plan.wallHeight)),
    floors: {}, walls: {}, doors: {}, lighting: defaultLighting(), style: 'original',
  };
}
