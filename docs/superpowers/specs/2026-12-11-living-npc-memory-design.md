# People remember and return to their lives

The owner asked to research the installed RDR2 and enRage mod in depth, then
apply their NPC systems to the website, open a pull request and merge it.
The evidence and its limits are in
[`2026-12-11-rdr2-enrage-npc-systems.md`](../../research/2026-12-11-rdr2-enrage-npc-systems.md).
This is an original implementation of the observed design principles.

## What is missing

The site already has utility selection, place reservations, perception,
social conversations, body reactions and animation budgets. Adding another
AI framework would duplicate them. The shared surface actors have three
specific gaps:

- `hear` replaces a destination and waiting time; escape discards the activity
  and its reservation, with no way to return to unfinished work.
- Player proximity is handled before `think`, so a character with dialogue
  can keep facing the player while its escape is pending.
- A character remembers only the last activity visited. Friendly encounters
  and witnessed threats do not affect a later encounter or a return visit.

## Personal state, separate from tasks

`src/lib/ai/disposition.js` is pure and tested. Each person has deterministic
nerve, sociability and forgiveness, derived from a stable seed on a separate
random stream. They retain familiarity and grievance toward the player;
stress is transient. All levels are bounded between zero and one.

`createDisposition({ seed, saved, traits })` supplies `step(dt)`,
`notice({ kind, by, witnessed })`, `view()` and `save()`. `kind` is `shot`,
`blast` or `greet`. Hearing increases stress. Only a recognised player as the
explicit source, witnessed in sight, changes grievance. Friendly conversation
builds familiarity slowly, with a cooldown, and cannot instantly erase a
serious incident. Repeated shots in one short episode do not multiply a grudge
each frame. A small bounded diary explains the current state to tests.

The view supplies mood, willingness to greet and bounded reaction factors.
Animation uses `view({ history: false })` to avoid copying the diary per frame.
Temperament changes the time taken to startle and recover; authored species
roles still decide whether the person scatters, raises a weapon or watches.
Low-level attention is an overlay. A working person may look without giving
up their activity. A wary person watches the player and withholds their wave;
their authored dialogue and quest remain available after danger passes.

## Remembering a return visit

`src/lib/ai/dispositionStore.js` owns a versioned, bounded local save at
`tp-npc-memory-v1`. Its adapter exposes `read(id)`, `write(id, value)` and
`flush()`, with injected storage for tests. Entries use a stable world and
actor key rather than a model-load index. A finite maximum entry count and
validated finite values keep old or malformed saves harmless. Writes are
batched outside individual actors' frame steps and flushed on disposal.
The encoded record also has a size cap, including JSON expansion of identities.
No account, network service or multiplayer authority is added. Transient
stress, escape destinations, reservations and animation state are not saved.

## Interrupting and resuming

An interruption keeps one snapshot of the ordinary destination, path leg,
activity and remaining dwell. A repeated threat extends the interruption
without overwriting that snapshot with an escape destination. Releasing an
activity frees its slot immediately. After danger and the startle hold finish,
the person reacquires the slot before walking back. If it is unavailable,
hidden or in a different zone, the person chooses another activity. They never
teleport into a chair or reserve two slots. The remaining dwell starts only
after arrival, and a reservation is released on hide and dispose.

Danger is evaluated before proximity and ordinary social behaviour. The
authored `still` flag remains authoritative: a fixed quest actor ducks or
looks rather than running off. A fear/chase supplied by existing creature
relations also keeps its ordinary route for recovery.

## Events and attribution

The surface scene labels player fire explicitly. Enemy, companion and unknown
shots remain unattributed. Hearing a gunshot through a wall is enough to
startle, but not enough to identify the player. Recognition additionally
requires line of sight, facing or very close range, the same zone and floor.
Blasts without a known visible source are not blamed on the player merely
because the explosion is nearby.

The input queue has a fixed ceiling; repeated events are coalesced and a
bounded number are processed per frame. No new all-pairs scan or synchronous
save is performed per NPC per frame. Existing animation culling and cadence
remain in place.

## Where this lands

The integration is `src/components/galaxy/surface/actors.js`, its pure routine
helper, `needs.js` and the explicit player-fire call sites in `scene.js`.
These actors serve the generic galaxy and Rick and Morty planet surfaces.
The independent Office, Citadel, C-137, Middle-earth and ship brains are not
silently replaced. Their eventual integration needs their own authored
interaction and persistence choices.

## Checks

Tests precede the pure rules. They cover bounded levels and diary size,
deterministic traits, incident deduplication, friendly cooldown, recovery,
malformed storage and write failure. Surface integration tests cover nearby
talkers escaping, hearing without recognition, witnesses and floors/zones,
interrupted work returning, occupied slots, repeated threats, static actors,
and disposal. Lean proves the bounds and monotonic recovery with symbolic
constants; JavaScript tests cover floating-point and state transitions.

A browser scenario observes the real surface actors and their body output,
memory across recreation and interrupted tasks. A supported touch tablet is
checked as well as desktop, with before/after renderer counts. The existing
lint, test, build, health, docs and pull-request checks must pass before merge.

## Outside this change

This does not claim to reproduce RDR2's proprietary implementation or the
current enRage binary. It adds no copied mod code, assets, dialogue, gang
economy, family simulation or retaliatory crime system. Native string evidence
establishes subsystem names only; historical reconstructed source and author
documentation are labelled separately in the research.
