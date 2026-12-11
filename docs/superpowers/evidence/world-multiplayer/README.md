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

## Two players in Bree

On 11 December 2026 a desktop browser and a browser emulating a landscape tablet met in Bree over a local stand-in relay. The two pilots played five moves from the Play tab. Both boards showed the same squares and named the same winner. Neither browser reported an error.

With the dev server running, repeat the game from the repository root.

```sh
RELAY=fake node scripts/online-check.mjs --grid
```
