# Hand-off: Invincible’s page

`/invincible` is a comic-book page for the comic (and the show made of it): the title over a night sky takes a punch (every hit cracks it, twelve break it) while Mark flies past; the set-up in five panels; the files on ten of the comic’s people with a three-round fight between any two (or two the page picks); the run from #1 to #144, trade by trade, with its turning points; an eight-question quiz; and the first season’s eight cards, rougher every week. The people are the site’s own Meshy models of the cast, photographed in three poses each. It replaced the 3D city, Think, Mark! and the cast viewer on 2026-12-07, by the owner’s word ([the decision](../decisions/2026-12-07-invincible-is-a-page.md)). The city’s three parts of design, its plan and its open tasks ended with it; they are in git history before that day (`git show ace450fe:docs/superpowers/HANDOFF-invincible-world.md`) and in the record.

## The designs

- `docs/decisions/2026-12-07-invincible-is-a-page.md`: why the city went and what the page is.
- `docs/architecture/worlds.md`, its `src/components/invincible/` entry: which file owns what.
- The comic’s facts (`run.js`, `quiz.js`, each file’s `fact`) were checked on 2026-12-07 against Wikipedia’s Invincible (comics), Omni-Man, Invincible (character), Atom Eve, Debbie Grayson and Conquest pages, Image Comics’ own issue pages and Goodreads’ list of the trades. What could not be checked there was left off: most characters’ first issues, Battle Beast’s and Robot’s turns, the Skybound imprint’s first issue.

## Landed

What has landed here is recorded in [`landed/invincible-world.md`](landed/invincible-world.md), an entry a change, the newest at its end: search it for a file or a name rather than read it whole. A session that lands work here moves its line from “Left” to the end of that record, in the same pull request.

## Left

- A game, if the owner asks for one: a new design, on the runtime and the house HUD (`src/runtime/hud/`), not the city brought back. The cast and props under `public/models/invincible/` (rigged, with their clips: idle, walk, run, punch, hit, land, hover, fly and more) are there to start from.
- More files: Battle Beast, Rex Splode, Robot, Monster Girl and Conquest have no figure yet; a file waits for its model (`scripts/meshy-invincible.mjs` made the rest), then `scripts/inv-figures.mjs` photographs it.
- Season two’s, three’s and four’s cards, from the show’s own listings.
- The panels scroll in by `animation-timeline: view()`, so in a browser without it they are simply there; a fallback through `useInView` if it is wanted.
- Pull request #1605 (the suburb’s landmarks) was for the city: close it.

## Checks

- `npx vitest run src/components/invincible`: the rules, the run and the quiz (24 tests in 3 files; the rules’ check that every file has its three figures on disk among them).
- `node scripts/autopilot-check.mjs --routes /invincible`: the page comes up with no console error.
- In a browser at `/#/invincible` (with `localStorage` `tp-intro` `1` and `tp-start` `"universe"`): click the sky twelve times and the title breaks (`cracked`), Patch it up mends it; press two files and Fight, or Pick for me (`matchup`); drag the run or press a spine or a mark; answer all eight right (`fullrun`). By touch on a tablet the same; on a phone the bigger-screen card, as for every world.
- After a figure changes: `node scripts/inv-figures.mjs [ids]` (headless Chromium, about a minute for all ten), then look at the pictures. A standing figure is its rig’s idle, squared to three-quarters by its hips and shoulders; not hover, whose bent knees and forward pelvis bulge the auto-rig’s hips.

## The owner’s rules

- 2026-12-07: the old world “looks like a 2D game”; make it “more like a webpage”, Invincible themed, “really cool and insane”. A game can come later. Make it reflect the comics, the source material. Not basic: the characters on it, and fun. Keep the models from Meshy.
- Standing (`HANDOFF-worlds.md`, `docs/health/RULES.md`): the cast is made from the show’s own art on the wiki, but the studio’s pictures are never committed; only the models ship (and here the page’s own photographs of them). The site’s own words, no copied dialogue.
