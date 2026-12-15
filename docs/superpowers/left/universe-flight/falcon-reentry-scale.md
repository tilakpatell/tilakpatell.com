# Size the entry sheath to the Falcon

On [sheet 15](../../evidence/sheets-2026-12/entry.jpg) at 0.78 s, the old side view shows a bright bow ahead of the nose. On main at e5853c9ae the streaks emerge through the middle of the saucer and the bow disappears into the ship. This happens at Ultra and Low in the isolated effect, with the camera placed in ship lengths.

The Falcon now spans about 3.6 times LENGTH. The call to show.update in src/components/universe/landing/sceneLanding.js still supplies LENGTH times the group scale. Check the mounted model’s length and pivot scale there, reproduce on a full dive, then check the X-wing, cruiser and RV against their own dimensions. [The hull-specific entry and cinematic](planet-entry-wiring.md) are separate work.
