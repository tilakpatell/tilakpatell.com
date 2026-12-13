# Dickansh’s world: the Tiffin House as a game

The tiffin-game lane of 2026-12-13: the Tiffin House’s day played first, then given more to do (regulars, a streak at the pass, the day’s special) and a way back from a mistake (a station started again). Software GL (SwiftShader) in the container, 1280 × 800: pictures, the rules read, and input timed in JS, not frame times.

## How it was played

A Playwright script outside the repository, on a worktree of the branch, sealed a made-up museum as `scripts/dickansh-cost.mjs` does (the owner’s `sealed.json` put back after, never committed), walked into the hall (`party.walk(true, { x: 28.5, z: 76.5 })`), asked the manager for a job and worked the day through `window.__dickansh.party.tiffin`: each order taken at the window as its guest stood at the counter, a dosa cooked at the tawa by the station guide’s words alone (each step acted on as the guide moved to it), taken off, carried to the plating table and slotted. A second run worked a day 4 from a save with every regular already in the book, at the pass, to see the hearts, the special and the bin. The streak’s flame and the day’s end with the pass’s tiles were staged by putting the numbers into `peek()` (the HUD’s look only: in software GL a day runs about a tenth as fast as on a real chip, so a streak of guests fed is an hour’s run). The pictures are not committed.

## What was seen before

- **A day.** Day 1: four guests, the first at the counter about 3 s in (game time), the rest 30 to 50 s apart; the window’s chip on the line (“Meena at the window”) says from anywhere that someone is waiting. The guide led the tawa right through, “Pour the batter, a ladle’s worth, in the middle” to “Take it off, straight away, while it’s crisp”, and the plating table’s “Drag a ticket in, Lay a plate, Put the food on, Ladle the sides, Ring the bell”, each with its dot. Nothing was unclear to follow from the words.
- **Input to response.** A press through `tiffin.act` returns in 0.1 to 1.4 ms in JS, and its change is in `peek()` (its `rev`) before the next frame: taking an order 7.6 to 7.9 ms to the next frame, a ticket into the slot 4.4 to 5 ms, taking a food off 31 ms, the manager’s day start 80 to 87 ms (it lays out every station’s things at once; the next frame in software GL). The HUD reads `peek()` every frame, so what you did shows on the next one.
- **No way back.** A burnt or wrong food on a station could only be taken off onto the tray (one of its four places) and carried; a plate laid with the wrong base, or a side ladled to too much, stayed on the serving tray and went out with the bell. A mistake cost the ticket.
- **The same every day.** Guests were drawn from a list of forty names, a party regular now and then (15%), the King from day 5; nothing was remembered from one day to the next but the points, tips and rank. A day was orders in, dishes out, a grade.

## What changed

- **Regulars** (`tiffin/regulars.js`). The house keeps a book in the save (`book`, read with a default). From the second day one regular comes in every day (Ravi uncle, DJ Bunny, the photographer, Lakshmi aunty, Chintu), asking first for the dish they like (Ravi pongal, else idli; Bunny mirchi bajji, punugulu or vada; …), and the King for masala dosa. Once they’ve been served before it is their usual: a heart on its picture on their ticket and over their order at the window, a heart by their name, and ₹10 a visit on the tip for it got right at four stars or more, five visits’ worth at most.
- **The streak** (`tiffin/pass.js`). Each guest served at four stars or better adds one; fewer or a walk-out breaks it. From the second in a row the tip is a tenth more for each, half again at most. A flame with the count at the end of the line, so it is seen at a station too; the toast says “3 in a row”.
- **The day’s special.** One food open at the rank, the same all day (by the day’s number), a star on the day’s card and on its tickets; more guests ask for it, and it pays a quarter more points at three stars or more.
- **Start again.** A bin on the station card when there is something to throw away (Backspace; View/Share on a controller, written on the pad’s help line and in the Keys): a station is laid out fresh as at the day’s start, and at the plating table the plates come off with their food back on the counter.
- **Goals.** `usual` (“Just the usual”) and `streak` (“On a roll”: five in a row) in the To do; the day’s end shows the best run, the regulars served their usual and the specials sent out; the book keeps the best streak and the specials served across days.

## What was seen after

- **The special.** Day 4 opened with “Day 4: 7 guests · Special: Plain dosa”; the day’s card shows the dosa’s picture with its star and the word, and the ticket that asked for it a star on that dish, on the line and in full.
- **The bin.** At the tawa with batter poured, the bin stood beside the way out; pressed, the tawa was laid out fresh (the guide back to “Pour the batter”, no dot filled) and the bin went, there being nothing left to throw away.
- **The streak and the day’s end** (staged): the flame with its count sits after the last ticket, the same size as the window’s chip; the day’s end has a second row of tiles, the best run, the hearts and the special’s picture with its count, under the three it had.
- **The regular’s heart** was not seen in the browser: the day’s regular came after the three guests the run waited for. It is held by `job.test.js` (a regular’s ticket marked, the usual paid, the book’s visits counted).
- The run’s console had ten “403 (Forbidden)” resource errors, the same in both runs; they were not traced.

## Numbers

Plans of 200 seeds a day (`regulars.js` `dressDay` over `day.js` `planDay`), with every regular already in the book from day 3:

| day | guests | regulars a day | usuals a day | share asking for the special |
| --- | --- | --- | --- | --- |
| 1 | 4 | 0.5 | 0 | 0.52 (four foods open) |
| 2 | 5 | 1.2 | 0 | 0.37 |
| 4 | 7 | 1.3 | 1.3 | 0.38 |
| 8 | 10 | 1.7 | 1.7 | 0.37 |

What the pass can add, proved (`proofs/Proofs/TiffinPass.lean`): at most half a guest’s tip from the streak, ₹50 of loyalty and half a five’s rounding; at most a quarter of their points and half a point from the special. A whole day played well by the tests’ cook (`job.test.js`) ran a streak of five or more and earned `streak`.

## Left

- **On a real chip and a tablet.** The day was worked in software GL only, at about a tenth of real time; how a day’s pace feels from quiet to rush, and the bin’s and the tags’ size by touch, want a supported tablet and a controller.
- **More in the lull.** The owner’s directions also named prep ahead in a quiet stretch (the decoction, the bins topped up, a table wiped), small events (a big party’s order, a power cut, the festival day), tips that buy something a visitor can see, and things to do in the hall with no day on. Each needs a 3D piece in the kitchen or hall (`worksets.js`, `worktop.js`, the house’s lanes) as well as its rule; none was started, so none is half done.
- **The regulars’ faces.** A regular’s look is a seed like any guest’s, so Ravi uncle looks different each day; keeping a regular’s face from day to day is the people lane’s (`tiffin/staff.js`).
