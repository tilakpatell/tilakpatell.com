# Vader stands where he was left

**Vader stands where he was left** (2026-12-16, `claude/destroyer-vader-stands`). The owner: “we should be able to freely switch from Vader and admiral piett”. After the switch (`people.js`) the one not walked was nowhere: walked as Piett, Vader was not in the ship. He stands now where he was left, in whatever room, facing the way he looked (`src/runtime/imperial/deckPerson.js`).

- He is the owner’s own figure (`public/models/seven-forms/vader.glb`), unchanged and at his 2.02 m. His file has 36 fight clips and no idle. The stand is his own recorded keys: the victory clip starts and ends on the same settled stand, and `lib/three/sevenFormsAnim.js`’s `standClip` plays frames 218 to 256 and 0 to 17 forth and back, a 3.7 s loop. Measured on the file: no bone turns a degree between two of those keys, the hips stay within 1.5 cm, the hands hang at his sides. Nothing is posed by the site and no clip was generated.
- One figure, moved into the scene of whatever room he stands in, and taken out before that room is freed.
- His two files are in the tour’s pack.

`node scripts/imperial-walk-check.mjs --skip-lift`, Low in software: walked as Piett, Vader stood by the bridge’s door at 0.3, 8.0, his feet on the deck, his head’s top joint at 1.97 m, his hand at 1.08 m and moving 1 cm in twelve frames.

Not seen on a real GPU. Piett has no figure when he is not walked: `left/universe/the-destroyer-walked-as-one-ship.md`.
