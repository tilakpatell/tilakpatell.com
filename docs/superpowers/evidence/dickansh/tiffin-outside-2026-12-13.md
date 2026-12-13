# Dickansh’s world: the Tiffin House from the court, its doors and its flicker

The tiffin-outside lane of 2026-12-13 (pull request #2132). The owner: the Tiffin House’s outside looks bad, it is made of polygons rather than the asset packs, there is a lot of flickering, and the doors are not proper; and, during the session, the doors to the kitchen should work too and his real photos should hang inside and out. Software GL (SwiftShader) in the container: pictures and counts, not frame times.

## How it was measured

```
node scripts/dickansh-tiffin-look.mjs --tiers mid --walk --shots <dir> --out <file>            # 1280 × 720
node scripts/dickansh-tiffin-look.mjs --tiers low --size 1920x1080 --spots across,step,doors,glass,hall --shots <dir> --out <file>
node scripts/dickansh-tiffin-look.mjs --tiers mid --spots doors,across --calm --shots <dir>     # the party's calm switch on
node scripts/dickansh-cost.mjs --tiers low --places tiffin-front,tiffin-hall,tiffin-station --shots <dir> --out <dir>
```

`scripts/dickansh-tiffin-look.mjs` is new: it stands you at seven spots (across the court, at the step, at the doors, at the glass, from the mansion’s side, in the hall looking at the front, in the kitchen) and at each draws the frame six times for one instant (`still`, `pops`: anything that changes with no time passing), then ten frames 1/30 s apart with the camera still (`flips`: the share of pixels that jump by more than a tenth and straight back the next frame, which a flicker does and a moving thing doesn’t), with a map of where; and with `--walk` it walks through the front doors and back out, a frame each 1/30 s, and gives the biggest jump in the frame’s mean lightness. `scripts/dickansh-cost.mjs` gained `tiffin-front`, the house from across the court. “Before” is `main` at `03279a14`, served from a worktree of its own, so that editing never reloaded a page being measured; “after” is the branch the same way. The pictures are not committed.

## What was seen before

- **The front was boxes.** A dark brown block (the plaster scan under a colour that read brown at night), two thin red slabs for sunshades, a black slab for a step, the banana plants flat green planks on a pole, the benches four sticks under a plate, the cart a blue box with a striped lid, the kolam half on the grass.
- **The board was crossed by a bar.** The parapet’s lip and its string of lights stood 25 mm proud of the board’s face, a dark bar through its lettering.
- **The doors were thin glass boxes fixed open** with a rim and a rod for a handle; the swing door a green slab fixed half open with a round window stuck on. From inside, the windows were openings with mullions and no frame.
- **His photos** hung in two frames, the hall’s and the kitchen’s over the pass.
- **Nothing changed with the clock held**: every spot’s `still` and `pops` were 0, before and after: no shadow was drawn one frame and not the next, no transparent changed its order with time stopped. The flicker needed time or a moving view (the board, below).

## The flicker, its causes and what each measured

| spot (mid, 1280 × 720) | flips before | after |
| --- | --- | --- |
| across the court | 0.023 % | 0.024 % |
| at the step | 0.003 % | 0.004 % |
| at the doors | 0.523 % | 0.182 % (0.045 % with the party’s calm switch on) |
| through the glass | 0.521 % | 0.100 % |
| from the mansion’s side | 0.001 % | 0.001 % |
| in the hall | 0.293 % | 0.062 to 0.116 % |
| in the kitchen | 0.005 % | 0.006 % |

| spot (low, 1920 × 1080) | flips before | after |
| --- | --- | --- |
| across the court | 0.008 % | 0.008 % |
| at the step | 0.002 % | 0.002 % |
| at the doors | 0.517 % | 0.210 % |
| through the glass | 0.502 % | 0.105 % |
| in the hall | 0.235 % | 0.036 % |

- **The board fought its frame in depth.** Its painted face stood on the very plane of the front face of the box framing it (x 23.86), so which won changed as the view moved: on `low`, from across the court, the lettering was torn into streaks across the whole board, and on `mid` across its top. A flip measure with the camera still can’t see a fight that changes only with the view; it was found in the cost script’s pictures. The face is 3 cm proud of the frame now.
- **The ceiling fans strobed.** Their maps put the flips on the blades: at 7 radians a second each blade jumped 13° a frame at 30 frames a second, and the ceiling under it went blade, plaster, blade. At 2.2 (`props.js` `FAN_SPIN`) the blades’ edges glide, 2° a frame at 60. This was most of the hall’s and the glass’s.
- **The party’s beat kicked the glow.** `herostage.js` adds the beat’s hit to the bloom a frame at a time, and every bright edge in and round the house jumped up and back with it (the doors’ stiles against the lit hall, the tubes, the board). With the party’s calm switch on, the doors’ flips fell from 0.248 to 0.045 %. At the house (its lot and 4 m of the court before it, eased) the kick is now scaled away: `run.js` `hush`, one line in `herostage.js`. Out at the party it is as it was. The numbers between runs move with where the party’s synthetic beat is when the frames are taken (a drop kicks harder than a groove), so the doors’ 0.18 to 0.25 % after is a range, not a change.
- **The doors’ leaves closed on the following camera.** Walking out, the camera a couple of metres behind you was still in the doorway when the leaves shut on it; the camera now counts among those at a door.
- **The camera ran through the sunshade.** Walking out, the camera at about 2.75 m passed through the new sunshade’s fascia (then 2.57 to 2.80 m) and the screen went red, then snapped clear: a jump of 71.7 in mean lightness at x 18.6. The fascia’s foot is at 3.07 m now. (Before, the walk’s biggest jumps were the camera crossing the doorway into the lit hall, 19.7 going in and 31.3 coming out; that is the view changing, not a flicker.)
- **The lamps and the room’s light switch with give.** The house’s lamps went from 0 to full at 40 m in one frame; they now ease up within 38 m and down past 42 (`LIGHT_BAND`). The room’s environment turned at the front wall on the camera’s position, so a camera bobbing on the line flipped it; it now turns at 0.4 m in and back at the wall (`DOORWAY`).
- **The glass.** Each window was part of one merged draw with the sweet case, which can’t be both in front of a thing and behind it; each window is its own draw now, one pass for both sides, pushed back a hair in depth so its frame wins the tie; the doors’ panes likewise. The metal of the leaves and the frames is satin (roughness 0.7 to 0.85), so a stile a few pixels wide doesn’t glint on one frame and not the next.
- **The bulbs round the board** were 4.5 cm, specks from across the court that came and went through the bloom; they are 6 cm every 40 cm, at a glow under the bloom’s knee.
- **Left in the maps:** on `low` the doors keep about 0.2 % on the leaves’ meeting stiles with the calm switch on as well as off (0.208 and 0.210 %): the camera and the leaves were measured still (`lab` probes, 40 frames), so it is something lit on those thin faces that the measure couldn’t name in the time; the party’s inflatable dancers through the hall’s north window (the party’s lane); the beat’s kick out at the party itself.

## The front, rebuilt

`tiffin/front.js` (new), in a kit and a group of its own, put out of sight while you’re walled in indoors or at a station:

- a corrugated tin sunshade the length of the front (the `tin` scan, its ridges down the slope) on seven steel brackets, its maroon fascia, and two tube lights on the wall under it in the house’s own batch;
- the rolled-up steel shutter’s box over the doors, in the same tin, its guides down either side and its bottom slat with the pull handles;
- the step in Kota stone (the `slab` scan; plain stone on `low`), the kolam on the forecourt’s paving before it;
- the gate’s Meshy banana plants (`public/models/dickansh/gate/`, their lighter copy on `low` and `mid`) either side of the doors, narrowed across the wall’s line so no leaf comes through, one instanced draw, with walk solids (`plan.js` `TIFFIN.plants`);
- the gate’s Meshy tiffin cart on the forecourt in place of the box on wheels;
- the city kit’s AC unit (Quaternius, CC0) high on the front by the north corner, on brackets (not on `low`);
- the walls washed a pale turmeric over the plaster with the house’s green dado along the front’s foot; the windows lined in anodised frames with mullions, a transom and granite sills; the benches welded steel with slats and a rail; the board clear of the parapet’s lip.

On `mid` and up one warm lamp under the sunshade’s lip lights the step, the doors and the plants (kept in the house’s group: a light hidden would rebuild every material).

## The doors

`tiffin/doors.js` (new) on `tiffin/doorway.js` (new, pure, tested):

- **The front’s pair** is the city kit’s glass `Door_2` (a bronze frame with a kick plate round a pane, a long pull at the meeting edge), in an anodised frame lining the opening with a stop under the head, over a steel threshold. They open inward as anyone comes within 2.6 m of the doors’ middle, from either side (you, the camera following you, the house’s people), and shut behind them, eased on the world’s clock (`pacing.js` `follow`, faster opening than closing), straight there under reduced motion. Both leaves are one instanced draw a material.
- **The kitchen’s swing door** is the kit’s panelled `Door_1` in the house’s green, with a round window ringed in steel and push plates on both faces, in teak jambs over a steel strip; it opens into the kitchen as anyone comes up to it and swings shut behind them. It opens one way: a leaf swung out into the hall stands where everyone walks up to it, and the walk can’t keep out of a leaf that’s sometimes there and sometimes not.
- **Seen in the browser** (`mid`, out of your own eyes): the front's pair shut from the step and open as you stand at them, seen from the hall; the swing door shut from across the hall and standing open into the kitchen as you come up to it and from the kitchen's side. The first time the shut swing door came into view its new shader was still being readied behind the frame (the frame guard, `lib/three/frameGuard.js`), so for a moment in software GL the doorway showed only its window's ring; waited for, the leaf is there. The kit's panels are one-sided, so the leaves are drawn on both faces.
- **The walk agrees with what’s drawn**: `plan.js` `doorSolids` keeps the walk out of each leaf where it stands open; the guests’ way in and the kitchen’s way to the coffee counter were moved clear of them (`NODES.in`, `NODES.swingKitchen`), and the plan’s walk test passes every route.
- **The mansion**: its front doors already stand open as studded teak leaves with their own walk solids (`granbyplan.js` `FURNITURE`, `mansionrooms.js` `doorLeaf`), and its inner doorways are open frames by design; nothing there was put right in this lane.

## His photos

Six more frames on the house’s one atlas (`tiffin/photos.js`), no draw more: three over the south tables past the wash basin, one on the front wall’s inside by the north tables, and two outside under the sunshade at either end of the front, each away from any lamp or garland. They show his photos from the sealed set once it opens. Today’s sealed set holds no photos (no `public/dickansh/sealed/` files on `main` or any Dickansh branch), so every frame shows its painted stand-in until the owner runs `node scripts/dickansh-seal.mjs --photos <folder> "<password>"` on the computer that has them ([the steps](his-world-2026-12-13.md#the-owners-steps)) and commits the result.

## What it costs

`low`, 1280 × 800, draws across the frame’s passes:

| place | draws | triangles |
| --- | --- | --- |
| from across the court | 418 → 395 | 1,224k → 1,161k |
| the hall | 223 → 216 | 506k → 484k |
| at the tawa | 90 → 91 | 114k → 114k |

The chairs were 32 draws, a mesh each; they are instanced a table at a time now (one draw for all 32 had one bound over the whole hall and was drawn whole from the kitchen, 107k triangles more at the tawa), and on `low` they and the fans wear lighter copies (`scripts/dickansh-lods.mjs`: the chair 3,356 → 1,200 triangles, the fan 7,998 → 3,000), which pays for the front’s new models (the cart 11.5k, the banana plants 6.5k each). The tawa’s one draw more is a two-box textured mesh of the house’s kit that comes into its view; it wasn’t named in the time (a census of what’s in the frustum, before and after, in `lab/`), and the triangles there are as they were. Programs from the court 188 → 192 (the doors’ and the front’s materials, the instanced draws’ own); textures 276 → 282 (the doors’, the AC’s and the gate’s models’ maps). Downloaded: the gate’s lighter banana plant and cart (0.3 and 0.7 MB, already the gate’s; cached if you came through it) and the city kit’s door and prop files (0.19 and 0.77 MB).

## Left

- Read on a real chip and a supported tablet: the flips here are software GL’s, at 30 frames a second; at 60 the fans’ blades move half as far a frame.
- On `low`, the doors’ meeting stiles keep about 0.2 % of the frame flipping with the party calm or not (above); the next measure is the stiles’ faces with the party’s lights turned off one at a time.
- The beat’s kick on the glow out at the party, and the inflatable dancers seen through the hall’s window, are the party’s lane’s to judge.
- His photos wait on the owner’s `--photos` step.
- No gen3d job was filed: the board, the shutter and the sunshade are made in code to their real sizes, the shutter and the sunshade in the `tin` scan. A painted tin signboard or a tea counter for the forecourt would be the first jobs if a model is wanted (`desktop-jobs`).
- `high` and `mid` at 1920 × 1080 were not measured this round.
