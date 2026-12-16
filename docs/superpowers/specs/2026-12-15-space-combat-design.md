# Space combat: one model for every ship

2026-12-15. The owner: “The current space combat is lackluster and targetting sucks its like one of the odler games. Analyze and learn from major games like Battlefront 2 and stuff and see how we can make a enaging dogfighting game (for capital ships and for all the different ships we have).” And of this work: “it should be comprehensive and in depth”. And while it was being written: “Make sure the hitboxes and stuff are correctly mapped to the ship rn its just a box but it needs to be tangible and really go into each ship yk”, “and how different bullets and bolts and ships shoto adn affect differently”.

This is the design. What the genre does and what we take from it is [the research note](../../research/2026-12-15-space-combat-genre.md); what the site does today, flown by a bot and read in the code, is [the evidence](../evidence/space-combat/README.md); the choice between ways is [the decision](../../decisions/2026-12-15-one-combat-model-for-every-ship.md). The hard limit holds throughout: we learn the craft and build our own. No game’s modes, interface, layout, HUD shapes, names, sounds or look, renamed or not.

## 1. What is wrong today, measured

`node scripts/dogfight-bot.mjs` on `main` at `6b022649`, 216 seeded fights (the table and how it was taken are in the evidence):

| | fault | the number |
| --- | --- | --- |
| F1 | the fight is out of the picture | no foe on the screen for 33% to 49% of a fight; the lock itself off the screen 20% to 27% of the time it is held (the lens is 34°, the lock holds to 60°) |
| F2 | the sight is often empty | nothing locked 15% to 36% of a fight against fighters: the guns pick up only inside 29° of the nose |
| F3 | it is jousting | 1 to 2.5 passes a kill, 7 to 15 against an ace; a quarter to a half of the locked time head-on |
| F4 | nothing is at stake | never downed in 216 fights; a pack of four lands 13 to 18 hits a minute at 12 each on shields that mend 12 a second |
| F5 | a fight is over before it is one | a TIE gone 3 to 7 s after its lock, a pack of four in 8 to 15 s; four hits kill |
| F6 | the mouse is served worst | first hit at 7.2 s by mouse, 2.1 s by touch; its help is 0.7° wide against a target 2.5° across; a shot is hot 2% of the locked time |
| F7 | every ship fights the same | one `AIM` table for an X-wing and a Star Destroyer; a class is a row of speeds |
| F8 | a hit says little | no sound for a hit that does not kill; no light from a bolt or a hit; no damage shown before the explosion |
| F9 | the lead is a straight line | first order: a turning fighter is led wrong by its own turn |
| F11 | a ship is hit as a ball or a box | the ship you fly is a ball 0.2 of a unit across whatever it is (the Star Destroyer too: `hunterRules.js`’s `SHIP_R`); wings and skirmishers hit each other as balls; where a hull is read from the model, the part hit is a share of its box (`zones.js`’s `ZONE_BOUNDS`), the same shares for a TIE as for a truck |
| F12 | every shot is the same shot | one blaster row for all five ships (`lib/arms/ship.js`), differing by cadence and colour; every hunter fires `LASER` (34 a second, 12 a hit); nothing a shot is made of changes what it does to shields, hull or a part |
| F10 | each place is another game | the trench, the planet’s air, the galaxy’s battles and the flown capital ship each have rules of their own, or none |

What is already good and stays: the lock and its ring, sides by shape, the target button in every hand, the missile lock and the missile on you, the hit arc, the hunters’ packs, roles, senses and nerve, the hit budget that keeps their fire fair (`src/lib/npc/pressure.js`), and the tests of all of it. This design changes rules beside them, not under them.

## 2. Classes: how a ship fights

A class is a ship’s job in a fight. It sets what its sight picks first, how its guns are helped, how it turns, how long it lasts and what it is for; a hull’s own row (`src/data/hulls.js`) still gives its speeds. One table, `src/lib/combat/flight/classes.js` (pure, tested): `CLASSES` and `classOf(kind)`, with a test that every key of `HULLS`, every kind the hunters fly on both maps (`hunterRules.js`’s `HUNTER_KINDS`, `galaxy/hunted.js`’s `KINDS`), every fighter of the wars (`universe/wars.js`’s `FIGHTERS`) and every capital ship of the galaxy’s battles has a class, so a new ship fails the test until it is given one.

| class | its job | its guns, and the help they get | how it turns | good at | bad at | lasts, under fire that is on it |
| --- | --- | --- | --- | --- | --- | --- |
| interceptor | hunts fighters and bombers, clears turrets | fixed, fast, light; the narrowest help | quickest nose, the widest best-turn band; slides furthest off a cut boost | getting behind, staying there | anything that hits back: no shields to speak of | 0.5 s |
| fighter | holds the fight: escorts, covers, finishes | fixed, converging; the hand’s own help; a pair of guided rounds | the measure the others are set against | everything a little | nothing much | 1 s |
| bomber | the run on a big ship; mines and torpedoes | slow heavy cannon forward, a tail gun that fires itself in its arc; guided rounds that lock quickest on big things | slow nose, bleeds speed in a turn | parts and turrets of a big ship, anything slow | a fighter on its tail | 2.5 s |
| gunship | holds off and pours fire in | guns on a gimbal: a wide cone, a tenth off the punch | turns like a van; fights at range | fire at range, covering a run | being closed on | 3 s |
| freighter | carries, runs, and fights with a crew | forward guns as a fighter’s and a turret all round (a gunner’s, or the ship’s own at a third of its rate) | heavy nose, strong boost | surviving, a gunner’s arcs | its own blind nose in a turn | 4 s |
| support | mends, resupplies, jams | a light turret | slow | keeping a wing alive | fighting | 3 s |
| corvette | screens a fleet: point-defence and escorts | turrets by arc, no nose to point; a helm | a helm’s turn, tens of degrees a second at most | fighters that fly straight at it | bombers, its own blind arcs | by its parts: 20 to 40 s |
| capital | the battle is about it | batteries by arc with travel time and heat, the five heavy attacks, a hangar (`src/lib/capital/`) | a few degrees a second | other big ships, holding space | fighters among its parts | never by its hull: by its systems |

Every ship, by class (the test holds this list to the code):

- **interceptor**: `awing`, `interceptor`, `tieadvanced`, `tiedefender`, `vulture`, `trifighter`, `delta7`, `vwing`, `gromflomite`, `mortyfighter`, `mortysniper`, `wardrone`, `lowrider`, `saulcaddy`, `carbomb`, `cousins`, `councilship`, `isbenforcer`, `fedenforcer`, `deatactical`, `rebelinterceptor`, `meeseeks`.
- **fighter**: `xwing`, `xwing65`, `tie`, `tiestriker`, `arc170`, `cruiser` (Rick’s), `saucer`, `patrol`, `squanchship`, `poopyship`, `birdperson`, `phoenixperson`, `krombopulos`, `evilmortyship`, `suv`, `suvace`, `mikesedan`, `beater`, `gusvolvo`, `isbpatrol`, `fedcop`, `apdcruiser`, `rebelpatrol`, `redleader`.
- **bomber**: `ywing`, `bwing`, `tiebomber`, `hyena`, `goldleader`, `missileboat`, `isbgunboat`, `fedwarden`, `swattruck`, `pollosrocket`, `rebelbomber`.
- **gunship**: `gunboat`, `gunship`, `uwing`, `skiff`, `rv` (the one you fly), `pickup`, `pestvan`, `pollostruck`, `deachopper`, `houndstooth`.
- **freighter**: `falcon`, `freighter`, `ghost`, `slave1`, `ig2000`, `punishingone`, `zigerion`.
- **support**: `shuttle`, `repairshuttle`, `isbshuttle`, `fedmedic`, `apdsupport`, `rebelmedic`.
- **corvette** (60 to 400 m): `transport`, `gozanti`, `corvette`, `nebulon`, `lightcruiser`, `gearship`, `hauler`, `federation`, `madrigal`, `balloon`, and the galaxy’s `hammerhead`, `gauntlet`, `acclamator`.
- **capital** (over 400 m): `destroyer` (flown, and met), `moncal`, `fedcruiser`, `fedbattleship`, `councildread`, `superlab`, `hacienda`, and the galaxy’s `venator`, `executor`, `lucrehulk`, `coreship`, `munificent`, `interdictor`, `providence`, the two battle stations.

The engines’ inventory (`docs/superpowers/evidence/engines/inventory.json`) lists 151 entries because it counts a hull once a place it is drawn and counts displays; by kind they are the ships above, and the displays (the viewer, the shipyard, a cutscene’s) fight nobody.

The five ships a visitor flies, as classes: the X-wing a fighter; the Falcon a freighter; Rick’s cruiser a fighter with an interceptor’s slide; the RV a gunship; the Star Destroyer a capital ship. A ship’s crew powers (`shipPowers.js`) are its abilities and stay as they are: each already has a cooldown, and each already fits its class (the X-wing’s focus and salvo a fighter’s, the Falcon’s corkscrew and quad guns a freighter’s, the Destroyer’s tractor and barrage a capital’s).

## 3. Targeting

All in `src/lib/combat/flight/` (pure, tested), run by `createSight` for both maps as now.

**3.1 Choosing.** One score, `pick`, in which every term is an angle or a share:

- how far off the reticle, measured in the target’s own apparent size (`size / dist`), so a near fighter filling the sight beats a dot beside it;
- the threat: one after you counts as nearer the nose, as now;
- the class’s own order (`CLASSES[c].prefers`): an interceptor’s sight leans to fighters and bombers, a bomber’s to parts and turrets, a capital’s to big ships; a lean, never a wall;
- a neutral behind every foe and a friend never, as now.

**3.2 The sight is never empty while something is on you (F2).** With nothing inside the pick-up cone, the sight takes what is on you (`onYou`: the nearest foe after you, wherever it is), as a lock the guns picked, not the hand. The edge arrow then points at the thing that matters, and the nose has somewhere to go. The hand’s press still wins: T, the pad’s bumper and the touch button are as they are.

**3.3 Keeping.** A lock the guns picked on a foe that is on you does not run out its two seconds while it stays in range: it gives way only to a better one squarely ahead (the swap rule, as now) or to the hand. A lock on one that is not after you keeps today’s rule.

**3.4 The lead (F9).** `solution(muzzle, shot, target, memory)` replaces the bare `intercept` call in the sight:

- from the muzzle that will fire, not the ship’s middle;
- second order: the target’s turn is read from how its velocity changed over the last quarter second (kept in the sight’s memory, per target, smoothed) and the meeting point is found by two rounds of the first-order answer along that curve; a target flying straight gets today’s answer to the last bit;
- it returns a `quality` from 0 to 1: how steady the target’s way has been, less as the flight time grows. The pip is drawn tighter as it rises, and help is given in proportion to it, so a jinking fighter is honestly harder to hit and a pilot sees why.

For a capital ship’s batteries the same call hands over to `src/lib/capital/bolts.js`’s `lead`, which already solves it with the shooter’s own way: one name for “where to shoot”, two tested solvers, no copy.

**3.5 Help with the aim (F6).** The cone is the target’s apparent radius times a factor, plus the hand’s floor: `full = k.full × radius + floor`, fading to none at `edge = k.edge × radius + floor × 2`, both times the solution’s quality and the reach’s fade (`helpAt`), scaled by the flight menu’s Aim assist as now.

| hand | floor | full | edge | the nose follows |
| --- | --- | --- | --- | --- |
| mouse | 0.4° | 1.0 radius | 1.8 radii | no |
| pad | 1.6° | 1.6 | 3.2 | only a stick already pushing that way, as now |
| touch | 2.8° | 2.2 | 4.2 | the same |

A class changes it: a gunship’s and a freighter turret’s guns are on a gimbal (`gimbal`: the cone widened to the mount’s own, a tenth off the punch); a capital’s batteries are aimed by their crews (§6). Another pilot is helped onto no more than a mouse is, whatever the hand. These start numbers are the bot’s to move.

**3.6 Guided weapons.** `ordnance.js` stays: the cone, the time, the tone, the grace. A class changes the time (`CLASSES[c].acquire`: a bomber locks a part or a big ship in half a fighter’s time and a fighter in twice it). The counter is flying: a seeker sees only ahead of itself, so a hard break close in or the boost throws it, as now, and the warning already says so. No consumable (the lane 2 design’s open slice 9 is closed that way by the decision).

**3.7 What the pilot sees.** The owner’s rules: the interface is restrained and in the world; nothing the site made is highlighted in flight but on approach, aim or pick, or in a map. A target aimed at or picked is exactly that exception, and the marking is held to it:

- **The reticle** is the mark where the guns meet, as now. It is the one thing that changes when a shot will land (the “now”), by shape as well as colour.
- **One picked target wears one mark.** Four fine corners at its true size on the screen, no smaller than can be seen, no fill, no glow, no label but its name and range beside it while it is the pick. Nothing else in the fight wears anything: no bracket, ring, tint or outline on any ship that is not the pick. What is after you is told by the hit arc and one arrow at the edge.
- **One lead pip**, only while a shot would reach, only on a foe; two halves that close as the solution’s quality rises.
- **The pick’s state is read on the ship, not on a bar**: its shields flare where they are hit, its hull smokes and burns (§4.3). The card keeps its numbers for those who want them.
- **Off the screen**, one arrow at the edge for the pick, with its range; it turns into the mark as the target comes in.
- **A capital ship picked** shows its parts only while it is the pick and within range: one mark on the part the sight is on, and the next ones by the cycle (§6.1).
- These are drawn in the picture, at the target’s depth, through the map’s own lens and bloom (`runtime/hud/flight/`’s kit moved from DOM spans to the scene’s own layer), so the cockpit’s glass and the ship’s hull can stand in front of them. The slice that moves them comes after the rules; until then the kit’s spans follow these rules.

## 4. Feel

**4.1 The camera keeps the fight in the picture (F1).** The framing #2703 set is kept ([the decision](../../decisions/2026-12-15-the-ship-keeps-its-framing-at-speed.md)): the lens, the distance and the ship’s place on the screen do not change with speed. Two things are added, each tried in both seats and with motion reduced before it lands, as that decision asks:

- **The fight’s lean.** While a foe is picked and within reach, the camera’s aim turns part of the way from the nose toward it, at most 9° and eased over a third of a second, so a target up to about 35° off the nose is still in a 34° picture. Today’s lean (`sight.lean`) moves the camera’s place by at most 0.3 of a unit and turns nothing. Reduced motion: none.
- **The glance.** A held key (the middle button, a pad’s right stick pressed, a two-finger hold) turns the view to the pick while held and back on release; the ship flies on as steered. Reduced motion: a cut both ways.

**4.2 The throttle, the boost and the slide.** `turnAt(speed)` already turns the ship worse at the boost. Made a rule a pilot can learn (`cornerAt(class, speed)`, pure, proved): the nose is quickest in a band about two thirds of cruise (the class’s `corner`, widest for an interceptor), 100% at cruise, 60% at the boost as now. The throttle’s readout marks the band. A cut of the boost with the stick hard over gives the class’s slide: the nose turns at up to half as fast again for `slide` seconds while the ship carries on the way it was going (the flight assist’s own drift, timed); that is the move that ends a circle. The boost stays the way out it is.

**4.3 What a hit tells (F8).** Each layer answers differently, every time:

- **Shields** (the ships that have them): a patch of the shield lights where the bolt met it and spreads, a lit volume that throws real light on the hull under it; a short bright sound.
- **Hull**: sparks and a flash of real light at the point (from the map’s pool of lights, `spaceLight.js`), a scorch left there, a duller sound; under half, smoke from the place; under a quarter, fire and a ship that flies worse (the zones’ limp, for every class).
- **The last hit**: the ship breaks before it bursts: half a second of tumbling, burning, out of the fight and still solid, then the explosion as a lit volume with its debris. A hit in that half second ends it at once.
- **On the reticle**: the tick for a hit, the heavier mark for a kill, as now, and the first hit on a fresh target a touch stronger.
- **On you**: as now (the arc, the scar, the sound), with the shields’ flare seen from inside.

Every level draws all of it; Low draws fewer sparks, a smaller pool of lights and a coarser volume, never a stand-in.

**4.4 How long a fight lasts (F4, F5).** The table in §2 is the time under fire that is on target; with the hit rates the bot flies, a fighter lasts three to five seconds of a pass and a pack of four a minute or so, which is long enough for a second decision. Hunters get their class’s plating in place of `PLATING` × 4 for all (`sides.js`), and shields where their side flies them (a rebel’s, not a TIE’s). The pilot’s own shields stay at 100, and the hit budget’s tokens are earned by position (§5.3), so that an inattentive pilot against a regular pack of four is downed about one fight in six on Normal, never on Story. The bot holds both numbers.

**4.5 A ship is hit on its own plating (F11).** The owner: “it needs to be tangible and really go into each ship”. The site already reads a hull from a drawn model’s triangles (`src/lib/combat/hulls.js`, `universe/hitHulls.js`) and meets a bolt on it for the hunters; the rule is made whole:

- **Every ship, no ball.** The ship you fly (each of the five; the Star Destroyer at its true length), your wing, the skirmishers and the everyday traffic are hit on a hull made from what is drawn, as the hunters are. A sphere is only ever the quick test in front of it. `SHIP_R` and the wing’s balls go.
- **Parts are the ship’s own, not shares of a box.** `src/lib/combat/flight/parts.js` (pure, tested): a kind’s parts by where they are on that model (`PARTS[kind]`: its cockpit, each engine, each wing, panel or foil, each gun, its shield generator, a turret, a hold), read from the model’s own nodes where it names them and from regions drawn on the kind’s hull where it does not; a kind with no row keeps today’s shares until it has one, and a test lists which. The engines’ nozzles come from the engines lane’s table, so an engine hit is that engine.
- **A part answers as that part.** An engine out: that nozzle goes dark and the ship is slower and turns toward the dead side. A wing, panel or foil gone: it breaks away as debris and the ship rolls and flies worse. A gun hit: that muzzle is silent. The cockpit: the hit counted twice, as now. The shield generator: the shields do not come back. The scorch, the sparks and the light are put at the point the bolt met (§4.3), in the part’s own colour of damage.
- **The forgiveness is a bolt’s width, not a box.** A graze still lands on a small ship far off (it is a few pixels long), but by no more than the bolt’s own width on the screen, never past half the hull’s beam, and never as a cockpit hit.
- **Held by a measure.** `scripts/hull-fit.mjs`: for every kind, two thousand rays from all round are cast at the hull the fight uses and at the model as drawn; the share on which the two agree (hit or miss, and within a twentieth of the ship’s length where both hit) is the kind’s fit. The table of every ship’s fit goes in the evidence, and a kind under 97% is a fault to fix, not a note. A dev view (`__universeDebug.hulls.show()`) draws the hull and its parts over the ship.

**4.6 What a shot is made of (F12).** The owner: “how different bullets and bolts and ships shoot and affect differently”. `src/lib/combat/flight/shots.js` (pure, tested): each kind of shot is a row, and each ship’s guns name their rows. A shot’s worth against what it meets is one grid, `EFFECT[shot][layer]`, so no caller has a special case:

| shot | flies | against shields | against hull | against a part | and it |
| --- | --- | --- | --- | --- | --- |
| laser cannon (a fighter’s) | fast, straight | 0.8 | 1 | 1 | is the measure of the rest |
| light twin laser (a TIE’s, an interceptor’s) | fastest, quick cadence | 0.7 | 0.8 | 0.8 | heats quickly |
| heavy laser (a bomber’s, a gunship’s) | slower, bigger | 1 | 1.6 | 2 | knocks a small ship off its line |
| ion | slow, wide | 2.5 | 0.2 | 0 | switches the part it hits off for a few seconds; a small ship’s drive and guns; arcs crawl over the hull |
| turbolaser (a capital’s heavy guns) | slow for its size, travel time that can be flown round | 3 | 3 | 3 | bursts in a small radius; lights everything near; a fighter is only hit by flying into it |
| point-defence | very fast, light, in streams | 0.5 | 0.6 | 0.3 | is what a capital ship answers fighters with |
| flak | a shell that bursts near | 0.6 in its burst | 0.6 | 0.2 | throws a ship about; fills an arc |
| slugs and pellets (the RV’s, the cars’) | fast, fall off with range, scatter | half goes through to the hull | 1 | 0.6 | leaves holes, not scorches |
| plasma (Rick’s) | slow, large | 1 | 1.2 | 1 | burns on for two seconds where it hit |
| proton torpedo | guided, slow to turn | 1 | 4 | 6 | is for big ships and parts; a fighter out-turns it |
| concussion missile | guided, quick to turn | 1.5 | 2 | 1 | bursts beside its target and throws it |
| bomb, mine, charge | falls or waits | 1 | 3 in its burst | 4 | is dodged by not being there |

The unique four (`lib/arms/ship.js`) keep what they do and take a row each. A row also carries its cadence, its heat, its bolt’s size, its look (`shotLooks.js`), its sound (`recordings.js`) and what it leaves on a hull. **Ships shoot differently by their mounts**, `GUNS[kind]`: the X-wing’s four cannons fire in turn or linked in pairs (slower, harder); a TIE’s twin lights fire together; an interceptor’s four converge close; a bomber’s heavy pair is slow and its rounds lock big things fastest; the Falcon has forward cannons and a quad turret; the RV fires slugs out of a window, with scatter; the cruiser plasma; the Star Destroyer nothing forward at all, only batteries by arc (§6). The hunters fire their kind’s row in place of one `LASER`, so a bomber’s fire is slow and worth dodging and an interceptor’s is a stream. Over the wire a shot stays inside the protocol’s bounds (`DAMAGE_MAX`, `PUNCH_MAX`); a row past them is refused by a test.

## 5. The enemy

**5.1 A pilot’s brain.** `src/lib/combat/flight/pilot.js` (pure, tested, seeded): `decide(view, memory, skill, rand) → { move, until }`, where `view` is the geometry of one hunter and its target (the range, how far each is off the other’s nose, the closing speed, who is behind whom) and `memory` what it was doing. The hunters’ `set`, `run` and `tail` stay as the states the rest of the rules read; the brain chooses among moves inside them:

| it finds itself | the moves it may choose |
| --- | --- |
| behind you, in reach (offensive) | **pursue** (lead you to the guns’ range, then sit in your turn); **lag** (ease outside your turn so as not to overshoot) |
| you behind it, in reach (defensive) | **break** (its hardest turn into you); **jink** (short, off-axis, as now); **reverse** (as you overshoot, back across your nose); **extend** (unload and run for range); **drag** (run toward its wingman) |
| nose to nose, or abeam (neutral) | **turn in** behind you after the pass, not out to a station ahead (this is what ends the jousting, F3); **offset** the pass so it is not a straight line down your guns |
| far | **close**, with its pair |

**5.2 Wings.** A pack flies in pairs, a lead and a wing. The wing holds off the lead’s quarter and covers: when you get behind the lead, the wing comes for you (and says so on the comms, once), and a lead that is dragged goes where its wing can shoot. Chase one and the other is your problem: the oldest lesson there is, and what makes a second decision. The squad’s tokens (`lib/ai/squad`) still say how many may be on a run at once.

**5.3 Difficulty is behaviour.** A tier is a repertoire, a delay and an error rate, on top of today’s `SKILLS` numbers: a rookie pursues and breaks, late; a regular jinks and extends; a veteran reverses, drags and flies as a pair; an elite lags, manages its speed in the band and comes for your blind side. No tier adds plating. The hit budget stays the fairness under it all, with one change agreed through the living cast’s hand-off: a hunter that has held your tail inside its guns’ reach for over a second holds a token by right, so a hit is always explained by the picture.

**5.4 Inside the frame.** Each hunter decides five times a second, staggered so that no frame thinks for more than two; steering between decisions is a few multiplies. `scripts/fight-clock.mjs --cost` is the measure (today 6 hunters, a wing and a skirmish step in well under a millisecond); the budget for a frame’s fight does not rise. The galaxy’s battles step on their fixed clock with their seeded numbers and are not touched until their own slice, so what two pilots see of a battle stays the same to the bit.

## 6. Capital ships, both ways

**6.1 A fighter against one.** The big ship is one pick with parts, and the parts are `src/lib/capital/systems.js`’s own (`CORE`: shields, the bridge, engines, the hangar, sensors, the tractor; each battery a system), with their health, knock-outs, repairs and scars. The sight cycles them nearest the reticle first while the ship is the pick. What going after each buys is the lesson of the run:

| part | down, it means |
| --- | --- |
| shields | every other part takes the full hit (a quarter while they are up); they come back unless kept down |
| sensors | its point-defence scatters twice as wide |
| a battery | that arc is silent: the lane the next run flies |
| engines | it cannot turn its arcs to you, or leave |
| the hangar | no more squadrons |
| the tractor | a bomber held is let go |
| the bridge | no heavy attack; with the shields down and any two others, the ship is beaten: it strikes its colours, or breaks |

It fights back by arc (`batteries.js`’s `inArc`): point-defence at fighters only, quick bolts with travel time and a real lead; flak as lit bursts that are flown round, not through; heavy guns that never bother with a fighter; the tractor on a bomber that flies straight; and its squadrons. Its blind arcs are found by flying, not drawn. The galaxy’s assault (generators, the bridge, the reactor) becomes this table read in that order, on the same ids.

**6.2 Flying one.** The capital-ship lane’s rules are the way it fights and are not replaced: orders through `orders.js`’s `order`, batteries with travel time, arcs and heat, the five attacks with their cooldowns, the helm. This model plugs in at four points, asked of that lane:

1. the `target` order takes a part as well as a ship (`{ id, part }`), so the sight’s pick of a part is the batteries’ aim;
2. each battery says whether it bears on the pick now and how hot it is, for the marking (which guns will speak if I fire);
3. `fire` hands back each bolt’s muzzle, way and kind as an event, so the one drawing of bolts and the one telling of hits (§4.3) draw a turbolaser as they draw a cannon;
4. point-defence takes its targets from the sight’s own list of what is on you (`onYou`’s order), so a capital ship defends itself by the same threat the fighters are marked by.

A capital’s sight picks at its own ranges (its class’s `range` and `cone`), leads with `bolts.js`, and is helped by no cone at all: its crews aim, and the pilot’s skill is the order, the arc turned to bear and the attack kept for the moment.

## 7. A reason to fight

A fight is an **engagement**: `src/lib/combat/flight/engagement.js` (pure, tested), a small record every place a fight happens fills in. It has a stake (what is won or lost, named on the comms at the start by whoever opens it, in the living cast’s words), beats (what the enemy does next, moved by what has happened and never by a clock alone) and an end a pilot can read.

| engagement | drawn from | it is for | it ends when |
| --- | --- | --- | --- |
| ambush | the director’s hunts | your cargo, your bounty, your standing | they are cleared, their nerve breaks, or you are away |
| intercept | the police and the patrols | they stop you, or you get through | you reach the edge, or they are cleared |
| escort | the skirmishes (a transport under attack) | the ship you guard | it is away, or lost |
| strike | the galaxy’s assaults; a Destroyer met on the map | a capital ship’s parts, bombers covered by fighters | it is beaten, or the strike is spent |
| defence | the same battles, from the other side | your own big ship’s parts | their bombers are spent, or the part is gone |
| duel | the aces and their stages | a name, and what the cast remembers | one of you breaks off or is down |

The beats come from a `tide` (0 to 1: whose fight it is, from losses and the objective), which drives what already exists: the pack’s nerve, the next wave, the ace’s stage, a capital ship’s squadrons. It is shown as nothing: it is heard on the comms and seen in what the enemy does. After the end, the cast’s ledger remembers (the living cast’s), and the galaxy’s war takes its tally as now.

## 8. Every hand, and two pilots

- **Keys and mouse**: as now, plus the glance on the middle button. The mouse’s help is §3.5’s.
- **A controller** (`universe/controls.js`’s `padAxes` and `PAD_PRESSES`; the galaxy’s `pad.js`): as now, plus the glance on the right stick pressed.
- **Touch on a supported tablet**: the kit’s stick and Target button as now; the glance a two-finger hold; the widest help. Phones stay on the Classic site; nothing here opens a way in.
- **Two pilots in one fight**: targeting, help and the camera are each pilot’s own, as now. Hunters stay their owner’s (the pack sent five times a second, hits on them through `hhit`); the brain runs on the owner’s client from the pack’s seed and adds no word to the wire. No class may take a shot past the protocol’s bounds (`DAMAGE_MAX`, `PUNCH_MAX`, `GUARD.range`); the lock’s range stays inside the guard’s. The battles’ fixed clock and seed are untouched. `scripts/online-check.mjs` and the `Multiplayer` checks must stay as green as they are.

## 9. Photoreal

Bolts are lit volumes with travel time (they have the travel time; they gain light: the nearest few bolts and every hit borrow from the map’s pool of point lights, so a bolt passing a hull lights it). Shield flares and explosions are lit volumes. Smoke takes the sun. Every level draws Ultra’s picture made cheaper: fewer lights from the pool, fewer sparks, coarser volumes. Nothing is a sprite pasted on.

## 10. The order it is built in, and how each piece is held

Rules first, with their tests; then the feel; a pull request a piece; the fight better at each merge. The bot’s table is run before and after each and the row goes in the evidence.

| | the piece | held by |
| --- | --- | --- |
| 1 | this design, the research, the bot and the baseline | the docs’ checks |
| 2 | targeting: the sight never empty, keeping, the pick in apparent sizes (§3.1 to 3.3) | `targeting.test.js`; the bot’s “nothing locked” under 5% |
| 3 | the lead’s solution and the help by apparent size (§3.4, 3.5) | tests on a turning target; `fight-aim-check.mjs`; the mouse’s first hit within a second of the pad’s |
| 4 | the class table (§2) | the every-ship test |
| 5 | the pilot’s brain and wings (§5) | `pilot.test.js` (seeded); the bot’s passes a kill under 1, on its tail over 65%; `fight-clock.mjs --cost` |
| 6 | how long a fight lasts and what is at stake (§4.4) | the bot’s kill times and one downing in six |
| 6a | every ship hit on its own hull, with its own parts (§4.5) | `parts.test.js`; `scripts/hull-fit.mjs`, every kind at 97% or over |
| 6b | what a shot is made of, and each ship’s mounts (§4.6) | `shots.test.js` (the grid, the wire’s bounds); the bot’s kill times by weapon |
| 7 | what a hit tells (§4.3, §9) | a sheet from the owner’s desktop; frame times there |
| 8 | the camera’s lean and the glance (§4.1); the corner band and the slide (§4.2) | the bot’s “lock out of the picture” under 8%; `map-flight-feel.mjs`; both seats, motion reduced |
| 9 | the marking in the picture (§3.7) | the device check; a sheet |
| 10 | a fighter against a capital ship (§6.1), then the four points of §6.2 with the capital lane | `systems.test.js` as it is; a battle check |
| 11 | engagements (§7) | `engagement.test.js`; the director’s tests |
| 12 | the other places (F10): the trench, the planet’s air, the galaxy’s battles onto the same sight and classes | each place’s own check |

Maths that is a rule (the help’s cone and its fades, the solution’s bound on a turning target, the corner band) is stated and proved in `proofs/Proofs/Dogfight.lean` in the slice that adds it.

## 11. Not in scope

Battlefront (`bf2-web`) and its starfighter mode; a power triangle, a consumable countermeasure, a held auto-pursue, a match resource, hero ships bought with points (left, with reasons, in the research note); new ships or models; the capital-ship lane’s own files (`src/lib/capital/`, the stations); the engines; the flight from the map into a planet.
