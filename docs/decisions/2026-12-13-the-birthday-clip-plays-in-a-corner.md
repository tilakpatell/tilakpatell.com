# The birthday clip plays in a corner over the entry, and stays into the party till it ends

## Context

The hero’s entry at Granby Ct (the count, the boom, nine seconds of slow motion down the carpet, the reveal) held its clock just after the boom while the birthday video’s 2:30 to 3:55 played in a cinema card over the whole screen (`HeroReel.jsx`), then let the walk go on. The owner asked for the clip as a small picture in a corner while the 3D entry goes on at full size under it, its sound the entry’s sound (“and/or play the audio in the background”). The owner’s standing rule binds it: the clip plays only in YouTube’s own embed, its player in sight, never re-hosted or downloaded (`docs/superpowers/HANDOFF-dickansh.md`, “The owner’s rules”), so the sound in the background is the corner player with its sound on, never a hidden, zero-size or off-screen iframe. The entry is 18.5 seconds; the clip is 85.

## Decision

The clip is `HeroClip.jsx`, YouTube’s own player in a corner, its rules in `clipplay.js` (pure, tested with a stand-in for the player’s messages):

- **Made early, played at the boom.** Its iframe is made at the press that starts the entry (behind the count, so its page is up and the press is the gesture its sound needs), cued at 2:30 with `autoplay=0`, and told `unMute` and `playVideo` at the boom. A browser that won’t start it with sound in three seconds gets it muted with “Tap for sound” over it; one that won’t start it at all in twelve gets the words and the link to YouTube. The second player (`watch.js` `PLAYERS`), the fault said in words and going on without it are kept.
- **The entry holds nothing for it.** The slow motion runs its own course under the clip (`hero.js` `advance` lost its hold, `herostage.js` its `held` and `release`).
- **Its corners.** In the entry the top right, under the slow motion’s black bar (12 % of the height) and the site’s bar, clear of the count in the middle, the title cards along the bottom and the hero framed in the middle; at the party it slides to the bottom right, clear of the rail down the right, and over the jump on a touch screen while walking. 26 % of the width, 240 to 400 px (333 at 1280 × 720, 400 at 1920 × 1080, 266 at a 1024 × 768 tablet), 16:9 with a 40 px strip (44 on touch) for its time, sound, size and close. Bigger is 56 % of the width, at most 880 px or the height left under the bar. `clipplay.js` `cornerOf` says it, tested at the three sizes against the count, the titles, the rail and the jump.
- **When the walk ends first.** The clip stays in its corner into the party until it ends at 3:55 or is closed; the party’s music and his speech wait for it, as `HeroEntry.jsx`’s `reel` made them wait before, and start once it’s gone. Skipping the entry (its button, Esc, the controller) closes it with the entry.
- **Its controls.** Sound, size and close on its strip; M its sound and B its size, Esc making it small before anything else; the controller’s cross, down its sound, right its size, left closed (`pad.js` `clipPadAction`); a tap on touch. Under reduced motion it neither fades in nor slides between corners.
- **It costs the entry no frames.** Its place is a transform on its own layer (`contain`, `will-change`), set on a resize, a move or a size, never a frame; its time and its line are written through refs, not React’s state.

## Consequences

- The 3D entry is seen whole, at its own pace, with the night it re-enacts playing beside it; the clip no longer stops the walk for 85 seconds.
- A small player in the top right covers a little of the slow motion’s right side; Bigger is the visitor’s choice and covers more.
- In the container YouTube serves the clip’s page but refuses its video (403 from googlevideo), so the player was seen cued and never seen playing: the protocol is tested with a stand-in, and the hand-off asks for one look on a real connection.
- An iPad’s Safari may refuse sound from a command posted after the press; it then plays muted with its tap for sound, the tap a gesture of its own.

## Revisit when

- The owner wants the 3D entry and the clip in step (the walk timed to the video), or the clip’s sound under the party’s music rather than in place of it.
- A real connection shows the clip refused with sound on a supported browser more often than not, or the corner covers something that matters on a supported screen.
