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
- **Several parts, several plates.** Open any number of STL files, copy parts, drag them over the plate, and let
  Arrange spread them out; what does not fit on one plate goes onto the next. Each plate is sliced, previewed,
  saved and sent on its own.
- **A pen plotter on the same plate.** Press **W** and the A1 draws SVG, DXF, HPGL and pictures with a pen, in a
  holder this tool also designs. See "Pen plotter".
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
| View cube | turn to a view. **F** fit the part in hand, **H** every plate |
| Click a part or a face | take the part in hand and select the face. **O** open or cover, **L** lay it on the plate, **Esc** clear |
| **M** | move tool: drag a part over its plate or onto another (an empty one waits at the end), arrows nudge 1 mm (Shift: 10) |
| **A** | arrange every part, on as many plates as it takes |
| **N** / **Delete** | copy / remove the part in hand |
| **R** | toolpaths. Layer strip: slider, **↑ ↓** (Shift: 10), "this layer only" |
| X Y Z | section through model or toolpaths |
| **W** | pen plotter on or off |
| **E D T** | face outlines, dimensions, travel moves |
| **P** | details panel: print summary, settings, model placement, printer |
| ⌘S / Ctrl S | save the print file of the plate in use (`name.gcode.3mf`). With Shift: one file per plate |

Drop STL files on the view, or use the folder button; each file becomes a part beside those already there. Every
part, where it stands, its open faces and all settings come back after a reload (browser storage only).

## Parts and plates

- The **part in hand** is the one the model rows, the face strip and the dimensions belong to. Its plate is the
  **plate in use**: the one that is sliced, previewed, saved and sent. Click a part, or its row in the navigator,
  to take it; taking a part on another plate switches plates.
- Plates stand side by side in rows of four. A plate left empty closes up.
- **Arrange** packs the parts' footprints as boxes, largest first, `Part spacing` apart (plus the brim), 3 mm in from
  the rim and clear of the corner the A1 keeps for its nozzle check. A part is turned a quarter only where that
  saves starting another plate. A part too large for the plate gets a plate of its own and is flagged. It packs
  boxes, not outlines: it will not tuck a small part inside a ring.
- A copy or a newly opened file is set down in the free place nearest the middle of the plate in use, or on the
  next plate when that one is full.
- **One print file per plate.** Bambu Studio's project file can hold several plates; this tool writes one plate
  per file so that every file is one print.
- Copies share their work: the engine cuts and plans each different shape (mesh, turn, scale, open faces) once,
  in the part's own frame, and sets the result down at every place it stands. Moving a part only re-writes the
  G-code. A full plate of 34 sample blocks re-slices in about a second.
- On each layer the parts are printed nearest first, starting with the one the nozzle is over. A shorter part
  simply stops. Parts are printed layer by layer together, not one after another.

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
   **Find printer**: a Bambu printer says who it is on the local network every few seconds (an SSDP-style
   `NOTIFY` to UDP ports 2021 and 1990). The helper listens for a few seconds and fills in the address and serial
   number, so only the access code is typed (printer screen: Settings > LAN Only Mode). With "Wi-Fi, direct"
   chosen the app looks by itself when it opens. The address used is the one the announcement came from, not the
   one written in it. macOS may ask once whether the app may find devices on the local network: it must be allowed.
3. **Save** the file, for the SD card or to open in Bambu Connect by hand. Works anywhere.

1 and 2 need the page installed as a desktop app from the Claude desktop app (a browser tab cannot write files or
start programs). In a browser the Print button saves the file instead.

Until it is connected the Printer block lists what is there and what is missing: browser tab or app, whether
Bambu Connect is in Applications, whether the helper started (or Python 3 was not found), the printer heard on
the network (and whether its LAN mode is off), and whether an access code is set.

**Not yet tried on a real A1, in Bambu Connect or in the installed app.** Finding the printer has only been
tried against a stand-in that sends the announcement a printer is documented to send. The file layout follows Bambu Studio
2.5's own `.gcode.3mf` and the checks below pass, but the first print should be a small part, watched.

To look at a saved file in Bambu Studio, use File > Open Project or drop it on the window (Import only reads
models and reports an empty file). V1.0 files opened as "The file does not contain any geometry data": their
settings table kept the reference project's six filament rows beside five filaments, which Bambu Studio's
`check_project_config` refuses. `engine/studio.js` now holds the rules Bambu Studio applies (read from its
source: `bbs_3mf.cpp`, `PresetBundle.cpp`, `Config.cpp`, `Plater.cpp`), the packer refuses to write a table that
breaks them, and the engine test runs them over a whole file.

## Pen plotter

**W** swaps the parts for a drawing. View, slider (now progress through the drawing), save button and printer block stay.

**Files.** SVG is the best fit: true curves, real size, one pen for each colour. DXF works as well (lines, arcs, circles,
ellipses, splines, polylines, blocks, units; one pen for each colour or layer). HPGL/PLT too. PNG, JPG and WebP become
hatching, darker where the picture is. Text must be turned into outlines first. Filled shapes can be hatched.

**Order of a plot**, as the G-code does it:

1. Up 40 mm, X and Y home. Nozzle, extruder and (unless "Warm bed" is set) the bed stay cold; no wiping, no purge line.
2. Z homes with the nozzle 3 mm in from the plate's **front edge**: a pen hangs in front of the nozzle, so there it is
   over nothing. The nozzle itself touches the plate, felt by the A1's force sensor.
3. Optional: the bed is probed under the paper (pen out), else the last saved mesh is used.
4. The nozzle stops `Nozzle above paper` (12 mm) over the sheet, beeps and waits. The pen is let down until it rests on
   the paper, and Resume is pressed. That sets the pen's height; nothing is measured. The same at each change of pen.
   "Time to fit it" can be a fixed wait instead. "Already set" skips it when the pen has not moved since the last plot.
5. Optional: the paper's corners are shown pen up, then a pass in the air.
6. It draws: down `Press` below the touch height (the holder's slide takes it up), up `Lift` above it.
7. Pen up, sheet to the front, a tune, motors off.

**What the A1's hardware does here.** Used: the nozzle's force sensor (Z home, bed mesh), saved bed mesh, vibration
control, the camera (a frame for every hundredth of the plot), sound, optionally bed heat and the part fan for wet ink.
Switched off: filament, clog and tangle sensing, which would stop a job that feeds nothing.

**Reach.** The pen sits about 44 mm in front of the nozzle, so a strip at the back stays out of reach: about
256 × 212 mm is left, A4 on its side less 20 mm at each end. Dashed on the plate; what falls outside is cut and said.

**Holder** (`plot/holder.js`). Two parts, no screws or springs, no supports: a base for the toolhead's front cover
(1 mm double-sided foam tape), and a carriage on a dovetail rail with a V groove for pens of 6 to 16 mm, held by a
rubber band round the two ears. The carriage floats up on the paper. For ballpoints a second band from the carriage's ears to
the base's pulls it down. Fit the base with its lower edge at least 5 mm above the nozzle's tip. Measure `Nozzle to cover
face` (default 25 is a **guess**: Bambu publishes no drawing of the toolhead), front to back. With `Cover width` given, the base gets
cheeks and a 3 mm gauge to try first. `Test sheet` draws a cross 20 mm in from the corner; `Correction` X and Y take out what is left.

**Not yet tried on a real A1**: homing at the front edge with a pen on, whether the head stays put during the pause
(if it does not, use a fixed wait), and the holder's fit. First run: "Pass in the air" on, a hand at the power switch.

## The A1 profile

The start, end, layer-change and timelapse G-code and the settings table the printer expects come from Bambu
Studio's profiles, which are AGPL-3.0. They are **not in this repository**. `tools/make-profile.mjs` downloads them
(Bambu Studio's repository, and the key list from the `bambox` package) and writes `profiles/bambu-a1.json`, which
is git-ignored. Ship that file only with a private copy of the tool.

## Files

```
index.html          page, house style (tokens and components pasted in)
app.js              state, parts and plates, navigator, toolbar, strips, settings panel, saved state
arrange.js          where plates stand, and the packing of parts onto them (MaxRects on footprints)
viewport.js         3D view: CADDY navigation with Z up, view cube, plates, one mesh per part, toolpaths
mesh.js             STL reading, face finding, pick tree, placement, lay flat
settings.js         every setting, its range and the axis it acts on; filaments; the A1
engine/slice.js     mesh to layer outlines (keeps which stretch of outline belongs to an open face)
engine/plan.js      walls, open faces, skins, infill, print order
engine/infill.js    patterns: lines, grid, triangles, cubic, honeycomb, gyroid, diamond
engine/gcode.js     A1 G-code, time and filament, preview buffers
engine/template.js  Bambu/Slic3r placeholder language for the printer's own G-code
engine/pack3mf.js   .gcode.3mf: zip, MD5, PNG
engine/studio.js    the rules Bambu Studio applies before it accepts a print file, and its settings-line format
engine/job.js       the slicing job as messages (worker.js wraps it): one entry of work per shape, set down per part
engine/clipper.js  clipper-lib 6.4.2 (BSL-1.0), wrapped as a module by tools/vendor-clipper.mjs
plot/read.js        drawings in: SVG, DXF, HPGL, pictures to hatching, the test sheet
plot/plan.js        strokes placed, filled, cut to the paper and the reach, sorted by pen and into a short order
plot/gcode.js       strokes to A1 G-code, time and preview
plot/holder.js      the printed pen holder, from a few measurements
plot/settings.js    the plotter's settings and paper sizes
plot/ui.js          the plotter's part of the page
printer/link.js     Printer block: what is there and what is missing, Bambu Connect, direct, save
printer/bridge.py   helper for the direct route and for finding the printer (Python 3 standard library only)
```

Rules that keep it fast: nothing renders unless `redraw()` is called; the layer slider, line-type toggles, face
states and sections only change a draw count, a uniform or one texel; a speed or temperature change, or a part
moved, re-writes the G-code without planning again; copies share one set of GPU buffers and one entry of engine
work; per-triangle work uses typed arrays.

## Checks

```
node --test test/engine.test.mjs   # 27 tests on shapes with known answers, arranging, several parts
node --test test/plot.test.mjs     # 18 tests: drawings in, order, the plot file run on paper, the holder
python3 test/bridge_test.py        # the helper against a stand-in printer (20 checks)
node test/page-check.mjs           # the page in headless Chromium: parts, plates, the plotter, both printer routes (87 checks; needs playwright)
```

## Publishing as an artifact

Publish every file listed above plus the built `profiles/bambu-a1.json`, keeping the folders. Serve
`printer/bridge.py` under that name or as `printer/bridge.py.txt` (the page tries both). Declare
`{"downloads":true,"desktop":{}}`. Keep the artifact private while it holds the profile.

## Not built

Supports, thin-wall and gap fill, ironing, arcs, multi-colour, printing parts one after another, packing by
outline instead of by box, several plates in one project file, other printers and nozzles. The time is an
estimate.
