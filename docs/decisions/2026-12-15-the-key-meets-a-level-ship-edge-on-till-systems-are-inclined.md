# The key meets a level ship edge-on because systems lie flat in the map’s plane; the relayout’s inclination fixes it, not composition or a moved light

## Context

The Star Destroyer’s hull audit (2026-12-15) measured the flown hull on the universe map in seven held views. Close over the deck the median of the hull’s pixels was 0.007 in linear light; from the star’s side the median was 0.04 and the 90th centile 0.14, where a photograph of pale grey paint in hard sun puts a lit plate at 0.30 to 0.40. The largest cause is geometry. The key’s direction is the line from the star to the ship (`components/universe/lighting.js`’s `lightAt`); the home star lies in the map’s plane, 150,000 units from the ship, and every ship flies level in that plane. A deck or a belly meets the light at a grazing angle and takes almost none of it; only walls are lit, and every shadow is a streak.

Three ways were weighed.

- **Composition:** the camera, or a ship’s resting attitude. The camera changes what is seen, not what is lit. A resting roll or pitch of 10° gives a deck sin 10° = 0.17 of the key; 30° and more of standing bank is a change to how every ship flies.
- **A light off the star’s true direction.** The world shadows, eclipses and glints are traced from the real star (`lib/three/light/traced.js`); a key that points elsewhere would disagree with them and with the star’s disc on the frame.
- **Moving a star up.** The owner’s rule is one true scale and real space, and the home system is drawn from real ephemerides.

## Decision

None of the three. A system’s orbital plane is not the galaxy’s: the Solar System’s ecliptic is inclined about 60° to the galactic plane, and other systems stand at their own angles. With the map’s plane as the galaxy’s and ships level in it, each system laid at its true or seeded inclination puts its star off a level deck by that angle, with every shadow, eclipse and glint still true to the star. That is the real-galaxy relayout’s work (the Astra switch lane), and this entry asks it of that lane; nothing in the light or the flight changes for it here.

What an inclination buys a level deck, as a share of the key: 10° gives 0.17, 35° gives 0.57, 60° gives 0.87. At 35° a wall keeps 0.82 and a tower’s shadow is 1.4 times its height.

## Consequences

Until the relayout lands, the light rakes: decks and bellies are lit by the sky and the worlds’ shine, and the hull’s sunlit numbers stay near the audit’s. The hull’s other fixes are judged with that in mind.

## Revisit when

The relayout lands: run `node scripts/destroyer-hull-measure.mjs` again and read the deck’s median and the tower’s shadow.
