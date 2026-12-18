# CADDY

The CADDY 3D sheet viewer (for Noah & Grey and Hash Inc. models), in one file that every model page loads. Fix or improve the viewer here once, and every model picks it up on its next load. Plugins and threads don't need updating.

## How a model page uses it

```html
<script type="importmap">{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/",
  "caddy":"https://cdn.jsdelivr.net/npm/caddy3d@1/viewer/caddy.js"}}</script>
<script type="module">
import {mount,lathe,meshB64,THREE} from 'caddy';
const MODEL={ /* name, material, versions, components, sections */ };
mount(MODEL);
</script>
```

See `examples/incense-holder.html` for a complete page.

## Feedback rounds

Feedback goes into the model's Claude thread as one message, not as artifact comments.

1. The speech-bubble tool (M) picks a part, or a rectangle, ellipse or lasso area. A note card opens with a snapshot of the view (selection marked). Draw on it, paste/drop/attach photos, type the note, "Add to round" (Cmd/Ctrl+Enter). The tool stays on for the next note.
2. Each note gets a numbered pin on the model. The Round list (menu > Round) edits or removes notes. The round is kept in the browser (localStorage, per model) until you clear it.
3. When the round is done: "Copy sheet" puts one PNG on the clipboard (all notes, numbered, with snapshots, drawings and photos). Paste it into the thread. Then "Copy text" and paste the numbered notes (parts, 3D point in mm, camera, section) under it, plus your own message. "Save sheet" downloads the PNG if the clipboard is blocked.

Claude reads the sheet image and the text together and makes all changes as the next version. No artifact capabilities are needed (downloads is used if declared).

The MODEL format is documented at the top of `viewer/caddy.js` and in the 3D viewer skill.

## Releases (npm)

Claude's artifact pages only allow scripts from known CDN paths: `cdn.jsdelivr.net/npm/...` works, `cdn.jsdelivr.net/gh/...` is blocked. So the viewer ships as the npm package **caddy3d**:

- Model pages load `caddy3d@1`, which follows the newest 1.x release, so they update by themselves.
- Pushing to the `stable` branch runs `.github/workflows/release.yml`, which publishes the version in `package.json` to npm. It needs an `NPM_TOKEN` repository secret (an npm automation token).
- To freeze a model, pin an exact version, e.g. `caddy3d@1.1.0`.
- Keep the MODEL format backwards compatible within 1.x. A breaking change is 2.0.0, so `@1` pages keep working.

## Releasing a change

1. Edit `viewer/caddy.js` and test `examples/incense-holder.html` locally.
2. Bump the version in both `package.json` and `VERSION` in caddy.js (the workflow checks they match).
3. Commit to `main`, then `git push origin main:stable`. The workflow publishes it.
4. To skip the cache wait, open `https://purge.jsdelivr.net/npm/caddy3d@1/viewer/caddy.js`.

If a page can't use the CDN, `python3 tools/inline.py page.html out.html` makes a self-contained copy with the viewer inlined.
