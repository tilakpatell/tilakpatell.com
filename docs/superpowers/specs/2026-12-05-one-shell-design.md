# One shell: the front door, the two views and the settings

5 December 2026. The owner’s ask: “The overall site cohesiveness and switching and GUI and settings need work and an overhaul to make it very good: how we integrate first against repeated visitors coming back, then classic against universe.”

This is the shape of the answer and who builds which part. Four lanes run at once, each in its own session, each into the branch `claude/tender-ptolemy-efs9o8`; that branch is one pull request to `main`.

## What a visitor meets today (shot on `main`, 5 December)

1. **A return is stopped at the door every time.** `index.html` covers the page and `components/launch` shows the full welcome (“Welcome back · A portfolio you can fly through”) on every visit to `/`, even to a visitor who picked the classic site and asked to be remembered. They press a button to get what they already chose.
2. **The switch says something untrue in a world.** `lib/view.js`’s `viewOf` gives a world the visitor’s kept pick, so at `/scranton` the nav’s switch shows “Universe” pressed over a page of cards. A world is neither view.
3. **The switch is gone on the map.** The nav hides under the map; the only way to the classic site is Esc, then a button in the menu’s foot. The front door’s card says “The switch at the top of every page changes it”, which is not so there.
4. **Settings are in five places.** The gear’s sheet (graphics, the universe’s picture, sound, two links, data, the device), the nav’s colour popover (site colours, your colour, the locked ones, backgrounds), the nav’s sun and moon, ⌘K (Start over, Back to the cockpit) and the phone menu (Start over). Nowhere says which view the site opens in, and a classic reader is shown “Universe graphics” and “Anti-aliasing” before sound.
5. **A return is called new.** The tour’s offer (“New here? I’ll show you round”) is made to any visitor whose `tp-tour` is unset, however many times they have been.

## The model

The site has **two views** and **places**:

- the **universe** (the map: `/`, `/universe/:id`),
- the **classic site** (`/home`, `/experience`, `/projects`, `/resume`, `/contact`, `/travel`, `/terminal`),
- a **world** or any other page (`/scranton`, `/galaxy`, `/worlds`, `/changes`, …) is a place reached from either; it belongs to neither.

A visitor has one **kept pick** (`tp-start`: `'universe'`, `'home'` or unset) and one **visit state** (`tp-intro`: unset on a first visit). Every surface reads those two through `lib/view.js` and `lib/visit.js` and nothing else.

## 1. The front door (lane A)

| visitor | at `/` |
| --- | --- |
| first visit | the welcome, as now (intro, skip to the universe, classic site, résumé) |
| return, picked classic | `/home` at once: no cover, no welcome, no dark flash |
| return, picked the universe | straight into the arrival: the cover with the map’s bar, then the map. No button to press. The arrival’s card greets them (“Welcome back”) and carries two quiet ways out: “Replay the intro” and “Classic site” |
| return, no pick kept | the welcome’s return face, as now |
| a phone | the classic site, as now |

- The rule is pure and tested: `doorFor({ seen, start, phone, hash })` in `src/lib/visit.js` returns `'welcome' | 'welcome-back' | 'arrive' | 'classic' | null`. `index.html`’s inline script copies it (as it copies `lib/handheld.js`’s phone rule today) and a test holds the two to the same answers.
- `index.html` sets no cover for `'classic'`; for `'arrive'` it sets the cover (`data-intro='go'`) so the map is never seen half made.
- “Replay the intro” is an event, `tp:intro` (`replayIntro()` in `src/lib/visit.js`, already stubbed on the branch). `Launch.jsx` hears it from anywhere and plays welcome → tour → crawl → cockpit → arrival without forgetting anything. ⌘K gains “Replay the intro”; “Start over” stays what it is (it forgets the visit).
- The tour’s offer is for a first visit: `offerHere` takes the visit state and stays quiet for a return whose `tp-tour` is unset (the guide and ⌘K still have the tours). Lane A owns that change in `lib/tour.js` and `components/tour/`.
- `universe/StartChoice.jsx` (the card for a visitor the welcome did not ask) keeps its job; its note must be true once lane B lands (“The switch at the top of every page changes it”).
- A scripted visit (`navigator.webdriver` with `tp-intro` set) goes straight in, as now: every check script depends on it.

## 2. The switch and the chrome (lane B)

- `viewOf(pathname, start)` returns `'universe' | 'classic' | 'world'`. Callers that want “the view a world’s way out leads to” ask a new `homeView(start)` (`'classic'` for a kept `'home'`, else `'universe'`). Every caller of `viewOf` is moved in this lane (`grep -rn "viewOf(" src`), the HUD kit’s way out included.
- **The switch never lies.** In a view its segment is pressed. In a world neither is pressed: the switch reads as two ways back (titles “Back to the universe map”, “Back to the classic site”), and the one `homeView` names is drawn as the default way back (a ring, not a fill).
- **The switch is in the same place in both views.** On the map (no nav) a compact one sits in the top row beside the Esc Menu chip, built from the same `ViewSwitch` (a `size="hud"` face in `universe/hud.css`’s terms: glass, never bare over the 3D). It hides wherever the nav hides for flying if it would cover the flight HUD, but the Esc menu’s “Classic site” stays. The check: from `/universe` a visitor reaches `/home` in one click, and back in one click.
- Switching keeps your place both ways (`universePathFor`, `classicPathFor`), as now; the toast (“The site opens here from now on.”) stays one sentence and is said only when the pick changes.
- The wordmark goes to the front of the view you are in; in a world it goes to the front of `homeView`.
- The phone menu’s “View the site as” block and the nav’s left cluster (wordmark, switch) are this lane’s. The nav’s right cluster (search, colours, gear, sun and moon, Résumé) is lane C’s.
- Words: `src/lib/words.js` and `src/components/universe/words.js` gain or keep one word per thing (“Universe”, “Classic site”, “Universe map”). No new synonyms.

## 3. Settings (lane C)

One panel, organised by what a visitor wants, the same in the gear’s sheet and in the universe menu’s Settings tab (`SettingsContent` stays the one drawing; its props stay as they are: `onNavigate, at, onFocused, className, children, inFlight`).

Sections, in this order, each with a heading `#settings-<id>` (the ids `graphics`, `sound`, `controls`, `data`, `device` keep working for `openSettings({ at })`):

1. **General** (`general`, new, first)
   - *Open the site in*: Universe · Classic site (`readStart`/`saveStart` from `lib/view.js`; shows the kept pick, changes it without navigating; hidden on a phone, where the hint says why).
   - *Appearance*: Light · Dark · System (the provider learns “System”: clearing `tp-mode` follows the system again), *Site colours* (the nav popover’s `ThemeOptions`, moved to `src/components/theme/` and drawn here too), *Backgrounds* (the ambience switch).
   - *Motion* (moved up from Graphics).
   - *This visit*: “Replay the intro” (`replayIntro()`), “Take a tour” (opens the guide’s tours), “Start over” (`restartSite`, with one sentence saying what it forgets and keeps).
2. **Graphics** (`graphics`): Quality, 3D, Render resolution.
3. **The universe’s picture** (the `Video` block): shown open on the map and in a world; elsewhere folded under one disclosure, “Advanced: the universe’s picture”, shut by default.
4. **Sound** (`sound`).
5. **Controls** (`controls`).
6. **Data** (`data`): ask before a big download, and a link to `/worlds` (“Installed worlds”).
7. **About this device** (`device`).

The sheet itself: wider on a desktop (two columns: a section list on the left that scrolls the body and marks where you are; the body on the right), a row of chips above the body on a phone, focus kept in, Esc out, the house parts only (`parts.jsx`’s `Segmented`, `Slider`, `Row`; `.btn`, `.chip`, `.switch`, `CloseButton`, `.dialog-title`). Inside the universe menu’s tab the section list is not drawn (the menu has its own tabs); the sections are the same.

The nav keeps the colour dot and the sun and moon as shortcuts (they are one click, and visitors use them), and the gear opens the sheet at General. The colour popover and the sheet draw the same `ThemeOptions`, so they cannot disagree. The phone menu’s colours block stays; its “Start over” moves into Settings (the menu keeps “Settings”).

`settings.js` stays pure and tested; a new field (the mode, say) follows the file’s pattern (kept in `tp-settings`, the older key written too, the older key winning on read).

## 4. Every device (lane D, and a bar for every lane)

The owner, the same day: “See how to make it look amazing and work amazing for devices.”

The site is held to device classes, not breakpoints:

| device | what it gets | what good means |
| --- | --- | --- |
| a phone in one hand (360×640, 390×844, and on its side) | the classic site; the universe offered, never in the way | thumb reach, actions near the bottom, 44 px hit areas, no hover-only meaning, safe areas, a welcome that is a welcome |
| a tablet by touch (820×1180, 1180×820) | both views; the universe by touch | room used, 44 px hit areas, the map’s chrome clear of the sticks and thumbs |
| a short laptop (1280×720) | both views | nothing that matters under the fold of a sheet or a welcome; sheets fit the height |
| a desktop (1440×900, 1920×1080) and an ultrawide (2560×1080) | both views | the room used with intent; prose held to `--measure`; chrome neither stranded in a corner nor stretched thin |

- `scripts/devices-check.mjs` (lane D) opens that matrix against the classic pages, the shell’s overlays (the menu, the guide, ⌘K, the settings sheet), the map and a world’s light page, in light and dark, and fails on: the document overflowing sideways, a control under its hit size, fixed things overlapping, text clipped or under a notch, body text under 14 px on a phone, a console error. It is run on each lane and again on the merged branch.
- Lane D fixes the classic pages, the footer, the guide, the corner furniture, the phone’s welcome (`components/handheld`) and the worlds’ cards. Lanes A, B and C hold their own surfaces to the same table.

## What every lane keeps

- `docs/health/RULES.md` (layers, size, tests beside the file, the UI rules: tokens, the 4 px grid, one drawing per concept, one word per thing, text over 3D on glass, British spelling, curly quotes, sentence case) and `.claude/skills/autopilot/SKILL.md`’s standing rules. Use `design-taste-frontend` for anything laid out and `test-driven-development` for any rule.
- No new dependency. No renames for taste. No reformatting of lines you are not moving.
- Pure rules in tested files first (`lib/visit.js`, `lib/view.js`, `launch/rules.js`, `settings/settings.js`), then the drawing.
- Light and dark, a square theme and a round one, a phone (390 px), a tablet (900 px) and a desktop (1440 px): look at each in a browser before calling it done (Chromium and Playwright are installed; a scripted visit needs `navigator.webdriver` overridden to see the welcome, see `index.html`).
- Before a lane is done: `npm run lint`, `npm test`, `npm run build`, `node scripts/health.mjs --check --skip build`, all green; and the lane’s own screenshots looked at.
- Stay in your lane’s files (below). If you must touch another lane’s file, keep the change to the lines you need and say so in the pull request.

## Lanes and files

| lane | owns |
| --- | --- |
| **A, the front door** | `index.html` (the inline script and cover), `src/lib/visit.js`, `src/components/launch/**`, `src/pages/Front.jsx`, `src/components/universe/StartChoice.jsx`, `src/lib/tour.js` (`offerHere`) and the offer in `src/components/tour/`, `src/lib/restart.js`, ⌘K’s “Replay the intro” row (one row in `CommandPalette.jsx`), `docs/superpowers/specs/2026-11-08-the-launch-design.md` if a line in it stops being true |
| **B, the switch and the chrome** | `src/lib/view.js`, `src/components/ViewSwitch.jsx`, `Nav.jsx`’s left cluster and the phone menu’s view block, the map’s top row (`src/components/universe/` HUD files that draw the Esc Menu chip, `hud.css`), `universe/menu/SiteTab.jsx`, the HUD kit’s way out (`src/runtime/hud/`), `src/lib/words.js`, ⌘K’s view rows |
| **C, settings** | `src/components/settings/**`, `src/styles/lazy/settings.css`, `src/theme/ThemeProvider.jsx` (the System mode), a new `src/components/theme/` (the colour options moved out of `Nav.jsx`), `Nav.jsx`’s right cluster and the phone menu’s colours and buttons, `universe/menu/SettingsTab.jsx` |

The contract between lanes is small and already on the branch: `lib/view.js`’s `readStart`, `saveStart`, `START_KEY`, `VIEW_EVENT` (names and meanings unchanged) and `lib/visit.js`’s `replayIntro()` / `INTRO_EVENT`.

## Done means

A first visit meets the welcome once. A return lands where it chose with nothing to press. The switch is in the same corner of the classic site and the map, tells the truth in a world, and one click each way keeps your place. Every setting the site keeps is in one panel, in the same order in the gear’s sheet and the universe’s menu, and that panel says which view the site opens in and lets a visitor replay the intro or start over.

On every device in section 4’s table the same holds, and `scripts/devices-check.mjs` says so on the merged branch.
