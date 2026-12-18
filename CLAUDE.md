# CADDY: shared 3D viewer

- `viewer/caddy.js` is the single source of the Hash Inc. 3D viewer (Fusion-style navigation, view cube, cross sections, render modes). Every model page imports it from jsdelivr (`gh/pakmanscoop/CADDY@stable`). Never copy the viewer code into a model page.
- Model pages contain only the import map, `const MODEL={...}` and `mount(MODEL)`. See `examples/incense-holder.html`.
- Keep the MODEL format backwards compatible within a major version. A breaking change needs a new file (viewer/caddy2.js).
- Release: bump `VERSION` in caddy.js, commit to main, `git push origin main:stable`, then ask the user to open `https://purge.jsdelivr.net/gh/pakmanscoop/CADDY@stable/viewer/caddy.js` (the sandbox can't reach it). Tag pushes are blocked from Claude's sandbox; the user can tag on GitHub if wanted.
- Test locally before releasing: serve the repo, map `caddy` to `./viewer/caddy.js` and three to a local copy, open the example, and check the console. In Claude's cloud sandbox cdn.jsdelivr.net is blocked, so npm-install three@0.160.0 and run headless Chrome.
- Performance comes first. The section slider must stay live: no `material.needsUpdate` or panel rebuild on every move.
- After publishing a model page as an artifact, declare `{"comments":{"customAnchors":true},"assets":{}}` on it so the comment tool works.
- When a comment wakes you on a model: read_comments for the thread, parse the anchor (`Parts · kind @ x,y,z`), read the detail line (version, camera, section, image /_blob/ urls), look at the images with read_asset, change the MODEL, append a version, republish, and reply in the thread.
