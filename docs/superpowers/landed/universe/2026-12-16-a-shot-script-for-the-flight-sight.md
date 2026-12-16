# A shot script for the flight sight

On 2026-12-16, `claude/flight-sight-shots` added `scripts/flight-sight-shots.mjs`: pictures of the flight sight in each of its states, for the desktop’s GPU to judge its looks ([the design](../../specs/2026-12-15-lock-on-and-flight-sight-design.md), §8).

On the universe map at the far rim, an X-wing and one TIE held still where each picture wants it and picked by hand: far, off the nose, near (the reticle’s “now”), the guns firing, a kill, behind (the chevron at the edge), then a wingman picked (a friend), the heavy line gathering and locked, and the ship’s systems hurt (the lamps). The first six from behind the ship and from its seat, at each size (1280, 1920 and 3840 wide, and a tablet by touch), at each level. Beside the pictures it writes what the overlay said at each (which marks were on, their attributes, the tag, the pip’s quality, the lamps), so a picture can be checked against the page.

Run here once at Low and 1280 by 720 in software GL: sixteen pictures, the marks where the page said. In that run the friend had drifted off the screen and the systems’ hits killed the ship; both were then changed in the script (the wingman held in place while the picture is taken; the hits left to two TIEs with the shields held down) and that second form has not been run. A held TIE has no steady way of its own, so its pip shows a quality of nought: the pip’s closed form is not in these pictures.

Left: the galaxy’s map is not shot (its opener and debug hooks are `scripts/lib/flight-open.mjs`’s `openGalaxy` and the recipes in `scripts/flight-probe.mjs`), nor a neutral, nor reduced motion.
