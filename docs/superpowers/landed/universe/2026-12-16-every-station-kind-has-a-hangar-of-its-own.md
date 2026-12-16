# Every station kind has a hangar of its own

On 2026-12-16, `claude/stations-hangars` gave each of the eight kinds of station its own hangar (exteriors in space, step 6 of the structures hand-over: “every hangar is the same shed”).

Every one of the twenty planned stations drew the same bay: one room, one pad, crates along the walls, one frame round the mouth. Now `places/stationHangars.js` (pure, tested) fits that bay out for its station's kind, in the bay's own frame and slots, so a station keeps its 8 draws. Inside, parts are painted by the strips' baked light, the same way the room is. The mouth, its size and its frame are unchanged (`planMouth` gives the same point), so docking runs where it did.

- **mining:** the blast doors' leading edges in their pockets, an ore line down the deck with two carts of ore, and a hoist on a roof rail.
- **industry:** a travelling crane on rails under the roof with a container slung from it, two stacks of containers at the back, and a roller door's drum over the mouth.
- **farming:** a glazed gallery down one wall with lit rooms behind its glass, produce crates on pallets, a loader, and an air curtain's emitters at the lip.
- **research:** the mouth's corners cut, a glazed control room over the back door, a test ring on the wall with a sensor arm to the pad, and white cases.
- **military:** an armoured hood and cheeks over the mouth with red lamps, a launch rail down the deck, and ordnance racked down both walls.
- **frontier:** the door's leaves stacked under the roof, a fuel line to a reel and a bowser, and spares.
- **haven:** scrap plate welded round the mouth, cables slack between hangers, crates piled with one fallen, and a roof strip out.
- **grave:** a cutting gantry over a hull section of plates on ribs, and salvaged plates leaned along both walls.

The weathered six (`stationPlansWeathered.js`) and the Curve's six (`stationPlansCurve.js`) pass their kind through their own `hangar()`. The own stations' haven and graveyard have the two kinds the families lack.

Measured, in a bay of 20 by 9 by 24 at detail 1: the bare bay is 7,232 triangles. The fit-outs add 1,234 (research) to 4,296 (military), and none reaches past the shell's sides. Every plan stays inside the hero budget of 200,000 (`stationHangars.test.js`). Seen in software GL, through `scripts/preview/station-kit.html`, from the eight own stations' mouths. Nothing has been seen on a real chip. `scripts/station-hangar-shots.mjs [--models …] [--levels ultra,low] [--views in,out]` shoots each mouth from two cameras on its own way (`planMouth`), into the room and with the hull round it, at native 3,840 × 2,160, writing the numbers to `hangar-numbers.json` (under `OUT` on the desktop).

Left: the haven's rock shows through its bay's back corner (it did before this change). A pair at Ultra and Low on the owner's desktop.
