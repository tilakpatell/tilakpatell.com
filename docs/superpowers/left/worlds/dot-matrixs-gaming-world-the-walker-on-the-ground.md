# Dot Matrix's gaming world: the walker on the ground

The gaming world's camera orbits a point over the ground (`src/components/dotmatrix/gaming/view.js`); nobody walks on it yet. The island's hero (`src/components/dotmatrix/rules.js`, `life.js`) should walk the whole patch, reading `heightAt` from the grid, with touch controls checked on a supported tablet. The zones load by the walker's place rather than the camera's. The retro district's move onto its plaza (step 3 of [the design](../../specs/2026-12-15-dot-matrix-gaming-world-design.md)) is the natural place to start.
