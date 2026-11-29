/* =====================================================================
   12. SHOWCASE — architecture-studio portfolio of the 15 schemes.
   Gallery → design page (photographed views, ray-traced on this device) →
   apply full design / finishes only (one undo step each) or walk through it.
   A preview never touches the saved design: App.save() persists the state
   captured on entry (persistState) and nothing is committed to history
   until the user applies a scheme.
   ===================================================================== */
const SC_COVER = { w: 800, h: 500, samples: 120 };
const SC_QUALITY = { draft: { samples: 160, bounces: 5, label: 'Draft' }, final: { samples: 700, bounces: 7, label: 'Final' } };
/** IndexedDB: 'covers' = gallery cover per scheme; 'renders' = finished photoreal render per scheme × view (persists across visits). */
const IDB = {
  db: null,
  open() {
    if (this.db || !window.indexedDB) return Promise.resolve(this.db);
    return this._p ||= new Promise((res) => { try {
      const rq = indexedDB.open('hdb3d-showcase', 2);
      rq.onupgradeneeded = () => { for (const st of ['covers', 'renders']) if (!rq.result.objectStoreNames.contains(st)) rq.result.createObjectStore(st); };
      rq.onsuccess = () => { this.db = rq.result; res(this.db); }; rq.onerror = () => res(null); rq.onblocked = () => res(null);
    } catch { res(null); } });
  },
  async tx(store, mode, fn) { const db = await this.open(); if (!db) return null; return new Promise((res) => { try { const t = db.transaction(store, mode), rq = fn(t.objectStore(store)); t.oncomplete = () => res(rq?.result ?? null); t.onerror = t.onabort = () => res(null); } catch { res(null); } }); },
  get(k, store = 'covers') { return this.tx(store, 'readonly', (o) => o.get(k)); },
  put(k, v, store = 'covers') { return this.tx(store, 'readwrite', (o) => o.put(v, k)); },
  clear(store = 'covers') { return this.tx(store, 'readwrite', (o) => o.clear()); },
  all(store) { return this.tx(store, 'readonly', (o) => o.getAll()); },
};
const RENDER_VERSION = 1;                 // bump when the renderer changes → saved renders are re-made
const Q_RANK = { draft: 1, final: 2 };
const hashStr = (s) => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };

class Showcase {
  constructor(app) {
    this.app = app; this.active = false; this.mode = 'closed'; this.saved = null; this.previewId = null; this.design = null; this.shot = 'living';
    this.cam = new THREE.PerspectiveCamera(60, 1.6, 0.05, 80); this.photo = new PhotoRenderer(app);
    this.covers = new Map(); this.job = null; this.quality = 'draft'; this.filter = 'all';
    try { this.autoDevelop = localStorage.getItem('hdb3d.showcase.develop') !== '0'; } catch { this.autoDevelop = true; }
  }
  get previewing() { return !!this.previewId; }
  get exploring() { return this.mode === 'explore'; }
  /** What App.save() should persist while a preview is on screen. */
  persistState() { return this.saved ? { plan: this.saved.plan, design: this.saved.design } : null; }
  planKey() { return hashStr(JSON.stringify(this.app.state.plan.rooms) + JSON.stringify(this.app.state.plan.walls) + this.app.state.plan.wallHeight); }
  savedPlanKey() { return this.saved ? hashStr(JSON.stringify(this.saved.plan.rooms) + JSON.stringify(this.saved.plan.walls) + this.saved.plan.wallHeight) : this.planKey(); }
  coverKey(id, kind) { return `${id}|v${SHOWCASE_VERSION}|${this.savedPlanKey()}|${kind}`; }
  /** Saved-render key: scheme × view × scheme/renderer version × plan geometry (a different plan never shows a stale image). */
  renderKey(id, shot) { return `${id}|${shot}|v${SHOWCASE_VERSION}.${RENDER_VERSION}|${this.savedPlanKey()}`; }

  /* ------------------------------------------------------------------ DOM */
  init() {
    const top = $('#topbar .brand');
    const tabs = document.createElement('div'); tabs.className = 'seg app-tabs'; tabs.id = 'appTabs';
    tabs.innerHTML = '<button data-app="designer" class="active" title="Designer"><span class="tl">Designer</span><span class="ico">✎</span></button><button data-app="showcase" title="Showcase: 15 photoreal designs">✦ Showcase</button>';
    top.after(tabs);
    tabs.onclick = (e) => { const b = e.target.closest('button'); if (!b) return; b.dataset.app === 'showcase' ? this.open() : this.close(); };
    const el = this.el = document.createElement('div'); el.id = 'showcase'; el.className = 'sc'; el.hidden = true;
    el.innerHTML = `
      <header class="sc-top">
        <div class="sc-brand"><span class="sc-mark"></span><span><b>Studio Portfolio</b><em>Sembawang Brook · 4-Room · 93 m²</em></span></div>
        <nav class="sc-tabs" id="scTabs"></nav>
        <button class="sc-btn ghost" id="scClose" title="Back to the designer (Esc)">← Designer</button>
      </header>
      <main class="sc-gallery" id="scGallery"></main>
      <section class="sc-detail" id="scDetail" hidden>
        <div class="sc-stage-col">
          <div class="sc-stage" id="scStage"><div class="sc-stage-ph" id="scStagePh"></div><img id="scCached" class="sc-cached" alt="" hidden>
            <div class="sc-badge" id="scBadge"></div>
            <button class="sc-nav prev" id="scPrev" title="Previous design (←)">‹</button><button class="sc-nav next" id="scNext" title="Next design (→)">›</button>
          </div>
          <div class="sc-shots" id="scShots"></div>
        </div>
        <aside class="sc-info" id="scInfo"></aside>
      </section>`;
    $('#app').appendChild(el);
    const bar = this.bar = document.createElement('div'); bar.id = 'scExplore'; bar.className = 'sc-explore'; bar.hidden = true; $('#app').appendChild(bar);
    $('#scClose').onclick = () => (this.mode === 'detail' ? this.showGallery() : this.close());
    $('#scPrev').onclick = () => this.step(-1); $('#scNext').onclick = () => this.step(1);
    this.renderTabs(); this.renderGallery();
    new ResizeObserver(() => { if (this.mode === 'detail') this.fitStage(); }).observe($('#scStage'));
    window.addEventListener('hashchange', () => this.fromHash());
    setTimeout(() => this.fromHash(), 0);
  }
  fromHash() {
    const m = /^#showcase(?:\/([a-z0-9]+))?(?:\/([a-z]+))?/.exec(location.hash); if (!m) return;
    if (!this.active) this.open(); if (m[1] && DESIGN_BY_ID[m[1]] && (this.previewId !== m[1] || this.mode !== 'detail')) this.openDesign(m[1], SHOTS[m[2]] ? m[2] : 'living');
  }
  setHash(h) { try { history.replaceState(null, '', h ? '#' + h : location.pathname + location.search); } catch { /* sandboxed */ } }
  renderTabs() {
    const n = (c) => DESIGNS.filter((d) => c === 'all' || d.col === c).length;
    $('#scTabs').innerHTML = [['all', 'All work'], ...COLLECTIONS.map((c) => [c.id, c.name])].map(([k, l]) => `<button data-f="${k}" class="${this.filter === k ? 'on' : ''}">${esc(l)} <sup>${n(k)}</sup></button>`).join('');
    $$('#scTabs button').forEach((b) => b.onclick = () => { this.filter = b.dataset.f; this.renderTabs(); if (this.mode !== 'gallery') this.showGallery(); this.renderGallery(); $('#scGallery').scrollTop = 0; });
  }
  renderGallery() {
    const cols = COLLECTIONS.filter((c) => this.filter === 'all' || this.filter === c.id);
    const done = DESIGNS.filter((d) => this.covers.get(d.id)?.kind === 'photo').length;
    $('#scGallery').innerHTML = `
      <section class="sc-intro">
        <p class="sc-kicker">Residence · HDB 4-Room · Sembawang Brook</p>
        <h1>Fifteen ways to live in ninety-three square metres.</h1>
        <p class="sc-lede">Three collections, five complete interiors each, all designed for this flat's real plan. Every image is ray-traced on your device from the same 3D model you edit in the Designer, so what you see is what you can apply.</p>
        <div class="sc-develop"><span class="dot ${this.job ? 'live' : ''}"></span><span id="scDevText">${this.developText(done)}</span>
          <button class="sc-link" id="scDevToggle">${this.autoDevelop ? 'Pause' : 'Develop photoreal covers'}</button></div>
        <div class="sc-develop sc-store"><span id="scStore">Saved renders on this device: checking…</span><button class="sc-link" id="scClearAll" hidden>Clear saved renders</button></div>
      </section>
      ${cols.map((c) => `
      <section class="sc-col" data-col="${c.id}">
        <div class="sc-col-head"><span class="sc-code">${c.code}</span><div><h2>${esc(c.name)}</h2><p>${esc(c.blurb)}</p></div></div>
        <div class="sc-grid">${DESIGNS.filter((d) => d.col === c.id).map((d) => this.cardHTML(d)).join('')}</div>
      </section>`).join('')}
      <footer class="sc-foot">All dimensions follow the traced floor plan (estimates). Furniture, finishes and lighting are design proposals. Renders are computer-generated on this device.</footer>`;
    $$('#scGallery [data-open]').forEach((b) => b.onclick = () => this.openDesign(b.dataset.open));
    $('#scDevToggle').onclick = () => { this.autoDevelop = !this.autoDevelop; try { localStorage.setItem('hdb3d.showcase.develop', this.autoDevelop ? '1' : '0'); } catch { /* private mode */ } this.renderGallery(); if (this.autoDevelop) this.kickCovers(); else this.cancelJob(); };
    $('#scClearAll').onclick = async () => {
      if (!confirm('Delete all saved photoreal renders and covers on this device? They will be ray-traced again when you next view them.')) return;
      await IDB.clear('covers'); await IDB.clear('renders'); for (const [k, v] of [...this.covers]) if (v.kind === 'photo') { URL.revokeObjectURL(v.url); this.covers.delete(k); }
      this.renderGallery(); this.kickCovers();
    };
    this.storageInfo();
  }
  developText(done) {
    if (!this.photo.supported()) return 'Live previews (this browser cannot run the ray tracer).';
    if (done === DESIGNS.length) return 'All 15 covers developed on this device.';
    return this.job?.label || (this.autoDevelop ? `Developing photoreal covers on this device… ${done} of ${DESIGNS.length}` : `${done} of ${DESIGNS.length} covers developed · paused`);
  }
  cardHTML(d) {
    const c = this.covers.get(d.id), m = MOODS[d.mood];
    return `<article class="sc-card" data-open="${d.id}" tabindex="0" role="button" aria-label="${esc(d.name)}">
      <div class="sc-img">${c ? `<img src="${c.url}" alt="${esc(d.name)} — ${esc(SHOTS[d.cover || 'living'].label)}">` : '<div class="sc-img-ph"></div>'}
        <span class="sc-chip ${c?.kind === 'photo' ? 'photo' : ''}" data-chip="${d.id}">${c?.kind === 'photo' ? 'Photoreal' : c ? 'Preview' : 'Preparing'}</span></div>
      <div class="sc-cap"><span class="sc-no">${d.no}</span><h3>${esc(d.name)}</h3><p>${esc(d.tagline)}</p>
        <div class="sc-sw">${d.board.slice(0, 6).map(([h, n]) => `<i style="background:${h}" title="${esc(n)}"></i>`).join('')}<span>${esc(m.label)}</span></div></div>
    </article>`;
  }
  updateCard(id) {
    const card = $(`#scGallery [data-open="${id}"]`); if (!card) return;
    const d = DESIGN_BY_ID[id], tmp = document.createElement('div'); tmp.innerHTML = this.cardHTML(d); const n = tmp.firstElementChild;
    card.replaceWith(n); n.onclick = () => this.openDesign(id);
    const done = DESIGNS.filter((x) => this.covers.get(x.id)?.kind === 'photo').length; const t = $('#scDevText'); if (t) t.textContent = this.developText(done);
  }

  /* ------------------------------------------------------------------ enter / leave */
  open() {
    const A = this.app; if (this.active) return;
    if (A.camera.mode === 'walk') A.setView('orbit');
    this.active = true; this.mode = 'gallery'; this.saved = clone(A.state); this.previewId = null;
    this.prev = { wallMode: A.arch.wallMode, mode: A.camera.mode, sel: A.selection, exposure: A.renderer.toneMappingExposure, pr: A.renderer.getPixelRatio() };
    A.clearSelection(); A.tc.detach(); A.setMeasureTool(false);
    A.camera.controls && (A.camera.controls.enabled = false);
    $('#app').classList.add('sc-open'); this.el.hidden = false; $$('#appTabs button').forEach((b) => b.classList.toggle('active', b.dataset.app === 'showcase'));
    this.photoMode(true); this.showGallery(); this.loadCovers();
  }
  close(restore = true) {
    const A = this.app; if (!this.active) return;
    if (this.mode === 'explore') this.backFromExplore(true);
    this.cancelJob(); this.photo.stop(); this.wantPT = false; this.hideCached(); this._tok = (this._tok || 0) + 1;
    if (restore && this.previewId) A.restore(clone(this.saved));
    this.previewId = null; this.design = null; this.saved = null; this.mode = 'closed'; this.active = false;
    this.photoMode(false); this.returnCanvas();
    this.el.hidden = true; this.bar.hidden = true; $('#app').classList.remove('sc-open', 'sc-exploring');
    $$('#appTabs button').forEach((b) => b.classList.toggle('active', b.dataset.app === 'designer'));
    A.renderer.toneMappingExposure = this.prev?.exposure ?? 1; A.renderer.setPixelRatio(this.prev?.pr ?? 1);
    A.camera.controls && (A.camera.controls.enabled = true);
    const vp = $('#viewport').getBoundingClientRect(); A.resize(vp.width, vp.height);
    if (A.camera.mode === 'walk') A.camera.exitWalk(true);
    A.arch.applyWallMode(this.prev?.mode === 'dollhouse' ? 'dollhouse' : this.prev?.wallMode || 'cutaway', true);
    A.arch.ceilings.visible = false; A.furniture.setPlanMode(); A.lighting.apply(); A.ui.renderAll();
    this.setHash('');
  }
  /** Interior-photography set-up: full-height walls, ceilings on, helpers hidden. */
  photoMode(on) {
    const A = this.app; A.photoMode = on;
    if (on) { A.arch.applyWallMode('full', true); A.arch.ceilings.visible = true; }
    for (const o of [A.grid, A.avatar.group, A.measure.group, A.ground, A.tc]) if (o) o.visible = on ? false : (o === A.grid ? A.view.grid : o !== A.tc);
    A.labelRenderer.domElement.style.display = on ? 'none' : '';
    A.furniture.setPlanMode();
  }
  showGallery() {
    const A = this.app; this.mode = 'gallery'; this.photo.stop(); this.wantPT = false;
    this.hideCached(); this._tok = (this._tok || 0) + 1;
    $('#scDetail').hidden = true; $('#scGallery').hidden = false; this.returnCanvas(); this.el.classList.remove('detail');
    A.renderer.setPixelRatio(1); this.setHash('showcase'); $('#scClose').textContent = '← Designer'; this.storageInfo();
    this.kickCovers();
  }

  /* ------------------------------------------------------------------ preview state */
  preview(id) {
    if (this.previewId === id) return;
    const A = this.app, D = DESIGN_BY_ID[id];
    if (!this.previewId) this.saved = this.saved || clone(A.state);
    A.state = { plan: clone(this.saved.plan), design: this.saved.design }; // compose against the user's plan
    const design = composeScheme(A, D);
    A.restore({ plan: clone(this.saved.plan), design });
    this.previewId = id; this.design = D; this.photoMode(true);
  }
  shotCamera(key, W, H) {
    const S = SHOTS[key] || SHOTS.living, c = this.cam, asp = W / H, hf = 2 * Math.atan(Math.tan((S.fov * DEG) / 2) * 1.6);
    c.fov = (2 * Math.atan(Math.tan(hf / 2) / asp)) / DEG; c.aspect = asp; c.near = 0.05; c.far = 80;
    c.position.set(S.pos[0], S.pos[1], S.pos[2]); c.up.set(0, 1, 0); c.lookAt(S.look[0], S.pos[1], S.look[1]); // level camera → verticals stay vertical
    c.setViewOffset(W, H, 0, -S.shift * H, W, H); c.updateProjectionMatrix(); c.updateMatrixWorld();
    return c;
  }

  /* ------------------------------------------------------------------ design page */
  openDesign(id, shot) {
    if (!DESIGN_BY_ID[id]) return;
    this.cancelJob(); this.mode = 'detail'; this.shot = shot || (this.previewId === id ? this.shot : DESIGN_BY_ID[id].cover || 'living');
    this.preview(id); this.renderInfo();
    $('#scGallery').hidden = true; $('#scDetail').hidden = false; this.el.classList.add('detail'); $('#scClose').textContent = '← All designs';
    const stage = $('#scStage'); stage.insertBefore(this.app.renderer.domElement, stage.firstChild); this.app.renderer.domElement.classList.add('sc-canvas');
    this.app.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.app.touch ? 1.5 : 2));
    this.fitStage(true); this.setHash(`showcase/${id}/${this.shot}`);
  }
  fitStage(restart) {
    const st = $('#scStage'), r = st.getBoundingClientRect(); if (r.width < 10) return;
    const W = Math.round(r.width), H = Math.round(r.width / 1.6);
    const sizeChanged = this._stageW !== W; this._stageW = W;
    this.app.renderer.setSize(W, H); this.shotCamera(this.shot, W, H);
    if (restart || (sizeChanged && !this.cached)) this.showOrTrace();
  }
  /** Show the saved render of this view if it is good enough (same or better quality, ≥ 70 % of the stage's pixel width); otherwise trace. */
  async showOrTrace(force = false) {
    const tok = this._tok = (this._tok || 0) + 1, key = this.renderKey(this.previewId, this.shot);
    this.wantPT = false;
    const rec = force ? null : await IDB.get(key, 'renders');
    if (tok !== this._tok || this.mode !== 'detail') return;
    const cv = this.app.renderer.domElement;
    if (rec && rec.blob && (Q_RANK[rec.quality] || 0) >= Q_RANK[this.quality] && rec.w >= cv.width * 0.7) return this.showCached(rec);
    this.hideCached(); this.trace(tok);
  }
  showCached(rec) {
    const img = $('#scCached'); if (this._cachedUrl) URL.revokeObjectURL(this._cachedUrl);
    this._cachedUrl = URL.createObjectURL(rec.blob); img.src = this._cachedUrl; img.hidden = false; this.cached = rec; this.wantPT = false;
    const d = new Date(rec.date).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    this.badge(`Saved render · ${SC_QUALITY[rec.quality]?.label || rec.quality} · ${rec.samples} samples · ${d}`); this.syncRerender();
  }
  badge(t, warn) { const b = $('#scBadge'); if (b) { b.textContent = t; b.classList.toggle('warn', !!warn); } }
  hideCached() { const img = $('#scCached'); if (img) img.hidden = true; this.cached = null; this.syncRerender(); }
  syncRerender() { const b = $('#scRerender'); if (b) b.hidden = !this.cached; }
  /** Trace the current view. Re-uses the uploaded scene when only the camera or quality changed (no BVH rebuild). */
  trace(tok = this._tok) {
    const A = this.app, D = this.design, Q = SC_QUALITY[this.quality], sceneKey = D.id + '|' + D.mood;
    this._stored = false; A.renderer.toneMappingExposure = 1;
    if (this.photo.ready && this.photo.scene && this.photo.sceneKey === sceneKey) {
      this.photo.pt.bounces = Q.bounces; this.photo.pt.setCamera(this.cam); this.photo.pt.reset(); this.photo.exposureSet = false;
      this.photo.target = Q.samples * (D.mood === 'dusk' ? 2 : 1); this.wantPT = true; this._lastN = -1; this.badge('Ray tracing…'); return;
    }
    this.startPhoto(tok);
  }
  async startPhoto(tok = this._tok) {
    const A = this.app, D = this.design;
    this.wantPT = false; this.photo.stop(); A.lighting.apply(); A.renderer.toneMappingExposure = 1;
    this.badge(this.photo.supported() ? 'Live preview · preparing the ray tracer…' : 'Live preview · this browser cannot ray-trace');
    if (!this.photo.supported()) return;
    await new Promise((r) => setTimeout(r, 60)); if (tok !== this._tok || this.mode !== 'detail') return;
    try {
      const Q = SC_QUALITY[this.quality];
      await this.photo.start(this.cam, D.mood, { bounces: Q.bounces, tiles: A.touch ? 3 : 2, textureSize: A.touch ? 512 : 1024, onProgress: (t) => this.badge('Live preview · ' + t) });
      this.photo.sceneKey = D.id + '|' + D.mood; // record what was uploaded even if the user moved on (so it can be re-used)
      if (tok !== this._tok || this.mode !== 'detail') return;
      this._stored = false; this._lastN = -1;
      this.photo.target = Q.samples * (D.mood === 'dusk' ? 2 : 1); // lamp-lit scenes converge more slowly
      this.wantPT = true; this.badge('Ray tracing · compiling shaders…');
    } catch (e) { console.error(e); this.badge("Couldn't start the ray tracer · " + (e.message || e), true); }
  }
  /** Finished render → IndexedDB (and the gallery cover when this is the scheme's cover view). Runs in the frame that drew it. */
  storeRender() {
    this._stored = true; const cv = this.app.renderer.domElement, D = this.design, id = this.previewId, shot = this.shot;
    const meta = { w: cv.width, h: cv.height, samples: this.photo.samples, quality: this.quality, mood: D.mood, date: Date.now() }, key = this.renderKey(id, shot);
    cv.toBlob(async (blob) => {
      if (!blob) return;
      await IDB.put(key, { ...meta, blob }, 'renders');
      if (shot === (D.cover || 'living')) { this.setCover(id, blob, 'photo'); IDB.put(this.coverKey(id, 'photo'), blob); }
      try { if (navigator.storage?.persist && !(await navigator.storage.persisted())) navigator.storage.persist(); } catch { /* best effort */ }
      if (this.previewId === id && this.shot === shot && this.mode === 'detail') this.badge(`Ray traced · ${meta.samples} samples · saved on this device`);
    }, 'image/jpeg', 0.93);
  }
  async storageInfo() {
    const el = $('#scStore'); if (!el) return;
    const [rs, cs] = await Promise.all([IDB.all('renders'), IDB.all('covers')]);
    if (!$('#scStore')) return;
    const n = (rs || []).length, bytes = (rs || []).reduce((a, r) => a + (r.blob?.size || 0), 0) + (cs || []).reduce((a, b) => a + (b?.size || 0), 0);
    el.textContent = rs === null ? 'This browser is not keeping renders (private mode or storage blocked).' : n ? `Saved renders on this device: ${n} view${n === 1 ? '' : 's'} + ${(cs || []).length} covers · ${(bytes / 1048576).toFixed(1)} MB` : `Saved renders on this device: ${(cs || []).length} covers. Finished views are kept here automatically.`;
    $('#scClearAll').hidden = !(n || (cs || []).length);
  }
  setShot(k) {
    if (!SHOTS[k] || this.mode !== 'detail') return; this.shot = k; $$('#scShots [data-shot]').forEach((b) => b.classList.toggle('on', b.dataset.shot === k));
    const s = A_size(this.app.renderer); this.shotCamera(k, s.x, s.y); this.setHash(`showcase/${this.previewId}/${k}`);
    this.showOrTrace();
  }
  step(dir) { const i = DESIGNS.findIndex((d) => d.id === this.previewId); const n = DESIGNS[(i + dir + DESIGNS.length) % DESIGNS.length]; this.openDesign(n.id, this.shot); }
  renderInfo() {
    const D = this.design, C = COLLECTIONS.find((c) => c.id === D.col), M = MOODS[D.mood];
    $('#scShots').innerHTML = SHOT_KEYS.map((k) => `<button data-shot="${k}" class="${k === this.shot ? 'on' : ''}">${esc(SHOTS[k].label)}</button>`).join('') +
      `<span class="sc-q">${Object.entries(SC_QUALITY).map(([k, q]) => `<button data-q="${k}" class="${this.quality === k ? 'on' : ''}">${q.label}</button>`).join('')}</span><button class="sc-save" id="scRerender" title="Ray-trace this view again (replaces the saved render)" hidden>↻ Re-render</button><button class="sc-save" id="scSave" title="Download the current render">⤓ Save image</button>`;
    $$('#scShots [data-shot]').forEach((b) => b.onclick = () => this.setShot(b.dataset.shot));
    $$('#scShots [data-q]').forEach((b) => b.onclick = () => { this.quality = b.dataset.q; $$('#scShots [data-q]').forEach((x) => x.classList.toggle('on', x === b)); this.showOrTrace(); });
    $('#scRerender').onclick = () => this.showOrTrace(true);
    $('#scSave').onclick = () => { if (this.cached) return this.downloadCached(); this.wantSave = true; }; // live canvas is captured inside the next frame (the drawing buffer is not preserved)
    $('#scInfo').innerHTML = `
      <p class="sc-kicker">${esc(C.name)} · ${D.no}</p>
      <h2>${esc(D.name)}</h2><p class="sc-tag">${esc(D.tagline)}</p>
      <p class="sc-statement">${esc(D.statement)}</p>
      <h4>Material board</h4>
      <div class="sc-board">${D.board.map(([h, n]) => `<div><i style="background:${h}"></i><span>${esc(n)}</span></div>`).join('')}</div>
      <h4>Room by room</h4>
      <dl class="sc-rooms">${Object.entries(D.rooms).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}<dt>Light</dt><dd>${esc(M.label)}</dd></dl>
      <div class="sc-cta">
        <button class="sc-btn primary" id="scApplyFull">Apply full design</button>
        <button class="sc-btn" id="scApplyFin" title="Keep your furniture and layout; take this scheme's floors, walls, joinery, upholstery colours and lighting">Apply finishes only</button>
        <button class="sc-btn ghost" id="scWalk">🚶 Walk through it</button>
      </div>
      <p class="sc-fine">Applying replaces your current design (one step, Ctrl+Z undoes it). Walking through keeps your design untouched.</p>`;
    $('#scApplyFull').onclick = () => this.apply('full'); $('#scApplyFin').onclick = () => this.apply('finishes'); $('#scWalk').onclick = () => this.explore();
  }
  downloadCached() { Persistence.download(`${this.design.no.replace('/', '-')}-${this.design.id}-${this.shot}-${this.cached.samples}spp.jpg`, this.cached.blob); this.app.ui.toast('Image saved.'); }
  saveNow() {
    this.wantSave = false; const A = this.app;
    A.renderer.domElement.toBlob((b) => { if (b) Persistence.download(`${this.design.no.replace('/', '-')}-${this.design.id}-${this.shot}-${this.photo.samples || 0}spp.png`, b); A.ui.toast('Image saved.'); }, 'image/png');
  }

  /* ------------------------------------------------------------------ apply / explore */
  apply(kind) {
    const A = this.app, D = this.design; if (!D || !this.saved) return;
    let next;
    if (kind === 'full') next = { plan: clone(this.saved.plan), design: clone(A.state.design) };
    else {
      const base = clone(this.saved), comp = A.state.design;
      base.design.floors = clone(comp.floors); base.design.walls = clone(comp.walls); base.design.theme = clone(comp.theme); base.design.lighting = clone(comp.lighting); base.design.style = comp.style;
      const byType = new Map(); for (const it of comp.furniture) if (!byType.has(it.type)) byType.set(it.type, it);
      for (const it of base.design.furniture) { const src = byType.get(it.type); if (src && [...JOINERY, ...WOODS, ...UPHOLSTERY, 'diningChair', 'floatingBench'].includes(it.type)) { it.material = src.material; it.color = src.color; } }
      next = base;
    }
    this.previewId = null; this.saved = null;
    this.close(false);
    A.selection = null; A.restore(next); A.history.commit(`showcase ${kind}: ${D.name}`); A.save(false);
    A.setView('orbit'); A.camera.reset();
    A.ui.toast(kind === 'full' ? `“${D.name}” applied — Ctrl+Z to undo.` : `“${D.name}” finishes applied to your layout — Ctrl+Z to undo.`, false, 4500);
  }
  explore() {
    const A = this.app, S = SHOTS[this.shot]; this.hideCached(); this._tok = (this._tok || 0) + 1; this.photo.stop(); this.wantPT = false; this.mode = 'explore';
    this.returnCanvas(); this.el.hidden = true; const ap = $('#app'); this._panels = [ap.classList.contains('left-collapsed'), ap.classList.contains('right-collapsed')];
    ap.classList.add('sc-exploring', 'left-collapsed', 'right-collapsed');
    A.renderer.toneMappingExposure = 1; A.renderer.setPixelRatio(this.prev?.pr ?? 1); A.camera.controls && (A.camera.controls.enabled = true);
    const vp = $('#viewport').getBoundingClientRect(); A.resize(vp.width, vp.height);
    this.photoMode(false); A.photoMode = true; A.furniture.setPlanMode();
    A.setView('walk', { x: S.pos[0], z: S.pos[2], yaw: Math.atan2(-(S.look[0] - S.pos[0]), -(S.look[1] - S.pos[2])) });
    this.bar.innerHTML = `<span>Walking through <b>${esc(this.design.name)}</b> · your own design is unchanged</span><button class="sc-btn sm" id="scBack">← Back to showcase</button><button class="sc-btn sm primary" id="scApplyX">Apply full design</button>`;
    this.bar.hidden = false; $('#scBack').onclick = () => this.backFromExplore(); $('#scApplyX').onclick = () => { this.backFromExplore(true); this.apply('full'); };
  }
  backFromExplore(silent) {
    const A = this.app; if (this.mode !== 'explore') return;
    this.mode = 'detail'; A.camera.exitWalk(true); A.camera.mode = 'orbit';
    this.bar.hidden = true; const ap = $('#app'); ap.classList.remove('sc-exploring'); if (this._panels) { ap.classList.toggle('left-collapsed', this._panels[0]); ap.classList.toggle('right-collapsed', this._panels[1]); } this.el.hidden = false; A.camera.controls && (A.camera.controls.enabled = false);
    if (!silent) { this.photoMode(true); this.openDesign(this.previewId, this.shot); }
  }
  returnCanvas() { const cv = this.app.renderer.domElement; cv.classList.remove('sc-canvas'); const vp = $('#viewport'); if (cv.parentElement !== vp) vp.insertBefore(cv, vp.firstChild); this._stageW = 0; }
  onKey(e) {
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); return this.mode === 'detail' ? this.showGallery() : this.close(); }
    if (this.mode === 'detail' && !isTyping(document.activeElement)) {
      if (k === 'ArrowLeft') this.step(-1); else if (k === 'ArrowRight') this.step(1);
      else if (k >= '1' && k <= String(SHOT_KEYS.length)) this.setShot(SHOT_KEYS[+k - 1]);
    }
  }

  /* ------------------------------------------------------------------ per-frame */
  frame(dt) {
    if (!this.active || this.mode === 'explore') return false;
    const A = this.app;
    if (this.mode === 'detail') {
      if (this.cached) return true; // a saved render is on screen: nothing to draw
      if (this.wantPT && this.photo.ready && this.photo.scene) {
        if (this.photo.samples < this.photo.target) {
          this.photo.sample(); const n = this.photo.samples;
          if (n !== this._lastN) { this._lastN = n; this.badge(n < 1 ? 'Ray tracing · compiling shaders…' : `Ray traced · ${n} / ${this.photo.target} samples${n >= this.photo.target ? ' · saving…' : ''}`); }
          if (n >= this.photo.target && !this._stored) this.storeRender();
          if (this.wantSave && n >= this.photo.target) this.saveNow();
        } else if (this.wantSave) { this.photo.pt.pausePathTracing = true; this.photo.pt.renderSample(); this.photo.pt.pausePathTracing = false; this.saveNow(); }
      } else { A.renderer.render(A.scene, this.cam); if (this.wantSave) this.saveNow(); }
      return true;
    }
    if (this.mode === 'gallery') { this.stepJob(); return true; }
    return true;
  }

  /* ------------------------------------------------------------------ covers */
  async loadCovers() {
    await Promise.all(DESIGNS.map(async (d) => {
      if (this.covers.get(d.id)?.kind === 'photo') return;
      const b = await IDB.get(this.coverKey(d.id, 'photo'));
      if (b) { this.setCover(d.id, b, 'photo'); }
    }));
    this.kickCovers();
  }
  setCover(id, blob, kind) { const old = this.covers.get(id); if (old) URL.revokeObjectURL(old.url); this.covers.set(id, { url: URL.createObjectURL(blob), kind }); this.updateCard(id); }
  kickCovers() {
    if (this.mode !== 'gallery' || this.job) return;
    const needRaster = DESIGNS.filter((d) => !this.covers.has(d.id)).map((d) => ({ id: d.id, kind: 'raster' }));
    const needPhoto = this.autoDevelop && this.photo.supported() ? DESIGNS.filter((d) => this.covers.get(d.id)?.kind !== 'photo').map((d) => ({ id: d.id, kind: 'photo' })) : [];
    const queue = [...needRaster, ...needPhoto]; if (!queue.length) return;
    this.job = { queue, cur: null, phase: 'next', label: '' }; this.renderGalleryStatus();
  }
  cancelJob() { if (this.job) { this.job = null; this.photo.stop(); } }
  renderGalleryStatus() { const t = $('#scDevText'); if (t) t.textContent = this.developText(DESIGNS.filter((x) => this.covers.get(x.id)?.kind === 'photo').length); const d = $('#scGallery .sc-develop .dot'); if (d) d.classList.toggle('live', !!this.job); }
  /** One small step of the cover job per frame (keeps the page responsive). */
  stepJob() {
    const J = this.job, A = this.app; if (!J || J.busy) return;
    if (J.phase === 'next') {
      J.cur = J.queue.shift(); if (!J.cur) { this.job = null; this.renderGalleryStatus(); return; }
      if (J.cur.kind === 'photo' && this.covers.get(J.cur.id)?.kind === 'photo') return;
      this.preview(J.cur.id); A.renderer.setPixelRatio(1); A.renderer.setSize(SC_COVER.w, SC_COVER.h); this.shotCamera(DESIGN_BY_ID[J.cur.id].cover || 'living', SC_COVER.w, SC_COVER.h); A.lighting.apply();
      if (J.cur.kind === 'raster') { A.renderer.toneMappingExposure = 1; A.renderer.render(A.scene, this.cam); this.capture(J.cur.id, 'raster'); J.phase = 'next'; return; }
      J.busy = true; J.label = `Developing “${DESIGN_BY_ID[J.cur.id].name}”…`; this.renderGalleryStatus();
      this.photo.start(this.cam, DESIGN_BY_ID[J.cur.id].mood, { bounces: 5, tiles: 2, textureSize: A.touch ? 512 : 1024 })
        .then(() => { if (this.job !== J) return; J.busy = false; J.phase = 'trace'; this.photo.target = SC_COVER.samples * (DESIGN_BY_ID[J.cur.id].mood === 'dusk' ? 2 : 1); })
        .catch((e) => { console.error(e); this.job = null; this.autoDevelop = false; this.renderGallery(); });
      return;
    }
    if (J.phase === 'trace') {
      this.photo.sample(); const n = this.photo.samples, chip = $(`#scGallery [data-chip="${J.cur.id}"]`);
      if (chip && n % 4 === 0) chip.textContent = `Developing ${Math.min(99, Math.round((n / this.photo.target) * 100))}%`;
      if (n >= this.photo.target) { this.capture(J.cur.id, 'photo'); this.photo.stop(); J.phase = 'next'; J.label = ''; this.renderGalleryStatus(); }
    }
  }
  capture(id, kind) {
    const cv = this.app.renderer.domElement;
    cv.toBlob((b) => { if (!b) return; if (kind === 'photo' || this.covers.get(id)?.kind !== 'photo') this.setCover(id, b, kind); if (kind === 'photo') IDB.put(this.coverKey(id, 'photo'), b); }, 'image/jpeg', 0.88);
  }
}
const A_size = (r) => r.getSize(new THREE.Vector2());
