
/* =====================================================================
   8. DASHBOARD UI — every control is wired to real scene/state data.
   ===================================================================== */
const ROOM_COLORS = { bedroom: '#c9b28f', living: '#d9d4c7', dining: '#d9d4c7', kitchen: '#a9b1b8', bath: '#9fb5c4', utility: '#b9b1a3', shelter: '#8f969d', circulation: '#e2ddd2', ledge: '#c7c7c7' };
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];

class UI {
  constructor(app) { this.app = app; this.furnCat = 'all'; this.furnQuery = ''; this.matRoom = 'living'; this.paintRoom = 'living'; this.paintColor = '#f2eee7'; this.paintFinish = 'paint'; this.wallSide = 1; this.bothSides = false; }
  get s() { return this.app.state; }
  init() {
    const A = this.app;
    $$('#leftTabs button').forEach((b) => b.onclick = () => this.showTab(b.dataset.tab));
    $$('#viewSeg button, #camSeg button').forEach((b) => b.onclick = () => A.setView(b.dataset.view));
    $('#btnWalk').onclick = () => A.setView('walk');
    $('#btnUndo').onclick = () => A.history.undo(); $('#btnRedo').onclick = () => A.history.redo();
    $('#btnSave').onclick = () => A.save(true);
    $('#btnExport').onclick = (e) => { e.stopPropagation(); $('#exportMenu').classList.toggle('open'); };
    document.addEventListener('click', () => $('#exportMenu').classList.remove('open'));
    $('#exportMenu').onclick = (e) => { const act = e.target.closest('button')?.dataset.act; if (!act) return; $('#exportMenu').classList.remove('open'); A.menuAction(act); };
    $('#fileImport').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) A.importFile(f); };
    $('#btnHelp').onclick = () => this.showHelp();
    $('#toggleLeft').onclick = () => { if (this.narrow()) { $('#app').classList.toggle('left-open'); $('#app').classList.remove('right-open'); } else $('#app').classList.toggle('left-collapsed'); };
    $('#toggleRight').onclick = () => $('#app').classList.toggle(this.narrow() ? 'right-open' : 'right-collapsed');
    $('#backdrop').onclick = () => this.closeDrawer();
    $('#propsClose').onclick = (e) => { e.stopPropagation(); this.app.clearSelection(); };
    $('#propsToggle').onclick = (e) => { e.stopPropagation(); this.toggleSheet(); };
    $('#propsHead').onclick = () => { if (this.narrow()) this.toggleSheet(); };
    $('#walkExit').onclick = () => A.setView(A.camera.walk.prev?.mode || 'orbit');
    $('#walkPov').onclick = () => A.togglePov();
    $$('#wallSeg button').forEach((b) => b.onclick = () => A.setWallMode(b.dataset.wall));
    $('#btnResetCam').onclick = () => { A.camera.reset(); A.view.mag = 1; this.updateViewButtons(); };
    $$('#magSeg button').forEach((b) => b.onclick = () => A.setMag(+b.dataset.mag));
    $('#btnGrid').onclick = () => A.toggleGrid();
    $('#btnSnap').onclick = () => { A.view.snap = !A.view.snap; this.updateViewButtons(); this.renderFurniture(); };
    $('#btnMeasureToggle').onclick = () => A.toggleMeasurements();
    $('#btnLabels').onclick = () => { A.view.labels = !A.view.labels; A.arch.refreshLabels(); this.updateViewButtons(); };
    $('#btnDayNight').onclick = () => A.setLighting({ mode: A.state.design.lighting.mode === 'day' ? 'night' : 'day' });
    $('#modal').addEventListener('mousedown', (e) => { if (e.target.id === 'modal') this.closeModal(); });
    this.renderAll();
  }
  narrow() { return window.matchMedia('(max-width:860px)').matches; }
  closeDrawer() { $('#app').classList.remove('left-open'); }
  toggleSheet(open) { const a = $('#app'); const on = open ?? !a.classList.contains('right-open'); a.classList.toggle('right-open', on); $('#propsToggle').textContent = on ? '▾' : '▴'; }
  renderAll() { this.renderRooms(); this.renderFurniture(); this.renderMaterials(); this.renderLighting(); this.renderMeasure(); this.renderProps(); this.updateViewButtons(); this.updateHistoryButtons(); }
  showTab(t) { $$('#leftTabs button').forEach((b) => b.classList.toggle('active', b.dataset.tab === t)); $$('#left .pane').forEach((p) => p.classList.toggle('active', p.id === 'pane-' + t)); if (t === 'furniture') this.app.ensureThumbs(); }

  toast(msg, warn = false, ms = 2600) {
    const el = document.createElement('div'); el.className = 'toast' + (warn ? ' warn' : ''); el.textContent = msg; $('#toasts').appendChild(el);
    while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
    setTimeout(() => el.remove(), ms);
  }
  modal(title, html, buttons = [{ label: 'Close', value: null }]) {
    return new Promise((resolve) => {
      $('#modalDlg').innerHTML = `<h3>${esc(title)}</h3><div>${html}</div><div class="dlg-actions">${buttons.map((b, i) => `<button class="btn ${b.cls || ''}" data-i="${i}">${esc(b.label)}</button>`).join('')}</div>`;
      $('#modal').classList.add('open'); this._resolve = resolve;
      $$('#modalDlg .dlg-actions button').forEach((b) => b.onclick = () => { this.closeModal(); resolve(buttons[+b.dataset.i].value); });
    });
  }
  closeModal() { if ($('#modal').classList.contains('open')) { $('#modal').classList.remove('open'); this._resolve?.(null); this._resolve = null; } }
  showHelp() {
    const k = [['Left-drag', 'Rotate (3D) · Pan (2D)'], ['Right-drag', 'Pan'], ['Wheel', 'Zoom'], ['Click', 'Select furniture / wall / room · toggle a door'], ['Drag furniture', 'Move it (snaps to grid & walls)'], ['Double-click', 'Room: focus · Furniture: edit'], ['Del / Backspace', 'Delete selected furniture'], ['R / Shift+R', 'Rotate 90° / 15°'], ['Arrow keys', 'Nudge 5 cm (Shift: 1 cm)'], ['G', 'Toggle grid'], ['F', 'Focus selection'], ['Ctrl+D', 'Duplicate'], ['Ctrl+Z / Ctrl+Y', 'Undo / Redo'], ['Ctrl+S', 'Save'], ['Esc', 'Deselect · cancel measuring · exit walkthrough'], ['Walkthrough', 'WASD move · mouse look · Shift run · click doors · V 1st/3rd person · Esc exit'], ['Touch: 1 finger', 'Rotate (3D) · pan (2D) · drag furniture'], ['Touch: 2 fingers', 'Pinch zoom · pan'], ['Touch: double-tap', 'Room: focus · furniture: open editor'], ['Touch walkthrough', 'Left joystick moves · drag to look · tap doors · ✕ Exit']];
    this.modal('Shortcuts & help', `<div class="help-grid">${k.map(([a, b]) => `<kbd>${a}</kbd><span>${b}</span>`).join('')}</div>
      <p class="note" style="margin-top:14px">Geometry is traced from the supplied floor plan and scaled to ≈90 m² internal area. Values marked <span class="est">≈</span> are estimates; values marked <span class="conf">✓</span> are measurements you confirmed (Measure tab). Ceiling height 2.60 m is an assumption.</p>`);
  }

  updateViewButtons() {
    const A = this.app, v = A.view, mode = A.camera.mode;
    $$('#viewSeg button').forEach((b) => b.classList.toggle('active', b.dataset.view === mode));
    $$('#camSeg button').forEach((b) => b.classList.toggle('active', b.dataset.view === mode));
    $('#btnWalk').classList.toggle('on', mode === 'walk');
    $$('#wallSeg button').forEach((b) => { b.classList.toggle('active', b.dataset.wall === v.wallMode); b.disabled = mode === 'dollhouse' || mode === 'walk'; });
    $$('#magSeg button').forEach((b) => { b.classList.toggle('active', +b.dataset.mag === (v.mag || 1)); b.disabled = mode === 'walk'; });
    $('#btnGrid').classList.toggle('on', v.grid); $('#btnSnap').classList.toggle('on', v.snap);
    $('#btnMeasureToggle').classList.toggle('on', v.measurements); $('#btnLabels').classList.toggle('on', v.labels);
    const night = A.state.design.lighting.mode === 'night'; $('#btnDayNight').textContent = night ? '☾ Night' : '☀ Day'; $('#btnDayNight').classList.toggle('on', night);
    $('#modeBadge').textContent = { orbit: '3D Orbit', plan: '2D Floor Plan (top, orthographic)', dollhouse: 'Dollhouse', walk: 'Walkthrough' }[mode];
    $('#viewHint').innerHTML = {
      orbit: 'Left-drag rotate · Right-drag pan · Wheel zoom · Double-click room to focus',
      dollhouse: 'Outer walls cut away · Left-drag rotate · Right-drag pan · Wheel zoom',
      plan: 'Drag empty space to pan · Wheel zoom · Drag furniture to move · Double-click room to zoom',
      walk: 'WASD move · Mouse look · Shift run · Click a door to open · Esc to exit',
    }[mode];
    $('#viewHint').style.display = mode === 'walk' ? 'none' : '';
    $('#app').classList.toggle('walking', mode === 'walk');
    $('#measureBadge').classList.toggle('show', v.measureTool);
  }
  updateHistoryButtons() { $('#btnUndo').disabled = !this.app.history.undoStack.length; $('#btnRedo').disabled = !this.app.history.redoStack.length; }
  setSaveState(t) { $('#saveState').textContent = t; }

  /* ---------------- Rooms pane ---------------- */
  renderRooms() {
    const p = this.s.plan, m = p.meta, sel = this.app.selection;
    const internal = p.rooms.filter((r) => !r.external).reduce((a, r) => a + polyArea(r.poly), 0);
    const ledge = p.rooms.filter((r) => r.external).reduce((a, r) => a + polyArea(r.poly), 0);
    $('#pane-rooms').innerHTML = `
      <div class="card"><h4>Floor plan</h4><div class="kv">
        <span>Property type</span><span>${esc(m.propertyType)}</span>
        <span>Approx. total area</span><span>${m.totalArea} m²</span>
        <span>Internal floor area</span><span>${m.internalArea} m²</span>
        <span>Modelled internal</span><span><span class="est">≈</span> ${internal.toFixed(1)} m²</span>
        <span>Modelled + AC ledge</span><span><span class="est">≈</span> ${(internal + ledge).toFixed(1)} m²</span>
        <span>Bedrooms</span><span>${m.bedrooms}</span><span>Bathrooms</span><span>${m.bathrooms}</span>
      </div>
      <div class="field" style="margin-top:9px"><label>Ceiling height <span class="est">assumed</span></label>
        <div class="row"><div class="unit" style="flex:1"><input type="number" id="inWallH" min="2.2" max="3.6" step="0.05" value="${p.wallHeight.toFixed(2)}"><em>m</em></div></div></div>
      <p class="note">Traced from the supplied plan and scaled to ≈90 m² internal area. <span class="est">≈</span> = estimated, <span class="conf">✓</span> = confirmed by you (Measure tab).</p></div>
      <div class="card"><h4>Person (walkthrough)</h4>
        <div class="grid2"><div class="field"><label>Height</label><div class="unit"><input type="number" id="pHeight" min="120" max="220" step="1" value="${Math.round(this.app.avatar.s.height * 100)}"><em>cm</em></div></div>
        <div class="field"><label>Shirt</label><div class="row"><input type="color" id="pShirt" value="${this.app.avatar.s.shirt}"><span class="lbl">eyes ≈${this.app.avatar.eyeHeight.toFixed(2)} m</span></div></div></div>
        <div class="actions"><button class="btn sm primary" id="pWalk1">🚶 Walk · 1st person</button><button class="btn sm" id="pWalk3">🎥 3rd person</button><button class="btn sm" id="pHome">⟲ To entrance</button></div>
        <p class="note">Set the height to yours to see the flat from your own eye level. In the walkthrough press <kbd>V</kbd> (or 👁) to switch view; the person stays where you leave them.</p></div>
      <div class="section-title">Rooms (${p.rooms.length})</div>
      <div class="list">${p.rooms.map((r) => `<div class="list-item ${sel?.type === 'room' && sel.id === r.id ? 'active' : ''}" data-room="${r.id}">
        <span class="dot" style="background:${ROOM_COLORS[r.type] || '#ccc'}"></span><span class="grow">${esc(r.name)}</span>
        <span class="meta">${r.confirmed?.w || r.confirmed?.d ? '<span class="conf">✓</span>' : '≈'}${polyArea(r.poly).toFixed(1)} m²</span></div>`).join('')}</div>`;
    $$('#pane-rooms [data-room]').forEach((el) => { el.onclick = () => { this.app.selectRoom(el.dataset.room, true); if (this.narrow()) this.closeDrawer(); }; });
    $('#inWallH').onchange = (e) => { const v = clamp(parseFloat(e.target.value) || 2.6, 2.2, 3.6); this.app.setWallHeight(v); };
    $('#pHeight').onchange = (e) => { const v = parseFloat(e.target.value); if (!(v >= 120 && v <= 220)) { this.toast('Height must be 120–220 cm.', true); return this.renderRooms(); } this.app.setPerson({ height: v / 100 }); };
    $('#pShirt').onchange = (e) => this.app.setPerson({ shirt: e.target.value });
    const walk = (pov) => { this.app.camera.walk.pov = pov; if (this.app.camera.mode === 'walk') { this.app.camera.syncPerson(0, 0); this.app.updateWalkOverlay(); } else this.app.setView('walk'); if (this.narrow()) this.closeDrawer(); };
    $('#pWalk1').onclick = () => walk('first'); $('#pWalk3').onclick = () => walk('third');
    $('#pHome').onclick = () => this.app.personToEntrance();
  }

  /* ---------------- Furniture pane ---------------- */
  renderFurniture() {
    const v = this.app.view, q = this.furnQuery.toLowerCase();
    const items = Object.entries(CATALOG).filter(([k, d]) => (this.furnCat === 'all' || d.cat === this.furnCat) && (!q || d.name.toLowerCase().includes(q) || CATEGORIES[d.cat].toLowerCase().includes(q)));
    const probs = [...this.app.furniture.issues.entries()].filter(([, is]) => is.walls.length || is.items.length || is.outside);
    $('#pane-furniture').innerHTML = `
      <input class="search" id="furnSearch" placeholder="Search furniture… (e.g. sofa, bed, sink)" value="${esc(this.furnQuery)}">
      <div class="chips">${[['all', 'All'], ...Object.entries(CATEGORIES)].map(([k, l]) => `<button class="chip ${this.furnCat === k ? 'active' : ''}" data-cat="${k}">${l}</button>`).join('')}</div>
      <div class="lib-grid">${items.map(([k, d]) => `<button class="lib-item" data-add="${k}" title="Add ${esc(d.name)}"><img data-thumb="${k}" alt="" style="width:100%;height:62px;object-fit:contain;border-radius:6px;background:linear-gradient(#f6f5f2,#eceae5)" ${this.app.thumbs.get(k) ? `src="${this.app.thumbs.get(k)}"` : ''}><b>${esc(d.name)}</b><small>${d.dims.map((x) => Math.round(x * 100)).join(' × ')} cm</small></button>`).join('') || '<div class="note">No matches.</div>'}</div>
      <div class="section-title" style="margin-top:16px">Placement</div>
      <div class="card">
        <div class="tog"><span>Grid snapping</span><label class="switch"><input type="checkbox" id="optSnap" ${v.snap ? 'checked' : ''}><span></span></label></div>
        <div class="field"><label>Grid size</label><select id="optGrid">${[0.01, 0.05, 0.1, 0.25].map((g) => `<option value="${g}" ${v.gridSize === g ? 'selected' : ''}>${g * 100} cm</option>`).join('')}</select></div>
        <div class="tog"><span>Snap flush to walls</span><label class="switch"><input type="checkbox" id="optWallSnap" ${v.wallSnap ? 'checked' : ''}><span></span></label></div>
        <div class="field"><label>Rotation snapping</label><select id="optRot">${[[0, 'Off (free)'], [5, '5°'], [15, '15°'], [45, '45°'], [90, '90°']].map(([a, l]) => `<option value="${a}" ${v.rotSnap === a ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
        <p class="note">Items show a red footprint when they hit a wall or another item. Items cannot be dropped outside the flat.</p>
      </div>
      <div class="section-title">Placement warnings (${probs.length})</div>
      ${probs.length ? `<div class="list">${probs.map(([id, is]) => { const it = this.app.furniture.get(id); return it ? `<div class="list-item" data-sel="${id}"><span class="dot" style="background:var(--danger)"></span><span class="grow">${esc(it.name)}</span><span class="meta">${this.issueText(is, true)}</span></div>` : ''; }).join('')}</div>` : '<div class="okbox">No collisions — every item is clear of walls and other furniture.</div>'}`;
    const s = $('#furnSearch'); s.oninput = () => { this.furnQuery = s.value; const pos = s.selectionStart; this.renderFurniture(); const n = $('#furnSearch'); n.focus(); n.setSelectionRange(pos, pos); };
    $$('#pane-furniture [data-cat]').forEach((b) => b.onclick = () => { this.furnCat = b.dataset.cat; this.renderFurniture(); });
    $$('#pane-furniture [data-add]').forEach((b) => b.onclick = () => { this.app.addFurniture(b.dataset.add); if (this.narrow()) this.closeDrawer(); });
    $$('#pane-furniture [data-sel]').forEach((b) => b.onclick = () => { this.app.selectFurniture(b.dataset.sel, true); if (this.narrow()) this.closeDrawer(); });
    $('#optSnap').onchange = (e) => { v.snap = e.target.checked; this.updateViewButtons(); };
    $('#optGrid').onchange = (e) => { v.gridSize = parseFloat(e.target.value); this.app.updateGrid(); };
    $('#optWallSnap').onchange = (e) => { v.wallSnap = e.target.checked; };
    $('#optRot').onchange = (e) => { v.rotSnap = parseInt(e.target.value, 10); this.app.updateGizmoSnap(); };
  }
  issueText(is, short = false) {
    const p = [];
    if (is.outside) p.push(short ? 'outside' : 'Extends outside the flat');
    if (is.walls.length) p.push(short ? 'wall' : `Intersects ${is.walls.length === 1 ? 'a wall' : is.walls.length + ' walls'}`);
    if (is.items.length) p.push(short ? `${is.items.length} item${is.items.length > 1 ? 's' : ''}` : `Overlaps ${is.items.map((id) => esc(this.app.furniture.get(id)?.name || 'item')).join(', ')}`);
    return p.join(short ? ' · ' : '; ');
  }
  refreshThumbs() { $$('#pane-furniture img[data-thumb]').forEach((img) => { const u = this.app.thumbs.get(img.dataset.thumb); if (u && img.src !== u) img.src = u; }); }

  /* ---------------- Materials pane ---------------- */
  finishGrid(keys, active, attr, catalog, texFn) {
    return `<div class="finish-grid">${keys.map((k) => `<button class="finish ${k === active ? 'active' : ''}" data-${attr}="${k}"><img src="${texFn(k)}" alt=""><span>${esc(catalog[k].label)}</span></button>`).join('')}</div>`;
  }
  floorThumb(k) { return this.app.tex.thumb(this.app.tex.floor(k)); }
  renderMaterials() {
    const p = this.s.plan, d = this.s.design; const room = p.rooms.find((r) => r.id === this.matRoom) || p.rooms[0];
    const cur = d.floors[room.id] || room.floor;
    const sel = this.app.selection;
    $('#pane-materials').innerHTML = `
      <div class="card"><h4>Design style</h4>
        <p class="note" style="margin:0 0 8px">Apple-inspired (v2): one restrained palette — matte white lacquer, light oak, warm grey wool, aluminium and white quartz. Handle-less joinery with 3 mm shadow gaps and finger channels, floating units with a soft under-glow, everything aligned to shared heights (seat 0.44 · table 0.75 · worktop 0.90 · full-height 2.40). Pale limestone through the living spaces, wide light oak in the bedrooms, microcement in the shelter, plus a floating cement bench and a backlit stretch ceiling in the living room. Bathrooms keep anti-slip porcelain for safety.</p>
        <div class="actions"><button class="btn sm primary" id="styleApple">Apply Apple-inspired look</button>${d.style === 'apple2' ? '<span class="conf" style="align-self:center">✓ applied</span>' : ''}</div></div>
      <div class="section-title">Flooring</div>
      <div class="field"><label>Room</label><select id="matRoom">${p.rooms.map((r) => `<option value="${r.id}" ${r.id === room.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
      ${this.finishGrid(FLOOR_USER_CHOICES, cur, 'floor', FLOOR_FINISHES, (k) => this.floorThumb(k))}
      <div class="actions" style="margin-top:8px"><button class="btn sm" id="floorAll">Apply to all living spaces</button><button class="btn sm" id="floorReset">Restore original</button></div>
      <div class="section-title" style="margin-top:18px">Walls</div>
      <div class="card"><p class="note" style="margin:0 0 8px">Click any wall in the 3D view to paint just that wall (each side separately). Or paint every wall facing a room:</p>
        <div class="field"><label>Room</label><select id="paintRoom">${p.rooms.filter((r) => !r.external).map((r) => `<option value="${r.id}" ${r.id === this.paintRoom ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></div>
        <div class="field"><label>Finish</label><select id="paintFinish">${Object.entries(WALL_FINISHES).map(([k, f]) => `<option value="${k}" ${k === this.paintFinish ? 'selected' : ''}>${f.label}</option>`).join('')}</select></div>
        <div class="field"><label>Colour</label><div class="row"><div class="swatches" style="flex:1">${PAINT_PRESETS.map((c) => `<span class="sw ${c === this.paintColor ? 'active' : ''}" data-pc="${c}" style="background:${c}"></span>`).join('')}</div></div>
        <div class="row" style="margin-top:6px"><input type="color" id="paintCustom" value="${this.paintColor}"><span class="lbl">Custom colour</span></div></div>
        <div class="actions"><button class="btn sm primary" id="paintApply">Paint room walls</button><button class="btn sm" id="paintReset">Restore room walls</button></div>
        ${sel?.type === 'wall' ? '<p class="note">A wall is selected — its own controls are in the right panel.</p>' : ''}
      </div>
      <div class="section-title">Furniture materials</div>
      <p class="note">Select a furniture item to change its colour and finish (wood, fabric, leather-like, metal, glass, matte plastic) in the right panel.</p>`;
    $('#matRoom').onchange = (e) => { this.matRoom = e.target.value; this.renderMaterials(); };
    $('#styleApple').onclick = () => this.app.applyStyle(true);
    $$('#pane-materials [data-floor]').forEach((b) => b.onclick = () => this.app.setFloor(room.id, b.dataset.floor));
    $('#floorAll').onclick = () => this.app.setFloorMany(p.rooms.filter((r) => ['living', 'dining', 'circulation', 'bedroom'].includes(r.type)).map((r) => r.id), cur);
    $('#floorReset').onclick = () => this.app.setFloor(room.id, room.floor);
    $('#paintRoom').onchange = (e) => { this.paintRoom = e.target.value; };
    $('#paintFinish').onchange = (e) => { this.paintFinish = e.target.value; };
    $$('#pane-materials [data-pc]').forEach((s) => s.onclick = () => { this.paintColor = s.dataset.pc; this.renderMaterials(); });
    $('#paintCustom').oninput = (e) => { this.paintColor = e.target.value; };
    $('#paintApply').onclick = () => this.app.paintRoomWalls(this.paintRoom, { finish: this.paintFinish, color: this.paintColor });
    $('#paintReset').onclick = () => this.app.paintRoomWalls(this.paintRoom, null);
  }

  /* ---------------- Lighting pane ---------------- */
  renderLighting() {
    const L = this.s.design.lighting; const night = L.mode === 'night';
    const hh = Math.floor(L.time), mm = Math.round((L.time - hh) * 60);
    $('#pane-lighting').innerHTML = `
      <div class="section-title">Time of day</div>
      <div class="seg" style="width:100%;display:flex;margin-bottom:10px"><button style="flex:1" data-mode="day" class="${!night ? 'active' : ''}">☀ Day</button><button style="flex:1" data-mode="night" class="${night ? 'active' : ''}">☾ Night</button></div>
      <div class="field"><label>Sun position · ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}</label><input type="range" id="lTime" min="7" max="19" step="0.25" value="${L.time}" ${night ? 'disabled' : ''}></div>
      <div class="field"><label>${night ? 'Moonlight' : 'Sunlight'} strength · ${Math.round(L.sun * 100)}%</label><input type="range" id="lSun" min="0" max="2" step="0.05" value="${L.sun}"></div>
      <div class="section-title">Indoor ceiling lights</div>
      <div class="tog"><span>Ceiling lights (one per room)</span><label class="switch"><input type="checkbox" id="lCeil" ${L.ceilingLights ? 'checked' : ''}><span></span></label></div>
      <div class="tog"><span>Also on during the day</span><label class="switch"><input type="checkbox" id="lDay" ${L.dayLights ? 'checked' : ''}><span></span></label></div>
      <div class="field"><label>Colour temperature</label><div class="seg" style="width:100%;display:flex">${Object.entries(LIGHT_PRESETS).map(([k, p]) => `<button style="flex:1" data-preset="${k}" class="${L.preset === k ? 'active' : ''}">${p.label.split(' ')[0]}</button>`).join('')}</div></div>
      <div class="field"><label>Indoor intensity · ${Math.round(L.indoor * 100)}%</label><input type="range" id="lIndoor" min="0" max="2.5" step="0.05" value="${L.indoor}"></div>
      <p class="note">Night mode turns on warm room lighting and glowing fixtures, dims the sky and uses moonlight — the interior stays readable. Shadows come from the directional sun.</p>`;
    $$('#pane-lighting [data-mode]').forEach((b) => b.onclick = () => this.app.setLighting({ mode: b.dataset.mode }));
    $$('#pane-lighting [data-preset]').forEach((b) => b.onclick = () => this.app.setLighting({ preset: b.dataset.preset }));
    const live = (id, key) => { const el = $('#' + id); el.oninput = () => this.app.setLighting({ [key]: parseFloat(el.value) }, false, false); el.onchange = () => this.app.setLighting({ [key]: parseFloat(el.value) }, true); };
    live('lTime', 'time'); live('lSun', 'sun'); live('lIndoor', 'indoor');
    $('#lCeil').onchange = (e) => this.app.setLighting({ ceilingLights: e.target.checked });
    $('#lDay').onchange = (e) => this.app.setLighting({ dayLights: e.target.checked });
  }

  /* ---------------- Measure pane ---------------- */
  renderMeasure() {
    const A = this.app, p = this.s.plan; const ms = A.measure.items;
    const cal = p.calibration || { factor: 1, history: [] };
    const confirmed = p.rooms.filter((r) => r.confirmed && (r.confirmed.w || r.confirmed.d));
    $('#pane-measure').innerHTML = `
      <div class="actions" style="margin-bottom:10px"><button class="btn ${A.view.measureTool ? 'on' : 'primary'}" id="mTool">${A.view.measureTool ? '■ Stop measuring' : '📏 Measure two points'}</button><button class="btn" id="mClear" ${ms.length ? '' : 'disabled'}>Clear</button></div>
      <div class="tog"><span>Show dimensions on plan</span><label class="switch"><input type="checkbox" id="mShow" ${A.view.measurements ? 'checked' : ''}><span></span></label></div>
      <p class="note">Click two points on floors, walls or furniture. Points snap to wall corners within 15 cm. With dimensions on, room sizes, exterior wall lengths and the selected item's clearance to walls are displayed.</p>
      ${ms.length ? `<div class="section-title">Measurements</div><div class="list">${ms.map((m, i) => `<div class="list-item"><span class="dot" style="background:#e0702b"></span><span class="grow">#${i + 1} · ${m.d.toFixed(3)} m</span><button class="btn sm icon" data-mdel="${m.id}" title="Remove">✕</button></div>`).join('')}</div>` : ''}
      <div class="section-title" style="margin-top:16px">Estimated vs confirmed</div>
      <div class="card"><div class="kv"><span><span class="est">≈</span> Estimated</span><span>scaled from image</span><span><span class="conf">✓</span> Confirmed</span><span>entered by you</span><span>Scale factor applied</span><span>${cal.factor.toFixed(4)}</span><span>Ceiling height</span><span><span class="est">≈</span>${p.wallHeight.toFixed(2)} m</span></div></div>
      <div class="section-title">Calibrate with a real measurement</div>
      <div class="card">
        <div class="field"><label>Room</label><select id="cRoom">${p.rooms.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select></div>
        <div class="grid2"><div class="field"><label>Dimension</label><select id="cAxis"><option value="w">Width (E–W)</option><option value="d">Depth (N–S)</option></select></div>
        <div class="field"><label>Measured</label><div class="unit"><input type="number" id="cVal" step="0.01" min="0.5" max="20" placeholder="e.g. 3.20"><em>m</em></div></div></div>
        <div class="note" id="cEst"></div>
        <div class="tog"><span>Rescale whole plan to match</span><label class="switch"><input type="checkbox" id="cScale" checked><span></span></label></div>
        <div class="actions"><button class="btn sm primary" id="cApply">Confirm measurement</button>${cal.factor !== 1 ? '<button class="btn sm" id="cReset">Undo all rescaling</button>' : ''}</div>
      </div>
      ${confirmed.length ? `<div class="section-title">Confirmed (${confirmed.length})</div><div class="list">${confirmed.map((r) => `<div class="list-item" data-room="${r.id}"><span class="conf">✓</span><span class="grow">${esc(r.name)}</span><span class="meta">${r.confirmed.w ? 'W ' + r.confirmed.w.toFixed(2) : ''} ${r.confirmed.d ? 'D ' + r.confirmed.d.toFixed(2) : ''}</span><button class="btn sm icon" data-unconf="${r.id}" title="Remove">✕</button></div>`).join('')}</div>` : ''}`;
    $('#mTool').onclick = () => A.setMeasureTool(!A.view.measureTool);
    $('#mClear').onclick = () => { A.measure.clear(); this.renderMeasure(); };
    $('#mShow').onchange = () => A.toggleMeasurements();
    $$('#pane-measure [data-mdel]').forEach((b) => b.onclick = () => { A.measure.remove(b.dataset.mdel); this.renderMeasure(); });
    $$('#pane-measure [data-unconf]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); A.unconfirm(b.dataset.unconf); });
    const upd = () => { const r = p.rooms.find((x) => x.id === $('#cRoom').value); const b = polyBounds(r.poly); $('#cEst').innerHTML = `Current model: <span class="est">≈</span>${(($('#cAxis').value === 'w') ? b.w : b.d).toFixed(2)} m`; };
    $('#cRoom').onchange = upd; $('#cAxis').onchange = upd; upd();
    $('#cApply').onclick = () => { const v = parseFloat($('#cVal').value); if (!(v > 0.3 && v < 30)) return this.toast('Enter a measurement in metres (e.g. 3.20).', true); A.calibrate($('#cRoom').value, $('#cAxis').value, v, $('#cScale').checked); };
    if ($('#cReset')) $('#cReset').onclick = () => A.resetCalibration();
  }

  /* ---------------- Right properties panel ---------------- */
  renderProps() {
    const sel = this.app.selection;
    $('#app').classList.toggle('has-sel', !!sel); if (!sel) { $('#app').classList.remove('right-open'); $('#propsToggle').textContent = '▴'; }
    $('#propsClose').style.display = sel ? '' : 'none';
    if (sel?.type === 'furniture') return this.propsFurniture(this.app.furniture.get(sel.id));
    if (sel?.type === 'wall') return this.propsWall(this.s.plan.walls.find((w) => w.id === sel.id));
    if (sel?.type === 'room') return this.propsRoom(this.s.plan.rooms.find((r) => r.id === sel.id));
    $('#propsTitle').textContent = 'Properties'; $('#propsBadge').textContent = 'none';
    const f = this.app.furniture; const n = this.s.design.furniture.length, bad = f.problemCount();
    $('#props').innerHTML = `<div class="empty"><div class="big">⬚</div>Nothing selected.<br>Click furniture, a wall or a floor.</div>
      <div class="card"><h4>Design summary</h4><div class="kv"><span>Furniture items</span><span>${n}</span><span>Placement warnings</span><span style="color:${bad ? 'var(--danger)' : 'var(--ok)'}">${bad}</span><span>Wall display</span><span>${this.app.view.wallMode}</span><span>Lighting</span><span>${this.s.design.lighting.mode}</span></div></div>
      <div class="card"><h4>Quick tips</h4><p class="note" style="margin:0">• Add items from the <b>Furniture</b> tab — they drop into the selected room.<br>• Drag items to move; <kbd>R</kbd> rotates; <kbd>Del</kbd> removes.<br>• Click doors to open/close them.<br>• <b>2D Plan</b> gives a CAD-style top view with dimensions.</p></div>`;
  }
  numField(label, key, value, unit, step, min, max) { return `<div class="field"><label>${label}</label><div class="unit"><input type="number" data-k="${key}" value="${value}" step="${step}" min="${min}" max="${max}"><em>${unit}</em></div></div>`; }
  propsFurniture(it) {
    if (!it) return;
    const def = CATALOG[it.type], is = this.app.furniture.issues.get(it.id) || this.app.furniture.check(it);
    const room = this.s.plan.rooms.find((r) => r.id === is.room);
    const bad = is.walls.length || is.items.length || is.outside;
    $('#propsTitle').textContent = it.name; $('#propsBadge').textContent = 'furniture';
    const dists = this.app.furniture.wallDistances(it);
    $('#props').innerHTML = `
      ${bad ? `<div class="warnbox">⚠ ${this.issueText(is)}</div>` : '<div class="okbox">✓ Clear of walls and other items</div>'}
      <div class="field"><label>Name</label><input type="text" data-k="name" value="${esc(it.name)}" maxlength="60"></div>
      <div class="kv" style="margin-bottom:6px"><span>Type</span><span>${esc(def.name)}</span><span>Room</span><span>${room ? esc(room.name) : '<span style="color:var(--danger)">outside</span>'}</span><span>Mounting</span><span>${def.mount || 'floor'}</span></div>
      <div class="section-title">Dimensions</div>
      <div class="grid3">${this.numField('Width', 'w', Math.round(it.w * 100), 'cm', 1, 5, 800)}${this.numField('Depth', 'd', Math.round(it.d * 100), 'cm', 1, 1, 800)}${this.numField('Height', 'h', Math.round(it.h * 100), 'cm', 1, 1, 400)}</div>
      ${def.radius ? `<div class="field"><label>Wall curve radius (top &amp; bottom coves)</label><div class="unit"><input type="number" data-k="r" value="${Math.round((it.r ?? def.radius) * 100)}" step="1" min="2" max="30"><em>cm</em></div></div>` : ''}
      <div class="section-title">Position</div>
      <div class="grid3">${this.numField('X (east)', 'x', it.x.toFixed(2), 'm', 0.01, -5, 25)}${this.numField('Z (south)', 'z', it.z.toFixed(2), 'm', 0.01, -5, 25)}${this.numField('Elevation', 'elev', Math.round(it.elev * 100), 'cm', 1, 0, 350)}</div>
      <div class="field"><label>Rotation · <span id="rotLbl">${Math.round(it.rot)}°</span></label><div class="row"><button class="btn sm icon" data-rot="-90" title="−90°">⟲</button><input type="range" id="rotRange" min="-180" max="180" step="1" value="${Math.round(it.rot)}" style="flex:1"><button class="btn sm icon" data-rot="90" title="+90°">⟳</button><div class="unit" style="width:74px"><input type="number" data-k="rot" value="${Math.round(it.rot)}" step="1" min="-180" max="180"><em>°</em></div></div></div>
      <div class="section-title">Appearance</div>
      ${def.variants ? `<div class="field"><label>Style</label><select data-k="variant">${Object.entries(def.variants).map(([k, l]) => `<option value="${k}" ${k === (it.variant || def.variant) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>Material</label><select data-k="material">${Object.entries(FURN_MATERIALS).map(([k, m]) => `<option value="${k}" ${k === it.material ? 'selected' : ''}>${m.label}</option>`).join('')}</select></div>
      <div class="field"><label>Colour</label><div class="swatches">${COLOR_PRESETS.map((c) => `<span class="sw ${c === it.color ? 'active' : ''}" data-color="${c}" style="background:${c}"></span>`).join('')}</div>
      <div class="row" style="margin-top:6px"><input type="color" id="itColor" value="${it.color}"><span class="lbl">Custom · ${it.color}</span></div></div>
      <div class="section-title">Clearance to walls</div>
      <div class="kv">${dists.map((d) => `<span>${d.label}</span><span>${d.dist > 6 ? '—' : fmtCm(d.dist)}</span>`).join('') || '<span>—</span><span></span>'}</div>
      <div class="section-title">Actions</div>
      <div class="actions"><button class="btn sm" data-act="dup">⧉ Duplicate</button><button class="btn sm" data-act="reset">↺ Reset position</button><button class="btn sm" data-act="resetSize">↺ Reset size</button><button class="btn sm" data-act="focus">◎ Focus</button><button class="btn sm danger" data-act="del">🗑 Delete</button></div>`;
    const A = this.app;
    $$('#props input[data-k], #props select[data-k]').forEach((el) => {
      el.onchange = () => {
        const k = el.dataset.k; let v = el.value;
        if (k === 'name') v = v.trim() || def.name;
        else if (k === 'material' || k === 'variant') v = el.value;
        else { v = parseFloat(v); if (!isFinite(v)) return this.renderProps(); if (['w', 'd', 'h', 'elev', 'r'].includes(k)) v = v / 100; if (k === 'r') v = clamp(v, 0.02, 0.3); if (['w', 'd', 'h'].includes(k)) v = clamp(v, 0.01, 8); if (k === 'rot') v = normDeg(v); }
        A.updateItem(it.id, { [k]: v }, true);
      };
    });
    const rr = $('#rotRange');
    rr.oninput = () => { A.updateItem(it.id, { rot: normDeg(+rr.value) }, false, true); $('#rotLbl').textContent = rr.value + '°'; };
    rr.onchange = () => A.updateItem(it.id, { rot: normDeg(+rr.value) }, true);
    $$('#props [data-rot]').forEach((b) => b.onclick = () => A.rotateSelected(+b.dataset.rot));
    $$('#props [data-color]').forEach((s) => s.onclick = () => A.updateItem(it.id, { color: s.dataset.color }, true));
    const ci = $('#itColor'); ci.oninput = () => A.updateItem(it.id, { color: ci.value }, false, true); ci.onchange = () => A.updateItem(it.id, { color: ci.value }, true);
    $$('#props [data-act]').forEach((b) => b.onclick = () => ({ dup: () => A.duplicateSelected(), reset: () => A.resetItem(it.id, 'pos'), resetSize: () => A.resetItem(it.id, 'size'), focus: () => A.focusSelection(), del: () => A.deleteSelected() })[b.dataset.act]());
  }
  /** Live refresh while dragging/rotating (does not rebuild inputs the user is typing in). */
  updatePropsLive() {
    const sel = this.app.selection; if (sel?.type !== 'furniture') return;
    const it = this.app.furniture.get(sel.id); if (!it) return;
    const set = (k, v) => { const el = $(`#props input[data-k="${k}"]`); if (el && document.activeElement !== el) el.value = v; };
    set('x', it.x.toFixed(2)); set('z', it.z.toFixed(2)); set('rot', Math.round(it.rot)); set('elev', Math.round(it.elev * 100));
    const rr = $('#rotRange'); if (rr && document.activeElement !== rr) rr.value = Math.round(it.rot); const rl = $('#rotLbl'); if (rl) rl.textContent = Math.round(it.rot) + '°';
    const is = this.app.furniture.check(it); const box = $('#props .warnbox, #props .okbox');
    if (box) { const bad = is.walls.length || is.items.length || is.outside; box.className = bad ? 'warnbox' : 'okbox'; box.innerHTML = bad ? '⚠ ' + this.issueText(is) : '✓ Clear of walls and other items'; }
  }
  propsWall(w) {
    if (!w) return;
    const A = this.app, f = wallFrame(w), side = this.wallSide;
    const rp = A.arch.sideRoom(w, 1), rn = A.arch.sideRoom(w, -1);
    const name = (r) => (r ? esc(r.name) : 'Outside');
    const cur = A.arch.sideFinish(w, side), overridden = !!A.state.design.walls?.[w.id];
    $('#propsTitle').textContent = `Wall · ${name(rp)} / ${name(rn)}`; $('#propsBadge').textContent = w.kind;
    $('#props').innerHTML = `
      <div class="kv"><span>Type</span><span>${w.kind}${w.note ? ' · ' + esc(w.note) : ''}</span><span>Length</span><span><span class="est">≈</span>${f.len.toFixed(2)} m</span><span>Thickness</span><span><span class="est">≈</span>${Math.round(w.t * 100)} cm</span><span>Height</span><span><span class="est">≈</span>${(w.h ?? this.s.plan.wallHeight).toFixed(2)} m</span><span>Openings</span><span>${(w.openings || []).length || 'none'}</span></div>
      <div class="section-title">Side to paint</div>
      <div class="seg" style="width:100%;display:flex"><button style="flex:1" data-side="1" class="${side === 1 ? 'active' : ''}">${name(rp)}</button><button style="flex:1" data-side="-1" class="${side === -1 ? 'active' : ''}">${name(rn)}</button></div>
      <div class="tog"><span>Apply to both sides</span><label class="switch"><input type="checkbox" id="wBoth" ${this.bothSides ? 'checked' : ''}><span></span></label></div>
      <div class="section-title">Finish</div>
      <select id="wFinish">${Object.entries(WALL_FINISHES).map(([k, x]) => `<option value="${k}" ${k === cur.finish ? 'selected' : ''}>${x.label}</option>`).join('')}</select>
      <div class="section-title">Paint colour</div>
      <div class="swatches">${PAINT_PRESETS.map((c) => `<span class="sw ${c === cur.color ? 'active' : ''}" data-wc="${c}" style="background:${c}"></span>`).join('')}</div>
      <div class="row" style="margin-top:6px"><input type="color" id="wColor" value="${cur.color}"><span class="lbl">Custom · ${cur.color}</span></div>
      <div class="actions" style="margin-top:12px"><button class="btn sm" id="wRestore" ${overridden ? '' : 'disabled'}>↺ Restore original</button><button class="btn sm" id="wFocus">◎ Focus</button></div>
      ${(w.openings || []).filter((o) => o.type === 'door').map((o) => `<div class="section-title">Door · ${o.kind}</div><div class="kv"><span>Width</span><span><span class="est">≈</span>${Math.round(o.width * 100)} cm</span><span>Swing</span><span>${o.swing > 0 ? 'side A' : 'side B'} · hinge ${o.hinge}</span></div><div class="actions" style="margin-top:6px"><button class="btn sm" data-door="${o.id}">${A.arch.doors.get(o.id)?.target > 0.5 ? 'Close door' : 'Open door'}</button></div>`).join('')}
      ${(w.openings || []).filter((o) => o.type === 'window').map((o) => `<div class="section-title">Window</div><div class="kv"><span>Width</span><span><span class="est">≈</span>${Math.round(o.width * 100)} cm</span><span>Sill / head</span><span><span class="est">≈</span>${o.sill.toFixed(2)} / ${(o.sill + o.height).toFixed(2)} m</span></div>`).join('')}`;
    $$('#props [data-side]').forEach((b) => b.onclick = () => { this.wallSide = +b.dataset.side; this.renderProps(); });
    $('#wBoth').onchange = (e) => { this.bothSides = e.target.checked; };
    const apply = (patch, commit = true) => A.paintWall(w.id, this.bothSides ? [1, -1] : [side], patch, commit);
    $('#wFinish').onchange = (e) => apply({ finish: e.target.value });
    $$('#props [data-wc]').forEach((s) => s.onclick = () => apply({ color: s.dataset.wc }));
    const wc = $('#wColor'); wc.oninput = () => apply({ color: wc.value }, false); wc.onchange = () => apply({ color: wc.value });
    $('#wRestore').onclick = () => A.restoreWall(w.id);
    $('#wFocus').onclick = () => A.focusSelection();
    $$('#props [data-door]').forEach((b) => b.onclick = () => { A.toggleDoor(b.dataset.door); setTimeout(() => this.renderProps(), 50); });
  }
  propsRoom(r) {
    if (!r) return;
    const A = this.app, d = A.arch.roomDims(r), cur = this.s.design.floors[r.id] || r.floor;
    const items = this.s.design.furniture.filter((it) => A.furniture.issues.get(it.id)?.room === r.id);
    $('#propsTitle').textContent = r.name; $('#propsBadge').textContent = 'room';
    const dim = (v, c) => (c ? `<span class="conf">✓</span>${c.toFixed(2)} m <span class="lbl">(model ≈${v.toFixed(2)})</span>` : `<span class="est">≈</span>${v.toFixed(2)} m`);
    $('#props').innerHTML = `
      <div class="kv"><span>Type</span><span>${r.type}${r.external ? ' (outside)' : ''}</span><span>Width (E–W)</span><span>${dim(d.w, d.cw)}</span><span>Depth (N–S)</span><span>${dim(d.d, d.cd)}</span><span>Floor area</span><span><span class="est">≈</span>${d.area.toFixed(2)} m²</span>${d.lShape ? '<span>Shape</span><span>L-shaped (bounding size shown)</span>' : ''}</div>
      <div class="actions" style="margin-top:10px"><button class="btn sm primary" id="rFocus">◎ Focus camera</button>${r.external ? '' : '<button class="btn sm" id="rWalk">🚶 Walk in this room</button>'}</div>
      <div class="section-title">Floor finish</div>
      ${this.finishGrid(FLOOR_USER_CHOICES, cur, 'floor', FLOOR_FINISHES, (k) => this.floorThumb(k))}
      <div class="section-title">Furniture here (${items.length})</div>
      ${items.length ? `<div class="list">${items.map((it) => `<div class="list-item" data-sel="${it.id}"><span class="dot" style="background:${it.color}"></span><span class="grow">${esc(it.name)}</span><span class="meta">${Math.round(it.w * 100)}×${Math.round(it.d * 100)}</span></div>`).join('')}</div>` : '<p class="note">No furniture in this room yet.</p>'}
      <p class="note" style="margin-top:10px">Add items from the Furniture tab — they will be placed in this room.</p>`;
    $('#rFocus').onclick = () => A.focusSelection();
    if ($('#rWalk')) $('#rWalk').onclick = () => A.walkInRoom(r.id);
    $$('#props [data-floor]').forEach((b) => b.onclick = () => A.setFloor(r.id, b.dataset.floor));
    $$('#props [data-sel]').forEach((b) => b.onclick = () => A.selectFurniture(b.dataset.sel, true));
  }
}
