# Admiral Piett on the bridge

2026-12-16, `src/runtime/imperial/deckCrew.js` and `bridge.js`’s `BRIDGE_CREW`. Two bodies for Piett stand ready, for the owner to choose between:

- **(a) the game’s own officer** (`kind: 'officer'`, `known: 'piett'`): its white uniform tinted to a fleet officer’s olive-grey on his own copies of its materials (`UNIFORM`, `OLIVE_GREY`), scaled to 1.73 m (`scaleFor`). He wears the game’s own small red badge; his head reads dark and his face is not seen under the cap. He is the one at the glass today.
- **(b) the generated admiral** (`kind: 'admiral'`, `public/models/gen3d/crew-admiral-piett{.ultra,.hq,,.lo}.glb`, credited in `public/games/credits.json`): made with Meshy for the site, rigged by Meshy at 1.73 m, seated on the game’s skeleton by `scripts/guest-rig.mjs` (his row in `scripts/guests.json`; the raw file is not in the repository, it is read from `lab/assets/guests-src/piett.glb`, which git ignores), cut to four levels by `scripts/gen3d/web.mjs` (120k, 48k, 24k and 8k triangles). The game’s own clips move him as they are: his hips stand at 0.940 m against the game’s man’s 0.936. A face, a double-breasted tunic, the plaque of two rows of six, red over blue.

The picture of both beside Vader (2.02 m): `docs/superpowers/evidence/destroyer-decks-alive/piett-lineup-wide.jpg` and `piett-lineup-close.jpg` (High, software GL, the tour’s HUD over them; left to right: (a), (b), a passing watch officer in white, Vader at rest in his rig’s bind pose).

Left:

- The owner’s choice; the other body is then taken out of `BODIES` or kept for the crew.
- (b)’s maps: the raw body has one 8,192 px and two 4,096 px maps; the Ultra cut came out at 4,096 and 2,048. A recut of the Ultra file at the raw sizes if the desktop’s picture reads soft.
- `/deathstar/inside`’s pack (`src/components/deathstar/inside/pack.js`) must name `/models/gen3d/crew-admiral-piett*.glb` once main’s pack is merged here (`node scripts/pack-check.mjs`).
- His recorded lines (`public/audio/voiced/piett/`) are not yet spoken on the decks, and he is not yet someone to be: both belong to the character switch.
