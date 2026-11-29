#!/bin/bash
# Concatenates src/ into the single-file app (index.html). Optional: with three, three-mesh-bvh and
# three-gpu-pathtracer installed in node_modules (npm install), also writes test.html that loads them locally.
set -e
cd "$(dirname "$0")"
SRC="src/01_core.js src/02_materials.js src/03_arch.js src/04_furnlib.js src/04b_decor.js src/05_furniture.js src/06_camera.js src/06b_avatar.js src/07_systems.js src/08_ui.js src/09_app.js src/10_designs.js src/11_render.js src/12_showcase.js src/13_boot.js"
{ cat src/00_head.html; echo '<script type="module">'; for f in $SRC; do cat "$f"; done; echo '</script>'; echo '</body>'; echo '</html>'; } > index.html
if [ -d node_modules/three ]; then
  sed -e 's#https://cdn.jsdelivr.net/npm/three@0.160.0/#/node_modules/three/#g' \
      -e 's#https://cdn.jsdelivr.net/npm/three-mesh-bvh@0.7.8/#/node_modules/three-mesh-bvh/#g' \
      -e 's#https://cdn.jsdelivr.net/npm/three-gpu-pathtracer@0.0.23/#/node_modules/three-gpu-pathtracer/#g' index.html > test.html
fi
wc -c index.html
