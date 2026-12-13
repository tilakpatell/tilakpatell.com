# The Classic site’s performance, and the repository’s bloat

2026-12-13. An audit and a design; nothing here is built yet. It covers the shell and the Classic site (everything DOM, CSS and React) and bloat across the repository. The 3D side (the Universe, the galaxy, the worlds’ loops and shaders) is a sibling design’s; the look of things (spacing, dialogs, style) is a third’s. Battlefront is out of scope.

## What was asked

The owner: “Go throughout the website and find places and transitions and animations and whatnot that are not high performant and replace them … increase performance of the site and work on reducing site bloat.”

## What is wrong today, measured

Everything below was measured on `main` at `793c9c40` with `scripts/classic-perf.mjs`, written for this design and kept: it serves `dist/` gzipped, drives Chromium as a phone (390×844 at 3, touch, CPU slowed four times, a slow 4G of 1.6 Mbit/s and 150 ms a round trip) and prints a row a route.

```
npm run build
CHROME=/opt/pw-browsers/chromium node scripts/classic-perf.mjs            # every Classic route, a phone
CHROME=/opt/pw-browsers/chromium RUNS=3 OUT=lab/before.json node scripts/classic-perf.mjs /home /travel
VIEW=desktop CPU=1 NET=off node scripts/classic-perf.mjs /home            # a desktop, unthrottled
```

(`CHROME` only where Playwright’s own browser is not installed, as in a cloud session.) Numbers are one run each on a cloud machine with no graphics chip; `/home` run twice agreed within 7%. An implementer takes a fresh before with `RUNS=3` on their own machine and compares against that, never against this table.

**A phone, slowed (CPU ÷4, slow 4G):**

| route | requests | kB over the wire | of it JS | FCP ms | LCP ms | TBT at load ms | scroll: TBT ms | scroll: frames over 50 ms | scroll: seconds restyling | scroll: CLS |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/home` | 237 | 927 | 594 | 4,104 | 6,332 | 506 | 10,218 | 60 | 11.7 | 2.07 |
| `/experience` | 223 | 964 | 574 | 4,052 | 6,176 | 423 | 5,819 | 54 | | |
| `/projects` | 222 | 804 | 574 | 3,980 | 5,300 | 311 | 6,571 | 50 | | |
| `/resume` | 221 | 783 | 574 | 4,108 | 5,140 | 375 | 8,324 | 54 | | |
| `/contact` | 222 | 804 | 574 | 4,108 | 5,300 | 374 | 9,413 | 56 | | |
| `/travel` | 227 | 880 | 586 | 3,944 | 6,160 | 319 | 9,260 | 51 | | |
| `/terminal` | 232 | 850 | 635 | 3,916 | 5,716 | 224 | 0 | 0 | | |
| `/worlds` | 227 | 795 | 585 | 4,344 | 4,688 | 672 | 0 | 0 | | |
| `/changes` | 226 | 893 | 578 | 4,096 | 4,520 | 492 | 0 | 0 | | |

The scroll is the script’s own: a screen every 400 ms to the foot of the page, which on the six feed pages walks the whole feed (62 screens, 46,708 px, 4,294 elements by the end). CLS at load is 0.001 to 0.005 on the feed pages, 0.058 on `/worlds` and 0.18 on `/changes`.

**A desktop, unthrottled (1440×900):** `/home` FCP 272 ms, LCP 1,392 ms; the same scroll holds the main thread 4,169 ms in long tasks, 68 frames over 50 ms, 2.7 s restyling, CLS 1.83. So the scroll’s cost is not a slow phone’s alone.

Three things account for nearly all of it.

### 1. The colours changing under a scroll restyle the whole document

The page’s theme follows the section in the middle of the screen (`src/theme/ThemeProvider.jsx:222-236`, an IntersectionObserver over `[data-theme-section]`; Home has nine such sections, Projects three, Experience and Travel two each). Each change writes `data-theme` on `<html>` (`ThemeProvider.jsx:88-94`), which invalidates the style of every element against an entry stylesheet of 2,304 rules, 444 of them keyed on `data-theme`. A scroll down the feed changes the theme 20 times.

Measured by switching one suspect off at a time (the same scroll of `/home`, phone, CPU ÷4, no network limit; the harness is in “How it is checked”):

| what was changed | seconds restyling | TBT ms | long tasks | CLS | theme changes |
| --- | --- | --- | --- | --- | --- |
| nothing (the site as it is) | 12.59 | 10,958 | 69 | 2.066 | 20 |
| the scroll bar’s blade hidden (`.saber-progress`) | 12.23 | 10,830 | 62 | 2.066 | 19 |
| the route line hidden | 11.23 | 9,194 | 65 | 2.068 | 20 |
| every CSS animation off | 12.99 | 11,703 | 66 | 2.299 | 20 |
| **the theme pinned** (`sessionStorage tp-theme-pin = aws`) | **3.51** | **1,330** | 31 | **0** | 0 |
| `content-visibility: auto` on the feed’s pages that are not current (a crude intrinsic size) | 5.95 | 4,647 | 52 | 4.5 (the crude size’s) | 13 |

So a theme change costs about 450 ms of restyling on the slowed phone (about 135 ms on the desktop, unthrottled: 2.7 s over 20), it is nine tenths of the scroll’s blocked time, and it is all of the scroll’s layout shift: a theme sets type metrics as well as colours (`--eyebrow-tracking` differs by theme, `src/index.css:44, 245, 326`, read at `:578`), so text in view reflows as the colours change (the shifts the script names: “text in .eyebrow”, and elements replaced in the same frame). The animations, the blade and the route line are not the cost.

Three things multiply it:

- `ThemeProvider.jsx:92-94` adds `theme-switching` to `<html>` and takes it off two frames later; `src/index.css:500` is `.theme-switching *, .theme-switching *::before, .theme-switching *::after { transition: none !important }`, a universal descendant rule, so the class coming off is a second restyle of the whole document.
- `src/components/Nav.jsx:78` refits the bar on every change of `active` (the theme): `setFit(0)`, then `:67-77` measures `scrollWidth > clientWidth` in a layout effect and drops one item a render, up to ten renders (`src/components/navFit.js`), each a forced layout in the frame the whole document was just invalidated.
- `ThemeProvider.jsx:95-100` sets state (`seen`) inside the same layout effect the first time a theme is seen, so every consumer of the theme renders twice for that change.

### 2. Every visit downloads the Universe’s models and a command palette it has not asked for

A Classic route on a phone, which can never enter the Universe, makes about 225 requests and takes 575 to 635 kB of gzipped JavaScript. It is made of:

- **The entry’s static closure: 98 chunks, 274 kB gzipped** (711 kB raw), 97 of them `modulepreload` links in `dist/index.html`. React and the router are 80 kB of it and the shell proper 39 kB. The rest is what `src/App.jsx` imports statically for things a Classic visit seldom or never draws:

  | gzip-ish built size | what | pulled in by |
  | --- | --- | --- |
  | about 75 kB raw (`outfit`, `ship`, `lighting`, `universes`, `layout`, `paint`, `orient`, `spring`, `standing`) | the Universe’s ship and paint tables | `src/components/Achievements.jsx:7-8` (`partsUnlockedBy`, `paintsFor`), used only to word one toast (`:335-341`); and `src/components/universe/online/useOnline.js:1-9` |
  | 24 kB raw (`road`, `where`) | Middle-earth’s road and the list of where a pilot is | `src/components/universe/online/where.js:8-11`, through `OnlineProvider.jsx:4` and `src/components/handheld/rules.js:3` |
  | 23 kB raw (`device`, `gpuProbe`, `gpu`) | graphics tiering | `src/components/ambience/Ambience.jsx:4`, `src/components/cutscene/Cutscene.jsx:4`, `src/components/hyperspace3d/load.js:6` |
  | in `index` plus a render-blocking `hud-*.css` of 14.9 kB (4% of it used on `/home`) | the entry cutscene’s overlay and the worlds’ HUD kit | `src/App.jsx:29` → `Cutscene.jsx:6-8` |
  | in `index` (`styles`, `crossing`, `jumpGL`, `timeline`) | the jumps’ styles and the 3D crossing’s timeline | `src/App.jsx:19, 25, 27` |
  | in `index` (26 kB of source) | controller navigation | `src/App.jsx:13` |
  | in `index` (46 kB of source) | the tour’s host and the settings’ host | `src/App.jsx:17, 34` |
  | 23 kB raw (`looks`, `economy`, `tree`, `goods`) | the wardrobe, the economy and the skill tree | `useOnline.js:2`, `src/components/hangar/skills/SkillsProvider.jsx:3-6` |

- **The pages fetched ahead at idle** (`src/App.jsx:288-300`, `fetchPages`): the feed and its six pages, 190 kB, which the feed would fetch as it is scrolled anyway; and **the command palette’s closure, 163 kB in 55 chunks**, on every visit, a phone’s included. `src/components/CommandPalette.jsx:48-50` imports `DESTINATIONS` from `./universe/nav` and `EXPANSIONS` from `./universe/shared/online` for two lists of names, and they bring `crews` (40 kB gzipped), `registry`, `hunterRules`, `words`, `pose`, `spells`, `protocol`, `duel` and forty more.

Coverage on `/home` (Chromium’s own, the page loaded and left six seconds): of 1,498 kB of script parsed, 49% ran.

- **The entry stylesheet: 235 kB raw, 60 kB gzipped, render-blocking, 11% of it used on `/home`.** Its sources, by size: `src/styles/extras.css` 90 kB, `src/index.css` 59 kB (with Tailwind’s output), `src/styles/dialogs.css` 26 kB, `src/runtime/hud/hud.css` 21 kB (the separate blocking file above), `src/styles/middleearth-themes.css` 20 kB, `src/styles/feel.css` 13 kB, `src/components/ambience/motifs.css` 11 kB, `src/components/tour/offer.css` 9 kB, the other theme sheets 15 kB. About 48 kB of source is rules for themes a visitor has to unlock (`caribbean-themes.css`, `middleearth-themes.css`, `fan-dark-themes.css`, most of `house-nights.css`, `extras.css:110-157, 779-820, 868-919, 1172-1206`), and about 12 kB is for routes that are not Classic (`extras.css:614-624, 692-697, 717-737, 934-1003, 1138-1141, 1164-1171, 1207-1223`).

### 3. The first screen’s text waits behind two lazy chunks and an entrance

FCP to LCP is 2.2 s on the slowed phone (4.1 s to 6.3 s on `/home`) and 1.1 s on an unthrottled desktop. The LCP element is the hero’s text (`H1.display.hero-in`, or the lead paragraph). It is late for two reasons: the page is two dynamic imports deep (the entry, then `Feed.jsx`, then `Home.jsx` and its 26 chunks, each a round trip after the last has run), and the hero comes in from `opacity: 0` on a stagger (`src/index.css:1142-1143`, `hero-up`, 0.6 s after a delay of 80 to 420 ms a line), and an element is not a candidate until it is painted.

## The design

Four lanes, each a session’s work, each owning files no other lane touches. Order inside a lane is by gain for the risk.

| lane | owns | waits on | size |
| --- | --- | --- | --- |
| **A. The scroll** | `src/theme/ThemeProvider.jsx`, `src/components/Nav.jsx`, `navFit.js`, `src/components/feed/**`, `src/components/RouteLine.jsx`, `src/components/ScrollSaber.jsx`, `src/components/ui.jsx`, `src/index.css` | nothing | a session |
| **B. The download** | `src/App.jsx`, `src/main.jsx`, `index.html`, `vite.config.js`, `src/components/Achievements.jsx`, `src/components/CommandPalette.jsx`, `src/components/universe/online/where.js`, `useOnline.js`, `OnlineProvider.jsx`, `src/components/handheld/rules.js`, `src/components/hangar/skills/SkillsProvider.jsx`, `src/components/hyperspace3d/load.js`, new files it makes | pull requests #1962 and #1964 (both change `src/App.jsx`; #1962 also `src/components/games/PadNavigation.jsx`), and the lane removing the worlds’ first-landing brief (`src/components/tour/`); its task B7 waits on lane C | a session and a half |
| **C. The stylesheets and their motion** | `src/styles/**` but `src/styles/lazy/deathstar.css` (#1994’s), `src/components/tour/tour.css`, `src/components/ambience/motifs.css`, `src/stages/stages.css`, `src/components/worlds/worldgate.css`, `src/components/travel/AkshardhamDay.jsx`, `src/pages/Travel.jsx`, `src/components/Portrait.jsx` | nothing | a session |
| **D. The repository** | `package.json`, `package-lock.json`, `docs/stack/`, `public/photos/`, `src/data/photos.js` (through its script), the test-only modules listed | the owner’s word on D3 and D4 | half a session |

### Lane A: the scroll

The aim: a scroll down the feed on the slowed phone holds the main thread under 2,500 ms in long tasks (from 10,218), with a scroll CLS under 0.1 (from 2.07) and no frame over 100 ms from a theme change.

1. **Skip what is off screen** (`src/components/feed/feed.css`, `src/index.css`). Give each feed page’s sections `content-visibility: auto` with `contain-intrinsic-size: auto <a measured height>` (the `auto` keeps the last real size, so a section scrolled past does not jump). A browser skips style and layout for a skipped subtree, so a theme change restyles what is on screen and not 4,300 elements. The measurement above (pages, not sections, and a guessed size) already took the restyling from 12.6 s to 6.0 s; sections will do better, since Home alone is nine. Apply it to the direct sections of a page (they are `<section>`s: twelve in `src/pages/Home.jsx`), never to the hero (the LCP), and not to a section holding a `position: sticky` or an element `RouteLine` measures unless its line is checked. `src/components/RouteLine.jsx:96-115` reads every waypoint’s box on mount: a read of a skipped element forces its layout, which is correct but paid once; keep it as a single batch. Risk: medium. In-page search, anchors (`src/lib/anchors.js`) and the keyboard’s Tab reach skipped content by design, but check each; print must show the current page (`feed.css`’s print rules). Acceptance: the script’s “scroll style s” on `/home` under 4 s before any other task, scroll CLS no worse than before, `node scripts/devices-check.mjs` green.
2. **A theme change is one restyle, not two** (`ThemeProvider.jsx:88-94`, `src/index.css:500`). Drop the `theme-switching` class and its universal rule. What it guards against is hundreds of colour transitions starting at once; guard it where the transitions are declared instead: the shell’s colour transitions take their duration from a custom property set on `:root` (`--t-theme`, normally the token’s value), and the theme’s own rule block sets nothing. Simplest proven alternative, if that touches too many rules: keep the class but remove it in the same task that set the theme when the change came from the scroll (a scroll change needs no guard if the colour transitions are short), and keep the two-frame guard for a picked theme only. Acceptance: with a `PerformanceObserver` on long tasks, one long task a theme change, not two; no colour visibly animating element by element on a change (look at it).
3. **The nav does not refit for a colour** (`src/components/Nav.jsx:55-90`). Refit when the bar’s content width can have changed: a `ResizeObserver` on the bar and on the theme’s name label, not `active` in the dependency list at `:78`; ignore a resize that changed only the height (a phone’s address bar hiding), as `RouteLine.jsx:281-284` does; and start a refit from the last fit that held at this width instead of from 0. `navFit.js` is pure and tested: its rule changes get their test first. Acceptance: React’s profiler (or a counter in a dev build) shows `Nav` rendering once a theme change, not up to ten times; the bar still drops Terminal, Music and the colours in the same order at 390, 768, 1024 and 1440 px (`node scripts/devices-check.mjs`).
4. **A scroll theme changes colour, not type** (the owner’s to decide: see “Decisions”). If agreed: the metrics a theme sets (`--eyebrow-tracking` and any other length, weight or font a company theme overrides: list them with `grep -n "tracking\|--font\|--fs-\|--r-" src/index.css` inside the theme blocks) apply only when the theme was picked (`html[data-theme-pinned]`, set beside `data-theme` when `pinned` is true), and a theme reached by scrolling keeps the default’s. Acceptance: scroll CLS on `/home` under 0.05; a picked theme looks exactly as it does today (the before and after screenshots of `node scripts/autopilot-check.mjs --routes /home` with a theme pinned are the same).
5. **`seen` out of the layout effect** (`ThemeProvider.jsx:95-100`). Keep the set in a ref and write the session value there; publish it through its own small store (`useSyncExternalStore`) to the two things that read it, so the first sight of a theme is one render of the tree. Acceptance: the profiler shows one commit of `ThemeProvider` a change.
6. **The feed re-renders the page that changed, not all six** (`src/components/feed/Feed.jsx:59-110`). `memo(FeedPage)`; keep each page’s context object the same between renders unless its own `active` flipped (`:69` rebuilds all six on any change); the `navigate(..., { replace: true })` at `:76-78` re-renders the shell, so memo the page components the feed mounts. Acceptance: at a page boundary the profiler shows two pages rendering (the one left and the one entered), not six.
7. **The route line and the title fit, on a phone’s address bar** (`RouteLine.jsx:322-329`; `src/components/ui.jsx:155-166`). The line rebuilds every WAAPI scroll timeline when `innerHeight` changes, which on Android is every show and hide of the address bar, once a mounted page: rebuild on a width change or a change of the page’s own height only, and only for the page that is current. `useFitTitle` interleaves writes and reads a title (remove the size, read, append a probe, read, remove, read, set): read all, then write all, and skip when the parent’s width is what it was. Acceptance: no long task on a touch scroll that hides the address bar (check on a real phone or a supported tablet; the script cannot hide a bar).
8. **`ScrollSaber.jsx:62`** reads `clientWidth` in every frame of its fallback path: cache it in `measure()`. Small; do it while in the file.

### Lane B: the download

The aim, on any Classic route on a phone: the entry’s static closure under 170 kB gzipped (from 274) in under 45 requests (from 98); total JavaScript by the time the page is quiet under 330 kB (from 575 to 635); the blocking stylesheets under 40 kB gzipped (from 60 plus the HUD’s); FCP down by a second and LCP by two on the slowed phone. Measure the closure with the snippet in “How it is checked”.

1. **The command palette names places from data, not from the Universe’s modules** (`src/components/CommandPalette.jsx:48-50, 114, 181`). It needs `{ id, name, type, via }` of each destination and `{ id, name }` of each expansion. Either move those plain lists to a data module both sides import (`src/data/`, or a leaf beside `universe/nav.js` that imports nothing but data), or have the palette `import()` the two lists the first time it opens and show the “Fly to” group when they arrive. Acceptance: the palette’s closure (not already in the entry) under 25 kB gzipped (from 163); `crews`, `hunterRules`, `registry` and `duel` are not requested on a Classic route that never opens the palette or the map (the script’s JSON lists the fifteen largest downloads); ⌘K still lists every destination.
2. **Fetch ahead what the visit will use** (`src/App.jsx:288-300, 340-365`). On a phone (`handheld()`), fetch ahead only the feed’s next page (the feed already does: `Feed.jsx:87-89`) and nothing else at idle; on a bigger screen keep the list but drop `ProjectDetail` and the palette to the first reach for the nav (the `reach` and `key` listeners that exist at `:352-365` for the front door). Acceptance: `/worlds` on a phone requests no page chunk it does not draw.
3. **A toast’s words do not import the shipyard** (`src/components/Achievements.jsx:7-8, 335-341`). `newInHangar(id)` wants the names of the paints and parts an achievement opens. `import()` `./universe/outfit` and `./universe/paint` when an achievement that opens something is unlocked, and add the line to the toast when it resolves (or build a small `id → names` table at build, as `scripts/data-slice.mjs` does for other records). Then cut the same chain from `useOnline.js:1-9`: what it reads from the ship’s tables at mount becomes a lazy initialiser run when online play is on (`useOnline.js:192, 226` already load the client only then). Acceptance: `outfit`, `ship`, `lighting`, `paint` and `universes` are gone from `dist/index.html`’s preloads.
4. **Hosts that draw nothing until asked are lazy** (`src/App.jsx:13, 17, 27-29, 34`). In this order, each its own commit: `Cutscene` (null until `cutscene/store.js` has a scene: keep the store’s subscription in the shell, `lazy()` the component, and its `hud.css` leaves the blocking path); `HomeLanded` (null unless `landedOn(pathname)`); `PadNavigation` (mount on the first `gamepadconnected`, or at once if `navigator.getGamepads()` already holds one); `TourHost` (after the first paint, at idle); `SettingsHost` (keep `applyMotion` and the stored read eager in a small module, lazy the panel’s host). Each stays inside an `ErrorBoundary` and `Suspense fallback={null}` as `PaletteHost` is (`App.jsx:233-262`). `WayCover` stays eager (it is the colour held over a page change, and small). Acceptance: each still works by its own check (`node scripts/autopilot-check.mjs --routes /home`, a controller’s focus on `/home`, the tour from the guide, the settings by ⌘K); the phone’s entry closure meets the aim.
5. **Where a pilot is, without the road** (`src/components/universe/online/where.js:8-11`, `src/components/handheld/rules.js:3`). `handheld/rules.js` needs which addresses are big-screen-only; split that list (plain data) from `whereOf`, which needs Middle-earth’s chapters. Acceptance: `road` gone from the preloads.
6. **Graphics tiering leaves the entry** once task 4’s `Cutscene` is lazy: `src/components/hyperspace3d/load.js:6` and `:55-58` (a 4 s interval that never ends on a phone, where three.js never loads) become a one-shot hook called where three.js is first imported; `Ambience.jsx:4` reads the tier inside its own effect by `import()`. Acceptance: `device`, `gpuProbe` and `gpu` gone from the preloads; the ambience still starts on a fan theme on a desktop and still does not on Data Saver.
7. **The entry stylesheet carries the default theme only** (after lane C has taken the dead rules out and merged). Two moves, each with the screenshot check:
   - the unlockable themes’ sheets (`caribbean-themes.css`, `middleearth-themes.css`, `fan-dark-themes.css`, `house-nights.css`, and the fan-theme blocks of `extras.css` at the line ranges above) load when a theme of that family is applied, the way `src/theme/themeFonts.js` already loads a theme’s fonts; a theme pinned this visit is known before first paint (`index.html`’s inline script reads `tp-theme-pin`), so the app awaits that one sheet before it removes the cover, and a theme reached later fetches its sheet as it is chosen. `src/styles/middleearth-themes.test.js` and `colours.test.js` read the files and must still find them;
   - the blocks of `extras.css` for routes that are not Classic move to the `src/styles/lazy/` sheet their page already imports.
   Acceptance: the blocking CSS under 40 kB gzipped; no flash of the default colours when a pinned fan theme loads (look, with the network slowed); `node scripts/devices-check.mjs` green.
8. **The first page’s chunk is asked for with the entry** (`index.html`, `vite.config.js`, a small plugin under `scripts/`). The inline script in `index.html` already knows the route from the hash. A `transformIndexHtml` plugin writes a small map, route → that page’s chunks, from the bundle (as `scripts/packs.mjs` reads the manifest), and the inline script adds a `modulepreload` for the current route’s. That turns three round trips in series into one. If the plugin proves fiddly, the cheap half is worth having alone: in `src/main.jsx`, before `createRoot`, start `import()` of the feed and of the route’s page so they download while React boots. Acceptance: LCP on `/home` on the slowed phone at least 800 ms sooner than the lane’s own before.
9. **The hero’s first line is not held back** (`src/index.css:1142-1143`; the `--d` delays in `src/pages/Home.jsx`, `Experience.jsx`, `Travel.jsx`). Lane A owns `src/index.css`, so this is one line agreed with A: the element that is the LCP (the `h1`, and Home’s lead) enters by transform alone, or with no delay; the rest of the stagger stays. The owner’s to accept (see “Decisions”). Acceptance: on an unthrottled desktop the gap from FCP to LCP on `/home` under 300 ms (from 1,120).
10. **`index.html:13`** preconnects to `api.github.com` on every page; only `src/components/online/FindMeOnline.jsx:25` and `src/pages/Terminal.jsx:127` ask it. Remove the tag (the home page’s card can add it when it mounts).
11. **Fewer, larger files for what is left.** Once the closure is small, group the entry’s own small chunks (the 60 under 3 kB) with a `codeSplitting` group in `vite.config.js` beside `vendor`. Only if the request count is still over the aim; check the result against `scripts/packs.mjs`, which reads the chunk graph.

### Lane C: the stylesheets and their motion

The site’s CSS is already careful: no `transition: all`, one small `backdrop-filter`, every scroll listener passive, and the house rule for less motion (`src/index.css:1218-1229`) covers every sheet. What is left is a short list, the first three on the Classic pages’ own path.

1. **Dead rules out of the entry** (`src/index.css` is lane A’s: hand A the list; the rest is this lane’s). Each class below appears in no `.js`, `.jsx` or `.html` under `src/`, `index.html` or `scripts/` (checked by `grep -rlF -- '<name>' src index.html scripts`, CSS files left out; no template builds them): in `src/styles/extras.css`, `.crawl-close` (:586), `.cy-stage-mark` (:954), `.fun-row` (:463), `.heritage-hero` (:702), `.tabla-svg` (:731), `.tb-struck` and its keyframes (:732-736), `.tabla-pads` (:734-735), `.tt-face` and `.tt-eyes` (:769-770; the `tt-face` keyframes stay, `.tt-insignia` uses them); `.card-hover` in `feel.css:12` and `middleearth-themes.css:160-161`; and for lane A, in `src/index.css`, `.bg-surface-2` (:831), `.stretch-wide` (:835), `.guide-kbd` (:852-858), `.card-hover` (:671), and `.display-2` (:591; named only by `src/styles/tokens.test.js`, which is then changed with it). Then the 47 keyframes in `extras.css` that only a lazy sheet uses (the `ds-*`, `tf-*`, `hq-*`, `wm-*`, `me-title-*`, `tt-*` families and `planet-in`, `flypast`, `whip`, `ar-blast`, `mj-bolt`, `jello`, `handset`, `hulk-shake`, `said`, `smoke`, `tie`, `crawl`, `eq`) move to the sheet that names them (`grep -rn 'animation[^;]*<name>' src --include=*.css` finds it; leave `deathstar.css`’s where they are until #1994 merges). Acceptance: `npm run build` prints a smaller `index-*.css`; a repair changes no pixel (the before and after of `node scripts/autopilot-check.mjs --routes /home,/experience,/projects,/travel,/terminal`).
2. **The tour’s spotlight and card move by transform** (`src/components/tour/tour.css:10-12, 28, 40`). `.tour-spot` transitions `top`, `left`, `width` and `height` under a `box-shadow` spread of `200vmax`: each step lays out and repaints the whole screen for 0.3 s. Draw the dim as a fixed full-screen layer with the hole cut by `clip-path` (or a ring moved by `translate` and `scale` from a fixed origin), and move `.tour-card` by `translate` from `top: 0; left: 0`. The tour’s script (`src/components/tour/Tour.jsx:386`) also measures the target in every frame while a step is up: a `ResizeObserver` and the scroll listener it already has are enough. Acceptance: a tour step on the slowed phone draws no frame over 50 ms (Chromium’s performance panel, or the script’s frame timer around a step).
3. **A whole day’s photographs do not load at once** (`src/components/travel/AkshardhamDay.jsx:142-146`). Every slide’s `<Photo>` is stacked in one stage, so all of them intersect together and `loading="lazy"` fetches every full-width picture as the stage nears. Give `src` and `srcSet` only to the slide shown and its two neighbours. And `priority` (eager, `fetchPriority="high"`) on Travel’s hero (`src/pages/Travel.jsx:42`) and on the portrait (`src/components/Portrait.jsx:12-18`) only when that page is the one the feed opened on: mounted a screen ahead under another page, they compete with what is being read. Acceptance: opening `/resume` and scrolling to its foot requests no Travel photograph before the Travel page is the next one; `/travel` opened directly still gets its hero with high priority (the script’s JSON: the LCP’s element and time no worse).
4. **Scroll-driven and endless paint work, off the main thread or off when unseen.** `src/styles/extras.css:1158-1162`: `stone-lit` animates `background` and `box-shadow` on six stones by a scroll timeline on every Classic page under the Stark theme, a repaint a scroll frame: two stacked layers and `opacity` with `steps(1)`. `src/styles/middleearth-themes.css:211-212`: `sting-glint` animates `background-position` for ever under `clip-path` and a parent `filter` on a full-width fixed strip: a pseudo-element moved by `translateX`. `src/styles/extras.css:611`: `.skeleton`’s sweep animates `background-position`: the same move. `src/stages/stages.css:288`: `.claude-shimmer` runs unseen: give it the name only under the stage’s `inView`, the pattern `src/styles/lazy/travel.css:99-101, 208-209` already uses (an animation declared without a name, named under `[data-live]`). `src/components/ambience/motifs.css:73, 137, 158, 230` (`site-breathe`, `site-sweep`, `site-spin`, `site-pulse`): compositor-only but full-screen and endless on a phone: pause them with `animation-play-state` while the tab is hidden and drop them at the phone’s width, where the layer is already at `opacity: .55` (`:247`). Acceptance: on the theme each belongs to, the script’s “idle style” count on `/home` falls to the default theme’s (12 in 5 s), and the layers panel shows no repaint on scroll for the stones.
5. **Small ones, done while in the file.** `src/components/worlds/worldgate.css:55` (`.install-bar > span` transitions `width`: use `scaleX`, as `loadingVeil.css:44-46` does); `src/styles/extras.css:519` and `src/styles/lazy/interests.css:17` transition a gradient `background`, which cannot interpolate and snaps: remove the transition or cross-fade a pseudo-element; `src/styles/lazy/experience.css:68` and `projects.css:3` transition `filter: grayscale()` on every picture at once when a filter is picked: fade `opacity` only.

### Lane D: the repository

Little here is dead; the audit’s reachability walk from `src/main.jsx` (static and dynamic imports, workers, `new URL`, the scripts’ own readers) found no shipped module that nothing imports, every font family in `package.json` in use, every `react-icons` icon from one pack and already a module each (`scripts/icons-apart.mjs`), no local GIF or video on a Classic page, and every photograph WebP with a `srcSet`. What there is:

1. **Two packages nothing uses**: `@types/react` and `@types/react-dom` (no `tsconfig.json` or `jsconfig.json`; named only by `scripts/stack-census.mjs:29`). Remove them, their rows in `docs/stack/README.md` (`node scripts/stack-census.mjs --write`) and any page. If an editor’s hints are why they are there, say so on the stack page and keep them. **One in the wrong list**: `fflate` is a dependency that only `scripts/mc-atlas.mjs:28`, `scripts/tiffin-assets.mjs:45` and `scripts/deathstar-hd.mjs:47` import: move it to `devDependencies`, and its stack page says so.
2. **Five photographs nothing draws** (0.76 MB): `public/photos/h-dome-{960,1440}.webp` and `public/photos/me-mordor-{640,1280,1920}.webp`. Neither id is named outside the generated `src/data/photos.js` (`grep -rn "h-dome\|me-mordor" src scripts` finds only that file and SVG ids in `src/components/worlds/Backdrops.jsx`). Remove them through `scripts/photos.mjs`’s own input so the generated list follows.
3. **Models that look unused (the owner’s word first)**: `public/kit/space/{astronaut_*,mech_*,enemy_*}.glb` (12 files, 2.9 MB), `public/models/invincible/{civ-a,civ-b,civ-c,heli}.glb` (2.2 MB, named only by `scripts/meshy-invincible.mjs:97-99`), `public/models/meshy/{slave-i,republic-attack-cruiser,x-wing-fighter,piranha-plant}.glb` (1.7 MB; the loader is only called with `optimus-prime` and `megatron`), `public/kit/city/bays-n.webp`, `public/kit/farm/{llama,pug}.glb`. Their names appear nowhere in `src/`, but their folders are built into paths by string, so this is strong suspicion, not proof, and some were generated on the owner’s desktop for work not yet built. Do not delete without the owner’s yes; a kept one gets a line where its world’s hand-off lists what is waiting.
4. **Modules only a test imports** (27 files, about 2,100 lines, none shipped): `src/lib/combat/damage.js` (which also keeps the 126 kB `src/data/bf2017/damage.json` in the measure’s `client-json-kb`), `src/lib/cutscene/script.js`, `src/lib/ai/index.js` and `influence.js`, `src/lib/flight/fighterWeapons.js`, `src/lib/three/camera/{vehicle,cinematic,overview}.js`, `src/lib/three/skinPrune.js`, `src/lib/three/fx/gameFx.js`, `src/components/deathstar/inside/rules/play/{autoplay,beats}.js`, `src/components/mario64/rules/pilot.js`, `src/components/rickmorty/world/dimensions/worldRules.js`, `src/components/hogwarts/rules/shore.js`, `src/components/universe/ships/pacing.js`, `src/components/galaxy/capitalFilm.js`, `src/components/expanse/flight/landmarkFiles.js`, `src/components/middleearth/road/creatures/{eye,eagle}.rules.js`, `src/components/galaxy/surface/engine.js`, `src/components/avengers/shared/runtime.js`, `src/components/universe/grip.js`. Each was checked by resolving every import of its name to a path: no importer but tests. They are the worlds’ files, several in folders an open pull request is changing, and some are rules written ahead of the scene that will use them: each goes to its area’s hand-off as a line (“only its test imports it: wire it or remove it”), and is removed here only where the area’s hand-off says the work was dropped. Three that look the same are not dead and stay: `src/lib/three/palette.js` (the rules name it as the painted look’s palette strip), `src/components/galaxy/sequel.js` (the list the sequel test reads) and `src/components/galaxy/shared/{suns,hunters}.js` (a face other worlds borrow, pinned by a test).
5. **The node twins nothing draws with** (46 files, about 14,900 lines: `src/components/cockpit/*Nodes*.js`, `src/components/galaxy/nodes/`, `src/components/universe/*Nodes.js`, four under `src/lib/three/`): imported only by `scripts/twin-parity/cases/` and each other; `docs/stack/webgpu-tsl.md` says no shipped world draws with them until its surface flips. They are the 3D design’s to rule on, and #1986 is changing `rockNodes.js`. Named here so the two audits agree; not this lane’s to touch.

## Decisions that are the owner’s

1. **Should a theme reached by scrolling change type, or colour only?** (lane A, task 4). Colour only removes the scroll’s layout shift (2.07 to about 0) at the cost of each company’s letter-spacing appearing only when its theme is picked.
2. **Should the hero’s first line still fade in?** (lane B, task 9). Entering by movement alone, or at once, brings LCP forward by the entrance’s delay; the rest of the stagger can stay.
3. **The suspected models** (lane D, task 3): delete, or keep for work to come.
4. **Fan themes’ styles on demand** (lane B, task 7): the first time a visitor unlocks a theme its sheet is fetched (about 5 to 8 kB), so the change of colours waits a moment on a slow line. The alternative is the 48 kB every visitor carries now.

## Not worth doing

Looked at and left, so nobody audits them again:

- **Passive listeners.** Every `scroll` and shell-level `pointermove` listener already passes `{ passive: true }` and is throttled to a frame; there is no `wheel` or `touchmove` listener outside a canvas.
- **`backdrop-filter` and blur.** The nav has none (`src/index.css:931-935` is a colour mix); the only uses are a 4 px blur on one small button (`src/index.css:602`) and a loading card.
- **`will-change`.** Six uses, all single small elements or short-lived, but `.route-done` (`src/index.css:782`), which the route-line measurement above showed is not a cost.
- **The blade, the route line and the CSS animations as scroll costs**: measured above, each within noise of the baseline. The route line and the blade run on scroll timelines with no script where the browser has them.
- **The providers’ context values**: memoised in `ThemeProvider.jsx:193`, `Achievements.jsx:407`, `FunProvider.jsx:302`, `EconomyProvider.jsx:116` and `SkillsProvider.jsx:107`. Online’s is not (`useOnline.js:306-377`) but no Classic component reads it. No provider opens a connection for a Classic visit: Supabase, `@noble/secp256k1` and `fflate` are not in the entry.
- **`Gif.jsx`, `Photo.jsx`, `CompanyLogo.jsx`, the lightbox**: videos with `preload="metadata"`, mounted within 200 px, paused off screen, still under less motion; pictures with width, height, `loading` and `decoding`.
- **`Decode.jsx`’s scramble, the stages’ typewriters, the guide’s and the tour host’s polls**: each ends itself, or runs only in view.
- **AVIF for the photographs**: 159 WebP files at 14 MB, none over 370 kB or larger than it is shown. A second format doubles the files for perhaps a fifth off each; not now.
- **One `clamp`, one `lerp`, one `TAU`**: 232 files define their own `clamp`, 48 a `lerp`, 124 a `TAU`. A one-line helper inlines to the same bytes; replacing them is hundreds of files of other sessions’ work renamed for taste, which the rules forbid. A shared focus trap (eleven hand-rolled) is a fair idea and is the UX design’s to weigh.
- **`client-json-kb`**: 645 against a budget of 1,260; the only two records over 20 kB outside Battlefront are `src/data/galaxy/atlas.json` (161 kB, the galaxy’s) and the Tiffin Room’s bake (24 kB).
- **The globe on `/travel`** asked for 104 frames in an idle five seconds on the desktop run. It stops off screen and when hidden and holds 30 a second (`src/components/travel/Globe.jsx:647`), and the cloud machine drew it in software; measure it on a real graphics chip before touching it.

## The rules an implementer keeps

From `docs/health/RULES.md`, `docs/SESSION.md` and `docs/DOCUMENTING.md`, read whole before starting; these are the ones this work leans on.

- **Phones are Classic only**, in both orientations: nothing here may start a download or a frame of the Universe on a phone, and lane B makes that truer. Check a phone’s view and the bigger-screen card after any change to `src/App.jsx` or `src/components/handheld/`.
- **Less motion is one rule**: what changes under `prefers-reduced-motion` is written once in a stylesheet’s media query (the build copies it for the site’s own setting); a script asks `prefersReducedMotion()` from `src/lib/hooks.js`. Something that comes and goes must not end on its faded-out frame.
- **A repair changes no pixel**: shoot the route before (`node scripts/autopilot-check.mjs --before --routes …`), change, shoot after, compare. Lane C’s moves and lane B’s stylesheet split are repairs.
- **Tokens are the only source of a number**; a page-level `z-index` names its depth; heights are `dvh` or `svh`.
- **No new library** for any of this; one would need its `docs/stack/` page first and a reason in the pull request.
- **Pure logic is tested first**, beside the file (`navFit.js`, any new route → chunks map, the list split out of `where.js`).
- **Another session’s open files are left alone**: the open pull requests’ files are named in the lanes’ table; re-read each one’s list before starting (`gh api 'repos/tilakpatell/tilakpatell.com/pulls/<n>/files?per_page=100'`).
- **Every change leaves its page**: these lanes change `docs/architecture/shell.md`’s entries for `src/App.jsx`, `src/components/feed/`, `src/theme/` and `src/styles/`, and lane D the stack pages; a line of what landed, with its before and after from the script, goes where the shell’s entries point.
- British spelling, curly quotes, sentence case; a commit opens with one plain sentence and carries the numbers.

## How it is checked

- **The measure**: `scripts/classic-perf.mjs` (its header says how to run it; its entry is in `docs/architecture/shell.md`). A lane’s pull request gives its own before and after, three runs each (`RUNS=3`), on one machine, for the routes it touched and always `/home`.
- **The entry’s closure**, after `npm run build`:

  ```
  node -e "const m=require('./dist/.vite/manifest.json'),z=require('zlib'),f=require('fs');const s=new Set();const w=k=>{if(s.has(k))return;s.add(k);(m[k].imports||[]).forEach(w)};w('index.html');let t=0;for(const k of s)if(m[k].file.endsWith('.js'))t+=z.gzipSync(f.readFileSync('dist/'+m[k].file)).length;console.log(s.size,'chunks',Math.round(t/1024),'kB gzip')"
  ```

  Today: it prints 98 chunks and 267 (the 274 kB above, counted in units of 1,024).
- **The scroll’s suspects**: the table in “What is wrong today” was made by loading `/home` as the script does, injecting a style (`.saber-progress{display:none!important}` and so on) or setting `sessionStorage['tp-theme-pin']='aws'` before load, slowing the CPU four times and running the same scroll, reading `Performance.getMetrics` before and after. The script’s “scroll style s”, “scroll CLS” and “themes” columns are the same numbers for the site as it is.
- **Every device**: `node scripts/devices-check.mjs` after any change to the nav, the feed or a stylesheet.
- **In a browser**: `node scripts/autopilot-check.mjs --routes <the routes touched>`, its screenshots looked at.
- **The five checks** of `docs/SESSION.md`, step 5, before every push.

## Not in scope

The Universe, the galaxy and every world’s rendering (the sibling design); how things look and are laid out (the UX design: one thing tripped over here for it, the scroll theme changing letter-spacing under the reader’s eye); Battlefront; the content in `src/data/`; the service worker and the host’s cache headers, which were read and are sound (`public/_headers`: a year for `/assets/*`).
