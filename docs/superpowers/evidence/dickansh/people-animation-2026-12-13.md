# Dickansh’s world: its people, rigged and moving (2026-12-13)

The people-animation lane of the Dickansh pass (pull request #2016). The owner’s words: the people’s animations “rigged properly”. What was filmed, what was wrong, what changed and what it costs.

## How it was looked at

Strips of frames a quarter or half a second apart, the clock held and stepped through the scene’s dev hook (`window.__dickansh`: `hold`, `render(ms, T)`), the camera put where each group stands by the scene’s `onBeforeRender`, at `mid`, 1280 × 800, in headless Chromium on SwiftShader; `main` from a worktree for the before. And one person at a time, each candidate clip baked as the crowd bakes it, from the front and the side, to choose clips by eye. The scripts were a session’s own, in its scratch folder; the pictures are not committed.

Counts from `node scripts/dickansh-cost.mjs --tiers low,mid --places party,party-foot,tiffin-hall` (draws and triangles across a frame’s passes, software GL: counts, not frame times).

## What the strips showed on `main`

- **The Tiffin House’s guests sat and ate standing.** The house’s crowd baked only the clips its people start in (stood, and the cooks’ work), so a guest put on a chair to sit or eat, and the server carrying a plate, played the first clip baked: guests stood in their idle among the chairs, and the server glided with the plate floating before him.
- **The cooks swung an axe.** Their clip was the library’s `chop` (TreeChopping), an overhead swing, at the tawa and the stove; their towel was a white slab (12 × 50 × 30 cm) off the shoulder.
- **The crowd cut between dances.** At a drop the whole floor switched to hands up in one frame (the strip between 2.50 and 2.75 s), and a walker’s stride played at the clip’s own pace whatever its pace on the ground.
- **The walker as Han was the universe’s built stand-in** (blocky, mitten arms): Han’s model is the 2017 game’s, which only the asset bucket serves, so where it can’t be had (this container, a visitor whose network blocks the bucket) the stand-in walked. On the site with the bucket the game’s Han loads (10 MB).
- **Read well:** the hero’s strut down the carpet and his dances, the showmen and groomsmen round him (skeletons, blended), the flag dancers.

## What changed

- `lib/three/crowd.js`: a copy given a new clip mixes its old pose out over 0.35 s (`fadeAt`, smoothstep; both poses skinned in the shader only while it fades); a change of rate keeps its place in the clip; a walk given its pace plays at its pace over its stride’s (`strideRate`, the stride measured from the clip’s own travel), so the feet keep to the ground; layered clips (`<legs>|<arms>`); `boneOf` for a copy’s hand. Proved: `proofs/Proofs/CrowdFade.lean`.
- `herocrowd.js`: a walking row is paced from how far it went (`paceOf`); the cooks work at a worktop (`counter.idle`), a seated guest eats with hands over the table (`sit.talk`), the server walks carrying (`walk.ual|drive`: the walk’s legs, the hands held before the chest); the towel is draped over the shoulder, down the chest and the back (`drapedTowel`).
- `tiffin/staff.js`: every clip the house’s people are put in is baked up front (`STAFF_CLIPS`); they turn eased the short way (`tiffin/staffmove.js`, proved in `proofs/Proofs/StaffTurn.lean`); the plate rides on the server’s hands (`boneOf`); a seated guest’s body stands on the seat’s spot, so the hips land on the chair.
- `crew.js`: a crew whose model won’t load is one of the site’s own people in your look; only Artoo is the built stand-in.
- `heroset.js` (party-look’s file, one number): the party crowd’s `near` from 16 to 10 m.

## What the strips showed after

- The Tiffin House on a working day: the guests walk in with a stride that keeps to the floor and turn round the tables, the seated ones sit on their chairs at the tables, and those leaving walk out past the counter; the cooks work with their hands on the worktop, the towel over the shoulder. (Filmed in 50 ms steps: the scene steps at most 50 ms a frame, so a strip stepped half a second at a time walks everyone at a tenth of their pace.)
- The crowd at a drop eases into hands up over a beat’s part instead of in one frame.
- The walker, where Han can’t be had, is one of the site’s people (shirt and trousers in the default look), walking and settling into his idle.
- The server’s carry was looked at in the clip viewer, a plate placed by `boneOf` riding on both hands through the walk; it was not caught in the house itself (sitting down as a guest needs the walker at the chair).

## Before and after

Draws and triangles a frame, `main` (`e05941a9`) → this branch, 1280 × 800; the crowd’s part and the Tiffin House’s people’s from the measure’s breakdown by top-level part.

| tier | place | draws | triangles | the crowd (draws / triangles) | the house’s people |
| --- | --- | --- | --- | --- | --- |
| low | party (overview) | 224 → 224 | 684,768 → 684,840 | 16 / 271,208 → 16 / 271,280 | |
| low | party-foot | 218 → 195 | 678,887 → 686,919 | 16 / 271,208 → 16 / 271,280 | |
| low | tiffin-hall | 224 → 203 | 466,864 → 474,972 | | 4 / 21,056 → 4 / 21,104 |
| mid | party (overview) | 297 → 297 | 1,641,445 → 1,641,589 | 16 / 433,424 → 16 / 433,568 | |
| mid | party-foot | 298 → 275 | 1,734,414 → 1,700,388 | 19 / 541,424 → 18 / 487,568 | |
| mid | tiffin-hall | 309 → 289 | 1,005,796 → 1,025,904 | | 5 / 66,056 → 5 / 66,104 |

- The crowd on foot at `mid` was 541k on `main` today, not the 1.8M the hand-off quoted from an older run; `near` at 10 m takes 54k off it there, and the overview (every body far) is the same. The 72 to 144 triangles more are the draped towels.
- On foot, the walker here is one draw of 12,000 triangles (`folk-man`) where the built stand-in was about two dozen draws of a few thousand: 23 draws fewer at the party and 20 to 21 in the Tiffin House, 8k to 20k triangles more. Where the bucket serves the game’s Han, he is the game’s model as before.
- Bytes: the same files (the walker is `public/models/people/man.glb`, already the crowd’s); 10 to 65 KB more of code at the first place measured. `WORLD_MB` is unchanged.
- The layered carry adds one clip to the house’s bake (its bones a few hundred kilobytes of half floats at most); the fade adds two attributes a copy and, only while a copy fades, a second skinning.

## Left

In the hand-off, “Dickansh’s world”: the drummers’ strike, the elephants’ skeleton, the near and far cut’s pop.
