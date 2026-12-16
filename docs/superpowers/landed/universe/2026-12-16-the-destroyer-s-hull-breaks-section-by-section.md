# The Destroyer's hull breaks section by section

On 2026-12-16, `claude/capital-sections-fight` (from `main`) wired the first of capital destruction by section (#2822 §2, §4) into the tour's fight, now that the ship-parts lane's sections (#2929) and the damage lane's `chainOf` (#2924) are on `main`.

- `src/runtime/imperial/capital/fight.js` keeps the Star Destroyer's own sections (`lib/capital/sections.js`'s `sectionsOf` on `lib/combat/shipParts.js`'s `partsOf('destroyer')`) and each hull section's health. An enemy hit that gets through the shields (a `struck` event with no shield) takes `SECTION_HIT` (0.04: 25 such hits) off the hull section it lands in (`sectionAt`, the ship's frame carried into the parts table's); the first time a section reaches nothing, the fight gives `{ type: 'section-break', id, at, local }`, its blast points (`blastPoints`) in space.
- `fightDraw.js` walks the damage lane's chain of blasts along it (`lib/three/fx/blastChain.js`'s `chainOf`), each burst `SECTION_BLAST` (70 m) at its own moment.
- Two tests: unshielded hits on the engines break the aft section once; while the shields stand the hull takes nothing.
- Not built yet: smoke keyed `sd:<section>` (`lib/three/fx/hurtSmoke.js`), the wreckage on a break (`lib/three/fx/wreckage.js`), a broken section's loss of what stood in it, the foes' own sections. Not seen in a browser or on a graphics card.
