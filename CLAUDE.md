# CADDY: shared 3D viewer

- `viewer/caddy.js` is the single source of the CADDY 3D viewer (Noah & Grey and Hash Inc.) (Fusion-style navigation, view cube, cross sections, render modes). Every model page imports it from jsdelivr as the npm package `caddy3d@1` (artifact pages block jsdelivr `/gh/` paths; `/npm/` is allowed). Never copy the viewer code into a model page.
- Model pages contain only the import map, `const MODEL={...}` and `mount(MODEL)`. See `examples/incense-holder.html`.
- Keep the MODEL format backwards compatible within a major version. A breaking change needs a new file (viewer/caddy2.js).
- Release: bump the version in package.json and `VERSION` in caddy.js (must match), commit to main, `git push origin main:stable`. The GitHub workflow publishes to npm (needs the NPM_TOKEN secret). Then ask the user to open `https://purge.jsdelivr.net/npm/caddy3d@1/viewer/caddy.js`. Fallback for a page that can't use the CDN: `python3 tools/inline.py`.
- Test locally before releasing: serve the repo, map `caddy` to `./viewer/caddy.js` and three to a local copy, open the example, and check the console. In Claude's cloud sandbox cdn.jsdelivr.net is blocked, so npm-install three@0.160.0 and run headless Chrome.
- Performance comes first. The section slider must stay live: no `material.needsUpdate` or panel rebuild on every move.
- Feedback comes as a round pasted into the thread: one sheet image (numbered notes with snapshots, drawings, photos) plus "Copy text" lines (`n. Parts · kind @ x,y,z mm: note`, camera, section). Read both, make every numbered change in the MODEL, append a version, republish, and reply with what changed per number. Don't declare artifact comments.
