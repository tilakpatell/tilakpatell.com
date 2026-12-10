# Down through the cloud as who you play there, and a page flown up to the screen

2026-12-10, `claude/sharp-shannon-dckzwi` ([the decision](../../../decisions/2026-12-10-the-way-down-goes-on-into-the-world.md)). Every picture and number here is headless software GL’s (SwiftShader), 1280 × 800, at mid quality, the Falcon flown. Software GL draws a frame in about a third of a second, and a picture is the frame nearest the moment asked for.

## How they were made

With the dev server up on this branch (`npx vite --port 5173`):

```
OUT=<dir> node scripts/arrival-check.mjs
```

The check opens the map at the office’s planet, puts the ship just off its air at cruise and dives (`--world`, default `office`); opens the nav map and goes straight into a station (`--page`, default `projects`); then puts the same cover and card over a light page, from the cover module the page itself runs, for a picture of the card that software GL can take while it is up. A `MutationObserver` in the page logs the cover’s states (`world`, `on`, `part`, `page fly`, `gone`) by `performance.now()`, since polling from outside misses a 900 ms part.

## The pictures

[arrival-desktop.jpg](arrival-desktop.jpg):

1. Top left: into Scranton (`office`), under the cover, the cloud falling by and the card: “Han and Chewie” struck through, “Jim Halpert”, “Scranton”.
2. Top right: once the cloud has parted, Jim in Dunder Mifflin’s lobby, seen from behind.
3. Bottom left: into Projects from the nav map, its page under the colour as it starts up from a third of its size.
4. Bottom right: the page as itself, nothing left on it (`#main`’s transform `none`).

## The numbers

From the check’s log, in ms of `performance.now()`:

| | under the cover | parting or flying | gone |
| --- | --- | --- | --- |
| into Scranton | page up at 59,920 | part at 62,608 (2,688 after) | 63,990 (1,382 after) |
| into Projects | page up at 124,958 | fly at 125,072 (114 after) | 125,824 (752 after) |

The card was whole under the cloud 1.1 s after the page was up, before the cloud parted. The cover over Scranton was held 4,659 ms on the run before, from the dive to the part’s end. Scranton was still being made when the cover gave way (its wait, `COVER.wait`, 2 s): its own loading line came up as the cloud went, and the world’s picture waits for it.

## Seen only here

Software GL only: the wisps’ fall and the part’s pace want a look on a real chip, at 60 frames a second. The world’s loading line after the cloud is software GL’s: on a real chip a world draws its first frame inside the cover’s wait.
