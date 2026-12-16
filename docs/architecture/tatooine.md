# Architecture: Tatooine

Tatooine, the example custom world: a standalone, photoreal world built from scratch, with its own page, scene, renderer setup, ground, light and air, reusing none of the site's code but Astra's world-generation functions (the owner's ruling, #3001 comment 7775362922). Three lanes build it: the land (the lead), the assets, and the light, air and life. Open work is on the coordination issue, #3001, until the world has a hand-off of its own.

## Where things live

### The world

- `src/tatooine/` — the standalone world. Its scene, route, ground and the import fence (nothing from `src/components/`, `src/lib/` or the other worlds) are the land lane's ([its design](https://github.com/tilakpatell/tilakpatell.com/issues/3001#issuecomment-7775388731)); the folders below are the other lanes'.
- `src/tatooine/sky/` — the two suns, the air and the camera's exposure, the same for every player from one shared instant and seed ([the decision](../decisions/2026-12-16-tatooine-lights-itself-from-first-principles.md)). Pure and tested, the reference the drawing follows: `clock.js` (the 23-hour day, the seeded hash and noise), `suns.js` (Tatoo I, 5,900 K and 0.33° across in radius, and Tatoo II, 4,600 K and 0.24°, a few degrees apart on one daily path, Tatoo II setting first), `spectrum.js` (Planck's law through the CIE 1931 observer to linear sRGB, and a sun's colour after the air), `air.js` (single-scattering Rayleigh and mineral-dust Mie over a 5,232 km planet, with the sand's bounce and higher orders as one isotropic source), `weather.js` (wind, dust load and sandstorms from the clock), `exposure.js` (EV100 from the metered illuminance, the pre-exposure, adaptation) and `state.js` (`tatooineSky(t, seed, pin)`: all of it at an instant; `keyHours()`: noon, a low sun and the binary sunset, for proofs).
