# CADDY

The Hash Inc. 3D sheet viewer, in one file that every model page loads. Fix or improve the viewer here once, and every model picks it up on its next load. Plugins and threads don't need updating.

## How a model page uses it

```html
<script type="importmap">{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/",
  "caddy":"https://cdn.jsdelivr.net/gh/pakmanscoop/CADDY@stable/viewer/caddy.js"}}</script>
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

## Channels

- Model pages load `@stable`, a branch that holds the released viewer. Pages update by themselves when `stable` moves, normally within a few hours, or straight away after a purge.
- `main` is where changes land first. Try a change on a model by pointing its import at `@main`.
- To freeze a model, point it at a commit hash or a tag (`@v1.0.0`) instead.
- Keep the MODEL format backwards compatible. A breaking change needs a new file (`viewer/caddy2.js`) so old pages keep working.

## Releasing a change

1. Edit `viewer/caddy.js`, test `examples/incense-holder.html` locally, and bump `VERSION` in the file.
2. Commit to `main`, then move `stable` to it: `git push origin main:stable`.
3. To skip the cache wait, open `https://purge.jsdelivr.net/gh/pakmanscoop/CADDY@stable/viewer/caddy.js` in a browser.

The repo has to be public for jsdelivr to serve it. Models stay in their own pages, so only the viewer code is public.
