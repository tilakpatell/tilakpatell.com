# The Destroyer’s lift is a car that is ridden

**The Destroyer’s lift is a car that is ridden** (2026-12-16, `claude/destroyer-lift-car`). The owner: “make sure the inside is walkable not like we click a button and it takes us there and ugly box UI … walk the whole ship which is mapped inside the model”. The passage’s aft lift was a prompt that loaded the hangar. It is a car now (`src/runtime/imperial/liftCar.js`, `lift.js`; an addition beside the owner’s rooms, which each end in a lift’s door): the walker goes in by the room’s own aft door, looks at a row of the wall panel, takes the one prompt (“Ride to the flight deck”) and rides.

- The ride is the plan’s (`shipPlan.js`’s `LIFTS.tower`, `rideSeconds`): the shafts run square to the hull at 18 m/s, a second for the door at each end. The car’s place in the hull is known at every moment, and the walker’s with it.
- The deck the car is bound for is built on the ride and the deck left is freed; the door stays shut at a deck that is not built yet. No loading notice.
- The gunnery room’s hatch and the hangar’s aft door lead into the same car; their prompts are gone. In flight (`aboard`), the hangar’s aft door keeps its prompt back to the map’s command deck.
- The eye through a lift door is a person’s 1.62 m, so the hangar is entered at a person’s height, not at its first view’s 2.12 m.

`node scripts/imperial-walk-check.mjs`, Low and High in software: bridge to passage 3.3 m through the door; passage into the car 2.25 m; the panel’s flight row gave “Ride to the flight deck”; the car ran 960 m to the flight deck, 18 m/s at most, the hangar built before half way and the bridge and the passage freed; out onto the flight deck 3.05 m on, and back into the car; no loading notice in any of it. `liftCar.test.js` holds every ride to the plan’s seconds, the car to one axis at a time and its speed, the door at each room’s own door on its deck, and the panel’s pick.

Not seen on a real GPU. What is left of the joins is in `left/universe/the-destroyer-walked-as-one-ship.md`.
