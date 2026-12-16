# The light from scratch paints no star

On 2026-12-16, `claude/scratch-light-no-star` took the painted star out of the from-scratch space light (`?light=scratch`, `lightMode.js`): `spaceEnvironment.js` loses its `star` option and `lightPlan` its `star` field. The ship-light lead ruled that the Sun's glint is the key's direct specular, widened by its star's disc in `finish.js` (#3149); a star also painted into the environment counted the Sun twice in a glossy face.
