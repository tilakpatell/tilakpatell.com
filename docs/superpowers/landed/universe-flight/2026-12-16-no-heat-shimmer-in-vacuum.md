# No heat shimmer in vacuum, and never over the stern

2026-12-16, `claude/engines-no-shimmer-in-vacuum`. The owner, on the five engine sheets: “The acceleration effect is making the back of the ships weird.”

- The burn’s heat haze behind the ship you fly (`speedFx.js`’s `hazeFrom`, `rush.js`’s `hazed`) wavered the picture at every boost in space, hardest at its start, which is the stern itself: the hull at the back of the ship swam. The engine table says no kind shimmers in vacuum. Now its strength is `engineKinds.js`’s `shimmerAt(kind, air)` (none in vacuum; an ion drive’s half at sea level, a rocket’s full), and it starts just past the mouth (`smoothstep` over the first eighth of its length), so the hull is never wavered.
- `scripts/preview/engines.html` gains a `chase` view and draws the haze as the map does, for strips of the stern from the chase seat.
- Held by `engineKinds.test.js` (`shimmerAt`) and `shipExhaust.test.js` (no haze in vacuum).
- Not confirmed as the owner’s fault: at 640 × 360 in software drawing the haze is too small to see either way. The boost’s other screen effect (`rush`, the Transitions lane’s) and the bloom are the other suspects. No engine has yet been seen on a real GPU.
