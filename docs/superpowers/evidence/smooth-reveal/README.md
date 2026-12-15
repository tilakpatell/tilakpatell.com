# The first fifteen seconds on the map, in the galaxy and on Classic

2026-12-15. Cold visits to the production build at `e5853c9ae` and on
`codex/smooth-reveal`. The [data](2026-12-15-smooth-reveal.json) include every
frame interval, late request, unavailable URL, long task and recorded timeout.
See also the [earlier check](../loader-reveal/README.md), which used a different
machine and a narrower definition of a late request.

## What changed

| Visit | Time to reveal (s) | Scene starts in 5 s | Worst interval (ms) | Intervals over budget in 15 s |
| --- | ---: | ---: | ---: | ---: |
| [Universe on desktop](2026-12-15-desktop-universe.svg) | 171.1 → 192.5 | 1 → 0 | 25,970.9 → 21,908.5 | 3 → 5 |
| [Universe on tablet](2026-12-15-tablet-universe.svg) | 212.4 → 220.1 | 1 → 0 | 11,442.3 → 7,395.2 | 0 → 4 |
| [Galaxy on desktop](2026-12-15-desktop-galaxy.svg) | 65.2 → 115.5 | 3 → 0 | 7,809.5 → 6,479.3 | 0 → 0 |
| [Classic on a phone](2026-12-15-phone-classic.svg) | 5.2 → 5.1 | 14 → 0 | 615.8 → 538.8 | 36 → 35 |

The loader stayed up longer on all three flights. Both map runs failed
the frame gate. Neither had an interval ending in seconds 10–15 after the
change, so both fell back to 100 ms. The tablet baseline had one such
interval, giving a 34,327 ms relative limit. Its 45 s loader timeout
failed the visit anyway. These are single runs. Other work on the worker
during some loading periods makes the load-time differences approximate.

**Universe.** The late request was the voice index. It now starts when
comms mounts. Both variants of the same mapped material, instanced and
ordinary, linked behind the veil. The full-sized render targets and
the 512 × 512 galaxy turbulence image were ready too. Each of the
four desktop frames with a draw used 188–253 calls and 3.33–3.98 million
triangles. The recurring 256 × 340 upload was the live terminal display.
The longest interval held about 266 ms of animation callbacks and 2 ms
in timed GL calls. Most of the gap remains outside those callbacks.
The trace cannot assign that time to a specific driver or collector.

**Tablet.** The old wait expired with props and four TIE models still
pending. The new run logged no timeout and made no scene requests over
the whole chart. All 14 station 4K files were requested on both builds.
The gate stopped asking for the extra three 2K plating files (2,154 +
2,125 + 2,050 KiB). The Striker and Defender began about 67 s before
reveal, after the foreground group. The visible tablet draws used
190–256 calls and 2.64–3.01 million triangles.

**Galaxy.** The first five seconds used to include two fonts and Luke’s
opening question. The question moved from 813 ms after reveal to 80.9 s
before. The purrgil moved from 10.09 s after to 69.9 s before, followed by
the other creatures. A later battle added 13 requests starting at 11.72 s
and two program links during model preparation. There were no uploads in
the measured intervals. Worst divided by steady moved from 1.79× to
1.04×, with just two and one tail samples respectively. The five intervals
in the changed run cannot establish smooth play.

**Classic.** The initial logos and demo modules started before the first
paint. There were no further scene requests until scrolling reached the
next content at 9.73 s. The 95th percentile of intervals in the chart
fell from 114.8 to 70.8 ms. The number of long tasks went from 37 to 31.
The full scroll went from 117 of 967 intervals over 50 ms to 81 of 1,057,
with the worst from 1,333.3 to 1,183.3 ms. It reached the footer in 74
and 68 scroll steps. Both visits accumulated 0.010 layout shift over
the whole visit. This includes scrolling. Neither meets the frame target.
The [separate diagnostic](../../landed/universe/2026-12-15-the-phone-scrolls-the-feed.md)
isolated repeated theme changes, forced title layouts and work on hidden
sections. Its duration and scroll count differ from this check.

## Additional checks

A second Galaxy visit with the actual HUD mounted under the veil issued
one speed-dial request, instead of two. The purrgil and Luke’s question
both finished over 140 s before reveal. The first 15 s had no scene
requests, links or uploads. This run shared the CPUs with the test suite
and failed the frame gate. The loader took 202.7 s. One 52.79 s interval
covered the entire steady window. Eleven unavailable asset URLs took
their fallback paths. This run does not reproduce the first run’s ratio.

`CHECK=1 node scripts/reveal-check.mjs invincible minecraft` also caught
four and eight early requests respectively. Invincible had 11 intervals
over its relative limit and Minecraft had none. The [world record](../../landed/worlds/2026-12-15-the-first-frame-of-the-tribute.md)
identifies the files and their loading paths.

## After main was merged in

The branch with `main` merged in (after #2697), the same worker and
SwiftShader, `CHECK=1`, one run each:

| Visit | Veil (s) | Scene requests in 5 s | Late requests | Intervals over limit | Result |
| --- | ---: | ---: | ---: | ---: | --- |
| Universe on desktop | 109.9 | 0 | 0 | 0 of 8 (steady 2,839 ms) | pass |
| Galaxy on desktop | 59.8 | 0 | 0 | 0 of 14 (steady 1,235 ms) | pass |
| Universe on the 9 Mbit/s tablet | 177.7 | 0 | 0 | 0 of 6 (steady 3,460 ms) | pass, no loader timeout |
| Classic on a phone | 4.0 | 0 | 46 after 9 s of scroll | 23 in 15 s; 34 of 1,363 in the scroll, worst 367 ms | fail |

The galaxy's creature props and the opening voice line are no longer
fetched after the reveal: no request at all followed the veil. The
ratios are software ones: a steady frame of 1.2 s and 3.5 s says nothing
about a GPU, and loader time on a real GPU is not measured here (no GPU on
this worker). The Classic failure is traced in
[the phone recolours the feed twice](../../left/universe/the-phone-recolours-the-feed-twice.md).

## How to read the plots

The clock starts when the veil changes to done, or on the first animation
frame with the Classic hero in the document. Each bar spans one interval.
Its height is the whole frame time in milliseconds, even if the frame ends
past the right edge. The first interval starts at reveal. The last covers
the crossing of 15 s. The GPU work recorded at the first callback can
include commands from before the veil went away.

Chromium 156 on a four-CPU Linux worker used SwiftShader for 3D. The flight
runs used High and the X-wing. The desktop ran at 1440 × 900, 2× CPU
slowdown, 20 Mbit/s and 40 ms latency. The touch tablet ran at 1180 × 820
at 2× density, 4× slowdown, 9 Mbit/s and 80 ms. The phone ran at 390 × 844
at 3× density, 4× slowdown, 1.6 Mbit/s and 150 ms, with compressed text.
Classic had five seconds at rest, then smooth scrolls of 90% of the viewport
every 400 ms to the end of the feed. The scroll count covers that whole
journey, including the part after the chart ends.

The 3D charts show the instrumented runs, before the final per-file
progress reporting, finer vertex slices and persistent flight HUD mount.
The Galaxy HUD trace included a second request for the speed dial 19 ms
before reveal. A browser fixture reproduced this when the icon mounted a
second time. The final build keeps the instrument mounted through reveal.
Both builds used the same local asset tree and fresh browser contexts.
The worker could not reach the production asset host. The local build
lacks some optional hulls, collision data and fallback textures. Their
URLs are listed under `unavailable`. The 3D captures also recorded WebGL
programs and upload sizes for attribution. Both sets of raw intervals and
requests use the new window edges and request rules. A network start in
the first five seconds counts even when the file finishes much later.

Steady is the upper median of intervals ending in seconds 10–15. A run
with no such interval has no usable ratio. The software check uses 100 ms
as a floor and three times steady above it. A missing tail leaves the
100 ms limit. Classic always has a 50 ms ceiling. One interval in a tail
is enough for the calculation but gives very little evidence of stability.

## Reproduce

Run on each revision with the same check script, browser, asset set and
machine. On Linux point `CHROME` at the installed Chromium if necessary.
Use a fresh directory for the traces. Replace `after` with `before` on the
base build.

```sh
npm ci
npm run build
mkdir -p lab/reveal
CHECK=1 OUT=lab/reveal/after-desktop-universe.json node scripts/reveal-check.mjs universe
CHECK=1 VIEW=tablet OUT=lab/reveal/after-tablet-universe.json node scripts/reveal-check.mjs universe
CHECK=1 OUT=lab/reveal/after-desktop-galaxy.json node scripts/reveal-check.mjs galaxy
CHECK=1 OUT=lab/reveal/after-phone-classic.json node scripts/reveal-check.mjs classic
d=docs/superpowers/evidence/smooth-reveal
node "$d/2026-12-15-charts.mjs" lab/reveal lab/reveal/plots
node "$d/2026-12-15-charts.mjs" "$d/2026-12-15-smooth-reveal.json" lab/reveal/redrawn
```

There is no graphics device on this worker. These timings cannot give the
loader duration, steady rate, frame spikes, GPU upload time or shader stalls
on a real phone, tablet or desktop GPU. The browser’s long-task records
alone cannot establish a garbage collection pause. Repeat on hardware with
the production files and verify the renderer in Chromium. Use
`ANGLE=metal` on a Mac or `ANGLE=d3d11` on Windows. Set `BUDGET` to the
absolute frame ceiling in milliseconds. Run `CHECK=1 node scripts/reveal-check.mjs`
without names for the full journey list.
