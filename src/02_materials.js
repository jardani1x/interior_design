
/* =====================================================================
   2. PROCEDURAL TEXTURES & MATERIAL LIBRARY (all generated on canvas)
   Floor/wall textures use world-metre UVs, so `size` = metres per tile.
   ===================================================================== */
const TEX_PX = 512;

const Draw = {
  noise(ctx, S, r, amt, base = null) {
    if (base) { ctx.fillStyle = base; ctx.fillRect(0, 0, S, S); }
    const img = ctx.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) { const n = (r() - 0.5) * amt; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    ctx.putImageData(img, 0, 0);
  },
  blotches(ctx, S, r, n, col, alpha, rad) {
    for (let i = 0; i < n; i++) {
      const x = r() * S, y = r() * S, rr = rad * (0.4 + r());
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) {
        const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rr);
        g.addColorStop(0, `rgba(${col},${alpha * r()})`); g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g; ctx.fillRect(x + ox - rr, y + oy - rr, rr * 2, rr * 2);
      }
    }
  },
  /** Wood planks running along canvas Y. */
  planks(ctx, S, r, { hue, sat, light, vary = 6, n = 4, grain = 0.12, seam = 'rgba(40,25,15,.45)' }) {
    const w = S / n;
    for (let i = 0; i < n; i++) {
      const joints = [r() * S, (r() * S + S / 2) % S];
      for (let seg = 0; seg < 2; seg++) {
        const y0 = joints[seg], y1 = seg === 0 ? joints[1] : joints[0] + S;
        const l = light + (r() - 0.5) * vary, s = sat + (r() - 0.5) * 6;
        ctx.fillStyle = `hsl(${hue + (r() - 0.5) * 4},${s}%,${l}%)`;
        ctx.fillRect(i * w, y0, w, y1 - y0); ctx.fillRect(i * w, y0 - S, w, y1 - y0);
        ctx.fillStyle = seam; ctx.fillRect(i * w, y0 - 1, w, 2); ctx.fillRect(i * w, y0 - 1 - S, w, 2); ctx.fillRect(i * w, y0 - 1 + S, w, 2);
      }
      for (let k = 0; k < 26; k++) {
        const x = i * w + r() * w, amp = 1 + r() * 3, ph = r() * 6;
        ctx.strokeStyle = `rgba(${r() < 0.5 ? '50,30,15' : '255,240,220'},${grain * (0.4 + r())})`; ctx.lineWidth = 0.6 + r() * 1.4;
        ctx.beginPath();
        for (let y = 0; y <= S; y += 8) { const xx = clamp(x + Math.sin(y / 40 + ph) * amp, i * w + 1, (i + 1) * w - 1); y ? ctx.lineTo(xx, y) : ctx.moveTo(xx, y); }
        ctx.stroke();
      }
      ctx.fillStyle = seam; ctx.fillRect(i * w, 0, 1.5, S);
    }
  },
  tiles(ctx, S, r, { n, base, vary = 5, grout, gw = 3, speckle = 0, rect = 1, noise = 10 }) {
    const cw = S / n, ch = S / (n * rect);
    const [h, s, l] = base;
    for (let i = 0; i < n; i++) for (let j = 0; j < n * rect; j++) {
      ctx.fillStyle = `hsl(${h},${s}%,${l + (r() - 0.5) * vary}%)`; ctx.fillRect(i * cw, j * ch, cw, ch);
    }
    Draw.noise(ctx, S, r, noise);
    if (speckle) for (let k = 0; k < speckle; k++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.12 + r() * 0.15})`; ctx.fillRect(r() * S, r() * S, 1.5, 1.5); }
    ctx.fillStyle = grout;
    for (let i = 0; i <= n; i++) { ctx.fillRect(i * cw - gw / 2, 0, gw, S); }
    for (let j = 0; j <= n * rect; j++) { ctx.fillRect(0, j * ch - gw / 2, S, gw); }
  },
  /** Wide engineered planks along canvas Y: one end joint per plank per tile (tile is stretched to plank length),
      low-contrast grain, micro-bevel seams only. */
  longPlanks(ctx, S, r, { hue, sat, light, vary = 3, n = 5, grain = 0.06, seam = 'rgba(70,52,35,.22)' }) {
    const w = S / n;
    for (let i = 0; i < n; i++) {
      const j = Math.floor(r() * S), l = light + (r() - 0.5) * vary, s = sat + (r() - 0.5) * 4, hh = hue + (r() - 0.5) * 3;
      ctx.fillStyle = `hsl(${hh},${s}%,${l}%)`; ctx.fillRect(i * w, 0, w, S);
      ctx.fillStyle = `hsl(${hh},${s}%,${l + (r() - 0.5) * vary * 0.7}%)`; ctx.fillRect(i * w, j, w, S - j); // next board after the joint
      for (let k = 0; k < 18; k++) {
        const x = i * w + 2 + r() * (w - 4), amp = 0.6 + r() * 2, ph = r() * 6;
        ctx.strokeStyle = `rgba(${r() < 0.5 ? '90,62,38' : '255,246,232'},${grain * (0.4 + r())})`; ctx.lineWidth = 0.5 + r() * 1.1;
        ctx.beginPath();
        for (let y = 0; y <= S; y += 8) { const xx = clamp(x + Math.sin(y / 60 + ph) * amp, i * w + 1, (i + 1) * w - 1); y ? ctx.lineTo(xx, y) : ctx.moveTo(xx, y); }
        ctx.stroke();
      }
      ctx.fillStyle = seam; ctx.fillRect(i * w, 0, 1, S); ctx.fillRect(i * w, j - 0.5, w, 1);
    }
    Draw.noise(ctx, S, r, 4);
  },
  /** Microcement: same recipe as the f_cement furniture texture, tinted by multiply so floor and bench match. */
  cement(ctx, S, r, tint) {
    Draw.noise(ctx, S, r, 12, '#ececec'); Draw.blotches(ctx, S, r, 40, '120,120,120', 0.07, 45); Draw.blotches(ctx, S, r, 20, '255,255,255', 0.08, 60);
    Draw.normalize(ctx, S, 0.975); // mean ≈ 1 → bench / floor read at the M6 hex
    if (tint) { ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = tint; ctx.fillRect(0, 0, S, S); ctx.globalCompositeOperation = 'source-over'; }
  },
  marble(ctx, S, r, { base = '#efede9', vein = '120,118,125', n = 2 }) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    Draw.blotches(ctx, S, r, 18, '190,186,180', 0.25, 90);
    for (let v = 0; v < 9; v++) {
      let x = r() * S, y = r() * S, a = r() * Math.PI * 2;
      const width = 0.4 + r() * 2.2, alpha = 0.15 + r() * 0.35;
      ctx.strokeStyle = `rgba(${vein},${alpha})`; ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 90; k++) { a += (r() - 0.5) * 0.5; x += Math.cos(a) * 7; y += Math.sin(a) * 7; ctx.lineTo(x, y); }
      ctx.stroke();
    }
    Draw.noise(ctx, S, r, 6);
    if (n) { ctx.fillStyle = 'rgba(160,155,150,.55)'; const c = S / n; for (let i = 0; i <= n; i++) { ctx.fillRect(i * c - 1, 0, 2, S); ctx.fillRect(0, i * c - 1, S, 2); } }
  },
  weave(ctx, S, r, base = '#d9d9d9', k = 1) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 4) { ctx.fillStyle = `rgba(0,0,0,${(0.05 + r() * 0.05) * k})`; ctx.fillRect(0, y, S, 2); }
    for (let x = 0; x < S; x += 4) { ctx.fillStyle = `rgba(255,255,255,${(0.05 + r() * 0.06) * k})`; ctx.fillRect(x, 0, 2, S); }
    Draw.noise(ctx, S, r, 14 * k);
  },
  /** Scale the canvas so its mean value is `target` (0–1): a texture used as a colour map then renders at the material's hex on average (spec R2.3). */
  normalize(ctx, S, target = 0.975) {
    const img = ctx.getImageData(0, 0, S, S), d = img.data; let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] + d[i + 1] + d[i + 2];
    const f = (target * 255 * 3 * (d.length / 4)) / Math.max(1, sum);
    for (let i = 0; i < d.length; i += 4) { d[i] = Math.min(255, d[i] * f); d[i + 1] = Math.min(255, d[i + 1] * f); d[i + 2] = Math.min(255, d[i + 2] * f); }
    ctx.putImageData(img, 0, 0);
  },
  /** Herringbone: planks L = 4w at ±45°; one square tile = 4√2 plank widths (periodic, seamless). */
  herringbone(ctx, S, r, { hue, sat, light, vary = 5, grain = 0.08, seam = 'rgba(60,40,25,.32)' }) {
    const u = S / (4 * Math.SQRT2), rot = ([x, y]) => [((x + y) / Math.SQRT2) * u, ((y - x) / Math.SQRT2) * u + S / 2];
    const planks = [];
    for (let m = -3; m <= 3; m++) for (let k = -12; k <= 12; k++) {
      const ox = k + 4 * m, oy = k - 4 * m;
      planks.push([[ox, oy], [ox + 4, oy], [ox + 4, oy + 1], [ox, oy + 1]]);              // H
      planks.push([[ox + 4, oy - 3], [ox + 5, oy - 3], [ox + 5, oy + 1], [ox + 4, oy + 1]]); // V
    }
    for (const pl of planks) {
      const P = pl.map(rot), cx = P.reduce((a, p) => a + p[0], 0) / 4, cy = P.reduce((a, p) => a + p[1], 0) / 4;
      if (cx < -S * 0.6 || cx > S * 1.6 || cy < -S * 0.6 || cy > S * 1.6) continue;
      const l = light + (r() - 0.5) * vary, col = `hsl(${hue + (r() - 0.5) * 4},${sat + (r() - 0.5) * 5}%,${l}%)`;
      const long = Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]) > Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]);
      const [a, b] = long ? [P[0], P[1]] : [P[1], P[2]], dx = (b[0] - a[0]), dy = (b[1] - a[1]), len = Math.hypot(dx, dy);
      const grains = Array.from({ length: 7 }, () => [r(), 0.3 + r() * 0.7, r() < 0.5]);
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S], [S, S], [-S, -S], [S, -S], [-S, S]]) {
        const Q = P.map(([x, y]) => [x + ox, y + oy]);
        ctx.save(); ctx.beginPath(); Q.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath();
        ctx.fillStyle = col; ctx.fill(); ctx.clip();
        const nx = -dy / len, ny = dx / len, wd = long ? Math.hypot(P[2][0] - P[1][0], P[2][1] - P[1][1]) : Math.hypot(P[1][0] - P[0][0], P[1][1] - P[0][1]);
        const A = long ? Q[0] : Q[1];
        for (const [t, al, dark] of grains) {
          ctx.strokeStyle = `rgba(${dark ? '80,55,35' : '255,245,230'},${grain * al})`; ctx.lineWidth = 0.6 + al;
          ctx.beginPath(); ctx.moveTo(A[0] + nx * wd * t, A[1] + ny * wd * t); ctx.lineTo(A[0] + nx * wd * t + dx, A[1] + ny * wd * t + dy); ctx.stroke();
        }
        ctx.restore();
        ctx.strokeStyle = seam; ctx.lineWidth = 1; ctx.beginPath(); Q.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.closePath(); ctx.stroke();
      }
    }
    Draw.noise(ctx, S, r, 4);
  },
  /** Honed travertine 1200×600: soft horizontal banding, elongated pores, near-invisible joints. */
  travertine(ctx, S, r, { base = [38, 22, 82], joints = true, n = 2 } = {}) {
    const [h, s, l] = base; ctx.fillStyle = `hsl(${h},${s}%,${l}%)`; ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) { ctx.fillStyle = `hsla(${h + (r() - 0.5) * 6},${s}%,${l + Math.sin(y / 23 + r() * 0.6) * 2.2 + (r() - 0.5) * 1.2}%,0.55)`; ctx.fillRect(0, y, S, 2); }
    Draw.blotches(ctx, S, r, 26, '150,120,90', 0.07, 60);
    for (let i = 0; i < 520; i++) { const x = r() * S, y = r() * S, w = 2 + r() * 9; ctx.fillStyle = `rgba(120,95,70,${0.12 + r() * 0.22})`; ctx.beginPath(); ctx.ellipse(x, y, w, 0.6 + r() * 1.2, 0, 0, Math.PI * 2); ctx.fill(); }
    Draw.noise(ctx, S, r, 5);
    if (joints) { ctx.fillStyle = 'rgba(150,130,110,.35)'; const c = S / n; for (let i = 0; i <= n; i++) ctx.fillRect(i * c - 0.75, 0, 1.5, S); for (let j = 0; j <= n * 2; j++) ctx.fillRect(0, j * (c / 2) - 0.75, S, 1.5); }
  },
  /** Terrazzo: pale matrix with angular chips in a restrained palette. */
  terrazzo(ctx, S, r, { base = '#ece8e1', chips = ['#b9b3a8', '#8f8a82', '#d8d2c8', '#c9b9a3', '#6f6c68'], n = 1400, joints = 0 } = {}) {
    ctx.fillStyle = base; ctx.fillRect(0, 0, S, S); Draw.noise(ctx, S, r, 6);
    for (let i = 0; i < n; i++) {
      const x = r() * S, y = r() * S, sz = 1.5 + r() * r() * 9, k = 3 + Math.floor(r() * 3), a0 = r() * 6;
      ctx.fillStyle = chips[Math.floor(r() * chips.length)];
      for (const [ox, oy] of [[0, 0], [S, 0], [-S, 0], [0, S], [0, -S]]) { ctx.beginPath(); for (let j = 0; j < k; j++) { const a = a0 + (j / k) * 6.283, rr = sz * (0.6 + r() * 0.5); const px = x + ox + Math.cos(a) * rr, py = y + oy + Math.sin(a) * rr; j ? ctx.lineTo(px, py) : ctx.moveTo(px, py); } ctx.fill(); }
    }
    if (joints) { ctx.fillStyle = 'rgba(120,115,108,.4)'; const c = S / joints; for (let i = 0; i <= joints; i++) { ctx.fillRect(i * c - 0.75, 0, 1.5, S); ctx.fillRect(0, i * c - 0.75, S, 1.5); } }
  },
  /** Lime wash: soft cloudy brushwork, greyscale (tinted by the paint colour). */
  limewash(ctx, S, r) {
    ctx.fillStyle = '#efefef'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const x = r() * S, y = r() * S, w = 20 + r() * 60, h = 6 + r() * 18, a = (r() - 0.5) * 1.4, al = 0.012 + r() * 0.022, dark = r() < 0.55;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = dark ? `rgba(150,150,150,${al})` : `rgba(255,255,255,${al * 1.3})`;
      for (const [ox, oy] of [[0, 0]]) { ctx.beginPath(); ctx.ellipse(ox, oy, w, h, 0, 0, Math.PI * 2); ctx.fill(); }
      ctx.restore();
    }
    Draw.blotches(ctx, S, r, 24, '170,170,170', 0.035, 70); Draw.noise(ctx, S, r, 4); Draw.normalize(ctx, S, 0.96);
  },
  /** Zellige: small hand-made tiles, each with its own tone and a soft glaze pooling at the edges. */
  zellige(ctx, S, r, n = 8) {
    const c = S / n; ctx.fillStyle = '#9d9d9d'; ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      const l = 82 + (r() - 0.5) * 16, x = i * c + 1.2, y = j * c + 1.2, w = c - 2.4;
      const g = ctx.createRadialGradient(x + w * (0.3 + r() * 0.4), y + w * (0.3 + r() * 0.4), w * 0.1, x + w / 2, y + w / 2, w * 0.75);
      g.addColorStop(0, `hsl(0,0%,${l + 6}%)`); g.addColorStop(1, `hsl(0,0%,${l - 8}%)`); ctx.fillStyle = g; ctx.fillRect(x, y, w, w);
    }
    Draw.noise(ctx, S, r, 6);
  },
  /** Fine woven textile (linen slub / bouclé loops / jute basket weave) — greyscale, tinted by colour. */
  textile(ctx, S, r, kind) {
    ctx.fillStyle = '#e9e9e9'; ctx.fillRect(0, 0, S, S);
    if (kind === 'boucle') {
      for (let i = 0; i < 9000; i++) { const x = r() * S, y = r() * S, rr = 1 + r() * 2.2; ctx.strokeStyle = `rgba(${r() < 0.5 ? '120,120,120' : '255,255,255'},${0.18 + r() * 0.25})`; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(x, y, rr, 0, 6.283); ctx.stroke(); }
    } else if (kind === 'jute') {
      const c = 4; for (let y = 0; y < S; y += c) for (let x = 0; x < S; x += c) { const v = ((x / c + y / c) % 2) ? 1 : 0; ctx.fillStyle = `hsl(0,0%,${v ? 79 + r() * 6 : 85 + r() * 6}%)`; ctx.fillRect(x, y, c, c); }
      for (let y = 0; y < S; y += 16) { ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.04})`; ctx.fillRect(0, y, S, 2); }
      Draw.noise(ctx, S, r, 14);
    } else { // linen slub
      for (let y = 0; y < S; y += 2) { ctx.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`; ctx.fillRect(0, y, S, 1); if (r() < 0.08) { ctx.fillStyle = `rgba(255,255,255,${0.1 + r() * 0.15})`; ctx.fillRect(r() * S, y, 10 + r() * 60, 1.4); } }
      for (let x = 0; x < S; x += 2) { ctx.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`; ctx.fillRect(x, 0, 1, S); }
      Draw.noise(ctx, S, r, 8);
    }
    Draw.normalize(ctx, S, 0.95);
  },
  /** Rattan cane webbing: open octagonal weave over a dark gap. */
  cane(ctx, S, r) {
    ctx.fillStyle = '#3a3a3a'; ctx.fillRect(0, 0, S, S);
    const c = S / 16; ctx.lineCap = 'round';
    for (let k = 0; k < 4; k++) {
      ctx.strokeStyle = `hsl(0,0%,${86 + (r() - 0.5) * 8}%)`; ctx.lineWidth = c * 0.22;
      for (let i = -16; i <= 32; i++) { ctx.beginPath(); if (k === 0) { ctx.moveTo(i * c, 0); ctx.lineTo(i * c, S); } else if (k === 1) { ctx.moveTo(0, i * c); ctx.lineTo(S, i * c); } else if (k === 2) { ctx.moveTo(i * c, 0); ctx.lineTo(i * c + S, S); } else { ctx.moveTo(i * c, S); ctx.lineTo(i * c + S, 0); } ctx.stroke(); }
    }
    Draw.noise(ctx, S, r, 10);
  },
  brushed(ctx, S, r) {
    ctx.fillStyle = '#d4d6d8'; ctx.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y++) { ctx.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.08})`; ctx.fillRect(0, y, S, 1); }
  },
  bricks(ctx, S, r) {
    ctx.fillStyle = '#9a9590'; ctx.fillRect(0, 0, S, S);
    const rows = 8, bh = S / rows, bw = S / 2;
    for (let j = 0; j < rows; j++) for (let i = -1; i < 3; i++) {
      const x = i * bw + (j % 2 ? bw / 2 : 0);
      const l = 78 + (r() - 0.5) * 16; ctx.fillStyle = `hsl(0,0%,${l}%)`;
      ctx.fillRect(x + 3, j * bh + 3, bw - 6, bh - 6);
    }
    Draw.noise(ctx, S, r, 18);
  },
  panels(ctx, S, r) {
    ctx.fillStyle = '#d8d8d8'; ctx.fillRect(0, 0, S, S);
    const n = 6, w = S / n;
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = `hsl(0,0%,${82 + (r() - 0.5) * 6}%)`; ctx.fillRect(i * w + 2, 0, w - 4, S);
      for (let k = 0; k < 10; k++) { ctx.strokeStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`; ctx.lineWidth = 1; const x = i * w + 4 + r() * (w - 8); ctx.beginPath(); ctx.moveTo(x, 0); ctx.bezierCurveTo(x + 4, S / 3, x - 4, 2 * S / 3, x, S); ctx.stroke(); }
      ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(i * w, 0, 2, S);
    }
  },
};

/** Floor finishes. size = metres covered by one texture tile. */
const FLOOR_FINISHES = {
  largeTile: { label: 'Large-format tiles 600×600', size: 1.2, rough: 0.32, draw: (c, S, r) => Draw.tiles(c, S, r, { n: 2, base: [38, 14, 89], vary: 2.5, grout: '#cbc5bb', gw: 3 }) },
  lightWood: { label: 'Light wood', size: 1.0, rough: 0.55, draw: (c, S, r) => Draw.planks(c, S, r, { hue: 33, sat: 46, light: 66 }) },
  darkWood: { label: 'Dark wood', size: 1.0, rough: 0.5, draw: (c, S, r) => Draw.planks(c, S, r, { hue: 24, sat: 38, light: 30, vary: 5, seam: 'rgba(10,5,2,.6)' }) },
  marble: { label: 'Marble', size: 1.2, rough: 0.16, draw: (c, S, r) => Draw.marble(c, S, r, {}) },
  ceramic: { label: 'Ceramic tiles 300×300', size: 0.6, rough: 0.38, draw: (c, S, r) => Draw.tiles(c, S, r, { n: 2, base: [35, 8, 82], vary: 3, grout: '#a9a397', gw: 4 }) },
  concrete: { label: 'Concrete', size: 2.0, rough: 0.85, draw: (c, S, r) => { Draw.noise(c, S, r, 26, '#a7a6a2'); Draw.blotches(c, S, r, 26, '90,90,88', 0.18, 70); } },
  vinyl: { label: 'Vinyl planks', size: 1.2, rough: 0.6, draw: (c, S, r) => Draw.planks(c, S, r, { hue: 32, sat: 22, light: 64, vary: 4, grain: 0.07, n: 5, seam: 'rgba(60,45,30,.3)' }) },
  antiSlip: { label: 'Anti-slip porcelain 300×300', size: 0.6, rough: 0.8, draw: (c, S, r) => Draw.tiles(c, S, r, { n: 2, base: [40, 8, 86], vary: 1.5, grout: '#cfcac1', gw: 2, speckle: 2600, noise: 8 }) },
  utilityTile: { label: 'Utility porcelain 300×300', size: 0.6, rough: 0.7, draw: (c, S, r) => Draw.tiles(c, S, r, { n: 2, base: [35, 6, 74], vary: 2, grout: '#a9a398', gw: 3, speckle: 900, noise: 8 }) },
  // 1200×600 stack bond; 1 mm joints in matching grout (gw 1.5 px at 512 px / 2.4 m), ±1.2 % variation, faint clouding
  stone: { label: 'Pale limestone 1200×600', size: 2.4, rough: 0.3, draw: (c, S, r) => { Draw.tiles(c, S, r, { n: 2, rect: 2, base: [40, 12, 88], vary: 2.4, grout: '#dad5cc', gw: 1.5, noise: 5 }); Draw.blotches(c, S, r, 22, '165,155,140', 0.05, 70); } },
  // engineered light oak: 5 × 190 mm planks per 0.95 m, plank length ≈ 1.9 m (texture stretched 2× along Y = N–S)
  oakWide: { label: 'Wide light oak 190 mm', size: 0.95, sizeY: 1.9, rough: 0.6, draw: (c, S, r) => Draw.longPlanks(c, S, r, { hue: 35, sat: 36, light: 75, vary: 2.6, n: 5 }) },
  cementFloor: { label: 'Microcement (matches bench)', size: 1.0, rough: 0.86, draw: (c, S, r) => Draw.cement(c, S, r, '#c9c6c0') },
  limedOak: { label: 'Limed oak, wide plank', size: 0.95, sizeY: 1.9, rough: 0.62, draw: (c, S, r) => Draw.longPlanks(c, S, r, { hue: 38, sat: 22, light: 82, vary: 2.2, n: 5, grain: 0.08, seam: 'rgba(90,75,55,.18)' }) },
  smokedOak: { label: 'Smoked oak, wide plank', size: 0.95, sizeY: 1.9, rough: 0.55, draw: (c, S, r) => Draw.longPlanks(c, S, r, { hue: 28, sat: 26, light: 44, vary: 4, n: 5, grain: 0.1, seam: 'rgba(25,15,8,.35)' }) },
  teak: { label: 'Teak, wide plank', size: 0.95, sizeY: 1.9, rough: 0.5, draw: (c, S, r) => Draw.longPlanks(c, S, r, { hue: 26, sat: 42, light: 42, vary: 5, n: 5, grain: 0.14, seam: 'rgba(30,15,5,.4)' }) },
  herringbone: { label: 'Oak herringbone', size: 0.849, rough: 0.5, draw: (c, S, r) => Draw.herringbone(c, S, r, { hue: 35, sat: 34, light: 70, vary: 6 }) },
  herringboneWalnut: { label: 'Walnut herringbone', size: 0.849, rough: 0.45, draw: (c, S, r) => Draw.herringbone(c, S, r, { hue: 24, sat: 30, light: 36, vary: 6, grain: 0.1, seam: 'rgba(15,8,4,.45)' }) },
  travertine: { label: 'Honed travertine 1200×600', size: 2.4, rough: 0.55, draw: (c, S, r) => Draw.travertine(c, S, r, { base: [36, 24, 80] }) },
  calacatta: { label: 'Calacatta marble, polished', size: 2.4, rough: 0.12, draw: (c, S, r) => Draw.marble(c, S, r, { base: '#f1eee9', vein: '140,125,105', n: 2 }) },
  terrazzo: { label: 'Terrazzo 600×600', size: 1.2, rough: 0.28, draw: (c, S, r) => Draw.terrazzo(c, S, r, { joints: 2 }) },
  polishedConcrete: { label: 'Polished concrete', size: 2.4, rough: 0.32, draw: (c, S, r) => { Draw.cement(c, S, r, '#b9b6b0'); c.fillStyle = 'rgba(90,88,84,.35)'; c.fillRect(0, 0, S, 1.2); c.fillRect(0, 0, 1.2, S); } },
  basalt: { label: 'Basalt 1200×600', size: 2.4, rough: 0.42, draw: (c, S, r) => Draw.tiles(c, S, r, { n: 2, rect: 2, base: [30, 4, 30], vary: 2, grout: '#3a3936', gw: 1.5, speckle: 5000, noise: 7 }) },
  screed: { label: 'Plain floor finish', size: 2.0, rough: 0.9, draw: (c, S, r) => { Draw.noise(c, S, r, 14, '#bdbab4'); Draw.blotches(c, S, r, 12, '120,118,112', 0.1, 80); } },
};
const FLOOR_USER_CHOICES = ['stone', 'oakWide', 'cementFloor', 'limedOak', 'smokedOak', 'teak', 'herringbone', 'herringboneWalnut', 'travertine', 'calacatta', 'terrazzo', 'polishedConcrete', 'basalt', 'lightWood', 'darkWood', 'marble', 'ceramic', 'concrete', 'vinyl', 'largeTile', 'antiSlip', 'utilityTile', 'screed'];

/** Wall finishes — greyscale textures tinted by the chosen paint colour. */
const WALL_FINISHES = {
  paint: { label: 'Matt paint', rough: 0.92 },
  plaster: { label: 'Textured plaster', size: 1.5, rough: 0.95, draw: (c, S, r) => { Draw.noise(c, S, r, 30, '#e8e8e8'); Draw.blotches(c, S, r, 30, '160,160,160', 0.18, 50); } },
  tiles: { label: 'Wall tiles 300×600', size: 0.6, rough: 0.25, draw: (c, S, r) => Draw.tiles(c, S, r, { n: 1, rect: 2, base: [0, 0, 95], vary: 2, grout: '#bdbdbd', gw: 4 }) },
  woodPanel: { label: 'Wood panelling', size: 1.2, rough: 0.6, draw: (c, S, r) => Draw.panels(c, S, r) },
  brick: { label: 'Brick feature', size: 0.9, rough: 0.9, draw: (c, S, r) => Draw.bricks(c, S, r) },
  concrete: { label: 'Off-form concrete', size: 2.0, rough: 0.85, draw: (c, S, r) => { Draw.noise(c, S, r, 24, '#cfcfcf'); Draw.blotches(c, S, r, 20, '120,120,120', 0.14, 70); } },
  limewash: { label: 'Lime wash', size: 2.0, rough: 0.96, draw: (c, S, r) => Draw.limewash(c, S, r) },
  microcement: { label: 'Microcement', size: 1.6, rough: 0.85, draw: (c, S, r) => Draw.cement(c, S, r) },
  marbleSlab: { label: 'Marble slab', size: 2.4, rough: 0.18, draw: (c, S, r) => { Draw.marble(c, S, r, { base: '#f3f1ed', vein: '135,128,120', n: 1 }); } },
  zellige: { label: 'Zellige tiles 100×100', size: 0.8, rough: 0.16, draw: (c, S, r) => Draw.zellige(c, S, r, 8) },
};
const WALL_DEFAULT = { paint: '#f2eee7', bath: '#eef1f2', kitchen: '#f4f2ee' };
const PAINT_PRESETS = ['#f2eee7', '#ffffff', '#e9e4da', '#d9d2c5', '#c9c2b6', '#b8c4c9', '#a9bfb0', '#d8c6b8', '#c4a68a', '#8fa2b5', '#6d7f8d', '#4d5a63', '#3b3f45', '#e7d7c1', '#cfdbe2', '#e3c6c2'];

/** Furniture material presets. */
const FURN_MATERIALS = {
  wood: { label: 'Wood', rough: 0.55, metal: 0, tex: 'f_wood' },
  fabric: { label: 'Fabric', rough: 0.95, metal: 0, tex: 'f_fabric' },
  leather: { label: 'Leather-like', rough: 0.42, metal: 0, tex: 'f_leather' },
  metal: { label: 'Metal', rough: 0.32, metal: 0.85, tex: 'f_metal' },
  glass: { label: 'Glass', rough: 0.05, metal: 0.1, glass: true },
  plastic: { label: 'Matte plastic', rough: 0.82, metal: 0 },
  cement: { label: 'Cement / microcement', rough: 0.86, metal: 0, tex: 'f_cement' },
  lacquer: { label: 'Matte lacquer', rough: 0.55, metal: 0 },
  aluminium: { label: 'Aluminium (bead-blasted)', rough: 0.4, metal: 0.85 },
  ceramic: { label: 'Ceramic / porcelain', rough: 0.12, metal: 0 },
  mirror: { label: 'Mirror', rough: 0.03, metal: 1, env: 2.45 }, // env × day env 0.45 ≈ 1.1 (R2.5)
  linen: { label: 'Linen', rough: 0.92, metal: 0, tex: 'f_linen', phys: { sheen: 0.4, sheenRoughness: 0.8 } },
  boucle: { label: 'Bouclé', rough: 0.98, metal: 0, tex: 'f_boucle', phys: { sheen: 0.6, sheenRoughness: 0.9 } },
  velvet: { label: 'Velvet', rough: 0.75, metal: 0, tex: 'f_linen', phys: { sheen: 1, sheenRoughness: 0.35 } },
  jute: { label: 'Jute / sisal', rough: 0.97, metal: 0, tex: 'f_jute' },
  rattan: { label: 'Rattan cane', rough: 0.7, metal: 0, tex: 'f_cane' },
  paper: { label: 'Washi paper', rough: 0.95, metal: 0, tex: 'f_linen' },
  brass: { label: 'Brushed brass', rough: 0.32, metal: 1, env: 1.6 },
  blackSteel: { label: 'Black steel', rough: 0.45, metal: 0.7 },
  marble: { label: 'Marble', rough: 0.16, metal: 0, tex: 'f_marble' },
  travertine: { label: 'Travertine', rough: 0.5, metal: 0, tex: 'f_travertine' },
  terrazzo: { label: 'Terrazzo', rough: 0.3, metal: 0, tex: 'f_terrazzo' },
  stoneDark: { label: 'Honed dark stone', rough: 0.45, metal: 0, tex: 'f_granite' },
};
/** Fixed palette (spec §1.1) — a design theme may remap any code to [preset, hex]. */
const PALETTE_DEFAULT = { M1: ['lacquer', '#f2f1ee'], M2: ['wood', '#d9c4a6'], M3: ['fabric', '#d8d5cf'], M4: ['std', '#c9ccd0', 0.35, 0.9], M5: ['aluminium', '#5e6166'], M6: ['cement', '#c9c6c0'], M7: ['std', '#ecebe7', 0.25, 0], M9: ['ceramic', '#f7f7f5'], M13: ['fabric', '#f2f0ea'], M13s: ['fabric', '#cfc3ae'] };
const COLOR_PRESETS = ['#f4f1ea', '#d9d2c4', '#b9ab95', '#8b7357', '#5d4636', '#3a2c22', '#9aa3a8', '#5f6b73', '#2f3439', '#c8ccd0', '#7c8f7a', '#3f5b66', '#b55a3c', '#d9a441', '#2f4f80', '#ffffff'];

class TextureFactory {
  constructor(renderer) { this.cache = new Map(); this.aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
  make(key, drawFn, metres = 1, seed = 7) { // metres: number or [mx, my] (non-square tiles)
    if (this.cache.has(key)) return this.cache.get(key);
    const cv = document.createElement('canvas'); cv.width = cv.height = TEX_PX;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    drawFn(ctx, TEX_PX, mulberry32(seed + key.length * 131));
    const t = new THREE.CanvasTexture(cv);
    const [mx, my] = Array.isArray(metres) ? metres : [metres, metres];
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / mx, 1 / my);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.aniso;
    this.cache.set(key, t); return t;
  }
  floor(key) { const f = FLOOR_FINISHES[key]; return this.make('floor_' + key, f.draw, [f.size, f.sizeY ?? f.size]); }
  wall(key) { const f = WALL_FINISHES[key]; return f.draw ? this.make('wall_' + key, f.draw, f.size) : null; }
  furniture(key) {
    const fn = {
      f_wood: (c, S, r) => { Draw.planks(c, S, r, { hue: 0, sat: 0, light: 92, vary: 3, n: 3, grain: 0.07, seam: 'rgba(0,0,0,.05)' }); Draw.normalize(c, S, 0.975); },
      f_fabric: (c, S, r) => { Draw.weave(c, S, r, '#f2f2f2', 0.5); Draw.normalize(c, S, 0.975); },
      f_leather: (c, S, r) => { Draw.noise(c, S, r, 22, '#e2e2e2'); Draw.blotches(c, S, r, 40, '255,255,255', 0.15, 20); },
      f_metal: (c, S, r) => Draw.brushed(c, S, r),
      f_cement: (c, S, r) => Draw.cement(c, S, r),
      f_linen: (c, S, r) => Draw.textile(c, S, r, 'linen'),
      f_boucle: (c, S, r) => Draw.textile(c, S, r, 'boucle'),
      f_jute: (c, S, r) => Draw.textile(c, S, r, 'jute'),
      f_cane: (c, S, r) => Draw.cane(c, S, r),
      f_marble: (c, S, r) => { Draw.marble(c, S, r, { base: '#f4f2ee', vein: '120,112,104', n: 0 }); Draw.normalize(c, S, 0.95); },
      f_travertine: (c, S, r) => { Draw.travertine(c, S, r, { base: [0, 0, 84], joints: false }); Draw.normalize(c, S, 0.96); },
      f_terrazzo: (c, S, r) => { Draw.terrazzo(c, S, r, { base: '#f0f0f0', chips: ['#9a9a9a', '#c4c4c4', '#6e6e6e', '#dcdcdc'], n: 900 }); Draw.normalize(c, S, 0.95); },
      f_granite: (c, S, r) => { Draw.noise(c, S, r, 30, '#d0d0d0'); for (let i = 0; i < 4000; i++) { c.fillStyle = `rgba(${r() < 0.6 ? '0,0,0' : '255,255,255'},${0.1 + r() * 0.25})`; c.fillRect(r() * S, r() * S, 1.6, 1.6); } Draw.normalize(c, S, 0.95); },
    }[key];
    return fn ? this.make(key, fn, 1) : null;
  }
  /** Data URL thumbnail for UI swatches. */
  thumb(tex) { return tex?.image?.toDataURL ? tex.image.toDataURL('image/jpeg', 0.7) : ''; }
}

class MaterialLibrary {
  constructor(tex) {
    this.tex = tex; this.cache = new Map(); this.all = new Set();
    this.wallMats = new Set(); this.archClipMats = new Set(); this.lightMats = new Set();
    this.envIntensity = 0.45; this.wallTransparent = false; this.night = false;
  }
  /** Each material may carry its own reflection multiplier (userData.envFactor), kept when the global env intensity changes. */
  _track(m) { m.envMapIntensity = this.envIntensity * (m.userData.envFactor ?? 1); this.all.add(m); return m; }
  envScaled(m, f) { m.userData.envFactor = f; m.envMapIntensity = this.envIntensity * f; return m; }
  get(key, make) { if (!this.cache.has(key)) this.cache.set(key, this._track(make())); return this.cache.get(key); }
  std(color, rough = 0.6, metal = 0, extra = {}) {
    return this.get(`std|${color}|${rough}|${metal}|${JSON.stringify(extra)}`, () => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra }));
  }
  floor(key) {
    const f = FLOOR_FINISHES[key] || FLOOR_FINISHES.largeTile;
    return this.get('floor|' + key, () => new THREE.MeshStandardMaterial({ map: this.tex.floor(key), roughness: f.rough, metalness: 0 }));
  }
  wall(finish, color) {
    const f = WALL_FINISHES[finish] || WALL_FINISHES.paint;
    return this.get(`wall|${finish}|${color}`, () => {
      const m = new THREE.MeshStandardMaterial({ color, roughness: f.rough, map: this.tex.wall(finish) });
      this.wallMats.add(m); this._applyWallMode(m); return m;
    });
  }
  wallCap() { return this.get('wallcap', () => { const m = new THREE.MeshStandardMaterial({ color: '#3c4047', roughness: 0.9 }); this.wallMats.add(m); this._applyWallMode(m); return m; }); }
  _applyWallMode(m) { m.transparent = this.wallTransparent; m.opacity = this.wallTransparent ? 0.22 : 1; m.depthWrite = !this.wallTransparent; m.needsUpdate = true; }
  setWallTransparent(on) { this.wallTransparent = on; this.wallMats.forEach((m) => this._applyWallMode(m)); }
  /** Materials for doors/windows: clipped in cutaway mode. */
  arch(key, make) { return this.get('arch|' + key, () => { const m = make(); this.archClipMats.add(m); return m; }); }
  setArchClip(planes) { this.archClipMats.forEach((m) => { m.clippingPlanes = planes; m.needsUpdate = true; }); }
  glass() { return this.arch('glass', () => new THREE.MeshStandardMaterial({ color: '#cfe3ee', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide })); }
  furniture(preset, color) {
    const p = FURN_MATERIALS[preset] || FURN_MATERIALS.wood;
    return this.get(`furn|${preset}|${color}`, () => {
      if (p.glass) return new THREE.MeshStandardMaterial({ color, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.3, depthWrite: false });
      const Ctor = p.phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
      const m = new Ctor({ color, roughness: p.rough, metalness: p.metal, map: p.tex ? this.tex.furniture(p.tex) : null });
      if (p.phys) { Object.assign(m, p.phys); m.sheenColor = new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35); }
      m.userData.preset = preset; if (p.env) m.userData.envFactor = p.env; return m;
    });
  }
  /** Palette material for a code, honouring the active design theme (design.theme: { code: [preset, hex] }). */
  pal(code) {
    const t = (this.theme && this.theme[code]) || PALETTE_DEFAULT[code];
    if (!t) return null;
    const [preset, hex, rough, metal] = t;
    return preset === 'std' ? this.std(hex, rough ?? 0.4, metal ?? 0) : this.furniture(preset, hex);
  }
  emissive(color = '#fff1d6') {
    return this.get('emissive|' + color, () => { const m = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: color, emissiveIntensity: this.night ? 2.2 : 0.25, roughness: 0.5 }); this.lightMats.add(m); return m; });
  }
  /** Backlit stretch-ceiling membrane: one shared emissive material, driven by Lighting.apply(). */
  stretch() {
    return this.get('stretch', () => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
      c.fillStyle = '#ffffff'; c.fillRect(0, 0, 256, 256);
      const g = c.createRadialGradient(128, 128, 40, 128, 128, 190); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.13)');
      c.fillStyle = g; c.fillRect(0, 0, 256, 256);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      const m = new THREE.MeshStandardMaterial({ color: '#f4f4f2', roughness: 0.95, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 1 });
      this.stretchMat = m; return m;
    });
  }
  setStretch(on, night, color, k = 1) { const m = this.stretch(); m.emissive.set(color); m.emissiveIntensity = on ? (night ? 2.8 : 1.3) * clamp(k, 0.2, 1.6) : 0.04; }
  setNight(on, lampColor) {
    this.night = on;
    this.lightMats.forEach((m) => { m.emissiveIntensity = on ? 2.2 : 0.25; if (lampColor) m.emissive.set(lampColor); });
  }
  setEnvIntensity(v) { this.envIntensity = v; this.all.forEach((m) => { m.envMapIntensity = v * (m.userData.envFactor ?? 1); }); }
}
