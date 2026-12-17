# Fit Meshy's skeleton to an unskinned humanoid, and bring back hands-extend

SkinTokens makes weights for a skeleton it is handed (`--use_skeleton`), but the site has no step that lays Meshy's 24 bones, with Meshy's rest turns, on a humanoid that came with none. SkinTokens' own skeleton for the figure gives the joints' places; matching them to Meshy's roles and turning each bone as Meshy's rest does would let the 254 library clips play on it. The audit of 2026-12-16 found no such humanoid in use, so this waits for one.

The fingers script (hands-extend) and the rig audit (rig-audit), which the fingers decision names, are not on `main`: they are on `origin/backup/2026-10-25/non-star-wars-worlds-textures-a2d594` (commit `52d1822351`). Bring them back before any humanoid is re-rigged, so the fingers come with it.
