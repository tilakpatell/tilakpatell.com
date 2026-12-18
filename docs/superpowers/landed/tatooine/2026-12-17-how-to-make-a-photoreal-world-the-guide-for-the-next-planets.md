# How to make a photoreal world: the guide for the next planets

**How to make a photoreal world: the guide for the next planets** (2026-12-17, `claude/world-guide`, #3429). Pages only, under `docs/worldmaking/`, written while Tatooine is made, so that another session or account can make a new planet with the same tools:

- `make-another-world.md`: the way in. Fifteen steps from choosing the world to its last picture, each with what to do, its page, what to take from Tatooine with its mark, what comes out and how it is judged good enough; what to open, copy and start on the first day; how the guide stays true, with a keeper for every page.
- `numbers-and-decisions.md` (54 KB): every number from q = d · p / f (p = 9.375 µm), the planet, the camera, twelve dated decisions, what fooled us, and the method again for another world.
- `assets/` (eight pages): every source with its licence checked on 17 December, every scan Tatooine took, picks for ice, sea and city worlds, how to choose and derive an asset, generated models, the game’s own files and rigs.
- `shared-between-worlds.md`: what each world takes as it is, with its own recipe, or new; measured from the bucket, the 2017 game shares 273 of its 3,680 meshes (7.4%) between its 17 levels, none of them ground, rock, plants or buildings.
- `houdini/` (thirteen pages): each kind of task in Houdini 22.0.508, with file and line, commands, times, memory and failures.
- `running-the-sessions.md` and `templates/`: the manager and its builders, the first day hour by hour, tokens (about 804 M read from cache and 4.1 M written by 10:26 UTC), and seven files to copy.
- `planets/hoth.md`, `kamino.md`, `coruscant.md`: whole plans, every Hoth, Kamino and Coruscant recipe marked planned.

Put right while joining them: the long scanned cliffs give 181 texels a metre (45.3 m a UV unit, measured), not the 260 upper bound; the sky’s latitude (24° in `sky.json`) disagrees with the planet’s (33.6° in `planet.json`); Karma’s displacement bound is `displacebound`; ambientCG’s scanned snows are `Snow005`, `Snow006` and `Snow011` to `Snow015`, and its ice is procedural at 4K; the table of 24 numbers lives once, in `numbers.md`.
