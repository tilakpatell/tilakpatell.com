# The Red Book in Bag End, in Hobbiton

## What was asked

The owner, 2026-12-13: “Improve the red book the actual book itself in the LOTR world … Make it in depth and make pr and merge”, then “I want the red book and interior to be amazing and part of the 3d world itself with hobbiton. Make it so its integrated and make a session about it. Make it amazing”. Before that, 2026-12-12 ([the decision](../../decisions/2026-12-12-middle-earth-lands-in-hobbiton.md)): “inside hobbiton bilbo is the red book etc and that's the 3d world/starting point”, and “if we can walk into the house with the book”.

So the Red Book and the room it lives in become part of the walked Hobbiton (`/middle-earth/shire`). You walk the Shire, go in at Bag End’s round door, and the room inside is a real Bag End, with the study, Bilbo’s desk and the Red Book on it; you read the book there, in the same scene, with its pop-ups, its leaves turning and its music. The book itself is made far better.

## What is wrong today

- **The book** (`src/components/middleearth/redbook/book3d.js`, before this work) was slabs: each board a `BoxGeometry`, each half’s pages a box of the same thickness whatever page was open, the spine a twelve-sided cylinder, the cover a flat plane with gold painted on canvas, no headbands, no ribbon, a leaf that curled one way along its length. Shut, its halves did not meet. Measured in the study at 1440 × 900, software GL, high tier, open on the first page: 97 calls, 47,969 triangles.
- **Bag End in Hobbiton** (`src/components/middleearth/shire/inside.js`) is one round parlour of cylinders and boxes: a box armchair, a box bookcase of box books, a round table, and a Red Book of four boxes. Pressing E at it jumps to another page, `/middle-earth?page=bag-end` (PR #1998).
- **The Red Book’s study** (`redbook/study.js`, at `/middle-earth`) is the rich room, on its own page, with the pop-ups, the Palantír, the Ring and the music in its module (`redbook/module.js`).

## The design, in four lanes

Each lane is its own pull request, merged before the next starts, looked at in a browser and measured with `renderer.info`.

### 1. The book itself

A bound book, drawn from pure numbers (`redbook/binding.js`, tested, proved in `proofs/Proofs/Binding.lean`):

- **The text block is one thickness shared between the halves** (`split`): 30 mm in all, never under 2.5 mm a side (an endpaper and a leaf), all on the right at the first page and all on the left at the last, sliding over as a leaf goes (`book.js`’s `place`, so a riffle of many pages carries them across).
- **Each page curves down into the gutter** (`gutter`): flat from 30 mm out, falling as the square to 3.2 mm under its face at the spine, with no kink where the curve meets the flat. The block’s top, the spread’s painted ground and its moon-letters all bend to it (`spread.js`’s `halfGeometry({ bend })`).
- **The left half turns on the right page’s face when shut and on its own block when open** (`hinge`), so the shut book’s pages meet.
- **Boards** are the outline extruded and bevelled, their corners rubbed round and a little uneven; each its own inner face, outer face and edges.
- **The spine** is a skin recomputed as the cover moves: from the round back of the shut book (standing 11 mm proud of the boards’ edges) to flat under the gutter when open, with five raised bands that stand 1.6 mm, an inner skin on the block’s back, its two ends, and a silk headband at the head and the tail.
- **The cover** is tooled in relief: one drawing of its tooling gives the leather’s colour, a normal map of the tool pressed into the goat’s grain, and where the gold leaf lies. The gold is metal in the material (`mats.js`’s `tooled`), smooth and mirroring the study’s environment, so the candles and the fire catch it as gilt; it is worn off where a century of hands rubbed the edges, the corners and the fore edge.
- **The page edges** show the leaves’ lines in the paper’s cream, darker toward the outsides, foxed in spots; their UVs are measured in blocks, so the lines keep their size whatever the thickness.
- **A green silk ribbon** lies in the gutter from the head and hangs out over the tail onto the desk, its end cut in a V.
- **The leaf in its turn** is a sheet 24 by 6, its corner nearer the reader leading as a thumb turns a page, landing on the left block’s height.

The spread contract (`show`, `setCover`, `setLeaf`) is kept; `setThrough(f)` is added. `book.js`’s rules and tests are kept.

### 2. Bag End’s rooms in Hobbiton

`shire/inside.js` grows into a folder, `shire/bagend/`, as rich as the study: the round hall behind the green door, the parlour with its hearth (the grate, the fire and its light, the mantel with Bilbo’s envelope as #1998 has it), panelled walls, beams that follow the round, the maps and the barometer, and a passage to Bilbo’s study with his desk, his chair, the candles, the map of the Lonely Mountain, the round window to the night over the Hill, and the Red Book on the desk, drawn by lane 1’s `createBook`. The painted things the study already draws (its canvases in `redbook/studyArt.js`) are reused, not copied. The room stays where it is (under the world at `INSIDE`), lit by the fire, the candles and the moon at the window, its lights turned down outdoors as #1998 does, and the Ring’s steps with Gandalf keep their place in the parlour.

### 3. Reading in Bag End

The Red Book’s playing is taken out of the study’s module into a reader that any scene can hold (`redbook/reader.js`): the book’s rules, the spreads kept and dropped, the pop-up lights handed to a few point lights, the toys, the finds, the keep (`tp-redbook`), the music. `redbook/module.js` holds the reader with the study around it, as before; Hobbiton’s Bag End holds one on Bilbo’s desk. At the desk, E (the button on a tablet) sits you down: the walk hands over to a reading view over the book, the HUD gives the page’s title and its words, its turns and the way back up; Esc or Leave stands you up again where you sat. Things the study alone has (the Palantír, the Ring held up, the night through the window with Gandalf and the Valar) come to the desk in Bag End if they fit in the frame’s budget; whatever does not is written in the worlds hand-off’s “Left”.

### 4. The old page, the routes and the hand-offs

`/middle-earth` opens Hobbiton at Bag End’s desk with the book open ([the decision](../../decisions/2026-12-13-the-red-book-is-read-in-bag-end.md)); `?page=` keeps naming a page; the links that sent you to the Red Book’s page (the towns’ menus, the Road’s end, the map) open the book in Bag End. The study page stays only as long as something still needs it, and the hand-offs and the map say where the book now lives.

## What is tested and how it is checked

- `redbook/binding.test.js` and `proofs/Proofs/Binding.lean` hold the binding’s numbers; `redbook/book.test.js` holds `place`.
- Each lane is looked at in a browser: Playwright shots at deviceScaleFactor 1 of the book shut, ajar, open, mid-turn, its spine, its fore edge and its tail, and the rooms, and `node scripts/autopilot-check.mjs --routes /middle-earth/shire /middle-earth`.
- Calls and triangles from `renderer.info`, before and after, in each lane’s record.
- Touch: the reading view on a tablet viewport, by touch.

## Not in scope

Phones (they get the Classic site, as every world does); new voices; a model of Bag End made on the desktop (everything here is built in code, as the study is); the chapters’ other houses.
