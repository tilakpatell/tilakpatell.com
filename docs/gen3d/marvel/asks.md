# The Citadel’s asks: what each model is made from

The words of the fifty asks to the owner’s desktop for the Citadel at the End of Time ([the design](../../superpowers/specs/2026-12-13-marvel-citadel-design.md), §4.4 and §4.6; the facts in [the research note](../../research/2026-12-13-mcu-citadel-and-doomsday.md)). The list of models, their faces, heroes, stream groups and where each ask stands is `src/components/avengers/manifest.js`; this page holds only what each ask says. `node scripts/mv-asks.mjs --batch <n> [--dry-run]` reads both and opens a batch’s issues, labelled `gen3d`.

Each ask is a prompt, not a picture: the desktop draws the concept picture from it (`scripts/gen3d/picture.mjs`, which adds a single object, centred, on plain white, in a three-quarter view from slightly above) and makes the model from that picture. The runner’s pull request carries the picture and the judging sheet, under `docs/gen3d/`, so each concept picture is seen beside its model before it merges. No film still, wiki picture or other frame is passed as an image.

## The rules every ask keeps

- **One place.** The house was carved by He Who Remains out of the asteroid it stands on: black rock with a vein of gold, and nothing else, no wood, no carpet, no paint. A showy Gothic Revival picked over by a recluse, with stranger tessellated columns. Dusty everywhere but the study, which is spotless. After the second season the north end has fallen in.
- **One object an ask**, the whole of it in frame. A thing that moves is its own model: a door’s leaf, the pendulum, the clock’s hand, arms and globes.
- **Nobody’s likeness, nobody’s mark.** No person, character, costume, logo, emblem, lettering or numeral in any ask. The causeway’s sentinels are robed and hooded with nothing inside the hood; the throne is empty. No ask names a film, a show, a studio or a character, so the picture model has nothing to reach for.
- **The materials named** in each, through its look below.

## The art direction

Every prompt is its subject, a comma, and one of these three, so the fifty read as one place:

```
rock: natural black basalt-like volcanic rock, matte, with sharp fractured faces and a thin natural vein of gold running through it, faint dust, uncarved, the whole object in frame, three-quarter view, plain white background, no people, no text, no logos
stone: carved from matte black basalt-like stone with thin veins of gold inlay running through it, Gothic Revival forms with faceted tessellated detail, worn edges and a fine layer of dust, the whole object in frame, three-quarter view, plain white background, no people, no text, no logos, no emblems
study: spotless and polished, made of black stone, gold and aged brass, fine Gothic Revival detail, no dust, the whole object in frame, three-quarter view, plain white background, no people, no text, no logos, no emblems
```

## Batch 1: the boot stretch

### mv-shelf
- look: rock
- what: a flat ledge of black rock, a rough oval platform whose worn top is nearly level and whose edges break away underneath in jagged cliffs, like the tip of a floating island
- prompt: a flat ledge of black rock shaped like the pointed tip of a floating island, a rough oval platform with a worn, nearly level top, its edges breaking away underneath into jagged hanging cliffs

### mv-stair-run
- look: stone
- what: one straight flight of wide monumental stone stairs, about twelve worn steps between low balustrade walls with a gold line along their coping, on rough rock
- prompt: one straight flight of wide monumental stairs, about twelve worn and chipped steps between low solid balustrade walls with a gold line along their coping, standing on rough rock, open at the top and the bottom so it can repeat

### mv-stair-landing
- look: stone
- what: a square stone landing for a monumental stair, an empty square plinth at each corner, low balustrade walls on two sides and a gold line pattern in the floor, on rough rock
- prompt: a square landing platform for a monumental stair, an empty square plinth at each of its four corners, low solid balustrade walls along two sides, a gold line pattern inlaid in its floor, standing on rough rock, open at the front and the back

### mv-crown-centre
- look: stone
- what: the middle of a grand Gothic front carved out of a black crag: raw rock at the base and sides turning into dressed masonry, buttresses, tracery windows and a tall empty pointed-arch portal
- prompt: the middle section of a grand Gothic cathedral front carved straight out of a black crag, raw rock at its base and sides turning seamlessly into dressed masonry, tall buttresses, tracery windows, a deep and tall empty pointed-arch portal at its centre, a jagged rock crown on top, wider than it is tall, flat at the back

### mv-crown-west
- look: stone
- what: the west part of a Gothic front carved out of a black crag, lower than the middle, tall lancet windows and flying buttresses, ending on its west side in raw cliff
- prompt: the left wing of a Gothic cathedral front carved straight out of a black crag, lower than a central section, tall dark lancet windows and flying buttresses, its masonry dissolving on the left side into raw unworked cliff, flat at the back

### mv-crown-east
- look: stone
- what: the east part of a Gothic front carved out of a black crag, lower than the middle, tall lancet windows and flying buttresses, ending on its east side in raw cliff
- prompt: the right wing of a Gothic cathedral front carved straight out of a black crag, lower than a central section, tall dark lancet windows and stepped buttresses, its masonry dissolving on the right side into raw unworked cliff, flat at the back

### mv-crown-tower
- look: stone
- what: a tall slender Gothic tower rising out of raw black rock, pinnacles and a steep spire, every window dark but one tall pointed window near the top, lit warm from within
- prompt: a tall slender Gothic tower rising out of raw black rock, clustered pinnacles and a steep spire, rows of dark pointed windows, and one single tall pointed-arch window near the top glowing warm amber from within

### mv-rock-a
- look: rock
- what: a tall jagged cliff outcrop of black basalt with columnar fractures and a gold vein running diagonally through it
- prompt: a tall jagged cliff outcrop with columnar fractures and sharp broken faces, the vein of gold running diagonally across it

## Batch 2: the doors and the hall

### mv-door-left
- look: stone
- what: the left leaf of a colossal double door, a tall stone slab whose top curves up to its inner edge as half a pointed arch, deep Gothic tracery panels and a branching gold vein, no handle
- prompt: the left leaf of a colossal double door, a tall thick stone slab whose top edge curves up toward its straight inner edge as half of a pointed arch, carved in deep Gothic tracery panels with a branching river of gold inlay through them, no handle, no symbols

### mv-door-right
- look: stone
- what: the right leaf of a colossal double door, a tall stone slab whose top curves up to its inner edge as half a pointed arch, deep Gothic tracery panels and a branching gold vein, no handle
- prompt: the right leaf of a colossal double door, a tall thick stone slab whose top edge curves up toward its straight inner edge as half of a pointed arch, carved in deep Gothic tracery panels with a branching river of gold inlay through them, no handle, no symbols

### mv-hall-bay
- look: stone
- what: one bay of a dark Gothic nave: two massive faceted columns rising into a ribbed pointed vault, a clerestory opening above, gold veins up the columns and ribs, open on both sides
- prompt: one repeating bay of a dark Gothic cathedral nave, two massive columns made of many narrow faceted faces rising into a ribbed pointed vault between them, an open clerestory window above, gold veins running up the columns and along the ribs, open on both sides

### mv-hall-column
- look: stone
- what: a single tall stone column whose shaft is many narrow faceted faces, each turned a little from the last, on a stepped base under a flared Gothic capital, with gold veins up the facets
- prompt: a single tall column whose shaft is built of many narrow faceted faces, each face turned a little from the one below so the column seems to twist, a stepped base and a flared Gothic capital, gold veins climbing through the facets

### mv-dial
- look: stone
- what: a great round clock face inlaid in a low stone disc: concentric rings, twelve long gold radial lines as the hours, no numerals, worn and dusty
- prompt: a great round clock face inlaid in a low flat disc of stone, concentric rings and twelve long gold radial lines for the hours, plain gold marks and no numerals, a slightly raised worn rim, seen from high above at an angle

### mv-pendulum
- look: stone
- what: a heavy pendulum: a long slender dark bronze rod with a pivot bracket at its top and a large lens-shaped stone bob banded in gold at its foot
- prompt: a heavy pendulum hanging straight down, a long slender rod of dark bronze with a pivot bracket at its top, ending in a large lens-shaped bob of black stone banded in gold

### mv-lift-car
- look: stone
- what: an open Gothic lift car: a square black stone floor with a gilded brass cage of pointed arches and tracery on three sides under an ornate domed canopy, open at the front, empty
- prompt: an open Gothic lift car, a square black stone floor with a gilded brass cage of pointed arches and tracery on three sides, an ornate domed canopy above, open at the front, empty

### mv-lift-gate
- look: stone
- what: a closed folding lattice gate of dark gilded brass, criss-cross bars between two upright posts under a pointed-arch tracery header
- prompt: a folding lattice gate of dark gilded brass standing closed, criss-cross diagonal bars between two upright posts, a pointed-arch header of tracery across the top

## Batch 3: the rocks and the sentinels

### mv-rock-b
- look: rock
- what: a wide low ledge of black basalt with stepped broken edges and a gold vein along it
- prompt: a wide low ledge of rock with stepped, broken edges and a flat-ish top, the vein of gold running along its length

### mv-rock-c
- look: rock
- what: an overhanging crag of black basalt, a heavy rock jutting out over empty space with a gold vein across its underside
- prompt: an overhanging crag, a heavy mass of rock jutting out sideways over empty space, the vein of gold crossing its underside

### mv-rock-d
- look: rock
- what: a cluster of tall hexagonal basalt columns of different heights, one cracked by a gold vein
- prompt: a cluster of tall hexagonal basalt columns of different heights standing together, one of them split by the vein of gold

### mv-rock-e
- look: rock
- what: a tilted outcrop of broken black basalt slabs leaning against one another, a gold vein in the largest
- prompt: a tilted outcrop of broken angular slabs leaning against one another, the vein of gold running through the largest

### mv-rock-f
- look: rock
- what: a weathered rounded mass of black basalt, cracked and pitted, with a thin gold vein
- prompt: a weathered rounded mass of rock, cracked and pitted, the vein of gold winding across it

### mv-sentinel-left
- look: stone
- what: a colossal faceless robed statue on a square plinth, a deep hood with only darkness inside, the robe in heavy vertical folds, its sleeves meeting at the chest round the lower half of a gold and glass hourglass
- prompt: a colossal statue of a faceless robed figure on a square plinth, a deep hood drawn far forward with only empty darkness inside it, no head and no features, a long heavy robe falling in deep vertical folds, its two wide sleeves meeting at chest height round the lower half of a large hourglass of gold and glass, abstract and anonymous

### mv-sentinel-right
- look: stone
- what: a colossal faceless robed statue on a square plinth, a deep hood with only darkness inside, the robe in heavy vertical folds, its sleeves meeting at the chest round the upper half of a gold and glass hourglass
- prompt: a colossal statue of a faceless robed figure on a square plinth, a deep hood drawn far forward with only empty darkness inside it, no head and no features, a long heavy robe falling in deep vertical folds, its two wide sleeves meeting at chest height round the upper half of a large hourglass of gold and glass, abstract and anonymous

### mv-sentinel-fallen
- look: stone
- what: a toppled faceless robed statue broken into three large pieces lying close together on its side, the empty hood turned away, a broken half hourglass beside it
- prompt: a toppled statue of a faceless robed figure lying on its side, broken into three large pieces lying close together, the empty hood turned away, a cracked half hourglass of gold beside it, chips of stone

## Batch 4: the study

### mv-study
- look: study
- what: the shell of a small grand Gothic study seen as a cutaway: a floor, two walls and a coffered ceiling, one wall a huge pointed-arch window frame of gold tracery with no glass
- prompt: a cutaway of the shell of a small grand Gothic study room, a polished floor, two walls and a coffered ceiling, one wall filled by a huge pointed-arch window frame of gold tracery with no glass in it, empty of furniture

### mv-fireplace
- look: study
- what: a grand Gothic fireplace of black stone, a tall carved hood, a pointed-arch firebox with an empty iron grate, and gold inlay along the mantel
- prompt: a grand Gothic fireplace, a tall carved hood rising above a pointed-arch firebox with an empty iron grate, gold inlay along the mantel shelf

### mv-desk
- look: study
- what: a large heavy writing desk of carved black stone, a polished empty top with a gold inlaid edge, Gothic panelled sides and drawers with brass pulls
- prompt: a large heavy writing desk of carved black stone, a polished empty top with a gold inlaid edge, Gothic panelled sides and drawers with small brass pulls

### mv-chair
- look: study
- what: a high-backed armchair with a frame of carved black stone and gilded brass and deep cushions of dark charcoal velvet
- prompt: a high-backed armchair, its frame of carved black stone and gilded brass, deep seat and back cushions of dark charcoal velvet cloth

### mv-curio-a
- look: study
- what: an ornate hourglass, twisted brass columns round clear glass bulbs of pale sand, on a black stone base
- prompt: an ornate hourglass, twisted brass columns round two clear glass bulbs with pale sand in them, standing on a black stone base

### mv-curio-b
- look: study
- what: an antique brass astrolabe standing upright on a small black stone stand
- prompt: an antique brass astrolabe with pierced plates and a rotating rule, standing upright on a small black stone stand

### mv-curio-c
- look: study
- what: an antique brass navigator’s sextant resting on its frame
- prompt: an antique brass navigator’s sextant with its arc, mirrors and eyepiece, resting upright on its frame

### mv-curio-d
- look: study
- what: an armillary sphere of brass and gold rings round a small central ball, on a black stone stand
- prompt: an armillary sphere of interlocking brass and gold rings round a small central ball, on a turned black stone stand

## Batch 5: the last curios and the clock

### mv-curio-e
- look: study
- what: a neat stack of old yellowed loose pages tied with a dark ribbon, faint ruled lines and no writing
- prompt: a neat stack of old yellowed loose pages with worn edges, tied with a dark ribbon, faint ruled lines and no writing on them

### mv-curio-f
- look: study
- what: a small brass hand bell with a turned black stone handle
- prompt: a small brass hand bell with a turned black stone handle

### mv-clock-base
- look: study
- what: the frame and movement of a tall standing clock with no dial: a tower of brass and gold gears in an open frame of black stone and Gothic tracery, an empty round mount at the top
- prompt: the frame and movement of a tall standing clock with no dial, a tower of brass and gold gears, wheels and escapement inside an open frame of black stone and Gothic tracery, an empty round mount at the top where a dial would go

### mv-clock-dial
- look: study
- what: a round clock dial, black enamel face with a gold rim, twelve gold radial hour marks and no numerals, a hole at the centre
- prompt: a round clock dial, a black enamel face with a raised gold rim, twelve slender gold radial hour marks and no numerals, a small hole at the centre

### mv-clock-hand
- look: study
- what: a single long ornate clock hand of gilded brass, pierced filigree, a ring at its pivot end
- prompt: a single long ornate clock hand of gilded brass, pierced filigree along its length, a ring at its pivot end, lying flat

### mv-clock-arm-a
- look: study
- what: a long gently curved arm of gilded brass filigree, a hub ring at one end and a cup at the other to hold a globe
- prompt: a long gently curved arm of gilded brass filigree, a hub ring at one end and an open cup at the other end made to hold a small globe

### mv-clock-arm-b
- look: study
- what: a long arm of gilded brass filigree curving the other way, a hub ring at one end and a cup at the other to hold a globe
- prompt: a long arm of gilded brass filigree curving in an S, a hub ring at one end and an open cup at the other end made to hold a small globe

### mv-clock-globe-here
- look: study
- what: a small globe of the Earth, blue oceans, green and brown continents and white cloud, with no stand
- prompt: a small polished globe of the Earth, blue oceans, green and brown continents and wisps of white cloud, a bare sphere with no stand

## Batch 6: the other Earth and the fallen north end

### mv-clock-globe-other
- look: study
- what: a small globe of another Earth: unfamiliar continents in different shapes, deep teal oceans, golden-brown land, faint cloud, no stand
- prompt: a small polished globe of an Earth-like planet with unfamiliar continents in different shapes, deep teal oceans, golden-brown land and faint cloud, a bare sphere with no stand

### mv-ruin-wall-a
- look: stone
- what: a fallen section of a Gothic stone wall with a broken pointed-arch window frame, a jagged collapsed top edge and cracks
- prompt: a ruined section of a Gothic wall standing alone, a broken pointed-arch window frame in it, its top edge collapsed and jagged, deep cracks through the masonry

### mv-ruin-wall-b
- look: stone
- what: a broken Gothic buttress and wall corner, sheared off at different heights
- prompt: a ruined corner of a Gothic building, a broken buttress against the meeting of two walls, all of it sheared off at different heights

### mv-ruin-wall-c
- look: stone
- what: a broken Gothic arcade, two pointed arches on faceted columns, one arch fallen half away
- prompt: a ruined Gothic arcade, two pointed arches on faceted columns, one arch broken and half fallen away

### mv-ruin-stair
- look: stone
- what: a broken monumental stone staircase climbing up, steps cracked and missing, one side collapsed, ending in a small landing at the top
- prompt: a broken monumental staircase climbing upward, steps cracked and some missing, one side collapsed away, ending abruptly at the top in a small landing

### mv-throne
- look: stone
- what: an empty grand throne of gold with a tall pointed Gothic back of tracery and branching vein-like ornament, on a stepped dais of black stone
- prompt: an empty grand throne of polished gold, a tall pointed Gothic back of open tracery and branching vein-like ornament, broad arms, on a stepped dais of black stone, no crest and no emblem on it

### mv-rubble-a
- look: stone
- what: a broken chunk of carved black stone, a fragment of moulding with a gold inlay line
- prompt: a single broken chunk of carved stone, a fragment of moulding with a gold inlay line, sharp fresh fractures

### mv-rubble-b
- look: stone
- what: a broken short drum of a faceted stone column
- prompt: a single broken short drum of a faceted column, chipped at its edges, lying on its side

## Batch 7: the last of the rubble

### mv-rubble-c
- look: stone
- what: a flat broken slab of black stone with a cracked corner
- prompt: a single flat broken slab of stone, one corner cracked off, a gold line across its face

### mv-rubble-d
- look: stone
- what: a large fallen block of black masonry carrying part of a pointed arch
- prompt: a single large fallen block of masonry carrying part of a pointed arch, its broken faces rough
