# Dickansh’s world: the mela’s people (2026-12-13)

The people lane’s second round: a crowd round the mela’s stalls and riders in the giant wheel’s cars, where there was no one. With it, written down and not done: the drummers’ strike clip to ask for, and the Tiffin House’s regulars’ faces to make.

## What changed

- `melapeople.js` (new, pure, tested): who stands where. A keeper behind each of the twelve stalls’ counters (`counter.idle`) and up to three at it, buying (stood or waiting, facing the counter, kept off the bulbs’ poles), dressed from the party’s guests (`herodress.js` `guestOf`: sarees, half sarees, lehengas, kurtas, shirts). Strollers on two round-ended loops up and down the street (`alongLoop`: up one side, a half circle across, down the other, so the way they face never snaps), a third of them the other way round, at 1.05 to 1.4 m/s. Two riders in every other car of the wheel (`riderAt`: sat with the hips on the tub’s middle, facing the street, the car level as it goes round). On `low`, a keeper and one customer a stall, six strollers, riders in every fourth car.
- `melacrowd.js` (new): draws them on the party’s crowd (`herocrowd.js` on `lib/three/crowd.js`: a draw a body, the far cut past 10 m, every body far on `low`), the strollers walked at their pace (their stride matched to it), the riders turned with the wheel, nothing allocated a frame. Nobody is drawn while the eye is more than 120 m from the fair’s middle: a probe that draws nothing tells it where the camera is (`onBeforeRender`), since the crowd’s copies aren’t culled one by one, and the party, 150 m up the street, would otherwise pay for them.
- `granbymela.js` and `melaplan.js` (the party-look lane’s files, three lines and two numbers): the crowd built, updated and disposed with the mela; the cars hang 1.85 m under the rim (from 1.6; the wheel’s test keeps the lowest car’s floor 0.3 m over the deck, so 1.9 is the most) in a tub 0.75 m deep (from 0.9), or a seated rider’s shoulders were under the rim and the head inside the canopy, and no one showed.

## How it was looked at

Strips through the scene’s dev hook, the clock held and stepped in the scene’s own 50 ms steps, the camera put where each group is: the rail’s view of the mela, along the west stalls, up the street from the arch, the wheel and its cars close, and on foot under the arch; at `mid` and `low`, 1280 × 800, software GL. Seen: customers in their silks at a counter with its keeper behind it; strollers walking the street with a stride that keeps to it, turning at the loops’ ends; and, after the cars were hung lower, two riders a car, heads under the canopy, as the wheel turns. Before the change the riders were there and hidden by the car.

## Cost

Draws and triangles a frame, `main` (`1bc59180`) → this branch, 1280 × 800, software GL.

At the party, where the mela’s people are hidden (`node scripts/dickansh-cost.mjs --tiers low,mid --places party,party-foot`, each against a warmed dev server):

| tier | place | draws | triangles |
| --- | --- | --- | --- |
| low | party (overview) | 227 → 228 | 693,209 → 693,107 |
| low | party-foot | 199 → 197 | 697,023 → 696,923 |
| mid | party (overview) | 307 → 307 | 1,654,457 → 1,656,047 |
| mid | party-foot | 286 → 286 | 1,713,240 → 1,713,240 |

At the mela (the dev hook’s `cost`, read after each strip; the cost script has no mela place):

| tier | view | draws | triangles |
| --- | --- | --- | --- |
| low | the rail’s view | 111 → 117 | 634,075 → 739,145 |
| low | the wheel | 116 → 122 | 643,699 → 748,769 |
| low | on foot under the arch | 110 → 116 | 646,071 → 751,141 |
| mid | the rail’s view | → 194 | → 1,496,205 |
| mid | the wheel, close | → 209 | → 1,656,661 |
| mid | on foot under the arch | → 189 | → 1,515,277 |

- On `low`, 35 people, every one the far cut (3,000 triangles): 105k triangles and 6 draws more, as counted.
- On `mid`, 74 people (40 at the stalls, 18 strollers, 16 riders): 222k triangles all far, 9k more for each within 10 m of the eye. `main`’s run at `mid` read 881k at the party’s overview where every other run reads 1.65M, and 576 draws at the wheel: its frames weren’t the party’s settled ones, so no `mid` before is given (Left).
- Bytes: no new file (the people are the crowd’s own models); about 13 KB more code.

## Left

- A `mid` count of the mela on `main` to set against this branch’s: the run here read the party unsettled (above).

In Dickansh’s world’s hand-off (`docs/superpowers/HANDOFF-dickansh.md`): the mela’s people (no merry-go-round riders, no queue at the wheel, no players at the games’ stands, the strollers kept to the street), the drummers’ strike clip’s request, and the regulars’ faces (prompts in `scripts/meshy-people.mjs`, not made).
