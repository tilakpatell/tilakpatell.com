# The Sun is white, to a camera balanced on it

## Context

The site draws the light of a star by its class through one camera: `src/lib/space/starSpectrum.js` gives each class a black body at its temperature as a camera white-balanced to the Sun records it, so a G star’s light is white (`[1, 1, 1]`), an M dwarf’s the orange of a tungsten lamp on daylight film. The named Sun, the key on every ship in its system (`src/components/universe/lighting.js`’s `STARS`, and its disc in `landmarks.js`), was `#fff6eb`: the Sun as a daylight (D65) camera sees it, a little warm. Two white balances at once: a generated G star white, the Sun beside it cream. The star light lane measured both readings (`src/components/universe/starCases.js`: `colour-sun`, white-balanced to itself, failed at 0.009 u′v′; `colour-sun-d65` passed) and left the choice to the ships’ light lead.

## Decision

One white balance, the camera balanced on the Sun: the Sun is `#ffffff`, its light and its disc. `colour-sun` passes; `colour-sun-d65` is the row held as failing (`starCases.test.js`’s standing, 0.01). The exposure does not move (`filmTone.js`’s `exposureOf` reads the key’s strength, not its colour), so `setHullLight` is handed the same white.

## Consequences

Every ship, station and rock in the Sun’s system is lit a little whiter: the key’s linear green from 0.922 to 1 and blue from 0.831 to 1, its red unchanged. A white hull square to the Sun reads white, not cream; the stars of other classes keep their colour against it, so an M dwarf’s system is the warm one, as on a camera set for the Sun.

## Revisit when

The picture takes a white balance of its own (a camera that adapts to the place it is in): then every star is read through it, and the Sun is whatever that camera makes of it.
