# The ship keeps its framing at speed

## Context

The owner reported nausea when accelerating and slowing down. The [shared effect](2026-12-14-every-map-draws-the-speed-one-way.md) combined a zoom, a pull-back, a flash, shake and edge blur. Braking out of super speed pulled the lens past its resting angle. At a steady boost a reference hull had just 61% of its apparent cruise width. In planet flight the chase camera also lagged behind the ship’s position.

## Decision

Keep each flight view’s lens steady through throttle changes. For a reference hull the chase distance eases from 1.10 to 1.14 by boost and stays there at higher speeds. Reduced motion holds the base distance. Aim just above the hull to leave space below the engines for the flight panel. The existing engine burn, sound, dust and speed readout carry the feedback. Super speed has shorter, fewer lines. The existing Flight motion blur control defaults to Off. Low and Full remain available.

Over a planet the camera travels with the ship. Ease only the offset for turns and clearance. Keep both seats at 62° and remove burn shake. The short air streaks disappear under reduced motion.

The [game references](../research/2026-12-15-flight-at-speed.md) informed the choice to separate movement cues from camera movement.

## Consequences

The reference hull keeps 97% of its apparent cruise width at boost and at top speed. Switching seats, taking a hit and making a scripted jump still have their own camera work. The control bindings are unchanged. The [capital ship decision](2026-12-15-the-capital-ship-builds-speed-slowly.md) covers the Destroyer’s slower handling.

## Revisit when

A pilot still has trouble judging approach speed or tracking a destination. Check the view in both seats and with reduced motion before adding another camera effect.
