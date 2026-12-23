# CADDY: shared 3D viewer

- `viewer/caddy.js` is the single source of the CADDY 3D viewer (Noah & Grey and Hash Inc.) (Fusion-style navigation, view cube, cross sections, render modes). Every model page imports it from jsdelivr as the npm package `caddy3d@1` (artifact pages block jsdelivr `/gh/` paths; `/npm/` is allowed). Never copy the viewer code into a model page.
- Model pages contain only the import map, `const MODEL={...}` and `mount(MODEL)`. See `examples/incense-holder.html`.
- Keep the MODEL format backwards compatible within a major version. A breaking change needs a new file (viewer/caddy2.js).
- Release: bump the version in package.json, `VERSION` in caddy.js and viewer/version.js (all must match), commit to main, `git push origin main:stable`. The GitHub workflow publishes to npm (needs the NPM_TOKEN secret). The workflow then clears the jsDelivr cache itself. Fallback for a page that can't use the CDN: `python3 tools/inline.py`.
- Test locally before releasing: serve the repo, map `caddy` to `./viewer/caddy.js` and three to a local copy, open the example, and check the console. In Claude's cloud sandbox cdn.jsdelivr.net is blocked, so npm-install three@0.160.0 and run headless Chrome.
- Performance comes first. The section slider must stay live: no `material.needsUpdate` or panel rebuild on every move.
- All per-triangle work goes through the geometry kernel at the top of caddy.js (`measure`, `edgesOf`, `treeOf`, `rayHit`, `planeCut`): typed arrays only, no per-triangle objects, no THREE.Raycaster or EdgesGeometry on model meshes. Picking and cuts use each part's tree (`treeFor(c)`).
- Nothing renders unless `redraw()` is called; there is no idle frame loop. `build(changed)` rebuilds only parts whose recorded parameter reads include the changed key; show/hide calls `refit()` and rebuilds nothing.
- Before a release run the old-vs-new checks: same picks, areas, edges and screenshots as the last release, and the timing table (hover, slider, hide, section move, scan, load) must not get worse.
- Model pages published as artifacts declare `{"db":{},"assets":{},"downloads":{}}` (declare before publishing code that uses a new capability). Never declare comments.
- Feedback lives on the model: when the person writes in the thread, db_list the artifact's `notes` collection (open = status "open"), read each note's `shot`/`imgs` (`/_blob/<id>`, read_asset) and db_get `state/view` (their current parameters, section, render mode, hidden parts, camera). Make every open change in the MODEL (bake changed parameters into it), append one version, republish, then db_write each handled note with `status:"done"` and a one-line `reply`, and reply in the thread by note number. A pasted sheet image is the same notes by hand (no 3D points: ask or infer from the image).
- `docs/model-rules.md` is the rule book every model thread reads (the plugin's caddy-3d-viewer skill only points to it on raw.githubusercontent.com, stable branch). Change thread behaviour there, not in the plugin, and push to stable.
- Self-update: browsers may keep `caddy3d@1/viewer/caddy.js` for up to 7 days. When loaded from that alias URL, `mount` first imports `caddy3d@1/viewer/version.js?t=<now>` (never browser-cached; 1.5 s timeout) and, if a newer 1.x exists, mounts with that exact version instead. Keep `mount`'s signature and `version.js` stable within major 1.

# Slicer A1 (`slicer/`)

- A separate tool for the Bambu Lab A1; nothing in `slicer/` is in the `caddy3d` npm package and it never changes `viewer/caddy.js`. Read `slicer/README.md` first.
- Never commit `slicer/profiles/bambu-a1.json` (Bambu's AGPL profile data). Build it with `node slicer/tools/make-profile.mjs`; ship it only inside the private artifact.
- Same performance rules as the viewer: render on demand; the layer slider, toggles, face states and sections change a draw count, a uniform or one texel, never geometry.
- Several parts: the engine cuts and plans each different shape (mesh, turn, scale, open faces) once, in the part's own frame, and sets it down at every place it stands. Moving a part must only re-write the G-code, and copies must share GPU buffers. One print file per plate.
- Pen plotter (`slicer/plot/`): a plot never heats the nozzle or feeds filament, homes Z only at the plate's front edge (the pen hangs in front of the nozzle), and moves across only with the pen up. `plot.test.mjs` runs the file on paper to hold this; keep it that way.
- Before publishing run `node --test slicer/test/engine.test.mjs slicer/test/plot.test.mjs`, `python3 slicer/test/bridge_test.py` and `node slicer/test/page-check.mjs`. Bump `TOOL` and `HISTORY` in `slicer/app.js` and the `tool-version` meta in `slicer/index.html`.
- Starting a print, pausing, stopping or jogging a real printer is the person's action, never a test step.
