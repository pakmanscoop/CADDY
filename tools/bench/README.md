# Release checks

Scripts used to compare a new `viewer/caddy.js` with the last release. They expect a scratch folder with
`three@0.160.0` and `puppeteer-core` installed, the two viewer copies saved as `viewer/caddy-old.js` and
`viewer/caddy-new.js` (run `hook2.py` on each so the test hook is added), and headless Chrome.

- `bench.cjs old|new` times load, hover pick, slider move, hide/show, section move, least-material scan and note snapshot on `heavy.html` (410k triangles; add `"n=2&tub=60"` for a small model).
- `eq.cjs` checks picks, cut areas, edges and mass properties against the reference maths.
- `walk.cjs old|new` walks the UI and saves screenshots to diff.
