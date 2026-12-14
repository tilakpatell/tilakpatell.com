# Hand-off: the map’s light

A lane of the universe map (`src/components/universe/`) and of the shared light folder (`src/lib/three/light/`): how space itself is lit, past the ship’s own light. The ship’s light is whole (a probe of the sky and the worlds round it, live reflections, its own shadow, baked occlusion, a world’s shadow on the key, a lens’s bloom), and since 2026-12-13 a star’s glare is seen in the dust: it spills past whatever stands in front of the star, by how much dust is round you. That is a quiet change: the home sun is so big on the frame that anything stronger was fog. Everything else below is what shipped space games do and the map does not yet, ranked by [the research](../research/2026-12-13-how-space-games-light-space.md). The light folder’s ship half has an owner of its own while its pull requests are open (the rocks’ shade, the worn iron’s reflections): read the open pull requests before changing `finish.js` or `rockNodes.js`.

## The designs

- `../research/2026-12-13-how-space-games-light-space.md`: what EVE, Star Citizen, SpaceEngine, Everspace 2, Homeworld 3 and the engines’ papers do, set against the map as it was, and the order to take it in.
- `../decisions/2026-12-13-a-stars-light-is-seen-in-the-dust.md`: why the shafts are the star’s seen disc smeared outward and weighed by the dust looked through, the two ways that were built first and read as fog, and why they go by the dust.
- `../research/2026-12-13-high-definition-audit.md`: the whole site’s look audited the same day, cut into lanes; two of them (the home worlds’ air, the home stations as models) are this lane’s neighbours.
- `specs/2026-12-11-space-light-design.md`: the ship’s light (the probe, the finish, the shadow, the pool), which this lane builds on and does not change.
- `../decisions/2026-12-12-a-ship-in-space-takes-the-light-round-it.md`: the rule the ship’s light keeps.
- `evidence/dust-light/README.md`: the shafts off and on at three poses, with their numbers.
- `evidence/ring-shadow/README.md`: the home map’s ringed worlds and their rings, each in the other’s shadow, with and without.
- `evidence/dust-phase/README.md`: the dust and the rings by the phase, before and after, and a generated star’s flare and shafts.
- `../research/2026-12-14-what-a-browser-can-trace.md`: what a browser can ray trace in 2026 (no hardware ray tracing: the depth buffer, analytic shapes, a tree in a texture), what the site traces and where, and the order to trace more.
- `../decisions/2026-12-14-light-is-traced-against-the-worlds-as-spheres.md`: why the worlds as spheres first, in the finish, before the screen’s rays and a tree.
- `../decisions/2026-12-14-every-level-traces-the-worlds.md`: why every level traces, a weaker one against fewer worlds.
- `evidence/traced-light/README.md`: the traced light off and on at five poses, with their numbers.

## Landed

What has landed here is recorded in [`landed/universe.md`](landed/universe.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- **The shafts on a real chip, and a small star.** They have been seen in software GL only, where a frame time means nothing: time the pass at `high` and `ultra` on the owner’s machine and on a supported tablet, and set `SHAFTS.taps` and `SHAFTS.scale` by it; then `DUST.strength` and `DUST.clear` by the owner’s eye. The rule is at its best where a star is small on the frame and things cross it (a far star through a rock field): no pose of the home system has that, since its sun is so big. Look at it by a deep-space star (`deep.js`’s stars are in `starOf`) and add the pose.
- **A world’s shadow on the worlds and the belt.** Each lit thing the finish teaches now works out its own eclipse (`lib/three/light/traced.js`, [the decision](../decisions/2026-12-14-light-is-traced-against-the-worlds-as-spheres.md)); what draws in a shader of its own does not: a moon in a planet’s shadow (`lib/three/bodyLight.js`, `planets.js`) and the belt’s instanced rocks (`belt.js`, `beltNodes.js`). Give each the same `slEclipse` (the GLSL is `TRACE_PARS`, the uniforms `TRACED`) and its node twin. `bodyLight.js` has a hook point for it, `BODY_SHADE`: a hook before bodyLight’s that defines `bodyShade( toSun )` has the star’s light times what it gives (the ring’s shadow, `lib/three/ringShadow.js`, is the first).
- **The screen’s rays on the map: SSR and contact shadows.** The map’s HDR target has a depth texture and no normals. Write the view normals beside the colour (a second target on the same pass) or rebuild them from the depth, then march the depth along a hull’s reflected ray (falling back to the probe and to `slTraced`’s worlds where it leaves the screen, roughness-blurred, faded at the edges) and toward the key a few texels for contact shadows where hull meets hull. A pass of `post.js`, High and Ultra, its taps and scale in one table; [the research](../research/2026-12-14-what-a-browser-can-trace.md)’s item 4.
- **The traced light on a real chip.** Seen in software GL only: time every level (Low and a supported tablet at one world, Mid at two, High and Ultra at three: `TRACE.tier`) with and without it (`__universeDebug.light.parts({ trace })`) on the owner’s machine with `scripts/perf-probe.mjs`, and set `TRACE.casters` and `TRACE.rough` by it. Look too at a pose where a station stands in a moon’s shadow: none of the fixed poses has one.
- **A hull against itself, traced.** A hero ship’s self-reflection and self-shadow against a tree of its own triangles (`three-mesh-bvh`), on Ultra, behind its stack page and a decision; only once the two above are in and timed.
- **Invincible’s rocks in its shadows.** Its ring and ground now shade each other (`lib/three/ringShadow.js`), but its instanced debris rocks cast nothing and take no shadow. `planetOnRing` handles instancing, so the rocks could take the planet’s shadow if `planets.js` handed `installRingShadows` their mesh.
- **The stars’ look on a real chip.** The home sun, the hand-made deep-space stars, a generated system’s star and the Falcon’s and X-wing’s suns were set in software GL ([the decision](../decisions/2026-12-13-a-star-is-lit-as-a-lens-sees-it.md), which names each number): judge them on the owner’s machine. The bloom’s glare still has a threshold; without one (Jimenez’s way) the coronas could go, but every engine and bolt changes with it. The galaxy’s suns (`galaxy/`) and the RV’s sky sun were not looked at.
- **The star as a disc.** Generated planets now use the star’s apparent radius in the High and Ultra classic orbital shaders. Stations and authored worlds still take it as a point. From the home stations the sun is some 45° across: widen the lobe by the star’s angular size (Frostbite’s course notes, §4.6), and soften the terminator on worlds close to a star by the same angle.
- **Specular shimmer on small ships.** Widen roughness by the normal’s screen-space rate of turn (Tokuyoshi and Kaplanyan) in the finish, so far ships’ glints stop crawling; MSAA does not touch it.
- **The air by its own star.** `planets.js` makes each world’s shell with no sun’s colour, so every world’s air is lit the one warm white whatever its star. The home worlds’ air is being made again in the high-definition audit’s lane (“the home worlds’ air and faces”, `../research/2026-12-13-high-definition-audit.md`): once that has landed, give the shell the star’s colour and the world’s share of it (`lighting.js` has both), if it has not.
- **The home worlds’ rings, and the galaxy’s dust, by the phase.** `src/lib/three/phase.js`’s lobe now lights the flight dust, generated rings, a belt’s dust and the hand-made deep-space rings. Still flat or lit only as surfaces: the home map’s ringed worlds in `planets.js` (a `MeshStandardMaterial` ring and a `MeshBasicMaterial` dust disc) and the galaxy’s flight dust (`galaxy/scene.js` calls `createDust` and gives it no star). Also judge `PHASE`’s `g` and weights on a real chip. One idea for later, from PBR’s review: the opposition surge, a small negative-`g` lobe on a ring’s thick parts seen from its lit face, so a ring brightens with the star straight behind you.
- **A station’s own shadow.** The audit’s lane “the home stations as models” gives the home stations baked occlusion. What that leaves is a station’s shadow on itself (a spoke’s on the ring): a map of its own, drawn once, since it does not turn against its star; and `lightPool.js` carrying the stations as it carries the ship.
- **Exposure by what is on the frame.** The exposure is worked out from where you are; a metered one (a small histogram of the frame, a percentile window) would hold a bright limb and a dark side alike. Only if the analytic one is seen to fail.

## Checks

- `npx vitest run src/lib/three/light src/components/universe/dustLight.test.js src/components/universe/spaceLight.test.js`: the shafts’, the dust’s and the trace’s rules.
- `node scripts/traced-light-shots.mjs --quality high --poses falcon-sun,belt,station,middleearth-limb,middleearth-night`: each pose with the trace off and on; fails on a page error or a shader that does not compile.
- `cd proofs && lake build`: `Proofs/Shafts.lean` and `Proofs/Traced.lean` with the rest, ending “Build completed successfully” with no warning.
- `node scripts/dust-light-shots.mjs --quality high --full`: each pose with the shafts off, on and at a belt’s strength, side by side, the pace held at its whole picture; it fails on a page error or a shader that does not compile.
- `node scripts/universe-check.mjs --quality <tier> --poses falcon-sun,belt,station --level 0`: the map still draws at every level of detail, with its draw calls. Without `--level 0` a chip that draws in software calibrates to the pace’s last step, where much of the light (and all of the shafts) is off: a picture taken so is not the map’s.

## The owner’s rules

- 2026-12-14 (relayed by the photoreal push’s coordinator): “Give low everything too just make it work. for low and weak systems u need to make it work just increase performance or lower draw distance etc”.
- 2026-12-14: “Add proper ray tracing and lighting detection. … add proper reflection and lighting.”
- 2026-12-13: “research games and engines and make the best possible lighting we can in the universe”.
- 2026-12-11: “improve the physically based rendering (PBR), global illumination, and real-time reflections … Make the lighting very fast but also very good”.
