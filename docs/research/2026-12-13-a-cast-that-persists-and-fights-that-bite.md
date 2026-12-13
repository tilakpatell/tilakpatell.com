# A cast that persists, and fights that bite

Research on 13 December 2026, before [the living cast’s design](../superpowers/specs/2026-12-13-the-living-cast-design.md). The owner asked for a universe-wide system for AI, characters and dialogue, “similar to nemesis system or rdr2”, with better aliens, and then added that the fights are too easy: “the aimbot as well as the design of the nemeses and spawns are so weird”.

Five questions, each read from primary sources where they are free (the patent’s text, GDC slides, Game AI Pro’s chapters, the libraries’ own repositories and registries on the day) and from press where they are not. What could not be checked is said at the end of each part. The earlier notes this one builds on, and does not repeat: [`2026-10-07-game-ai-npcs.md`](2026-10-07-game-ai-npcs.md) (deciding, perceiving, moving), [`2026-12-05-ambient-population-and-spawning.md`](2026-12-05-ambient-population-and-spawning.md) (who exists), [`2026-12-11-rdr2-enrage-npc-systems.md`](2026-12-11-rdr2-enrage-npc-systems.md) and [`2026-12-11-npc-social-gameplay.md`](2026-12-11-npc-social-gameplay.md) (memory and manners), [`2026-10-24-ship-combat-audit.md`](2026-10-24-ship-combat-audit.md) (29 bugs in the ship’s fight).

## 1. What the site has, and what it lacks

A read of the code on the day (`main` at `b028ed70`):

- **A toolkit exists.** `src/lib/ai/` is about 2,600 lines of pure, tested modules, and thirteen worlds import some of it. The 2026-10-07 design’s “one toolkit under every world’s characters” is half done: each world still has its own brain on top.
- **Nothing is shared above a fight.** There is no site-wide registry of who exists, no record of what happened, no event bus: each system has its own table (`NPCS`, `TROOPS`, `ENEMY_KINDS`, `SPECIES`) and returns its own `events[]`.
- **Memory is two islands.** The surface townsfolk and landing residents save a disposition (`tp-npc-memory-v1`). The map’s fifteen named characters remember for one visit (`npcMemory` in `universe/scene.js`). Hunters, pirates, troopers and creatures remember nothing.
- **A hostile event is a timer and a weighted pick** (`director.js`), a pack enters behind the camera (`hunterRules.js`’s `entryPoint`) and is dropped when it loses you (`LOSE`).
- **Lines are five shapes**: `crews.js`’s tables by key, `galaxy/lines.js`, the towns’ trees, the Death Star’s trees with conditions, Hogwarts’ `say(who, key)`. Voices are recorded by the desktop for any fixed line listed in a `voicelines.js` (`lib/voiced.js`’s `lineId`).
- **Multiplayer syncs players and the packs after them, never the cast**: each browser runs its own characters from shared seeds.
- **The generated universe’s creatures are six unrigged models** with a swim built in code; it has no people of its own.

## 2. Enemies who are someone: the Nemesis system, and its patent

**How Monolith builds an orc** (its engineers to Tom’s Hardware; Hoge’s GDC 2018 talk through press): about thirty *roles*; the role is picked first and a designer’s table maps it to a voice, an animation set and traits; name and look are correlated; only the head and shoulders need to be memorable. Strengths are invulnerabilities and hate triggers, weaknesses are vulnerabilities and fears, and one weakness is never removed. Every meeting appends an event to the orc, and one scorer later picks the best thing to say or do from designer weights (a lost limb outranks having fled). Scars match their cause. A hidden count of meetings raises the chance an orc cheats death. Off-screen, typed events (duel, ambush, betrayal, feast) resolve from relative power and a bias per kind, and are applied when time advances.

**The patent.** US 10,926,179 B2 (Warner Bros.; filed 25 March 2016, granted 23 February 2021, estimated by Google Patents to expire 11 August 2036). Its independent claims (1, 19, 36) share four elements: events between an avatar and a first hostile character from stored parameters; detecting a predefined event involving their interaction; changing a *second* hostile character’s parameters on that detection; outputting an indication of that change. Hierarchy, rank, looks and lines are dependent claims. On the wording, changes confined to the character in the meeting, changes driven by characters’ dealings with each other or a clock, and changes never shown, do not meet all four. Three continuation applications were not read. This is a reading, not legal advice ([the decision](../decisions/2026-12-13-the-cast-changes-only-who-was-there.md)).

**Others who persist.** Watch Dogs: Legion generates citizens from tags, deletes them when far, and *promotes the ones the player notices* to a persistent pool of hundreds, evicting the unengaged. S.T.A.L.K.E.R.’s A-Life keeps everyone as a cheap offline record that moves on a graph and fights by a formula and a die, and tells the player by news. Rain World gives each creature a relationship to every other kind, so the ecosystem fights itself. Caves of Qud picks historical events at random and explains them afterwards from the people’s traits. Monolith’s own postmortem says factions with morale and discipline were cut as too much.

*Not verified:* Hoge’s talk and de Plater’s postmortem first-hand; Rockstar’s internals for RDR2 (no technical source exists; the 2026-12-11 note has what can be known); Rain World’s reputation numbers.

## 3. Lines that know what happened

**Valve’s rule database** (Ruskin, GDC 2012; Left 4 Dead’s 10,000 lines): a query is a flat dictionary of facts merged from the event, the speaker, the speaker’s memory and the world’s. A rule is a list of criteria, all of which must pass. The rule with the *most* criteria wins, ties at random. A response writes facts back with an expiry (a cooldown; said once) and may hand a follow-up concept to whoever is in earshot, evaluated when the first line ends. It is made cheap by turning every criterion into a numeric range and bucketing rules by concept and speaker. Writers worked in a spreadsheet.

**F.E.A.R.** writes two-line exchanges, not solo barks, and picks them *after* the squad has decided, so the line tells the player what the AI is doing; “I need reinforcements!” had no code behind it. **Halo** filters 5,147 lines by priority, context and uniqueness. **Hades** gives lines prerequisites and priorities, plays most once, and falls back to a repeatable pool.

*Not verified:* Hades’ selection order; Firewatch’s link to Ruskin’s work.

## 4. Why the fight is easy

**The measured state** is in [`evidence/living-cast/`](../superpowers/evidence/living-cast/README.md): seeded runs of the fight’s own rules. In short: a pack arrives inside the player’s reach (54 units) and outside its own (16), a fighter has one or two hits in it, the assist does the aiming (a pilot who holds the trigger and never touches the stick wins 40 fights of 40 on Normal), the last of a pack always leaves and is deleted, only bombers and missile boats out-shoot the shields’ regeneration, a nemesis is dice on a timer that was shot down in none of 960 duels, and being shot down costs a repair bill.

**Aim assist is several things, and shipped games scale each by device.** Bullet magnetism bends the shot, never the reticle: Halo CE’s assault rifle is reported at 3° to 5°, and Witchfire, Destiny and Halo keep a little even on a mouse. Friction slows the turn over a target, on a pad or touch only. Rotational assist adds turn to follow a target and, since Call of Duty: Black Ops 7 and Insomniac’s write-up, only *amplifies the player’s own input*: it never moves an idle reticle. The site’s flight guns bend fully inside 8°, two to three times the published cones, the same on every device, and steer the nose with no hand on the stick. When aim is helped, the test moves elsewhere: Star Wars: Squadrons makes it range and power management, Elite makes tracking weapons weaker and jammable.

**Fair but dangerous** (Game AI Pro 3, ch. 33): budget *hits*, not spread. Everyone fires; only a token holder’s shot can land; the wait before the next landing is a base (0.5 s in the chapter) times multipliers for what the player is doing (in cover ×2, charging ×0.5), which gave 2 s crouched in cover and 0.19 s charging in its worked cases. Misses are aimed where the player sees them. The Last of Us added a role that is always shooting because without it a rushing player went untouched. Doom’s demons miss more the faster the player moves, hold tokens per attack type, and steal them from worse-placed friends. Left 4 Dead’s director relaxes for 30 to 45 s after a peak, and exempts bosses.

**Difficulty changes behaviour.** Halo 3 varies, by level, how fast accuracy settles, projectile speed, burst separation, new-target delay, grenade chance, the chance of a higher rank and how aggressive squads are (Microsoft’s modding documents). Doom and Kingdoms of Amalur scale token counts and attack capacities. Griesemer: a change under ten percent is not noticed.

**Encounters with a cause.** Helldivers 2’s patrols spawn out of sight, walk a line that crosses the player toward an outpost, and despawn far off (community-tested); its reinforcements need a visible caller and come one call at a time. The Last of Us shares a last known position and never updates it unseen. Alien: Isolation’s director tells the creature an area, never the place.

*Not verified:* the Halo CE angles (a search snippet); Apex’s values; Resident Evil 4’s rank table; Helldivers 2’s figures on the current patch; no usable source for Battlefront II’s starfighter assist, Ace Combat, Freelancer or TIE Fighter.

## 5. Libraries: none taken

Checked on the day from each repository’s last commit, the npm registry and a bundle made with esbuild:

| library | state | size (min / gzip) | verdict |
| --- | --- | --- | --- |
| Yuka | last commit January 2023 | 121 / 32 KB; a state machine alone still 55 / 15 KB | not taken: it does not tree-shake, carries its own maths and wants its own loop; `lib/ai` already has its ideas |
| mistreevous | active | 48 / 10 KB | not taken: allocates every tick; `tree.js` is 109 lines |
| behavior3, behaviortree, behavior3js | active, stale, dead | 85, 13, 22 KB | not taken |
| inkjs | active | 128 / 32 KB runtime | not taken: lines here are barks and callbacks, not branching scenes; revisit for an authored scene |
| yarn-bound | stale, Yarn 2 only | 49 / 12 KB | not taken |
| navcat | active, pre-1.0 | 45 / 15 KB query, 72 / 22 KB with crowd | not taken now; the candidate if a walkable world outgrows circles and boxes (pure TypeScript, runs in a worker, navmesh made at build) |
| recast-navigation-js | active | 748 / 223 KB | not taken at runtime |

No maintained JavaScript rule database, nemesis ledger or off-screen simulation exists; each is a port of a few hundred lines. What to read while porting: Ruskin’s slides and DanielOaks/UnityResponseSystem (`RSManager.cs`, `RSCriterion.cs`, CC0) for the matcher; ardakalper/nemesis (`Rivalry.cs`, `Model.cs`, MIT) and jeiel85/shadow-of-mordor-2d (`NemesisTypes.ts`) for a ledger’s shape; eurusik/alife-sdk (`OfflineCombatResolver.ts`) and xray-forge/stalker-xrf-engine (`SimulationManager.ts`) for the offline tick; mewo2/naming-language (`language.js`, MIT) for a people’s names; apoch/curvature (`ResponseCurve.cs`) for more curves. Read for the idea; the site’s code is its own, as with the enRAGE reference before.

*Not verified:* licences stated only in a README (UnityResponseSystem, shadow-of-mordor-2d); open-issue counts beyond five repositories.

## 6. Aliens worth meeting: models

**Meshy** (its API documents, fetched on the day; the key is the owner’s, in the environment): text or image to 3D in one call; game-mesh models `meshy-t2.5` (100 to 30,000 triangles); `pose_mode` for an A or T pose (writing “T-pose” in the prompt is not enough); rigging for bipeds *and four-legged animals* (`animation_type: quadruped`), a rig check for a credit that says `biped`, `quadruped` or `other`; an animation library, 3 credits a clip. A textured game-mesh creature, rigged, with five clips is about 35 credits. Anything that is not two- or four-legged has no rig. `meshy-7` retires as a generation model on 31 December 2026 and the `mode` parameter on 15 March 2027: the site’s scripts should be checked for both.

**Others.** Tripo rigs six legs, eight, serpents, swimmers and birds, with one preset walk each. TRELLIS.2 (the site’s `scripts/gen3d`) makes meshes with no rig; SkinTokens (MIT) and Puppeteer (Apache-2.0) are open models that rig any mesh and are worth a spike on the desktop. Hunyuan3D’s and HY-Motion’s licences exclude the EU, the UK and South Korea.

**Packs** (CC0 unless said): Quaternius’ Ultimate Monsters (50, animated), Cute Animated Monsters (21), Sci-Fi Essentials and Ultimate Space Kit (animated robots and enemies), Animated Mech Pack; KayKit’s Mystery Series 4 to 6 (robots, a combat mech, a monstrosity; paid, CC0). Quaternius’ Bestiary is its own licence, not CC0. Synty and Mixamo forbid handing out their files, and a static site hands out every file, so neither is used.

**One model, many people.** Shadow of Mordor assembles orcs from modular heads, bodies and armour and adds scars from history; No Man’s Sky swaps part sets on shared rigs. In three.js: one skeleton shared by the body and its armour pieces, pieces shown or hidden, bones scaled for build, a limb’s bone collapsed under a cap, a tint through an ID-mask texture, scars as channels of one mask atlas. Past thirty to sixty skinned figures a tablet needs the bone-texture instancing `lib/three/crowd.js` already does.

*Not verified:* whether `pose_mode` works with `meshy-t2.5`; Tripo’s free-plan licence; polygon counts of the packs; the size estimates.

## What the site takes

1. **A persistent record of each person met, with an append-only log**, promoted on notice and capped (Legion’s census, Monolith’s events). `ledger.js`.
2. **A person from a seed, role first**, with one weakness that never goes. `persona.js`.
3. **One scorer for what matters most**, read by the line, the look and the next meeting. `story.js`.
4. **Ruskin’s matcher**, with the old tables read as rules with no criteria. `lines.js`.
5. **A bounded off-screen tick and its news**, driven by the clock and by people’s dealings with each other, never by the player’s meeting with someone else. `offline.js`.
6. **Encounters with a cause, an origin, a destination and an ending that is written down**; a caller who can be stopped. `encounter.js`.
7. **Aim assist by device that only amplifies the hand**, a hit budget in place of spread, a director that relaxes after a peak instead of sparing the hurt, difficulty that changes behaviour, a death that costs. `pressure.js` and lane B.
8. **Peoples of the generated universe’s own**, a body plan each, the individuals drawn from a description. Lane D.
9. **Identity from the seed for everyone, memory in each pilot’s browser** ([the decision](../decisions/2026-12-13-the-cast-is-seeded-for-all-and-remembered-by-each.md)).

Not taken: a rank ladder and a hierarchy screen (the patent, and Monolith’s own cut); a planner (the 2026-10-07 note’s reason holds); any dependency; a language model at runtime.

## Sources

- US 10,926,179 B2: <https://patents.google.com/patent/US10926179B2/en>
- Ruskin, “AI-driven Dynamic Dialog through Fuzzy Pattern Matching” (GDC 2012): <https://cdn.fastly.steamstatic.com/apps/valve/2012/GDC2012_Ruskin_Elan_DynamicDialog.pdf>
- Monolith’s engineers on the Nemesis system: <https://www.tomshardware.com/news/nemesis-system-shadow-of-war,35988.html>; Roberts on Shadow of War: <https://www.gamedeveloper.com/design/upgrading-the-nemesis-system-for-i-middle-earth-shadow-of-war-i->
- Watch Dogs: Legion’s simulation: <https://www.gamedeveloper.com/design/how-watch-dogs-legion-s-play-as-anyone-simulation-works>
- S.T.A.L.K.E.R.’s A-Life (Iassenev): <https://www.gamedeveloper.com/game-platforms/interview-inside-the-ai-of-i-s-t-a-l-k-e-r-i->
- Rain World: <https://www.gamedeveloper.com/design/crafting-the-complex-chaotic-ecosystem-of-i-rain-world-i->
- Caves of Qud’s histories: <https://pcgworkshop.com/archive/grinblat2017subverting.pdf>
- Orkin, “Combat Dialogue in F.E.A.R.”: <http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter02_Combat_Dialogue_in_FEAR_The_Illusion_of_Communication.pdf>
- “Using Your Combat AI Accuracy to Balance Difficulty”, Game AI Pro 3 ch. 33: <http://www.gameaipro.com/GameAIPro3/GameAIPro3_Chapter33_Using_Your_Combat_AI_Accuracy_to_Balance_Difficulty.pdf>
- McIntosh, “Human Enemy AI in The Last of Us”: <http://www.gameaipro.com/GameAIPro2/GameAIPro2_Chapter34_Human_Enemy_AI_in_The_Last_of_Us.pdf>
- Dawe, “Beyond the Kung-Fu Circle”: <http://www.gameaipro.com/GameAIPro/GameAIPro_Chapter28_Beyond_the_Kung-Fu_Circle_A_Flexible_System_for_Managing_NPC_Attacks.pdf>
- Booth, “The AI Systems of Left 4 Dead”: <https://cdn.fastly.steamstatic.com/apps/valve/2009/ai_systems_of_l4d_mike_booth.pdf>
- Halo 3’s difficulty levels: <https://learn.microsoft.com/en-us/halo-master-chief-collection/h3/ai/difficultylevels>
- Witchfire’s aim assist: <https://www.theastronauts.com/2019/02/witchfire-aim-assist>; Insomniac’s (Weihs): <https://gdcvault.com/play/1017942/Techniques-for-Building-Aim-Assist>
- Thompson on Doom (2016) and Alien: Isolation: <https://www.gamedeveloper.com/design/cyber-demons-the-ai-of-doom-2016->, <https://www.gamedeveloper.com/design/the-perfect-organism-the-ai-of-alien-isolation>
- Helldivers 2’s spawn mechanics (community, archived): <https://helldivers.wiki.gg/wiki/Spawn_Mechanics/Archive>
- Meshy’s API: <https://docs.meshy.ai/en/api>; Tripo’s: <https://developers.tripo3d.com/en/models/rig>
- Quaternius: <https://quaternius.com>; KayKit: <https://kaylousberg.itch.io>
- The libraries: <https://github.com/Mugen87/yuka>, <https://github.com/nikkorn/mistreevous>, <https://github.com/y-lohse/inkjs>, <https://github.com/isaac-mason/navcat>, <https://github.com/DanielOaks/UnityResponseSystem>, <https://github.com/ardakalper/nemesis>, <https://github.com/eurusik/alife-sdk>, <https://github.com/mewo2/naming-language>
