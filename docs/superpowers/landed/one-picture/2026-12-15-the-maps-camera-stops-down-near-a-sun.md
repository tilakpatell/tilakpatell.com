# The map’s camera stops down near a sun

**The map’s camera stops down near a sun** (2026-12-15, `claude/meter-stops-down`; [the decision](../../../decisions/2026-12-15-the-camera-stops-down-near-a-sun.md)). Agreed with the real-galaxy lane, whose Sun’s light falls with the square of the distance: `src/lib/three/filmTone.js`’s `METER.follow` is split into `followDown` 1 and `followUp` 0, and `down` is 10 stops, so a key 755 times home’s (four of the Sun’s radii out) is exposed to the same level on the film as home’s and a shadow never opens the camera. At home’s light nothing changes.
