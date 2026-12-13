# RDR2, enRAGE and a world whose people remember

Research on 11 December 2026, before the NPC implementation.
The owner asked to inspect installed games such as RDR2 and the enRAGE mod, understand why their NPCs feel alive and apply the findings to this site.
The investigation used the reverse-engineering skill, REA, bounded local file searches, primary public sources and a pinned historical source reconstruction.

## The question and the answer

The useful pattern is a chain: an NPC perceives an event, interprets it through temperament and history, chooses a proportionate response, expresses it physically and retains a small consequence for next time.
Ambient activity supplies a life to interrupt; a response that destroys that activity on every encounter makes the person less believable.
Persistent relationships make separate encounters feel connected.
Authored activities, animation and dialogue make the internal decision visible.
These are the principles to transfer, with original code and tuning for this site.

This is not a recovery of Rockstar’s complete NPC engine.
The installed executable supplies identity and literal resource/type candidates; native control flow was not recovered.
The strongest inspectable behavioural code is an **unofficial reconstruction of enRAGE 0.9.5.3**, not the current official release.
No game or mod was run during this investigation.

## Questions checked

| Question | Status | Evidence and remaining boundary |
| --- | --- | --- |
| Which RDR2 is installed? | Answered | Rockstar installation, executable version 1.0.1491.50 and SHA-256 below. |
| Is enRAGE installed locally? | Partial | None found in the searched install, Downloads or redirected Documents locations; this is a bounded negative result. |
| Which online mod was intended? | Answered | nicklovin99’s Nexus mod 10967, enRage — Living World and Nemesis System. |
| What is its current published version? | Answered from indexed author pages | 0.9.7.1, uploaded 12 November 2026; official archive not acquired. |
| How do perception, activity and presentation relate? | Partial | Official descriptions, SDK maintainer explanations, horse AI presentation slides and local literal candidates agree on separate concerns; exact human-NPC internals remain unknown. |
| How do memory and temperament change later behaviour? | Answered for the pinned reconstruction | Static call paths connect memories and facets to hunting intent, ambush weights, recognition and social reactions. |
| How are interruptions and routine continuity handled? | Partial | Task-preserving looks and delayed severe exits are visible; a universal resume stack was not established. |
| How does the mod control simulation cost and persistence? | Answered for the pinned reconstruction | Throttled scans, bounded catch-up, witness queues, capped memories and deferred saves. |
| Does the current official mod behave this way in play? | Unresolved | Needs the official archive and controlled gameplay observation. |
| What should this site take? | Design recommendation | Extend its existing needs/social layer with bounded memory, temperament, proportionate attention and safe resumption. |

## Local artifact evidence

The target was `C:\Program Files\Rockstar Games\Red Dead Redemption 2\RDR2.exe`.
It is a PE32+ x86-64 executable, version **1.0.1491.50**, **89,562,608 bytes**.
Its SHA-256 is `b56c9548f670654a9b73bf25def3cd73af12e269f6e47dba28a34079adaf465e`.
REA identity evidence: `ev_83d4b67839fdd42c8757e935ac436b0da0fe388bb964cb8efa144767bda05637`.

Steam’s library configuration named only its C-drive library; RDR2 was instead found under Rockstar Games.
The RDR2 install was searched for enRAGE/Euphoria names and mod-related configuration/extensions.
Downloads and Documents were searched for enRAGE/Nemesis filenames.
Windows redirects Documents to OneDrive; its Rockstar/RDR2 folder held Profiles and Settings, with no enRAGE directory.
An unrelated Battlefront file containing ‘Nemesis’ was excluded.

The following are **literal candidates in executable bytes**, not parsed configuration or recovered algorithms:

| Concern | Observed candidate names | What this establishes |
| --- | --- | --- |
| Perception | `pedperception.meta`, `ai/noisetuning` | Separately named perception/noise resources to investigate. |
| Memory and attitude | `aimemoryentities.meta`, `aimemoryfactfilterdictionary.meta`, `aimemoryscripteventmappingsetdictionary`, `attituderulesets` | Entity, fact, event-mapping and attitude resource names; schemas and decay remain unknown. |
| Ambient activity | `scenarioinfo.meta`, `scenariotriggers`, `scenarios/conditionalanims`, `TASK_USE_NEAREST_SCENARIO_CHAIN_TO_COORD` | Scenario authoring, chaining and conditional-animation candidates. |
| Social presentation | `interactionpersonalities.meta`, `interactionresponses.meta`, `interactiontriggers.meta`, `interactionaudiorules.meta`, `conversations` | Distinct personality, trigger, response, audio and conversation names. |
| Threat response | `CPedThreatResponseComponent`, `fleedecisionmakerdata`, `fleestyles` | Named threat/flee components, without their activation rules. |
| Investigation | `CTaskGuardInvestigate::Approach`, `SearchForTarget`, police incident/search phases | Named stages consistent with a multi-stage response; no transition guards recovered. |

REA’s Ghidra 12.1.4 `search_strings` probe for `CTask` failed after the configured **330,000 ms** startup deadline.
The analysis profile digest was `bb0af08834149e89edadd849fc76d93580191b315769be5638e63d0f4ebf4051`.
The target imported and began auto-analysis, but no completed function/string query or pseudocode was returned.
The same failed analysis was not repeated without a changed input, and provider configuration was not altered.
RPF contents were not decoded; a path literal does not prove the corresponding resource exists or reveal its contents.

The local research folder is `C:\Users\tilak\scratch-rea\rdr2-npc-research-20261211`.
It retains `local-findings.json`, `rea-evidence.json`, offset-bearing string candidate records and `online-source-ledger.json`.
Those local files are provenance aids, not dependencies of the website or redistributed game artifacts.

## What public primary sources establish

Rockstar’s [2018 interaction article][rockstar] describes responses conditioned by appearance, player condition, location, the NPC’s current activity, honour and intoxication.
The significance is contextual selection: the same social action need not produce the same answer in every situation.
It does not disclose a planner implementation.

In the [direct GQ interviews][gq], Houser describes how an attractive ambient loop loses credibility when it repeats unchanged.
Nelson emphasises consistent interaction across the world’s systems.
These are developer statements about design and production, not proof that every pedestrian has a continuously simulated life.

Rockstar programmer Tobias Kleanthous’s [GDC horse presentation][horse] explicitly names a simple utility system, ‘Motivations’, for agitation and unruliness.
Indexed slide 55 lists predators, guns and handling as stimuli and says to express the state through the character.
Slides 38 and 61 describe self-preservation and differences in acceleration, turning response and preferred gait speeds; slide 15 describes multidimensional animation-weight lookup.
This is **horse-specific** evidence: it does not establish the human NPC planner.
The full PDF returned 403, so only the relevant indexed slides were inspected, not a complete slide deck or video.

The ScriptHookRDR2DotNet V2 maintainer explains [scenarios, tasks and animation scenes][tasks]: scenario points and eligible peds are authored in game data, task sequences order actions and animation scenes group animations.
The maintainer’s [event example][events] demonstrates game-event enumeration and event-specific data structures.
Together these show a scripting surface for staged, situated actions and events; they are community-maintained implementation knowledge, not a full Rockstar engine specification.

## enRAGE identity and provenance

The [current indexed files page][enrage-files] identifies **enRAGE 0.9.7.1**, by **nicklovin99**, with a **4.4 MB** archive uploaded on **12 November 2026 at 12:00 PM** as displayed by Nexus.
An older cached result showed 0.9.5.2; the newer files/posts listings agree on 0.9.7.1.
The [author’s own post][author] describes persistent identities, temperaments, grudges, kin relationships, weekly habits, local reputation and faction resources that change independently of the player.
These remain author claims until checked against an artifact or runtime.
The [indexed changelog][enrage] documents background file writes to avoid disk stalls and staged witness/spawn work to reduce hitches.

The readable code reference is [r-metal/enrage-decomped at upstream commit 33a9f82][reconstruction].
It identifies itself as an unofficial reconstruction of **0.9.5.3**; the default branch adds changes and was not used for behavioural claims.
The pinned upstream tree and release listing contain no original DLL/archive, and the README places the official DLL in an untracked directory.
Its [reconstruction notes][reconstruction-notes] claim an input DLL SHA-256 of `2ad902dd6d2e3ea9e1afeddb8d6c211f0edb85b6f23ce03918bbbc5e4f736831`.
That hash was **not independently verified**, because the original DLL was unavailable.
The notes describe matching member/call/field/string multisets with compiler differences; they explicitly do not establish identical control-flow ordering.

There is also a provenance inconsistency: [README lines 125–128][source-readme] describe the original mod’s free, attributed, unofficial-use licence, while the pinned [LICENSE][source-license] is BSD Zero Clause attributed to the reconstruction author.
This investigation therefore uses the source to understand behaviour and writes an original website implementation.
No mod code, dialogue, assets, configuration tables or tuning constants are imported.

## The historical code’s memory-to-action chain

`Memory` records contain emotion, intensity, cause, time and a long-term flag.
[`Mind.Remember`][mind] merges repeated short-term memories with the same emotion and non-null cause, adjusts stress and promotes strong memories.
It retains at most twelve, prioritising long-term entries.
Daily fading removes ordinary memories faster; long-term memories retain a floor.
Promotion can change personality facets and create goals such as revenge or withdrawal.
Goals are deduplicated, conflicts are removed and only two remain.

This state changes decisions: the same source’s ambush multiplier, intent shift and backing-down calculation read goals, stress, pride and bravery.
[`NemesisMod.Hate`][hate] actually calls the ambush and intent helpers, so these are not merely biography fields.
[`NemesisRecord`][record] also incorporates mind-derived changes into bounded fear and hate multipliers.

Short-lived mood is separate from long-term memory.
[`WorldSim.AddThought`][thoughts] removes expired thoughts, caps the list at eight and selects mood by weight and recency.
Some thoughts become memories; active moods also affect willingness to talk.
This separation permits a brief disturbance to pass while a meaningful relationship remains.

[`Tempers`][tempers] varies fear, hostility and affinity gains, retreat, nerve, surrender and recovery.
[`GrudgeSocial`][social] combines an event’s base effect with temperament and traits, then clamps it.
Its greeting streak rejects events less than 1.5 seconds apart, rewards an early repeated greeting, diminishes later gains and eventually stops them.
A history-dependent floor prevents a few friendly words from erasing every grievance.
These exact thresholds are observations of this historical reference, not recommended website tuning.

## Perception, recognition and activity continuity

[`Witnesses`][witness] begins with nearby candidates and favours a victim’s companions.
It normally caps non-companion witnesses at twelve, applies event radius, eligibility, combat, masking and facing/visibility rules, and deduplicates a ped/crime pair for twenty seconds.
Some near-field cases deliberately bypass the visibility check; it would be inaccurate to call this strict LOS for every event.
Three witness jobs run immediately and the remainder enter a queue.

Recognition is a later operation: one-second scans, a ten-minute per-ped cooldown, a 22-metre range and front visibility, with mission, mask and actor-state exclusions.
Affinity reduces effective fear.
An NPC already using a scenario normally keeps doing it and looks towards the player.
Only strong fear clears that task and schedules an exit before flight.
Other responses include staring, cowering and leaving calmly.
Thus remembering a person need not seize their whole body or abandon their activity.

[`WitnessQueueTick`][queue] handles at most two queued jobs per call.
[`Acquaintance`][acquaintance] stores identity, temperament, affinity, fear, witnessed events, reporting and social circle beyond the live ped handle.
Learning an event, recognising someone later and reporting it are separate state transitions.
This is a useful model for a browser world: local knowledge and proportionate responses, rather than every NPC reacting to the player simultaneously.

The inspection did **not** establish a general saved-task stack that always resumes after interruption.
The website’s explicit interrupt/resume contract is a design choice motivated by continuity, not a recovered enRAGE algorithm.

## Routines and simulation time

[`Routines`][routines] derives habits from stable identity and temperament/quirks.
It scans every fifteen seconds, creates plans and stages nearby encounters when their setting is ready.
Observing a habit twice can reveal it; injury during that habit can cause the character to replace it elsewhere.
The mechanism combines persistent intent with local staging, without requiring every person to walk every route continuously.

[`Minds.UpdateMinds`][minds] advances needs by game hour and memory/goal housekeeping by game day.
Catch-up is capped at 48 hours and seven days, with handling for a clock moving backwards.
Needs accumulate at trait-dependent rates; context and scheduled moments satisfy them.
Unmet needs and recent negative memories affect stress.
The main loop calls this system; it is not an unreferenced helper.

For this site, a compact simulation should keep an NPC’s identity and intentions stable while varying presentation and short decisions.
An NPC can retain a planned destination when the player walks past, briefly acknowledge them and continue.
After a real interruption ends, the original destination must be revalidated before resuming.

## Persistence and frame cost

[`RosterIO`][saves] marks changed state dirty and ordinarily limits roster flushing to once per sixty seconds.
It supports sliced serialisation, a save generation and queued writes; write failure marks the data dirty again.
[`SafeFile`][safe-file] writes a temporary file, replaces the destination with a backup and tries recovery candidates when reading.
[`People`][people] keeps acquaintance saves separate, with its own dirty state and shorter throttle.
These are mechanisms observed in the reference, not proof that every current-release save is safe under every failure.

For a browser, store compact relationship/memory values under a versioned key, with validation, caps and safe handling of unavailable storage.
Keep render objects and transient task handles out of saves.
Use a monotonic simulation clock for cooldowns and explicitly bounded elapsed time after a hidden tab; do not copy the reference’s mixed wall/game-time choices blindly.
Stagger cognition and event work while keeping movement and animation smooth each frame.

## What the website should take

1. Extend the existing needs and social system with stable temperament, bounded causal memories and a relationship to the visitor.
2. Record semantic events once. Mere per-frame proximity must not manufacture endless greetings, fear or friendship.
3. Let familiarity and caution affect later approach distance, gaze, gesture and willingness to engage.
4. Reserve full interruption for urgent stimuli; benign attention should coexist with walking or an ambient activity.
5. Resume a still-valid routine after the reaction, or replan if its place or partner has gone.
6. Keep witnesses local and visibility-aware, with independent cooldowns and a bounded processing budget.
7. Use original, restrained behaviour suited to this portfolio; faction warfare and combat escalation are outside this change.

The implementation should test deterministic temperament differences, cooldown deduplication, memory caps, fading, persistence round trips, corrupt-storage recovery, interruption/resumption and bounded catch-up.
Browser checks must show changed physical behaviour, not only new state or explanatory labels.
Supported tablet touch gameplay should still work; phones retain the Classic experience under the standing device rule.
An additional biography or diagnostic overlay alone would not satisfy the request.

## Source ledger and limits

All source-code links below pin the inspected historical commit; these findings do not claim current official mod parity.
The local binary evidence is static and bounded, and public feature descriptions are attributed separately from code observations.
Remaining work for a future investigation is the official current DLL, parsed game resources and controlled runtime sequences with recorded outcomes.
This note supports the website design without claiming those missing steps are complete.

[rockstar]: https://www.rockstargames.com/newswire/article/9k1248838o7545/Red-Dead-Redemption-2-VG247-Interview
[gq]: https://www.gq-magazine.co.uk/article/red-dead-redemption-2-interview
[horse]: https://media.gdcvault.com/GDC%2B2021/making_horses_gdc2021.pdf
[tasks]: https://github.com/Halen84/ScriptHookRDR2DotNet-V2/discussions/11
[events]: https://github.com/Halen84/ScriptHookRDR2DotNet-V2/discussions/14
[enrage-files]: https://www.nexusmods.com/reddeadredemption2/mods/10967?source_placement=requirements&tab=files
[enrage]: https://www.nexusmods.com/reddeadredemption2/mods/10967?pubDate=20261024
[author]: https://www.reddit.com/r/reddeadredemption/comments/1x8085p/enrage_trailer_living_world_nemesis_system_mod/
[reconstruction]: https://github.com/r-metal/enrage-decomped/tree/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed
[reconstruction-notes]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/docs/RECONSTRUCTION.md
[source-readme]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/README.md#L125-L128
[source-license]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/LICENSE
[mind]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/Mind.cs#L362-L644
[hate]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Hate.cs#L365-L469
[record]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisRecord.cs#L294-L328
[thoughts]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.WorldSim.cs#L1407-L1496
[tempers]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/Tempers.cs
[social]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.GrudgeSocial.cs#L490-L705
[witness]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Witnesses.cs#L376-L919
[queue]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.StashSpots.cs#L128-L155
[acquaintance]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/Acquaintance.cs
[routines]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Routines.cs
[minds]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.Minds.cs#L233-L383
[saves]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.RosterIO.cs#L245-L357
[safe-file]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/SafeFile.cs
[people]: https://github.com/r-metal/enrage-decomped/blob/33a9f82e5d71852d664a6ea8e8e8247f3ffc0fed/src/NemesisSystem/NemesisMod/NemesisMod.People.cs#L99-L140
