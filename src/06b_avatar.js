
/* =====================================================================
   6b. PERSON (walkthrough avatar) — procedural, animated, no external
   models. Feet at y = 0, faces local +Z. Height is user-adjustable and
   drives the first-person eye height (≈ 93.6 % of stature).
   ===================================================================== */
const PERSON_KEY = 'hdb3d.person';
const UNIT_SPHERE = new THREE.SphereGeometry(1, 20, 14);
const CAPSULE_CACHE = new Map();
function capsuleGeo(r, len) {
  const k = r.toFixed(3) + '|' + len.toFixed(3);
  if (!CAPSULE_CACHE.has(k)) CAPSULE_CACHE.set(k, new THREE.CapsuleGeometry(r, len, 4, 12));
  return CAPSULE_CACHE.get(k);
}

class Avatar {
  constructor(app) {
    this.app = app; this.group = new THREE.Group(); this.group.name = 'person';
    let saved = {}; try { saved = JSON.parse(localStorage.getItem(PERSON_KEY) || '{}') || {}; } catch (_) { saved = {}; }
    this.s = { height: 1.7, shirt: '#3d6fb6', pants: '#2f3439', skin: '#d6a585', hair: '#2a2420', x: null, z: null, yaw: 0, ...saved };
    this.s.height = clamp(+this.s.height || 1.7, 1.2, 2.2);
    this.phase = 0; this.amp = 0; this.bob = 0; this.firstPerson = false;
    this.build();
  }
  get eyeHeight() { return this.s.height * 0.936; }
  build() {
    this.group.clear(); const M = this.app.mats, s = this.s;
    const skin = M.std(s.skin, 0.65), shirt = M.furniture('fabric', s.shirt), pants = M.furniture('fabric', s.pants), hair = M.std(s.hair, 0.85), shoe = M.std('#24262a', 0.55);
    const body = this.body = new THREE.Group(); body.scale.setScalar(s.height / 1.7); this.group.add(body);
    const mesh = (geo, mat, parent, x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.castShadow = true; m.receiveShadow = true; m.raycast = noRaycast; parent.add(m); return m;
    };
    const pivot = (parent, x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    // hips + legs
    mesh(rbGeo(0.32, 0.16, 0.19, 0.06), pants, body, 0, 0.93, 0);
    this.legs = [-1, 1].map((side) => {
      const hip = pivot(body, side * 0.09, 0.9, 0);
      mesh(capsuleGeo(0.068, 0.3), pants, hip, 0, -0.21, 0);
      const knee = pivot(hip, 0, -0.43, 0);
      mesh(capsuleGeo(0.056, 0.3), pants, knee, 0, -0.2, 0);
      mesh(rbGeo(0.1, 0.07, 0.25, 0.03), shoe, knee, 0, -0.39, 0.045);
      return { hip, knee };
    });
    // torso, neck, head
    mesh(rbGeo(0.36, 0.5, 0.21, 0.08), shirt, body, 0, 1.2, 0);
    mesh(UNIT_CYL, skin, body, 0, 1.49, 0, 0.05, 0.09, 0.05);
    const head = this.head = pivot(body, 0, 1.6, 0);
    mesh(UNIT_SPHERE, skin, head, 0, 0, 0, 0.096, 0.115, 0.105);
    mesh(UNIT_SPHERE, hair, head, 0, 0.04, -0.012, 0.101, 0.094, 0.107);
    mesh(UNIT_BOX, skin, head, 0, -0.008, 0.103, 0.024, 0.034, 0.03);
    for (const sx of [-1, 1]) mesh(UNIT_SPHERE, M.std('#1d1f22', 0.3), head, sx * 0.035, 0.012, 0.094, 0.012, 0.012, 0.01);
    // arms
    this.arms = [-1, 1].map((side) => {
      const sh = pivot(body, side * 0.215, 1.41, 0);
      mesh(capsuleGeo(0.047, 0.2), shirt, sh, 0, -0.14, 0);
      const el = pivot(sh, 0, -0.29, 0); el.rotation.x = -0.2;
      mesh(capsuleGeo(0.04, 0.18), skin, el, 0, -0.13, 0);
      mesh(UNIT_SPHERE, skin, el, 0, -0.275, 0, 0.042, 0.05, 0.03);
      return { sh, el };
    });
    // plan-view facing cone (shown in the 2D plan only)
    const cg = new THREE.CircleGeometry(1.1, 18, Math.PI * 1.5 - Math.PI / 6, Math.PI / 3); cg.rotateX(-Math.PI / 2);
    this.cone = new THREE.Mesh(cg, new THREE.MeshBasicMaterial({ color: '#2f62d0', transparent: true, opacity: 0.22, depthWrite: false }));
    this.cone.position.y = 0.02; this.cone.raycast = noRaycast; this.cone.renderOrder = 4; this.cone.visible = this.app.camera?.mode === 'plan';
    this.group.add(this.cone);
    this.setFirstPerson(this.firstPerson);
    if (this.s.x !== null) this.setPose(this.s.x, this.s.z, this.s.yaw);
  }
  /** yaw uses the camera convention: forward = (-sin yaw, -cos yaw). */
  setPose(x, z, yaw) { this.s.x = x; this.s.z = z; this.s.yaw = yaw; this.group.position.set(x, 0, z); this.group.rotation.y = yaw + Math.PI; }
  hasValidPose() { return this.s.x !== null && !!this.app.arch.roomAt(this.s.x, this.s.z, false); }
  animate(dt, dist) {
    const v = dt > 0 ? dist / dt : 0;
    this.amp += ((dist > 1e-5 ? Math.min(1, v / 1.4) : 0) - this.amp) * Math.min(1, dt * 9);
    if (this.amp < 0.01) this.amp = 0;
    this.phase += dist * (2 * Math.PI / 1.3);
    const sw = Math.sin(this.phase) * 0.55 * this.amp;
    this.legs[0].hip.rotation.x = sw; this.legs[1].hip.rotation.x = -sw;
    this.legs[0].knee.rotation.x = Math.max(0, Math.sin(this.phase + Math.PI / 2)) * 0.75 * this.amp;
    this.legs[1].knee.rotation.x = Math.max(0, Math.sin(this.phase - Math.PI / 2)) * 0.75 * this.amp;
    this.arms[0].sh.rotation.x = -sw * 0.75; this.arms[1].sh.rotation.x = sw * 0.75;
    this.body.position.y = this.bob = -0.022 * this.amp * Math.abs(Math.sin(this.phase));
  }
  setFirstPerson(on) { this.firstPerson = on; if (this.head) this.head.visible = !on; }
  setSettings(patch) { Object.assign(this.s, patch); this.s.height = clamp(this.s.height, 1.2, 2.2); this.build(); this.save(); }
  save() { try { localStorage.setItem(PERSON_KEY, JSON.stringify(this.s)); } catch (_) { /* storage full / private mode */ } }
}
