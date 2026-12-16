# Coruscant's city: lit windows, shadows and air

Coruscant's three tower kinds are buildings with real surfaces now (`src/lib/land/flight/cityModels.js`), and the frame is still short of the owner's bar, the Destroyer's hull and hangar. In order of what shows most:

- **Lit windows, judged.** `flight/cityGlow.js` lights the glass the models' maps show (dark and smooth), a cell at a time. Seen once, in software GL: lit bands on the megablock and the tower, faint. Its share and strength (0.46, 5) want a real-GPU frame with bloom; a model whose glass is rough or pale stays dark.
- **Shadows and occlusion.** On High and Ultra the flight's light takes the city's pools as casters each second (`module.js`'s `casters`), inside its one square round the ship; past it, and on Mid and Low, towers do not shade each other and the canyons do not go dark. The ground lighting lane's sun shadow on every level (#2843) is the place to join.
- **Air.** One flat peach fog. Haze should swallow a tower's foot before its top and thicken down the canyons, in the sun's own colour.
- **Variety.** Three shapes repeat. Two or three more kinds (a domed block, a twin tower, a landing spire) and a tint by lot would break the pattern; each needs its three rings.
- **The canyon floor and traffic.** Nothing is below the towers but flat ground, and nothing moves between them.
- **Collision.** A model is taller and wider than the code-built shape whose footprint (`leafMesh.js`'s `SOLID`) a ship still meets; the megablock most of all.
- **A real GPU.** Every picture so far is software GL at 960 by 540.
