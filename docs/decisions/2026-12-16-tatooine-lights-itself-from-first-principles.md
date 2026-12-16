# Tatooine lights itself from first principles, outside the one picture

## Context

The owner asked for Tatooine as an example custom world, photoreal, "with all the detail", and then ruled that it is made "by itself no preexisting code besides the world generation stuff" (#3001, comments 7775265023 and 7775362922). The standing rule for drawn things says a world joins the one picture (`joinPicture`, `src/lib/three/picture.js`) for its film, exposure, key and air (`docs/health/RULES.md`, "Photoreal"). The owner's ruling for this world is the later and more specific one: Tatooine may not import the site's picture or atmosphere code. The bar it is held to is the site's hangar and real desert photographs at the same sun angle (#3001, comment 7774508180).

## Decision

Tatooine's light, air and exposure are new code under `src/tatooine/sky/`, derived from physics rather than tuned by eye: two blackbody suns (Tatoo I at 5,900 K, Tatoo II at 4,600 K) whose colour at the ground is their spectrum times the air's transmittance through the CIE observer; single-scattering Rayleigh and mineral-dust Mie air with the sand's bounce; exposure metered from the illuminance (EV100) and applied as a pre-exposure so the half-float targets never clip. Time of day and weather come from one shared instant and the world's seed, so every player sees the same sky without sending it. Ideas may be shared with the Astra air lane; code is not.

## Consequences

- The world does not join the one picture: a later move of Tatooine into the universe has to reconcile the two exposures and films, or make this one the shared one.
- Every number the sky draws is testable without a GPU (`src/tatooine/sky/*.test.js`), and the shader mirrors `air.js`.
- Single scattering with one isotropic secondary source overstates diffuse light inside very thick dust (a haboob reads about 13 EV at noon where a photograph reads lower); left for the storm slice.

## Revisit when

The owner asks for Tatooine to be reached from the universe in one picture, or the shared atmosphere lands a model that beats this one against the same photographs.
