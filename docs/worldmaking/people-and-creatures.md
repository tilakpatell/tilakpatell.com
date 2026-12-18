# People and creatures

Part of [making a world](README.md). Held by the people builder (branch `claude/tatooine-people`), who writes it as the work is done.

What this page will hold: people, aliens, droids and animals, the crew on foot and the ship on the ground, published to `life/<name>/` at `/World/Life/<name>`: their true sizes, how they are set into the ground, how they move, and the `people` and `ship` shots. Until they are there, the stage stands a 1.8 m person in every shot for scale ([assembly](assembly.md)).

Its sections, as each is learnt:

- **What goes in**, and where it comes from.
- **The tool**: the command, and the settings that matter.
- **What comes out**, where it is published and in what format.
- **How it is checked**, against what.
- **How long it took**, on which machine.
- **What failed, and why**, with a before and after.

### Mos Eisley seats in W001

`python scripts/houdini/world/people/w001_crowd.py MASTER OUTPUT` uses OpenUSD, NumPy and SciPy to seat supplied actors along the pinned town plan. It samples the authored street and town quads at each footprint, keeps the road centre clear, and tests the camera-to-body sightline against composed ground and object bounds. The result is `crowd.usda` and its source and placement record, `placement.json`. Sublayer the crowd inside the flat regional or inhabited composition. [W001 results](../superpowers/landed/living-cast/2026-12-18-mos-eisley-w001-actor-seats.md).
