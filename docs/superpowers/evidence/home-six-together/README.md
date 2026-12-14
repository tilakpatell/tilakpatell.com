# Evidence: the six home stations together (lane Z)

What one walk of each of the six home stations (Home, Experience, Projects, Résumé, Contact, the Terminal) measured and showed at every quality level, 2026-12-14, for [the hand-off](../../HANDOFF-home-insides.md)’s line Z. Software GL (SwiftShader in headless Chromium, the WebGL2 backend) at 1280 × 800 in a cloud session: no frame time here is a real chip’s, and every one is marked so. The pictures are a few a station, cut down from the walks’ own; the walks themselves write into `lab/` (ignored).

## How

- `node scripts/home-inside-check.mjs --station <id> --quality <level> --no-budget`, a station and a level a run, each on its own dev server: lands by E with the walk chosen, stands you at each end of every room and shoots it, with the whole frame’s draw calls and triangles (every pass) against half the level’s row of `src/lib/budgets.js`. `--no-budget` so a frame over is reported rather than stopping the walk.
- `node scripts/home-do-check.mjs --station <id> --quality mid`, once a station: E at the board, every use spot and every sheet, the rows done, the prize paid once, the save kept.
- Home, Experience and Résumé were walked on `main` at `c6b68cce`; Projects, the Terminal and Contact on `main` at `6b0cb419`, once #2338 (a lamp that moves or pulses) had merged, as the lane asked.
- The walker is the Falcon’s lead. Its crew’s files are on the asset bucket alone, so a dev server walks the built figure, a wooden mannequin, in every picture ([the landing bays’ evidence](../home-landing-bays/README.md) says the same): not the site’s.
- What a visit fetches is now in the walk’s report (`bytes`): models, maps, sounds and data as served, not code; the map’s own until the press (the walk waits for its fetches to stop for eight seconds first), and the station’s after it, every room stood in.

## The frame, against half its quality level’s row

The busiest frame of each walk, its draw calls and its triangles, beside half the level’s row (ultra has no ceiling on triangles). On high and ultra the bay and the lobby drew nothing (below, “Seen”), so those two levels’ counts are short of what a fixed station draws there.

| station | level | half the row: calls, triangles | most calls (its view) | most triangles (its view) | frames | a frame, the busiest (software GL) |
| --- | --- | --- | --- | --- | --- | --- |
| Home | low | 175, 400,000 | 104 (cantina-south) | 193,424 (cantina-south) | 14 | 1238.6 ms |
| Home | mid | 250, 750,000 | 107 (cantina-north) | 302,607 (hall-south) | 14 | 411.2 ms |
| Home | high | 350, 1,500,000 | 116 (cantina-south) | 380,585 (hall-south) | 14 | 174.8 ms |
| Home | ultra | 750, none | 117 (cantina-north) | 380,585 (hall-south) | 14 | 280 ms |
| Experience | low | 175, 400,000 | 103 (hall-south) | 257,043 (hall-south) | 12 | 548.9 ms |
| Experience | mid | 250, 750,000 | 109 (hall-south) | 378,228 (hall-south) | 12 | 491.3 ms |
| Experience | high | 350, 1,500,000 | 122 (hall-south) | 451,494 (hall-south) | 12 | 160.6 ms |
| Experience | ultra | 750, none | 122 (hall-south) | 451,494 (hall-south) | 12 | 257.2 ms |
| Projects | low | 175, 400,000 | 128 (hall-north) | 247,344 (hall-south) | 14 | 803.4 ms |
| Projects | mid | 250, 750,000 | 150 (hall-north) | 387,349 (hall-north) | 14 | 355.1 ms |
| Projects | high | 350, 1,500,000 | 160 (hall-north) | 391,266 (hall-north) | 14 | 337.5 ms |
| Projects | ultra | 750, none | 160 (hall-north) | 391,266 (hall-north) | 14 | 381.5 ms |
| Résumé | low | 175, 400,000 | 81 (hall-north) | 234,706 (hall-south) | 14 | 757.3 ms |
| Résumé | mid | 250, 750,000 | 89 (hall-north) | 416,988 (hall-south) | 14 | 242.4 ms |
| Résumé | high | 350, 1,500,000 | 102 (hall-north) | 517,895 (hall-south) | 14 | 221 ms |
| Résumé | ultra | 750, none | 102 (hall-south) | 517,895 (hall-south) | 14 | 277 ms |
| Contact | low | 175, 400,000 | 148 (row-south) | 396,350 (row-north) | 16 | 1248.1 ms |
| Contact | mid | 250, 750,000 | 170 (row-south) | 776,848 (row-south) | 16 | 566.6 ms |
| Contact | high | 350, 1,500,000 | 186 (row-south) | 885,383 (row-south) | 16 | 553.6 ms |
| Contact | ultra | 750, none | 186 (row-south) | 905,045 (row-north) | 16 | 629.4 ms |
| the Terminal | low | 175, 400,000 | 62 (hall-north) | 317,025 (hall-south) | 14 | 700.2 ms |
| the Terminal | mid | 250, 750,000 | 66 (hall-north) | 541,307 (hall-north) | 14 | 268.3 ms |
| the Terminal | high | 350, 1,500,000 | 94 (plant-north) | 545,376 (hall-south) | 14 | 270.9 ms |
| the Terminal | ultra | 750, none | 94 (plant-north) | 545,376 (hall-south) | 14 | 295.9 ms |

Over half the row, two frames: Contact’s embassy row on mid, 776,848 triangles from its south end (half mid’s row is 750,000), and Home’s cantina on low at the view H1 named (`--at "-25.5,-16,1.5708"`, shot apart from the walk), 460,082 in one run of two (400,000). Contact’s row on low comes within 4,000 of low’s half-row (396,350). No walk drew more calls than half its row. Both are the same fault (“Seen”, someone alive drawn twice); with it fixed, the cantina’s worst state is 342,004 and Contact’s row 658,690.

## What a visit fetches

A visit’s bytes after the press, MB (files), as served by the dev server, every room stood in. Home’s and Experience’s low, mid and high are from a second walk, made after the measure learnt to wait for the map’s own fetches (their first walks counted some of the map’s late arrivals as the station’s).

| station | low | mid | high | ultra |
| --- | --- | --- | --- | --- |
| Home | 10.00 (56) | 16.55 (62) | 30.81 (65) | 30.81 (65) |
| Experience | 9.77 (50) | 13.69 (53) | 25.74 (56) | 25.74 (56) |
| Projects | 10.43 (57) | 14.91 (60) | 29.26 (63) | 29.26 (63) |
| Résumé | 9.68 (52) | 14.86 (53) | 32.81 (56) | 32.81 (56) |
| Contact | 13.32 (71) | 20.42 (77) | 36.20 (80) | 36.20 (80) |
| the Terminal | 7.75 (32) | 13.06 (37) | 23.55 (40) | 23.55 (40) |

Every visit takes the inside kit (2.63 MB on low and mid, 7.92 MB on high and ultra), the 2017 game’s humanoid clips (1.03 MB) and the lead’s figure besides the station’s own. The map’s own before the press, at its most: low 5.97, mid 11.93, high 18.83, ultra 24.50.

`WORLD_MB['/universe']` was 21: the map’s own at a phone’s size (5.7 MB, 2026-10-21) and Contact’s files summed at mid (15.0 MB more). A phone never opens the map now (Classic only), so the row is read on a tablet or a computer (`App.jsx`’s `mapAhead`, `lib/device.js`’s `worldCheck`). Measured whole at mid on this screen it is 11.93 MB, the map’s own, and 20.42 MB, Contact’s visit, 32.35 MB in all; the row is set to that, rounded up as the file’s own rule says (`src/components/worlds/worlds.js`, and `src/components/universe/module.js`’s `mb`, which its test holds to it).

## Things to do, a station each (`home-do-check.mjs`, mid)

| station | done of its rows | what it said |
| --- | --- | --- |
| Home | 1 of 4 (the postcards) | fails “Set a course at the orrery” and “Order at the bar”: the check shuts a sheet unplayed (H1’s Left, as before); “Meet the regulars” is a talk row, not the check’s |
| Experience | 1 of 3 (the questions) | passes on `main` and on this branch; a first run, with three other walks drawing beside it, failed “the board opened no list” on the second press, the list having opened on the first (its picture): the check waits ten seconds for it, and a loaded software frame is slower |
| Projects | 4 of 4 | passes: three benches’ demos, the conveyor mended, a keepsake printed, the cabinet; 300 credits, once |
| Résumé | 2 of 3 (the seals, the press) | fails “Ask the archivist”: that row is done by following the lamps to the shelf (`home/resumeWay.js` reports it there), which the check never walks; the station is not wrong |
| Contact | 3 of 4 | passes, the post room played by `scripts/home-do-plays/contact.mjs`; the envoys’ coordinates are a talk row, not the check’s |
| the Terminal | 3 of 3 | passes: the three breakers, the core up, the shell; 240 credits, once |

Every station’s prize was paid once and kept by the save; a second press paid nothing.

## Seen in the pictures

- **High and ultra, every station: the bay and the lobby drew nothing** (pictures 3 and 4 of Home): walls, floor and roof refused by the WebGL2 backend, the starfield where they stand, only the guide strips and the signs drawn. The console said why, some 250 times in a walk of the bay and the lobby alone: `GL_INVALID_OPERATION: Mismatch between texture format and sampler type`. The lead’s shadow (high and ultra alone, lane F3) is thrown by the pool’s first spot, whose map is drawn only while it throws something; in a room where no lamp throws your shadow it was never drawn, and every room that takes shadows sampled a depth texture that had never been made. Proved in the browser: the shadow map turned off, the bay drew; the map drawn once by hand (`shadow.needsUpdate`), the bay drew with the shadow on (picture 4). ANGLE validates the same on a real chip, so a browser on the WebGL2 backend (no WebGPU) saw it too. #2358 fixed it in `homeLamps.js` once these walks were done (the map drawn once as it is made). The counts on high and ultra above are short by those two rooms.
- **A figure in its rig’s T** (picture 2 of Experience): the Twi’lek in the nave on low, in one walk of two, the astromech passing through her. In the other walk she stood in her idle. Someone made alive is drawn before the animator’s first step, and the budget steps one 10 m off on half the frames and one further on a quarter: until then the body stands in its bind pose, the T (the Terminal’s lane saw Rick so in its den and stood someone else there). The second part poses each once as it wakes, in `homeFolk.js`.
- **Someone alive drawn twice.** An alive figure’s still copy was stood at nothing in its instanced mesh, but its triangles were still drawn and counted: Rick in the concourse on low is 41,075 twice. That is Home’s cantina swinging over low’s row (H1’s Left): at its worst view (`--at "-25.5,-16,1.5708"`) 366,732 triangles in one run and 460,082 in the other, the latter with Rick, Tikk and Saul alive. The second part moves an alive figure’s copy past its mesh’s count.
- **Home’s side panel.** Home has a market, so the side panel stays up as you walk it (its “Dock at Home”, the Market), over a third of the view, and the things-to-do chip sat on the panel’s top row (pictures 1 and 2 of Home).
- **Views from inside something**, the walk’s own places: the print room from its north end (the camera in the paper fan, Résumé’s picture 3); the range from its north end (inside a dark round prop, Projects’ picture 3); Contact’s lounge and post room (the camera against your back near a wall, Contact’s picture 3: Contact’s lane left it, the spine’s); the Terminal’s cooling plant, black from both ends at every level because the walk stands you inside its middle chillers (from its aisle, `--at "20.5,-14,1.5708"`, it is lit and whole: the Terminal’s picture 3).
- **A console error.** The Terminal on mid, every walk: `THREE.Object3D.add: object not an instance of THREE.Object3D. undefined`, from `homeLamps.js` (#2338’s moving lamps): a lamp whose look is a floor pool alone called its group’s `add()` with nothing. Harmless (three refuses and goes on), fixed by the second part.
- **Light.** No room black or blown out. The vault’s spot whitens the lead stood under it (Résumé, mid).
- **Text.** Nothing cut off. The things-to-do board and the lobby’s panels are read at a slant from the lobby’s middle, as they hang.
- **The lead** is the built figure everywhere (the Falcon’s crew from the asset bucket only, on a dev server).
- **Two clean worktrees beside each other.** A first walk of Projects, run from a worktree whose `node_modules` was a link to another checkout, drew Projects’ bay and lobby with no kit: Vite refused the basis transcoder outside its root, so the kit’s KTX2 maps never came. Walked again from a real `node_modules` the kit is whole: a walk run from a second worktree wants a copy (`cp -al`), not a link.

## Owed

A real chip’s frame times at each level, and touch by hand on a supported tablet, for all six: a cloud session can do neither.

## The pictures

Each 800 px wide, cut from the walks’ own (`lab/z/`), mid unless named:

- Home: `home-1-atrium-mid.jpg` (the side panel up as you walk, the chip on its top row); `home-2-cantina-mid.jpg`; `home-3-bay-high-no-walls.jpg` (high: no bay, the stars); `home-4-bay-high-map-drawn-once.jpg` (high, the shadow’s map drawn once by hand: the bay is back).
- Experience: `experience-1-nave-mid.jpg`; `experience-2-nave-low-twilek-t-pose.jpg` (low: the Twi’lek in her T, the astromech through her); `experience-3-rotunda-mid.jpg`.
- Projects: `projects-1-foundry-floor-mid.jpg`; `projects-2-arcade-mid.jpg`; `projects-3-range-camera-in-a-prop.jpg` (the walk’s own view from inside a prop).
- Résumé: `resume-1-archive-mid.jpg`; `resume-2-stacks-mid.jpg`; `resume-3-print-room-camera-in-the-paper.jpg`.
- Contact: `contact-1-embassy-row-mid.jpg`; `contact-2-listening-post-mid.jpg`; `contact-3-lounge-camera-at-the-lead.jpg`.
- The Terminal: `terminal-1-core-mid.jpg`; `terminal-2-den-mid.jpg`; `terminal-3-plant-from-its-aisle-mid.jpg`.

## Part two: what the walks called for

Measured the same way, in software GL, on the second part’s branch (main with #2358 and this lane’s fixes):

- **Someone alive drawn twice**, fixed in `homeFolk.js` (an alive figure’s still copy past its mesh’s count). Home’s cantina at its worst view on low (`--station home --quality low --rooms cantina --at "-25.5,-16,1.5708"`), Rick, Tikk and Saul alive both times: 460,082 triangles before, 342,004 after, in each of two runs (half low’s row 400,000); 119 calls → 113. Contact’s embassy row on mid from its south end: 776,848 → 658,690 (750,000).
- **A figure in its rig’s T**, fixed in `homeFolk.js` (stepped once as it wakes): pinned by `homeFolk.test.js` (each animator’s first update is a full step, before the budget’s).
- **The bay and the lobby on high** draw with the caster’s map drawn once (`fix-1-home-bay-high.jpg`, `fix-2-home-lobby-high.jpg`: shot with this branch’s own line for it, the same as #2358’s, which `main` took first), and the things-to-do chip stands left of Home’s side panel.
- **A directory in every lobby**: the spine’s, on the lobby’s west wall where a station hangs none of its own (`fix-3-projects-lobby-directory.jpg`, Projects’ lobby on mid: the panel on the left).
- **The bubble’s “fi”**: no common ligatures in it; **an empty `add`**: none at any station or level (`homeLamps.test.js`); **Projects’ stand-ins**: 24 files, 3,991,636 bytes, gone with their rows and credits.
