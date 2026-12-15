# Evidence: Astra, one to one

The measurements behind every claim that a picture on the site is Astra’s own. This folder begins with the yardstick itself: Astra shot against Astra.

## The reference leg (2026-12-14)

`node scripts/astra-parity.mjs --evidence docs/superpowers/evidence/astra-1to1` made everything here. It drives the shipped explorer (`public/astra/explorer`, the build `node scripts/astra-explorer.mjs --verify` checks, Astra at `a9405ee`) to an address, a camera and a graphics mode with Astra’s clock stopped before its first frame, redraws Astra’s own frame object (`state.last`) with Astra’s own draw and reads the canvas. Chromium’s software GL (SwiftShader), a 1,280 × 720 window; nothing here was drawn on a graphics chip.

Two questions, for each camera at each mode: does one frame drawn twice in one page give one picture (redraw), and does the same camera in a second page load give that picture again (rerun)?

| camera | where | Ultra, 2,304 × 1,296 | Eco, 934 × 526 |
| --- | --- | --- | --- |
| `home-arrival` | Pelara (`u1:mw:0:2`, a temperate ocean world) as the page opens on it | identical, identical | identical, identical |
| `home-low` | 0.12 radii over its day side, looking down on cloud | identical, identical | identical, identical |
| `home-night` | its night side from 1.2 radii | identical, identical | identical, identical |
| `giant-arrival` | Cyrene (`u1:mw:0:4`, an ice giant) | identical, identical | identical, identical |
| `lava-arrival` | Vey (`u1:mw:0:0`, a lava world) | identical, identical | identical, identical |
| `other-system` | Zelunos (`u1:mw:7:1`, a desert planet of another system) | identical, identical | identical, identical |
| `home-ground` | standing height on Pelara: open sea under rain | identical, identical | identical, identical |

“Identical” is every channel of every pixel the same: a PSNR with no error to divide by, no pixel more than 16 in 255 off, a worst pixel of 0. All 28 pairs were. `report.json` has each row with the body, the canvas, a draw’s time and the frame’s numbers (eye, view, scale, light, clearance, exposure, quality, pixel ratio), which a later leg feeds to its own draw. The pictures are the references, as JPEGs for the page; the script writes the PNGs it compares under `lab/`.

## The line

The reference has no noise at these two modes, so the line a compared picture must clear is the strictest `scripts/astra-parity/line.mjs` gives: a root-mean-square error of one code value (48.13 dB over RGB) and no more than 0.1% of pixels more than 16 in 255 off. A reference that did not repeat itself would widen it by what it measured (3 dB under its own worst pair, twice its share of pixels off), never past 32 dB and 2%.

## What made it repeat

- The clock stopped before the first frame. The page hands itself to `window.astra` just before its first frame; a setter planted ahead of the page’s script calls `setRate(0)` there. Stopped any later, the sky and weather clocks have already run for however many frames the machine drew (0.201 s after three frames here), and two visits differ.
- A fixed graphics mode. `Auto` follows the frame rate and is left out; `Ultra` and `Eco` are numbers fixed by the window’s size.
- The canvas read in the same task as the draw, so the picture is the canvas’s own pixels, not the page’s.
- Settled before it is shot: two reads a few frames apart the same, found at Eco first and then at the mode asked for. Under software GL an Ultra draw of the ground takes 21 s and of the ocean world’s cloud deck 37 s, which is why.

## Not covered

- A graphics chip. A chip may dither or reorder where SwiftShader does not; run the script there (`CHROME_ARGS`) before its line is trusted on one.
- Land at standing height: the home world’s camera stands on open sea. Relief, plants, rock and shore need cameras of their own, which the route’s later steps add to `scripts/astra-parity/cameras.mjs`.
- `home-ground` at Eco shows blue speckle in the wave troughs. Whether that is Eco’s own quality or SwiftShader was not looked into; it repeats exactly either way.
- The `4K` mode, and the hosted leg (Astra’s renderer inside the site), which is what this is the yardstick for.
