# Test the light bench’s tone curves

`scripts/light/display.mjs` turns light into each path’s picture (the film, the galaxy’s shoulder, three’s ACES) with no test of its own. A test beside it: the film’s curve equals `src/lib/three/filmTone.js`’s `film` at a few lights; the shoulder leaves a colour under 0.8 as it is and goes to white above; ACES maps nothing to nothing and stays under one; `encode` is the sRGB curve at 0, 0.0031308 and 1. Small and mechanical: the desktop’s worker’s (`node scripts/desktop/ask.mjs qwen light-display-test …`) once the bench is on `main`.
