# A star blowing up: the process, to scale, simulated

**Open, for the owner (asked 17 December; the work below goes on meanwhile):**

1. **What the planet vaporiser does to an ordinary sun.** The owner: “No supernova give it some lore and the ability rendered in Houdini”. The proposal: the beam overdrives the star’s core until its burning runs away, and the star throws off its whole outer envelope in hours, as a dying star does over tens of thousands of years. Left behind: the bared core (a white dwarf, about 100,000 K) inside an expanding glowing shell, a planetary nebula made in fast-forward (the Helix, the Ring), its light from the core’s ultraviolet. Working name: **the Sanchez Flash**. The name, the lore and any change to what the vaporiser does in the game wait for the owner’s yes; the shell is simulated now (planetary nebulae are this lane’s work anyway).
2. **Where the player watches from**: inside the system with the beam, or from a safe distance outside it. Both are shot, so the owner chooses from real frames.

## Intent

The owner, 17 December: “the general process and animation of the stars blowing up perfect it and make it really good”, and of its sizes: “Make it to scale and fit then along with the other stuff”. Today a star blows two ways, both drawn, neither true: `universe/supernova.js` (far events: a flash with spikes and a lens streak, a disc for a shell) and `cataclysm/novae.js` (the vaporiser’s: a sphere wrapped in a painted plasma, a remnant picture). This replaces how they look with the real event, simulated in Houdini, at the map’s own sizes, in the real order, at a stated rate.

**Goals:** a giant star’s supernova that follows the real timeline stage by stage; a vaporised ordinary sun’s envelope thrown off as a shell; light before gas everywhere; every size from the map’s own functions; the same picture on every level.

**Non-goals:** changing the vaporiser’s rules or numbers (the planet-powers lane’s), the exposure and the last pass (shared), the star’s own surface (the stars builder’s).

**Anti-goals** (a failure even if it works): painted rays, rings, halos, lens streaks or sprites (the owner’s rulings of 13 and 14 December); detail from noise laid on a smooth shape; a size tuned to look right; a blast that does not contain the system it destroyed; gas that reaches a world before its light does.

## The real timeline (a red supergiant’s core collapse, Type II-P)

| stage | real time | what an eye near it sees | source |
| --- | --- | --- | --- |
| the star before | to collapse, and a day after | a red supergiant, 500 to 1,000 solar radii, about 3,500 K; the shock crosses the envelope unseen in about a day (5×10^13 cm at 5×10^8 cm/s) | Joyce et al. 2020; computed |
| breakout | about 1 day in; 3 to 6 h over the whole star, 1 to 2 h at a spot | the surface flashes at about 10^5 K, in patches first | [Goldberg, Jiang & Bildsten 2022](https://arxiv.org/abs/2206.04134) |
| fireball | days 1 to ~7 | the photosphere runs out at ~10,000 km/s (outer layers to 30,000), cooling from ~30,000 K to its plateau | [Faran et al. 2014](https://arxiv.org/abs/1404.0378); [Dessart & Hillier 2011](https://arxiv.org/abs/1008.3238) |
| plateau | days ~7 to ~110 | steady at about 10^8.5 Suns, ~5,500 to 6,000 K, its gas slowing as t^−0.5, radius about 100 AU | the same; [Pejcha & Prieto 2015](https://arxiv.org/abs/1409.2500) |
| drop and tail | days ~110 to ~130, then years | 2 to 3 magnitudes down in two weeks, then cobalt-56’s tail (half-life 77.2 d); the ejecta go see-through and shine in lines | [Szalai et al. 2019](https://arxiv.org/abs/1905.03084) |
| young remnant | years to a few hundred years | the ejecta in knots and fingers where they ram the gas they sweep up; Cassiopeia A at ~340 years, its bright shell ~10 to 13 ly across and its forward shock ~5 to 8 ly in radius, knots at 4,000 to 14,000 km/s | [Thorstensen et al. 2001](https://arxiv.org/abs/astro-ph/0104188); [Fesen et al. 2006](https://arxiv.org/abs/astro-ph/0603371) |
| Sedov–Taylor | a few hundred to ~20,000 years | the blast wave hot and faint, slowing as t^0.4 | [Reynolds, lecture notes](https://www.astro.umd.edu/~richard/ASTR680/A680_SNR_2019_lec2.pdf) |
| radiative | 10^4 to 5×10^5 years | the thin threaded shell: the Veil (~120 ly, 10,000 to 20,000 years) | the same |

Light reaches 1 AU in 8.3 minutes; the gas at 10,000 km/s takes 4.2 hours an AU, from the star’s own surface (3.7 AU for 800 solar radii). A world at 30 AU is lit 3.6 hours after breakout and struck about 4.6 days after it (`src/lib/space/blast.js`’s `reaches`).

## Sizes: the map’s own laws, joined

Sizes of things are true on `MAP_METRE`; distances are compressed, inside a system by its layout’s law and between systems by `betweenSystems(lightYears)` ([the size audit](../evidence/real-galaxy/2026-12-16-size-audit.md), `docs/health/SCALE.md`). A blast’s front is a distance from its star, so:

**The join** (proposed here, agreed by the manager on 17 December; the lane that owns the map's rulers is told). Two ends are fixed:
- **inside the system**, the gas meets each world when it truly does: at the real radius of a world's real orbit, the drawn front is at that world's drawn orbit (`orbitOf` at home, the generator's layout elsewhere);
- **at the nearest neighbour star**, D light-years away, the drawn front is at `betweenSystems(D)`, and past it keeps to that law.

Between them, one curve: with x = ln(real radius in AU) and y = ln(drawn radius), y is the monotone cubic (Fritsch and Carlson 1980) through every knot (the star's surface, each world, the neighbour), its slope 1 at the star's surface (the front is drawn straight from the centre inside it) and the law's own slope at the neighbour. It always grows, with no step and no kink, so on the log clock it never pauses. A neighbour drawn inside the system's own edge cannot be joined and is refused. `src/lib/space/blast.js`'s `frontOnMap(km, knots, beyond, neighbourLy)`, tested.

- **a star with no worlds** (the far supernovae’s sites): the edge is the star’s own drawn radius (the builder’s call).
- **the star before** is the star as the map draws it, by its own radius (and the stars builder’s surface once that is on).

Every number is read from those functions at run time, never typed in, so if the map’s laws change, the blast follows. The computed table for a red supergiant on today’s rulers is in the evidence folder; where the laws disagree (the system’s star and its orbits already differ 4.2× at a supergiant’s surface; inside a system an AU is 150,000 units at home and between systems a light-year is 2,180) it is written down there.

## The rate it is shown at

A log clock: each tenfold of real time gets about the same screen time, so the order and the proportions inside a stage are true. About 80 seconds, then the remnant stays (and goes on ageing at the map’s own pace).

| stage | real | on screen |
| --- | --- | --- |
| the star before | 1 day | 6 s |
| breakout | 3 to 6 h | 3 s |
| fireball | ~1 week | 8 s |
| plateau | ~100 days | 10 s |
| drop, tail, going see-through | to 2 years | 10 s |
| young remnant | 2 to 300 years | 20 s |
| old remnant | 300 to 15,000 years | 25 s, then held |

## What is simulated, and what is light

**Simulated in Houdini, baked ahead:**
- **the ejecta**: a sheet of thrown-out gas, clumpy from the start (the explosion is not round), slowed by the gas it sweeps up; the denser parts slow less and run ahead as fingers (Rayleigh–Taylor), the thinner ones fall behind. Frames kept through the young remnant.
- **the blast wave into the clumpy medium**: the remnant solve (`scripts/houdini/space/remnants/shell_solve.py`), its frames kept so the shell grows and buckles on screen as it did in the solve.
- **the vaporised sun’s envelope**: the same sheet thrown off at about 1,000 km/s into the star’s own old wind, lit by its bared core.

**Light, never a sprite:**
- the photosphere is a sphere at its temperature and brightness by the light curve above, its colour the black body’s at that temperature;
- its light falls on worlds, ships and gas by the inverse square, from the moment the light reaches them; the exposure answers to it (the shared last pass: what is needed goes to the manager first);
- the gas glows by its own physics: the fireball by temperature, the ejecta and the shell in their lines ([O III], H-alpha, [S II]) by shock speed (`remnant.js`’s `REMNANT_LINES`).

## The exposure: handed over, not measured (agreed 17 December)

The blast knows its light at every moment (`blast.js`'s `lightAt`) and the camera's distance from it, so it hands the exposure over, only while a blast runs and only behind `?blast=solved`; nothing is metered from the frame, so no other picture changes. The span it needs: the star before at about 9×10^4 Suns, the breakout at about 8×10^10, the plateau at about 5×10^8; a world at 30 AU gets 100, then about 10^8, then 5×10^5 times the Sun's light on Earth (about 26 stops above a sunlit face at the flash, 19 on the plateau).

How the map's picture takes it today: the universe's last pass does not read `renderer.toneMappingExposure`; it has its own exposure (`post.js`'s `uExposure`, set each frame by `post.exposure(k)`), which `scene.js` sets from `meteredExposure` (`lib/three/filmTone.js`). That meter already follows the key light down, and `lighting.js` already takes a burning nova as one more star (`lightAt(point, { nova })`). Its limits are the gap: it stops down at most 10 stops (`METER.down`), at 4 stops a second. So **no change in `post.js`**; two in `scene.js` (asked of the manager, since the file is shared):
1. the `nova` handed to `lighting.js`'s `lightAt` comes from the blast while one runs: its place, its black-body colour and its strength, the flux at the camera from `lightAt`'s luminance over the distance squared, in the key's own unit (`KEY_FULL` is a sunlit face);
2. at the `meteredExposure` call, while a blast runs, the blast's meter: `{ ...METER, down: 30, fall: 12 }` (down 30 stops; at 12 stops a second the breakout's 26 stops take about two of its three shown seconds, so the flash whites the frame for a moment and the eye then sees the fireball, as an eye would).
The glare is the pass's own on the energy that is there, never a sprite.

## Parts

- `src/lib/space/blast.js` (written, tested): the pure maths: the log clock (`realAt`, `shownAt`, `stageAt`), the light curve and the photosphere it leaves (`lightAt`), the blast wave’s real radius (`frontKm`), the flash’s front (`lightKm`), when each reaches a world (`reaches`), and the join onto a system’s drawn orbits and the law between systems (`frontOnMap`).
- The drawing (the photosphere, the ejecta and shell sheets as geometry images over time, as `nebula/remnant.js` draws one), beside the remnant’s.
- `scripts/houdini/space/remnants/`: the ejecta solve and the shell solve with kept frames, and the export of frames.
- A switch, off by default, `?blast=solved`, so the far supernovae and the vaporiser’s blasts draw this in place of today’s; the hooks in `supernova.js` and `cataclysm/` are agreed through the manager with their lanes.

## Viewpoints, and how it is judged

Two fixed cameras for each kind of blast: inside the system (a world at 5 AU’s drawn orbit, looking at the star) and outside it (past the outermost world, the whole system in view). Frames at 3840 × 2160 Ultra on the 5090 for each stage, beside telescope pictures at the same scale: SN 1987A’s ring and ejecta, Cassiopeia A, the Crab, the Veil; the Helix and the Ring for the vaporised sun.

## Left to the builder

The ejecta solve’s method (thin sheet or volume), its resolution, the number of frames kept, how frames are blended in time, and how a stage’s light is fed to the scene’s lights, each measured and written down.
