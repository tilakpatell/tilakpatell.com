# Landed: the home stations’ insides

The record of what has landed in the home stations’ insides since it got a record of its own on 2026-12-13; the lanes that are left are in [its hand-off](../HANDOFF-home-insides.md). An entry is a change on `main`: a bold name, the date, the files, the pull request’s number, the numbers measured; the newest at the end of its lane’s section, and nothing rewritten. A lane has a section so that two lanes landing in the same hour add their entries at different places: GitHub’s merge then takes both, where two entries added at the end of one list would meet. The four entries that landed before this record are in [the universe’s](universe.md) and stay there: lane 0 (“a file a station”), Home’s part one (“Home: the concourse, part one”), Contact’s part one (“Contact, the comms array”) and lane F3 (“lamps of a room’s own”).

## The spine, the record and the six together

- **A record of its own** (2026-12-13, `claude/busy-lovelace-gnsyux`). `docs/superpowers/landed/home-insides.md`, the hand-off’s “Landed”, `docs/README.md`. Ten lanes were open at once, each adding an entry at the end of the universe’s record, which other work on `main` also added to about every twelve minutes (fourteen merges in the two and a half hours from 10:45 UTC) while a pull request’s checks take about twenty: GitHub’s merge does not use `merge=union`, so a pull request that was green found itself conflicting before it could merge (the Terminal’s, #2182, three heads running). With a record of the lane’s own, only the insides’ lanes meet in it. Pages alone; no code.

- **A section a lane** (2026-12-13, `claude/busy-lovelace-gnsyux`). This record, the hand-off’s “Landed”. A record of the lanes’ own (the entry above) kept other work out of it, but the lanes still met each other: every landing added at the end of this list and a row at the end of the decisions’ index, so each landing turned every other green pull request conflicting on GitHub, and one could land each run of the checks (about thirty minutes). Tried on the open branches with the union rule switched off, as GitHub merges: #2182, #2166 and #2164 met in exactly these two pages and nowhere else. Now an entry goes at the end of its lane’s section here, and a lane’s row in the decisions’ index goes after a row of its own (the hand-off says which); tried in a scratch repository, three branches adding in three sections and after three neighbouring rows merge without a conflict. Pages alone; no code.

## F1, the visitors

## F2, things to do

## F3, the light

## S, the two sites a step apart

## H1, Home: the concourse

- **Home: the concourse’s light** (2026-12-13, `claude/home-h1-concourse-two`, pull request 2226; [the evidence](../evidence/home-concourse/README.md#its-light-2026-12-13)). `places/home/home.js` gains `lights` and `grade` on F3’s shared system: a spot down through the dome’s mouth, the orrery’s sun, spots on the portrait and over each lounge, all in amber; the cantina dark under its hung lamps with a strip along the foot of the bar; a grow lamp over each of the garden’s beds and a spot on the bronze; the gallery cool, a blue strip under its windows and the globe’s own light. The whole frame, worst view (the cantina among its tables), drawn in software: low 153 calls and 281,160 triangles (half its row: 175 and 400,000), mid 144 and 415,237 (250 and 750,000), high 165 and 508,895 (350 and 1,500,000). The regulars and the things to do wait on F1 and F2.

## H2, Experience: the hall of roles

## H3, Projects: the workshop

- **The Projects station’s foundry, part one** (2026-12-13, `claude/home-projects-foundry`, pull request #2184; lane H3 of [the home stations’ insides](../HANDOFF-home-insides.md), [the design](../specs/2026-12-13-home-stations-lived-in-design.md)’s part E, [the decision](../../decisions/2026-12-13-the-foundry-moves-by-the-clock-and-is-dressed-from-poly-haven.md), [the evidence](../evidence/home-projects-foundry/README.md)). The workshop was one hall, 24 by 20 m, with three cases and a bench, and nothing in it moved. `places/home/projects.js` is now a foundry: the floor (the hall, kind `shopfloor`, 48 by 20 m under 12 m, no deeper than it was, the lane to the screen kept clear), with a bench and a model a project (eight: `project0` to `project2`, `other0` to `other4`), a conveyor of prototypes with three robot arms at it, a build cell where two more weld a rover on a turntable, a gantry crane taking a crate from the belt’s end to the stack, a machining centre, a press, a catwalk overhead (seen, not walked); and three wings, the test range, the arcade round the emulator’s console and the fabricator with its printer. `SET` in it says where the set pieces stand, to the walker and the scene both; `home/projectsMoves.js` (pure, 13 tests with the plan’s) says how they move, each a function of the time; `home/projectsScene.js` draws them, a merged mesh a room for what is lit and one for what glows, the arms’ links instanced. `places/homeWords.js` gained the slots `other0` to `other4`, `range`, `world` and `fab`, all from `src/data/projects.js`. Twenty-three of Poly Haven’s CC0 models, three cuts each, by `scripts/home-projects-cc0.mjs` (4.19 MB the high cuts, 2.83 MB the mid, 1.70 MB the low). The spine’s `places/dockScene.js`: the walk’s camera keeps 1.1 m off of a wall’s slab (`WALL_CLEAR`), where it stood inside the kit’s wall units. Measured in software by `scripts/home-inside-check.mjs`: the most a frame draws is 167 calls and 388,693 triangles at mid (half the row is 250 and 750,000) and 135 and 265,209 at high (350 and 1,500,000); the old hall drew 51 and 40,424. No Meshy credit spent: the session could not store the key, and `scripts/meshy-home-projects.mjs` holds the ten pieces’ words unmade. Owed: frame times on a real chip, touch on a tablet.

## H4, Résumé: the archive

## H5, Contact: the comms array

- **Contact’s night watch: the home stations’ insides, lane H5, part two’s light** (2026-12-13, `claude/home-contact-night-watch`, #2231; [the evidence](../evidence/home-contact/README.md), “Part two”). On the light lane F3 landed (`places/homeLights.js`): `home/contact.js` says its lamps (the sun in through the hall’s east glass in two shafts and through the deck’s, a glow a console, a spot on the array’s model and one a booth, the post room’s working lamps, a lamp over the lounge’s table) and a grade a room (blue under a low roof light, the kit’s strips down, the listening post all but dark); `home/contactScene.js` draws the dish’s beacon as a band across the hall’s floor each time a beam comes round. The most in any frame, in software: low 132 calls (view-2), 264,010 triangles (view-2); mid 137 calls (row-south), 333,644 triangles (row-north); high 147 calls (row-south), 337,561 triangles (row-north); each inside half its row. The envoys and the things to do wait on F1 and F2; the Meshy pieces on the key.

## H6, the Terminal: the core
