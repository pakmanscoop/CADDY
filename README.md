# CADDY

The CADDY 3D sheet viewer (for Noah & Grey and Hash Inc. models), in one file that every model page loads. Fix or improve the viewer here once, and every model picks it up on its next load. Plugins and threads don't need updating.

## How a model page uses it

```html
<script type="importmap">{"imports":{
  "three":"https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js",
  "three/addons/":"https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/",
  "caddy":"https://cdn.jsdelivr.net/npm/caddy3d@1/viewer/caddy.js?r=1"}}</script>
<script type="module">
import {mount,lathe,meshB64,THREE} from 'caddy';
const MODEL={ /* name, material, versions, components, sections */ };
mount(MODEL);
</script>
```

See `examples/incense-holder.html` for a complete page.

## Feedback rounds

Feedback stays in the model's Claude thread, not in artifact comments.

1. The speech-bubble tool (M): click a part, or drag a rectangle (ellipse and lasso are in its menu). A note card opens with a snapshot of the view (selection marked). Draw on it, paste/drop/attach photos, type the note, "Add to round" (Cmd/Ctrl+Enter). The tool stays on for the next note.
2. Each note gets a numbered pin on the model. The Round list (menu > Round) edits or removes notes.
3. **Saved on the model.** When the page is a Claude artifact that declares `{"db":{},"assets":{},"downloads":{}}`, every note (photos and snapshot uploaded as assets) is saved in the artifact's database as you add it, in collection `notes` (one doc per note: parts, kind, point, camera, section, note, shot, imgs, status, reply). Panel settings (parameters, render mode, section, hidden parts, camera) are saved to doc `state/view` every couple of seconds when they change. Settings come back on reload; parameters and hidden parts only while the model version is the same. Claude reads open notes with db_list when you next write in the thread, makes the changes, and sets `status:"done"` plus a short `reply` on each; done notes turn grey with a tick and the reply. Without those capabilities notes stay in the browser (localStorage); old local notes are uploaded on first load with db.
4. **Copy / Save (round list)** still work as a manual path: one PNG with every open note, numbered, to paste into a thread. Deleting a note also deletes its uploaded images.

The MODEL format is documented at the top of `viewer/caddy.js` and in the 3D viewer skill.

## Releases (npm)

Claude's artifact pages only allow scripts from known CDN paths: `cdn.jsdelivr.net/npm/...` works, `cdn.jsdelivr.net/gh/...` is blocked. So the viewer ships as the npm package **caddy3d**:

- Model pages load `caddy3d@1`, which follows the newest 1.x release, so they update by themselves.
- Pushing to the `stable` branch runs `.github/workflows/release.yml`, which publishes the version in `package.json` to npm. It needs an `NPM_TOKEN` repository secret (an npm automation token).
- To freeze a model, pin an exact version, e.g. `caddy3d@1.1.0`.
- Keep the MODEL format backwards compatible within 1.x. A breaking change is 2.0.0, so `@1` pages keep working.

## Releasing a change

1. Edit `viewer/caddy.js` and test `examples/incense-holder.html` locally.
2. Bump the version in `package.json`, `VERSION` in caddy.js and `viewer/version.js` (the workflow checks they match).
3. Commit to `main`, then `git push origin main:stable`. The workflow publishes it, then purges jsDelivr until `caddy3d@1` serves the new version.
4. Open pages switch on their next load: the viewer imports `caddy3d@1/viewer/version.js` (30 s cache) and mounts the newer exact version if there is one.

If a page can't use the CDN, `python3 tools/inline.py page.html out.html` makes a self-contained copy with the viewer inlined.

## Also here: Slicer A1

`slicer/` is a separate browser tool: an STL slicer for the Bambu Lab A1 with CADDY-style navigation, per-axis control, faces that can be left open to show the infill, and a printer link. It is not part of the npm package. See `slicer/README.md`.
