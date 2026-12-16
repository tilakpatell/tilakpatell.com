# Low draws the Universe's props, stations' contact shading and the stone's relief

**Low draws the Universe's props, stations' contact shading and the stone's relief** (2026-12-15, `claude/low-draws-ultra-cheaper`). The owner asked the same day for Low to look good and run smoothly, under his rule that every level draws Ultra's picture, made cheaper, never with something left out (2026-12-14). Three things the map's Low left out, each made cheap rather than gone:

- `meshyProps.js`: the low tier drew only the stand-ins built in code for the cargo, a crash's torn hull, the meteors, the asteroid fields, the mines, the creatures and the wrecks, and fetched no model. It now fetches each when a mesh asks for it, as mid and up do. Mid and up also warm what an event brings ahead of it; Low does no warming. The 28 models are 6.9 MB together, most under 500 KB. `crashBits.js`'s `prime` fetches a crash's chunks on every tier.
- `stationFinish.js`: `bakeStationAO`, the stations' contact shading, baked once off the page's thread and drawn from a vertex attribute, was skipped on the low tier. It now runs on every tier.
- `cataclysm/glow.js`: the stone's finer relief had its strength at 0 on the low tier. Its derivatives are taken whatever the strength, so leaving it out saved nothing. It is now 0.07 on every tier.

Tested first: `meshyProps.test.js` (the low tier gets the model, one fetch, nothing warmed ahead) and `glow.test.js` (the low tier's stone has its relief). No picture yet: a Low-against-Ultra set from the owner's desktop is asked for and not waited on.
