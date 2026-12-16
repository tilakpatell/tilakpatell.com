# Coruscant's city: lit windows, shadows and air

Coruscant's three tower kinds are buildings with real surfaces now (`src/lib/land/flight/cityModels.js`), and the frame is still short of the owner's bar, the Destroyer's hull and hangar. In order of what shows most:

- **Lit windows.** The models' glass is dark. A city at dusk is lit from inside: an emissive map on each model's window bands (a share lit, by the lot, as `ground.js`'s `cityMaterial` did for the code-built shapes), bright enough to bloom.
- **Shadows and occlusion.** The city's pools cast and take no shadow (`castShadow = false`). Towers should shade each other and the canyons go dark below; the ground lighting lane's sun shadow (#2843) is the place to join.
- **Air.** One flat peach fog. Haze should swallow a tower's foot before its top and thicken down the canyons, in the sun's own colour.
- **Variety.** Three shapes repeat. Two or three more kinds (a domed block, a twin tower, a landing spire) and a tint by lot would break the pattern; each needs its three rings.
- **The canyon floor and traffic.** Nothing is below the towers but flat ground, and nothing moves between them.
- **Collision.** A model is taller and wider than the code-built shape whose footprint (`leafMesh.js`'s `SOLID`) a ship still meets; the megablock most of all.
- **A real GPU.** Every picture so far is software GL at 960 by 540.
