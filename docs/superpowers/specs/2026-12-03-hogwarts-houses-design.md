# Hogwarts: four common rooms unlike each other, and a house that changes how you play

## What the owner asked

"Make sure u add all the professors and their rooms and stuff etc and make the common rooms unique and stuff and you can get sorted into your house and affects your stuff as a player etc."

The professors and their rooms are another lane's (`claude/hogwarts-staff-7`). This is the rest: the four common rooms, each unlike the others, and a Sorting whose house changes what you have and how you play. Two pull requests: the rooms first, then the house.

## What the four rooms shared, walked

Each room stood in at the same three views worked out from its own plan (`scripts/hogwarts-common-shots.mjs`: from the door across the room, halfway to the fire looking at it, and up from the middle), on high. What made them one room in four colours:

- **One plan.** Three of the four were `roundWalls` (a ring of 28 stone runs, a cornice, a skirting), eight or nine metres across; Slytherin was a box. The ceilings were a flat disc with beams (Gryffindor, Hufflepuff) or a hemisphere (Ravenclaw).
- **One fireplace.** The same `fireplace()` from `parts/furniture.js` on the far wall, the same fire, at the same height, in every room; only the stone's name changed.
- **One light.** A hemisphere and up to five point lights from the same recipe, the fire's orange first; the rooms differed by the hemisphere's tint.
- **One furniture set.** The same sofa, armchair and low table, the same round rug in the same rings, the same notice board on the same stand by the door, the same sconces and sticks.
- **No sound.** Rooms are silent; the grounds' wind stops at the door.
- **No way in from inside, and no bed of your own.** The way in is on the Grand Staircase (the Fat Lady's password, the knocker's riddle, the wall's password, and the barrels, which let a Hufflepuff in at a tap with no rhythm). The bed is a door in the room's own floor plan that says "Sleep".
- **Windows onto nothing in particular.** Leaded glass lit by the hour (`createWindows`), the same in a tower sixty metres up as in a cellar.

Kept as shared parts, because they work: the sofa, armchair and low table (`shared.js`), the painted rug and notice board, the Floo's line, the bed's term-moving and the owl's reply, the house ghost on its loop, the dressing helpers (`dress.js`), and `commonRoom()` putting a room together.

## PR 1: four rooms unlike each other

With the colour taken out, each is recognised by its shape, its light and its sound.

| | Gryffindor | Slytherin | Ravenclaw | Hufflepuff |
|---|---|---|---|---|
| **Plan** | round, small (6.5 m), crowded; deep window bays in a thick tower wall, each with a seat | long and low (22 × 9 m, 3.4 m high), one long wall all glass into the lake | octagon, 9 m, 7 m to the springing; eight tall arched windows almost floor to ceiling | a round middle (7 m) and four round alcoves off it like a clover, 2.8 m high |
| **Ceiling** | a cone of timber rafters to a boss, an iron wheel hung from it | a flat ceiling of carved dark oak in deep coffers, on stone corbels | the painted dome of stars, ribbed in bronze | a low earthen dome on radiating beams, roots showing between them |
| **Fireplace** | a great hearth, wide and deep, the fire big, a fender to sit on | a carved stone chimneypiece the height of the room, serpents along it, a small green-hearted fire | a slim white marble surround, the fire small: the room is lit by the sky | a round brick oven-hearth in an alcove, a copper hood over it, a kettle on the hob |
| **Furniture** | many squashy armchairs and pouffes, a long table with games on it | carved high-backed chairs, black leather sofas, a long carved table | long reading tables, bookcases to the springing, a telescope at a window | low rounded sofas in the alcoves, a dresser of plates, pots and hanging plants |
| **Light** | warm and low: the fire does most of it, the corners dark | cold green from the lake moving over floor and ceiling, pools of green lamplight | cool and high: the sky through the windows and the stars, little warm light | sunlight at grass level through round windows, copper lamps, warm |
| **Sound** | the fire crackling, a murmur of the room | the lake's deep hum, a drip, the glass creaking now and then | wind round the tower, a high chime as the stars turn | birdsong and the breeze in the grass at the windows, the kettle |
| **Way in** | the Fat Lady's password (as now), a round portrait hole | a bare wall that slides back at its password | the knocker's riddle | a rhythm tapped on the barrels (new: `rules/barrels.js`) |
| **View** | from sixty metres up the tower: the grounds and the lake below at night or day, the mountains past it | the lake: green water, weed, fish passing, the squid now and then | from seventy metres: the mountains and open sky all round | grass and dandelions at the sill, the sky above, a bee now and then |
| **Small things** | the girls' stairs (the slide, as now); a log on the fire (it flares); Exploding Snap at the table | knock on the glass (the squid comes); a move at the chess table; the old serpent cabinet | the telescope (what is up there now, `rules/stars.js`); Rowena's statue and its words; the window seat | water the plants (they perk up); a cup from the kettle; Helga's portrait lifts her cup |

A **dormitory** each, through its own door (`<house>Dorm` rooms): five four-posters, yours the one by the window with your trunk open at its foot; sleeping there moves the term on as the common room's bed did. Each dormitory is in its room's style: under the tower's cone, a low stone room with a porthole into the lake, a turret room with tall windows, a round burrow room with a different-coloured quilt on every bed.

The **view** through the windows is one shader (`rooms/common/view.js`): the sky by the hour, a ridge of mountains by direction, the lake below in the directions it lies, at the room's height above the ground. It is drawn along each view ray, as the Great Hall's ceiling is, so it holds still as you walk past the window.

**Hanging points** for the paintings lane: each room's spec lists `hangs: [{ at, ry, w, h }]`, the bare stretches of wall it leaves for pictures. This lane draws no new pictures.

**The barrels' rhythm** (`rules/barrels.js`, pure): five taps, "Hel-ga Huf-fle-puff", long-short-long-short-short. The taps are judged by their gaps against each other (any tempo), within a tolerance. Three wrong rhythms and the vinegar lid goes off. Anyone who knows the rhythm gets in (the house check is PR 2's).

Budgets: a room ≤ 300 draws and 800k triangles on high; low only cheaper. Nothing added to the first download: the rooms are code, loaded when gone into.

## PR 2: the house changes your play

### What you have

- Robes, tie and trim in the house's colours on your figure as others see it (`play/presence.js` sends the house; `play/others.js` dresses by it).
- A crest in the HUD (the points chip) and in the Menu, the house's own drawing (a shield in two colours with the animal's initial, the site's style).
- Your bed and trunk in the dormitory, a place at your table in the Great Hall, your house's team at the match, your ghost and head of house knowing you by house.

### How you play: one trait each, different in kind

`rules/houses.js`, pure and tested, read by everything else (the duels lane reads its duel side from here):

```js
TRAITS[house] = {
  id, name, line,          // 'nerve', 'Nerve', what your head of house says of it
  recover: 1,              // × seconds you stay down when stunned or knocked over (duels, the Willow, a Bludger, the trick step)
  darkCost: 1,             // × points a dark or unkind cast costs (a spell at a person, a jinx in a duel)
  hints: false,            // a hint after the first wrong answer to a riddle; hidden things glint near
  finds: 1,                // × chance of a find (a card, a sweet, a hidden thing turning something up)
  kitchens: false,         // the elves greet you by name and feed you every visit, and the barrels open at a tap
}
traitOf(house) → the merged record (no house: all neutral)
recoverTime(house, s), castCost(house, spell, cost), hintFor(house, riddle, wrongs), findChance(house, p)
```

| House | Trait | Felt within ten minutes |
|---|---|---|
| Gryffindor | **Nerve**: `recover: 0.55` | the trick step, the Willow and a duel's stun put you down for about half as long |
| Slytherin | **Ambition**: `darkCost: 0.5` | a spell at a person costs half the points |
| Ravenclaw | **Wit**: `hints: true` | the knocker gives a hint after a wrong answer; a hidden card glints from six metres |
| Hufflepuff | **Plenty**: `finds: 1.5`, `kitchens: true` | more found in the grounds and Hogsmeade; the kitchens feed you and the barrels know you |

None locks anyone out: every riddle is answerable, every card findable, every duel winnable without them.

### Belonging

- Points earned anywhere go to your house; the standings move in the points chip as they change, and the hourglasses in the hall show it.
- Only your own common room opens to your password. Another house's room can be got into by play: a password overheard (a notice in your board names another house's word once a week), the riddle answered (anyone), the rhythm (anyone who learns it), or a friend of that house in the room online.
- House-only notices on your board, one house quest a week.
- A line from your head of house when you win or lose ten or more points at once.

### The Sorting

- A new player cannot miss it: the arrival leads to it, and a player who skipped it is asked again at the castle door with the Hat's card.
- It is an event: the hall goes quiet, the Hat thinks aloud, the table cheers, an achievement (`hp-sorted`) and the crest landing in the HUD.
- "Ask the Hat again" in the Menu: the three questions again; the trait and the dress follow the new house; points already earned stay with the house that earned them.
- Achievements: `hp-sorted`, `hp-house-<house>` (first night in your own common room), `hp-borrowed` (into another house's room by play).

## Not in this lane

The professors and their rooms; the paintings on the walls; duels' own rules (the duels lane applies the duel side of `rules/houses.js`); flight. No new generated models, voices or animation clips: anything that wants one is listed for the owner's PC.
