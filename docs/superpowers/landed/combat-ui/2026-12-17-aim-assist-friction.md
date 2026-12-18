# Aim assist: friction near the lead

**Aim assist: friction near the lead** (2026-12-17, `claude/aim-assist-friction`; the owner's ask on #3001, comment 7819759367: "it's really hard to aim at the npcs bc they are fast ... in Star destroyer you can barely even move and it gets annoying ... Make it so the actual targeting area there is a bit of aim assist and like dogfighting games"). Piece A of the manager's brief (`session_01HwRixUQYBLVXNhWctiP5PU`, comment 7820184883).

- `targeting.js`: a mouse now gets a gated nudge and a slightly wider bend (`ASSIST_BY.mouse` 0.02 / 0.045 with a nudge, `HELP_BY.mouse` floor 0.012, full 1.3, edge 2.6, nudge); the pad and touch rows are as they were.
- `targeting.js`: `FRICTION = { least: 0.6, reach: 2.5 }` and `aimFriction(dir, want, cone, strength)`: for a mouse only (`friction` in `ASSIST_BY` and `HELP_BY`: true for a mouse, false for a pad and touch, whose cones already carry the nudge), the stick's own turn and climb are scaled to `least` of themselves on the lead and back to all of themselves at `reach` times the hand's help edge (smoothstep), never moving the nose by itself.
- `sight.js`: `sight.friction(ship, aim, strength)`, 1 with no lock in reach. `universe/scene.js`, `galaxy/scene.js` and `scripts/dogfight-bot.mjs` multiply the stick by it just before the nudge.
- Tests: `aimFriction` (1 with no strength, `least` on the lead, 1 at and past the edge, rising by the angle) and `sight.friction` (1 with no lock); the tests that held the old mouse numbers hold the new ones.

`node scripts/dogfight-bot.mjs --seeds 12 --seconds 90 --json`, main (8e8ea9de7's tree) → this branch (a table cell is before → after). The friction is the mouse's only, so the pad's and touch's rows equal main's.

| fight | hand | hitRatePct | firstHitS | killS | hotPct |
|---|---|---|---|---|---|
| duel | mouse | 51 → 61 | 4.6 → 4.6 | 8.6 → 8.8 | 3 → 6 |
| duel | pad | 34 → 34 | 2.1 → 2.1 | 4.7 → 4.7 | 6 → 6 |
| duel | touch | 38 → 38 | 1.9 → 1.9 | 2.9 → 2.9 | 12 → 12 |
| pack | mouse | 51 → 62 | 2 → 2 | 10.1 → 8.3 | 3 → 6 |
| pack | pad | 40 → 40 | 1.9 → 1.9 | 3.6 → 3.6 | 9 → 9 |
| pack | touch | 33 → 33 | 1.9 → 1.9 | 3.1 → 3.1 | 12 → 12 |
| ace | mouse | 55 → 60 | 4.4 → 4.5 | 56.3 → 56.2 | 6 → 8 |
| ace | pad | 42 → 42 | 3.8 → 3.8 | 22.6 → 22.6 | 13 → 13 |
| ace | touch | 38 → 38 | 3.7 → 3.7 | 18.6 → 18.6 | 16 → 16 |

The reticle before and after, from `scripts/flight-sight-shots.mjs` in software GL at Low, 1920x1080 (layout only, never looks or frame times), on main and on this branch: `docs/superpowers/evidence/combat-ui/2026-12-17-aim-assist/` (`before-` and `after-`, the lock off the nose and the fighter picked near with the lead pip and the reticle hot). The drawing of the reticle and the pip is unchanged by this piece; the pictures show the same marks in the same states. The run took about a minute a picture, so only the first four states were shot each way.
