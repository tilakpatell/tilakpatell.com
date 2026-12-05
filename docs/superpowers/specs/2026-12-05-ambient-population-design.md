# Ambient population: the traffic comes and goes out of sight, and feels what happens

The owner asked for the universe’s bots and space travellers to be looked at against GTA V and VI and other games, how they think and how they spawn. The research is [`docs/research/2026-12-05-ambient-population-and-spawning.md`](../../research/2026-12-05-ambient-population-and-spawning.md). This is what was built on it.

## What it is not

- **Not a new traffic.** Lanes, groups, docking, convoys, flybys, the law’s patrols and the fight’s flee are as they were. Among the hand-made places with no camera given, the traffic flies exactly as `traffic.test.js`’s recorded runs say (`fixtures/traffic-core.json`, never rewritten).
- **Not a dependency.** One pure module in the AI toolkit.
- **Not anyone’s script.** A convoy, one in distress, one you see to, one in a black hole’s tide and the arrival’s column keep their time and their way.

## The toolkit: `src/lib/ai/population.js`

Pure, `{ x, y, z }` points, tested in `population.test.js`.

- `seen(at, radius, view)`: pixels across, 0 out of the view. The view is a cone round the frustum’s corners (generous: it errs toward seen). `unseen(..., { px = 2 })`: out of view or under `px`. `hideAlong(from, dir, [lo, hi], radius, view)`: the nearest distance back along a way in that is out of sight (a scan, then halved down to the edge).
- `SHOCK` and `createShocks()`: `shots` (reach 45, 3 s, fear 0.6, blocks 30), `blast` (70, 8 s, fear 1, blocks 50, leaves a `wreck`), `wreck` (40, 20 s, no fear, draws a look). Felt linearly less to the edge of its reach, held over the first part of its life and fading over the rest. A bigger blast reaches further (√size, 0.7 to 3 times). A new one of a kind near an old one keeps the old one fresh. At most sixteen at once.
- `temperament(rand)`: nerve (two draws averaged), curiosity, skill. `react(temper, felt, { civil })`: the armed hold; a civilian flees once the fear passes 0.15 + 0.6 × nerve, else gawks at a wreck if curiosity is over 0.4 (slowing by up to half), else holds.
- `dodge(off, at, from, run, dt, { reach, solids, most })`: an offset from the way, eased toward `reach × run` away from `from` and back to nothing, at most `most` a second, pushed out of any solid on the side it is on.
- `varied(list, weightOf, about, rand, { fade = 0.5 })`: a weighted pick, each kind thinned by `fade` for every one already about; one draw.

## The traffic on it (`src/components/universe/traffic.js`)

- `update(..., { camera, px })`: the scene passes its camera and the view’s height. The view is turned into the map’s own space (the map yaws under the camera).
- **Coming**: an everyday group whose run in starts in sight starts further back along it, up to `CROWD.farther` (2) runs, clear of planets; if nowhere in that is out of sight it fades in.
- **Going**: an everyday group at the end of its way at full size, still in sight, flies on, for `CROWD.linger` (12 s) at most, then shrinks away over `CROWD.gone` (1.2 s).
- **Shocks**: `shock(kind, at, size)`. A ship of the traffic shot down is a blast by itself; the scene makes every explosion (`burn`) a blast and every shot of yours a `shots`. Each everyday group has a temperament seeded by its number. Its civilians flee (faster, as from a fight, and veering up to `CROWD.veer`, 18 units, away from the shock, sidestepping at most `CROWD.aside`, half, of their speed, more for the skilled), or slow to look at a wreck. Running from a fight or from a pilot they fear, they veer from you.
- **Blocking**: an everyday civilian whose whole way (run in, lane, run out) passes where a shock blocks doesn’t come. Fighters still do.
- **Variety**: out among the generated systems, `varied` picks the kind (the hand-made places keep their recorded picks).
- For checking: `groups` gives each group’s `mode`, `veer`, `slow`, `over` and `runIn`; `shocks` lists what’s going on.

## Tests

`src/lib/ai/population.test.js` (the rules) and `src/components/universe/traffic.population.test.js`: with the camera, no everyday group starts three pixels or more across in view on a turned map (without it, 14 of 76 do); a watched group flies on 12 to 13.5 s past its end and goes at once when not watched; a blast sends a passing freighter off its way at no more than half its speed, never into a planet, and the veer eases back once shots are over; a ship shot down leaves a blast and a wreck; a convoy holds its way; and with a blast kept going where you are, no new civilian comes within 25 units (without it, one passes within one) while fighters still come.

## Next

Albuquerque’s street traffic and Invincible’s city traffic can take the same shocks and temperaments; the galaxy’s surface fauna and townsfolk could take `seen` for their spawning.
