# Deliberate conversations and remembered help

The owner asked: “Okay make out in depth now and work with controller and
other sessions for gameplay too.” This continues the memory and routine work
in PR #1949. The next increment is a playable social encounter: people keep
working as the player passes, acknowledge deliberate conversation, remember
useful help and can accept a limited apology after danger has passed.

## Gaps in the current game

The shared surface actors still stop walking whenever a talker is near the
player. `talker()` selects through walls and does not exclude flight or another
zone. Quest starts and talk steps bypass `say()`, so completing useful work
does not affect the giver's relationship. Controller work is active on
`codex/controller-support-20261211`; its input files belong to that session.

## Ownership and integration contract

This lane owns `src/lib/ai/disposition.js`, its storage boundary and tests,
`surface/actors.js`, pure social helpers and NPC validation. The controller lane
owns `surface/scene.js`, `surface/SurfaceView.jsx`, `surface/surfacePad.js`,
`pages/GalaxySurface.jsx`, shared pad/navigation code and their active tests.
No other session's checkout is edited. A draft PR publishes this contract;
scene integration is made only after ownership is handed over or those changes
land. The desktop's direct cross-session UI connection is unavailable.

The controller's proposed focused mapping is X/Square for `act`, Y/Triangle
for `greet`, with combat/swap suppressed while focusing on an eligible person.
NPC behaviour consumes semantic actions, never physical button numbers.
Keyboard and tablet touch use the same actions. Existing quest-use, door,
ship and vehicle targeting keeps priority over conversation.

The NPC-facing contract is:

- `talker(x, z, reach, y, { zone, yaw } = {})`: a loaded, present, reachable
  person on the same floor/zone with a clear eye ray and no active danger.
- `socialOptions(actor, { you, zone })`: the currently meaningful intent/label
  pairs. Ordinary greeting, asking about actual work and an eligible apology
  are distinct from the primary quest/dialogue action.
- `social(actor, intent, { you, zone })`: revalidate at execution, apply one
  bounded semantic event and return the usual `{ who, text, voice }` line or
  `null`. `greet(actor, context)` is a convenience for the controller's greeting
  action. It never starts, advances or completes a quest.
- `say(actor, context)` retains authored dialogue; explicit interaction opens
  a finite attention period. `engage(actor, context)` covers authored quest
  lines that bypass `say`.
- `helped(actorId, questId)`: reward a completed quest once for its actual
  giver, even if the giver is temporarily hidden. No guessed nearby recipient.

Scene glue calls `helped(q.giver, q.id)` only in the successful quest completion
branch. Quest start/progression remain in the existing `act` path. A held or
queued attack cannot also activate conversation in the same frame.

## Attention without stopping ordinary life

Passive approach may cause a look or a greeting gesture, but does not pause
locomotion. Deliberate speech briefly holds a walking person's attention,
retaining destination, reservation and remaining dwell. A person already using
a place continues that activity with a head/upper-body response. Attention is
bounded, and ends on distance, leaving the zone, occlusion or urgent danger.
Repeated button holds do not keep renewing it. The existing emergency routine
snapshot still owns escape and recovery.

## Social state and real consequences

Responses describe the person's actual activity, recent help and relationship;
they do not invent a schedule or reveal unseen information. Original short
lines and existing body gestures carry the consequence, without exposing
relationship scores in the HUD. Authored quest dialogue remains available to
a wary player once immediate danger ends, so helping offers a way forward.

Greeting keeps its existing cooldown and cannot erase grievance. An apology
is refused during recent danger and can help only once per witnessed incident.
Its reduction is bounded both absolutely and as a fraction of grievance, so
it cannot erase a serious incident. Unknown noise and further greetings do not
renew eligibility. The repair marker survives an ordinary reload separately
from the short diary. New actual witnessed harm can create a new incident.

Completed authored help earns bounded familiarity and a limited grievance
reduction. A bounded list of rewarded quest IDs is idempotent and does not
evict old IDs to admit new rewards; when full it stops awarding. Validation
whitelists these new fields and reads old saves safely. The existing whole-store
identity/encoded-size limits and failure handling remain authoritative.

## Playable controls and checks

Only actions that currently exist are offered. The primary Talk/quest action
is preserved; social choices use the existing HUD/button/focus conventions.
Controller focus must not fire, block or swap as a side effect of selecting a
social action. Held input, reconnects and menu transitions must not replay it.
Keyboard and supported touch tablets must offer the same intents.

Tests precede pure logic. Coverage includes movement past the player, bounded
attention, danger preemption, exact occlusion/floor/zone gates, no remote or
hidden actor mutation through stale targets, truthful activity replies, one
apology per incident across reload, unknown noise not renewing repair, bounded
non-evicting quest credit and authored quest safety. New scalar bounds are
proved in Lean and the complete build remains warning-free.

Browser checks exercise the actual semantic input path and controller adapter,
visible behaviour on a real surface, persistence and genuine tablet touch.
Simulated gamepads are reported as such; they do not prove hardware pairing.
The PR carries the research, measurements and final repository checks before
merge. Independent world brains and new combat/faction systems remain separate
work, rather than being replaced by this surface interaction contract.
