# The loader lifts on a ready scene

The owner, 2026-12-15: “Currently when we go on the website it gives us loading bar and stuff but afterwards it still lags for 5-10 seconds and loads everything else. Dont load in until EVERYTHING is loaded”.

This folder holds what the first 15 s after the Universe’s loading veil lifts cost, before and after the change that moved that work behind the veil (`src/components/universe/startAhead.js`; the map’s entry, `docs/architecture/universe.md`).

## How it was measured

```
npm run build
node scripts/reveal-check.mjs universe galaxy          # a mid-range desktop: CPU 2x slower, 20 Mbit/s, 40 ms
VIEW=tablet node scripts/reveal-check.mjs universe     # a supported tablet: 1180x820@2 by touch, CPU 4x, 9 Mbit/s, 80 ms
DIST=<a build of main> …                               # the before, the same way
```

- Run in a cloud container on 2026-12-15, on Playwright’s Chromium drawing with software GL (SwiftShader) at High, with an X-wing as the ship (`tp-universe-ship`).
- Software GL draws every frame slowly (about 1.5–2.8 s here), so a frame is read against the run’s own steady frame, the median of its last 5 s. A hitch is a frame over 3× that steady frame and at least 100 ms.
- A late fetch is any model, picture, sound, font, WASM or script requested after the veil has gone.
- Each frame carries its GL work (`scripts/lib/perf-recorder.mjs`: shader links and texture uploads), so a slow frame’s cause is named.
- Measure on a real graphics chip before comparing absolute milliseconds.

`2026-12-15-runs.json` holds every run’s summary: each frame’s time after the reveal (`series`), the worst five frames with their uploads and links, the late fetches and the long tasks. `2026-12-15-frames.svg` charts the Universe’s runs.

![Frame times after the veil lifts](2026-12-15-frames.svg)

## What lagged after the veil lifted (before, desktop)

Before the change, 27 fetches came in the 15 s after the reveal. Each was then parsed, uploaded and linked in a frame of its own. The worst frame (3.9 s, 2.34× the steady frame) carried 3 texture uploads, and there were 8 uploads and 1 shader link in all.

| cause | what came after the reveal | why |
| --- | --- | --- |
| the map’s Meshy props | gem, asteroid, canister, ore, ice, crystal, plate, mine, purrgil, note, blueshard | `meshyProps.js`’s `warmProps` waited for the first frame |
| the fleet’s hulls | TIE fighter, interceptor and bomber, Star Destroyer, X-wing, Y-wing, A-wing, Slave I, CR90 | `glbFleet.js` loaded each kind when its first ship was wanted |
| the stations’ hull sets | rust and rock 4K KTX2 maps, landing 7–9 s after the reveal (an 80 MB set behind a 20 Mbit line) | the station is only asked for by the first frames |
| decoders | the KTX2 loader at +14 s, the Basis transcoder and its WASM at +21 s | they came with the first KTX2 file |
| the survey sky | the 8K Milky Way and the 16K midplane strip, uploaded on the frame that first sampled them | `sky/survey.js` fetched on the first frame that showed it |
| workers and chunks | the hull worker at +3.5 s, the crossing’s foes chunk at +1.9 s, its X-wing at +1.7 s | started on first use, or 4 s after the map was live |

Not a cause of the lag, but found on the way: a visit with no ship chosen crashed on its first frame (`state.ship.speed` on a null ship, `scene.js`, since e316c6cf), and the whole map fell back to the flat one. Fixed in the same change.

## After

| run | veil up | fetches after reveal (in first 5 s) | links after | uploads after | worst ÷ steady |
| --- | --- | --- | --- | --- | --- |
| Universe, desktop, before | 56 s | 27 (3) | 1 | 8 | 2.34× |
| Universe, desktop, after | 106 s | 3 (0) | 0 | 7 | 1.81× |
| Universe, tablet, before | 67 s | 5 (0) | 0 | 4 | 1.07× |
| Universe, tablet, after | 121 s | 8 (1) | 0 | 4 | 1.27× |
| Galaxy, desktop, before | 77 s | 5 (2) | 0 | 0 | 1.52× |
| Galaxy, desktop, after | 81 s | 6 (2) | 0 | 0 | 1.54× |

- **Desktop.** The three fetches left after the reveal are the cataclysm rocks (`chunk`, `shard`, `slab`), which the attack sight fetches when it opens; they are not part of the starting view. `CHECK=1` passes.
- **The veil.** On this throttle and software GL it now stays up about twice as long, because it waits for what used to come after it. On a real graphics chip and line the wait is mostly the download: the 4K hull set and the 8K sky, about 95 MB.
- **Tablet, 9 Mbit/s.** The start-ahead hit its 45 s limit and lifted, as designed, with the props, most hulls and the 2K hull set still coming. It logged `[reveal] start-ahead timed out …`. Those files then landed after the reveal: 1 in the first 5 s.
- **Galaxy.** Not changed: its creature props and a voice line still come in its first seconds (a line of what is left).
