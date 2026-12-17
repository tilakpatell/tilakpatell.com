# The space stations’ UX: every station screen, shot and counted

The space stations lane’s evidence: what each screen a visitor meets at a station shows today, in each state it can be in, how much of the screen its interface takes, what it says word for word, which ways out it offers and which of them work, and what a journey through it costs in inputs, reads and seconds. The six home stations, the generated stations of every family, the Star Wars galaxy’s ports, what reaches a station from elsewhere, every refusal, and the phones that must stop at Classic. Data and text only: the pictures are remade by the script and go to the bucket (`https://assets.tilakpatell.com/audit/<date>-space-stations/ux/`), never to git.

## How it is made

`scripts/stations-ux-shots.mjs` (its parts under `scripts/lib/stations-ux/`) opens each surface through the dev hooks and helpers the stations’ own checks use (`__universeDebug.home`, `__universeDebug.dock`, `__universeDebug.teleport`; `scripts/lib/dock-walk.mjs`, `scripts/lib/flight-open.mjs`) and walks a fixed, named list of states, each shot twice without a frame drawn between: as a visitor sees it, and as a plate with the interface hidden, for a design to be laid over. Its header says how to run it here and on the owner’s desktop. It changes nothing a visitor sees and re-implements no journey.

The surfaces and their states are `scripts/lib/stations-ux/plan.mjs` (pure, tested beside it), in the order of work:

| surface | what | states |
| --- | --- | --- |
| `home-approach` | the six home stations, parked by the bay to on foot | `<station>-parked`, `-way-asked`, `-seal`, `-lift`, `-arrived` |
| `home-inside` | the six walked, to the classic page and the launch | `<station>-room-<room>` (each room), `-todo`, `-talk`, `-use-<spot>` (each spot), `-card`, `-screen`, `-page`, `-back`, `-launch` |
| `dock-approach` | a generated station of each family (`own`; `rm`, the Curve's kit, in the Curve Rift; `sw`, the weathered kit, in the Maelstrom) | `<family>-parked`, `-market-tab`, `-run-in`, `-lift`, `-arrived` |
| `dock-inside` | the universe’s own walked whole; the other families’ counters and bar | `own-lobby-outfitter`, `-shipyard`, `-concourse-job-board`, `-stall`, `-haggle`, `-bought-loader`, `-sold`, `-exchange`, `-bar-bartender`, `-workshop-bench`, `-type-room`, `-leave-menu`, `-launch`; `<family>-stall`, `-haggle`, `-bartender` |
| `galaxy-port` | the Star Wars galaxy’s ports | `port-panel`, `port-market`, `port-bought`, `port-sold` |
| `menus` | what reaches a station from elsewhere | `flight-menu-market`, `-away`, `nav-map-stations`, `chart-station`, `chart-route`, `guide-home-station`, `guide-docked`, `saved-visit` |
| `refused` | every way a station says no | `hull-too-large`, `failed-seal`, `hard-landing`, `lift-held`, `too-little-money`, `hold-full`, `contraband-at-military-post`, `haggle-walked-away`, `station-with-no-bay` |
| `phones` | two phones at every way in: each must stop at Classic | `<phone>-direct-link`, `-saved-visit`, `-test-address`, `-station-link`, `-from-classic` |

The hands: the keys and the mouse, a standard controller, a finger on a supported tablet both ways up. The sizes here: 1920 × 1080, 1366 × 768, and 1180 × 820 and 820 × 1180 by touch; 3840 × 2160 on the owner’s card.

## What is absent

A state that cannot be reached here, or does not exist on `main`, is written in the run’s JSON as absent with its reason. Nothing is staged to look like a state it is not. Known before a shot is taken (`plan.mjs`’s `absentAtStart`): Projects’ seal and lift (it lands its ships in its own hangar, with no doors and no lift).

## The runs

Each run is added below as a dated section: its command, the date, and its counts.
