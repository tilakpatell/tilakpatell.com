# Astra is the site’s own code

## Context

On 2026-12-14 Astra’s source was vendored at a pin, with one patch and a manifest ([the decision](2026-12-14-astras-source-is-vendored-at-a-pin.md)), so Astra could go on in its own repository while the site drew from a copy. Within a day the elevation work (the off-by-default switches, the air’s scattering tables) had merged in Astra’s repository and was not on the site. The owner, on that: “a lot of the elevate is in astra but not in tilakpatell.com why? astra shouldnt be worked on lol tilakpatell.com is main now we need to move astra into that”; and after it, “move all the logic from astra and move it to tilakpatell. replace tilakpatells logic for astra for world generation completely”, “its much superior in astra and looks better”.

## Decision

Astra’s source moves from `vendor/astra/src` into `src/astra/` as the site’s own code, imported like any other module and worked on only here. It comes as Astra’s main stood at c34ad4b4: the pinned commit a9405ee, its elevation switches (Astra’s #2, `elevate.js`) and its air tables (#4, `airtables.js`, `airatlas.js`), with the host’s hooks in `render.js` kept as ordinary code. Astra’s own test suite comes with it under `src/astra/tests/` and runs in `npm test`; Astra’s credits come as `src/astra/CREDITS.md`. The pin, the manifest, the patch and `scripts/astra-vendor.mjs` are retired. The parity baseline stays a9405ee: `tests/elevate-baseline.mjs` holds that with every switch off the shader text and the CPU ground are that commit’s, and `scripts/astra-parity.mjs` measures the picture against it.

## Consequences

- Astra’s repository is not worked on. Work that was open there (the plates) is ported onto `src/astra/` by its lane.
- The code is linted as the site’s is, but for five rules it broke as it came (`eslint.config.js` names them); a rule comes off that list when the folder holds to it.
- The standalone explorer (`public/astra/explorer/`) stays as built at a9405ee; `scripts/astra-explorer.mjs` still builds from a checkout of Astra and is not rebuilt.
- The next steps put every generated world on Astra’s generator and remove the site’s own for generated worlds; authored worlds keep their own pipeline.

## Revisit when

Never for the copy: Astra is the site’s. The lint exemptions are revisited as the folder is cleaned.
