
/* =====================================================================
   6. CAMERA SYSTEM — 3D orbit, 2D orthographic plan, dollhouse and
   first-person walkthrough, with smooth transitions.
   ===================================================================== */
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

class CameraRig {
  constructor(app, dom) {
    this.app = app; this.dom = dom;
    this.persp = new THREE.PerspectiveCamera(42, 1, 0.05, 300);
    this.ORTHO_H = 6;
    this.ortho = new THREE.OrthographicCamera(-8, 8, 6, -6, 0.1, 300); this.ortho.up.set(0, 0, -1);
    this.orbit = new OrbitControls(this.persp, dom);
    Object.assign(this.orbit, { enableDamping: true, dampingFactor: 0.09, maxPolarAngle: 88 * DEG, minDistance: 1.2, maxDistance: 70, screenSpacePanning: true });
    this.planCtl = new OrbitControls(this.ortho, dom);
    Object.assign(this.planCtl, { enableRotate: false, enableDamping: false, screenSpacePanning: true, zoomToCursor: true, minZoom: 0.35, maxZoom: 14 });
    this.planCtl.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.PAN };
    this.planCtl.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_PAN };
    this.planCtl.enabled = false;
    for (const c of [this.orbit, this.planCtl]) c.addEventListener('start', () => { this.anim = null; });
    this.mode = 'orbit'; this.anim = null; this.aspect = 1;
    this.walk = { yaw: 0, pitch: 0, keys: new Set(), locked: false, drag: null, prev: null, radius: 0.22, joy: { x: 0, y: 0 }, pos: { x: 0, z: 0 }, pov: 'first' };
    this.povRay = new THREE.Raycaster();
    this.persp.rotation.order = 'YXZ';
  }
  get camera() { return this.mode === 'plan' ? this.ortho : this.persp; }
  get controls() { return this.mode === 'plan' ? this.planCtl : this.mode === 'walk' ? null : this.orbit; }
  resize(w, h) {
    this.aspect = w / Math.max(1, h);
    this.persp.aspect = this.aspect; this.persp.updateProjectionMatrix();
    const H = this.ORTHO_H; Object.assign(this.ortho, { left: -H * this.aspect, right: H * this.aspect, top: H, bottom: -H }); this.ortho.updateProjectionMatrix();
  }
  bounds() {
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (const r of this.app.state.plan.rooms) for (const [x, z] of r.poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0 };
  }
  fitDistance(w, d, h = 1) {
    const r = 0.5 * Math.hypot(w, d, h) + 0.3; const v = this.persp.fov * DEG; const hf = 2 * Math.atan(Math.tan(v / 2) * this.aspect);
    return r / Math.sin(Math.min(v, hf) / 2);
  }
  defaultPose(kind = 'orbit') {
    const b = this.bounds(); const dir = kind === 'dollhouse' ? new THREE.Vector3(-0.28, 0.66, 0.7) : new THREE.Vector3(0.2, 0.82, 0.56);
    dir.normalize(); const dist = this.fitDistance(b.w, b.d, 1.5) * (kind === 'dollhouse' ? 0.92 : 0.98) * (this.aspect < 0.8 ? 0.9 : 1);
    const target = new THREE.Vector3(b.cx, 0.4, b.cz);
    return { pos: target.clone().addScaledVector(dir, dist), target };
  }
  planZoomFor(w, d) { return Math.min((this.ORTHO_H * 2 * this.aspect) / (w * 1.12 + 0.6), (this.ORTHO_H * 2) / (d * 1.12 + 0.6)); }

  setMode(mode, instant = false) {
    const prev = this.mode;
    if (mode === 'walk') return this.enterWalk();
    if (prev === 'walk') this.exitWalk(true);
    this.mode = mode;
    this.orbit.enabled = mode === 'orbit' || mode === 'dollhouse';
    this.planCtl.enabled = mode === 'plan';
    if (mode === 'plan') {
      const b = this.bounds(); this.planCtl.target.set(b.cx, 0, b.cz); this.ortho.position.set(b.cx, 60, b.cz);
      this.ortho.zoom = this.planZoomFor(b.w, b.d); this.ortho.updateProjectionMatrix(); this.ortho.lookAt(b.cx, 0, b.cz); this.planCtl.update();
    } else {
      const p = this.defaultPose(mode);
      if (instant || prev === 'plan' || prev === 'walk') { this.persp.position.copy(p.pos); this.orbit.target.copy(p.target); this.orbit.update(); }
      else this.animateTo(p.pos, p.target);
    }
  }
  reset() {
    if (this.mode === 'walk') return this.placeWalker(this.walkStart());
    if (this.mode === 'plan') { const b = this.bounds(); this.animatePlan(b.cx, b.cz, this.planZoomFor(b.w, b.d)); return; }
    const p = this.defaultPose(this.mode); this.animateTo(p.pos, p.target);
  }
  animateTo(pos, target, dur = 0.85) {
    this.anim = { kind: 'persp', t: 0, dur, p0: this.persp.position.clone(), p1: pos.clone(), t0: this.orbit.target.clone(), t1: target.clone() };
  }
  animatePlan(cx, cz, zoom, dur = 0.6) {
    this.anim = { kind: 'ortho', t: 0, dur, t0: this.planCtl.target.clone(), t1: new THREE.Vector3(cx, 0, cz), z0: this.ortho.zoom, z1: zoom };
  }
  focusBox(cx, cz, w, d, h = 1) {
    if (this.mode === 'walk') return;
    if (this.mode === 'plan') return this.animatePlan(cx, cz, clamp(this.planZoomFor(w, d), 0.35, 8));
    const dir = this.persp.position.clone().sub(this.orbit.target); dir.y = Math.max(dir.y, 0.1); dir.normalize();
    if (dir.y < 0.55) { dir.y = 0.55; dir.normalize(); }
    const dist = clamp(this.fitDistance(w, d, h) * 1.05, 2.2, 40); const target = new THREE.Vector3(cx, Math.min(h / 2, 0.8), cz);
    this.animateTo(target.clone().addScaledVector(dir, dist), target);
  }

  /** Enlarge the house on screen ×f relative to the fit-to-screen view (no change to real dimensions). */
  magnify(f, c) {
    if (this.mode === 'walk') return;
    const b = this.bounds();
    if (this.mode === 'plan') {
      const t = f === 1 ? { x: b.cx, z: b.cz } : (c || { x: this.planCtl.target.x, z: this.planCtl.target.z });
      return this.animatePlan(t.x, t.z, clamp(this.planZoomFor(b.w, b.d) * f, this.planCtl.minZoom, this.planCtl.maxZoom));
    }
    const p = this.defaultPose(this.mode); if (f === 1) return this.animateTo(p.pos, p.target);
    const D = p.pos.distanceTo(p.target), tgt = c ? new THREE.Vector3(c.x, 0.4, c.z) : this.orbit.target.clone();
    const dir = this.persp.position.clone().sub(this.orbit.target).normalize();
    this.animateTo(tgt.clone().addScaledVector(dir, Math.max(this.orbit.minDistance + 0.2, D / f)), tgt);
  }

  /* ---------- walkthrough ---------- */
  walkStart() {
    const door = this.app.state.plan.walls.flatMap((w) => (w.openings || []).map((o) => ({ w, o }))).find((x) => x.o.kind === 'main');
    if (door) {
      const f = wallFrame(door.w); const s = door.o.offset, side = door.o.swing;
      return { x: f.ax + f.dx * s + f.nx * side * 1.0, z: f.az + f.dz * s + f.nz * side * 1.0, yaw: Math.atan2(-f.nx * side, -f.nz * side) };
    }
    const b = this.bounds(); return { x: b.cx, z: b.cz, yaw: 0 };
  }
  enterWalk(start) {
    if (this.mode === 'walk') return;
    this.walk.prev = { mode: this.mode, pos: this.persp.position.clone(), target: this.orbit.target.clone() };
    this.mode = 'walk'; this.orbit.enabled = false; this.planCtl.enabled = false; this.anim = null;
    const av = this.app.avatar;
    this.placeWalker(start || (av?.hasValidPose() ? { x: av.s.x, z: av.s.z, yaw: av.s.yaw } : this.walkStart()));
  }
  placeWalker(s) { this.walk.yaw = s.yaw; this.walk.pitch = -0.05; this.walk.pos.x = s.x; this.walk.pos.z = s.z; this.resolveCollisions(); this.syncPerson(0, 0); }
  /** Pose the person from walk state, animate it, then place the camera (eyes or over-the-shoulder). */
  syncPerson(dt, dist) {
    const av = this.app.avatar; if (!av) return;
    const p = this.walk.pos, yaw = this.walk.yaw;
    av.setPose(p.x, p.z, yaw); av.animate(dt, dist);
    const eye = av.eyeHeight + av.bob * 0.6;
    if (this.walk.pov === 'first') {
      this.persp.position.set(p.x - Math.sin(yaw) * 0.08, eye, p.z - Math.cos(yaw) * 0.08); this.applyLook(); av.setFirstPerson(true);
      return;
    }
    const tgt = new THREE.Vector3(p.x, eye - 0.1, p.z);
    const E = clamp(0.3 - this.walk.pitch, -0.15, 1.25);
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(E), Math.sin(E), Math.cos(yaw) * Math.cos(E));
    let dist3 = 2.3;
    this.povRay.set(tgt, dir); this.povRay.far = dist3;
    const blockers = [...this.app.arch.wallMeshes]; // walls + floor-standing furniture (not ceiling fixtures)
    for (const [id, n] of this.app.furniture.nodes) if (!this.app.furniture.isCeiling(this.app.furniture.get(id) || {})) blockers.push(n.body);
    const hit = this.povRay.intersectObjects(blockers, true)[0];
    if (hit) dist3 = Math.max(0.2, hit.distance - 0.18);
    for (let d = 0.1; d <= dist3; d += 0.05) { // windows are holes in the wall mesh: also stay inside the flat's floor area
      if (!this.app.arch.roomAt(tgt.x + dir.x * d, tgt.z + dir.z * d, false)) { dist3 = Math.max(0.2, d - 0.22); break; }
    }
    const H = this.app.state.plan.wallHeight - 0.22; // stay below ceiling fixtures (e.g. a stretch ceiling) if (dir.y > 0 && tgt.y + dir.y * dist3 > H) dist3 = Math.max(0.2, (H - tgt.y) / dir.y);
    this.persp.position.copy(tgt).addScaledVector(dir, dist3); this.persp.lookAt(tgt);
    av.setFirstPerson(dist3 < 0.6);
  }
  togglePov() { this.walk.pov = this.walk.pov === 'first' ? 'third' : 'first'; if (this.mode === 'walk') this.syncPerson(0, 0); }
  exitWalk(silent) {
    if (this.mode !== 'walk') return;
    if (document.pointerLockElement) document.exitPointerLock();
    const p = this.walk.prev || { mode: 'orbit' }; this.mode = p.mode === 'plan' ? 'plan' : p.mode;
    this.app.avatar?.setFirstPerson(false); this.app.avatar?.animate(1, 0); this.app.avatar?.save();
    this.walk.keys.clear(); this.walk.joy.x = this.walk.joy.y = 0;
    if (!silent) {
      this.orbit.enabled = this.mode !== 'plan'; this.planCtl.enabled = this.mode === 'plan';
      if (p.pos && this.mode !== 'plan') { this.persp.position.copy(p.pos); this.orbit.target.copy(p.target); this.persp.up.set(0, 1, 0); this.orbit.update(); }
    }
  }
  applyLook() { this.persp.rotation.set(this.walk.pitch, this.walk.yaw, 0, 'YXZ'); }
  look(dx, dy, k = 0.0024) { this.walk.yaw -= dx * k; this.walk.pitch = clamp(this.walk.pitch - dy * k, -1.35, 1.35); if (this.mode === 'walk') this.syncPerson(0, 0); else this.applyLook(); }
  walkColliders() {
    const out = this.app.arch.colliders.filter((c) => c.y0 < 1.7 && c.y1 > 0.3);
    for (const it of this.app.state.design.furniture) if (it.elev < 1.2 && it.elev + it.h > 0.35 && CATALOG[it.type].mount !== 'wall') out.push({ cx: it.x, cz: it.z, hx: it.w / 2, hz: it.d / 2, ang: it.rot * DEG });
    return out;
  }
  resolveCollisions() {
    const p = this.walk.pos, r = this.walk.radius; const cols = this.walkColliders();
    for (let iter = 0; iter < 3; iter++) for (const o of cols) {
      const [qx, qz, inside, lu, lv] = obbClosest(o, p.x, p.z);
      if (inside) {
        const [u, v] = obbAxes(o.ang); const pu = o.hx - Math.abs(lu), pv = o.hz - Math.abs(lv);
        if (pu < pv) { const s = Math.sign(lu || 1) * (pu + r); p.x += u[0] * s; p.z += u[1] * s; } else { const s = Math.sign(lv || 1) * (pv + r); p.x += v[0] * s; p.z += v[1] * s; }
      } else {
        const dx = p.x - qx, dz = p.z - qz, dd = Math.hypot(dx, dz);
        if (dd < r && dd > 1e-6) { p.x += (dx / dd) * (r - dd); p.z += (dz / dd) * (r - dd); }
      }
    }
  }

  update(dt) {
    if (this.mode === 'walk') {
      const k = this.walk.keys, j = this.walk.joy;
      let f = 0, s = 0; if (k.has('w') || k.has('arrowup')) f += 1; if (k.has('s') || k.has('arrowdown')) f -= 1; if (k.has('d') || k.has('arrowright')) s += 1; if (k.has('a') || k.has('arrowleft')) s -= 1;
      let mag = 1, run = k.has('shift');
      if (!f && !s && (j.x || j.y)) { f = -j.y; s = j.x; mag = Math.min(1, Math.hypot(f, s)); run = mag > 0.93; }
      const sp = (run ? 3.0 : 1.4) * mag * dt;
      if ((f || s) && sp > 0) {
        const len = Math.hypot(f, s); f /= len; s /= len;
        const fx = -Math.sin(this.walk.yaw), fz = -Math.cos(this.walk.yaw), rx = Math.cos(this.walk.yaw), rz = -Math.sin(this.walk.yaw);
        const steps = Math.ceil(sp / 0.08);
        const p = this.walk.pos, x0 = p.x, z0 = p.z;
        for (let i = 0; i < steps; i++) { p.x += (fx * f + rx * s) * (sp / steps); p.z += (fz * f + rz * s) * (sp / steps); this.resolveCollisions(); }
        this.syncPerson(dt, Math.hypot(p.x - x0, p.z - z0)); return;
      }
      this.syncPerson(dt, 0); return;
    }
    if (this.anim) {
      const a = this.anim; a.t = Math.min(1, a.t + dt / a.dur); const e = ease(a.t);
      if (a.kind === 'persp') { this.persp.position.lerpVectors(a.p0, a.p1, e); this.orbit.target.lerpVectors(a.t0, a.t1, e); }
      else { this.planCtl.target.lerpVectors(a.t0, a.t1, e); this.ortho.position.set(this.planCtl.target.x, 60, this.planCtl.target.z); this.ortho.zoom = a.z0 + (a.z1 - a.z0) * e; this.ortho.updateProjectionMatrix(); }
      if (a.t >= 1) this.anim = null;
    }
    this.controls?.update();
  }
}
