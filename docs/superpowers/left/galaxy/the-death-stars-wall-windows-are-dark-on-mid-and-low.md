# The first Death Star's trench wall windows are dark on Mid and Low

On Mid and Low, the lit windows `galaxy/deathStarTrench.js` sets in his trench walls barely light (Mid) or do not (Low), before the 2026-12-16 plating and after it alike. Seen in `node scripts/deathstar-look-shots.mjs --levels mid,low --views dive`, they light on Ultra.

The windows read his emissive map's rows 1,009 to 1,016 of 2,048 (`DS_TRENCH.windows`). Mid and Low load `death-star.lo.glb`, whose emissive map is 1,024 × 512 before the device's texture cap, so those eight rows are four or fewer texels. Likely fix: read the rows by their fraction with a level-0 sample across a few texels, or keep a 1-D strip of his window row for every level.
