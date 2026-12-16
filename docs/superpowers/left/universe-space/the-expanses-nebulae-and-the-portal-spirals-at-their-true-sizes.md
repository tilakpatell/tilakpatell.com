# The Expanse's nebulae and the portal spirals at their true sizes

Left by `claude/deep-space-9j-nebula-scale` (2026-12-16). The Veil and the Cradle are drawn at their true sizes on the systems' law (`src/components/universe/nebula/size.js`: a light-year is a fifth of the map's mean spacing between neighbouring systems, 10,900 units, so 2,180 units). Two kinds of cloud are not yet:

- **The Expanse's** (`nebula/expanse.js`'s `nebulaOf`: a pocket, a remnant, an ion storm, a nebula wonder). Their sizes are the generator's (`w.size`, lane 2 and lane 4a). Scaled to the law they would hold generated systems, and a size over a few thousand units may make the generator's keep-outs delete rows and move the shared-link digests (`expanse/shared/links.test.js`, `fingerprint.test.js`, `space.test.js`). Agree the size per kind with the generator's lane first; an Expanse cloud must not be a keep-out.
- **The two portal spirals** (`pull.js`'s `SPIRALS`, the Maelstrom 9,000 and the Curve Rift 7,000). They are the portals' wonders, not nebulae of a kind in `size.js`'s bands. Say what they are first (a galaxy seen through the gate, the Curve's whorl).

When #2934 lands (the real-galaxy lane's size audit, with its `neighbourSpacing()`), `size.js`'s `NEIGHBOUR_SPACING` becomes that function.
