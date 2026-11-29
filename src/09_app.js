
/* =====================================================================
   9. APPLICATION CONTROLLER
   ===================================================================== */
/** Colours that mark an item as "still on its default" for the v2 style upgrade (R2.1). */
const V0_COLORS = {"sofa2":"#9aa3a8","sofa3":"#9aa3a8","sofaL":"#8f9893","armchair":"#b9ab95","coffeeTable":"#b58a62","tvConsole":"#cdb497","tv":"#1d1e20","sideTable":"#b58a62","bookshelf":"#e8e2d6","storageCabinet":"#e8e2d6","dining4":"#b58a62","dining6":"#b58a62","diningChair":"#d9d2c4","sideboard":"#8b7357","bedSingle":"#cdb497","bedSuperSingle":"#cdb497","bedQueen":"#b9ab95","bedKing":"#b9ab95","wardrobe":"#e8e2d6","bedsideTable":"#cdb497","studyDesk":"#e8e2d6","officeChair":"#3f4448","dresser":"#e8e2d6","kitchenCabinet":"#f1efe9","countertop":"#8b7357","kitchenSink":"#f1efe9","fridge":"#c8ccd0","stove":"#f1efe9","ovenTower":"#f1efe9","kitchenIsland":"#3f5b66","toilet":"#f7f7f5","bathSink":"#cdb497","shower":"#f3f2ee","showerScreen":"#cfe3ee","bathCabinet":"#f1efe9","mirror":"#c9cdd1","washer":"#f4f4f2","dryer":"#f4f4f2","shoeCabinet":"#e8e2d6","storageRack":"#8d9399","ceilingFan":"#f3f2ee","airCon":"#f6f6f4","ceilingLight":"#f3f2ee","pendantLight":"#2f3439","floatingBench":"#c9c6c0","stretchCeiling":"#f4f4f2","floorLamp":"#e9e2d3"};
const V1_PALETTE = ['#f2f1ee', '#d9c4a6', '#d8d5cf'];

class App {
  constructor() {
    this.view = { mag: 1, wallMode: 'cutaway', grid: false, snap: true, gridSize: 0.05, wallSnap: true, rotSnap: 15, measurements: false, labels: true, measureTool: false };
    this.selection = null; this.thumbs = new Map(); this.thumbQueue = null; this.drag = null; this.ptr = null; this.hoverPending = null;
    this.raycaster = new THREE.Raycaster(); this.ndc = new THREE.Vector2(); this.clock = new THREE.Clock();
  }

  init() {
    RectAreaLightUniformsLib.init();
    const vp = $('#viewport');
    this.touch = window.matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
    $('#app').classList.toggle('touch', this.touch);
    const r = this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.touch ? 1.5 : 2)); r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.0;
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.localClippingEnabled = true;
    r.domElement.tabIndex = 0; vp.appendChild(r.domElement);
    this.labelRenderer = new CSS2DRenderer(); this.labelRenderer.domElement.className = 'label-layer'; vp.appendChild(this.labelRenderer.domElement);
    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(r); this.scene.environment = pmrem.fromScene(new RoomEnvironment(r), 0.04).texture; pmrem.dispose();
    this.tex = new TextureFactory(r); this.mats = new MaterialLibrary(this.tex);

    let restored = null, loadError = null;
    try { restored = Persistence.load(); } catch (e) { loadError = e; console.warn('Saved design could not be loaded:', e); }
    this.state = restored ? { plan: restored.plan, design: restored.design } : { plan: clone(DEFAULT_PLAN), design: defaultDesign(DEFAULT_PLAN) };

    this.camera = new CameraRig(this, r.domElement);
    this.arch = new Architecture(this); this.scene.add(this.arch.root);
    this.furniture = new FurnitureManager(this); this.scene.add(this.furniture.group);
    this.lighting = new Lighting(this); this.scene.add(this.lighting.group);
    this.measure = new MeasureTool(this); this.scene.add(this.measure.group);
    this.avatar = new Avatar(this); this.scene.add(this.avatar.group);
    this.ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#d9d5cd', roughness: 1 }));
    this.ground.position.set(6.3, -0.06, 4.3); this.ground.receiveShadow = true; this.ground.raycast = noRaycast; this.scene.add(this.ground);
    this.grid = new THREE.Group();
    const g1 = new THREE.GridHelper(30, 120, '#9aa3ad', '#b9c0c7'), g2 = new THREE.GridHelper(30, 30, '#6e7884', '#7f8994');
    for (const g of [g1, g2]) { g.material.transparent = true; g.material.opacity = g === g1 ? 0.35 : 0.55; g.material.depthWrite = false; g.raycast = noRaycast; this.grid.add(g); }
    this.grid.position.set(6, 0.004, 4); this.grid.visible = false; this.grid.renderOrder = 1; this.scene.add(this.grid);

    this.tc = new TransformControls(this.camera.persp, r.domElement);
    this.tc.setMode('rotate'); this.tc.showX = false; this.tc.showZ = false; this.tc.setSize(this.touch ? 1.15 : 0.8);
    if (this.touch) { Object.assign(this.lighting.sun.shadow.mapSize, { width: 1024, height: 1024 }); } this.updateGizmoSnap();
    this.tc.addEventListener('dragging-changed', (e) => { const c = this.camera.controls; if (c) c.enabled = !e.value; if (!e.value) this.commitSelected(); });
    this.tc.addEventListener('objectChange', () => this.onGizmoRotate());
    this.scene.add(this.tc);

    this.history = new History(this); this.ui = new UI(this);
    const upgradeStyle = !!restored && (!this.state.design.style || this.state.design.style === 'apple'); // v1 → v2 once; never 'original' / 'apple2'
    if (!restored) this.applyAppleLook();
    this.arch.build(); this.furniture.rebuildAll(); this.lighting.build();
    const rect = vp.getBoundingClientRect(); this.resize(rect.width, rect.height);
    this.camera.setMode('orbit', true);
    if (!this.avatar.hasValidPose()) { const s = this.camera.walkStart(); this.avatar.setPose(s.x, s.z, s.yaw); }
    this.ui.init(); this.history.reset();
    this.bindEvents();
    if (upgradeStyle) this.applyStyle(false, 'Applied the Apple-inspired look (v2) to your saved design — Ctrl+Z to undo.');
    new ResizeObserver(() => { const b = vp.getBoundingClientRect(); this.resize(b.width, b.height); }).observe(vp);
    $('#loading').remove();
    if (restored) this.ui.toast('Restored your saved design from this browser.');
    if (loadError) this.ui.toast('Saved design could not be read — started from the original layout.', true, 5000);
    this.ui.setSaveState(restored ? 'Loaded from browser' : 'Not saved yet');
    this.bindJoystick();
    this.showcase = new Showcase(this); this.showcase.init();
    this.renderer.setAnimationLoop(() => this.frame());
    window.__app = this;
    if (new URLSearchParams(location.search).has('debug')) window.__dbg = { CATALOG, Kit, B, makeItem, THREE, FLOOR_FINISHES, FURN_MATERIALS, G3, JCH, VCH, CHD, releaseGeo, geoCacheSize, DESIGNS, composeScheme, SHOTS, MOODS, get SC_QUALITY() { return SC_QUALITY; } }; // R2.8
  }
  resize(w, h) {
    if (w < 2 || h < 2) return;
    this.renderer.setSize(w, h); this.labelRenderer.setSize(w, h); this.camera.resize(w, h);
    const portrait = h > w; // re-frame after a phone/tablet rotation
    if (this._portrait !== undefined && portrait !== this._portrait && this.camera.mode !== 'walk') { this.camera.anim = null; this.camera.reset(); }
    this._portrait = portrait;
  }
  frame() {
    const dt = Math.min(0.1, this.clock.getDelta());
    if (this.showcase?.frame(dt)) return; // showcase gallery / photo stage owns the renderer
    if (this.thumbQueue?.length) this.renderThumbs();
    this.camera.update(dt); this.arch.update(dt); this.furniture.update(dt);
    if (this.hoverPending) { this.updateHover(this.hoverPending); this.hoverPending = null; }
    const cam = this.camera.camera; this.tc.camera = cam;
    this.renderer.render(this.scene, cam); this.labelRenderer.render(this.scene, cam);
  }

  /* ---------------- picking ---------------- */
  setRay(e) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (e === 'center') this.ndc.set(0, 0); else this.ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    this.raycaster.setFromCamera(this.ndc, this.camera.camera);
  }
  static visible(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }
  pick(e, kinds = ['furniture', 'door', 'wall', 'floor']) {
    this.setRay(e);
    const objs = [];
    if (kinds.includes('furniture')) objs.push(this.furniture.group);
    if (kinds.includes('door')) objs.push(...this.arch.doorLeaves);
    if (kinds.includes('wall')) objs.push(...this.arch.wallMeshes);
    if (kinds.includes('floor')) objs.push(...this.arch.floorMeshes.values());
    const hits = this.raycaster.intersectObjects(objs, true).filter((h) => App.visible(h.object));
    for (const h of hits) {
      const u = h.object.userData;
      if (u.itemId) return { kind: 'furniture', id: u.itemId, hit: h };
      if (u.doorId) return { kind: 'door', id: u.doorId, hit: h };
      if (u.wallId) return { kind: 'wall', id: u.wallId, side: h.face?.materialIndex === 5 ? -1 : 1, hit: h };
      if (u.roomId) return { kind: 'floor', id: u.roomId, hit: h };
    }
    return null;
  }
  planeHit(e, y) { this.setRay(e); const p = new THREE.Vector3(); return this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -y), p) ? p : null; }

  /* ---------------- input ---------------- */
  bindEvents() {
    const vp = $('#viewport'), cv = this.renderer.domElement;
    vp.addEventListener('pointerdown', (e) => this.onDown(e), { capture: true });
    window.addEventListener('pointermove', (e) => this.onMove(e));
    window.addEventListener('pointerup', (e) => this.onUp(e));
    window.addEventListener('pointercancel', (e) => this.onUp(e));
    cv.addEventListener('dblclick', (e) => this.onDbl(e));
    cv.addEventListener('contextmenu', (e) => e.preventDefault());
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => this.camera.walk.keys.delete(e.key.toLowerCase()));
    window.addEventListener('blur', () => this.camera.walk.keys.clear());
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === cv; this.camera.walk.locked = locked;
      if (this.camera.mode === 'walk') { if (!locked && this._wasLocked) this.setView(this.camera.walk.prev?.mode || 'orbit'); this._wasLocked = locked; this.updateWalkOverlay(); }
    });
    window.addEventListener('beforeunload', () => { this.avatar.save(); if (this._saveTimer) { clearTimeout(this._saveTimer); this.save(false); } });
  }
  onDown(e) {
    const cv = this.renderer.domElement; if (e.target !== cv) return;
    (this.pointerIds ||= new Set()).add(e.pointerId);
    if (this.ptr && this.ptr.id !== e.pointerId) { // second finger: it's a gesture, not a click or a drag
      this.ptr.moved = true;
      if (this.drag) { this.finishDrag(false); this._holdControls = true; }
      return;
    }
    this.ptr = { id: e.pointerId, type: e.pointerType, x: e.clientX, y: e.clientY, moved: false, button: e.button };
    if (this.camera.mode === 'walk') {
      if (e.pointerType === 'mouse' && e.button === 0 && !document.pointerLockElement && cv.requestPointerLock) { try { const p = cv.requestPointerLock(); p?.catch?.(() => {}); } catch (_) { /* fallback: drag to look */ } }
      return;
    }
    if (e.button !== 0 || this.view.measureTool) return;
    if (this.tc.object && e.pointerType !== 'mouse' && this.tc.enabled) this.tc.pointerHover(this.tc._getPointer(e)); // no hover on touch
    if (this.tc.object && this.tc.axis) return; // rotation gizmo handles it
    const p = this.pick(e, ['furniture']);
    if (p) {
      if (this.selection?.type !== 'furniture' || this.selection.id !== p.id) this.selectFurniture(p.id);
      const it = this.furniture.get(p.id); const hp = this.planeHit(e, it.elev);
      if (hp) {
        const c = this.camera.controls; if (c) c.enabled = false;
        this.drag = { id: it.id, offX: hp.x - it.x, offZ: hp.z - it.z, startX: it.x, startZ: it.z, y: it.elev, moved: false, lastValid: [it.x, it.z] };
      }
    }
  }
  onMove(e) {
    const own = this.ptr && e.pointerId === this.ptr.id;
    if (own && Math.hypot(e.clientX - this.ptr.x, e.clientY - this.ptr.y) > (this.ptr.type === 'mouse' ? 4 : 12)) this.ptr.moved = true;
    if (this.camera.mode === 'walk') {
      if (this.camera.walk.locked) this.camera.look(e.movementX || 0, e.movementY || 0);
      else if (own && (e.buttons & 1)) { this.camera.look(e.clientX - (this.ptr.lx ?? this.ptr.x), e.clientY - (this.ptr.ly ?? this.ptr.y), this.ptr.type === 'mouse' ? 0.0024 : 0.0045); this.ptr.lx = e.clientX; this.ptr.ly = e.clientY; }
      return;
    }
    if (this.drag && !own) return;
    if (this.drag) {
      if (!this.ptr?.moved) return;
      const it = this.furniture.get(this.drag.id); const hp = this.planeHit(e, this.drag.y); if (!it || !hp) return;
      const [x, z] = this.furniture.snap(it, hp.x - this.drag.offX, hp.z - this.drag.offZ);
      it.x = x; it.z = z; this.drag.moved = true; this.furniture.sync(it);
      const is = this.furniture.check(it); const n = this.furniture.nodes.get(it.id);
      const bad = is.walls.length || is.items.length || is.outside;
      n.outline.material = bad ? this.furniture.outlineWarnMat : this.furniture.outlineMat; n.warn.visible = !!bad;
      if (!is.outside) this.drag.lastValid = [x, z];
      this.renderer.domElement.style.cursor = is.outside ? 'not-allowed' : 'grabbing';
      this.measure.showDistances(it); this.ui.updatePropsLive();
      return;
    }
    if (e.target === this.renderer.domElement && !e.buttons) this.hoverPending = e;
  }
  onUp(e) {
    this.pointerIds?.delete(e.pointerId);
    if (this._holdControls && !this.pointerIds?.size) { this._holdControls = false; const c = this.camera.controls; if (c) c.enabled = true; }
    if (this.ptr && e.pointerId !== this.ptr.id) return;
    const ptr = this.ptr; this.ptr = null;
    if (this.camera.mode === 'walk') { if (ptr && !ptr.moved && e.button === 0) this.walkClick(e); return; }
    if (this.drag) { this.finishDrag(true); return; }
    if (ptr && !ptr.moved && e.button === 0 && e.target === this.renderer.domElement) {
      if (ptr.type !== 'mouse') { // double-tap = double-click on touch screens
        const now = performance.now(), l = this._lastTap;
        if (l && now - l.t < 380 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 30) { this._lastTap = null; return this.onDbl(e, true); }
        this._lastTap = { t: now, x: e.clientX, y: e.clientY };
      }
      this.onClick(e);
    }
  }
  finishDrag(reenable) {
    const d = this.drag; this.drag = null; if (!d) return;
    if (reenable) { const c = this.camera.controls; if (c) c.enabled = true; }
    const it = this.furniture.get(d.id);
    if (it && d.moved) {
      if (this.furniture.isOutside(it)) {
        [it.x, it.z] = this.furniture.isOutside({ ...it, x: d.lastValid[0], z: d.lastValid[1] }) ? [d.startX, d.startZ] : d.lastValid;
        this.furniture.sync(it); this.ui.toast('Furniture can’t be placed outside the flat — moved back inside.', true);
      }
      this.afterItemChange(it, true);
    }
    this.renderer.domElement.style.cursor = '';
  }
  onClick(e) {
    if (this.view.measureTool) {
      const p = this.pick(e, ['furniture', 'wall', 'floor']); const pt = p ? p.hit.point : this.planeHit(e, 0);
      if (pt) { const rec = this.measure.addPoint(pt); if (rec) { this.ui.renderMeasure(); this.ui.toast(`Distance: ${rec.d.toFixed(3)} m`); } }
      return;
    }
    const p = this.pick(e);
    if (!p) return this.clearSelection();
    if (p.kind === 'door') return this.toggleDoor(p.id);
    if (p.kind === 'wall') return this.selectWall(p.id, p.side);
    if (p.kind === 'floor') return this.selectRoom(p.id);
  }
  onDbl(e, fromTap = false) {
    if (this.camera.mode === 'walk' || this.view.measureTool) return;
    if (!fromTap && this._lastTap && performance.now() - this._lastTap.t < 600) return; // native dblclick after a touch double-tap
    const p = this.pick(e);
    if (p?.kind === 'furniture') {
      this.selectFurniture(p.id); $('#app').classList.remove('right-collapsed');
      if (this.ui.narrow()) this.ui.toggleSheet(true); else setTimeout(() => $('#props input[data-k="w"]')?.focus(), 30);
    }
    else if (p?.kind === 'floor') this.selectRoom(p.id, true);
    else if (p?.kind === 'wall') this.focusSelection();
  }
  bindJoystick() {
    const joy = $('#joy'), knob = $('#joyKnob'), R = 50; let id = null;
    const set = (e) => {
      const b = joy.getBoundingClientRect(); let dx = e.clientX - (b.left + b.width / 2), dy = e.clientY - (b.top + b.height / 2);
      const d = Math.hypot(dx, dy); if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px,${dy}px)`; this.camera.walk.joy.x = dx / R; this.camera.walk.joy.y = dy / R;
    };
    const end = (e) => { if (e.pointerId !== id) return; id = null; knob.style.transform = ''; this.camera.walk.joy.x = this.camera.walk.joy.y = 0; };
    joy.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); id = e.pointerId; joy.setPointerCapture(id); set(e); });
    joy.addEventListener('pointermove', (e) => { if (e.pointerId === id) set(e); });
    joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  }
  walkClick(e) {
    const p = this.pick(this.camera.walk.locked ? 'center' : e, ['door', 'furniture', 'wall']);
    if (p?.kind === 'door' && p.hit.distance < (this.camera.walk.pov === 'third' ? 5.5 : 4)) this.toggleDoor(p.id);
  }
  updateHover(e) {
    if (this.camera.mode === 'walk') return;
    if (this.view.measureTool) { this.renderer.domElement.style.cursor = 'crosshair'; return; }
    if (this.tc.axis) return;
    const p = this.pick(e, ['furniture', 'door']);
    this.renderer.domElement.style.cursor = p ? (p.kind === 'furniture' ? 'grab' : 'pointer') : '';
  }
  onKey(e) {
    const k = e.key.toLowerCase(), ctrl = e.ctrlKey || e.metaKey;
    if (this.showcase?.active && !this.showcase.exploring) return this.showcase.onKey(e);
    if (k === 'escape' && $('#modal').classList.contains('open')) return this.ui.closeModal();
    if (isTyping(document.activeElement)) { if (k === 'escape') document.activeElement.blur(); return; }
    if (this.camera.mode === 'walk') {
      if (k === 'escape') return this.setView(this.camera.walk.prev?.mode || 'orbit');
      if (k === 'v') return this.togglePov();
      if (['w', 'a', 's', 'd', 'shift', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) { this.camera.walk.keys.add(k); e.preventDefault(); }
      return;
    }
    if (ctrl && k === 'z') { e.preventDefault(); return e.shiftKey ? this.history.redo() : this.history.undo(); }
    if (ctrl && k === 'y') { e.preventDefault(); return this.history.redo(); }
    if (ctrl && k === 's') { e.preventDefault(); return this.save(true); }
    if (ctrl && k === 'd') { e.preventDefault(); return this.duplicateSelected(); }
    if (ctrl) return;
    const sel = this.selection?.type === 'furniture' ? this.furniture.get(this.selection.id) : null;
    switch (k) {
      case 'delete': case 'backspace': if (sel) { e.preventDefault(); this.deleteSelected(); } break;
      case 'r': if (sel) this.rotateSelected(e.shiftKey ? 15 : 90); break;
      case 'g': this.toggleGrid(); break;
      case 'f': this.focusSelection(); break;
      case 'm': this.setMeasureTool(!this.view.measureTool); break;
      case 'escape': if (this.view.measureTool) this.setMeasureTool(false); else this.clearSelection(); break;
      case 'arrowup': case 'arrowdown': case 'arrowleft': case 'arrowright':
        if (sel) { e.preventDefault(); const s = e.shiftKey ? 0.01 : 0.05; const dx = k === 'arrowleft' ? -s : k === 'arrowright' ? s : 0, dz = k === 'arrowup' ? -s : k === 'arrowdown' ? s : 0; this.moveItem(sel, sel.x + dx, sel.z + dz); }
        break;
    }
  }

  /* ---------------- views ---------------- */
  setView(mode, walkStart) {
    const cam = this.camera;
    if (this.showcase?.exploring && mode !== 'walk') { this.showcase.backFromExplore(); return; }
    if (mode === cam.mode && mode !== 'walk') return;
    if (mode === 'walk') { if (cam.mode === 'walk') { cam.placeWalker(walkStart || cam.walkStart()); return; } cam.enterWalk(walkStart); this._wasLocked = false; this.tc.detach(); this.setMeasureTool(false); }
    else cam.setMode(mode);
    const m = cam.mode;
    this.arch.applyWallMode(m === 'dollhouse' ? 'dollhouse' : m === 'walk' ? 'full' : this.view.wallMode);
    this.arch.ceilings.visible = m === 'walk'; this.arch.planOnly.visible = m === 'plan';
    this.furniture.setPlanMode(); this.avatar.cone.visible = m === 'plan';
    if (m === 'walk') this.camera.syncPerson(0, 0);
    this.labelRenderer.domElement.style.display = m === 'walk' ? 'none' : '';
    this.grid.visible = this.view.grid && m !== 'walk';
    if (m !== 'walk' && this.selection?.type === 'furniture') this.tc.attach(this.furniture.nodes.get(this.selection.id).root);
    this.measure.showDistances(this.selection?.type === 'furniture' ? this.furniture.get(this.selection.id) : null);
    this.view.mag = 1; this.arch.refreshLabels(); this.ui.updateViewButtons(); this.updateWalkOverlay();
  }
  togglePov() { this.camera.togglePov(); this.updateWalkOverlay(); this.ui.renderRooms(); }
  setPerson(patch) { this.avatar.setSettings(patch); if (this.camera.mode === 'walk') this.camera.syncPerson(0, 0); this.avatar.cone.visible = this.camera.mode === 'plan'; this.ui.renderRooms(); }
  personToEntrance() {
    const s = this.camera.walkStart(); this.avatar.setPose(s.x, s.z, s.yaw); this.avatar.save();
    if (this.camera.mode === 'walk') this.camera.placeWalker(s); else this.ui.toast('Person moved back to the entrance.');
  }
  updateWalkOverlay() {
    const walk = this.camera.mode === 'walk', locked = this.camera.walk.locked;
    $('#walkOverlay').classList.toggle('show', walk);
    $('#walkOverlay').innerHTML = this.touch && !locked ? '<b>Walkthrough</b> · joystick to move · drag to look · tap a door' : locked ? '<b>Walkthrough</b> · WASD move · Shift run · click a door to open/close · <kbd>Esc</kbd> exit' : '<b>Walkthrough</b> · Click the view to look with the mouse (or drag) · WASD move · <kbd>Esc</kbd> exit';
    $('#crosshair').classList.toggle('show', walk && locked);
    $('#walkPov').textContent = this.camera.walk.pov === 'first' ? '👁 3rd person' : '👁 1st person';
  }
  setWallMode(m) {
    this.view.wallMode = m;
    if (this.camera.mode === 'orbit' || this.camera.mode === 'plan') this.arch.applyWallMode(m);
    this.ui.updateViewButtons(); this.ui.renderProps();
  }
  toggleGrid() { this.view.grid = !this.view.grid; this.grid.visible = this.view.grid && this.camera.mode !== 'walk'; this.ui.updateViewButtons(); }
  updateGrid() { /* grid lines are fixed at 25 cm / 1 m; snap size is independent */ }
  updateGizmoSnap() { this.tc.setRotationSnap(this.view.rotSnap ? this.view.rotSnap * DEG : null); }
  toggleMeasurements() {
    this.view.measurements = !this.view.measurements; this.arch.refreshLabels();
    this.measure.showDistances(this.selection?.type === 'furniture' ? this.furniture.get(this.selection.id) : null);
    this.ui.updateViewButtons(); this.ui.renderMeasure();
  }
  setMeasureTool(on) {
    this.view.measureTool = on; if (!on) this.measure.cancelPending();
    if (on) { this.tc.detach(); this.ui.showTab('measure'); }
    else if (this.selection?.type === 'furniture' && this.camera.mode !== 'walk') this.tc.attach(this.furniture.nodes.get(this.selection.id).root);
    this.renderer.domElement.style.cursor = on ? 'crosshair' : '';
    this.ui.updateViewButtons(); this.ui.renderMeasure();
  }

  /* ---------------- selection ---------------- */
  clearSelection() {
    this.selection = null; this.tc.detach(); this.furniture.setSelected(null);
    this.arch.highlightRoom(null); this.arch.highlightWall(null); this.measure.showDistances(null);
    this.arch.refreshLabels(); this.ui.renderProps(); this.ui.renderRooms();
  }
  selectFurniture(id, focus = false) {
    const it = this.furniture.get(id); if (!it) return;
    this.selection = { type: 'furniture', id }; this.furniture.setSelected(id);
    this.arch.highlightRoom(null); this.arch.highlightWall(null);
    if (this.camera.mode !== 'walk' && !this.view.measureTool) this.tc.attach(this.furniture.nodes.get(id).root);
    this.measure.showDistances(it); this.arch.refreshLabels(); this.ui.renderProps(); this.ui.renderRooms();
    if (focus) this.focusSelection();
  }
  selectWall(id, side = 1) {
    this.selection = { type: 'wall', id }; this.ui.wallSide = side; this.tc.detach(); this.furniture.setSelected(null);
    this.arch.highlightRoom(null); this.arch.highlightWall(id); this.measure.showDistances(null);
    this.arch.refreshLabels(); this.ui.renderProps(); this.ui.renderRooms();
  }
  selectRoom(id, focus = false) {
    this.selection = { type: 'room', id }; this.tc.detach(); this.furniture.setSelected(null);
    this.arch.highlightWall(null); this.arch.highlightRoom(id); this.measure.showDistances(null);
    this.ui.matRoom = id; if (!this.state.plan.rooms.find((r) => r.id === id)?.external) this.ui.paintRoom = id;
    this.arch.refreshLabels(); this.ui.renderProps(); this.ui.renderRooms(); this.ui.renderMaterials();
    if (focus) this.focusSelection();
  }
  focusSelection() {
    const s = this.selection; if (!s) return this.camera.reset();
    if (s.type === 'furniture') { const it = this.furniture.get(s.id); if (it) this.camera.focusBox(it.x, it.z, Math.max(it.w, 1.6), Math.max(it.d, 1.6), it.elev + it.h); }
    else if (s.type === 'room') { const r = this.state.plan.rooms.find((x) => x.id === s.id); const b = polyBounds(r.poly); this.camera.focusBox(b.cx, b.cz, b.w, b.d, 1.2); }
    else if (s.type === 'wall') { const w = this.state.plan.walls.find((x) => x.id === s.id); const f = wallFrame(w); this.camera.focusBox(f.ax + f.dx * f.len / 2, f.az + f.dz * f.len / 2, Math.max(f.len, 2), 2, 2.6); }
  }
  /** Start just inside the room's door looking in; doorless rooms: one end of the long axis. */
  walkInRoom(id) {
    const r = this.state.plan.rooms.find((x) => x.id === id); const b = polyBounds(r.poly);
    const prio = { main: 0, bedroom: 1, utility: 2, shelter: 3, bathroom: r.type === 'bath' ? 0 : 4 };
    let best = null;
    for (const w of this.state.plan.walls) for (const o of w.openings || []) {
      if (o.type !== 'door') continue; const f = wallFrame(w);
      for (const side of [1, -1]) for (const depth of [1.2, 0.55]) {
        const x = f.ax + f.dx * o.offset + f.nx * side * (w.t / 2 + depth), z = f.az + f.dz * o.offset + f.nz * side * (w.t / 2 + depth);
        if (!pointInPoly(x, z, r.poly) || !pointInPoly(f.ax + f.dx * o.offset + f.nx * side * (w.t / 2 + 0.3), f.az + f.dz * o.offset + f.nz * side * (w.t / 2 + 0.3), r.poly)) continue;
        if (!best || prio[o.kind] < best.p) best = { x, z, yaw: Math.atan2(-f.nx * side, -f.nz * side), p: prio[o.kind] };
        break;
      }
    }
    if (!best) best = b.d >= b.w ? { x: b.cx, z: b.z1 - 0.6, yaw: 0 } : { x: b.x0 + 0.6, z: b.cz, yaw: -Math.PI / 2 };
    else { const dx = b.cx - best.x, dz = b.cz - best.z; if (Math.hypot(dx, dz) > 0.6) best.yaw = Math.atan2(-dx, -dz); }
    this.setView('walk', best);
  }

  /* ---------------- furniture ops ---------------- */
  addFurniture(type) {
    const def = CATALOG[type]; const plan = this.state.plan;
    let room = this.selection?.type === 'room' ? plan.rooms.find((r) => r.id === this.selection.id) : null;
    if (!room && this.selection?.type === 'furniture') room = this.furniture.roomOf(this.furniture.get(this.selection.id));
    if (!room) { const t = this.camera.mode === 'plan' ? this.camera.planCtl.target : this.camera.orbit.target; room = this.arch.roomAt(t.x, t.z, false); }
    if (!room) room = plan.rooms.find((r) => r.id === 'living');
    const it = makeItem(type, 0, 0, 0, {}, plan.wallHeight);
    const b = polyBounds(room.poly); let best = null;
    for (let rad = 0; rad <= 3.2 && !best; rad += 0.1) {
      const n = rad === 0 ? 1 : Math.ceil((2 * Math.PI * rad) / 0.1);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2; it.x = round(b.cx + Math.cos(a) * rad, 2); it.z = round(b.cz + Math.sin(a) * rad, 2);
        if (!obbCorners(this.furniture.obb(it), 0.02).every(([x, z]) => pointInPoly(x, z, room.poly))) continue;
        const is = this.furniture.check(it); if (!is.walls.length && !is.items.length && !is.outside) { best = [it.x, it.z]; break; }
      }
    }
    [it.x, it.z] = best || [round(b.cx, 2), round(b.cz, 2)];
    it.origin = { x: it.x, z: it.z, rot: it.rot, elev: it.elev, w: it.w, d: it.d, h: it.h };
    this.state.design.furniture.push(it); this.furniture.build(it); this.furniture.refreshWarnings();
    this.history.commit('add'); this.selectFurniture(it.id); this.ui.renderFurniture();
    this.ui.toast(`${def.name} added to ${room.name}${best ? '' : ' — overlaps something, drag it to a free spot'}.`, !best);
  }
  moveItem(it, x, z) {
    const test = { ...it, x, z }; if (this.furniture.isOutside(test)) { this.ui.toast('That would put it outside the flat.', true); return; }
    it.x = round(x, 3); it.z = round(z, 3); this.furniture.sync(it); this.afterItemChange(it, true);
  }
  updateItem(id, patch, commit = true, live = false) {
    const it = this.furniture.get(id); if (!it) return;
    const rebuild = ['w', 'd', 'h', 'r', 'color', 'material', 'type', 'variant'].some((k) => k in patch && patch[k] !== it[k]);
    const prev = { x: it.x, z: it.z, rot: it.rot };
    Object.assign(it, patch);
    if (('x' in patch || 'z' in patch || 'rot' in patch || 'w' in patch || 'd' in patch) && this.furniture.isOutside(it) && !this.furniture.isOutside({ ...it, ...prev })) {
      Object.assign(it, prev); this.ui.toast('That change would put it outside the flat — position kept.', true);
    }
    if (CATALOG[it.type].mount === 'ceiling' && 'h' in patch) it.elev = this.state.plan.wallHeight - it.h;
    if (rebuild) { this.furniture.build(it); if (this.selection?.id === id && this.camera.mode !== 'walk' && !this.view.measureTool) { this.tc.attach(this.furniture.nodes.get(id).root); this.furniture.setSelected(id); } }
    else this.furniture.sync(it);
    if (live) { this.furniture.refreshWarnings(); this.measure.showDistances(it); this.ui.updatePropsLive(); return; }
    this.afterItemChange(it, commit);
  }
  afterItemChange(it, commit) {
    this.furniture.refreshWarnings(); this.measure.showDistances(it);
    if (commit) this.history.commit('edit');
    if (this.selection?.type === 'furniture' && this.selection.id === it.id) this.ui.renderProps();
    this.ui.renderFurniture();
  }
  commitSelected() { const it = this.selection?.type === 'furniture' && this.furniture.get(this.selection.id); if (it) this.afterItemChange(it, true); }
  onGizmoRotate() {
    const it = this.selection?.type === 'furniture' && this.furniture.get(this.selection.id); if (!it) return;
    const q = this.furniture.nodes.get(it.id).root.quaternion; const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.x * q.x));
    it.rot = round(normDeg(yaw / DEG), 2); this.furniture.sync(it);
    const is = this.furniture.check(it), n = this.furniture.nodes.get(it.id), bad = is.walls.length || is.items.length || is.outside;
    n.outline.material = bad ? this.furniture.outlineWarnMat : this.furniture.outlineMat; n.warn.visible = !!bad;
    this.measure.showDistances(it); this.ui.updatePropsLive();
  }
  rotateSelected(deg) {
    const it = this.selection?.type === 'furniture' && this.furniture.get(this.selection.id); if (!it) return;
    let r = it.rot + deg; if (this.view.rotSnap && Math.abs(deg) >= this.view.rotSnap) r = Math.round(r / this.view.rotSnap) * this.view.rotSnap;
    this.updateItem(it.id, { rot: normDeg(r) }, true);
  }
  duplicateSelected() {
    const it = this.selection?.type === 'furniture' && this.furniture.get(this.selection.id); if (!it) return;
    const c = clone(it); c.id = uid('f'); c.name = it.name.endsWith(' (copy)') ? it.name : it.name + ' (copy)';
    const room = this.furniture.roomOf(it);
    for (const [dx, dz] of [[0.3, 0.3], [-0.3, 0.3], [0.3, -0.3], [-0.3, -0.3], [0, 0.5], [0.5, 0], [0, -0.5], [-0.5, 0], [0, 0]]) {
      c.x = round(it.x + dx, 3); c.z = round(it.z + dz, 3);
      if (!this.furniture.isOutside(c) && (!room || pointInPoly(c.x, c.z, room.poly))) break;
    }
    c.origin = { x: c.x, z: c.z, rot: c.rot, elev: c.elev, w: c.w, d: c.d, h: c.h };
    this.state.design.furniture.push(c); this.furniture.build(c); this.furniture.refreshWarnings();
    this.history.commit('duplicate'); this.selectFurniture(c.id); this.ui.renderFurniture(); this.ui.toast(`Duplicated ${it.name}.`);
  }
  deleteSelected() {
    const it = this.selection?.type === 'furniture' && this.furniture.get(this.selection.id); if (!it) return;
    this.tc.detach(); this.state.design.furniture = this.state.design.furniture.filter((f) => f.id !== it.id);
    this.furniture.remove(it.id); this.furniture.refreshWarnings(); this.history.commit('delete');
    this.clearSelection(); this.ui.renderFurniture(); this.ui.toast(`Deleted ${it.name} (Ctrl+Z to undo).`);
  }
  resetItem(id, what) {
    const it = this.furniture.get(id); if (!it?.origin) return; const o = it.origin;
    if (what === 'pos') this.updateItem(id, { x: o.x, z: o.z, rot: o.rot, elev: o.elev }, true);
    else this.updateItem(id, { w: o.w, d: o.d, h: o.h }, true);
  }

  /* ---------------- architecture finishes ---------------- */
  setFloor(roomId, key) {
    const r = this.state.plan.rooms.find((x) => x.id === roomId); if (!r) return;
    if (key === r.floor) delete this.state.design.floors[roomId]; else this.state.design.floors[roomId] = key;
    this.arch.setFloorFinish(roomId, key); this.history.commit('floor');
    this.ui.renderMaterials(); if (this.selection?.type === 'room') this.ui.renderProps();
  }
  setFloorMany(ids, key) {
    for (const id of ids) { const r = this.state.plan.rooms.find((x) => x.id === id); if (key === r.floor) delete this.state.design.floors[id]; else this.state.design.floors[id] = key; this.arch.setFloorFinish(id, key); }
    this.history.commit('floors'); this.ui.renderMaterials(); this.ui.toast(`Applied ${FLOOR_FINISHES[key].label} to ${ids.length} rooms.`);
  }
  paintWall(id, sides, patch, commit = true) {
    const w = this.state.plan.walls.find((x) => x.id === id); if (!w) return;
    const d = this.state.design; d.walls[id] = d.walls[id] || {};
    for (const s of sides) d.walls[id][s > 0 ? 'pos' : 'neg'] = { ...this.arch.sideFinish(w, s), ...patch };
    if (commit) { this.arch.buildWalls(); this.history.commit('paint'); this.ui.renderProps(); }
    else this.applyWallMaterials(w);
  }
  applyWallMaterials(w) {
    const sp = this.arch.sideFinish(w, 1), sn = this.arch.sideFinish(w, -1);
    const mp = this.mats.wall(sp.finish, sp.color), mn = this.mats.wall(sn.finish, sn.color);
    for (const m of this.arch.wallMeshes) if (m.userData.wallId === w.id) { m.material = [mp, mn, m.material[2], m.material[3], mp, mn]; }
  }
  restoreWall(id) { delete this.state.design.walls[id]; this.arch.buildWalls(); this.history.commit('restore wall'); this.ui.renderProps(); }
  paintRoomWalls(roomId, patch) {
    let n = 0; const d = this.state.design;
    for (const w of this.state.plan.walls) for (const s of [1, -1]) {
      if (this.arch.sideRoom(w, s)?.id !== roomId) continue; n++;
      const key = s > 0 ? 'pos' : 'neg';
      if (patch) { d.walls[w.id] = d.walls[w.id] || {}; d.walls[w.id][key] = { ...this.arch.sideFinish(w, s), ...patch }; }
      else if (d.walls[w.id]) { delete d.walls[w.id][key]; if (!Object.keys(d.walls[w.id]).length) delete d.walls[w.id]; }
    }
    this.arch.buildWalls(); this.history.commit('paint room');
    const r = this.state.plan.rooms.find((x) => x.id === roomId);
    this.ui.toast(patch ? `Painted ${n} wall faces in ${r.name}.` : `Restored ${n} wall faces in ${r.name}.`);
  }
  toggleDoor(id) { this.arch.toggleDoor(id); if (!this.showcase?.previewing) this.history.commit('door'); }
  setLighting(patch, commit = true, rerender = true) {
    Object.assign(this.state.design.lighting, patch); this.lighting.apply(); this.ui.updateViewButtons();
    if (rerender) this.ui.renderLighting(); if (commit) this.history.commit('lighting');
    if (!this.selection) this.ui.renderProps();
  }

  /* ---------------- design style ---------------- */
  /** Apple-inspired interior v2: one restrained palette (matte white lacquer, light oak, warm grey wool, aluminium, quartz),
      handle-less joinery with 3 mm shadow gaps, shared height datums (full-height joinery at 2.40), pale limestone through
      the living spaces, wide light oak in the bedrooms, microcement in the shelter; floating cement bench + backlit stretch
      ceiling in the living room. Pure data change (one undo step via applyStyle). */
  applyAppleLook() {
    const d = this.state.design, p = this.state.plan, H = p.wallHeight, arch = this.arch;
    const C = { wall: '#f5f5f2', bathTile: '#f3f3f1' };
    const FLOORS = { living: 'stone', dining: 'stone', circulation: 'stone', kitchen: 'stone', bedroom: 'oakWide', shelter: 'cementFloor' };
    for (const r of p.rooms) { const f = FLOORS[r.type]; if (f) { if (f === r.floor) delete d.floors[r.id]; else d.floors[r.id] = f; } }
    d.walls = {};
    for (const w of p.walls) for (const s of [1, -1]) {
      const r = arch.sideRoom(w, s); if (!r || r.external) continue;
      const v = ['bedroom', 'living', 'dining', 'circulation', 'kitchen'].includes(r.type) ? { finish: 'paint', color: C.wall } : r.type === 'bath' ? { finish: 'tiles', color: C.bathTile } : null;
      if (v) (d.walls[w.id] ||= {})[s > 0 ? 'pos' : 'neg'] = v;
    }
    const inLiving = (it) => arch.roomAt(it.x, it.z)?.id === 'living';
    const sofa = d.furniture.find((it) => ['sofa3', 'sofa2', 'sofaL'].includes(it.type) && inLiving(it));
    if (sofa && !d.furniture.some((it) => it.type === 'floatingBench' && inLiving(it))) {
      const a = sofa.rot * DEG, fx = Math.sin(a), fz = Math.cos(a), bd = CATALOG.floatingBench.dims[1];
      const bx = sofa.x - fx * sofa.d / 2, bz = sofa.z - fz * sofa.d / 2; // keep the sofa's back against the same wall
      d.furniture.splice(d.furniture.indexOf(sofa), 1, makeItem('floatingBench', round(bx + fx * bd / 2, 3), round(bz + fz * bd / 2, 3), sofa.rot, { w: sofa.w }, H));
    }
    d.furniture = d.furniture.filter((it) => !(it.type === 'ceilingFan' && inLiving(it)));
    const living = p.rooms.find((r) => r.id === 'living');
    if (living && !d.furniture.some((it) => it.type === 'stretchCeiling' && inLiving(it))) {
      const b = polyBounds(living.poly);
      d.furniture.push(makeItem('stretchCeiling', round(b.cx, 2), round(b.cz, 2), 0, { w: round(b.w - 0.7, 2), d: round(b.d - 0.75, 2) }, H));
    }
    // R2.1 Agency: only items still wearing a known default (their type's v0/v2 catalogue colour, or a v1 palette colour)
    // take the v2 finish; custom colours stay. `origin` (Reset position) only follows the fields the upgrade changes.
    const tallH = Math.min(2.4, H);
    for (const it of d.furniture) {
      const def = CATALOG[it.type], col = String(it.color || '').toLowerCase();
      if (col === def.color.toLowerCase() || col === (V0_COLORS[it.type] || '') || V1_PALETTE.includes(col)) { it.color = def.color; it.material = def.mat; }
      const ch = {};
      if (['wardrobe', 'ovenTower', 'fridge'].includes(it.type) && it.h !== tallH) ch.h = it.h = tallH;
      const D = { fridge: 0.65, ovenTower: 0.65 }[it.type];
      if (D && Math.abs(it.d - D) > 1e-6) { // tall kitchen units share one 0.65 front plane; back stays on the same wall
        const a = it.rot * DEG, fx = Math.sin(a), fz = Math.cos(a), bx = it.x - fx * it.d / 2, bz = it.z - fz * it.d / 2;
        const nx = round(bx + fx * D / 2, 4), nz = round(bz + fz * D / 2, 4);
        if (it.origin) { it.origin.x = round(it.origin.x + nx - it.x, 4); it.origin.z = round(it.origin.z + nz - it.z, 4); } // shift, don't overwrite
        ch.d = it.d = D; it.x = nx; it.z = nz;
      }
      if (it.origin) Object.assign(it.origin, ch);
    }
    // R2.4 for upgraded saves too: an oven tower beside the fridge column (same wall, ≤ 35 cm apart) slides along
    // the wall to abut it, so the tall units read as one run (carcasses touch → 3 mm door gap).
    for (const ov of d.furniture.filter((it) => it.type === 'ovenTower')) {
      const a = ov.rot * DEG, [u, v] = obbAxes(a);
      const fr = d.furniture.find((f) => f.type === 'fridge' && Math.abs(normDeg(f.rot - ov.rot)) < 1 &&
        Math.abs(((f.x - ov.x) * v[0] + (f.z - ov.z) * v[1]) - (f.d - ov.d) / 2) < 0.02);
      if (!fr || (ov.origin && (Math.abs(ov.x - ov.origin.x) > 1e-3 || Math.abs(ov.z - ov.origin.z) > 1e-3))) continue; // user-placed: leave it
      const s = (fr.x - ov.x) * u[0] + (fr.z - ov.z) * u[1], need = (fr.w + ov.w) / 2, gap = Math.abs(s) - need;
      if (gap <= 0.0005 || gap > 0.35) continue;
      const delta = Math.sign(s) * gap, test = { ...ov, x: ov.x + u[0] * delta, z: ov.z + u[1] * delta };
      const hits = this.furniture.check(test);
      if (hits.walls.length || hits.outside || hits.items.some((id) => id !== fr.id)) continue;
      ov.x = round(test.x, 4); ov.z = round(test.z, 4); if (ov.origin) { ov.origin.x = ov.x; ov.origin.z = ov.z; } // was at its default spot → default moves with it
    }
    // a TV standing on a console sits exactly on its top (0.50)
    for (const tv of d.furniture.filter((it) => it.type === 'tv' && CATALOG[it.type].mount !== 'wall')) {
      const con = d.furniture.find((c) => c.type === 'tvConsole' && obbOverlap(this.furniture.obb(tv), this.furniture.obb(c), 0));
      const e = con && round(con.elev + con.h, 4); if (con && e !== tv.elev) { tv.elev = e; if (tv.origin) tv.origin.elev = e; }
    }
    d.lighting.preset = 'neutral'; d.style = 'apple2';
  }
  applyStyle(manual, msg) {
    this.selection = null; this.tc.detach(); this.applyAppleLook(); this.restore(clone(this.state));
    this.history.commit('apple look'); this.ui.toast(msg || 'Apple-inspired look (v2) applied — Ctrl+Z to undo.', false, 4500);
  }
  setMag(f) {
    if (this.camera.mode === 'walk') return;
    const s = this.selection; let c = null;
    if (s?.type === 'room') { const b = polyBounds(this.state.plan.rooms.find((r) => r.id === s.id).poly); c = { x: b.cx, z: b.cz }; }
    else if (s?.type === 'furniture') { const it = this.furniture.get(s.id); if (it) c = { x: it.x, z: it.z }; }
    this.view.mag = f; this.camera.magnify(f, c); this.ui.updateViewButtons();
  }

  /* ---------------- plan edits: ceiling height & calibration ---------------- */
  setWallHeight(v) {
    const p = this.state.plan; const old = p.wallHeight; if (Math.abs(v - old) < 1e-4) return;
    p.wallHeight = v;
    for (const it of this.state.design.furniture) if (CATALOG[it.type].mount === 'ceiling') it.elev = v - it.h;
    this.rebuildPlan(); this.history.commit('height'); this.ui.toast(`Ceiling height set to ${v.toFixed(2)} m (assumed).`);
  }
  rebuildPlan() {
    this.arch.build(); this.lighting.build(); this.furniture.rebuildAll();
    if (this.selection?.type === 'furniture' && this.furniture.nodes.get(this.selection.id) && this.camera.mode !== 'walk') this.tc.attach(this.furniture.nodes.get(this.selection.id).root);
    if (this.selection?.type === 'room') this.arch.highlightRoom(this.selection.id);
    if (this.selection?.type === 'wall') this.arch.highlightWall(this.selection.id);
    this.arch.ceilings.visible = this.camera.mode === 'walk'; this.arch.planOnly.visible = this.camera.mode === 'plan'; this.furniture.setPlanMode();
    this.ui.renderAll();
  }
  scalePlan(f) {
    const p = this.state.plan; const S = (v) => round(v * f, 4);
    for (const r of p.rooms) { r.poly = r.poly.map(([x, z]) => [S(x), S(z)]); if (r.label) r.label = r.label.map(S); }
    for (const w of p.walls) { w.a = w.a.map(S); w.b = w.b.map(S); for (const o of w.openings || []) o.offset = S(o.offset); }
    for (const c of p.columns || []) { c.x0 = S(c.x0); c.x1 = S(c.x1); c.z0 = S(c.z0); c.z1 = S(c.z1); }
    for (const it of this.state.design.furniture) { it.x = S(it.x); it.z = S(it.z); if (it.origin) { it.origin.x = S(it.origin.x); it.origin.z = S(it.origin.z); } }
    p.calibration = p.calibration || { factor: 1, history: [] }; p.calibration.factor = round(p.calibration.factor * f, 6);
  }
  calibrate(roomId, axis, value, rescale) {
    const p = this.state.plan, r = p.rooms.find((x) => x.id === roomId); const b = polyBounds(r.poly); const cur = axis === 'w' ? b.w : b.d;
    if (rescale) {
      const f = value / cur;
      if (f < 0.7 || f > 1.4) { this.ui.toast(`That is ${Math.round((f - 1) * 100)}% off the model — check the value (limit ±30%).`, true, 4500); return; }
      this.scalePlan(f); p.calibration.history.push({ room: roomId, axis, value, factor: round(f, 5), at: new Date().toISOString() });
    }
    r.confirmed = { ...(r.confirmed || {}), [axis]: value };
    this.rebuildPlan(); this.history.commit('calibrate');
    this.ui.toast(rescale ? `Plan rescaled ×${(value / cur).toFixed(3)} so ${r.name} ${axis === 'w' ? 'width' : 'depth'} = ${value.toFixed(2)} m ✓` : `${r.name} ${axis === 'w' ? 'width' : 'depth'} recorded as ${value.toFixed(2)} m ✓`, false, 4000);
  }
  resetCalibration() { const f = this.state.plan.calibration.factor; this.scalePlan(1 / f); this.state.plan.calibration.factor = 1; this.rebuildPlan(); this.history.commit('reset calibration'); this.ui.toast('Plan scale restored to the original estimate.'); }
  unconfirm(roomId) { const r = this.state.plan.rooms.find((x) => x.id === roomId); delete r.confirmed; this.rebuildPlan(); this.history.commit('unconfirm'); }

  /* ---------------- persistence ---------------- */
  scheduleAutosave() { clearTimeout(this._saveTimer); this._saveTimer = setTimeout(() => { this._saveTimer = null; this.save(false); }, 700); }
  save(manual) {
    try {
      Persistence.save(this.showcase?.persistState() || this.state); // never persist a showcase preview
      const t = new Date(); this.ui.setSaveState(`${manual ? 'Saved' : 'Autosaved'} ${String(t.getHours()).padStart(2, '0')}:${String(t.getMinutes()).padStart(2, '0')}`);
      if (manual) this.ui.toast('Design saved in this browser (localStorage).');
    } catch (e) { console.error(e); this.ui.setSaveState('Save failed'); this.ui.toast('Could not save: ' + e.message, true, 5000); }
  }
  restore(snap) {
    const planChanged = JSON.stringify(snap.plan) !== JSON.stringify(this.state.plan);
    this.state.plan = snap.plan; this.state.design = snap.design;
    if (planChanged) { this.arch.build(); this.lighting.build(); }
    else { this.arch.buildWalls(); for (const r of this.state.plan.rooms) this.arch.setFloorFinish(r.id, this.state.design.floors[r.id] || r.floor); this.arch.syncDoorsFromDesign(false); }
    this.furniture.rebuildAll(); this.lighting.apply();
    const s = this.selection;
    if (s?.type === 'furniture' && !this.furniture.get(s.id)) this.clearSelection();
    else if (s?.type === 'furniture') this.selectFurniture(s.id);
    else if (s?.type === 'room') this.selectRoom(s.id); else if (s?.type === 'wall') this.selectWall(s.id, this.ui.wallSide);
    this.arch.ceilings.visible = this.camera.mode === 'walk'; this.arch.planOnly.visible = this.camera.mode === 'plan'; this.furniture.setPlanMode();
    this.ui.renderAll();
  }
  async menuAction(act) {
    if (act === 'export-json') {
      const blob = new Blob([JSON.stringify(Persistence.wrap(this.state), null, 2)], { type: 'application/json' });
      Persistence.download(`hdb-4room-design-${this.stamp()}.json`, blob); this.ui.toast('Design exported as JSON.');
    } else if (act === 'import-json') $('#fileImport').click();
    else if (act === 'help') this.ui.showHelp();
    else if (act === 'export-png') {
      const tcVis = this.tc.visible; this.tc.visible = false; this.renderer.render(this.scene, this.camera.camera);
      const url = this.renderer.domElement.toDataURL('image/png'); this.tc.visible = tcVis;
      const blob = await (await fetch(url)).blob(); Persistence.download(`hdb-4room-view-${this.stamp()}.png`, blob); this.ui.toast('Current view exported as PNG.');
    } else if (act === 'reset-layout') {
      const ok = await this.ui.modal('Reset to the original layout?', '<p>This restores the traced floor plan, the suggested furniture from the reference image, original floors, walls and lighting. You can still undo (Ctrl+Z) afterwards.</p>', [{ label: 'Cancel', value: false }, { label: 'Reset layout', value: true, cls: 'danger' }]);
      if (!ok) return;
      this.selection = null; this.tc.detach(); this.measure.clear();
      this.state = { plan: clone(DEFAULT_PLAN), design: defaultDesign(DEFAULT_PLAN) }; this.rebuildPlan(); this.clearSelection();
      this.history.commit('reset'); this.setView('orbit'); this.camera.reset(); this.ui.toast('Original layout restored.');
    }
  }
  async importFile(file) {
    try {
      const data = JSON.parse(await file.text()); const { data: d, skipped } = Persistence.validate(Persistence.migrate(data));
      this.selection = null; this.tc.detach(); this.state = { plan: d.plan, design: d.design }; this.rebuildPlan(); this.clearSelection();
      this.history.commit('import'); this.save(false);
      this.ui.toast(`Imported design (${d.design.furniture.length} items${skipped ? `, ${skipped} unknown skipped` : ''}).`, !!skipped, 4000);
    } catch (e) { console.error(e); this.ui.toast('Import failed: ' + e.message, true, 6000); }
  }
  stamp() { const t = new Date(), p = (n) => String(n).padStart(2, '0'); return `${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}-${p(t.getHours())}${p(t.getMinutes())}`; }

  /* ---------------- library thumbnails (rendered with the main renderer) ---------------- */
  ensureThumbs() {
    if (this.thumbQueue) return;
    this.thumbQueue = Object.keys(CATALOG).filter((k) => !this.thumbs.has(k));
    const s = this.thumbScene = new THREE.Scene(); s.environment = this.scene.environment; s.background = new THREE.Color('#e6e3de'); // white pieces need a backdrop
    s.add(new THREE.HemisphereLight('#ffffff', '#b8b0a4', 1.25)); const dl = new THREE.DirectionalLight('#ffffff', 1.9); dl.position.set(3, 5, 4); s.add(dl);
    this.thumbCam = new THREE.PerspectiveCamera(30, 160 / 110, 0.01, 50);
    this.thumbCanvas = document.createElement('canvas'); this.thumbCanvas.width = 160; this.thumbCanvas.height = 110;
  }
  /** Frame the whole bounding box: grow the distance until all 8 corners project inside the frame (R2.7). Ceiling items from below. */
  fitThumbCam(g, below) {
    const cam = this.thumbCam, box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
    const dir = new THREE.Vector3(0.62, below ? -0.55 : 0.48, 0.95).normalize(), p = new THREE.Vector3();
    const corners = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
    let dist = Math.max(0.1, 0.5 * sz.length()) * 1.2;
    for (let n = 0; n < 60; n++) {
      cam.position.copy(c).addScaledVector(dir, dist); cam.lookAt(c); cam.updateMatrixWorld(); cam.updateProjectionMatrix();
      const m = Math.max(...corners.map((v) => { p.copy(v).project(cam); return Math.max(Math.abs(p.x), Math.abs(p.y)); }));
      if (m < 0.9) break; dist *= 1.06;
    }
  }
  renderThumbs() {
    const r = this.renderer, W = 160, H = 110, pr = r.getPixelRatio(), cv = r.domElement;
    if (cv.width < W * pr || cv.height < H * pr) return;
    const S = cv.width >= 2 * W * pr && cv.height >= 2 * H * pr ? 2 : 1; // render 2× and downsample so 3 mm lines stay crisp
        for (let n = 0; n < 4 && this.thumbQueue.length; n++) {
      const type = this.thumbQueue.shift(), def = CATALOG[type]; const g = new THREE.Group();
      const [w, d, h] = def.dims; def.build(new Kit(g, this.mats), { w, d, h, r: def.radius, P: this.mats.furniture(def.mat, def.color) });
      g.traverse((o) => { if (o.isMesh) o.castShadow = false; }); this.thumbScene.add(g);
      this.fitThumbCam(g, def.thumbBelow);
      r.setViewport(0, 0, W * S, H * S); r.setScissor(0, 0, W * S, H * S); r.setScissorTest(true);
      r.render(this.thumbScene, this.thumbCam);
      const ctx = this.thumbCanvas.getContext('2d'); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.clearRect(0, 0, W, H); ctx.drawImage(cv, 0, cv.height - H * S * pr, W * S * pr, H * S * pr, 0, 0, W, H);
      this.thumbs.set(type, this.thumbCanvas.toDataURL('image/png'));
      this.thumbScene.remove(g); releaseGeo(g);
    }
    r.setScissorTest(false); const sz = r.getSize(new THREE.Vector2()); r.setViewport(0, 0, sz.x, sz.y);
    this.ui.refreshThumbs();
  }
}

