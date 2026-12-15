# What makes a dogfight work: the genre’s mechanics, 2026-12-15

The owner asked for the site’s space combat to learn from the best of the genre, naming Star Wars Battlefront II (2017). This note studies nine games as **mechanics**, in our own words, to argue with before a line is built. It is not a pattern book: nothing of any game’s modes, interface, layout, names, sounds or look is taken, and no still of any is in the repository. What it led to is [the space combat design](../superpowers/specs/2026-12-15-space-combat-design.md); what the site does today, measured, is [the evidence](../superpowers/evidence/space-combat/README.md).

How sure each line is: the sources at the foot were read on 2026-12-15. Several wikis and both conference recordings refused to open, so no published number for a lock time, an assist cone, a time to kill or a camera’s lag could be confirmed for any game; where a line rests on a search snippet or on general knowledge of the game it says **(unconfirmed)**. The design therefore takes ideas from here and its numbers from our own bot.

## The games, and what each is built round

| game | where it sits | the one idea it is built round |
| --- | --- | --- |
| Star Wars Battlefront II (2017), its starfighter mode | arcade | three classes with jobs, abilities on cooldowns, and a battle in ordered phases against a big ship |
| Star Wars: Squadrons | between | power moved between engines, guns and shields, with a reward for committing; no lead mark on purpose |
| Ace Combat 7 | arcade, air | the missile and the position that earns it; warnings that climb in steps |
| Elite Dangerous | simulation | the throttle’s best-turn band; fixed guns against gimballed ones; flight assist on or off |
| Everspace 2 | arcade, mouse first | the mouse points and the ship follows; classes with a passive and an ultimate |
| House of the Dying Sun | arcade, mouse first | guns that follow the cursor; short missions paced by reinforcements |
| FreeSpace 2 | classic simulation | the target keys (my attacker, my target’s attacker, the part under the reticle) and capital ships with beams and flak |
| Star Citizen | simulation | a combat speed that brings ships close; assistance that costs damage |
| Rebel Galaxy Outlaw | arcade | a held button that flies the pursuit for you, so the target stays in the picture |

## Topic by topic

**Choosing a target and keeping it.** All of them have “what is ahead” and a cycle. The simulations add keys by threat: who is attacking me, who is attacking what I guard, the nearest hostile; Squadrons folds the first into a double press. Star Citizen picks for you until you touch a target key, and orders its cycle by angle from the crosshair. The lesson the arcade games teach by their complaints is that an automatic pick that takes the wrong ship is worse than none (players of Battlefront II on a pad asked for a way to turn it off, unconfirmed). Keeping: Ace Combat points an arrow at a target that has left the screen and its guides tell you to give up on one that keeps leaving; Rebel Galaxy Outlaw’s makers built a held “pursue” because targets vanishing off the screen was the genre’s oldest complaint.

**The lead mark.** The split that matters most. FreeSpace, Elite and Star Citizen draw the point to shoot at, and gate it by range; Battlefront II and War Thunder’s arcade mode do the same (unconfirmed). Squadrons refuses one: its makers found that a lead mark turns the fight into watching a symbol, and instead change the reticle when a shot will land. House of the Dying Sun steps round the question by letting the guns follow the cursor.

**Help with the aim.** Three kinds. Guns on gimbals that track inside a cone and pay for it in damage or heat (Elite, Star Citizen). Guns that follow the pointer (House of the Dying Sun). A soft pull for a controller (Battlefront II, Squadrons, Everspace 2). The fair lever in all three is the same: the help costs something, or is sized to the hand.

**The missile lock.** Everywhere the same shape: hold the target inside a cone for a time, a tone that climbs, and the victim warned in steps (Ace Combat: tracked, launched, about to hit). The counters are a timed consumable (Squadrons’ is a timing test against a bar: too early or too late fails), cover, or a hard turn at the right moment. Ace Combat adds that a lock is not a hit: too close or too much crossing angle and the missile misses, which is what makes the position worth earning.

**The camera.** The least written about. Squadrons is a cockpit only, and shakes the cockpit, not the view. Ace Combat swings the view to the target while a button is held (unconfirmed). Battlefront II offers the seat and the chase. Nobody publishes a lag or a field of view.

**The throttle.** Elite marks a band on the speed gauge where the ship turns best and moves it with engine power; Squadrons and Battlefront II use the same middle-of-the-throttle idea (unconfirmed). The second idea is the break in the circle: boost, cut it, and swing the nose while the ship slides (Squadrons’ drift, House of the Dying Sun’s, Chorus’s), or Ace Combat’s slow, costly nose swing. Each exists to end two ships chasing each other for ever.

**Power.** FreeSpace, Elite and Squadrons trade power between engines, guns and shields. Squadrons adds a reward for putting everything one way (stored boost, harder shots, a second shield), named by its makers as the way out of the endless chase. Battlefront II, Ace Combat and Everspace 2 have none and use abilities.

**Classes.** Fighter, interceptor and bomber are nearly universal, and Squadrons adds a support ship. They differ by job, not by a table: the interceptor hunts fighters and clears turrets and dies to anything; the fighter escorts; the bomber makes the run on the big ship and needs the other two. Hero ships in Battlefront II are bought with what a pilot earns in the match.

**Abilities.** Arcade games give three on cooldowns (Battlefront II) or one charged by kills (Everspace 2); simulations give fitted parts.

**How a hit is told.** Thinly written. Shields and hull are separate layers nearly everywhere, and tell differently. Rebel Galaxy Outlaw’s makers added a state before death in which any further hit finishes the ship, because the kill has to feel caused. Squadrons’ makers wanted ships “powerful yet vulnerable”.

**Time to kill.** No numbers are published. The reasoning is: long enough that a hit is information and a turn can save you, short enough that position pays. Dead Star’s makers wrote that slow ships with a short time to kill made a game of travelling, and moved to short, tense bursts.

**The enemy.** Elite ranks its pilots and the better ones manage power; Rebel Galaxy Outlaw gives each two values, bravery and skill; House of the Dying Sun makes a mission harder with reinforcements, not with better pilots, and was faulted for priority targets lost in the crowd.

**Against a capital ship.** Shields, then parts, then hull is the usual order. Squadrons’ flagship has shield generators (both must go to stop them coming back), a targeting system (its turrets fire slower and wider once it is gone), a power system (which bares the weak points) and tractor beams; ion weapons strip shields and switch parts off for a while. FreeSpace gives capital ships beams for each other and flak for fighters, and a ship stripped of its beams is nearly helpless. Rebel Galaxy Outlaw dropped parts for turrets that can be shot off, because a turret is seen and a subsystem is a word. A capital ship is far more dangerous behind its own line than in front of it.

**A reason to fight.** Ordered phases and one resource that ends it: Battlefront II’s attackers share a pool of respawns that the defenders drain, with no clock; Squadrons has a tug of war that decides which side is attacking; House of the Dying Sun has a countdown to a flagship arriving.

**The hand.** Mouse-first games point the ship at a cursor (Everspace 2, House of the Dying Sun). A controller gets the help and a simpler scheme (Ace Combat’s beginner controls, Battlefront II’s level horizon). For touch nothing could be confirmed beyond a stick on glass, and reviews that fault it.

## What we take, what we leave, and why

**Take, as the genre’s common property, built our own way:**

1. **Target keys by threat, and a pick that is never wrong for long.** Our measure says the sight is empty 15% to 36% of a fight. The sight takes what is on you when nothing is ahead, and the pilot’s own press always wins.
2. **A lead mark, and a reticle that says “now”.** Both, because our fights are flown from behind the ship at short range on three kinds of hand; the mark stays small, single and gated by reach, and the reticle’s change is the thing to learn to trust.
3. **Help sized to the hand and to the target.** A cone measured in the target’s own apparent size, wider for a thumb than a mouse, fading with range, and gimballed guns for the classes whose guns turn, paid for in punch.
4. **A lock for guided weapons that must be earned and can be beaten by flying.** We keep the cone, the time and the tone we have; the counter stays the hard break and the boost, with no consumable to count.
5. **A best-turn band on the throttle and a slide that ends the circle.** Ours already turns worse at the boost; the band is made true and shown.
6. **Classes with jobs.** Every hull the site flies gets one, and a class changes what its sight picks, how its guns are helped, how it turns and what it is for.
7. **Hits that read in layers.** Shields flare, hull sparks, a hurt ship trails smoke and fire, and the last hit is seen to be the last.
8. **Pilots, not turrets with engines.** Skill is behaviour: what a pilot knows how to do, how late, and how often it errs.
9. **A capital ship taken apart by its systems, and one that defends itself by arcs.** The site already models the systems; its point-defence must aim at fighters and its heavy guns at ships.
10. **A battle that is for something and ends.** Stakes named at the start, beats driven by the objective and not a clock, and an end the pilot can read.

**Leave:**

- **A power triangle.** It is the heart of two of these games and would be recognised as theirs; our ships already have cores, powers and a boost. A class’s trade is built into the class.
- **A consumable countermeasure and its timing bar.** One more counter to draw; the break turn is the counter, and it is flying.
- **A held auto-pursue.** It solves the lost target by taking the stick; we solve it by keeping the fight in the picture and the sight on the threat.
- **A resource bar that ends the match, a morale meter, points that buy hero ships.** These are the two named games’ modes. Our battles end by what the galaxy’s war already tracks.
- **A wheel of target filters, pings, and any HUD shape of any of these games.** The owner’s rule is a restrained interface in the world; ours is a reticle, one mark on the picked target, one lead pip.
- **Flight with assist off as a mode to master.** The slider exists; the design does not lean on it.

## Sources

Read: Engadget, “‘Star Wars Battlefront II’ adds tactical weight to space combat” (engadget.com/2017-08-23-star-wars-battlefront-ii-starfighter-assault-interview.html); PlayStation Blog, “First hands-on: Star Wars Battlefront II Starfighter Assault” (blog.playstation.com/2017/08/25/first-hands-on-star-wars-battlefront-ii-starfighter-assault/); PC Gamer, “Drifting, engine boosts, and overcharged lasers: how combat works in Star Wars: Squadrons” (pcgamer.com/drifting-engine-boosts-and-overcharged-lasers-how-combat-works-in-star-wars-squadrons/); PCGamesN, Star Wars: Squadrons tips (pcgamesn.com/star-wars-squadrons/tips-guide); GamesRadar, Star Wars: Squadrons tips (gamesradar.com/star-wars-squadrons-tips/); Ginx, the Fleet Battles guide (ginx.tv/en/star-wars-squadrons-fleet-battles-guide); Rock Paper Shotgun, the Fleet Battles guide (rockpapershotgun.com/star-wars-squadrons-fleet-battles-guide-how-to-destroy-capital-ships-with-ease); Game Developer, “What Star Wars: Squadrons can teach us about reviving classic genres” (gamedeveloper.com/marketing/what-star-wars-squadrons-can-teach-us-about-reviving-classic-genres); Gamepressure’s Ace Combat 7 guide, “Why missiles don’t hit the target”, “Aerial combat” and “How to use flares?” (gamepressure.com/ace-combat-7/); the Ace Combat Wiki, “Post Stall Maneuver” and “Head-up display” (acecombat.wiki.gg); Gamepressure’s Elite Dangerous guide, “Introduction to the flight model” and “Targeting system” (gamepressure.com/elitedangerous/); PlayStation Blog on Everspace 2 (blog.playstation.com/2023/08/11/everspace-2s-immersive-features-allow-captivating-interstellar-travel-out-aug-15/); PC Gamer, “House of the Dying Sun is the stylish child of Homeworld and Battlestar” (pcgamer.com/house-of-the-dying-sun-is-the-stylish-child-of-homeworld-and-battlestar/); Game Informer’s review of it (gameinformer.com); Wikipedia, “FreeSpace 2”; the Star Citizen Wiki, “Master Modes guide” (api.star-citizen.wiki/comm-links/20053) and “Star Citizen Alpha 3.23.0” (starcitizen.tools); Game Developer, “Designing the satisfying space combat of Rebel Galaxy Outlaw” and “Game design deep dive: Dead Star’s capital ship invasions” (gamedeveloper.com/design/).

Seen only as snippets, so unconfirmed: PC PowerPlay on Battlefront II’s soft lock; the EA forum thread on its aim assist; Frontier’s forum on the best-turn band; the Elite, Everspace and FreeSpace wikis; War Thunder’s wiki on its lead mark; the abstracts of two conference talks (Insomniac’s on aim assist, 2013; Motive’s on Squadrons, 2022).
