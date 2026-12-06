# The Tiffin House

**Date** 2026-12-06 · **Area** worlds (Dickansh’s world, Granby Ct) · **Status** approved by the owner in chat, 2026-12-06

## What the owner asked for

The dosa game as it stands is a flat screen opened from the party’s rail. The owner wants it in the world, in 3D, and as a whole restaurant:

- a restaurant on Granby Ct you walk up to and into: the **Tiffin House** (its full name, the family’s, is sealed with the world’s names: `src/components/dickansh/names.js`’s `house` and `houseTe`), serving Telugu tiffins and meals;
- **eat there**: sit at a table, a server takes your order, the kitchen makes it, the server brings it, you eat and pay;
- **work there**: walk to the back, get a job and cook, in the way of Papa’s order-and-cook games (our own game, our own art), fully 3D;
- good models, textures and sounds from online (CC0), fetched ahead and committed.

His answers in chat (2026-12-06): its own building on the court; walk to a station, then cook there in a close-up; tiffins and meals; days, rank, tips and unlocks.

## Where it is

The neighbour’s lot east of the turning circle (`COURT.houses`, x 31, z 78, its front to −x) becomes the Tiffin House: the house nearest the mansion’s gate, across the court from the party. The lot keeps its side and back walls; its front is open, a forecourt with steel benches, a tiffin cart, the board lit over the door.

- **The building** (`tiffin/plan.js`, pure, tested; walked by the party’s walk): one storey, 14 m deep (x 24 to 38) by 18 m wide (z 69 to 87), its floor a step up (0.15 m), the doors in the middle of the front (x 24, 2.4 m wide).
- **The dining hall** (x 24 to 32): six tables of four, plastic chairs, a hand-wash basin, the cash counter by the door with the order window, menu boards, ceiling fans, tube lights, a calendar and a Lakshmi picture over the till, a toran over each doorway.
- **The kitchen** (x 32 to 38), through a swing door and a pass window over a steel shelf: the tawa, the idli steamer, the fryer’s kadai, the stove’s two burners, the plating table in the middle, the coffee counter, steel shelves, sacks, gas cylinders, the ticket rail over the pass.

## Eating there

1. Near a free chair, **F sits you down**. The camera comes down to your seat over the table.
2. The server walks over with the **menu card**: Tiffins, Meals, Drinks, in Telugu and English, with prices in rupees. Pick what you want; **Order**.
3. The server takes the ticket to the pass and hangs it. The cooks make it at the stations, where you can see it (a dosa browning on the tawa, vadas in the oil, steam off the idlis).
4. The server brings it out: on a steel plate, a banana leaf for meals, coffee in a tumbler and davara. **Click a dish to eat it**, a bite at a time.
5. **Ask for the bill**, pay at the table, get up. Eating a meal earns `tiffin`.

## Working there

The manager stands at the cash counter. **F: Ask for a job** puts your apron on and starts **Day 1**.

- **Guests** come in through the door over the day, more each day, and queue at the order window. At the window, **F takes the next order**: the guest says it and its ticket goes on the rail (the HUD’s rail; each ticket shows what it needs and the guest’s patience).
- **Stations.** Walk into the kitchen to a station; **F works it**. The camera comes down over the station, the walk waits, and the HUD shows that station’s controls; Esc steps back. A station lists the items the open tickets need from it; pick one and make it:

| station | makes | steps |
| --- | --- | --- |
| tawa | the dosas, pesarattu, MLA pesarattu, onion uttapam | pour (hold), spread (circle), cook (watch it brown, stop it in the golden band), toppings (tap the right ones), fill, fold |
| steamer | idli | fill the moulds (hold each), steam (stop in the window) |
| fryer | medu vada, punugulu, mirchi bajji, poori | drop the right number, fry, turn once, lift at golden |
| stove | upma, pongal, pappu for the meals, Hyderabadi biryani | add in the recipe’s order, stir (circle), simmer, the biryani sealed on dum |
| plating | every plate and leaf | the right base, each side ladled to its amount (hold) |
| coffee | filter coffee, Irani chai | decoction, milk, sugar, the long pour back and forth for the froth |

- **Serve.** A ticket whose items are all made is plated, then served at the window: the guest scores the wait and each step, out of five stars, tips, and goes to a table to eat (they sit and eat at the hall’s tables).
- **The day ends** when every guest is served or has walked out: guests, stars, tips, points. Points raise your **rank**; each rank unlocks dishes (the first day has plain and masala dosa, idli, medu vada and filter coffee; the meals and the biryani come last) and **decor** for the hall (marigold torans, a brass lamp, film posters, a neon sign, a bigger board). Saved as `tp-dickansh-tiffin`. A five-star ticket earns `cook`; reaching the last rank, `owner`.

## The rules: pure and tested (`src/components/dickansh/tiffin/`)

- `menu.js`: `DISHES` (id → `{ name, te, price, kind: 'tiffin' | 'meal' | 'drink', station, serve: 'plate' | 'leaf' | 'tumbler', sides, rank, secs }`), `SIDES` (the chutneys, sambar, podi and ghee, gongura, avakaya, curd, appadam, salan, raita), `RANKS` (`{ name, points, dishes, decor }`), `unlockedAt(rank)`.
- `day.js`: `planDay(save, seed)` (the day’s guests: when each comes, their patience, their order from what is unlocked, harder as the rank rises), `rate(ticket, results, waited)` (stars, tip, points, notes), `endDay(save, served)` (the new save, a rank up, what it unlocked), `load(raw)` and the save’s shape (`{ v: 1, day, points, tips, best, served }`).
- `stations/`: one file a station, each `create(dish, opts)` → `{ step, controls(), act(type, value), tick(dt), view(), done, score() }`. `controls()` says what the HUD shows now (`hold`, `circle`, `choose`, `wait`, with its label, options, target and value); `act` takes `hold-start`, `hold-end`, `circle` (radians turned), `tap` (an option), `next`; `view()` is what the 3D close-up draws (the batter’s spread, its browning, the oil’s pieces, the pot’s level); `score()` is `{ total: 0–100, parts, notes }`. Pure, seeded where random, tested.

## The scene

- `tiffin/house.js`: the building, inside and out, on `herokit.js`’s kit where it can be and the CC0 models where they earn their place, its board painted by `signs.js` `paintSign` (Telugu held for `teluguReady()`).
- `tiffin/kitchen.js`: the stations, each with its close-up view and the live food drawn from its station’s `view()`.
- `tiffin/food.js`: the dishes as they are served (dosa, idli, vada, poori, the meals on a leaf, biryani, the katoris and the tumbler), drawn in code.
- `tiffin/staff.js`: the server, the two cooks, the manager and the guests on the party’s crowd (`herofolk.js`), walking the hall’s routes (`plan.js`’s waypoints), with new poses in `hero.js`: `sit`, `eat`, `carry`, `stir`, `stand`.
- `tiffin/run.js`: the controller the stage runs: what you are near and what F does there, the guest’s meal, the job’s day, the station close-up (its camera, its pointer), the sounds.
- `tiffin/TiffinHud.jsx` and `tiffin.css`: the prompt, the menu card, the bill, the ticket rail, each station’s controls, the day’s card, all in the world’s HUD kit, 44 px targets, keyboard and touch.
- `tiffin/sfx.js`: the sounds through `src/lib/audio.js`’s outputs (sizzle, frying, the steamer, the stove, the pour, steel on steel, the bell, the till, the hall’s murmur).

The old flat game goes: `dosa/DosaShift.jsx` and its rail button are retired, and the lawn’s dosa stall points across the court. `tp-dickansh-dosa` stays readable; `dosa` is earned by a shift graded A or better.

## Assets (all CC0, fetched by `scripts/tiffin-assets.mjs`, committed)

- **Models**, Poly Haven, meshopt-compressed with 512 or 1K WebP maps, under `public/models/dickansh/tiffin/`: the ceiling fan, monobloc chairs, steel shelves, LPG cylinders, brass and enamel pots, a brass pan, jugs, a wall clock, crates, baskets, a chalkboard, bananas and lemons.
- **Textures**, Poly Haven and ambientCG, under `public/dickansh/tex/`: the hall’s floor tiles, the kitchen’s wall tiles, granite for the counters, brushed steel, plaster, painted wood, each with a `-sm` copy.
- **Sounds**, Freesound’s CC0 uploads, trimmed and encoded small, under `public/dickansh/sfx/`.
- Each credited in `public/cc0/README.md`.

## Cost

The house and its kitchen are built only when you are near (`herostage.js` builds the venue on demand; the house is built the first time you walk out past the gate, and let go on `low` as the venue is). The models are fetched when it is built. On `low`, the hall’s props are the kit’s, not the scans.

## Order of work

1. The building, walking in, the staff and eating a meal.
2. The job: the day, the tickets, the tawa, steamer, fryer, plating and coffee.
3. The stove, the meals and the biryani, the ranks, unlocks and decor; the flat game retired.
