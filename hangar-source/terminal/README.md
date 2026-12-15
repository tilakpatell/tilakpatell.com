# Terminal station, “the core”: source hand-over

The sixth station of the showing copy. Pictures and this note here; code in `../app/`. Three.js r170, WebGL 2, not wired into the site.

## Run it

Serve `../app/` over http and open `#terminal`; `#terminal-core` opens it at a stop. `tools/test_st.mjs` with `ST=terminal` is the behaviour check. The tools serve `../app/` themselves and want a local three r170: `npm i three@0.170.0` in `app/`, or point `THREE_DIR` at one. `PRE='^Throw' tools/shots.mjs core` throws the breakers before the picture.

## What is where

| file | what it holds |
| --- | --- |
| `app/js/stations/terminal_plan.js` | the boxes, the core’s measures, rack rows and runs, the three breakers, the bay, `walkMask`, surfaces, the shell’s command output, the things-to-do list |
| `app/js/stations/terminal.js` | stops, the bay, lobby, the server hall (racks, aisles, breakers), exterior, zones |
| `app/js/stations/terminal_wings.js` | the core chamber and its state, the operator’s den and the shell, the cooling plant, the screen room |
| `app/js/main.js` | new here: a station may give `walkMask(x, z)` to cut shapes out of its rooms (a round wall, a well, rack rows) |

## The plan

Metres, Y up; mouth to −z, the walk to the screen straight along +z at x = 0, down the hall’s middle cold aisle (x ±2.75).

| room | x | z | height | reached by |
| --- | --- | --- | --- | --- |
| hangar bay | −36 … 36 | −104 … 0 | 24 | the mouth, 50 × 16 |
| lobby | −6 … 6 | 1.2 … 9.2 | 5 | door from the bay |
| server hall | −18 … 18 | 10.4 … 34.4 | 8 | door from the lobby; cross aisles at z 16.4, 22.4, 28.4 |
| core chamber | round, r 14, about (−33.2, 22.4), in the box −47.2 … −19.2 × 8.4 … 36.4 | | 14; a square well 16 m across and 26 m deep | the hall’s west door at z 22.4 |
| operator’s den | 19.2 … 31.2 | 22.4 … 34.4 | 5 | the hall’s east door at z 28.4 |
| cooling plant | 19.2 … 33.2 | 9.2 … 21.2 | 7 | the hall’s east door at z 16.4 |
| screen room | −6 … 6 | 35.6 … 47.6 | 8 | straight on |

The hall holds six rows of racks, sixty in all (pitch 1.25, depth 1.7, 2.2 tall) facing in pairs across cold aisles, backs across amber-glazed hot aisles that are closed to the walker. In the chamber a ring deck runs round the well, a bridge 3 m wide crosses to a platform round the core column. The bay is the shared true-size bay; the figure stands at (−16.4, −58).

## What it shows, and where the words come from

- **Server hall**: racks with LED faces redrawn at about 3 Hz, cable trays, a rain of light down the hall, three CRT panels (Rack 07, the cold aisle, the hot aisle) and tty1. Three breakers on the walls (A west, B east, C west): a lever and a lamp from red to green.
- **Core chamber**: the core column with scrolling glyphs, five rings, a pulse, a halo and motes; it runs at a sixth, red, until all three breakers are in, then comes up green over 3.2 s, and runs faster the nearer you stand. Eight consoles round the ring deck; a plaque and “~$ ls /core”.
- **Operator’s den**: three CRT desks (generated model); the first is the shell, with the site’s own commands as buttons (help, about, whoami, experience, projects, skills, education, contact, logs, core, neofetch, ls). Their output is made from the same data as the pages. A big screen types a session; twelve scopes; help and neofetch panels.
- **Cooling plant**: six chillers (generated model) with turning fans, wall fans, pipes and rising air; “~$ sensors”.
- **Screen room**: the Terminal page typing help, about and skills.
- **Things to do**: throw the three breakers, ask the shell, read the logs, check the sensors, watch the screen.

No email and no phone number: `contact` prints GitHub, LinkedIn and the site.

## Outside

The chamber as a plated drum with green ribs and a low dome, the core’s cap glowing at the top; the well hangs 26 m under the hull as a banded shaft with the core’s root lit at its foot; four fan towers on the plant’s roof; roof vents lit green over the hall.

## Effects this station adds

1. `walkMask(x, z)` (above).
2. A zone that runs below the floor (the chamber’s zone from y −26).
3. An `InstancedMesh` of falling dashes; a scrolling canvas on the core.
4. Two more models: `assets/chiller.glb`, `assets/crt.glb`, textures cut to 1024.

## Checked

Headless Chromium on SwiftShader: every stop on walkable floor, every way walkable, all 20 usable things run with no console error, the breakers bring the core up (`tools/test_st.mjs`, `ST=terminal`). Pictures in `shots/` at the High level, 1000 × 562. Not measured: frame rate on a real GPU.
