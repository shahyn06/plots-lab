# Plots Lab

An interactive **2D & 3D function plotter** that runs entirely in the browser — no server, no build step, and it works **fully offline** once loaded.

**Live app:** https://shahyn06.github.io/plots-lab/

## Features

- **2D plotting** — type any `f(x)` and the curve draws live as you type; up to 5 functions together in different colours, with roots and min/max marked on the curve, drag-pan and scroll/pinch zoom.
- **3D plotting** — any `f(x, y)` as a rotatable surface (drag to rotate, scroll/pinch to zoom), with always-visible colour-coded axes and a toggle for the coordinate planes (translucent gridded sheets).
- **Calculator keypad** — digits, operators, brackets, `x`/`y`, trig and inverse trig, hyperbolics, `exp`, `ln`, `log10`, `√`, `|x|`, `π`, `e` — in Basic / Functions / Advanced tabs. On touch devices the system keyboard never pops up; you build the equation with the keypad.
- **Inequalities** — plot things like `y > x^2` or `f(x) <= 2` and the satisfying region is shaded on the graph.
- **Calculus tools** — ∫ draws the antiderivative curve, ∫ₐᵇ computes the definite integral (in 3D: the volume under the surface), and a derivatives button plots `f′` and `f″` alongside `f`.
- **Extras** — precise parse errors ("Expected ) at position 12"), the expression lives in the URL (`?f=…`) so a plot can be shared as a link, and Export PNG for both 2D and 3D.
- **Style** — clean white paper look with light-blue accents; the expression box glows green when the expression is valid and red when it has a mistake.

## Install as a mobile app (offline)

1. Open the live app link above in Chrome on your phone.
2. Menu (⋮) → **Add to Home screen** / **Install app**.
3. Done — Plots Lab gets its own icon and opens full-screen like a native app. After the first open it works **completely offline** (a service worker caches the whole app; every calculation happens on the device).

You can also just download `index.html` from this repo and open it in any browser — it is a single self-contained file with zero external dependencies.

## Tech

- One self-contained `index.html` (HTML + CSS + vanilla JavaScript, Canvas 2D rendering) — no frameworks, no CDN, nothing loaded from outside.
- A hand-written expression parser (tokeniser + recursive descent) with exact error positions.
- 3D surfaces are projected and painted on Canvas 2D (painter's algorithm); heavy surface sampling runs in a Web Worker with an automatic on-thread fallback.
- `manifest.webmanifest` + `sw.js` turn the page into an installable, offline-first PWA.

## Files

| File | What it is |
|---|---|
| `index.html` | The whole app (self-contained) |
| `manifest.webmanifest` | PWA manifest (name, icon, standalone display) |
| `sw.js` | Service worker — caches the app for offline use |
| `icon.svg` | App icon |

By Saeed Shahyn

## Tests

The math parts (parser, derivatives, integrals, auto-scale) have a small test suite that needs only Node:

    node tests/parser.test.js

`tests/load.js` pulls the pure functions straight out of `index.html`, so the app stays a single file.

## Releasing

Bump `VERSION` in `sw.js` on every release. It names the cache, and changing it clears the old one on installed copies.

An app-level check of the sliders runs the real page in jsdom:

    npm i --no-save jsdom && node tests/app.test.js

## Values table

The **Table** button (2D) opens an x / f(x) table for every plotted function. It follows the visible x-range with a 1-2-5 step, or use the from / to / step boxes; **View** snaps back to the visible range and **CSV** downloads the same rows (UTF-8 with a BOM so Excel opens it correctly, full 12-digit precision, blanks where a function is undefined). At most 1000 rows. Tests: `node tests/values.test.js` (maths and CSV) and `node tests/values.app.test.js` (the real page in jsdom); `node tests/duplicates.test.js` fails if a top-level function name is declared twice, because the second one silently replaces the first in a classic script.
