# Evidence: the Falcon’s cabin without its hemisphere and its fill (2026-12-15)

The Falcon’s cabin (`src/components/cockpit/vehicles/falcon.js`) loses its hemisphere light (0.35, `#8fa4c8` over `#2a2018`) and its blue rim fill (a directional light, 0.6, `#9db8ff`), the first of the cabins’ ten hemispheres and their fills to go. It is lit by the sun through the glass, its two lamps (the panel’s glow and the dome), the jump’s light and what its box probe takes of them. `main` at 0c239e1f against the change, High.

| pictures | the whole frame’s mean, before | after |
| --- | --- | --- |
| `falcon-seated-before.jpg`, `falcon-seated-after.jpg` | 73, 66, 62 | 66, 62, 58 |
| `falcon-sun-before.jpg`, `falcon-sun-after.jpg` | 68, 64, 62 | 66, 61, 56 |
| `falcon-tunnel-before.jpg`, `falcon-tunnel-after.jpg` | 96, 95, 101 | 92, 91, 97 |

The shade under the consoles and on the walls turned from the sun is a little deeper and loses the faint cool cast the rim gave it; the sunlit faces, the lamps’ pools and the screens are as they were. The cabin keeps its own grade (`grade.js`: Neutral at 1.25) and its environment at 0.35: moving it onto the picture’s film and exposure is the next step.
