# A hand-made world is lit by its own star alone, as a sphere of light

## Context

The owner: “Fix the lighting for the custom worlds on the background of the space/universe and also the planet. Use PBR and proper lighting techniques and research it along with bf2-web and bfengine repo.” A world on the universe map (`src/components/universe/planets.js`) took its key from its own star’s direction (`keySun.js`’s `keyHook`, [the systems’ decision](2026-12-05-worlds-turn-and-light-goes-by-distance.md)), but everything else from where the camera was:

- the key’s colour was the camera’s star’s;
- the map’s cool fill, the light probe and the environment made round the ship (a sky and a bright copy of the camera’s star, `universe/spaceEnvironment.js`) lit it from every side at once, so its terminator was filled in, its night side was as lit as its day, and its sea showed two glints;
- its cloud layer took the camera’s light;
- the scene’s house look (`lib/three/house.js`) painted its dark side at a third of its colour in a fixed lilac, whatever its star did.

While this was in hand, `main` gave the same worlds a scattering air (`lib/three/scatter.js`: Rayleigh and Mie, the sun thinned on its way in) and a dusk on their ground and clouds by the same curve (`planetShading.js`’s `duskLight` and `cloudShade`). Its air was lit by a fixed white sun at every share.

The 2017 Battlefront engine (`bf2-engine-src`, read for this) lights a body by a light of a size (`AnalyticLighting.hlsl`’s `irradianceSphereOrDisk` and its fit). `bf2-web` draws no planets from space.

## Decision

A world, and its clouds, are lit by their own star alone. `src/lib/three/bodyLight.js` turns the key to the world’s star, in that star’s colour (`lighting.js`’s `hueOf`) at the world’s share, and drops the fill, the probe, the environment and the house look’s shade. The star is a sphere: the day fades into the night over its size as the ground sees it (Frostbite’s fit, wider under air), and the normal map’s relief fades out as the ground’s sun sets. The world’s sun is half again the key: that is the light its day side had from the key and the environment’s star together, so the maps keep their noon. Its night side is the sky’s seventh of that, as [the night side’s decision](2026-12-09-a-worlds-night-side-is-lit-by-the-sky.md) has it.

Its dusk stays the air’s. `duskLight` reddens what the body light gives, by the curve the air is drawn by, so the ground and the air agree and nothing thins the light twice. The scattering air takes the same star’s colour at the same share (`uSunCol`), at the luminance its white sun had at a share of one. The maths is proved in `proofs/Proofs/BodyLight.lean`.

## Consequences

- A world has a terminator on the side away from its star, its sea’s glint is a sun’s own, and its night side is its ground in starlight, not lilac.
- A world near a violet or orange star is that colour by day, its air too; a white star’s is as it was. A world far from its star has a dimmer air as well as a dimmer ground.
- The worlds no longer sample the environment or the probe: two cube-map reads and the probe’s nine terms less a pixel on the biggest things on screen.
- The Curve’s worlds (`curve/scene.js`, no key) and the galaxy’s air are drawn as they were.
- A world’s light keeps the luminance of the key’s colour where the camera is (`hue` swaps its colour, not its strength).
- The halo a world wears on low and at the pace’s last steps is as it was: its rim colour, not its star’s.

## Revisit when

- The map gets a sky light that lights everything’s dark side alike: a world could take its share of it instead of its own night lift.
- The node renderer draws the map: `bodyLight.js` needs its TSL twin.
- The owner wants worlds brighter or darker: `BODY.sun` is the one number.
