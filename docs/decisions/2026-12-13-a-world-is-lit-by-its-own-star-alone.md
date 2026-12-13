# A hand-made world is lit by its own star alone, as a sphere of light, through its own air

## Context

The owner: “Fix the lighting for the custom worlds on the background of the space/universe and also the planet. Use PBR and proper lighting techniques and research it along with bf2-web and bfengine repo.” On `main` a hand-made world on the universe map (`src/components/universe/planets.js`) took its key from its own star’s direction (`keySun.js`’s `keyHook`, [the systems’ decision](2026-12-05-worlds-turn-and-light-goes-by-distance.md)), but everything else from where the camera was: the key’s colour was the camera’s star’s; the map’s cool fill, the light probe and the environment made round the ship (a sky and a bright copy of the camera’s star, `universe/spaceEnvironment.js`) lit it from every side at once, so its terminator was filled in and its night side was as lit as its day; its cloud layer had no hook at all and was lit wholly from the camera’s star; the scene’s house look (`lib/three/house.js`) painted its dark side at a third of its colour in a fixed lilac whatever its star did; its air (`lib/three/atmosphere.js`) was a constant white light, the whole limb tinted toward the sunset by a smoothstep, added over the ground, so every world wore a saturated ring of one colour.

The 2017 Battlefront engine (`bf2-engine-src`, read for this) lights a body by a light of a size (`AnalyticLighting.hlsl`’s `irradianceSphereOrDisk` and its fit), scatters its sky by Elek’s Rayleigh and Cornette and Shanks’s Mie (`SkyPhysicalCommon.hlsl`) and thins sunlight by the air it crosses. `bf2-web` draws no planets from space.

## Decision

A world, and its clouds, are lit by their own star alone: `src/lib/three/bodyLight.js` turns the key to the world’s star, in that star’s colour (`lighting.js`’s `hueOf`) at the world’s share, and drops the fill, the probe, the environment and the house look’s shade. The star is a sphere: the day fades into the night over its size as the ground sees it (Frostbite’s fit, wider under air), and the normal map’s relief fades out as the ground’s sun sets. Its light comes through the world’s air (Beer and Lambert along Schüler’s Chapman), each colour thinned so the light at a low sun is the world’s own sunset colour. The air is the same physics: its sun thinned on its way to each point, Elek’s and Cornette and Shanks’s phases, the view thinned colour by colour, and the ground seen through it rather than under it (`physical`). The world’s sun is half again the key, the light its day side had from the key and the environment’s star together, so the maps keep their noon; its night side is the sky’s seventh of that, as [the night side’s decision](2026-12-09-a-worlds-night-side-is-lit-by-the-sky.md) has it. Proved in `proofs/Proofs/BodyLight.lean`.

## Consequences

- A world has a terminator on the side away from its star, its sea’s glint is a sun’s own, and its night side is its ground in starlight, not lilac.
- A world near a violet or green star is that colour by day; a white star’s is as it was.
- The planets no longer sample the environment or the probe: two cube-map reads and the probe’s nine terms less a pixel on the biggest things on screen.
- The Curve’s worlds (`curve/scene.js`, no key) and the galaxy’s air are drawn as they were: the physical air is the map’s alone, and its node twin has no `physical`.
- A world’s light keeps the luminance of the key’s colour where the camera is (`hue` swaps its colour, not its strength), so a world is a little brighter seen from by a white star than by a violet one.
- The halo a world wears on low and at the pace’s last steps is as it was: its rim colour, not its star’s.

## Revisit when

- The map gets a sky light that lights everything’s dark side alike: a world could take its share of it instead of its own night lift.
- The node renderer draws the map: `bodyLight.js` and the physical air need their TSL twins.
- The owner wants worlds brighter or darker: `BODY.sun` is the one number.
