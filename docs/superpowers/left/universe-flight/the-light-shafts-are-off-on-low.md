# The light shafts are off on Low

`universe/scene.js` makes the map's post with `shafts: device().detail !== 'low'`, so Low draws no light shafts at all. Under the owner's rule that every level is the same picture made cheaper (`docs/health/RULES.md`), Low should draw them at a lower resolution or with fewer steps, not leave them out. Found 2026-12-15 while retuning the flight's bloom.
