/* =====================================================================
   13. BOOTSTRAP
   ===================================================================== */
try { new App().init(); }
catch (e) {
  console.error(e);
  const l = document.getElementById('loading'); if (l) l.innerHTML = `<div style="max-width:420px;text-align:center;line-height:1.5"><b>Could not start the 3D engine.</b><br>${esc(e.message)}<br><small>Use a recent desktop browser with WebGL enabled.</small></div>`;
}
