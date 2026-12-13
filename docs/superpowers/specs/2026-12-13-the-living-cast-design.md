# The living cast: who the universe’s people are, what they remember, how they fight and what they say

## What was asked

The owner, 13 December 2026: “make a comprehensive universe wide system for ai logic and npc characters and dialogue… instead of the current logic which is ass and basically a random thing spawns shoots you and you kill it or disappear. Make it dynamic and really interesting and having aliens that we can see again or maybe not and similar to nemesis system or rdr2… Also quality of different aliens use meshy and other things to help and asset packs.” Then: “universe I also mean pocket universes and everything basically”; “document clearly and well for future sessions to be aware of this system… and how it relates to multiplayer”; and: “the aimbot as well as the design of the nemeses and spawns are so weird and it makes it easy and not even hard. Maybe it’s a combination of AI and combat system as well.”

The research is [`2026-12-13-a-cast-that-persists-and-fights-that-bite.md`](../../research/2026-12-13-a-cast-that-persists-and-fights-that-bite.md); the numbers behind “easy” are in [`evidence/living-cast/`](../evidence/living-cast/README.md). The open work, lane by lane, is [`HANDOFF-living-cast.md`](../HANDOFF-living-cast.md).

## What is wrong today

The site is not short of AI. `src/lib/ai/` is a tested toolkit (utility, trees, perception, search, steering, squads, population, disposition) and thirteen worlds read some of it. What is missing is everything *above* a single fight:

1. **Nobody is anybody.** A hunter is a kind and a number. Only fifteen authored characters on the map have a name (`universe/npcs/index.js`), and their memory of you (`npcMemory`, `universe/scene.js`) lasts one visit. Only the galaxy’s surface townsfolk and the landing residents remember across a reload (`tp-npc-memory-v1`).
2. **Nothing has a cause.** A hostile event is a timer and a weighted pick (`director.js`: the first after 30 to 50 s, then one every 45 to 85 s). A pack comes from behind the camera, not from anywhere, and one that loses you is dropped (`LOSE`, 48 units for 5 s). It does not go home, and it does not come back.
3. **Nothing happens while you are away.** No clock runs between visits.
4. **Every world writes its own lines table.** `crews.js` is 3,088 lines of `crew.npc[id][key]`; `galaxy/lines.js`, the towns’ trees, the Death Star’s and Hogwarts’ are four more shapes. None can say a line because of what happened last time, except where a key was written for it by hand (`again`, `grudge`).
5. **The fight is easy**, measured on the fight’s own rules (the evidence folder): on Normal a pilot who holds the trigger and never touches the stick wins 40 fights of 40; one who turns on the pack has it gone in 4.2 s for 3 shield of 100. The causes, most to least: a pack arrives inside your reach (54 units) and outside its own (16); a fighter has one or two hits in it against 8.3 bolts a second; a shot within 8° bends all the way onto the target, the same on every device, and the nose is steered to the lock with no hand on the stick (`AIM`, `lib/combat/flight/targeting.js`); the last of a pack always leaves (36 fights of 40 end in an escape) and is deleted; ordinary fighters cannot out-shoot the shields’ regeneration, so only a bomber or a missile boat is a danger; the director’s breather never trips and nothing hostile comes under half shields (`calm`); and being shot down costs a repair bill.
6. **A nemesis is a script with dice.** Its shots are rolls, not bolts, its damage ignores the difficulty, it holds a station set in the player’s own frame that puts it out of its own range, it leaves at 15% of its hull or at 90 s, and in 960 measured duels it was shot down in none. It lasts 18.4 s in every seed.
7. **The aliens are six unrigged swimmers and a borrowed cast.** The generated universe has no people of its own: its pirates are whichever fandom’s the crew brought.

## The shape of it

Two libraries, one above the other, and nothing else new:

- `src/lib/ai/` stays what it is: how one body decides, perceives and moves *in the moment*.
- `src/lib/npc/` is new: who a person *is across time*. Pure, tested in Node, no React and no three.js, random and storage handed in by the caller, as `disposition.js` and its store already are.

A world stays an island. It keeps its brains, its scene and its tables, and takes the cast through an adapter of its own: it asks the cast who is here and why, tells the cast what happened, and asks it what to say. No world imports another’s adapter.

```
src/lib/npc/
  persona.js     who: a stable person from a seed (name, people, role, temper, strengths, one weakness, a look)
  peoples.js     the peoples of the generated universe, and how each takes the others
  ledger.js      what happened: the saved record of everyone you have met, a universe at a time
  story.js       what matters most of what happened: the callback, the scar, the counter it brings next time
  lines.js       what to say: facts in, the most specific line out
  offline.js     what happened while you were away: a bounded tick, and the news of it
  encounter.js   why someone is here: a cause, where from, where to, how it ends
  pressure.js    when a shot may land: the hit budget every shooter shares
```

Each is described below with its contract. A lane may split a module (a file stays under 800 lines) but not merge two.

## Who: `persona.js` and `peoples.js`

`personaOf(seed, { people, role, universe })` returns the same person for the same seed, on every device and for every pilot: `{ id, name, epithet, people, role, temper: { nerve, pride, patience }, strengths: [...], weakness, look: { palette, build, marks: [], kit: [] }, voice }`.

- **The role is picked first and decides the rest**, as Monolith’s orcs are made (a role maps to a voice, a way of fighting and a set of traits). The roles are the ones a fight needs to read at a glance: `fodder`, `harasser`, `heavy`, `sniper`, `caller`, `ace`, and for those who do not fight, `trader`, `watcher`, `drifter`.
- **Strengths and a weakness are behaviour, not hit points.** A strength is one of the traits a brain already knows how to fly or fight (`hunterRules.js` has ten: bomber, hold-off, missile, flicker and so on; the surface has burst, strafe, shield, blade). A weakness is one thing that works on this person and never stops working: it breaks late on its left, it flinches under sustained fire, it will not follow into a nebula, it runs from a people it fears. It can be learned (an informant sells it; a scan shows it after a second meeting).
- **The name comes from the people’s own sounds** (`peoples.js`: a table of syllables each, so a people’s names sound alike and two peoples’ do not), seeded by the universe, so a pocket universe’s people are its own. An epithet is earned, never rolled: `story.js` gives it.
- **The look is a description, not a model**: a palette index, a build, marks (a scar, a burn, a missing part) and kit. `src/lib/three/` draws it (lane D); a ship wears it as paint, an emblem, scorch and a part, a body as tint, bone scale, a scar mask and armour.
- **Authored people keep their rows.** Vader, Tammy, Tuco and the rest stay as `universe/npcs/index.js` writes them; their persona is the row, with a fixed id. They gain the ledger, not a new face.

`peoples.js` holds the generated universe’s own peoples (five to begin with, original, named by the site): for each its sounds, its body plan and ship family, where it lives (the Expanse’s region kinds), its roles’ mix, and a relation to every other people (`ignores`, `hunts`, `fears`, `trades`, each with a strength), as Rain World’s creatures have. Two peoples that hunt each other fight when they meet, with or without you. A fandom’s factions (`sides.js`) are peoples to the cast through one adapter, unchanged.

The five, as lane A wrote them (`src/lib/npc/peoples.js` is the record; this table is its summary, a relation read along the row, “how the row’s people takes the column’s”):

| people | sounds like | body, ship | lives in | mostly | Wardens | Rime raiders | Lumen | Ashkin | Chorus |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **the Wardens** (a Warden) | hard and short: Haskooth, Tavric, Brunaald | biped (the heavy on the same rig); blunt plated cutters | forge, cradle | heavy, fodder, caller | kin | hunts 0.9 | trades 0.7 | ignores 0.3 | hunts 0.6 |
| **the Rime raiders** (a Rimer) | breathy and cold: Vaeliren, Fraeveth, Iskiyrr | quadruped hunter; long-legged iced hulls | ice, the Quiet | harasser, ace | fears 0.6 | kin | hunts 0.8 | trades 0.4 | hunts 0.5 |
| **the Lumen** (a Lumen) | soft and open: Weylaue, Aeriil, Milaou | floater; lit glass bladders | reef, cradle, the Quiet | trader, watcher, drifter | trades 0.8 | fears 0.9 | kin | trades 0.5 | fears 0.7 |
| **the Ashkin** (an Ashkin) | clipped and gritty: Ruskiket, Zat-az, Tebiit | biped; patchwork salvage | graveyard, haven | sniper, fodder | ignores 0.4 | trades 0.5 | trades 0.6 | kin | fears 0.8 |
| **the Chorus** (a Voice of the Chorus) | clicks and buzz: Zzhkka, Chkxeek, Trrkzze | swarm; a cloud of small hulls | haven, the Quiet, graveyard | fodder, caller | fears 0.5 | ignores 0.5 | hunts 0.7 | hunts 0.8 | kin |

So the Wardens and the Rime raiders, the Rime raiders and the Lumen, and the Chorus and the Ashkin fight on sight; the Lumen trade with everyone who does not eat them. Each people’s epithets (“the Riveted”, “Long-Tooth”, “the Dimmed”, “One-Lamp”, “the Off-Key”) are its own word lists in the same table.

## What happened: `ledger.js`

`createLedger({ storage, universe, now })` is the record of one universe: the home one, or a pocket’s word.

- **Promote on notice** (Watch Dogs: Legion’s census). An anonymous enemy costs nothing: its persona is derived when asked. It gets a record only when something happens between you: it hit you, you hit it, it got away, it downed you, you spoke. Most of the universe is never saved.
- **A record**: `{ id, seed, status: 'alive' | 'dead' | 'gone', power, tally: { met, shot, grudge, downed, downedYou, fled }, events: [{ type, t, place, weight, data }], marks: [], home, due }`. `events` is append-only and capped at twelve, the least weighty dropped first; `tally` is the shape `npcRules.js`’s `remember` already keeps, so the nine brains read the same fields they do now.
- **Saved** at `tp-cast-v1`: `{ v: 1, universes: { [word]: { clock, people: [[id, record]…], news: […] } } }`, at most 64 people a universe and eight universes (the least recently visited goes), 200 KB in all, every number checked finite on read, a corrupt or over-long save read as empty. Writes are batched and flushed on leave, never from inside a frame’s step. Storage that refuses is survived in memory.
- **Never evicted while it matters**: a person with an open cause against you (`due`) or who downed you outlives one you merely traded shots with.
- **Dead is dead, mostly.** A person shot down is `dead`. `story.js` may bring one back once, marked by how it went down (“cheating death”), the likelier the more you have met; never twice the same way, and an authored character by its own row’s rules.

## What matters: `story.js`

Pure functions over a record.

- `salient(record)` → the one event to open the next meeting with, by weight: it was maimed, it downed you, you humiliated it (downed it without being hit), it fled, you fled, you merely met. One scorer, read by the lines, the encounter and the look, so all three agree about what this meeting is about.
- `epithetOf(record)` → a name earned from that event, once (“the Twice-Burned”), from the people’s own word lists.
- `counterOf(record)` → what it brings next time because of how it lost: beaten on its tail, it comes with a tail gunner’s trait; outrun, it brings an interceptor; killed from range, it closes under cover of a blocker. A small table onto traits the brains already have. Its weakness is never countered away.
- `markOf(event)` → the look’s mark for it (a burn for a blast, a plate for a ram).

## What to say: `lines.js`

Valve’s rule matcher (Ruskin, GDC 2012), which is what Left 4 Dead’s 10,000 lines ran on, cut to what a static site needs.

- **A query is a flat set of facts**: the concept (`seen`, `again`, `hit`, `fled`, `found`, `flank`, `leaderDown`, `news`, `greet`…), who speaks, and whatever the caller knows: the speaker’s persona and record (`met`, `grudge`, `lastHow`, `power`), you (crew, ship, hull, wanted), the place, the fight (allies left, who is winning).
- **A rule** is `{ concept, who?, when: { fact: value | [lo, hi] }, say, once?, wait?, set?, then? }`. Every criterion must pass; a criterion on a fact the query lacks fails. **The rule with the most criteria wins**, ties broken by the caller’s random; so a line written for “Vader, third meeting, you ran last time” beats the general `again`, and a people with no special line still says the general one.
- **A line writes back**: `set` puts a fact in the speaker’s or the world’s memory with a life (a cooldown, “said once this visit”), and `then` hands a concept to someone in earshot, asked when the first line ends, so a two-line exchange (“Status?” / “I’m hit!”, F.E.A.R.’s way) stops itself if the answerer is gone.
- **Cheap**: rules are bucketed by concept and speaker at load, criteria are numeric ranges, a bark’s lookup touches a handful of rules.
- **The old tables still work.** An adapter reads a `crew.npc[id][key]` table as rules with no criteria, so every line there is said as before and a new line is a rule beside it. Worlds move a table at a time.
- **Voices.** A rule’s `say` is `[speaker, text]` as `crews.js` writes it. A fixed text has a `lineId` and can be recorded by the desktop’s `voices` job (listed in a `voicelines.js`); a text with a slot (`{name}`, `{place}`) is shown on the comms card or a bubble with blips, since no recording says a generated name. `lib/speech.js` still gives the floor: a bark asks as `ambient`.
- **The site’s own words.** Every new line is original; a famous short line stays the films’ (`lib/clips.js` first).

## While you were away: `offline.js`

`catchUp(ledger, { elapsed, rand })` runs when a universe is opened: at most six steps however long you were gone (a bounded catch-up; a clock that went backwards is zero). A step resolves a few typed events *between people the ledger knows and their peoples*: a duel, a raid on a rival, a feud, a migration to another region, a wound healing, a ship repaired. Each is dice over the two sides’ power and a bias per kind, as S.T.A.L.K.E.R.’s offline combat is. Results change the records and go to `news`, a capped list the map’s radio, a station’s gossip and an informant read out through `lines.js` (“The Rime raiders lost their best pilot to the Wardens while you were gone”).

**What it must not do** (the decision: [`2026-12-13-the-cast-changes-only-who-was-there.md`](../../decisions/2026-12-13-the-cast-changes-only-who-was-there.md)). A meeting with you writes only to the records of the people who were in it. The off-screen tick is driven by the clock and by people’s dealings with each other, and never reads one of your meetings as its trigger to change somebody else. There is no ladder of ranks that your kill opens a place on, and no screen that announces one. This keeps the design clear of the four elements of Warner Bros.’ patent on the Nemesis system (US 10,926,179 B2, in force to about 2036) as its first claim is worded; it is a reading of the text, not a lawyer’s opinion, and the owner decides whether one is wanted.

## Why someone is here: `encounter.js`

An encounter is `{ who: [ids], why, from, to, knows, ends }`.

- **`why`** is one of `patrol` (a route that happened to cross you), `hunt` (a bounty, the law), `revenge` (a record with a `due`), `raid` (on someone else, near you), `toll`, `escort`, `flee` (someone running from someone). The director still decides *when* (its intensity and its gentle minute are right); the cast decides *who and why*: asked for a hostile event, it first offers anyone with cause who could plausibly reach you, and only then a patrol of the people who live here.
- **`from` and `to` are places** (a station, a system, a gate, a base on the ground). They come in from that side, telegraphed (`arrive.js`’s jump flash, 1.5 to 3 s before a shot), and when they break off they fly for `to`. A survivor that reaches the edge is recorded as `fled` with what it had left, and has cause.
- **`knows`** is where they think you are (a last known place, not the truth): a hunting party sent after a ship that has since moved arrives where it *was* and searches (`lib/ai/search`).
- **`ends`** says what each ending writes: downed, fled, drawn, you fled, you were downed. Every ending writes the ledger through one function, so no world forgets to.
- **A caller can be stopped.** Reinforcements come because one ship called (a `caller`’s role, seen and said), one call at a time; shoot it first and nobody comes.

## How hard: `pressure.js`, and the combat that reads it

The evidence folder ranks eight causes; lane B owns every one, and keeps the scripts that measured them as a benchmark in `npm run test:ai`, with the figures the fight must meet afterwards. What changes, by cause:

- **Reach.** A pack no longer starts inside your guns and outside its own. Its guns reach as far as it can see to aim (a people’s own range, the bolts’ flight time kept dodgeable), it opens fire as it comes, and it arrives from its `from` at a distance where both sides can shoot, telegraphed.
- **Something to shoot at.** A fighter’s hits are set against the guns’ rate so a kill is a few seconds of holding a solution, not one; the heavier roles carry shields or arcs that must be flown round. Health moves least between difficulties, but its floor rises.
- **Aim assist by device, and never by itself** (`lib/combat/flight/targeting.js`). A mouse gets a bend no wider than the target looks (about 1.5° at most) and no nudge. A pad gets a bend of 3° fading to none by 6° or 7°, and a nudge only while the stick is already moving toward the target. Touch gets 5° fading by 10°, the same gated nudge, and its tap-to-snap. All fade to nothing past the guns’ effective range, and none works on a target that has broken the lock. The setting in the flight menu still scales it; these are what “on” means. On foot (`lib/combat/aim.js`) the cones are already per device; they are checked against the same rule, and the lock-on’s turn with them.
- **A hit budget, not a scatter** (`pressure.js`; Game AI Pro 3, ch. 33). Today the scatter is the one accuracy rule that matters and turning hard does not lower hits. In its place: everyone may fire; only the shooter holding the token can hit, and the wait before the next hit may land is `base × the product of what you are doing`: flying straight for a second and a half halves it, jinking or boosting doubles it, close in halves it. A first burst at a fresh target still misses, and a miss is aimed where you will see it go by. So sitting still is punished, flying well is rewarded, and the difficulty is one number. One shooter is always live (The Last of Us’s opportunistic shooter), so a rush is never free. The bounds are proved (`proofs/Proofs/Pressure.lean`).
- **Nobody is deleted for losing.** A pack that breaks flies for its `to`; the last of a pack may fight on, surrender or run by its persona’s nerve, and one that gets away is a record with cause (lane C writes it; lane B makes the leaving a flight home that can be chased down).
- **A nemesis fights with the same guns as everyone.** Real bolts through the hit budget, damage through the difficulty, its stations in the map’s frame and inside its own range, no fixed timer; it can be shot down, and it can shoot you down.
- **The director relaxes after a peak and does not spare the hurt.** `calm` goes; in its place one saved last sliver a fight. The intensity’s constants are set so a real fight peaks (today it reaches 0.16 to 0.57 against 0.75), then Left 4 Dead’s relax of 30 to 45 s, people with cause exempt.
- **Roles make a pack a problem to solve**: a caller to kill first, a heavy that must be flanked, a sniper that telegraphs, an ace that leads true and breaks your lock. A lock takes a moment to get and can be broken by a hard break.
- **Difficulty changes what they do**, as Halo’s does: tokens (2, 3, 4), how fast aim settles (2.5, 1.5, 0.8 s), whether they evade a lock, whether survivors return, how many are aces.
- **Losing costs something.** The pilot who downed you is recorded and comes back surer of itself; part of what you carried unbanked is left at the wreck for you, or it, to collect; a hunt you ran from is still looking.

## What they look like: the peoples’ models

Lane D. Five peoples, each a body plan and a ship family, made ahead of time and committed (no runtime calls):

| body plan | made with | moves by |
| --- | --- | --- |
| a biped grunt, and its heavy (the same rig, bigger bones) | Meshy text-to-3D (`pose_mode` a-pose), rigged on Meshy’s own skeleton | the clip library already in `public/games/meshy/` (UAL on the 24-bone rig) |
| a four-legged hunter | Meshy, its quadruped rig (after a rig check) | Meshy’s quadruped clips |
| a floater | Meshy mesh only | a shader, as the lantern jellies swim |
| a swarm | one small mesh, instanced | a shader |
| six legs or a serpent, if wanted | Tripo’s rigs, or code-driven bone chains | one preset walk, or code |

One model a people and the look’s description make the individuals: a tint through an ID mask, bone scale for build, armour pieces shown or hidden on the shared skeleton, a scar mask, a limb’s bone collapsed with a cap. Five heads, four kits, six palettes, four scars and three builds are 1,440 people from one file. `scripts/meshy-creatures.mjs` is the pattern (tasks kept in a JSON so a step never pays twice, meshopt and WebP, credited in `public/games/credits.json`); the owner asked for Meshy by name for this lane, so it leads here where `scripts/gen3d` leads elsewhere. Each people’s download is counted in `WORLD_MB`.

## Multiplayer

The site has no server of its own: every room is signed messages over public relays, each pilot is the authority over their own ship and over the hunters after *them*, and named characters, traffic and creatures are run by each pilot’s own browser from shared seeds (`universe/online/protocol.js`; [`2026-12-13-the-cast-is-seeded-for-all-and-remembered-by-each.md`](../../decisions/2026-12-13-the-cast-is-seeded-for-all-and-remembered-by-each.md)). The cast keeps to that:

- **Who someone is, is the same for everyone.** A persona comes from the universe’s seed, so two pilots in one pocket universe meet the same person with the same name, people and weakness.
- **What happened between you is yours.** The ledger is this browser’s. Your nemesis is not your mate’s; a mate who has never met it sees it without its scars unless you are the one it is after.
- **A pack’s owner says how it looks.** The `pack` message, which already carries the hunters after a pilot for others to draw, gains each named hunter’s id and its marks (a few bytes; an older build ignores the field), so a mate flying beside you sees your nemesis as you do.
- **A meeting is credited to who was in it.** A mate who lands a hit on your hunter is believed as now (present, just fired, close); the ending is written to the owner’s ledger, and to the mate’s own as “met, helped down”.
- **Sharing a story is opt-in, later.** An expansion pack (`online/expansions/`) can gossip news and records between party mates: events have ids and only ever add, so two ledgers merge as a union, capped. It is lane G, after the single-player cast is whole.
- **Nothing is trusted.** A ledger is a local save, not an authority; a message about a persona is checked as every other is (rate, presence, shape) and can do no more than change what is drawn.

## Where it lands, in lanes

One piece of work a pull request; a lane is several. The order and each lane’s files are in the hand-off.

- **A. The cast’s rules** (`src/lib/npc/`, with tests first and proofs where there is maths): no world changes.
- **B. Fights that bite** (flight aim by device, the hit budget, the director’s mercy, roles, difficulty, stakes; the benchmark).
- **C. Space takes the cast** (hunters and named characters on the ledger, encounters with a cause, survivors that go home and come back, lines through the matcher, the news; the generated universe’s peoples as its pirates and patrols). After A and B.
- **D. The peoples’ models** (Meshy, the variation module, credits). Alongside A and B.
- **E. The ground takes the cast** (the galaxy’s surfaces and ground war, the planet flight’s predators and patrols, on-foot pressure). After A.
- **F. The worlds take the cast**, a world a pull request (C-137 and the Citadel, the Death Star, Middle-earth’s towns and the Road, Hogwarts, Cybertron, the rest): each opts its hostiles and its talkers in, keeping its own brains. After A.
- **G. The cast between mates** (the `pack` field, then the gossip pack). After C.

## Tests and checks

- Every module in `src/lib/npc/` has its test beside it, written first: a persona is the same for a seed and differs across seeds and universes; a ledger survives a corrupt save, a full one and storage that refuses, keeps its caps and never evicts someone with cause; `salient` orders events as the table says; the matcher picks the most specific rule, respects `once` and `wait`, and aborts a `then` whose answerer is gone; a catch-up is bounded however long the gap and changes nobody on account of a meeting with you; an encounter’s every ending writes the ledger.
- Maths is proved (`proofs/Proofs/`): the hit budget’s bounds, the ledger’s caps, any score that must stay in a range.
- The brains’ scenario tests (`npm run test:ai`) keep passing; lane B adds the benchmark (seconds to die doing nothing, hits a minute flying straight and jinking, time to kill with the trigger held and no hand on the stick) with the figures it must now meet.
- A browser check a lane: a meeting, a reload, and the same person back with the right line (`scripts/universe-npc-check.mjs` grows it). Touch is checked on a supported tablet; a phone still stops at the Classic site.

## Not in scope

- A server, an account or any authority over another pilot’s cast.
- A rank ladder, a hierarchy screen, or any change to one person because of your meeting with another (the decision above).
- A language model at runtime: every line is written ahead and committed.
- A dependency: Yuka, a behaviour-tree library, ink and recast stay out, as [the 2026-10-07 design](2026-10-07-npc-intelligence-design.md) chose; the survey behind keeping that choice is in the research note.
- Battlefront (`bf2-web`’s engine and its bots).
- Rewriting a world’s gameplay. A world’s keys, saves, quests and achievements work after as before.
