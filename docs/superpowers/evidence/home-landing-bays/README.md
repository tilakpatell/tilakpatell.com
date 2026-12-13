# Evidence: the home stations’ landing bays

What was looked at and measured for [the design](../../specs/2026-12-11-home-landing-bays-design.md), 2026-12-11, on the dev server (`npx vite --port 5173`) in this container’s Chromium drawing in software (SwiftShader, `?quality=mid`, 1280 × 720). Every frame here is late in software, so the run-in, the blink and the dolly were looked at frame by frame, not timed; a real chip is still to see them (the docks hand-off’s lane 12).

## What ships

| what | files | bytes |
| --- | --- | --- |
| thirteen Meshy pieces, a full and a light cut each (`public/models/universe/home/`) | 26 | 5,495,048 (the bay 466 KB, its light cut 210 KB; the smallest, the case, 150 KB and 69 KB) |
| six pages’ pictures, light and dark, full and small (`public/textures/universe/home/`) | 24 | 1,681,936 (a full one 1280 × 2048, the Terminal’s 1280 × 860; the small 640 wide; Résumé’s light 169 KB the largest, the Terminal’s small 6 KB the least) |

A station loads only its own: its hall’s pieces, the bay and the sofas, and its own page’s picture in the site’s mode.

## The walk to the screen

- The way from where the ship stands to the screen’s ring, the rooms library’s (`route`): bay (11, 11), the lobby’s door (0, 0), the hall’s (0, −8), the screen room’s (0, −40), the ring (0, −44.7) at Experience; the door at −32 and the ring at −36.7 at the Terminal. About 60 m at Experience: 14 s at the walker’s run (4.2 m/s, `lib/rooms/walker.js`’s `BODY.run`).
- With the blink (`homeDock.js`’s `HOP`: past 14 m, 0.14 s to black, 0.06 s held, 0.28 s back), R puts your lead at (0, −36), 4 m short of the door, facing it: 8.7 m to the ring, about 2.3 s at the run slowing for its last metre, then at most 0.45 s to face the screen and the dolly’s 1.35 s. About 4.5 s from R to the page in all, against about 16 s without.
- In software, R at 91.5 s; the next frame at (0, −36) in the hall, the frame between all black; through the door at 96.0 s; on the ring at 101.7 s; the page at 104.7 s; the card on it at 105.6 s.

## Fixed by looking

- **I and O open the flight menu.** The key first given to the page inside was O, then I: both are the flight menu’s (`menu/dress.js`’s `MENU_KEYS`: I Cargo, O Settings), taken in the window’s capture before the scene hears them. The page’s key is R.
- **A rib through the screen.** The screen room is 9 m tall, past the kit’s `TALL` (8 m), so it has ribs, pillars standing 0.95 m out from the wall (`insideKit.js`’s `PILLAR`); the screen stood at the wall units’ 0.82 m, and the rib at its middle cut the page in two down the whole dolly. Every panel and prop in a tall room now stands at 1.21 m (`homePlan.js`’s `RIB_OUT`), held by a test.
- **The bay’s mouth on its side.** Rays cast into the loaded model from eight sides, at its middle’s height, met it at 5.25 m (+z), 5.18 m (+x), 5.24 m (−z) and, from −x, only past its middle (−4.16 m): its mouth is the file’s −x face. Turned a quarter (`homeBay.js`’s `MODEL.turn`), the ship flies into the opening instead of its plating, and the sign and guide lights, which stood inside its front frame, now stand on its face.
- **The way chip over the ship.** At the bottom it stood over the ship running in and 3 px off the flight panel; it is high in the middle now, under the top bar.
- **The exhibit card’s body against its head.** `stall.css` came in after `home.css` (the chip brought `home.css` first), and its body’s 0.2 rem won over the card’s 16 px at the same weight; the card’s rule now has two classes.
- **The page’s pill on the walk.** It stayed up while your lead was already walking to the screen; it goes as the walk starts (the scene’s `homeStep`).
- **The launch shot inside the bay.** The launch camera stood where a trader’s smaller mouth wants it, and the bay filled half the frame from close; at a home bay it stands further off.
- **“Back in the Falcon” into the page.** Leaving the inside for the page said the crew’s line for the lift up; into the page the scene now says you are off your feet (`foot` `off`), without a word.
- **The ship’s panel on the page’s picture.** Through the screen, the page’s picture came over the map (WayCover’s `screen`), and the flight panel and the top chips stood on it till the map went; the map is leaving now (`data-leaving='screen'`), hidden under the picture.
- **“ rst person” on the walk’s line.** Under the Falcon’s and the X-wing’s skin the HUD’s words are in Battlefront’s Univers, which has no fi or fl: the ligature drew blank. No common ligatures under either skin (`skins.css`).

## The frames

Each 1280 × 720, with the Falcon, at Experience but for the third:

1. [The way asked](1-the-way-asked.jpg), as the ship runs in: walk lit, the first time.
2. [Inside the bay](2-inside-the-bay.jpg): the room’s name, the page’s pill (R) and the walk’s line.
3. [An exhibit’s card](3-an-exhibit-card.jpg), Now at Home: its words, its way on to the page.
4. [Onto the screen](4-onto-the-screen.jpg): the dolly, the page playing on it.
5. [The page through it](5-the-page-through-it.jpg): the screen’s picture going as the page comes, nothing of the map’s on it.
6. [Landed](6-landed.jpg): the crew’s card on the page, Back to the ship.
7. [Back to the ship](7-back-to-the-ship.jpg): the launch out of the bay’s mouth.

## Not seen here

- The lead’s picture on the page’s card: `leadShot.js` draws the lead alone into a target like the post’s and reads it back, and in software no picture came, so the card was seen with the names alone.
- Frame times, on any chip.

## Round two (#1965)

Each 1280 × 720 at mid, in software, with the Falcon at Experience: the seal, the vent and flying in from `/tmp` probes run against the dev server, the hangar from the same run before and after its lighting.

8. [Bay doors closing](8-doors-closing.jpg), the ship inside, the caption counting the steps; 0 kPa.
9. [Pressurised · Docked](9-pressurised.jpg): the doors shut, 101 kPa, then the lift.
10. [Depressurising](10-depressurising.jpg), back up from below, the air going.
11. [Clear to launch](11-clear-to-launch.jpg): the doors open, the launch next.
12. [Flown in by hand](12-flown-in-by-hand.jpg): nose in, two mouth radii out, throttle held; the run in took it at 4.3 units, no push back.
13. [The lift](13-the-lift.jpg): the ship with its modules on a painted deck, the shaft’s ribs and lamps (it was a stretched pattern that rippled).
14. [The hangar lit](14-the-hangar-lit.jpg): a key from the roof, the station’s colour from one side, no health over the walk.
15. [Two ways back](15-two-ways-back.jpg): the landed card’s Back to the ship and Walk the station.

The timings, read off the dock’s clock in the probe: the seal 3.4 s (doors 0.3 to 1.5 s, air 1.1 to 3.1 s), the vent 3.4 s (air 0.2 to 1.8 s, doors 1.9 to 3.1 s). The frame’s count by the bay at mid, its doors and beacons in: 62 calls and about 95,000 triangles; inside the hangar: 37 calls and about 27,000. The bay’s dressing is drawn only within 9 of its widths: one merged mesh of lamps, a pool, the field, two door leaves and two beacons.

### Not seen here

- The seal and the vent on a real chip, timed; the klaxon and the doors heard.
- The Falcon’s and the X-wing’s crew as their own figures inside: their files are on the asset bucket only, so this dev server walked the built figure (the cruiser’s Rick walked as himself).
- Shaders compiled on the lift’s first frame (about 180 ms) and the inside’s (about 630 ms) despite `prepare`, as before this round.

## Round three (2026-12-13): the landing down the lift

The owner asked for the angles, the lighting and the animations of the ship going in and out of the hangar, and why the lift showed a ship that had crashed as if it had not ([the decision](../../../decisions/2026-12-13-a-landing-is-carried-down-the-lift.md)). The three landings were filmed first as they stood, then after, each 1280 × 720 at mid, in software, the Falcon at Experience and the Terminal, from a probe against the dev server that flies the ship at the mouth at 2, 6 and 12 units a second and takes a frame at every step.

Before, a crash landing at 12:

16. [A burst for a skid](16-before-a-burst-for-a-skid.jpg): a hit’s explosion every few frames, larger than the ship, the camera over the floor and the floor’s light glaring.
17. [The lift forgets](17-before-the-lift-forgets.jpg): the same ship a moment later, square and whole on the deck’s middle.
18. [No ship in the shot](18-before-no-ship-in-the-shot.jpg): the doors opening on the way out, “Crash landing” still said, a far star’s name on the door.

After, the same landing:

19. [In through a long lens](19-in-through-a-long-lens.jpg): the deck’s camera, the ship a fifth of the picture’s height from the mouth on.
20. [The skid](20-the-skid.jpg): sparks the ship’s own size, thrown along the way it goes.
21. [The deck ringed](21-the-deck-ringed.jpg): the doors shut behind it, the lift’s deck lit round it in the station’s colour, the ship lying where it slewed to.
22. [Down the well](22-down-the-well.jpg): the deck gone from under it, the ship going down.
23. [The wreck on the lift](23-the-wreck-on-the-lift.jpg): listing, off the middle, its hull on the deck, smoke off it.
24. [Up out of the well](24-up-out-of-the-well.jpg): squared on the way up, nose out, the air going.
25. [Out after it](25-out-after-it.jpg): the camera leaving the bay behind the ship.

The timings, read off `dockStates.js`: the seal 4.3 s (doors 0.3 to 1.5 s, air 1.1 to 3.1 s, the deck down 3.3 to 4.2 s), the vent 3.4 s (the deck up 0.1 to 1.0 s, air 0.2 to 1.8 s, doors 1.9 to 3.1 s). The lens: 11° at its longest on a far ship, 46° in the bay, to 56° for the doors over a ship set down near the mouth. Draws added, by how they are built and not counted on a chip: two while a bay is shut on a ship (the well’s disc and ring), one while sparks fly, one while a wreck smokes, one for the marks on the lift’s deck. Each of the three landings ran from the mouth to the launch’s end with no error on the page’s console.

### Not seen here

- Any of it timed, or counted, on a real chip: every frame here was late. The cut to the deck’s camera and the long lens’s first frame are where a hitch would show.
- A fast or a gentle landing’s frames are not kept here: both were filmed and looked at (the fast one’s skid marks and slight list on the lift, the gentle one square on it).
- The skid’s marks on the pad once you walk: they are on the lift’s deck only, the pad’s own model being over the painted deck.
- Sound: the klaxon and the doors were not heard, as before.

## Round four (2026-12-13): up the lift, and the crash from the deck

The owner flew round three and asked for a failed seal not to pop the ship back up, for the lift to go up and not down from the hangar, and for the crash landing’s cutscenes and camera to be fixed and to look a lot better ([the decision](../../../decisions/2026-12-13-a-home-bays-lift-goes-up-into-its-station.md)). A crash landing at 12 at Experience was filmed first as it stood, then after each change, four times in all, 1280 × 720 at mid, in software, with the same probe; a gentle landing at the Terminal and a fast one at Experience after the last.

Before:

26. [The crash from afar](26-before-the-crash-from-afar.jpg): the one shot of the hit, the ship a ninth of the picture’s width through a long lens, a far station’s sign beside it.
27. [A lamp over the wreck](27-before-a-lamp-over-the-wreck.jpg): the doors shutting, a floor lamp bloomed larger than the ship behind it, the flight panel over the picture’s foot.
28. [Down a well to go up](28-before-down-a-well-to-go-up.jpg): “Lift down”, the ship gone into the floor of a bay that hangs under its station.

After, the same landing:

29. [The hit from the deck](29-the-hit-from-the-deck.jpg): a wide lens low on the deck, the ship coming in over the mouth and past it.
30. [The slide](30-the-slide.jpg): the cut to the camera it slides up to, sparks under it, the bay’s mouth behind.
31. [The doors behind it](31-the-doors-behind-it.jpg): a cut, not a swim: the wreck lying askew, the doors coming down behind it, no panel over it.
32. [Up off the floor](32-up-off-the-floor.jpg): “Lift up”, the deck’s plate off the floor with the ship on it, between the rails of light, the camera going up with it.
33. [Going up](33-going-up.jpg): the lift’s shaft from low on its deck, the wreck listing, “Going up · Experience”.
34. [Going down](34-going-down.jpg): from the hangar, seen from over the ship, “Going down”.
35. [Lowered to launch](35-lowered-to-launch.jpg): the plate bringing the ship back down onto the bay’s floor, nose out, before the air goes.

The timings, read off `dockStates.js` and `bayEntry.js`: the seal 4.7 s (the deck up 3.3 to 4.7 s), the vent 3.9 s (the deck down 0 to 1.4 s, air 0.7 to 2.3 s, doors 2.4 to 3.6 s); a fast landing’s stop 1.3 s at the least and a crash’s 2 s, then 0.5 s and 0.9 s lying still before the doors start. The lenses: 64° for the hit, 11° to 46° for the slide, closing to 40° on a ship lying still.

### Not seen here

- A seal that fails. It happens when a station’s things cannot be built, which the probe cannot bring about; `dockSeal.test.js` steps the dock through one with the deck half way up and allows no jump in the ship’s place or heading.
- Any of it timed on a real chip, as before. The two cuts of a hard landing come within a second of each other.
- The first version of the lift’s light, a whole column of it, was a flat orange slab across the picture; and a camera left on the floor looked up at the plate’s underside with the ship hidden over it. Both were seen in the second film and are why the light is four thin rails and the camera rides up.
- The moons’ name plates and a far station’s sign are still seen through the open mouth in the hit’s first frames.
- The fast landing’s film had the mouth facing the sun: its glint off the deck was a white ball over the ship behind shut doors, gone in the next film once the key came round to the roof as they shut, and still there, beside the ship, while they are open.
