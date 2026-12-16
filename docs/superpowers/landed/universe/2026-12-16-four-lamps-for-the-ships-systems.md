# Four lamps for the ship’s systems

On 2026-12-16, `claude/flight-sight-lamps` put four lamps on the flight panel of both maps for the damage a hit past the shields does ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §3.8; the rules are `src/lib/combat/flight/shipDamage.js`, #2818).

A hit that reached the engines, the wings, the guns or the shield generator changed how the ship flew and told the pilot once, in a toast. Nothing on the panel said which system was hurt, or how badly.

Now each scene hands `struck.damage()` to the HUD’s record (`frame.damage`, one line of each `scene.js`), and under the speed are four lamps, a letter a system. The row is out only while a system is hurt. A lamp tells its state by shape as well as colour: sound, an outline; under 0.6, half filled from the foot and amber; under 0.25, filled, struck through and red. The worst one’s word and share are beside them (“Guns 20%”). Numbers through refs: whole numbers are compared and a string is made only on a change.

Not as the design drew it: a lamp is a letter, not an icon (the house icons have none for a ship’s systems), and the lamps do not yet come out on the quiet HUD or sit over the deflectors by touch, where the ship’s block shows only the shields.

Tests: `frame.test.js` (the four systems are the rules’ `PARTS`; amber under 0.6, red under 0.25), `flightHud.test.js` (the row, each lamp, the word, nothing written on a still frame, left as it was on foot). Seen as a still page; not in flight.

Left: [the lamps by touch and on the quiet HUD](../../left/universe-flight/the-sight-lamps-by-touch-and-quiet.md).
