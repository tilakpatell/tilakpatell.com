# Strafe is a choice for A and D, a sideways speed apart from the slide

## Context

The ship flew only along its nose; a slide came only from a turn with the flight assist turned down ([the flight assist](2026-12-05-flight-assist-on-and-the-turn-stops.md)). The coordinator asked for strafe on the universe map, opt-in, with no new key (Q and E are the targets and E’s work), the autopilot never strafing, and contact through the same glance ([one collision rule](2026-12-06-one-collision-rule-across-the-map.md)). Since then the owner’s other session made the boost’s streaks and the velocity marker follow the ship’s way, nose and slide together (#1719), and the planet flight has a slow sideways slide of its own (`expanse/flight/flightRules.js`’s `SHIP.strafe`).

## Decision

The settings’ “A and D” gains a third choice, Strafe, beside Roll and Turn (`universe/controls.js`’s `AD`); a controller’s left stick side to side follows it. Strafe is a sideways speed along the ship’s own right (`handling.js`’s `strafeStep`), eased in at `STRAFE.ease` to `STRAFE.share` of the cruise (1.32 a second; less at the boost, as the turns are) and braked to still when let go as a turn is. It is kept apart from the slide, so the assist never swings it onto the nose, and reported inside the ship’s `slip`, so the marker and the streaks see it; the ship keeps it as `side`. The autopilot never asks for it. Strafed into a solid, it stops there (the glance’s press; never a crash). The galaxy has it through the same step and settings; a touch screen’s stick does not strafe.

## Consequences

A pilot who chooses Strafe gives up A and D’s roll (the right stick and the arrows still turn the nose, and the ship still self-levels). Measured (`scripts/map-flight-feel.mjs`’s `strafe`): 90% of it in 0.57 s, still 0.08 s after it’s let go; nothing else the probe measures moved. Frames of no time and of a quarter second, strafe held, leave every number a number (`ship.handling.test.js`).

## Revisit when

Players want strafe and roll together (a modifier, or the shoulder buttons), or the touch layout wants a strafe of its own.
