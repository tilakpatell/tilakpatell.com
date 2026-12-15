# Deep space: inside a nebula, a dim glow with dark lanes (2026-12-15)

The orchestrator, on the heart pair of #2586: the after was “one bright teal veil filling the whole screen”. A nebula’s gas is so thin that from inside it you see almost nothing in front of you: a dim glow with dark lanes, its threads and its lit star standing out, the stars sharp through it.

## The sheet

Every picture is one frame at its real 3840 × 2160, under `inside-4k/`, from a desktop view. `old` is `main` at `05e61316`; `new` is the branch `claude/deep-space-9j-inside` (the lane’s `claude/deep-space-nebula-inside` merged into that `main`). The same camera for each pair: the Cradle on the line the check walks in, at 0.4 of its bounding radius (the rim: the first place the eye is a quarter deep in its gas) and at 0.3 (the heart).

| group | the rim (0.4 radii) | the heart (0.3 radii) |
| --- | --- | --- |
| reference: the Orion Nebula from inside its cavity | `reference-orion-heic0601a.jpg` | |
| old, Ultra | `old-ultra-rim.jpg` | `old-ultra-heart.jpg` |
| new, Ultra | `new-ultra-rim.jpg` | `new-ultra-heart.jpg` |
| old, Low | `old-low-rim.jpg` | `old-low-heart.jpg` |
| new, Low | `new-low-rim.jpg` | `new-low-heart.jpg` |

The reference is the middle of ESA/Hubble’s `heic0601a` (credit: NASA, ESA, M. Robberto (Space Telescope Science Institute/ESA) and the Hubble Space Telescope Orion Treasury Project Team; CC BY 4.0, `esahubble.org/images/heic0601a`), its 18,000 pixels brought down to 3,840 across and cut to the frame: dark lanes and black sky between lit walls, not a veil.

How they were made: `node scripts/nebula-look.mjs --quality <ultra|low> --size 3840x2160 --radii 0.4,0.3 --inside no --time no`, on the branch and in a worktree of `main` with the same script. The script reads the frame’s real sizes in the page before each shot and stops if any is under the size asked for:

| level | the canvas’s buffer | the scene’s target | the near cloud’s slot |
| --- | --- | --- | --- |
| Ultra | 3840 × 2160 | 5760 × 3240 | 2131 × 1199 |
| Low | 3840 × 2160 | 3840 × 2160 | 1152 × 648 |

Each frame is the script’s PNG written as a JPEG at its own size, at the highest quality that stays under a megabyte (89 to 95; `docs/DOCUMENTING.md` sends a larger file to the bucket, whose keys, `ACCESSKEY` and `SECRETKEY`, this session did not hold). Nothing was enlarged or cut down.

## The cause, and the measure

The eye adapted to the glow round it by half at the heart (`rules.js`’s `adaptGain`), so the long, even columns of gas every way filled the frame near the top of the tone curve. Now it adapts by Weber’s law, a quarter at the heart (`ADAPT` 3): unchanged far off (0.99 at ten radii), 0.8 at two radii, 0.4 at the skin.

`scripts/nebula-check.mjs`’s sixth measure, `heart`: at 0.3 radii the frame keeps a third of the dark pixels (under 40 of 255) it has with the nebulae hidden (nothing lifting the blacks), and 0.6 of the contrast (the luminance’s spread over its mean) of the rim’s frame. `node scripts/nebula-check.mjs --quality low`, at its working size of 1280 × 720 (a measure’s frames, not pictures to hand in), `main` measured in a worktree with the branch’s `scripts/nebula-check.mjs`, `scripts/lib/nebula-shots.mjs` and the hook `heart` reads (`index.js`’s `userData.inside`) copied in:

| | rim found at | dark at the heart | dark with the nebulae hidden | contrast, rim | contrast, heart | `heart` |
| --- | --- | --- | --- | --- | --- | --- |
| `main` (`05e61316`) | 0.4 radii | 0.020 | 0.969 | 0.320 | 0.274 | fails |
| the branch | 0.4 radii | 0.377 | 0.969 | 0.466 | 0.416 | passes |

The other five on the branch, all passing: parallax 153.5 px measured for 148 predicted; roll 30° for 30°; inside 0.905 of the frame; edge’s largest step 17.66 against a middle step of 16.15; round 0.053 (the Veil) and 0.055 (the Cradle). On `main` the same five pass (edge 24.18 against 21.75, round 0.053 and 0.054).

## What this machine could and could not show

Headless Chromium drawing in software GL (SwiftShader, one thread); no graphics chip, so a time here compares only with the other times here. Ultra at 3840 × 2160 takes more than this machine’s 16 GB (its load alone is 13 GB at 1280 × 720, and its scene target at 4K is 5760 × 3240): the Ultra frames were made with a 14 GB swap file, about 19 minutes a pair. High at 4K drew in 12.5 GB (scene target 4800 × 2700, 59 s a frame), Low in 5.2 GB (10 s a frame).

Seen while shooting, not this lane’s: on Low, a soft green rectangle right of the middle of the Cradle’s view, which stays with the nebulae hidden (another sky layer; `old-low-*.jpg` and `new-low-*.jpg` both show it). And this lane’s own open fault: Low’s 32-cubed volume shows its texel grid as fine hatching in the gas (`new-low-heart.jpg`, left of the star).
