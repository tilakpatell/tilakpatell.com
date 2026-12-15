# The exhaust by its physics: idle, cruise, boost

The pictures for [what each ship’s exhaust looks like, and what physics says](../../../research/2026-12-15-exhaust.md) (2026-12-15, `claude/photoreal-exhaust`). Software GL (SwiftShader), the quarter view, at throttle 0.15 (idle), 1 (cruise) and 1 with the boost; JPEG quality 85. Remade with the dev server up:

```
VIEWS=quarter node scripts/exhaust-shots.mjs <kind> <out.png>          # in space's vacuum
AIR=1 VIEWS=quarter node scripts/exhaust-shots.mjs rv <out.png>      # at sea level
```

| ship | idle, cruise, boost | look at |
| --- | --- | --- |
| Millennium Falcon, vacuum | ![falcon](falcon-vacuum.jpg) | the grille a dim band idling, a brighter sheet cruising, the long blue-white sheet boosting |
| X-wing, vacuum | ![xwing](xwing-vacuum.jpg) | four ports glowing pinkish orange round a white middle, the plume short and soft past them |
| Rick’s cruiser, vacuum | ![cruiser](cruiser-vacuum.jpg) | its two cans’ cyan-white jets |
| the RV, vacuum | ![rv vacuum](rv-vacuum.jpg) | a short, faint rocket flame past a bright mouth, no diamonds |
| the RV, sea level | ![rv air](rv-air.jpg) | the same rockets in air: a longer, tight, brighter column |

Real references, side by side with these: a rocket at sea level, [RS-25 at Stennis](https://www.nasa.gov/image-article/rs-25-engine-tests-at-nasa-stennis/); a plume in near vacuum, [a second stage’s at altitude](https://apod.nasa.gov/apod/ap260319.html); an ion engine, [Deep Space 1’s](https://www.jpl.nasa.gov/images/pia04238-deep-space-1s-ion-engine/) and [NEXT-C](https://www.nasa.gov/image-article/thruster-next-generation-spacecraft-undergoes-testing-glenn/). The ships’ own looks on screen are the films’ and the show’s, named in the research note’s table.
