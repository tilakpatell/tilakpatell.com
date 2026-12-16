# A Star Destroyer against X-wings: how to make the big slow ship fun against small fast ones

Research report, 2026-12-16. Builds on `ships-in-other-games.md` §4 (capital-ship mechanics: subsystems, arcs, shields, breakup), which this does not repeat.
Marks: **[P]** primary (developer, official wiki or manual, patch notes), **[S]** second-hand (fan wiki, guide, review, forum), **[I]** my inference, **[U]** I could not open the page; claim from a search snippet only.

---

## 1. The answer, in one paragraph

Every shipped game that makes a big ship fight small ones does the same thing: **the big ship does not aim at fighters; it chooses, and something faster does the aiming.** EVE makes the rule explicit (big turrets cannot track small, fast, close targets; you web them, paint them, or send drones) [P]; World of Warships, X4 and Elite give the player automatic anti-air with a *player-chosen priority* (a side, a class of target, one marked target) [P]; Homeworld, Empire at War and Battlefleet Gothic hand the job to escorts, flak frigates and fighters of your own [S]; Star Trek: Bridge Crew's tactical seat has "no aiming, just a simple lock on" [S]. This site's numbers show why its gun seat frustrates: a heavy bolt at 600 m/s takes 1.5 s to cross 900 m, while an X-wing orbiting at 110–220 m/s on a curve drifts about 34 m off any straight-line lead in that time, four times its 8 m hit sphere, so **even a perfect lead pip cannot make the heavy gun hit a turning fighter** [I, from `src/lib/capital/batteries.js`, `bolts.js` and `foeLine.js`]. The point-defence bolt (1,800 m/s, 0.5 s) drifts about 4 m: it hits. So the best answer for this site is: **(1) make fighters readable, (2) let point defence do the shooting while the player directs it (a stance and a "mark" that paints one fighter for every battery), (3) give the gun seat a quad-laser/flak mode with proximity bursts and a lead pip instead of the heavy gun, and (4) make the launched squadron the real fighter-killer, ordered from the hangar station.** Heavy guns and the broadside stay for ships, which is the counterplay fighters need and the power fantasy the Star Destroyer is for.

---

## 2. Games: what the big ship does about small ones

| Game | Mechanic | What the player does | Feedback | Reception | Source |
|---|---|---|---|---|---|
| **EVE Online** | Hit chance = 0.5^[(ω·40 000 / (tracking·signature))² + (max(0, d−optimal)/falloff)²]. Big guns track slowly; small, fast, close targets "fly under the guns". Webs cut speed 50–60 %, target painters raise signature; "halving angular velocity, doubling tracking, and doubling signature have the same effect". Drones and smartbombs answer orbiting frigates. | Picks guns, range, web or paint, launches drones; never aims by hand | Hit quality text (grazes, wrecking shots), angular velocity readout in the overview | Deep but numeric; the rule is admired as a clear counterplay system (forum consensus) | [P] https://wiki.eveuniversity.org/Turret_mechanics ; forum calc: painter 25→52 %, web 25→74 % at 12 km [S] https://forums.eveonline.com/t/web-painter-or-computer/180442 |
| **World of Warships** | AA in three auras (short, medium, long); continuous damage inside; long-range guns place **flak bursts predicted from the squadron's speed and course** which skilled pilots dodge; **AA Defense Priority** key (~ / O): instant 3.5–5 % of the squadron's HP, then a ramp to 135–150 % continuous damage for 10–15 s, cooldown 5–15 s. Too early does nothing, too late lets them escape. | One key at the right moment, plus steering | Black flak puffs in the world; squadron HP bar | Players use the key "as a quick pop-shot"; it redistributes rather than adds damage [S] | [P] https://wiki.worldofwarships.com/Ship:Anti-Aircraft_Fire ; [S] https://devtrackers.gg/world-of-warships/p/0939a7fd-st-priority-air-defense-sector |
| **War Thunder naval** | AI gunners fire AA automatically; player can assign a target | Mark targets, or let AI pick | Lock indicator | Recurrent complaints both ways: AI ignores the marked target, or is so accurate planes cannot fight it | [S] https://forum.warthunder.com/t/naval-aa-gunners-dont-target-who-i-want-them-to/116055 ; https://forum.warthunder.com/t/a-compendium-of-naval-issues-fixes-and-pet-peeves-discussion/161219 |
| **X4: Foundations** | Turret rules of engagement per turret or group: Attack Enemies, Target Target, Defend Ship, Missile Defence, and (turret behaviour page) Attack Fighters (S/M only) vs Attack Capital Ships (L/XL, stations) | Sets each group's role; flies the ship | — | Works, but captains still fly into station guns; "most destroyers don't have enough turret groups" for fighters and missiles both [S] | [P] https://wiki.egosoft.com/X4%20Foundations%20Wiki/Manual%20and%20Guides/X4%3A%20Foundations%20Manual/Combat%20And%20Weapons/ ; Attack Fighters wording [S, search snippet of the Egosoft turret page] |
| **Elite Dangerous** | Fixed / gimballed / turreted mounts; turret modes Forward Fire, **Target Only** (turrets track the selected target, pilot presses fire), Fire at Will; point defence auto-fires at missiles only. Ship-launched fighter with NPC crew: Defend (default), Engage at Will, Focus my target, Hold fire, Follow, Hold position | Selects a target, turrets track it; orders the fighter crew | Target panel | Player-gunned turrets in multicrew "almost always work worse in player control than under their default control" [S]; turrets trade damage for hit rate | [S] https://forums.frontier.co.uk/threads/turret-modes-and-manual-control.439058 ; [S] https://forums.frontier.co.uk/threads/defend-vs-engage-at-will-npc-crew-targeting-decisions.564450 ; [S] https://forums.frontier.co.uk/threads/please-rework-the-gunner-role.622392 |
| **Star Citizen** | Crewed turrets, remote turrets with manual gimbal / auto gimbal (precision) / fixed; Polaris PDCs auto-engage locked missiles; AI turret "blades" | Mans a seat, or fits AI | — | Players call auto-gimbal "completely useless in its current form"; multicrew PvP described as weak; precision targeting "ongoing work" | [S] https://robertsspaceindustries.com/spectrum/community/SC/forum/4/thread/3-23-and-the-sad-state-of-multi-crew-pvp-combat ; [S] https://starcitizen.tools/PDT ; [U] Comm-Link Nov 2024 https://robertsspaceindustries.com/spectrum/community/SC/forum/3/thread/star-citizen-comms-dive-november-8-2024 |
| **Star Wars: Squadrons** | Capitals covered in AI turrets; a **targeting-system subsystem sets turret accuracy**; shield generators, power; frigates and flagship in a tug-of-war | Player is never the capital; fighters kill turrets and subsystems, shoot down missiles | Threat icon over danger zones | Turrets "take you down really fast"; forum thread "capital ship turrets are dirty cheaters" | [S] https://www.ginx.tv/en/how-to-destroy-squadrons-capital-ships-system-locations-weak-spots-strategies-and-tips-and-tricks ; [S] https://forums.ea.com/discussions/star-wars-games-discussion-en/captial-ships-turrets-are-dirty-cheaters/10627146 ; EA's own tips page redirected and I could not open it [U] |
| **Battlefront II (2017) Starfighter Assault** | Capital ship with objectives that open a weak point; dozens of small auto-turrets that stop firing once their system is destroyed | Player is a fighter; capitals are terrain with teeth | — | — | [S] https://strategywiki.org/wiki/Star_Wars:_Battlefront_II/Vehicles ; https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/StarWarsBattlefrontII2017 |
| **Battlefront II (2005)** | Exterior auto-turrets run from the control room; players may man internal turrets | Defend the control room to keep the auto-turrets | — | — | [S] https://strategywiki.org/wiki/Star_Wars:_Battlefront_II/Vehicles |
| **Empire at War** | Anti-fighter hulls: Tartan cruiser, Corellian corvette with light AA lasers shred fighters; bombers trouble them in numbers | Builds the right escort, right-clicks | — | Clear rock-paper-scissors; "TIE fighters are very easily destroyed by corellian corvettes" | [S] https://www.gamepressure.com/starwarsempireatwar/space-combat/z732b ; https://steamcommunity.com/app/32470/discussions/0/2568689796938304514 |
| **Homeworld 2** | Counters chart: interceptors are countered by interceptors, gunships, flak frigates; flak frigates weak alone, small firing radius strike craft can pass through | Composes the fleet, gives orders | — | Players note flak can be dodged by attack passes in and out of range | [S] https://www.gamespot.com/articles/homeworld-2-walkthrough/1100-6075729/ ; https://well-of-souls.com/homeworld/hw2/assault_frigate.htm |
| **Battlefleet Gothic (tabletop; Armada video game follows it)** | Ship's **Turrets** value rolls against each wave of attack craft; turrets fire at torpedoes *or* attack craft in a turn, not both; your fighters intercept enemy ordnance | Chooses what turrets defend; launches fighters as a screen | — | — | [S] https://jodrell.github.io/bfg/the-ordnance-phase ; video game "attack focus" [S] https://www.pcgamer.com/blasting-gunboats-with-nova-cannons-in-the-battlefleet-gothic-armada-beta/ |
| **Battlestar Galactica Deadlock** | Flak field: an area barrage round the ship against raiders and torpedoes; can hurt your own fighters; covers one side | Toggles flak, times its own fighters' launch | Visible barrage sphere | Mixed: flak can let torpedo swarms through; friendly flak complaints | [S] https://steamcommunity.com/app/544610/discussions/0/1770385542770748048 ; https://www.tvtropes.org/pmwiki/pmwiki.php/VideoGame/BattlestarGalacticaDeadlock |
| **FreeSpace 2** | Capitals carry beams and **flak** turrets (area detonation); FS1 point-defence "FighterKiller" laser was "hardly of any use by FreeSpace 2" | Player is the fighter; kills flak and beam turrets as subsystems | Flak bursts in the world | Flak is the iconic anti-fighter threat | [S] https://en.wikipedia.org/wiki/Freespace_2 ; https://wiki.hard-light.net/index.php/FighterKiller ; Hard-Light flak page returned 403 [U] |
| **FTL** | Defence drones (Mk I missiles; Mk II also lasers and ions) | Spends power and a drone part | Visible interceptions | "Often considered the most useful drone type" | [S] https://ftl.fandom.com/wiki/Drone_Control |
| **Star Trek: Bridge Crew** | Tactical seat: "There's no aiming, just a simple lock on"; phasers need the helm to keep the target in arc | Locks, fires, toggles shields, talks | Console | Easy to learn; plain button-pressing "not so satisfying"; fun comes from teamwork | [S] https://www.pcgamer.com/star-trek-bridge-crew-thrives-on-the-cohesion-or-chaos-of-teamwork/ |
| **Fractured Space** | Capital-ship MOBA; a point-defence ability makes the hull's many turrets shoot down fighters and missiles | Presses an ability | — | Slowness praised as "slower, more meaningful" | [S] https://mmohuts.com/review/fractured-space ; https://www.pcgamer.com/fractured-space-review/ |
| **Dreadnought** | Slow capital ships; reviews call it chess-like; tactical cruiser with EMP and repair | Abilities and positioning | — | PC Gamer 68, Destructoid 7.5; nothing found on point defence | [S] https://pcgamer.com/dreadnought-review ; https://www.destructoid.com/reviews/review-dreadnought/ |
| **Everspace 2** | Gunship ultimate: automated turret 20 s; Vindicator drones; Anti-Missile and Webber drones | Triggers a device | — | One turret variant reported missing fighters and drones | [S] https://everspace.fandom.com/wiki/Gunship_(ES2) ; https://everspace.fandom.com/wiki/Vindicator |
| **Nebulous: Fleet Command** | Point-defence controller with fast-lock (fire control locks on cone entry) and kill-aware retargeting; carriers and strike craft added Jan 2025 | Fits and positions; PD is automatic | — | Realism niche; well-reviewed | [P patch notes] https://steamdb.info/patchnotes/9351988 ; https://www.pcgamer.com/games/spacefleet-fight-sim-nebulous-gets-carriers-in-big-new-update |
| **Sea of Thieves** | Cannons with real arcs, no trajectory line; players use the cannon's rings as reference | Leads and elevates by hand | Splash, hit sounds | Skill-based by design; community claims Rare avoids overlays (not a Rare quote) | [S] https://seaofthieves.wiki.gg/wiki/Cannon ; https://www.seaofthieves.com/community/forums/post/1407877 |
| **Assassin's Creed IV: Black Flag** | Broadside by side; elevated, arced aiming added for forts | Turns the ship, holds aim, fires | Drawn aim zone | Naval play widely liked; no design talk found on the arc indicator | [S] https://gamesbeat.com/assassins-creed-iv-features-ship-combat-and-a-new-pirate-character-to-go-with-it-interview/2 ; Ubisoft 2026 Resynced deep dive [U] https://news.ubisoft.com/en-gb/article/2ld4JIABg5aOvoiUlJlUWF/assassins-creed-black-flag-resynced---deep-dive-into-the-naval-gameplay |
| **Call of Duty: Mobile** (touch reference) | **Simple mode fires automatically when the crosshair is on an enemy**, with an auto-fire range limit | Only moves the view | — | "Totally viable for any casual to good player"; advanced mode for competitive | [P] https://blog.activision.com/call-of-duty/2019-10/Getting-a-Grip-on-the-Call-of-Duty-Mobile-Controls ; [S] https://www.pocketgamer.com/call-of-duty-mobile/call-of-duty-mobile-cheats-tips-best-control-schem |

What the table says [I]: no game asks the capital-ship player to hand-aim a slow heavy gun at a fighter. Where a human mans a turret against fighters (Star Citizen, Elite multicrew) players report it plays worse than the AI. Where the big ship is fun against small ones, the player **decides** (sector, mark, stance, timing, escorts) and **sees** the result (flak puffs, fighters dying in a marked zone).

---

## 3. Solution families compared

Ratings are my judgement [I] from the evidence above.

| Family | Shipped in | How it plays | Fun | Readability | Build cost here | Risk | Keys & mouse | Touch |
|---|---|---|---|---|---|---|---|---|
| **Directed automatic point defence** (stance, sector, priority) | WoWS, X4, Elite, Fractured Space | PD shoots; player picks side, class, or a burst window | High when the choice is timed (WoWS) | High if tracers and puffs show it | Low: `shipFire` already fires PD on the nearest fighter | Too automatic: nothing to do (War Thunder complaints) | Good | Excellent |
| **Flak / proximity burst** | FS2, WoWS, BSG Deadlock, Homeworld | Shots detonate near a fighter; rough lead is enough | High: big visible puffs, generous | High | Medium: proximity fuse in `battle.js`, burst VFX | Too strong (no counterplay) unless bursts are dodgeable and visible | Good | Good with assist |
| **Aim assist, lead pip, magnetism** | Halo, Resistance 3, CoD Mobile | Reticle slows over target, shots bend a little | Medium: feels like skill | High | Low: `leadOn` exists | Aimbot feel on mouse (Marathon backlash) | Light only | Essential |
| **Mark / paint / lock** | Elite Target Only, EVE painter, Bridge Crew, War Thunder | Hold the reticle on a fighter ~1 s; every battery in arc focuses it | High: a decision with a visible payoff | High | Low–medium | Too strong if instant; must cost time or a cooldown | Good | Excellent (tap) |
| **Gunner seat, zoomed and stabilised** | Star Citizen, Elite, BF 2005 | Player hand-aims a fast turret | High for some, frustrating at range | Needs zoom | Medium: seat exists, add zoom and a fast gun | Too fiddly (Elite, SC reports) | Good | Poor without assist |
| **Hold / slow the target** (tractor, ion, web) | EVE webs, Everspace Webber drone | Lock one fighter, it slows, then it dies | High as a finisher | High | Low: `attacks.js` has a tractor hold | Too strong on cooldown spam | Good | Good |
| **Own fighters as the anti-fighter weapon** | Homeworld, EaW, BFG, Elite SLF, Nebulous | Launch squadron, give orders (defend, engage, focus) | High: commander fantasy | Medium | Medium: launch exists; add orders and AI focus | Weak AI feels useless; strong AI makes the player a spectator | Good | Good |
| **Time dilation / tactical pause** | FTL, FFXV wait mode, VATS | Slow time to choose | Medium in action game | High | Medium–high in a shared sim clock | Breaks pace; fine as an accessibility option | — | Helpful |
| **Threat display and audio** | Squadrons threat icons, WoWS | Know where fighters are | Enabler | Very high | Low–medium | None if not cluttered | — | — |
| **Predictable attack runs** | FS2, BF2017, Squadrons (bombers must close) | Fighters commit to runs the player can read and punish | High: rhythm | High | Medium: fighter AI change in `battle.js` | Too scripted | — | — |
| **Time-to-kill matched to weapon** | EVE (signature), WoWS (HP %) | PD kills in 1–2 s of focus; heavy gun one-shots if it ever hits | Enabler | — | Low (numbers) | Balance churn | — | — |

Combinations shipped together: WoWS = automatic auras + flak + timed priority; Elite = target lock + turret tracking + own fighter with orders; EVE = tracking rule + web + painter + drones; Homeworld/EaW = escorts + fleet composition; Squadrons = AI turrets + subsystem that changes their accuracy.

---

## 4. Recommended design for this site, in layers (smallest first)

Starting numbers are **starting guesses [I]** to tune in playtest. Site facts are from `src/lib/capital/batteries.js` (heavy 600 m/s, 4 s reload; point defence 1,800 m/s, 0.15 s, damage 2; ion 700 m/s), `src/runtime/imperial/capital/foeLine.js` (fighter hit sphere max(6 m, 0.6 × length) ≈ 8 m for a 13.4 m X-wing; orbit 700–1,060 m at 0.16–0.21 rad/s, so 110–220 m/s), `capital/gunnery.js` (gunner slew 0.6 rad/s, MARK 0.35) and `capital/batteryRules.js` (`leadOn`).

### Layer 1: see them (fixes "specks in a bracket")
- **Brackets that hold a size**: min 28 CSS px at 1080p, scaled by devicePixelRatio, so ~56 device px at 3840 wide; a fighter's silhouette never draws under 6 device px (a glint sprite/impostor at the true position).
- **Off-screen arrows** at the screen edge for every fighter inside 3 km, coloured by threat (red: on an attack run at you; amber: orbiting; grey: engaged by your squadron).
- **A threat ring** (radar disc) at the bottom of the gun view: the ship as a dagger, fighters as dots, the batteries' arcs as wedges lit when they bear.
- **Audio**: an inbound-run warble per run, panned to its bearing; distinct PD rattle.
- **Bolts that light**: PD tracers every third bolt, longer (40 m) and brighter; each hit a spark and a short point light from a pool of 4. A kill: a puff with debris, 1 s.
- Cost: small, all HUD and `fightDraw.js`. Fixes most of "I can't see what I'm shooting".

### Layer 2: point defence the player directs (fixes most of "I can't hit them")
- Point defence already fires itself on the nearest fighter. Add a **stance** from the command or gunnery station: *Close defence* (default, nearest), *Screen the bay*, *Port / Starboard priority* (WoWS sector: +50 % PD rate that side, −50 % the other), *Hold fire* (for when your squadron is close).
- **Mark** (paint): hold the reticle within 2° of a fighter for 0.6 s (desktop: right mouse or T; touch: tap the bracket) → it is marked for 12 s; every PD and ion battery in arc focuses it; hit chance applied to it ×1.5 (EVE painter). Cooldown 4 s. One marked fighter at a time.
- **Priority burst** (WoWS key): Q / a touch button. For 8 s, PD rate ×2 within 2 km; cooldown 25 s; costs PD heat. Too early wastes it: a real decision.
- HUD: the marked fighter's bracket turns solid with a countdown arc; batteries that bear on it tick in the threat ring.
- Time to kill: a marked fighter under full PD focus dies in 2–4 s; unmarked PD alone takes 8–15 s, so marking matters.

### Layer 3: the gunner seat gets the right gun
- In the gun seat, cycling batteries (`nextBattery`) should reach a **quad-laser / point-defence mount** and offer it first when fighters are the threat. The heavy gun stays for ships (its 1.5 s flight is physics the player can see why it fails).
- **Zoom** on hold (right mouse / pinch): 1×, 3×, 6×; stabilised against the hull's turn.
- **Lead pip** from `leadOn`, drawn with a small circle whose radius is the bolt's expected miss for a turning target (it shrinks as the fighter flies straighter): teaches why straight runs are when to fire.
- **Flak mode** (toggle F): slower rate (1 burst / 0.5 s), each bolt detonates at the lead point's range, **burst radius 30 m** (≈ 4 × the hit sphere), damage falling to zero at the edge. Rough aim works; precise aim with the pip still wins (direct hits do double).
- **Magnetism, input-aware**: mouse: none or 0.5° bullet bend inside the pip; controller: friction 40 % within 1.5°; touch: auto-fire when the reticle is within 2° of a bracketed fighter (CoD Mobile Simple mode), drag to steer.
- Hit marker: a 120 ms tick and click on each hit; kill: a larger cross, a deeper report, the bracket bursting, and a +1 tally by the threat ring. No camera shake on the hull's own fire beyond a 2 px kick (a 1.6 km ship does not jolt; reduced motion: none).

### Layer 4: the squadron is the anti-fighter weapon
- From the hangar station (and a radial on the gun seat): **Launch**, then orders **Screen the ship** (stay within 1.5 km, engage what comes in), **Engage marked** (go after the painted fighter), **Hunt** (free), **Return to bay**. These are Elite's SLF orders and Homeworld's escort role.
- Their kills feed the same tally and voice line ("Splash one, Commander").
- Tune: 6 TIEs trade roughly even with 6 X-wings without help; with PD support and marks, the ship's side wins: the player's choices tip it.

### Layer 5: hold, and make runs readable
- The tractor hold in `attacks.js` works on a marked fighter within 1.5 km: it slows to 20 % for 4 s; cooldown 30 s (EVE web).
- Fighter AI: X-wings make **attack runs** (approach 3 km → run in on a hardpoint or the bridge → break) rather than circling at constant rate; a run is announced (audio + red arrow) 4 s before it reaches PD range. On a run, a fighter flies straight for 3–5 s: the moment the lead pip is honest and the flak is deadly. Between runs it orbits out of range. Counterplay for the fighter pilot: jink before the run, kill PD mounts, come from the side whose stance is weak.
- Optional accessibility: **battle focus** (hold Shift / a touch button) slows the sim to 40 % for 3 s, cooldown 20 s; default on with "Reduced precision" in settings, off otherwise.

### Controls summary

| Action | Desktop | Tablet |
|---|---|---|
| Aim gun | mouse | drag the right half |
| Fire | left mouse | auto-fire in assist cone, or the fire button |
| Zoom | hold right mouse / wheel | pinch, or the zoom button |
| Mark | T, or hold reticle 0.6 s | tap a bracket (target ≥ 44 pt) |
| Flak / direct | F | toggle button |
| PD priority burst | Q | button |
| PD stance | 1–4 at the station / radial on Tab | radial on a long-press |
| Squadron orders | G radial | squadron button → radial |
| Tractor hold | R | button, enabled while a mark is held |

Touch targets at least 44 × 44 pt (Apple's design tips, search snippet [U] https://developer.apple.com/design/tips).

---

## 5. How to test that it is fun

A 10-minute script on desktop and on a tablet: one Star Destroyer against 2 waves of 6 X-wings, the player at the gun seat, then at command. Log from the fight (all already events in `battle.js`; add counters):

| Measure | Target (starting guess [I]) | Why |
|---|---|---|
| Time to first fighter kill by the player's own action (gun, mark, burst, order) | under 45 s; under 60 s on touch | the first success must come before the frustration |
| Player's gun-seat hit rate on fighters, quad-laser direct | 15–30 % | low enough to feel earned, high enough not to quit |
| Flak bursts that damage a fighter | 30–50 % | |
| Share of kills: player gun / marked PD / unmarked PD / squadron | no source above 50 %; player-caused (gun + mark + squadron ordered) over 60 % | the player must feel they caused the kills, not watched them |
| Marks per minute; priority bursts per engagement | ≥ 2 / min; ≥ 1 per run | the tools get used, i.e. they are found and worth it |
| Bursts wasted (no fighter in range) | under 25 % | the timing decision is readable |
| Runs on the ship that reach a hardpoint | 30–60 % | fighters stay a threat: counterplay alive |
| Hull lost per wave | 5–15 % | stakes without a death spiral |
| Squadron orders per session | ≥ 2 | the commander layer is discovered |
| Post-play: "I could see where fighters were" / "I felt in control" / "It felt like a Star Destroyer" (1–5) | ≥ 4 each | readability, agency, fantasy |
| Touch players vs desktop: time to first kill, kills per minute | within 25 % of desktop | the device rule |

Run with 5+ players new to the ship. Watch for: holding fire with nothing to do (too automatic), fighting the reticle (too fiddly), ending waves in under 30 s (too strong).

---

## 6. What "fun" means here, from design writing

- **Interesting decisions** (Sid Meier, GDC 2012): good decisions are trade-offs, situational, give enough information and express style [S summary of the talk] https://gamedeveloper.com/design/gdc-2012-sid-meier-on-how-to-see-games-as-sets-of-interesting-decisions ; video [U] https://gdcvault.com/play/1015756/Interesting . The stance, the mark, the burst's timing and the squadron's order are those decisions; hand-aiming a 4 s gun at a speck is not one.
- **Aim assist is designed, not a cheat**: magnetism, centering, friction as one system (Insomniac, GDC 2013, overview only, talk behind login) [P overview] https://gdcvault.com/play/1017942/Techniques-for-Building-Aim-Assist ; Halo's magnetism is controller-only, auto-aim engages inside a "red reticle range" [S] https://www.halopedia.org/Aim_assist . Strong assist on mouse is resented (Marathon alpha) [S] https://www.pcgamer.com/games/fps/marathon-alpha-players-surprised-by-heavy-aim-assist-on-mouse-and-keyboard-and-shroud-really-hates-it-pc-players-would-rather-improve-their-mechanics-than-have-an-assist .
- **Feel**: small feedback tweaks make a shooter (Nijman, "The Art of Screenshake") [S] https://gamedeveloper.com/design/vlambeer-co-founder-shares-advice-on-building-better-action-games . On a 1.6 km ship the feedback belongs on the target (puff, debris, tally) more than on the camera [I].
- **Power fantasy and counterplay** [I, no single source found]: the Star Destroyer's fantasy is command and inevitability (Dreadnought reviews call slow ships "chess"-like; Fractured Space's "slower, more meaningful"). Counterplay keeps fighters fun for the other side and the fight tense: EVE's tracking rule and WoWS's dodgeable flak are the clearest examples.
- **Accessibility**: don't make precise timing essential; offer alternatives such as pause or wait modes [P] https://gameaccessibilityguidelines.com/do-not-make-precise-timing-essential-to-gameplay-offer-alternatives-actions-that-can-be-carried-out-while-paused-or-a-skip-mechanism/ ; include assist modes such as auto-aim [P] https://gameaccessibilityguidelines.com/ ; Xbox guideline 107 on input and toggles [P] https://learn.microsoft.com/en-us/gaming/accessibility/xbox-accessibility-guidelines/107 .

---

## 7. What I could not verify

- EA's Squadrons capital-ship tips page redirected to the game's home page; Squadrons turret details are from guides [S].
- Hard-Light wiki flak page returned 403; FreeSpace 2 flak mechanics (fuse, radius) not verified.
- StrategyWiki Squadrons page returned 403.
- No primary source on Battlefront II (2017) capital-ship turret behaviour; EA's mode page says nothing about it.
- No developer talk found on Black Flag's broadside indicator, Sea of Thieves' no-arc choice, BSG Deadlock's flak design, or Dreadnought's anti-fighter play.
- Star Citizen: current gimbal and PDC behaviour only from forum posts and a Comm-Link I did not open.
- X4 "Attack Fighters" wording from a search summary of the Egosoft turret page, not opened; the opened manual page lists other modes.
- War Thunder naval AA behaviour only from forum threads, contradictory across patches.
- Homeworld 3 counters: nothing found.
- Every tuning number in §4 and every target in §5 is my starting guess, not from a source.
- The site's own numbers are read from code on today's checkout; I did not run the fight. The 34 m drift figure is my calculation (0.5 × v × ω × t² with v ≈ 170 m/s, ω ≈ 0.18 rad/s, t = 1.5 s).
