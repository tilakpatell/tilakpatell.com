# Space light: the Universe’s ships and worlds lit as Battlefront lights them

## What was asked

The owner, 2026-12-11: “I want you to improve the physically based rendering (PBR), global illumination, and real-time reflections. Look at bfengine and bf-web @github to see how we ahev done it for and how we can use it here for the universe for the ships and the universe in general to make it amazing and performant. Make the lighting very fast but also very good and performant and look really good for all the objects and ships and stuff. Show me the differences in html and stuff and write a spec then implement once I say it”.

The same prompt reached six other sessions. Passed on by the orchestrating session, the owner then said: “Do it in your session and tell pbr to find similarities and important if you don’t do it well and between the others do we can do it perfectly”. So each session lights its own area, and this design also holds the pieces they share ([the shared pieces](#the-shared-pieces)).

The before and after were a preview page (`scripts/preview/space-light.html`, on the site’s own modules) and its pictures. The owner then said “Yes build it” (2026-12-11), and of #1972’s reflections: “Let the ship reflections merge and pbr replaces or fixes it if needed”. Where what was built differs from what was first written, its section says so.

## What is wrong today

The map’s light is `universe/scene.js`’s `lights()` and the space environment (`universe/spaceEnvironment.js`), drawn by the house look (`lib/three/house.js`). Measured on main `157fa3ac`:

- **One ambient, the same from every side.** A key (`#fff8f0`, 2.35), a flat blue fill (0.36) and an `AmbientLight` (`#a9b6ea`, 0.31). A hull’s belly over a lit ocean world is lit as its back to black space. Nothing a world gives back reaches a ship.
- **Reflections of a made-up room.** `scene.environment` is a small scene (the sky’s glow on a sphere, one bright star sphere, a blue fill sphere) prefiltered once each time the key star changes. No world, station or capital ship is ever in a reflection.
- **No shadow and no occlusion in space.** The Falcon’s dish, cockpit and mandibles cast nothing on its hull. The creases between its plates are lit as the open hull. No ship’s model carries an occlusion map.
- **Materials that make up for the room.** Paint at metalness 0.1 (Battlefront’s painted objects are 0), metal at 0.65, and `envMapIntensity` 1.3 to lift a dim environment.

three r186 already shades as Battlefront does: GGX, the height-correlated Smith term, a DFG table with multiple-scattering compensation, Lagarde’s specular occlusion and a five-tap Vogel PCF. Battlefront’s lead is in what goes into the shading: light from the world, reflections of what is near, occlusion and shadow. That is where this design works.

## What Battlefront does, and what is taken

Read in `bf2-web` (the port, `WebPort/runtime/render-shaders.js`) and the engine’s shaders:

| Battlefront | where | here |
| --- | --- | --- |
| Disney diffuse, energy renormalised; F90 from F0 (`saturate(50·dot(f0, 0.33))`) | `Material.hlsl`; `render-shaders.js:26-80` | taken (E) |
| Multi-bounce AO (Jimenez’s fit) and specular occlusion (Lagarde) | `CommonLighting.hlsl:340-364` | taken (D) |
| Dynamic objects lit by SH probes from Enlighten | the engine’s GI | taken as one SH probe at the ship (A); Enlighten itself is not |
| Local reflection probes, one face a frame (`LocalIBLMaxFaceCapture 1`), 256², 32 samples | `play-quality-presets.json:853`; `ImageBasedLighting.hlsl:1191-1376` | taken (B) |
| Cascaded shadows by quality (608 to 2048) | the presets | one fitted map round the ship (C) |
| HBAO, stochastic Hi-Z SSR, TAA | the presets | not taken: rays leave into black space, and they cost the most |

## The design

Each part is weighted by a uniform or a flag, so 0 is today, and each part lands on its own.

### A. Light from the world (global illumination)

An L2 spherical-harmonic `LightProbe` takes the `AmbientLight`’s light. The `AmbientLight` stays as a value, hidden, its colour and intensity the probe’s mean: the house look and the crash’s smoke (#1969) read it. The probe holds two things.

- **The sky**, its glow picture projected once per key star. It is scaled per channel so its average is today’s ambient: the same level, now with a direction.
- **Planetshine.** The nearest worlds’ lit side, integrated over the cap of each that the ship sees: its map’s mean colour, the key’s light on it and Lambert. This is exact at any distance, crescent and terminator included. Low over a lit ocean the belly turns blue-green; far out it fades as the world shrinks.

A soft window on bands 1 and 2 keeps every face above black. The house look’s shade is tinted by the probe toward each face. The maths is pure and tested (`lib/three/light/spaceSH.js`), about 0.1 ms on the CPU when the nearest world or the key changes, and nothing measurable on the GPU.

### B. Reflections of what is near

One probe flies with you: the scene round the ship (the ship hidden) drawn one cube face a frame, as Battlefront does, and prefiltered when the six are in. Worlds, stations and capital ships come into the paint and glass.

As built, it is the sky colour session’s (`universe/skyReflect.js`, #1972): it draws the whole scene, the sky and the near worlds both, and the environment is made again from it under the star’s glint and the fill. There is one probe, not two. The space light steps it:

- inside the relative draw, just after the frame is drawn, so the cube is placed in the camera-relative frame the frame was drawn in;
- with the world’s matrices and the shadow map as they were drawn: neither is worked out again for a face (`drawn`);
- with the ship, its flames, the dust and the camera left out;
- paused at the pace’s first step, the last environment kept.

In the preview the probe moved no view’s average brightness by even half a percent: on rough paint it barely shows. Its value is on the glass (roughness 0.06) and bare metal near a world or a station. It runs at 256² every 3 s on high and ultra and at 128² every 6 s on mid (`SKY_REFLECT`), one prefilter a capture; low keeps today’s environment.

### C. The ship’s own shadow

The key casts a shadow from the ship you fly only: an orthographic box fitted round its bounding sphere along the key, every frame. It is not snapped to whole texels: the box moves with the ship, the one thing in it, so its texels stay on the hull and nothing crawls. Five taps with a radius. The map is turned on at start for the tier and never toggled, since a toggle recompiles every material; the shadow’s own intensity turns it off.

Worlds shadowing the ship are the first-person session’s (`worldShadow.js`, `keyShade.js`: the key dimmed and tinted at the ship). They are analytic, so this map is the only shadow map on the map.

### D. Occlusion baked into the models

`scripts/bake-ao.mjs` (`@gltf-transform`, already a dependency) traces each model’s vertices offline and writes a `_AO` attribute into its GLB (one byte a vertex). The bake uses:

- rays over the cosine hemisphere, 64 a vertex;
- a reach of 5 % of the model’s length;
- **back faces let through.** A corner under a plate laid on the hull is hidden, not dark.

Without that last rule half the Falcon’s corners read fully dark: its hull is a low-poly shell with detail plates laid over it. With it, the hull’s area-weighted occlusion is 0.77 and the plates’ 0.56 (0.57 and 0.41 without).

The shader uses it three ways:

- Jimenez’s multi-bounce fit on indirect diffuse.
- Lagarde’s specular occlusion on reflections.
- The same on the house look’s shade.

Occlusion only takes light away, so the ambient is raised by the model’s mean occlusion, capped at 1.35. The Falcon’s mean is 0.72 after the multi-bounce fit, so it takes the cap. With occlusion alone the close view is 74.6 against today’s 71.3: open panels a little brighter, creases darker.

### E. The finish

- Burley’s diffuse and Battlefront’s F90 in the direct light. Burley’s shape is kept at Lambert’s level, without Frostbite’s renormalisation (1/1.51 at full roughness). The house look was tuned on Lambert, and the renormalisation took 4 % off the close view.
- Paint at metalness 0, as the sky colour session has already set in `SHIP_PROFILE`.
- Bare metal stays at 0.65 until it is judged on the owner’s machine: in software GL the difference was within the noise.
- `envMapIntensity` stays: under three r186 a material lit by `scene.environment` takes `scene.environmentIntensity`, not its own, so `SHIP_PROFILE`’s 1.3 never reaches the map.

Each value is judged on the preview against today, not taken on trust.

### F. Engine and blast light

A fixed pool of point lights for the hero’s engines, shots and blasts: 0, 2, 4 and 4 by tier. The count is constant for a session, because a changing count recompiles. Each light fades out by its size on screen, as Battlefront does.

## The shared pieces

What every session’s lighting should use rather than invent. Each is reviewed in the sessions’ drafts as they are pushed.

| piece | one home | whose version |
| --- | --- | --- |
| a live reflection probe | `universe/skyReflect.js` | the sky colour session’s (#1972), stepped by B |
| the map’s environment | `universe/spaceEnvironment.js` | this design; an inside (a hangar, a cockpit) keeps its own on its own scene, never `scene.environment` |
| materials and textures | `lib/three/gltf.js`’s `SHIP_PROFILE` | one profile: paint 0, metal by map, anisotropy by tier |
| exposure and tone map | `universe/post.js` with `lib/three/exposure.js` | today’s; no second tone map on the map |
| shadows | this design’s one fitted map, plus `worldShadow.js`’s analytic shade | the first-person session owns `lights()` and the world shade; C lives beside them |
| pure light maths | `lib/three/light/` (SH, multi-bounce, star occlusion) | this design, tested there |
| a box-projected probe for an inside | `lib/three/light/boxReflect.js`, moved there from `cockpit/liveProbe.js` by this design after #1971 merged | the intro session’s (Battlefront’s box projection), a face a frame; the hangar’s inside to use it |

`scene.js`’s `lights()` was the first-person session’s while its map relight was open (#1969). As built, the space light changes nothing in it: it is called after it and the dock’s lights, and reads what they set.

## Quality

| tier | A | B | C | D | E | F |
| --- | --- | --- | --- | --- | --- | --- |
| low | sky only | none (today’s environment) | none | on | on | 0 |
| mid | sky and worlds | 128², a face a frame every 6 s | 1024² | on | on | 2 |
| high, ultra | sky and worlds | 256², a face a frame every 3 s | 2048² | on | on | 4 |

When the pace drops, the probe’s captures go first, then the shadow’s size, then the lights. Every cost is an estimate until `scripts/perf-probe.mjs universeStress` measures it on the owner’s machine. This container draws in software and cannot time a GPU.

Phones use the Classic site, and nothing here reaches them. Tablets run low or mid, with touch tested on a supported tablet.

## Tested and checked

- **Unit tests.**
  - The SH projection: a uniform sky gives only the first coefficient.
  - Planetshine against a brute-force integral.
  - The window never below zero.
  - The bake: a lone sphere is fully open; under a plate it is 0.1 on top and fully open underneath; the back-face rule holds.
  - The multi-bounce fit’s values.
- **The preview.** `scripts/preview/space-light.html`: four views (low over an ocean world, dusk, deep space, close up) and each part on its own. A view’s average brightness stays within 4 % of today’s; the shadow is most of what it takes. Measured at 1280 × 720 on `157fa3ac` (lit pixels, 0 to 255):

  | view | today | proposed |
  | --- | --- | --- |
  | close | 71.3 | 68.5 |
  | low over an ocean world | 60.5 | 62.1 |
  | dusk | 48.3 | 48.2 |
  | deep space | 59.2 | 57.0 |
- **Proofs.** The maths is stated and proved in `proofs/Proofs/SpaceLight.lean` (`docs/health/RULES.md`): the window keeps light from one way at or above black on every face; the lift keeps the ambient’s area-weighted average (a model’s mean above 1/1.35) and never brightens a model; the multi-bounce fit is inside [0, 1.0001] before its clamp; and the pool’s fade is inside [0, 1] and never falls as a light grows. The star’s seen share is the first-person session’s (`keyShade.js`). The box projection’s ray to the wall and its fades are proved there too, since `boxReflect.js` moved into `lib/three/light/` after #1971.
- **Pace.** `universeStress` before and after on the owner’s machine, each tier within its frame.

## Not in scope

- Screen-space reflections, HBAO and TAA: what they add in space is small for what they cost.
- Enlighten and baked light maps.
- The cockpit’s and the hangar’s insides, whose sessions light them. Their environments stay local to their own scenes.
- `bf2-web`, which is only read.
