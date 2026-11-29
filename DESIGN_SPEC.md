# HDB 4-Room — Interior Design Specification v2 ("Apple-inspired")

Designer's intent: a calm, quiet home where every object feels made from one block of material, joined with the same small set of details, at the same few heights. Nothing shouts; light and material do the work. (Inspired by Apple's HIG principles — Purpose, Simplicity, Craft, Familiarity, Responsibility, Delight. This is an *Apple-inspired* language; no Apple marks or product replicas.)

All units metres unless stated. Local frame of every item: origin = footprint centre at the item's base, width X, depth Z (front = +Z), height Y. "Item h" = the item's height field.

---------------------------------------------------------------------------------------------------
## 1. Design language (applies to EVERYTHING — the reviewer checks these)

### 1.1 Material palette (no other materials may appear on furniture/joinery)
| Code | Name | Hex | Roughness / Metalness | Use |
|---|---|---|---|---|
| M1 | Matte White lacquer | #F2F1EE | 0.55 / 0 | all cabinetry fronts & carcasses, appliances casings |
| M2 | Light Oak (texture `f_wood`) | #D9C4A6 | 0.55 / 0 | tables, desk tops, bed sides, shelves |
| M3 | Warm Grey wool (texture `f_fabric`) | #D8D5CF | 0.95 / 0 | upholstery, headboards |
| M4 | Silver aluminium, bead-blasted | #C9CCD0 | 0.35 / 0.9 | thin legs, frames, taps, rails |
| M5 | Space Grey aluminium | #5E6166 | 0.40 / 0.85 | recessed plinths, chair bases, small accents |
| M6 | Microcement (texture `f_cement`) | #C9C6C0 | 0.86 / 0 | floating bench, shelter floor |
| M7 | White quartz | #ECEBE7 | 0.25 / 0 | worktops, vanity tops (20 mm) |
| M8 | Black glass | #0D0F12 | 0.10 / 0.3 | hob, oven/microwave doors, TV screen |
| M9 | Sanitary ceramic white | #F7F7F5 | 0.12 / 0 | WC, basins |
| M10 | Clear glass | #CFE3EE, opacity 0.30 | 0.05 / 0.1 | shower screen |
| M11 | Mirror | #E9EFF3 | 0.03 / 1 | mirrors |
| M12 | Shadow (gaps, reveals, channels) | #1E1D1B | 0.90 / 0 | 3 mm door gaps, finger-pull channels |
| M13 | Bedding white linen / sand throw | #F2F0EA / #CFC3AE | 0.95 / 0 | mattress, pillows / throw |
| M14 | Light emitter | emissive (existing `M.emissive()`) | — | LED under-glows, light discs |
Rule: max **3 materials per object** (shadow M12 and emitter M14 don't count).

### 1.2 Geometry rules
- **R0 edge break**: no razor-sharp visible panel. Visible slabs (tops, doors, carcasses, legs) use rounded boxes with radius **0.004** (4 mm). Implement a Kit helper `soft(mat,w,h,d,x,y,z)` = `rbox(..., r=0.004)`. Internal/invisible parts may stay `box`.
- **R1 furniture radius 0.012**: table tops, desk tops, quartz worktops, mirror corners in plan where a "continuous corner" is visible use `softRect`-shaped slabs (see 1.4) with plan radius per item.
- **R2 soft goods radius 0.035–0.06**: cushions, mattress, upholstered panels.
- **R3 architectural radius 0.12**: bench coves (existing), never smaller than spec'd.
- **Gap rule G3**: every gap between adjacent doors/drawers = **3 mm** shadow line (M12 groove, 0.003 wide, 0.01 deep). Perimeter of door banks also reads as a 3 mm line against the carcass top/sides.
- **Handle-less rule H0**: NO protruding handles/knobs anywhere (remove all chrome handle bars/knobs from cabinetry, wardrobes, drawers, fridge, vanity). Opening is by:
  - *J-channel* (horizontal finger-pull): a 0.020 high × 0.012 deep M12 recess running the full width just under a worktop/top edge, or
  - *Vertical channel*: 0.020 wide × 0.012 deep M12 recess on the leading edge of tall doors (wardrobes, tall units), full door height.
  - Exceptions allowed: oven/microwave (slim M4 bar 0.012 × 0.012, recessed into door top), sanitary/taps, architecture doors.
- **Plinth rule P0**: floor-standing cabinetry sits on a **recessed M5 plinth**, height 0.10, set back 0.06 from the front and 0.02 from sides → body appears to float on a shadow line.
- **Float rule F0**: wall-hung pieces (TV console, sideboard, bedside tables, vanities, shoe cabinet, bench) have NO legs and NO plinth; underside sits at the stated float height. Each floating piece gets a hidden **under-glow** strip (M14, 0.008 high, 0.016 deep, length = 0.82 × width, set 0.06 from the wall side) — consistent with the bench.
- **Legs L0**: where legs exist they are either M4 round tubes Ø0.030 or M2 square 0.040 with R0; inset 0.06–0.10 from top edges; never more than 4.

### 1.3 Height datums (everything aligns to these)
| Datum | Height | Who |
|---|---|---|
| D1 seat | 0.44 | sofa seats, bench, chair seats, bed top of mattress ≈ 0.50 (allowed) |
| D2 low top | 0.40 | coffee table |
| D3 table | 0.75 | dining tables, desk |
| D4 worktop | 0.90 | kitchen base, counters, island (vanities: 0.85, ergonomic exception) |
| D5 full-height joinery | **2.40** | wardrobes, oven tower, fridge housing (top line aligned) |
| D6 float underside | 0.18 (TV console, sideboard, shoe cabinet) / 0.25 (bedside) / 0.30 (vanity bottom) |

### 1.4 Plan-view continuous corners
Use the existing `softRect(w, d, r)` shape (bezier "continuous" corners) + `THREE.ExtrudeGeometry` (bevelEnabled false) for slabs whose plan corners are visible: dining/coffee tops (r = 0.05), desk top (r = 0.03), quartz island top (r = 0.03), mirrors (r = 0.08, in elevation), headboards (r = 0.05 top corners only is acceptable via rbox r 0.05). Mark such geometries `userData.ownGeo` via `k.own(...)` so they are disposed.

---------------------------------------------------------------------------------------------------
## 2. Flooring (per room)
| Room(s) | Finish key | Spec |
|---|---|---|
| Living, Dining, Corridor, Foyer, Kitchen | `stone` | Pale limestone porcelain 1200×600, stack bond, **1 mm** joints in matching grout (#DAD5CC, gw 1.5 px), base hsl(40,12%,88%), very low variation (±1.2 %), faint natural clouding. Continuous through all five rooms — no thresholds. |
| Bedrooms ×3 | `lightWood` → upgrade to **`oakWide`** (new key) | Engineered light oak, matte, plank **190 mm × ~1.9 m**, low-contrast grain, micro-bevel joints only (seam alpha ≤ 0.25), running N–S (texture Y). Size = 0.95 m per texture (5 planks across). |
| Bath/WC ×2 | `antiSlip` → recolour | Matte anti-slip porcelain **300×300**, warm white hsl(40,8%,86%), joints 2 mm #CFCAC1, fine speckle. Safety first: keep anti-slip. |
| Service yard | `utilityTile` | Porcelain 300×300 warm grey hsl(35,6%,74%), joints #A9A398. |
| Household shelter | `concrete` → use **`cementFloor`** (new) | Microcement matching M6 (#C9C6C0) — same as bench. |
| AC ledge | `concrete` | unchanged. |
Add the new keys to `FLOOR_FINISHES` and `FLOOR_USER_CHOICES`; keep old keys working (saved designs).

---------------------------------------------------------------------------------------------------
## 3. Furniture & joinery — every catalogue item
Format: **key** — default dims [w, d, h] · P (user-recolourable primary) · construction · details.
"P" is the item's primary material (from catalog `mat`/`color`); all other parts use fixed palette materials.

### Living
- **sofa2 / sofa3 / armchair** — [1.60,0.95,0.80] / [2.20,0.95,0.80] / [0.90,0.90,0.80] · P = M3 fabric #D8D5CF · *Monolithic low sofa*: recessed M5 plinth (h 0.06, set back 0.05 all round) → upholstered tub (one rbox r 0.05, h 0.30 from y 0.06) → arms (w 0.16, top at 0.56, r 0.06) → back (thickness 0.18, top at h, r 0.06) → seat cushions (n = 1/2/3, gap 3 mm, h 0.12, top at 0.44 = D1) → back cushions (h 0.36, tilt -0.13 rad). **No visible legs.**
- **sofaL** — [2.60,1.60,0.80] · same detailing as sofa; chaise right; one left arm.
- **floatingBench** — [2.20,0.75,0.44] · P = M6 microcement · existing implementation is the reference: concave coves R = item.r (default **0.12**), bullnose front, no legs, under-glow. Keep.
- **coffeeTable** — [1.10,0.55,0.40] · P = M2 oak · top = softRect slab (r 0.05) 0.030 thick at top D2; two **oak panel legs** 0.030 thick × full depth − 0.10, inset 0.12 from the ends (a bridge); no shelf.
- **tvConsole** — [1.80,0.40,0.50] · P = M1 · **wall-floating**: body from y 0.18 to 0.50 (no legs); 3 drawers (n = round(w/0.6)) with G3 gaps; J-channel under the top edge; under-glow (F0). Top surface = 0.50 so TV sits at elev 0.50.
- **tv** — [1.24,0.22,0.78] · P = M5 back shell · panel 0.025 thick with uniform 0.006 M8 black glass face inset; stand = single M4 bent "foot": base plate 0.32×0.18×0.008 + neck 0.05×0.07×0.012. No chrome.
- **sideTable** — [0.45,0.45,0.50] · P = M2 · round top Ø = w, 0.025 thick (cylinder), single M4 tube Ø0.030, M4 disc base Ø 0.6w × 0.008.
- **bookshelf** — [0.80,0.32,1.80] · P = M1 · 0.020 panels with R0, shelves every 0.36 aligned to top; back panel M1; contents curated: max 3 tones (#F2F0EA, #CFC3AE, #8E8A84) — books in tonal groups, ≥ 30 % of each shelf empty (breathing room). No random saturated colours.
- **storageCabinet** — [0.90,0.45,0.90] · P = M1 · P0 plinth; flush doors (n = round(w/0.45)) G3; J-channel under top. No handles.

### Dining
- **dining4 / dining6** — [1.20,0.80,0.75] / [1.70,0.90,0.75] · P = M2 · top softRect r 0.05, 0.030 thick at D3; 4 oak legs 0.040 square R0 inset 0.10; hidden apron (h 0.06, set back 0.08) so the top reads thin.
- **diningChair** — [0.46,0.52,0.82] · P = M3 seat & back pads · oak frame (M2): 4 legs 0.030 square R0, seat pad rbox r 0.02 at 0.44 top, curved-feel back pad rbox r 0.03 (h 0.22) on 2 oak posts. Max 2 materials.
- **sideboard** — [1.40,0.45,0.75] · P = M1 · wall-floating (underside 0.18), doors G3, J-channel, under-glow. No legs.

### Bedrooms
- **bedSingle / bedSuperSingle / bedQueen / bedKing** — [0.97,2.05,1.00] / [1.12,2.05,1.00] / [1.60,2.10,1.00] / [1.90,2.10,1.00] · P = M3 upholstery · *floating platform bed*: recessed M5 plinth (h 0.08, set back 0.12) → upholstered base (h 0.22, r 0.03) → headboard upholstered panel 0.08 thick full width, top at h, top corners r 0.05 → mattress M13 white rbox r 0.05 (top ≈ 0.52) → duvet light grey #E4E2DD (not blue) covering 60 % → folded **sand throw** M13 #CFC3AE across the foot (h 0.04, depth 0.30) → pillows 2 (1 for single) white rbox r 0.06.
- **wardrobe** — [1.80,0.60,**2.40**] · P = M1 · full-height (D5); P0 plinth; doors n = round(w/0.5) G3; **vertical channel** on each door pair's meeting edge (not chrome bars). Top flush.
- **bedsideTable** — [0.45,0.38,0.45] · P = M2 · wall-floating box (underside 0.25, top 0.45 → body 0.20 high), one drawer: front inset G3 + J-channel; under-glow. No legs.
- **studyDesk** — [1.20,0.60,0.75] · P = M2 top (softRect r 0.03, 0.025 thick) · left: M1 drawer pedestal 0.40 wide, 3 drawers G3, J-channels, no handles; right: 2 M4 tube legs Ø0.030. Thin M1 modesty panel optional.
- **officeChair** — [0.62,0.62,1.05] · P = M3 seat · M4 polished 5-star base, M5 gas column, dark mesh back #3A3C40 (rbox r 0.04), armrests M5 slim. No chrome other than M4.
- **dresser** — [1.00,0.45,1.60] · P = M1 · wall-floating drawer unit 2×3 drawers G3 + J-channels (underside 0.18, top 0.80) + oak top 0.02 (M2) + frameless mirror above: softRect r 0.08, 0.006 thick, with M14 halo behind (emissive plane 0.01 larger, 0.01 behind). No frame.

### Kitchen (one family — must read as a single run)
- **kitchenCabinet** — [0.90,0.60,0.90] · P = M1 · P0 plinth; body to 0.88; M7 quartz top 0.020 (top at 0.90 = D4), front edge R0; door/drawer fronts G3; **J-channel** 0.020 under the quartz full width. No handles.
- **kitchenSink** — [0.80,0.60,0.90] · as kitchenCabinet + under-mount single bowl (visible as M4 rim 3 mm + darker basin #8D9399) + slim pull-down tap in **M5** (column Ø0.022 h 0.30 + arched spout).
- **stove** — [0.90,0.60,0.90] · as kitchenCabinet carcass + **flush induction**: M8 slab 0.004 proud, with 4 faint zone rings (#2A2C30, very thin) — no gas burners; built-in oven front in M8 with slim M4 bar recessed at its top.
- **ovenTower** — [0.60,0.60,**2.40**] · P = M1 · P0; tall door below (G3), oven (M8, 0.56 h) at 0.85–1.41, combi-microwave (M8, 0.36 h) above, tall door above to 2.40; vertical channel on doors.
- **fridge** — [0.75,0.65,**2.40**] · P = M1 · **integrated column**: two flush M1 doors (freezer below 0.80, fridge above), G3 gap, vertical channel; P0 plinth. No visible appliance, no handles.
- **countertop** — [1.20,0.60,0.90] · P = M1 end panels · M7 quartz top 0.020, waterfall end panels in M1.
- **kitchenIsland** — [1.60,0.90,0.90] · P = M1 body · M7 quartz top softRect r 0.03, 0.020, overhang 0.30 on the seating side (+Z); drawers G3 + J-channel on the working side (-Z); P0 plinth.

### Bathrooms
- **toilet** — [0.40,0.60,0.80] · P = M9 · **wall-hung rimless**: concealed cistern = M1 wall box full item width (0.40) × depth 0.20 × h 0.80 against the wall; bowl M9 cantilevered (no pedestal), bowl top/seat at 0.42; slim seat M9; M4 rectangular flush plate 0.22×0.15 on the box face at 1.0? (box h 0.80 → plate centred at 0.65).
- **bathSink** — [0.60,0.45,0.85] · P = M2 · **floating vanity**: oak drawer box from y 0.30 to 0.82 (one drawer, J-channel), M7/M9 integrated basin top 0.03 (top at 0.85), wall-mounted spout M5 (no deck tap). Under-glow.
- **shower** — [0.90,0.90,2.10] · fixed parts: **flush floor** M9 thin tray 0.010 with **linear drain** (M4 strip 0.70×0.004×0.04 along the back wall); ceiling rain head square 0.25×0.25×0.008 M4 at h−0.05 on a slim arm; hand-shower slide rail M4 0.012 Ø, 0.9 long, + thermostatic plate M5 0.15×0.15. All fittings M4/M5 (no chrome).
- **showerScreen** — [1.00,0.03,2.00] · P = M10 · frameless 8 mm glass (0.008), single M4 wall profile 0.012 wide, slim floor channel M4 0.004 high. No top rail.
- **bathCabinet** — [0.60,0.14,0.70] · P = M1 · frameless mirror front (M11) softRect corners r 0.03, M14 back-glow halo.
- **mirror** — [0.60,0.03,0.80] · P = M11 · frameless softRect r 0.08 (in elevation, extruded 0.006), M14 halo plane behind (0.012 larger each side). No frame.

### Other
- **washer / dryer** — [0.60,0.60,0.85] · P = M1 · rounded body r 0.02; door ring **M5** (not chrome), glass dark; control strip M1 with one M5 dial; dryer door glass lighter grey; no extra clutter.
- **shoeCabinet** — [1.00,0.36,1.00] · P = M1 · wall-floating (underside 0.18), doors G3, vertical channel, **entry glow** under-glow. No horizontal slat grooves (simplify).
- **storageRack** — [0.90,0.40,1.80] · P = M5 frame · 4 M5 posts 0.020, shelves M2 oak 0.018; contents: 1–2 tonal boxes (#CFC3AE, #E4E2DD) max.
- **ceilingFan** — [1.30,1.30,0.30] · P = M1 · low-profile hub (flat cylinder Ø0.22 × 0.06) with flush M14 light disc beneath; 3 slim M1 blades (0.012 thick, 0.11 wide); short downrod (0.08) M1. Spinning as today.
- **airCon** — [0.90,0.22,0.29] · P = M1 · one soft rbox r 0.035; single M12 louvre slot; tiny status light. Unchanged otherwise.
- **ceilingLight** — [0.50,0.50,0.06] · P = M1 · 0.012 M1 rim + M14 diffuser disc (thin).
- **pendantLight** — [0.40,0.40,0.80] · P = M1 · dome shade (half-sphere) M1 outside, M14 inside; cable M5 Ø0.004; canopy M5.
- **floorLamp** — [0.40,0.40,1.60] · P = M3 shade (cylinder, not cone) · M4 stem Ø0.016, M4 disc base 0.30, M14 glow inside shade.
- **stretchCeiling** — keep existing (reference implementation).

---------------------------------------------------------------------------------------------------
## 4. Style application v2 (`applyAppleLook`)
- Bump style marker to `'apple2'`. Auto-apply once on load when `design.style` is missing **or `'apple'`** (never when `'original'` or `'apple2'`); one undo step (existing `applyStyle`).
- Update floors per §2 (bedrooms → `oakWide`, shelter → `cementFloor`).
- For every placed item: set `color`/`material` to the catalogue default of the v2 spec (§3), and for full-height joinery (`wardrobe`, `ovenTower`, `fridge`) set `h = 2.40`; for `fridge` d = 0.65 keeping its back against the same wall; TV `elev` = the console top (0.50) when a TV sits on a console.
- After application there must be **0 placement warnings** in the default layout.

---------------------------------------------------------------------------------------------------
## 5. Acceptance criteria (measurable — reviewer must verify each)
A1 Default layout, fresh load: 0 placement warnings; 0 console errors; all 47 catalogue items build without throwing at default dims AND at 0.5× / 2× dims.
A2 No mesh in any furniture item uses the old `k.chrome` handle bars/knobs except: oven bars, taps, shower fittings, flush plate (all now M4/M5). `grep` of `04_furnlib.js` for handle bars in doorFronts/drawerRows must show none.
A3 All door/drawer gaps = 0.003; J-channel 0.020 high; vertical channel 0.020 wide.
A4 Full-height joinery tops at exactly 2.40 (wardrobe, ovenTower, fridge).
A5 Kitchen base units: quartz top at 0.900 ± 0.001; plinth 0.10 recessed 0.06.
A6 Floating items have no legs; their lowest mesh y = spec'd float height (±0.005), except the under-glow strip (just below).
A7 Every item ≤ 3 palette materials (excluding M12/M14). **Designer-approved exceptions (rev. 1):** appliance trim and fittings may add M4/M5/M8 beyond the limit — kitchenSink (tap + rim), stove, ovenTower (M4 oven bar), officeChair (mesh back). No other exceptions.
A8 Floors: `stone`, `oakWide`, `antiSlip` (recoloured), `utilityTile`, `cementFloor` exist and render.
A9 Thumbnails regenerate and are recognisable (sofa reads as sofa, etc.).
A10 Existing tests still pass: `tmp/suite2.py`, `tmp/mobile.py`, `tmp/person.py` (values may shift where dims changed; no exceptions).

---------------------------------------------------------------------------------------------------
## 6. Rev. 2 — designer rulings after review
- R2.1 Style upgrade must respect Agency: only recolour an item if its current colour is a v1/v0 catalogue default or a v1 Apple-palette colour (#F2F1EE, #D9C4A6, #D8D5CF); custom user colours are kept. `origin` (Reset position target) is only updated for fields the upgrade changed.
- R2.2 Full-height joinery h = min(2.40, plan.wallHeight).
- R2.3 Textured palette materials (M2 oak, M3 wool, M6 cement, cement floor) must render at their spec hex on average: textures normalised to mean ≈ 1.0, low-contrast grain.
- R2.4 Kitchen tall units (oven tower + fridge column) abut with a 3 mm gap and share one front plane (both 0.65 deep or aligned fronts).
- R2.5 Mirrors must read as mirrors (envMapIntensity ≈ 1.1 for M11). Black glass hob: no harsh white gradient (roughness ≈ 0.18, lower env intensity).
- R2.6 No exposed 20 mm channels on outer edges; odd door's channel goes to its inner edge.
- R2.7 Thumbnails frame the full bounding box; ceiling items viewed from below on a slightly darker backdrop.
- R2.8 `window.__dbg` only when the URL contains `?debug`.

---------------------------------------------------------------------------------------------------
## 7. Showcase — 15 schemes (rev. 3, 29 Nov 2026)
Each scheme is a complete interior for this flat's plan: floors per room type, wall finishes, a palette theme (the fixed codes M1–M13 remapped, e.g. M1 joinery → walnut veneer), upholstery / joinery / timber primaries, signature pieces and a lighting mood. Schemes are data in `src/10_designs.js`; a shared recipe moves the sofa, console and main bed a few cm so curtains and feature walls fit (0 placement warnings in all 15).

| No. | Scheme | Collection | Light | Idea |
|---|---|---|---|---|
| J/01 | Hinoki Light | Japandi & Minimalist | Soft daylight | Pale timber, washi light, nothing extra. |
| J/02 | Sumi Ink | Japandi & Minimalist | Blue hour, lamps on | Charcoal joinery, smoked oak, lantern glow. |
| J/03 | Kyoto Stone | Japandi & Minimalist | Soft daylight | Microcement ground, oak above, moss accents. |
| J/04 | Quiet White | Japandi & Minimalist | Soft daylight | The gallery-white original: limestone, lacquer, light. |
| J/05 | Wabi Clay | Japandi & Minimalist | Late afternoon | Clay lime walls, walnut, travertine, rust linen. |
| L/01 | Calacatta Noir | Modern Luxe & Contemporary | Blue hour, lamps on | Polished marble, piano black, emerald velvet, brass. |
| L/02 | Champagne Hour | Modern Luxe & Contemporary | Blue hour, lamps on | Greige lacquer, bouclé, herringbone, travertine. |
| L/03 | Graphite Gallery | Modern Luxe & Contemporary | Soft daylight | Polished concrete, graphite, cognac leather, big art. |
| L/04 | Ivory Suite | Modern Luxe & Contemporary | Blue hour, lamps on | Hotel-suite calm in ivory, travertine and nickel. |
| L/05 | Midnight Walnut | Modern Luxe & Contemporary | Blue hour, lamps on | Walnut, navy velvet, basalt and brass. |
| S/01 | Nordic Morning | Scandinavian & Resort Living | Soft daylight | White walls, limed oak, soft grey wool. |
| S/02 | Fjord Sage | Scandinavian & Resort Living | Soft daylight | Sage joinery, terrazzo, oak and oatmeal linen. |
| S/03 | Bali Teak | Scandinavian & Resort Living | Late afternoon | Teak, rattan, travertine and sand linen. |
| S/04 | Coastal Linen | Scandinavian & Resort Living | Soft daylight | Whitewashed oak, white linen, sea-mist blue. |
| S/05 | Tropical Modern | Scandinavian & Resort Living | Late afternoon | Singapore tropical-modern: terrazzo, dark teak, cane, fans. |

**New pieces** (library category *Decor & lighting*, plus living/dining/kitchen): area rug · potted plant (olive, fiddle-leaf fig, kentia palm, monstera, snake plant) · wave sheer curtain (± side panels) · framed artwork (9 original abstract prints) · feature wall (timber slats, fluted, backlit shoji, stone/plaster slab) · designer pendant (washi lantern, opal globe, globe cluster, linear bar, rattan dome, mini cone) · table lamp · table styling · throw cushions · lounge chair (upholstered / cane) · curved sofa · round pedestal table · recessed downlight array · perimeter cove light · kitchen wall unit (doors + under-light / open shelves / integrated hood).

**New finishes**: floors limed oak, smoked oak, teak, oak herringbone, walnut herringbone, honed travertine, polished Calacatta, terrazzo, polished concrete, basalt. Walls lime wash, microcement, marble slab, zellige. Materials linen, bouclé, velvet, jute, rattan cane, washi paper, brushed brass, black steel, marble, travertine, terrazzo, honed dark stone.

**Photographed views**: Living, TV wall, Dining & kitchen, Main bedroom: a level camera at 1.24–1.32 m, a wide lens (≈60° vertical at 16:10) and a vertical lens shift, so verticals stay vertical as in architectural photography.

**Rendering**: progressive path tracing (three-gpu-pathtracer 0.0.23) on the viewer's GPU.
- Sky models per mood (day ≈ 7 000 cd/m² at the horizon; golden hour with a WNW sun at 9°; blue hour ≈ 100 cd/m²).
- Real lamp levels, and median-metered exposure.
- Closed lamp shades emit by themselves. Downlights become individual spot lights in the tracer.
- Covers are developed once per device and cached in IndexedDB (key = scheme + version + plan hash).

**Apply**: *full design* replaces the furniture, finishes and lighting; *finishes only* keeps your furniture and layout. Each is one undo step. A preview is never saved: App.save() persists the state captured when the Showcase opened.

**Saved renders** (rev. 3.1): every finished render (a design × view that reaches its Draft or Final sample target) is stored on the device in IndexedDB as a JPEG with its quality, sample count, size and date. The key is design + view + scheme/renderer version + plan geometry. Opening that view again shows the saved image instantly, without tracing. The saved image is reused when it is at least as good as the quality asked for and at least 70 % of the stage's width; otherwise the view is traced again. ↻ Re-render forces a fresh trace and replaces the saved image. A finished render of a design's cover view also becomes its gallery cover. The gallery shows how much is stored and has *Clear saved renders*. The app asks the browser to keep the storage persistent (navigator.storage.persist). A render left before it finishes is not saved.
