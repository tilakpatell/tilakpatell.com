# An engine’s light on the hull goes as its thrust

2026-12-16, `claude/engines-hull-light`. From the owner’s RTX 5090 (`engine-shots` on main 76efe0a0, all eight flown ships): at idle and mostly at cruise, the hull beside each nozzle took no light from it.

- A bank’s light on the hull followed its glow, the thrust’s square: 0.04 of its full strength at idle, 0.36 at cruise. It now follows the thrust itself (0.2 and 0.6); the glow in the bell is unchanged, and boost is as it was.
- Measured (`engine-shots.mjs`, software drawing, close view, the hull beside the first bell): the Destroyer at idle 0.0010 to 0.0068, at cruise 0.015 to 0.031; the X-wing at idle 0.0029 to 0.0054, at cruise 0.046 to 0.051; the RV barely changed.
- A step, not the whole fix: the hull beside the bells is still dim at idle. Left: a light that reaches further over the plating round a bell, and the TIE’s and the other fighters’ engines onto the bank ([what is left](../../left/universe-flight/every-engine-onto-one-system.md)).
