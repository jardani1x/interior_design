
/* =====================================================================
   5. FURNITURE MANAGER — instances, selection visuals, collision,
   room-boundary detection and snapping. Furniture data lives in
   state.design.furniture and never touches architecture data.
   ===================================================================== */
const EDGE_BOX = new THREE.EdgesGeometry(UNIT_BOX);
const FOOT_GEO = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.5, 0, -0.5), new THREE.Vector3(0.5, 0, -0.5), new THREE.Vector3(0.5, 0, 0.5), new THREE.Vector3(-0.5, 0, 0.5)]);
const PLANE_GEO = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);

function makeItem(type, x, z, rot = 0, ov = {}, wallHeight = 2.6) {
  const def = CATALOG[type]; if (!def) throw new Error('Unknown furniture type ' + type);
  const [w, d, h] = def.dims;
  const it = {
    id: uid('f'), type, name: def.name, x, z, rot: normDeg(rot), w, d, h,
    elev: def.mount === 'ceiling' ? wallHeight - (ov.h ?? h) : (def.elev ?? 0),
    color: def.color, material: def.mat,
  };
  if (def.radius) it.r = def.radius;
  if (def.variants) it.variant = def.variant;
  Object.assign(it, ov);
  it.origin = { x: it.x, z: it.z, rot: it.rot, elev: it.elev, w: it.w, d: it.d, h: it.h };
  return it;
}

class FurnitureManager {
  constructor(app) {
    this.app = app; this.group = new THREE.Group(); this.group.name = 'furniture';
    this.nodes = new Map(); this.issues = new Map();
    this.outlineMat = new THREE.LineBasicMaterial({ color: '#2f62d0', depthTest: false, transparent: true });
    this.outlineWarnMat = new THREE.LineBasicMaterial({ color: '#d0402a', depthTest: false, transparent: true });
    this.footMat = new THREE.LineBasicMaterial({ color: '#30353d' });
    this.footCeilMat = new THREE.LineBasicMaterial({ color: '#8b93a0' });
    this.warnMat = new THREE.MeshBasicMaterial({ color: '#e0442b', transparent: true, opacity: 0.35, depthWrite: false });
    this.spinners = [];
  }
  get list() { return this.app.state.design.furniture; }
  get(id) { return this.list.find((f) => f.id === id); }

  rebuildAll() {
    const th = JSON.stringify(this.app.state.design.theme || null);
    if (this._theme !== undefined && th !== this._theme) { this.app.thumbs.clear(); this.app.thumbQueue = null; this._themeChanged = true; } this._theme = th;
    for (const n of this.nodes.values()) { this.group.remove(n.root); this.disposeNode(n); }
    this.nodes.clear(); for (const it of this.list) this.build(it);
    this.refreshWarnings();
    if (this._themeChanged) { this._themeChanged = false; if (document.getElementById('pane-furniture')?.classList.contains('active')) this.app.ensureThumbs(); }
  }
  build(it) {
    const old = this.nodes.get(it.id); if (old) { this.group.remove(old.root); this.disposeNode(old); }
    const def = CATALOG[it.type]; const root = new THREE.Group(); root.userData.itemId = it.id;
    const body = new THREE.Group(); root.add(body);
    this.app.mats.theme = this.app.state.design.theme || null;
    const P = this.app.mats.furniture(it.material, it.color);
    try { def.build(new Kit(body, this.app.mats), { w: it.w, d: it.d, h: it.h, P, r: it.r ?? def.radius, variant: def.variants ? (def.variants[it.variant] ? it.variant : def.variant) : undefined }); }
    catch (e) { console.error('Furniture build failed', it.type, e); new Kit(body, this.app.mats).box(P, it.w, it.h, it.d, 0, it.h / 2, 0); }
    const spin = [], area = [], walkOnly = [], lights = [];
    body.traverse((o) => { o.userData.itemId = it.id; if (o.userData.spin) spin.push(o); if (o.userData.areaLight) area.push(o); if (o.userData.walkOnly) walkOnly.push(o); if (o.userData.itemLight) { lights.push(o); if (o.userData.itemLight.ptOnly) o.visible = false; } });
    const outline = new THREE.LineSegments(EDGE_BOX, this.outlineMat); outline.raycast = noRaycast; outline.renderOrder = 10; outline.visible = false; root.add(outline);
    const foot = new THREE.LineLoop(FOOT_GEO, this.isCeiling(it) ? this.footCeilMat : this.footMat); foot.raycast = noRaycast; foot.renderOrder = 5; root.add(foot);
    const warn = new THREE.Mesh(PLANE_GEO, this.warnMat); warn.raycast = noRaycast; warn.visible = false; warn.renderOrder = 3; root.add(warn);
    const node = { root, body, outline, foot, warn, spin, area, walkOnly, lights };
    if (area.length) this.app.lighting?.applyAreaLights(area);
    if (lights.length) this.app.lighting?.applyItemLights(lights);
    this.nodes.set(it.id, node); this.group.add(root); this.sync(it);
    return node;
  }
  isCeiling(it) { return CATALOG[it.type]?.mount === 'ceiling'; }
  sync(it) {
    const n = this.nodes.get(it.id); if (!n) return;
    n.root.position.set(it.x, it.elev, it.z); n.root.rotation.set(0, it.rot * DEG, 0);
    n.outline.scale.set(it.w + 0.03, it.h + 0.03, it.d + 0.03); n.outline.position.y = it.h / 2;
    n.foot.scale.set(it.w, 1, it.d); n.foot.position.y = it.h + 0.01;
    n.warn.scale.set(it.w + 0.04, 1, it.d + 0.04); n.warn.position.y = -it.elev + 0.012;
    const planMode = this.app.camera?.mode === 'plan';
    n.foot.visible = planMode; n.body.visible = !(planMode && this.isCeiling(it));
    for (const o of n.walkOnly) o.visible = !!this.app.photoMode || (!!this.app.camera && this.app.camera.mode === 'walk'); // ceiling trim only reads from inside
  }
  setPlanMode() { for (const it of this.list) this.sync(it); }
  remove(id) { const n = this.nodes.get(id); if (n) { this.group.remove(n.root); this.disposeNode(n); this.nodes.delete(id); } this.issues.delete(id); }
  disposeNode(n) { releaseGeo(n.body); } // one-off geometries disposed, cached ones lose a ref (evicted when unused)
  update(dt) { for (const n of this.nodes.values()) for (const s of n.spin) s.rotation.y += dt * 2.2; }

  /* ---------- geometry queries ---------- */
  obb(it) { return { cx: it.x, cz: it.z, hx: it.w / 2, hz: it.d / 2, ang: it.rot * DEG }; }
  roomOf(it) { return this.app.arch.roomAt(it.x, it.z); }
  isOutside(it) { return obbCorners(this.obb(it), 0.03).some(([x, z]) => !this.app.arch.roomAt(x, z)); }
  check(it) {
    const o = this.obb(it), y0 = it.elev, y1 = it.elev + it.h;
    const walls = new Set(), items = [];
    if (CATALOG[it.type]?.noCollide) return { walls: [], items, outside: this.isOutside(it), room: this.roomOf(it)?.id || null };
    for (const c of this.app.arch.colliders) if (y0 < c.y1 - 0.01 && y1 > c.y0 + 0.01 && obbOverlap(o, c)) walls.add(c.wallId);
    for (const other of this.list) {
      if (other.id === it.id || CATALOG[other.type]?.noCollide) continue;
      if (y0 < other.elev + other.h - 0.01 && y1 > other.elev + 0.01 && obbOverlap(o, this.obb(other))) items.push(other.id);
    }
    return { walls: [...walls], items, outside: this.isOutside(it), room: this.roomOf(it)?.id || null };
  }
  refreshWarnings() {
    this.issues.clear();
    for (const it of this.list) this.issues.set(it.id, this.check(it));
    for (const it of this.list) {
      const n = this.nodes.get(it.id), is = this.issues.get(it.id); if (!n) continue;
      const bad = is.walls.length || is.items.length || is.outside;
      n.warn.visible = !!bad; n.outline.material = bad ? this.outlineWarnMat : this.outlineMat;
    }
    this.app.lighting?.apply();
  }
  problemCount() { let c = 0; for (const is of this.issues.values()) if (is.walls.length || is.items.length || is.outside) c++; return c; }
  setSelected(id) { for (const [k, n] of this.nodes) n.outline.visible = k === id; }

  /* ---------- snapping ---------- */
  snap(it, x, z) {
    const v = this.app.view;
    if (v.snap) { const g = v.gridSize; x = Math.round(x / g) * g; z = Math.round(z / g) * g; }
    if (v.wallSnap) [x, z] = this.wallSnap(it, x, z);
    return [round(x, 4), round(z, 4)];
  }
  wallSnap(it, x, z, dist = 0.12) {
    const a = it.rot * DEG, [ui, vi] = obbAxes(a); const y0 = it.elev, y1 = it.elev + it.h;
    let usedN = null;
    for (let pass = 0; pass < 2; pass++) {
      let best = null;
      for (const c of this.app.arch.colliders) {
        if (!(y0 < c.y1 && y1 > c.y0)) continue;
        if (Math.abs(Math.sin(2 * (a - c.ang))) > 0.03) continue;
        const [u, n] = obbAxes(c.ang);
        if (usedN && Math.abs(n[0] * usedN[0] + n[1] * usedN[1]) > 0.5) continue;
        const e = it.w / 2 * Math.abs(ui[0] * n[0] + ui[1] * n[1]) + it.d / 2 * Math.abs(vi[0] * n[0] + vi[1] * n[1]);
        const eu = it.w / 2 * Math.abs(ui[0] * u[0] + ui[1] * u[1]) + it.d / 2 * Math.abs(vi[0] * u[0] + vi[1] * u[1]);
        const rx = x - c.cx, rz = z - c.cz, dn = rx * n[0] + rz * n[1], du = rx * u[0] + rz * u[1];
        if (Math.abs(du) > c.hx + eu - 0.05) continue;
        const target = Math.sign(dn || 1) * (c.hz + e), delta = target - dn;
        if (Math.abs(delta) < dist && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, n };
      }
      if (!best) break;
      x += best.n[0] * best.delta; z += best.n[1] * best.delta; usedN = best.n;
    }
    return [x, z];
  }
  /** Distances from each face of the item to the nearest wall (along its local axes). */
  wallDistances(it) {
    const out = []; const a = it.rot * DEG; const [u, v] = obbAxes(a);
    const y = clamp(it.elev + Math.min(it.h / 2, 0.9), 0.05, this.app.state.plan.wallHeight - 0.05);
    const rc = new THREE.Raycaster(); const meshes = this.collisionMeshes();
    for (const [dir, half, label] of [[[v[0], v[1]], it.d / 2, 'Front'], [[-v[0], -v[1]], it.d / 2, 'Back'], [[u[0], u[1]], it.w / 2, 'Right'], [[-u[0], -u[1]], it.w / 2, 'Left']]) {
      rc.set(new THREE.Vector3(it.x, y, it.z), new THREE.Vector3(dir[0], 0, dir[1])); rc.far = 20;
      const hit = rc.intersectObjects(meshes, false)[0];
      if (hit) out.push({ label, dir, half, dist: Math.max(0, hit.distance - half), point: hit.point, y });
    }
    return out;
  }
  /** Full-height invisible wall boxes for distance rays (independent of cutaway mode). */
  collisionMeshes() {
    if (this._colMeshes && this._colVersion === this.app.arch.colliders) return this._colMeshes;
    this._colMeshes = this.app.arch.colliders.map((c) => {
      const m = new THREE.Mesh(UNIT_BOX); m.scale.set(c.hx * 2, c.y1 - c.y0, c.hz * 2); m.position.set(c.cx, (c.y0 + c.y1) / 2, c.cz); m.rotation.y = c.ang; m.updateMatrixWorld(); return m;
    });
    this._colVersion = this.app.arch.colliders; return this._colMeshes;
  }
}
