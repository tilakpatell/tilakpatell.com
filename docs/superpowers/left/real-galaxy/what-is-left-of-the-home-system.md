# What is left of the home system

Earth is at home and the Sun an orbit off ([the decision](../../../decisions/2026-12-15-earth-is-home-and-the-sun-an-orbit-off.md)). Still to do, each in another lane or on hold:

- The belt still rings home until the sun and belt lane rebuilds it as the main belt round the Sun (`beltFines.js` assumes the sun at the belt group's origin: that lane's).
- Aurelia, Glacia and the Wanderer still ring home in the Sun's light until each goes to its host (the custom worlds are on hold).
- Past the Solar System the Sun is still drawn at its size from home, not a point (`landmarks.js`, the picture lane's).
- The Moon is drawn as a body once the NASA maps lane's Moon maps are in; the other planets are constants only.
- Generated sectors overlap the Solar System until the route lane swaps the generator for Astra's (the old ids' map is this lane's, on `claude/real-galaxy-old-ids`).
- The star field lane moves the sky's eye to `pcOf(ship, SUN.at)`.
