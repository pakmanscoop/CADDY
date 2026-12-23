
# CADDY 3D viewer: rules for model threads

This file is the live rule book for every Claude thread that makes or changes a 3D model for Pakho (Noah & Grey and Hash Inc.). The `caddy-3d-viewer` skill only points here, so changes to this file reach every thread without a plugin re-upload. It lives at `docs/model-rules.md` in github.com/pakmanscoop/CADDY (branch `stable`).

**Start every model page from the template** `examples/incense-holder.html` in the same repo (https://raw.githubusercontent.com/pakmanscoop/CADDY/stable/examples/incense-holder.html): keep its import map, replace the `MODEL` block, keep `mount(MODEL)`, and set `<meta name="caddy-viewer" content="V15 <date> · caddy3d@1">` in the head. The viewer itself (navigation, sections, view cube, notes) is `viewer/caddy.js`, loaded from npm `caddy3d@1`; never copy it into a page. The sections below describe what it does, so you can explain it and write MODEL blocks for it.

**Viewer changes** (new features, fixes) are made only in the CADDY repo and released to npm, normally from the person's viewer thread. A model thread that needs a viewer change says so to the person rather than patching a page.

## Navigation (non-negotiable)

1. **Left click selects a component.** Click empty space to clear. The selected part shows in the right column with:
   - volume (cm³), mass if a density is known (g), size X / Y / Z (mm), surface area, centre of mass, and section area when a section is on
   - that part's own adjustable parameters (slider plus typed number, with unit). Changing one rebuilds the geometry and every readout.
   - With nothing selected the column shows assembly totals.
   - Left drag pans (middle drag too). A click is under 5 px of movement.
2. **Right drag orbits around the point under the mouse** at press: the surface point hit (a section cap counts), or, over empty space, the point on a plane through the model centre under the cursor. That point stays put on screen while orbiting. Turntable orbit around world Y, pitch clamped at straight up and down, a small pivot marker while dragging. The context menu is blocked on the canvas.
3. **Scroll zooms toward the cursor**, not the screen centre. The point under the cursor stays fixed: the camera moves along the cursor ray toward the surface hit, or toward a plane through the model centre if nothing is hit. Handle trackpad pinch (`ctrlKey` wheel) and line/page delta modes.
4. Keys: F fit, H home, Esc clear selection, V hide the selected part or group (V again with nothing selected brings back what was last hidden), C colour mode, P details panel. Keys work anywhere on the page except in text inputs. Touch: one finger orbits, tap selects, pinch zooms and pans.
5. **No navigation instructions on screen.** No hint line, no keys panel. Pakho knows the controls.

## Overlays on the 3D window

- Keep overlays small and quiet. No text buttons where an icon will do; every icon has a tooltip.
- **Top left: component tree** at 50% opacity, full opacity when the mouse is within 40 px of it or it has focus. One row per main component, click to select (click again to clear), isolate icon (shows on row hover; shows only that part or group, click again to show all) and eye icon to hide or show. Groups (a set of glass tubes, screws, magnets) show as one row with a count and a chevron. Clicking the group selects all its members and shows combined properties. The chevron expands it to the individual parts, each selectable and hideable. Clicking a part in the viewport opens its group in the tree.
- **Bottom left: one small toolbar** (26 px tall): section X / Y / Z (each toggles that centre plane, underlined in its axis colour, click again to turn off), a sections icon that opens a small popover (all centre and critical sections with notes, least-material scan X / Y / Z, section area per part), a divider, then icon buttons for fit, edges, grid, selection box and colour mode. Toggles dim when off.
- **Colour mode toggle** (C key): material colours (default) or component colours, where every part is shown in its assigned section cap colour so you can tell components apart. Tree and selection swatches follow the mode.
- **Bottom right: details panel button** (P key) shows or hides the right column.
- **Section strip**: while a section is on, a slim strip sits just above the toolbar with the section name and plane position, offset slider and number, flip side, look at cut, and off. All section controls live here, never in the right column.
- **Top right: view cube.** Click a face, edge or corner to turn to it. The only extra control is a home icon just off the cube's top-left corner, shown while the cursor is over the cube area (always on touch screens). No roll or face arrows (user, 2026-12-19).

## View cube

- Top right of the 3D window, like Fusion 360. Faces FRONT, BACK, LEFT, RIGHT, TOP, BOTTOM. Axis triad on the cube: X red, Y green, Z blue.
- Axes: **Y up, Z front (+) to back (−), X left (−) to right (+).** Front view looks along −Z.
- Clicking a face, edge or corner animates to that view (26 views). Top view keeps the front at the bottom of the screen.

## Cross sections

- Always offer the three centre planes: X, Y and Z through the model's bounding-box centre.
- Always add one or two **critical sections** chosen for the object: the least material, the thinnest wall, a neck, a web between holes, a glue joint, a magnet pocket. Name each and give a short note saying why ("least brass", "between stick hole and pin"). Put them in `MODEL.sections`.
- Also keep the **Find least material along X / Y / Z** scan: it sweeps the plane through the selected part (or the assembly), skips 6% at each end, and adds the minimum-area plane as a section.
- Caps are filled per component with stencil capping, in a distinct high-contrast colour per part (`CAPS` palette, or `cap:'#hex'` per part). Never use near-identical cap colours on touching parts.
- **Hatching is drawn in screen pixels** by the cap shader (`hatchMat`): thin crisp lines at constant spacing whatever the zoom, Fusion style, anchored to the model's projected centre. Each component spec gets its own angle and spacing from `HATCH` (45° / 135°, then wider gaps), so touching parts never hatch alike. Never go back to a canvas texture: it blurs and fattens when zoomed and shimmers when zoomed out.
- Each cut gets a 1 px ink outline per part (`sectionSegs`), so part boundaries read clearly. Selected and hovered caps tint toward the accent red.
- **No flicker:** camera near/far are set every frame from the model's bounding sphere (never a fixed tiny near plane), and the clipping plane is nudged by diag × 3.7e-6 so it never lies exactly on a mesh face or lathe seam.
- **Slider must stay live and smooth:** never set `material.needsUpdate` or rebuild panels on every slider move; only the plane, cap transforms and (once per frame) the outline change.
- The active section has an offset slider, flip side, look-at-cut (in the strip), and the selected part's section area in mm² in the Selection block (no per-part area list in the popover, user 2026-12-19).
- Clicking on a cap selects that part.

## Right column (details panel)

- **Hidden by default.** The button at the bottom right of the 3D window (or P) slides it out. Drag its left edge to resize (300 px to 60% of the window, max 900 px; arrow keys on the focused edge); the width is remembered in localStorage.

- **Title block**: Part, Material, Date (of the latest version), Version history (latest version and note; expands to the full list). Ref, units and note sit in a collapsed "Details" block underneath.
- **Selection**: name, material. Then Size X, Size Y, Size Z (and section area when a section is on). Then a gap and a collapsed "Volume · mass" row that shows both values in its summary and expands to volume, mass, surface and centre of mass. Then the part's parameters.
- No Cross section block (sections live in the bottom-left toolbar, popover and strip), no View block (those toggles live in the toolbar) and no navigation help.

## Layout and style (Hash Inc.)

- Everything outside the 3D window follows the `hash-tool-style` skill in this plugin (tokens, components, logo). This skill only adds the 3D rules.

- The 3D window fills the page, **sticky**, full viewport height. When the details panel is open it sits on the right (380 px by default, resizable) and scrolls with the page. Below 860 px wide it stacks, viewer on top at 60vh.
- Wheel over the viewer zooms (preventDefault). Wheel over the column scrolls.
- Tokens come from hashinc.xyz (`src/styles/global.css`): Source Code Pro; bone #f2efe7 ground, ink #1a1814, muted #8a8375; hairlines 0.5px rgba(26,24,20,.45); uppercase labels at 0.22em tracking. Dark theme: bone on #100e0a. Selection and pivot use accent red #b2401f. Section caps use the Glitch palette (#e3b505, #17a2a2, #d81e5b, #3da35d, #2660a4, #7b4fbf). Axes: X #d81e5b, Y #3da35d, Z #2660a4.
- All style values are CSS custom properties in the first `<style>` block. Change them there only.
- Units are mm unless Pakho says otherwise. Show "mm · Y up" in the viewer corner.

## Render modes

- Toolbar button after the colour toggle (R key, Shift+R back) cycles four modes; the choice is remembered in localStorage. **CAD is the default** because performance comes first.
  1. **CAD**: flat studio light, no tone mapping.
  2. **Studio**: RoomEnvironment reflections (PMREM, built once), ACES tone mapping at 0.88 exposure, per-material presets, soft contact shadow baked from below and re-baked only when the model changes.
  3. **Studio + texture**: procedural wood grain and fine turned/brushed metal marks in the material shader (solid 3D noise in world space, so no UVs are needed).
  4. **Studio + texture + shadows**: one fixed sun with a 2048 PCF soft shadow map. `shadowMap.autoUpdate` is off; the map re-renders only when the model, visibility or cut changes (not while the section slider is moving, and never on orbit).
- Presets come from the part's `material` name: brass/bronze/copper and steel/aluminium are metals, oak/walnut/ply etc. are wood, glass/acrylic are clear, ceramic gets a clearcoat. Override with `finish:{metalness,roughness,clearcoat,kind}` (kind 0 plain, 1 wood, 2 turned metal) and set the grain or turning axis with `grain:'x'|'y'|'z'` (default y).
- Section caps, outlines, edges, grid and the view cube are never tone mapped, so hatching looks the same in every mode. No screen-space ambient occlusion: it fights the stencil caps and costs every frame.

## Feedback saved on the model

- Toolbar speech-bubble or M (always this default): click picks a part, drag draws a rectangle. Its menu is icons only, two rows: part-or-box (wide), ellipse, lasso; then Round with its note count. Area snapshots show only the dashed outline (no red part highlight). A note card opens with a snapshot (selection marked); the person draws on it, attaches photos, types a note, "Add to round". Numbered pins on the model (shown only while the notes tool or Round list is open); Round list (menu > Round) edits or deletes.
- **After publishing a model page, declare `{"db":{},"assets":{},"downloads":{}}`** (on an existing page gaining these: declare first, then publish). Never declare comments. Then every note is saved in the artifact's db as it is added (collection `notes`, one doc per note: parts, kind, point mm, camera, section, note, shot and imgs as `/_blob/<id>`, status, reply, created), and the panel settings in doc `state/view` (ver, params, render, section, hidden parts, camera).
- **Whenever the person writes in a model's thread**, db_list `notes` on that artifact. For each note with status "open": read its images with read_asset, act on it. Also db_get `state/view`: if params differ from the MODEL and the person wants them kept, bake them into the MODEL. Make all changes as one new version, republish, then db_write each handled note `merge {status:"done", reply:"<one line>"}` (with ifVersion), and reply in the thread by note number. Leave notes you can't act on open and ask about them.
- Copy / Save (round list) give the same notes as one image by hand (works outside artifacts too).

## Keeping existing models up to date

- Since V15 the template is short: an import map that loads three@0.160.0 and `caddy` = `https://cdn.jsdelivr.net/npm/caddy3d@1/viewer/caddy.js?r=1`, then `const MODEL={...}` and `mount(MODEL)`. Never copy viewer code into a page. Pages on `caddy3d@1` pick up every 1.x viewer release by themselves (from 1.4.4 the viewer checks for a newer 1.x on every load, past the browser's 7-day cache).
- When you republish a page whose `caddy` URL lacks `?r=1`, change it to the template's URL (browsers may still hold a pre-1.4.4 copy of the old URL that cannot self-update). Change nothing else for this.
- **Whenever you change an existing 3D page**, check its `caddy-viewer` (or older `hash-viewer`) meta. Anything before V15 has the viewer inlined: move it onto the short template (keep its `MODEL` block and helpers, change nothing else), declare `{"db":{},"assets":{},"downloads":{}}` first (read_declaration; drop comments), then republish to the same artifact. Add a version entry "Viewer moved to caddy3d" and say so in one line.
- Always republish model changes to the model's existing artifact (same slug): its notes and saved settings live there, and a new artifact starts empty.
- Viewer changes go in github.com/pakmanscoop/CADDY (`viewer/caddy.js`, bump package.json + VERSION, push main and main:stable). The workflow publishes to npm and clears the jsDelivr cache itself, so every page on `caddy3d@1` gets it within minutes. `tools/inline.py` makes a self-contained page only for places that can't load the CDN.
- Rule changes: edit this file and push to `stable`. Threads read it fresh each time.
- Template history: V4–V14 (2026-12-16 to 18) inlined template: section hatching, orbit at cursor, details panel, render modes, Retina sharpness, feedback notes saved on the artifact. V15 (2026-12-18) viewer loads from npm `caddy3d@1` (CADDY 1.3.1).

## Writing the MODEL block

```js
const MODEL={
  name:'…', ref:'…', material:'…', note:'…',
  versions:[{v:'V1',date:'2026-12-14',note:'First pass'}],   // append one per revision
  components:[
    {id:'base', name:'Base', material:'Oak', density:0.75, color:'#c9a676', cap:'#f2a33a' /*optional*/,
     params:[{key:'d',label:'Diameter',min:40,max:140,step:0.5,value:90,unit:'mm'}],
     build:P=>geometry /* closed, consistently wound, in world position, mm */}
  ],
  sections:[{name:'Stem neck', axis:'y', at:P=>…, note:'least brass'}]
};
```

- **Text and list parameters (CADDY 1.6+):** besides sliders, a param can be `{key:'msg',label:'Message',type:'text',value:'Christmas 2026',max:40}` (a text box, `P[id][key]` is the string; add `lines:3` for a multi-line box, line breaks arrive as `\n`) or `{key:'font',label:'Font',type:'select',options:['Inter','Lora'] or [{value:700,label:'Bold 700'}],value:'Inter'}` (a dropdown, `P[id][key]` is the option's value). Use them for wording, fonts and named choices instead of numbered sliders.
- **Buttons, conditions, folding groups, Configuration (CADDY 1.7+):** `type:'choice'` takes the same `options` as select and shows them as buttons (an option may add `color:'#hex'` for a swatch); use it for design types and short named lists, select for long lists. Any param can have `show:P=>bool` (hidden unless true; use it so each design only shows its own settings) and `label` can be a function of P. `{g:'Heading'}` inside a params list starts a folding group (first group open, `open:true|false` overrides; open state is remembered). `config:true` moves a param into the Configuration block at the top of the panel, always visible whatever is selected: put the main design choices there ("Design", "Made in", "Pattern").
- **Export (CADDY 1.8+):** the panel has an Export block: binary STL (mm, Z up, on the bed) of each part, one member or all of a group, or everything shown, built from the live parameters. It saves through the `downloads` capability, so keep it declared. These meshes are the viewer's (parts may overlap, cuts drawn as inlays), so also ship the exact CAD files with the page (publish them beside index.html, e.g. `files/x.stl`) and list them as `MODEL.files:[{label,href:'files/x.stl',note}]`: they show as Print files. Better (1.9+): `MODEL.exports:[{label,filename:P=>'x.stl',note,build:async P=>Blob|ArrayBuffer}]` builds a print-ready file from the person's current settings (e.g. exact CSG with manifold-3d); these show first, fixed `files` after them as Fixed files. Fixed files never follow the sliders, so label them with the settings they were made with.
- **Reroll (CADDY 1.9+):** `{key:'rr',label:'Reroll',type:'reroll',targets:[{key:'seed',label:'Arrangement',max:999}]}` shows a button per target that sets that number param (same part) to a new random value; use it for seeds.
- **Presets (CADDY 1.7+):** `MODEL.presets:[{name,note,params:{compId:{key:value}}}]` are the model's own designs, shown as buttons in the Presets block; keys left out use the param defaults. The person can also Save as new, Save over (after changing a loaded preset), delete with ×, Undo, and Restore from the Deleted list; nothing is ever thrown away. On an artifact with db these live in the `presets` collection (`{name,params,ver,created,deleted,why}`; `deleted` 0 = live), so read them when the person mentions a preset by name. `state/view` carries `preset`, `presetName` and `presetChanged`. When a preset they saved should become a built-in design, copy its params into `MODEL.presets`.
- **Groups:** `count:5, item:'Tube'` repeats one spec as a group with shared parameters; `build(P,k)` gets k = 0..4. Or give different specs the same `group:'Hardware'`. Selecting one member still shows the shared params, with a line saying they're shared.
- `P[id][key]` holds every value, so one part can depend on another part's parameters (a stem's height moves the dish).
- Geometry must be closed and consistently wound, or volume and section area come out wrong. `lathe([[r,y],…])` makes turned parts: list the profile counter-clockwise in (r, y), starting and ending on the axis.
- Parts made in CAD: tessellate the STEP in the workspace, then `build:()=>meshB64(vertsBase64, indicesBase64)` with `params:[]`. For large meshes, publish them as a JSON file beside the page and fetch it.
- **Versions:** every time you change a model for Pakho, append `{v, date, note}` to `MODEL.versions` (V1, V2, …, today's date, a few words on what changed).
- Clamp parameters inside `build` so no combination makes a broken solid (a neck wider than its shaft, a hole through a floor).
- `build` must depend only on `P` and `k` (no outside variables that change). The viewer records which parameters each part reads and, when a slider moves, rebuilds only the parts that read it.

## Before delivering

- Open it once: select a part and a group, expand the group, right-drag, scroll at an off-centre point, turn on each section, click the cube. Check the browser console for errors.
- Check one number by hand (a cylinder's section area, a volume).
- Publish as an artifact (hand-built page). Three.js comes from `cdn.jsdelivr.net/npm/three@0.160.0` through the import map. The viewer comes from `cdn.jsdelivr.net/npm/caddy3d@1`. No other hosts.
- After publishing, declare `{"db":{},"assets":{},"downloads":{}}` (on an existing artifact gaining them: declare first, then publish).
