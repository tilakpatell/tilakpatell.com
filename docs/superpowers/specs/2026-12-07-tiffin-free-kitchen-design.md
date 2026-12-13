# The Tiffin Room’s free kitchen: make what you like, carry it, plate it, ring

Date: 2026-12-07. Area: Dickansh world, the Tiffin Room’s job (`src/components/dickansh/tiffin/`).
Follows `2026-12-07-tiffin-kitchen-line-design.md` (the ticket line, the signs and meters, the final cooks), which this replaces where they differ.

## What the owner asked for

After playing the kitchen line, the owner said:

- “I cannot see the ingredients outside”: a station’s bins showed only while you were at it, on the step that used them.
- “I am handheld too much, I should be able to make whatever I want”: stepping up to a station began the main ticket’s dish there, its steps ran in a fixed order, the pot lit the next ingredient and a count showed how many.
- “the plating doesn’t work as I said, where you have to take it to the plating station”: a dish done went to the pass by itself, and the plating table plated whatever had reached it.
- “less buttons and more like interactive”.

Asked, they chose: stations fully free, as Papa’s are (any dish at any station, ticket or not, things done in any order, no prompts, judged against the ticket when plated); a tray carried in your hands, up to four dishes, put down at the plating table; and a plate built in any order and sent out with the bell. One dish at a time on a station, as now.

## The game

A Papa’s game you walk round in: you take each order at the counter, its ticket goes up on the line, you drag one down to read while you cook. Every station has everything it cooks with out on its worktop, all the time, seen from across the kitchen. You make what you like there, in the order you like, with your hands in the 3D: a ladle dragged over the tawa pours, the ladle’s back circled over it spreads, the oil and the toppings dragged on and let go, a fold dragged on, a piece in the oil clicked to turn it, the lid clicked on. Once its hands-on part is done a dish cooks on for a good while on its own; the meter on the station and the food itself say how it’s going. You take it off onto the tray you carry, walk it to the plating table, put the ticket in the slot, lay a plate, put the food on, ladle the sides you choose, and ring the bell. It is judged then, against the ticket, and the slip says what went out and how each came out.

The game tells and never steers: the tickets, the signs and the meters say things; nothing starts a dish, picks a choice or lights the right one.

## Stations

Each is pure (`stations/<kind>.js`), with one shape (`stations/free.js` says it):

- `tools()`: what’s out on its worktop, each `{ id, look, how, to }`. `how`: `pour` (held over its spot, it pours), `drop` (let go over it, it’s taken), `circle` (moved round over it), `take` (the food itself, dragged off onto your tray). `to`: where it acts (`work`, `board`, a mould).
- `act(tool, type, value)`: `pour-start`, `pour-end`, `drop`, `circle` (radians), `click` (a piece in the oil, the lid). Taken or not.
- `tick(dt)`, `view()` (as the close-up draws it), `gauge()` (the station’s meter), `phase` (`empty`, `working`, `cooking`, `ready`, `burning`), `look` (what the close-up is built as: an uttapam or a dosa, the fryer’s kind, the chai or the coffee).
- `take()`: the food, off the station, which is empty again. The food is `{ station, facts, as, name }`: what was done (`facts`) and the dish it is most like (`as`).
- `judge(facts, dish)` → `{ total, parts, notes }`: how near what was made is to a dish. The dish a food is most like is the one it scores best against.

What each takes:

- **Tawa.** Rice, pesara and rava batter (those of the dishes open). Pour, spread (circle), the oil, the toppings (all of them out), the turner (an uttapam is turned), the three folds. It browns from the pour: the edge lifts after about a quarter of a minute, golden after about half a minute, burnt after about three quarters. A dosa is spread thin and oiled as its edge lifts; an uttapam is poured thick, spread little, topped and turned as its bubbles set.
- **Steamer.** The batter ladle (poured into each mould), the lid (on: it steams, golden after about half a minute).
- **Fryer.** The raw pieces of each dish open (dropped into the oil, any number); each browns its side down, clicked to turn it at golden, then the other side fries on slowly for about half a minute.
- **Stove.** Every ingredient of the dishes open, the board (a raw thing that wants cutting is dropped on it and cut with the knife, then dragged into the pot), the ladle (circle to stir; bits catch on the bottom while it isn’t), the lid (on: it simmers, done after about half a minute or more), the dough (circled round the lid: the biryani’s seal).
- **Coffee.** The decoction and the tea, the milk, the sugar, the tumbler to pull it (clicked on the beat).
- **Plating.** The plates, the leaf and the tumbler; the food on the counter; a ladle in each side’s pot; the bell.

## The job

- Stations aren’t tied to tickets. A station you step up to is yours to use; what’s on it stays when you walk off and goes on cooking.
- Your tray: up to four foods, carried in front of you as you walk, set down at a station beside the work. Taking a food off puts it on the tray.
- The plating table’s counter: what you carry is put down on it as you step up. Its slot takes a ticket (dragged in). The serving tray holds up to four plates: a base dragged on makes one; a food dragged onto a plate puts it on; a side’s ladle held over a plate ladles it into its katori. A drink in its tumbler goes on as it is. The bell sends the tray out for the slot’s ticket.
- At the bell, each of the ticket’s asks is matched with what went out, the best way round: its cook (the food judged against the asked dish) and its plate (the right base, each side it asks for a ladle’s worth, none it doesn’t). Something it asked for that didn’t go out scores nothing. The guest rates it as before (`day.js` `rate`), and the slip lists the order’s dishes with their stars.
- The signs over the stations say what the open tickets still want made there, and what’s on each; the meters stand on the stations.
- The HUD keeps the ticket line, the main ticket and the plating slot, and loses the step row: what you do is done in 3D. The thing under the pointer says its name.

## Out of scope

Two dishes at once on a station; food going cold; the guest cooks’ autoplay (the house’s own cooks don’t use the stations).

## Checks

Each station’s rules and judge are tested pure: a dish made right scores near 100 against itself and is taken for itself; one made wrong (the wrong batter, a missed topping, burnt) scores less and says why. The job is tested through a whole day: foods made freely, carried, plated and rung out. In the browser: a day played on foot, every station’s things out, a dish carried and plated.
