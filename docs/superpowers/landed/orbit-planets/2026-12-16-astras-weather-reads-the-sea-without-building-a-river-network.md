# Astra's weather reads the sea without building a river network

16 Dec 2026, on the way to every switch on (#3177).

`circulation.js` asks whether a place is land or sea to bend a storm's track and to say where one may be born. It asked `terrainHeight`, which with `drainage` on builds the world's river network first: a 24 MiB table, about 2.5 s a wet world on one core. With every switch on the Rick and Morty worlds' weather took 11.3 s for three worlds (the suite's `air.test.js` timed out on six tests); now 0.21 s, as with `drainage` off.

The network's valleys end at the sea's level and never go under it (`drainage.js`'s floor is the higher of the sea and the bed), so whether a place is land needs no network. `terrain.js`'s `baseGround` is the ground the network stands on, read as the network's own build reads it, and the weather asks that. With `drainage` off it is `terrainHeight`'s answer to the bit. `drainageHeld()` says how many networks are held. Held by `src/astra/tests/circulation.mjs` ("never builds the network to read it").
