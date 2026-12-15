# The galaxy and a slow tablet still fetch after the reveal

Two cases still fetch after the veil lifts, measured with `scripts/reveal-check.mjs` ([the proof](../../evidence/loader-reveal/README.md)):

- **The Star Wars galaxy** (`/galaxy/tatooine`): its creature props (purrgil, ray, skitter, jelly, grazer) and a Luke voice line still come in its first seconds, 2 in the first 5 s. Its prepare (`galaxy/GalaxyView.jsx`, `shareSteps`) wants the same start-ahead as the map's (`universe/startAhead.js`).
- **A tablet on a 9 Mbit/s line**: the start-ahead hits its 45 s limit, and the 2K hull set, the props and most fleet hulls land after the reveal. Order the start-ahead's fetches by what the first view shows (station and sky first, hulls of kinds not near last), or give the pool's slots to them ahead of the far sky's plates.

The cataclysm rocks (`chunk`, `shard`, `slab`) are left to the attack sight on purpose.
