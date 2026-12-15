# A station’s windows, rooms behind their glass

2026-12-15, `claude/stations-window-rooms`; pictures beside this file.

Tarae Yards’ upper hab in `scripts/preview/station-kit.html?model=st-own-mining`, before on `claude/stations-wrecks-ships`, after with the rooms; `view({ az: 15, el: 2, dist: 0.45, look: [0, 0.36, 0] })` and, close, `view({ az: 40, el: -4, dist: 0.2, look: [0, 0.36, 0] })`.

| pair | what changed, and what did not |
| --- | --- |
| `windows-before.jpg`, `windows-after.jpg` (High) | a band of flat lit squares, each with a lamp bar, is a band of small rooms: a lit back wall over a dark run of furniture, the walls and floor. From further off a room is its mean, so the band no longer sparkles |
| `windows-close-before.jpg`, `windows-close-after.jpg` (High) | a flat pane becomes a room a window deep whose walls move as the eye does; the dark panes are glass as they were |
| `windows-close-low-before.jpg`, `windows-close-low-after.jpg` (Low) | the same rooms on Low, the same shader |

A lit pane was two boxes (24 triangles) and is one quad (2) with its room in the shader: Tarae Yards 65,168 triangles to 57,710 at High and 16,430 to 13,040 at Low; the farm 45,300 to 42,654, the trading post 54,900 to 49,494. A planned station is one draw more a cut (its rooms). Software GL only: the shader has not been timed on a chip.
