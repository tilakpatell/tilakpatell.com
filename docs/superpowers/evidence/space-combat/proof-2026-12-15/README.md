# The fight on the owner’s RTX 5090, 2026-12-15

The first pictures of the dogfight from real hardware: `node scripts/desktop/proof.mjs script --script combat-shots --ref claude/space-combat-ship-damage --args "LEVELS=ultra,low SIZE=3840x2160 SECONDS=10"`, [the run](https://github.com/tilakpatell/tilakpatell.com/actions/runs/49655644295) (Edge on the chip, ANGLE on Direct3D 11, driver 621.01; the pictures here are the run’s own WebPs at 1,920 wide, five of its twenty-two; the rest and the full 4K PNGs are the run’s artifact). `combat-shots.json` is what the map said at each picture and the frame times.

## What the pictures show

Looked at one by one, against the owner’s “photorealistic … not like a 50 year old game”:

1. **A bolt is a flat red lozenge.** No core in a glow, no bloom, and it lights nothing it passes: not the X-wing’s hull, not a TIE (`combat-ultra-05-chase-fight.webp`, the bolt above the ship).
2. **A hit throws flat orange polygons.** The sparks off the X-wing are a dozen unlit, single-colour shards with hard edges; there is no flash of light on the plating and no shield flare.
3. **The TIEs read as wire frames.** Their panels are tan lines round black, at every distance (`combat-ultra-06-seat-fight.webp`, top left): the panel faces take no light.
4. **The HUD does not grow with the screen.** At 3,840 wide the flight panel, the reticle, the lock’s corners and its name are a few millimetres across; the lock’s label is unreadable.
5. **Nothing tells a hit from a miss on the enemy**, and the ship that is shot (shields 100 to 6 in four pictures) shows no damage but the sparks.
6. **The seat’s pictures are the chase view**: the script’s V did not reach the map on that run, and the ship sat still (its W did not either), which is why it was shot down in nine seconds. It was down by the seventh picture, so the last five of each level are of empty space. All three are the script’s faults and are mended (it also holds the shields over a sliver, so the ship is in every picture): it now holds the throttle and the trigger through the map’s own state, and says the speed and the view with each picture.

## The frame times, and why they are not evidence yet

| level | four hunters, middle | 95th | worst | eight hunters, middle | 95th | worst |
| --- | --- | --- | --- | --- | --- | --- |
| Ultra | 2.4 ms | 880.9 ms | 8,536.7 ms | 110.1 ms | 586.8 ms | 1,672.8 ms |
| Low | 3.8 ms | 45.8 ms | 1,354.8 ms | 3.6 ms | 12.8 ms | 379.2 ms |

The card had 30.9 of its 32.6 GB in use by other work as the run began (`result.json`’s `gpu`), and the Ultra row drew 59 frames in ten seconds with one of eight and a half seconds: these are a starved machine’s hitches, and the ship being shot down and brought back mid-measure, not the fight’s cost. The middle of a frame (2.4 ms with four hunters) says the fight is cheap when it runs; the measure is to be taken again on a quiet card.

## Who has what

The bolts, the hit’s light and sparks and the shield flare are the damage-and-destruction lane’s and the engines lane’s volumes (the space combat design’s §4.3 and §9); the TIE’s panels are a model and material fault for the ship-parts and models lanes; the HUD’s size is the flight sight lane’s (`--sight-u`).
