# Melee combat and opponents that take turns: what the saber rules rest on

For the saber combat lane ([the design](../superpowers/specs/2026-12-16-saber-combat-system-design.md), pull request #3282). The question: which public findings on reaction, timing and melee opponents support the numbers and rules of the design, so each rests on something other than taste. The earlier study of a shipped saber game is lost and is not used. Nothing here is taken from any game: no animation, asset, name or line. Where a source only describes an idea, the design's number is its own, chosen as the design says.

## 1. How fast a person answers what they see

- A simple visual reaction (press when a light shows) averages about 0.21 to 0.23 s in healthy adults, rising slowly with age; detection alone is about 0.13 s (Woods et al. 2015, *Frontiers in Human Neuroscience*, 10.3389/fnhum.2015.00131). Reported means across studies run from about 0.23 s to nearly 0.4 s with the task and the hardware.
- A choice reaction (which answer, not just whether) is slower than a simple one: Hick's law, the time rising with the log of the number of choices (summarised under mental chronometry, Wikipedia).

**What the design takes.** An opponent sees the player as they were `react` seconds ago: 0.38 easy, 0.28 normal, 0.2 hard, 0.16 outlaw, ±20 % a time. Normal sits on a person's choice reaction; outlaw is sharp but inside a person's simple reaction, where the old Master's 0.13 s was not. The tell's floor (0.45 s at normal) is that reaction plus the 0.22 s parry window, so a player who watches can always answer an opponent's strike in time (`sevenFormsTell.js`, proved in `SaberTell.lean`).

## 2. Turns, not a crowd: opponents that wait

- Many melee games keep a crowd from striking at once: the opponents ring the player and attack in turn, so the player always has a chance to react. The idea is described as a “battle circle”, from fully staged (one strikes while the rest wait, the far end of the scale) to free-for-all (Tuts+ game development, “Battle Circle AI”).
- id Software's talks on 2016's shooter describe combat designed to push the player forward, with the AI and its animation built around readable threats (GDC 2017, GDC 2018 “Embracing Push Forward Combat”); limiting how many enemies attack at once by a budget of tokens is widely described for it, though the talks' own words were not checked here.

**What the design takes.** Turns are the living cast's hit budget (`src/lib/npc/pressure.js`): a melee share of its tokens (1, 1, 2, 2 by level), its settle after a holder changes and its wait between strikes (`sevenFormsSquad.js`, proved in `SaberTurns.lean`). The waiting stand on a ring in front, 4.2 m out, so the player sees who comes next; none strikes from behind without a tell the drawing can show (`from: 'behind'`, a longer floor). The bench measures it: with four opponents, at most one strikes at once at normal and two at hard.

## 3. One clock, and the pause on a hit

- A fixed time step with an accumulator, drawing between the last two steps, makes a simulation the same at any frame rate (Fiedler, “Fix Your Timestep!”, 2006, gafferongames.com).
- A hit-stop, the brief pause on an impact so the player registers it, belongs inside the simulation as steps skipped, not as a paused program, and input must not be lost while it lasts (a game-feel lesson on kindatechnical.com).
- An input buffer keeps a press for a short window so it fires at the first moment it can count; a long one reads one press as several, so windows stay short and the newest press wins (DGMI wiki, “Input Buffer”; a Medium post on buffering and cancelling).

**What the design takes.** The rules step at 1/120 s (`STEP`); `frames` steps them from any frame time and hands the drawing `clock.alpha`; 30, 60 and 144 frames a second fight the same fight (a test). A hit-stop (`HITSTOP`, 0.05 to 0.12 s) is steps not taken. A press is kept 0.2 s (`PACE.buffer`), the newest kept.

## 4. Reading a player, and being read

- A habit is a running average believed after a few sightings: the design's own choice, `n / (n + 3)` for trust, so three sightings make it half believed. No source fixes this number; the bench is its test: an opponent that reads hurts a player with a habit more than one that does not, and a player who parries early parries about a third less against it (`docs/superpowers/evidence/saber-combat/`).
- An opponent's answer to an early parry is to hold its strike past the parry's window; to a dodger, a feint drawn late and the real strike at once, or a strike held past the dodge's untouchable time. A weakness of its own (the side it breaks to, a flinch) is a habit the player can read back: the living cast's persona gives it (`sevenFormsCast.js`).

## Sources

- Woods, D. L. et al. (2015). Factors influencing the latency of simple reaction time. *Frontiers in Human Neuroscience* 9:131. https://www.frontiersin.org/journals/human-neuroscience/articles/10.3389/fnhum.2015.00131/pdf
- Mental chronometry. https://en.wikipedia.org/wiki/Mental_chronometry
- Battle Circle AI: let your player feel like they're fighting lots of enemies. https://code.tutsplus.com/battle-circle-ai-let-your-player-feel-like-theyre-fighting-lots-of-enemies--gamedev-13535t
- Embracing Push Forward Combat in DOOM (GDC 2018). https://gdcvault.com/play/1024940/Embracing-Push-Forward-Combat-in
- Fiedler, G. (2006). Fix Your Timestep! https://gafferongames.com/post/fix_your_timestep/
- Input buffering, coyote time and game feel. https://kindatechnical.com/game-development/input-buffering-coyote-time-and-game-feel
- Input Buffer, DGMI wiki. https://dgmiwiki.wpi.edu/mechanic/input_buffer
- Input Buffering, Action Canceling, and also Forbidden Knowledge. https://medium.com/@yosispring/input-buffering-action-canceling-and-also-forbidden-knowledge-47a3f8a95151
