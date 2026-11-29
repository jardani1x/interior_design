/* =====================================================================
   11. PHOTO RENDERER — progressive path tracing of a showcase shot.
   three-gpu-pathtracer 0.0.23 + three-mesh-bvh 0.7.8 (lazy-loaded only when
   a photoreal render is requested). 0.0.23 reads scene.backgroundRotation /
   environmentRotation (added in three r162): this app runs r160, so the two
   get default Eulers on Scene.prototype before the tracer is used.
   Units: 1 = 1000 cd/m² for sky / emitters; lamps follow real lumen levels.
   ===================================================================== */
const PT_SKY = {
  // zenith, horizon, ground (linear RGB × 1000 cd/m²); sun: [azimuth from facade normal (deg, + toward plan west), elevation, illuminance, colour]
  day: { zen: [3.2, 4.1, 6.0], hor: [7.6, 7.7, 7.8], gnd: [1.5, 1.55, 1.45], haze: 0.55 },
  golden: { zen: [1.6, 2.0, 3.2], hor: [5.2, 3.9, 2.6], gnd: [0.9, 0.8, 0.65], haze: 0.7, sun: [44, 9, 26, '#ffbe7a'], glow: [8, 4.5, 1.8] },
  dusk: { zen: [0.004, 0.007, 0.022], hor: [0.032, 0.024, 0.03], gnd: [0.004, 0.004, 0.006], haze: 0.6, glow: [0.07, 0.03, 0.015] },
};
const PT_LAMP = { point: 0.075, spot: 0.75, area: 1.6 };   // per unit of itemLight.power
const PT_EMISSIVE = 1.6;                                    // luminance of lamp shades / LED strips (×1000 cd/m²)

class PhotoRenderer {
  constructor(app) { this.disabled = new URLSearchParams(location.search).has('nopt'); this.app = app; this.pt = null; this.lib = null; this.scene = null; this.camera = null; this.target = 0; this.denoise = true; this.skyCache = new Map(); this.matCache = new Map(); this.error = null; }
  get ready() { return !!this.pt; }
  supported() {
    if (this.disabled) return false;
    const gl = this.app.renderer.getContext();
    return !!(this.app.renderer.capabilities.isWebGL2 && gl.getExtension('EXT_color_buffer_float'));
  }
  async load() {
    if (this.lib) return this.lib;
    if (!this.supported()) throw new Error('This browser has no WebGL 2 float render targets, so the ray tracer cannot run here.');
    if (!THREE.Scene.prototype.backgroundRotation) { THREE.Scene.prototype.backgroundRotation = new THREE.Euler(); THREE.Scene.prototype.environmentRotation = new THREE.Euler(); }
    this.lib = await import('three-gpu-pathtracer');
    return this.lib;
  }
  /** Equirect float sky for a mood (cached). The tracer's convention: dir = (sinφ·cosθ, cosφ, sinφ·sinθ) with u = θ/2π, v = 1 − φ/π. */
  sky(mood) {
    if (this.skyCache.has(mood)) return this.skyCache.get(mood);
    const S = PT_SKY[mood] || PT_SKY.day, W = 512, H = 256, data = new Float32Array(W * H * 4);
    const sunDir = S.sun ? this.sunDir(S.sun) : null, glowDir = sunDir || (S.glow ? this.sunDir([44, 2]) : null);
    for (let y = 0; y < H; y++) {
      const phi = Math.PI * (1 - (y + 0.5) / H), dy = Math.cos(phi);
      for (let x = 0; x < W; x++) {
        const th = 2 * Math.PI * ((x + 0.5) / W), dir = [Math.sin(phi) * Math.cos(th), dy, Math.sin(phi) * Math.sin(th)];
        let c;
        if (dy >= 0) { const t = Math.pow(1 - dy, 1 / (S.haze * 4 + 1)); c = [0, 1, 2].map((i) => S.zen[i] + (S.hor[i] - S.zen[i]) * t); }
        else { const t = Math.min(1, -dy * 6); c = [0, 1, 2].map((i) => S.hor[i] * (1 - t) + S.gnd[i] * t); }
        if (glowDir && S.glow) { const cosA = Math.max(0, dir[0] * glowDir[0] + dir[1] * glowDir[1] + dir[2] * glowDir[2]), g = Math.pow(cosA, 8) * Math.max(0, 1 - Math.abs(dy) * 2.5); c = c.map((v, i) => v + S.glow[i] * g); }
        const i = (y * W + x) * 4; data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2]; data[i + 3] = 1;
      }
    }
    const t = new THREE.DataTexture(data, W, H, THREE.RGBAFormat, THREE.FloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
    this.skyCache.set(mood, t); return t;
  }
  /** Direction towards the sun: azimuth measured from the facade normal (plan north, −Z) towards plan west (−X). */
  sunDir([az, el]) { const a = az * DEG, e = el * DEG; return [-Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]; }

  /** Material used by the tracer for a live material: emitters get real luminance, invisible helpers become pass-through. */
  ptMaterial(m, lampScale) {
    const key = m.uuid + '|' + lampScale; if (this.matCache.has(key)) return this.matCache.get(key);
    let out = m;
    if (m === HIDDEN_MAT || m.visible === false) out = new THREE.MeshStandardMaterial({ transparent: true, opacity: 0, depthWrite: false });
    else if (m.userData.sheer) { out = m.clone(); out.opacity = 0.45; } // folded sheer is crossed twice: let ~60 % through per layer
    else if (m.isMeshStandardMaterial && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05 && m.emissiveIntensity > 0) {
      out = m.clone(); const isStretch = m === this.app.mats.stretchMat;
      // glowing surfaces are found only by chance (not light-sampled): keep them moderate or they turn into fireflies;
      // the real light comes from the explicit lamp lights, which are scaled fully
      out.emissiveIntensity = (isStretch ? 0.75 : PT_EMISSIVE) * Math.min(lampScale, 1.2);
      if (out.emissiveIntensity < 1e-4) out.emissive.set('#000000');
    }
    this.matCache.set(key, out); return out;
  }
  /** Per-group sub-geometries of a multi-material geometry (cached per geometry). */
  splitGroups(g) {
    this.split ||= new WeakMap(); let out = this.split.get(g); if (out) return out;
    out = []; if (!g.groups.length) { this.split.set(g, out); return out; }
    const ng = g.index ? g.toNonIndexed() : g, total = ng.attributes.position.count;
    for (const gr of ng.groups) {
      const st = gr.start, n = Math.min(gr.count, total - st); if (n <= 0) continue;
      const sub = new THREE.BufferGeometry();
      for (const [k, a] of Object.entries(ng.attributes)) sub.setAttribute(k, new THREE.BufferAttribute(a.array.slice(st * a.itemSize, (st + n) * a.itemSize), a.itemSize, a.normalized));
      out.push([sub, gr.materialIndex ?? 0]);
    }
    if (ng !== g) ng.dispose(); this.split.set(g, out); return out;
  }
  /** Snapshot of everything visible in the app scene as plain meshes in world space (sharing geometry), plus real lights. */
  buildScene(mood) {
    const app = this.app, M = MOODS[mood] || MOODS.day, lamps = M.lamps;
    const skip = new Set([app.tc, app.grid, app.avatar.group, app.measure.group, app.ground, app.lighting.group, app.arch.planOnly, app.arch.overlays, app.arch.labels]);
    const ok = (o) => { for (; o; o = o.parent) if (!o.visible && !o.userData.itemLight || skip.has(o)) return false; return true; };
    app.scene.updateMatrixWorld(true);
    const ts = new THREE.Scene(); let tris = 0;
    app.scene.traverse((o) => {
      if (o.isMesh && ok(o) && !o.isInstancedMesh) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        if (!Array.isArray(o.material) && mats[0].transparent && mats[0].opacity < 0.35 && !mats[0].userData.keepPT) return; // window glass, shower glass, warning planes
        // three-gpu-pathtracer 0.0.23 gives each merged mesh ONE group indexed by mesh order, but flattens material arrays when
        // listing materials → any multi-material mesh shifts every later mesh onto the wrong material. So: one material per mesh;
        // multi-material meshes (walls, extrusions with hidden caps) are split into one sub-geometry per group.
        const add = (geo, mat) => { if (mat === HIDDEN_MAT || mat.visible === false) return; const c = new THREE.Mesh(geo, this.ptMaterial(mat, lamps)); c.matrixAutoUpdate = false; c.matrix.copy(o.matrixWorld); c.matrixWorld.copy(o.matrixWorld); ts.add(c); };
        if (Array.isArray(o.material)) { const parts = this.splitGroups(o.geometry); if (!parts.length) add(o.geometry, o.material[0]); else for (const [g2, mi] of parts) add(g2, o.material[mi] ?? o.material[0]); }
        else add(o.geometry, o.material);
        const g = o.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
      } else if (o.isLight && o.userData.itemLight && !o.userData.itemLight.rasterOnly && !o.userData.itemLight.ptSkip) {
        let ok2 = true; for (let p = o.parent; p; p = p.parent) if (!p.visible || skip.has(p)) ok2 = false; if (!ok2) return;
        const u = o.userData.itemLight, I = PT_LAMP[u.kind] * u.power * lamps; if (I <= 0) return;
        const pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); o.matrixWorld.decompose(pos, q, s);
        let L;
        if (o.isSpotLight) { L = new THREE.SpotLight(o.color, I, o.distance, o.angle, o.penumbra, 2); L.position.copy(pos); L.target.position.copy(o.target.getWorldPosition(new THREE.Vector3())); ts.add(L.target); }
        else if (o.isRectAreaLight) { L = new THREE.RectAreaLight(o.color, I, o.width, o.height); L.position.copy(pos); L.quaternion.copy(q); }
        else if (o.isPointLight) { L = new THREE.PointLight(o.color, I, 0, 2); L.position.copy(pos); }
        if (L) { L.color.set(LIGHT_PRESETS.warm.color).lerp(new THREE.Color('#ffffff'), 0.25); ts.add(L); }
      } else if (o.isRectAreaLight && o.userData.areaLight) { // stretch ceiling backlight
        const pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); o.matrixWorld.decompose(pos, q, s);
        const L = new THREE.RectAreaLight('#fff6ea', 0.75 * lamps, o.width, o.height); L.position.copy(pos); L.quaternion.copy(q); ts.add(L);
      }
    });
    const S = PT_SKY[M.sky];
    if (S.sun) { const d = this.sunDir(S.sun), sun = new THREE.DirectionalLight(S.sun[3], S.sun[2]); sun.position.set(10.8 + d[0] * 40, d[1] * 40, 3.3 + d[2] * 40); sun.target.position.set(10.8, 0, 3.3); ts.add(sun, sun.target); }
    ts.environment = ts.background = this.sky(M.sky);
    ts.updateMatrixWorld(true);
    this.tris = Math.round(tris); return ts;
  }
  /** Start (or restart) tracing `camera` for mood. Resolves when the scene is uploaded. */
  async start(camera, mood, { bounces = 6, tiles = 2, textureSize = 1024, onProgress } = {}) {
    const lib = await this.load(), r = this.app.renderer;
    if (!this.pt) {
      this.pt = new lib.WebGLPathTracer(r);
      Object.assign(this.pt, { renderDelay: 0, minSamples: 1, fadeDuration: 250, dynamicLowRes: false, rasterizeScene: false, filterGlossyFactor: 0.5 });
      this.pt.multipleImportanceSampling = true; this.pt.transmissiveBounces = 6;
      this.denoiseQuad = new FullScreenQuad(new lib.DenoiseMaterial({ map: null, blending: THREE.NoBlending, premultipliedAlpha: r.getContextAttributes().premultipliedAlpha }));
      this.pt.renderToCanvasCallback = (target, renderer, quad) => {
        const ac = renderer.autoClear; renderer.autoClear = false;
        if (this.denoise && this.pt.samples > 1) { const dm = this.denoiseQuad.material; dm.map = target.texture; const n = this.pt.samples; dm.sigma = n < 32 ? 4 : n < 128 ? 2.6 : n < 400 ? 1.6 : 1.0; dm.threshold = (n < 32 ? 0.3 : n < 128 ? 0.16 : n < 400 ? 0.1 : 0.07) / Math.max(0.05, renderer.toneMappingExposure); /* edge threshold in display terms */ dm.kSigma = 1.5; dm.opacity = quad.material.opacity; this.denoiseQuad.render(renderer); }
        else quad.render(renderer);
        renderer.autoClear = ac;
      };
    }
    this.pt.bounces = bounces; this.pt.tiles.set(tiles, tiles); this.pt.textureSize.set(textureSize, textureSize);
    this.matCache.clear();
    this.scene = this.buildScene(mood); this.camera = camera; this.mood = mood;
    onProgress?.('Building the light-transport scene…');
    await new Promise((res) => setTimeout(res, 30));
    this.pt.setScene(this.scene, camera);
    this.exposureSet = false; return this.pt;
  }
  get samples() { return this.pt ? Math.floor(this.pt.samples) : 0; }
  sample() {
    if (!this.pt) return;
    this.pt.renderSample();
    const n = this.pt.samples;
    if ((!this.exposureSet && n >= 8) || (this.exposureSet === 1 && n >= 32)) this.autoExposure();
  }
  /** Log-average luminance of the traced image → exposure, like a photographer metering the room (key 0.2, clamped). */
  autoExposure() {
    this.exposureSet = this.exposureSet ? 2 : 1;
    try {
      const t = this.pt.target, w = t.width, h = t.height, sx = Math.max(1, Math.floor(w / 64)), sy = Math.max(1, Math.floor(h / 40)), buf = new Float32Array(4 * w);
      const lums = [];
      for (let y = Math.floor(sy / 2); y < h; y += sy) {
        this.app.renderer.readRenderTargetPixels(t, 0, y, w, 1, buf);
        for (let x = 0; x < w; x += sx) { const a = buf[x * 4 + 3] || 1, L = (0.2126 * buf[x * 4] + 0.7152 * buf[x * 4 + 1] + 0.0722 * buf[x * 4 + 2]) / a; if (isFinite(L)) lums.push(L); }
      }
      // median, not log-average: at low sample counts many pixels are still exactly 0 and would drag a log-average to ~0
      lums.sort((a, b) => a - b); const lavg = lums[Math.floor(lums.length * 0.5)] || 1e-3;
      const bias = (MOODS[this.mood] || MOODS.day).exposure, key = this.mood === 'dusk' ? 0.13 : 0.21;
      this.app.renderer.toneMappingExposure = clamp((key / Math.max(1e-5, lavg)) * bias, 0.05, 14);
      this.meter = lavg;
    } catch (e) { console.warn('auto exposure failed', e); }
  }
  stop() { if (this.pt) this.pt.reset(); this.scene = null; this.sceneKey = null; }
}
