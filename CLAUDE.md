# CADDY: shared 3D viewer

- `viewer/caddy.js` is the single source of the Hash Inc. 3D viewer (Fusion-style navigation, view cube, cross sections, render modes). Every model page imports it from jsdelivr (`gh/pakmanscoop/CADDY@1`). Never copy the viewer code into a model page.
- Model pages contain only the import map, `const MODEL={...}` and `mount(MODEL)`. See `examples/incense-holder.html`.
- Keep the MODEL format backwards compatible within a major version. A breaking change needs a new major tag.
- Release: bump `VERSION` in caddy.js, commit, tag `v1.x.y`, push tags, then purge `https://purge.jsdelivr.net/gh/pakmanscoop/CADDY@1/viewer/caddy.js`.
- Test locally before tagging: serve the repo, map `caddy` to `./viewer/caddy.js` and three to a local copy, open the example, and check the console. In Claude's cloud sandbox cdn.jsdelivr.net is blocked, so npm-install three@0.160.0 and run headless Chrome.
- Performance comes first. The section slider must stay live: no `material.needsUpdate` or panel rebuild on every move.
