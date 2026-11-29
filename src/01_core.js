import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { CSS2DRenderer, CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

/* =====================================================================
   0. CONSTANTS & UTILITIES
   1 Three.js unit = 1 metre. World X = plan east, world Z = plan south
   (top of the reference image = -Z / "north"). Angles in degrees in data.
   ===================================================================== */
const APP_ID = 'hdb-3d-designer';
const SCHEMA_VERSION = 1;
const STORAGE_KEY = 'hdb3d.design';
const DEG = Math.PI / 180;
const EPS = 0.012;               // collision tolerance (touching ≠ colliding)

const clone = (o) => JSON.parse(JSON.stringify(o));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const round = (v, n = 2) => Math.round(v * 10 ** n) / 10 ** n;
const normDeg = (d) => { d = ((d % 360) + 360) % 360; return d > 180 ? d - 360 : d; };
let _uidN = 0;
const uid = (p = 'id') => `${p}_${Date.now().toString(36)}${(_uidN++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmtM = (v) => `${v.toFixed(2)} m`;
const fmtCm = (v) => `${Math.round(v * 100)} cm`;
const isTyping = (el) => el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

function mulberry32(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------- 2D geometry helpers (plan space: [x, z]) ---------- */
function pointInPoly(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i], [xj, zj] = poly[j];
    if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
function polyArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] + poly[i][0]) * (poly[j][1] - poly[i][1]);
  return Math.abs(a / 2);
}
function polyBounds(poly) {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const [x, z] of poly) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  return { x0, z0, x1, z1, w: x1 - x0, d: z1 - z0, cx: (x0 + x1) / 2, cz: (z0 + z1) / 2 };
}
/** Oriented box in plan: centre, half extents along local X/Z, yaw (rad, three.js rotation.y convention). */
function obbAxes(a) { return [[Math.cos(a), -Math.sin(a)], [Math.sin(a), Math.cos(a)]]; }
function obbOverlap(A, B, eps = EPS) {
  const axA = obbAxes(A.ang), axB = obbAxes(B.ang);
  const dx = B.cx - A.cx, dz = B.cz - A.cz;
  for (const ax of [...axA, ...axB]) {
    const rA = A.hx * Math.abs(axA[0][0] * ax[0] + axA[0][1] * ax[1]) + A.hz * Math.abs(axA[1][0] * ax[0] + axA[1][1] * ax[1]);
    const rB = B.hx * Math.abs(axB[0][0] * ax[0] + axB[0][1] * ax[1]) + B.hz * Math.abs(axB[1][0] * ax[0] + axB[1][1] * ax[1]);
    if (Math.abs(dx * ax[0] + dz * ax[1]) >= rA + rB - eps) return false;
  }
  return true;
}
function obbCorners(o, shrink = 0) {
  const [u, v] = obbAxes(o.ang); const hx = Math.max(0, o.hx - shrink), hz = Math.max(0, o.hz - shrink);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sz]) => [o.cx + u[0] * hx * sx + v[0] * hz * sz, o.cz + u[1] * hx * sx + v[1] * hz * sz]);
}
/** Closest point on an OBB to p; returns [qx, qz, inside]. */
function obbClosest(o, px, pz) {
  const [u, v] = obbAxes(o.ang); const dx = px - o.cx, dz = pz - o.cz;
  const lu = dx * u[0] + dz * u[1], lv = dx * v[0] + dz * v[1];
  const cu = clamp(lu, -o.hx, o.hx), cv = clamp(lv, -o.hz, o.hz);
  return [o.cx + u[0] * cu + v[0] * cv, o.cz + u[1] * cu + v[1] * cv, Math.abs(lu) <= o.hx && Math.abs(lv) <= o.hz, lu, lv];
}

/* =====================================================================
   1. ARCHITECTURAL DATA MODEL (single source of truth for geometry)
   Traced from the supplied 4-room floor plan image (833×653 px).
   Wall centrelines were located from dark-pixel runs; scale chosen so
   that the internal room polygons sum to ≈ 90 m²:
       0.02163 m / px, origin = west wall (px 96) / north wall (px 184.5).
   ALL DIMENSIONS ARE ESTIMATES — not architecturally verified.
   ===================================================================== */
const DEFAULT_PLAN = {
  meta: {
    propertyType: 'HDB 4-room flat', totalArea: 93, internalArea: 90, bedrooms: 3, bathrooms: 2,
    source: 'Traced from supplied 4-room floor plan (suggested furniture layout).',
    scaleNote: '0.02163 m per image pixel; scaled so internal room areas ≈ 90 m².',
  },
  wallHeight: 2.6,                 // assumption for visualisation (not verified)
  calibration: { factor: 1, history: [] },
  rooms: [
    { id: 'mb', name: 'Main Bedroom', type: 'bedroom', floor: 'vinyl', poly: [[0, 0], [3.06, 0], [3.06, 3.19], [4.15, 3.19], [4.15, 4.41], [0, 4.41]], label: [1.55, 2.75] },
    { id: 'br2', name: 'Bedroom 2', type: 'bedroom', floor: 'vinyl', poly: [[3.06, 0], [6.04, 0], [6.04, 3.19], [3.06, 3.19]], label: [4.55, 2.1] },
    { id: 'br3', name: 'Bedroom 3', type: 'bedroom', floor: 'vinyl', poly: [[6.04, 0], [9.05, 0], [9.05, 3.19], [6.04, 3.19]], label: [7.5, 2.15] },
    { id: 'living', name: 'Living Room', type: 'living', floor: 'largeTile', poly: [[9.05, 1.33], [12.66, 1.33], [12.66, 5.29], [9.05, 5.29]], label: [10.6, 3.75] },
    { id: 'dining', name: 'Dining Area', type: 'dining', floor: 'largeTile', poly: [[6.05, 3.19], [9.05, 3.19], [9.05, 5.96], [6.05, 5.96]], label: [7.4, 3.7] },
    { id: 'corridor', name: 'Corridor', type: 'circulation', floor: 'largeTile', poly: [[4.15, 3.19], [6.05, 3.19], [6.05, 4.41], [4.15, 4.41]], label: [5.1, 3.8] },
    { id: 'foyer', name: 'Entrance / Foyer', type: 'circulation', floor: 'largeTile', poly: [[9.05, 5.29], [11.12, 5.29], [11.12, 7.86], [9.05, 7.86]], label: [10.25, 6.0] },
    { id: 'kitchen', name: 'Kitchen', type: 'kitchen', floor: 'ceramic', poly: [[6.23, 5.96], [9.05, 5.96], [9.05, 8.7], [6.23, 8.7]], label: [7.6, 7.1] },
    { id: 'sy', name: 'Service Yard', type: 'utility', floor: 'utilityTile', poly: [[4.15, 6.22], [6.23, 6.22], [6.23, 8.7], [4.15, 8.7]], label: [5.3, 7.2] },
    { id: 'mbath', name: 'Bath/WC (Main)', type: 'bath', floor: 'antiSlip', poly: [[1.58, 4.41], [3.96, 4.41], [3.96, 6.22], [1.58, 6.22]], label: [3.0, 5.85] },
    { id: 'cbath', name: 'Bath/WC (Common)', type: 'bath', floor: 'antiSlip', poly: [[3.96, 4.41], [6.05, 4.41], [6.05, 6.22], [3.96, 6.22]], label: [5.25, 5.45] },
    { id: 'shelter', name: 'Household Shelter', type: 'shelter', floor: 'screed', poly: [[11.12, 5.29], [12.66, 5.29], [12.66, 7.86], [11.12, 7.86]], label: [11.9, 7.3] },
    { id: 'acledge', name: 'Air-con Ledge', type: 'ledge', floor: 'concrete', poly: [[1.58, 6.22], [4.15, 6.22], [4.15, 7.52], [1.58, 7.52]], label: [2.85, 6.9], external: true },
  ],
  // kind: exterior | interior | shelter | parapet. Openings: offset = distance from `a` to opening centre (m).
  // Doors: hinge 'a'|'b' = which end of the opening the hinge sits; swing +1/-1 = side of the wall
  // (+1 = left-hand normal of a→b, i.e. (-dz, dx)).
  walls: [
    { id: 'w-n-mb', a: [0, 0], b: [3.06, 0], t: 0.2, kind: 'exterior', openings: [{ id: 'win-mb', type: 'window', offset: 1.64, width: 2.38, sill: 0.9, height: 1.3 }] },
    { id: 'w-n-br2', a: [3.06, 0], b: [6.04, 0], t: 0.2, kind: 'exterior', openings: [{ id: 'win-br2', type: 'window', offset: 1.445, width: 2.19, sill: 0.9, height: 1.3 }] },
    { id: 'w-n-br3', a: [6.04, 0], b: [9.05, 0], t: 0.2, kind: 'exterior', openings: [{ id: 'win-br3', type: 'window', offset: 1.82, width: 1.5, sill: 0.9, height: 1.3 }] },
    { id: 'w-e-br3', a: [9.05, 0], b: [9.05, 1.33], t: 0.25, kind: 'exterior', openings: [] },
    { id: 'w-n-liv', a: [9.05, 1.33], b: [12.66, 1.33], t: 0.2, kind: 'exterior', openings: [{ id: 'win-liv', type: 'window', offset: 1.7, width: 2.8, sill: 0.9, height: 1.3 }] },
    { id: 'w-e-liv', a: [12.66, 1.33], b: [12.66, 4.12], t: 0.12, kind: 'exterior', openings: [] },
    { id: 'w-e-liv2', a: [12.66, 4.12], b: [12.66, 5.29], t: 0.28, kind: 'exterior', openings: [] },
    { id: 'w-e-shel', a: [12.66, 5.29], b: [12.66, 7.86], t: 0.28, kind: 'shelter', openings: [] },
    { id: 'w-s-shel', a: [12.66, 7.86], b: [11.12, 7.86], t: 0.28, kind: 'shelter', openings: [] },
    { id: 'w-s-entr', a: [11.12, 7.86], b: [9.05, 7.86], t: 0.2, kind: 'exterior', openings: [{ id: 'door-main', type: 'door', kind: 'main', offset: 1.04, width: 0.95, sill: 0, height: 2.1, hinge: 'b', swing: 1, gate: true }] },
    { id: 'w-e-kit', a: [9.05, 7.86], b: [9.05, 8.7], t: 0.2, kind: 'exterior', openings: [] },
    { id: 'w-s-kit', a: [9.05, 8.7], b: [6.23, 8.7], t: 0.2, kind: 'exterior', openings: [] },
    { id: 'w-s-sy', a: [6.23, 8.7], b: [4.15, 8.7], t: 0.2, kind: 'exterior', openings: [] },
    { id: 'w-w-sy', a: [4.15, 8.7], b: [4.15, 6.22], t: 0.12, kind: 'exterior', openings: [{ id: 'win-sy', type: 'window', offset: 1.24, width: 2.1, sill: 1.0, height: 1.2 }] },
    { id: 'w-s-mbath', a: [3.96, 6.22], b: [1.58, 6.22], t: 0.2, kind: 'exterior', openings: [{ id: 'win-mbath', type: 'window', offset: 1.055, width: 0.75, sill: 1.5, height: 0.6 }] },
    { id: 'w-w-mbath', a: [1.58, 6.22], b: [1.58, 4.41], t: 0.2, kind: 'exterior', openings: [] },
    { id: 'w-s-mb', a: [1.58, 4.41], b: [0, 4.41], t: 0.2, kind: 'exterior', openings: [] },
    { id: 'w-w-mb', a: [0, 4.41], b: [0, 0], t: 0.2, kind: 'exterior', openings: [] },
    // interior partitions
    { id: 'w-mb-br2', a: [3.06, 0], b: [3.06, 3.19], t: 0.1, kind: 'interior', openings: [] },
    { id: 'w-br2-br3', a: [6.04, 0], b: [6.04, 3.19], t: 0.1, kind: 'interior', openings: [] },
    { id: 'w-br3-liv', a: [9.05, 1.33], b: [9.05, 3.19], t: 0.12, kind: 'interior', openings: [] },
    { id: 'w-s-br2', a: [3.06, 3.19], b: [6.04, 3.19], t: 0.1, kind: 'interior', openings: [{ id: 'door-br2', type: 'door', kind: 'bedroom', offset: 2.37, width: 0.9, sill: 0, height: 2.1, hinge: 'b', swing: -1 }] },
    { id: 'w-s-br3', a: [6.04, 3.19], b: [9.05, 3.19], t: 0.1, kind: 'interior', openings: [{ id: 'door-br3', type: 'door', kind: 'bedroom', offset: 0.6, width: 0.9, sill: 0, height: 2.1, hinge: 'a', swing: -1 }] },
    { id: 'w-mb-nook', a: [4.15, 3.19], b: [4.15, 4.41], t: 0.1, kind: 'interior', openings: [{ id: 'door-mb', type: 'door', kind: 'bedroom', offset: 0.58, width: 0.9, sill: 0, height: 2.1, hinge: 'a', swing: 1 }] },
    { id: 'w-mbath-n', a: [1.58, 4.41], b: [3.96, 4.41], t: 0.1, kind: 'interior', openings: [{ id: 'door-mbath', type: 'door', kind: 'bathroom', offset: 1.39, width: 0.8, sill: 0, height: 2.1, hinge: 'a', swing: 1 }] },
    { id: 'w-cbath-n', a: [3.96, 4.41], b: [6.05, 4.41], t: 0.1, kind: 'interior', openings: [{ id: 'door-cbath', type: 'door', kind: 'bathroom', offset: 1.39, width: 0.8, sill: 0, height: 2.1, hinge: 'b', swing: 1 }] },
    { id: 'w-bath-part', a: [3.96, 4.41], b: [3.96, 6.22], t: 0.12, kind: 'interior', openings: [] },
    { id: 'w-cbath-s', a: [3.96, 6.22], b: [6.05, 6.22], t: 0.12, kind: 'interior', openings: [{ id: 'win-cbath', type: 'window', offset: 0.42, width: 0.55, sill: 1.5, height: 0.6 }] },
    { id: 'w-cbath-e', a: [6.05, 4.41], b: [6.05, 6.22], t: 0.4, kind: 'interior', note: 'Thick RC wall / duct (estimated)', openings: [] },
    { id: 'w-sy-kit', a: [6.23, 6.22], b: [6.23, 8.7], t: 0.1, kind: 'interior', openings: [{ id: 'door-sy', type: 'door', kind: 'utility', offset: 1.3, width: 0.75, sill: 0, height: 2.1, hinge: 'a', swing: 1 }] },
    { id: 'w-kit-foyer', a: [9.05, 5.96], b: [9.05, 7.86], t: 0.15, kind: 'interior', openings: [] },
    // household shelter (reinforced concrete)
    { id: 'w-shel-w', a: [11.12, 5.29], b: [11.12, 7.86], t: 0.28, kind: 'shelter', openings: [{ id: 'door-shelter', type: 'door', kind: 'shelter', offset: 1.155, width: 0.75, sill: 0, height: 2.0, hinge: 'a', swing: 1 }] },
    { id: 'w-shel-n', a: [11.12, 5.29], b: [12.66, 5.29], t: 0.28, kind: 'shelter', openings: [] },
    // air-con ledge parapets
    { id: 'w-ac-w', a: [1.58, 6.22], b: [1.58, 7.52], t: 0.1, h: 1.0, kind: 'parapet', openings: [] },
    { id: 'w-ac-s', a: [1.58, 7.52], b: [4.15, 7.52], t: 0.1, h: 1.0, kind: 'parapet', openings: [] },
  ],
  columns: [
    { id: 'col-north', x0: 5.6, z0: -0.44, x1: 6.77, z1: 0.1 },
    { id: 'col-ne', x0: 12.18, z0: 0.88, x1: 13.15, z1: 1.43 },
  ],
};

/* Default furniture = the suggested layout shown in the reference image (backs against walls for the v2 catalogue depths).
   [type, x, z, rotationDeg, overrides]. rot 0 = item front faces +Z (south). */
const DEFAULT_FURNITURE_SPEC = [
  // Main bedroom — headboard on west wall
  ['bedQueen', 1.15, 1.45, 90], ['bedsideTable', 0.29, 0.4, 90], ['bedsideTable', 0.29, 2.5, 90],
  ['wardrobe', 1.0, 4.01, 180, { w: 1.8 }], ['airCon', 2.9, 1.45, -90], ['ceilingFan', 1.55, 2.0, 0],
  // Bedroom 2 — headboard on west wall, wardrobe on south wall
  ['bedQueen', 4.16, 1.0, 90], ['wardrobe', 3.86, 2.84, 180, { w: 1.45 }], ['airCon', 5.88, 1.0, -90], ['ceilingFan', 4.55, 1.6, 0],
  // Bedroom 3 — headboard on EAST wall (pillows on the right in the plan)
  ['bedQueen', 7.875, 1.1, -90], ['wardrobe', 8.1, 2.84, 180, { w: 1.6 }], ['airCon', 6.2, 1.1, 90], ['ceilingFan', 7.55, 1.6, 0],
  // Living room
  ['sofa3', 12.125, 2.55, -90, { w: 2.2 }], ['coffeeTable', 11.0, 2.52, 90, { w: 1.2, d: 0.6 }], ['armchair', 11.13, 4.15, 180],
  ['sideTable', 11.88, 3.95, 0], ['tvConsole', 9.325, 2.35, 90, { w: 1.7, d: 0.43 }], ['tv', 9.25, 2.4, 90, { elev: 0.5 }],
  ['ceilingFan', 11.0, 3.1, 0], ['airCon', 12.49, 2.55, -90],
  // Dining area
  ['dining6', 8.55, 5.0, 90, { w: 1.7 }],
  ['diningChair', 7.83, 4.5, 90], ['diningChair', 7.83, 5.0, 90], ['diningChair', 7.83, 5.5, 90],
  ['diningChair', 9.27, 4.5, -90], ['diningChair', 9.27, 5.0, -90], ['diningChair', 9.27, 5.5, -90],
  // tall units: both 0.65 deep with backs on the wall, carcasses touching (3 mm door gap), one front plane
  ['ovenTower', 6.575, 4.9, 90], ['fridge', 6.575, 5.6, 90, { w: 0.8 }], ['pendantLight', 8.55, 5.0, 0],
  // Kitchen run along the south wall
  ['kitchenSink', 6.68, 8.3, 180, { w: 0.8 }], ['stove', 7.53, 8.3, 180], ['kitchenCabinet', 8.465, 8.3, 180, { w: 0.97 }],
  // Service yard
  ['washer', 5.18, 8.3, 180], ['dryer', 5.78, 8.3, 180], ['storageRack', 4.41, 7.0, 90, { w: 1.2, name: 'Drying rack' }],
  // Main bathroom (shower zone on the west, behind dashed screen line)
  ['toilet', 3.6, 5.69, -90], ['bathSink', 3.675, 4.98, -90], ['mirror', 3.885, 4.98, -90],
  ['shower', 2.09, 5.6, 90, { d: 0.82 }], ['showerScreen', 2.53, 5.71, 90, { w: 0.8 }],
  // Common bathroom
  ['toilet', 5.34, 5.86, 180], ['bathSink', 4.245, 4.96, 90], ['mirror', 4.035, 4.96, 90],
  ['shower', 4.395, 5.75, 90, { w: 0.75, d: 0.75 }], ['showerScreen', 4.8, 5.75, 90, { w: 0.75 }],
  // Foyer & shelter
  ['shoeCabinet', 9.305, 6.75, 90], ['storageRack', 12.32, 6.5, -90],
];
