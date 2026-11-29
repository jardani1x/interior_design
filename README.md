# Interior Design: HDB 4-Room 3D Designer & Showcase

A single-file, browser-based 3D designer for an HDB 4-room flat (93 m², traced from the floor plan) plus a **Showcase** of 15 complete interior schemes, ray-traced on your own device.

![Showcase gallery](docs/images/showcase-gallery.png)

## Run it
- Open `index.html` in a recent desktop or mobile browser (Chrome, Edge, Safari, Firefox). No build or install is needed.
- An internet connection is required: Three.js and the ray tracer load from jsDelivr.
- If your browser blocks module imports from `file://`, serve the folder instead: `python3 -m http.server` then open http://localhost:8000.

## What's in it
**Designer**
- 2D plan, 3D orbit, dollhouse, and walkthrough (first-person or third-person, with collisions; WASD or a touch joystick).
- A furniture library of 62 pieces with snapping, rotation, collision warnings, undo/redo, measuring and day/night lighting.
- Materials for floors, walls and furniture.
- Saves to localStorage; JSON import/export; PNG export. Mobile friendly.

**Showcase** (✦ tab)
- 3 collections × 5 schemes:
  - **Japandi & Minimalist:** Hinoki Light, Sumi Ink, Kyoto Stone, Quiet White, Wabi Clay.
  - **Modern Luxe & Contemporary:** Calacatta Noir, Champagne Hour, Graphite Gallery, Ivory Suite, Midnight Walnut.
  - **Scandinavian & Resort Living:** Nordic Morning, Fjord Sage, Bali Teak, Coastal Linen, Tropical Modern.
- Four photographed views per scheme: Living, TV wall, Dining & kitchen, Main bedroom.
- Progressive path tracing on your GPU, with Draft and Final quality.
- **Every finished render is saved on your device** (IndexedDB), so a view you have rendered opens instantly next time. *↻ Re-render* traces it again; *Clear saved renders* is in the gallery.
- **Apply full design** or **Apply finishes only** (keeps your layout). Each is one undo step. **Walk through it** previews without changing your design.
- Deep links: `index.html#showcase/<scheme>/<view>`, e.g. `#showcase/bali/living`.

| Golden hour (Bali Teak) | Daylight (Hinoki Light) |
|---|---|
| ![](docs/images/render-bali-teak-golden-hour.png) | ![](docs/images/render-hinoki-light-day.png) |

*These test renders were made at only 44 and 121 samples on a GPU-less machine, so they are grainy. On a real GPU the Final setting traces 700 samples (1,400 for dusk schemes) at screen resolution.*

## Source & build
- `src/`: the app as ordered modules (core, materials, architecture, furniture library, showcase pieces, furniture manager, camera, avatar, systems, UI, app, designs, renderer, showcase, boot).
- `bash build.sh` concatenates them into `index.html`. Optionally, `npm install` lets it also write `test.html`, which loads the libraries locally (used for headless testing).
- `DESIGN_SPEC.md`: the design rules (palette, gaps, datums, finishes), plus §7 on the showcase schemes and rendering.

## Libraries
- Three.js r160.
- three-gpu-pathtracer 0.0.23 + three-mesh-bvh 0.7.8. These are loaded lazily, only when a photoreal render starts.
- 0.0.23 reads `scene.backgroundRotation`, which three only added in r162, so the app adds default values for it at load.

## Known limits
- Dimensions follow the traced plan and are estimates; furniture, finishes and lighting are design proposals.
- Photoreal speed depends on the GPU; dusk scenes need the most samples. The first render compiles a large shader and can pause the page briefly.
- Without WebGL 2 float render targets, the Showcase falls back to live (rasterised) previews.
