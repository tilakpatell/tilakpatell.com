# Coruscant's city: lit windows, shadows and air

Coruscant's three tower kinds are buildings with real surfaces now (`src/lib/land/flight/cityModels.js`), and the frame is still short of the owner's bar, the Destroyer's hull and hangar. In order of what shows most:

- **Lit windows, judged.** `flight/cityGlow.js` lights the glass the models' maps show (dark and smooth), a cell at a time. Seen once, in software GL: lit bands on the megablock and the tower, faint. Its share and strength (0.46, 5) want a real-GPU frame with bloom; a model whose glass is rough or pale stays dark.
- **Shadows and occlusion.** On High and Ultra the flight's light takes the city's pools as casters each second (`module.js`'s `casters`), inside its one square round the ship; past it, and on Mid and Low, towers do not shade each other and the canyons do not go dark. The ground lighting lane's sun shadow on every level (#2843) is the place to join.
- **Air.** One flat peach fog. Haze should swallow a tower's foot before its top and thicken down the canyons, in the sun's own colour.
- **Variety.** Three shapes repeat. Two or three more kinds (a domed block, a twin tower, a landing spire) and a tint by lot would break the pattern; each needs its three rings.
- **An ecumenopolis.** The city must cover everything to the horizon, with no bare ground: the lots' cover is 0.82 and the floor between is flat and unlit. Lit streets and lower levels down the canyons, and the far city's lights as a carpet to the horizon (past the ground's reach, on the dome), are not drawn.
- **The night, judged.** Night's light (`night` in the row) and the traffic's strength, spacing and heights were set on software frames with no bloom. Stars are not drawn on an authored world's dome; the moon is a disc alone.
- **Collision.** A model is taller and wider than the code-built shape whose footprint (`leafMesh.js`'s `SOLID`) a ship still meets; the megablock most of all.
- **A real GPU.** Every picture so far is software GL at 960 by 540.
- **The Senate and the Temple close up.** At true size (2,100 m and a kilometre tall) the owner's models are seen at four and six times the scale they were cut for: the Senate's ultra cut (160,000 triangles, 8K) holds from the air, the Temple's (35,653 triangles, 2K maps) does not hold close up. Each wants its detail raised from its own mesh and maps (the owner's rule: improved from its own, not regenerated), and wear and clutter at its foot. Their plazas (`SITE_LAYERS.coruscant`) are still shaped for the old size.
- **The lamps.** Two point lights a landmark, scaled with its size, unseen on a real GPU.
- **More kinds of ship.** One air taxi repeats along every lane. A cargo hauler, a bus and a larger liner want models (two prompts were written for Meshy, whose balance was 5 credits on 2026-12-16), each with its two cuts; and the lanes' vehicles do not bank, slow or leave a lane.
