# Vader and Piett are switched between

**Vader and Piett are switched between** (2026-12-16, `claude/destroyer-two-people`). The owner: “we should be able to freely switch from Vader and admiral piett and walk the whole ship”; “Make sure sizing is correct”. The tour was walked by an eye of no one’s height: 1.62 m in most rooms, 2.12 m in the hangar, at 2.7 m/s, or 4 m/s in the hangar and the training room.

- `src/runtime/imperial/people.js` (pure, tested): who is walked, and where the other was left. V, or a touch button, walks as the other; each is found where he was left, in whatever room (the room is one that stands built, or is loaded).
- The eye is the person’s own on entering a room, through a doorway and on a switch: Vader 1.89 m (2.02 m tall), Piett 1.62 m (1.73 m). The walk is a person’s 1.4 m/s in every room, three times it with Shift (4.2 m/s, a body’s run).
- The Force is Vader’s alone: Piett’s casts are refused, and his HUD has no meter, hint or power buttons. A chip names who is walked.

`node scripts/imperial-walk-check.mjs --skip-lift`, Low in software: Vader walked into the passage at 1.89 m; V gave Piett on the bridge at 1.62 m, at the glass, his push refused; V again gave Vader in the passage at the same 0.3, −17.25 he was left at.

At a true walk the hangar’s 60 m takes 43 s, 14 s at a run; the lift keeps any two rooms under two minutes apart (`shipPlan.test.js`). The one not walked is not drawn yet: `left/universe/the-destroyer-walked-as-one-ship.md`.
