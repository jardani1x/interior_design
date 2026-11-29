/* =====================================================================
   10. SHOWCASE SCHEMES — 3 collections × 5 complete interiors for this flat.
   Each scheme is pure data + a short layout recipe applied to the traced
   default layout (§1), so it can be previewed, photographed, walked through
   or applied (fully, or finishes only) without touching the user's design.
   ===================================================================== */
const SHOWCASE_VERSION = 1;   // bump when schemes change → cached cover renders are re-made
const COLLECTIONS = [
  { id: 'japandi', code: 'J', name: 'Japandi & Minimalist', blurb: 'Quiet rooms built from timber, lime and paper. Fewer objects, better ones, and light that is allowed to be soft.' },
  { id: 'luxe', code: 'L', name: 'Modern Luxe & Contemporary', blurb: 'Stone, metal and deep upholstery, tailored like a good hotel suite and lit for the evening.' },
  { id: 'resort', code: 'S', name: 'Scandinavian & Resort Living', blurb: 'Bright Nordic calm and warm tropical ease, made for daylight, bare feet and long weekends.' },
];
/** Photographed views. Eye-level, level camera (verticals stay vertical) with a lens shift, like architectural photography.
    pos/look in plan metres; fov = vertical degrees at 16:10; shift = vertical lens shift (fraction of frame, − = show more floor). */
const SHOTS = {
  living: { label: 'Living', pos: [9.72, 1.28, 5.02], look: [12.2, 1.95], fov: 60, shift: -0.06 },
  media: { label: 'TV wall', pos: [11.55, 1.28, 5.05], look: [9.2, 2.15], fov: 60, shift: -0.06 },
  dining: { label: 'Dining & kitchen', pos: [10.25, 1.32, 3.2], look: [6.6, 6.4], fov: 60, shift: -0.07 },
  bedroom: { label: 'Main bedroom', pos: [2.9, 1.24, 3.42], look: [0.4, 1.25], fov: 60, shift: -0.06 },
};
const SHOT_KEYS = ['living', 'media', 'dining', 'bedroom'];
const JOINERY = ['wardrobe', 'tvConsole', 'sideboard', 'storageCabinet', 'bookshelf', 'kitchenCabinet', 'kitchenSink', 'stove', 'ovenTower', 'fridge', 'countertop', 'kitchenIsland', 'shoeCabinet', 'bathCabinet', 'dresser', 'upperCabinet'];
const WOODS = ['coffeeTable', 'dining4', 'dining6', 'sideTable', 'bedsideTable', 'studyDesk', 'bathSink'];
const UPHOLSTERY = ['sofa2', 'sofa3', 'sofaL', 'armchair', 'sofaCurve', 'bedSingle', 'bedSuperSingle', 'bedQueen', 'bedKing'];

/** Layout recipe helper: edits a list of furniture items built from the default layout. */
class LayoutKit {
  constructor(app, plan) {
    this.app = app; this.plan = plan; this.H = plan.wallHeight;
    this.items = DEFAULT_FURNITURE_SPEC.map(([t, x, z, r, ov]) => makeItem(t, x, z, r, ov || {}, this.H));
    this.feature = {};
  }
  room(it) { return this.app.arch.roomAt(it.x, it.z)?.id; }
  all(type, room) { return this.items.filter((it) => (Array.isArray(type) ? type.includes(it.type) : it.type === type) && (!room || this.room(it) === room)); }
  one(type, room) { return this.all(type, room)[0]; }
  remove(type, room) { const kill = new Set(this.all(type, room)); this.items = this.items.filter((it) => !kill.has(it)); return this; }
  set(it, patch) { if (!it) return null; Object.assign(it, patch); it.origin = { x: it.x, z: it.z, rot: it.rot, elev: it.elev, w: it.w, d: it.d, h: it.h }; return it; }
  add(type, x, z, rot, ov = {}) { const it = makeItem(type, round(x, 4), round(z, 4), rot, ov, this.H); this.items.push(it); return it; }
  paint(types, material, color) { for (const it of this.items) if (types.includes(it.type)) { it.material = material; it.color = color; } return this; }
  /* ---- shared adjustments so curtains, art and feature walls have room (applied to every scheme) ---- */
  base() {
    const L = this;
    L.set(L.one('sofa3', 'living'), { z: 2.7 }); L.set(L.one('coffeeTable', 'living'), { z: 2.7 });
    L.set(L.one('sideTable', 'living'), { z: 4.05 }); L.set(L.one('tvConsole', 'living'), { z: 2.42, w: 1.5 });
    L.set(L.one('tv', 'living'), { z: 2.42 }); L.remove('ceilingFan', 'living');
    const mb = 'mb'; L.set(L.one('bedQueen', mb), { z: 1.53 });
    const [b1, b2] = L.all('bedsideTable', mb).sort((a, b) => a.z - b.z); L.set(b1, { z: 0.47 }); L.set(b2, { z: 2.58 });
    return L;
  }
  seat(type, material, color) {
    const sofa = this.one('sofa3', 'living'); if (!sofa) return this;
    if (type === 'floatingBench') { this.items.splice(this.items.indexOf(sofa), 1, makeItem('floatingBench', 12.225, 2.7, -90, { w: 2.2, color, material }, this.H)); }
    else if (type === 'sofaCurve') {
      this.items.splice(this.items.indexOf(sofa), 1, makeItem('sofaCurve', 11.95, 2.7, -90, { color, material }, this.H));
      this.set(this.one('coffeeTable', 'living'), { x: 10.86 }); this.set(this.one('sideTable', 'living'), { z: 4.25 });
    } else { sofa.material = material; sofa.color = color; }
    return this;
  }
  /** Replace the living armchair (or add) with a lounge chair facing the coffee table. */
  lounge(material, color, variant = 'upholstered') { this.remove('armchair', 'living'); this.add('loungeChair', this.one('sofaCurve', 'living') ? 11.0 : 11.1, this.one('sofaCurve', 'living') ? 4.36 : 4.26, 180, { material, color, variant }); return this; }
  armchair(material, color) { this.paint(['armchair'], material, color); return this; }
  rug(material, color, room = 'living', w, d) {
    if (room === 'living') this.add('rug', 10.95, 2.72, 90, { w: w ?? 2.3, d: d ?? 1.75, material, color });
    else if (room === 'mb') this.add('rug', 1.78, 1.53, 90, { w: w ?? 2.4, d: d ?? 1.6, material, color });
    else if (room === 'dining') this.add('rug', 8.45, 5.0, 90, { w: w ?? 2.4, d: d ?? 1.9, material, color });
    return this;
  }
  curtains(color, variant = 'sheer', rooms = ['living', 'mb']) {
    const h = this.H - 0.02;
    if (rooms.includes('living')) this.add('curtain', 11.01, 1.5, 0, { w: 2.86, h, color, material: 'linen', variant });
    if (rooms.includes('mb')) this.add('curtain', 1.62, 0.17, 0, { w: 2.6, h, color, material: 'linen', variant });
    if (rooms.includes('br2')) this.add('curtain', 4.505, 0.17, 0, { w: 2.5, h, color, material: 'linen', variant });
    if (rooms.includes('br3')) this.add('curtain', 7.86, 0.17, 0, { w: 1.9, h, color, material: 'linen', variant });
    return this;
  }
  /** Feature cladding on the TV wall (west wall of the living room); console + TV step forward by its depth. */
  tvWall(variant, material, color) {
    this.add('featureWall', 9.13, 2.325, 90, { w: 1.73, d: 0.04, h: this.H, variant, material, color });
    this.set(this.one('tvConsole', 'living'), { x: 9.375 }); this.set(this.one('tv', 'living'), { x: 9.3 });
    this.feature.tv = variant; return this;
  }
  /** Feature cladding behind the main bed; bed + bedsides step forward by its depth. */
  bedWall(variant, material, color) {
    this.add('featureWall', 0.12, 1.53, 90, { w: 2.7, d: 0.04, h: this.H, variant, material, color });
    this.set(this.one('bedQueen', 'mb'), { x: 1.19 }); for (const b of this.all('bedsideTable', 'mb')) this.set(b, { x: 0.33 });
    this.feature.bed = variant; return this;
  }
  art(variant, room = 'living', o = {}) {
    if (room === 'living') { const bench = this.one('floatingBench', 'living'); this.add('artFrame', 12.585, 2.7, -90, { w: o.w ?? (bench ? 1.4 : 1.2), h: o.h ?? (bench ? 0.95 : 0.8), elev: o.elev ?? (bench ? 0.95 : 1.05), variant, color: o.frame ?? '#2b2a28', material: o.frameMat ?? 'wood' }); }
    else if (room === 'dining') this.add('artFrame', 8.15, 3.255, 0, { w: o.w ?? 1.1, h: o.h ?? 0.8, elev: o.elev ?? 1.25, variant, color: o.frame ?? '#2b2a28', material: o.frameMat ?? 'wood' });
    else if (room === 'mb') this.add('artFrame', 2.995, 1.53, -90, { w: o.w ?? 0.9, h: o.h ?? 0.65, elev: o.elev ?? 1.15, variant, color: o.frame ?? '#2b2a28', material: o.frameMat ?? 'wood' });
    return this;
  }
  plant(variant, material, color, spot = 'living') {
    const P = { living: [12.18, 4.78, 0.62], livingNW: [9.55, 1.85, 0.5], dining: [6.55, 3.6, 0.55], mb: [2.65, 3.45, 0.5], foyer: [10.9, 7.4, 0.5] }[spot];
    const H = { olive: 1.75, fiddle: 1.7, palm: 1.8, monstera: 1.25, snake: 1.0 }[variant];
    this.add('plant', P[0], P[1], 0, { w: P[2], d: P[2], h: H, variant, material, color }); return this;
  }
  /** Ceiling treatment per room: 'stretch' | 'cove' | 'downlights' | 'fan' | 'none'. */
  ceiling(kind, room = 'living', color = '#f4f3ef') {
    if (room === 'living') {
      if (kind === 'stretch') this.add('stretchCeiling', 10.855, 3.31, 0, { w: 2.91, d: 3.21 });
      else if (kind === 'cove') this.add('coveLight', 10.855, 3.29, 0, { w: 3.49, d: 3.72, color });
      else if (kind === 'downlights') this.add('downlights', 10.86, 3.25, 0, { w: 2.6, d: 2.9, color });
      else if (kind === 'fan') this.add('ceilingFan', 11.0, 3.1, 0, { color });
    } else if (room === 'mb') {
      this.remove('ceilingFan', 'mb');
      if (kind === 'cove') this.add('coveLight', 1.555, 2.02, 0, { w: 2.91, d: 3.69, color });
      else if (kind === 'downlights') this.add('downlights', 1.6, 2.0, 0, { w: 2.2, d: 2.4, color });
      else if (kind === 'fan') this.add('ceilingFan', 1.55, 2.0, 0, { color });
    } else if (room === 'dining') {
      if (kind === 'downlights') this.add('downlights', 7.3, 4.55, 0, { w: 1.6, d: 2.0, color });
    }
    return this;
  }
  /** Over-table pendant (replaces the default dome). */
  pendant(variant, material, color, size) {
    this.remove('pendantLight', 'dining');
    const ov = { linear: { w: 1.3, d: 0.06, h: 0.9 }, cluster: { w: 0.62, d: 0.62, h: 1.0 }, paper: { w: 0.6, d: 0.6, h: 1.0 }, globe: { w: 0.4, d: 0.4, h: 0.95 }, rattan: { w: 0.62, d: 0.62, h: 0.95 }, mini: { w: 0.22, d: 0.22, h: 0.95 } }[variant];
    const t = this.one('diningRound', 'dining') || this.one('dining6', 'dining');
    this.add('pendantDeco', t ? t.x : 8.55, t ? t.z : 5.0, variant === 'linear' ? 90 : 0, { ...ov, ...(size || {}), variant, material, color }); return this;
  }
  livingPendant(variant, material, color) { const v = { paper: { w: 0.55, d: 0.55, h: 0.82 }, rattan: { w: 0.6, d: 0.6, h: 0.8 }, globe: { w: 0.4, d: 0.4, h: 0.8 } }[variant]; this.add('pendantDeco', 10.95, 2.72, 0, { ...v, variant, material, color }); return this; }
  roundTable(material, color) {
    const t = this.one('dining6', 'dining'); if (!t) return this; const cx = 8.5, cz = 5.0;
    this.items.splice(this.items.indexOf(t), 1, makeItem('diningRound', cx, cz, 0, { w: 1.2, d: 1.2, material, color }, this.H));
    const chairs = this.all('diningChair', 'dining').concat(this.all('diningChair')).filter((v, i, a) => a.indexOf(v) === i);
    this.items = this.items.filter((it) => !chairs.includes(it));
    const P = chairs[0] ? { material: chairs[0].material, color: chairs[0].color } : {};
    for (const [x, z, r] of [[cx, cz - 0.86, 0], [cx, cz + 0.86, 180], [cx - 0.86, cz, 90], [cx + 0.86, cz, -90]]) this.add('diningChair', x, z, r, P);
    return this;
  }
  bedside(lamp, material, color, pend) {
    for (const b of this.all('bedsideTable', 'mb')) {
      if (lamp) this.add('tableLamp', b.x, b.z, 90, { elev: b.elev + b.h, variant: lamp, material, color, w: 0.28, d: 0.28, h: lamp === 'paper' ? 0.34 : 0.46 });
      if (pend) this.add('pendantDeco', b.x + 0.02, b.z, 0, { w: 0.2, d: 0.2, h: 1.0, variant: pend, material: pend === 'paper' ? 'paper' : 'brass', color: pend === 'paper' ? '#e9e1d2' : '#b8955a' });
    }
    return this;
  }
  styling(o = {}) {
    const ct = this.one('coffeeTable', 'living'); if (ct && o.coffee) this.add('decorSet', ct.x, ct.z, 90, { elev: ct.elev + ct.h, variant: o.coffee, material: 'ceramic', color: o.glaze ?? '#e4ddd1' });
    const dt = this.one('diningRound', 'dining') || this.one('dining6', 'dining'); if (dt && o.dining) this.add('decorSet', dt.x, dt.z, 90, { elev: dt.elev + dt.h, variant: o.dining, material: 'ceramic', color: o.glaze ?? '#e4ddd1' });
    const seat = this.one('floatingBench', 'living') || this.one('sofa3', 'living') || this.one('sofaCurve', 'living');
    if (seat && o.cushions) { const [mat, col] = o.cushions; const bench = seat.type === 'floatingBench', curve = seat.type === 'sofaCurve';
      this.add('cushions', bench ? 12.43 : curve ? 12.25 : 12.02, 2.7, -90, { w: bench ? 1.9 : 1.7, d: 0.3, h: 0.45, elev: 0.44, material: mat, color: col }); }
    return this;
  }
  kitchen({ upper = 'doors', splash = null, hood = true } = {}) {
    const z = 8.6 - 0.175, el = 1.5;
    if (upper) { this.add('upperCabinet', 6.68, z, 180, { w: 0.8, elev: el, variant: upper }); this.add('upperCabinet', 8.465, z, 180, { w: 0.97, elev: el, variant: upper }); }
    if (hood) this.add('upperCabinet', 7.53, z, 180, { w: 0.9, elev: el, variant: 'hood' });
    if (splash) this.add('featureWall', 7.615, 8.5925, 180, { w: 2.67, d: 0.015, h: 0.6, elev: 0.9, variant: 'slab', material: splash[0], color: splash[1] });
    return this;
  }
}

/** Build a complete design state for scheme D on the current plan (pure — does not touch the app state). */
function composeScheme(app, D) {
  const plan = app.state.plan, arch = app.arch, L = new LayoutKit(app, plan).base();
  D.build(L);
  const J = D.joinery, U = D.upholstery, W = D.wood;
  if (J) L.paint(JOINERY, J[0], J[1]);
  if (W) L.paint(WOODS.filter((t) => !(D.keep || []).includes(t)), W[0], W[1]);
  if (U) L.paint(UPHOLSTERY.filter((t) => !(D.keep || []).includes(t)), U[0], U[1]);
  if (D.chairs) L.paint(['diningChair'], D.chairs[0], D.chairs[1]);
  for (const [types, m, c] of D.paints || []) L.paint(types, m, c);
  const floors = {}; for (const r of plan.rooms) { if (r.external) continue; const f = D.floors[r.type] ?? D.floors.default; if (f && f !== r.floor) floors[r.id] = f; }
  const walls = {};
  for (const w of plan.walls) for (const s of [1, -1]) {
    const r = arch.sideRoom(w, s); if (!r || r.external) continue;
    const v = D.walls[r.id] || D.walls[r.type] || (['bath', 'utility', 'shelter'].includes(r.type) ? null : D.walls.default); if (v) (walls[w.id] ||= {})[s > 0 ? 'pos' : 'neg'] = { finish: v[0], color: v[1] };
  }
  const mood = MOODS[D.mood];
  return { furniture: L.items, floors, walls, doors: {}, lighting: { ...defaultLighting(), ...mood.lighting }, theme: clone(D.theme), style: 'showcase:' + D.id };
}
/** Lighting moods: live-view settings + ray-traced sky / exposure / lamp levels. */
const MOODS = {
  day: { label: 'Soft daylight', lighting: { mode: 'day', preset: 'neutral', time: 11, ceilingLights: true, dayLights: true, indoor: 0.6 }, sky: 'day', exposure: 1.0, lamps: 0.35 },
  golden: { label: 'Late afternoon', lighting: { mode: 'day', preset: 'warm', time: 17.6, ceilingLights: true, dayLights: true, indoor: 0.8 }, sky: 'golden', exposure: 1.05, lamps: 0.55 },
  dusk: { label: 'Blue hour, lamps on', lighting: { mode: 'night', preset: 'warm', time: 19, ceilingLights: true, dayLights: true, indoor: 1 }, sky: 'dusk', exposure: 1.0, lamps: 3.0 },
};

/* ---------------------------------------------------------------------------------------------
   The 15 schemes. Every scheme: floors per room type, walls per room type ([finish, colour]),
   theme (fixed palette codes → [preset, hex]), joinery / wood / upholstery primaries, a layout
   recipe, a material board and the designer's notes.
   --------------------------------------------------------------------------------------------- */
const DESIGNS = [
  /* ===================== JAPANDI & MINIMALIST ===================== */
  {
    id: 'hinoki', cover: 'living', col: 'japandi', no: 'J/01', name: 'Hinoki Light', mood: 'day',
    tagline: 'Pale timber, washi light, nothing extra.',
    statement: 'A home that smells of timber. Pale ash runs from the front door to the bedrooms, the walls are hand-brushed lime, and light arrives through linen and washi paper. Every surface is tactile, nothing is shiny, and storage disappears into timber walls.',
    rooms: { Living: 'Linen sofa, oak slats behind the TV, olive tree, jute rug.', 'Dining & kitchen': 'Pale-ash joinery, honed white stone, washi lantern over the table.', 'Main bedroom': 'Backlit shoji wall behind the bed, washi orb lamps.' },
    board: [['#e9e3d8', 'Lime wash, rice white'], ['#d6c2a0', 'Pale ash veneer'], ['#d9d0c1', 'Oat linen'], ['#cdb28c', 'White oak'], ['#e7e2d8', 'Honed white stone'], ['#2b2a28', 'Sumi black steel']],
    floors: { default: 'limedOak', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['limewash', '#ede7dc'], kitchen: ['limewash', '#eee9df'], bath: ['tiles', '#e6dfd3'] },
    theme: { M1: ['wood', '#d6c2a0'], M2: ['wood', '#cdb28c'], M3: ['linen', '#d9d0c1'], M4: ['blackSteel', '#2b2a28'], M5: ['blackSteel', '#33312e'], M7: ['std', '#e7e2d8', 0.45, 0], M13: ['linen', '#efeae0'], M13s: ['linen', '#c9b99c'] },
    joinery: ['wood', '#d6c2a0'], wood: ['wood', '#cdb28c'], upholstery: ['linen', '#d6ccbb'], chairs: ['linen', '#cfc4b0'],
    build: (L) => L.seat('sofa3').lounge('linen', '#cfc4b0', 'upholstered').rug('jute', '#cdbfa6').curtains('#f1ece2').tvWall('slats', 'wood', '#cdb28c')
      .bedWall('shoji', 'wood', '#cdb28c').plant('olive', 'ceramic', '#b79a7c').pendant('paper', 'paper', '#e9e1d2')
      .bedside('paper', 'wood', '#cdb28c').art('ink', 'dining', { frame: '#cdb28c' }).styling({ coffee: 'vase', dining: 'ceramics', glaze: '#d8cfc0', cushions: ['linen', '#bfb29a'] })
      .kitchen({ upper: 'shelf', splash: ['travertine', '#ece6db'] }).ceiling('none', 'mb'),
  },
  {
    id: 'sumi', cover: 'living', col: 'japandi', no: 'J/02', name: 'Sumi Ink', mood: 'dusk',
    tagline: 'Charcoal joinery, smoked oak, lantern glow.',
    statement: 'The darker side of Japandi. Matte sumi-black joinery and smoked oak floors set off warm lime walls and taupe linen. At dusk the rooms close in: a hidden cove washes the living ceiling, paper lanterns glow over the table, and a slatted wall turns the bed into a sanctuary.',
    rooms: { Living: 'Taupe linen sofa, smoked-oak slats, hidden cove light.', 'Dining & kitchen': 'Sumi-black fronts, dark honed stone, washi lantern.', 'Main bedroom': 'Smoked-oak slatted headboard wall, ceramic lamps.' },
    board: [['#e4ded3', 'Lime wash, warm white'], ['#2e2d2b', 'Sumi matte lacquer'], ['#5c4636', 'Smoked oak'], ['#b9ad99', 'Taupe linen'], ['#3d3b38', 'Honed basalt'], ['#e9e1d2', 'Washi paper']],
    floors: { default: 'smokedOak', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['limewash', '#e6e0d5'], kitchen: ['limewash', '#e8e3d9'], bath: ['tiles', '#d9d4cb'] },
    theme: { M1: ['lacquer', '#2e2d2b'], M2: ['wood', '#8a6a50'], M3: ['linen', '#b9ad99'], M4: ['blackSteel', '#232220'], M5: ['blackSteel', '#2a2928'], M7: ['stoneDark', '#4a4744'], M13: ['linen', '#ece6db'], M13s: ['linen', '#8f8577'] },
    joinery: ['lacquer', '#2e2d2b'], wood: ['wood', '#8a6a50'], upholstery: ['linen', '#b9ad99'], chairs: ['linen', '#a89c88'],
    build: (L) => L.seat('sofa3').lounge('linen', '#a89c88', 'upholstered').rug('fabric', '#57524c').curtains('#ece6da').tvWall('slats', 'wood', '#5c4636')
      .bedWall('slats', 'wood', '#5c4636').plant('snake', 'ceramic', '#2f2d2b', 'living').pendant('paper', 'paper', '#e9e1d2', { w: 0.7, d: 0.7 }).ceiling('cove', 'living')
      .bedside('ceramic', 'ceramic', '#3a3836').art('ink', 'living').styling({ coffee: 'vase', dining: 'ceramics', glaze: '#3d3a37', cushions: ['linen', '#8f8577'] })
      .kitchen({ upper: 'doors', splash: ['stoneDark', '#4a4744'] }).ceiling('none', 'mb'),
  },
  {
    id: 'kyoto', cover: 'living', col: 'japandi', no: 'J/03', name: 'Kyoto Stone', mood: 'day',
    tagline: 'Microcement ground, oak above, moss accents.',
    statement: 'One continuous microcement floor runs from the foyer through living, dining and kitchen, a stone courtyard brought indoors. The cement bench grows out of the wall, oak slats frame the TV, and moss-green cushions recall a garden. Bedrooms change to warm oak underfoot.',
    rooms: { Living: 'Floating cement bench, oak slats, moss linen, olive tree.', 'Dining & kitchen': 'Oak veneer fronts, cement worktops, washi lantern.', 'Main bedroom': 'Oak floor, backlit shoji wall, paper lamps.' },
    board: [['#c9c6c0', 'Microcement'], ['#c9ae88', 'Oak veneer'], ['#c4bba9', 'Stone linen'], ['#7d8466', 'Moss linen'], ['#dcd5ca', 'Lime wash, stone'], ['#33312e', 'Black steel']],
    floors: { default: 'cementFloor', bedroom: 'oakWide', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['limewash', '#e1dacf'], bedroom: ['limewash', '#e6e0d6'], bath: ['microcement', '#d3cfc8'] },
    theme: { M1: ['wood', '#c9ae88'], M2: ['wood', '#c9ae88'], M3: ['linen', '#c4bba9'], M4: ['blackSteel', '#33312e'], M5: ['blackSteel', '#33312e'], M7: ['cement', '#bdb8b0'], M13: ['linen', '#eeeae2'], M13s: ['linen', '#7d8466'] },
    joinery: ['wood', '#c9ae88'], wood: ['wood', '#c9ae88'], upholstery: ['linen', '#c4bba9'], chairs: ['linen', '#c4bba9'],
    build: (L) => L.seat('floatingBench', 'cement', '#c9c6c0').armchair('linen', '#c4bba9').rug('fabric', '#e2dccf').curtains('#efebe3').tvWall('slats', 'wood', '#c9ae88')
      .bedWall('shoji', 'wood', '#c9ae88').plant('olive', 'cement', '#b9b4ab').pendant('paper', 'paper', '#e9e1d2').bedside('paper', 'wood', '#c9ae88')
      .art('ink', 'living').styling({ coffee: 'books', dining: 'vase', glaze: '#c9c2b6', cushions: ['linen', '#7d8466'] }).kitchen({ upper: 'shelf', splash: ['cement', '#bdb8b0'] }).ceiling('none', 'mb'),
  },
  {
    id: 'quietwhite', cover: 'living', col: 'japandi', no: 'J/04', name: 'Quiet White', mood: 'day',
    tagline: 'The gallery-white original: limestone, lacquer, light.',
    statement: 'The Apple-inspired base of this home, edited to the minimum. Pale limestone, matte white handle-less joinery with 3 mm shadow gaps, and a backlit stretch ceiling that makes the living room glow like a lightbox. One sculptural plant and one artwork are allowed; everything else hides behind white.',
    rooms: { Living: 'Floating cement bench, backlit stretch ceiling, fiddle-leaf fig.', 'Dining & kitchen': 'White lacquer, white quartz, opal globe pendant.', 'Main bedroom': 'Wide light oak, linen, opal mushroom lamps.' },
    board: [['#f5f5f2', 'Gallery white'], ['#f2f1ee', 'Matte white lacquer'], ['#e2ddd3', 'Pale limestone'], ['#d9c4a6', 'Light oak'], ['#c9c6c0', 'Microcement'], ['#c9ccd0', 'Bead-blasted aluminium']],
    floors: { default: 'stone', bedroom: 'oakWide', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#f5f5f2'], bath: ['tiles', '#f3f3f1'] },
    theme: {}, joinery: ['lacquer', '#f2f1ee'], wood: ['wood', '#d9c4a6'], upholstery: ['fabric', '#d8d5cf'], chairs: ['fabric', '#d8d5cf'],
    build: (L) => L.seat('floatingBench', 'cement', '#c9c6c0').armchair('fabric', '#d8d5cf').curtains('#f4f2ed').ceiling('stretch', 'living').plant('fiddle', 'ceramic', '#f0eee9')
      .art('soft', 'living', { frame: '#f2f1ee', frameMat: 'lacquer' }).pendant('globe', 'aluminium', '#c9ccd0').bedside('mushroom', 'aluminium', '#c9ccd0')
      .styling({ coffee: 'ceramics', glaze: '#f0eee9', cushions: ['fabric', '#e8e5df'] }).kitchen({ upper: 'doors', splash: ['lacquer', '#f2f1ee'] }),
  },
  {
    id: 'wabi', cover: 'dining', col: 'japandi', no: 'J/05', name: 'Wabi Clay', mood: 'golden',
    tagline: 'Clay lime walls, walnut, travertine, rust linen.',
    statement: 'Wabi-sabi warmth for the late afternoon. Clay-tinted lime walls and honed travertine floors frame walnut joinery and oat linen with rust accents. Earthy art, an olive tree in terracotta and a rattan dome give the light something soft to land on.',
    rooms: { Living: 'Oat linen sofa, rust cushions, earth-arch artwork, terracotta pot.', 'Dining & kitchen': 'Walnut fronts, travertine worktop, rattan dome.', 'Main bedroom': 'Walnut slats, clay lime, ceramic lamps.' },
    board: [['#d9c6b0', 'Clay lime wash'], ['#7b5a43', 'Walnut veneer'], ['#d9cdb9', 'Honed travertine'], ['#cbbca6', 'Oat linen'], ['#a0603f', 'Rust linen'], ['#6e5a45', 'Aged bronze']],
    floors: { default: 'travertine', bedroom: 'oakWide', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['limewash', '#dccbb6'], kitchen: ['limewash', '#e2d5c4'], bedroom: ['limewash', '#e0cfbb'], bath: ['zellige', '#e4d6c3'] },
    theme: { M1: ['wood', '#7b5a43'], M2: ['wood', '#7b5a43'], M3: ['linen', '#cbbca6'], M4: ['metal', '#6e5a45'], M5: ['blackSteel', '#4a3c30'], M7: ['travertine', '#e3d6c3'], M13: ['linen', '#efe7da'], M13s: ['linen', '#a0603f'] },
    joinery: ['wood', '#7b5a43'], wood: ['wood', '#7b5a43'], upholstery: ['linen', '#cbbca6'], chairs: ['linen', '#b9a48a'],
    build: (L) => L.seat('sofa3').lounge('linen', '#a0603f', 'upholstered').rug('fabric', '#c9b49a').curtains('#efe6d8').bedWall('slats', 'wood', '#7b5a43')
      .plant('olive', 'ceramic', '#b4643e').pendant('rattan', 'rattan', '#c9a87a').bedside('ceramic', 'ceramic', '#b98a6a').art('earth', 'living')
      .styling({ coffee: 'ceramics', dining: 'vase', glaze: '#b98a6a', cushions: ['linen', '#a0603f'] }).kitchen({ upper: 'shelf', splash: ['travertine', '#e3d6c3'] }).ceiling('none', 'mb'),
  },
  /* ===================== MODERN LUXE & CONTEMPORARY ===================== */
  {
    id: 'calacatta', cover: 'media', col: 'luxe', no: 'L/01', name: 'Calacatta Noir', mood: 'dusk',
    tagline: 'Polished marble, piano black, emerald velvet, brass.',
    statement: 'Evening glamour, done with restraint. Polished Calacatta floors and a book-matched marble TV wall carry a curved emerald velvet sofa. Black lacquer and walnut joinery is trimmed in brushed brass, and a linear brass pendant draws the line of the table. Lit by downlights and a hidden cove after dark.',
    rooms: { Living: 'Curved emerald velvet sofa, marble feature wall, cove + downlights.', 'Dining & kitchen': 'Marble pedestal table, black lacquer, linear brass pendant.', 'Main bedroom': 'Walnut herringbone, black fluted headboard wall, brass pendants.' },
    board: [['#efece7', 'Calacatta, polished'], ['#1c1c1d', 'Piano-black lacquer'], ['#2f4a3e', 'Emerald velvet'], ['#5b3f2c', 'Walnut'], ['#b8955a', 'Brushed brass'], ['#e9e6e1', 'Soft white']],
    floors: { default: 'calacatta', bedroom: 'herringboneWalnut', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#e9e6e1'], bedroom: ['paint', '#dcd6ce'], bath: ['marbleSlab', '#f3f1ed'] },
    theme: { M1: ['lacquer', '#1c1c1d'], M2: ['wood', '#5b3f2c'], M3: ['velvet', '#2f4a3e'], M4: ['brass', '#b8955a'], M5: ['blackSteel', '#2a2a2a'], M7: ['marble', '#efebe5'], M13: ['linen', '#f2efe9'], M13s: ['velvet', '#2f4a3e'] },
    joinery: ['lacquer', '#1c1c1d'], wood: ['wood', '#5b3f2c'], upholstery: ['velvet', '#2f4a3e'], chairs: ['velvet', '#2f4a3e'],
    keep: ['bedQueen'], paints: [[['bedQueen'], 'velvet', '#3a3a3c']],
    build: (L) => L.seat('sofaCurve', 'velvet', '#2f4a3e').lounge('leather', '#7a4b30', 'upholstered').rug('fabric', '#cfc8bd').curtains('#e9e4da', 'panels').tvWall('slab', 'marble', '#efebe5')
      .bedWall('fluted', 'lacquer', '#232323').roundTable('marble', '#efebe5').pendant('linear', 'brass', '#b8955a', { w: 0.9 }).plant('fiddle', 'lacquer', '#1c1c1d')
      .ceiling('cove', 'living').ceiling('downlights', 'dining').bedside(null, null, null, 'mini').art('gold', 'dining', { frame: '#b8955a', frameMat: 'brass' })
      .styling({ coffee: 'books', dining: 'vase', glaze: '#1c1c1d', cushions: ['velvet', '#b8955a'] }).kitchen({ upper: 'doors', splash: ['marble', '#efebe5'] }).ceiling('none', 'mb'),
  },
  {
    id: 'champagne', cover: 'living', col: 'luxe', no: 'L/02', name: 'Champagne Hour', mood: 'dusk',
    tagline: 'Greige lacquer, bouclé, herringbone, travertine.',
    statement: 'Soft-spoken luxury in champagne tones. Oak herringbone is laid throughout, the walls are warm greige, and the joinery is a satin champagne lacquer. An ivory bouclé curved sofa faces a fluted feature wall. Travertine pieces and a globe cluster catch the warm evening light.',
    rooms: { Living: 'Ivory bouclé curved sofa, fluted greige wall, cove light.', 'Dining & kitchen': 'Travertine pedestal table, globe cluster, marble splashback.', 'Main bedroom': 'Herringbone, fluted headboard wall, mushroom lamps.' },
    board: [['#e2dbd0', 'Warm greige'], ['#cbbfae', 'Champagne lacquer'], ['#e8e1d5', 'Ivory bouclé'], ['#c4a27a', 'Oak herringbone'], ['#e3d6c3', 'Travertine'], ['#c8b08a', 'Champagne bronze']],
    floors: { default: 'herringbone', kitchen: 'travertine', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#e2dbd0'], bath: ['marbleSlab', '#efe9e0'] },
    theme: { M1: ['lacquer', '#cbbfae'], M2: ['wood', '#c4a27a'], M3: ['boucle', '#e8e1d5'], M4: ['brass', '#c8b08a'], M5: ['metal', '#8c7b66'], M7: ['marble', '#efeae2'], M13: ['linen', '#f1ece3'], M13s: ['boucle', '#d8cbb6'] },
    joinery: ['lacquer', '#cbbfae'], wood: ['wood', '#c4a27a'], upholstery: ['boucle', '#e8e1d5'], chairs: ['boucle', '#e3dacb'],
    build: (L) => L.seat('sofaCurve', 'boucle', '#e7e0d3').lounge('boucle', '#d8cbb6', 'upholstered').rug('fabric', '#ddd4c6').curtains('#efe9df', 'panels').tvWall('fluted', 'lacquer', '#d8cdbd')
      .bedWall('fluted', 'lacquer', '#d8cdbd').roundTable('travertine', '#e3d6c3').pendant('cluster', 'brass', '#c8b08a').plant('olive', 'travertine', '#e3d6c3')
      .ceiling('cove', 'living').bedside('mushroom', 'brass', '#c8b08a').art('soft', 'living', { frame: '#c8b08a', frameMat: 'brass' })
      .styling({ coffee: 'ceramics', dining: 'vase', glaze: '#e9e2d6', cushions: ['velvet', '#c2a88a'] }).kitchen({ upper: 'doors', splash: ['marble', '#efeae2'] }).ceiling('none', 'mb'),
  },
  {
    id: 'graphite', cover: 'living', col: 'luxe', no: 'L/03', name: 'Graphite Gallery', mood: 'day',
    tagline: 'Polished concrete, graphite, cognac leather, big art.',
    statement: 'A contemporary gallery to live in. Polished concrete floors, crisp white walls and graphite joinery leave space for a large monochrome canvas. A charcoal wool sofa and a cognac leather lounge chair add warmth. Downlights put the light exactly where it is needed.',
    rooms: { Living: 'Charcoal wool sofa, cognac lounge chair, graphite microcement TV wall.', 'Dining & kitchen': 'Graphite fronts, black granite, opal globe.', 'Main bedroom': 'Light oak, graphite slats, black mini pendants.' },
    board: [['#ecebe8', 'Gallery white'], ['#3b3d40', 'Graphite lacquer'], ['#b8b5af', 'Polished concrete'], ['#6f7275', 'Charcoal wool'], ['#8a5a3a', 'Cognac leather'], ['#2f3032', 'Honed black granite']],
    floors: { default: 'polishedConcrete', bedroom: 'oakWide', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#ecebe8'], bath: ['microcement', '#cfcdca'] },
    theme: { M1: ['lacquer', '#3b3d40'], M2: ['wood', '#c8ad86'], M3: ['fabric', '#6f7275'], M4: ['blackSteel', '#262728'], M5: ['blackSteel', '#2b2c2e'], M7: ['stoneDark', '#3a3b3d'], M13: ['linen', '#f1f0ec'], M13s: ['fabric', '#6f7275'] },
    joinery: ['lacquer', '#3b3d40'], wood: ['wood', '#c8ad86'], upholstery: ['fabric', '#6f7275'], chairs: ['leather', '#8a5a3a'],
    build: (L) => L.seat('sofa3').lounge('leather', '#8a5a3a', 'upholstered').rug('fabric', '#a9a7a3').curtains('#f1f0ec').tvWall('slab', 'cement', '#55575a')
      .bedWall('slats', 'wood', '#3b3d40').plant('fiddle', 'cement', '#9c9a96').pendant('globe', 'blackSteel', '#262728').ceiling('downlights', 'living').bedside(null, null, null, 'mini')
      .art('mono', 'living', { w: 1.5, h: 1.0, elev: 0.95 }).styling({ coffee: 'books', dining: 'vase', glaze: '#2f3032', cushions: ['fabric', '#b9b7b2'] }).kitchen({ upper: 'doors', splash: ['stoneDark', '#3a3b3d'] }).ceiling('downlights', 'mb'),
  },
  {
    id: 'ivory', cover: 'bedroom', col: 'luxe', no: 'L/04', name: 'Ivory Suite', mood: 'dusk',
    tagline: 'Hotel-suite calm in ivory, travertine and nickel.',
    statement: 'The feeling of a five-star suite after turndown. Cream travertine floors, ivory walls and lacquer, an ivory bouclé curved sofa and full-height sheer curtains. Marble lines the bathrooms. Cove and downlights layer a warm glow, and brushed nickel stays cool against all that cream.',
    rooms: { Living: 'Ivory bouclé curved sofa, sheer + linen drapes, cove + downlights.', 'Dining & kitchen': 'Oak table, ivory bouclé chairs, nickel linear pendant.', 'Main bedroom': 'Pale herringbone, ivory fluted wall, cove light.' },
    board: [['#efe9df', 'Ivory'], ['#ece5d8', 'Ivory lacquer'], ['#e3d6c3', 'Cream travertine'], ['#efe9de', 'Ivory bouclé'], ['#cbb08a', 'Pale oak'], ['#b9bcbf', 'Brushed nickel']],
    floors: { default: 'travertine', bedroom: 'herringbone', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#efe9df'], bath: ['marbleSlab', '#f1ede7'] },
    theme: { M1: ['lacquer', '#ece5d8'], M2: ['wood', '#cbb08a'], M3: ['boucle', '#efe9de'], M4: ['aluminium', '#b9bcbf'], M5: ['aluminium', '#8d8a85'], M7: ['marble', '#f0ece6'], M13: ['linen', '#f5f2ec'], M13s: ['linen', '#d8c8ae'] },
    joinery: ['lacquer', '#ece5d8'], wood: ['wood', '#cbb08a'], upholstery: ['boucle', '#efe9de'], chairs: ['boucle', '#ebe4d8'],
    build: (L) => L.seat('sofaCurve', 'boucle', '#efe9de').lounge('boucle', '#e3dacb', 'upholstered').rug('fabric', '#e6dfd3').curtains('#f3eee6', 'panels').tvWall('fluted', 'lacquer', '#e8e0d2')
      .bedWall('fluted', 'lacquer', '#e8e0d2').pendant('linear', 'aluminium', '#b9bcbf').plant('palm', 'travertine', '#e3d6c3').ceiling('cove', 'living').ceiling('downlights', 'dining')
      .bedside('ceramic', 'ceramic', '#ece5d8').art('soft', 'dining', { frame: '#b9bcbf', frameMat: 'aluminium' }).styling({ coffee: 'ceramics', dining: 'vase', glaze: '#efe9df', cushions: ['linen', '#d8c8ae'] })
      .kitchen({ upper: 'doors', splash: ['marble', '#f0ece6'] }).ceiling('cove', 'mb'),
  },
  {
    id: 'midnight', cover: 'media', col: 'luxe', no: 'L/05', name: 'Midnight Walnut', mood: 'dusk',
    tagline: 'Walnut, navy velvet, basalt and brass.',
    statement: 'A moody, enveloping evening home. Walnut slats wrap the TV wall and the bedhead, the herringbone is dark walnut, and the kitchen sits on basalt. A deep navy velvet sofa and a cognac lounge chair gather around a midnight-blue canvas. Brass gives the light somewhere to shine.',
    rooms: { Living: 'Navy velvet sofa, walnut slats, cove glow, midnight canvas.', 'Dining & kitchen': 'Walnut fronts, basalt floor, linear brass pendant.', 'Main bedroom': 'Walnut herringbone, walnut slats, brass mini pendants.' },
    board: [['#d8d2c8', 'Stone grey'], ['#5a3d2b', 'Walnut veneer'], ['#243246', 'Midnight velvet'], ['#2f2e2d', 'Basalt'], ['#b8955a', 'Brushed brass'], ['#8a5a3a', 'Cognac leather']],
    floors: { default: 'herringboneWalnut', kitchen: 'basalt', circulation: 'basalt', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#d8d2c8'], bath: ['microcement', '#bdb7ae'] },
    theme: { M1: ['wood', '#5a3d2b'], M2: ['wood', '#5a3d2b'], M3: ['velvet', '#243246'], M4: ['brass', '#b8955a'], M5: ['blackSteel', '#1f1f20'], M7: ['stoneDark', '#2f2e2d'], M13: ['linen', '#efebe4'], M13s: ['velvet', '#243246'] },
    joinery: ['wood', '#5a3d2b'], wood: ['wood', '#5a3d2b'], upholstery: ['velvet', '#243246'], chairs: ['leather', '#8a5a3a'],
    build: (L) => L.seat('sofa3').lounge('leather', '#8a5a3a', 'upholstered').rug('fabric', '#8c8073').curtains('#e6e0d6', 'panels').tvWall('slats', 'wood', '#5a3d2b')
      .bedWall('slats', 'wood', '#5a3d2b').pendant('linear', 'brass', '#b8955a').plant('snake', 'ceramic', '#1f1f20').ceiling('cove', 'living').bedside(null, null, null, 'mini')
      .art('blue', 'dining', { frame: '#b8955a', frameMat: 'brass' }).styling({ coffee: 'books', dining: 'vase', glaze: '#243246', cushions: ['velvet', '#b8955a'] }).kitchen({ upper: 'doors', splash: ['stoneDark', '#2f2e2d'] }).ceiling('downlights', 'mb'),
  },
  /* ===================== SCANDINAVIAN & RESORT LIVING ===================== */
  {
    id: 'nordic', cover: 'living', col: 'resort', no: 'S/01', name: 'Nordic Morning', mood: 'day',
    tagline: 'White walls, limed oak, soft grey wool.',
    statement: 'Classic Scandinavian clarity. Very pale limed-oak floors run everywhere, the walls and joinery are clean white, and soft grey wool and cream sheepskin tones keep it cosy. Opal globes, a single line drawing and a fiddle-leaf fig, with thin black lines for definition.',
    rooms: { Living: 'Light grey wool sofa, oak lounge chair, line drawing.', 'Dining & kitchen': 'White fronts, white quartz, opal globe, oak table.', 'Main bedroom': 'Limed oak, white linen, opal mushroom lamps.' },
    board: [['#f4f3ef', 'Clean white'], ['#e0cfb2', 'Limed oak'], ['#c4c3bf', 'Pale grey wool'], ['#e9e4da', 'Cream wool'], ['#f1f0ec', 'White quartz'], ['#2e2e2e', 'Black steel']],
    floors: { default: 'limedOak', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#f4f3ef'], bath: ['tiles', '#f2f2f0'] },
    theme: { M1: ['lacquer', '#f3f2ee'], M2: ['wood', '#e0cfb2'], M3: ['fabric', '#c4c3bf'], M4: ['blackSteel', '#2e2e2e'], M5: ['blackSteel', '#3a3a3a'], M7: ['std', '#f1f0ec', 0.25, 0], M13: ['linen', '#f6f5f1'], M13s: ['fabric', '#bdbcb7'] },
    joinery: ['lacquer', '#f3f2ee'], wood: ['wood', '#e0cfb2'], upholstery: ['fabric', '#c4c3bf'], chairs: ['wood', '#e0cfb2'],
    build: (L) => L.seat('sofa3').lounge('fabric', '#e8e4dc', 'upholstered').rug('fabric', '#e9e4da').curtains('#f6f5f1').plant('fiddle', 'ceramic', '#f1efea')
      .pendant('globe', 'blackSteel', '#2e2e2e').livingPendant('globe', 'blackSteel', '#2e2e2e').bedside('mushroom', 'ceramic', '#f1efea').art('line', 'living', { frame: '#e0cfb2' })
      .styling({ coffee: 'books', dining: 'ceramics', glaze: '#f1efea', cushions: ['fabric', '#9fa3a6'] }).kitchen({ upper: 'doors', splash: ['lacquer', '#f1f0ec'] }).ceiling('none', 'mb'),
  },
  {
    id: 'fjord', cover: 'dining', col: 'resort', no: 'S/02', name: 'Fjord Sage', mood: 'day',
    tagline: 'Sage joinery, terrazzo, oak and oatmeal linen.',
    statement: 'Nordic calm with colour. Sage-green joinery runs from kitchen to wardrobes, the dining and kitchen floor is speckled terrazzo, and oak and oatmeal linen keep it warm. Brass in small doses, botanical prints and a monstera.',
    rooms: { Living: 'Oatmeal linen sofa, sage cushions, monstera, botanical print.', 'Dining & kitchen': 'Sage fronts, terrazzo floor and worktop, opal globe.', 'Main bedroom': 'Wide oak, sage wardrobes, ceramic lamps.' },
    board: [['#a3ad99', 'Sage lacquer'], ['#ecebe4', 'Terrazzo'], ['#d4bc98', 'Natural oak'], ['#d3cbbb', 'Oatmeal linen'], ['#eeece6', 'Soft white'], ['#b59c6d', 'Muted brass']],
    floors: { default: 'oakWide', dining: 'terrazzo', kitchen: 'terrazzo', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#eeece6'], bath: ['zellige', '#dfe4da'] },
    theme: { M1: ['lacquer', '#a3ad99'], M2: ['wood', '#d4bc98'], M3: ['linen', '#d3cbbb'], M4: ['brass', '#b59c6d'], M5: ['metal', '#6e7468'], M7: ['terrazzo', '#ecebe4'], M13: ['linen', '#f2f0ea'], M13s: ['linen', '#a3ad99'] },
    joinery: ['lacquer', '#a3ad99'], wood: ['wood', '#d4bc98'], upholstery: ['linen', '#d3cbbb'], chairs: ['wood', '#d4bc98'],
    build: (L) => L.seat('sofa3').lounge('linen', '#a3ad99', 'upholstered').rug('fabric', '#d9d6cb').curtains('#f2f0ea').plant('monstera', 'ceramic', '#e9e5dc', 'living')
      .pendant('globe', 'brass', '#b59c6d').bedside('ceramic', 'ceramic', '#a3ad99').art('botanical', 'living', { frame: '#d4bc98' })
      .styling({ coffee: 'vase', dining: 'ceramics', glaze: '#e9e5dc', cushions: ['linen', '#8e9a85'] }).kitchen({ upper: 'shelf', splash: ['terrazzo', '#ecebe4'] }).ceiling('none', 'mb'),
  },
  {
    id: 'bali', cover: 'living', col: 'resort', no: 'S/03', name: 'Bali Teak', mood: 'golden',
    tagline: 'Teak, rattan, travertine and sand linen.',
    statement: 'Resort living, the Indonesian way. Teak joinery and furniture sit on honed travertine, the walls are sand-washed lime, and natural linen fills the soft furnishings. Rattan domes and a cane-backed lounge chair filter the golden hour, and a kentia palm reaches for the ceiling.',
    rooms: { Living: 'Natural linen sofa, cane lounge chair, kentia palm, jute rug, teak fan.', 'Dining & kitchen': 'Teak fronts, travertine worktop, rattan dome.', 'Main bedroom': 'Teak floor, teak slats, washi lamps.' },
    board: [['#e3d7c4', 'Sand lime wash'], ['#8f603d', 'Teak'], ['#e5dccb', 'Natural linen'], ['#c9a87a', 'Rattan cane'], ['#d9cdb9', 'Honed travertine'], ['#9c8256', 'Aged brass']],
    floors: { default: 'travertine', bedroom: 'teak', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['limewash', '#e3d7c4'], bath: ['zellige', '#e6dccb'] },
    theme: { M1: ['wood', '#8f603d'], M2: ['wood', '#8f603d'], M3: ['linen', '#e5dccb'], M4: ['brass', '#9c8256'], M5: ['blackSteel', '#4b3a2c'], M7: ['travertine', '#e3d6c3'], M13: ['linen', '#f3eee4'], M13s: ['linen', '#c8b38f'] },
    joinery: ['wood', '#8f603d'], wood: ['wood', '#8f603d'], upholstery: ['linen', '#e5dccb'], chairs: ['rattan', '#c9a87a'],
    build: (L) => L.seat('sofa3').lounge('linen', '#e5dccb', 'cane').rug('jute', '#c9b48f').curtains('#f1eadc').bedWall('slats', 'wood', '#8f603d')
      .plant('palm', 'ceramic', '#cdbfa8').pendant('rattan', 'rattan', '#c9a87a').ceiling('fan', 'living', '#8f603d').bedside('paper', 'wood', '#8f603d').art('earth', 'dining', { frame: '#8f603d' })
      .styling({ coffee: 'vase', dining: 'ceramics', glaze: '#cdbfa8', cushions: ['linen', '#c8b38f'] }).kitchen({ upper: 'shelf', splash: ['travertine', '#e3d6c3'] }).ceiling('fan', 'mb', '#8f603d'),
  },
  {
    id: 'coastal', cover: 'living', col: 'resort', no: 'S/04', name: 'Coastal Linen', mood: 'day',
    tagline: 'Whitewashed oak, white linen, sea-mist blue.',
    statement: 'A beach house in the clouds. Whitewashed oak underfoot, chalk-white joinery, slubby white linen and sea-mist blue accents. Jute, rattan and a kentia palm bring the texture. Sheer curtains soften the light all day, and a sea-horizon print sits over the sofa.',
    rooms: { Living: 'White linen sofa, sea-mist cushions, jute rug, sea-horizon print.', 'Dining & kitchen': 'Chalk fronts, white quartz, rattan dome.', 'Main bedroom': 'Whitewashed oak, white linen, ceramic lamps.' },
    board: [['#f2efe8', 'Chalk white'], ['#d8c8ae', 'Whitewashed oak'], ['#e9e3d6', 'White linen'], ['#9fb3ba', 'Sea mist'], ['#c9b48f', 'Jute'], ['#c9ccd0', 'Satin aluminium']],
    floors: { default: 'limedOak', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#f2efe8'], bath: ['zellige', '#dde6e8'] },
    theme: { M1: ['lacquer', '#efeae0'], M2: ['wood', '#d8c8ae'], M3: ['linen', '#e9e3d6'], M7: ['std', '#f1f0ec', 0.25, 0], M5: ['aluminium', '#7b858a'], M13: ['linen', '#f6f4ef'], M13s: ['linen', '#9fb3ba'] },
    joinery: ['lacquer', '#efeae0'], wood: ['wood', '#d8c8ae'], upholstery: ['linen', '#ece7dc'], chairs: ['rattan', '#d4bb92'],
    build: (L) => L.seat('sofa3').lounge('linen', '#9fb3ba', 'cane').rug('jute', '#c9b48f').curtains('#f6f4ef').plant('palm', 'ceramic', '#e9e5dc')
      .pendant('rattan', 'rattan', '#d4bb92').livingPendant('rattan', 'rattan', '#d4bb92').bedside('ceramic', 'ceramic', '#9fb3ba').art('sea', 'living', { frame: '#d8c8ae' })
      .styling({ coffee: 'books', dining: 'vase', glaze: '#dfe7e9', cushions: ['linen', '#9fb3ba'] }).kitchen({ upper: 'doors', splash: ['ceramic', '#dfe7e9'] }).ceiling('none', 'mb'),
  },
  {
    id: 'tropical', cover: 'media', col: 'resort', no: 'S/05', name: 'Tropical Modern', mood: 'golden',
    tagline: 'Singapore tropical-modern: terrazzo, dark teak, cane, fans.',
    statement: 'A nod to the Singapore tropical-modern bungalow. Speckled terrazzo floors stay cool underfoot, white walls and joinery set off dark-stained teak, and rattan cane chairs and ceiling fans keep the air moving. A monstera and a botanical print bring the garden in.',
    rooms: { Living: 'Natural linen sofa, teak slat wall, cane lounge chair, ceiling fan.', 'Dining & kitchen': 'Dark teak table, cane chairs, terrazzo worktop, rattan dome.', 'Main bedroom': 'Teak floor, white linen, ceiling fan, washi lamps.' },
    board: [['#f1efe9', 'Tropical white'], ['#ecebe4', 'Terrazzo'], ['#7a4f32', 'Dark teak'], ['#d6cfc2', 'Natural linen'], ['#c9a87a', 'Rattan cane'], ['#2d2d2d', 'Black steel']],
    floors: { default: 'terrazzo', bedroom: 'teak', bath: 'antiSlip', utility: 'utilityTile', shelter: 'cementFloor' },
    walls: { default: ['paint', '#f1efe9'], bath: ['zellige', '#e9efe9'] },
    theme: { M1: ['lacquer', '#f1efea'], M2: ['wood', '#7a4f32'], M3: ['linen', '#d6cfc2'], M4: ['blackSteel', '#2d2d2d'], M5: ['blackSteel', '#2d2d2d'], M7: ['terrazzo', '#ecebe4'], M13: ['linen', '#f5f3ee'], M13s: ['linen', '#c9a87a'] },
    joinery: ['lacquer', '#f1efea'], wood: ['wood', '#7a4f32'], upholstery: ['linen', '#d6cfc2'], chairs: ['rattan', '#c9a87a'],
    build: (L) => L.seat('sofa3').lounge('linen', '#d6cfc2', 'cane').rug('fabric', '#d9d2c4').curtains('#f5f3ee').tvWall('slats', 'wood', '#7a4f32')
      .plant('monstera', 'ceramic', '#2d2d2d', 'living').pendant('rattan', 'rattan', '#c9a87a').ceiling('fan', 'living', '#2d2d2d').bedside('paper', 'wood', '#7a4f32').art('botanical', 'dining', { frame: '#7a4f32' })
      .styling({ coffee: 'vase', dining: 'ceramics', glaze: '#ecebe4', cushions: ['linen', '#6f7d5c'] }).kitchen({ upper: 'shelf', splash: ['terrazzo', '#ecebe4'] }).ceiling('fan', 'mb', '#2d2d2d'),
  },
];
const DESIGN_BY_ID = Object.fromEntries(DESIGNS.map((d) => [d.id, d]));
