# The Star Destroyer's engines glow in their bells and light its stern

**The Star Destroyer's engines glow in their bells and light its stern** (2026-12-15, `claude/sd-exhaust`). The owner: “The star destroyer exhaust is just wrong, it's not like a massive flame … It should have proper lighting in the exhaust directly mapped to the model area, not just a round light”; and “a star destroyer does not have a tail either”, meaning the flame. Their reference is the films.

**The traits matched.** These are written from the films; no frame of them is in the repository.
- A Star Destroyer's sublight drives are three great round bells and smaller ones between them, low on the stern.
- Each bell's whole face glows, hottest and near white at its middle, a pale blue-white toward its rim, with a darker lip.
- No plume or flame trails in space, at most a faint haze at the mouth.
- The glow lights the plates and bell rims round it, the light falling off within a bell or two.
- Brightness follows thrust.

**What was removed.**
- `engines.js`:
  - The glow disc grew with thrust (`glowSize`, up to 2.7 nozzle radii boosting): a round light spilling over the stern. It is now the mouth's own disc (`nozzle.js`'s `MOUTH`, 0.95 r) and only its brightness follows thrust. `glowSize` stays exported and tested, but nothing draws with it.
  - Its fragment's soft disc (`pow(1 − d, 4.5)`) is now the throat seen into: hottest at the middle, falling along the bell's wall to a dark lip.
  - The flame ran up to 27 nozzle radii and three quarters of its ship's length, a cone of more than a kilometre behind a Star Destroyer (`MAX_FLAME`, `flameLength` × `burnReach` × `KICK`, all gone from the draw). It is now a haze past the exit in the nozzle's own radii, by drive, air and thrust (`hazeRadii`). A capital ship gets `CAPITAL_HAZE` of that: 0.24 r boosting in vacuum and 0.9 r in air.
- `shipExhaust.js`:
  - The wake (`trail.js`'s ribbons) and the drive's sparks shed behind a ship: a capital ship has neither now (`trails`).
- `spaceLight.js`:
  - One point light for the whole ship, set aft of its middle at the ship's radius. It now draws one light per nozzle (`plume.mouths`, `mouthLights`), 0.6 r past each exit down the bank's own stern, reaching 7 r.
  - Low's pool held no lights, so its stern was never lit by its engines. Low now has one light, the nozzle that shows most.
- `lib/three/imperial.js` (the galaxy's Imperial ships):
  - The glow ring reached 2.91 r, a round light. It now ends at the lip.
  - A capital ship had five shells reaching behind each bell, the blue cones. It now has none, and a fighter's shells reach `HAZE.ion.vacuum` (1.6 r) where they reached 3.75.

**Measured.** The light on a stern plate facing aft, beside a big bell's lip (1.2 r off its axis), against one 50 m further out (a big bell is 50 m across its radius on the 1,600 m hull). Worked from the light as three's `PointLight` draws it (decay 2, cut off at its reach), against the key's 2.35 on a plate square to it:

| thrust | beside the lip | 50 m further out |
| --- | --- | --- |
| idle (0.2) | 0.30 | 0.06 |
| cruise (0.6) | 0.89 | 0.18 |
| boost (1.0) | 1.49 | 0.30 |

`nozzle.test.js` holds:
- one light per nozzle, on its axis and less than its radius past its exit (seven on the Destroyer);
- the thrust curve;
- the plate beside the lip at more than four times one 50 m out, and under the sun;
- the haze's length, and no trail on a capital ship.

The pictures: [the sheet](../../evidence/sd-exhaust/README.md).

**Not done here:**
- The stern from the side and from below: the boost-shots script frames the chase camera's view from behind only.
- Heat shimmer in air: a Star Destroyer never flies in a world's air (it holds station outside, and over a world it is a sky ship with the galaxy's Imperial exhaust).
- Shadows from the nozzle lights.
- The rest of the hull's material under software GL on High, which draws near white on main as well. That belongs to the ship-materials lane.
