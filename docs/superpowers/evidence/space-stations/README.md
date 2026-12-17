# The space stations’ UX: every station screen, shot and counted

The space stations lane’s evidence: what each screen a visitor meets at a station shows today, in each state it can be in, how much of the screen its interface takes, what it says word for word, which ways out it offers and which of them work, and what a journey through it costs in inputs, reads and seconds. The six home stations, the generated stations of every family, the Star Wars galaxy’s ports, what reaches a station from elsewhere, every refusal, and the phones that must stop at Classic. Data and text only: the pictures are remade by the script and go to the bucket (`https://assets.tilakpatell.com/audit/<date>-space-stations/ux/`), never to git.

## How it is made

`scripts/stations-ux-shots.mjs` (its parts under `scripts/lib/stations-ux/`) opens each surface through the dev hooks and helpers the stations’ own checks use (`__universeDebug.home`, `__universeDebug.dock`, `__universeDebug.teleport`; `scripts/lib/dock-walk.mjs`, `scripts/lib/flight-open.mjs`) and walks a fixed, named list of states, each shot twice without a frame drawn between: as a visitor sees it, and as a plate with the interface hidden, for a design to be laid over. Its header says how to run it here and on the owner’s desktop. It changes nothing a visitor sees and re-implements no journey.

The surfaces and their states are `scripts/lib/stations-ux/plan.mjs` (pure, tested beside it), in the order of work:

| surface | what | states |
| --- | --- | --- |
| `home-approach` | the six home stations, from afar to on foot | `<station>-far`, `-near`, `-parked`, `-card-scrolled` (Home and the Terminal), `-dock-by-card`, `-way-asked`, `-way-asked-kept`, `-way-page`, `-flown-in`, `-crash-dive`, `-seal`, `-lift`, `-arrived` |
| `home-inside` | the six walked, to the classic page and the launch | `<station>-room-<room>` (each room), `-directory`, `-todo`, `-todo-anywhere`, `-todo-done` (the Terminal), `-first-person`, `-talk`, `-use-<spot>` (each spot), `-card`, `-screen`, `-r-far`, `-page`, `-page-walk`, `-back`, `-launch`, `-by-the-ship`, `-leave-menu` |
| `dock-approach` | a generated station of each family (`own`; `rm`, the Curve's kit, in the Curve Rift; `sw`, the weathered kit, in the Maelstrom) | `<family>-parked`, `-market-tab`, `-hangar-and-shop` (own), `-run-in`, `-lift`, `-arrived`; `plan-<family>-<archetype>-parked` and `-run-in` for all twenty plans, by the keys |
| `dock-inside` | the universe’s own walked whole; the other families’ counters and bar | `own-lobby-outfitter`, `-shipyard`, `-concourse-job-board`, `-stall`, `-haggle`, `-bought-loader`, `-sold`, `-sold-elsewhere`, `-delivery-taken`, `-delivery-handed-in`, `-work-made`, `-repair`, `-stall-falcon`, `-stall-cruiser`, `-exchange`, `-bar-bartender`, `-workshop-bench`, `-type-room`, `-leave-menu`, `-launch`; `<family>-stall`, `-haggle`, `-bartender` |
| `galaxy-port` | the Star Wars galaxy’s ports | `port-panel`, `port-market`, `port-bought`, `port-sold` |
| `menus` | what reaches a station from elsewhere | `flight-menu-market`, `-away`, `nav-map-stations`, `chart-station`, `chart-route`, `guide-home-station`, `guide-docked`, `saved-visit` |
| `refused` | every way a station says no | `hull-too-large`, `failed-seal`, `hard-landing`, `lift-held`, `too-little-money`, `hold-full`, `contraband-at-military-post`, `haggle-walked-away`, `station-with-no-bay` |
| `once` | shot once | `reduced-home-landing`, `reduced-screen-walk`, `reduced-dock`, `light-screen-room`, `light-page-card`, `wide-parked-card`, `wide-counter`, `wide-home-sheet`, `wide-page-card` (3440 × 1440) |
| `phones` | two phones at every way in: each must stop at Classic | `<phone>-direct-link`, `-saved-visit`, `-test-address`, `-station-link`, `-from-classic` |

With each picture: the census (the combat UI lane's `scripts/lib/hud-census.mjs`, its columns in [its evidence page](../combat-ui/README.md), read by its page reader with the stations' roots: `scripts/lib/stations-ux/page.mjs`'s `STATION_ROOTS`), what the page said block by block with the key caps marked, every control and its box (those under the floor of 44 px by touch, 36 px otherwise), the phase of the dock, and at a sheet the order its controls are reached in by the keys alone and by a controller alone. At a seal, a lift and a vent each key a visitor might try and what it did; in your own eyes what each Esc did. The journeys (`scripts/lib/stations-ux/journey.mjs`): inputs, reads, dismissals, screens, seconds of nothing to do, dead ends, a key shown that does not work; seconds are the wall's in software GL and marked so, the frames the scene's own.

The hands: the keys and the mouse, a standard controller, a finger on a supported tablet both ways up. The sizes here: 1920 × 1080, 1366 × 768, and 1180 × 820 and 820 × 1180 by touch; 3840 × 2160 on the owner’s card.

## On the owner's card

The universe is opened on `scripts/lib/chromium.mjs`'s launcher, the machine's own GPU (d3d11 on Windows); BASE and CHROME are read when the desktop's runner sets them, OUT is where everything is written. A run is stopped at 40 minutes, so the set is these runs, each at `--quality ultra` and again at `--quality low`, `--sizes 3840x2160,1920x1080`:

- `--surfaces home-approach,home-inside --stations <one>`, once a station (six runs)
- the same at `--sizes 2560x1440@1.5` (a visitor’s real 4K screen, the page at a device scale of 1.5) for the parked card, a counter, a home sheet and the page’s card
- `--surfaces dock-approach,dock-inside`, `--surfaces galaxy-port`, `--surfaces menus`, `--surfaces refused`, `--surfaces once`, `--surfaces phones`

The landing and the launch filmed are `scripts/home-stations-shots.mjs --film --launch`'s (no film code here).

## What is absent

A state that cannot be reached here, or does not exist on `main`, is written in the run’s JSON as absent with its reason. Nothing is staged to look like a state it is not. Known before a shot is taken (`plan.mjs`’s `absentAtStart`): Projects’ seal and lift (it lands its ships in its own hangar, with no doors and no lift).

## The runs

Each run is added below as a dated section: its command, the date, and its counts.

### 2026-12-17: the home stations, Low, 1,920 × 1,080, the keys (software GL)

`node scripts/stations-ux-shots.mjs --serve --surfaces home-approach,home-inside --stations <id> --sizes 1920x1080 --patience 3` on `main` at 0a6bf6d60 with #3305's count merged. Shot: Home, Experience, Projects (both surfaces); stopped in Résumé at the session's close. Pictures and sheets at `https://assets.tilakpatell.com/audit/2026-12-17-space-stations/ux/` (`sheets/home-approach-<id>-1920x1080-low-keys.webp`, `sheets/home-inside-<id>-…`); each sheet's census, words, journeys and absences are on #3001 (Home 7799874236, Experience 7800436981, Projects 7801201467).

- Parked: Home's place card 18.8% of the screen, 149 words, 26 controls; Experience's and Projects' none (2.2%, 19 words). Projects is not in its own parked picture.
- On foot: Home's trade panel stays up in every room (18.4%, 283 words); Experience and Projects about 2.2% and 25 words.
- The place card's “Dock at Home” goes to the classic page, not the dock; the prompt beside it lands.
- The list of things to do is reached by no Tab; every other sheet is. Every sheet's controls are under 44 px for touch.
- Esc in your own eyes: the first leaves the mouse held and opens nothing; the second opens the menu over a held mouse.
- The seal and the lift take neither Enter nor Space.
- The gate (`--check`) on these runs: 0 failed; what is over is pending with its piece.
- The far, near and parked boxes of the first runs are not to be trusted (parts not drawn were boxed, the camera inside the box); the measure was mended and not run again.

Not shot in this session: Résumé, Contact and the Terminal; Home's states a driver fault missed (`back`, `launch`, `page-walk`, `way-page`) and its and Experience's start; the surfaces `dock-approach`, `dock-inside`, `galaxy-port`, `menus`, `refused`, `once`; the tablet and the controller. The phones were run once against the dev server: every way in held at Classic (no canvas, none of the scene's files).
