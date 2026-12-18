# CADDY

The Hash Inc. 3D sheet viewer, in one file that every model page loads. Fix or improve the viewer here once, and every model picks it up on its next load. Plugins and threads don't need updating.

## How a model page uses it

```html
<script type="importmap">{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/",
  "caddy":"https://cdn.jsdelivr.net/npm/hash-caddy@1/viewer/caddy.js"}}</script>
<script type="module">
import {mount,lathe,meshB64,THREE} from 'caddy';
const MODEL={ /* name, material, versions, components, sections */ };
mount(MODEL);
</script>
```

See `examples/incense-holder.html` for a complete page.

## Comments for Claude

The speech-bubble tool (M) picks a part, or a rectangle, ellipse or lasso area. It snapshots the view with the selection marked, lets you draw on it or paste/drop/attach an annotated image, then opens the artifact's comment box pinned to that 3D spot. "Send to Claude" there wakes the model's thread.

Each artifact page needs these capabilities declared once (Claude does this with `declare_capabilities` after the first publish):

```json
{"comments":{"customAnchors":true},"assets":{}}
```

A comment's anchor reads `Parts · kind @ x,y,z` (world mm), its detail line has the model version, camera, section, render mode and the image links (`/_blob/…`, read them with `read_asset`). The MODEL format is documented at the top of `viewer/caddy.js` and in the `hash-3d-viewer` skill.

## Releases (npm)

Claude's artifact pages only allow scripts from known CDN paths: `cdn.jsdelivr.net/npm/...` works, `cdn.jsdelivr.net/gh/...` is blocked. So the viewer ships as the npm package **hash-caddy**:

- Model pages load `hash-caddy@1`, which follows the newest 1.x release, so they update by themselves.
- Pushing to the `stable` branch runs `.github/workflows/release.yml`, which publishes the version in `package.json` to npm. It needs an `NPM_TOKEN` repository secret (an npm automation token).
- To freeze a model, pin an exact version, e.g. `hash-caddy@1.1.0`.
- Keep the MODEL format backwards compatible within 1.x. A breaking change is 2.0.0, so `@1` pages keep working.

## Releasing a change

1. Edit `viewer/caddy.js` and test `examples/incense-holder.html` locally.
2. Bump the version in both `package.json` and `VERSION` in caddy.js (the workflow checks they match).
3. Commit to `main`, then `git push origin main:stable`. The workflow publishes it.
4. To skip the cache wait, open `https://purge.jsdelivr.net/npm/hash-caddy@1/viewer/caddy.js`.

If a page can't use the CDN, `python3 tools/inline.py page.html out.html` makes a self-contained copy with the viewer inlined.
