# Materials: the Cargo tab, a hull patch and a station’s works

Lane C2, 2026-12-05, `claude/materials`. Taken by `node scripts/materials-check.mjs` (the after) and the same script with `--before` on `main` at `1202ca53` (the before), in software GL (SwiftShader), flying the RV with a mixed hold put aboard: 4 iron, 4 scrap, 1 alloys, 1 components, 2 hull patches (after only: the good is new), 3 spice from the Star Wars galaxy, 1 pure void crystal from 31 sectors out, 1 contraband. The RV’s Mk I hold has room for 16, so the last of those didn’t fit. Desktop 1280 × 800; phone 390 × 844 at 2×, touch. Retaken the same day after review: the first after pictures were scrolled by the check itself (it scrolled the hold into view), which put the headers under the body’s top fade. The check no longer scrolls, and says the tab opens at its top with no fade over the head.

| picture | what it shows |
| --- | --- |
| `cargo-desktop-before.jpg`, `cargo-phone-before.jpg` | the Cargo tab on `main`: a name and a count in a tile, every good alike |
| `cargo-desktop.jpg`, `cargo-phone.jpg` | after: a card a good, with its icon and colour, its story (“Found 31 sectors out, in Ship graveyard”), its price at base, the best price at a station you know, what it makes, and the hold’s room filled by family. On a phone the hold comes before the money’s record |
| `cargo-desktop-patched.jpg`, `cargo-phone-patched.jpg` | a hull patch used from the tab: the hull’s wear from 60 % to 30 %. On the phone the cards have scrolled to the patch, and the hold’s head (its title, room and worth, the family bar) stays pinned at the top, drawn over the kit’s edge fade |
| `market-desktop-before.jpg` | a dock’s Market tab on `main` (the Core’s exchange) |
| `market-desktop.jpg`, `market-phone.jpg` | after: each good’s icon, colour, grade and what it makes; the names no longer squeezed by the buttons in the narrow panel |
| `works-desktop.jpg`, `works-phone.jpg`, `works-*-made.jpg` | the station’s refinery and workshop under its goods: 4 scrap made into 2 components for 20 ¢ |

## The numbers

| check | desktop | phone |
| --- | --- | --- |
| cards in the Cargo tab | 7 | 7 |
| a patch’s mend | 60 % → 30 % | 60 % → 30 % |
| goods on the board with an icon | 12 | 12 |
| the works: 4 scrap → components aboard | 1 → 3 | 1 → 3 |
| sideways scroll | none | none |
| the tab opens at its top, no fade over the head | scrollTop 0 | scrollTop 0 |
| the hold’s head, scrolled: from the body’s top, its z-index | 0 px, 2 | 0 px, 2 |
| page errors | 0 | 0 |

On `main` the phone pass didn’t open the dock’s panel in time, so there’s no phone “before” of the Market tab.

The economy’s bounds (`src/components/universe/market/works.test.js`): refining at base prices pays at most a fifth over the raw, after the fee. A hull patch takes 88 ¢ of goods and fee at base. It mends 30 % of the wear, worth 30 ¢ of a dock’s repair at Mk I and 138 ¢ at Mk V.

## Round two: a tier’s parts, the works’ flow, a galaxy port

2026-12-06, the same script and setup (30 of 30 at both sizes; 32 of 32 after review, below), with the engines granted at Mk II and one drive coil put aboard for the Hangar’s picture. The round-one pictures above were retaken in the same run; they show the same as before, the Market tab with 13 goods now that the parts are on the board.

| picture | what it shows |
| --- | --- |
| `hangar-desktop.jpg`, `hangar-phone.jpg` | the Hangar’s Systems tab: the engines’ Mk III takes 2 drive coils, 1 aboard and 1 short (in amber), made at industry, military or research stations’ works; its button names what to bring |
| `works-desktop.jpg`, `works-phone.jpg` | a dock’s works: each recipe’s sale price here and the room a batch frees; the scrap’s with − 1 + and an all; the plating’s dimmed, saying “Needs 1 more alloys” |
| `works-*-made.jpg` | after the scrap’s “All 2 · 20 ¢” |
| `port-desktop.jpg`, `port-phone.jpg` | Tatooine’s port in the Star Wars galaxy (a frontier post, `galaxyPort`): its works run scrap into components, hull patches and hull plating, the planet drawn behind (retaken after #1670, below) |

| check | desktop | phone |
| --- | --- | --- |
| the Hangar names the engines’ Mk III parts, aboard and short, and their works | yes | yes |
| the scrap’s recipe has a count | yes | yes |
| the plating’s recipe says what’s missing | “Needs 1 more alloy” | the same |
| the market’s panel ground opaque (after review) | alpha 1 | alpha 1 |
| the works’ all: 4 scrap → components aboard | 1 → 3 | 1 → 3 |
| Tatooine’s port: recipes run | 3 | 3 |
| page errors | 0 | 0 |

The hours to Mk V do not move: a tier’s parts count at their base off its credits, so its whole price is still `TIER_PRICE`, the figure `ships/pacing.js` works from, and `ships/pacing.test.js` passes unchanged.

### After review (2026-12-06)

- **Names for a count.** A good's name now follows its count (`market/goods.js`'s `goodName`, with `one` and `many` where its own name won't do): “1 alloy + 1 component → 1 hull patch”, “Needs 1 more alloy”, “1 drive coil”, “Bring 4 pure void crystals”. Mass nouns stay as they are (“1 titanium”, “2 scrap”).
- **An opaque sheet.** A panel holding a market lays its glass over an opaque ground (`places/market.css`). The panel's glass, `--glass`, comes from `--nav-bg`, which is itself see-through, so the hold's gauge and the ship read through it on a phone. The check reads the panel's background as opaque (alpha 1) at both sizes.
- **`port-desktop.jpg` and `port-phone.jpg` were black from `main`'s galaxy NaN, and are retaken** (2026-12-06, after F1's hotfix #1670): Tatooine drawn under the ship, its labels where they belong, the port's works beside it. The check now counts it: the galaxy's camera finite and its scene drawn before the picture, and no seen label piled at the top-left (one off screen or behind the camera is parked there hidden, and isn't counted). 38 of 38 at desktop and phone size. The rest of this note is what was found before the fix.
- **The galaxy port's picture is still black, and that's not this lane's.** On `main` the galaxy's flight has the ship's speed and turn rates and the camera's position NaN from the page's load, before any autopilot, with the X-wing and the RV alike and no error. The renderer keeps drawing (7,000+ frames in two minutes), but from a NaN camera, so waiting for a frame doesn't help. The text stacked at the top-left (“…HOME”, “…SHORE”) is the galaxy's place labels (`.galaxy-label`), all projected to (0, 0) by that NaN. Routed to the coordinator; the check now notes it and doesn't count it. The port's works are what this picture checks, and they're there: three recipes.

## Round three: demand for what the works make

2026-12-06, the same script (44 of 44 at both sizes), the page's clock started a minute into an hour the Core's exchange posts an order (found by `contracts.js`'s `orderAt` through Vite, so the picture never waits on the hour's roll). Every picture above was retaken in the same run.

| picture | what it shows |
| --- | --- |
| `wants-desktop.jpg`, `wants-phone.jpg` | the Core's exchange, an industry hub, saying what it pays 1.25× for: iron ore, titanium, gas, drive coils and control boards, each with its icon; under it a held lot's story (“Refined at the Core”) |
| `order-desktop.jpg`, `order-phone.jpg` | its order beside the contracts: “Wanted here: 3 drive coils, brought in 60 min · Pays 612 ¢ on delivery · no deposit, nothing loaded” |

| check | desktop | phone |
| --- | --- | --- |
| the wants line names drive coils and control boards | yes | yes |
| goods on the board tagged “Wanted here” | 2 | 2 |
| the exchange's order | 3 drive coils, 612 ¢ | the same |

The works' trade in `ships/pacing.js`'s model (`worksRun`: drive coils' inputs bought where they're made, made for the fee, sold where they're needed), against the best trade it's weighed with, credits a minute:

| tier | hold | works | trade (unchanged) | combat | explore |
| --- | --- | --- | --- | --- | --- |
| Mk I | 10 | 21 | 64 | 41 | 67 |
| Mk II | 16 | 33 | 125 | 69 | 158 |
| Mk III | 24 | 41 | 192 | 85 | 240 |
| Mk IV | 36 | 46 | 227 | 122 | 312 |
| Mk V | 50 | 45 | 201 | 175 | 426 |

The works never beat the best other trade (`pacing.test.js` holds it), so the trade the pacing takes, and the hours to Mk V, don't move.

## Round four: a fight's aids, the shield cell and the ammo pack

2026-12-06, the same script (52 of 52 at both sizes then, 56 now; the second size a small tablet upright, 744 × 1133, since #1696 keeps phones on the Classic site, and retaken there on `main` with #1686's flight in), with a TIE fighter put 60 ahead (`__universeDebug.ram`) and locked, the shields knocked to 48 % (`hurt(60)`) and the heavy rack emptied. Every picture above was retaken in the same run.

**Retaken after review** (the same day, 56 of 56 at both sizes; the six `fight-*` pictures only). The first pictures showed two faults. The hold's gauge read 15/16 after both aids: they had left the hold, but the gauge is written only on its quarter-second timer in a live frame, so the scene now takes the aid from the hold itself and writes the gauge at once (`cargo/index.js`'s `gauge`). And the lock was gone in the after picture: the hunt had ended as the menu opened, as a frozen frame gave the hunters no ship, which a pack takes as its prey gone. The hunters are now held while the menu's up, so the fight is there when it shuts. The check asks for both.

| picture | what it shows |
| --- | --- |
| `fight-desktop-low.jpg`, `fight-tablet-low.jpg` | the HUD mid-fight: the TIE locked (its bracket and name, 60 off), the shields at 48 %, the heavy rack's pips empty, the hold 15/16 |
| `fight-desktop-cargo.jpg`, `fight-tablet-cargo.jpg` | the Cargo tab after both were used: “Shield cell spent: the shields at 88 %.”, then “Ammo pack spent: the heavy rack’s full again, 4 rounds.” |
| `fight-desktop-cell.jpg`, `fight-tablet-cell.jpg` | the HUD after, the moment the menu shuts: the same TIE still locked (59 off on the desktop, 58 on the tablet), the shields at 88 %, the rack's pips full, the hold 13/16 |

| check | desktop | phone |
| --- | --- | --- |
| mid-fight: locked, shields, the rack (desktop, tablet) | locked, 48 %, 0 of 4 | the same |
| a shield cell | 48 % → 88 % | the same |
| an ammo pack | 0 → 4 of 4 | the same |
| each spent from the hold | yes | yes |
| the fight carried on through the menu: the hunter there, still locked | yes | yes |
| the hold's gauge says the new count at once | 13/16 | 13/16 |

A fight with its aids in `ships/pacing.js`'s model (`combatWithAids`: a fifth more kills for 0.15 of an aid spent a fighting minute, each a shield cell's 136 at base and the works' 10 ¢ fee), credits a minute, against the two it's held under (`pacing.test.js`):

| tier | combat | combat with aids | trade | explore |
| --- | --- | --- | --- | --- |
| Mk I | 41 | 27 | 64 | 67 |
| Mk II | 69 | 61 | 125 | 158 |
| Mk III | 85 | 80 | 192 | 240 |
| Mk IV | 122 | 124 | 227 | 312 |
| Mk V | 175 | 188 | 201 | 426 |

The aids pay from Mk IV, as the patch does: a better ship's fights are worth keeping going. A fight with them never beats the best of trade and exploring, and the three-times rule holds with it. The pacing's own combat, and so its hours, don't move.

**The use rate is an assumption, not a knob.** `PLAY.aidsUsed` says how often a pilot reaches for an aid in a fighting minute; it is not there to tune the result. The first try assumed 0.3, an aid every three or four minutes, as if every fight ran the shields low. That isn't how a fight goes: the shields come back by themselves between hits (`scene.js`'s recharge, faster with the tier), so a pilot needs a cell only when a fight runs long or a pack when the heavy rack runs dry in one, about one fight in two, a fight being some three minutes. That's 0.15 a fighting minute, a cell every six or seven, which the model now assumes.

**At Mk I an aid costs more than the fight it buys.** A cell's 146 credits (its inputs at base and the works' fee) buy a fifth more of a fight worth 41 a minute, about 8: there a sensible pilot keeps the cell and breaks off, and the model's 27 a minute is what a pilot who used them anyway would earn. From Mk IV a fight is worth enough that the fifth more pays for the cell.

**The margin to watch is Mk V.** With aids a fight there makes 188 a minute against trade's 201: 13 credits, about 6 %, from a fight being the best earner at the top tier. A change that makes the aids cheaper or stronger, or a fight's pay higher, should be measured against it first (`pacing.test.js` fails if it's crossed).

## Round five: all of a kind sold at once

2026-12-06, the same script (72 of 72 at both sizes, desktop and a small tablet upright; retaken after review, see below). Docked at the Core’s exchange with titanium and ice put aboard beside the iron, the hold full.

| picture | what it shows |
| --- | --- |
| `kinds-desktop.jpg`, `kinds-tablet.jpg` | the Market tab’s chips under the station’s wants, a family held each, in its colour: “Sell all raw · 6”, “Sell all salvage · 3”, “Sell all refined · 1”; the Market’s “Hold 16 / 16” and, on the desktop, the HUD’s gauge 16/16 |
| `kinds-desktop-sold.jpg`, `kinds-tablet-sold.jpg` | after one press of the raw chip: “Sold 6 units for 122 ¢.” pinned at the foot of the panel’s view, over the goods, above its exits; the raw chip gone, the alloys still aboard; the Market’s “Hold 10 / 16” and, on the desktop, the gauge 10/16 (on the tablet the panel’s sheet covers the gauge; the check reads it there) |

| check | desktop | tablet |
| --- | --- | --- |
| the raw chip counts the raw units aboard | 6 | 6 |
| one press sells them all and leaves the other families | yes | yes |
| the wallet rises by what it says | 122 ¢ | 122 ¢ |
| the gauge and the Market agree, before and after | 16/16, then 10/16 | 16/16, then 10/16 |
| the line it says is in view, on top | yes | yes |

The total is the same as selling each unit by itself: `sellKind` calls `sellGood` a good after another, each sale taking a little off the next one there, and `trade.test.js` checks it against a twin market sold a unit at a time. A delivery taken on keeps its goods aboard (its units are left out of the chip’s count, and the line says how many were kept). The chip doesn’t say what it will pay before it’s pressed: see the hand-off.

**Retaken after review.** The first pictures had the HUD’s gauge at 11/16 beside the Market’s 16/16, and still 11/16 after a real sale took the Market to 10/16: the gauge is written on a quarter-second timer in a live frame, and the hold had changed under the panel. The scene now follows the market’s own change listener (`scene.js`’s `followHold`), so any change to the hold, a sale, a dump, the works or an aid, writes the gauge at once. And the “Sold …” line was in neither picture: it was the last thing in the Market tab, under the contracts, below the fold. It’s now pinned at the foot of the panel’s view while it says something, just above the panel’s own pinned exits.

## Round six: a family’s sale says what it pays

2026-12-06, the same script (74 of 74 at both sizes). The four `kinds-*` pictures above are retaken: each chip now ends with what it pays, “Sell all raw · 6 · 122 ¢”, “Sell all salvage · 3 · 117 ¢”, “Sell all refined · 1 · 28 ¢”; after the raw chip’s press the line says “Sold 6 units for 122 ¢.” and the wallet rose by 122, the chip’s figure (`data-quote` against the wallet, at both sizes).

The quote is `trade.js`’s `quoteKind`: the sale’s own loop (`payOf`, which `sellGood` now calls too) run over a dry ledger, so at one moment it is the sale to the credit (`trade.test.js`, on twin markets, at the Core and at a station that drifts, traded at and shocked). A press sells at the moment its render was drawn, as every button in the tab does, and the chip carries the moment it was quoted to its press, so its figure is what’s paid. Selling at the press’s own moment instead would not be: a quote against a sale 1 s and 5 s later, over 4000 random holds (generated stations and the Core, earlier trades, one to four goods of a family):

| sale after its quote | the same | paid more | paid less | most less | most more |
| --- | --- | --- | --- | --- | --- |
| 1 s | 3916 | 59 | 25 | 1 ¢ | 1 ¢ |
| 5 s (the tab’s tick) | 3624 | 285 | 91 | 3 ¢ | 7 ¢ |

So neither a one-second tick nor a re-quote at the press would make a figure on the chip safe to promise; selling at the quote’s moment does. Prices drift over hours, your trade fades over a quarter hour, and the sale price is floored, so a moment’s drift can cross a credit.

## Round seven: where a good is paid more

2026-12-06, the same script (84 of 84 at both sizes). What already made one good worth more than another was in the rules and nowhere on screen: an area that wants a good pays 1.4× for it at every station there (`areas.js`’s wants: the Dyson forge iron and titanium, Nebula reef components, Ship graveyard fuel cells, The Rime food and machinery…), and a kind of station that needs it 1.25× (`stations.js`). A card in the hold now says so, and how far the nearest such area is, as the tips say a distance; a held good’s row at a dock says it too, where that station doesn’t already pay more.

| picture | what it shows |
| --- | --- |
| `wanted-desktop.jpg`, `wanted-tablet.jpg` | the Cargo tab: iron “Paid 1.4× in Dyson forge, 6 sectors off · 1.25× at industry stations”, components “Paid 1.4× in Nebula reef, 1 sector off”, alloys “Paid 1.4× in Hero Reach, 2 sectors off · 1.25× at military stations”, hull patches “Paid 1.25× at frontier stations”; the spice, wanted nowhere, says nothing |
| `wanted-market-desktop.jpg`, `wanted-market-tablet.jpg` | the Core’s exchange: the components’ row “Paid 1.4× in Nebula reef, 1 sector off”; the iron’s row nothing of elsewhere, the exchange, an industry hub, already paying 1.25× for it |

| check | desktop | tablet |
| --- | --- | --- |
| the iron’s card names the forge and how far | 6 sectors off | 6 sectors off |
| its line in view, on top, nothing drawn over it (the gauge, the exits) | yes | yes |
| the components’ row at the Core names the reef | 1 sector off | 1 sector off |
| the iron’s row says nothing of elsewhere | yes | yes |
| the components’ line in view, on top, nothing drawn over it | yes | yes |

**The cost.** `wanted.js`’s `nearestWants` looks out ring by ring on the ship’s level (the Expanse’s regions are the same at every height) for every wanted good at once, stopping when all are found or at its reach. Over 300 sectors near and far out: reach 12, median 0.38 ms, p95 0.84 ms, worst 5.10 ms; reach 30, median 2.19 ms, worst 3.87 ms. Its worst is over 2 ms, so it never runs in a render or a frame: a sector is worked out once and kept (the last 16), and a menu asks for a new one at idle (`menu/useWantsNear.js`, `requestIdleCallback`), the line appearing when it’s ready. The reach is 12: from the Core the forge is 6 off, the reef and the Rime 1, a neighbourhood 2 or 3; far out, a good only a neighbourhood near the Core wants (medicine, alloys) finds none, and the card names the areas without a distance.

**No way there.** A trip goes to a place, and a far sector’s docks aren’t known till it’s made (`trips.js`), so the line has no “Fly there”: it names the area. A station’s own kind can’t be known from afar either, so the line names the kinds of station, not a station. Nothing is stored and no price moves; inside a pocket universe the nearest is never looked for (`wanted.test.js`).

## Round eight: orders seen from afar, and prices that answer you

2026-12-06, the same script (150 of 150 at three sizes: a desktop, a 1024 × 768 laptop, the 744 × 1133 tablet). Two things the market already did, said where a pilot decides what to carry.

**Orders at the stations you know.** A station’s order for a refined or made good it needs (`contracts.js`’s `orderAt`, since round three) was seen only while docked at it. The Cargo tab now lists this hour’s order at every station you know (`ordersKnown`), the nearest three first with a way to see all, each with its pay and distance, what of it is aboard and where it’s made, a Take and the deliveries’ own Fly there. Taken from afar (`takeOrder`), it’s the one shown or nothing: an order seen in an hour’s last second and taken in the next is gone (`contracts.test.js`).

| picture | what it shows |
| --- | --- |
| `orders-desktop.jpg`, `orders-laptop.jpg`, `orders-tablet.jpg` | the panel: “The Core’s exchange wants 3 control boards within 60 min · Pays 529 ¢ on delivery, this sector · 0 of 3 aboard · made at industry or research stations’ works”, and the two smugglers’ posts, told apart by their areas |
| `orders-desktop-taken.jpg` | taken from the panel: off it, and a delivery in the tab’s Deliveries |
| `orders-desktop-delivered.jpg` | the boards brought and delivered at the exchange: its pay on delivery, the wallet up by it |

**Your selling, answered.** Every unit you sell at a station takes 1.5 % off its price there, fading by half every 15 minutes (`prices.js`). A row now says so once it’s a twentieth or more (`yoursDown`): 20 food sold at the Core in four presses reads “Down 30% from your selling here · back to full in ~74 min”.

| picture | what it shows |
| --- | --- |
| `yours-desktop.jpg` | the food’s row before: nothing said |
| `yours-desktop-sold.jpg`, `yours-laptop-sold.jpg`, `yours-tablet-sold.jpg` | after 20 sold: the line, in view, nothing drawn over it |

**The pacing.** An order’s premium over just selling there is a fifth of its pay. Bounded above (the dearest good any station orders, the most units, one every ten minutes), it adds 13.8 credits a minute to trade: Mk I 64 → 78, Mk II 125 → 139, Mk III 192 → 206, Mk IV 227 → 241, Mk V 201 → 215. The widest gap between kinds of play stays 2.82 (Mk III, exploring against fighting), under the three times; `pacing.test.js` gains that bound as a test. No price, contract, yield or works number moved.

## Round nine: a press’s answer, said where it was pressed

2026-12-06, the same script (165 of 165 at a desktop, a 1024 × 768 laptop and the 744 × 1133 tablet). Round five pinned the Market tab’s answer to a press (“Sold 5 food for 30 ¢.”) at the foot of the panel’s view. Content scrolls under a pinned line, so on the tablet’s sheet it lay over whichever row was at the sheet’s foot (`yours-tablet-sold.jpg`, round eight). Padding the list only frees the last rows, and a toast over the canvas would lie on the Jump button and the Scan compass instead. Now `places/MarketAnswer.jsx` lays the answer over a line of text already there at the place pressed, for four seconds: a row’s last line under its name, a recipe’s, a job’s, the cover’s or the repair’s words, the head. It takes no room, so nothing moves; it lies on no button, and taps go through it. Where its place has gone (a row sold empty), it’s said at the row now where that one was, then over the station’s wants, then the head. A newer answer stands in an older one’s stead. A hidden status line says it to a screen reader (the checks read it there), and focus never moves.

| picture | what it shows |
| --- | --- |
| `answer-desktop.jpg`, `answer-laptop.jpg`, `answer-tablet.jpg` | one Sell on the food’s row: “Sold 1 food for 6 ¢.” over the row’s own last line |
| `answer-tablet-last.jpg`, `answer-desktop-last.jpg` | the last spice sold, its row gone: “Sold 6 spice for 1,731 ¢.” on the row now where it was, in view |

| check | desktop | laptop | tablet |
| --- | --- | --- | --- |
| the next row’s buttons before, while said, after (px) | 572, 572, 572 | 555, 555, 555 | 969, 969, 969 |
| on top, on no button | yes | yes | yes |
| gone after its four seconds, timed in the page | 4.03 s | 4.15 s | 4.34 s |
| a second press: one answer, the newer | yes | yes | yes |
| the last of a good sold: still said, in view | yes | yes | yes |

The four seconds are timed by the page’s own clock: the check’s round trips on a software renderer took seven or more, which a first run took for the answer lingering (a plain 4 s timer beside it read 4.01 s).

## Round ten: a fight’s aids, used in the fight

2026-12-13, the same script (190 of 190 at a desktop, a 1024 × 768 laptop and the 744 × 1133 tablet). A shield cell and an ammo pack were used from the Cargo tab, which pauses the fight: a chore, not a tool. Now 4 and 5 use them in flight, and the stick clicks L3 and R3 on a controller. On touch, a chip for each aid aboard shows in a fight, on the powers row, the nearest 8 px left of the crew’s power. One aid a press; a refusal spends nothing; nothing on foot, in a gunner’s seat, frozen under a menu, wrecked, going down, in a jump or on the map. What happened is said on the HUD’s note line in the Cargo tab’s words.

| picture | what it shows |
| --- | --- |
| `aids-tablet.jpg` | mid-fight on the tablet, a TIE locked: “Cell ×2” and “Pack ×1” on the powers row, under the Jump button, clear of the hold gauge and Scan (taken again in round eleven: Cell then Pack, on a solid ground) |
| `aids-tablet-landscape.jpg` | the same at 1024 × 768 on its side |
| `aids-tablet-used.jpg` | the cell chip tapped: the shields 44 % to 84 %, “Cell ×1”, the fight going on |
| `aids-desktop-used.jpg` | 4 held on the desktop: the same, said on the note line |

| check | desktop | laptop | tablet |
| --- | --- | --- | --- |
| a shield cell mid-fight (4 held / the chip tapped) | 44 % → 84 %, one spent | 44 % → 84 %, one spent | 44 % → 84 %, one spent |
| the fight carries on: the clock moves, the TIE still locked | yes | yes | yes |
| a pack with the rack full: refused, kept, “Already full.” | yes | yes | yes |
| no chip with the menu open | yes | yes | yes |
| the chips’ place, clear of Jump, the gauge, Scan, the throttle’s bar and every HUD button | | | x 388–516, y 869–921; on its side x 652–780, y 544–596 |

A controller’s L3 and R3 aren’t pressed here (an injected pad would put the whole run in pad mode); `market/aidUse.test.js` reads them, one aid a press.

## Round eleven: a fight’s aids in the galaxy too

2026-12-13, the same script (210 of 210 at the desktop, the 1024 × 768 laptop and the 744 × 1133 tablet), its galaxy step in `scripts/materials-galaxy-aids.mjs`. The galaxy’s flight had no aids: its Cargo tab said “Only out in space on the universe map.” Now 4 and 5, L3 and R3, the touch chips and the Cargo tab use them there, from the same crew’s hold: the two cells and the pack were put aboard on the map and spent at Tatooine. The chips now read Cell then Pack, as the keys do, on a solid ground (round ten’s at 0.78 let a label through).

| picture | what it shows |
| --- | --- |
| `aids-galaxy-tablet.jpg` | at Tatooine’s port on the tablet, hit a moment ago: “Cell ×2” and “Pack ×1” on the powers row, raised with it over the port’s sheet |
| `aids-galaxy-tablet-landscape.jpg` | the same at 1024 × 768 on its side, the port’s panel at the right |
| `aids-galaxy-tablet-used.jpg` | the cell chip tapped: the shields 50 % to 90 %, “Cell ×1”, said on the page’s line |
| `aids-galaxy-desktop-used.jpg` | 4 held on the desktop: the same, one cell |
| `aids-tablet.jpg`, `aids-tablet-landscape.jpg` | round ten’s on the universe map, taken again: Cell then Pack, solid |

| check | desktop | laptop | tablet |
| --- | --- | --- | --- |
| a shield cell mid-fight in the galaxy (4 held / the chip tapped) | 50 % → 90 % | 50 % → 90 % | 50 % → 90 %, “Cell ×1” |
| said on the page’s line | yes | yes | yes |
| nothing paused (the clock moves) | yes | yes | yes |
| a pack with the rack full: refused, kept, “Already full.” | yes | yes | yes |
| the emptied rack, 5: filled from the pack kept | 0 → 4 | 0 → 4 | 0 → 4 |
| the chips’ order | | | Cell, Pack |
| the chips’ place at the port, clear of Jump, Home, the powers, the throttle’s bar, the panel and every touch button | | | x 388–516, y 404–456; on its side x 252–380, y 544–596 |

Flying free of a port (a probe at the same sizes, not kept), the chips sit where the universe map’s do: x 388–516, y 869–921 portrait and x 652–780, y 544–596 on its side, clear of every button. Seen in software GL only.

## Round twelve: ways there, and a sale at the press’s price

2026-12-13, the same script, 224 checks: the laptop (1024 × 768), the tablet (744 × 1133) and the controller’s own context in one run, then the desktop again once its Fly there was raised to 44 px (it ran at 36 first, the menu’s `.fm-chip` rule winning; 70 of 70 after). Where a good is paid more said an area and kinds of station, and no way there. Now it ends in the nearest station you know that pays it, with Fly there from the Cargo tab’s card, or “not charted yet”.

| picture | what it shows |
| --- | --- |
| `ways-laptop.jpg`, `ways-tablet.jpg` | the Cargo tab: the iron’s card, “Nearest you know: The Core’s exchange, this sector”, Fly there under it; the components and the alloys, “not charted yet” (no station you know in a reef or Hero Reach); the hull patches, the Smugglers’ post, 3 sectors off |
| `ways-market-laptop.jpg`, `ways-market-tablet.jpg` | docked at the Core’s exchange: the components’ row, “Paid 1.4× in Nebula reef, 1 sector off · Nearest you know: not charted yet”, no button from a dock |
| `aids-pad-desktop.jpg` | a standard pad stood in for in its own context: L3 held 0.6 s, one cell spent, the shields 57 % to 97 % |

| check | desktop | laptop | tablet |
| --- | --- | --- | --- |
| the iron card’s way there | the Core’s exchange, Fly there 44 px | the same | the same |
| every Fly there on a card at least 44 px | yes | yes | yes |
| a dock’s row: the nearest you know, no Fly there | yes | yes | yes |

| the controller’s context | |
| --- | --- |
| L3 held 0.6 s | one cell, 57 % → 97 %, “Shield cell spent” |
| R3 with the rack full | refused, kept, “Already full.” |
| page errors | none |

A press selling at its own moment is pinned by `market/trade.test.js` (the press 90 minutes after its quote at a drifting station: “; the price moved.”, and nothing said pressed at the quote’s moment). At the Core’s exchange, where prices don’t drift, every check’s sale still comes to the chip’s figure.

## Materials in depth: a galaxy port’s works at every kind of port

2026-12-13, `node scripts/materials-check.mjs --only ports` (`materials-galaxy-ports.mjs`), 70 of 70. Until now only Tatooine’s frontier post had been seen. Now one port of each other kind is checked, each flown to by the autopilot with its panel opened, at the laptop’s size (1024 × 768) and the tablet’s (744 × 1133).

| port | kind | recipes run (as `worksAt` says) | pictures |
| --- | --- | --- | --- |
| Hoth | military | 8 | `port-hoth-laptop.jpg`, `port-hoth-tablet.jpg` |
| Coruscant | industry | 7 | `port-coruscant-laptop.jpg`, `port-coruscant-tablet.jpg` |
| Bespin | mining | 3 | `port-bespin-laptop.jpg`, `port-bespin-tablet.jpg` |
| Naboo | farming | 1 (medicine) | `port-naboo-laptop.jpg`, `port-naboo-tablet.jpg` |
| Kamino | research | 6 | `port-kamino-laptop.jpg`, `port-kamino-tablet.jpg` |

At each: the camera finite and the scene drawn, no label piled in the corner, and no page error. Nothing wrong was seen in a panel.

## Materials in depth: the pacing model with the works counted (item 2, held for the owner)

2026-12-13. `ships/pacing.js` counts a tier’s parts (`ships/tiers.js`’s `PARTS`: 2 at Mk III, 3 at Mk IV, 4 at Mk V, each system’s own part) at their base inside `TIER_PRICE`, so its `targets()` never sees the works. A model of them was measured, and it is kept off `main` until the owner decides.

**The method.**
- `partsMinutes(parts, tier, ship)` is the minutes a tier’s parts take when made at a works rather than counted at base.
- The runs a hold of inputs makes: three units of the hold go into each part, so a run carries `floor(hold / 3)` parts. Each run takes `PLAY.worksMinutes` at the tier (the works trade’s own three stops).
- Less what making saves on base: the inputs bought where they’re made (the makers’ price × the spread) plus the works’ 10 ¢ fee. That comes to 8 to 10 ¢ under each part’s base (coils 116 + 10 against 136, boards 100 + 10 against 118, plating 98 + 10 against 116), turned into minutes at the tier’s pace.
- Every system’s Mk III is 14 parts (coils 6, boards 4, plating 4), made at tier 2.5. The first Mk V is the engines’ drive coils, the dearest part: 3 at tier 3.5 and 4 at tier 4.5.

**The minutes, before → after.** The pacing test holds the neutral ship within 0.8 to 1.2 of 10 / 120 / 300.

| ship | first Mk II | every system at Mk III | the first Mk V |
| --- | --- | --- | --- |
| neutral | 10.5 → 10.5 | 126.5 → 145.1 (+18.6; 1.209 of 120, past the bound) | 268.0 → 302.4 (+34.4) |
| RV | 9.0 → 9.0 | 112.1 → 124.4 (+12.3) | 254.9 → 282.9 (+28.0) |
| X-wing | 12.1 → 12.1 | 143.9 → 168.9 (+25.0) | 296.8 → 337.5 (+40.7) |

**Why Mk III.** The neutral ship’s hold is 20 at tier 2.5, so 6 parts a run and 3 runs: 18.6 minutes. The RV’s 32 makes it 10 a run and 2 runs (12.2). The X-wing’s 12 makes it 4 a run and 4 runs (25.0). The Mk IV and Mk V parts add 7.4 and 8.3 minutes.

**The owner’s choice, open.**
- (a) Mk III takes 1 part, not 2. Neutral would make 2 runs, about 138 minutes.
- (b) The Mk III bound goes from 1.2 to 1.25, saying the parts make Mk III slower on purpose.
- (c) A parts run gets a rate of its own once play is measured, not one chosen to fit.

Until then the model stays as it was, and the hand-off states these figures.

## Materials in depth: a dock’s Market tab a finger’s size on touch

2026-12-13. `scripts/materials-touch.mjs`, in `materials-check.mjs` at the tablet’s size (744 × 1133, a coarse pointer), measures every button the dock’s Market tab draws and every one in the Cargo tab, as drawn.

| | the Market tab | the Cargo tab |
| --- | --- | --- |
| before (main) | **fails**: 43 buttons, the least 28 px (Insure, Repair, the families’ Sell all, the rows’ Sell, Buy and Dump one) | passes: 9 buttons, the least 44 px (`menu.css`’s `.fm-chip` floor) |
| after | passes: 43 buttons, the least 44 px | passes, unchanged |

`places/market.css` gave the 44 px floor to the works’ buttons alone. It now gives it to every button the tab draws (`.chip` and the Fly there link’s) under a coarse pointer. A mouse’s rows are as they were. The tablet is 81 of 81 and the laptop 70 of 70.

| picture | what it shows |
| --- | --- |
| `touch-market-tablet-before.jpg`, `touch-market-tablet.jpg` | the Core’s exchange on the tablet, before and after: Insure, Repair, the Sell all chips and each row’s Sell, Buy and Dump one go from 28 to 44 px |
| `touch-market-laptop.jpg` | the same at 1024 × 768 with a mouse: the rows as they were |
| `answer-tablet.jpg`, `answer-tablet-last.jpg`, `kinds-tablet.jpg`, `kinds-tablet-sold.jpg`, `orders-tablet.jpg`, `wanted-market-tablet.jpg`, `ways-market-tablet.jpg`, `yours-tablet-sold.jpg` | earlier rounds’ tablet pictures of the Market tab, taken again with the taller buttons |

The galaxy ports’ tablet pictures (`port-*-tablet.jpg`) show the same Market tab and were not taken again here: their works’ buttons were 44 px already, and their rows change the same way.
## Materials in depth: a far fight’s shortage (item 1a)

2026-12-13. A station is short of war goods (munitions, medicine, fuel cells, hull patches, shield cells, ammo packs) while its own system’s far fight is on, for three cycles in four (`market/shortage.js`). The shortage is worked out on the shared clock and never stored.

**The duty.** This is the share of a day of the shared clock a station is short, measured with `fightOf` in 30 s steps. It covers 260 stations within 12 rings of the Core, each following its own system’s fight. 23 of them (8.8 %) are in a system that fights at all.

| rule | a fighting system’s station, mean | the worst such station | every station |
| --- | --- | --- | --- |
| on only | 26.7 % | 26.7 % | 2.4 % |
| on + 10 min | 93.1 % | 93.3 % | 8.2 % |
| on + 3 min, half the fights | 22.9 % | 26.7 % | 2.0 % |
| on + 2 min, 3 fights in 4 | 29.9 % | 32.5 % | 2.6 % |
| **on only, 3 fights in 4 (taken)** | **19.9 %** | **21.7 %** | **1.8 %** |

The rule taken is the only one whose worst station stays within 15–25 %. A 10-minute tail made it the price, not a shortage. `shortage.test.js` holds the stations within 4 rings of the Core to the band over a day, and a station whose system never fights to 0 %.

**The multiplier.** `ships/pacing.js`’s `shortageGain` is the trade’s own takings raised by the shortage for the most of a day a station is short, `SHORT_DUTY`: trade × (mul − 1) × 0.25. A single day’s duty varies around its mean of 20 %. A day holds about 96 fights, three in four of them short, so the spread is about ±1.2 %. The test’s own day across the stations within 4 rings had a worst of 22.5 %, so the bound is the band’s top, 25 %, which `shortage.test.js` holds every station to and imports from `pacing.js`, so the two can’t drift apart. (The first version used the 21.7 % worst of one day, 0.217, which another day passed.) That is an upper bound: a pilot camped where a system fights, every sale a war good. The pacing test holds every kind of play within three times the least, for every ship at every tier. The worst ratio by multiplier:

| multiplier | the worst ratio | where |
| --- | --- | --- |
| none | 2.84 | RV, Mk III |
| ×1.35 | 3.07 | RV, Mk III |
| ×1.25 | 3.016 | RV, Mk III |
| **×1.20 (taken)** | **2.981** | RV, Mk III |
| ×1.15 | 2.945 | RV, Mk III |

The RV at Mk III is the binding case: its trade is already 2.84 times its fighting.

**On the page.**

| picture | what it shows |
| --- | --- |
| `short-laptop.jpg`, `short-tablet.jpg` | docked at the Core’s exchange, a shield cell aboard, and the exchange handed a system short now: “Short here · ×1.2 · n min” on a line of its own under the name, Sell up by a fifth, the row no wider (298 → 298 px on the laptop, 702 → 702 on the tablet) |

`scripts/materials-shortage.mjs`, in the main run: the laptop 76 of 76, the tablet and the desktop clean. A stand-in system short now is found by the app’s own `shortage.js`, served to the page, and handed to the market’s own `setSystems`. With the shortage taken off, the row says nothing of one.

The Market rows’ Sell, Buy and Dump buttons were 28 px tall on the tablet, before the badge and after it: `market.css` gave 44 px to the works’ buttons alone. That predated this, and is fixed by the section above (#2297).

## Materials in depth: an event’s shock near a station (item 1b)

2026-12-13. A battle, an escort lost, a storm front or a meteor shower makes the nearest system’s station dearer to buy from (`market/events.js`’s `EVENT_SHOCKS`, through `market.shock`’s `dear`): war goods ×1.4 for 15 min, a convoy’s trade and made goods ×1.4 for 15 min, electronics ×1.3 for 10 min, ore and ice ×1.3 for 10 min. It never raises what the station pays: a shock that paid more did not fit the pacing’s three times, measured below.

**How much of an hour a good at one station near you is shocked.** The director’s own `createDirector`, 200 hours a case, an upper bound: every pick played at once, every escort and treasure signal ending in an escort lost, and a hail’s deal on every good.

| where | the four an hour, and the hail | the worst good | iron | machinery |
| --- | --- | --- | --- | --- |
| a place, every need, no hazard | battle 1.6, escort 2.0, treasure 1.7, storm 1.5, meteors 2.0; hail 1.8 | shield cells 89.6 % | 49.6 % | 77.5 % |
| the open, pirates, a station and a merchant; a storm system | battle 3.2, escort 3.7, treasure 3.1, storm 7.6, meteors 4.1; hail 3.6 | shield cells 99.9 % | 77.7 % | 94.7 % |
| the same; a pirate system | battle 2.9, escort 4.9, treasure 2.8, storm 2.5, meteors 3.8; hail 3.0 | shield cells 99.4 % | 71.9 % | 95.9 % |
| the open alone; a storm system | battle 6.0, treasure 5.6, storm 12.5, meteors 7.7 | shield cells 100 % | 79.6 % | 84.6 % |

A shock of 10 or 15 minutes, against a pick every 45 to 85 s, covers nearly the hour while you stay near the one station.

**The room left in the three times**, past the far shortage (credits a minute):

| ship, tier | trade | combat | explore | shortage | room | room, of trade |
| --- | --- | --- | --- | --- | --- | --- |
| RV Mk I | 92.6 | 40.9 | 67.2 | 4.6 | 25.39 | 27.4 % |
| RV Mk II | 172.0 | 69.1 | 158.4 | 8.6 | 26.84 | 15.6 % |
| RV Mk III | 241.7 | 85.2 | 240.0 | 12.1 | 1.65 | 0.68 % |

Every other ship and tier has 27.8 % of its trade or more. A shock that paid more, at the share above, is trade × (mul − 1) × about 0.95: 38 % of trade at ×1.4, 28 % at ×1.3, against 0.68 %; to fit, ×1.007. Counted a sale at a time instead (a shocked hold, once a shock), the RV’s 38 units at about 50 a unit and ×1.4 is about 760 credits, against 99 an hour of room. So an event’s shock raises the station’s asking price alone, and the pacing model needs nothing for it; `events.test.js` holds a shocked station’s Sell to the unshocked one, and the nearest station you know that pays more to pass it by.

**A hail’s deal, already on main, is outside the bound the same way:** 1.8 to 3.6 hails an hour where a merchant is near, each a hold sold at ×1.4. It is left as it is here, for the owner, with making room at the RV’s Mk III.

**On the page.**

| picture | what it shows |
| --- | --- |
| `shock-laptop.jpg`, `shock-tablet.jpg` | docked at the Core’s exchange, a battle’s shock on its war goods: “Dearer here · ×1.4 · 1 min” on medicine’s and fuel cells’ rows, medicine’s Buy 26 → 36 and its Sell 22 → 22 |
| `shock-note-laptop.jpg`, `shock-note-tablet.jpg` | in flight beside Selumenclix Station, a meteor shower forced by the scene’s debug: its iron dearer ×1.3, and once the arrival’s line had gone the note line “Selumenclix Station is short of ore and ice with the meteors about: they cost ×1.3 there for 10 min”, wrapped clear of the hold’s gauge |

`scripts/materials-shock.mjs`, in the main run: the laptop 86 of 86 (the note clear of the gauge, 260–764 px against its 184) and the tablet 96 of 96, with the shock over and the row as it was.

## Materials in depth: a station the scan charts is known

2026-12-14. Z’s pulse makes the generated stations it reaches known as charted (`explore/scan.js`’s `stations`, `market/store.js`’s `see`). A charted station is a place you know of, not its live state. It shows at its plain price, with no shock, shortage, “Dearer here” or order of its own until you dock. It is a way there, a delivery’s destination and a Fly there, said “(charted)”.

**The save.** With 60 charted (`SEEN_KEEP`), the charted part of `tp-market` is 3.5 KB as `[id, label, t]`, the sector, area and kind worked out from the id. Whole rows, as a docked station’s are kept, would be 12.2 KB, over the 8 KB line.

**The pacing.** No price moves, and trade’s model already assumes a known buyer on every run. The worst ratio is unchanged: the RV at Mk III, 2.981, held in `pacing.test.js`.

**On the page.**

| picture | what it shows |
| --- | --- |
| `charted-desktop.jpg`, `charted-laptop-touch.jpg`, `charted-tablet.jpg` | back home after Z charted Clisdia Exchange two sectors out: the components’ card says “Nearest you know: Clisdia Exchange (charted), 2 sectors off” beside the iron’s “Nearest you know: The Core’s exchange, this sector”, as it was; each Fly there 98×44 px |

`scripts/materials-check.mjs --only charted`, the desktop at 1280×800, 1024×768 on touch and the tablet at 744×1133, 23 of 23:
- Z charts the station, and a second Z adds no second row.
- The card says “(charted)”, and the docked station’s line beside it doesn’t.
- On the desktop, Fly there took the ship the two sectors to Clisdia Exchange and docked (`E:2,0:w10109`), its row then the docked one, once.

## Materials in depth: the lost cargo pod found again

2026-12-14. Shot down, the hold goes into a pod where the ship went down (`signatures/pod.js`). Nothing led back to it before.
- It is marked on the nav map (`chart/marks.js`’s `podMarks`).
- It is tagged in flight, where it is or at the edge, with how far (the flight HUD’s `frame.js` `pod`).
- It is said on the Cargo tab with a Fly there (`trips.js`’s `toPod`, parked within its reach).
- After the respawn, a note says where the hold is.

**Insurance.** The claim paid at the drop is repaid as the pod comes back (`settlePod`): from the credits, then in whole units of the goods, the cheapest first, never below nothing. `podSettle.test.js` holds that going down never leaves you richer, for every ship at every tier, insured or not, at four credit levels, before repairs.

**On the page.**

| picture | what it shows |
| --- | --- |
| `pod-respawn-*.jpg` | back flying after going down two sectors out: “Your hold went into a pod where you were shot down: Fly there from the Cargo tab, and press E beside it.” (on touch, “… and tap its line beside it.”) |
| `pod-tag-*.jpg` | home again: the pod tagged at the screen’s edge, “Cargo pod · 2388.3 km”, its name set in from the arrow’s side |
| `pod-map-*.jpg` | the nav map at the Universe zoom: “Your cargo pod · 9 units” in gold, two sectors out (on the tablet’s smaller chart its gold ring shows, the name giving way to the regions’) |
| `pod-cargo-*.jpg` | the Cargo tab: “Your cargo pod: 9 units, worth $192, 2 sectors off”, Fly there 98×44 px |
| `pod-away-laptop-touch.jpg`, `pod-away-tablet.jpg` | the same pod as if it were in the Curve: “… in the Curve: go back there to take it”, and no Fly there |
| `pod-recovered-desktop.jpg` | flown to, the jump’s transition gone, and E pressed: “Pod recovered: 9 units. The insurer took back $96.” |
| `pod-credits-desktop.jpg` | then the Cargo tab: credits 2,000, as before the claim (earned 2,096, spent 96) |

`scripts/materials-check.mjs --only pod`, at 1280×800, 1024×768 on touch and 744×1133:
- The insurer paid 96 at the drop.
- On the desktop, Fly there stopped 4.8 from the pod (its reach is 8), and E took all 9 units back with the claim repaid.

A picture of a line on the HUD (the respawn note, the recovery line) is taken only once it is proved on the screen: its text in the visible element, a box inside the screen, shown and not faint, on top at its middle (as `incoming-check.mjs` proves it), and no jump’s transition over the page. The respawn note’s 6 s are caught from the drop on.

Three things the first run found and this one fixed:
- The respawn note was overwritten by a sector’s word; it is now kept.
- The map’s home-system zoom can’t show a pod two sectors out; the check opens the Universe view (and the chart, on a narrow screen).
- The edge tag’s name ran off the side; it is now set in from the arrow’s side.

## Materials in depth: a touch player takes back their pod

2026-12-14. A touch screen had no way to take the pod: it was taken only by E on a keyboard, and no prompt came up by it. Now one does, “Take the cargo pod aboard · n units”, and a tap on it does what E does (a pad’s X, `PAD_ACT.cap`, the same `keyCap`). It is said after a note and before the landable line (`promptOrder.js`, tested). The respawn note names the control the same way.

Three more lines named a key a touch player hasn’t got, each now tested against today’s touch text (`touchWords.test.js`):
- docked, “H for the hangar and shop” is, on touch and a pad, “Hangar and shop on its card”;
- a trader’s hail, “J to go” is, on touch, “tap Jump to go”, the button as it’s seen (aimed at a station it reads “Jump to …”), the station not said twice, and on a pad ↑;
- the chart’s helm note, “W A S D to drive”, shown on touch at 1360 px wide and more (an iPad Pro’s landscape), is “Tap the chart to send the ship there” on a coarse pointer.

**Found by the check.** Every E line on touch was 42 px high (0.6rem round 0.8rem type). It is now 44 px at least (`thumbs.css`).

| picture | what it shows |
| --- | --- |
| `pod-prompt-laptop-touch.jpg`, `pod-prompt-tablet.jpg`, `pod-prompt-tablet-landscape.jpg` | flown to the pod by Fly there, tapped: “Take the cargo pod aboard · 9 units”, 296×44 px, no key named |
| `pod-recovered-laptop-touch.jpg`, `pod-recovered-tablet.jpg`, `pod-recovered-tablet-landscape.jpg` | after the tap: “Pod recovered: 9 units. The insurer took back $96.” |
| `pod-respawn-tablet-landscape.jpg` | the respawn note at 1133×744: “… and tap its line beside it.” |

`scripts/materials-check.mjs --only pod`, 50 steps, all passed, at 1280×800, 1024×768 on touch, 744×1133 and 1133×744:
- On touch, every press is a real one: the context has touch, a first tap tells the scene a finger is in use, and Fly there and the prompt are tapped on the touchscreen at their middle, not clicked.
- The prompt is proved on the screen before the tap (its text as a person sees it, its box, shown and on top at its middle, no jump’s transition over it), and at least 44×44.
- At each touch size the tap took all 9 units and repaid the 96; Fly there measured once the Cargo tab had settled, 98.3×44 and 79.5×44.

## Materials in depth: the rich lone rocks a scan graded, kept

2026-12-14. A pulse grades the lattice’s nearest 64 lone rocks and shards (`LONE_NEAREST`). Its rich lone rocks were marked on the nav map for the visit only (`createHeldOre`), because recording every lone rock a Mk III pulse reaches (some 5,800) would grow the save. Now the rich ones it grades with ore left are recorded (`explore/record.js`’s `markRock`), a bit each by the rock’s wonder index in the sector entry’s `r`. They are never paid, and the chart reads them back from the record (`cargo/richFields.js`). `createHeldOre` is gone.

**What it costs the save.** Measured as bits in `tp-explore`’s words (`scanLog.js`), pulses at random lone rocks of three sectors, the nearest 64 each:

| sector | rich of lone | 1 pulse | 10 pulses | 40 pulses | every rich lone rock |
| --- | --- | --- | --- | --- | --- |
| (1, 0, 0) | 862 of 5,784 | 79 B | 657 B | 2,070 B | 3,533 B |
| (2, 0, 1) | 848 of 5,730 | 113 B | 895 B | 2,064 B | 3,487 B |
| (−1, 0, 2) | 860 of 5,808 | 110 B | 779 B | 2,141 B | 3,563 B |

Every lone rock graded, not just the rich ones, cost 200 B for a pulse and 3.6 KB for 40, and every lone rock of a sector cost 4.1 KB. The rich ones are about a seventh of the lattice, spread over all 8,000 slots, so a 32-bit word holds about three of them, and each word is about 15 B of JSON.

**Its bound.** Only the 64 sectors last marked keep these marks (`LONE_KEEP`, pinned by a test, by the entry’s `rt`: stamped whenever a pulse grades a rich lone rock there, new or marked before, and saved only with `r`), so the home neighbourhood, charted first and pulsed again, keeps its own. An older entry loses just its `r` when the record is written, and keeps its charted, systems, things and Surveyed. At most that is about 64 × 3.5 KB ≈ 225 KB. An entry with no rich lone rock saves with no `r`, as before, so a saved v2 record loads and saves back byte for byte (`record.lone.test.js`, with a literal save).

**No new pay.** `richFields.test.js` runs a real sector’s pulse twice at the same place:
- the data bank equals a pulse over the same sector with no lattice;
- the second pulse pays 0.

`scripts/materials-check.mjs --only lone`, 10 steps, all passed, at 1280×800 and 744×1133:
- Two sectors out, Z by a lone rock kept two rich lone rocks in the record (the data bank 61, the lists’ pay alone).
- After a reload the record had the same two.
- `richFields` read them back (“Vaeo · rich”, “Thanto · rich”).
- The nav map marked “Vaeo · rich”, the other off the view at that zoom.

| picture | what it shows |
| --- | --- |
| `lone-chart-desktop.jpg`, `lone-chart-tablet.jpg` | after the reload, put back by the rock: the nav map’s gold “Vaeo · rich”, from the record |

**Storage full.** `runtime/saves.js`’s `set` wraps `localStorage.setItem` in a try and swallows a failure, with no log. The write is lost, the last save that landed stays, and the record in memory goes on. This is noted as open in the hand-off; nothing here changes it.

## The materials screens on touch, the tablet both ways round

2026-12-14. The full check had run on the tablet upright only (744 × 1133). It now runs at 1133 × 744 too, the tablet on its side, a supported device (`SIZES`’ `tablet-landscape`; the aids’ touch steps on either way round, `size.isMobile`). `--audit` reads each touch screen before its picture (`scripts/touch-audit.mjs`): 100 screens at 1024 × 768 on touch and the tablet both ways, then 34 again at 1133 × 744 with a target scrolled out of its panel’s view left out.

- **The check:** 523 passed at the four sizes and one missed, on the laptop with no touch: the shock’s end read while its badge was still up. It passed at the other three sizes and on the laptop again, 86 of 86. At 1133 × 744 alone, 97 of 97.
- **Keys named on touch:** none in the materials screens. The aids’ chips say “Cell ×n” and “Pack ×n”, with no 4 or 5. The one cap seen is E on the galaxy port’s Land button, the control itself.
- **Targets under 44 px in the materials screens:** the works’ count stepper, − and +, 32 × 44 and within 8 px of each other and the count. Under 44 elsewhere, for their owners:
  - the dock panel’s back and tuck buttons upright, 32 and 34 high;
  - the top bar’s Universe and Classic site, 38 high;
  - the menu’s Settings tab upright, 28 high;
  - the nav map’s dots, regions, filters and views;
  - the galaxy chart’s stars, 36 high.
- **Overlaps at 1133 × 744:** none in play. The docked panel lies right of the flight controls with no overlap. The paused menu covers the HUD, as it is modal, and the galaxy’s labels lie under the port’s panel. A chip at the dock panel’s foot passes under its exits bar as the list scrolls, and is reached by scrolling on.

| picture | what it shows, at 1133 × 744 |
| --- | --- |
| `market-tablet-landscape.webp` | docked at the Core’s exchange: the Market tab on the right, the flight controls clear of it on the left |
| `works-tablet-landscape.webp` | the works: the count stepper, − and +, 32 × 44 beside the count |
| `wants-tablet-landscape.webp` | the station’s wants and the bulk sales |
| `orders-tablet-landscape.webp` | the Cargo tab’s orders at stations you know, Take it and Fly there |

## A market row at one moment

2026-12-14. The materials check’s shock step missed once in the run at four sizes: “the shock over, the row as it was”. The step was meant to see a row’s “Dearer here” badge go and its Buy come back together. It saw the Buy back while the badge stayed up.

**The cause, measured.** A scratch run sampled the row every 100 ms, docked at the Core’s exchange at 1024 × 768: 12 shocks, with and without the page’s clock installed. In one, the shock’s end had passed and the row read “Buy · $36” with no badge. The two halves of the row came from different moments:
- the prices were read from a board made when the market last changed (`useMemo` on `version`);
- the badges were read at each render (`Date.now()`), which the tab’s 5 s tick gives it.

**The fix.**
- `trade.js`’s `boardOf` carries a row’s badges, `short` and `dear`, at the same t as its prices.
- `MarketTab.jsx` reads one `now` for all it shows (its rows, tips, works, jobs and the way to another station), taken again as the market changes or on the tick. `WorksPanel` reads it too.
- `boardBadges.test.js` tests either side of a shock’s end. `MarketTab.moment.test.jsx` renders the tab with no DOM (`renderToStaticMarkup`), with the clock stepping a millisecond each time it’s read across the end. Both fail before the fix.
- Checked for the same shape and found sound: the bar’s talk, the Cargo tab, its orders, and a shock’s note line.

**A second fault the step met: two shocks merged.** In 20 runs of the step, runs 5 and 6 started with medicine already dearer: a live battle near the Core had it ×1.4 for 15 minutes. The store extends a shock still on rather than starting another, so the step’s 8 s shock ended at the battle’s end. The row was right; the step’s setup was wrong. It now starts on a good no live event has shocked, and reads the end from the store.

The same merge made the note line wrong. `eventShock` returned the end it asked for, not the one the station held, so a shorter event over a longer one said prices eased sooner than they did. It now returns the station’s, tested with a storm front over a battle.

**The step, 20 runs at a time at 1024 × 768, docked once:**

| head | the page’s clock | clean |
| --- | --- | --- |
| the one-moment fix | installed (the check’s) | 17 of 20, then 20 of 20 |
| the final, with the store’s end | installed | 16 of 20, then 20 of 20 |
| the final | its own | 20 of 20 |

**Closed, the check’s clock (below, “The check’s clock”).** In each of the four misses, the whole tab showed an earlier moment for over 8 s while the model had none of those shocks: badges from earlier runs on several goods, their Buys with them. The row agreed with itself. The tab had not been drawn again, through `market.changed()` and at least one tick. It was seen only with Playwright’s installed clock, which fakes the `performance.now` that React’s scheduler reads, and never without it, but that isn’t proved.

## The works’ count a finger’s size

2026-12-14. The touch audit read the works’ count, − and +, at 32 × 44, within 8 px of each other and of the count (portrait and landscape, the works and the order). The coarse-pointer floor (`market.css`, 44 px each way) lost to the works’ own `min-width: 2rem`, which outweighs it. On touch it is now 44 px too, with 8 px between the count’s parts and the make.

`scripts/materials-check.mjs --only tablet --audit`: 98 of 98, the audit reading no chip under 44 on the works, the order and the market at 744 × 1133. The dock panel scrolled to its end (`materials-panel-end.mjs`): its last button, “Take it”, ends at 1,066 px, the exits bar from 1,086, so no CSS for the bar.

| picture | what it shows, at 744 × 1133 |
| --- | --- |
| `works-stepper-before-tablet.webp` | the works, before: − and + 32 px wide, close on the count |
| `works-stepper-after-tablet.webp` | after: 44 px each, 8 px apart |
| `panel-end-tablet.webp` | the dock panel scrolled to its end: “Take it” clear of “Classic site · Start over” |

## The check’s clock

2026-12-14. The materials check installed Playwright’s clock (`ctx.clock.install`, 1.56.0, no other clock call) on every size, so the Core’s exchange posts an order in the page’s hour. The last market fix left the shock step’s four misses open: the whole tab kept an earlier moment for over 8 s. They were found two scratch hours later, docked at the exchange at 1024 × 768, 6 runs of 3 min a time, with and without the installed clock. The real `requestAnimationFrame` and `performance.now` were kept before the clock replaced them; with it installed, `Date.now`, `performance.now`, `requestAnimationFrame` and `setTimeout` were all faked.

**First hour: a change the tab must draw, every 2 real s** (a unit of iron in or out of the hold), with every commit timed:

| clock | changes | commits | real frames | longest paint gap | commit gaps over 5 s |
| --- | --- | --- | --- | --- | --- |
| installed | 81, 82, 81 | 81, 81, 81 | 1,257 to 1,307 | 1.08 to 1.15 s | 0 |
| its own | 81, 79, 79 | 81, 79, 79 | 409 to 474 | 0.47 to 0.52 s | 0 |

No stall: the installed clock doesn’t stop React on its own.

**Second hour: the shock step’s own actions.** A dear shock ends every 10 s, with `market.changed()` from `page.evaluate` and a 500 ms poll alongside. The measure is each stretch over 2 s where a row shows “Dearer here” for a shock the store no longer holds:

| clock | stale stretches | their real length | the page’s time across them |
| --- | --- | --- | --- |
| its own | 13 | 2.0 to 4.1 s | as real |
| installed | 19 | 2.0 to 12.8 s, five over 5 s | −0.3 to 3.3 s |

**The mechanism.**
- On its own time, the tab behaves as made: a badge outlives its shock by at most its 5 s tick, or until the market next changes.
- Under the installed clock, the page’s time ran several times slower than real time in stretches: 12.8 real s while it moved 3.3. The tab’s tick, a faked `setInterval`, then took 15 to 20 real s.
- The shock step worked out its shock’s end in page time but waited in real time (8,000 ms for the badge to go), and so missed.
- The check’s clock, not the product.

**The fix, the check alone.** The exchange’s order and the Cargo tab’s orders, the steps that need the order’s hour, run in a context of their own with the clock installed (`scripts/materials-orders.mjs`). The rest of the check, the shock step among it, runs on the page’s own time. `materials-check.mjs` is 751 lines from 800.

**What the page’s own time showed.** The shield-cell step read the shields, then turned the tablet and took its pictures, then pressed. On the crawling installed clock the fight barely moved in between; on the page’s own time the hunter’s hits landed there: 33 % to 46 %, the cell’s 40 less the hits. A read again just before the tap still caught hits through the tap’s own wait, and holding the hunters off with `safeUntil` held off too little: the desktop’s 4 then read 44 % to 73 %. The step now reads the cell as it’s spent: the shields the frame before the cells’ count drops, kept by a frame watcher in the page, and the shields as its line says them (“Shield cell spent: the shields at N %”). The assertion is as it was, +39.5 or full.

**The runs, on the final head:**

| what | clean |
| --- | --- |
| the shock step, 20 at a time at 1024 × 768 on the page’s own time | 20 of 20, then 20 of 20 |
| `--only tablet` | 99 of 99, the cell 10 % to 50 % as it’s spent |
| `--only desktop` | 88 of 88, the cell 44 % to 84 % |
| the order’s steps, in their own context | passed in both: “Wanted here: 3 drive coils”, taken, delivered for 612 ¢ |

