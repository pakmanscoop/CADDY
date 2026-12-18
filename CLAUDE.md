# CADDY: shared 3D viewer

- `viewer/caddy.js` is the single source of the Hash Inc. 3D viewer (Fusion-style navigation, view cube, cross sections, render modes). Every model page imports it from jsdelivr as the npm package `hash-caddy@1` (artifact pages block jsdelivr `/gh/` paths; `/npm/` is allowed). Never copy the viewer code into a model page.
- Model pages contain only the import map, `const MODEL={...}` and `mount(MODEL)`. See `examples/incense-holder.html`.
- Keep the MODEL format backwards compatible within a major version. A breaking change needs a new file (viewer/caddy2.js).
- Release: bump the version in package.json and `VERSION` in caddy.js (must match), commit to main, `git push origin main:stable`. The GitHub workflow publishes to npm (needs the NPM_TOKEN secret). Then ask the user to open `https://purge.jsdelivr.net/npm/hash-caddy@1/viewer/caddy.js`. Fallback for a page that can't use the CDN: `python3 tools/inline.py`.
- Test locally before releasing: serve the repo, map `caddy` to `./viewer/caddy.js` and three to a local copy, open the example, and check the console. In Claude's cloud sandbox cdn.jsdelivr.net is blocked, so npm-install three@0.160.0 and run headless Chrome.
- Performance comes first. The section slider must stay live: no `material.needsUpdate` or panel rebuild on every move.
- After publishing a model page as an artifact, declare `{"comments":{"customAnchors":true},"assets":{}}` on it so the comment tool works.
- When a comment wakes you on a model: read_comments for the thread, parse the anchor (`Parts · kind @ x,y,z`), read the detail line (version, camera, section, image /_blob/ urls), look at the images with read_asset, change the MODEL, append a version, republish, and reply in the thread.
