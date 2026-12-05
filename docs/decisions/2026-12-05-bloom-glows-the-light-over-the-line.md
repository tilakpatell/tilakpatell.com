# Bloom glows the light over the line, and falls away from the sharpest

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/lib/three/{bloom,bloomPass,bloomNode}.js`, `src/runtime/{webgl,webgpu}.js`, `src/lib/three/light/passes.js`, `src/lib/stage3d.js`, `src/components/universe/post.js`, the galaxy’s two node posts, and the worlds that built three’s pass themselves (Albuquerque, Avengers HQ, Cybertron, the Death Star)

## Context

The owner’s ask: “improve bloom and make it look less blurry or overly bright”, on every page and in the universe.

Every world but the universe map, the galaxy and the cockpit drew three’s `UnrealBloomPass` (or its node twin, `BloomNode`) as three ships it. Read from three r186 and looked at in software GL on `main`:

- **What glows is the whole pixel.** Its bright pass keeps a pixel whole once its luminance is over the threshold (a smooth step 0.01 wide). A lamp at twice the threshold glows all of itself, not the half over the line, so lamps and windows burn to white rims and a sunlit wall just over the line glows as hard as a lamp.
- **The widest blur weighs as much as the sharpest.** The composite weighs its five mips by `mix(f, 1.2 − f, radius)`: at the house radius of 0.5 that is 0.6 for every mip, and the widest, at a thirty-second of the frame, is a fifth of the glow. At 0.4 it is 17 %, at 0.6 23 %. That fifth is the veil: the music courtyard went orange edge to edge, Bree’s windows grey.
- The galaxy had already measured its way out (its own knee, a falloff of 1, 0.6, 0.3, 0.12, 0.04), and so had Albuquerque (a shader of its own), each on its own.

## Decision

- **One bloom for the house, three’s passes kept.** `lib/three/bloom.js` says what glows and how far; `bloomPass.js` (`HouseBloomPass`, three’s `UnrealBloomPass` with a bright pass of the house’s) and `bloomNode.js` (`houseGlow`, the same on a `BloomNode`, through its `highPassFn`) draw it. Three’s sizes, blurs and composite are untouched; every world that drew three’s bloom draws this, on either renderer, with the numbers its look already had.
- **What glows is the light over the threshold**, eased in over a soft knee (a third of the threshold unless a look names one), held down under a soft peak of 4 (`e / (1 + e / 4)`), read through `finite()`. A lamp at twice the line glows half of itself; nothing just over the line pops.
- **The mips fall away from the sharpest:** `exp(−a · i^1.4)` with `a = 0.8 − 0.6 · radius`, set as each mip’s tint so three’s composite needn’t change. At 0.5 that is 1, 0.61, 0.27, 0.10, 0.03 (the galaxy’s measured curve); the widest is 1.5 % of the glow, not 20 %. A look’s own `falloff` wins, and the radius still moves the shape, so a panel’s slider works as before.
- **What stays its own.** The galaxy (its measured knee and falloff, no peak), the universe map’s and the cockpit’s lens chain (`bloomChain.js`, which already glows what is over its line), and Battlefront’s recorded Gaussians.

## Consequences

- A glow is a tight halo with a short tail: the sharpest mip carries about half of it. Total glow at a given strength is lower than three’s (the mips sum to about 2, not 3, and only the excess glows), so a world whose look leaned on the haze reads darker round its lights; its strength is the knob.
- Albuquerque’s shader and Avengers HQ’s smooth-width hack are gone: their knee, peak and falloff are the house pass’s arguments.
- No new pass, no new target, no new dependency: the bright pass reads four taps where three’s read one, at the bloom’s half size.

## Revisit when

- A world wants the long soft haze back on purpose: give its look a `falloff`.
- three changes `UnrealBloomPass`’s composite or `BloomNode`’s `highPassFn`.
