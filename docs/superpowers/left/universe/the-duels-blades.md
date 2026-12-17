# The duel's blades

The training room's duel (`src/components/universe/duel/`) draws both fighters with no saber in their hands. Left, one pull request:

- A hilt in each hand on the hand's own bone, and a blade drawn as a white-hot core whose colour is in the light it throws: a moving light per blade on both fighters and the floor's mirror, under `docs/health/GRAPHICS.md`'s bloom (threshold over 0.85, strength under 0.35; no face whited out).
- A trail drawn from where the blade truly swept between two frames (the swept quad of last frame's segment and this one's), not a ribbon behind it.
- Blades that stop on each other: the rules' `parry` and `block` events place the meeting; the swept segments find it in the frame, and the strike's pose is held there for the clash.
- The clash as a real flash, and sparks that fall, bounce on the floor and cool; a scorch left on the floor where a blade cuts it.
- A hum and a swing that follow the blade tip's speed.
- Strips of consecutive frames of a swing, a parry and a clash, with 100% crops of the blade and the hands, on Ultra and Low (`scripts/duel-shots.mjs`).
