# CADDY

The Hash Inc. 3D sheet viewer, in one file that every model page loads. Fix or improve the viewer here once, and every model picks it up on its next load. Plugins and threads don't need updating.

## How a model page uses it

```html
<script type="importmap">{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/",
  "caddy":"https://cdn.jsdelivr.net/gh/pakmanscoop/CADDY@1/viewer/caddy.js"}}</script>
<script type="module">
import {mount,lathe,meshB64,THREE} from 'caddy';
const MODEL={ /* name, material, versions, components, sections */ };
mount(MODEL);
</script>
```

See `examples/incense-holder.html` for a complete page. The MODEL format is documented at the top of `viewer/caddy.js` and in the `hash-3d-viewer` skill.

## Versions

- `@1` follows the newest `v1.x.y` tag. Pages using it update by themselves, normally within a few hours of a new tag.
- To freeze a model, pin an exact tag, e.g. `@v1.0.0`.
- A breaking change to the MODEL format bumps the major version (`v2.0.0`), so `@1` pages keep working.

## Releasing a change

1. Edit `viewer/caddy.js`, test `examples/incense-holder.html` locally, and bump `VERSION` in the file.
2. Commit, then tag: `git tag v1.0.1 && git push origin main --tags`.
3. Optional, to skip the cache wait: open `https://purge.jsdelivr.net/gh/pakmanscoop/CADDY@1/viewer/caddy.js`.

The repo has to be public for jsdelivr to serve it. Models stay in their own pages, so only the viewer code is public.
