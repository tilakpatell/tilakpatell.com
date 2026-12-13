# A world lit by its own star alone: the evidence

`claude/friendly-fermi-kmkxid`, 2026-12-13, the owner’s “Fix the lighting for the custom worlds on the background of the space/universe and also the planet. Use PBR and proper lighting techniques”, and [the decision](../../../decisions/2026-12-13-a-world-is-lit-by-its-own-star-alone.md). The before is `main` at `40d4d7de`, with its scattering air and its dusk (`lib/three/scatter.js`, `duskLight`); the after is this branch with that `main` merged in. Software GL (SwiftShader), high, 1280 × 720, the pace held at its first step, one pose at a time, before and after in turn: `node scripts/universe-check.mjs --quality high --level 0 --poses <pose> --url <a dev server>`. Left is before, right is after. What moves on the map (the Ring, the Citadel, a ship) stands where the clock had it when the shot was taken, so it is not in the same place on both sides. The ships in a worktree with no game models are drawn as stand-ins on both sides alike.

## Middle-earth, Rick and Morty’s world and the Caribbean

![middleearth-limb, middleearth, rickmorty and caribbean, before and after](worlds-1.webp)

Top to bottom: `middleearth-limb`, `middleearth`, `rickmorty`, `caribbean`.

- Before, each world was lit from every side at once: the environment made round the ship (a sky and a bright copy of the camera’s star), the map’s fill and the probe filled in its terminator, and a sea showed two glints, its star’s and a soft one of the environment’s below it. After, a world has a day side and a night side, its sea one glint, its star’s, and its sea reads dark where it faces black space, as water does.
- The air is `main`’s scattering air on both sides. After, it is lit in its star’s colour at its star’s share, as the ground is, where before it took one white sun for every world.
- C-137 keeps its cartoon bands (`celShade` is written after the body light and wins), on its own star’s side. Its pose looks across its terminator, so its far side is darker than it was: its night is its ground in the sky’s light, not the camera’s star.

## Breaking Bad’s world, the Office’s, Marvel’s, Travel’s, and Middle-earth by night

![breakingbad, office, marvel, travel and middleearth-night, before and after](worlds-2.webp)

Top to bottom: `breakingbad`, `office`, `marvel`, `travel`, `middleearth-night`.

- Breaking Bad’s desert was painted lilac and orange on its dark side by the house look (`lib/three/house.js`) and a white air; a world takes its own shade now (`noHouse`), so the desert darkens to its own brown away from its star, and its air is a thin ring in its star’s light.
- The Office’s world and Travel’s each lose the environment’s second glint, and their far limbs fall into night.
- Marvel’s star, Ember, is a deep orange one behind the world at its pose (its light 0.97 against the camera’s way), so the face seen is the night side, lifted by the sky to about a seventh of its day, and its air is a ring of sunsets round the limb in Ember’s light.
- Middle-earth by night had the camera’s star in its face; after, the night side is dark but for the sky’s light, its clouds too, and its star shows only at the limb.

## The frame

The same frames, before and after: the draws and triangles are the same at every pose (the body light changes shaders, not what is drawn). Frame times in software GL are how fast the CPU rasterises: what they tell is a pixel’s cost, not a real chip’s frame, and one shot of each moves by a few per cent from run to run.

| pose | draws | triangles | ms a frame, before → after |
| --- | --- | --- | --- |
| middleearth-limb | 48 | 140,630 | 1,005.3 → 961.4 |
| middleearth | 48 | 140,630 | 892.1 → 828.1 |
| rickmorty | 50 | 141,885 | 2,301.5 → 2,329.4 |
| caribbean | 48 | 132,690 | 852.5 → 849.4 |
| breakingbad | 77 | 141,613 | 853.7 → 824.3 |
| office | 49 | 96,830 | 728.2 → 709.8 |
| marvel | 60 | 137,207 | 746.6 → 694.4 |
| travel | 48 | 128,310 | 836.1 → 805.0 |
| middleearth-night | 51 | 140,669 | 911.8 → 860.1 |

Eight of nine poses are as fast or faster after, by up to 7 %; Rick and Morty’s is the same within a run’s noise, and is slow on both sides for reasons outside the world’s light. `gaming` waits out its 600 s for the Game Boy world on both sides, so it has no row.

What changed in a pixel: a world and its clouds no longer read the environment’s two cube maps (irradiance and reflection, each several texels across two mips) or the probe’s nine terms, and their star is one sphere light in place of every directional light in the scene. The map’s CPU work a frame is the same, less one `getWorldPosition` a world (the air’s centre is set as it is drawn, `onBeforeRender`, as it already was).
