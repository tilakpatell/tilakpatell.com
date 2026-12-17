# Architecture: the fight’s interface

The fight’s interface in every fight on the site (ship against ship on the universe map and in the galaxy, capital ships and their stations, a ship being hurt and lost, sabers on foot): its instruments, its hands and what is felt. Made on 2026-12-17 for the combat UI lane, when [the ship in a fight](universe-fight.md) and [what every part shares](shared.md) were both near one read; the flight HUD’s and the feel’s entries move in here later. The design is [the combat UX and UI design](../superpowers/specs/2026-12-17-combat-ux-and-ui-design.md); open work is in [the combat UI’s hand-off](../superpowers/HANDOFF-combat-ui.md). One of the map’s parts: [the index](../architecture.md) names them all, and [`DOCUMENTING.md`](../DOCUMENTING.md#an-architecture-entry) says how an entry is written.

## Where things live

### The hands

- `src/lib/input/` (pure, tested) — the hands: what a player can do in each fight (`flight` on both maps, `gunner`, `helm`, `battery`, `sortie`, `duel`, `foot`) and with what ([the design](../superpowers/specs/2026-12-17-combat-ux-and-ui-design.md), section 9; [the evidence](../superpowers/evidence/combat-ui/2026-12-17-the-hands.md)). `actions.js` is the one table, each action’s name, kind, keys (`KeyboardEvent.code`), pad buttons, touch control and whether it may be changed or made a toggle, filled from the code and held to it by `actions.test.js`; `remap.js` lays a visitor’s changes over it (a clash, the way back, a versioned stored form); `caps.js` says what a prompt shows in the hand last used (`padInUse.js`’s); `padShape.js` is a controller’s layout, dead zone, curve and trigger. Nothing binds from it yet: the scenes keep their own keys until the hands are wired.
