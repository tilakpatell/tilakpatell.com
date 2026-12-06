# Flight motion on the Universe map

## Browser flight

Chromium drew the Universe in WebGL with SwiftShader at the low quality setting. The reference is `816ba894`. The desktop ran at 1024 × 640 with one device pixel per CSS pixel. The Falcon held the home belt pose with its throttle and boost keys down. Before each flight step, the fixture set the forward speed to 12 map units per second. The straight run had no slip or bank. The slide added 4.8 units per second to starboard and 0.18 radians of bank. The normal flight step then applied the held inputs. Each comparison held the streak field at the same forward travel phase. Rocks and traffic continued their normal animation.

The earlier streaks radiated from the middle of the image at (512, 320) in both runs. After the change, the straight boost converged above the ship at (512, 187). The banked slide moved the convergence point to starboard at (615, 175). Coordinates are CSS pixels from the top left. Each image shows the reference on the left and the change on the right. [Straight boost](straight.webp) · [Banked slide](drift.webp)

Pressing the right arrow at speed turned the Falcon. Releasing it brought the turn rate below 0.01 radians per second. At 250 map units per second, pressing **V** reached the cockpit and both speed fields drew. With the browser’s reduced-motion preference enabled, the ship still registered the held boost while both fields stayed hidden with zero instances. The desktop and tablet flight runs recorded zero page errors.

## Device entry

On a low-tier 820 × 1024 touch tablet, pressing and releasing the on-screen Boost button changed the ship’s boost state both ways. Tapping the radar reported survey progress for the 113-system home sector. [Touch flight](tablet.webp)

Direct Universe links with a saved Falcon returned to Classic on a phone in portrait and landscape. Both showed the larger-screen message and arrived at `#/home`, with zero active WebGL canvases or model, world-scene, GPU texture or WebAssembly downloads recorded.

## Chase response

`node scripts/map-flight-feel.mjs --fps 10 --json` runs a full-stick turn at cruise. Substitute each refresh rate below. The probe steps the ship and reads the chase quaternion at the same elapsed time. On release the camera settled within one degree in 0.47–0.50 s. The chase tests also alternate a 16.7 ms frame with a 150 ms frame and exercise cuts and reduced motion.

| Simulation rate | Reference lag | Updated lag |
| --- | ---: | ---: |
| 10 Hz | 12.51° | 17.63° |
| 30 Hz | 15.79° | 17.63° |
| 60 Hz | 16.69° | 17.63° |
| 120 Hz | 17.15° | 17.63° |

## Cruise dust at a distance

`node scripts/flight-dust-check.mjs` renders the moving field at home and at the same point in its repeating pattern 1,200,010 units away on both horizontal axes. Each of eight small camera steps is drawn in a straight view, a banked view and a banked view with a turned map. These 48 pairs cover WebGL and the node materials on the WebGL backend. On the reference, 95.08–99.68% of pixels occupied by a bright speck in either image disagreed about its presence in the other. All 48 updated pairs match pixel-for-pixel and the dust moves on every step. Pass `--root <baseline-checkout> --report-only` to run the original materials.

## Nearby flight geometry

`node scripts/flight-lattice-perf.mjs [checkout]` runs the near mesh and distant disc queries at 1,200 positions in open flight and another 1,200 round a corner shared by eight sectors. Timings exclude 200 warm-up frames per case. The two revisions return the same contact counts and order-sensitive checksums. These figures measure those searches on the shared CPU.

| Pose | Sector lookups per frame, before → after | Median time, before → after |
| --- | ---: | ---: |
| Open flight | 854 → 2 | 0.088 → 0.019 ms |
| Eight-sector corner | 854 → 16 | 0.093 → 0.025 ms |

[Flight motion design](../../specs/2026-12-06-universe-flight-motion.md) · [Game and rendering references](../../../research/2026-12-06-universe-flight-motion.md)
