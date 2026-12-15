# Experience station, “the hall of roles”: source hand-over

The third station of the showing copy, built to the same standard as Projects and Home. This folder holds the pictures and this note; the code is in `../app/`, which is the whole showing copy: one runner, one shared kit, one module per station.

Nothing here is wired into the site. It is three.js r170, WebGL 2 only, loaded from a CDN by import map. Fitting it to the site (r186, the node path, the device rule, the living cast) is the fitting lane’s work.

## Run it

Serve `../app/` over http and open it. `#experience` opens this station, `#experience-nave` opens it at a stop; a role’s id from the hall’s card (`aws`, `rtx`, `bose`, `pendar`, `empowerreg`, `src`) flies to its alcove. `tools/test_st.mjs` with `ST=experience` is the behaviour check; `tools/test_x.mjs` runs the quiz, the role stops and the phone layout.

## What is where

| file | what it holds |
| --- | --- |
| `app/js/stations/experience_plan.js` | the boxes, the bay, the museum’s measures, surfaces, the passport and the things-to-do list, the role card |
| `app/js/stations/experience.js` | stops, hangar bay, lobby, the nave and its six alcoves, exterior, zones, sun, orbit, role stops |
| `app/js/stations/experience_dioramas.js` | the six working models on the daises |
| `app/js/stations/experience_wings.js` | rotunda, instrument room, screen room, the lectern’s three questions |
| `app/js/shell.js` | shared kit; new here: `departures()` (the board every bay carries, moved out of Home), `drawPanel` takes `chip` (chip size) and keeps a large title clear of its kicker, `bay()` fits a long name on the pad |
| `app/js/main.js` | the runner; new here: a card can carry `pick` (choice buttons that run a function), a zone can carry `rigAt(p)` (see Effects), `ctx.camera`; a station may give `floorY(x, z, feet)` for decks and stairs (unused here, it is for the Résumé station) |

## The plan

Metres, Y up. The bay mouth faces −z, toward the sun; the walk from the ship to the screen is one straight line along +z at x = 0. West is −x. Interior boxes (`experience_plan.js`):

| room | x | z | height | reached by |
| --- | --- | --- | --- | --- |
| hangar bay | −20 … 20 | −28 … 0 | 14 | the mouth, x −16 … 16, y 0 … 11, in the plane z = −28 |
| lobby | −6 … 6 | 1.2 … 9.2 | 5 | 4 m door from the bay |
| nave | −16 … 16 | 10.4 … 42.4 | 10 at the aisles, a barrel rising 3 m more over the middle 12 m | 4 m door from the lobby |
| rotunda | 17.2 … 37.2 | 28.4 … 48.4 | 9, dome mouth r 8, rise 5 (crown at 14), centre (27.2, 38.4) | 4 m door in the nave’s east wall, z 36.4 … 40.4 |
| instrument room | −31.2 … −17.2 | 32.4 … 44.4 | 6 | 4 m door in the nave’s west wall, z 36.4 … 40.4 |
| screen room | −8 … 8 | 43.6 … 55.6 | 9 | 5 m door, straight ahead |

The museum’s measures are the brief’s: colonnade 6 m either side of the spine on columns of radius 0.55; alcoves 8 m long, three a side, alcove *i* on the west if *i* is even, row ⌊*i*/2⌋ from the lobby; partitions 0.5 m thick and 7 m tall; a dais 11 m out, radius 2.4, 0.32 high; the far 8 m is the crossing. Alcove *i* holds role *i*, oldest first: SRC, Empowerreg, Pendar, Bose, RTX, AWS.

### The bay

The station stands no ship of its own. `BAY` in `experience_plan.js` says where a visiting ship goes, and the runner parks one there:

- `mouth`: the door field, side `n`, x −16 … 16, y 0 … 11, plane z = −28.
- `pad`: centre (0, −15), radius 7.5, with clear floor to 9 m round it for a hard landing. The six pylons stand 9.3 m and more from the pad’s centre, either side of the way to the door.
- `approach`: straight in along +z at x = 0: (0, 7, −120), (0, 6, −60), (0, 5, −30), (0, 2.5, −15). Nothing outside crosses it: the fins and solar strips are at x beyond ±17, the barrel and mast are behind the bay.
- `ship`: where the showing copy parks it (position, heading, length).

## What it shows, and where the words come from

Every word about the work comes from `content.js` (the six roles of `src/data/experience.js`), reversed to oldest first. Nothing in a station file restates a fact.

- **Each alcove**: a glass case at its mouth with the role’s badge (E reads the role’s card and stamps the passport; a ring of light over the case comes up in the role’s colour), a 4.8 × 2.5 m plaque on the partition beyond (company, short title, dates and place, the summary cut to 120 characters, the result or the sector), the year on the back wall, and a working model on the dais at 1.3 times size:
  - SRC: a radar turning over a scope with range rings and a sweep, a radio and binders; pages rise into a knowledge graph of 26 nodes.
  - Empowerreg: an analyst’s desk with a device under a ring lamp, a severity heatmap and a log monitor that move, an assistant light with two rings.
  - Pendar: an optical table with a laser head, two mirrors, a lens and a spectrometer, the beam in red, an oscilloscope trace redrawn ten times a second, the acquisition app, and the rig it replaced on the shelf below.
  - Bose: a speaker with working cones and sound rings, headphones turning, and a waterfall of log lines that stops on the one bad line.
  - RTX: a turbine engine on its stand, the old application’s cabinet, a cloud with workloads rising into it, a roadmap arc on the floor (Discovery, Execution, Xeta Cloud, 2028 goals: the role’s own words).
  - AWS: a data hall in miniature, eight racks across a cold aisle with LEDs, a capacity column over each rack filling to its plan line, three agent lights going from rack to rack.
- **Nave**: the colonnade beam carries each role’s year and name in light; a ring lamp hangs at every bay; the timeline runs down the floor as two lines of light 1.4 m apart with the year and the names at each pair of alcoves, turns under a compass at the crossing and runs east into the rotunda.
- **Crossing**: two sofas, signs over the three doors, and the lectern’s three questions. The questions and their choices are made from the roles’ data: which came first (SRC, Inc.), whose summary (Bose’s), which tool was used at RTX (Application modernization, against Amazon Redshift, FastAPI and Qt/PySide6). A wrong answer is crossed off with where to look.
- **Rotunda**: a night-blue dome with twelve meridians of light and an eye at the crown; twelve columns; in the middle a column of light with the timeline wound round it as a ribbon, a medallion for each role (newest at the top), beads rising and dust in the shaft. Six “mark” panels on the walls (the role’s result value and label; AWS, which has none, shows its short title). The lectern winds it up.
- **Instrument room**: six panels of tools, three a wall; an armillary of six rings in the brief’s colours with a tile for every tool going round; three plinths (astrolabe, tool chest, microscope). Its card counts the roles that list Python from the data (5 of 6).
- **Screen room**: the Experience page as slides, the list and then a role at a time; using the screen offers the six roles and flies to the one picked.
- **Things to do** (lobby board): stamp the passport, answer the three questions, wind up the timeline, turn the armillary, watch the screen.

Left out on purpose, for the lanes that own them: the docent droid and its round, the cast and their lines, “follow the docent”, the prizes. The desk, spectrometer and racks the brief has as generated models are built from primitives here; the radar, the headphones and the turbine are generated models.

## Outside

The same rooms, read from outside: one plated barrel from wall to wall over the nave with a bronze rib at every bay (five, as inside), three fins a side at the alcove walls with a pinnacle on each, the rotunda’s drum and dome with the lit eye at its crown, a mast behind with six rings of light in the roles’ colours (oldest lowest), dishes on the instrument room. Slate plating with bronze, against Home’s cream and brass and Projects’ white.

## Effects this station adds

Everything else is what Projects and Home already use. New here:

1. **A rig that follows the walker.** `Zone.rigAt(p)` returns the light rig for where the camera is; the runner fades the pool out and in (0.22 s) when the answer changes. The nave uses it to bring up the pair of alcoves you stand between, and the crossing: four shadowed spots and four points is the whole pool, and six alcoves need more. `Zone.rig` stays the rig the probe is captured with (a broad one). On the site this is one more input to whatever lights a zone; nothing else depends on it.
2. Canvas textures redrawn while running, at 4 to 10 Hz, and only while the camera is within 24 m (monitors, the oscilloscope, the log waterfall, rack LEDs).
3. One small unlit shader on a disc (the radar scope: rings, a sweep, five blips). It is self-contained: `uT` and a `vUv`.
4. Additive unlit meshes with animated opacity or scale (laser halo, sound rings, capacity columns, the column of light), additive `Points` moved on the CPU (36 beads, 220 dust motes), `LineSegments` (the graph’s edges), `Sprite`s (30 tool tiles).
5. Back-face material inside the rotunda’s dome and a double-sided coffered barrel inside the nave; `shadowSide: DoubleSide` on the plating.
6. Three more models: `assets/radar.glb` (3.2 MB), `assets/phones.glb` (2.3 MB), `assets/turbine.glb` (3.5 MB), generated from plain text prompts, textures cut to 1024.

No station depends on a top-level-only effect. Every level draws the same picture; the levels differ only in what the runner already switches.

## Checked

Headless Chromium on SwiftShader: every stop stands on walkable floor, every way between stops is walkable, all 33 usable things run with no console error (`tools/test_st.mjs`, `ST=experience`); the quiz runs wrong-then-right to its end, the six role stops land on walkable floor (`tools/test_x.mjs`). Home and Projects pass their checks again after the shared changes. Pictures in `shots/` are at the High level, 1000 × 562. Not measured: frame rate on a real GPU.
