# What photoreal is

Part of [making a world](README.md). Held by `tat-scene`.

Somebody who knows the place takes the frame for a photograph, at 100% size, standing still and moving. **AAA** means it holds everywhere you can go, at every distance, in every light and at full speed, and not in one good picture.

A frame passes when, at 100% size and 3840 x 2160, it holds up beside a photograph of the same kind of place, and beside the best desert in a released game. “Better than before” does not pass.

## The ten things

Each can fail alone, so each is checked alone. The parts that hold each are named on [the steps](README.md#who-holds-what).

| | what | how to tell | held by |
| --- | --- | --- | --- |
| 1 | **Size** | everything has its true size, and a person in the frame shows it | everyone |
| 2 | **Form at every size** | from kilometres to millimetres, each size has its own shapes with their own cause. None is smooth, and none is filled with noise | land, surfaces |
| 3 | **Depth** | cracks, pebbles and ripples are real displacement: they throw shadows and break the outline | surfaces |
| 4 | **Material** | colour measured from the real thing with no light baked in, the right roughness, dust on top, wear with a cause | surfaces, models |
| 5 | **Contact** | everything is set into the ground: partly buried, sand banked against it, dark where it touches | placement, life |
| 6 | **Cause** | things lie where nature or people would put them: rubble under a wall, sand behind a stone, tracks to a door | land, placement |
| 7 | **Unevenness** | sizes and distances spread as they do in the measured place, with no repeat the eye finds | land, placement |
| 8 | **Light** | the right share of sun and sky, shadows as soft as the suns are wide, light thrown back off the ground | weather |
| 9 | **Air and camera** | haze by distance, dust, a real lens and exposure. No smear from a denoiser and no sharpening | weather, scene |
| 10 | **Motion** | weight in every step, feet that do not slide, cloth, dust and sand that answer to it | life, weather |

A frame fails for any one of these: soft or smooth form; blurry or woven texture; round, evenly spaced or evenly sized things; a repeat the eye finds; a blend that fades where real sand would fill the gaps; a stone that floats, or sits on the ground like a ball on a table; a clean edge on an old wall; one size of crack or ripple everywhere; colour more saturated than a photograph; a flat band of sky at the horizon; a foot that slides or hovers; anything at the wrong size beside a 1.8 m person.

## Each thing, failed and passed

For each: a crop of ours that failed, the photograph, the crop that passed, the change that did it, and the number that shows it. Crops and photographs are kept in the shared folder (`renders/`, `refs/`) while they are made and on the bucket once kept; a row is filled in when its thing has passed once.

### 1. Size

- **Failed:** none yet measured.
- **Held by:** a 1.8 m person, 18% grey, stands in every judged frame (`life/scale/person.usd`, made by `scripts/houdini/world/stage/person.py` from the site’s own figure, posed by `posed-obj.mjs`). The grey is a known reflectance, so the figure is also an exposure card. The rule for the whole site is [`docs/health/SCALE.md`](../health/SCALE.md).

### 2. Form at every size, and 3. Depth

- **Failed:** the `ground` frame of 16 December. The sand was a 4 m tiled photograph with 6 cm of displacement, so nothing below about 1 m had form of its own, and the frame was then smoothed by a denoiser. At 100% its finest detail was one to two orders of magnitude under the photographs’, and its brightness spread (1st to 99th percentile of luma) was 0.15 to 0.55 against 0.05 to 0.93. The owner: “the sand texture is really bad … so smooth”.
- **How it is told:** the judge’s smoothness gate ([assembly](assembly.md)) sets the frame’s share of fine detail against its photographs’, measured on two renders with different seeds so that render noise is not taken for detail. And a frame fails if more than 15% of its ground and rock is flat: in the photographs it is 0 or 1% (11% in one), in our first `ground` frame 99%.
- **Passed:** not yet.

### 9. Air and camera

- **Failed:** a denoiser smears exactly the fine detail that tells a photograph from a render.
- **The change:** judged frames are rendered with no denoiser, at enough samples that the grain is finer than the detail; a denoised copy is written beside only to compare.

### 4 to 8, and 10

Filled in by the parts that hold them, as each passes once.
