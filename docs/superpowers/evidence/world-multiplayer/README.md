# World multiplayer

## Traveller pose updates

On 11 December 2026, two travellers shared a local test room. For one simulated second, a world called `pose()` once per frame at 60 Hz. The test counted a packet build each time `writeStep` sampled the walker’s facing. Distances used by tag updated on every frame.

| Motion | Packet builds before | Packet builds after | Poses sent before | Poses sent after |
| --- | ---: | ---: | ---: | ---: |
| Walking continuously | 60 | 5 | 5 | 5 |
| Standing still | 60 | 49 | 1 | 1 |

Run the regression check from the repository root.

```sh
npx vitest run src/components/middleearth/towns/travellers.test.js -t 'bounds packet builds'
```

## Two players in the music courtyard

On 11 December 2026 a desktop browser and a browser emulating a landscape tablet loaded the production build’s music courtyard over a local stand-in relay. The courtyard showed another listener on both devices. The desktop pilot challenged the tablet pilot, who tapped Accept. Both boards showed the same five moves and named the same winner. Neither browser reported an error.

The board also passed on the Bree page. The separate check for two visible travellers in Bree timed out during 3D startup with software rendering.

With the dev server running, repeat the game from the repository root.

```sh
RELAY=fake node scripts/online-check.mjs --grid
```
