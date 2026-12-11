# From remembered encounters to playable social behaviour

Research on 11 December 2026, following PR #1949. The owner asked to deepen
the NPC work and coordinate it with controller and other gameplay sessions.
The first pass supplied memory, witnessed attribution and interrupted routines.
The next question is how a player deliberately engages with those systems.

## Evidence boundary

This note extends the [RDR2/enRage investigation](2026-12-11-rdr2-enrage-npc-systems.md).
The inspected reference is the same unofficial historical reconstruction of
enRage 0.9.5.3, pinned to commit
`33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed`. Its local checkout still resolves
to that commit. The current official DLL and controlled RDR2 runtime behaviour
remain unverified. These are static source observations, followed by original
design recommendations; no mod code, dialogue or tuning is imported.

## What the next pass needs to fix

The current surface actor loop preserves a worker already using an activity,
but its proximity branch still stops a walking talker for as long as the
player remains nearby. `talker()` selects by distance and floor without a
danger exclusion. `say()` cycles authored lines and adds a friendly memory,
but the player cannot acknowledge a witnessed scare or receive a response
about the character's actual current activity.

The resulting gap is between simulation and interaction. A character can
remember harm internally while offering the same conversation, and merely
walking past can take control of its feet. A useful next increment makes
attention voluntary, gives a small set of contextual social actions meaningful
responses and keeps their effects across normal reloads.

## Traced findings

| Mechanism in the pinned reference | Observed path | Implication for this site |
| --- | --- | --- |
| Explicit targeting and competing activities | [`SocialTarget`][target] rejects free aim, an existing conversation/interrogation, combat, unsuitable actors and out-of-range targets. The [main tick][tick] calls `UpdateSocial`. | Social interaction needs a valid current target and must yield to urgent or already-owned gameplay. |
| Available options differ from defined options | [`SocialFor`][options] defines several gestures, but [`UpdateSocial`][selection] discards non-money results before separately considering a bar drink or hat tip. | A table or method alone is not evidence that a feature is reachable. Trace the caller and its later filtering. |
| A held input is one action | [`UpdateSocial`][selection] uses a rearming latch around completed hold input, with a further time guard. | Keyboard, touch and controller should deliver one semantic action per deliberate activation. Holding a button must not create repeated goodwill. |
| Repetition changes the response | [`GreetStreak` and `ApplyToRecord`][greetings] reject very rapid repeats, diminish later benefits and stop further gains within a streak. | Acknowledgement and relationship progression are separate: a reply can still occur without rewarding another button press. |
| Repair has history and timing limits | [`SocialFloor` and `SoftenHate`][floor] preserve a minimum grievance determined by prior events. [Social gestures][repair] refuse some benefits too soon after harm and limit their magnitude. | An apology should be a bounded acknowledgement after danger settles, not an instant reset or a repeatable forgiveness button. |
| Recognition need not take over locomotion | [`UpdateWitnessRecognition`][recognition] keeps a busy scenario running and layers a look unless effective fear is severe. Outside that branch, firsthand and secondhand knowledge can produce different responses. | Passive recognition should use gaze/gesture while the routine continues. Deliberate conversation may borrow attention briefly; danger still takes priority. |
| Routines are discovered rather than globally exposed | [`ResolveRoutine`][habits] records observing a habit, reveals it after repeated encounters and replaces it after meaningful harm there. [Planning][plans] stages routines only when their place is ready. | A character can describe its real present purpose. Do not invent a universal schedule or reveal knowledge the local simulation does not possess. |

These observations establish constraints, not a requirement to reproduce the
reference's economy, intimidation, crime or faction systems. Some defined
options in this reconstruction are filtered out by their caller; this note
does not claim they all appear in play.

## One coherent gameplay addition

Offer an explicit social encounter with three restrained actions: greet,
ask about current work and apologise when there is a remembered grievance.
The interaction uses the site's existing prompt, dialogue and input system.
Authored quest offers and required quest conversations retain their priority.
All devices call the same semantic action; controller mappings belong to the
controller session rather than a second NPC-specific input listener.

Walking nearby may earn a look or familiar gesture while the NPC keeps moving.
An accepted conversation creates a short attention lease. The character faces
the player where appropriate, speaks and then resumes its purpose. Leaving,
losing a valid target or danger ends the lease. A seated worker may answer
with the head and upper body without releasing its seat. Merely keeping a
button held or hovering nearby must not renew the lease.

Replies should explain the visible situation in ordinary language: busy at a
real activity, still shaken, cautiously accepting an apology or recognising a
returning acquaintance. They must not display grievance numbers, internal IDs
or a diagnostic biography. Work replies read the current activity or valid
destination; when neither exists they say so without inventing a timetable.

A completed authored quest can provide stronger evidence of helpful conduct.
Its gratitude belongs to the known giver or beneficiary and is granted only
on the actual completion transition. It must not be assigned to whichever
NPC happens to be closest when completion fires. Positive history can be
recorded during danger without cancelling the character's immediate escape.

## Original bounds and persistence recommendations

These are proposed website limits, not values recovered from enRage:

- Keep each social response's attention duration finite, for example at most
  six seconds, and retain the interrupted destination and remaining activity
  dwell. A new threat cancels attention immediately.
- Keep all relationship levels in `[0, 1]`. An apology may remove at most
  `min(0.12, 0.25 * grievance)`, once per witnessed incident, after the existing
  quiet/recovery requirements are satisfied. A serious incident therefore
  leaves a visible consequence even when the apology is accepted.
- Persist whether the current witnessed incident has already received its
  repair. Hearing an unknown noise, greeting, inspecting the menu or restoring
  the scene must not replenish that opportunity. This marker is separate from
  the short diary, whose oldest entries are deliberately discarded.
- Persist stable completed-help IDs separately from the diary. A small fixed
  set can stop granting new rewards when full; it must not evict old IDs and
  then reward them again. An authored stable bitset is another bounded option
  if the catalogue already supplies that identity contract.
- Keep ordinary greeting cooldowns and helpful-action deduplication independent
  of authored dialogue progression. Repeated interaction must not skip a quest,
  consume several lines in one input hold or turn transient attention into a
  permanent freeze.

These guarantees apply while the existing bounded identity record is retained.
Manually clearing local data or evicting the whole record starts from its
memory-retention boundary; client-side local saves are not an anti-cheat
authority. Invalid or older records need conservative migration defaults.

## Proof and validation obligations

For an apology fraction `a` in `[0, 1]`, a nonnegative cap `c` and grievance
`g` in `[0, 1]`, prove that `g - min(c, a*g)` stays between `(1-a)*g` and `g`.
Saturating helpful gains retain the existing unit-interval proofs. Attention
countdown should never increase without a newly accepted interaction and must
expire after its finite allotted elapsed time, independently of frame splits.
JavaScript tests still cover malformed input, persistence and state transitions.

Playable evidence should cover walking past without stopping the NPC, deliberate
engagement and release, an interrupted conversation yielding to flight, a first
apology versus a repeat after reload, one real quest completion versus replayed
events and current-work replies matching the activity. Exercise the actual
keyboard/controller/touch action path, with held input and release, alongside
controlled deterministic actor fixtures. Check that an authored quest remains
reachable, a lost target cannot receive a stale selection and supported tablet
controls still work. A state-only inspection is insufficient.

[tick]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.cs#L1283-L1291
[target]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Social.cs#L179-L229
[options]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Social.cs#L98-L177
[selection]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Social.cs#L231-L357
[greetings]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.GrudgeSocial.cs#L490-L615
[floor]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.GrudgeSocial.cs#L618-L646
[repair]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Social.cs#L434-L473
[recognition]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Witnesses.cs#L800-L918
[habits]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Routines.cs#L547-L581
[plans]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Routines.cs#L196-L310
