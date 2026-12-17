# The capital engagement: how capital ships fight

2026-12-17, the capital engagement builder of the lane “capital ships, the Star Destroyer and hangars” (coordination issue #3001: the lane’s claim 7797205178, the boundaries 7797225944, the owner’s scale rule 7796900147). Pages only: the rules land a piece a pull request, in the order at the foot.

## What was asked

The owner, 17 December, to the orchestrator: “Also start another manager that works on the capital ship fighting and the destroyer ship and interior and exterior as well as hangars and stuff as all that work was remaining. Also coordinating with the combat system.” Of every lane: “everything must be photorealistic and AAA style”; “whatever gets generated and stuff that things are to scale”. The brief for the capital mode (`docs/superpowers/evidence/handover/star-destroyer-capital-combat.md`, Part 2): “Enemy capital ships duel you at range, and fighter swarms go for your systems”, within frame budgets (“batch the bolts, and keep the batteries’ AI time-sliced”), touch on a tablet, multiplayer not broken, and “Copy no game’s capital-ship mode, interface or layout.” Everything here is the site’s own rules and names. What is on the screen (words, buttons, the reticle, the camera in a fight) is not in this design: the owner gave it to a lane of its own, combat UX and UI, on 17 December (#3001, 7797377844; the boundary 7797423896, agreed in 7797711278). This design says what is true and gives it to that lane to read (§6, “What the UI reads”).

## What is wrong today

Read off `main` at 72fb1a3d5, against the code, not the older left notes.

| what | where | today |
| --- | --- | --- |
| no end | `src/runtime/imperial/capital/fight.js` | `step` runs for ever. Every system out leaves a ship that only drifts (`lib/capital/systems.js`’s `effectsOf` gives turn 0, no batteries) and nothing is said; a line whose every foe is killed leaves an empty sky. |
| no shape | `foeLine.js` | the flagship 5,200 m off the starboard beam, the rest in line ahead a length and a half plus 300 m apart, every one drifting at 18 m/s on the ship’s heading, laid once. No foe turns, closes, opens the range or brings its guns to bear; `battle.js` strikes each as a sphere of 0.32 × its length. The fighters circle the ship from the first frame (`orbit`), launched from nowhere. |
| squadrons lost | `attackRules.js`, `lib/capital/hangar.js` | the `squadrons` attack adds six `friends` at the mouth; they fly at their target and, when it is gone, hold where they are for ever. The bay (`createBay({ fighters: 1 })`) counts only the player’s own fighter. |
| sections | `fight.js`, `lib/capital/sections.js` | the Destroyer’s hull sections take `SECTION_HIT` (25 hits break one) and a break sends `section-break` with its blast points. Nothing that stood in the section is lost. The foes have no sections: they are a hull and a shield number. |
| two fights | `fight.js` and `src/components/universe/capitalRoam.js` | the tour’s fight is metres and `battle.js`; the map’s is map units, its own foes (`hpOf`), its own bolts and a capsule hit. A hit taken on one is not known to the other, and the map’s flown hull does not hold `lib/capital/flown.js`’s ship (claim 7797205178, item 3). |
| unseen | all of it | judged in software GL only. |

## 1. One ship, one battle

**The engagement is held by the place and its fleet.** The owner, 17 December (#3001, 7798163618): “Also for combat if we shoot at a star destroyer or cruiser or whatever it causes ties to come out and they attack you etc and we have groups of star destroyers or whatever cruiser dependent on the universe/galaxy and main character deployed at certain systems etc”. So an engagement is not only the flown capital’s. It is held by the group of capital ships that stands at a system (§5c), and is made the first time anything there fights. The visitor’s own ship is one of its ships, in one of two ways:

- **A capital with her stations.** The `flown(hull)` holder, as now: every order goes through its `give`.
- **A fighter.** The fighters’ own combat flies it; the engagement only knows where it is, its side, and what it fired.

A flown capital with no group where she is gets a group of one, herself, and a foe line brought by the map’s arrival rule, as `capitalRoam.js` brings one today. Every view and every rule below reads the one engagement of the place, in a new pure module, `src/lib/capital/engagement.js`:

```
engagementAt(place, { group, seed }) → engagement   made on first asking, kept by the place's id (a system, or a
                                                    flown capital's own spot off any system) for the page's life
engagement.join(visitor)                         { kind: 'capital', holder } | { kind: 'fighter', id, side, at }
engaged(hull) → engagement | null                the engagement the flown capital is in, beside flown(hull)
engagement.ship                                  the flown(hull) holder when the visitor flies a capital; every
                                                 order still goes through its give
engagement.battle                               who is out there and every bolt (today's battle.js state, moved)
engagement.sides                                { ours: [ship], theirs: [ship] }: each capital with its helm,
                                                sections, systems, bay and state (§3, §4, §5)
engagement.phase                                'quiet' | 'approach' | 'exchange' | 'decision' | 'ended' (§3)
engagement.step(stamp)                          the one step, on the frame's own timestamp (§1, the clock)
engagement.drain(reader) → [event]              each reader keeps its own cursor into one list (§6)
engagement.end → null | { how, why, at }        §4
disengage(place)                                forgotten: a test, a page left
```

It is stepped once a frame, whoever calls it first. The tour steps it from `tour.js` whatever room is drawn (as it steps `fight.step` today). The map steps it from its scene while the flown hull is a capital ship.

**The clock.** The tour and the map each keep a time of their own, and both are mounted at once while the visitor is below (`ShipLift` holds the map). So neither’s time is the engagement’s. `step(stamp)` takes the frame’s own timestamp (`performance.now()`’s milliseconds, which the runtime’s one loop hands every world), works out its own `dt` from the last stamp it saw, and clamps it to 0.1 s (a tab hidden for a minute does not fight a minute in one step). A stamp no later than the last does nothing. The engagement’s time (`t`, on every event and on `ship.end`) is its own sum of those steps. `engagement.test.js` holds two callers on different clocks, a frame apart and in either order, stepping it once.

**A fighter against a capital: the space-combat design’s four points.** That design (`docs/superpowers/specs/2026-12-15-space-combat-design.md`, §6) makes a fighter go for a capital’s own parts (`lib/capital/systems.js`), and asks four things of this lane. Each is met here:

1. **`target` takes a part as well as a ship.** It does already: `orders.js`’s `target` takes `{ id, part }`, held as `ship.targetPart`. The engagement’s foes keep their systems and sections (§4, piece 7), so a part picked by the fighter’s sight is the same id the batteries lay on.
2. **Each battery says whether it bears on the pick now, and how hot it is.** The reading’s `batteries` give it: a signed angle inside or outside the arc, heat and reload as meters, a state (§6, “What the UI reads”).
3. **`fire` hands back each bolt’s muzzle, way and kind, without an event a shot.** Every bolt carries `born`, `muzzle`, `velocity`, `kind` and `by` (§6), so the one drawing of bolts draws a turbolaser as it draws a cannon.
4. **Point defence takes its targets from the sight’s own list of what is on you.** The engagement takes `threats`, an ordered list of fighter ids, from the fighters’ combat (`onYou`’s order). Each point-defence battery takes the first one in its arc. `fight.mark` becomes the player’s way of putting one at the head of that list (piece 9).

**Why `src/lib/capital/`.** The layers (`docs/health/RULES.md`) let `src/runtime` and `src/components` import `src/lib`, never the other way, and a world imports another world only through its `shared/` face. The tour (`src/runtime/imperial/`) and the map (`src/components/universe/`) both have to read the one battle, so its state and its step live in `src/lib/capital/`, pure, tested, in metres and seconds. Neither imports the galaxy: the side to fight (`src/components/galaxy/shared/capital.js`’s `foeSide`, its kinds, guns and names) is handed in by whoever mounts the engagement, as the tour’s page already hands it to `fight.arm`.

**What moves, and what stays where it is.**

| today | becomes | how |
| --- | --- | --- |
| `runtime/imperial/capital/battle.js` (pure) | `src/lib/capital/battle.js` | a plain move; the old path a re-export of the same names, so no caller changes in that pull request |
| `damageRules.js`’s `strikes`, `takeHit`, `sensorReach` (pure) | `src/lib/capital/strikes.js` | the same; `MOUNTS` and the Destroyer’s gun mounts stay in the tour, handed in |
| `foeLine.js` | `src/lib/capital/line.js` (§2) | `lineFrom` kept, written over `layLine`, until its last caller moves |
| `fight.js` | the tour’s view of the engagement | keeps what is the tour’s: the station’s seat (`manned`), the gun mounts a view finds on the hull (`mounts`), the mark, the world stood off, `nextPart`, `nextTarget`. Its `battle` and `step` become `engagement.battle` and `engagement.step`. |
| `battleCapitals.js` with `wars.js`’s `TURRETS` (the map builder’s; the third fight, found by the guns’ count, #3327) | the engagements of the map’s battles: each battle a place with its fleets | today 20 kinds are armed at 123 points, each firing turbolasers at ships and flak at fighters from a bare point, by rules of its own, with no gun drawn. Its capitals become an engagement’s ships, and its rules go: their guns are their own rows (below, “Whose the guns are”), fired by the engagement’s rules. A ship drawn through `loadFoe` brings her guns with her. What stays is the map builder’s: the battle’s director, its stages and its scene. |
| `capitalRoam.js` (map builder’s) | the map’s view of the engagement | its own foes, hit points and capsule hit are replaced by the engagement’s, read × `MAP_METRE`; it keeps the models it loads (`loadFoe`), the bolts’ drawing and its arrival rule (`ROAM.first`, `every`). The map builder makes this change against the module once it lands. |

**What each view does.** A view reads the engagement, draws it in its own frame and gives orders through the ship’s holder. The bridge glass and a battery’s seat draw in the ship’s frame (`space.js`’s `fromShip`), the fighter outside and the map in space. The map multiplies by `MAP_METRE` at the moment it draws, and the engagement never holds a map unit. A hit is a hit wherever it is seen: the hull struck on the map is the system struck on the deck, because there is one `systems` and it is the holder’s.

## 2. A line that makes sense

Every place and size is in metres on the one ruler, `src/data/hulls.js` (`HULLS[kind].metres`). A ship’s beam and height come from its own parts row: the `body` box of `lib/combat/shipParts.js`, which is in the hull’s unit frame, times its metres. `beamOf(kind)` and `heightOf(kind)` in `line.js` read them, and a kind with no row is refused (`line.test.js` holds it for every kind `foeSide` can hand in). Nothing is placed by a hand-tuned number in metres where a length or a beam gives it.

**Each ship’s use in a line comes from its own guns.** `bearingOf(kind, guns)`: where the weight of its heavy batteries points. Each heavy battery’s mount and arc are read (the ship’s own hardpoints, `capitalHardpoints.js`’s `gunsOf`, handed in; `lib/capital/batteries.js`’s `layoutFor` for a hull with none). The bearing is the angle off the bow at which the most of them bear at once, and `weight` is that count over all of them.

- **Bow-bearing** (the answer is within 35° of the bow): a wedge hull whose heavy guns cross ahead. It fights bow-on, so it points at its target.
- **Beam-bearing** (within 35° of either beam): a long hull whose guns are along its sides. It fights broadside, so it sails across its target’s bearing.
- **Screen** (a hull under `SCREEN_LENGTH`, 400 m, or a hull of mostly point-defence guns): an escort. It stands between its capitals and the enemy’s fighters and its point defence is the line’s.
- **Carrier** (a hull whose parts row has hangars, whatever else it is): it launches and recovers (§5), and keeps back from the line by `CARRIER_BACK` of the range when it has escorts to screen it.

**The function a scene lays a side with:**

```
layLine(side, { at, toward, range, seed }) → [{ id, kind, role, bearing, station: [x, y, z], heading, metres, beam }]
  side:   { ships: [{ kind, metres?, guns?, name? }], fighters: [{ kind }] }   (foeSide's shape)
  at:     the line's guide, metres in space;  toward: the unit way to the enemy;  range: the heavy guns' fighting range
```

- **The guide** is the side’s largest capital, at `at`. On our side the guide is always the flown ship (`guide: 'flown'`): she is where the visitor put her, and `layLine` never moves her. When a battle gives her allies (one of the galaxy’s battles with capitals on our side), they are laid round her by the same rules, her heading the line’s, and their captains keep station on her as she manoeuvres.
- **Bow-bearing ships form an echelon toward the enemy.** Each stands back from the one before by its own length plus `GAP`, and out to the side by its beam plus `GAP`. No ship’s forward arc then crosses another hull, and each one’s bow points at the enemy line.
- **Beam-bearing ships form a line ahead across the enemy’s bearing.** Each follows the one before at a distance of half of each length plus `GAP` (the two hulls’ ends never closer than `GAP`). They are stepped up and down by a quarter of their heights, so that a battery on the far side of a hull still has sky.
- **A mixed side puts its beam-bearing line on the guide**, with the bow-bearing echelon on the flank nearer the enemy’s fighters.
- **Screens** stand `SCREEN_OUT` of the range out toward the enemy, spread across the line’s front at four of their own lengths apart. One of them stays at each carrier, a carrier’s length off its hangar side.
- **`GAP`** is the larger of 300 m and a quarter of the larger hull’s length. It is the room a 3° a second turn (`helm.js`) needs to come round without fouling a neighbour. `line.test.js` holds that no two laid hulls’ boxes meet, for every pair of kinds the galaxy can hand in, at every heading. The Lean proof is §7.
- **Fighters are not laid.** They are in their bays (§5) until launched.

The map builder calls the same `layLine` for the map’s line and for the galaxy’s (`capitalFoes.js`), multiplying by `MAP_METRE` as it places. That is the answer to the galaxy’s ships not standing at one metre and lines not laid by width (`left/galaxy/the-galaxys-worlds-and-the-executor-are-not-at-the-one-metre.md`).

**Ships manoeuvre under their own helms.** Every capital on both sides has `helm.js`’s `helmFor({ length, mass })` and `stepHelm`, the same inertia the player meets at the wheel, with its engines’ share from its own systems. Its captain is a pure rule, `src/lib/capital/captain.js`. It makes a decision every `CAPTAIN_EVERY` (0.5 s), one ship a step in turn (time-sliced), and the decision is a course like the player’s (`{ yaw, pitch, throttle }`), never a teleport:

1. **Keep station.** Off its station by more than its own length, it steers for the station.
2. **Bring the guns to bear.** In range of a target, it turns until the target sits at its bearing (bow-on for a bow-bearing ship; the nearer beam for a beam-bearing one), and holds there.
3. **Keep the hurt side away.** Each ship keeps `wear: { port, starboard, fore, aft }`, the damage it has taken on each face (a hit’s point in the ship’s frame says which). When one beam’s wear passes the other’s by `TURN_AWAY` (a third of the hull’s strength), a beam-bearing ship wears round to show the other beam: a full turn at its helm’s rate, minutes for a long hull, during which its guns bear less. A bow-bearing ship shows the less-worn bow quarter.
4. **Close or open the range.** It closes toward `range` while its side is stronger (§3’s strength), and holds or opens it while weaker.
5. **Its decision** (§3): withdraw, strike or fight on.

**It ends.** Rule 4 alone can stall (two sides each waiting for the other) or chase for ever (a faster side opening, a slower one closing). Two rules prevent this. First, a side whose strength has stayed under two thirds of the other’s for `GIVE_WAY` (90 s) withdraws as a side. Second, if no heavy bolt has struck either side for `STALL` (120 s) while both are in sight, both sides close to `range` whatever their strength. The engagement is meant to last this long: the approach under 2 minutes, the exchange 3 to 8, the whole under 12. A fight still going at `LONGEST` (15 minutes) is a failure of these rules, not a fourth end, and the bench fails on it.

The player’s own ship has no captain while the player commands it. At any station but command (and in the fighter), `officer.js` (the bridge officer) is its captain, and it now takes the same five rules through the holder’s orders, as it already levels the ship and heaves to.

**Whose the guns are.** The guns of every capital ship are a builder’s of their own in this lane (`session_01P9RHcRc3wEsfojtAYCM79Z`; #3001, 7798489721, on the owner’s words in 7798238728). That builder owns `runtime/imperial/capital/turretsAim.js`, `foeAim.js` and `destroyerGuns.js`, and `lib/capital/destroyerHardpoints.js`. It is where a gun’s own shape and place become a part of a ship’s parts row, so that a gun can be laid on, struck and knocked out as a part. The hit shapes are settled with the destruction lane in that comment’s §2. This design keeps the rules of gunnery and the fight (`batteries.js`, `gunnery.js`, `battle.js` and the rest).

**A foe’s guns fire by their own kind.** Today every foe gun fires a heavy bolt, though the kit’s point defence and ion guns are drawn as what they are. The guns builder makes `gunsOf(kind)` give every ship’s guns as rows, the Destroyer’s eight houses included: the gun’s kind (`heavy`, `ion` or `defence`), its mount, its size and its muzzles. It posts the row’s shape on #3001. `enemyFire` and the captains read those rows:
- point defence fires at fighters only;
- ion fires at shields;
- heavy fires at ships;
- every bolt leaves the gun’s own muzzle, on the gun’s arc, at its kind’s speed, reload and heat (`batteries.js`’s `KINDS`).

The change in the rules is this lane’s, in piece 5 (the line and its captains). Its pieces read the guns’ mounts and arcs from those files, and ask on #3001 before a line in them changes.

**Struck by parts, not spheres.** Where a bolt lands is the destruction lane’s: its hit shape gives the point (`lib/combat/hulls.js`, `drawnHull.js`), and this lane writes no second hull shape. What stood there is this lane’s: the ship’s parts row names the section, the system or the gun at that point. A gun stands above the plating, so a bolt is tested against two things: the hull’s shape, and each gun’s own box at its mount, turned by the gun’s train at that moment. The nearer wins (#3001, 7800149028). A bolt that misses the drawn hull and every drawn gun strikes nothing. A broken section stays on the ship as a ruin. Its collider does not change and it still stops a bolt; only `breaks-up` and `ship-lost` take the hull apart. The sphere stays only as the cheap first test, before the shape is tried.

## 3. Phases, and how a ship decides

**The engagement’s phase** is read from the state each step, never set by hand. The change from one phase to the next is an event.

| phase | while | what it means |
| --- | --- | --- |
| `quiet` | no enemy within `SIGHT` (20 km) | no engagement; the ship’s alarm is the tour’s own |
| `approach` | an enemy capital within `SIGHT`, none within its heavy guns’ range of ours | the lines form and close; the alarm goes to alert; launches begin (§5) |
| `exchange` | a capital of either side within the other’s range (`RANGE_HEAVY`, 8 km, where a heavy bolt at 600 m/s takes 13 s and a lead is still worth laying) | the batteries fire, the fighters go for systems, sections and systems fail (§4) |
| `decision` | any capital has struck, withdrawn, broken up or been lost | the rest re-weigh their strength each decision and may follow it |
| `ended` | §4’s end | nothing more is fired; the bay recalls |

**Strength.** A side’s strength is the sum, over its capitals still fighting, of hull left × working heavy batteries × (shields up ? 1.5 : 1). It is worked out once a second. A captain closes while its side’s strength is at least the other’s, and opens the range when it is under two thirds of it.

**How a beaten capital ends.** Its captain decides each turn of the decision loop, from its own state alone:

- **It breaks up** when its hull is spent, or when two of its hull sections have broken. That is the destruction lane’s to draw, by its mass (`hulls.js`’s `massOf`, `metres`): the event says which sections went first and where.
- **It strikes** when it cannot run and cannot fight: its engines are out and its heavy batteries are all out or its shields are down with under half its hull left. A struck ship stops firing, stops its engines and drops its shields. It can be taken in the tractor’s hold (the `tractor` attack), and it is no longer fired on unless it fires.
- **It withdraws** when it can run and is losing: its engines work, its hull is under 35% or two of its systems are out, and its side’s strength is under half the other’s. It turns away and opens the range at its best speed. Past `SIGHT` it is gone, and the event that names its leaving is where the ships, animations and effects lane’s jump will later be called (7797225944, §3).
- **Otherwise it fights on.**

A foe’s captain is one of the living cast only when the cast offers one (`src/lib/npc/encounter.js`’s `offer`, with its `why`). Its ending is written to the ledger through `end()`, as `downed` (broke up), `fled` (withdrew) or `drawn` (struck). No new line is written for a known character. Anything said at a phase or an end comes from what the crews already have (`src/components/galaxy/battleCrews/destroyer.js`’s `won` and `lost`, through the page), and where they have nothing, nothing is said.

## 4. The end

The engagement ends once, in one of three ways. Each is an event carrying `how` and `why`, and once ended it stays ended until the engagement is made again.

| end | when | the ship | the bay | what is given |
| --- | --- | --- | --- | --- |
| **won** | no enemy capital is still fighting within `SIGHT`: each has broken up, struck or withdrawn. `why` says which was last; enemy fighters with no carrier left strike or flee, and are not waited for | batteries cease fire; the alarm the end leaves is alert, then none after 60 s (`outcome.js`’s `alarmAfter`); the crews go on repairing at double the crews (`stepShip`’s `crews: 4`) until every system is past `BACK_AT` | recalls every squadron (§5); fighters home by the mouth are counted back, and those killed are written off the complement | `ship.end`: `{ how: 'won', why, t }`; the `fight-end` event; the helm the visitor’s again |
| **lost** | the ship can no longer fight or live: two of its three hull sections broken, or every core system out at once (`systems.js`’s `CORE`, today’s “nothing happens”) | dead in space: helm, batteries and launches refused (`why: 'lost'`); the destruction lane draws her end from the event, by her mass, the sections that went first leading; the alarm the end leaves is red for good | a launch is still allowed for `ABANDON` (90 s) if the hangar works and a fighter is ready: the visitor’s way off. Then nothing launches or lands. | `ship.end`: `{ how: 'lost', why, t }`; the `ship-lost` and `fight-end` events; every refusal `'lost'` (a launch not until `ABANDON` has passed). In the fighter, landing is refused and the visitor flies on. After the destruction lane’s end has played, the page begins a new engagement on a fresh ship (`flown.js`’s `holder.begin`; the tour from its standing orbit, the map with the visitor in the fighter or at the last station, the map builder’s) |
| **broken off** | the ship has opened the range past `BREAK_OFF` (25 km) from every enemy capital still fighting and held it for 20 s; or the lane’s jump, when it is called, takes her out | damage stays as it is, and the crews go on repairing | recalls; a squadron not home within `RECALL` (120 s) is written off | `ship.end`: `{ how: 'broken-off', why: 'range', t }`; the alarm alert, then none after 60 s |

The ship lost is the one end the destruction lane must draw. The engagement gives it the event (§6) and draws nothing.

**The alarm is a field given, not a rule edited.** `alarmAfter(ship.end, t)` gives the alarm an end leaves (null while there is none, and the systems’ own alarm stands). `shipState.js`’s `alarmOf` is the inside builder’s and reads it: the one line it needs is posted on #3001 (7797960817). What is shown of an end (its words, its cause, the way to the hangar) is the combat UX lane’s, read from `ship.end` and the refusals’ codes.

## 5. The hangars are in the fight

**A bay has a complement.** `lib/capital/hangar.js` keeps the player’s fighter today; the bay becomes the ship’s, with:

- `complement`: fighters aboard, by kind, at the start;
- `ready`: in the racks and able to launch;
- `out`: a list of the squadrons out, each with its fighters, its task and its state;
- `lost`: fighters written off;
- `cycle`: the launch and recovery under way at each mouth.

Six fighters make a squadron (`SQUADRON`, as `attackRules.js` has it). The Destroyer’s complement is the site’s own figure, four squadrons and the player’s own fighter. It is revisited when the inside builder counts the racks the hangar room holds (claim 7797205178, item 4). An enemy carrier’s complement is two squadrons for each hangar its parts row names, of its side’s fighters (`foeSide`’s `fighters`).

The player’s fighter is one of the complement. Launching it takes one from `ready`; landing it gives one back.

**Launch cycle.** One fighter at a time through each mouth, every `LAUNCH_EVERY` (3 s), by the one carrier launch (`lib/flight/carrierLaunch.js`’s `launchAt`, as `sortieRules.js` uses it). Each forms up `FORM_UP` (400 m) out along the mouth’s axis until its squadron is whole, then goes to its task. A squadron launched leaves `ready` at once and is counted `out`.

**What fighters go for.** A squadron is sent:

- by the `squadrons` attack (the player’s order, at command);
- by the officer or a foe’s captain, at the `exchange` phase while it has squadrons ready.

Its task is one of:

- **escort**: keep within 2 km of its carrier and engage fighters that come inside it;
- **strike**: go for a named system of an enemy capital (shields first, then the batteries bearing on its own side, then engines), aiming at that system’s box;
- **screen**: meet enemy fighters before they reach its own capitals.

An enemy strike goes for the flown ship’s systems by the same rule. That is “fighter swarms go for your systems”, made a rule.

**Recovery, by the bay’s real mouth.** A recalled squadron flies to the mouth (the Destroyer’s `sortieRules.js`’s `MOUTH`; an enemy carrier’s, its parts row’s hangar box and axis). It comes in through `hangar.js`’s `landingOk` funnel one at a time every `RECOVER_EVERY` (5 s) a mouth. No fighter is put back in the bay from anywhere else.

**Losses.** A fighter killed is written to `lost`, and its squadron fights on with the rest. A squadron with no fighters left is gone. Its kills and losses are events, so the cast’s ledger can count them for the side.

**A hangar out** (`effectsOf(...).launches` false):

- it launches nothing (`why: 'hangar'`) and recovers nothing;
- the fighters out hold off the mouth at `FORM_UP`, and land when the hangar is repaired past `BACK_AT`;
- if the fight ends with them still out and the hangar still out, they are written off after `RECALL`;
- an empty bay refuses with `'empty'`; a lost ship refuses with `'lost'`.

## 5b. A capital ship answers being shot

A capital fired on does not sit and take it, and she does not empty her bays at the first bolt. Her answer is a ladder, in `src/lib/capital/answer.js`, pure and tested. Every rung is a rule of her own state, never a script.

**Her alert** is one name from a closed list, in the reading for the UX lane:

| alert | when | what she does |
| --- | --- | --- |
| `calm` | nothing has fired on her or her group for `CALM_AFTER` | stands as her deployment says (§5c) |
| `alert` | a bolt has struck her or passed within `NEAR` (one of her lengths) | her guns that bear lay on whoever fired; her ready flight is warmed (its first fighter at the mouth) |
| `flight` | fire kept up (`KEPT`: more than three hits inside 20 s), or damage past `MARK_FLIGHT` (5% of her shields and hull together) | one flight (`FLIGHT`, three fighters) launches at whoever fired |
| `squadron` | damage past `MARK_SQUADRON` (15%), or a flight of hers shot down | a squadron (`SQUADRON`, six) launches |
| `battle` | a system out or a section broken | every squadron ready launches; her own guns fight by arc; the rest of her group is called to her (each at `alert`, then by its own rungs) |

She climbs a rung at once and comes down one at a time, a rung every `COOL` (60 s) with no new provocation. `battle` comes down only when the engagement ends.

**Out of the bay, never out of nowhere.** A launch goes through §5’s cycle: one fighter at a time through each mouth of her parts row, every `LAUNCH_EVERY`, at its true length on the ruler. Each fighter has the carrier’s velocity added to the launch’s own, and forms up at `FORM_UP` before it goes. How many she has is her complement (§5); an empty bay or a hangar out launches nothing, and says so as an event.

**Handed to the fighters’ own combat.** A launched fighter is not flown by this lane. At the end of its form-up it is handed to the fighter combat that already exists: the map’s hunters (`src/components/universe/`) and the galaxy’s wings. It is handed with:

- its kind, side and carrier;
- its place, heading and velocity;
- its target, whoever fired;
- its leash.

From there it flies, hunts and is shot down by the same rules as any fighter. This lane decides when, how many, from where, the leash and the recall, and writes no second fighter mind. Its engines are the ships, animations and effects lane’s, and its death is the destruction lane’s.

**How many press at once is not how many leave the bay.** The top rung empties a Destroyer’s bay, up to twenty-four fighters, and the visitor may be alone in an X-wing. How many engage the visitor at the same moment is the cast’s, not the ladder’s: `pressure.js`’s budget and the hunters’ own cap. The ladder’s fighters beyond that cap fly escort on their carrier, inside `LEASH`, and take a place in the hunt only when one opens (a hunter shot down or recalled).

What provoking a capital ship alone is meant to be: dangerous, and escapable. A pilot who fires and then runs past the leash gets away. The bench holds it: over 20 seeds, a pilot who fires on a garrisoned Destroyer for 10 s and then runs straight out escapes past `LEASH` in at least 12. The fight bench’s existing lines (`scripts/ai-e2e/fight-bench.test.mjs`) are not loosened.

**Who flies them.** The pilots are the living cast’s (`docs/superpowers/HANDOFF-living-cast.md`). A launch asks `src/lib/npc/encounter.js`’s `offer` for them (`why: 'escort'` from a garrison, `'hunt'` once she is at `squadron`), and how hard they press is `pressure.js`’s. No new line is written for a known character.

**Whose side.** Who counts as having fired on her is read from the sides the site has: `src/components/universe/sides.js` (the crews’ sides) and the galaxy’s oath. Firing on your own side’s ship is answered the same way, a rung at a time. The ladder takes a `hostile(by)` answer handed in by the scene, so `src/lib/` imports no world.

**Standing down.**
- **The leash:** her fighters hunt within `LEASH` (8 km) of her. Past it they turn for home.
- **The recall:** her fighters are recalled when whoever fired is gone (shot down, jumped, docked), beaten, or out of reach (beyond `LEASH`) for `GIVE_UP` (45 s).
- **Coming home:** recovered through the mouth (§5), one at a time.
- **Remembered:** the alert decays (`COOL`), and the provocation is written to the cast’s ledger as the encounter’s end (`encounter.js`’s `end`), so what the visitor did is remembered by whoever flew.

**Its numbers are a first setting.** `NEAR`, `KEPT`, `MARK_FLIGHT`, `MARK_SQUADRON`, `FLIGHT`, `COOL`, `CALM_AFTER`, `LEASH` and `GIVE_UP` are in true metres, seconds and shares, tunable in one place, `answer.js`’s `ANSWER`.

**Its tests** (`answer.test.js`):
- a stray bolt gives `alert` and launches nothing;
- each rung’s mark launches what it says, and no more;
- a hangar out or an empty bay launches nothing;
- the alert climbs at once and comes down a rung a `COOL`;
- a fighter is handed over at the mouth with the carrier’s way on it;
- the leash and the recall;
- a friendly bolt reads as the sides say.

## 5c. Fleets stand at systems

**Each world keeps its own rows, in one shape.** Who stands where is data, not a scene. The shape and its one checker (`checkRow`) are in `src/lib/capital/deploy.js`. Each world keeps the rows for its own systems, because `src/lib/` holds no world’s systems and a world is an island (`docs/health/RULES.md`):

- the galaxy’s rows are in `src/components/galaxy/fleets.js`;
- the universe map’s own rows (the home system, the fandoms’ systems, the Rick and Morty sector) are in `src/components/universe/fleets.js`.

A row is one system of one universe or galaxy:

```
{ system, war?, fleet: 'empire' | 'republic' | 'separatist' | 'rebel' | …, ships: [{ kind, count }], stance: 'garrison' | 'patrol' | 'blockade', standOff }
```

- **`fleet`** names whose fleet it is, in the names `capitalFoes.js`’s `FIRE` already uses. Whom it fights is not in the table. It is read from `sides.js`’s sides by crew and `src/components/galaxy/battles.js`’s `TEMPLATES`, so there is no second list of who fights whom. A garrison to one crew is a patrol hunting another.
- **`ships`** are kinds with their rows on the ruler, `src/data/hulls.js`.
- **`stance`** says what the group does with no provocation:
  - **garrison:** holds off the world and answers by the ladder;
  - **patrol:** moves along the system on a seeded track and starts at `alert` to a crew it hunts;
  - **blockade:** holds across the way in, and any ship of a hostile crew raises it to `alert` on sight.
- **`standOff`** is the distance from the world’s surface, in metres. The default is one of the guide’s lengths above the top of the world’s air.

**Laid by the line, the same for every pilot.** `src/lib/capital/deploy.js`’s `standAt(row, world)` turns a row into the group’s ships at their places. Its seed is the system’s own id, never a clock or a pilot, so two pilots at one system see the same ships in the same places. Each pilot’s fight with them stays their own (§7, “Multiplayer”). The ships are laid through `layLine` (§2), at true lengths and widths, facing the stance’s way. The map builder places them on the map and in the galaxy with it, multiplied by `MAP_METRE`.

**Its tests** (`fleets.test.js`, `deploy.test.js`):
- every kind has its row in `hulls.js` and a model that loads. A kind with no model is refused, and nothing is built in its place. A kind built in code from boxes (`hulls.js`’s `code: true`) is not a model either (the owner: “no polygons and low models”). The fleets that cannot stand yet for want of one are in `docs/superpowers/left/universe/capital-fleets-without-a-model.md`;
- every system named exists in its universe or galaxy;
- no two hulls of a laid group meet;
- how a row reads for each crew comes from `sides.js` and `TEMPLATES`;
- a level draws every ship of a group. It cuts by distance and by a lighter cut of the model, never by leaving a ship out (`docs/health/RULES.md`, “Every level is the same picture”);
- every row fits its level’s budget for a fleet in view.

**The budget of a fleet in view.** One Destroyer on Ultra is about 770,000 triangles with her instanced parts, so a group of four is three million before anything else is drawn. A deployment in view is held to `FLEET_BUDGET`, by level. It is met by distance (each ship’s cut chosen by its size on the screen) and by the models’ lighter cuts, never by a ship left out. These are first settings, tunable in `deploy.js`:

| level | triangles | draws |
| --- | --- | --- |
| Ultra | 3,500,000 | 400 |
| High | 2,000,000 | 300 |
| Mid | 900,000 | 200 |
| Low | 450,000 | 120 |

`deploy.test.js` lays every row of both worlds at the stand-off its stance gives. It holds the sum of the cuts each level would choose against that level’s row. The frame time of the largest group is asked of the RTX 5090 with the map builder’s first picture.

## 6. Events are the seam

Everything that happens is an event: a plain object, `{ type, t, at, by, to, weight, ...fields }` (the shape the combat UX lane asks of every fight, 7797711278 §0). `t` is the engagement’s time. `at` is where it happened, in metres in space, and where it is on a ship, in that ship’s own frame too (`local`, with the `system` or `section` there). `by` is who did it and `to` whom it was done (`'flown'`, a foe’s id, a fighter’s). `weight` runs from 0 to 1 and comes from the rules’ own numbers: a hit’s damage over its kind’s greatest, a break’s or a ship’s end by her mass over the largest hull’s. `ship` names whose it is (`'flown'` or a foe’s id) and `side` whose side (`'ours'` or `'theirs'`). A hit on the flown ship carries `from`, where it was fired. The fields below are each event’s own, beside these.

**The table.** `src/lib/capital/events.js`, tested, holds each type with its fields. It is only ever added to: a type is never renamed or removed, and a field is never taken away. Its test holds every event the engagement gives against it. The destruction lane draws from it, and the combat UX lane and the decks’ consoles read it.

**Today’s events, kept as they are:**

| type | fields | given by |
| --- | --- | --- |
| `hit` | `at, kind, foe, shield, flak?` | a bolt on a foe (`battle.js`) |
| `kill` | `at, kind, foe, flak?` | a foe gone. Kept for every foe, a capital’s too: piece 8 gives `breaks-up` beside it, never in its place, and `fightDraw.js`’s fireball moves to `breaks-up` only when the destruction lane says so |
| `spent` | `at, kind` | a bolt at the end of its range |
| `part` | `part, out, foe, at` | a bolt on one of a foe’s guns |
| `struck` | `system, at, local, kind, shield` | an enemy bolt on the flown ship |
| `fighter-hit` | `at, kind, damage, from, by` | an enemy bolt on the flown fighter |
| `section-break` | `id, at: [[x, y, z]], local` | a hull section of the flown ship broken |

**Added, each in the piece that gives it:**

| type | fields | piece |
| --- | --- | --- |
| `phase` | `from, to` | 2 |
| `ship-lost` | `ship, at, metres, mass, sections: [id] (broken, first first), heading, velocity` | 2 |
| `fight-end` | `how: 'won' \| 'lost' \| 'broken-off', why, ship` | 2 |
| `system-out` | `ship, side, system, at, local` | 2 |
| `system-back` | `ship, side, system` | 2 |
| `section-break` | adds `ship, side` (a foe’s too) and `lost: [system]` (what stood in it) | 7 |
| `launch` | `ship, side, kind, count, fighters, mouth: { at, axis }` (in space), `to` (whom they are sent at) | 3 (given by #3330 for the squadrons’ attack: which bay, how many and at whom, so the fighters are seen coming out, the UX lane’s ask, 7798623827), then every launch of piece 6 |
| `formed` | `ship, squadron, task, target?` | 6 |
| `recovered` | `ship, fighter, squadron` | 6 |
| `refused` | `ship, order, why` | 6 (a launch or a landing refused, for the words) |
| `fighter-lost` | `ship, side, fighter, squadron, at` | 6 |
| `wears` | `ship, side, from: 'port' \| 'starboard' \| 'fore' \| 'aft', to` | 5 (a ship turning its hurt side away) |
| `alert` | `ship, side, from, to, by` (who provoked it) | 6b (the ladder’s rung changing) |
| `handed` | `ship, fighter, kind, side, at, heading, velocity, target, leash` | 6b (a launched fighter handed to the fighters’ combat) |
| `recall` | `ship, squadron, why: 'gone' \| 'beaten' \| 'reach' \| 'end'` | 6b |
| `stand-down` | `ship, side, to` (the alert it came down to) | 6b |
| `strikes` | `ship, side, at` | 8 |
| `withdraws` | `ship, side, at, heading` | 8 (the jump’s call later) |
| `breaks-up` | `ship, side, at, kind, metres, mass, sections: [id], velocity` | 8 (beside `kill`) |
| `attack-begin` | `attack, by, target, part?, at, ends` | 3 (a heavy attack ordered: the tractor’s hold and the orbital strike are drawn and announced from it) |
| `attack-end` | `attack, by, target, why: 'done' \| 'target' \| 'system'` | 3 |
| `ram` | `ship, by, at, local, energy, section?` | 9 (a fighter into a capital’s hull, through `lib/combat/flight/impact.js`, the crash design’s §1) |

**A shot is not an event.** A capital fires hundreds a minute, so its muzzle flash and its sound are read from the bolt itself, not from an event a shot. Every bolt in `battle.bolts` carries `born` (the engagement’s time it was fired), `muzzle` (where it left the barrel, in space) and `by`. A view draws a flash and plays a shot’s sound for each bolt whose `born` falls in the frame just drawn.

The `fightDraw.js` split (the look into `fightFx.js`, called through one table keyed by these types) waits on 7797225944 being agreed. The table itself is all `src/lib/capital/` and does not wait.

**What the UI reads.** `src/lib/capital/reading.js`, beside the rules, pure and tested, is the one read-only face the combat UX lane draws from. It works nothing out that the rules do not, and the UI works nothing out again. It gathers what is scattered today (`shipState.js`’s `readout`, `attackRules.js`’s rows, `fight.bearing`, `damageRules.js`’s `outWords`) into one shape, without a second copy of any of them. It has three kinds of value:

- **A meter** is `{ value, max }` (or a share from 0 to 1), read once a frame and written by the reader through refs, never kept as React state.
- **A state** is one name from a closed list, never flags to combine.
- **A refusal** is the `refused` event, with its why as a code.

`read(engagement, { station, now }) → reading`:

| part | what it gives |
| --- | --- |
| `ship` | heading and speed; the turn **ordered** beside the turn **she is making**, and the engines’ share (so the lag of a long hull shows honestly); shields; each system and each hull section, with its health as a meter and its state, one of `'whole'`, `'hurt'`, `'out'`, `'mending'` or `'broken'`; the alarm (`alarmAfter`, or the systems’ own) |
| `incoming` | who is firing on her: each foe’s bearing and range from her, and each heavy bolt laid on her with its seconds to impact |
| `batteries` | each battery’s kind, its arc, where it is laid, its heat and reload as meters, its state (`'ready'`, `'loading'`, `'hot'`, `'locked'` or `'out'`); the target’s angle **inside or outside** the arc as a signed angle, and a bolt’s flight time at the present lay |
| `targets` | each foe’s kind and true length (`hulls.js`), range and bearing, shields and hull as meters, its own sections and guns with their states, and whether it is in an arc of ours |
| `bay` | the complement, ready, out, launching and coming home as counts; a row for each fighter (id, state, seconds left in that state); for the visitor’s own fighter coming home, the landing’s three tests as numbers against their limits (speed against `BAY.slow`, the distance off the axis against the mouth’s half size, the angle against `BAY.cone`) |
| `attacks` | each heavy attack: ready, or the seconds to wait; its refusal’s code when it cannot be given |
| `engagement` | the phase; the objective as a code with the id of the thing it points at (`'close'`, `'target'` and the foe, `'recall'` and the squadron, `'abandon'` and the hangar); the end with its cause |
| `orders` | the orders the held station may give now, each with its refusal’s code or none, so that the prompt and the input map read one list |

Its test holds each part against a made battle, and holds that reading twice changes nothing.

## 7. Tests, the check, the frame and the rest

**Tests.** Each rule gets its test first, beside its file.

| file | what its test holds |
| --- | --- |
| `engagement.test.js` | one engagement a hull; two callers on different clocks step it once a frame; a stale stamp does nothing; `dt` clamped; two readers each drain every event once |
| `strikes.test.js` | a bolt laid on each gun’s box knocks out that gun and no other; a bolt that misses the drawn hull and every drawn gun strikes nothing; a broken section still stops a bolt |
| `line.test.js` | every kind `foeSide` hands in has a length and a beam; no two laid hulls meet at any heading; the guide is the largest; screens stand forward of the line; the same seed lays the same line |
| `captain.test.js` | a ship off station steers for it; a beam-bearing ship holds its target on its beam, a bow-bearing one on its bow; a worn beam is turned away; no course asks more than its helm gives |
| `outcome.test.js` | each end’s condition and its fields; it ends once; a struck ship is not fired on; won waits for no fleeing fighter |
| `hangar.test.js` | the complement counted out and back; no recovery but through the mouth; a hangar out refuses both; losses written off |
| `events.test.js` | every event the engagement gives is in the table with its fields and a `weight` from 0 to 1; the table is only added to (a snapshot of its names) |
| `reading.test.js` | each part of the reading against a made battle; reading changes nothing; every state is one of its list |

No existing test is loosened.

**The check.** `scripts/capital-check.mjs` gains a step for each piece in a browser:

- the end in each of its three ways, forced through the dev hook the tour already has;
- a squadron launched, fighting, recalled and landed, counted;
- a section broken on each side, with what stood in it out;
- a line laid and turning to bear.

Each shot has a ship of known size in it (the Destroyer at 1,600 m beside a TIE at 7.24 m), as the owner’s scale rule asks.

**The frame.** The step is plain state changed in place, as `battle.js` is already.

- **Time-sliced:** the ship’s batteries three a frame (as today); the captains one a step, every 0.5 s each; the fighters’ choices a quarter of them a frame.
- **Capped:** bolts at `BOLTS_MAX` (800 live; the oldest spent first); events at `KEEP` a reader.
- **Batched in the draw:** each kind of bolt is one instanced draw a side, as `fightDraw.js` does.
- **Measured:** `scripts/capital-check.mjs --bench` steps full battles in Node (two lines of six capitals and four squadrons a side, at 30 steps a second, the officer in command). It fails over 1 ms a step on CI’s runner, and gives the frame-time chart of a full battle the brief asks for on the owner’s RTX 5090.
- **Its outcomes:** over 20 seeds of the galaxy’s own sides, it prints how many fights are won, lost and broken off, the time to each end, and the longest approach and exchange. It fails if any fight is still going at `LONGEST`. A table where every fight is won, or every fight is lost, is not a line that makes sense, and the manager judges the balance from it.

**Seeded.** The engagement’s random draws come from its `seed`, so a check run twice gives the same battle.

**Touch, on a tablet.** The engagement adds one order: `recall`, at command, beside the `squadrons` attack, with its refusals (`'hangar'`, `'none-out'`, `'lost'`). Its button, its touch target and its tablet step are the combat UX lane’s, which reads it from the reading’s `orders`. Phones stay on Classic.

**Multiplayer.** The engagement is each pilot’s own, as the map’s roaming capitals are today. Nothing new goes over the wire, and a bolt of yours meets no other pilot. The four `Multiplayer` jobs run on every piece that touches the map.

**Proofs.** `proofs/Proofs/Capital.lean` (`docs/superpowers/left/universe/capital-ship-rules-proved-in-lean.md`):

- the helm’s bounds;
- `layLine`’s spacing (with `GAP` as laid, two hulls’ boxes never meet);
- the bay’s count (complement = ready + out + lost, at every step);
- the end’s once-only.

The toolchain is tried at piece 9. If it cannot be fetched here, a left note says so.

**The numbers are a first setting.** `SIGHT` 20 km, `RANGE_HEAVY` 8 km, `BREAK_OFF` 25 km, `FORM_UP` 400 m, `GAP`, `GIVE_WAY`, `STALL` and `LONGEST` are in true metres and seconds on the ruler. Whether they read is judged on the RTX 5090’s frames: a 1,200 m cruiser is under 9° across at 8 km. They are tunable in one place, `outcome.js`’s `ENGAGE` (the line’s own, `GAP` and `SCREEN_OUT`, in `line.js`’s `LINE`), and each test reads them from there rather than repeating a number.

## 8. The order of the pieces

The manager’s order, changed where this design needs it. Each piece is a pull request, its rules and tests first, then its step of the check.

**Who builds what.** The map builder (`session_01P9RHcUR7DMLidYLzsvmfYp`) needs two pieces first, and builds them to this design as written:
- `src/lib/capital/line.js` (`beamOf`, `heightOf`, `bearingOf`, `layLine`) with its test, the first half of piece 5;
- `src/lib/capital/deploy.js` and the two tables of deployment rows, piece 6c.

This design is their contract. If the map builder finds it wrong, it says so on #3001 and the design is changed. The engagement builder keeps everything else: the engagement module, `captain.js` and the two rules that end a fight, hulls struck by their boxes, the bench with its outcomes, squadrons, the answer ladder, sections, the decision and the rest.

1. **This design.**
2. **The fight’s end** (#3303). `outcome.js` (the three ends and the flown ship lost), the `phase`, `system-out`, `system-back`, `ship-lost` and `fight-end` events from `fight.js`, the end on the ship, `alarmAfter`. Events and states only.
- **The battery’s sight split out** (agreed in 7797711278 §1). `capital/batteryView.js`’s sight moves into a file of its own, which becomes the UX lane’s on merge, as a plain move with nothing changed. `sortieView.js`’s chase camera follows the same way after `tour.js` (the inside builder’s).
3. **What the UI reads and the events table.** `reading.js` and `events.js`, holding today’s events and piece 2’s with `weight`, `by`, `to`, and `attack-begin` and `attack-end`, and the bolts’ `born` and `muzzle`. This is the UX lane’s first need, and it waits on nothing. The move of the look out of `fightDraw.js` into `fightFx.js` follows in its own pull request, with no pixel changed (the check’s shots before and after).
4. **One battle.** `battle.js` and the strike rules moved into `src/lib/capital/`, the engagement held beside the flown ship on the frame’s stamp, and `fight.js` made its view. Then a post to the map builder so `capitalRoam.js` and the map’s battles (`battleCapitals.js`) can become views of engagements too.
5. **The line and its captains** (`line.js` the map builder’s; the rest the engagement builder’s). A foe’s guns firing by their own kind from `gunsOf`’s rows (with the guns builder’s rows landed); `line.js`’s `layLine` (our side round the flown ship), `bearingOf`, `beamOf`; `captain.js` with the two rules that end it; hulls struck by their boxes; the bench with its outcomes. The map builder then lays the map’s and the galaxy’s lines with it.
6. **Squadrons out and home.** The complement, the cycle, the tasks, recovery by the mouth, the losses and the refusals.
6b. **A capital answers being shot.** `answer.js`, the ladder, with its tests: the launch decisions, the hand-off at the mouth, the leash, the recall and the stand-down, written to the ledger. The engagement held by the place (§1) comes in with it, since a fighter must be able to start one. Mine: rules in `src/lib/capital/`. The map builder’s: a shot on a capital on the map or in the galaxy starting her answer, and the handed fighters given to the hunters.
6c. **Fleets at systems** (the map builder’s). `fleets.js` (the table, in `src/components/galaxy/`) and `deploy.js`’s `standAt` (in `src/lib/capital/`), with their tests. Mine: the table and `standAt`. The map builder’s: the fleets drawn at their systems on the map and in the galaxy.
7. **Sections on both sides.** What stood in a section goes with it. Foes are struck on their own sections from `shipPartsCapitals.js`’s rows through `sections.js`, said on #3001 before that file is touched.
8. **The decision.** Strike, withdraw, break up, with the cast’s ledger written.
9. **The rest.** The officer’s own attacks, point defence by threat, the orbital strike’s fall, the tractor’s hold, the `ram` event, then `proofs/Proofs/Capital.lean`.

## Not in scope

- How any of it looks: the destruction lane’s, from the events.
- What is on the screen, the camera in a fight and the input: the combat UX and UI lane’s, from the reading.
- The jump in and out: the ships, animations and effects lane’s, called from `withdraws` once it is asked for.
- The map’s scene and the galaxy’s placing: the map builder’s, with `layLine`, `standAt` and the engagement.
- How a launched fighter flies, hunts and dies: the fighters’ combat that exists (the hunters, the wings), the ships, animations and effects lane’s motion and the destruction lane’s library.
- A fight aboard (boarders): undesigned, and shared with the saber lane first (7797225944, §2).
- Anything saved past the page’s life: an engagement is forgotten when the page is left.
- Battlefront.
