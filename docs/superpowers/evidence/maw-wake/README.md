# Evidence: the Maw’s wake on the nav map, and by the aim

What the nav map, and then the aim, show of the places the Maw has torn up, before and after [the decision](../../../decisions/2026-12-14-the-maws-wake-is-one-name.md), 2026-12-14, for [the hand-off](../../HANDOFF-black-holes.md)’s “What the Maw eats”. Software GL (SwiftShader in headless Chromium) at 1440 × 900 on the dev server, the Falcon.

## How

- “Before” is `main` at `a4e49cc00`; “after” is this branch. Both are the same moment.
- The worlds’ clock was moved on by four days (`__universe().worldsBy(345600)`) to a moment when the Maw’s wake has a system of the Core’s loaded sectors in it: Alir (`E:0,0:66`), which re-forms 23 hours after that.
- The ship was put 6,000 off Alir, out of the tear (`__universeDebug.teleport`). The map was opened with M, taken out five presses of − to the neighbourhood (18,225), and Alir was searched for by name.

## What it showed

| | before | after |
| --- | --- | --- |
| the chart | [before-chart.jpg](before-chart.jpg): the Maw, and nothing where it has been | [after-chart.jpg](after-chart.jpg): a faint band trailing from the Maw, named once, “The Maw’s wake” |
| Alir, searched for | [before-search.jpg](before-search.jpg): “Nothing by that name” | [after-search.jpg](after-search.jpg): “Alir · Torn up by the Maw · re-forms in 23 h” |
| Alir, picked | — | [after-card.jpg](after-card.jpg): a hollow ring where it was; the card says the Maw tore it up and there’s nothing to go to; the go button reads “Torn up by the Maw · re-forms in 23 h”, off |

## By the aim (the next pull request, the same day)

- “Before” is `main` at `6f8fa2aaa` (the wake merged, the aim not yet). The same four days on: the ship 12,000 off Alir, at `[22592.6, 5903.5, -3192.5]`, its nose on where Alir was (a spot chosen so no other loaded system was within 0.16 rad of the line), and J pressed.

| | before | after |
| --- | --- | --- |
| the nose where Alir was | [before-aim.jpg](before-aim.jpg): the aim passes on to Suseri, 466k beyond, “J → Suseri”, and J jumps there | [after-aim.jpg](after-aim.jpg): “Alir · torn up by the Maw 47k” on the sky, the prompt “Alir · Torn up by the Maw · re-forms in 22 h”, the J slot offering nothing; J leaves the note “Torn up by the Maw · re-forms in 22 h” and no jump |

## The tear (the third pull request, the same day)

- The worlds’ clock was moved on to a moment just before the wake reaches Alir, and the ship was put 4,000 off it, facing it. The clock was then moved on 30 s at a time; one leap of half an hour makes every star a first sight to `mawEats.js`, which says nothing.

| before the tear | as it tears | a moment on |
| --- | --- | --- |
| [tear-before.jpg](tear-before.jpg): Alir’s star over the ship, the Maw below | [tear-1.jpg](tear-1.jpg): its gold flash, and “Alir was torn up by the Maw” | [tear-2.jpg](tear-2.jpg): the ring thrown out, the star gone |

Not seen: a real GPU; the star swelling back as the wake leaves it (tested in `near.test.js`); a phone (phones get the Classic site); the band at the universe level from far out.
