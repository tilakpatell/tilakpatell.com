# The films’ own lines first, wherever a world has them said

**Date:** 2026-12-05 · **Status:** accepted · **Where:** `src/lib/clips.js` (`voice`, `wordsOf`, `filmSrc`), `src/lib/voiced.js` (`voicedSrc`), `scripts/voices/export-lines.mjs` (`unfilmed`), `public/audio/clips/`

## Context

Middle-earth’s people say a lot of the films’ famous lines: Boromir’s “One does not simply walk into Mordor.”, Strider’s “You draw far too much attention to yourself, Mr. Underhill.”, Gandalf’s “Mellon.” at the Doors. Every one of them was said in a voice made on the owner’s desktop (`scripts/voices`), though the films’ recordings of the same words exist. Three worlds had a map of their own from a line to a clip (`SPOKEN`, in `mapCast.js`, `shire/rules.js` and the Office), and the towns, the road and the home page’s dock had none: each world’s people go through `sayVoiced`, which knew only the made voices.

The owner asked for the films’ lines. The clips come from the soundboard sites the site already credits (Myinstants, Movie Sound Clips, and 101 Soundboards). YouTube refuses downloads from the cloud sessions (a sign-in check), so nothing here comes from it.

## Decision

- A clip that is one speaker’s line says so: `voice` in `CLIPS`, the voice as `voiceOf` gives it (`aragorn`, not `strider`).
- `voicedSrc(voice, text)` asks `filmSrc` first: the clip whose voice says the same words (`spoken(text)`, compared by `wordsOf`, which drops punctuation, quotes and apostrophes). Only then the made manifest. Every caller of `sayVoiced`, `useVoiced` and `sayInTurn` gets the films’ recording with no change of its own, on the speech floor like any line, and the voices setting mutes it.
- Only the same words from the same voice. A line that is the film’s plus more (“Not nearly frightened enough. I know what hunts you. They’re coming…”) keeps its made voice, and so do the same words from someone else (Bree gives Merry the end of Pippin’s “It comes in pints?! I’m getting one.”).
- `export-lines.mjs` leaves the filmed lines out, and `npm run voices:tidy` removed the 25 made recordings they replaced.
- `SPOKEN` stays where it is; it now does the same as a `voice` would.

## Consequences

- 29 clips (1.9 MB), 15 of them lines the worlds already have said, the rest on Rivendell’s soundboard; the existing Gandalf, Gimli and Pippin clips are now said in the towns too (“You shall not pass!” in Moria).
- A new film line for any world is a row in `CLIPS` with its `voice`, and a row in `public/audio/clips/README.md`.
- An edit to a line’s words in a world quietly turns it back into a made line; `clips.test.js` checks only that each film line is one voice’s and found by its words.

## Revisit when

- A world wants a film line that isn’t word for word what its person says, or wants a made voice for a line the films have.
- Another world’s `SPOKEN` map is wanted gone: it can become `voice` fields then.
