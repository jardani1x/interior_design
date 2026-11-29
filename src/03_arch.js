
/* =====================================================================
   3. ARCHITECTURE BUILDER — generates every floor, wall, door, window,
   column and ceiling from PLAN data. Never hard-codes geometry.
   ===================================================================== */
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 20);
const noRaycast = () => {};

function wallFrame(w) {
  const dx0 = w.b[0] - w.a[0], dz0 = w.b[1] - w.a[1]; const len = Math.hypot(dx0, dz0) || 1e-6;
  const dx = dx0 / len, dz = dz0 / len;
  return { ax: w.a[0], az: w.a[1], dx, dz, len, ang: Math.atan2(-dz, dx), nx: -dz, nz: dx };
}
function boxMesh(mat, w, h, d, x, y, z, parent) {
  const m = new THREE.Mesh(UNIT_BOX, mat); m.scale.set(w, h, d); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; if (parent) parent.add(m); return m;
}

class Architecture {
  constructor(app) {
    this.app = app; this.mats = app.mats;
    this.root = new THREE.Group(); this.root.name = 'architecture';
    ['floors', 'walls', 'openings', 'columns', 'ceilings', 'planOnly', 'overlays', 'labels'].forEach((k) => { this[k] = new THREE.Group(); this[k].name = k; this.root.add(this[k]); });
    this.floorMeshes = new Map(); this.wallMeshes = []; this.doorLeaves = []; this.doors = new Map();
    this.openingObjs = []; this.colliders = []; this.roomLabels = new Map(); this.wallLabels = []; this.disposables = [];
    this.wallMode = 'cutaway'; this.cutPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 1.05);
    this.roomHighlight = null; this.wallHighlight = null;
  }
  get plan() { return this.app.state.plan; }
  get design() { return this.app.state.design; }
  H() { return this.plan.wallHeight; }

  roomAt(x, z, includeExternal = true) {
    for (const r of this.plan.rooms) if ((includeExternal || !r.external) && pointInPoly(x, z, r.poly)) return r;
    return null;
  }
  /** Which room each side of a wall faces (sampled at the midpoint). */
  sideRoom(w, side) {
    const f = wallFrame(w); const off = (w.t / 2 + 0.15) * side;
    for (const s of [0.5, 0.25, 0.75]) {
      const r = this.roomAt(f.ax + f.dx * f.len * s + f.nx * off, f.az + f.dz * f.len * s + f.nz * off);
      if (r) return r;
    }
    return null;
  }
  defaultSide(w, side) {
    const r = this.sideRoom(w, side);
    if (!r || r.external) return { finish: 'paint', color: '#e4e0d8' };
    if (r.type === 'bath') return { finish: 'tiles', color: WALL_DEFAULT.bath };
    if (r.type === 'kitchen') return { finish: 'paint', color: WALL_DEFAULT.kitchen };
    if (r.type === 'shelter') return { finish: 'concrete', color: '#d6d3cd' };
    return { finish: 'paint', color: WALL_DEFAULT.paint };
  }
  sideFinish(w, side) {
    const o = this.design.walls?.[w.id]?.[side > 0 ? 'pos' : 'neg'];
    return o ? { ...this.defaultSide(w, side), ...o } : this.defaultSide(w, side);
  }

  /* ---------------- full build ---------------- */
  build() {
    this.disposeAll();
    [this.floors, this.walls, this.openings, this.columns, this.ceilings, this.planOnly, this.overlays].forEach((g) => g.clear());
    this.labels.children.slice().forEach((c) => { this.labels.remove(c); c.element?.remove(); });
    this.floorMeshes.clear(); this.wallMeshes = []; this.doorLeaves = []; this.doors.clear(); this.openingObjs = []; this.roomLabels.clear(); this.wallLabels = [];
    this.buildFloors(); this.buildCeilings(); this.buildOpenings(); this.buildWalls(); this.buildColliders(); this.buildLabels();
    this.applyWallMode(this.wallMode, true);
  }
  disposeAll() { this.disposables.forEach((g) => g.dispose()); this.disposables = []; }
  track(g) { this.disposables.push(g); return g; }

  buildFloors() {
    for (const r of this.plan.rooms) {
      const shape = new THREE.Shape(r.poly.map(([x, z]) => new THREE.Vector2(x, -z)));
      const geo = this.track(new THREE.ShapeGeometry(shape));
      const mesh = new THREE.Mesh(geo, this.mats.floor(this.design.floors?.[r.id] || r.floor));
      mesh.rotation.x = -Math.PI / 2; mesh.position.y = r.external ? -0.04 : 0;
      mesh.receiveShadow = true; mesh.userData = { kind: 'floor', roomId: r.id };
      this.floors.add(mesh); this.floorMeshes.set(r.id, mesh);
    }
  }
  setFloorFinish(roomId, finish) { const m = this.floorMeshes.get(roomId); if (m) m.material = this.mats.floor(finish); }

  buildCeilings() {
    const mat = this.mats.std('#f7f6f2', 0.95);
    for (const r of this.plan.rooms) {
      if (r.external) continue;
      const shape = new THREE.Shape(r.poly.map(([x, z]) => new THREE.Vector2(x, z)));
      const geo = this.track(new THREE.ShapeGeometry(shape)); geo.rotateX(Math.PI / 2);
      const mesh = new THREE.Mesh(geo, mat); mesh.position.y = this.H(); mesh.castShadow = true; mesh.receiveShadow = true; mesh.raycast = noRaycast;
      this.ceilings.add(mesh);
    }
    this.ceilings.visible = false;
  }

  /** Split a wall into solid pieces around its openings: [{s0,s1,y0,y1}] in wall-local metres. */
  pieces(w, cutH = Infinity) {
    const f = wallFrame(w); const H = w.h ?? this.H(); const ext = w.t / 2;
    const ops = (w.openings || []).map((o) => ({ s0: o.offset - o.width / 2, s1: o.offset + o.width / 2, y0: o.type === 'door' ? 0 : o.sill, y1: (o.type === 'door' ? 0 : o.sill) + o.height })).sort((a, b) => a.s0 - b.s0);
    const out = []; let cur = -ext;
    for (const o of ops) {
      if (o.s0 > cur + 1e-4) out.push({ s0: cur, s1: o.s0, y0: 0, y1: H });
      if (o.y0 > 0) out.push({ s0: o.s0, s1: o.s1, y0: 0, y1: o.y0 });
      if (o.y1 < H) out.push({ s0: o.s0, s1: o.s1, y0: o.y1, y1: H });
      cur = Math.max(cur, o.s1);
    }
    if (f.len + ext > cur + 1e-4) out.push({ s0: cur, s1: f.len + ext, y0: 0, y1: H });
    return out.map((p) => ({ ...p, y1: Math.min(p.y1, cutH) })).filter((p) => p.y1 - p.y0 > 0.002 && p.s1 - p.s0 > 0.002);
  }
  cutFor(w) {
    const H = w.h ?? this.H();
    if (this.wallMode === 'cutaway') return Math.min(H, 1.05);
    if (this.wallMode === 'dollhouse') return (w.kind === 'interior') ? H : Math.min(H, 0.22);
    return H;
  }

  buildWalls() {
    // dispose the previous wall / column boxes (pre-existing leak: every repaint / undo re-created them without disposal)
    const old = new Set(); for (const grp of [this.walls, this.columns]) for (const m of grp.children) if (m.geometry) { m.geometry.dispose(); old.add(m.geometry); }
    if (old.size) this.disposables = this.disposables.filter((g) => !old.has(g));
    this.walls.clear(); this.columns.clear(); this.wallMeshes = [];
    const cap = this.mats.wallCap();
    for (const w of this.plan.walls) {
      const f = wallFrame(w); const cut = this.cutFor(w);
      const sp = this.sideFinish(w, 1), sn = this.sideFinish(w, -1);
      const mp = this.mats.wall(sp.finish, sp.color), mn = this.mats.wall(sn.finish, sn.color);
      const mats = [mp, mn, cap, cap, mp, mn];
      for (const p of this.pieces(w, cut)) {
        const L = p.s1 - p.s0, h = p.y1 - p.y0;
        const geo = this.track(new THREE.BoxGeometry(L, h, w.t));
        const uv = geo.attributes.uv;
        for (let face = 0; face < 6; face++) for (let k = 0; k < 4; k++) {
          const i = face * 4 + k; let u = uv.getX(i), v = uv.getY(i);
          if (face >= 4) { u = u * L + p.s0; v = v * h + p.y0; } else if (face <= 1) { u = u * w.t; v = v * h + p.y0; } else { u = u * L + p.s0; v = v * w.t; }
          uv.setXY(i, u, v);
        }
        const mesh = new THREE.Mesh(geo, mats);
        const sm = (p.s0 + p.s1) / 2;
        mesh.position.set(f.ax + f.dx * sm, (p.y0 + p.y1) / 2, f.az + f.dz * sm); mesh.rotation.y = f.ang;
        mesh.castShadow = true; mesh.receiveShadow = true; mesh.userData = { kind: 'wall', wallId: w.id };
        this.walls.add(mesh); this.wallMeshes.push(mesh);
      }
    }
    const colMat = this.mats.wall('paint', '#e4e0d8');
    for (const c of this.plan.columns || []) {
      const h = this.wallMode === 'full' || this.wallMode === 'transparent' ? this.H() : this.wallMode === 'dollhouse' ? 0.22 : 1.05;
      const geo = this.track(new THREE.BoxGeometry(c.x1 - c.x0, h, c.z1 - c.z0));
      const m = new THREE.Mesh(geo, [colMat, colMat, cap, cap, colMat, colMat]);
      m.position.set((c.x0 + c.x1) / 2, h / 2, (c.z0 + c.z1) / 2); m.castShadow = m.receiveShadow = true; m.raycast = noRaycast;
      this.columns.add(m);
    }
    if (this.app.selection?.type === 'wall') this.highlightWall(this.app.selection.id);
  }

  /** Full-height collision boxes (independent of the display mode). */
  buildColliders() {
    this.colliders = [];
    for (const w of this.plan.walls) {
      const f = wallFrame(w);
      for (const p of this.pieces(w)) {
        const sm = (p.s0 + p.s1) / 2;
        this.colliders.push({ cx: f.ax + f.dx * sm, cz: f.az + f.dz * sm, hx: (p.s1 - p.s0) / 2, hz: w.t / 2, ang: f.ang, y0: p.y0, y1: p.y1, wallId: w.id });
      }
    }
    for (const c of this.plan.columns || []) this.colliders.push({ cx: (c.x0 + c.x1) / 2, cz: (c.z0 + c.z1) / 2, hx: (c.x1 - c.x0) / 2, hz: (c.z1 - c.z0) / 2, ang: 0, y0: 0, y1: this.H(), wallId: c.id });
  }

  /* ---------------- doors & windows ---------------- */
  buildOpenings() {
    for (const w of this.plan.walls) for (const o of w.openings || []) (o.type === 'door' ? this.buildDoor(w, o) : this.buildWindow(w, o));
  }
  interiorSide(w) {
    const p = this.sideRoom(w, 1), n = this.sideRoom(w, -1);
    if (p && !p.external && !(n && !n.external)) return 1;
    if (n && !n.external && !(p && !p.external)) return -1;
    if (p?.type === 'bath') return 1; if (n?.type === 'bath') return -1;
    return 1;
  }
  buildDoor(w, o) {
    const f = wallFrame(w); const g = new THREE.Group(); g.position.set(f.ax, 0, f.az); g.rotation.y = f.ang;
    const s0 = o.offset - o.width / 2, s1 = o.offset + o.width / 2, H = o.height;
    const styles = {
      main: { leaf: '#6a4733', frame: '#4b3426', thick: 0.05 }, bedroom: { leaf: '#ebe5d9', frame: '#d9d1c2', thick: 0.04 },
      bathroom: { leaf: '#ddd7cc', frame: '#cfc7b8', thick: 0.04 }, utility: { leaf: '#e3ded4', frame: '#d0c9bc', thick: 0.04 },
      shelter: { leaf: '#8a9097', frame: '#6f757c', thick: 0.06, metal: true },
    };
    const st = styles[o.kind] || styles.bedroom;
    const frameMat = this.mats.arch('frame|' + o.kind, () => new THREE.MeshStandardMaterial({ color: st.frame, roughness: st.metal ? 0.45 : 0.6, metalness: st.metal ? 0.6 : 0 }));
    const leafMat = this.mats.arch('leaf|' + o.kind, () => new THREE.MeshStandardMaterial({ color: st.leaf, roughness: st.metal ? 0.4 : 0.55, metalness: st.metal ? 0.65 : 0, map: o.kind === 'main' ? this.app.tex.furniture('f_wood') : null }));
    const chrome = this.mats.arch('chrome', () => new THREE.MeshStandardMaterial({ color: '#c9cdd1', roughness: 0.25, metalness: 0.95 }));
    const fd = w.t + 0.02, fw = 0.04;
    boxMesh(frameMat, fw, H, fd, s0 + fw / 2, H / 2, 0, g); boxMesh(frameMat, fw, H, fd, s1 - fw / 2, H / 2, 0, g); boxMesh(frameMat, o.width, fw, fd, o.offset, H - fw / 2, 0, g);
    const dir = o.hinge === 'a' ? 1 : -1;
    const leafW = o.width - 2 * fw - 0.01, leafH = H - fw - 0.012, th = st.thick;
    const zOff = o.swing * (w.t / 2 - th / 2 - 0.004);
    const pivot = new THREE.Group(); pivot.position.set(o.hinge === 'a' ? s0 + fw : s1 - fw, 0.006, zOff); g.add(pivot);
    const leaf = boxMesh(leafMat, leafW, leafH, th, dir * leafW / 2, leafH / 2, 0, pivot); leaf.userData = { kind: 'door', doorId: o.id };
    const parts = [leaf];
    for (const sd of [1, -1]) {
      const hnd = boxMesh(chrome, 0.12, 0.02, 0.02, dir * (leafW - 0.11), 1.0, sd * (th / 2 + 0.03), pivot); hnd.userData = leaf.userData; parts.push(hnd);
      const rose = boxMesh(chrome, 0.05, 0.05, 0.01, dir * (leafW - 0.07), 1.0, sd * (th / 2 + 0.008), pivot); rose.userData = leaf.userData;
    }
    if (o.kind === 'bathroom') { const v = boxMesh(this.mats.arch('vent', () => new THREE.MeshStandardMaterial({ color: '#8d877d', roughness: 0.8 })), leafW * 0.55, 0.16, th + 0.004, dir * leafW / 2, 0.22, 0, pivot); v.userData = leaf.userData; }
    if (o.kind === 'shelter') for (const y of [0.55, 1.55]) { const b = boxMesh(chrome, leafW * 0.5, 0.04, 0.04, dir * leafW * 0.62, y, o.swing * (th / 2 + 0.03), pivot); b.userData = leaf.userData; }
    if (o.kind === 'main') { const pp = boxMesh(chrome, 0.03, 0.03, th + 0.006, dir * leafW / 2, 1.55, 0, pivot); pp.userData = leaf.userData; }
    this.doorLeaves.push(...pivot.children.filter((c) => c.userData.doorId));
    // optional metal gate on the outside (main entrance)
    let gatePivot = null;
    if (o.gate) {
      const gMat = this.mats.arch('gate', () => new THREE.MeshStandardMaterial({ color: '#3e4349', roughness: 0.45, metalness: 0.7 }));
      gatePivot = new THREE.Group(); const gz = -o.swing * (w.t / 2 + 0.03);
      gatePivot.position.set(o.hinge === 'a' ? s0 + fw : s1 - fw, 0.01, gz); g.add(gatePivot);
      const gw = leafW, gh = leafH - 0.02;
      for (const [x, y, ww, hh] of [[gw / 2, 0.03, gw, 0.04], [gw / 2, gh - 0.02, gw, 0.04], [0.02, gh / 2, 0.04, gh], [gw - 0.02, gh / 2, 0.04, gh], [gw / 2, gh * 0.45, gw, 0.03]]) {
        const m = boxMesh(gMat, ww, hh, 0.03, dir * x, y, 0, gatePivot); m.userData = { kind: 'door', doorId: o.id };
      }
      for (let x = 0.12; x < gw - 0.06; x += 0.11) { const m = boxMesh(gMat, 0.015, gh - 0.06, 0.015, dir * x, gh / 2, 0, gatePivot); m.userData = { kind: 'door', doorId: o.id }; }
      this.doorLeaves.push(...gatePivot.children);
    }
    // plan-view swing arc
    const pts = []; const r = leafW, hx = pivot.position.x;
    for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI / 2; pts.push(new THREE.Vector3(hx + dir * r * Math.cos(a), 0.03, zOff + o.swing * r * Math.sin(a))); }
    const arc = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: '#4a5260', dashSize: 0.06, gapSize: 0.04 }));
    arc.computeLineDistances(); this.track(arc.geometry); arc.raycast = noRaycast;
    const arcG = new THREE.Group(); arcG.position.copy(g.position); arcG.rotation.copy(g.rotation); arcG.add(arc); this.planOnly.add(arcG);
    this.openings.add(g);
    const open = this.design.doors?.[o.id] ?? (o.kind !== 'main' && o.kind !== 'shelter');
    const d = { id: o.id, op: o, wall: w, pivot, gatePivot, sign: -o.swing * dir, t: open ? 1 : 0, target: open ? 1 : 0, exterior: w.kind !== 'interior', group: g };
    this.doors.set(o.id, d); this.applyDoor(d);
    this.openingObjs.push({ group: g, exterior: w.kind !== 'interior' });
  }
  applyDoor(d) {
    const e = d.t * d.t * (3 - 2 * d.t);
    d.pivot.rotation.y = d.sign * (Math.PI / 2) * e;
    if (d.gatePivot) d.gatePivot.rotation.y = -d.sign * (Math.PI / 2) * 0.98 * e;
  }
  toggleDoor(id, force) {
    const d = this.doors.get(id); if (!d) return;
    d.target = force !== undefined ? (force ? 1 : 0) : (d.target > 0.5 ? 0 : 1);
    this.design.doors = this.design.doors || {}; this.design.doors[id] = d.target > 0.5;
  }
  syncDoorsFromDesign(instant) {
    for (const d of this.doors.values()) {
      const open = this.design.doors?.[d.id] ?? (d.op.kind !== 'main' && d.op.kind !== 'shelter');
      d.target = open ? 1 : 0; if (instant) { d.t = d.target; this.applyDoor(d); }
    }
  }
  update(dt) {
    for (const d of this.doors.values()) {
      if (d.t === d.target) continue;
      const step = dt * 1.8; d.t = d.target > d.t ? Math.min(d.target, d.t + step) : Math.max(d.target, d.t - step);
      this.applyDoor(d);
    }
  }
  buildWindow(w, o) {
    const f = wallFrame(w); const g = new THREE.Group(); g.position.set(f.ax, 0, f.az); g.rotation.y = f.ang;
    const fm = this.mats.arch('winframe', () => new THREE.MeshStandardMaterial({ color: '#d6d9dc', roughness: 0.35, metalness: 0.6 }));
    const s0 = o.offset - o.width / 2, s1 = o.offset + o.width / 2, y0 = o.sill, y1 = o.sill + o.height, fw = 0.05, fd = 0.07;
    boxMesh(fm, o.width, fw, fd, o.offset, y0 + fw / 2, 0, g); boxMesh(fm, o.width, fw, fd, o.offset, y1 - fw / 2, 0, g);
    boxMesh(fm, fw, o.height, fd, s0 + fw / 2, (y0 + y1) / 2, 0, g); boxMesh(fm, fw, o.height, fd, s1 - fw / 2, (y0 + y1) / 2, 0, g);
    const panes = Math.max(1, Math.round(o.width / 0.75));
    for (let i = 1; i < panes; i++) boxMesh(fm, 0.035, o.height - 2 * fw, fd * 0.8, s0 + (o.width * i) / panes, (y0 + y1) / 2, 0, g);
    if (o.height > 1.0) boxMesh(fm, o.width - 2 * fw, 0.03, fd * 0.8, o.offset, y0 + o.height * 0.72, 0, g);
    const glass = boxMesh(this.mats.glass(), o.width - 2 * fw, o.height - 2 * fw, 0.008, o.offset, (y0 + y1) / 2, 0, g);
    glass.castShadow = false; glass.raycast = noRaycast;
    if (o.sill >= 0.3) {
      const side = this.interiorSide(w);
      const sill = boxMesh(this.mats.arch('sill', () => new THREE.MeshStandardMaterial({ color: '#efede8', roughness: 0.4 })), o.width + 0.08, 0.025, 0.12, o.offset, y0 - 0.0125, side * (w.t / 2 + 0.06) - side * 0.0, g);
      sill.position.z = side * (w.t / 2 + 0.04);
    }
    g.traverse((c) => { if (c.isMesh && c !== glass) c.raycast = noRaycast; });
    this.openings.add(g); this.openingObjs.push({ group: g, exterior: w.kind !== 'interior' });
  }

  /* ---------------- display modes ---------------- */
  applyWallMode(mode, force) {
    if (mode === this.wallMode && !force) return;
    this.wallMode = mode;
    this.mats.setWallTransparent(mode === 'transparent');
    this.mats.setArchClip(mode === 'cutaway' ? [this.cutPlane] : []);
    for (const o of this.openingObjs) o.group.visible = !(mode === 'dollhouse' && o.exterior);
    this.buildWalls();
  }
  rebuildWallMaterials() { this.buildWalls(); }

  /* ---------------- labels & highlights ---------------- */
  buildLabels() {
    for (const r of this.plan.rooms) {
      const el = document.createElement('div'); el.className = 'room-label';
      const obj = new CSS2DObject(el); const [lx, lz] = r.label || [polyBounds(r.poly).cx, polyBounds(r.poly).cz];
      obj.position.set(lx, 0.05, lz); this.labels.add(obj); this.roomLabels.set(r.id, { obj, el, room: r });
    }
    for (const w of this.plan.walls) {
      if (w.kind === 'interior' || w.kind === 'parapet') continue;
      const f = wallFrame(w); if (f.len < 0.9) continue;
      const out = this.sideRoom(w, 1) && !this.sideRoom(w, 1).external ? -1 : 1;
      if (this.sideRoom(w, out)) continue;
      const el = document.createElement('div'); el.className = 'dim-label wall';
      const obj = new CSS2DObject(el);
      obj.position.set(f.ax + f.dx * f.len / 2 + f.nx * out * (w.t / 2 + 0.28), 0.05, f.az + f.dz * f.len / 2 + f.nz * out * (w.t / 2 + 0.28));
      this.labels.add(obj); this.wallLabels.push({ obj, el, wall: w });
    }
    this.refreshLabels();
  }
  roomDims(r) {
    const b = polyBounds(r.poly); const c = r.confirmed || {};
    return { w: b.w, d: b.d, area: polyArea(r.poly), cw: c.w, cd: c.d, lShape: r.poly.length > 4 };
  }
  refreshLabels() {
    const showDims = this.app.view.measurements, showLabels = this.app.view.labels;
    for (const { obj, el, room } of this.roomLabels.values()) {
      const d = this.roomDims(room);
      const w = d.cw ? `✓${d.cw.toFixed(2)}` : `≈${d.w.toFixed(2)}`, dd = d.cd ? `✓${d.cd.toFixed(2)}` : `≈${d.d.toFixed(2)}`;
      el.innerHTML = `<b>${esc(room.name)}</b>` + (showDims ? `<div class="d">${w} × ${dd} m · ≈${d.area.toFixed(1)} m²</div>` : '');
      el.classList.toggle('sel', this.app.selection?.type === 'room' && this.app.selection.id === room.id);
      obj.visible = showLabels && (showDims || !['corridor', 'acledge'].includes(room.id) || this.app.camera?.mode === 'plan');
    }
    for (const { obj, el, wall } of this.wallLabels) { el.textContent = `≈${wallFrame(wall).len.toFixed(2)} m`; obj.visible = showDims && showLabels; }
  }
  highlightRoom(id) {
    if (this.roomHighlight) { this.overlays.remove(this.roomHighlight); this.roomHighlight = null; }
    const fm = this.floorMeshes.get(id); if (!fm) return;
    const m = new THREE.Mesh(fm.geometry, new THREE.MeshBasicMaterial({ color: '#2f62d0', transparent: true, opacity: 0.16, depthWrite: false }));
    m.rotation.copy(fm.rotation); m.position.copy(fm.position); m.position.y += 0.008; m.raycast = noRaycast; m.renderOrder = 2;
    this.overlays.add(m); this.roomHighlight = m;
  }
  highlightWall(id) {
    if (this.wallHighlight) { this.overlays.remove(this.wallHighlight); this.wallHighlight.traverse((c) => c.material?.dispose?.()); this.wallHighlight = null; }
    if (!id) return;
    const w = this.plan.walls.find((x) => x.id === id); if (!w) return;
    const f = wallFrame(w); const H = this.cutFor(w); const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: '#2f62d0', transparent: true, opacity: 0.28, depthWrite: false });
    const m = new THREE.Mesh(UNIT_BOX, mat); m.scale.set(f.len + w.t + 0.02, H + 0.02, w.t + 0.03); m.raycast = noRaycast;
    g.add(m); g.position.set(f.ax + f.dx * f.len / 2, H / 2, f.az + f.dz * f.len / 2); g.rotation.y = f.ang;
    this.overlays.add(g); this.wallHighlight = g;
  }
}
