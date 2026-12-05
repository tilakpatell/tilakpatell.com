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
