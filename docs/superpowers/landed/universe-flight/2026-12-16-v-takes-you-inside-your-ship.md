# V takes you inside your ship

2026-12-16, `claude/v-goes-inside`. The owner: “pressing v doesn't change view into inside with where we can move around the ships on the interior.”

- `src/components/universe/insideOf.js` (pure, tested) holds which inside each ship has (`INSIDE`) and what V does (`vPress`). The Falcon is walked. The Star Destroyer goes below. The X-wing, the cruiser and the RV get the cockpit. From inside, V goes back out behind the ship.
- `scene.js`: `vKey` handles the V key, a controller’s seat button and the phone’s View button. `walkIn` stands you up in the Falcon from behind the ship and waits for an inside that is still building. V aboard leaves the walk, or rides the decks’ lift up.
- The help panel says “Inside” for V and for a controller’s seat button.
- [The decision](../../../decisions/2026-12-16-v-takes-you-inside-your-ship.md).
- Not done: walking while the ship flies on, the RV’s rooms, and the cockpits’ look.
