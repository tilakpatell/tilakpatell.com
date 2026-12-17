# The capital events' second step: what a break is drawn from

**The capital events' second step** (2026-12-17, `claude/capital-fight-events-2`, on top of #3330; the fields as the ships' detail and destruction lane's table has them, #3001 7800149028).

- **`src/lib/capital/events.js`**: the table gains the fields below. It is still only added to: no type or field is taken away. `attitude` and `attitudeOf` give a ship’s full attitude as a unit quaternion. `shape` fills a `seed` on every type but a hit and a strike.

  | event | gains |
  | --- | --- |
  | `hit`, `struck` | `normal` (the way off the plating), `part` |
  | `kill` | `velocity`, `q`, `spin`, `from` |
  | `section-break` | `ship`, `side`, `velocity`, `q`, `spin`, `from`, `guns` |
  | `ship-lost` | `q`, `spin`, `gone`, `how` |
  | every type but `hit` and `struck` | `seed` |

- **Where each comes from:**
  - **`battle.js`:** a hit, a kill and a burst of flak carry their normal (from the foe’s middle, until its own shape is tested), their part and the bolt’s muzzle. A kill also carries the wreck’s way, attitude and tumble (`SPIN` × the blow’s turn).
  - **`damageRules.js`:** a strike on the ship carries its normal in space and the system it met.
  - **`fight.js`:** a section’s break carries the ship’s way and attitude, the blow’s source and the batteries standing in it. The ship lost carries what is gone (the broken sections and every system out) and how she goes, by `breakup.js`’s `death`: the broken sections against the hull left. Every drained event but a hit and a strike carries a `seed`, drawn in turn from the fight’s own (`SEED`, or the page’s).
