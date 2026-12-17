# The hands: one grammar for every fight

2026-12-17. The input half of [the combat UX and UI design](2026-12-17-combat-ux-and-ui-design.md) (its section 9), written from part two of [the hands’ evidence](../evidence/combat-ui/2026-12-17-the-hands.md) as the lane’s manager judged it on #3001 (the grammar, 7800038382; the judgement, 7800563178; the gate home, 7800662465). The table it describes is `src/lib/input/actions.js` ([its entry](../../architecture/fight-ui.md)).

## What was asked

The owner, 17 December 2026, of the lanes that build the fights: “make a UX and UI that's highly performant and combat looks like a modern game not form 2000s and isn't cluttered.” And of every lane: “everything must be photorealistic and AAA style”. A modern game lets a player change a key, hold a controller as they like, and never shows a prompt for a key they do not have.

## What is wrong today

Part one of the evidence, in short:

1. Two kinds of key: the universe map, the galaxy and the gunner’s seat read the letter a layout types (`e.key`), the Destroyer the key’s place (`e.code`). On a board that is not QWERTY a player’s hands move between fights.
2. The pad’s ↓ is the scan on the universe map and the gate home in the galaxy.
3. No controller is read at the Destroyer’s helm, its batteries, a fighter from its bay or in the duel; on foot a pad cannot fire or pick a trooper; at the guns it cannot pick a target or swap seats.
4. A tablet cannot reach the roll, the last target, the weapons by number and more.
5. No key aims the gunner’s guns.
6. Prompts name keys in words (“T target · C swap seats”, “Hold W”, “press J”), so a changed key or a pad makes them wrong.
7. One key means different things between fights a player moves between: `E`, `Q`, `Space`, `F`, `G`, `X`, `W` `S` and the arrows, the pad’s B, `Esc`.
8. Three dead zones: 0.18, 0.12 and 0.1.
9. No hold can be a toggle.

## The grammar

A key and a button mean one thing wherever you fight. A fight keeps its own extras where no verb fits (the jump, the scan, the map, the seat’s view, the jettison).

| the verb | keys | controller |
| --- | --- | --- |
| your weapon | `F`; the left button where the mouse aims freely | RT |
| the hold | `Z`, the right button where the mouse aims freely; in flight `S` (the brake) | LT |
| the burst | `Space` | A |
| more speed | `Shift` | A in flight (the boost); L3 elsewhere |
| the power | `G`, then `X`, `B`, `C` | B on its press; the big one B with LB held |
| act | `E`, `Enter` | X; held to leave a seat |
| the cycle | `R`; the numbers pick from its row; held, the special | Y; held, the special |
| last and next | `Q` and `T` | LB and RB (LB’s tap acts on its release) |
| move | `W` `A` `S` `D` | the left stick |
| point | the arrows, the mouse | the right stick; pressed, the lock in the duel |
| the way out | `Esc`: back one level, then the menu | Start |

Every fight binds by the key’s place (`e.code`). A prompt shows the visitor’s own legend: the browser’s layout map where it gives one, else the letter learnt from the key as it is pressed, else the place’s letter (`caps.js`). A prompt wears the cap of the hand last used (`padInUse.js`), shows both buttons of a chord, and shows nothing for a hand the code does not read.

## A table a fight

Bold is a change from today.

### Flight, on both maps

The mouse drags the nose, so its buttons do nothing new here: a left button that fired would fire on every turn.

| verb | action | keys | controller |
| --- | --- | --- | --- |
| your weapon | Fire (held) | `F` | RT |
| the hold | Brake | `S` | LT |
| the burst, more speed | Boost (held, **or a toggle**) | `Space`, `Shift` | A |
| the power | Crew power; big power; planet power | `G`; `X`; `B` | B; **B with LB held**; **X with LB held** |
| act | Go in or land | `E`, `Enter` | X |
| the cycle | Next weapon; one by number | `R`; `1`–`3` | Y |
| last and next | Last target; next target (held: what is on you) | `Q`; `T` | LB; RB |
| move | Throttle; roll | `W` `S`; `A` `D` | the left stick |
| point | The nose | the arrows; the mouse dragged | the right stick |
| the way out | Flight menu | `Esc` | Start |
| its own | Jump; scan (universe); gate home (**held 0.6 s**); seat; nav map; jettison; shield cell; ammo pack; portal gun; go below | `J`; `Z`; `U`; `V`; `M`; `K`; `4`; `5`; `P`; `L` | ↑; ↓; ↓ in the galaxy, **held 0.6 s**; ←; →; View; L3; R3 |

The gate home becomes a hold: `U`, or the pad’s ↓ in the galaxy, held 0.6 s, drawn as the powers’ ring; a tap shows the prompt to hold. It changes no rule of the gate.

### The gunner’s seats

| verb | action | keys | controller |
| --- | --- | --- | --- |
| your weapon | Fire (held) | `F`, the left button | RT |
| the hold | Hold the sight (**or a toggle**) | `Z`, the right button | LT |
| the cycle | **Swap seats** | **`R`** (`C` kept) | **Y** |
| last and next | **Last target**; pick a target | **`Q`**; `T` | **LB; RB** |
| point | Aim | **the arrows and `W` `A` `S` `D`, eased as the nose’s fine aim**; the mouse | the right stick, **at `padShape.js`’s dead zone** |
| act | **Leave the guns, by a hold** | **`E` held** | **X held** |
| the way out | **Back one level** | `Esc` | **Start** (B is no longer read while held) |

### The Star Destroyer’s helm

| verb | action | keys | controller |
| --- | --- | --- | --- |
| move | Engines; wheel | `W` `S`; `A` `D` | **the left stick** |
| point | The bow; the wheel | `↑` `↓`; `←` `→` | **the right stick** |
| the hold | **Engines astern** | **`Z`, the right button** | **LT** |
| the power | **Use the attack in hand**; the orbital strike asks for its own aim (the ground target has no key) | **`G`** | **B** |
| the cycle | **The attack in hand**; one by number | **`R`**; `1`–`5` | **Y** |
| last and next | **Last target**; next target | **`Q`**; `T` | **LB; RB** |
| act | Take and leave the helm | `E` | **X** |
| the way out | **Back one level (it no longer leaves the ship)** | `Esc` | **Start** |
| its own | Its next gun | `P` | **→** |

### A battery’s seat

| verb | action | keys | controller |
| --- | --- | --- | --- |
| your weapon | Fire (held) | **`F`, the left button (not `Space`)** | **RT** |
| the hold | **Hold the sight** | **`Z`, the right button** | **LT** |
| last and next | Last battery; next battery | **`Q`** (`[`, Shift+`Tab` kept); **`T`** (`]`, `Tab` kept) | **LB; RB** |
| point | Train and elevate | the arrows and `W` `A` `S` `D`; **the mouse** | **the right stick** |
| act | **Leave the battery, by a hold** | **`E` held** | **X held** |
| the way out | **Back one level** | `Esc` | **Start** |

### A fighter from the bay

It turns on `A` `D` until the capital lane gives it a roll.

| verb | action | keys | controller |
| --- | --- | --- | --- |
| the burst, more speed | Boost (held, or a toggle) | **`Space`**, `Shift` | **A** |
| move | Throttle; turn | **`W` `S` (not the nose)**; `A` `D` | **the left stick** |
| point | The nose | **the arrows (not the throttle)** | **the right stick** |
| the hold | **Brake** | **`Z`, the right button** | **LT** |
| the way out | **Back one level** | `Esc` | **Start** |

### The duel

| verb | action | keys | controller |
| --- | --- | --- | --- |
| your weapon | Strike; held past 0.35 s, the heavy one | `F`, the left button | **RT** |
| the hold | Guard (**or a toggle**) | **`Z`**, the right button | **LT** |
| the burst | Dodge | `Space` | **A** |
| more speed | Run (or a toggle) | `Shift` | **L3** |
| the power | **The Force’s four** | **`G` `X` `B` `C`** | **B; with LB held, the big one** |
| act | **The finisher, when offered** | **`E`** | **X** |
| the cycle | **The form**; one by number; **held, the form’s special** | **`R`**; `1`–`7`; **`R` held** | **Y; Y held** |
| last and next | **The opponent** | **`Q` `T`** | **LB; RB** |
| move | Step | `W` `A` `S` `D` | **the left stick** |
| point | **The camera; pressed, the lock** | **the arrows**, the mouse | **the right stick; R3** |
| the way out | Pause | `Esc` | **Start** |

The saber lane is asked whether the form’s special is better as guard and strike together; the table changes if so.

### On foot

Held by the characters in the open world lane (#3001, 7800686162), which sends the rows it wants under the grammar; until then the table keeps the foot as found.

## What a tablet reaches

Left as found here. The tablet’s grid of controls is drawn with the combat UI’s frames and written in the design’s second amendment.

## What is built, in order

1. `src/lib/input/`: the table, `remap.js`, `caps.js`, `padShape.js` (#3346).
2. Flight on both maps and the gunner’s seats bound from the table through `remap.js`, by place; the gunner’s keys and pad; the LB chord; every key named in words read from `caps.js`; boost and the sight as stored toggles; the gate home held. A visitor on a QWERTY board who changes nothing notices nothing, and what is kept under `tp-universe-controls` still holds.
3. The Controls page, with the game UX and UI lane, which holds the settings’ pages.
4. The stations and the duel, as their files become this lane’s; the foot by its own lane.

## What is tested, and how it is checked

- `src/lib/input/actions.test.js` and `scripts/hands-table.test.mjs` hold the table to the code; once a fight is wired, nothing in it is left “not yet read”.
- `remap.test.js`: a change and its undo is the default; no clash in the defaults but the one by map. `caps.test.js`: the legend’s order, the families, nothing for an unread hand. `padShape.test.js`: never outside −1 to 1, nought inside the dead zone, monotone; proved in Lean with the wiring.
- `scripts/flight-probe.mjs`, `scripts/touch-flight-check.mjs` and the gunner’s check pass; each wired fight is flown once by keys, once by a pad and once on an AZERTY layout.
- A supported tablet by touch at 1180 × 820 and 820 × 1180. Phones stay on the Classic site, and nothing here opens a way in.
