# Keep mapped hull detail on the Star Destroyer at close range on Low

The [engine views](../../evidence/sheets-2026-12/engines.jpg) show a plain grey hull on Low, including the closest camera. The Low near request loaded star-destroyer.far.glb (8,742 triangles, no maps). Ultra loaded star-destroyer.glb (57,271 triangles and an 8,192 px colour map). The requests succeeded.

Check the near selection in shipLoad.js, heroModel.js and imperial.js. Compare the 1,024 px mapped file used at Mid on the same Low camera. Keep the hull’s colour, plate relief and material response at a cheaper resolution. Check the cost and the handover from far to near in flight.
