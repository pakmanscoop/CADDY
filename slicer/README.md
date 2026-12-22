# Slicer A1

An STL slicer for the Bambu Lab A1 (0.4 mm nozzle) that runs in the browser. It looks and moves like the CADDY
viewer, and it is its own tool: nothing here is part of the `caddy3d` npm package.

What it does that the stock slicer does not:

- **Control per axis.** Layer height, first layer, top and bottom layers, Z offset and Z hop act on Z. Line widths,
  outline and hole tolerance act on X and Y. The infill cell has its own size in **X, Y and Z**, plus an angle. The
  model has its own position, turn and scale per axis. Every setting shows the axis it acts on.
- **Open and covered faces.** Click a face and press **O**. An open face gets no wall and no top or bottom skin, so the
  infill shows there. Side walls keep their full thickness up to the opening (plus an optional frame). Unmarked
  faces are covered, or the other way round ("Unmarked faces").
- **Live.** Every change re-slices in a worker; the toolpath preview, time and filament follow.

## Run it

```
cd slicer
node tools/make-profile.mjs      # once: builds profiles/bambu-a1.json (see "The A1 profile")
npm i three@0.160.0              # once, only for working without the CDN
node test/serve.mjs              # http://127.0.0.1:8080/
```

Without the profile the tool still slices and previews, and says that it cannot make a print file.

## Use it

| | |
|---|---|
| Left drag / right drag / wheel | pan / orbit about the point under the cursor / zoom toward it (as CADDY) |
| View cube | turn to a view. **F** fit, **H** whole plate |
| Click a face | select it. **O** open or cover, **L** lay it on the plate, **Esc** clear |
| **R** | toolpaths. Layer strip: slider, **↑ ↓** (Shift: 10), "this layer only" |
| X Y Z | section through model or toolpaths |
| **E D T** | face outlines, dimensions, travel moves |
| **P** | details panel: print summary, settings, model placement, printer |
| ⌘S / Ctrl S | save the print file (`name.gcode.3mf`) |

Drop an STL on the view, or use the folder button. The last model, its placement, its open faces and all settings
come back after a reload (browser storage only).

## Printing

Three routes, in the Printer block of the panel:

1. **Bambu Connect** (internet or Wi-Fi, printer in its normal mode). The print file is written to
   `Documents/Slicer A1` and handed to Bambu Connect with its `bambu-connect://import-file` link. Bambu Connect
   shows the job and sends it. This is Bambu's supported way in for other slicers.
2. **Wi-Fi, direct** (printer in LAN-only mode with Developer Mode on). `printer/bridge.py` uploads the file
   (FTP over TLS, port 990), starts it and reports status (MQTT over TLS, port 8883), and gives pause, resume, stop,
   home and X/Y/Z jog. Needs Python 3 on the computer. The printer signs its own certificate, so it is not checked:
   use it on a network you trust. The access code is kept in the browser's storage and passed to the helper on its
   input, never on a command line and never in a file.
3. **Save** the file, for the SD card or to open in Bambu Connect by hand. Works anywhere.

1 and 2 need the page installed as a desktop app from the Claude desktop app (a browser tab cannot write files or
start programs). In a browser the Print button saves the file instead.

**Not yet tried on a real A1, in Bambu Connect or in the installed app.** The file layout follows Bambu Studio
2.5's own `.gcode.3mf` and the checks below pass, but the first print should be a small part, watched.

To look at a saved file in Bambu Studio, use File > Open Project or drop it on the window (Import only reads
models and reports an empty file). V1.0 files opened as "The file does not contain any geometry data": their
settings table kept the reference project's six filament rows beside five filaments, which Bambu Studio's
`check_project_config` refuses. `engine/studio.js` now holds the rules Bambu Studio applies (read from its
source: `bbs_3mf.cpp`, `PresetBundle.cpp`, `Config.cpp`, `Plater.cpp`), the packer refuses to write a table that
breaks them, and the engine test runs them over a whole file.

## The A1 profile

The start, end, layer-change and timelapse G-code and the settings table the printer expects come from Bambu
Studio's profiles, which are AGPL-3.0. They are **not in this repository**. `tools/make-profile.mjs` downloads them
(Bambu Studio's repository, and the key list from the `bambox` package) and writes `profiles/bambu-a1.json`, which
is git-ignored. Ship that file only with a private copy of the tool.

## Files

```
index.html          page, house style (tokens and components pasted in)
app.js              state, navigator, toolbar, strips, settings panel, saved state
viewport.js         3D view: CADDY navigation with Z up, view cube, plate, model faces, toolpaths
mesh.js             STL reading, face finding, pick tree, placement, lay flat
settings.js         every setting, its range and the axis it acts on; filaments; the A1
engine/slice.js     mesh to layer outlines (keeps which stretch of outline belongs to an open face)
engine/plan.js      walls, open faces, skins, infill, print order
engine/infill.js    patterns: lines, grid, triangles, cubic, honeycomb, gyroid, diamond
engine/gcode.js     A1 G-code, time and filament, preview buffers
engine/template.js  Bambu/Slic3r placeholder language for the printer's own G-code
engine/pack3mf.js   .gcode.3mf: zip, MD5, PNG
engine/studio.js    the rules Bambu Studio applies before it accepts a print file, and its settings-line format
engine/job.js       the slicing job as messages (worker.js wraps it)
engine/clipper.js  clipper-lib 6.4.2 (BSL-1.0), wrapped as a module by tools/vendor-clipper.mjs
printer/link.js     Printer block: Bambu Connect, direct, save
printer/bridge.py   helper for the direct route (Python 3 standard library only)
```

Rules that keep it fast: nothing renders unless `redraw()` is called; the layer slider, line-type toggles, face
states and sections only change a draw count, a uniform or one texel; a speed or temperature change re-writes the
G-code without planning again; per-triangle work uses typed arrays.

## Checks

```
node --test test/engine.test.mjs   # 21 checks on shapes with known answers
python3 test/bridge_test.py        # the helper against a stand-in printer (17 checks)
node test/page-check.mjs           # the page in headless Chromium, both printer routes (42 checks; needs playwright)
```

## Publishing as an artifact

Publish every file listed above plus the built `profiles/bambu-a1.json`, keeping the folders. Serve
`printer/bridge.py` under that name or as `printer/bridge.py.txt` (the page tries both). Declare
`{"downloads":true,"desktop":{}}`. Keep the artifact private while it holds the profile.

## Not in V1

Supports, thin-wall and gap fill, ironing, arcs, multi-colour, more than one model on the plate, other printers
and nozzles. The time is an estimate.
