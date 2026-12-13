# Mining is paced by the ship’s tier, within three times the other kinds of play

## Context

Before tiers, a press at a field broke off 1–2 units, 1.5 on the mean, at every tier. With a jump to each field, which the scan’s course gives since #1739, mining made about 156 credits a minute at every tier. That is 3.8× combat’s 41 at Mk I. The pacing model (`ships/pacing.js`) had no mining, so nothing guarded it. The owner chose plan A of three: the yield a press by the ship’s tier. The other two were the ore cap a visit by tier, and a charge for the course’s jump. The working is in [the cargo evidence](../superpowers/evidence/cargo-collect/README.md), “Mining by the ship’s tier”.

## Decision

A field’s or an ice field’s press breaks off `YIELD_TIER` × the old units: 0.55, 0.95, 1.15, 1.35 and 1.55 at Mk I to Mk V (`market/yields.js`). The ship’s tier is the mean of its systems’ tiers (`cargo/work.js`’s `mkOf`). The result is rounded by the press’s own roll, so the mean is exact. Mining enters the pacing model as `mine` and `mineRich`, kept out of `mean`, and `pacing.test.js` holds both within 3× the least of combat, exploring and trade at every tier, for every ship.

## Consequences

- Mining grows with the tier like the others: 96, 164, 205, 248 and 290 a minute on the RV at Mk I to Mk V, mixed grades, with the course. Every field rich: 118, 202, 252, 305 and 357.
- At Mk I a press now and then breaks off nothing: about one in four, on the mean 0.825 units a press. The game says so (“Only dust broke off that time”), and the press still counts toward the field’s rest.
- Salvage, the rare finds, the grades and a field’s five presses and two hours’ rest are as they were. So is the spec’s pace (mk2, allMk3, firstMk5).
- J aiming at a field (`state.jumpToFields`) stays off. With J’s shorter jump, every field rich on the RV passes 3× combat at Mk I to Mk III: 130 against 123, 221 against 207, 276 against 255.

## Revisit when

- the course’s or J’s jump time to a field changes;
- the hold sizes or the ore’s prices move;
- combat’s pay at Mk I moves, which sets the tightest bound;
- the owner wants J to fields on, which wants the yields lower or a tier-paced jump.
