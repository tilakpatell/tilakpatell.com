# Astra streams: lakes where hollows fill, and the small hollows on gentle ground

Where a stream cannot leave a hollow, `streams` fills the hollow's floor level to the rim it spills over (a bed never falls below its receiver's water), but nothing marks it as water. The picture should draw a lake there: a level surface at the spill height, with its shore from `liquidContact.js`. `lakes.js` and `inlandWater` in `terrain.js` are where inland water is drawn today.

On very gentle ground the 40 m level leaves a fine dotted texture of small hollows (the 20 m hillshade in `docs/superpowers/evidence/terrain-water/`, lower half). Either fill them as ponds or leave a level uncut where the ground falls less than its channel would.
