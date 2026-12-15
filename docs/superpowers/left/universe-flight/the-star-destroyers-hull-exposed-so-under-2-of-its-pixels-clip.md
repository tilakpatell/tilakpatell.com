# The Star Destroyer's hull exposed so under 2% of its pixels clip

From block 3 of `docs/superpowers/evidence/handover/LEFT-2026-12-15.md` and `docs/superpowers/evidence/handover/exhaust-review.md` ("sunlit, blown to flat white; against the sun, a black silhouette"). #2701 and #2699 took the hull's own white away: there is no fill and no throttle emissive, the paint and steel are the file's, and it has the contact bake, the deck shadow and its lamps. Nothing yet counts clipped pixels.

Done is a histogram of hull-only pixels (a mask from the hull's own draw) in sun, against the sun and three-quarter. Under 2% of them may sit at 255 or at 0, on Low and Ultra. If the count fails, the levers are the key's strength and the film's exposure (the Photoreal rule), never a fill on the hull. `scripts/destroyer-shot.mjs` already frames the six angles, and it could write the count.
