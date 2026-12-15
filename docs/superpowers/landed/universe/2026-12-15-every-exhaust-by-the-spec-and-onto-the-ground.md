# Every exhaust by the spec, and onto the ground

**Every exhaust by the spec, and onto the ground** (2026-12-15, `claude/exhaust-everywhere`; [the physics](../../../research/2026-12-15-exhaust.md), [the landing’s frames](../../evidence/exhaust/2026-12-15-landing.md)). The exhaust spec moved to `src/lib/flight/exhaustSpec.js`, where every world can read it.

**What reads it now:**

- the lit Imperial models (`lib/three/imperial.js`: their colours and turbulence);
- the galaxy’s fleets and the map’s traffic (`trafficKit.js`’s `flicker`);
- the Death Star trench’s X-wing;
- the hyperspace rides (`rideFlames.js`: the ship’s own colour, spool and turbulence, by its `kind` from `lib/jumpShip.js`);
- Rick’s cruiser’s sculpted jets on the Rick and Morty pages. They keep their drawn look but spool, flicker and light what is round them.

**Spool by true length.** Each ship’s spool now comes from its true length (`SHIPS[kind].metres`): a fighter’s spool times the cube root of its length over 12.5 m. A Star Destroyer’s engines come up in 2.3 s and die down in 4.0 s.

**The landing’s ground** (`landings/engineWash.js`, 7 tests). It is drawn at true scale (`foot.js`’s METRE) and on every level, with 64 to 512 motes of dust:

- The flame lights the ground as a point source does, in the ground’s own colour.
- Dust blows out radially within a few ship lengths: it billows and rises in air, and flies in flat sheets in vacuum.
- A scorch chars the ground by heat and time, and stays for the landing.

`footScene.js` burns the engines as a landing does (`burn`: most of the thrust coming down, all of it lifting off), and the map’s flame follows that burn.

`scripts/landing-shots.mjs` shoots a landing before and after the wash, on Low and on Ultra.

The tests that held the old timings went with them and were rewritten to the spool:

- `rideFlames.test.js`: the settled lengths, read after the spool;
- `cruiserPlasma.test.js`: the geometry case takes its thrust spooled.

Each has a new spool case beside it.
