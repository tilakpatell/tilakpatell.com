# The tunnels' stalls, what's left

2026-12-16, the transitions lane. The numbers are in the transitions evidence folder, with #2969.

- The Star Wars gate's crossing stalls, measured in software GL: 5.0 s as it starts, before the overlay's first frame, with the page still on the map; then 1.2 s twice under the tunnel while the galaxy (Tatooine) loads. The first fits the overlay's own start: the ship and traffic copies, `uploadSlices` and its shader links, which SwiftShader does synchronously. Run `scripts/tunnel-cost.mjs gate high` on a real GPU to find which it is before changing anything. Then move that work ahead (`load.js`'s `warmCrossing`), or spread the galaxy's synchronous building over frames.
- The crossing's overlay draws 85 calls a frame on average and up to 235 while the fire is on. `shipCopy.js` turns frustum culling off on every copied mesh. Turning it back on for non-skinned meshes would cut what is drawn off-screen. Measure it first.
- The tunnel's own shader within a set budget: not measured yet (needs a GPU timer query on the owner's desktop).
- The Rift's crossing and Rick's portal home: not measured yet (`tunnel-cost.mjs` drives only the map's jump and the gate).
