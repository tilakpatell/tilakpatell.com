# Evidence: the Star Destroyer’s decks, material, light and state

What was looked at and measured as the tour’s walked rooms (`src/runtime/imperial/`) were brought to the owner’s bar, a room a pull request, from 2026-12-15. The bridge is the first.

## The pass criteria

(Written before the owner’s rule of the same day that what he made keeps its colours and designs. The rooms are his, and their blue-white lamps are his: the two lines below about grey and `cast` no longer bind, and the bridge’s paints, lamp colour, scopes and glows are back as he made them.)

A room is done when its sheet, at Ultra 3,840 px and at Low from the same cameras, shows all of these, and `node scripts/imperial-picture-measure.mjs <shots>` agrees:

- Grey and black metal under hard white light: `cast` (blue less red over luma) under 0.25 in a view with no planet in it.
- Not washed: `floor` (the 5th percentile) under 16, `crushed` under 4%, `clipped` under 1% (a lamp’s face may clip, a wall may not).
- Every metal has relief: `detail` over 11 in a view of walls and consoles, and no flat sheet when looked at close.
- Every light hangs from a fitting and every fitting lights: the check’s rows read `loose: 0`, `bare: 0`.
- Low holds what Ultra holds: `node scripts/imperial-tour-check.mjs --quality low --against <Ultra’s report>` passes.
- The consoles print the ship (hit a system and its bar falls), the lamps go red on its alarm, and the bow is beyond the glass at its true size.

## The bridge, before and after (2026-12-15)

(The “after” rows were measured with greyed paints and white lamps, since put back to the owner’s own; they are kept as what was measured, not as how the room now looks.)

Software GL (SwiftShader, no GPU) in this container, 1,280 × 720, the frame’s middle band. Before is `main` at `05e61316`; after is this branch before `main`’s #2699 was merged in.

| view, Low | mean | crushed | clipped | floor | spread | cast | detail |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Command walk, before | 47.8 | 0.0% | 0.1% | 18 | 113 | 0.487 | 11.53 |
| Command walk, after | 50.8 | 0.2% | 0.1% | 15 | 125 | 0.21 | 17.98 |
| Observation deck, before | 48.4 | 3.7% | 0.0% | 6 | 156 | 0.612 | 9.78 |
| Observation deck, after | 55.1 | 2.2% | 0.1% | 7 | 163 | 0.21 | 9.61 |
| Crew pits, before | 37.6 | 0.1% | 0.1% | 12 | 64 | 0.528 | 8.32 |
| Crew pits, after | 38.2 | 0.5% | 0.1% | 9 | 71 | 0.277 | 12.06 |
| Aft stations, before | 40.8 | 0.3% | 0.1% | 10 | 97 | 0.497 | 8.56 |
| Aft stations, after | 44.1 | 2.8% | 0.1% | 8 | 111 | 0.214 | 12.08 |

The other rooms on `main`, Low, for when their turn comes: the corridor’s `detail` is 2.3 to 6.5 (its walls are a hand-written lit shader with no relief), its hatch views `crushed` 10.5%, its lamp strips `clipped` 1 to 1.7%; the hangar’s `floor` is 19 to 26 (a blue veil) and its `cast` 0.40 to 0.56.

## What it costs

The bridge’s check rows, every view, at Ultra and at Low alike: 18 lights by their fittings, none loose; 43 dressed meshes, none bare; 65 things; 4 passes. Triangles, Low: 1.50 to 1.63 million (1.51 to 1.61 before: the hull’s lighter cut, drawn once). A frame in software GL at Low went from 0.5 to 0.9 s to 1.5 to 3.7 s: six area lights and four reads of the scan on every metal fragment. That is a processor’s time and says only that the bridge’s fragments cost about three times what they did; a real chip’s frame is to be measured on the owner’s desktop (`scripts/desktop/proof.mjs frames`) before the pull request leaves draft.

## What a software frame cannot show

The area lights’ long highlights on the consoles at 4K, the scan’s relief at native size (Low reads the 1,024 px scan), the mirror deck’s reflection at its full target, bloom at the device’s ratio, and any frame time. The sheets are made on the owner’s RTX 5090 and linked here when they are.
