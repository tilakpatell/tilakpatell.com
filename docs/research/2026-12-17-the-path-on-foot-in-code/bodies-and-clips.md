# The path on foot in code: how a body is animated, its clips and its size

Part of [the path on foot in code](../2026-12-17-the-path-on-foot-in-code.md), read at `main` `a4b7b463c` on 17 December 2026. Answers questions 4 and 12. `U/` is `src/components/universe/`, `T/` is `src/lib/three/`.

**What could be checked, and what could not.** The names inside the committed GLBs were read from each file’s JSON chunk. Some packs are in the asset bucket and not in the checkout: the 2017 heroes’ bodies (Han, Luke, Chewie, Vader) and the packs `clips-han`, `-chewie`, `-vader`, `-npc`, `-additive`, `-stance-*` and `-emotes-*`. The checkout holds `clips-humanoid.glb` (31 clips), `clips-luke.glb` (46), `clips-astromech.glb` (6), and the `.lod1` bodies of the officer, the rebel, the stormtrooper, the scout trooper, the rebel pilot and the astromech. A cell marked *(bucket)* gives the name the code asks for, which could not be checked against a file here.

## The layers, from a file to a pose

1. **Loaders.** `gltfLoader`, `loadGLTF` (`U/footFigures.js:23`, :34); a Meshy figure `rigScene` (:332); a 2017 humanoid `loadWalrusBody`, `loadWalrusPacks` (`walrus.js:229`, :133: clips bind to bones by name); a 2017 body on its own rig `loadOwnRigBody` (`ownRig.js`); the Meshy cast `meshyCastCore.js:394-401`; the library `forFigure`, `borrowClips` (`T/clipLibrary.js:410`, :432); Seven Forms `parseStrokes` (`T/strokes.js:103`) and `readAnim` (`T/sevenFormsAnim.js`). A crew member’s bodies are tried best first by `bodyTries` (`bodyTries.js:21-33`): their own, then the site’s figure (`SITE_FIGURES`, Luke and Han only, :18), then a Rebel trooper (:19).
2. **The animator and the choice of clip.** `createAnimator` wraps one `AnimationMixer` (`T/animator.js:164`, :172), called by `rigged()` (`U/footFigures.js:152`). The upper, lower and arm layers are slerped by hand over the mixer’s result (`T/animator.js:86-93`, :149-155). `move` is the speed over a 6 m/s run (`U/foot.js:381`). The weights (`T/locomotion.js:189-191`): idle = 1 − smoothstep(0.04, 0.3, move), run = smoothstep(0.55, 0.9, move), walk the rest: in metres a second, the idle is gone by 1.8, the run starts at 3.3 and is whole at 5.4. Walking backward past 0.58π of the heading plays the walk in reverse (:178, :214). A missing clip gives its weight to the nearest present (:110-115).
3. **Blending.** Locomotion has no crossfade: the weights move continuously and both cycles keep one stride’s phase (`T/locomotion.js:209-221`). A one-shot fades 0.2 s (`T/animator.js:97`); between base states 0.3 s (:98); a stroke 0.06 s (`U/footStrokes.js:66`); `restance` swaps clips in place at their weight, with no fade (`T/animator.js:49-52`, :622); the crowd 0.35 s (`T/crowd.js:137`); the home folk’s chat 0.5 s (`U/places/homeFolk.js:286`).
4. **Stances by what is carried.** `carryStance` (`src/lib/arms/stance.js:37-43`): a saber on a set that fences → `humanoid` (the set as it came); any other saber → `blade`, the Seven Forms `GUARD` (:25-31), laid on by `bladeGuard.js` from `/models/duel/strokes-duelist.bin` (:18); a gun → its class’s stance, `p`, `t` or `l` (`walrusSets/stance.js:84-114`); an empty-handed 2017 figure → `locomotionFor` (:132), never the rifle’s walk. Who carries what: `src/lib/arms/carry.js:24-33`.
5. **Strokes.** `T/strokes.js` maps the 22-bone Mixamo source onto the Meshy rig (`MESHY_NAMES`, :97) or the 2017 rig (`GAME_NAMES`, :100) through `rigTarget`, `retargetFrame`, `strokeClip` (:181, :206, :227).
6. **Hands and IK.** `T/ik.js`: `elbowFor`, `rotateWorld`, `reach` (:24, :76, :89), used by `U/gunplay.js` and `T/locomotion.js`; the 2017 sockets, `Wep_Root` among them (`walrusRig.js:25`); `U/gunplay.js` hangs props through `attach` (:30).
7. **Figures on the GPU.** `T/gpuFigures/`: `skinFigure`, `createFigureBatch`, used by the Death Star’s inside (`scene/figures.js:59`) and the galaxy’s crew on the node renderer (`src/components/galaxy/surface/crew.js:42`).
8. **Crowds.** `T/crowd.js` bakes bones into textures with `strideRate`; on `main` only the Dickansh worlds use it (herocrowd, melacrowd, heroelephants). #3342 brings it to the stations ([people](fight-people-hands.md#the-stations-crowd-3342-claudestations-crowd)).
9. **Clips or code, by ground.** The universe (A, B and C, B through `src/components/expanse/flight/walker.js:339-341`): clips for every rigged figure; procedural legs only for the built ones (`builtFigures.js` `createGait`). The galaxy (D): clips for rigged figures; procedural for `figures.js`’s shapes (:3-4), `legRig.js`’s statues (:6-10) and `actors.js`’s gait (:479); `playerBody.js` is Rapier and no animation. Elsewhere `createGait` drives the legs: Mario 64, Middle-earth, the office, the Marvel worlds, the citadel, the Death Star’s TIEs.

## The skeletons

| rig | defined | who stands on it |
| --- | --- | --- |
| the 2017 game’s `Walrus_HumanMale` | `walrusRig.js:18` (`BODY`); `isWalrus` (`Spine1`, never `Spine02`) :48 | Han, Luke, Chewie, Vader, the officer, every trooper, the city’s civilians (`bodies.js:54-209`) |
| the 2017 game’s own rigs | `OWN_RIGS`, `walrusClips.js:189-296` (the astromech `Astromech_01_Ske`, :251) | Artoo, the B1 and B2, the Ewok, the probe, the tauntaun, the fauna |
| Meshy’s, 24 bones (`Spine02`, `Spine01`, `Spine`, a neck) | `T/clipLibrary.js:4-5`; `MESHY_MASKS` (`T/animator.js:86`) | Rick and Morty’s cast, Walt, Jesse, Hank, Tuco, the site’s `luke`, `han`, `vader`, `officer.glb`, `people/`, the office, `homeCast`’s `sw` rows, `troops/stormtrooper.glb`, the peoples’ biped |
| the owner’s Seven Forms, Mixamo’s 22 bones (hips 0.998 m on the duelist, 1.134 m on Vader) | `T/strokes.js:47`, :66, :91-95; the models `public/models/seven-forms/` | the Seven Forms duelist and Vader; the Imperial deck’s figure (`src/runtime/imperial/deckPerson.js:25`) |

**What moves a clip between them.** Meshy to Meshy: `retarget` (`T/clipLibrary.js:468`), the hips scaled by hipsY ÷ from, the rest of `BUILT`’s six bones fitted (:444). The UAL onto Luke’s Meshy rig: offline, `scripts/ual-bake.mjs`, with `UAL_REST` (`T/clipLibrary.js:372`). Seven Forms onto Meshy or 2017: `T/strokes.js` (above). 2017 to 2017: no retarget, bound by bone name (`walrus.js:5-13`, `clipsFor` :158); a guest’s whole pack by `scripts/guest-clips.mjs` (`walrus.js:34-36`). An own rig: none (`ownRig.js:6`). **Never:** a library or Meshy clip on a 2017 body (`library: false`, `U/footFigures.js:296`).

## The table of clips

The universe on foot (A, B, C). Clip names as the code or the manifest spells them. **R** is Rick’s borrowed walking set, retargeted: `rick-idle.glb` `Armature|Idle|baselayer`, `rick-walk.glb` `Armature|walking_man|baselayer`, `rick-run.glb` `Armature|running|baselayer` (`T/clipLibrary.js:44-46`; applied `U/footFigures.js:351`, :469-470). **L:** a clip of the library’s `CLIPS` (`T/clipLibrary.js`), on the Meshy rig. **H:** the 2017 humanoid pack, `clips-humanoid.glb` (committed). **P:** procedural. **n/c:** a clip exists and nothing on foot calls it. **—:** absent.

### Moving

| who | idle | walk | run | turn on the spot | start, stop | down a ramp or stair |
| --- | --- | --- | --- | --- | --- | --- |
| Rick, Morty (the Meshy cast) | their own `rick-idle` / `morty-idle.glb` `Armature|Idle|baselayer` | their own `…walking_man…` | their own `…running…` | P | P | — (the walk) |
| Walt, Jesse | R | R | R | P | P | — |
| Han (2017; a blaster, stance `p`) | `stance.p.idle` = `L_HM_Pistol_DeployScreen_Idle_01` / `P_HM_Pistol_StandIdle_01` (`stance.js:47`) *(bucket)*; else H:`idle` `L_Luke_Stand_Unarmed_Idle_01` | `C_HM_Pistol_Walk_Fwd_01` (`stance.js:49`) *(bucket)*; else H:`walk` `C_HM_Rifle_Walk_Fwd_01` | `C_HM_Pistol_Run_Fwd_01` *(bucket)*; else H:`run` `C_HM_Rifle_Run_Fwd_01` | P | P | — |
| Chewie (2017; a bowcaster, stance `t`) | `L_HM_Stand_Combat_IdleLoop` / `P_HM_Rifle_StandIdle_01` *(bucket)* | `C_HM_Rifle_Walk_Fwd_01` | `C_HM_Rifle_Run_Fwd_01` | P | P | — |
| Luke (the 2017 hero, who fences) | `clips-luke` `idle` `L_Luke_Stand_Idle_01` | `C_Luke_Stand_Walk_Fwd_01` | `C_Luke_Stand_Run_Fwd_04` | P | P | — |
| Luke on the site’s Meshy stand-in | Seven Forms `Sword_Parry` (`stance.js:26`) | `Walk_Fight_Forward` | `Walk_Fight_Forward`, quickened (`stance.js:29`) | P | P | — |
| Vader (the 2017 hero) | `HERO_SET('Vader')`’s first match of `L_Vader_Stand_Idle_01…` (`walrusClips.js:45`) *(bucket; the exact match unknown)* | `C_Vader_Stand_Walk_Fwd_01…` *(bucket)* | `C_Vader_Stand_Run_Fwd_04…` *(bucket)* | P | P | — |
| an officer (2017, a blaster) | as Han | as Han | as Han | P | P | — |
| Artoo (the astromech’s own rig) | `L_LW_Astromech_Stand_Idle_01_LW` | `C_LW_Astromech_Stand_Walk_Fwd_01_LW` | `C_LW_Astromech_Stand_Run_Fwd_01` | P | P | — |
| a stormtrooper, a rebel (2017, rifle `t`) | as Chewie | as Chewie | as Chewie | P | P | — |
| a scout, a rebel pilot (2017, blaster `p`) | as Han | as Han | as Han | P | P | — |
| a gromflomite, a cop, a Gazorpian (the Meshy cast) | their own `<kind>-idle.glb` `Armature|Idle|baselayer` | `…walking_man…` | `…running…` | P | P | — |
| a Morty guard | Morty’s | Morty’s | Morty’s | P | P | — |
| the DEA (`hank.glb`), the cartel (`tuco.glb`) | R | R | R | P | P | — |
| Jack’s crew, the probe (built) | P breathing (`gait.js`) | P `createGait` (`builtFigures.js:144`, :303) | P | P | P | — |
| a station’s regular (`homeFolk`) | L:`idle.calm` (`Idle_Loop`) or L:`look.short` (`homeMoves.js` `MOVES`) | L:`walk.ual` (`Walk_Loop`), or their own `<id>-walk.glb` | — (a pace of 1.15 m/s, `homeCast.js` `PACE`) | — | — | — |
| a townsperson where you land | the site’s figures: P standing (`office/people.js:306-312`); the cast: their own idle | — | — | — | — | — |

- **Turning on the spot** is procedural for everyone: `walk()` turns the facing at 2.6 rad/s with the feet still (`U/foot.js:43`, :250) and the locomotion turns the hips and leans into it (`T/locomotion.js:177-183`). Turn clips exist and nothing calls them: L:`turn.left` `Idle_Turn_Left`, L:`turn.right` (`T/clipLibrary.js:244-245`), L:`turn.around` `Turn180_L` (:226); H:`turn.left` `L_HM_Pistol_Stand_TurnLeftSlow90_01`; Luke’s `C_Luke_StandTurn_Left_01`.
- **Starting and stopping** are procedural, a pitch into the acceleration (`T/locomotion.js:184-186`). Not played: `stance.<k>.stop` `A_HM_<W>_Run_FwdToStand_01` (`stance.js:63`), the soldiers’ `loco.start` and `loco.stop` (`npc.js:210-211`).
- **Down a ramp:** no clip; the `out` phase drives `walk()` at a move of 0.6 (`U/footScene.js:2557`), so the walk plays.

### The weapon

| who | draw | aim | fire | reload or vent | a melee strike | block |
| --- | --- | --- | --- | --- | --- | --- |
| the Meshy crews (Rick, Morty, Walt, Jesse, the Meshy stand-ins) | P: `aim` 0 → 1, the arm brought up by IK (`U/gunplay.js:13-17`; `T/ik.js` `reach` :89); n/c L:`draw.shoot` (:325) | P IK; n/c L:`aim.pistol` (:89) | P, a spring’s kick (`U/gunplay.js:18-19`); n/c the reaction `fire` → L:`shoot.pistol` (`react.js:59`) | — (n/c L:`reload` `Pistol_Reload` :93, L:`reload.stand` :324) | a saber only: the Seven Forms strokes (below) | — (n/c L:`block`, `parry`, `sword.block`) |
| the 2017 crews and troops | P IK | the additive `add.aim.up`, `.down`, `.left`, `.right`, `add.aim.p.*` (`additive.js:18-25`) through `aimAt` (`U/footFigures.js:189-193`; `U/gunplay.js:1200`) *(bucket)* | P | — | Luke and Vader: the Seven Forms strokes, not their packs’ `sword.light.a` (`A_Luke_AttackLoop_Strike1`), which nothing on foot calls | — (n/c `clips-luke` `sword.block` `A_Luke_Stand_Block_SwingRight_01`) |
| saber carriers (Luke, Vader) | — | — | — | — | `stroke.Right_Hand_Sword_Slash`, `Left_Slash`, `Thrust_Slash`, `Attack`, `Charged_Slash` in turn (`U/footStrokes.js:15`), from `strokes-duelist.bin` (Vader’s `strokes-vader.bin`, :16), on the upper layer, a fade of 0.06 s (:66) | — |
| Artoo | — | — | the arc, P, a line of light (`U/footArc.js`) | — | P, the arc | — |
| a Gazorpian | — | — | — | — | charges into contact, no strike clip (`U/foot.js:69`) | — |

### Being hurt

| who | hit from the front | hit from behind | stagger | a fall, a death | getting up |
| --- | --- | --- | --- | --- | --- |
| the Meshy crews and troops | the reaction `hit` (`react.js:46`) → L:`hit.chest` `Hit_Chest` (:86) or L:`hit.head` `Hit_Head` (:87), and P `hurt` (`T/locomotion.js:285-291`) | — (no side is passed: `U/footScene.js:2866`, :2960) | — | the crew (you and your mate): P, `fallTurn` and bent knees (`U/footScene.js:3015`; `T/locomotion.js:267-283`, :299); troops: the reaction `down` (`react.js:48-53`, from `troopFall`, `U/footScene.js:207`) → L:`die.fwd` (`clip-dieFwd`, `Shot_and_Fall_Forward`), `die.back` (`clip-die`, `Shot_and_Fall_Backward`), `die.blown` (`clip-dieBlown`, `Shot_and_Blown_Back`) (`T/clipLibrary.js:66-68`) | the crew: P, eased up and set at the door (`U/footScene.js:1546`, :2566-2575); n/c L:`arise`, `stand.up`, `kipup` |
| a 2017 humanoid | H:`hit.chest` `Stand_Combat_Flinch01`, H:`hit.head` `Stand_Combat_Flinch02` | n/c H:`hit.back` `Stand_Combat_Flinch03`; the additive `add.hit.back` (`additive.js:28`), which the galaxy uses (`activity.js:254-255`) | n/c H:`stagger` `A_HM_Rifle_Stagger_Bwd_01` | troops: H:`die` `A_HM_Death_Stand_Front_Melee_02` (`die.fwd` its alias), H:`die.back` `A_HM_Death_Stand_Back_Melee_02`, H:`die.blown` `SP_3p_Death_Explode_Back_01`; the crew: P | the crew: P |
| Luke (his pack) | `A_Luke_Stagger_Front_01`, `_02` | n/c `A_Luke_Stagger_Back_01` | — | the crew’s P (n/c `die` `A_Luke_Defeated_01`) | P |
| Artoo | `A_AstromechR2_ForcePushed_01` | — | — | P (n/c `A_AstromechR2_Stand_Death_01`) | P |
| built figures | — | — | — | P `fallTurn` (`U/footScene.js:3106`) | — |

### Among people

| who | talk | a gesture | sit | lean | flee | cower |
| --- | --- | --- | --- | --- | --- | --- |
| the Meshy crews | — on foot | the emote wheel: L:`wave` (`clips-wave.glb` `Big_Wave_Hello`), `cheer`, `dance`, `taunt` (`emote.js:48-51`); the mate’s `wave` on the upper layer (`U/footScene.js:2341`); the reaction `win` → cheer, happy, taunt (`react.js:57`) | L:`sit.floor` `Sit_Cross_Legged_on_Floor` (`emote.js:52`; `T/clipLibrary.js:305`) | — (n/c L:`lean.rail`) | the mate takes cover on the run’s blend (`src/lib/pair.js`) | Morty and Jesse only: the reaction `gunfire` → L:`scared` (`Crouch_and_Step_Back`) (`U/footScene.js:188`, :2340, :2766) |
| the 2017 heroes | n/c H:`talk` `LW_ST1_TalkToSpyLoop_01` | `emote.1` to `emote.4` (`emote.js:59`): Luke `E_Luke_01_Conflict` … `E_Luke_04_Greetings`; Han `E_Han_01_Junior`, `_03_Delusion`, `_04_Blaster`, `_05_Kid`; Chewie `E_Chewbacca_01_Angry` … `_04_Sad`; Vader `E_Vader_01_Apology` … `_04_Disturbing` (`emotes.js:19-33`) *(bucket)* | unknown: `sit.floor` is a library clip and a 2017 figure takes none (`U/footFigures.js:296`) | — (n/c `add.lean.*`) | as above | — (no `scared` in the packs) |
| a station’s regular | L:`talk` `Idle_Talking_Loop`, `talk.open`, `listen` (`homeMoves.js` `MOVES`) | L:`wave`, `nod`, `interact` | L:`sit.idle` | — | — | — |
| a townsperson | the cast: L:`talk` (`U/landings/people.js:135`); the site’s figures: P nod and shrug (`office/people.js`) | `wave`, `cheer`, `shrug` (`office/people.js:80`) | — | — | — | — |
| troops | — | — | — | — | not read (whether `march` has a flight state was not checked) | — |

**Peoples and creatures of the planet flight** (`public/models/universe/peoples/`): the quadruped has its own `idle`, `walk`, `run`, `alert`, `pounce`, `die`; the biped (Meshy’s rig) `Walking` and `Running`, no idle file; the floater, the serpent and the swarm none. The galaxy’s fauna stand on their own rigs (`walrusClips.js:294`).

**In short:** on foot no clip plays a turn, a start or a stop, a reload, a block, a stagger, a lean or getting up, and most of them exist. Hits on the universe’s ground carry no side, so the directional `add.hit.*` and `hit.back` go unused there (the galaxy passes one). The stance sheets for a person on foot were never made (`docs/superpowers/left/universe/on-foot-stance-sheets.md`). The 6 m/s run outpaces the clip’s own stride (`docs/research/2026-12-14-a-person-on-foot-audit.md:61`).

## 12. Sizes

The ruler is `METRE = MAP_METRE = 0.027` (`U/foot.js:35`; `docs/health/SCALE.md:9`). A 2017 figure is scaled from its head’s end to its toes onto tall × `METRE` (`U/footFigures.js:131-140`); a Meshy figure by tall × `METRE` ÷ its height (:423). `docs/health/SCALE.md:53` gives a person 1.8 m; the person class allows 1.5 to 2.1 m (`docs/health/SCALE.md:34`). `src/data/stationSizes.js` gives no person’s height: a door 2.1 m (:74), a storey 3.5 m and a crowd’s density (:107).

| who | on foot | elsewhere | |
| --- | --- | --- | --- |
| Rick | 1.88 (`U/footFigures.js:68`) | 1.83 (`U/places/homeCast.js:88`) | disagree |
| Morty | 1.6 (:69) | 1.52 (`homeCast.js:89`) | disagree |
| Walt | 1.79 (:72) | | |
| Jesse | 1.73 (:73) | 1.73 (`homeCast.js:146`) | |
| Han | 1.85 (`bodies.js:54`) | 1.8 (`homeCast.js:110`) | disagree |
| Chewie | 2.28 (`bodies.js:60`) | a wookiee 2.25 (`src/components/galaxy/surface/figures.js`) | over the class’s 2.1 |
| Luke | 1.72 (`bodies.js:58`) | | |
| Artoo | 1.09 (`U/footFigures.js:82`) | an astromech 0.977 (`bodies.js:212`); 1.09 (`homeCast.js:115`) | the crew’s row overrides `bodies.js` |
| Vader | 2.02 (`bodies.js:118`) | 2.02 on the Star Destroyer (`src/runtime/imperial/shipPlan.js:28`) | |
| an officer | 1.8 (`bodies.js:209`) | Piett 1.73 (`shipPlan.js:28`) | |
| a stormtrooper, a rebel, a rebel pilot | 1.83, 1.78, 1.78 (`U/foot.js:78`, :84-85) | the same in `bodies.js` | |
| a scout | 1.8 (`U/foot.js:79`, drawn at it: `troopSpec`, `U/footScene.js:199`) | `scouttrooper` 1.83 (`bodies.js:204`) | disagree |
| the probe | 2.2 (`U/foot.js:80`), drawn built | 1.624 (`bodies.js:215`) | disagree |
| a gromflomite, a cop, a Gazorpian, a Morty guard | 1.95, 1.9, 2.6, 1.6 (`U/foot.js:67-69`, :87) | | the Gazorpian over 2.1 |
| the DEA, the cartel, Jack’s crew | 1.85, 1.8, 1.85 (`U/foot.js:71-73`) | | |
| a station’s regulars | `homeCast.js:88-169`; an astronaut 1.5 (:84) | | an ugnaught 1.3 against `bodies.js`’s 1.05 (:88); Leia 1.55 against 1.5; a Mustafarian 2.1 against 2.0; a Bith 1.72 against 1.8; a Twi’lek 1.75 against 1.7 |
| a generated planet’s biped | 1.95 (`src/components/expanse/flight/peopleRules.js:24`) | | |
| the galaxy’s built battle droid | 1.91 (`src/components/galaxy/surface/figures.js`) | 1.824 (`bodies.js:185`) | disagree |
| the walkers’ bodies | rooms 1.8 m, eyes 1.62 (`src/lib/rooms/walker.js:32-48`); the galaxy 1.7 m (`src/components/galaxy/surface/walker.js:459`); the map’s hit capsule 1.8 m (`U/foot.js:523`); Tatooine’s eye 1.7 m (`src/tatooine/world/view.js:71`); Hogwarts’ eye 1.45 m | | |

**Doors, hatches and ramps.** A station’s door 2 m wide and 3 m high, a wide one 4 m (`U/places/interior.js:71`, `U/places/homePlan.js:54`): 0.9 m taller than `PARTS.door` (2.1 m, `src/data/stationSizes.js:74`), inside the door class’s 1.9 to 3.5 m. No hull has a hatch or a ramp with a size: ground B’s hatch is a 1 m keep-clear circle (`src/components/expanse/flight/landing.js:176`), ground A’s door a point (`U/footScene.js:2130-2135`).

Other: Vader has no `SITE_FIGURES` row, so with his bucket body missing he walks as a Rebel trooper (`bodyTries.js:18-31`), though the Meshy `public/models/galaxy/crew/vader.glb` is committed.
