# The Tiffin Room’s kitchen line

**Date** 2026-12-07 · **Area** worlds (Dickansh’s world, the Tiffin House) · **Status** asked for by the owner in chat, 2026-12-07; their answers to the questions below

## What the owner asked for

In their words, from chat:

- “you are not following the papas ticketing system where you can select which ticket. So I will have the ticket line and I can drag a ticket to be the main ticket see it the rest stay at the top.”
- “right now you can only see the pot and ingredients when you actually do the order, I want it so you can see it even when you are not at that station, you can leave something cooking and then go cook something else while they cook this (so you will have to increase the cooking time). You can see what’s being cooked in the pot and stuff.”
- “after I finish cooking it I need to bring the food over to the plating station and then I drag the ticket its for to a ticket section at the plating section.”
- “after the minigame like stirring or oiling the pan etc, there will be a period of cooking (final stage of the dish before plating) which will be of decent chunk of time so you can start cooking other things and multitask meanwhile.”
- “instead of there being a bar of the different stations, the different stations will be labeled … when there is a item needed at that station, that station will be highlighted and it will show the icon of the food that needs to be cooked there and also the name of the food.”
- “the meter for burning doesn’t go on the UI itself but on the station 3d model.”
- “the icons are not showing up for all the bins.”
- “if there are things in two sections for example: toppings and chutney on the ticket, they should have some sort of separation.”
- “add a stirring minigame for the pot, also change the perspective so you can see more in the pot and stuff (raise the camera and tilt down).”
- “when you deliver the order it will say what the dishes on the order was. Also the customer should come up to the counter to order where you have to get the order.”

Their answers (2026-12-07): food left too long **burns**; finished food is **dragged to a ready tray**, and at plating dragged from the tray onto the plate; **one main ticket** for the whole kitchen; **no station buttons and no row of steps**, only the step to do now; you **walk** from station to station.

## What is wrong today

- One station at a time (`job.js` `active`): leaving a station throws its dish away, and nothing cooks while you are not there. The close-up, bins and worktop exist only for the open station (`run.js` `showing`).
- The work a station gets is the oldest ticket’s (`job.js` `workFor`); you never choose.
- Plating starts by itself on whatever is cooked; there is no carrying, no ticket at plating, and nothing says what went out.
- The meters (`hud/Station.jsx` `Gauge`) and the row of steps are in the panel; the dock along the foot (`hud/Job.jsx` `Dock`) is the way between stations.
- A ticket runs its toppings, recipe and sides together in one line of icons.
- The station camera (`plan.js` `station`: 0.6 m over the top, 0.45 m in) sees across the pot rather than into it.

## The design, by part

### 1. The rail and the main ticket (`hud/Job.jsx`, `job.js`)

- Tickets hang along the **top** of the screen, small, in the order taken (`hud/Tickets.jsx`). A slot down the right, under them, is the **main ticket**: drag a ticket into it (or click it; keys `1`–`9` pick by position) and it shows full size there. Dragging another in sends the old one back to the rail. Only the main ticket is read in full; the rail’s show their number, guest, dish pictures and patience.
- The main ticket is the kitchen’s: whichever station you step up to starts **the main ticket’s dish for that station** (`job.js` `workFor(kind)` reads `main` first, then nothing: “Nothing on this ticket for the tawa”).
- A ticket’s lines are grouped and separated: **toppings** (tawa extras), **recipe** (stove, numbered), **sides** (chutneys, sambar), each its own row with a small heading icon and a rule between, so a topping is never read as a chutney.

### 2. Every station keeps its work (`job.js`, `run.js`)

- `job.js` keeps one slot per station, `work[kind] = { ticket, item, st, phase, ... } | null`, instead of one `active`. Stepping away (Esc, walking off) **keeps** it. Every slot ticks every frame, open or not.
- What a station needs you for (pour, spread, stir, toppings, the moments) waits while you are away. Only time moves the **final cook**.
- The close-up, the food in the pan and the 3D meter are shown at **every station with work**, all the time (`run.js` keeps one close-up per station instead of `showing`’s one). The bins and the worktop tools stay the open station’s only.

### 3. The final cook (`stations/steps.js` `finishStep`, each station)

After a station’s hands-on steps, its dish **cooks on its own** for a decent stretch:

| station | hands-on | then cooks on its own | over |
| --- | --- | --- | --- |
| tawa | pour, spread, oil (or turn), toppings, fold | crisping on the tawa, about 26 s to golden | burnt |
| steamer | fill the moulds | steaming, about 28 s | dry, cracked |
| fryer | drop, turn each one | frying golden, about 24 s | dark |
| stove | cut, add, stir | simmering under the lid, 24 to 40 s by dish | stuck, burnt |
| coffee | decoction, milk, sugar, pull | none: a drink goes straight to the tray | |

- A new step kind, `finishStep({ id, label, secs, band, burn })`: its value rises by itself from 0 to 1 over `secs`; the band (the last stretch before 1, about a quarter) is done; past it, it **burns** (the score falls off, the food darkens, smoke rises). It needs nobody; it ends when you take the food off.
- It scores like the existing watch steps (`bandScore`), with notes “Pale” / “Burnt”.
- The tawa’s brown, the steamer’s steam, the fryer’s fry and the stove’s simmer become this step; their moments (oil, turn, stir it down) move into the hands-on part, before it.

### 4. The meters in 3D (`stationmeter.js`, new)

- Over every station with work stands a **3D meter**: an upright painted bar on the top beside the work, leant back to be read from over it, filling (pale to golden to burnt for a browning), its done band green with a star that pulses while it’s in, its frame flashing red once past. With the lit sign over the station, you know from across the kitchen when to go back.
- In the close-up the same meter stands beside the work; the panel’s `Gauge` goes.

### 5. The station labels (`stationsigns.js`, new; the dock goes)

- Over each station hangs a **sign**: its icon and name, as the dock’s buttons are today. When the main ticket has a dish for it, the sign lights (gold) and shows the **dish’s picture and name**. When the station’s food is done it shows “Ready”; burning, it goes red.
- The dock (`Dock`) is removed. You walk to a station and press **F** (`plan.js` `nearTo`, as now). Esc steps back to walking where you stood.

### 6. The ready tray and plating (`job.js`, `worktop.js`, `stations/plating.js`)

- When a station’s final cook is in its band (or burnt), its food is **dragged** from the pan onto the **ready tray** on its worktop (a worktop item, like the tools). That ends the station’s work: its score is kept on the item, and the food goes to the **pass** beside the plating table, tagged with its ticket’s number. Coffee goes there when it is pulled.
- At the plating table: a **ticket slot** in the panel; drag a ticket from the rail (or the main ticket) into it. The pass’s food for that ticket is laid out on the worktop; drag each dish onto the plate (or leaf), then its sides as now. When every dish of the ticket is plated it is served.
- **Serving** shows a slip: the guest, each dish on the order and its stars (and the drink), then the server carries it out as now.

### 7. Taking the order (`job.js`, `run.js`)

- Guests walk in and **come up to the order counter** one at a time (the queue as now, the first at the counter). Their order shows in a bubble over them (`Asks`). You walk to the counter and press **F** to take it: the ticket goes up on the rail. There is no dock button for it.

### 8. The panel: only the step now (`hud/Station.jsx`)

- The row of steps goes. The panel shows only **the step to do now**: its name and its control (drag, pad, moment, pieces, beat, Done). During the final cook it says “Cooking: come back when it’s golden” and nothing else; you can walk away.

### 9. Stirring the pot (`stations/stove.js`, `closeups.js`)

- The stove’s stir becomes a game in the pot: the ladle goes round as you circle (the pad, as before). Spots start **sticking** on the bottom ahead of the ladle, darkening over 2.6 s; the ladle coming round over a spot frees it. A spot left to go dark is a burnt bit (the score’s “Caught at the bottom”). The pace band stays. (Dragging the ladle in the pot itself, by the pointer’s ray, is a later step.)

### 10. The camera (`plan.js` `station`)

- Each station’s eye goes **higher and looks further down**: about 0.95 m over the top, 0.3 m back from the cook’s side, aimed at the work’s middle, so the pot’s inside and the tawa’s face are seen.

### 11. The bins’ tags (`bins.js`, `hud/foodtag.jsx`)

- Every bin’s tag must show its picture. Each tag is checked in a screenshot at every station; a tag that fails to draw is drawn again, and a tag hidden by the bin in front or by the panel moves up.

## Tested and checked

- `job.test.js`: a main ticket picked; two stations’ work kept at once; the final cook running while away; taking food to the tray; plating by ticket slot; serving’s slip; walking out clears a ticket’s work.
- `stations/steps.test.js` (or each station’s test): `finishStep` rises with time alone, scores the band, burns past it.
- Each station’s test plays its hands-on part, then the final cook.
- `stove.test.js`: sticking spots appear, are freed by the ladle, burn if left.
- In the browser (Playwright, the dev api): two dishes cooking at once at two stations, the 3D meters and signs seen from the kitchen, a dish dragged to the tray, plated by its ticket and served; every station’s bins with their tags; the camera’s new view.

## Not in scope

- The guest side (eating at a table) and the house’s own cooks stay as they are, except that the house cooks use the new final cook too.
- Several dishes at one station at once (two pots on the stove) is a later step.
