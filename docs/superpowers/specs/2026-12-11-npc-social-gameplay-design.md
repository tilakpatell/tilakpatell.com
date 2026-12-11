# Deliberate conversations and remembered help

The owner asked: “Okay make out in depth now and work with controller and
other sessions for gameplay too.” This continues the memory and routine work
in PR #1949. The next increment is a playable social encounter: people keep
working as the player passes, acknowledge deliberate conversation, remember
useful help and can accept a limited apology after danger has passed.

## Gaps at design time

The shared surface actors still stop walking whenever a talker is near the
player. `talker()` selects through walls and does not exclude flight or another
zone. Quest starts and talk steps bypass `say()`, so completing useful work
does not affect the giver's relationship. Controller work is active on
`codex/controller-support-20261211`; its input files belong to that session.

## Ownership and integration contract

This lane owns `src/lib/ai/disposition.js`, its storage boundary and tests,
`surface/actors.js`, pure social helpers and NPC validation. Its keyboard and
touch integration changes `surface/scene.js`, `surface/SurfaceView.jsx` and
the social UI in coordination with the controller lane, which owns
`surface/surfacePad.js`, shared pad/navigation code and its active tests.
No other session’s checkout is edited. Controller snapshot `7d885c5c7` and
the crew rendering work from #1955 are integrated in `8505dd482`; the
rendered compatibility checks pass. The two
PRs keep their separate gates: NPC PR #1954 waits for controller PR #1956 to
merge before its own merge.

The controller’s focused mapping is wired through `surfacePad`’s optional
social context: X/Square keeps the existing `act` and Y/Triangle opens all
social choices. Away from a person, Y/Triangle still swaps crewmates. The
existing D-pad/A/B menu path selects, confirms and closes choices. Held LT/L2
or RT/R2 rejects conversation. The rendered 40-check run passes on keyboard,
supported tablet and simulated controller input. NPC
behaviour consumes semantic actions, never physical button numbers. Keyboard
and tablet touch use the same choices. Existing quest-use, door, ship and
vehicle targeting keeps priority over conversation.

The NPC-facing contract is:

- `talker(x, z, reach, y, { zone, yaw } = {})`: a loaded, present, reachable
  person within the shared 3.2 m default reach, on the same floor/zone with
  a precise clear eye ray and no active danger.
- `socialOptions(actor, { you, zone })`: the currently meaningful intent/label
  pairs. Ordinary greeting, asking about actual work and an eligible apology
  are distinct from the primary quest/dialogue action.
- `social(actor, intent, { you, zone })`: revalidate at execution, apply one
  bounded semantic event and return the usual `{ who, text, voice }` line or
  `null`. `greet(actor, context)` is a convenience for the same greeting intent.
  It never starts, advances or completes a quest.
- `say(actor, context)` retains authored dialogue; explicit interaction opens
  a finite attention period. `engage(actor, context)` covers authored quest
  lines that bypass `say`.
- `helped(actorId, questId)`: reward a completed quest once for its actual
  giver, even if the giver is temporarily hidden. No guessed nearby recipient.

Scene glue calls `helped(q.giver, q.id)` only in the successful quest completion
branch. Quest start/progression remain in the existing `act` path. A held or
queued attack cannot also activate conversation in the same frame.

## Attention without stopping ordinary life

```mermaid
flowchart TD
  routine[Continue route or occupied work] --> near[Player passes nearby]
  near --> gaze[Look or gesture while continuing the routine]
  routine --> explicit[Player chooses Talk or Speak]
  explicit --> gate{Present, reachable, same zone, clear eye ray and safe?}
  gate -->|no| routine
  gate -->|yes| attention[At most four seconds of deliberate attention]
  attention --> primary[Talk: authored dialogue or quest action]
  attention --> social[Speak: greet, actual activity or eligible apology]
  primary --> done{Actual quest completed?}
  done -->|yes| help[Credit its giver once by quest ID]
  social --> save[Persist accepted relationship changes]
  help --> save
  attention --> expiry[Expiry: four seconds before attention can rearm]
  expiry --> routine
  attention --> danger[Urgent danger interrupts attention]
  danger --> resume[Recover the retained route, place and activity]
  resume --> routine
```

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

N and the Speak HUD button open `SocialChoices.jsx`: Greet when ready, Ask
about their day and Apologise when eligible. E keeps authored Talk/quest
progression. The panel uses the existing buttons and focus conventions; its
presence does not freeze the world or extend the actor’s attention lease.

`socialSession.js` retains the person it opened on and revalidates their
identity, the current target and the offered options on every scene tick and
again on submission. A change of target or lost eligibility closes the panel.
`socialInput.js` rejects conversation alongside held or queued attacks, clears
keyboard, touch and semantic pad input when it opens and latches existing
holds until release. Closing it does not replay those holds; key releases
still reach the scene. `surfaceLook.js` cancels the current mouse interaction
and its active guard blocks camera and combat input while the panel is open.
The controller path keeps the same exclusivity through its pad gate, including
held buttons and axes returning to rest; selecting a choice must not fire,
block or swap. Reconnect and route checks remain part of final verification.

Tests precede pure logic. Coverage includes movement past the player, bounded
attention, danger preemption, exact occlusion/floor/zone gates, no remote or
hidden actor mutation through stale targets, truthful activity replies, one
apology per incident across reload, unknown noise not renewing repair, bounded
non-evicting quest credit and authored quest safety. New scalar bounds are
proved in Lean and the complete build remains warning-free.

`scripts/npc-social-check.mjs` separates a controlled fixture using product
actors and loaded rigs from the actual Tatooine route. The fixture checks
attention, repair and remembered help; route modes exercise keyboard,
supported-tablet touch and the simulated Gamepad API adapter. `--fixture-only`
and `--route-only` select either scope, `--mode=keyboard,touch,pad` selects the
route inputs and `--software` records the renderer choice. Route setup uses
dev positioning, so it does not claim a quest played unaided. Source hashes,
screenshots and reports identify what ran. Simulated gamepads are reported
as such; they do not prove hardware pairing. The controller mapping is wired
locally and awaits the route check before its behaviour is claimed verified.

The PR carries the research, measurements and final repository checks before
merge. Independent world brains and new combat/faction systems remain separate
work, rather than being replaced by this surface interaction contract.
