# The windows take a world’s true size from the map’s own law

## Context

Going below from flight on the universe map (`src/components/universe/aboard/ShipLift.jsx`), the Star Destroyer’s windows are to show where she really is, the nearest world and the sun “at their true angular sizes” (the capital ships lane, #3001, 7797205178). The map does not draw a world at its true size and distance: `src/lib/space/milkyway.js` lays a world’s radius and a moon’s distance from it by one power law (`bodyRadius`, `moonOrbitOf`: radii raised to `POWER`, 0.6), so a world seen from the map looks bigger than it truly would from the same place. `outsideOf`, which the galaxy uses, takes the sine of the angle as radius over distance in whatever units it is given.

## Decision

The windows read a world’s distance from the map in its own radii and undo the law: the true distance in radii is the map’s raised to 1 / `POWER`, and the sine of the world’s angular radius is its inverse (`src/components/universe/ships/whereSheIs.js`’s `trueSine`). The world shown is the one biggest in her sky by that measure; under `LEAST` (about a ninth of a degree across) her windows show open space. The sun is a direction alone, as `outsideState.js` keeps it.

## Consequences

From the map’s lift the glass shows a world smaller than it looked from outside a moment before, which is what it truly is from there; parked close to one, it fills the glass as it should. The rule is one line, tested beside the file. A world on another law (a generated system of the Expanse) is read by this one until it says otherwise.

## Revisit when

The map draws distances near a world on another law, or the windows take a sun of their own size.
