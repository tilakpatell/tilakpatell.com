# The path on foot in code: the hands, people, the fight on foot and the duel’s door

Part of [the path on foot in code](../2026-12-17-the-path-on-foot-in-code.md), read at `main` `a4b7b463c` on 17 December 2026; the branches read at their heads that day, from their merge-base with `main` (`git diff a4b7b463c...origin/<branch>`). A path written `branch:` is on the branch named in its section. `U/` is `src/components/universe/`, `S/` is `src/components/galaxy/surface/`.

Answers questions 6 to 9 of the brief; the galaxy’s grounds (D), the one ground a visitor can fight on today, have [a part of their own](galaxy-fight.md) at the same depth. The hands of grounds B and C are in [their part](grounds-b-c.md), those of D to F in [theirs](grounds-d-h.md), ground A’s in [its own](ground-a.md).

## 6. The hands: the table of actions, and what each ground would change

The combat UI lane’s table is on `claude/combat-ui-hands-table` (#3346). Its foot rows (`branch:src/lib/input/actions.js:201-222`):

| id | kind | keys (`e.code`) | controller | touch |
| --- | --- | --- | --- | --- |
| `forward`, `back` | axis, walk ±1 | `KeyW` `ArrowUp`, `KeyS` `ArrowDown` | ly− , ly+ | `hud-stick` |
| `turnLeft`, `turnRight` | axis, turn ±1 (and the mouse) | `KeyA` `ArrowLeft`, `KeyD` `ArrowRight` | rx−, rx+ | `hud-stick` |
| `stepLeft`, `stepRight` | axis, sideways ±1 | `KeyQ`, `KeyE` | lx−, lx+ | none |
| `run` | hold, may toggle | `ShiftLeft` `ShiftRight` | lt | `universe-boost` |
| `jump` | hold | `Space` | a | `universe-climb` |
| `fire` | hold (and the left button) | `KeyF` | none | `universe-fire` |
| `nextTarget` | press | `KeyT` | none | `universe-target` |
| `board` | press | `KeyG` | x | `fc-board` |
| `second` | hold | `KeyV` | none | none |
| `swap` | press | `KeyX` | y | `universe-view` |
| `gadget`, `vent`, `emote` (hold), `firstPerson` | press | `KeyB`, `KeyR`, `KeyZ`, `KeyP` | none | none |
| `todo` | press | `KeyL` | b | none |
| `goIn` | press | `Enter` | none | none |
| `out` | press, fixed | `Escape` | start | `hud-menu` |

Its faces: `actions.js` `ACTIONS`, `actionsOf(fight)`, `actionOf(fight, id)`, `isKeyCode(code)`, `FIGHTS` (flight, gunner, helm, battery, sortie, duel, foot: :33), `PLACES`, `KINDS`, `PAD_INPUTS`, `MOUSE` (:33-46, :225-236); `remap.js` `defaults(fight)`, `bindingsOf(fight, changes)`, `rebind`, `reset`, `clash(bindings, fight)`, `writeStore`, `readStore`, `STORE_VERSION` (`branch:remap.js:11-20`, :40-102); `caps.js` `keyLegend`, `learnKey`, `BUTTON_CAPS`, `capOf(fight, id, { hand, bindings, family, layout, learnt })` (`branch:caps.js:8-23`, :35-62); `padShape.js` `shapeAxis`, `shapeSticks`, `triggerOn`, `readPadSettings`, `PAD_DEFAULTS` (a dead zone of 0.18: `branch:padShape.js:9-19`). The table’s foot defaults are the universe map’s keys as found; a controller has no row for fire, the target, the second power, the gadget, the vent, the wheel, first person or going in.

| ground | read today | what reading the table would change |
| --- | --- | --- |
| A, the universe map | `FOOT_KEYS` keyed by `e.key` lowercased (`U/scene.js:434-436`); `footKey` a switch on letters (`z`, `1` to `5`, `b`, `f`, `r`, `t`, `x`, `v`, `p`, `enter`: :7446-7520), `G` before it (:7310-7321); the controller by fixed `ly` `lx` `rx` `lt` `a` in `footInputOf` (`U/footInput.js:24-43`) and `FOOT_PRESSES` x → out, y → swap, b → the list (:21) | `e.code` mapped through `bindingsOf('foot', changes)` to an action’s id, the switch on ids not letters; `footInputOf` takes the bound halves of the pad (through `padShape`); `FOOT_PRESSES` from the table; the `state.keys` names (`up`, `left`, `strafeL`, `boost`, `jump`) mapped from the table’s ids; `FootHint.jsx`’s `<kbd>`s from `capOf` |
| B, a generated planet | already `KeyboardEvent.code` lists through `src/runtime/input.js`’s `bind`: `WALK_KEYS`, `WALK_AXES` (`src/components/expanse/flight/landing.js:88-101`), read at :394, :407 and `module.js:754-755` | the least work: build `WALK_KEYS` from `bindingsOf('foot')` (forward, back, turn, step, run, jump, board, swap, fire); the pad and touch are read apart (`snap.tapped`) |
| C, a station | the same `FOOT_KEYS` and `footInputOf` as A, with `dockKey` before them (`U/scene.js:6176-6215`) | as A; and `E`’s two meanings settled (`stepRight` in the table, board or open in `dockKey`) |
| D, the galaxy | its own `KEYS` by `e.key` (`S/scene.js:203`): `Shift` run, `Z` crouch, `E` act, `N` social, `F` fire, `R` throw, `C` block, `X` dodge, `G` power, `V` second, `B` emote, `P` view; its pad apart (`S/surfacePad.js:30`) | the table has no galaxy foot: it needs rows first (a fight of its own, or rows with `maps: ['galaxy']`); and five keys clash with `foot`’s: `X` swap / dodge, `B` gadget / emote, `R` vent / throw, `Z` emote / crouch, `E` step right / act |
| E, F | `routeDock` and `footInputOf` aboard (`U/aboard/walkRoute.js:8`); the tour’s own keydown (`src/runtime/imperial/tour.js:596-624`), no controller | rows for the tour’s keys (`E` enter, `V` swap, `O` outside, `M` plan, the power keys) do not exist |
| the duel (#3285) | `branch(3285):src/components/universe/duel/duelInput.js:8-21` | disagrees with the table’s duel rows (`actions.js:175-194`): a guard on `R` (the table: none), a push on `E` (no row), a strike on the controller’s X (the table: RT). One of the two is to be corrected |

## 7. People

### Who can do what, by module

`src/lib/npc/`: `persona`, `peoples` (roles, a `trader` among them; relations ignores, hunts, fears, trades: :21-22), `ledger`, `story`, `lines`, `offline`, `encounter`, `pressure`, `cadence`, `world`. `src/lib/ai/`: `body`, `conversation`, `desktopSocial`, `disposition`, `dispositionStore`, `flightSocial`, `influence`, `needs`, `perception`, `population`, `react`, `search`, `social`, `socialFocus`, `spatial`, `squad`, `steer`, `talk`, `tree`, `utility`, `vec`, `index`. The living cast’s hand-off: its lanes A (the rules) and F are done, B to E and G are left (`docs/superpowers/HANDOFF-living-cast.md:3`, :22); a piece of E is already wired (the galaxy’s fight on foot reads the hit budget: `S/footPressure.js:1-9`, `S/boltPlay.js:111`, `S/scene.js:709`).

| what a person does | where it lives |
| --- | --- |
| stand, walk a round | the galaxy’s `S/actors.js` (routines, slots, bands); a home station’s `homeCast.js` `createWalk`, `stepWalk`; the crowd’s walkers (#3342) |
| look, turn | `src/lib/ai/react.js:40-63` (greet, say, hit, down, gunfire, win, fire, caught, alert); `greetStep` (`U/places/homeCast.js:379`) |
| talk | `src/lib/ai/talk.js`: `talkTarget` (reach 3 m, a cone of 1.2) and `onTalk → { line, react: { event: 'say', hold }, look, face }` (:11-30); a home station’s `talkNear`, `TALK` 2.4 m (`homeCast.js:168`, :360) |
| how a talk is drawn | `src/runtime/hud/Bubble.jsx:3-10` (by `HomeSay.jsx:19` and the towns); the galaxy’s `SocialChoices.jsx` over `actorSocial.js:3-29` (`reachable` 3.2 m and a clear ray; greet, ask about their day, apologise); the map’s landed residents `choose('talk' | 'greet' | 'challenge')`, a challenge buying 30 s of quiet (`U/landings/resident.js:21-36`, reached from `U/footScene.js:3525-3531`); a generated planet’s toast ([B](grounds-b-c.md)) |
| trade | never opened by a person: a station’s stall or market spot (`U/places/StallDialog.jsx`, `MarketTab.jsx`, `marketPress.js:1-11`); `peoples.js`’s `trades` and the `trader` role are data no trade screen reads |
| flee | the galaxy’s `actors.js` `b.flee` (:176-189); `population.react → flee | gawk | hold` (`src/lib/ai/population.js:30`) |
| fight | the galaxy’s `S/hostiles.js`; the map’s troopers (`U/foot.js` `march`); the duellists (`S/duellists.js`) |

**A shot fired near them.** The galaxy: `hear()` sends a townsman running, a stall keeper into its `scared` clip where it stands, a trooper to his blaster, the head turned for `HEARD` 3 s (`S/actors.js:16-19`, :559, :590); `disposition.js` remembers a shot at 0.35 and a blast at 0.65, and the scare passes (:8, :15); [the galaxy’s part](galaxy-fight.md#7-people-and-a-shot) has the radius, each role’s answer and who turns hostile. The ambient shock `SHOCK.shots` (a reach of 45, 3 s, fear 0.6, arrivals kept off 30 s: `population.js:98-102`) is used by `U/traffic.js` alone. **The universe map on foot:** no bystander answers a shot; only the mate (scared by a squad, `U/footScene.js:2764-2766`) and the leaves and knocks. A generated planet: nothing ([B](grounds-b-c.md)). The station crowd (#3342): nothing.

### The stations’ crowd (#3342, `claude/stations-crowd`)

On `main`, `src/lib/three/crowd.js` gives `{ group, ready, update(t, eye), dispose, boneOf }`, a person being `{ body, x, y, z, face, scale, clip, rate, phase, speed, shirt, legs, cloth, paint, hold }` (:17-43). The branch adds the caller’s own bodies (`bodies: { [id]: { url, lo?, h } }`), a `tone` per copy and `bakeBody`’s `given`, and four files under `U/places/`:

- `crowdPlace.js` `placeCrowd`: a person `{ id, body, tall, scale, tone, room, x, y, z, yaw, does, group?, stops? }`, `does` one of talk, sit, queue, lean, work, walk, stand (`branch:crowdPlace.js:17-46`).
- `crowdShare.js` `crowdOf`, `roomCount`: a count a room; `LEVEL` shares from low 0.4 to ultra 1 (:24-82).
- `stationCrowd.js` `createStationCrowd` → `{ root, ready, count, update(dt, me), bodies(), solids(), people(), release(id), restore(id, at?), scatter(from, to, { r }), dispose() }` (`branch:stationCrowd.js:16-31`, :137-201). `people()` gives `{ id, body, room, x, y, z, yaw, tall, r, does, held }` (:93). `release(id)` stops drawing one and hands back its snapshot with scale and tone; `restore` draws it again, at `{ x, z, yaw, room }` if given. `scatter` sends everyone within r to the nearest goal; nothing calls it (:21-28: the characters lane’s to decide).
- `dockScene.js` builds it, adds `bodies()` to the walker’s folk and `solids()` to the walk’s, and calls `update(dt, { x, z })`.

| a read-only face would carry, for | what is there | what is missing |
| --- | --- | --- |
| avoiding people | walkers as circles `{ x, z, r }`, still people as `{ room, circle { x, z, r, y0, y1 } }` (`bodies()`, `solids()`); walkers already step aside for `me` (:150-155) | nothing |
| being noticed | `yaw`, `does`, `room` in `people()` | any attention, perception, shock or disposition: a member does nothing because of the visitor but step aside (:21) |
| `take` and `give back` (7800712672) | `id`, the snapshot from `release` (body, place, pose, scale, tone), `held`, `restore(id, at)` | the current clip and phase (`clipOf`, `phaseOf` exist, :50, :67, and are not in the snapshot) and the `group` (whom they talk with) |

## 8. The fight on foot

### Numbers

| | value | where |
| --- | --- | --- |
| your health, the map | 100; heals 9 a second once 4 s have passed since a hit | `U/foot.js:51-52`, `U/footScene.js:2816` |
| the skill tree on foot | `hurt` a factor of 1/health; heal, damage, heat, cool, spread multipliers | `U/foot.js:61-62` |
| the mate | 100; down 4 s, heals 12 a second, never dies | `U/footLife.js:25`, :67-76 |
| the map’s troopers | `hp` in hits: a gromflomite 2, a cop 3, a gazorpian 6 (melee, 18 damage), a stormtrooper 2, a scout 2, a probe 3 (calls a squad after 8 s), a rebel 2, a Morty guard 1, and more; each with speed, fire interval, range, spread; 8 to 12 damage of your 100 | `U/foot.js:66-88` |
| a bolt | 60 m/s, 1.6 s, a hit within 0.55 m | `U/foot.js:48-50`, :91 |
| the weapons’ one table | `WEAPONS` (`damage` in hits, `every`, `spread`, `heat`, `cool`, `range`, `zoom`, `burst`, `pellets`, `beam`, `stream`, `climb`, `charge`); `SWUNG` (a saber: 3, 2.4 m, an arc of 1.1; Artoo’s arc); `armOf`, `PICKABLE`, `SHOW_KILLS` | `src/lib/arms/hand.js:8-64` |
| heat and the vent | `SHOT_FLOOR` 0.24, `VENT` [0.35, 0.55] with a 1.6 s lock, `COOL_WAIT` 0.45 s, `spreadAt` (× 0.45 aiming) | `src/lib/arms/handRules.js:20-69` |
| the gun on foot | `footWeapon`, `press`, `heatView → { value, locked, vent }`, `swingHits` | `U/footArms.js:44`, :68, :115, :119 |
| your health, the galaxy | 100, 12 a second × the perk; `hurt(n, from, who)` | `S/scene.js:1251`, :2872-2905, :3904 |
| the galaxy’s deploy classes | 150 or 200, an enforcer 300: shown on an assault’s deploy card, never applied (your health is always 100) | `S/troopers.js:27-30`, :91 |
| the galaxy’s hostiles | `hp` in hits (1 by default; a stormtrooper 2, `src/lib/arms/hand.js:8`), `shield`, `stagger`; `absorb` takes the shield first; `guard` is drawn and never lowered | `S/activity/activity.js:211`, :629-634; `S/hostiles.js:48-52` |
| the game’s damage to the site’s hits | `GAME_HP` 75, `toSite` | `S/abilityRules.js:43-44` |
| a generated planet | no enemies, no health: a bolt, Rick’s portal, the harvest beam | `src/components/expanse/flight/walkerArms.js:1-26` |

### The aim and its help

`src/lib/combat/aim.js` (:1-31, :176-185): `aimPoint`, `assist`, `friction` (0.55 over a target), `lead`, `snapped`; the cones (inner, outer, cap, radians): a mouse 0.02, 0.05, 0.01; a controller 0.05, 0.14, 0.03; touch 0.09, 0.21, 0.05 and a snap. `U/footAim.js` (in `src/components/universe/`, not `src/lib/combat/`) casts the camera’s ray from the chest, bends it inside the cone and prefers the lock while the lock is in the cone: `{ at, target, locked, dist, ray }` (:45-58), used by `aimNow` (`U/footScene.js:1630-1640`). The map’s lock `S.lock` is set by `aimAt` (a cone of 0.5: `U/footScene.js:2692-2693`, `U/foot.js:577-593`), cycled on `T` (`U/footScene.js:3475-3476`), set by `lockOn(id)` (:3479). The galaxy’s is a toggle, `createLockOn`, on by itself within 14 m on a coarse pointer (`src/lib/combat/lockOn.js:15-45`, `S/surfaceLockOn.js:1-11`). The map’s troopers lead a moving target, spread the first shot 2.5× (`FIRST`) and never fire through a solid (`U/foot.js:464-480`, `accuracy.js:19`).

### A hit, and a death

| who | a hit | a death |
| --- | --- | --- |
| you, the map | `hurt()`: health down, `S.knock` (its direction), a flinch on the head or chest (30 % the head), emits `{ foot, hurt, damage }` | at 0, the phase `down`, every trooper killed, the squad cleared, `down`; after `LAND.fall` 2.6 s you stand at the ship at full health, `up` (`U/footScene.js:2860-2877`, :2566-2578, :186) |
| a trooper, the map | `strikeTroop`: hp − damage, `hitAt`, `knock`, `blow`, the reticle’s `landed`; a reaction on the head (top 20 %) or the chest | `alive = false`, `fallSide`, `how` (portal, freeze, shrink… from `SHOW_KILLS`), emits `kill { kind, by, how }` (:2947-2961); the fall `die.back`, `die.fwd` or `die.blown` by knock and blow (:207-213; `U/footScene.troops.test.js:10-40`); bodies drawn :3076-3121 |
| a trooper shoved | carried along and lifted, no aim or fire till it lands (`U/foot.js:495-507`, `U/footScene.js:2963-2967`) | |
| the mate | `mateHit`, a flinch | `matedown`, up after 4 s (`U/footScene.js:2851-2859`) |
| you, the galaxy | `hurt()`: the dodge’s share, rage’s soak, the perk, 0.3 of shake, `{ type: 'health', value }`, a flinch, `activity.hitYou(who)` | in an assault `off = 'down'`; in a chase back to 100 (`S/scene.js:2872-2905`) |

### The troopers’ minds, and how hard it is

The map’s `march` (`U/foot.js:415-489`): each trooper goes for the nearest target, closes to its `hold`, backs off inside 0.6 × hold, sways sideways shooting; `aim` 0 to 1, up in 0.25 s, down in 0.6 s; fires at a cooldown ≤ 0, aimed within 0.25 rad, the target within 1.4 × hold; with no clear line it looks again 0.3 s later. A squad comes 30 to 55 s after a clear: 2 + squads + a random few, at most 5 (`U/footScene.js:2754-2767`, :2804-2807). The galaxy’s hostiles are another system: perception, utility, cover, flanking, search, tokens (`S/hostiles.js:55-86`, :128).

**How hard:** the map has no setting, a fixed scatter and `FIRST` (`U/foot.js:476`). The galaxy: `createFootPressure(level)` (`S/footPressure.js:23-64`: a base wait of `LEVELS.base × 4.4`; `createTrack` turns your movement into `straightFor`, `jinking`, `boosting`; `shotFor` → hit or miss), on `src/lib/npc/pressure.js:23-45` (`LEVELS` easy, normal, hard, outlaw, each `{ tokens, settle, base }`; `PRESSURE` straight × 0.5, jink × 2, boost × 2, within 20 m × 0.5), called by `S/boltPlay.js:111`, made with `'normal'` written in (`S/scene.js:709`).

### Abilities, melee, what is felt, what is drawn

- **Abilities.** The map: a pair a crew member on `G` and `V` (push, repulse, detonator, fulminate, overcharge, medpack, hop, sprint, jetpack; Artoo’s rockets and patch-up, 35 healed, 25 s: `U/footAbilities.js:1-45`); `tilesOf → [{ key, slot, id, name, left, full, on }]` (:86-92); `blastOn`’s damage falls from 1 to 0.4 (:139-143); played by `U/footAbilityPlay.js:34`. The galaxy: `ABILITIES`, 19 `KINDS`, `JET` (a 2.2 s tank), `LIGHTNING`, `CHOKE`, `RUSH`, `STUN` 1.6 s (`S/abilityRules.js:87-176`).
- **Melee.** The map’s `swingAt`: at most two troopers with a blade, one with Artoo’s arc (`U/footScene.js:1702-1721`). `U/footStrokes.js` plays the Seven Forms clips `Right_Hand_Sword_Slash`, `Left_Slash`, `Thrust_Slash`, `Attack`, `Charged_Slash` on the upper body and returns the stroke’s length, or 0 when the scene draws its own cut (:16-69). **No Seven Forms rule runs on foot:** `src/lib/combat/sevenForms.js`, `sevenFormsAi.js`, `sevenFormsFight.js` are imported by no scene (only `src/lib/three/sevenFormsAnim.js` is, by `src/runtime/imperial/deckPerson.js:25` and `footStrokes`’ callers). The galaxy’s duellists use `src/lib/combat/duel.js` and `saber2017.js` (`S/duellists.js:1-30`).
- **What is felt.** `src/lib/feel/`: `feelOf(kind, weight, settings)` → shake, kick, pause, slow, rumble, film; the foot’s rows `parry`, `perfectParry`, `guardBroken`, `hitOnYou`, `finisher`, with `kill` and `shotLands` shared (`events.js:52-75`, :92-118); `createKick` (`kick.js:16`), `createRumble` (`rumble.js:31`). **Nothing on `main` imports it** (no file outside `src/lib/feel/`). The map uses its own kick and `impact` (`U/footScene.js:2922`), the galaxy `state.shake` (`S/scene.js:2877`); #3341 moves the two maps’ fight shakes onto it.
- **What is drawn.** `U/FootHint.jsx:8-41`: hint text, `W A S D`, `F` fire, `G` and `V`, `Enter`; the pad’s LS, RS, A, Y, X; touch’s words. The kit: `src/runtime/hud/Arms.jsx:3-9` (the gun’s name, heat, the vent’s mark), `Abilities.jsx:1-8` (a tile an ability, its cooldown), `Vitals.jsx:1-4` (label, percent, bar), the reticle; wired on the map at `U/UniverseMap.jsx:474`, :489, :535. The galaxy and C-137 draw `RmHud.jsx:472-494`.

### What a read-only face for the fight’s screen could give today (7800716474’s shape)

The map’s `info()` is `U/footScene.js:3534-3563`.

| shape | datum | where |
| --- | --- | --- |
| meter `{ value, max }` | your health (`S.health` of `FOOT.health` 100); `info()` gives a 0 to 1 ratio | `U/footScene.js:3548`, `U/foot.js:51` |
| meter | the hurt flash, 0 to 1 over 0.4 s | :3549 |
| meter | the gun’s heat (of 1), with `locked` and `vent` | :3558, `U/footArms.js:115` |
| meter | an ability’s cooldown (`left` of `full`); the jet’s fuel of `JET.tank` | :3560, `U/footAbilities.js:91-92` |
| meter | the mate’s health (`S.mateSt.health` of 100), not in `info()` | `U/footLife.js:25`, `U/footScene.js:1289` |
| meter | a trooper’s hp of `TROOPS[kind].hp`, not in `info()` (which gives the troops’ `{ id, at }` and the lock’s `{ id, kind, at, size, dist }`) | `U/foot.js:67-88`; :3542, :3552 |
| meter | a trooper’s `aim` 0 to 1; a probe’s `watched` of `calls` 8 | `U/foot.js:456-462` |
| meter, the galaxy | health of 100; the lock’s hp, guard, stagger; heat; the jet (debug only) | `S/scene.js:4702`; the hostile’s bar `S/activity/activity.js:643-656` |
| meter, the duel’s rules | hp, stamina, posture through `view(f)`, each of 100 | `src/lib/combat/sevenFormsFight.js:55-75`, `sevenForms.js:26-29` |
| state, a closed list | the phase: `land`, `out`, `walk`, `down`, `board`, `lift` | `U/footScene.js:1850`, :2147, :2560, :2868, :3494, :2551 |
| state | a gun in hand, `locked`, first person, the wheel open | :3544-3556 |
| state | a trooper `alive`, `shove`, `called` | `U/foot.js:410`, :433, :457 |
| state | the mate down or up (`mateDown` 0 to 1) | `U/footLife.js:79-83` |
| state, the galaxy | `state.off` (`'down'`), dodging, sprinting | `S/scene.js:2893`, :4702 |
| event | emitted today: `hurt { damage }` (no by, no where), `kill { kind, by, how }` (no where, no to), `swing { gun, hit, by }`, `down`, `up`, `matedown { who }`, `squad { who }`, `called { by }`, `cleared`, `locked`, `vent`, `boom` | `U/footScene.js:2865`, :2959, :1719, :2875, :2577, :2857, :2763, :2802, :2807, :1731; `U/footAbilityPlay.js:122` |
| event, held but not emitted | at a bolt’s end: `e.at` (where), `e.bolt.owner` (by), `hitId` (to), `e.bolt.damage`; `strikeTroop` holds `where` (head or chest) and `dir`; a weight would be damage ÷ `FOOT.health`, or ÷ the trooper’s hp | `U/footScene.js:2905-2928`, :2947 |
| event | `impact { near }`, how close a bolt ended within 40 m | :2922 |
| event, the galaxy | `{ type: 'health', value }` alone; `hurt(n, from, who)` holds where and by inside | `S/scene.js:2878` |
| event, the duel’s rules | `{ type, by, to, dmg, bonus, at: [x, z] }` for strike, parry, block, guardBroken, crushed, hit, push, dodge, form, dead: the nearest to the shape asked | `src/lib/combat/sevenFormsFight.js:11`, :103-194 |

## 9. The duel’s door

**On `main`.** No saber duel is entered from the universe map: the blade there is a swing at troopers (`U/footScene.js:1702`), and `src/components/universe/duel/` does not exist. The one duel in an open world is the galaxy’s: a quest’s spawn with `hostile.blade` fences you in the same scene within `ENGAGE` 10 m and lets go past `LEAVE` 14 m (`S/duellists.js:55-56`, :89-90; wired from `S/activity/activity.js:161`, :593 and `missions/hvv.js:104`; the dev hook `duel()`, `S/scene.js:4627`). Nothing crosses because there is no door: the same `state.health`, the same camera and your own saber (`S/saber.js:100`) stay as they were. The Seven Forms rules are drawn by no scene. The Star Destroyer’s training room has no fight on `main` ([F](grounds-d-h.md)).

**#3285 (`claude/saber-fight-drawn-d0f908`)** adds `src/components/universe/duel/` (`roomDuel`, `duelRun`, `duelControls`, `duelInput`, `duelFighter`, `duelFigure`, `duelPose`, `duelPoser`, `duelCamera`, each with its test), `src/lib/three/duelGait.js`, `src/lib/three/inertialize.js`, `scripts/duel-shots.mjs` and `proofs/Proofs/Inertialize.lean`, and changes `src/runtime/imperial/training.js`, `tour.js`, `Interior.jsx` and `src/pages/DeathStarInside.jsx`. **The door:** at the training room’s console the prompt says “Spar”; `E` calls `spar()`, which loads `roomDuel` lazily (`loadDuel`); `tour.js` hands its frame to `current.fight(key, dt, stick)` while a fight is on.

| what crosses | how, on #3285 |
| --- | --- |
| who you are | fixed: always `'vader'` against `'default'`, the duelist (`branch:roomDuel.js:33`, :41-42) |
| your health | fresh, `createDuel`’s 100; the tour carries none in or out |
| the blade | each figure’s own model from `public/models/seven-forms` (`branch:duelFighter.js:1-4`) |
| the camera | the walker’s eye saved and put back at `end()` (`training.js`); the duel’s own three-quarter camera, sprung and kept inside the walls (`branch:duelCamera.js:1-22`) |
| the place | fixed: `START` you at [0, 2.6], the foe at [0, −0.4] (`branch:roomDuel.js:20`) |
| what comes out | `note()`, a line of text: Vader’s hp, his form, the duelist’s hp (:96-98) |

Nothing on #3285 links a duel to a walker on a world’s ground.

**#3282 (`claude/saber-rules-and-minds-60591d`)**: pure rules, nothing drawn, no door. New: `sevenFormsBench`, `sevenFormsBots`, `sevenFormsCast`, `sevenFormsFinish`, `sevenFormsForce`, `sevenFormsMind`, `sevenFormsMotion`, `sevenFormsRead`, `sevenFormsSquad`, `sevenFormsTell`, four Lean proofs, the design `2026-12-16-saber-combat-system-design.md`, a bench and `scripts/saber-bench.mjs`; changed: `sevenForms.js`, `sevenFormsFight.js`. `createDuel({ a, b, more, level, bounds })` takes several fighters on two teams; `fightStep` gains `tell`, `feint`, `whiff`, `evade`, `force`, `finisher`, `finished`, `interrupted`, `guardRestored`, each with `by`, `to`, `at`; a fixed step of 1/120 s (`STEP`), `HITSTOP`, `createClock`, `frames` (`branch:sevenFormsFight.js:1-26`, :67-69, :143); a Force meter (`sevenFormsForce.js`); finishers (`sevenFormsFinish.js`); `mindFor({ level, persona })` makes an opponent from the living cast’s persona and level (`sevenFormsCast.js`); several opponents take turns by the hit budget’s tokens (`sevenFormsSquad.js`). What a door from a world would hand it is therefore: the two teams’ fighters with a persona and a level, the bounds of the ground, and back out the events and the last `view(f)`.

## Where a doc says otherwise

- `docs/architecture/universe-fight.md:21` calls the Seven Forms rules the entry of a fight (`createDuel`, `fightStep`): true of the rules, but no scene on `main` runs them.
- `src/runtime/imperial/training.js:18`, :21 (comments) speak of “the fight’s blades and hologram”: none is on `main` (#3285 brings them).
