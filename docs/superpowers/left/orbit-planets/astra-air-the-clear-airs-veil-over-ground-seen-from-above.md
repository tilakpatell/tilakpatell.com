# Astra air: the clear air's veil over ground seen from above

From 60 km, looking 26 degrees below level in clear air, Pelara's tan land reads mauve grey on main and under `air` alike: the air's light (0.036, 0.091, 0.224) and the ground through it (0.224, 0.138, 0.049) are near complements (`evidence/astra-clouds/2026-12-15-the-grey-haze.md`). Two parts of that are the air's own and are left:

- **The ground the tables bounce light off.** `airtables.js`'s many-times-scattered table takes one albedo for the planet, 0.3 in every colour. Looking down, the tables read 0.73 to 0.82 of the path tracer from 60 km and 0.52 to 0.58 from 2 km (under), and the reference's blue falls a quarter (0.223 to 0.161) when the ground returns 0.1. Wanted: the table split into the air's part and the part that came off the ground, the second coloured by the ground the ray ends on (the cloud pass's final program has the scene's colour), each held to the path tracer in `tests/air-tables.mjs` with cases that look down.
- **The grade.** `AIR_GRADE` (0.82, 1, 1.22) multiplies all scattered light to keep the noon sky's blue. On the veil over ground it turns tan to mauve. Whether the sky keeps its blue with the grade on the once-scattered light alone is a picture for the owner: propose it with a sheet, do not decide it from numbers.

Not the air's: the judge's 60 km camera (2.3 air masses) against photographs that look straight down (one).
