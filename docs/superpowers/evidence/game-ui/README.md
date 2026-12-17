# The game’s interface outside a fight: every screen, shot and counted

The game UX and UI lane’s evidence (the owner, 17 December 2026, on #3001: “the current UX ui sucks sitewide anyways”): what every screen of the game that is not a fight shows on `main` today, in each state it can be in, and what it is made of. Data and text only: the pictures are remade by the script and kept on the branch `claude/game-ui-pictures` (never merged), under `pictures/game-ui-<date>/`, linked from the coordination issue by their raw address.

## How it is made

`scripts/game-ui-shots.mjs` (its header says how to run it; the part of the map is `docs/architecture/game-ui.md`) opens each surface and walks a fixed, named list of states (`scripts/lib/game-ui/plan.mjs`; `node scripts/game-ui-shots.mjs --plan` prints them). Each is shot twice with no frame drawn between: as a player sees it, and as a plate with every element hidden, for a design to be laid over. The reader, the hold and the plate are the combat UI lane’s (`scripts/lib/combat-ui/page.mjs`); the count is its census (`scripts/lib/hud-census.mjs`), and this lane’s five counts are worked out from the same rows (`scripts/lib/game-ui/counts.mjs`).

- **Nothing on trust.** A state is shot once the page itself says it holds: the dialog there, the selected tab, the tab’s body by its `data-tab`, a heading scrolled to, a dev hook’s answer. Beside each picture, what the page said (`said` in `game-ui-shots.json`).
- **Motion.** A change is shot as a strip, 0, 50, 100, 150, 250 and 400 ms after its cause (for a thing that lasts, also its last frame and the frame after), on a clock the script steps: it holds every animation the page runs and sets each to the time asked (`scripts/lib/game-ui/clock.mjs`). What the page times with `setTimeout` (a toast’s life, a body arriving) runs on the wall’s clock and is not stepped. Then the same strip with motion reduced, where every frame after the cause should be the end state: a cut.
- **The hands.** At 1920 × 1080 by keys and a mouse, and by a controller (a standard pad put in `navigator.getGamepads`, as `scripts/galaxy-pad-check.mjs` does) for a state whose face changes with the hand; at 1180 × 820 and 820 × 1180 by touch, a supported tablet; at 3840 × 2160 for what grows with the screen. Phones are shot for the record only: they must show the Classic site and the bigger-screen sheet.
- **Software GL.** In the cloud container the scene is drawn by SwiftShader, which shows layout and behaviour, never looks or a frame’s time. Real frames on the owner’s GPU are on hold for every cloud lane (#3001, 7799094129).

## The columns

The census’s (`scripts/lib/hud-census.mjs`; the combat UI evidence, `docs/superpowers/evidence/combat-ui/README.md`, says each at length):

| column | what it is |
| --- | --- |
| `cover` | the share of the screen the union of the interface’s boxes covers, on a 4 px grid |
| `panels` | boxes with a background or a border |
| `words` | how many words are on screen |
| `caps` | key caps |
| `sizes`, `colours` | distinct type sizes, and distinct colours of ink and borders |
| `min px` | the smallest type |
| `bare` | text over the picture with no glass under it and no shadow |
| `anim` | elements running an animation |

This lane’s five (`scripts/lib/game-ui/counts.mjs`):

| column | what it is |
| --- | --- |
| `controls`, `small` | what can be pressed (a button, a link, a field, a tab, a switch, a slider, an option, known by its tag or a class that ends in its word), and how many are drawn under the hit floor: 36 px with a mouse, 44 by touch (`docs/health/RULES.md`, UI rule 2) |
| `nest` | the deepest run of framed boxes one inside another (a panel in a panel in a panel), by their boxes |
| `radii`, `borders` | distinct corner radii and border styles on screen; a dash while the census’s rows do not carry them |
| `contrast`, `<4.5` | the lowest contrast of a run of text against the painted boxes under it (its own among them), each laid over the one beneath and the largest over black, and how many runs are under 4.5 to 1 |
| `sheet`, `shows` | the largest painted box’s share of the screen, and the share of the screen under no box at least half opaque (the picture still showing) |

What the census’s rows lack, and so is counted without: a control’s `role` and its hit area (a `.hit-pad` reaches further than its drawing, so `small` may name a control whose press is wide enough); an element’s parent (`nest` is by geometry); its corner `radius` and `borderStyle` (`radii` and `borders` are dashes). The rows belong to the combat UI lane’s reader; these were asked of it on #3001.

## What is absent

A state that cannot be reached in software GL, or does not exist on `main`, is written in `game-ui-shots.json` as absent with its reason, and listed under each run below. Nothing is staged to look like a state it is not.

## The runs

Each run is a dated section here, or a dated file beside this README: its command, the date, the count’s tables, the absent states, and what was seen.
