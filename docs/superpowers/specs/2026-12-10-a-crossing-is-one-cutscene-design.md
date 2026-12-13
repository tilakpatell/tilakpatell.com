# A crossing is one cutscene: the page’s own ship, the films’ hyperspace and a flyover of the galaxy

The four crossings through the universe map’s great portals (`gate` into the galaxy, `gatehome` back out, `rift` into the Curve, `rifthome` back out), as [the great portals play their own crossings](../../decisions/2026-12-10-the-great-portals-play-their-own-crossings.md) left them. The owner’s words (2026-12-10), after that landed: “The ship in the animations looks different than the actual art style/ship in the universe. Also make it like flow more. Also in the Star Wars make the actual hyperspace tunnel effect before showing the galaxy and then in the galaxy show the ship have a animation flying to a part of it sort of like blast off and then we transition to reaching the planet like normal”; then “look at direction we are facing when we exit and enter the portals etc / It just needs to be more natural and the ships need to look the same like a cut scene etc and loading happens in the background of the cutscene etc”. Asked which blast-off, the owner chose the flyover: the ship dives at the galaxy, the camera chases it low over the spiral arms, banking toward the Outer Rim, then it brightens into the normal arrival at the system.

## What is wrong today

Read from the code, and from the films the last change was checked by (software GL, 960 × 540).

**The ship is not the page’s.**
- The overlay copies the ship into its own context as plain classic twins of its materials (`rideShip.js`’s `copyShip`): every material the page patches in `onBeforeCompile` loses it. The map’s ship is painted by `universe/livery.js` (its paint, its rim toward the fill light, its fill scaled), the house look (`lib/three/house.js`) and ink (`lib/three/ink.js`); none of the three is in the copy.
- Its metal is capped and it has no environment to reflect, where the map’s ship reflects `post.js`’s space environment turned with the sky.
- The overlay tone-maps it (Neutral), where all three pages draw with none (`LOOK.tone: 'none'`).
- It flies low and to the left of a 60° camera; on the page it sits in the middle below a 34° chase camera (`universe/flight.js`’s `CHASE`), so it jumps across the screen and changes size as the crossing takes it.

**It does not flow.**
- The Star Wars gate’s inside is a shader of its own, not the films’ tunnel every other jump plays, and the galaxy then simply appears, its ship placed by its own arrival with no flight to it.
- Coming out, each page puts its ship down as if it had just loaded: facing the planet or the portal (`universe/parkAt`), the camera already behind it. The ship comes out of a portal backwards, or beside it, and the portal is behind the camera.
- The pages begin as soon as they can, not when the overlay opens onto them: a page that loaded fast has its ship already flying (and turned) under the cover.

## The design

Each crossing is one cutscene across two pages, in three parts: **going in** on the page it leaves (the real ship, nose first into the portal, the camera behind), **the ride** on the overlay (which loops, seamlessly, for as long as the next page takes to load), and **coming out** on the page it opens on (the ship bursting out of the portal nose first, the portal behind it, the camera swinging from in front round to the chase view; control handed back in flight).

### 1. The same ship (hyperspace3d)

- `shipCopy.js` (from `rideShip.js`): `copyShip(object, { same, adjust })`. With `same`, each material is a clone of the page’s own, its pictures the overlay’s copies, and its `onBeforeCompile` kept: the page’s patch runs, then every uniform it added is swapped for a kept copy of its own (so the page changing its uniforms later does not reach the overlay, and the overlay turning them does not reach the page), `adjust(name, uniform)` told of each as it is made; its program keyed as the page’s plus `|ride`. Ink is kept.
- `rideLook.js`: the page’s lights (its key, fill and ambient, found at the top of the ship’s scene, or handed over as `look.lights`) copied into the overlay, their directions turned from the page’s frame into the ride’s (`frame × inverse(the ship’s world turn)`), so the ship is lit from the same sides it was; the livery’s rim and the house look’s sun turned the same way (`adjust`); the page’s environment made again in the overlay from the same sky (`universe/shared/ride.js`’s `createSpaceEnvironment`, the code moved out of `post.js` to `universe/spaceEnvironment.js`), at the page’s strength. No tone mapping, as the pages.
- `crossing.js`’s `chasePlace()`: where the page’s chase camera has the ship (its depth, its height below the middle, the camera’s 34° and tilt), worked out from `CHASE_VIEW`, which a test holds to `universe/flight.js`’s `CHASE`. The crossing ship sits there in a scene and camera of its own, drawn last; going in it is caught up with from the portal’s eye to that place by the flash, and the ways home have it there from the first frame.

### 2. The Star Wars gates ride the films’ tunnel

`gate` and `gatehome` keep their mouths and the pull, but from the jump on the inside is the films’ hyperspace tunnel (`scene.js`’s own, faded up through `crossingScene.js`’s `hyperAt`), so it loops while the next page loads as every jump does. The Rift’s flume and the wall of realities on `rifthome` were already loop-safe.

### 3. The flyover (`gate` only)

`crossingFlyover.js` (tested): out of the tunnel, the overlay flies the ship over the galaxy itself, its own `galaxy/gateway.js` disc (`galaxy/shared/gateway.js`), to the system the galaxy will open on (`galaxy/lastSystem.js`’s `openingMark`: the last one flown to, else Tatooine).

- The way is a log spiral round the disc’s heart, from 300 units out and 330 up, in to the system, its radius shrinking by the same share for every degree swept, so its heading keeps one angle to the heart and it turns one way only (its bank never flips). Half way round it is bent in over the arms, by `16x²(1 − x)²` of a share of its radius (`dip`: none at either end and flat there), toward 55 % of the disc’s radius, by no more than a quarter and never so far that it could come in past the heart’s clear middle (`dipTo`); bent so, it still turns one way for every system (tested). It dives first, steep, the whole galaxy below and ahead, levels out 10 units over the arms half way round, lifts to the system’s height at it, and runs on past it for its heading there. Each system is come at from the same angle to the way it lies.
- It is flown at its own speeds, each share of the way reached at a set time and the distance flown between a monotone cubic in time (Fritsch and Carlson): fast down the dive, slow over the arms, then quickening into a blast at the system, faster still past it. It is at the system at 3.95 s, as a white flash peaks, and the white then fades onto the galaxy’s own arrival (its ship out of hyperspace at the system, as the galaxy always opens).
- The camera is the chase camera (34°, behind, above, tilted down at the ship), rolled by a share of the ship’s bank; the ship is the ride ship, held at its chase place and banked. High over the disc the way runs round the galaxy, not at it, so in the dive the camera looks at the galaxy’s heart instead, the whole of it before the ship, and comes round to the chase view between 0.5 and 1.9 s as the ship comes down over the arms. The galaxy is the map’s miniature with its gas whole to the middle (the map keeps it clear there for its gate, left out here), filled out in depth for the flight (`flyoverGalaxy.js`): 2,600 clouds of glowing gas along the arms, round the heart and thinly between, and 9,000 stars through the arms, thick enough that the ship skims in among them, the painted plane turned down as it comes down (the owner, after the first films: “I don't like how the galaxy is 2D and then the ship flys there”).
- It is drawn under the overlay’s shaders from the tunnel’s opening, so the tunnel opens onto it.

### 4. The page waits for its cue (lib)

- `lib/emerge.js` (pure, tested): the overlay says which crossing it is as it starts (`expectEmerge`), the page takes it once as it places its ship (`takeEmerge`), and holds its ship until the overlay says its way out has begun (`emerge`). The overlay says it as the tunnel opens, or, for the flyover, as its white peaks; a word that never comes is given anyway after 30 s, and an overlay that fails or is stopped says it as it goes.
- `lib/emergeShot.js` (pure, tested): the coming-out shot every page plays the same way. The camera starts in front of the ship, to one side (`yaw` 2.45 rad round, a little above), holds there, then swings round behind it to the chase view over 1.55 s; the ship comes out at more than twice its speed and eases to its own (`shipOut`). Control is the player’s once the swing is done.
- The galaxy holds its first ship till the cue on a `gate` crossing; its arrival out of hyperspace then plays as it always has.

### 5. Coming out on the map and in the Curve

- The map (`gatehome`, `rifthome`): the ship placed at the portal, nose out, and flown out along that line under the shot; the map’s camera eased to the chase view; facing the way it came out, not the planet.
- The Curve (`rift`): the cruiser comes out of a green portal (`portalDraw.js`’s, as Rick’s portal home is drawn) nose first under the same shot.
- Going in, the map’s ship turns its nose to the portal before the jump fires, so it is seen going in nose first.

## What is tested

- `src/components/hyperspace3d/`: the copy keeps the page’s patches and uniforms of its own (`rideShip.test.js`, against a stand-in with an `onBeforeCompile`); the lights’ directions in the ship’s frame; the chase place against the rig’s numbers (`crossing.test.js`); the flyover’s way to five systems (high at the start, at the system as the white peaks, never under the disc or through its empty heart, a slow skim then a blast, one-way bank, no jolt in heading), and its scene’s parts (`crossingFlyover.test.js`).
- `src/lib/emerge.test.js`, `src/lib/emergeShot.test.js`: the cue (once, the timeout, a word before the page listens) and the shot (in front, then behind, monotone, the ship’s rush).
- `src/components/galaxy/lastSystem.test.js`, the shared faces’ tests (`galaxy/shared`, `universe/shared`).
- Filmed in software GL, each of the four from the page it leaves to control back on the next, with a contact sheet a crossing.

## Not in scope

- The crossings of the crews’ own jumps, and every jump that is not through a great portal: they keep the films’ tunnel and the crews’ overlays as they are.
- Engine flames on the ride ship (the page’s engines glow as sprites; its flames are not copied).
- A real chip and a tablet: filmed in software GL only, as before.
