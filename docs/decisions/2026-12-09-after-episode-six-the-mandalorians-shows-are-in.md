# After Episode VI, The Book of Boba Fett, Skeleton Crew and The Mandalorian and Grogu are in, and the sequel trilogy’s names are out of everything the site ships

## Context

The owner’s standing rule was no sequel trilogy (Episodes VII to IX) anywhere in the Star Wars content, and after Episode VI only *The Mandalorian* and *Ahsoka*. The docks design ([its research](../research/2026-12-09-space-docks-and-far-space.md)) asked the owner about *The Book of Boba Fett*, *Skeleton Crew* and *The Mandalorian and Grogu*, whose ports (the Sanctuary in Mos Espa, Port Borgo) suit the docks. The same research found the rule already broken: the official galaxy map’s appendix (`src/data/galaxy/atlas.json`, StarWars.com’s) lists thirteen sequel-era systems, which `wilds.js` made into worlds you could fly to (Jakku, Exegol, Ahch-To and Hosnian Prime with stars and looks of their own); `market/trade.js` gave Jakku a port; `lib/three/surface/weather.js` gave Jakku sand and Crait snow; and a Rick line in the galaxy’s battles named the First Order, with its recording. The ban test (`galaxy/charted/index.test.js`) read only the charted worlds.

The owner, 2026-12-09: “Skeleton Crew is fine and Book of Boba Fett Mandalorain and grogu is fine too.”

## Decision

After Episode VI, *The Mandalorian*, *Ahsoka*, *The Book of Boba Fett*, *Skeleton Crew* and *The Mandalorian and Grogu* are in. Nothing of Episodes VII to IX, no figure, place or name, anywhere the site is built from or serves: `src/components/galaxy/sequel.js` lists them, and `sequel.test.js` reads every text file under `src/` and `public/` for them. The atlas keeps the thirteen systems as empty slots, their names left out, so no other system’s id or place moves.

## Consequences

- Thirteen of the atlas’s systems are gone from the galaxy map, and the sector named for one of them; every other system keeps its id (`w-<square>-<n>`) and its place, so nothing saved points somewhere else.
- The Rick line is rewritten and its recording removed (`npm run voices:tidy`); the new line is unvoiced until the voices job makes it.
- The 2017 game’s own data (`src/data/bf2017/`, its asset paths) is left out of the scan: its levels and strings name sequel places, and its own filters (`lib/bf2017/strings.js`) keep them off the screen.
- Names that are also ordinary words or others’ (Rey, Finn, Hux, the Resistance, Supremacy) are not in the site-wide scan, only in the tests that read Star Wars lines alone.

## Revisit when

The owner widens or narrows the list again, or a new show after Episode VI is asked about.
