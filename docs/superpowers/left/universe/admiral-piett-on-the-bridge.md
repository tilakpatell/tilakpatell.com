# Admiral Piett on the bridge

2026-12-16, `src/runtime/imperial/deckCrew.js` and `deckPerson.js`’s `BODY_OF`. Two bodies for Piett stand ready. **(b), the generated admiral, is the one drawn** from 2026-12-16: the orchestrator’s decision under the owner’s word that day (“sotp asking me just accept and approve all”), not a choice he made himself, and his to overturn (one line of `deckPerson.js`’s `BODY_OF`).

- **(a) the game’s own officer** (`kind: 'officer'`, `known: 'piett'`): its white uniform tinted to a fleet officer’s olive-grey on his own copies of its materials (`UNIFORM`, `OLIVE_GREY`), scaled to 1.73 m (`scaleFor`). He wears the game’s own small red badge; his head reads dark and his face is not seen under the cap. Kept ready, not drawn.
- **(b) the generated admiral** (`kind: 'admiral'`, `public/models/gen3d/crew-admiral-piett{.ultra,.hq,,.lo}.glb`, credited in `public/games/credits.json`): made with Meshy for the site, rigged by Meshy at 1.73 m, seated on the game’s skeleton by `scripts/guest-rig.mjs` (with the row `{ "who": "piett", "host": "han", "bodies": { "piett": "lab/assets/guests-src/piett.glb" }, "grip": [0.087, 0.033, 0.031], "source": "game" }`; the row is not kept in `scripts/guests.json`, whose test reads every row’s rigged body from `public/models/guests/` and whose raw file here is `lab/assets/guests-src/piett.glb`, which git ignores), cut to four levels by `scripts/gen3d/web.mjs` (120k, 48k, 24k and 7.8k triangles; the low cut was remade from the Ultra cut on 2026-12-16, the first having landed on its 8,000 budget exactly, which the asset test refuses). The game’s own clips move him as they are: his hips stand at 0.940 m against the game’s man’s 0.936. A face, a double-breasted tunic, the plaque of two rows of six, red over blue.

The picture of both beside Vader (2.02 m): `docs/superpowers/evidence/destroyer-decks-alive/piett-lineup-wide.jpg` and `piett-lineup-close.jpg` (High, software GL, the tour’s HUD over them; left to right: (a), (b), a passing watch officer in white, Vader at rest in his rig’s bind pose).

Left:

- If the owner keeps (b): the officer’s olive-grey path (`UNIFORM`, `uniform`) is taken out. (Piett is placed by the two people’s rules and hidden while he is walked: `landed/universe/2026-12-16-piett-stands-where-he-was-left.md`.)
- (b)’s maps: the raw body has one 8,192 px and two 4,096 px maps; the Ultra cut came out at 4,096 and 2,048. A recut of the Ultra file at the raw sizes if the desktop’s picture reads soft.
- `/deathstar/inside`’s pack (`src/components/deathstar/inside/pack.js`) must name `/models/gen3d/crew-admiral-piett*.glb` once main’s pack is merged here (`node scripts/pack-check.mjs`).
- His recorded lines (`public/audio/voiced/piett/`) are not yet spoken on the decks, and he is not yet someone to be: both belong to the character switch.
