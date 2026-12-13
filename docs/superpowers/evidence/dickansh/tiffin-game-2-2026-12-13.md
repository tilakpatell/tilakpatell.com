# Dickansh’s world: the Tiffin House, round two

The second tiffin-game round of 2026-12-13: things to do beyond the day’s orders. The tips the jar has taken now buy things for the kitchen that change how a day plays, and from day three a day may hold an event. Software GL (SwiftShader) in the container, 1280 × 800: pictures, the rules read and played by the tests, not frame times.

## How it was played

As in [round one](tiffin-game-2026-12-13.md): a Playwright script outside the repository, a made-up museum sealed (the owner’s `sealed.json` put back), worked through `window.__dickansh.party.tiffin`, this time on a worktree with its own `npm ci`. A save at day 5 with ₹900 of tips: the shelf at the manager, a bigger tray bought, the day started, orders taken at the window until the inspector’s ticket was up. The day’s end with the shelf laid in was staged through `peek()` (in software GL a day runs about a tenth as fast as on a real chip).

## Round one’s 403s

The ten “403 (Forbidden)” console errors of round one’s runs were Vite’s dev server refusing fourteen font files (fontsource’s Archivo, Cinzel, JetBrains Mono, Luckiest Guy and Noto Sans Telugu, under `/@fs/…/node_modules/`): the play worktree linked `node_modules` from the main checkout, outside Vite’s allowed root. An artefact of that scratch setup, not the site’s; round one’s pictures show the HUD in its fallback faces. This round’s worktree has its own install.

## What changed

- **The shelf** (`tiffin/shop.js`, `hud/Shop.jsx`). The wallet is the tips taken over every day less what is spent. Four things, each bought once: a better ladle (₹250: each side’s right amount 0.8 to 1.2 ladles, not 0.85 to 1.15), a bigger tray (₹300: five, not four), a bench by the window (₹400: every guest waits 15% longer) and a brass bell (₹500: ₹5 more on every tip at four stars). Shown at the manager with no day on, and on the day’s end under its tiles; bought with a press, with no day on only. Kept in the same save as its `shop`, read with a default: an older save opens with nothing bought.
- **The day’s event** (`tiffin/events.js`). From day three, about one day in two (55%), chosen by the day’s number so the shelf can say “Day 5: The health inspector is coming” before the apron goes on: a rush (three guests arrive within two seconds of each other), the party from over the road (one guest ordering three dishes and a drink, waiting 1.6 times as long, tipping twice over; a group mark on the ticket) or the health inspector (50 points more at four stars; a magnifier on the ticket). The day’s card names it; the day’s opening toast says it.
- **A bug found on the way**: the party first ordered four dishes and a drink, five asks, more than a serving tray’s four plates; the job’s test of a party day failed at the tray, and it is three dishes and a drink now.

## Left

- **Something to do in a lull, and with no day on** (wipe a table, top up the chutney pots, ring up the till): each wants a thing in the hall or the kitchen to do it to by hand, in the house’s 3D (`worksets.js`, `worktop.js`) or the hall’s (the house lane’s `hall.js`); not started, so nothing is half done.
- **The power cut** of the owner’s list: every station here cooks on a flame, so a cut would only dim the lamps, which are the house lane’s (`lamp.js`, `house.js`); not done.
- **The shared day’s seam** (`stepDay(value, action)`, `createJob(ctx, { shared })`) did not fall out of this round: the shelf is read at the day’s start and the events dress the plan before it, both outside the day’s running state, which is still `job.js`’s closure. Building the seam is a rewrite of `job.js`’s state into one value stepped by named actions; it is the multiplayer lane’s next step, on top of this.
- On a real chip and a supported tablet: the shelf’s buttons by touch (44 px on a coarse pointer) and by controller (it is a `data-pad-menu`), and a day’s pace with an event in it.
