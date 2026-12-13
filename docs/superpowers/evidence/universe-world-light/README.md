# A world lit by its own star alone: the evidence

`claude/friendly-fermi-kmkxid`, 2026-12-13, the owner’s “Fix the lighting for the custom worlds on the background of the space/universe and also the planet. Use PBR and proper lighting techniques”, and [the decision](../../../decisions/2026-12-13-a-world-is-lit-by-its-own-star-alone.md). The before is `main` at `075e0fb7`; the after is this branch. Software GL (SwiftShader), high, 1280 × 720, the pace held at its first step: `node scripts/universe-check.mjs --quality high --level 0 --poses <poses> --url <a dev server>`. Left is before, right is after. The ships in a worktree with no game models are drawn as stand-ins on both sides alike.

## Middle-earth, Rick and Morty’s world and the Caribbean

![middleearth-limb, middleearth, rickmorty and caribbean, before and after](worlds-1.webp)

Top to bottom: `middleearth-limb`, `middleearth`, `rickmorty`, `caribbean`.

- Before, each world was lit from every side at once: the environment made round the ship (a sky and a bright copy of the camera’s star), the map’s fill and the probe filled in its terminator, and a sea showed two glints, the star’s and the environment’s. After, a world has a day side and a night side, its sea one glint, the star’s own, and its sea reads dark where it faces black space, as water does.
- The air was a white ring of one colour round the whole limb, laid over the ground. It is the world’s own air now, in its star’s light: brightest on the day side, gone where the ground has put it in shadow, and the ground seen through it.
- C-137 keeps its cartoon bands (`celShade` is written after the body light and wins), on its own star’s side. Its pose looks from mostly its night side, so it is darker than it was: its night is its ground in the sky’s light, not the camera’s star.

## Breaking Bad’s world, the Office’s, Marvel’s, Travel’s, and Middle-earth by night

![breakingbad, office, marvel, travel and middleearth-night, before and after](worlds-2.webp)

- Breaking Bad’s desert was painted lilac on its dark side by the house look (`lib/three/house.js`); a world takes its own shade now (`noHouse`), so the desert darkens to its own brown at the terminator.
- Marvel’s star, Ember, is a deep orange one behind the world at its pose (its light 0.97 against the camera’s way): before, the face was lit as though the star were behind the camera; after, it is its night side, and its blue air is a ring of sunsets round the limb in Ember’s light.
- Travel and Middle-earth by night each have a terminator and a night side darker than the day, and the night’s clouds are lit by the sky, not by the camera’s star.

## The frame

The same frames, before and after: the draws and triangles are the same at every pose (the body light changes shaders, not what is drawn). Frame times in software GL are how fast the CPU rasterises: what they tell is a pixel’s cost, not a real chip’s frame.

| pose | draws | triangles | ms a frame, before → after |
| --- | --- | --- | --- |
| middleearth-limb | 48 | 140,630 | 979.6 → 965.5 |
| middleearth | 48 | 140,630 | 924.0 → 820.5 |
| rickmorty | 49 | 141,884 | 2,383.1 → 2,374.0 |
| caribbean | 48 | 132,690 | 880.1 → 820.3 |
| breakingbad | 76 | 141,612 | 832.8 → 837.5 |
| office | 49 | 96,830 | 710.7 → 670.8 |
| marvel | 59 | 137,206 | 718.9 → 707.9 |
| travel | 48 | 128,310 | 830.1 → 777.4 |
| middleearth-night | 50 | 140,668 | 924.6 → 837.3 |

`gaming` timed out on both sides (its page waited out 600 s for the Game Boy world), so it has no row.

What changed in a pixel: a world and its clouds no longer read the environment’s two cube maps (irradiance and reflection, each several texels across two mips) or the probe’s nine terms; the air’s march reads one sun where it read two, and its sunlight is thinned by the air on the way (a few more instructions a step). The map’s CPU work a frame is the same, less one `getWorldPosition` a world (the air’s centre is set as it is drawn, `onBeforeRender`, as it already was).
