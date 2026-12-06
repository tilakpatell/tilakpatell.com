# Scranton office rendering

![Matched views of Dwight’s desk and the parking lot before and after the update](comparison.webp)

The walkable office was compared on 5 December 2026, from the office revision on main (`d8b6f225`) to the integrated scene (`2cfaad25`). Each capture uses Chromium with software WebGL, an 848 × 511 viewport and a fixed camera. The high tier updates its shadow map on alternate frames. Calls and triangles come from the scene’s `renderer.info` after the cast has loaded and the camera has settled.

| Camera and quality | Draw calls, before → after | Triangles, before → after |
| --- | ---: | ---: |
| Dwight’s desk, low | 161 → 160 | 213,852 → 218,020 |
| Bullpen partition, low | 217 → 215 | 342,183 → 347,635 |
| Dwight’s desk, high, between shadow updates | 178 → 177 | 215,323 → 222,489 |
| Dwight’s desk, high, updating shadows | 245 → 239 | 422,631 → 434,225 |
| Parked car, high, between shadow updates | 55 → 57 | 15,111 → 20,961 |

Moving coworkers can change these counts between frames.

In the isolated low-tier blind test at Dwight’s desk, mipmapped slat coverage reduced 752 triangles to 32 at the same three draws, including the rails. Looking through Michael’s partition no longer produces broad curved bands across his office.

For a matching capture, start Vite on port 5173, then run the following with an existing output directory. The default capture includes the HUD. `CLEAN=1` captures the game artwork.

```sh
W=848 H=511 CLEAN=1 OUT=/tmp/scranton CHROME=/usr/bin/chromium node scripts/office-shots.mjs high desks michael sales car lot
```

On a cold high-tier entry, the office graphics and character animations transferred 4,057,260 bytes of unique response bodies. The 17 cast models accounted for 2,559,324 bytes, office textures 431,140, the four props 298,740, the lighting panorama 429,348 and animation 338,708. Revalidated cast URLs count once. This excludes the application shell and audio. Entering the car park can fetch another 177,844 bytes for asphalt. The skyline is 57,194 bytes on high and 19,334 on mid and low.

The equivalent cold low-tier entry transferred 4,019,400 bytes. The route’s rounded 5 MB loading estimate covers both sets of assets.

The low-tier route also passed keyboard walking, switching perspective, opening the eight-job menu and starting the reception phone conversation. High also opened the reception conversation on the integrated scene. A touch joystick moved Jim at 390 × 844 with no horizontal overflow. These checks ran on SwiftShader. Hardware frame rates were not measured.
