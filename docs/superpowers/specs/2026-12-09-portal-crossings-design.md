# Portal crossings: see the whole portal, then ride through it

The two great portals on the universe map, the Star Wars gate (the Maelstrom’s beam) and the Curve Rift, as the ship is taken and goes through. The owner’s words (2026-12-09): “Improve the jump near the portals and we can see the whole portal. Also regardless of ship if we use the major portals (rick and morty universe and star wars universe) it does the animation of that universe and we see this time the ship going through the universe portal and in the hyperspace itself … Also get rid of the a long time ago in a galaxy far far away in favor of the portal directly taking us into the universe.” Shown mocks of the design, they approved it with one change: “the inside of the star wars portal when the ship goes in make it a bit more star wars hyperspace tunnel like”, and asked that it be smooth, not laggy, with its maths proved in Lean.

## What is wrong today

Filmed in the dev site on 2026-12-09 (a cloud browser with a software GPU, so its times run long).

**The Star Wars gate.**
- The mouth is about 240 units across and the ship 0.26 long. The beam hauls the ship in behind the chase camera, and its `through` fires at 1.05 of the gate’s reach, about 228 units out. Inside about 400 units the mouth overflows the 34° view, so for the last second or more the screen is white and the gate is never seen whole.
- The page’s jump then plays over the map with no ship in it. It is the crew’s own style (`go()`’s `crew?.jump`), so the cruiser goes through the Star Wars gate in a green portal and the RV in its blue sky.
- On the galaxy, the crawl (`GalaxyIntro`, 4.2 s, once a visit) freezes the page. A frozen page lets the jump’s hold go at once (`jumpIn.js`’s `letsJumpGo`), so the tunnel clears onto the crawl, then onto “Plotting a course to a galaxy far, far away” while the galaxy loads (about 9 s in the recording).

**The Curve Rift.**
- The grab spins the ship round the Rift behind the chase camera, so for most of the spin the Rift is off screen and worlds slide past.
- The crossing is the 2D portal jump (`PortalJump.jsx`): a flat lime frame, then a flat vortex, neither with the ship in it.

## The design

### 1. The framing shot (universe)

`src/components/universe/portalShot.js` (pure, tested, proved): a camera that keeps the whole portal in view with the ship in front of it.

- `fitDistance(radius, fov, aspect, margin)` is how far from a round mouth the camera stands for it to fit the narrower of the view’s two angles with a margin: `radius × margin / (tan(fov / 2) × min(1, aspect))`.
- `shotEye({ portal, ship, back, side, lift, fit })` stands the camera behind the ship along the line from the portal through it, at `max(fit, d + back)` from the portal (`d` the ship’s distance), shifted to one side and up by shares of `back`. The look is the portal’s middle, so the portal is centred and the ship sits low and to one side. While the ship is further than `fit − back`, the camera rides behind it. Nearer, it stops at `fit` and the ship flies on into the mouth alone.
- The shot takes over from the chase view over `SHOT.blend` seconds as it starts, and hands back the same way if it ends early. It starts at the beam’s lock (inside 1,400 units, where today’s rule already allows no breaking free) and at the Rift’s grab (which never let go). Before the lock, a caught ship is flown and seen as today, and a 1.6 s boost still breaks free.
- At the Rift the line from the portal turns with the ship as it spirals. It stops turning as the camera stops, so the camera does not keep circling.
- From that far off the ship is under a pixel, so its engines are drawn as a spark of a fixed size on screen (one sprite, one draw) while the shot is on.

### 2. The run into the mouth (pull.js)

Each pull gains a last phase, `into`, a timed run from where it starts to the mouth’s middle.

- The beam’s starts at `BEAM.into` from the gate, the Rift’s at `RIFT.into`.
- The distance still to go is `left(τ) = 1 − τ²` of its start, `τ` the share of `BEAM.intoTime` (1.5 s) or `RIFT.intoTime` (1.3 s) gone. It is slow off the start, then quicker into the eye, and reaches the middle exactly at `τ = 1`.
- The Rift’s angle keeps turning as the radius closes, slowing to a stop at the middle.
- `through` fires at its end, at the mouth’s middle, not 228 units out.

### 3. The portal picks the crossing

- The gate always plays hyperspace (`'hyper'`), whatever the ship.
  - After the beam’s run, the page’s jump joins at its flash (`timeline.js`’s `JOIN`), as the ship goes into the eye.
  - Any other way through the gate (flown straight in, a trip from the menu, the map’s own way in) plays it from the start: the stars stretch and the flash comes as the films’ does.
- The Rift always plays its green crossing. Where the 3D jump can’t play (no WebGL, reduced motion), it falls back to today’s `PortalJump`.
- Every other jump keeps its crew’s style: the small sector portals, the portal gun, J’s jump doors and the jump to a place.

### 4. The ride (hyperspace3d)

The page’s hyperspace overlay (`src/components/hyperspace3d/scene.js`) already spans the page change and holds its tunnel while the galaxy is made. A jump asked for with `ride` gains two things.

**The ship.** `src/lib/jumpShip.js` is where the universe page leaves a way to its flown ship’s model, and from where the overlay takes it.
- The overlay copies the model’s meshes with materials of its own, so the universe freeing its ship on the way out takes nothing from the copy. It lights them by the tunnel (a sky light in the look’s colours, a key from behind the camera, a rim from the far end) and adds its engines’ glow.
- The copy is added before the overlay’s `precompile`, so its shaders are linked in the background before the first frame.
- It rides ahead of the camera, low and to one side, banking gently.
- As the way out opens it flies on into the opening and fades, where the galaxy’s own ship drops out of hyperspace (`jumpRun.js`) or the map’s comes out of the far mouth.

**The look.**
- **`'hyper'`, the films’ tunnel.** Mottled blue-white cloud and long filaments of light running straight down the walls, not wound round them. A slow clockwise turn, as the cockpit sees it, and a bright far end. The stars’ streaks run straight, without the swirl.
- **`'rift'`, the show’s green.** The swirl’s palette (`rickmorty/swirl.js`’s greens and lime), the walls wound tightly round, a lime-white flash and a green lip on the way out.

**The ride’s length.** A ride holds its tunnel `RIDE` seconds (2.2) past its join, by its own `holdJump`, so a galaxy already loaded still gives the ship its time in hyperspace. A held tunnel lasts the longer of the two holds.

### 5. Straight into the galaxy

- `GalaxyIntro` goes, with its session key (`tp-galaxy-intro`), its styles and every state it gated in `Galaxy.jsx`.
- With nothing freezing the page, the tunnel holds until the galaxy has drawn.
- The gate’s hold (`handJump`) lasts up to 20 s, not 8.
- Held more than 4 s, a thin progress line shows inside the tunnel. It is the galaxy’s own loading progress, which `GalaxyView.jsx` hands on through `timeline.js` (`setHeldProgress`, `heldProgress`).
- “Plotting a course” shows only if the 20 s run out.

### 6. Nothing pops in

During the shot, the HUD shows no new place panel. A place reached by the beam is not picked, so its panel stays shut until the ship is out the other side.

## Smooth, not laggy

- The ship layer is the flown ship’s own geometry and textures, already on the page: nothing is downloaded mid-jump.
- Its programs are linked with the overlay’s before its first frame.
- It draws only while the overlay runs, when the world under it is covered (`lib/screenCover.js`).
- The shot moves the camera; it adds one sprite to the map’s frame and nothing else, so draw calls and triangles in flight do not rise.
- Checked in a browser: the frame time through both crossings, and `renderer.info`’s calls and triangles before and during the shot.

## Proved in Lean

`proofs/Proofs/PortalShot.lean`:
- **`fitDistance`:** at that distance the mouth’s angular radius is within the narrower half-angle, for any margin of 1 or more.
- **The shot’s distance:** `max(fit, d + back)` is never nearer the portal than `fit`, never in front of the ship, and is continuous where it stops.
- **`left`:** from 1 to 0 over `[0, 1]`, falling all the way and never outside `[0, 1]`.

`cd proofs && lake build` ends “Build completed successfully”.

## Tested and checked

- **Tests:** `portalShot.test.js`; `pull.test.js` (the run into the mouth, `through` at the middle, a boost before the lock still frees); `styles.test.js` and `jumpOut.test.js` (a ride passed on); `timeline.test.js` (the ride’s hold, the held progress); the jump-out tests for the galaxy’s longer hold.
- **In the browser:** both crossings filmed in the dev site, and their frames looked at; `node scripts/autopilot-check.mjs --routes /universe,/galaxy`.

## Not in scope

- The crews’ own jumps, the sector portals’ crossings and the portal gun keep their looks.
- Phones are on the Classic site.
- The galaxy’s own jumps between systems keep their overlay without a ship.
