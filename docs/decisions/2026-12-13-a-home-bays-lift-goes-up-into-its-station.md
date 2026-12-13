# A home bay’s lift goes up into its station, and a crash is filmed from the deck it hits

## Context

A home bay’s landing was carried down a lift the day before ([the decision](2026-12-13-a-landing-is-carried-down-the-lift.md)). The owner, 2026-12-13, having flown it: “fix the failed seal popping the ship back up and how it goes  up not down from the hangar. Also fix the cutscenes and the camera when you crash into the hangar. It needs fixes and just overall needs to look better a lot.”

A crash landing at Experience was filmed frame by frame as it stood, and this is what was in it.

- **The lift went the wrong way.** A home station’s landing bay hangs under its station (`homeBays.js`’s `BAY.drop`), and the room the lift leads to is titled “Hangar bay”. The ship went down a well in the bay’s floor to reach the station over it, and came up out of the hangar to reach the bay under it.
- **A failed seal popped the ship.** A seal fails when the station’s things cannot be built. The vent that follows was drawn from a flat floor: a ship already part of the way down its well was back on the floor, turned nose out, in one frame.
- **The crash was one far shot.** At the boost a ship crosses the bay in under a second. The deck’s camera stood past where it would stop and followed it through a long lens: a ninth of the picture’s width at the hit, the braking even, so the slide was over as it began. Then the camera swam for three seconds round the wreck to find the doors, a floor lamp bloomed into a glare larger than the ship behind it, and the flight panel lay over the ship throughout.

“Up not down from the hangar” was read as the first of these. It is this decision’s one guess at what the owner meant; the other reading (keep the well, change only which way the caption says) leaves the picture wrong.

## Decision

A home bay’s lift goes up, a failed seal lets the ship down from where it was, and a hard landing is cut, not followed.

- **Up into the station, down to launch** (`dockStates.js`’s `liftGoes`, `hoist`). As the bay fills, the deck under the ship is ringed; as the seal ends it lifts off the floor with the ship on it between four thin rails of light (`places/bayFx.js`’s `hoist`), the camera going up with it (`dockRun.js`’s `hoistShot`), and the shaft’s girders run down past it. From the hangar the lift goes down, and the ship is lowered onto the bay’s floor before the air is let out. The captions say “Going up · Experience” and “Going down”. Any other station keeps down, then up.
- **A failed seal is eased.** The vent starts from how far up the deck had got (`from`), and the deck turns the ship nose out as it lets it down, over the same seconds. A ship that had not left the floor stays on it.
- **A hard landing has three shots** (`dockRun.js`’s `hitShot`, `trackView`, `sealShot`): a wide lens low on the deck where the ship comes down, the ship coming in over the mouth and past it; a cut to the camera it slides up to; a cut, not a swim, to the doors shutting behind it.
- **The stop is seen** (`bayEntry.js`’s `settleOf`). A fast landing is given 1.3 seconds at the least and a crash 2. Given longer than even braking takes, the ship still crosses the mouth at the speed it came at, loses most of it at once and slides out the rest.
- **Nothing lies over it.** The flight panel and the hold’s gauge are off while the dock films or the lift runs; the floor’s edge lamps are small enough not to bloom; behind shut doors what is left of the sun’s key comes round to the roof (`dockScene.js`’s `SHUT.turn`), so it no longer glints off the deck over the ship; the ship is nearer in the doors’ shot.

## Consequences

- The picture agrees with the station: the bay is under it, and the ship is seen to go up to it.
- The seal is 0.4 seconds longer (4.7 from 4.3) and the vent 0.5 (3.9 from 3.4): the deck gathers way going up and slows coming down. A crash landing is about a second longer to its stop.
- The deck’s plate is drawn over the bay’s model, which has no hatch in its roof: the cut to the shaft comes while the plate is still rising, and no shot looks at the roof.
- Six small draws while a bay is shut on a ship, where the well had four.
- The moons’ name plates and far stations’ signs are still seen through an open mouth: they are in the world, not on the page. So is the sun’s glint off the deck while the doors are open on a mouth that faces it.
- Not timed on a real chip, and a failed seal was not filmed: it is held by a test that steps the dock through one and allows no jump.

## Revisit when

- The owner meant the other reading of “up not down”.
- The bay’s model gets a hatch in its roof, or a real lift.
- A real chip shows the wide lens’s cut or the rails costing frames.
