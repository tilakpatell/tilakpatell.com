# The birthday clip is the visitor’s choice: first, at the side, just the sound, or none

## Context

[This morning’s decision](2026-12-13-the-birthday-clip-plays-in-a-corner.md) put the birthday video’s 2:30 to 3:55 in a corner over the hero’s entry, one way only. The owner then added: “make it so moving the clip to the side is a option or we play that first also if we just want audio etc.” So the corner is one of a few ways the visitor chooses between, and the owner has himself asked for the clip heard and not watched. His standing rule said the clip plays only in YouTube’s own embed, its player in sight, never re-hosted.

## Decision

Four ways, `clipplay.js` `CLIP_MODES`, kept in `tp-dickansh-clip`:

- **First, then the entry.** The clip plays large in the middle at the press, the 3D entry held at its very start behind it (`herostage.js` `hold`: the count waits at five, no drum, no shake). When it ends, is skipped, or is moved aside, the count starts. Before the entry rather than cut into its middle, as `HeroReel.jsx` did: the night is watched whole, then re-enacted, and the venue builds behind it, so the count rarely waits.
- **At the side**, the default. The corner player of this morning’s decision. The default because it is what the owner asked for first, and the one that shows both the clip and the 3D entry.
- **Just the sound.** The same player folded to a bar in the same corner: a 96 × 54 picture of the player, the clip’s name, its time, mute, a button to bring the picture back, and close. The player is never hidden, made zero-size or put off the screen.
- **None.** No clip: the entry with the party’s own music from the boom, as skipping it gave.

The choice is made before the press: the party menu’s More card has “The birthday clip” (each press the next way, kept). It changes while it plays with no second player: the player’s strip has Large, To the side and Just the sound (or the picture back), and B turns round side, large and the bar. Made large in the count before the boom, it becomes the clip first after all: played at once, the entry waiting. The controller’s cross: right turns its view, down its sound, left closes it. Esc makes a large clip go to the side (letting the entry go, when it was waiting). Its sound needs the press: the clip first is told to play in it; the others at the boom, muted with “Tap for sound” where the browser refuses.

**The owner’s rule, as he loosened it today.** The clip may be heard without being watched (just the sound), at his asking. What still holds: it plays only in YouTube’s own embed, which stays on the screen in every way it is shown (large, at the side, or folded to its bar); it is never re-hosted, downloaded or extracted, and nothing of it is served by the site. The hand-off’s rule says so.

## Consequences

- A visitor who wants the night itself sees it whole, then the entry; one who wants the 3D sees it at the side or hears it; one who wants neither has the party’s music.
- The first time, the visitor meets the default with no question asked; the choice is in the player’s own strip from the press and in the party menu, not a step before the entry.
- In the container the real clip is refused (403 from googlevideo): the four ways were seen against a stand-in that answers YouTube’s protocol, not the clip itself.

## Revisit when

- The owner wants the choice asked before the first entry (a card at the gate), or another default.
- YouTube’s embed shows the folded bar too small to be honest to it on some screen, or refuses to play a player that small.
