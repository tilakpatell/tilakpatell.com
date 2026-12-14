# Low gets the picture High has: before and after

The pictures for the materials-and-light lane of the owner’s rule of 2026-12-14 (“Give low everything too just make it work”), taken that day. Software rendering throughout (SwiftShader, the node renderer over WebGL 2, 1280 × 720): the session’s container has no GPU, so these show what is drawn, not how fast.

```
node scripts/light-fixture.mjs --tier low --hoth --shadows --legs webgl --frame --size 1280x720 --label <name> --evidence low-mid-light
node scripts/light-fixture.mjs --tier low --post on --legs webgl --frame --size 1280x720 --label <name> --evidence low-mid-light
```

“Before” is `main` at 2dca42d4, ahead of pull request #2468; “after” is `claude/low-mid-post-chain` at f10dfdc7. The same fixture, pose and weather in each pair, on Low.

| pair | what to look at |
| --- | --- |
| `sun-shadow-low-before.jpg`, `-after.jpg` | Hoth’s day, the 2 m figure. Before: nothing under it. After: its shadow at its feet (short, the record casts from 82° up). #2468 |
| `penumbra-1m-low-before.jpg`, `-after.jpg` | A board 1 m over the snow. Before: no shadow. After: its shadow with a soft edge (PCSS, 8 samples). #2468 |
| `post-chain-low-before.jpg`, `-after.jpg` | The lit fixture with its post chain. Before: render, bloom, output. After: render, ssgi, denoise, ao, bloom, godrays, lensflare, lut, smaa, output, the passes High builds on this backend: the grade (the LUT), the haze and the shade under the pillars arrive. #2494 |

## What got worse, plainly

- The soft shadow’s 8 samples show as grain where no temporal pass follows (the shadow shots have the post chain off). On WebGPU the chain’s TRAA takes it; on WebGL 2, SMAA does not.
- The post-chain “after” is darker and cooler than the “before”: that is the LUT and the bounce’s occlusion, which Low did not have. It matches High’s frame of the same fixture (mean sRGB 136, 146, 146 on Low against 154, 172, 159 on High, whose pool lights more of the lamps; Low before: 163, 164, 151).
- No frame times: none can be taken here.
