# Finish the cabin lighting and film after the December captures

The [December pictures](../../evidence/sheets-2026-12/README.md) show main at e5853c9ae before the next cabin pass. #2629 and #2639 are in that revision. The [Falcon comparison](../../evidence/one-picture-cabins/README.md) covers the first cabin change.

- Reconcile #2669 separately. Merging main into 5d88c62e conflicts in the two picture module headers and the shared, front-door and one-picture pages. Keep the ramp export and main’s key offset, update the pages, run all five checks and wait for green CI.
- Revisit the cruiser, RV and X-wing together with their node versions and outside views. Remove the hemisphere, ambient and artificial fill. Keep the key through glass, visible lamps, jump light and box probe. Carry the cruiser’s gradient into a physical material with the picture’s ramp.
- Check the lens shoulder before replacing each cabin’s private grade, exposure and 0.35 environment intensity with the shared film. Compare the same seat, sun and launch time on both renderers at High, Ultra and Low. Follow the [one-picture hand-off](../../HANDOFF-one-picture.md) for the remaining worlds and light work.

The X-wing’s seated view has a warm, hazy reflection across the canopy on Ultra. The glass is nearly clear on Low. Compare the glass, film and surrounding sky before changing the key. Average display luma across the whole frame, on a 0–255 scale with Rec. 709 weights, was as follows. The readings include the windows and exterior.

| Cabin and camera | Ultra | High | Low |
| --- | ---: | ---: | ---: |
| X-wing seat | 90.3 | 87.6 | 39.2 |
| X-wing starboard | 87.8 | 84.3 | 35.6 |
| X-wing at 2.50 s | 116.1 | 118.4 | 52.8 |
| Cruiser seat | 120.8 | 120.6 | 113.4 |
| Cruiser at 2.50 s | 118.8 | 119.2 | 111.8 |
| RV seat | 115.1 | 115.2 | 97.1 |
| RV at 2.50 s | 115.2 | 115.4 | 99.1 |

The X-wing camera is returning from starboard at 2.50 s. Use the seated shots for a straight-ahead comparison. Treat the launch frames as a check of the overall effect. Lights and glass reflections vary during the launch.
