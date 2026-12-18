# Round <n>: <place>, <light>, <date> <hh:mm> UTC

<!-- M/renders/<date>-round-<n>/sheet.md, beside the sheet's picture. The scene builder fills in the top part after one render job of every shot; the manager fills in the verdicts, looking once. What a frame needs to pass: docs/worldmaking/what-photoreal-is.md. -->

**The sheet:** `<path of the picture>`, each shot at most 1,600 pixels wide beside its photograph, and one crop at 100% of each shot. A 1.8 m person in every frame.

**Made with:** the commit `<sha>` of the render command, and for each part its own version or a stand-in, copied from `M/stage/layers.json`:

| part | own file and version, or stand-in |
| --- | --- |
| land | |
| surfaces and their binding | |
| placement | |
| sky and camera response | |
| <...> | |

A round with a stand-in where a part has published its own is not judged: find why first.

**Settings:** <size>, <samples>, no denoiser, through `camera.py` and `aerial.py`. Render time <minutes>, memory at most <GB>.

## Each shot

| shot | photograph beside it (file, its own width, licence) | flat ground and rock, % (fails over 15) | the worst thing in it | sent to |
| --- | --- | --- | --- | --- |
| `<shot>` | | | | |

Rules for the column “the worst thing”: one thing a shot, in the eye’s words (“the stones sit on the sand like balls on a table”), with where in the frame. The second worst waits for the next round. Send it to the one owner of that thing, by the plan’s table.

## The manager’s answer

| shot | passes at 100%? | what next |
| --- | --- | --- |
| `<shot>` | yes, or no | <...> |

**Rounds on this piece so far:** <n> of 5. After the fifth, it goes to the manager with what is still wrong, and the manager decides whether to change the recipe, the owner, or the bar. A frame that is plainly worse than its photograph needs no number to say so: no measuring tool is built for this sheet.
