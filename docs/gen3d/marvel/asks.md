# The Citadel’s asks: what each model is made from

The words of the fifty asks to the owner’s desktop for the Citadel at the End of Time ([the design](../../superpowers/specs/2026-12-13-marvel-citadel-design.md), §4.4 and §4.6; the facts in [the research note](../../research/2026-12-13-mcu-citadel-and-doomsday.md)). The list of models, their faces, heroes, stream groups and where each ask stands is `src/components/avengers/manifest.js`; this page holds only what each ask says. `node scripts/mv-asks.mjs` reads both and opens the issues, labelled `gen3d`: `--batch <n>` a batch’s first tries, `--retry <names>` a new try of models already answered, `--rewrite <names>` a queued issue’s words brought up to date, `--release <n>` a held batch put back in the queue (each with `--dry-run`).

An ask’s block may also give `faces:`, below the design’s figure, never above, where a cut came out over its budget. Each ask is a prompt, not a picture: the desktop draws the concept picture from it (`scripts/gen3d/picture.mjs`, which adds a single object, centred, on plain white, in a three-quarter view from slightly above) and makes the model from that picture. The runner’s pull request carries the picture and the judging sheet, under `docs/gen3d/`, so each concept picture is seen beside its model before it merges. No film still, wiki picture or other frame is passed as an image.

## The rules every ask keeps

- **One place.** The house was carved by He Who Remains out of the asteroid it stands on: black rock with a vein of gold, and nothing else, no wood, no carpet, no paint. A showy Gothic Revival picked over by a recluse, with stranger tessellated columns. Dusty everywhere but the study, which is spotless. After the second season the north end has fallen in.
- **One object an ask**, the whole of it in frame. A thing that moves is its own model: a door’s leaf, the pendulum, the clock’s hand, arms and globes.
- **Nobody’s likeness, nobody’s mark.** No person, character, costume, logo, emblem, lettering or numeral in any ask. The causeway’s sentinels are robed and hooded with nothing inside the hood; the throne is empty. No ask names a film, a show, a studio or a character, so the picture model has nothing to reach for.
- **The materials named** in each, through its look below.

## The art direction

Every prompt is its subject, a comma, and one of these three, so the fifty read as one place:

```
rock: dark charcoal-black basalt rock, matte, dry and rough with a dusty surface and sharp fractured faces, one even colour all over with no veins and no glow, uncarved, the whole object in frame, three-quarter view, plain white background, no people, no text, no logos
stone: carved from near-black charcoal basalt stone, matte, dry, rough and weathered with a fine layer of dust, massive chunky forms and deep bold carving in the Gothic Revival manner, thin lines of bright polished gold inlaid in the stone, the whole object in frame, three-quarter view, plain white background, no people, no text, no logos, no emblems
study: spotless and polished, made of black stone, gold and aged brass, fine Gothic Revival detail, no dust, the whole object in frame, three-quarter view, plain white background, no people, no text, no logos, no emblems
```

## The tries

Which try each model is on is its row’s `ask` in the manifest (`try`, the issues before it in `earlier`). A model is asked again under the same name, as a new issue: the runner makes it afresh and updates the same pull request (`scripts/gen3d/runner.mjs`), so the pull request always shows the newest try.

**Try 1** (2026-12-13, #2137 to #2141 made; each judged by eye on its sheet, not by the runner’s number alone). None passed the model bar. The shelf (7/10) was rock and nearly right, but a blunt slab with orange cracks where the gold vein should be. The stair (4/10) was a narrow cast-iron stoop with spindle railings; the landing (4/10) a long slab with urns and three steps built on; the front’s middle (4/10) a free-standing grey box on a round display plinth; its west part (4/10) a whole parish church with a spire. Three causes, each answered in the words above:

- **A part drawn as a whole.** The picture step draws “a single object, centred” (`scripts/gen3d/picture.mjs`), so “the middle section of a front” came out a whole building on a stand. The front’s parts are now each a block of cliff with the front carved into its face, like a rock-cut temple, which is a single object and what the house is.
- **Black read as lacquer.** “Black” gave near-black gloss, iron or polished marble. The looks now say dark charcoal basalt, matte, dry, rough and dusty, and the gold “bright polished”, so it stands out from the stone instead of rusting into it.
- **Words that mean other things.** “Balustrade” drew spindles, “plinth” drew urn-topped pedestals and a stair landing grew stairs. The asks now say solid parapet walls, squat blocks, a flat platform, and give the proportions (three times wider than long, square, deeper than wide). The carved look asks for massive, chunky forms and deep, bold carving, because fine filigree melted when the bake cut it down.

**The first answer to the new words** (the tower, #2143, made from the rewritten words before it ran; the runner’s 5/10): matte stone at last, rising out of rock, and the light cut kept its shape. Still not at the bar: stubby (two and a half times as tall as wide), eight windows lit instead of one, a plain masonry shaft above the rock. The materials’ fix worked; its shape words are firmer in its try 2 (five times taller than wide, tapering to a point, every window dark but one).

**The rock’s first answer** (#2144, made from the rewritten words; 5/10): matte rock with good fractured faces, but its gold vein glowed like lava and it stood squat, not tall. The vein is the scene’s own material, a mask that lifts gold out of every rock (the design, §4.4), so the rock look now asks for one even colour with no vein, and the rocks give their proportions.

**Two second tries stopped on the desktop** (2026-12-13): the stair’s (#2211) in the picture step, the GPU’s diffusion model failing, so it was let run again as it was; the shelf’s (#2210) at the cut, its light cut 5,328 triangles over its budget of 5,000 (`scripts/gen3d/budget.mjs`, which allows 5 per cent). An ask may now give its own `faces:` below the design’s figure, never above (`scripts/mv-asks.mjs`); the shelf asks for 28,000, which puts its light cut under the budget with room.

**The front’s middle, try 2** (#2213; 5/10): the rock-cut idea holds, a block of cliff with a Gothic front carved in it at last, not a building on a stand. Not yet at the bar: the rock pale grey with orange streaks, the front a flat panel stuck on the rock, the block a thin slab, the doorway small and closed. Try 3 asks for jet-black rock as deep as it is wide, the front cut deep and recessed, the open doorway its largest feature; the carved look says near-black; the east part’s queued try 2 (#2215) is rewritten the same way.

**The front’s west part, try 2** (#2214; 4/10): a free-standing chest with a lid, the carving a framed panel, glossy brown. “A wide, low block” is a chest: a wing needs a cliff’s outline, not a box’s. Its try 3, and the east part’s queued try 2 (#2215, rewritten again), ask for a jagged ridge of cliff with a broken skyline, falling away to its outer end, rough rock on its top, sides and back.

**The tower, try 2, and the east part, try 2** (#2219, #2215; 4/10 each). The tower is the nearest yet: near-black, a Gothic tower and spire rising out of rock, its light cut keeping its detail. Not yet at the bar: four windows glow where one should, and the base is a lump of boulders under a built tower. Two tries have lit many windows, so the picture model will not light one: the light is a volume of its own (the design, §4.6, rule 2), so the tower now asks for every window dark and the scene lights the one. The east part came back a jagged ridge of black rock, the outline right at last, but its carving one window and no buttresses: its try 3, and the west part’s queued try 3 (#2251, rewritten), ask for a row of five lancets with a buttress between each pair.

**The rock, try 2, and the shelf’s cut** (#2235, #2210). The rock came back pale and squat, its columns stacked like brickwork. Its colour matters less than its shape: the house’s rock is one scanned set laid over everything by the scene (the design, §4.4), as Hogwarts’ `bare` models are painted by position (`src/components/hogwarts/world/heroes.js`), so a rock is judged by its outline. Its try 3 asks for a sea stack, much taller than wide, with long unbroken faces. The shelf failed its cut again: at 28,000 faces its light cut came to 5,446 triangles against 4,667, and at 30,000 to 5,328 against 5,000. Fewer faces did not bring it down, so the floor is its texture seams, not the ask; it is left failed for the owner, whose call it is whether the shelf’s light cut may go over its budget or the shelf is asked in a plainer shape.

**The stair and the landing, try 2** (#2211, #2212; 4/10 each), asked before the carved look said near-black, so both came back pale grey; the clean, crisp forms the new looks ask for held through the bake. The stair came back a narrow flight between two big pedestals with a platform behind: “parapet walls” drew pedestals, so its try 3 asks for long low sloping side walls running the length of the flight, like a cathedral stair’s, and no pedestals. The landing came back a bare slab with a solid orange square: its try 3 asks for its walls raised, its corner blocks taller than the walls and the gold as a narrow border. The front’s middle, try 3 (#2248), stopped in the desktop’s picture step, the third such crash today (the decoder, after two in the diffusion model on #2211 and #2212, both of which ran on their next go): it was let run again. The west part’s try 3 (#2251) crashed the same way, the fourth, and was let run again too.

Batch 2 (#2145 to #2152) is held, its `gen3d` label taken off, until the boot stretch’s second tries show the new words work; then its words are brought to the same direction and the label put back (`node scripts/mv-asks.mjs --release 2`).

## Made with Meshy

On 13 December 2026 the owner chose Meshy for the Citadel's models, on their own key, after six tries on the desktop made none at the bar. `scripts/meshy-citadel.mjs` reads the same words: each model's look and `what:` (or its `prompt:`) here, its `faces:` and its row's `hero` in the manifest. It asks Meshy's text to image (`nano-banana-pro`) for a concept picture on a plain ground, then image to 3D at the row's faces with PBR maps (4k for a hero, 2k for the rest), and publishes the three cuts through the gen3d pipeline's own `publish` with a Meshy credit. A light cut over its budget is cut again across its seams. The first stretch, 22 models (batches 1 to 3, less the lift's two), came back in one round, each judged by eye on its four-view sheet; three concept pictures were asked again first, as `MESHY` in the script records: the sixth rock drew a ball, the hall's column a twisted classical one, and the two doors did not match, so the left door's picture is the right's, flopped. The other 28 (the lift's two, the study, the clock and the ruin: batches 2 to 7) came back in a second round the same day, on the owner's word to make them all; four concept pictures were asked again first, and `WHOLE` in the script gives their words with no look after them, since the look's black stone and gold was what went wrong: the stack of pages drew a stone book, both Earths came back black, and the first arm's cup held a ball. All 50 are made; the study's roof and the clock's frame have streaky gold on their top faces, seen from inside or below. No still, logo, likeness or name of a film, a character or a studio goes into any of it, as for the desktop.

## Batch 1: the boot stretch

### mv-shelf
- look: rock
- faces: 28000
- what: a floating island of black rock: a flat, level, oval top you could walk on, over an underside that tapers down to one jagged point, deeper than it is wide
- prompt: a floating island of rock shaped like an upside-down cone, its top a flat, level, walkable oval platform of worn rock, its underside tapering down to a single jagged point far below, deeper than it is wide, broken into sharp hanging crags

### mv-stair-run
- look: stone
- what: a broad monumental staircase of twelve very wide, shallow steps filling the whole width between two long, low, sloping stone side walls that run down beside the steps from the top to the bottom, a gold line along each wall’s top, on rough rock
- prompt: a broad monumental staircase of twelve very wide, shallow steps, the steps filling the whole width between two long, low, sloping solid stone side walls that run down beside them from the top step to the bottom one like the cheek walls of a grand cathedral stair, a thin gold line inlaid along the top of each side wall, no pedestals and no posts, the whole flight resting on rough broken rock

### mv-stair-landing
- look: stone
- what: a square stone platform with a low solid wall raised along its left and right edges, a squat stone block at each corner standing above the walls, a thin gold line inlaid as a square border in its floor, on rough rock
- prompt: a square stone platform as wide as it is long, a low solid stone wall raised along its left edge and along its right edge, a squat square stone block at each of its four corners standing taller than the walls, a thin gold line inlaid as a narrow square border around its floor, the platform resting on a mass of rough broken rock, flat and level with no steps

### mv-crown-centre
- look: stone
- what: a massive block of jet-black cliff rock, as deep as it is wide, with a Gothic cathedral front cut deep into its face like a rock-cut temple: a towering open pointed-arch doorway, dark inside, rising through two thirds of its height, buttresses and tracery carved round it, raw rock above and at the sides
- prompt: a massive block of jet-black cliff rock as deep as it is wide, a Gothic cathedral front cut deep into its face like a rock-cut temple, recessed into the cliff, its largest feature a towering open pointed-arch doorway, dark inside, rising through two thirds of the height, buttresses and tracery carved round the doorway, the raw black cliff above it and at its sides, one solid mass of rock

### mv-crown-west
- look: stone
- what: a jagged ridge of jet-black cliff with a broken skyline, highest at its right end, a row of five tall narrow Gothic lancet windows with deep buttresses between them cut into its face, the carving fading into raw cliff toward its left end
- prompt: a jagged ridge of jet-black cliff rock with a broken, irregular skyline, highest at its right end and falling away toward its left, a row of five tall narrow Gothic lancet windows side by side cut deep into its face like a rock-cut temple, a deep buttress between each pair of windows, the carving fading into raw cracked cliff toward its left end, rough fractured rock on its top, sides and back

### mv-crown-east
- look: stone
- what: a jagged ridge of jet-black cliff with a broken skyline, highest at its left end, a row of five tall narrow Gothic lancet windows with deep buttresses between them cut into its face, the carving fading into raw cliff toward its right end
- prompt: a jagged ridge of jet-black cliff rock with a broken, irregular skyline, highest at its left end and falling away toward its right, a row of five tall narrow Gothic lancet windows side by side cut deep into its face like a rock-cut temple, a deep buttress between each pair of windows, the carving fading into raw cracked cliff toward its right end, rough fractured rock on its top, sides and back

### mv-crown-tower
- look: stone
- what: a needle-thin spire of black cliff rock tapering to a sharp point, the rock rising unbroken into a Gothic tower carved from the same stone, pinnacles and narrow pointed windows cut into it, every window dark
- prompt: a needle-thin spire of jet-black cliff rock five times taller than it is wide, tapering to a sharp point, the cracked raw rock rising unbroken into a Gothic tower carved from the same stone, one single mass with no seam between rock and tower, clustered pinnacles and narrow pointed windows cut deep into it, every window dark and unlit

### mv-rock-a
- look: rock
- what: a tall narrow pinnacle of black rock like a sea stack, much taller than it is wide, its sides long unbroken vertical faces and its top jagged and broken
- prompt: a tall narrow pinnacle of rock like a sea stack, much taller than it is wide, its sides long unbroken vertical fractured faces running from foot to top, its top jagged and broken into sharp points

## Batch 2: the doors and the hall

### mv-door-left
- look: stone
- what: a single colossal stone door slab, tall and thick, its straight right edge the taller, its top rising toward that edge as half of a pointed arch, deep Gothic panels carved in it with a branching gold vein through them, no handle
- prompt: a single colossal door slab standing upright on its own, tall and thick, its straight right edge the taller, its top edge rising toward that edge as one half of a pointed arch, deep bold Gothic panels carved into its face with a branching vein of gold running through them, no handle, no symbols

### mv-door-right
- look: stone
- what: a single colossal stone door slab, tall and thick, its straight left edge the taller, its top rising toward that edge as half of a pointed arch, deep Gothic panels carved in it with a branching gold vein through them, no handle
- prompt: a single colossal door slab standing upright on its own, tall and thick, its straight left edge the taller, its top edge rising toward that edge as one half of a pointed arch, deep bold Gothic panels carved into its face with a branching vein of gold running through them, no handle, no symbols

### mv-hall-bay
- look: stone
- what: a freestanding Gothic archway: two massive faceted stone columns joined overhead by a ribbed pointed arch, gold veins up the columns and along the ribs
- prompt: a freestanding Gothic archway, two massive columns made of many narrow faceted faces joined high overhead by a thick ribbed pointed arch, gold veins running up the columns and along the ribs, standing on its own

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
- what: an open Gothic lift car: a square stone floor with a chunky gilded brass cage of pointed arches on three sides under a domed canopy, open at the front, empty
- prompt: an open Gothic lift car, a square stone floor with a chunky cage of thick gilded brass pointed arches on three sides, a heavy domed canopy above, open at the front, empty

### mv-lift-gate
- look: stone
- what: a closed folding lattice gate of dark gilded brass, criss-cross bars between two upright posts under a pointed-arch tracery header
- prompt: a folding lattice gate of dark gilded brass standing closed, criss-cross diagonal bars between two upright posts, a pointed-arch header of tracery across the top

## Batch 3: the rocks and the sentinels

### mv-rock-b
- look: rock
- what: a wide low ledge of black basalt with stepped broken edges
- prompt: a wide low ledge of rock with stepped, broken edges and a flat-ish top

### mv-rock-c
- look: rock
- what: an overhanging crag of black basalt, a heavy rock jutting out over empty space
- prompt: an overhanging crag, a heavy mass of rock jutting out sideways over empty space

### mv-rock-d
- look: rock
- what: a cluster of tall hexagonal basalt columns of different heights
- prompt: a cluster of tall hexagonal basalt columns of different heights standing together

### mv-rock-e
- look: rock
- what: a tilted outcrop of broken black basalt slabs leaning against one another
- prompt: a tilted outcrop of broken angular slabs leaning against one another

### mv-rock-f
- look: rock
- what: a weathered rounded mass of black basalt, cracked and pitted
- prompt: a weathered rounded mass of rock, cracked and pitted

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
