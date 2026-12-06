# Reading speed through a turn

A pilot can hold a slide while pointing the ship somewhere else. In the current boost view the streaks still radiate from the middle of the screen. They give the same cue during a slide as during straight flight. A second error shows up when the chase camera follows a moving target. Its easing depends on how many heading samples arrive during the turn.

## The view from the ship

Use the ship’s direction of travel in the camera’s coordinates to draw the boost field. Check straight flight, a banked slide and a turn across the camera. Keep the existing reduced-motion setting and the pilot’s view through the middle of the screen. Follow a turning ship with the same chase response across a range of frame intervals. A camera cut still snaps to the new pose. Near the ship, keep the fine dust moving smoothly even millions of units from home. Place its box at the camera and send only the offset within the box to the shader. [Flight references](../../research/2026-12-06-universe-flight-motion.md)

## The work behind a flight frame

The camera asks for nearby generated rocks, ice and derelicts for its models and distant discs. Adjacent cells often belong to the same sector. Reuse a sector lookup while walking its cells, keeping the order in which bodies qualify for each draw budget. Check the results against the original at a sector boundary and during travel through missing sectors.

## How to check it

Compare a matched boost and slide on the Universe route before and after the change, and exercise touch controls and reduced motion. Measure the selection work on the same generated space. Replay a turn at different frame intervals and check the chase angle at the same elapsed time.
